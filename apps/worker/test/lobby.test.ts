import { SELF, runInDurableObject, evictDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';
import {
  seatSchema,
  roomViewSchema,
  serverEventSchema,
  SOCKET_PROTOCOL,
} from '@brush-and-seek/protocol';
import type { Seat, ServerEvent } from '@brush-and-seek/protocol';

const origin = 'https://localhost:8787';
const sockets: WebSocket[] = [];
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.close();
});

type Guest = { seat: Seat; cookie: string };
async function createGuest(displayName = 'Nok'): Promise<Guest> {
  const response = await SELF.fetch(`${origin}/api/v1/rooms`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  expect(response.status).toBe(201);
  const seat = seatSchema.parse(await response.json());
  const cookie = response.headers.get('Set-Cookie')?.split(';')[0];
  if (!cookie) throw new Error('Guest cookie was not issued');
  return { seat, cookie };
}
async function joinGuest(roomId: string, displayName: string, cookie?: string) {
  return SELF.fetch(`${origin}/api/v1/rooms/${roomId}/join`, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify({ displayName }),
  });
}
async function connect(guest: Guest) {
  const response = await SELF.fetch(
    `${origin}/api/v1/rooms/${guest.seat.roomId}/socket`,
    {
      headers: {
        Origin: origin,
        Cookie: guest.cookie,
        Upgrade: 'websocket',
        'Sec-WebSocket-Protocol': SOCKET_PROTOCOL,
      },
    },
  );
  expect(response.status).toBe(101);
  const socket = response.webSocket;
  if (!socket) throw new Error('Socket upgrade missing');
  sockets.push(socket);
  const frames: ServerEvent[] = [];
  const pending: Array<{
    type: ServerEvent['type'];
    resolve: (frame: ServerEvent) => void;
  }> = [];
  socket.addEventListener('message', (event) => {
    const frame = serverEventSchema.parse(JSON.parse(String(event.data)));
    frames.push(frame);
    const index = pending.findIndex((wait) => wait.type === frame.type);
    if (index >= 0) pending.splice(index, 1)[0]?.resolve(frame);
  });
  socket.accept();
  return {
    socket,
    frames,
    next(type: ServerEvent['type']): Promise<ServerEvent> {
      const found = frames.find((frame) => frame.type === type);
      if (found) return Promise.resolve(found);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`No ${type} received`)),
          1500,
        );
        pending.push({
          type,
          resolve: (frame) => {
            clearTimeout(timer);
            resolve(frame);
          },
        });
      });
    },
  };
}

describe('I01 Guest Lobby public HTTP interface', () => {
  it('creates a private, room-scoped seat', async () => {
    const response = await SELF.fetch(`${origin}/api/v1/rooms`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'นก' }),
    });
    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Set-Cookie')).toMatch(
      /guest=.+; Path=\/api\/v1\/rooms\/[A-Z0-9]+; Secure; HttpOnly; SameSite=Strict/,
    );
    expect(await response.json()).toMatchObject({
      roomId: expect.any(String),
      playerId: expect.any(String),
      hostPlayerId: expect.any(String),
      expiresAt: expect.any(Number),
    });
  });

  it.each([null, 'https://elsewhere.example', `${origin}.evil.example`])(
    'rejects an untrusted write Origin (%s)',
    async (requestOrigin) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (requestOrigin) headers.Origin = requestOrigin;
      const response = await SELF.fetch(`${origin}/api/v1/rooms`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ displayName: 'Nok' }),
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({
        error: { code: 'ORIGIN_DENIED' },
      });
    },
  );

  it('restores the original seat twice at six-seat capacity without changing its name', async () => {
    const host = await createGuest();
    for (let index = 1; index < 6; index++)
      expect((await joinGuest(host.seat.roomId, `Guest ${index}`)).status).toBe(
        201,
      );
    expect((await joinGuest(host.seat.roomId, 'Overflow')).status).toBe(409);
    for (let retry = 0; retry < 2; retry++) {
      const response = await joinGuest(
        host.seat.roomId,
        'Rename attempt',
        host.cookie,
      );
      expect(response.status).toBe(200);
      expect(seatSchema.parse(await response.json())).toEqual(host.seat);
    }
    const response = await SELF.fetch(
      `${origin}/api/v1/rooms/${host.seat.roomId}`,
      { headers: { Cookie: host.cookie } },
    );
    const view = roomViewSchema.parse(await response.json());
    expect(view.players).toHaveLength(6);
    expect(view.players[0]?.displayName).toBe('Nok');
  });

  it('serializes competing joins for the last seat in SQLite', async () => {
    const host = await createGuest();
    for (let index = 1; index < 5; index++)
      await joinGuest(host.seat.roomId, `Guest ${index}`);
    const responses = await Promise.all([
      joinGuest(host.seat.roomId, 'A'),
      joinGuest(host.seat.roomId, 'B'),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const count = await runInDurableObject(
      env.ROOMS.getByName(host.seat.roomId),
      (_instance, state) =>
        state.storage.sql
          .exec<{ total: number }>('SELECT COUNT(*) AS total FROM seats')
          .one().total,
    );
    expect(count).toBe(6);
  });

  it('rejects another room’s cookie on reads, joins and upgrades without allocating a seat', async () => {
    const first = await createGuest();
    const second = await createGuest('Mali');
    const url = `${origin}/api/v1/rooms/${second.seat.roomId}`;
    expect(
      (await SELF.fetch(url, { headers: { Cookie: first.cookie } })).status,
    ).toBe(401);
    expect(
      (await joinGuest(second.seat.roomId, 'Imposter', first.cookie)).status,
    ).toBe(401);
    expect(
      (
        await SELF.fetch(`${url}/socket`, {
          headers: {
            Cookie: first.cookie,
            Origin: origin,
            Upgrade: 'websocket',
            'Sec-WebSocket-Protocol': SOCKET_PROTOCOL,
          },
        })
      ).status,
    ).toBe(401);
    const own = await SELF.fetch(url, { headers: { Cookie: second.cookie } });
    expect(roomViewSchema.parse(await own.json()).players).toHaveLength(1);
  });

  it('authenticates private reads and rejects invalid upgrades before accepting a socket', async () => {
    const host = await createGuest();
    const url = `${origin}/api/v1/rooms/${host.seat.roomId}`;
    expect((await SELF.fetch(url)).status).toBe(401);
    for (const requestOrigin of ['', 'https://elsewhere.example']) {
      const denied = await SELF.fetch(`${url}/socket`, {
        headers: {
          Cookie: host.cookie,
          Origin: requestOrigin,
          Upgrade: 'websocket',
          'Sec-WebSocket-Protocol': SOCKET_PROTOCOL,
        },
      });
      expect(denied.status).toBe(403);
      expect(denied.webSocket).toBeNull();
    }
    expect(
      (
        await SELF.fetch(`${url}/socket`, {
          headers: {
            Cookie: host.cookie,
            Origin: origin,
            Upgrade: 'websocket',
            'Sec-WebSocket-Protocol': 'wrong.v1',
          },
        })
      ).status,
    ).toBe(400);
  });

  it('publishes recipient-specific rosters and keeps session digests out of socket frames', async () => {
    const host = await createGuest();
    const first = await connect(host);
    expect((await first.next('state.snapshot')).data).toMatchObject({
      room: { selfId: host.seat.playerId },
    });
    const joined = await joinGuest(host.seat.roomId, 'Mali');
    const cookie = joined.headers.get('Set-Cookie')?.split(';')[0];
    if (!cookie) throw new Error('Guest cookie missing');
    const guest: Guest = {
      seat: seatSchema.parse(await joined.json()),
      cookie,
    };
    const second = await connect(guest);
    const snapshot = await second.next('state.snapshot');
    expect(snapshot.data).toMatchObject({
      room: {
        selfId: guest.seat.playerId,
        players: [
          { playerId: host.seat.playerId, connected: true },
          { playerId: guest.seat.playerId, connected: true },
        ],
      },
      hiders: [],
    });
    const rows = await runInDurableObject(
      env.ROOMS.getByName(host.seat.roomId),
      (_instance, state) =>
        state.storage.sql
          .exec<{ token_digest: string }>('SELECT token_digest FROM seats')
          .toArray(),
    );
    const serialized = JSON.stringify([...first.frames, ...second.frames]);
    for (const row of rows)
      expect(serialized.includes(row.token_digest)).toBe(false);
    expect(serialized.includes(host.cookie.split('=')[1] ?? 'missing')).toBe(
      false,
    );
    expect(serialized.includes('idleExpiresAt')).toBe(true);
    second.socket.send(
      JSON.stringify({
        type: 'state.sync',
        id: 'sync-1',
        matchId: 'old-match',
        data: {},
      }),
    );
    second.socket.send(
      JSON.stringify({
        type: 'clock.ping',
        id: 'ping-1',
        matchId: 'old-match',
        data: {},
      }),
    );
    const rejection = await second.next('error');
    expect(rejection).toMatchObject({
      replyTo: 'ping-1',
      data: { code: 'STALE_MATCH' },
    });
    expect(
      second.frames.some(
        (frame) =>
          frame.type === 'state.snapshot' && frame.replyTo === 'sync-1',
      ),
    ).toBe(true);
  });

  it('keeps seats and token digests in SQLite across room eviction', async () => {
    const host = await createGuest();
    await evictDurableObject(env.ROOMS.getByName(host.seat.roomId));
    const returning = await joinGuest(host.seat.roomId, 'Changed', host.cookie);
    expect(returning.status).toBe(200);
    expect(seatSchema.parse(await returning.json())).toEqual(host.seat);
    const stored = await runInDurableObject(
      env.ROOMS.getByName(host.seat.roomId),
      (_instance, state) =>
        state.storage.sql
          .exec<{ token_digest: string }>('SELECT token_digest FROM seats')
          .one(),
    );
    expect(stored.token_digest).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.token_digest).not.toBe(host.cookie.split('=')[1]);
  });

  it.each([
    ['idle', -1],
    ['idle', 0],
    ['idle', 1],
    ['absolute', -1],
    ['absolute', 0],
    ['absolute', 1],
  ] as const)(
    'checks %s expiry at the deadline boundary offset %i',
    async (deadline, offsetMs) => {
      const host = await createGuest();
      const deadlineAt = 2_000_000_000_000;
      await runInDurableObject(
        env.ROOMS.getByName(host.seat.roomId),
        (_instance, state) => {
          state.storage.sql.exec(
            'UPDATE seats SET idle_expires_at = ?, absolute_expires_at = ?',
            deadline === 'idle' ? deadlineAt : deadlineAt + 60_000,
            deadline === 'absolute' ? deadlineAt : deadlineAt + 60_000,
          );
        },
      );
      // Supplying server time through the runtime clock keeps authentication tests on the real route.
      const { vi } = await import('vitest');
      vi.spyOn(Date, 'now').mockReturnValue(deadlineAt + offsetMs);
      try {
        const response = await SELF.fetch(
          `${origin}/api/v1/rooms/${host.seat.roomId}`,
          { headers: { Cookie: host.cookie } },
        );
        expect(response.status).toBe(offsetMs < 0 ? 200 : 401);
      } finally {
        vi.restoreAllMocks();
      }
    },
  );

  it('correlates a rejected command with its action ID and leaves the roster unchanged', async () => {
    const host = await createGuest();
    const connection = await connect(host);
    await connection.next('state.snapshot');
    connection.socket.send(
      JSON.stringify({
        type: 'clock.ping',
        id: 'bad-fields',
        matchId: null,
        data: { playerId: 'victim' },
      }),
    );
    expect(await connection.next('error')).toMatchObject({
      replyTo: 'bad-fields',
      data: { code: 'INVALID_INPUT' },
    });
    const response = await SELF.fetch(
      `${origin}/api/v1/rooms/${host.seat.roomId}`,
      { headers: { Cookie: host.cookie } },
    );
    expect(roomViewSchema.parse(await response.json()).players).toHaveLength(1);
  });

  it('rejects malformed names and unsupported API routes without serving the browser shell', async () => {
    const response = await SELF.fetch(`${origin}/api/v1/rooms`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: ' ', extra: true }),
    });
    expect(response.status).toBe(400);
    const unknown = await SELF.fetch(`${origin}/api/v1/missing`);
    expect(unknown.status).toBe(404);
    expect(unknown.headers.get('Content-Type')).toContain('application/json');
  });
});
