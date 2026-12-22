import { expect, it } from 'vitest';
import { silhouetteDistance } from './hit-mask';
import { HIP, POSES, bodyScale } from './index';

it.each(POSES)(
  'U06: %s uses the visible binary mask through Facing and rotation',
  (pose) => {
    for (const facing of ['left', 'right'] as const)
      for (const spinAngle of [0, 90, 225, 359]) {
        const hider = { pose, facing, spinAngle, x: 0.5, y: 0.5 };
        expect(silhouetteDistance(hider, hider, 960, 600)).toBe(0);
        const head = {
          standing: [128, 47],
          crouching: [123, 96],
          lying: [47, 139],
          'arms-raised': [128, 47],
          sitting: [128, 74],
        }[pose]!;
        const scale = bodyScale(960, 600),
          angle = (spinAngle * Math.PI) / 180;
        const dx = (head[0]! - HIP.x) * scale * (facing === 'left' ? -1 : 1),
          dy = (head[1]! - HIP.y) * scale;
        const point = {
          x: 0.5 + (dx * Math.cos(angle) - dy * Math.sin(angle)) / 960,
          y: 0.5 + (dx * Math.sin(angle) + dy * Math.cos(angle)) / 600,
        };
        expect(silhouetteDistance(hider, point, 960, 600)).toBe(0);
        expect(silhouetteDistance(hider, { x: 0, y: 0 }, 960, 600, 9)).toBe(
          Infinity,
        );
      }
  },
);

it('U06: a leg gap is empty and touch tolerance measures distance to occupied mask cells', () => {
  const hider = {
    pose: 'standing' as const,
    facing: 'right' as const,
    spinAngle: 0,
    x: 0.5,
    y: 0.5,
  };
  const scale = bodyScale(960, 600);
  const gap = { x: 0.5, y: 0.5 + ((220 - HIP.y) * scale) / 600 };
  expect(silhouetteDistance(hider, gap, 960, 600)).toBe(Infinity);
  const near = { x: 0.5 + ((HIP.x - 108) * scale) / 960, y: 0.5 };
  const distance = silhouetteDistance(hider, near, 960, 600, 9);
  expect(distance).toBeGreaterThan(0);
  expect(distance).toBeLessThan(9);
  expect(silhouetteDistance(hider, near, 960, 600)).toBe(Infinity);
});
