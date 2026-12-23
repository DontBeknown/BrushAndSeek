import { expect, it } from 'vitest';
import { lobbyActionSchema } from './index';
it('07: movement requires a match, ordered sequence and empty strokes without client clocks', () => {
  const action = {
    type: 'hider.update',
    id: 'a1',
    matchId: 'm1',
    data: { seq: 1, move: [1, 0], strokes: [] },
  };
  expect(lobbyActionSchema.safeParse(action).success).toBe(true);
  expect(
    lobbyActionSchema.safeParse({
      ...action,
      data: { ...action.data, move: [0, 0], dragTarget: [0.2, 0.3] },
    }).success,
  ).toBe(true);
  for (const extra of [
    { seq: 0 },
    { move: [NaN, 0] },
    { move: [2, 0] },
    { dragTarget: [-1, 0] },
    { at: 1000 },
    { strokes: [{ points: [] }] },
  ])
    expect(
      lobbyActionSchema.safeParse({
        ...action,
        data: { ...action.data, ...extra },
      }).success,
    ).toBe(false);
  expect(
    lobbyActionSchema.safeParse({ ...action, matchId: null }).success,
  ).toBe(false);
});
