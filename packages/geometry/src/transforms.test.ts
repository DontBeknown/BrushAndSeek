import { expect, it } from 'vitest';
import {
  rotatedBounds,
  turnWithinPicture,
  wrapAngle,
  spawnBounds,
  POSES,
} from './index';
it('U05: stops a full spin at the first swept edge even though its final angle fits', () => {
  const b = rotatedBounds('lying', 'right', 960, 600, 0);
  const body = {
    pose: 'lying' as const,
    facing: 'right' as const,
    spinAngle: 0,
    x: 0.5,
    y: b.minY,
  };
  const delta = turnWithinPicture(body, 360, 960, 600);
  expect(delta).toBeGreaterThanOrEqual(0);
  expect(delta).toBeLessThan(90);
  const contact = rotatedBounds(body.pose, body.facing, 960, 600, delta);
  expect(body.y + 1e-10).toBeGreaterThanOrEqual(contact.minY);
  const beyond = rotatedBounds(body.pose, body.facing, 960, 600, delta + 0.001);
  expect(body.y).toBeLessThan(beyond.minY);
});
it('U05: unrotated bounds agree with spawn bounds and opposite turns wrap', () => {
  for (const pose of POSES)
    for (const facing of ['left', 'right'] as const)
      expect(rotatedBounds(pose, facing, 960, 600, 0)).toEqual(
        spawnBounds(pose, facing, 960, 600),
      );
  expect(wrapAngle(358 + 4.5)).toBe(2.5);
  expect(wrapAngle(-4)).toBe(356);
});
