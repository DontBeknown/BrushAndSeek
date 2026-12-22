import {
  runDurableObjectAlarm,
  runInDurableObject,
  evictDurableObject,
} from 'cloudflare:test';
import { afterEach, expect, it, vi } from 'vitest';
import type { ServerEvent } from '@brush-and-seek/protocol';
import { at, command, sync, fixture } from './match-fixture';
import { connect } from './guests';
import { RoomStore } from '../src/storage/room-store';
import { PRESETS } from '@brush-and-seek/protocol';
afterEach(() => vi.restoreAllMocks());
type Connection = Awaited<ReturnType<typeof connect>>;

it('I06: a failed mandatory find transaction publishes nothing and retries from the committed scene', async () => {
  const f = await fixture(),
    seeker = f.connections[f.seekers[0]!]!;
  vi.spyOn(Date, 'now').mockReturnValue(at + 90_000);
  await runDurableObjectAlarm(f.stub);
  const target = (await sync(seeker)).hiders[0]!;
  await command(seeker, {
    type: 'seeker.view',
    id: 'view',
    matchId: f.matchId,
    data: { slot: target.slot },
  });
  await runInDurableObject(f.stub, (_instance, state) => {
    state.storage.sql.exec(
      "CREATE TRIGGER fail_find BEFORE UPDATE ON room WHEN json_array_length(json_extract(NEW.checkpoint, '$.match.caughtIds')) > 0 BEGIN SELECT RAISE(ABORT, 'synthetic find failure'); END",
    );
  });
  const action = {
    type: 'seeker.guess',
    id: 'retry-find',
    matchId: f.matchId,
    data: { slot: target.slot, x: target.x, y: target.y },
  };
  const before = seeker.frames.length;
  const closed = new Promise<number>((resolve) => {
    seeker.socket.addEventListener('close', (event) => resolve(event.code));
  });
  seeker.socket.send(JSON.stringify(action));
  expect(await closed).toBe(1011);
  expect(
    seeker.frames
      .slice(before)
      .some((e) =>
        ['guess.result', 'hider.caught', 'match.ended'].includes(e.type),
      ),
  ).toBe(false);
  await runInDurableObject(f.stub, (_instance, state) => {
    state.storage.sql.exec('DROP TRIGGER fail_find');
    const store = new RoomStore(state.storage, () => 0, PRESETS);
    expect(store.load()!.checkpoint().match?.caughtIds).toEqual([]);
    expect(
      store.actionReply(
        f.guests[f.seekers[0]!]!.seat.playerId,
        f.matchId,
        action.id,
      ),
    ).toBeNull();
  });
  const retry = await connect(f.guests[f.seekers[0]!]!);
  await command(retry, {
    type: 'pictures.ready',
    id: 'ready-again',
    matchId: f.matchId,
    data: {},
  });
  expect(await guess(retry, f.matchId, target, action.id)).toMatchObject({
    data: { outcome: 'find' },
  });
});
async function guess(
  connection: Connection,
  matchId: string,
  data: { slot: number; x: number; y: number },
  id = crypto.randomUUID(),
  type: 'guess.result' | 'error' = 'guess.result',
) {
  connection.socket.send(
    JSON.stringify({
      type: 'seeker.guess',
      id,
      matchId,
      data: { slot: data.slot, x: data.x, y: data.y },
    }),
  );
  return connection.next(type, id);
}
it('I06: simultaneous Seekers catch once and the last-find race commits one result', async () => {
  const f = await fixture(6);
  vi.spyOn(Date, 'now').mockReturnValue(at + 90_000);
  await runDurableObjectAlarm(f.stub);
  const seekers = f.seekers.map((index) => f.connections[index]!);
  const bodies = [...(await sync(seekers[0]!)).hiders].sort(
    (a, b) => b.z - a.z,
  );
  for (const [index, body] of bodies.entries()) {
    for (const seeker of seekers)
      await command(seeker, {
        type: 'seeker.view',
        id: `view-race-${index}`,
        matchId: f.matchId,
        data: { slot: body.slot },
      });
    vi.spyOn(Date, 'now').mockReturnValue(at + 91_000 + index * 1000);
    // Both frames enter the real room before waiting for either decision.
    const id = `race-${index}`;
    const responses = seekers.map((seeker) => {
      seeker.socket.send(
        JSON.stringify({
          type: 'seeker.guess',
          id,
          matchId: f.matchId,
          data: { slot: body.slot, x: body.x, y: body.y },
        }),
      );
      return Promise.race([
        seeker.next('guess.result', id),
        seeker.next('error', id),
      ]);
    });
    const replies = await Promise.all(responses);
    expect(
      replies.filter(
        (r) => r.type === 'guess.result' && r.data.outcome === 'find',
      ),
    ).toHaveLength(1);
    if (index === bodies.length - 1)
      expect(
        replies.filter(
          (r) => r.type === 'error' && r.data.code === 'WRONG_PHASE',
        ),
      ).toHaveLength(1);
    else
      expect(
        replies.filter(
          (r) => r.type === 'guess.result' && r.data.outcome === 'miss',
        ),
      ).toHaveLength(1);
  }
  expect((await sync(seekers[0]!)).winner).toBe('seekers');
  for (const seeker of seekers)
    expect(seeker.frames.filter((r) => r.type === 'match.ended')).toHaveLength(
      1,
    );
  await runInDurableObject(f.stub, (_instance, state) => {
    expect(
      state.storage.sql
        .exec<{ n: number }>('SELECT COUNT(*) AS n FROM match_results')
        .one().n,
    ).toBe(1);
    expect(
      new RoomStore(state.storage, () => 0, PRESETS)
        .load()!
        .checkpoint()
        .players.map((p) => p.completedMatches),
    ).toEqual([1, 1, 1, 1, 1, 1]);
  });
});
it('I06: finds once, keeps cooldowns personal, withholds catch frames from unready Seekers and restores Seeker victory', async () => {
  const f = await fixture(6),
    seeker = f.connections[f.seekers[0]!]!;
  const unready = await connect(f.guests[f.seekers[1]!]!);
  const raw: string[] = [];
  unready.socket.addEventListener('message', (e) => {
    raw.push(String(e.data));
  });
  vi.spyOn(Date, 'now').mockReturnValue(at + 100_000);
  await runDurableObjectAlarm(f.stub);
  const search = await sync(seeker),
    target = [...search.hiders].sort((a, b) => b.z - a.z)[0]!;
  expect(await guess(seeker, f.matchId, { slot: 1, x: 0, y: 0 })).toMatchObject(
    { data: { outcome: 'miss', cooldownUntil: at + 101_000 } },
  );
  expect((await sync(unready)).self.cooldownUntil).toBeNull();
  expect(
    await guess(seeker, f.matchId, { slot: 1, x: 0, y: 0 }, 'blocked', 'error'),
  ).toMatchObject({ data: { code: 'COOLDOWN' } });
  vi.spyOn(Date, 'now').mockReturnValue(at + 101_000);
  await command(seeker, {
    type: 'seeker.view',
    id: 'view',
    matchId: f.matchId,
    data: { slot: target.slot },
  });
  expect(await guess(seeker, f.matchId, target)).toMatchObject({
    data: { outcome: 'find', caughtId: target.playerId },
  });
  expect(await sync(unready)).toMatchObject({ hiders: [], caughtIds: [] });
  for (const json of raw) {
    const value = JSON.parse(json) as ServerEvent;
    expect(value.type).not.toBe('hider.caught');
    expect(json).not.toContain('seekerStates');
    expect(json).not.toContain('historyRecorded');
  }
  await command(unready, {
    type: 'pictures.ready',
    id: 'ready-return',
    matchId: f.matchId,
    data: {},
  });
  await command(unready, {
    type: 'seeker.view',
    id: 'same-view',
    matchId: f.matchId,
    data: { slot: target.slot },
  });
  expect(
    await guess(unready, f.matchId, { slot: target.slot, x: 0, y: 0 }),
  ).toMatchObject({
    data: { outcome: 'miss', caughtId: null },
  });
  let last: { slot: number; x: number; y: number } = target;
  for (const [index, body] of (await sync(seeker)).hiders
    .sort((a, b) => b.z - a.z)
    .entries()) {
    last = { slot: body.slot, x: body.x, y: body.y };
    await command(seeker, {
      type: 'seeker.view',
      id: `view-${index}`,
      matchId: f.matchId,
      data: { slot: body.slot },
    });
    expect(await guess(seeker, f.matchId, body, `find-${index}`)).toMatchObject(
      { data: { outcome: 'find' } },
    );
  }
  const completed = await sync(seeker);
  expect(completed).toMatchObject({
    winner: 'seekers',
    room: { phase: 'complete' },
    hiders: [],
    deadlineAt: null,
  });
  expect(completed.caughtIds).toHaveLength(4);
  expect(seeker.frames.filter((e) => e.type === 'match.ended')).toHaveLength(1);
  const before = seeker.frames.length;
  vi.spyOn(Date, 'now').mockReturnValue(at + 102_000);
  seeker.socket.send(
    JSON.stringify({
      type: 'seeker.guess',
      id: 'find-2',
      matchId: f.matchId,
      data: last,
    }),
  );
  await sync(seeker);
  expect(
    seeker.frames.slice(before).filter((e) => e.type === 'guess.result'),
  ).toHaveLength(1);
  expect(
    await guess(seeker, f.matchId, { ...last, x: 0 }, 'find-2', 'error'),
  ).toMatchObject({ data: { code: 'ID_CONFLICT' } });
  await evictDurableObject(f.stub);
  const restored = await connect(f.guests[f.seekers[0]!]!);
  expect(await sync(restored)).toMatchObject({
    winner: 'seekers',
    caughtIds: completed.caughtIds,
    hiders: [],
  });
  const saved = await runInDurableObject(f.stub, (_instance, state) => {
    const store = new RoomStore(state.storage, () => 0, PRESETS);
    return {
      players: store
        .load()!
        .checkpoint()
        .players.map((p) => p.completedMatches),
      results: state.storage.sql
        .exec<{ n: number }>('SELECT COUNT(*) AS n FROM match_results')
        .one().n,
    };
  });
  expect(saved).toEqual({ players: [1, 1, 1, 1, 1, 1], results: 1 });
});

it.each([149, 150, 151])(
  'I06: server-observed timing honors receipt offset %i even with an alarm first',
  async (offset) => {
    const f = await fixture(),
      seeker = f.connections[f.seekers[0]!]!;
    vi.spyOn(Date, 'now').mockReturnValue(at + 90_000);
    await runDurableObjectAlarm(f.stub);
    const target = (await sync(seeker)).hiders[0]!;
    await command(seeker, {
      type: 'seeker.view',
      id: 'view',
      matchId: f.matchId,
      data: { slot: target.slot },
    });
    seeker.socket.send(
      JSON.stringify({
        type: 'clock.ping',
        id: 'ping',
        matchId: f.matchId,
        data: {},
      }),
    );
    const pong = await seeker.next('clock.pong', 'ping');
    if (pong.type !== 'clock.pong') throw new Error('Missing pong');
    vi.spyOn(Date, 'now').mockReturnValue(at + 90_302);
    await command(seeker, {
      type: 'clock.observed',
      id: 'echo',
      matchId: f.matchId,
      data: { probeId: pong.data.probeId! },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 210_000 + offset);
    if (offset === 150) await runDurableObjectAlarm(f.stub);
    expect(
      await guess(
        seeker,
        f.matchId,
        target,
        'last',
        offset <= 150 ? 'guess.result' : 'error',
      ),
    ).toMatchObject(
      offset <= 150
        ? { data: { outcome: 'find' } }
        : { data: { code: 'TOO_LATE' } },
    );
    expect((await sync(seeker)).winner).toBe(
      offset <= 150 ? 'seekers' : 'hiders',
    );
  },
);

it('I06: a client timestamp or stale socket cannot authorize a late guess', async () => {
  const f = await fixture(),
    original = f.connections[f.seekers[0]!]!;
  vi.spyOn(Date, 'now').mockReturnValue(at + 90_000);
  await runDurableObjectAlarm(f.stub);
  const target = (await sync(original)).hiders[0]!;
  const replacement = await connect(f.guests[f.seekers[0]!]!);
  await command(replacement, {
    type: 'pictures.ready',
    id: 'ready-new',
    matchId: f.matchId,
    data: {},
  });
  await command(replacement, {
    type: 'seeker.view',
    id: 'view-new',
    matchId: f.matchId,
    data: { slot: target.slot },
  });
  vi.spyOn(Date, 'now').mockReturnValue(at + 210_050);
  const invalid = {
    type: 'seeker.guess',
    id: 'forged',
    matchId: f.matchId,
    data: { slot: target.slot, x: target.x, y: target.y, tapAt: at + 209_999 },
  };
  replacement.socket.send(JSON.stringify(invalid));
  expect(await replacement.next('error', 'forged')).toMatchObject({
    data: { code: 'INVALID_INPUT' },
  });
  expect(
    await guess(replacement, f.matchId, target, 'cold-late', 'error'),
  ).toMatchObject({ data: { code: 'TOO_LATE' } });
  expect((await sync(replacement)).caughtIds).toEqual([]);
});
