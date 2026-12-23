import { expect, it } from 'vitest';
import { lobbyActionSchema } from './index';
it('08: accepts paint fragments and rejects invalid percentages, points and client drawing poses', () => {
  const fragment = {
    strokeId: 's',
    begin: true,
    end: true,
    color: '#123456',
    opacity: 0.5,
    size: 0.01,
    points: [[0, 1]],
  };
  const action = (s: unknown) => ({
    type: 'hider.update',
    id: 'a',
    matchId: 'm',
    data: { seq: 1, move: [1, 0], strokes: [s] },
  });
  expect(lobbyActionSchema.safeParse(action(fragment)).success).toBe(true);
  for (const patch of [
    { opacity: 0 },
    { size: 0.015 },
    { opacity: 0.101 },
    { points: [[-0.1, 0]] },
    { color: 'red' },
    { drawingPose: 'standing' },
  ])
    expect(
      lobbyActionSchema.safeParse(action({ ...fragment, ...patch })).success,
    ).toBe(false);
});
