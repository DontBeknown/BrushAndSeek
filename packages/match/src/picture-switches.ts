import type { Hider } from './hiding-placement';
export function restorePendingSwitch(value: unknown): Hider['pendingSwitch'] {
  if (value === null || value === undefined) return null;
  if (
    typeof value !== 'object' ||
    !('toSlot' in value) ||
    !('completesAt' in value) ||
    typeof value.toSlot !== 'number' ||
    !Number.isInteger(value.toSlot) ||
    value.toSlot < 1 ||
    value.toSlot > 4 ||
    typeof value.completesAt !== 'number' ||
    !Number.isSafeInteger(value.completesAt) ||
    value.completesAt < 0 ||
    ('order' in value &&
      value.order !== undefined &&
      (typeof value.order !== 'number' ||
        !Number.isSafeInteger(value.order) ||
        value.order < 1))
  )
    throw new Error('Invalid pending switch checkpoint');
  return {
    toSlot: value.toSlot,
    completesAt: value.completesAt,
    ...('order' in value && value.order !== undefined
      ? { order: Number(value.order) }
      : {}),
  };
}
