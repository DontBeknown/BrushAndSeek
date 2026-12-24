import { expect, it } from 'vitest';
import { serverEventSchema } from './index';
it('12: cue sources contain only bounded horizontal coordinates', () => {
  const event = {
    type: 'sound.cue',
    matchId: 'm',
    revision: 1,
    serverAt: 153000,
    data: { slot: 1, sources: [{ x: 0.4 }] },
  };
  expect(serverEventSchema.safeParse(event).success).toBe(true);
  expect(
    serverEventSchema.safeParse({
      ...event,
      data: { slot: 1, sources: [{ x: 2 }] },
    }).success,
  ).toBe(false);
});
