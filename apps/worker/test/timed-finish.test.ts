import {
  SELF,
  runDurableObjectAlarm,
  runInDurableObject,
  evictDurableObject,
} from 'cloudflare:test';
import { afterEach, expect, it, vi } from 'vitest';
import { PRESETS } from '@brush-and-seek/protocol';
import { origin, connect } from './guests';
import { RoomStore } from '../src/storage/room-store';

afterEach(() => vi.restoreAllMocks());
import { at, command, sync, fixture } from './match-fixture';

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
    vi.spyOn(Date, 'now').mockReturnValue(at + 210_151);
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
    lobby.advanceTo(at + 210_151);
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
  vi.spyOn(Date, 'now').mockReturnValue(at + 210_151);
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
