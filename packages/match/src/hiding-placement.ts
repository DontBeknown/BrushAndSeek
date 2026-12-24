import { POSES, spawnBounds, hipsSeparated } from '@brush-and-seek/geometry';
import type { Facing, Pose, ConfirmedPaint } from '@brush-and-seek/geometry';
import { randomUnit } from './role-draw';
import type { Picture } from './selection-match';

export type Hider = {
  playerId: string;
  slot: number;
  x: number;
  y: number;
  z: number;
  pose: Pose;
  facing: Facing;
  spinAngle: number;
  flipUntil?: number | null;
  strokes: ConfirmedPaint[];
  pendingSwitch: { toSlot: number; completesAt: number; order?: number } | null;
  switchRevision?: number;
  poseRevision?: number;
  pendingPose?: { toPose: Pose; completesAt: number } | null;
};
export function placeHiders(
  ids: string[],
  pictures: Picture[],
  random: () => number,
): Hider[] {
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(randomUnit(random) * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const placed: Hider[] = [];
  for (const playerId of ids) {
    const pose = POSES[Math.floor(randomUnit(random) * POSES.length)]!;
    const facing = randomUnit(random) < 0.5 ? 'left' : 'right';
    const picture = pictures[Math.floor(randomUnit(random) * pictures.length)]!;
    const bounds = spawnBounds(pose, facing, picture.width, picture.height);
    const free = (point: { x: number; y: number }) =>
      placed.every(
        (other) =>
          other.slot !== picture.slot ||
          hipsSeparated(point, other, picture.width, picture.height),
      );
    let point: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 64; attempt++) {
      const candidate = {
        x: bounds.minX + randomUnit(random) * (bounds.maxX - bounds.minX),
        y: bounds.minY + randomUnit(random) * (bounds.maxY - bounds.minY),
      };
      if (free(candidate)) {
        point = candidate;
        break;
      }
    }
    // Bound retries for a degenerate random source without redrawing the body.
    for (let y = 0; point === null && y <= 16; y++)
      for (let x = 0; point === null && x <= 16; x++) {
        const candidate = {
          x: bounds.minX + (x / 16) * (bounds.maxX - bounds.minX),
          y: bounds.minY + (y / 16) * (bounds.maxY - bounds.minY),
        };
        if (free(candidate)) point = candidate;
      }
    if (!point) throw new Error('No valid spawn position');
    placed.push({
      playerId,
      slot: picture.slot,
      ...point,
      z: order.indexOf(playerId),
      pose,
      facing,
      spinAngle: 0,
      flipUntil: null,
      strokes: [],
      pendingSwitch: null,
      switchRevision: 0,
      poseRevision: 0,
      pendingPose: null,
    });
  }
  return placed;
}
