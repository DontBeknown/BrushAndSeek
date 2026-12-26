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
const surfaceCache = new Map<Pose, readonly Segment[]>();
function surfaces(pose: Pose): readonly Segment[] {
  const cached = surfaceCache.get(pose);
  if (cached) return cached;
  const s = poseSegments[pose];
  if (s.length === 8) return s;
  const result: Segment[] = [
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
  surfaceCache.set(pose, result);
  return result;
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
const inverseMaps = new Map<Pose, Float32Array[]>();
const tile = 16,
  stride = 256 / tile;
function inversePose(pose: Pose): Float32Array[] {
  const cached = inverseMaps.get(pose);
  if (cached) return cached;
  const entries = Array.from({ length: stride * stride }, (): number[] => []),
    parts = surfaces(pose);
  function add(index: number, x: number, y: number) {
    entries[
      Math.floor(Math.fround(y) / tile) * stride +
        Math.floor(Math.fround(x) / tile)
    ]!.push(index, x, y);
  }
  for (const [i, part] of parts.entries()) {
    const [ax, ay, bx, by, r] = part,
      length = Math.hypot(bx - ax, by - ay);
    const dx = length ? (bx - ax) / length : 0,
      dy = length ? (by - ay) / length : 1;
    const [left, top, width, height] = islands[i]!;
    for (let row = 0; row < height; row++)
      for (let col = 0; col < width; col++) {
        const across = (col / (width - 1)) * 2 * r - r;
        const along = length
          ? ((row / (height - 1)) * 1.3 - 0.15) * length
          : (row / (height - 1)) * 2 * r - r;
        const x = ax + along * dx + across * dy,
          y = ay + along * dy - across * dx;
        const uv = uvAt(pose, x, y);
        const index = (top + row) * 512 + left + col;
        if (uv === index) add(index, x, y);
      }
  }
  // At joints and rounded edges the inverse center can fall on a different limb.
  const map = poseMap(pose);
  for (let i = 0; i < map.length; i++) {
    if (map[i]! >= 0)
      add(map[i]!, ((i % 512) + 0.5) / 2, (Math.floor(i / 512) + 0.5) / 2);
  }
  const result = entries.map((bin) => new Float32Array(bin));
  inverseMaps.set(pose, result);
  return result;
}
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
// One synchronous dab can reach a texel through several samples. Blend it once.
let lastDab: Uint32Array | undefined;
let dabId = 0;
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
      inverse = inversePose(s.drawingPose);
    const color = [1, 3, 5].map((i) => parseInt(s.color.slice(i, i + 2), 16));
    lastDab ??= new Uint32Array(512 * 512);
    if (++dabId > 0xffffffff) {
      lastDab.fill(0);
      dabId = 1;
    }
    for (
      let row = Math.max(0, Math.floor((y - radius) / tile));
      row <= Math.min(stride - 1, Math.floor((y + radius) / tile));
      row++
    )
      for (
        let col = Math.max(0, Math.floor((x - radius) / tile));
        col <= Math.min(stride - 1, Math.floor((x + radius) / tile));
        col++
      ) {
        const bin = inverse[row * stride + col]!;
        for (let i = 0; i < bin.length; i += 3) {
          const uv = bin[i]!;
          if (lastDab[uv] === dabId) continue;
          if ((bin[i + 1]! - x) ** 2 + (bin[i + 2]! - y) ** 2 > radius ** 2)
            continue;
          lastDab[uv] = dabId;
          for (let c = 0; c < 3; c++)
            this.pixels[uv * 4 + c] = Math.round(
              this.pixels[uv * 4 + c]! * (1 - s.opacity) +
                color[c]! * s.opacity,
            );
        }
      }
  }
}
export function posePixels(
  texture: PaintTexture,
  pose: Pose,
  result: Uint8ClampedArray = new Uint8ClampedArray(512 * 512 * 4),
): Uint8ClampedArray {
  const map = poseMap(pose);
  // Copy all four channels together, including transparent gaps after a pose change.
  const source = new Uint32Array(texture.pixels.buffer);
  const out = new Uint32Array(result.buffer, result.byteOffset, map.length);
  for (let i = 0; i < map.length; i++) {
    const uv = map[i]!;
    out[i] = uv < 0 ? 0 : source[uv]!;
  }
  return result;
}
