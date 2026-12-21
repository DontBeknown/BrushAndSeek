import { DurableObject } from 'cloudflare:workers';
import { Lobby } from '@brush-and-seek/match';
import {
  lobbyActionSchema,
  MAX_FRAME_BYTES,
  SOCKET_PROTOCOL,
} from '@brush-and-seek/protocol';
import type { RoomView, ServerEvent } from '@brush-and-seek/protocol';
import { RoomStore } from '../storage/room-store';
import type { StoredSeat } from '../storage/room-store';
import {
  HttpError,
  errorResponse,
  json,
  readGuest,
  requireOrigin,
} from './http';
import {
  ABSOLUTE_LIFETIME_MS,
  IDLE_LIFETIME_MS,
  createToken,
  guestCookie,
  guestToken,
  tokenDigest,
} from './session';

type Connection = { playerId: string; generation: string };
function connectionOf(socket: WebSocket): Connection | null {
  const attachment: unknown = socket.deserializeAttachment();
  if (
    typeof attachment !== 'object' ||
    attachment === null ||
    !('playerId' in attachment) ||
    !('generation' in attachment) ||
    typeof attachment.playerId !== 'string' ||
    typeof attachment.generation !== 'string'
  )
    return null;
  return { playerId: attachment.playerId, generation: attachment.generation };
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

export class RoomObject extends DurableObject<Env> {
  private readonly store: RoomStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new RoomStore(ctx.storage);
  }

  override fetch(request: Request): Promise<Response> {
    // Body parsing, digesting, SQL commit and publication belong to one serialized event.
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        return await this.handleRequest(request);
      } catch (error: unknown) {
        return errorResponse(error);
      }
    });
  }

  private async handleRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const route =
      /^\/api\/v1\/rooms\/([A-Z0-9]{4,32})(?:\/(join|socket|create))?$/.exec(
        url.pathname,
      );
    const roomId = route?.[1];
    if (!roomId)
      throw new HttpError(404, 'ROOM_NOT_FOUND', 'This room does not exist.');
    const action = route[2];
    const upgrade =
      request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
    if (request.method !== 'GET' || upgrade)
      requireOrigin(request, this.env.ALLOWED_ORIGIN);
    const now = Date.now();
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
      return this.addGuest(lobby, guest.displayName, now);
    }
    if (!lobby)
      throw new HttpError(
        404,
        'ROOM_NOT_FOUND',
        'This room does not exist. Check the code.',
      );

    if (request.method === 'POST' && action === 'join') {
      const guest = await readGuest(request);
      const token = guestToken(request);
      if (token !== null) {
        const seat = await this.authenticate(token, now);
        return json(this.seatView(lobby, seat));
      }
      const response = await this.addGuest(lobby, guest.displayName, now);
      this.publish(lobby);
      return response;
    }

    const seat = await this.authenticate(guestToken(request), now);
    if (request.method === 'GET' && !action)
      return json(lobby.viewFor(seat.player_id, this.connectedIds()));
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
          .map((protocol) => protocol.trim()) ?? [];
      if (!protocols.includes(SOCKET_PROTOCOL))
        throw new HttpError(
          400,
          'INVALID_INPUT',
          'Use the brush-seek.v1 socket protocol.',
        );
      return this.acceptSeatSocket(lobby, seat, now);
    }
    throw new HttpError(404, 'INVALID_INPUT', 'Unknown API route.');
  }

  private async addGuest(
    lobby: Lobby,
    displayName: string,
    now: number,
  ): Promise<Response> {
    const token = createToken();
    const seat: StoredSeat = {
      player_id: crypto.randomUUID(),
      display_name: displayName,
      join_order: lobby.checkpoint().players.length + 1,
      token_digest: await tokenDigest(token),
      idle_expires_at: now + IDLE_LIFETIME_MS,
      absolute_expires_at: now + ABSOLUTE_LIFETIME_MS,
      generation: null,
    };
    lobby.join({ playerId: seat.player_id, displayName });
    this.store.addSeat(lobby, seat);
    return json(this.seatView(lobby, seat), 201, {
      'Set-Cookie': guestCookie(lobby.checkpoint().roomId, token),
    });
  }

  private async authenticate(
    token: string | null,
    now: number,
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
    this.requireLiveSession(seat, now);
    return seat;
  }

  private requireLiveSession(seat: StoredSeat, now: number): void {
    if (now >= Math.min(seat.idle_expires_at, seat.absolute_expires_at))
      throw new HttpError(
        401,
        'SESSION_EXPIRED',
        'Your guest session has expired.',
      );
  }

  private seatView(lobby: Lobby, seat: StoredSeat) {
    const state = lobby.checkpoint();
    return {
      roomId: state.roomId,
      playerId: seat.player_id,
      hostPlayerId: state.hostPlayerId,
      expiresAt: Math.min(seat.idle_expires_at, seat.absolute_expires_at),
    };
  }

  private activeConnections(): Array<{
    socket: WebSocket;
    connection: Connection;
  }> {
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

  private connectedIds(): string[] {
    return this.activeConnections().map(
      ({ connection }) => connection.playerId,
    );
  }

  private acceptSeatSocket(
    lobby: Lobby,
    seat: StoredSeat,
    now: number,
  ): Response {
    const oldSockets = this.ctx.getWebSockets(seat.player_id);
    const generation = crypto.randomUUID();
    lobby.presenceChanged();
    this.store.savePresence(lobby, seat.player_id, generation);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [seat.player_id]);
    pair[1].serializeAttachment({ playerId: seat.player_id, generation });
    for (const socket of oldSockets)
      socket.close(4009, 'This game is open in another tab');
    this.send(
      pair[1],
      lobby,
      'state.snapshot',
      lobbyView(lobby.viewFor(seat.player_id, this.connectedIds())),
      now,
    );
    this.send(
      pair[1],
      lobby,
      'session.status',
      {
        idleExpiresAt: seat.idle_expires_at,
        absoluteExpiresAt: seat.absolute_expires_at,
      },
      now,
    );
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
    now = Date.now(),
    replyTo?: string,
  ): void {
    socket.send(
      JSON.stringify({
        type,
        matchId: null,
        revision: lobby.checkpoint().revision,
        serverAt: now,
        data,
        ...(replyTo ? { replyTo } : {}),
      }),
    );
  }

  private publish(lobby: Lobby): void {
    const connections = this.activeConnections();
    const ids = connections.map(({ connection }) => connection.playerId);
    for (const { socket, connection } of connections) {
      try {
        this.send(
          socket,
          lobby,
          'lobby.updated',
          lobby.viewFor(connection.playerId, ids),
        );
      } catch {
        socket.close(1011, 'Connection interrupted');
      }
    }
  }

  override webSocketMessage(
    socket: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const connection = connectionOf(socket);
      const seat = connection && this.store.seatById(connection.playerId);
      const lobby = this.store.load();
      if (!lobby || !seat || seat.generation !== connection?.generation) return;
      try {
        this.requireLiveSession(seat, Date.now());
      } catch {
        socket.close(4001, 'Guest session expired');
        return;
      }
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
        this.send(socket, lobby, 'error', {
          code: 'INVALID_INPUT',
          message: 'Send valid JSON.',
        });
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
        const knownAction =
          typeof input === 'object' &&
          input !== null &&
          'type' in input &&
          ['state.sync', 'clock.ping'].includes(String(input.type));
        this.send(
          socket,
          lobby,
          'error',
          {
            code: knownAction ? 'INVALID_INPUT' : 'UNKNOWN_ACTION',
            message: 'This Lobby command is not supported.',
          },
          Date.now(),
          replyTo,
        );
        return;
      }
      const action = parsed.data;
      if (action.type !== 'state.sync' && action.matchId !== null) {
        this.send(
          socket,
          lobby,
          'error',
          {
            code: 'STALE_MATCH',
            message: 'This action refers to an old match.',
          },
          Date.now(),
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
            lobbyView(lobby.viewFor(seat.player_id, this.connectedIds())),
            Date.now(),
            action.id,
          );
          break;
        case 'clock.ping':
          this.send(socket, lobby, 'clock.pong', {}, Date.now(), action.id);
          break;
        default: {
          const exhaustive: never = action;
          return exhaustive;
        }
      }
    });
  }

  override webSocketClose(socket: WebSocket, code: number): Promise<void> {
    return this.ctx.blockConcurrencyWhile(async () => {
      socket.close(code === 1005 || code === 1006 ? 1000 : code);
      this.disconnect(socket);
    });
  }

  override webSocketError(socket: WebSocket): void {
    socket.close(1011, 'Connection interrupted');
    this.disconnect(socket);
  }

  private disconnect(socket: WebSocket): void {
    const connection = connectionOf(socket);
    const seat = connection && this.store.seatById(connection.playerId);
    const lobby = this.store.load();
    if (!lobby || !seat || seat.generation !== connection?.generation) return;
    lobby.presenceChanged();
    this.store.savePresence(lobby, seat.player_id, null);
    this.publish(lobby);
  }
}
