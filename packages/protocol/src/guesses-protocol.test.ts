import { expect, it } from 'vitest';
import { lobbyActionSchema, serverEventSchema } from './index';
it('06: guesses accept picture points and a positive CSS hint, never client clocks or targets', () => {
  const action = {
    type: 'seeker.guess',
    id: 'g1',
    matchId: 'm1',
    data: { slot: 1, x: 0.5, y: 0.5 },
  };
  expect(lobbyActionSchema.safeParse(action).success).toBe(true);
  expect(
    lobbyActionSchema.safeParse({
      ...action,
      data: { ...action.data, touch: { displayShortCssPx: 375 } },
    }).success,
  ).toBe(true);
  for (const invalid of [
    { ...action, matchId: null },
    ...[
      { x: -1 },
      { y: 1.01 },
      { x: NaN },
      { slot: 5 },
      { tapAt: 1000 },
      { caughtId: 'p1' },
      { touch: { displayShortCssPx: 0 } },
      { touch: { displayShortCssPx: Infinity } },
    ].map((extra) => ({ ...action, data: { ...action.data, ...extra } })),
  ])
    expect(lobbyActionSchema.safeParse(invalid).success).toBe(false);
});
it('06: a direct find reply uses the original request ID and excludes scene/checkpoint data', () => {
  expect(
    serverEventSchema.parse({
      type: 'guess.result',
      matchId: 'm1',
      revision: 3,
      serverAt: 1000,
      replyTo: 'g1',
      data: { outcome: 'find', caughtId: 'p1', cooldownUntil: null },
    }),
  ).toMatchObject({ replyTo: 'g1', data: { outcome: 'find' } });
});
