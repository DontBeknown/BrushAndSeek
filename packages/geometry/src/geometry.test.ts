import { expect, it } from 'vitest';
import {
  POSES,
  HIP,
  MASK_SIZE,
  STANDING_HEIGHT,
  maskContains,
  bodyScale,
  spawnBounds,
  hipsSeparated,
} from './index';

it.each(POSES)(
  'U02: %s mask fits its full spawn bounds in both Facings',
  (pose) => {
    for (const facing of ['left', 'right'] as const)
      for (const [width, height] of [
        [1920, 1080],
        [1080, 1920],
        [1000, 1000],
      ] as const) {
        const bounds = spawnBounds(pose, facing, width, height);
        const scale = bodyScale(width, height);
        expect(STANDING_HEIGHT * scale).toBeCloseTo(
          0.15 * Math.min(width, height),
        );
        for (let y = 0; y < MASK_SIZE; y++)
          for (let x = 0; x < MASK_SIZE; x++)
            if (maskContains(pose, x, y)) {
              const dx =
                (facing === 'right' ? x - HIP.x : HIP.x - x - 1) * scale;
              expect(bounds.minX * width + dx).toBeGreaterThanOrEqual(-1e-10);
              expect(bounds.maxX * width + dx + scale).toBeLessThanOrEqual(
                width + 1e-10,
              );
              expect(
                bounds.minY * height + (y - HIP.y) * scale,
              ).toBeGreaterThanOrEqual(-1e-10);
              expect(
                bounds.maxY * height + (y + 1 - HIP.y) * scale,
              ).toBeLessThanOrEqual(height + 1e-10);
            }
      }
  },
);
it('U02: preserves gaps and enforces minimum Hip Anchor separation with equality', () => {
  expect(maskContains('standing', HIP.x, 210)).toBe(false);
  expect(maskContains('standing', HIP.x, HIP.y)).toBe(true);
  expect(
    hipsSeparated({ x: 0, y: 0 }, { x: 16.1 / 1920, y: 0 }, 1920, 1080),
  ).toBe(false);
  expect(
    hipsSeparated({ x: 0, y: 0 }, { x: 16.2 / 1920, y: 0 }, 1920, 1080),
  ).toBe(true);
});
