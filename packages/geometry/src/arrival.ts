import type { HipBounds, PicturePoint } from './movement';
// Picture-pixel tolerance applies to boundaries, duplicate points and distance ties.
const EPS = 1e-8,
  TAU = 2 * Math.PI;
export function nearestOpenHip(
  request: PicturePoint,
  bounds: HipBounds,
  occupied: readonly PicturePoint[],
  width: number,
  height: number,
  random: () => number,
): PicturePoint {
  const p = { x: request.x * width, y: request.y * height },
    r = 0.015 * Math.min(width, height),
    r2 = r * r;
  const box = {
    left: bounds.minX * width,
    right: bounds.maxX * width,
    top: bounds.minY * height,
    bottom: bounds.maxY * height,
  };
  const circles = occupied
    .map((o) => ({ x: o.x * width, y: o.y * height }))
    .filter(
      (c, i, all) =>
        all.findIndex((o) => Math.hypot(o.x - c.x, o.y - c.y) < EPS) === i,
    );
  const distance = (a: PicturePoint, b: PicturePoint) =>
    (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const valid = (q: PicturePoint) =>
    q.x >= box.left - EPS &&
    q.x <= box.right + EPS &&
    q.y >= box.top - EPS &&
    q.y <= box.bottom + EPS &&
    circles.every((c) => distance(q, c) >= r2 - EPS);
  const normalized = (q: PicturePoint) => ({
    x: Math.max(box.left, Math.min(box.right, q.x)) / width,
    y: Math.max(box.top, Math.min(box.bottom, q.y)) / height,
  });
  if (valid(p)) return normalized(p);
  const candidates: PicturePoint[] = [],
    cuts = circles.map(() => [0, TAU]);
  const add = (q: PicturePoint) => {
    if (valid(q) && !candidates.some((c) => distance(c, q) < EPS))
      candidates.push(q);
  };
  const boundary = (q: PicturePoint, i: number) => {
    add(q);
    const c = circles[i]!;
    cuts[i]!.push((Math.atan2(q.y - c.y, q.x - c.x) + TAU) % TAU);
  };
  const clamp = (v: number, a: number, b: number) =>
    Math.max(a, Math.min(b, v));
  for (const x of [box.left, box.right]) {
    add({ x, y: box.top });
    add({ x, y: box.bottom });
    add({ x, y: clamp(p.y, box.top, box.bottom) });
  }
  for (const y of [box.top, box.bottom])
    add({ x: clamp(p.x, box.left, box.right), y });
  for (const [i, c] of circles.entries()) {
    const length = Math.hypot(p.x - c.x, p.y - c.y);
    if (length > EPS)
      add({
        x: c.x + (r * (p.x - c.x)) / length,
        y: c.y + (r * (p.y - c.y)) / length,
      });
    else
      for (const [dx, dy] of [
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
      ] as const)
        add({ x: c.x + dx, y: c.y + dy });
    for (const x of [box.left, box.right]) {
      const d = r2 - (x - c.x) ** 2;
      if (d >= -EPS)
        for (const y of [
          c.y - Math.sqrt(Math.max(0, d)),
          c.y + Math.sqrt(Math.max(0, d)),
        ])
          if (y >= box.top - EPS && y <= box.bottom + EPS)
            boundary({ x, y }, i);
    }
    for (const y of [box.top, box.bottom]) {
      const d = r2 - (y - c.y) ** 2;
      if (d >= -EPS)
        for (const x of [
          c.x - Math.sqrt(Math.max(0, d)),
          c.x + Math.sqrt(Math.max(0, d)),
        ])
          if (x >= box.left - EPS && x <= box.right + EPS)
            boundary({ x, y }, i);
    }
    for (let j = 0; j < i; j++) {
      const other = circles[j]!,
        dx = other.x - c.x,
        dy = other.y - c.y,
        d = Math.hypot(dx, dy);
      if (d > 2 * r + EPS || d < EPS) continue;
      const h = Math.sqrt(Math.max(0, r2 - (d * d) / 4)),
        mx = (c.x + other.x) / 2,
        my = (c.y + other.y) / 2;
      for (const sign of [-1, 1]) {
        const q = { x: mx + sign * h * (-dy / d), y: my + sign * h * (dx / d) };
        boundary(q, i);
        boundary(q, j);
      }
    }
  }
  if (!candidates.length) throw new Error('No legal arrival position');
  const minimum = Math.min(...candidates.map((c) => distance(c, p)));
  // When P is a circle center, every legal arc on its circumference ties.
  const arcs: Array<{ center: PicturePoint; start: number; length: number }> =
    [];
  circles.forEach((c, i) => {
    if (distance(c, p) > EPS || Math.abs(minimum - r2) > EPS) return;
    const angles = [...new Set(cuts[i]!)].sort((a, b) => a - b);
    for (let k = 1; k < angles.length; k++) {
      const start = angles[k - 1]!,
        end = angles[k]!,
        mid = (start + end) / 2;
      if (
        end - start > EPS &&
        valid({ x: c.x + r * Math.cos(mid), y: c.y + r * Math.sin(mid) })
      )
        arcs.push({ center: c, start, length: end - start });
    }
  });
  const draw = () => {
    const n = random();
    if (!Number.isFinite(n) || n < 0 || n >= 1)
      throw new Error('Invalid arrival random draw');
    return n;
  };
  if (arcs.length) {
    let remaining = draw() * arcs.reduce((total, a) => total + a.length, 0);
    for (const a of arcs) {
      if (remaining < a.length) {
        const angle = a.start + remaining;
        return normalized({
          x: a.center.x + r * Math.cos(angle),
          y: a.center.y + r * Math.sin(angle),
        });
      }
      remaining -= a.length;
    }
  }
  const nearest = candidates
    .filter((c) => Math.abs(distance(c, p) - minimum) <= EPS)
    .sort((a, b) => a.x - b.x || a.y - b.y);
  return normalized(
    nearest.length === 1
      ? nearest[0]!
      : nearest[Math.floor(draw() * nearest.length)]!,
  );
}
