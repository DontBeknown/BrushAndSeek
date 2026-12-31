import { expect, it } from 'vitest';
import { marginFrame } from './margins';

it.each([
  ['L', 'breath', 64750, 2600],
  ['M', 'ridge', 108716, 5000],
  ['N', 'prints', 108718, 6500],
] as const)(
  'H17: %s schedules only %s outside the cues',
  (seed, kind, start, ms) => {
    const frame = (elapsed: number) => marginFrame(seed, elapsed, 120000).paper;
    expect(frame(0)).toEqual({ kind, elapsedMs: -1 });
    for (const offset of [-1, 0, 1]) {
      expect(frame(start + offset)).toEqual({ kind, elapsedMs: offset });
      expect(frame(start + ms + offset)?.elapsedMs).toBe(
        ms + Math.min(0, offset),
      );
    }
    for (const cue of [60000, 90000]) {
      expect(frame(cue - 500)).toEqual(frame(cue));
      expect(frame(cue + 4499)).toEqual(frame(cue));
    }
    expect(marginFrame(seed, 29999, 30000).paper).toEqual(frame(0));
    expect(marginFrame('A', start, 120000).paper).toBeNull();
  },
);

it.each([
  ['0L', 'breath', 2000],
  ['0M', 'ridge', 2800],
  ['0N', 'prints', 3750],
] as const)(
  'H17: %s freezes unfinished %s at the last beat',
  (seed, kind, held) => {
    const frame = (elapsed: number) => marginFrame(seed, elapsed, 120000).paper;
    expect(frame(118999)?.elapsedMs).toBe(held - 1);
    expect(frame(119000)).toEqual({ kind, elapsedMs: held });
    expect(frame(119001)).toEqual(frame(119000));
    expect(frame(120150)).toEqual(frame(119000));
  },
);

it('H16: the figure cuts away under cover and the corner lifts later', () => {
  const frame = (time: number) => marginFrame('J', time, 120000).family;
  const cutAt = 88726;
  const liftAt = 99074;
  expect(frame(0)).toEqual({ cover: null, missing: false, curl: null });
  for (const offset of [-1, 0, 1]) {
    expect(frame(cutAt + offset)?.missing).toBe(offset >= 0);
    expect(Math.abs(frame(cutAt + offset)!.cover!)).toBeLessThan(1);
  }
  expect(frame(liftAt - 1)?.curl).toBeNull();
  expect(frame(liftAt)?.curl).toBe(0);
  expect(frame(liftAt + 1)?.curl).toBeGreaterThan(0);
  expect(frame(89426)).toEqual({ cover: null, missing: true, curl: null });
  expect(frame(liftAt + 3600)?.curl).toBe(1);
  expect(frame(119999)).toEqual(frame(liftAt + 3600));
  expect(marginFrame('A', liftAt, 120000).family).toBeNull();
  expect(marginFrame('J', 29999, 30000).family).toEqual(frame(0));
});

it('H16: a late curl freezes partially open, with both cue windows clear', () => {
  const frame = (time: number) => marginFrame('Z', time, 120000).family;
  for (const cue of [60000, 90000]) {
    expect(frame(cue - 500)).toEqual(frame(cue));
    expect(frame(cue + 4499)).toEqual(frame(cue));
  }
  expect(frame(118999)).not.toEqual(frame(119000));
  expect(frame(119000)?.curl).toBeGreaterThan(0);
  expect(frame(119000)?.curl).toBeLessThan(1);
  expect(frame(119001)).toEqual(frame(119000));
  expect(frame(120150)).toEqual(frame(119000));
});

it.each([
  ['H', 'flowers', 85828, 3600],
  ['I', 'grass', 98727, 6200],
] as const)(
  'H15: %s schedules %s outside cue windows',
  (seed, kind, start, ms) => {
    const duration = 120000;
    const frame = (elapsed: number) =>
      marginFrame(seed, elapsed, duration).meadow;
    expect(frame(0)).toMatchObject({ kind, elapsedMs: 0 });
    for (const offset of [-1, 0, 1]) {
      expect(frame(start + offset)?.elapsedMs).toBe(Math.max(0, offset));
      expect(frame(start + ms + offset)?.elapsedMs).toBe(
        ms + Math.min(0, offset),
      );
    }
    for (const cue of [60000, 90000]) {
      const still = frame(cue - 500)?.elapsedMs;
      expect(frame(cue)?.elapsedMs).toBe(still);
      expect(frame(cue + 4499)?.elapsedMs).toBe(still);
    }
    expect(marginFrame('A', start + ms, duration).meadow).toBeNull();
  },
);

it.each(['X', 'Y'])(
  'H15: %s freezes unfinished motion at the last beat',
  (seed) => {
    const frame = (elapsed: number) =>
      marginFrame(seed, elapsed, 120000).meadow;
    expect(frame(118999)).not.toEqual(frame(119000));
    expect(frame(119000)).not.toEqual(frame(0));
    expect(frame(119001)).toEqual(frame(119000));
    expect(frame(120150)).toEqual(frame(119000));
  },
);

it('H13: quiet, single cut, gradual and full rounds have independent schedules', () => {
  const frame = (id: string, t: number) => marginFrame(id, t, 120000);
  expect(frame('D', 80000).face).toBe(1);
  expect(frame('D', 108000).face).toBe(0);
  expect(frame('A', 108000)).toEqual(frame('A', 0));
  expect(frame('B', 108000)).toMatchObject({
    face: 1,
    grip: 0,
    bead: 0,
    length: 0,
  });
  expect(frame('C', 108000)).toMatchObject({ face: 0, grip: 0, bead: 1 });
  expect(frame('visual', 80000)).toMatchObject({ face: 1, length: 1 });
  const climbing = frame('visual', 97500);
  expect(climbing.face).toBe(2);
  expect(climbing.bead).toBeGreaterThan(0);
  expect(climbing.bead).toBeLessThan(1);
  expect(frame('visual', 114999)).toMatchObject({ face: 3, grip: 1 });
  expect(frame('visual', 115000).face).toBe(4);
  expect(frame('visual', 115001).face).toBe(4);
  expect(frame('visual', 119000)).toEqual(frame('visual', 119999));
  expect(frame('visual', 0)).toEqual(frame('A', 0));
});

it.each([30000, 60000, 90000, 120000, 150000, 180000])(
  'H13: %i ms uses cover for every eye cut and keeps cue windows clear',
  (duration) => {
    for (const at of [duration / 2, duration * 0.75]) {
      const before = marginFrame('visual', at - 500, duration);
      for (const offset of [-1, 0, 1, 4499])
        expect(marginFrame('visual', at + offset, duration)).toEqual(before);
    }
    let last = 0;
    for (let t = 0; t < (duration * 23) / 24; t += 25) {
      const f = marginFrame('visual', t, duration);
      if (f.face !== last) {
        expect(f.cloud).not.toBeNull();
        expect(Math.abs(f.cloud!)).toBeLessThan(5);
      }
      last = f.face;
    }
  },
);

it.each([
  ['E', 'bird', 85431, 4000],
  ['F', 'leaf', 85430, 4000],
  ['G', 'figure', 99429, 5000],
] as const)(
  'H14: %s shows only %s and holds the evidence',
  (seed, kind, start, ms) => {
    const frame = (elapsed: number) =>
      marginFrame(seed, elapsed, 120000).detail;
    for (const offset of [-1, 0, 1]) {
      expect(frame(start + offset)).toEqual({
        kind,
        progress: Math.max(0, offset / ms),
      });
      expect(frame(start + ms + offset)?.progress).toBe(
        Math.min(1, 1 + offset / ms),
      );
    }
    expect(frame(start + ms / 2)).toEqual({ kind, progress: 0.5 });
    expect(frame(119999)).toEqual(frame(start + ms));
    expect(frame(0)?.progress).toBe(0);
    expect(marginFrame(seed, 27000, 30000).detail).toBeNull();
  },
);
