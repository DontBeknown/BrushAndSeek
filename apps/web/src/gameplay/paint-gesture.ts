import {
  maskContains,
  paintBodyPoint,
  STANDING_WIDTH,
} from '@brush-and-seek/geometry';
import type { PaintFragment, Pose } from '@brush-and-seek/geometry';
export type Brush = Pick<PaintFragment, 'color' | 'opacity' | 'size'>;
type Point = [number, number];
function inside(p: Point) {
  return p.every((n) => n >= 0 && n <= 1);
}
function clip(a: Point, b: Point): [Point, Point] | null {
  let start = 0,
    end = 1;
  for (const axis of [0, 1] as const) {
    const d = b[axis] - a[axis];
    if (d === 0) {
      if (a[axis] < 0 || a[axis] > 1) return null;
      continue;
    }
    const low = (0 - a[axis]) / d,
      high = (1 - a[axis]) / d;
    start = Math.max(start, Math.min(low, high));
    end = Math.min(end, Math.max(low, high));
  }
  if (start > end) return null;
  const at = (t: number): Point => [
    Math.max(0, Math.min(1, a[0] + (b[0] - a[0]) * t)),
    Math.max(0, Math.min(1, a[1] + (b[1] - a[1]) * t)),
  ];
  return [at(start), at(end)];
}
/** Owns one captured gesture; clipping never redirects it to movement. */
export class PaintGesture {
  private previous: Point | null = null;
  private strokeId: string | null = null;
  constructor(
    private readonly pose: Pose,
    private readonly brush: Brush,
    private readonly send: (f: PaintFragment) => void,
  ) {}
  sample(point: Point): void {
    const previous = this.previous;
    if (previous && previous[0] === point[0] && previous[1] === point[1])
      return;
    this.previous = point;
    const segment = previous
      ? clip(previous, point)
      : inside(point)
        ? ([point, point] as [Point, Point])
        : null;
    if (!segment) {
      this.close();
      return;
    }
    const [a, b] = segment;
    if (this.strokeId) this.emit(false, false, [b]);
    else if (this.touches(a, b)) {
      this.strokeId = crypto.randomUUID();
      this.emit(true, false, a[0] === b[0] && a[1] === b[1] ? [a] : [a, b]);
    }
    if (!inside(point)) this.close();
  }
  end(): void {
    this.close();
    this.previous = null;
  }
  private close(): void {
    if (this.strokeId) this.emit(false, true, []);
    this.strokeId = null;
  }
  private emit(begin: boolean, end: boolean, points: Point[]): void {
    this.send({ ...this.brush, strokeId: this.strokeId!, begin, end, points });
  }
  private touches(a: Point, b: Point): boolean {
    const from = paintBodyPoint(a),
      to = paintBodyPoint(b),
      diameter = STANDING_WIDTH * this.brush.size,
      radius = diameter / 2;
    const count = Math.max(
      1,
      Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (diameter / 4)),
    );
    for (let i = 0; i <= count; i++) {
      const x = from[0] + ((to[0] - from[0]) * i) / count,
        y = from[1] + ((to[1] - from[1]) * i) / count;
      for (
        let row = Math.max(0, Math.floor((y - radius) * 2));
        row < Math.min(512, Math.ceil((y + radius) * 2));
        row++
      )
        for (
          let col = Math.max(0, Math.floor((x - radius) * 2));
          col < Math.min(512, Math.ceil((x + radius) * 2));
          col++
        )
          if (
            ((col + 0.5) / 2 - x) ** 2 + ((row + 0.5) / 2 - y) ** 2 <=
              radius ** 2 &&
            maskContains(this.pose, (col + 0.5) / 2, (row + 0.5) / 2)
          )
            return true;
    }
    return false;
  }
}
