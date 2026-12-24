import { expect, it } from 'vitest';
import { nearestOpenHip } from './index';
const bounds = { minX: 0, maxX: 1, minY: 0, maxY: 1 };
const noDraw = () => {
  throw new Error('No random draw expected');
};
it('U08: preserves a legal requested hip and clips to the nearest edge without a draw', () => {
  expect(
    nearestOpenHip({ x: 0.3, y: 0.4 }, bounds, [], 1000, 1000, noDraw),
  ).toEqual({ x: 0.3, y: 0.4 });
  expect(
    nearestOpenHip({ x: -0.1, y: 0.4 }, bounds, [], 1000, 1000, noDraw),
  ).toEqual({ x: 0, y: 0.4 });
});
it.each([
  [0, 0.391],
  [0.75, 0.409],
])('U08: selects tied circle intersections once with draw %s', (draw, y) => {
  const result = nearestOpenHip(
    { x: 0.4, y: 0.4 },
    bounds,
    [
      { x: 0.388, y: 0.4 },
      { x: 0.412, y: 0.4 },
    ],
    1000,
    1000,
    () => draw,
  );
  expect(result.x).toBeCloseTo(0.4);
  expect(result.y).toBeCloseTo(y);
});
it('U08: a picture edge leaves a single nearest solution with no draw', () => {
  const result = nearestOpenHip(
    { x: 0.4, y: 0.4 },
    { ...bounds, minY: 0.4 },
    [
      { x: 0.388, y: 0.4 },
      { x: 0.412, y: 0.4 },
    ],
    1000,
    1000,
    noDraw,
  );
  expect(result).toMatchObject({ x: 0.4 });
  expect(result.y).toBeCloseTo(0.409);
});
it('U08: a coincident hip samples uniformly along legal arcs rather than four cardinals', () => {
  const result = nearestOpenHip(
    { x: 0.5, y: 0.5 },
    bounds,
    [{ x: 0.5, y: 0.5 }],
    1000,
    1000,
    () => 0.125,
  );
  expect(result.x).toBeCloseTo(0.5 + 0.015 / Math.sqrt(2));
  expect(result.y).toBeCloseTo(0.5 + 0.015 / Math.sqrt(2));
});

it('U08: exact tangency is legal without a draw', () => {
  expect(
    nearestOpenHip(
      { x: 0.4, y: 0.4 },
      bounds,
      [
        { x: 0.385, y: 0.4 },
        { x: 0.415, y: 0.4 },
      ],
      1000,
      1000,
      noDraw,
    ),
  ).toEqual({ x: 0.4, y: 0.4 });
});
it('U08: arc selection weights combined legal length across a forbidden sector', () => {
  const result = nearestOpenHip(
    { x: 0.5, y: 0.5 },
    bounds,
    [
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 0.515 },
    ],
    1000,
    1000,
    () => 0.25,
  );
  expect(result.x).toBeCloseTo(0.485);
  expect(result.y).toBeCloseTo(0.5);
});
it('U08: portrait destination distances use picture pixels', () => {
  const result = nearestOpenHip(
    { x: 0.5, y: 0.5 },
    bounds,
    [{ x: 0.5, y: 0.5 }],
    1000,
    2000,
    () => 0.25,
  );
  expect(result.x).toBeCloseTo(0.5);
  expect(result.y).toBeCloseTo(0.5075);
});
