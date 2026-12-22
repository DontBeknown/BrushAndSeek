import {
  SELF,
  runDurableObjectAlarm,
  runInDurableObject,
  evictDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import { PRESETS, seatSchema, viewSchema } from '@brush-and-seek/protocol';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { origin, createGuest, joinGuest, connect } from './guests';
import { RoomStore } from '../src/storage/room-store';

const at = 1_910_000_000_000;
afterEach(() => vi.restoreAllMocks());
type Connection = Awaited<ReturnType<typeof connect>>;
async function command(
  connection: Connection,
  action: LobbyAction,
  type: 'action.ack' | 'error' = 'action.ack',
) {
  connection.socket.send(JSON.stringify(action));
  return connection.next(type, action.id);
}
async function sync(connection: Connection) {
  const id = crypto.randomUUID();
  connection.socket.send(
    JSON.stringify({ type: 'state.sync', id, matchId: null, data: {} }),
  );
  return viewSchema.parse((await connection.next('state.snapshot', id)).data);
}
async function fixture(count = 2) {
  vi.spyOn(Date, 'now').mockReturnValue(at);
  const host = await createGuest(),
    guests = [host],
    connections = [await connect(host)];
  for (let index = 1; index < count; index++) {
    const response = await joinGuest(host.seat.roomId, `Guest ${index}`);
    const cookie = response.headers.get('Set-Cookie')!.split(';')[0]!;
    const guest = { seat: seatSchema.parse(await response.json()), cookie };
    guests.push(guest);
    connections.push(await connect(guest));
  }
  const first = connections[0]!;
  if (count === 6)
    await command(first, {
      type: 'lobby.configure',
      id: 'teams',
      matchId: null,
      data: { seekerSlots: 2, hiderSlots: 4 },
    });
  await command(first, {
    type: 'match.start',
    id: 'start',
    matchId: null,
    data: { expectedRevision: (await sync(first)).room.revision },
  });
  const initial = await sync(first),
    matchId = initial.room.matchId!;
  const seekers = initial.assignments
    .filter((p) => p.role === 'seeker')
    .map((p) => guests.findIndex((g) => g.seat.playerId === p.playerId));
  const picker = seekers[0]!;
  if (count === 6)
    await command(first, {
      type: 'pictures.appoint',
      id: 'appoint',
      matchId,
      data: { playerId: guests[picker]!.seat.playerId },
    });
  for (const [index, preset] of PRESETS.entries()) {
    const response = await SELF.fetch(
      `${origin}/api/v1/rooms/${host.seat.roomId}/matches/${matchId}/pictures/${index + 1}`,
      {
        method: 'PUT',
        headers: {
          Origin: origin,
          Cookie: guests[picker]!.cookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ presetId: preset.id }),
      },
    );
    expect(response.status).toBe(200);
    await response.arrayBuffer();
  }
  await command(connections[picker]!, {
    type: 'pictures.confirm',
    id: 'confirm',
    matchId,
    data: {},
  });
  for (const index of seekers)
    await command(connections[index]!, {
      type: 'pictures.ready',
      id: 'ready',
      matchId,
      data: {},
    });
  return {
    guests,
    connections,
    first,
    matchId,
    seekers,
    stub: env.ROOMS.get(env.ROOMS.idFromName(host.seat.roomId)),
  };
}

it.each([2, 6])(
  'I07: %i guests finish once, recover results and rematch with the same authenticated seats',
  async (count) => {
    const f = await fixture(count);
    const raw: string[] = [];
    f.first.socket.addEventListener('message', (event) =>
      raw.push(String(event.data)),
    );
    vi.spyOn(Date, 'now').mockReturnValue(at + 210_000);
    await runDurableObjectAlarm(f.stub);
    expect((await sync(f.first)).room.phase).toBe('settling');
    vi.spyOn(Date, 'now').mockReturnValue(at + 210_150);
    await runDurableObjectAlarm(f.stub);
    const reveal = await sync(f.first);
    expect(reveal).toMatchObject({
      room: { phase: 'reveal' },
      winner: 'hiders',
      deadlineAt: at + 220_150,
    });
    expect(reveal.hiders).toHaveLength(count === 6 ? 4 : 1);
    await runDurableObjectAlarm(f.stub);
    expect(
      f.first.frames.filter((event) => event.type === 'match.ended'),
    ).toHaveLength(1);
    vi.spyOn(Date, 'now').mockReturnValue(at + 220_150);
    await runDurableObjectAlarm(f.stub);
    expect((await sync(f.first)).hiders).toEqual([]);
    expect(
      f.first.frames.filter((event) => event.type === 'match.ended'),
    ).toHaveLength(1);
    for (const frame of raw) {
      expect(frame).not.toContain('historyRecorded');
      expect(frame).not.toContain('completedMatches');
      expect(frame).not.toContain('checkpoint');
    }
    await evictDurableObject(f.stub);
    // Replacement authenticates the original seat, with a fresh socket generation.
    const first = await connect(f.guests[0]!);
    const completed = await sync(first);
    expect(completed).toMatchObject({
      room: { phase: 'complete', matchId: f.matchId },
      winner: 'hiders',
      hiders: [],
      pictures: [],
    });
    const guest = f.connections[1]!;
    expect(
      await command(
        guest,
        {
          type: 'match.rematch',
          id: 'not-host',
          matchId: f.matchId,
          data: { expectedRevision: completed.room.revision },
        },
        'error',
      ),
    ).toMatchObject({ data: { code: 'FORBIDDEN' } });
    const action = {
      type: 'match.rematch' as const,
      id: 'again',
      matchId: f.matchId,
      data: { expectedRevision: (await sync(first)).room.revision },
    };
    const ack = await command(first, action);
    const fresh = await sync(first);
    expect(fresh.room.phase).toBe('selection');
    expect(fresh.room.matchId).not.toBe(f.matchId);
    expect(fresh.room.players.map((p) => p.playerId)).toEqual(
      completed.room.players.map((p) => p.playerId),
    );
    expect(fresh).toMatchObject({
      winner: null,
      pictures: [],
      readyIds: [],
      hiders: [],
      searchStartedAt: null,
    });
    // Wait for a new ack rather than the helper's previously observed reply.
    const priorAcks = first.frames.filter(
      (e) => e.replyTo === action.id,
    ).length;
    first.socket.send(JSON.stringify(action));
    await sync(first);
    expect(first.frames.filter((e) => e.replyTo === action.id)).toHaveLength(
      priorAcks + 1,
    );
    expect((await sync(first)).room.matchId).toBe(ack.matchId);
    expect(
      await command(
        first,
        { ...action, data: { expectedRevision: 0 } },
        'error',
      ),
    ).toMatchObject({ data: { code: 'ID_CONFLICT' } });
    expect(
      await command(
        first,
        {
          type: 'pictures.ready',
          id: 'old-action',
          matchId: f.matchId,
          data: {},
        },
        'error',
      ),
    ).toMatchObject({ data: { code: 'STALE_MATCH' } });
    const oldPicture = await SELF.fetch(
      `${origin}/api/v1/rooms/${fresh.room.roomId}/matches/${f.matchId}/pictures/1`,
      {
        method: 'PUT',
        headers: {
          Origin: origin,
          Cookie: f.guests[0]!.cookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ presetId: 'harbor' }),
      },
    );
    expect(oldPicture.status).toBe(409);
    await oldPicture.arrayBuffer();
    const saved = await runInDurableObject(f.stub, (_instance, state) => {
      const store = new RoomStore(state.storage, () => 0, PRESETS);
      return {
        history: store
          .load()!
          .checkpoint()
          .players.map((p) => [p.completedMatches, p.matchesAsSeeker]),
        results: state.storage.sql
          .exec<{ total: number }>(
            'SELECT COUNT(*) AS total FROM match_results',
          )
          .one().total,
      };
    });
    expect(saved.results).toBe(1);
    expect(saved.history.every(([completed]) => completed === 1)).toBe(true);
    expect(saved.history.reduce((sum, p) => sum + p[1]!, 0)).toBe(
      count === 6 ? 2 : 1,
    );
  },
);

it('I07: SQLite rolls back result and history together on failure, then commits exactly once on retry', async () => {
  const f = await fixture();
  await runInDurableObject(f.stub, (_instance, state) => {
    const store = new RoomStore(state.storage, () => 0, PRESETS);
    const lobby = store.load()!;
    lobby.advanceTo(at + 210_150);
    state.storage.sql.exec(
      "CREATE TRIGGER fail_result BEFORE INSERT ON match_results BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END",
    );
    expect(() => store.commit(lobby, store.seats())).toThrow(
      'synthetic failure',
    );
    expect(
      store
        .load()!
        .checkpoint()
        .players.every((p) => !p.completedMatches),
    ).toBe(true);
    expect(
      state.storage.sql
        .exec<{ total: number }>('SELECT COUNT(*) AS total FROM match_results')
        .one().total,
    ).toBe(0);
    state.storage.sql.exec('DROP TRIGGER fail_result');
  });
  expect(f.first.frames.some((e) => e.type === 'match.ended')).toBe(false);
  vi.spyOn(Date, 'now').mockReturnValue(at + 210_150);
  await runDurableObjectAlarm(f.stub);
  await runDurableObjectAlarm(f.stub);
  expect((await sync(f.first)).winner).toBe('hiders');
  expect(f.first.frames.filter((e) => e.type === 'match.ended')).toHaveLength(
    1,
  );
});

it('I07: Host returns to Lobby once and an old rematch cannot restart play', async () => {
  const f = await fixture();
  vi.spyOn(Date, 'now').mockReturnValue(at + 220_150);
  const completed = await sync(f.first);
  expect(completed.room.phase).toBe('complete');
  await command(f.first, {
    type: 'lobby.return',
    id: 'return',
    matchId: f.matchId,
    data: {},
  });
  expect(await sync(f.first)).toMatchObject({
    room: { phase: 'lobby', matchId: null },
    winner: null,
    pictures: [],
    hiders: [],
  });
  expect(
    await command(
      f.first,
      {
        type: 'match.rematch',
        id: 'old-rematch',
        matchId: f.matchId,
        data: { expectedRevision: completed.room.revision },
      },
      'error',
    ),
  ).toMatchObject({ data: { code: 'STALE_MATCH' } });
});
