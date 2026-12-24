import { POSES, rotatedBounds } from '@brush-and-seek/geometry';
import type { Pose } from '@brush-and-seek/geometry';
import type { Hider } from './hiding-placement';
import { RuleError } from './rule-error';

export function requirePoseFits(
  hider: Hider,
  pose: Pose,
  width: number,
  height: number,
): void {
  if (!POSES.includes(pose)) throw new RuleError('INVALID_INPUT');
  const bounds = rotatedBounds(
    pose,
    hider.facing,
    width,
    height,
    hider.spinAngle,
  );
  if (
    hider.x < bounds.minX ||
    hider.x > bounds.maxX ||
    hider.y < bounds.minY ||
    hider.y > bounds.maxY
  )
    throw new RuleError('OUT_OF_BOUNDS');
}
export function applyPose(hider: Hider, pose: Pose, frontZ: number): void {
  const last = hider.strokes.at(-1);
  if (last && !last.end)
    hider.strokes.push({ ...last, begin: false, end: true, points: [] });
  hider.pose = pose;
  hider.poseRevision = (hider.poseRevision ?? 0) + 1;
  hider.pendingPose = null;
  hider.z = frontZ;
}
export function restorePendingPose(
  value: unknown,
): Exclude<Hider['pendingPose'], undefined> {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== 'object' ||
    !('toPose' in value) ||
    !('completesAt' in value) ||
    !POSES.includes(value.toPose as Pose) ||
    typeof value.completesAt !== 'number' ||
    !Number.isSafeInteger(value.completesAt) ||
    value.completesAt < 0
  )
    throw new Error('Invalid pending Pose checkpoint');
  return { toPose: value.toPose as Pose, completesAt: value.completesAt };
}
