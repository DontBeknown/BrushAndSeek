import { poseSegments, inSegment, maskContains, MASK_SIZE } from './index';
import type { Pose } from './index';
import type { ConfirmedPaint } from './paint-types';

// v1 maps the prototype capsules to distinct atlas islands. Leg islands split
// at the knee in every Pose, including the straight-legged standing artwork.
export const STANDING_WIDTH = 86;
export const PAINT_PADDING = STANDING_WIDTH / 2;
const extent = () => MASK_SIZE + 2 * PAINT_PADDING;
export function paintPoint(x: number, y: number): [number, number] {
  return [(x + PAINT_PADDING) / extent(), (y + PAINT_PADDING) / extent()];
}
export function paintBodyPoint([x, y]: [number, number]): [number, number] {
  return [x * extent() - PAINT_PADDING, y * extent() - PAINT_PADDING];
}
type Segment = readonly [number, number, number, number, number];
function surfaces(pose: Pose): readonly Segment[] {
  const s = poseSegments[pose];
  if (s.length === 8) return s;
  return [
    ...s.slice(0, 4),
    ...s.slice(4).flatMap(([ax, ay, bx, by, r]) => {
      const mx = (ax + bx) / 2,
        my = (ay + by) / 2;
      return [
        [ax, ay, mx, my, r],
        [mx, my, bx, by, r],
      ] as Segment[];
    }),
  ];
}
// Coordinates are authored once for v1, with a common density on canonical
// surfaces. Hidden surfaces never share atlas islands with foreground limbs.
const islands = [
  [0, 0, 102, 102],
  [102, 0, 108, 306],
  [210, 0, 54, 222],
  [264, 0, 54, 222],
  [318, 0, 60, 180],
  [378, 0, 60, 180],
  [318, 180, 60, 180],
  [378, 180, 60, 180],
] as const;
export function uvAt(pose: Pose, x: number, y: number): number {
  if (!maskContains(pose, x, y)) return -1;
  const parts = surfaces(pose);
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i]!;
    // Use the same pixel-center coverage as the binary silhouette at its edge.
    if (!inSegment(Math.floor(x) + 0.5, Math.floor(y) + 0.5, part)) continue;
    const [ax, ay, bx, by, r] = part;
    const length = Math.hypot(bx - ax, by - ay);
    const dx = length ? (bx - ax) / length : 0;
    const dy = length ? (by - ay) / length : 1;
    const along = (x - ax) * dx + (y - ay) * dy;
    const across = (x - ax) * dy - (y - ay) * dx;
    const u = Math.max(0, Math.min(1, (across + r) / (2 * r)));
    const v = Math.max(
      0,
      Math.min(
        1,
        (length ? along / length + 0.15 : ((along + r) / (2 * r)) * 1.3) / 1.3,
      ),
    );
    const [left, top, width, height] = islands[i]!;
    return (
      (top + Math.round(v * (height - 1) + 1e-9)) * 512 +
      left +
      Math.round(u * (width - 1) + 1e-9)
    );
  }
  return -1;
}
const maps = new Map<Pose, Int32Array>();
function poseMap(pose: Pose): Int32Array {
  let map = maps.get(pose);
  if (!map) {
    map = new Int32Array(512 * 512);
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++)
        map[y * 512 + x] = uvAt(pose, (x + 0.5) / 2, (y + 0.5) / 2);
    maps.set(pose, map);
  }
  return map;
}
export class PaintTexture {
  readonly pixels = new Uint8ClampedArray(512 * 512 * 4).fill(255);
  private previous: { id: string; point: [number, number] } | null = null;
  append(fragments: ConfirmedPaint[]): void {
    for (const s of fragments) {
      if (s.begin) this.previous = null;
      const diameter = STANDING_WIDTH * s.size;
      for (const normalized of s.points) {
        const point = paintBodyPoint(normalized);
        const previous =
          this.previous?.id === s.strokeId ? this.previous.point : null;
        if (!previous) this.dab(s, point, diameter);
        else {
          const distance = Math.hypot(
            point[0] - previous[0],
            point[1] - previous[1],
          );
          const n = Math.ceil(distance / (0.25 * diameter));
          for (let i = 1; i <= n; i++)
            this.dab(
              s,
              [
                previous[0] + ((point[0] - previous[0]) * i) / n,
                previous[1] + ((point[1] - previous[1]) * i) / n,
              ],
              diameter,
            );
        }
        this.previous = { id: s.strokeId, point };
      }
      if (s.end) this.previous = null;
    }
  }
  private dab(
    s: ConfirmedPaint,
    [x, y]: [number, number],
    diameter: number,
  ): void {
    const radius = diameter / 2,
      map = poseMap(s.drawingPose);
    const color = [1, 3, 5].map((i) => parseInt(s.color.slice(i, i + 2), 16));
    const covered = new Set<number>();
    for (
      let row = Math.max(0, Math.floor((y - radius) * 2));
      row < Math.min(512, Math.ceil((y + radius) * 2));
      row++
    )
      for (
        let col = Math.max(0, Math.floor((x - radius) * 2));
        col < Math.min(512, Math.ceil((x + radius) * 2));
        col++
      ) {
        if (
          ((col + 0.5) / 2 - x) ** 2 + ((row + 0.5) / 2 - y) ** 2 >
          radius ** 2
        )
          continue;
        const uv = map[row * 512 + col]!;
        if (uv < 0 || covered.has(uv)) continue;
        covered.add(uv);
        for (let c = 0; c < 3; c++)
          this.pixels[uv * 4 + c] = Math.round(
            this.pixels[uv * 4 + c]! * (1 - s.opacity) + color[c]! * s.opacity,
          );
      }
  }
}
export function posePixels(
  texture: PaintTexture,
  pose: Pose,
): Uint8ClampedArray {
  const result = new Uint8ClampedArray(512 * 512 * 4),
    map = poseMap(pose);
  for (let i = 0; i < map.length; i++) {
    const uv = map[i]!;
    if (uv >= 0) result.set(texture.pixels.subarray(uv * 4, uv * 4 + 4), i * 4);
  }
  return result;
}
