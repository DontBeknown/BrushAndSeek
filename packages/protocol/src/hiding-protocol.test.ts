import { expect, it } from 'vitest';
import { hiderSchema, lobbyActionSchema } from './index';

it('04: readiness requires a current Match and an empty intention payload', () => {
  const action = {
    type: 'pictures.ready',
    id: 'ready-1',
    matchId: 'fixture-match',
    data: {},
  };
  expect(lobbyActionSchema.safeParse(action).success).toBe(true);
  expect(
    lobbyActionSchema.safeParse({ ...action, matchId: null }).success,
  ).toBe(false);
  expect(
    lobbyActionSchema.safeParse({ ...action, data: { hiders: [] } }).success,
  ).toBe(false);
});
it('04: validates placed white Hiders and rejects unknown Poses and invalid picture points', () => {
  const hider = {
    playerId: 'fixture-hider',
    slot: 1,
    x: 0.5,
    y: 0.5,
    z: 0,
    pose: 'standing',
    facing: 'left',
    spinAngle: 0,
    strokes: [],
    pendingSwitch: null,
  };
  expect(hiderSchema.parse(hider)).toEqual(hider);
  for (const invalid of [
    { ...hider, pose: 'unknown' },
    { ...hider, x: -0.01 },
    { ...hider, y: Infinity },
    { ...hider, slot: 5 },
  ])
    expect(hiderSchema.safeParse(invalid).success).toBe(false);
});
