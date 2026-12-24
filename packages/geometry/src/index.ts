export const POSES = [
  'standing',
  'crouching',
  'lying',
  'arms-raised',
  'sitting',
] as const;
export { silhouetteDistance } from './hit-mask';
export { moveHip } from './movement';
export type { PicturePoint, HipBounds } from './movement';
export type { Silhouette } from './hit-mask';
export type Pose = (typeof POSES)[number];
export type Facing = 'left' | 'right';
export const POSE_MAP_VERSION = 'v1';
export const MASK_SIZE = 256;
export const HIP = { x: 128, y: 144 } as const;
// Versioned prototype silhouettes: connected capsules, sampled at pixel centers.
// The browser draws these exact binary masks; no rendering assets enter the Worker.
type Segment = readonly [number, number, number, number, number];
export const poseSegments: Record<Pose, readonly Segment[]> = {
  standing: [
    [128, 47, 128, 47, 17],
    [128, 78, 128, 144, 18],
    [113, 83, 94, 137, 9],
    [143, 83, 162, 137, 9],
    [119, 144, 108, 221, 10],
    [137, 144, 148, 221, 10],
  ],
  crouching: [
    [123, 96, 123, 96, 17],
    [123, 122, 128, 144, 18],
    [110, 124, 87, 159, 9],
    [139, 124, 160, 155, 9],
    [119, 144, 94, 172, 11],
    [94, 172, 123, 193, 10],
    [137, 144, 158, 175, 11],
    [158, 175, 140, 198, 10],
  ],
  lying: [
    [47, 139, 47, 139, 17],
    [78, 144, 128, 144, 18],
    [81, 131, 112, 109, 9],
    [81, 157, 116, 177, 9],
    [128, 135, 220, 125, 10],
    [128, 153, 220, 168, 10],
  ],
  'arms-raised': [
    [128, 47, 128, 47, 17],
    [128, 78, 128, 144, 18],
    [113, 83, 76, 33, 9],
    [143, 83, 180, 33, 9],
    [119, 144, 108, 221, 10],
    [137, 144, 148, 221, 10],
  ],
  sitting: [
    [128, 74, 128, 74, 17],
    [128, 103, 128, 144, 18],
    [113, 105, 99, 153, 9],
    [143, 105, 157, 153, 9],
    [119, 144, 89, 178, 11],
    [89, 178, 128, 185, 10],
    [137, 144, 167, 178, 11],
    [167, 178, 144, 185, 10],
  ],
};
export function inSegment(
  x: number,
  y: number,
  [ax, ay, bx, by, radius]: Segment,
): boolean {
  const dx = bx - ax,
    dy = by - ay;
  const t =
    dx === 0 && dy === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)),
        );
  return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= radius ** 2;
}
function buildMask(pose: Pose) {
  const bits = new Uint8Array((MASK_SIZE * MASK_SIZE) / 8);
  let minX = MASK_SIZE,
    minY = MASK_SIZE,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < MASK_SIZE; y++)
    for (let x = 0; x < MASK_SIZE; x++) {
      if (
        !poseSegments[pose].some((segment) =>
          inSegment(x + 0.5, y + 0.5, segment),
        )
      )
        continue;
      const index = y * MASK_SIZE + x;
      bits[index >> 3] = (bits[index >> 3] ?? 0) | (1 << (index & 7));
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + 1);
      maxY = Math.max(maxY, y + 1);
    }
  return { bits, minX, minY, maxX, maxY };
}
const masks = Object.fromEntries(
  POSES.map((pose) => [pose, buildMask(pose)]),
) as Record<Pose, ReturnType<typeof buildMask>>;
export const STANDING_HEIGHT = masks.standing.maxY - masks.standing.minY;
export function maskContains(pose: Pose, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= MASK_SIZE || y >= MASK_SIZE) return false;
  const index = Math.floor(y) * MASK_SIZE + Math.floor(x);
  return ((masks[pose].bits[index >> 3] ?? 0) & (1 << (index & 7))) !== 0;
}
export function bodyScale(width: number, height: number): number {
  return (0.15 * Math.min(width, height)) / STANDING_HEIGHT;
}
export function spawnBounds(
  pose: Pose,
  facing: Facing,
  width: number,
  height: number,
) {
  const mask = masks[pose],
    scale = bodyScale(width, height);
  const minX = facing === 'right' ? mask.minX - HIP.x : HIP.x - mask.maxX;
  const maxX = facing === 'right' ? mask.maxX - HIP.x : HIP.x - mask.minX;
  return {
    minX: (-minX * scale) / width,
    maxX: 1 - (maxX * scale) / width,
    minY: ((HIP.y - mask.minY) * scale) / height,
    maxY: 1 - ((mask.maxY - HIP.y) * scale) / height,
  };
}
export function hipsSeparated(
  a: { x: number; y: number },
  b: { x: number; y: number },
  width: number,
  height: number,
): boolean {
  return (
    ((a.x - b.x) * width) ** 2 + ((a.y - b.y) * height) ** 2 >=
    (0.015 * Math.min(width, height)) ** 2 - 1e-8
  );
}

export { isPaintFragment } from './paint-types';
export type { PaintFragment, ConfirmedPaint } from './paint-types';

export {
  PaintTexture,
  posePixels,
  paintPoint,
  paintBodyPoint,
  uvAt,
  PAINT_PADDING,
  STANDING_WIDTH,
} from './paint';

export {
  rotatedBounds,
  sweptBounds,
  turnWithinPicture,
  wrapAngle,
  angleDelta,
} from './transforms';

export { nearestOpenHip } from './arrival';
