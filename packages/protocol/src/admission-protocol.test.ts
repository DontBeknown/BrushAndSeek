import { expect, it } from 'vitest';
import { serverEventSchema } from './index';

it('17: admission errors carry positive retry delays', () => {
  const frame = {
    type: 'error',
    replyTo: 'start',
    matchId: null,
    revision: 1,
    serverAt: 1000,
    data: {
      code: 'CAPACITY_LIMIT',
      message: 'Try later.',
      retryAfterMs: 30000,
    },
  };
  expect(serverEventSchema.safeParse(frame).success).toBe(true);
  expect(
    serverEventSchema.safeParse({
      ...frame,
      data: { ...frame.data, retryAfterMs: 0 },
    }).success,
  ).toBe(false);
});
