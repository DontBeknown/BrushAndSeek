import { expect, it } from 'vitest';
import { PaintGesture } from './paint-gesture';
import { paintPoint } from '@brush-and-seek/geometry';
import type { PaintFragment } from '@brush-and-seek/geometry';
const brush = { color: '#123456', opacity: 0.5, size: 0.1 };
it('08: starts in empty space, crosses a limb, clips excursions and never connects across omitted motion', () => {
  const sent: PaintFragment[] = [];
  const gesture = new PaintGesture('standing', brush, (f) => sent.push(f));
  gesture.sample(paintPoint(-100, 110));
  gesture.sample(paintPoint(128, 110));
  gesture.sample(paintPoint(500, 110));
  gesture.sample(paintPoint(500, 200));
  gesture.sample(paintPoint(148, 200));
  gesture.end();
  expect(sent[0]).toMatchObject({
    begin: true,
    color: '#123456',
    opacity: 0.5,
  });
  expect(
    sent.every((s) => s.points.every((p) => p.every((n) => n >= 0 && n <= 1))),
  ).toBe(true);
  const starts = sent.filter((f) => f.begin);
  expect(starts).toHaveLength(2);
  expect(starts[0]!.strokeId).not.toBe(starts[1]!.strokeId);
  expect(sent.filter((f) => f.end)).toHaveLength(2);
});
it('08: an empty gesture and stationary samples emit no redundant dabs', () => {
  const sent: PaintFragment[] = [];
  const empty = new PaintGesture('standing', brush, (f) => sent.push(f));
  empty.sample(paintPoint(0, 0));
  empty.sample(paintPoint(10, 0));
  empty.end();
  expect(sent).toEqual([]);
  const dot = new PaintGesture('standing', brush, (f) => sent.push(f));
  dot.sample(paintPoint(128, 110));
  dot.sample(paintPoint(128, 110));
  dot.end();
  expect(sent.flatMap((f) => f.points)).toHaveLength(1);
  expect(sent.at(-1)).toMatchObject({ begin: false, end: true, points: [] });
});
