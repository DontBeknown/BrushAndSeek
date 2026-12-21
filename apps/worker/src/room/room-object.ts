import { DurableObject } from 'cloudflare:workers';
import { Lobby } from '@brush-and-seek/match';
import {
  lobbyActionSchema,
  MAX_FRAME_BYTES,
  SOCKET_PROTOCOL,
} from '@brush-and-seek/protocol';
import type {
  RoomView,
  ServerEvent,
  WireError,
} from '@brush-and-seek/protocol';
import { RoomStore } from '../storage/room-store';
import type { StoredSeat } from '../storage/room-store';
import {
  HttpError,
  errorResponse,
  json,
  readGuest,
  readEmptyRequest,
  requireOrigin,
} from './http';
import {
  ABSOLUTE_LIFETIME_MS,
  IDLE_LIFETIME_MS,
  IDLE_WARNING_MS,
  ABSOLUTE_WARNING_MS,
  createToken,
  guestCookie,
  guestToken,
  tokenDigest,
} from './session';

type Connection = { playerId: string; generation: string };
function connectionOf(socket: WebSocket): Connection | null {
  const value: unknown = socket.deserializeAttachment();
  if (
    typeof value !== 'object' ||
    value === null ||
    !('playerId' in value) ||
    !('generation' in value) ||
    typeof value.playerId !== 'string' ||
    typeof value.generation !== 'string'
  )
    return null;
  return { playerId: value.playerId, generation: value.generation };
}
function lobbyView(room: RoomView) {
  return {
    room,
    assignments: [],
    pickerId: null,
    pictures: [],
    deadlineAt: null,
    searchStartedAt: null,
    graceUntil: null,
    readyIds: [],
    caughtIds: [],
    hiders: [],
    self: { nextSeq: null, viewedSlot: null, cooldownUntil: null },
    winner: null,
  };
}
const expiryOf = (seat: StoredSeat) =>
  Math.min(seat.idle_expires_at, seat.absolute_expires_at);

export class RoomObject extends DurableObject<Env> {
  private readonly store: RoomStore;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new RoomStore(ctx.storage);
    // Hibernating sockets survive. Missing sockets are a disconnect, never a new session lifetime.
    void ctx.blockConcurrencyWhile(async () => {
      const lobby = this.store.load();
      if (!lobby) return;
      const ids = this.activeConnections().map(
        ({ connection }) => connection.playerId,
      );
      for (const player of lobby.checkpoint().players)
        if (player.connected && !ids.includes(player.playerId))
          lobby.disconnect(player.playerId, Date.now());
      this.store.commit(lobby, this.store.seats());
      await this.settle(lobby, Date.now());
    });
  }

  override fetch(request: Request): Promise<Response> {
    const at = Date.now();
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        return await this.handleRequest(request, at);
      } catch (error: unknown) {
        const response = errorResponse(error);
        const roomId = /^\/api\/v1\/rooms\/([A-Z0-9]{4,32})(?:\/|$)/.exec(
          new URL(request.url).pathname,
        )?.[1];
        if (response.status === 401 && roomId)
          response.headers.set(
            'Set-Cookie',
            `${guestCookie(roomId, '')}; Max-Age=0`,
          );
        return response;
      }
    });
  }

  private async handleRequest(request: Request, at: number): Promise<Response> {
    const route =
      /^\/api\/v1\/rooms\/([A-Z0-9]{4,32})(?:\/(join|socket|create|leave))?$/.exec(
        new URL(request.url).pathname,
      );
    const roomId = route?.[1];
    if (!roomId)
      throw new HttpError(404, 'ROOM_NOT_FOUND', 'This room does not exist.');
    const action = route[2];
    const upgrade =
      request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
    if (request.method !== 'GET' || upgrade)
      requireOrigin(request, this.env.ALLOWED_ORIGIN);
    let lobby = this.store.load();
    if (request.method === 'POST' && action === 'create') {
      if (lobby)
        throw new HttpError(
          409,
          'ROOM_FULL',
          'Room identifier already in use.',
        );
      const guest = await readGuest(request);
      lobby = new Lobby(roomId);
      return this.addGuest(lobby, guest.displayName, at);
    }
    if (!lobby)
      throw new HttpError(
        404,
        'ROOM_NOT_FOUND',
        'This room does not exist. Check the code.',
      );
    await this.settle(lobby, at);
    if (lobby.checkpoint().closed)
      throw new HttpError(404, 'ROOM_NOT_FOUND', 'This room has closed.');
    if (request.method === 'POST' && action === 'join') {
      const guest = await readGuest(request);
      const token = guestToken(request);
      if (token !== null)
        return json(this.seatView(lobby, await this.authenticate(token, at)));
      const response = await this.addGuest(lobby, guest.displayName, at);
      this.publish(lobby);
      return response;
    }
    const seat = await this.authenticate(guestToken(request), at);
    if (request.method === 'GET' && !action)
      return json(lobby.viewFor(seat.player_id));
    if (request.method === 'POST' && action === 'leave') {
      await readEmptyRequest(request);
      lobby.leave(seat.player_id, at);
      this.store.commit(lobby, this.store.seats());
      await this.schedule(lobby);
      for (const socket of this.ctx.getWebSockets(seat.player_id))
        socket.close(4001, 'Lobby seat released');
      this.publish(lobby);
      return new Response(null, {
        status: 204,
        headers: {
          'Cache-Control': 'private, no-store',
          'Set-Cookie': `${guestCookie(roomId, '')}; Max-Age=0`,
        },
      });
    }
    if (request.method === 'GET' && action === 'socket') {
      if (!upgrade)
        throw new HttpError(
          400,
          'INVALID_INPUT',
          'Open a WebSocket connection.',
        );
      const protocols =
        request.headers
          .get('Sec-WebSocket-Protocol')
          ?.split(',')
          .map((value) => value.trim()) ?? [];
      if (!protocols.includes(SOCKET_PROTOCOL))
        throw new HttpError(
          400,
          'INVALID_INPUT',
          'Use the brush-seek.v1 socket protocol.',
        );
      return this.acceptSeatSocket(lobby, seat, at);
    }
    throw new HttpError(404, 'INVALID_INPUT', 'Unknown API route.');
  }

  private async addGuest(
    lobby: Lobby,
    displayName: string,
    at: number,
  ): Promise<Response> {
    const token = createToken();
    const seat: StoredSeat = {
      player_id: crypto.randomUUID(),
      display_name: displayName,
      join_order: lobby.checkpoint().nextJoinOrder,
      token_digest: await tokenDigest(token),
      idle_expires_at: at + IDLE_LIFETIME_MS,
      absolute_expires_at: at + ABSOLUTE_LIFETIME_MS,
      generation: null,
      idle_warning_for: null,
      absolute_warning_for: null,
      expired: 0,
    };
    lobby.join({ playerId: seat.player_id, displayName }, at);
    this.store.commit(lobby, [...this.store.seats(), seat]);
    await this.schedule(lobby);
    return json(this.seatView(lobby, seat), 201, {
      'Set-Cookie': guestCookie(lobby.checkpoint().roomId, token),
    });
  }

  private async authenticate(
    token: string | null,
    at: number,
  ): Promise<StoredSeat> {
    if (!token)
      throw new HttpError(
        401,
        'FORBIDDEN',
        'Join this Lobby before opening it.',
      );
    const seat = this.store.seatByDigest(await tokenDigest(token));
    if (!seat)
      throw new HttpError(
        401,
        'FORBIDDEN',
        'This guest session does not belong to this room.',
      );
    if (seat.expired || at >= expiryOf(seat))
      throw new HttpError(
        401,
        'SESSION_EXPIRED',
        'Your guest session has expired.',
      );
    return seat;
  }

  private seatView(lobby: Lobby, seat: StoredSeat) {
    return {
      roomId: lobby.checkpoint().roomId,
      playerId: seat.player_id,
      hostPlayerId: lobby.checkpoint().hostPlayerId,
      expiresAt: expiryOf(seat),
    };
  }
  private activeConnections() {
    return this.ctx.getWebSockets().flatMap((socket) => {
      const connection = connectionOf(socket);
      return connection &&
        socket.readyState === WebSocket.OPEN &&
        this.store.seatById(connection.playerId)?.generation ===
          connection.generation
        ? [{ socket, connection }]
        : [];
    });
  }

  private async acceptSeatSocket(
    lobby: Lobby,
    seat: StoredSeat,
    at: number,
  ): Promise<Response> {
    const oldSockets = this.ctx.getWebSockets(seat.player_id);
    const generation = crypto.randomUUID();
    lobby.connect(seat.player_id, at);
    seat.generation = generation;
    this.store.commit(
      lobby,
      this.store
        .seats()
        .map((stored) => (stored.player_id === seat.player_id ? seat : stored)),
    );
    await this.schedule(lobby);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [seat.player_id]);
    pair[1].serializeAttachment({ playerId: seat.player_id, generation });
    for (const socket of oldSockets)
      socket.close(4009, 'This game is open in another tab');
    this.send(
      pair[1],
      lobby,
      'state.snapshot',
      lobbyView(lobby.viewFor(seat.player_id)),
      at,
    );
    this.status(pair[1], lobby, seat, at);
    this.publish(lobby);
    return new Response(null, {
      status: 101,
      webSocket: pair[0],
      headers: { 'Sec-WebSocket-Protocol': SOCKET_PROTOCOL },
    });
  }

  private send<T extends ServerEvent['type']>(
    socket: WebSocket,
    lobby: Lobby,
    type: T,
    data: Extract<ServerEvent, { type: T }>['data'],
    at = Date.now(),
    replyTo?: string,
  ): void {
    socket.send(
      JSON.stringify({
        type,
        matchId: null,
        revision: lobby.checkpoint().revision,
        serverAt: at,
        data,
        ...(replyTo ? { replyTo } : {}),
      }),
    );
  }
  private status(
    socket: WebSocket,
    lobby: Lobby,
    seat: Pick<StoredSeat, 'idle_expires_at' | 'absolute_expires_at'>,
    at: number,
    replyTo?: string,
  ): void {
    this.send(
      socket,
      lobby,
      'session.status',
      {
        idleExpiresAt: seat.idle_expires_at,
        absoluteExpiresAt: seat.absolute_expires_at,
      },
      at,
      replyTo,
    );
  }
  private reject(
    socket: WebSocket,
    lobby: Lobby,
    code: WireError['code'],
    message: string,
    replyTo?: string,
  ): void {
    this.send(socket, lobby, 'error', { code, message }, Date.now(), replyTo);
  }
  private publish(lobby: Lobby): void {
    if (lobby.checkpoint().closed) return;
    for (const { socket, connection } of this.activeConnections()) {
      try {
        this.send(
          socket,
          lobby,
          'lobby.updated',
          lobby.viewFor(connection.playerId),
        );
      } catch {
        socket.close(1011, 'Connection interrupted');
      }
    }
  }

  private async settle(lobby: Lobby, at: number): Promise<void> {
    const before = lobby.checkpoint().revision;
    const seats = this.store.seats();
    const expiring = seats
      .filter((seat) => !seat.expired && expiryOf(seat) <= at)
      .sort((a, b) => expiryOf(a) - expiryOf(b));
    for (const seat of expiring) {
      lobby.expireSession(seat.player_id, expiryOf(seat));
      seat.expired = 1;
      seat.generation = null;
    }
    lobby.advanceTo(at);
    const warned: StoredSeat[] = [];
    for (const seat of seats) {
      if (seat.expired) continue;
      let changed = false;
      if (
        seat.idle_expires_at < seat.absolute_expires_at &&
        at >= seat.idle_expires_at - IDLE_WARNING_MS &&
        seat.idle_warning_for !== seat.idle_expires_at
      ) {
        seat.idle_warning_for = seat.idle_expires_at;
        changed = true;
      }
      if (
        at >= seat.absolute_expires_at - ABSOLUTE_WARNING_MS &&
        seat.absolute_warning_for !== seat.absolute_expires_at
      ) {
        seat.absolute_warning_for = seat.absolute_expires_at;
        changed = true;
      }
      if (changed) warned.push(seat);
    }
    this.store.commit(lobby, seats);
    await this.schedule(lobby);
    for (const seat of expiring)
      for (const socket of this.ctx.getWebSockets(seat.player_id))
        socket.close(4001, 'Guest session expired');
    for (const { socket, connection } of this.activeConnections()) {
      const seat = warned.find(
        (entry) => entry.player_id === connection.playerId,
      );
      if (seat) this.status(socket, lobby, seat, at);
    }
    if (before !== lobby.checkpoint().revision) this.publish(lobby);
  }

  private async schedule(lobby: Lobby): Promise<void> {
    const deadlines: number[] = [];
    const lobbyDeadline = lobby.nextDeadline();
    if (lobbyDeadline !== null) deadlines.push(lobbyDeadline);
    for (const seat of this.store.seats())
      if (!seat.expired) {
        deadlines.push(expiryOf(seat));
        if (
          seat.idle_expires_at < seat.absolute_expires_at &&
          seat.idle_warning_for !== seat.idle_expires_at
        )
          deadlines.push(seat.idle_expires_at - IDLE_WARNING_MS);
        if (seat.absolute_warning_for !== seat.absolute_expires_at)
          deadlines.push(seat.absolute_expires_at - ABSOLUTE_WARNING_MS);
      }
    const next = deadlines.length ? Math.min(...deadlines) : null;
    if ((await this.ctx.storage.getAlarm()) !== next) {
      if (next !== null) await this.ctx.storage.setAlarm(next);
      else await this.ctx.storage.deleteAlarm();
    }
  }

  override alarm(): Promise<void> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const lobby = this.store.load();
      if (lobby) await this.settle(lobby, Date.now());
    });
  }

  override webSocketMessage(
    socket: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    const at = Date.now();
    return this.ctx.blockConcurrencyWhile(async () => {
      const connection = connectionOf(socket);
      const initial = connection && this.store.seatById(connection.playerId);
      const lobby = this.store.load();
      if (!lobby || !initial || initial.generation !== connection?.generation)
        return;
      await this.settle(lobby, at);
      const seat = this.store.seatById(initial.player_id);
      if (!seat || seat.expired || seat.generation !== connection.generation)
        return;
      if (typeof message !== 'string') {
        socket.close(1003, 'Use JSON text messages');
        return;
      }
      if (new TextEncoder().encode(message).byteLength > MAX_FRAME_BYTES) {
        socket.close(1009, 'Message too large');
        return;
      }
      let input: unknown;
      try {
        input = JSON.parse(message);
      } catch {
        this.reject(socket, lobby, 'INVALID_INPUT', 'Send valid JSON.');
        return;
      }
      const parsed = lobbyActionSchema.safeParse(input);
      if (!parsed.success) {
        const replyTo =
          typeof input === 'object' &&
          input !== null &&
          'id' in input &&
          typeof input.id === 'string' &&
          input.id.length > 0 &&
          input.id.length <= 128
            ? input.id
            : undefined;
        const known =
          typeof input === 'object' &&
          input !== null &&
          'type' in input &&
          ['state.sync', 'clock.ping', 'session.stay'].includes(
            String(input.type),
          );
        this.reject(
          socket,
          lobby,
          known ? 'INVALID_INPUT' : 'UNKNOWN_ACTION',
          'This Lobby command is not supported.',
          replyTo,
        );
        return;
      }
      const action = parsed.data;
      if (action.type !== 'state.sync' && action.matchId !== null) {
        this.reject(
          socket,
          lobby,
          'STALE_MATCH',
          'This action refers to an old match.',
          action.id,
        );
        return;
      }
      const confirmation = this.store.confirmation(seat.player_id, action.id);
      if (confirmation && action.type !== 'session.stay') {
        this.reject(
          socket,
          lobby,
          'ID_CONFLICT',
          'Use a fresh action ID.',
          action.id,
        );
        return;
      }
      switch (action.type) {
        case 'state.sync':
          this.send(
            socket,
            lobby,
            'state.snapshot',
            lobbyView(lobby.viewFor(seat.player_id)),
            at,
            action.id,
          );
          break;
        case 'clock.ping':
          this.send(socket, lobby, 'clock.pong', {}, at, action.id);
          break;
        case 'session.stay': {
          if (confirmation) {
            this.status(socket, lobby, confirmation, at, action.id);
            break;
          }
          if (
            seat.idle_expires_at >= seat.absolute_expires_at ||
            at < seat.idle_expires_at - IDLE_WARNING_MS
          ) {
            this.reject(
              socket,
              lobby,
              'INVALID_INPUT',
              'Confirm only during the idle warning.',
              action.id,
            );
            break;
          }
          seat.idle_expires_at = at + IDLE_LIFETIME_MS;
          seat.idle_warning_for = null;
          this.store.commit(
            lobby,
            this.store
              .seats()
              .map((stored) =>
                stored.player_id === seat.player_id ? seat : stored,
              ),
            {
              player_id: seat.player_id,
              action_id: action.id,
              idle_expires_at: seat.idle_expires_at,
              absolute_expires_at: seat.absolute_expires_at,
            },
          );
          await this.schedule(lobby);
          this.status(socket, lobby, seat, at, action.id);
          break;
        }
        default: {
          const exhaustive: never = action;
          return exhaustive;
        }
      }
    });
  }

  override webSocketClose(socket: WebSocket, code: number): Promise<void> {
    const at = Date.now();
    return this.ctx.blockConcurrencyWhile(async () => {
      socket.close(code === 1005 || code === 1006 ? 1000 : code);
      await this.disconnect(socket, at);
    });
  }
  override webSocketError(socket: WebSocket): Promise<void> {
    const at = Date.now();
    return this.ctx.blockConcurrencyWhile(async () => {
      socket.close(1011, 'Connection interrupted');
      await this.disconnect(socket, at);
    });
  }
  private async disconnect(socket: WebSocket, at: number): Promise<void> {
    const connection = connectionOf(socket);
    const seat = connection && this.store.seatById(connection.playerId);
    const lobby = this.store.load();
    if (!lobby || !seat || seat.generation !== connection?.generation) return;
    await this.settle(lobby, at);
    const current = this.store.seatById(seat.player_id);
    if (
      !current ||
      current.generation !== connection.generation ||
      current.expired
    )
      return;
    lobby.disconnect(current.player_id, at);
    current.generation = null;
    this.store.commit(
      lobby,
      this.store
        .seats()
        .map((stored) =>
          stored.player_id === current.player_id ? current : stored,
        ),
    );
    await this.schedule(lobby);
    this.publish(lobby);
  }
}
