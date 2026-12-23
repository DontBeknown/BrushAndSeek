import { expect, it } from 'vitest';
import { HIP, paintPoint } from '@brush-and-seek/geometry';
import { picturePaintPoint } from './paint-input';
import type { View } from '@brush-and-seek/protocol';

it('maps a rotated, flipped silhouette around its displayed Hip Anchor', () => {
  const h: View['hiders'][number] = {
    playerId: 'p',
    slot: 1,
    x: 0.4,
    y: 0.6,
    z: 1,
    pose: 'standing',
    facing: 'left',
    spinAngle: 90,
    strokes: [],
    pendingSwitch: null,
  };
  expect(
    picturePaintPoint({ x: 0.4, y: 0.6 }, h, { width: 960, height: 540 }),
  ).toEqual(paintPoint(HIP.x, HIP.y));
  const p = picturePaintPoint({ x: 0.41, y: 0.6 }, h, {
    width: 960,
    height: 540,
  });
  expect(p[0]).toBeCloseTo(paintPoint(HIP.x, HIP.y)[0]);
  expect(p[1]).toBeLessThan(paintPoint(HIP.x, HIP.y)[1]);
});
