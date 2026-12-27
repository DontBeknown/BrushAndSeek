import { completionCost } from '../src/admission/admission-coordinator';
import { seatSchema } from '@brush-and-seek/protocol';
import { env } from 'cloudflare:workers';
import { SELF, runInDurableObject } from 'cloudflare:test';
import { afterEach, expect, it, vi } from 'vitest';
import { createGuest, joinGuest, connect, origin } from './guests';
import { fixture, sync, command, at } from './match-fixture';
it('20: reserve movement alarms and replay cleanup for the configured round length', () => {
  const baseline = completionCost(6, 4);
  expect(completionCost(6, 4, 60000).writes).toBeLessThan(baseline.writes);
  expect(completionCost(6, 4, 360000)).toEqual({
    requests: baseline.requests + (6 + 20) * 150,
    duration: baseline.duration + 150 / 8,
    writes: baseline.writes + 150 * (20 * (5 * 4 + 2) + 6 * 6),
  });
});
const coordinator = () => env.ADMISSION.getByName('global');
afterEach(() => vi.restoreAllMocks());
async function configure(values: Record<string, string>) {
  await runInDurableObject(coordinator(), (instance) => {
    Object.assign(instance, { env: { ...env, ...values } });
  });
}
it.each([
  [2, 210000, true],
  [6, 60000, true],
  [6, 210000, false],
  [6, 360000, false],
] as const)(
  '20: private allocation for %i seats and %i ms',
  async (seats, ms, expected) => {
    await configure({
      DAILY_WRITES: '70000',
      DAILY_REQUESTS: '70000',
      DAILY_DURATION: '9000',
    });
    const result = await coordinator().reserve({
      roomId: 'test-room',
      key: 'test-match',
      kind: 'match',
      revision: 1,
      cost: completionCost(seats, seats === 2 ? 1 : 4, ms),
    });
    expect(result.ok).toBe(expected);
    expect(await held('match')).toBe(Number(expected));
  },
);
async function held(kind: string) {
  return runInDurableObject(
    coordinator(),
    (_instance, state) =>
      state.storage.sql
        .exec<{ n: number }>(
          'SELECT COUNT(*) AS n FROM holds WHERE kind = ?',
          kind,
        )
        .one().n,
  );
}

it('17/I08: concurrent seats respect the cap and an authenticated replacement reserves nothing extra', async () => {
  await configure({ PLAYER_CAP: '2' });
  const guests = await Promise.all([createGuest('A'), createGuest('B')]);
  expect(await held('seat')).toBe(2);
  const denied = await SELF.fetch(origin + '/api/v1/rooms', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'C' }),
  });
  expect(denied.status).toBe(503);
  expect(await denied.json()).toMatchObject({
    error: { code: 'CAPACITY_LIMIT', retryAfterMs: 30000 },
  });
  const first = await connect(guests[0]!);
  const replacement = await connect(guests[0]!);
  expect((await sync(replacement)).room.selfId).toBe(guests[0]!.seat.playerId);
  expect(await held('seat')).toBe(2);
  first.socket.close(1000);
});

it('17/I08: simultaneous projected matches reserve remaining quota atomically', async () => {
  await configure({
    DAILY_REQUESTS: '1000000',
    DAILY_DURATION: '1000000',
    DAILY_WRITES: '1000000',
  });
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      coordinator().reserve({
        kind: 'match',
        roomId: 'ROOM',
        key: 'm' + i,
        revision: 1,
        cost: { requests: 200000, duration: 0, writes: 0 },
      }),
    ),
  );
  expect(results.filter((r) => r.ok)).toHaveLength(4);
  expect(await held('match')).toBe(4);
  const index = results.findIndex((r) => r.ok);
  expect(
    (
      await coordinator().reserve({
        kind: 'match',
        roomId: 'ROOM',
        key: 'm' + index,
        revision: 1,
        cost: { requests: 200000, duration: 0, writes: 0 },
      })
    ).ok,
  ).toBe(true);
  await coordinator().release('ROOM');
  await coordinator().release('ROOM');
  expect(await held('match')).toBe(0);
  expect(
    (
      await coordinator().reserve({
        kind: 'seat',
        roomId: 'ROOM',
        key: 'late',
        revision: 2,
      })
    ).ok,
  ).toBe(false);
});

for (const metric of ['requests', 'duration', 'writes'] as const)
  it.each([799, 800, 900])(
    '17: ' +
      metric +
      ' at %i/1000 applies the 80/90 policy and completion projection',
    async (used) => {
      await configure({
        DAILY_REQUESTS: '1000',
        DAILY_DURATION: '1000',
        DAILY_WRITES: '1000',
      });
      await runInDurableObject(coordinator(), (_instance, state) => {
        state.storage.sql.exec(
          'INSERT INTO usage VALUES (?, ?)',
          new Date().toISOString().slice(0, 10),
          JSON.stringify({
            requests: 0,
            duration: 0,
            writes: 0,
            [metric]: used,
          }),
        );
      });
      const decision = await coordinator().reserve({
        kind: 'match',
        roomId: 'ROOM',
        key: 'projected',
        revision: 1,
        cost: { requests: 0, duration: 0, writes: 0, [metric]: 80 },
      });
      expect(decision.ok).toBe(used < 900);
      const blocked = await coordinator().reserve({
        kind: 'match',
        roomId: 'OTHER',
        key: 'over',
        revision: 1,
        cost: { requests: 0, duration: 0, writes: 0, [metric]: 100 },
      });
      expect(blocked.ok).toBe(false);
    },
  );

it('17: UTC rollover keeps live reservations and does not recount cumulative usage', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2030-06-01T23:59:59Z'));
  await configure({ PLAYER_CAP: '1' });
  await coordinator().reserve({
    kind: 'seat',
    roomId: 'ROOM',
    key: 'seat',
    revision: 1,
  });
  const report = {
    roomId: 'ROOM',
    revision: 1,
    seats: ['seat'],
    matchId: null,
    epoch: 'epoch',
    totals: { requests: 10, writes: 20, duration: 5 },
  };
  await coordinator().sync(report);
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2030-06-02T00:00:00Z'));
  await coordinator().sync(report);
  expect(
    (
      await coordinator().reserve({
        kind: 'seat',
        roomId: 'OTHER',
        key: 'extra',
        revision: 1,
      })
    ).ok,
  ).toBe(false);
  expect(await held('seat')).toBe(1);
  await runInDurableObject(coordinator(), (_instance, state) => {
    const counters = JSON.parse(
      state.storage.sql
        .exec<{ counters: string }>(
          'SELECT counters FROM usage WHERE day = ?',
          '2030-06-02',
        )
        .one().counters,
    ) as { requests: number; writes: number };
    expect(counters.requests).toBeLessThan(10);
    expect(counters.writes).toBeLessThan(20);
  });
});

it('17: source budgets reject the sixth creation and reset at the minute boundary', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(at);
  for (let i = 0; i < 6; i++)
    expect(
      (await coordinator().allowSource({ source: 'fixture', kind: 'create' }))
        .ok,
    ).toBe(i < 5);
  vi.spyOn(Date, 'now').mockReturnValue(at + 59999);
  expect(
    await coordinator().allowSource({ source: 'fixture', kind: 'create' }),
  ).toMatchObject({ ok: false, retryAfterMs: 1 });
  vi.spyOn(Date, 'now').mockReturnValue(at + 60000);
  expect(
    (await coordinator().allowSource({ source: 'fixture', kind: 'create' })).ok,
  ).toBe(true);
});

it('17: failed local seat persistence releases the exact pending reservation', async () => {
  const host = await createGuest();
  await runInDurableObject(
    env.ROOMS.getByName(host.seat.roomId),
    (_instance, state) => {
      state.storage.sql.exec(
        "CREATE TRIGGER fail_join BEFORE INSERT ON seats WHEN NEW.display_name = 'Fail' BEGIN SELECT RAISE(ABORT, 'join failure'); END",
      );
    },
  );
  const response = await joinGuest(host.seat.roomId, 'Fail');
  expect(response.status).toBe(503);
  await response.arrayBuffer();
  expect(await held('seat')).toBe(1);
  await runInDurableObject(
    env.ROOMS.getByName(host.seat.roomId),
    (_instance, state) =>
      expect(
        state.storage.sql.exec('SELECT * FROM admission_intents').toArray(),
      ).toHaveLength(0),
  );
});

it('17: a quota-rejected start leaves Lobby and role history unchanged', async () => {
  const host = await createGuest(),
    other = await joinGuest(host.seat.roomId, 'B');
  const cookie = other.headers.get('Set-Cookie')!.split(';')[0]!,
    seat = seatSchema.parse(await other.json());
  const a = await connect(host);
  await connect({ seat, cookie });
  await configure({ DAILY_WRITES: '1000' });
  const view = await sync(a);
  expect(
    await command(
      a,
      {
        type: 'match.start',
        id: 'budget-start',
        matchId: null,
        data: { expectedRevision: view.room.revision },
      },
      'error',
    ),
  ).toMatchObject({ data: { code: 'UNAVAILABLE' } });
  expect((await sync(a)).room.phase).toBe('lobby');
  expect(await held('match')).toBe(0);
});

it('17/I09: incoming retries count toward the seat budget and sustained excess closes the socket', async () => {
  const f = await fixture(),
    connection = f.connections[0]!;
  vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
  const closed = new Promise<number>((resolve) =>
    connection.socket.addEventListener('close', (e) => resolve(e.code)),
  );
  // Include queued frames beyond the 63rd message that closes the socket.
  for (let i = 0; i < 66; i++)
    connection.socket.send(
      JSON.stringify({
        type: 'clock.ping',
        id: 'burst-' + i,
        matchId: f.matchId,
        data: {},
      }),
    );
  expect(await connection.next('error')).toMatchObject({
    data: { code: 'RATE_LIMITED', retryAfterMs: 1000 },
  });
  expect(await closed).toBe(1008);
});

it('17/I09: oversized binary frames close with 1009 before JSON processing', async () => {
  const f = await fixture(),
    connection = f.connections[0]!;
  const closed = new Promise<number>((resolve) =>
    connection.socket.addEventListener('close', (e) => resolve(e.code)),
  );
  connection.socket.send(new Uint8Array(16385).buffer);
  expect(await closed).toBe(1009);
});

it('17/I09: failed joins and upgrades share a bounded source budget with redacted diagnostics', async () => {
  await configure({ SOURCE_ATTEMPT_LIMIT: '2' });
  const log = vi.spyOn(console, 'info').mockImplementation(() => {});
  for (let i = 0; i < 2; i++) {
    const response = await joinGuest('MISSING', 'Private fixture');
    expect(response.status).toBe(404);
    await response.arrayBuffer();
  }
  const response = await SELF.fetch(origin + '/api/v1/rooms/MISSING/socket', {
    headers: {
      Origin: origin,
      Upgrade: 'websocket',
      'Sec-WebSocket-Protocol': 'brush-and-seek.v1',
    },
  });
  expect(response.status).toBe(429);
  expect(response.headers.get('Retry-After')).toBeTruthy();
  await response.arrayBuffer();
  expect(log).toHaveBeenCalled();
  for (const [line] of log.mock.calls) {
    expect(Object.keys(JSON.parse(String(line))).sort()).toEqual([
      'at',
      'code',
      'correlationId',
      'operation',
      'sizeBucket',
    ]);
    expect(String(line)).not.toMatch(
      /MISSING|Private|cookie|https|position|stroke/i,
    );
  }
});

it('17: rejected new Hider updates consume the separate 20 per second budget', async () => {
  const f = await fixture(),
    connection = f.connections.find((_, i) => !f.seekers.includes(i))!;
  vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
  for (let i = 0; i < 21; i++) {
    const reply = await command(
      connection,
      {
        type: 'hider.update',
        id: 'gap-' + i,
        matchId: f.matchId,
        data: { seq: 100 + i, move: [0, 0], strokes: [] },
      },
      'error',
    );
    expect(reply).toMatchObject({
      data: { code: i < 20 ? 'SEQ_GAP' : 'RATE_LIMITED' },
    });
  }
});
