import { HIP, bodyScale, maskContains } from './index';
import type { Pose, Facing } from './index';
// Convex hull of occupied mask-cell corners: exact extrema for every rotation.
type Point = { x: number; y: number };
function outline(pose: Pose): Point[] {
  const points: Point[] = [];
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++)
      if (maskContains(pose, x, y)) {
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ])
          points.push({ x: x + dx! - HIP.x, y: y + dy! - HIP.y });
      }
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (a: Point, b: Point, c: Point) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const half = (ps: Point[]) => {
    const h: Point[] = [];
    for (const p of ps) {
      while (h.length > 1 && cross(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop();
      h.push(p);
    }
    return h;
  };
  return [...half(points).slice(0, -1), ...half(points.reverse()).slice(0, -1)];
}
// Lazy initialization avoids package entry-point initialization cycles.
const outlines = new Map<Pose, Point[]>();
function vertices(pose: Pose, facing: Facing): Point[] {
  if (!outlines.has(pose)) outlines.set(pose, outline(pose));
  return outlines
    .get(pose)!
    .map((p) => ({ x: p.x * (facing === 'left' ? -1 : 1), y: p.y }));
}
export function wrapAngle(angle: number): number {
  return ((angle % 360) + 360) % 360;
}
export function angleDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}
export function rotatedBounds(
  pose: Pose,
  facing: Facing,
  width: number,
  height: number,
  angle: number,
) {
  const r = (angle * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r),
    scale = bodyScale(width, height);
  const ps = vertices(pose, facing).map((p) => ({
    x: (p.x * c - p.y * s) * scale,
    y: (p.x * s + p.y * c) * scale,
  }));
  return {
    minX: -Math.min(...ps.map((p) => p.x)) / width,
    maxX: 1 - Math.max(...ps.map((p) => p.x)) / width,
    minY: -Math.min(...ps.map((p) => p.y)) / height,
    maxY: 1 - Math.max(...ps.map((p) => p.y)) / height,
  };
}
/** First outward crossing of any occupied cell's swept arc, including full turns. */
export function turnWithinPicture(
  body: { pose: Pose; facing: Facing; spinAngle: number; x: number; y: number },
  delta: number,
  width: number,
  height: number,
): number {
  if (!delta) return 0;
  const scale = bodyScale(width, height),
    start = (body.spinAngle * Math.PI) / 180,
    sign = Math.sign(delta),
    length = (Math.abs(delta) * Math.PI) / 180;
  let stop = length;
  const limits = [
    [-body.x * width, (1 - body.x) * width],
    [-body.y * height, (1 - body.y) * height],
  ];
  for (const p of vertices(body.pose, body.facing)) {
    for (const [axis, a, b] of [
      [0, p.x * scale, -p.y * scale],
      [1, p.y * scale, p.x * scale],
    ]) {
      const radius = Math.hypot(a!, b!),
        phase = Math.atan2(b!, a!);
      for (const [side, limit] of limits[axis!]!.entries()) {
        if (Math.abs(limit) > radius) continue;
        const root = Math.acos(Math.max(-1, Math.min(1, limit! / radius)));
        for (const theta of [phase + root, phase - root]) {
          let distance =
            (((sign * (theta - start)) % (2 * Math.PI)) + 2 * Math.PI) %
            (2 * Math.PI);
          if (distance > 2 * Math.PI - 1e-10) distance = 0;
          const derivative =
            sign * (-a! * Math.sin(theta) + b! * Math.cos(theta));
          if (
            (side === 0 ? derivative < -1e-9 : derivative > 1e-9) &&
            distance < stop
          )
            stop = distance;
        }
      }
    }
  }
  return (sign * stop * 180) / Math.PI;
}

/** Bounds valid for every orientation travelled in this server interval. */
export function sweptBounds(
  pose: Pose,
  facing: Facing,
  width: number,
  height: number,
  startAngle: number,
  delta: number,
) {
  const start = (startAngle * Math.PI) / 180,
    travel = (Math.abs(delta) * Math.PI) / 180,
    sign = Math.sign(delta) || 1,
    scale = bodyScale(width, height);
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of vertices(pose, facing)) {
    const include = (angle: number) => {
      const c = Math.cos(angle),
        s = Math.sin(angle),
        x = (p.x * c - p.y * s) * scale,
        y = (p.x * s + p.y * c) * scale;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    };
    include(start);
    include(start + (delta * Math.PI) / 180);
    for (const phase of [Math.atan2(-p.y, p.x), Math.atan2(p.x, p.y)])
      for (const angle of [phase, phase + Math.PI]) {
        const distance =
          (((sign * (angle - start)) % (2 * Math.PI)) + 2 * Math.PI) %
          (2 * Math.PI);
        if (distance <= travel) include(angle);
      }
  }
  return {
    minX: -minX / width,
    maxX: 1 - maxX / width,
    minY: -minY / height,
    maxY: 1 - maxY / height,
  };
}
