import { expect, it } from 'vitest';
import { moveHip } from './index';

const bounds = { minX: 0, maxX: 1, minY: 0, maxY: 1 };
it('U03: a swept move cannot skip through a stationary hip', () => {
  const result = moveHip(
    { x: 0.2, y: 0.5 },
    { x: 600, y: 0 },
    bounds,
    [{ x: 0.5, y: 0.5 }],
    1000,
    1000,
  );
  expect(result.x).toBeCloseTo(0.485, 10);
  expect(result.y).toBe(0.5);
});
it('U03: contact keeps the tangent without pushing the other hip', () => {
  const obstacle = { x: 0.5, y: 0.5 };
  const result = moveHip(
    { x: 0.515, y: 0.5 },
    { x: -6, y: 8 },
    bounds,
    [obstacle],
    1000,
    1000,
  );
  expect(result.x).toBeCloseTo(0.515, 10);
  expect(result.y).toBeCloseTo(0.508, 10);
  expect(obstacle).toEqual({ x: 0.5, y: 0.5 });
});
it('U03: an edge and hip can block both tangent directions', () => {
  const result = moveHip(
    { x: 0.515, y: 0.5 },
    { x: -6, y: 8 },
    { ...bounds, maxY: 0.5 },
    [{ x: 0.5, y: 0.5 }],
    1000,
    1000,
  );
  expect(result).toEqual({ x: 0.515, y: 0.5 });
});
it('U03: moving away from contact is unrestricted', () => {
  expect(
    moveHip(
      { x: 0.515, y: 0.5 },
      { x: 10, y: 0 },
      bounds,
      [{ x: 0.5, y: 0.5 }],
      1000,
      1000,
    ).x,
  ).toBeCloseTo(0.525, 10);
});
it('U03: diagonal movement slides along a picture edge', () => {
  const result = moveHip(
    { x: 0.99, y: 0.5 },
    { x: 100, y: 100 },
    bounds,
    [],
    1000,
    1000,
  );
  expect(result).toEqual({ x: 1, y: 0.6 });
});
