import {
  SELF,
  runDurableObjectAlarm,
  runInDurableObject,
  evictDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import { roomViewSchema, seatSchema } from '@brush-and-seek/protocol';
import { origin, createGuest, joinGuest, connect } from './guests';
import type { Guest } from './guests';
import { RoomStore } from '../src/storage/room-store';
import type { StoredSeat } from '../src/storage/room-store';

const startAt = 1_900_000_000_000;
afterEach(() => vi.restoreAllMocks());
function clock(at = startAt) {
  return vi.spyOn(Date, 'now').mockReturnValue(at);
}
async function room(guest: Guest) {
  const response = await SELF.fetch(
    `${origin}/api/v1/rooms/${guest.seat.roomId}`,
    { headers: { Cookie: guest.cookie } },
  );
  return roomViewSchema.parse(await response.json());
}
async function alarm(guest: Guest) {
  await runDurableObjectAlarm(env.ROOMS.getByName(guest.seat.roomId));
}
async function another(host: Guest, name = 'Mali'): Promise<Guest> {
  const response = await joinGuest(host.seat.roomId, name);
  expect(response.status).toBe(201);
  const cookie = response.headers.get('Set-Cookie')?.split(';')[0];
  if (!cookie) throw new Error('Missing seat cookie');
  return { seat: seatSchema.parse(await response.json()), cookie };
}

it('I01: a superseded socket cannot sync, confirm presence or disconnect the replacement', async () => {
  clock();
  const host = await createGuest();
  const first = await connect(host);
  await first.next('session.status');
  const stub = env.ROOMS.getByName(host.seat.roomId);
  const obsolete = await runInDurableObject(
    stub,
    (_instance, state) => state.getWebSockets()[0],
  );
  const second = await connect(host);
  await second.next('session.status');
  const deniedUpgrade = await SELF.fetch(
    `${origin}/api/v1/rooms/${host.seat.roomId}/socket`,
    {
      headers: {
        Origin: origin,
        Cookie: `guest=${'0'.repeat(64)}`,
        Upgrade: 'websocket',
        'Sec-WebSocket-Protocol': 'brush-seek.v1',
      },
    },
  );
  expect(deniedUpgrade.status).toBe(401);
  await runInDurableObject(stub, async (instance) => {
    if (!obsolete) throw new Error('Old socket missing');
    await instance.webSocketMessage(
      obsolete,
      JSON.stringify({
        type: 'session.stay',
        id: 'stale',
        matchId: null,
        data: {},
      }),
    );
    await instance.webSocketClose(obsolete, 1000);
  });
  second.socket.send(
    JSON.stringify({ type: 'clock.ping', id: 'live', matchId: null, data: {} }),
  );
  expect(await second.next('clock.pong', 'live')).toMatchObject({
    replyTo: 'live',
  });
  expect((await room(host)).players).toEqual([
    { playerId: host.seat.playerId, displayName: 'Nok', connected: true },
  ]);
});

it('I01: clears a revoked cookie before a later explicit fresh join', async () => {
  const time = clock();
  const host = await createGuest();
  const connection = await connect(host);
  await connection.next('session.status');
  const guest = await another(host);
  await connect(guest);
  await runInDurableObject(
    env.ROOMS.getByName(host.seat.roomId),
    (_instance, state) => {
      state.storage.sql.exec(
        'UPDATE seats SET idle_expires_at = ? WHERE player_id = ?',
        startAt + 10_000,
        host.seat.playerId,
      );
    },
  );
  time.mockReturnValue(startAt + 40_000);
  await alarm(host);
  const denied = await joinGuest(host.seat.roomId, 'Returning', host.cookie);
  expect(denied.status).toBe(401);
  expect(denied.headers.get('Set-Cookie')).toContain('Max-Age=0');
  expect((await joinGuest(host.seat.roomId, 'Returning')).status).toBe(201);
});

it('I01: rejects oversized and non-JSON leave requests without releasing the seat', async () => {
  clock();
  const host = await createGuest();
  for (const [contentType, body, expected] of [
    ['text/plain', '{}', 415],
    ['application/json', JSON.stringify({ excess: 'x'.repeat(2000) }), 413],
  ] as const) {
    const response = await SELF.fetch(
      `${origin}/api/v1/rooms/${host.seat.roomId}/leave`,
      {
        method: 'POST',
        headers: {
          Origin: origin,
          Cookie: host.cookie,
          'Content-Type': contentType,
        },
        body,
      },
    );
    expect(response.status).toBe(expected);
  }
  expect((await room(host)).players).toHaveLength(1);
});

it.each([-1, 0, 1])(
  'I02: sends an idle warning at its original boundary offset %i',
  async (offset) => {
    const time = clock();
    const host = await createGuest();
    const connection = await connect(host);
    await connection.next('session.status');
    const before = connection.frames.filter(
      (frame) => frame.type === 'session.status',
    ).length;
    time.mockReturnValue(startAt + 28 * 60_000 + offset);
    await alarm(host);
    connection.socket.send(
      JSON.stringify({
        type: 'clock.ping',
        id: 'barrier',
        matchId: null,
        data: {},
      }),
    );
    await connection.next('clock.pong', 'barrier');
    expect(
      connection.frames.filter((frame) => frame.type === 'session.status')
        .length - before,
    ).toBe(offset < 0 ? 0 : 1);
  },
);

it('I02: confirms once, persists the reply across eviction, and keeps the warning private', async () => {
  const time = clock();
  const host = await createGuest();
  const connection = await connect(host);
  const guest = await another(host);
  const observer = await connect(guest);
  await observer.next('session.status');
  connection.socket.send(
    JSON.stringify({
      type: 'session.stay',
      id: 'early',
      matchId: null,
      data: {},
    }),
  );
  expect(await connection.next('error', 'early')).toMatchObject({
    data: { code: 'INVALID_INPUT' },
  });
  time.mockReturnValue(startAt + 28 * 60_000);
  const command = JSON.stringify({
    type: 'session.stay',
    id: 'confirm-once',
    matchId: null,
    data: {},
  });
  connection.socket.send(command);
  const confirmed = await connection.next('session.status', 'confirm-once');
  expect(confirmed.data).toEqual({
    idleExpiresAt: startAt + 58 * 60_000,
    absoluteExpiresAt: startAt + 6 * 60 * 60_000,
  });
  const observerPrivate = observer.frames.filter(
    (frame) => frame.type === 'session.status',
  );
  expect(
    observerPrivate.every((frame) => frame.replyTo !== 'confirm-once'),
  ).toBe(true);
  await evictDurableObject(env.ROOMS.getByName(host.seat.roomId));
  time.mockReturnValue(startAt + 29 * 60_000);
  connection.socket.send(command);
  connection.socket.send(
    JSON.stringify({
      type: 'clock.ping',
      id: 'barrier',
      matchId: null,
      data: {},
    }),
  );
  await connection.next('clock.pong', 'barrier');
  const replies = connection.frames.filter(
    (frame) => frame.replyTo === 'confirm-once',
  );
  expect(replies).toHaveLength(2);
  expect(replies[1]?.data).toEqual(confirmed.data);
  const deadlines = await runInDurableObject(
    env.ROOMS.getByName(host.seat.roomId),
    (_instance, state) =>
      state.storage.sql
        .exec<{ idle_expires_at: number }>(
          'SELECT idle_expires_at FROM seats WHERE player_id = ?',
          host.seat.playerId,
        )
        .one(),
  );
  expect(deadlines.idle_expires_at).toBe(startAt + 58 * 60_000);
});

it.each(['idle', 'absolute'] as const)(
  'I02: closes a silent socket on %s expiry without granting extra time',
  async (kind) => {
    const time = clock();
    const host = await createGuest();
    const connection = await connect(host);
    await connection.next('session.status');
    const deadlineAt =
      kind === 'idle' ? startAt + 30 * 60_000 : startAt + 6 * 60 * 60_000;
    if (kind === 'absolute')
      await runInDurableObject(
        env.ROOMS.getByName(host.seat.roomId),
        (_instance, state) => {
          state.storage.sql.exec(
            'UPDATE seats SET idle_expires_at = ?',
            deadlineAt + 60_000,
          );
        },
      );
    const closed = new Promise<number>((resolve) =>
      connection.socket.addEventListener('close', (event) =>
        resolve(event.code),
      ),
    );
    time.mockReturnValue(deadlineAt);
    await alarm(host);
    expect(await closed).toBe(4001);
    const denied = await joinGuest(host.seat.roomId, 'Return', host.cookie);
    expect(denied.status).toBe(401);
  },
);

it('I01–I02: retains the empty roster through recovery, denies newcomers, and restores only on an authenticated socket', async () => {
  const time = clock();
  const host = await createGuest();
  const connection = await connect(host);
  await connection.next('session.status');
  const guest = await another(host);
  const second = await connect(guest);
  await second.next('session.status');
  connection.socket.close();
  second.socket.close();
  await vi.waitFor(async () => {
    expect(
      (await room(host)).players.every((player) => !player.connected),
    ).toBe(true);
  });
  const newcomer = await joinGuest(host.seat.roomId, 'Newcomer');
  expect(newcomer.status).toBe(409);
  await newcomer.arrayBuffer();
  time.mockReturnValue(startAt + 31_000);
  await alarm(host);
  expect((await room(host)).hostPlayerId).toBeNull();
  await evictDurableObject(env.ROOMS.getByName(host.seat.roomId));
  time.mockReturnValue(startAt + 299_999);
  expect(
    (await joinGuest(host.seat.roomId, 'Unchanged', guest.cookie)).status,
  ).toBe(200);
  expect((await joinGuest(host.seat.roomId, 'Still recovering')).status).toBe(
    409,
  );
  const returning = await connect(guest);
  expect((await returning.next('state.snapshot')).data).toMatchObject({
    room: { hostPlayerId: guest.seat.playerId },
  });
  time.mockReturnValue(startAt + 300_000);
  await alarm(host);
  expect((await room(guest)).players).toHaveLength(2);
  time.mockReturnValue(startAt + 329_999);
  await alarm(guest);
  expect((await room(guest)).players).toHaveLength(1);
  expect(
    (await joinGuest(host.seat.roomId, 'Old seat', host.cookie)).status,
  ).toBe(401);
});

it('I01: commits voluntary Host transfer and session revocation together', async () => {
  clock();
  const host = await createGuest();
  const connection = await connect(host);
  await connection.next('session.status');
  const guest = await another(host);
  const second = await connect(guest);
  await second.next('session.status');
  const response = await SELF.fetch(
    `${origin}/api/v1/rooms/${host.seat.roomId}/leave`,
    {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: host.cookie,
        'Content-Type': 'application/json',
      },
      body: '{}',
    },
  );
  expect(response.status).toBe(204);
  expect(response.headers.get('Set-Cookie')).toContain('Max-Age=0');
  expect(await room(guest)).toMatchObject({
    hostPlayerId: guest.seat.playerId,
    players: [{ playerId: guest.seat.playerId }],
  });
  expect(
    (await joinGuest(host.seat.roomId, 'Return', host.cookie)).status,
  ).toBe(401);
});

it.each([0, 1])(
  'I01: closes at Empty Lobby expiry +%i and removes private session data',
  async (offset) => {
    const time = clock();
    const host = await createGuest();
    const connection = await connect(host);
    await connection.next('session.status');
    connection.socket.close();
    await vi.waitFor(async () => {
      expect((await room(host)).players[0]?.connected).toBe(false);
    });
    time.mockReturnValue(startAt + 300_000 + offset);
    await alarm(host);
    expect(
      (await joinGuest(host.seat.roomId, 'Return', host.cookie)).status,
    ).toBe(404);
    expect((await joinGuest(host.seat.roomId, 'Newcomer')).status).toBe(404);
    const privateRows = await runInDurableObject(
      env.ROOMS.getByName(host.seat.roomId),
      (_instance, state) => ({
        released: new RoomStore(state.storage).closureReleased(),
        seats: state.storage.sql
          .exec<{ total: number }>('SELECT COUNT(*) AS total FROM seats')
          .one().total,
        replies: state.storage.sql
          .exec<{ total: number }>(
            'SELECT COUNT(*) AS total FROM confirmations',
          )
          .one().total,
      }),
    );
    expect(privateRows).toEqual({ seats: 0, replies: 0, released: true });
    await alarm(host);
  },
);

it('I01–I02: migrates ticket 01 SQLite without replacing the token digest or extending deadlines', async () => {
  clock();
  const host = await createGuest();
  await runInDurableObject(
    env.ROOMS.getByName(host.seat.roomId),
    (_instance, state) => {
      const oldRoom = state.storage.sql
        .exec<{ room_id: string; host_player_id: string; revision: number }>(
          'SELECT * FROM room',
        )
        .one();
      const oldSeat = state.storage.sql
        .exec<StoredSeat>('SELECT * FROM seats')
        .one();
      state.storage.sql.exec('DROP TABLE confirmations');
      state.storage.sql.exec('DROP TABLE seats');
      state.storage.sql.exec('DROP TABLE room');
      state.storage.sql.exec(
        'CREATE TABLE room (singleton INTEGER PRIMARY KEY, room_id TEXT NOT NULL, host_player_id TEXT, revision INTEGER NOT NULL)',
      );
      state.storage.sql.exec(
        'CREATE TABLE seats (player_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, join_order INTEGER NOT NULL UNIQUE, token_digest TEXT NOT NULL UNIQUE, idle_expires_at INTEGER NOT NULL, absolute_expires_at INTEGER NOT NULL, generation TEXT)',
      );
      state.storage.sql.exec(
        'INSERT INTO room VALUES (1, ?, ?, ?)',
        oldRoom.room_id,
        oldRoom.host_player_id,
        oldRoom.revision,
      );
      state.storage.sql.exec(
        'INSERT INTO seats VALUES (?, ?, ?, ?, ?, ?, ?)',
        oldSeat.player_id,
        oldSeat.display_name,
        oldSeat.join_order,
        oldSeat.token_digest,
        oldSeat.idle_expires_at,
        oldSeat.absolute_expires_at,
        oldSeat.generation,
      );
      const migrated = new RoomStore(state.storage);
      const lobby = migrated.load();
      if (!lobby) throw new Error('Migrated Lobby missing');
      migrated.commit(lobby, migrated.seats());
    },
  );
  const response = await joinGuest(host.seat.roomId, 'Unchanged', host.cookie);
  expect(response.status).toBe(200);
  expect(seatSchema.parse(await response.json())).toEqual(host.seat);
});
