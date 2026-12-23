import { expect, it } from 'vitest';
import { lobbyActionSchema } from './index';
it('09: accepts a scoped pose request and rejects unknown poses, revisions and client deadlines', () => {
  const action = {
    type: 'hider.pose',
    id: 'pose',
    matchId: 'm',
    data: { pose: 'standing', expectedPoseRevision: 0 },
  };
  expect(lobbyActionSchema.safeParse(action).success).toBe(true);
  for (const patch of [
    { pose: 'walking' },
    { expectedPoseRevision: -1 },
    { completesAt: 2000 },
  ])
    expect(
      lobbyActionSchema.safeParse({
        ...action,
        data: { ...action.data, ...patch },
      }).success,
    ).toBe(false);
});
