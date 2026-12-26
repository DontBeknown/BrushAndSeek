export type PicturePoint = { x: number; y: number };
export type HipBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export function moveHip(
  start: PicturePoint,
  displacementPx: PicturePoint,
  bounds: HipBounds,
  obstacles: readonly PicturePoint[],
  width: number,
  height: number,
  onSegment?: (point: PicturePoint, fraction: number) => void,
): PicturePoint {
  let x = start.x * width,
    y = start.y * height;
  let dx = displacementPx.x,
    dy = displacementPx.y;
  const radius = 0.015 * Math.min(width, height);
  const epsilon = 1e-9;
  let fraction = 0;
  // Each pass spends displacement or removes its inward component. A bounded
  // fallback stops safely in degenerate multi-contact configurations.
  for (let pass = 0; pass < 32 && Math.hypot(dx, dy) > epsilon; pass++) {
    let first = 1;
    let normals: PicturePoint[] = [];
    const contact = (t: number, nx: number, ny: number) => {
      if (t < -epsilon || t > 1 + epsilon) return;
      t = Math.max(0, Math.min(1, t));
      if (t < first - epsilon) {
        first = t;
        normals = [];
      }
      if (Math.abs(t - first) <= epsilon) normals.push({ x: nx, y: ny });
    };
    if (dx < 0) contact((bounds.minX * width - x) / dx, 1, 0);
    if (dx > 0) contact((bounds.maxX * width - x) / dx, -1, 0);
    if (dy < 0) contact((bounds.minY * height - y) / dy, 0, 1);
    if (dy > 0) contact((bounds.maxY * height - y) / dy, 0, -1);
    const lengthSquared = dx * dx + dy * dy;
    for (const other of obstacles) {
      const ox = x - other.x * width,
        oy = y - other.y * height;
      const dot = ox * dx + oy * dy;
      if (dot >= -epsilon) continue; // Tangent and departing contacts cannot block.
      const c = ox * ox + oy * oy - radius * radius;
      const discriminant = dot * dot - lengthSquared * c;
      if (discriminant < 0) continue;
      const t =
        c <= epsilon ? 0 : (-dot - Math.sqrt(discriminant)) / lengthSquared;
      const nx = ox + dx * t,
        ny = oy + dy * t;
      const distance = Math.hypot(nx, ny);
      if (distance > epsilon) contact(t, nx / distance, ny / distance);
    }
    x += dx * first;
    y += dy * first;
    fraction += (1 - fraction) * first;
    onSegment?.({ x: x / width, y: y / height }, fraction);
    dx *= 1 - first;
    dy *= 1 - first;
    if (!normals.length || first === 1) break;
    const candidates = [
      { x: dx, y: dy },
      { x: 0, y: 0 },
      ...normals.map((n) => {
        const inward = Math.min(0, dx * n.x + dy * n.y);
        return { x: dx - inward * n.x, y: dy - inward * n.y };
      }),
    ];
    const feasible = candidates.filter((d) =>
      normals.every((n) => d.x * n.x + d.y * n.y >= -epsilon),
    );
    feasible.sort(
      (a, b) => Math.hypot(a.x - dx, a.y - dy) - Math.hypot(b.x - dx, b.y - dy),
    );
    const remaining = feasible[0]!;
    dx = remaining.x;
    dy = remaining.y;
  }
  // Pixel-space contacts can round just outside the normalized checkpoint bounds.
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, x / width)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, y / height)),
  };
}
