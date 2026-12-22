import { HIP, MASK_SIZE, bodyScale, maskContains } from './index';
import type { Facing, Pose } from './index';

export type Silhouette = {
  x: number;
  y: number;
  pose: Pose;
  facing: Facing;
  spinAngle: number;
};

/** Distance to the historical binary mask, in picture pixels; zero is a direct hit. */
export function silhouetteDistance(
  hider: Silhouette,
  point: { x: number; y: number },
  width: number,
  height: number,
  tolerancePx = 0,
): number {
  const scale = bodyScale(width, height),
    radians = (-hider.spinAngle * Math.PI) / 180;
  const dx = ((point.x - hider.x) * width) / scale,
    dy = ((point.y - hider.y) * height) / scale;
  const x =
    (dx * Math.cos(radians) - dy * Math.sin(radians)) *
      (hider.facing === 'left' ? -1 : 1) +
    HIP.x;
  const y = dx * Math.sin(radians) + dy * Math.cos(radians) + HIP.y;
  if (maskContains(hider.pose, x, y)) return 0;
  const radius = tolerancePx / scale;
  let distance = Infinity;
  // Only inspect cells within the capped footprint, including limb gaps.
  for (
    let row = Math.max(0, Math.floor(y - radius));
    row <= Math.min(MASK_SIZE - 1, Math.floor(y + radius));
    row++
  )
    for (
      let column = Math.max(0, Math.floor(x - radius));
      column <= Math.min(MASK_SIZE - 1, Math.floor(x + radius));
      column++
    ) {
      if (!maskContains(hider.pose, column, row)) continue;
      const d =
        Math.hypot(
          Math.max(column - x, 0, x - column - 1),
          Math.max(row - y, 0, y - row - 1),
        ) * scale;
      if (d <= tolerancePx) distance = Math.min(distance, d);
    }
  return distance;
}
