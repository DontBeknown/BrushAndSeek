import { expect, it } from 'vitest';
import { drawRoles } from './role-draw';

it('U01: draws weighted Hiders in join order without replacement from literal history', () => {
  const values = [0.25, 0.5];
  const result = drawRoles(
    [
      { playerId: 'a', completedMatches: 1, matchesAsSeeker: 1 },
      { playerId: 'b', completedMatches: 2, matchesAsSeeker: 1 },
      { playerId: 'c', completedMatches: 1, matchesAsSeeker: 0 },
    ],
    1,
    2,
    () => values.shift() ?? 0,
  );
  expect(result).toEqual([
    { playerId: 'a', role: 'hider' },
    { playerId: 'b', role: 'hider' },
    { playerId: 'c', role: 'seeker' },
  ]);
  expect(values).toHaveLength(0);
});
it('U01: keeps equal newcomer weights and chooses the next player at the exact cumulative boundary', () => {
  const players = ['a', 'b'].map((playerId) => ({
    playerId,
    completedMatches: 0,
    matchesAsSeeker: 0,
  }));
  expect(drawRoles(players, 1, 1, () => 0.5)).toEqual([
    { playerId: 'a', role: 'seeker' },
    { playerId: 'b', role: 'hider' },
  ]);
  expect(players.every((player) => player.completedMatches === 0)).toBe(true);
});
