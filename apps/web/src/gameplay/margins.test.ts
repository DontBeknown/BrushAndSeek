import { expect, it } from 'vitest';
import { marginFrame } from './margins';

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
