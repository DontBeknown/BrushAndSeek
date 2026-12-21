import { expect, it } from 'vitest';
import { POSES, hipsSeparated, spawnBounds } from '@brush-and-seek/geometry';
import { placeHiders } from './hiding-placement';
import { presets } from './selection-fixtures';

it('U02: seeded placement keeps all five Poses, both Facings and four slots within bounds', () => {
  let seed = 404;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const poses = new Set<string>(),
    facings = new Set<string>(),
    slots = new Set<number>();
  const pictures = presets.map((p, index) => ({
    ...p,
    kind: 'preset' as const,
    slot: index + 1,
  }));
  for (let run = 0; run < 50; run++) {
    const placed = placeHiders(['a', 'b', 'c', 'd'], pictures, random);
    expect(new Set(placed.map((h) => h.z)).size).toBe(4);
    for (const hider of placed) {
      poses.add(hider.pose);
      facings.add(hider.facing);
      slots.add(hider.slot);
      const picture = pictures[hider.slot - 1]!;
      const bounds = spawnBounds(
        hider.pose,
        hider.facing,
        picture.width,
        picture.height,
      );
      expect(hider.x).toBeGreaterThanOrEqual(bounds.minX);
      expect(hider.x).toBeLessThanOrEqual(bounds.maxX);
      expect(hider.y).toBeGreaterThanOrEqual(bounds.minY);
      expect(hider.y).toBeLessThanOrEqual(bounds.maxY);
      expect(
        placed.every(
          (other) =>
            other === hider ||
            other.slot !== hider.slot ||
            hipsSeparated(hider, other, picture.width, picture.height),
        ),
      ).toBe(true);
    }
  }
  expect(poses.size).toBe(POSES.length);
  expect(facings.size).toBe(2);
  expect(slots.size).toBe(4);
});

it('U02: retries a duplicate spot without drawing another Pose or Facing', () => {
  // Shuffle, body A, slot A, position A; then body B, slot B, duplicate, retry.
  const trace = [
    0,
    0.4,
    0,
    0,
    0.5,
    0.5,
    0.4,
    1 - Number.EPSILON,
    0,
    0.5,
    0.5,
    0.9,
    0.9,
  ];
  // Lying has asymmetric vertical bounds; matching Facing-independent center still collides.
  const bodies = placeHiders(
    ['a', 'b'],
    presets.map((p, index) => ({
      ...p,
      kind: 'preset' as const,
      slot: index + 1,
    })),
    () => {
      const draw = trace.shift();
      if (draw === undefined) throw new Error('Unexpected redraw');
      return draw;
    },
  );
  expect(bodies.map((h) => h.pose)).toEqual(['lying', 'lying']);
  expect(bodies.map((h) => h.facing)).toEqual(['left', 'right']);
  expect(trace).toHaveLength(0);
});
