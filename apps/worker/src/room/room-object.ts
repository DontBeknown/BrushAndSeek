import { DurableObject } from 'cloudflare:workers';
import { Lobby, LobbyError } from '@brush-and-seek/match';
import {
  lobbyActionSchema,
  MAX_FRAME_BYTES,
  SOCKET_PROTOCOL,
  PRESETS,
  serverEventSchema,
  httpErrorSchema,
} from '@brush-and-seek/protocol';
import type {
  ServerEvent,
  WireError,
  LobbyAction,
} from '@brush-and-seek/protocol';
import { RoomStore, RoomSaveError } from '../storage/room-store';
import type { StoredSeat } from '../storage/room-store';
import { probe, observe, estimateGuess } from './guess-timing';
import { readWebp, validateWebp } from './webp';
import { completionCost } from '../admission/admission-coordinator';
import type { Usage } from '../admission/admission-coordinator';
import {
  HttpError,
  errorResponse,
  json,
  readGuest,
  readEmptyRequest,
  readPreset,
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
const serverRandom = () =>
  (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 0x1_0000_0000;
const expiryOf = (seat: StoredSeat) =>
  Math.min(seat.idle_expires_at, seat.absolute_expires_at);

export class RoomObject extends DurableObject<Env> {
  private readonly store: RoomStore;
  private recovering = true;
  private decoding = false;
  private readonly epoch = crypto.randomUUID();
  private readonly totals: Usage = { requests: 0, duration: 0, writes: 0 };
  private meterAt = Date.now();
  private nextAdmissionAt = Date.now();
  private admissionSignature = '';
  private readonly traffic = new Map<
    string,
    { until: number; messages: number; updates: number }
  >();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new RoomStore(ctx.storage, serverRandom, PRESETS);
    void this.serialized(async () => {});
  }

  private async restoreRoom(): Promise<void> {
    const lobby = this.store.load();
    if (!lobby) {
      this.recovering = false;
      return;
    }
    lobby.recover(Date.now());
    // Hibernating sockets survive. Missing sockets never gain a new session lifetime.
    const ids = this.activeConnections().map(
      ({ connection }) => connection.playerId,
    );
    for (const player of lobby.checkpoint().players)
      if (player.connected && !ids.includes(player.playerId))
        lobby.disconnect(player.playerId, Date.now());
    this.store.commit(lobby, this.store.seats());
    await this.settle(lobby, Date.now());
    this.publish(lobby);
    this.recovering = false;
  }

  private async exclusive<T>(operation: () => Promise<T>): Promise<T> {
    let result: T | undefined, failure: unknown;
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        result = await operation();
      } catch (error) {
        failure = error;
      }
    });
    if (failure !== undefined) throw failure;
    return result!;
  }
  override async fetch(request: Request): Promise<Response> {
    this.totals.requests += 2;
    const at = Date.now();
    try {
      if (
        request.method === 'PUT' &&
        request.headers.get('Content-Type')?.split(';')[0] === 'image/webp'
      )
        return await this.uploadPicture(request);
      return await this.exclusive(async () => {
        if (this.recovering) await this.restoreRoom();
        return this.handleRequest(request, at);
      });
    } catch (error: unknown) {
      if (error instanceof RoomSaveError)
        await this.ctx.storage.setAlarm(Date.now() + 1000);
      const response = errorResponse(error);
      const roomId = /^\/api\/v1\/rooms\/([A-Z0-9]{4,32})(?:\/|$)/.exec(
        new URL(request.url).pathname,
      )?.[1];
      if (response.status === 401 && roomId)
        response.headers.set(
          'Set-Cookie',
          guestCookie(roomId, '') + '; Max-Age=0',
        );
      return response;
    }
  }
  private async uploadPicture(request: Request): Promise<Response> {
    requireOrigin(request, this.env.ALLOWED_ORIGIN);
    const route =
      /^\/api\/v1\/rooms\/([A-Z0-9]{4,32})\/matches\/([\w-]+)\/pictures\/([1-4])$/.exec(
        new URL(request.url).pathname,
      );
    if (!route) throw new HttpError(404, 'ROOM_NOT_FOUND', 'Unknown picture.');
    await this.exclusive(async () => {
      if (this.recovering) await this.restoreRoom();
      const lobby = this.store.load();
      if (!lobby || lobby.checkpoint().closed)
        throw new HttpError(404, 'ROOM_NOT_FOUND', 'This room has closed.');
      await this.settle(lobby, Date.now());
      const seat = await this.authenticate(guestToken(request), Date.now());
      const view = lobby.matchViewFor(seat.player_id);
      if (route[2] !== lobby.matchId)
        throw new HttpError(
          409,
          'STALE_MATCH',
          'This picture belongs to an old match.',
        );
      if (lobby.phase !== 'selection')
        throw new HttpError(409, 'WRONG_PHASE', 'Pictures are locked.');
      if (view.pickerId !== seat.player_id)
        throw new HttpError(
          403,
          'FORBIDDEN',
          'Only the image picker can upload.',
        );
      if (!['true'].includes(this.env.UPLOADS_ENABLED))
        throw new HttpError(
          503,
          'UNAVAILABLE',
          'Custom pictures are unavailable.',
        );
      if (this.decoding)
        throw new HttpError(
          429,
          'RATE_LIMITED',
          'Wait for the current picture upload.',
        );
      this.decoding = true;
    });
    try {
      const bytes = await readWebp(request),
        dimensions = await validateWebp(bytes);
      return await this.exclusive(async () => {
        const lobby = this.store.load()!;
        await this.settle(lobby, Date.now());
        const seat = await this.authenticate(guestToken(request), Date.now());
        if (route[2] !== lobby.matchId)
          throw new HttpError(
            409,
            'STALE_MATCH',
            'This picture belongs to an old match.',
          );
        const version = crypto.randomUUID();
        const url =
          '/api/v1/rooms/' +
          route[1] +
          '/matches/' +
          route[2] +
          '/pictures/' +
          route[3] +
          '?v=' +
          version;
        const picture = lobby.setUpload(
          seat.player_id,
          Number(route[3]),
          {
            id: version,
            name: 'Shared picture',
            kind: 'upload',
            url,
            ...dimensions,
          },
          Date.now(),
        );
        seat.idle_expires_at = Date.now() + IDLE_LIFETIME_MS;
        this.store.commit(
          lobby,
          this.store
            .seats()
            .map((s) => (s.player_id === seat.player_id ? seat : s)),
          {
            upload: {
              match_id: route[2]!,
              slot: Number(route[3]),
              version,
              ...dimensions,
              bytes,
            },
          },
        );
        await this.schedule(lobby);
        this.publish(lobby, 'pictures');
        return json(picture);
      });
    } finally {
      this.decoding = false;
    }
  }

  private async handleRequest(request: Request, at: number): Promise<Response> {
    const pictureRoute =
      /^\/api\/v1\/rooms\/([A-Z0-9]{4,32})\/matches\/([^/]{1,128})\/pictures\/([1-4])$/.exec(
        new URL(request.url).pathname,
      );
    if (pictureRoute && request.method === 'GET') {
      const lobby = this.store.load();
      if (!lobby) throw new HttpError(404, 'ROOM_NOT_FOUND', 'Unknown room.');
      await this.settle(lobby, at);
      const seat = await this.authenticate(guestToken(request), at);
      const view = lobby.matchViewFor(seat.player_id),
        upload = this.store.upload(pictureRoute[2]!, Number(pictureRoute[3]));
      const allowed =
        (lobby.phase === 'selection' && view.pickerId === seat.player_id) ||
        ['hiding', 'loading', 'search', 'settling', 'reveal'].includes(
          lobby.phase,
        );
      const version = new URL(request.url).searchParams.get('v');
      if (
        !allowed ||
        lobby.matchId !== pictureRoute[2] ||
        !upload ||
        (version && upload.version !== version)
      )
        throw new HttpError(404, 'ROOM_NOT_FOUND', 'Picture unavailable.');
      return new Response(upload.bytes, {
        headers: {
          'Content-Type': 'image/webp',
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (pictureRoute && request.method === 'PUT') {
      requireOrigin(request, this.env.ALLOWED_ORIGIN);
      let lobby = this.store.load();
      if (!lobby)
        throw new HttpError(404, 'ROOM_NOT_FOUND', 'This room does not exist.');
      await this.settle(lobby, at);
      await this.authenticate(guestToken(request), at);
      if (pictureRoute[2] !== lobby.matchId)
        throw new HttpError(
          409,
          'STALE_MATCH',
          'This picture belongs to an old match.',
        );
      const input = await readPreset(request);
      const acceptedAt = Date.now();
      lobby = this.store.load();
      if (!lobby)
        throw new HttpError(404, 'ROOM_NOT_FOUND', 'This room does not exist.');
      await this.settle(lobby, acceptedAt);
      const seat = await this.authenticate(guestToken(request), acceptedAt);
      if (pictureRoute[2] !== lobby.matchId)
        throw new HttpError(
          409,
          'STALE_MATCH',
          'This picture belongs to an old match.',
        );
      const result = lobby.setPreset(
        seat.player_id,
        Number(pictureRoute[3]),
        input.presetId,
        acceptedAt,
      );
      const warned =
        result.changed && seat.idle_warning_for === seat.idle_expires_at;
      if (result.changed) {
        seat.idle_expires_at = acceptedAt + IDLE_LIFETIME_MS;
        seat.idle_warning_for = null;
      }
      this.store.commit(
        lobby,
        this.store
          .seats()
          .map((stored) =>
            stored.player_id === seat.player_id ? seat : stored,
          ),
      );
      await this.schedule(lobby);
      if (result.changed) this.publish(lobby, 'pictures');
      if (warned)
        for (const { socket, connection } of this.activeConnections())
          if (connection.playerId === seat.player_id)
            this.status(socket, lobby, seat, acceptedAt);
      return json(result.picture);
    }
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
      lobby = new Lobby(roomId, undefined, serverRandom, PRESETS);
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
    const decision = await this.reserveAdmission({
      roomId: lobby.checkpoint().roomId,
      key: seat.player_id,
      kind: 'seat',
      revision: lobby.checkpoint().revision + 1,
    });
    if (!decision.ok)
      throw new HttpError(
        503,
        decision.code,
        decision.message,
        decision.retryAfterMs,
      );
    try {
      lobby.join({ playerId: seat.player_id, displayName }, at);
      this.store.commit(lobby, [...this.store.seats(), seat]);
    } catch (error) {
      await this.syncAdmission(this.store.load(), true);
      throw error;
    }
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
    const oldPhase = lobby.phase;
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
      lobby.matchViewFor(seat.player_id),
      at,
    );
    this.status(pair[1], lobby, seat, at);
    this.publish(lobby, oldPhase === lobby.phase ? 'room' : 'phase');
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
        matchId: lobby.matchId,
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
  private publishSoundCues(lobby: Lobby): void {
    const cues = lobby.takeSoundCues();
    if (this.recovering) return;
    for (const cue of cues) {
      if (Date.now() - cue.at > 1000) continue;
      for (const { socket, connection } of this.activeConnections())
        if (connection.playerId === cue.playerId)
          this.send(
            socket,
            lobby,
            'sound.cue',
            { slot: cue.slot, sources: cue.sources },
            cue.at,
          );
    }
  }
  private publish(
    lobby: Lobby,
    mode:
      | 'room'
      | 'started'
      | 'ended'
      | 'phase'
      | 'abandoned'
      | 'pictures' = 'room',
    abandonmentReason:
      'NO_CONNECTED_SEEKER' | 'NO_READY_SEEKER' = 'NO_CONNECTED_SEEKER',
  ): void {
    this.publishSoundCues(lobby);
    if (lobby.checkpoint().closed) return;
    for (const { socket, connection } of this.activeConnections()) {
      try {
        this.send(
          socket,
          lobby,
          'lobby.updated',
          lobby.viewFor(connection.playerId),
        );
        if (
          mode === 'started' ||
          mode === 'ended' ||
          mode === 'phase' ||
          mode === 'abandoned'
        ) {
          const type =
            mode === 'started'
              ? 'match.started'
              : mode === 'ended'
                ? 'match.ended'
                : 'phase.changed';
          this.send(socket, lobby, type, {
            ...lobby.matchViewFor(connection.playerId),
            ...(mode === 'abandoned' ? { reason: abandonmentReason } : {}),
          });
        } else if (lobby.matchId !== null)
          this.send(
            socket,
            lobby,
            'state.snapshot',
            lobby.matchViewFor(connection.playerId),
          );
        if (mode === 'pictures' && lobby.phase === 'selection') {
          const view = lobby.matchViewFor(connection.playerId);
          if (view.deadlineAt !== null)
            this.send(socket, lobby, 'pictures.updated', {
              pickerId: view.pickerId,
              filledSlots: view.filledSlots,
              deadlineAt: view.deadlineAt,
            });
        }
      } catch {
        socket.close(1011, 'Connection interrupted');
      }
    }
  }

  private async settle(lobby: Lobby, at: number): Promise<void> {
    const { revision: before, match } = lobby.checkpoint();
    const deadlineDue = (lobby.nextDeadline() ?? Infinity) <= at;
    const oldPhase = lobby.phase;
    const oldMatch = lobby.matchId;
    const hadWinner = match?.winner ?? null;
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
    // A read or duplicate between deadlines needs no new checkpoint.
    if (
      deadlineDue ||
      expiring.length ||
      warned.length ||
      (match?.winner === null && at >= this.store.checkpointAt() + 5000)
    )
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
    if (before !== lobby.checkpoint().revision)
      this.publish(
        lobby,
        hadWinner === null && lobby.checkpoint().match?.winner
          ? 'ended'
          : oldMatch !== null && lobby.matchId === null
            ? 'abandoned'
            : oldPhase !== lobby.phase
              ? 'phase'
              : lobby.phase === 'selection'
                ? 'pictures'
                : 'room',
        oldPhase === 'loading' || oldPhase === 'hiding'
          ? 'NO_READY_SEEKER'
          : 'NO_CONNECTED_SEEKER',
      );
  }

  private async schedule(lobby: Lobby): Promise<void> {
    if (lobby.checkpoint().closed) {
      if (!this.store.closureReleased()) {
        await this.ctx.storage.setAlarm(Date.now() + 1000);
        try {
          await this.releaseReservation(lobby.checkpoint().roomId);
        } catch {
          return;
        }
        this.store.finishClosure(lobby);
      }
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.syncAdmission(lobby);
    const deadlines: number[] = [];
    deadlines.push(this.nextAdmissionAt);
    if (lobby.checkpoint().match?.winner === null)
      deadlines.push(this.store.checkpointAt() + 5000);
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

  private async releaseReservation(_roomId: string): Promise<void> {
    await this.env.ADMISSION.getByName('global').release(_roomId);
    for (const intent of this.store.admissionIntents())
      this.store.clearIntent(intent.key);
  }

  private async reserveAdmission(input: {
    roomId: string;
    key: string;
    kind: 'seat' | 'match';
    revision: number;
    cost?: Usage;
  }) {
    this.store.reserveIntent(
      input.roomId,
      input.key,
      input.kind,
      input.revision,
    );
    await this.ctx.storage.setAlarm(Date.now() + 1000);
    try {
      const decision =
        await this.env.ADMISSION.getByName('global').reserve(input);
      if (!decision.ok) this.store.clearIntent(input.key);
      return decision;
    } catch {
      throw new HttpError(
        503,
        'UNAVAILABLE',
        'Admission is temporarily unavailable. Existing games continue.',
        1000,
      );
    }
  }
  private async syncAdmission(
    lobby: Lobby | null,
    force = false,
  ): Promise<void> {
    const state = lobby?.checkpoint(),
      intents = this.store.admissionIntents();
    const roomId = state?.roomId ?? intents[0]?.room_id;
    if (!roomId) return;
    const active = state?.match?.winner === null ? state.match.matchId : null;
    const seats = state?.players.map((p) => p.playerId) ?? [];
    const signature = JSON.stringify({ seats, active });
    try {
      const coordinator = this.env.ADMISSION.getByName('global');
      for (const intent of intents) {
        if (
          intent.kind === 'seat'
            ? !seats.includes(intent.key)
            : intent.key !== active
        )
          await coordinator.release(intent.room_id, intent.key);
        this.store.clearIntent(intent.key);
      }
      if (!state) return;
      if (
        force ||
        signature !== this.admissionSignature ||
        Date.now() >= this.nextAdmissionAt
      ) {
        this.totals.duration += Math.max(0, Date.now() - this.meterAt) / 8000;
        this.meterAt = Date.now();
        this.totals.writes = this.store.written();
        await coordinator.sync({
          roomId,
          revision: state.revision,
          seats,
          matchId: active,
          epoch: this.epoch,
          totals: this.totals,
        });
        this.admissionSignature = signature;
        this.nextAdmissionAt = Date.now() + 5000;
      }
    } catch {
      this.nextAdmissionAt = Date.now() + 1000;
    }
    if (!state) await this.ctx.storage.setAlarm(Date.now() + 1000);
  }

  override alarm(): Promise<void> {
    this.totals.requests++;
    return this.serialized(async () => {
      const lobby = this.store.load();
      if (lobby) await this.settle(lobby, Date.now());
      else await this.syncAdmission(null, true);
    });
  }

  private serialized(
    operation: () => Promise<void>,
    socket?: WebSocket,
  ): Promise<void> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        if (this.recovering) await this.restoreRoom();
        await operation();
      } catch (error: unknown) {
        if (!(error instanceof RoomSaveError)) throw error;
        this.recovering = true;
        socket?.close(1011, 'Could not save room. Reconnect to restore state.');
        await this.ctx.storage.setAlarm(Date.now() + 1000);
      }
    });
  }

  override webSocketMessage(
    socket: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    const at = Date.now();
    this.totals.requests += 0.05;
    return this.serialized(async () => {
      // A previous frame can close the socket while this message is queued.
      if (socket.readyState !== WebSocket.OPEN) return;
      const connection = connectionOf(socket);
      const initial = connection && this.store.seatById(connection.playerId);
      const lobby = this.store.load();
      if (!lobby || !initial || initial.generation !== connection?.generation)
        return;
      const bytes =
        typeof message === 'string'
          ? new TextEncoder().encode(message).byteLength
          : message.byteLength;
      if (bytes > MAX_FRAME_BYTES) {
        socket.close(1009, 'Message too large');
        return;
      }
      const traffic = this.countTraffic(initial.player_id, at);
      if (++traffic.messages > 60) {
        this.send(
          socket,
          lobby,
          'error',
          {
            code: 'RATE_LIMITED',
            message: 'Too many messages. Wait before sending more.',
            retryAfterMs: Math.max(1, traffic.until - at),
          },
          at,
        );
        if (traffic.messages >= 63)
          socket.close(1008, 'Message budget exceeded');
        return;
      }
      let input: unknown;
      if (
        typeof message === 'string' &&
        new TextEncoder().encode(message).byteLength <= MAX_FRAME_BYTES
      ) {
        try {
          input = JSON.parse(message);
        } catch {
          /* Invalid JSON is rejected below. */
        }
      }
      const parsed = lobbyActionSchema.safeParse(input);
      // Pass a new guess and its receipt together to Lobby; never pre-close settlement.
      if (
        !parsed.success ||
        parsed.data.type !== 'seeker.guess' ||
        initial.expired ||
        at >= expiryOf(initial)
      )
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
      if (input === undefined) {
        this.reject(socket, lobby, 'INVALID_INPUT', 'Send valid JSON.');
        return;
      }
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
          [
            'state.sync',
            'clock.ping',
            'session.stay',
            'lobby.configure',
            'match.start',
            'match.rematch',
            'lobby.return',
            'pictures.appoint',
            'pictures.confirm',
            'pictures.clear',
            'pictures.ready',
            'seeker.guess',
            'seeker.view',
            'clock.observed',
            'hider.update',
            'hider.pose',
            'hider.flip',
            'hider.switch',
          ].includes(String(input.type));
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
      const lobbyCommand =
        action.type === 'lobby.configure' || action.type === 'match.start';
      if (
        action.type !== 'state.sync' &&
        action.matchId !== (lobbyCommand ? null : lobby.matchId) &&
        !(
          action.type === 'match.rematch' &&
          this.store.actionReply(seat.player_id, action.matchId, action.id)
        ) &&
        !(
          action.type === 'lobby.return' &&
          lobby.matchId === null &&
          this.store.actionReply(seat.player_id, action.matchId, action.id)
        )
      ) {
        if (action.type === 'seeker.guess') await this.settle(lobby, at);
        this.reject(
          socket,
          lobby,
          'STALE_MATCH',
          'This action refers to an old match.',
          action.id,
        );
        return;
      }
      const cached = this.store.actionReply(
        seat.player_id,
        action.matchId ?? '',
        action.id,
      );
      if (cached) {
        if (action.type === 'seeker.guess') await this.settle(lobby, at);
        if (cached.request_json !== JSON.stringify(action)) {
          this.reject(
            socket,
            lobby,
            'ID_CONFLICT',
            'Use a fresh action ID.',
            action.id,
          );
          return;
        }
        const reply = serverEventSchema.parse(
          JSON.parse(cached.reply_json) as unknown,
        );
        if (
          (action.type === 'match.start' ||
            action.type === 'match.rematch' ||
            action.type === 'lobby.return') &&
          reply.type === 'action.ack' &&
          reply.matchId !== lobby.matchId
        ) {
          this.reject(
            socket,
            lobby,
            'STALE_MATCH',
            'This start belongs to an earlier match.',
            action.id,
          );
          return;
        }
        socket.send(cached.reply_json);
        return;
      }
      const confirmation = this.store.confirmation(seat.player_id, action.id);
      if (confirmation && action.type !== 'session.stay') {
        if (action.type === 'seeker.guess') await this.settle(lobby, at);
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
            lobby.matchViewFor(seat.player_id),
            at,
            action.id,
          );
          break;
        case 'clock.ping':
          this.send(
            socket,
            lobby,
            'clock.pong',
            { probeId: probe(socket, at) },
            at,
            action.id,
          );
          break;
        case 'clock.observed':
          observe(socket, action.data.probeId, at);
          this.send(socket, lobby, 'action.ack', {}, at, action.id);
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
              confirmation: {
                player_id: seat.player_id,
                action_id: action.id,
                idle_expires_at: seat.idle_expires_at,
                absolute_expires_at: seat.absolute_expires_at,
              },
            },
          );
          await this.schedule(lobby);
          this.status(socket, lobby, seat, at, action.id);
          break;
        }
        case 'lobby.configure':
        case 'match.start':
        case 'match.rematch':
        case 'lobby.return':
        case 'pictures.appoint':
        case 'pictures.confirm':
        case 'pictures.clear':
        case 'pictures.ready':
        case 'seeker.guess':
        case 'hider.update':
        case 'hider.flip':
        case 'hider.switch':
        case 'hider.pose':
        case 'seeker.view':
          await this.applyCommand(socket, lobby, seat, action, at);
          break;
        default: {
          const exhaustive: never = action;
          return exhaustive;
        }
      }
    }, socket);
  }

  private async applyCommand(
    socket: WebSocket,
    lobby: Lobby,
    seat: StoredSeat,
    action: Extract<
      LobbyAction,
      {
        type:
          | 'lobby.configure'
          | 'match.start'
          | 'match.rematch'
          | 'lobby.return'
          | 'pictures.appoint'
          | 'pictures.confirm'
          | 'pictures.clear'
          | 'pictures.ready'
          | 'seeker.guess'
          | 'seeker.view'
          | 'hider.update'
          | 'hider.pose'
          | 'hider.flip'
          | 'hider.switch';
      }
    >,
    at: number,
  ): Promise<void> {
    const before = lobby.checkpoint().revision;
    const oldPhase = lobby.phase;
    const oldWinner = lobby.checkpoint().match?.winner ?? null;
    const previouslyVisible = new Set(
      this.activeConnections()
        .filter(
          ({ connection }) =>
            lobby.matchViewFor(connection.playerId).hiders.length > 0,
        )
        .map(({ connection }) => connection.playerId),
    );
    const seats = this.store.seats();
    const expired =
      action.type === 'seeker.guess'
        ? seats
            .filter((s) => !s.expired && expiryOf(s) <= at)
            .sort((a, b) => expiryOf(a) - expiryOf(b))
        : [];
    for (const s of expired) {
      lobby.expireSession(s.player_id, expiryOf(s));
      s.expired = 1;
      s.generation = null;
    }
    let guessResult: {
      outcome: 'find' | 'miss';
      caughtId: string | null;
      cooldownUntil: number | null;
    } | null = null;
    let failure: WireError | null = null;
    try {
      switch (action.type) {
        case 'lobby.configure':
          lobby.configure(
            seat.player_id,
            action.data.seekerSlots,
            action.data.hiderSlots,
            at,
            action.data.timers,
          );
          break;
        case 'match.start':
        case 'match.rematch': {
          await this.syncAdmission(lobby, true);
          const candidate = Lobby.restore(
              lobby.checkpoint(),
              serverRandom,
              PRESETS,
            ),
            matchId = crypto.randomUUID();
          if (action.type === 'match.start')
            candidate.start(
              seat.player_id,
              action.data.expectedRevision,
              matchId,
              at,
            );
          else
            candidate.rematch(
              seat.player_id,
              action.data.expectedRevision,
              matchId,
              at,
            );
          const state = candidate.checkpoint();
          const { hidingMs, searchMs } = state.match!.timers;
          const decision = await this.reserveAdmission({
            roomId: state.roomId,
            key: matchId,
            kind: 'match',
            revision: state.revision,
            cost: completionCost(
              state.players.length,
              state.hiderSlots!,
              hidingMs + searchMs,
            ),
          });
          if (!decision.ok)
            failure = {
              code: decision.code,
              message: decision.message,
              retryAfterMs: decision.retryAfterMs,
            };
          else lobby = candidate;
          break;
        }
        case 'lobby.return':
          lobby.returnToLobby(seat.player_id, at);
          break;
        case 'pictures.appoint':
          lobby.appoint(seat.player_id, action.data.playerId, at);
          break;
        case 'pictures.clear':
          lobby.clearPicture(seat.player_id, action.data.slot, at);
          break;
        case 'pictures.confirm':
          lobby.confirm(seat.player_id, at);
          break;
        case 'pictures.ready':
          lobby.ready(seat.player_id, at);
          break;
        case 'hider.switch':
          lobby.switchPicture(seat.player_id, action.data.slot, at);
          break;
        case 'hider.flip':
          lobby.flip(seat.player_id, at);
          break;
        case 'hider.pose':
          lobby.changePose(
            seat.player_id,
            action.data.pose,
            action.data.expectedPoseRevision,
            at,
          );
          break;
        case 'hider.update':
          if (++this.countTraffic(seat.player_id, at).updates > 20) {
            failure = {
              code: 'RATE_LIMITED',
              message: 'Wait before sending more Hider updates.',
              retryAfterMs: Math.max(
                1,
                this.countTraffic(seat.player_id, at).until - at,
              ),
            };
            break;
          }
          lobby.updateHider(seat.player_id, action.data, at);
          break;
        case 'seeker.view':
          lobby.viewPicture(seat.player_id, action.data.slot, at);
          break;
        case 'seeker.guess':
          guessResult = lobby.guess(
            seat.player_id,
            action.data,
            estimateGuess(socket, at),
            at,
          );
          break;
        default: {
          const exhaustive: never = action;
          return exhaustive;
        }
      }
    } catch (error: unknown) {
      if (!(error instanceof LobbyError) && !(error instanceof HttpError))
        throw error;
      failure = httpErrorSchema.parse(await errorResponse(error).json()).error;
    }
    const changed = lobby.checkpoint().revision !== before;
    const warned =
      changed &&
      !failure &&
      action.type !== 'pictures.ready' &&
      seat.idle_warning_for === seat.idle_expires_at;
    if (changed && !failure && action.type !== 'pictures.ready') {
      seat.idle_expires_at = at + IDLE_LIFETIME_MS;
      seat.idle_warning_for = null;
    }
    const envelope = {
      matchId: lobby.matchId,
      revision: lobby.checkpoint().revision,
      serverAt: at,
      replyTo: action.id,
    };
    const reply: ServerEvent = failure
      ? { ...envelope, type: 'error', data: failure }
      : guessResult
        ? { ...envelope, type: 'guess.result', data: guessResult }
        : { ...envelope, type: 'action.ack', data: {} };
    const replyJson = JSON.stringify(reply);
    try {
      this.store.commit(
        lobby,
        seats.map((stored) =>
          stored.player_id === seat.player_id ? seat : stored,
        ),
        {
          movement: action.type === 'hider.update' && !failure,
          reply: {
            player_id: seat.player_id,
            scope: action.matchId ?? '',
            action_id: action.id,
            request_json: JSON.stringify(action),
            reply_json: replyJson,
          },
        },
      );
    } catch {
      // transactionSync rolled back. Discard this local decision and reconnect
      // from durable state without breaking the room's concurrency gate.
      socket.close(1011, 'Could not save action. Reconnect to restore state.');
      await this.ctx.storage.setAlarm(Date.now() + 1000);
      return;
    }
    await this.schedule(lobby);
    for (const s of expired)
      for (const ws of this.ctx.getWebSockets(s.player_id))
        ws.close(4001, 'Guest session expired');
    this.publishSoundCues(lobby);
    if (guessResult?.caughtId) {
      const target = lobby
        .checkpoint()
        .match?.hiders.find((h) => h.playerId === guessResult.caughtId);
      if (target)
        for (const { socket: ws, connection } of this.activeConnections())
          if (previouslyVisible.has(connection.playerId))
            this.send(
              ws,
              lobby,
              'hider.caught',
              {
                playerId: target.playerId,
                slot: target.slot,
                x: target.x,
                y: target.y,
              },
              at,
            );
    }
    if (changed)
      this.publish(
        lobby,
        oldWinner === null && lobby.checkpoint().match?.winner
          ? 'ended'
          : action.type === 'match.start' || action.type === 'match.rematch'
            ? 'started'
            : oldPhase !== lobby.phase || action.type === 'pictures.confirm'
              ? 'phase'
              : action.type === 'pictures.appoint'
                ? 'pictures'
                : 'room',
        oldPhase === 'loading' ? 'NO_READY_SEEKER' : 'NO_CONNECTED_SEEKER',
      );
    socket.send(replyJson);
    if (warned) this.status(socket, lobby, seat, at);
  }

  private countTraffic(playerId: string, at: number) {
    for (const [id, value] of this.traffic)
      if (at >= value.until) this.traffic.delete(id);
    let traffic = this.traffic.get(playerId);
    if (!traffic || at >= traffic.until) {
      traffic = {
        until: Math.floor(at / 1000) * 1000 + 1000,
        messages: 0,
        updates: 0,
      };
      this.traffic.set(playerId, traffic);
    }
    return traffic;
  }
  override webSocketClose(socket: WebSocket, code: number): Promise<void> {
    const at = Date.now();
    return this.serialized(async () => {
      socket.close(code === 1005 || code === 1006 ? 1000 : code);
      await this.disconnect(socket, at);
    }, socket);
  }
  override webSocketError(socket: WebSocket): Promise<void> {
    const at = Date.now();
    return this.serialized(async () => {
      socket.close(1011, 'Connection interrupted');
      await this.disconnect(socket, at);
    }, socket);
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
