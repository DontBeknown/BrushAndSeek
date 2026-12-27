import { afterEach, expect, it, vi } from 'vitest';
import {
  runDurableObjectAlarm,
  evictDurableObject,
  runInDurableObject,
} from 'cloudflare:test';
import { at, fixture, command, sync } from './match-fixture';
import { connect } from './guests';
afterEach(() => vi.restoreAllMocks());
it.each([2, 6])(
  'I03: %i seats keep movement private, persist sequence and discard replacement input',
  async (count) => {
    const f = await fixture(count);
    const index = f.guests.findIndex((_, i) => !f.seekers.includes(i));
    const hider = f.connections[index]!,
      seeker = f.connections[f.seekers[0]!]!;
    const before = await sync(hider),
      body = before.hiders.find((h) => h.playerId === before.room.selfId)!;
    vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
    const action = {
      type: 'hider.update' as const,
      id: 'move',
      matchId: f.matchId,
      data: {
        seq: 1,
        move: [body.x < 0.5 ? 1 : -1, 0] as [number, number],
        strokes: [] as never[],
      },
    };
    await command(hider, action);
    vi.spyOn(Date, 'now').mockReturnValue(at + 1050);
    await runDurableObjectAlarm(f.stub);
    const moved = await sync(hider);
    expect(moved.hiders.find((h) => h.playerId === body.playerId)!.x).not.toBe(
      body.x,
    );
    expect((await sync(seeker)).hiders).toEqual([]);
    expect((await sync(seeker)).self.nextSeq).toBeNull();
    vi.spyOn(Date, 'now').mockReturnValue(at + 1075);
    expect(
      await command(
        hider,
        { ...action, id: 'gap', data: { ...action.data, seq: 3 } },
        'error',
      ),
    ).toMatchObject({ data: { code: 'SEQ_GAP', expectedSeq: 2 } });
    await command(hider, {
      ...action,
      id: 'stop',
      data: { seq: 2, move: [0, 0], strokes: [] },
    });
    const stopped = (await sync(hider)).hiders;
    vi.spyOn(Date, 'now').mockReturnValue(at + 1100);
    await command(hider, { ...action, id: 'duplicate-seq' });
    expect((await sync(hider)).hiders).toEqual(stopped);
    await evictDurableObject(f.stub);
    const replacement = await connect(f.guests[index]!);
    expect((await sync(replacement)).self.nextSeq).toBe(3);
    vi.spyOn(Date, 'now').mockReturnValue(at + 1200);
    expect((await sync(replacement)).hiders).toEqual(stopped);
  },
);
it('keeps the original socket during sustained drags into picture corners', async () => {
  const f = await fixture();
  const hider = f.connections.find((_, i) => !f.seekers.includes(i))!;
  await runInDurableObject(f.stub, (_instance, state) => {
    state.storage.sql.exec(`UPDATE room SET checkpoint = json_set(checkpoint,
      '$.match.hiders[0].pose','standing','$.match.hiders[0].facing','right',
      '$.match.hiders[0].x',0.5,'$.match.hiders[0].y',0.101)`);
  });
  let closed = false;
  hider.socket.addEventListener('close', () => {
    closed = true;
  });
  const drag = (seq: number) => ({
    type: 'hider.update' as const,
    matchId: f.matchId,
    id: 'drag-' + seq,
    data: {
      seq,
      move: [0, 0] as [number, number],
      dragTarget: [seq <= 80 ? 0 : 1, 0] as [number, number],
      strokes: [],
    },
  });
  for (let seq = 1; seq <= 160; seq++) {
    vi.spyOn(Date, 'now').mockReturnValue(at + seq * 50);
    await command(hider, drag(seq));
  }
  expect((await sync(hider)).self.nextSeq).toBe(161);
  expect(closed).toBe(false);
  await runInDurableObject(f.stub, (_, state) => {
    expect(
      state.storage.sql.exec('SELECT COUNT(*) AS n FROM input_pages').one().n,
    ).toBeGreaterThan(0);
  });
  await evictDurableObject(f.stub);
  const returned = await connect(f.guests[f.connections.indexOf(hider)]!);
  for (const seq of [1, 160]) {
    const action = drag(seq);
    const id = action.id;
    expect(await command(returned, action)).toEqual(
      hider.frames.find(
        (frame) => frame.type === 'action.ack' && frame.replyTo === id,
      ),
    );
    expect(
      await command(
        returned,
        { ...action, data: { ...action.data, seq: 161 } },
        'error',
      ),
    ).toMatchObject({ data: { code: 'ID_CONFLICT' } });
  }
  expect((await sync(returned)).self.nextSeq).toBe(161);
}, 20000);
