import { expect, it } from 'vitest';
import { PaintTexture, paintPoint, posePixels, uvAt } from './paint';
import type { ConfirmedPaint } from './paint-types';
import { POSES, maskContains } from './index';

it('I03: every visible silhouette sample has a paint mapping and gaps have none', () => {
  let mismatches = 0;
  for (const pose of POSES)
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const bx = (x + 0.5) / 2,
          by = (y + 0.5) / 2;
        if (uvAt(pose, bx, by) >= 0 !== maskContains(pose, bx, by))
          mismatches++;
      }
  expect(mismatches).toBe(0);
});

const dot: ConfirmedPaint = {
  strokeId: 's',
  begin: true,
  end: true,
  color: '#000000',
  opacity: 0.5,
  size: 0.1,
  drawingPose: 'standing',
  points: [paintPoint(128, 110)],
};
it('I03: a translucent dab blends once, leaves gaps clear and erases to opaque white', () => {
  const texture = new PaintTexture();
  texture.append([dot]);
  const pixels = posePixels(texture, 'standing');
  const center = (220 * 512 + 256) * 4;
  expect([...pixels.slice(center, center + 4)]).toEqual([128, 128, 128, 255]);
  expect(pixels[(270 * 512 + 20) * 4 + 3]).toBe(0);
  texture.append([{ ...dot, strokeId: 'erase', color: '#FFFFFF', opacity: 1 }]);
  expect([
    ...posePixels(texture, 'standing').slice(center, center + 4),
  ]).toEqual([255, 255, 255, 255]);
});
it('I03: fragmented strokes across joints and gaps replay identically without repainting the boundary', () => {
  const path: ConfirmedPaint = {
    ...dot,
    points: [paintPoint(94, 137), paintPoint(128, 110), paintPoint(162, 137)],
  };
  const live = new PaintTexture();
  live.append([{ ...path, end: false, points: path.points.slice(0, 2) }]);
  live.append([{ ...path, begin: false, points: path.points.slice(2) }]);
  const replay = new PaintTexture();
  replay.append([path]);
  expect(live.pixels).toEqual(replay.pixels);
  expect(posePixels(live, 'standing')[(274 * 512 + 188) * 4]).toBeLessThan(255);
});
it('I03: pose maps preserve the same wrist and keep overlapping surfaces separate', () => {
  expect(uvAt('standing', 162, 137)).toBe(uvAt('arms-raised', 180, 33));
  expect(uvAt('standing', 128, 110)).not.toBe(uvAt('standing', 162, 137));
  expect(uvAt('standing', 0, 0)).toBe(-1);
});

it('U04: painted wrists follow their surfaces after Pose changes and replay', () => {
  const history: ConfirmedPaint[] = [
    {
      ...dot,
      strokeId: 'left',
      color: '#FF0000',
      opacity: 1,
      size: 0.3,
      points: [paintPoint(94, 137)],
    },
    {
      ...dot,
      strokeId: 'right',
      color: '#0000FF',
      opacity: 1,
      size: 0.3,
      points: [paintPoint(162, 137)],
    },
  ];
  const texture = new PaintTexture();
  texture.append(history);
  for (const pose of POSES) posePixels(texture, pose);
  const pixels = posePixels(texture, 'arms-raised');
  const left = (66 * 512 + 152) * 4,
    right = (66 * 512 + 360) * 4;
  expect([...pixels.slice(left, left + 4)]).toEqual([255, 0, 0, 255]);
  expect([...pixels.slice(right, right + 4)]).toEqual([0, 0, 255, 255]);
  const restored = new PaintTexture();
  restored.append(history);
  expect(posePixels(restored, 'standing')).toEqual(
    posePixels(texture, 'standing'),
  );
});
it('reuses the display buffer and clears the previous pose on redraw', () => {
  const atlas = new PaintTexture();
  const buffer = posePixels(atlas, 'standing');
  atlas.append([dot]);
  expect(posePixels(atlas, 'crouching', buffer) === buffer).toBe(true);
  expect(buffer).toEqual(posePixels(atlas, 'crouching'));
});
it.each(POSES)(
  'paints every visible pixel of %s including joints and edges',
  (drawingPose) => {
    const texture = new PaintTexture();
    for (let y = 0; y <= 256; y += 32)
      texture.append([
        {
          ...dot,
          drawingPose,
          opacity: 1,
          size: 1,
          points: [paintPoint(0, y), paintPoint(256, y)],
        },
      ]);
    const pixels = posePixels(texture, drawingPose);
    let missed = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i + 3] && pixels[i]) missed++;
    expect(missed).toBe(0);
  },
);
