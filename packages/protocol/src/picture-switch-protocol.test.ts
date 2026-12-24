import { expect, it } from 'vitest';
import { lobbyActionSchema, hiderSchema } from './index';
it('11: accepts a scoped switch and rejects clocks, invalid slots and unscoped input', () => {
  const action = {
    type: 'hider.switch',
    id: 's',
    matchId: 'm',
    data: { slot: 2 },
  };
  expect(lobbyActionSchema.safeParse(action).success).toBe(true);
  for (const data of [
    { slot: 0 },
    { slot: 5 },
    { slot: 1.5 },
    { slot: 2, completesAt: 3000 },
  ])
    expect(lobbyActionSchema.safeParse({ ...action, data }).success).toBe(
      false,
    );
  expect(
    lobbyActionSchema.safeParse({ ...action, matchId: null }).success,
  ).toBe(false);
  expect(
    hiderSchema.safeParse({
      playerId: 'p',
      slot: 1,
      x: 0.5,
      y: 0.5,
      z: 0,
      pose: 'standing',
      facing: 'right',
      spinAngle: 0,
      strokes: [],
      pendingSwitch: { toSlot: 2, completesAt: 3000 },
      switchRevision: 0,
    }).success,
  ).toBe(true);
});
