import type { Pose } from './index';
export type PaintFragment = {
  strokeId: string;
  begin: boolean;
  end: boolean;
  color: string;
  opacity: number;
  size: number;
  points: [number, number][];
};
export type ConfirmedPaint = PaintFragment & { drawingPose: Pose };
export function isPaintFragment(value: unknown): value is PaintFragment {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Record<string, unknown>;
  const percent = (v: unknown) =>
    typeof v === 'number' &&
    v >= 0.01 &&
    v <= 1 &&
    Math.abs(v * 100 - Math.round(v * 100)) < 1e-10;
  return (
    typeof s.strokeId === 'string' &&
    s.strokeId.length > 0 &&
    s.strokeId.length <= 128 &&
    typeof s.begin === 'boolean' &&
    typeof s.end === 'boolean' &&
    typeof s.color === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(s.color) &&
    percent(s.size) &&
    percent(s.opacity) &&
    Array.isArray(s.points) &&
    s.points.length <= 64 &&
    (s.points.length > 0 || (!s.begin && s.end)) &&
    s.points.every(
      (p: unknown) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every(
          (n: unknown) =>
            typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1,
        ),
    )
  );
}
