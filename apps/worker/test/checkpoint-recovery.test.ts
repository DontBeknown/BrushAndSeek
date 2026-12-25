import {
  SELF,
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject,
} from 'cloudflare:test';
import { afterEach, expect, it, vi } from 'vitest';
import { PRESETS } from '@brush-and-seek/protocol';
import { RoomStore } from '../src/storage/room-store';
import { at, command, fixture, sync } from './match-fixture';
import { connect, origin } from './guests';

afterEach(() => vi.restoreAllMocks());

it('14: a failed startup result commit retries from durable state without breaking the input gate', async () => {
  const f = await fixture(),
    seeker = f.connections[f.seekers[0]!]!;
  const raw: string[] = [];
  seeker.socket.addEventListener('message', (e) => {
    raw.push(String(e.data));
  });
  await runInDurableObject(f.stub, (_instance, state) => {
    state.storage.sql.exec(
      "CREATE TRIGGER fail_startup BEFORE INSERT ON match_results BEGIN SELECT RAISE(ABORT, 'injected startup failure'); END",
    );
  });
  vi.spyOn(Date, 'now').mockReturnValue(at + 210151);
  await evictDurableObject(f.stub);
  const response = await SELF.fetch(
    origin + '/api/v1/rooms/' + f.guests[0]!.seat.roomId,
    { headers: { Cookie: f.guests[0]!.cookie } },
  );
  expect(response.status).toBe(503);
  await response.arrayBuffer();
  expect(raw).toEqual([]);
  await runInDurableObject(f.stub, (_instance, state) => {
    expect(
      new RoomStore(state.storage, () => 0.5, PRESETS).load()!.checkpoint()
        .match!.phase,
    ).toBe('hiding');
    expect(
      state.storage.sql.exec('SELECT * FROM match_results').toArray(),
    ).toHaveLength(0);
    state.storage.sql.exec('DROP TRIGGER fail_startup');
  });
  await runDurableObjectAlarm(f.stub);
  const returned = await connect(f.guests[f.seekers[0]!]!);
  expect(await sync(returned)).toMatchObject({
    winner: 'hiders',
    deadlineAt: at + 220150,
    room: { phase: 'reveal' },
  });
  await runInDurableObject(f.stub, (_instance, state) => {
    const saved = new RoomStore(state.storage, () => 0.5, PRESETS)
      .load()!
      .checkpoint();
    expect(saved.players.every((p) => p.completedMatches === 1)).toBe(true);
    expect(
      state.storage.sql.exec('SELECT * FROM match_results').toArray(),
    ).toHaveLength(1);
  });
});

it('14/I04: an idle active Match checkpoints within five seconds and keeps its original phase deadline', async () => {
  const f = await fixture();
  await runInDurableObject(f.stub, (_instance, state) =>
    expect(state.storage.getAlarm()).resolves.toBe(at + 5000),
  );
  vi.spyOn(Date, 'now').mockReturnValue(at + 5000);
  await runDurableObjectAlarm(f.stub);
  await runInDurableObject(f.stub, (_instance, state) =>
    expect(state.storage.getAlarm()).resolves.toBe(at + 10000),
  );
  const view = await sync(f.first);
  expect(view.deadlineAt).toBe(at + 90000);
});

it('14/I06: a delayed older save cannot overwrite newer state, seats or replies', async () => {
  const f = await fixture();
  await runInDurableObject(f.stub, async (_instance, state) => {
    const store = new RoomStore(state.storage, () => 0.5, PRESETS);
    const older = store.load()!,
      seats = store.seats();
    const newer = store.load()!;
    newer.connect(f.guests[f.seekers[0]!]!.seat.playerId, at + 1);
    store.commit(newer, seats);
    const revision = store.load()!.checkpoint().revision;
    expect(() =>
      store.commit(
        older,
        seats.map((s) => ({ ...s, generation: null })),
        {
          reply: {
            player_id: seats[0]!.player_id,
            scope: f.matchId,
            action_id: 'old-save',
            request_json: '{}',
            reply_json: '{}',
          },
        },
      ),
    ).toThrow('Stale room save');
    expect(store.load()!.checkpoint().revision).toBe(revision);
    expect(store.seats()).toEqual(seats);
    expect(
      store.actionReply(seats[0]!.player_id, f.matchId, 'old-save'),
    ).toBeNull();
  });
});

it.each([2, 6])(
  '14/I04: %i seats restart just before a safety save with zero confirmed paint/position rollback',
  async (count) => {
    const f = await fixture(count),
      index = f.guests.findIndex((_, i) => !f.seekers.includes(i));
    const owner = f.connections[index]!,
      before = await sync(owner);
    const body = before.hiders.find((h) => h.playerId === before.room.selfId)!;
    vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
    await command(owner, {
      type: 'hider.update',
      id: 'paint-before-restart',
      matchId: f.matchId,
      data: {
        seq: 1,
        move: [1, 0],
        strokes: [
          {
            strokeId: 'saved-paint',
            begin: true,
            end: false,
            color: '#547A39',
            size: 0.1,
            opacity: 0.5,
            points: [[0.5, 0.5]],
          },
        ],
      },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 1050);
    await runDurableObjectAlarm(f.stub);
    const confirmed = (await sync(owner)).hiders.find(
      (h) => h.playerId === body.playerId,
    )!;
    vi.spyOn(Date, 'now').mockReturnValue(at + 6049);
    await evictDurableObject(f.stub);
    const returned = await connect(f.guests[index]!);
    const restored = await sync(returned),
      actual = restored.hiders.find((h) => h.playerId === body.playerId)!;
    expect({ x: actual.x, y: actual.y, strokes: actual.strokes }).toEqual({
      x: confirmed.x,
      y: confirmed.y,
      strokes: confirmed.strokes,
    });
    expect(restored.self.nextSeq).toBe(2);
    expect(restored.deadlineAt).toBe(at + 90000);
    await runInDurableObject(f.stub, async (_instance, state) => {
      const saved = new RoomStore(state.storage, () => 0.5, PRESETS)
        .load()!
        .checkpoint().match!;
      expect(saved.motion!.inputs.every((s) => s.input === null)).toBe(true);
      expect(saved.motion!.history.every((s) => s.at >= at + 6049)).toBe(true);
    });
  },
);

it.each([2, 6])(
  '14/I06–I07: %i seats keep a committed catch or victory across restart without repeated history',
  async (count) => {
    const f = await fixture(count),
      index = f.seekers[0]!,
      seeker = f.connections[index]!;
    vi.spyOn(Date, 'now').mockReturnValue(at + 90000);
    await runDurableObjectAlarm(f.stub);
    const body = (await sync(seeker)).hiders[0]!;
    await command(seeker, {
      type: 'seeker.view',
      id: 'find-view',
      matchId: f.matchId,
      data: { slot: body.slot },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 91000);
    seeker.socket.send(
      JSON.stringify({
        type: 'seeker.guess',
        id: 'find-before-restart',
        matchId: f.matchId,
        data: { slot: body.slot, x: body.x, y: body.y },
      }),
    );
    expect(
      await seeker.next('guess.result', 'find-before-restart'),
    ).toMatchObject({ data: { outcome: 'find' } });
    vi.spyOn(Date, 'now').mockReturnValue(at + 91001);
    await evictDurableObject(f.stub);
    const returned = await connect(f.guests[index]!);
    const raw: string[] = [];
    returned.socket.addEventListener('message', (e) => {
      raw.push(String(e.data));
    });
    const view = await sync(returned);
    expect(view.hiders).toEqual([]);
    expect(view.caughtIds).toEqual(count === 2 ? [body.playerId] : []);
    if (count === 6) {
      await command(returned, {
        type: 'pictures.ready',
        id: 'fresh-decode',
        matchId: f.matchId,
        data: {},
      });
      const ready = await sync(returned);
      expect(ready.caughtIds).toContain(body.playerId);
      expect(ready.hiders).toHaveLength(3);
      expect(ready.deadlineAt).toBe(at + 210000);
    } else expect(view).toMatchObject({ winner: 'seekers', deadlineAt: null });
    await runDurableObjectAlarm(f.stub);
    await runInDurableObject(f.stub, async (_instance, state) => {
      const saved = new RoomStore(state.storage, () => 0.5, PRESETS)
        .load()!
        .checkpoint();
      expect(saved.match!.caughtIds).toContain(body.playerId);
      expect(
        saved.players.every(
          (p) => p.completedMatches === (count === 2 ? 1 : 0),
        ),
      ).toBe(true);
      expect(
        state.storage.sql.exec('SELECT * FROM match_results').toArray(),
      ).toHaveLength(count === 2 ? 1 : 0);
      if (count === 2)
        await expect(state.storage.getAlarm()).resolves.toBeGreaterThan(
          at + 96001,
        );
    });
    for (const frame of raw)
      expect(frame).not.toMatch(
        /historyFromAt|checkpoint|motion|historyRecorded|completedMatches/,
      );
  },
);

it.each(['phase', 'result'])(
  '14: a failed mandatory %s alarm publishes nothing, retries and leaves the room usable',
  async (failure) => {
    const f = await fixture(),
      seeker = f.connections[f.seekers[0]!]!;
    await runInDurableObject(f.stub, async (_instance, state) => {
      state.storage.sql.exec(
        failure === 'phase'
          ? "CREATE TRIGGER fail_recovery BEFORE UPDATE ON room WHEN json_extract(NEW.checkpoint, '$.match.phase') = 'search' BEGIN SELECT RAISE(ABORT, 'injected phase failure'); END"
          : "CREATE TRIGGER fail_recovery BEFORE INSERT ON match_results BEGIN SELECT RAISE(ABORT, 'injected result failure'); END",
      );
    });
    const raw: string[] = [];
    seeker.socket.addEventListener('message', (e) => raw.push(String(e.data)));
    vi.spyOn(Date, 'now').mockReturnValue(
      at + (failure === 'phase' ? 90000 : 210151),
    );
    await runDurableObjectAlarm(f.stub);
    expect(raw).toEqual([]);
    await runInDurableObject(f.stub, async (_instance, state) => {
      const saved = new RoomStore(state.storage, () => 0.5, PRESETS)
        .load()!
        .checkpoint();
      expect(saved.match!.phase).toBe('hiding');
      expect(saved.players.every((p) => !p.completedMatches)).toBe(true);
      expect(
        state.storage.sql.exec('SELECT * FROM match_results').toArray(),
      ).toHaveLength(0);
      await expect(state.storage.getAlarm()).resolves.toBe(Date.now() + 1000);
    });
    if (failure === 'phase') {
      const closed = new Promise<number>((resolve) =>
        seeker.socket.addEventListener('close', (e) => resolve(e.code)),
      );
      seeker.socket.send(
        JSON.stringify({
          type: 'state.sync',
          id: 'failed-sync',
          matchId: f.matchId,
          data: {},
        }),
      );
      expect(await closed).toBe(1011);
    }
    await runInDurableObject(f.stub, (_instance, state) =>
      state.storage.sql.exec('DROP TRIGGER fail_recovery'),
    );
    await runDurableObjectAlarm(f.stub);
    const returned = await connect(f.guests[f.seekers[0]!]!);
    const view = await sync(returned);
    expect(view.room.phase).toBe(failure === 'phase' ? 'search' : 'reveal');
    expect(view.deadlineAt).toBe(at + (failure === 'phase' ? 210000 : 220150));
    await runDurableObjectAlarm(f.stub);
    await runInDurableObject(f.stub, async (_instance, state) => {
      const saved = new RoomStore(state.storage, () => 0.5, PRESETS)
        .load()!
        .checkpoint();
      expect(
        saved.players.every(
          (p) => p.completedMatches === (failure === 'phase' ? 0 : 1),
        ),
      ).toBe(true);
      expect(
        state.storage.sql.exec('SELECT * FROM match_results').toArray(),
      ).toHaveLength(failure === 'phase' ? 0 : 1);
    });
  },
);
