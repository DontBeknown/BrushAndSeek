import { expect, it } from 'vitest';
import type { ClientState } from '../client/game-client';
import { horrorTiming } from './horror-timing';

function search(searchMs = 120000, role = 'seeker') {
  const room = {
    matchId: 'h01',
    phase: 'search',
    selfId: 'p1',
    timers: { searchMs },
  };
  return {
    connection: 'connected',
    room,
    view: {
      room,
      searchStartedAt: 1000,
      deadlineAt: 1000 + searchMs,
      assignments: [{ playerId: 'p1', role }],
      readyIds: ['p1'],
      caughtIds: [],
    },
  } as unknown as ClientState;
}
it.each([30000, 120000, 180000])(
  'H01: %i ms Search uses server time even on late join',
  (duration) => {
    const state = search(duration),
      half = 1000 + duration / 2;
    expect(horrorTiming(state, half + 1)?.act).toBe('listening');
    expect(horrorTiming(state, half - 1)?.act).toBe('gallery');
    expect(horrorTiming(state, half)?.act).toBe('listening');
    for (const at of [half, 1000 + duration * 0.75]) {
      expect(horrorTiming(state, at - 1)?.duck).toBe(true);
      expect(horrorTiming(state, at)?.duck).toBe(true);
      expect(horrorTiming(state, at + 1)?.duck).toBe(true);
      for (const offset of [-501, -500, -499, 4499, 4500, 4501]) {
        expect(horrorTiming(state, at + offset)?.duck).toBe(
          offset >= -500 && offset < 4500,
        );
      }
    }
    const hunt = 1000 + duration * 0.75,
      feeding = 1000 + duration * 0.875;
    expect(horrorTiming(state, feeding + 1)).toMatchObject({
      act: 'feeding',
      role: 'seeker',
    });
    expect(horrorTiming(state, hunt - 1)?.act).toBe('listening');
    expect(horrorTiming(state, hunt)?.act).toBe('hunt');
    expect(horrorTiming(state, hunt + 1)?.act).toBe('hunt');
    expect(horrorTiming(state, feeding - 1)?.act).toBe('hunt');
    expect(horrorTiming(state, feeding)?.act).toBe('feeding');
    expect(horrorTiming(state, half)?.bpm).toBe(65);
    expect(horrorTiming(state, hunt)?.bpm).toBe(110);
    expect(horrorTiming(state, 999 + duration)?.bpm).toBeCloseTo(155, 1);
    expect(horrorTiming(state, 999 + duration)?.act).toBe('final');
    expect(horrorTiming(state, 1000 + duration)).toBeNull();
    expect(horrorTiming(state, 1001 + duration)).toBeNull();
  },
);
it.each([30000, 60000, 90000, 120000, 150000, 180000])(
  'H03: five absolute beats in a %i ms Search',
  (duration) => {
    const state = search(duration);
    const end = 1000 + duration;
    const step = duration / 120;
    for (let beat = 1; beat <= 5; beat++) {
      const at = end - (6 - beat) * step;
      expect(horrorTiming(state, at - 1)?.finalBeat).toBe(beat - 1);
      for (const now of [at, at + 1])
        expect(horrorTiming(state, now)).toMatchObject({
          act: 'final',
          finalBeat: beat,
          nextBeatMs: at + step - now,
        });
    }
    expect(horrorTiming(state, end - 1)?.finalBeat).toBe(5);
    expect(horrorTiming(state, end)).toBeNull();
    expect(horrorTiming(state, end + 1)).toBeNull();
    expect(horrorTiming(search(duration), end - 2 * step)?.finalBeat).toBe(4);
  },
);

it('H01: no effects without a playable authorized Search', () => {
  const state = search();
  state.view!.readyIds = [];
  expect(horrorTiming(state, 2000)).toBeNull();
  const hider = search(30000, 'hider');
  hider.view!.readyIds = [];
  expect(horrorTiming(hider, 2000)).toMatchObject({
    act: 'gallery',
    role: 'hider',
  });
  expect(horrorTiming({ ...hider, connection: 'offline' }, 2000)).toBeNull();
  hider.view!.caughtIds = ['p1'];
  expect(horrorTiming(hider, 2000)).toBeNull();
  state.view!.readyIds = ['p1'];
  state.view!.searchStartedAt = null;
  expect(horrorTiming(state, 2000)).toBeNull();
});

it('H12: changing catches leaves the Search clock unchanged', () => {
  const state = search();
  state.room!.hiderSlots = 4;
  const before = horrorTiming(state, 110000);
  state.view!.caughtIds = ['p2', 'p3'];
  expect(horrorTiming(state, 110000)).toEqual(before);
});

it('H15: expiry and settlement hold scenery without extending live Search', () => {
  const state = search();
  const deadline = state.view!.deadlineAt!;
  const last = horrorTiming(state, deadline - 1);
  for (const offset of [-1, 0, 1]) {
    expect(horrorTiming(state, deadline + offset, 'scenery')).toEqual(last);
    expect(horrorTiming(state, deadline + offset)).toEqual(
      offset < 0 ? last : null,
    );
  }

  state.room!.phase = state.view!.room.phase = 'settling';
  state.view!.deadlineAt = deadline + 150;
  expect(horrorTiming(state, deadline + 1, 'scenery')).toEqual(last);
  expect(horrorTiming(state, deadline + 1)).toBeNull();
  state.room!.phase = state.view!.room.phase = 'reveal';
  expect(horrorTiming(state, deadline + 150, 'scenery')).toBeNull();
});
