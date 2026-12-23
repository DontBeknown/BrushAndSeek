import { isPaintFragment, POSES } from '@brush-and-seek/geometry';
import type {
  ConfirmedPaint,
  PaintFragment,
  Pose,
} from '@brush-and-seek/geometry';
import { RuleError } from './rule-error';

/** Validate the entire batch before consuming sequence or changing movement. */
export function appendPaint(
  history: ConfirmedPaint[],
  fragments: PaintFragment[],
  pose: Pose,
): ConfirmedPaint[] {
  if (!Array.isArray(fragments) || fragments.length > 16)
    throw new RuleError('INVALID_INPUT');
  const result = [...history];
  const ids = new Set(history.map((s) => s.strokeId));
  for (const f of fragments) {
    validateFragment(result.at(-1), ids, f, pose);
    result.push({
      ...f,
      points: f.points.map((p) => [...p]),
      drawingPose: pose,
    });
  }
  return result;
}
function validateFragment(
  last: ConfirmedPaint | undefined,
  ids: Set<string>,
  f: PaintFragment,
  pose: Pose,
): void {
  if (!isPaintFragment(f)) throw new RuleError('INVALID_INPUT');
  if (f.begin) {
    // A fresh gesture may supersede an interrupted open stroke after reconnect.
    if (ids.has(f.strokeId)) throw new RuleError('INVALID_INPUT');
    ids.add(f.strokeId);
  } else if (
    !last ||
    last.end ||
    last.strokeId !== f.strokeId ||
    last.color !== f.color ||
    last.size !== f.size ||
    last.opacity !== f.opacity ||
    last.drawingPose !== pose
  )
    throw new RuleError('INVALID_INPUT');
}
export function restorePaint(value: unknown): ConfirmedPaint[] {
  if (!Array.isArray(value)) throw new Error('Invalid paint checkpoint');
  const history: ConfirmedPaint[] = [],
    ids = new Set<string>();
  for (const s of value as unknown[]) {
    if (
      typeof s !== 'object' ||
      !s ||
      !('drawingPose' in s) ||
      !POSES.includes(s.drawingPose as Pose) ||
      !isPaintFragment(s)
    )
      throw new Error('Invalid paint checkpoint');
    validateFragment(history.at(-1), ids, s, s.drawingPose as Pose);
    history.push({
      ...s,
      drawingPose: s.drawingPose as Pose,
      points: s.points.map((p) => [...p]),
    });
  }
  return history;
}
