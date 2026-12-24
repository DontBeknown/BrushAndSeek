import { expect, it } from 'vitest';
import { lobbyActionSchema } from './index';
it('10: parses scoped flips and finite spin input without accepting client angles or deadlines', () => {
  const flip = { type: 'hider.flip', id: 'f', matchId: 'm', data: {} };
  expect(lobbyActionSchema.safeParse(flip).success).toBe(true);
  expect(
    lobbyActionSchema.safeParse({ ...flip, data: { flipUntil: 1000 } }).success,
  ).toBe(false);
  for (const turn of [-360, 0, 90, 360])
    expect(
      lobbyActionSchema.safeParse({
        ...flip,
        type: 'hider.update',
        data: { seq: 1, move: [0, 0], turn, strokes: [] },
      }).success,
    ).toBe(true);
  for (const turn of [-361, 361, Infinity, NaN])
    expect(
      lobbyActionSchema.safeParse({
        ...flip,
        type: 'hider.update',
        data: { seq: 1, move: [0, 0], turn, strokes: [] },
      }).success,
    ).toBe(false);
});
