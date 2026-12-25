import { expect, it } from 'vitest';
import { serverEventSchema } from './index';

it('13: snapshots carry active grace deadlines and reject malformed clocks', () => {
  const event = {
    type: 'state.snapshot',
    matchId: 'returns',
    revision: 7,
    serverAt: 100000,
    data: {
      room: {
        roomId: 'ROOM',
        selfId: 'a',
        hostPlayerId: 'a',
        players: [{ playerId: 'a', displayName: 'A', connected: true }],
        seekerSlots: 1,
        hiderSlots: 1,
        phase: 'selection_wait',
        matchId: 'returns',
        revision: 7,
      },
      assignments: [{ playerId: 'a', role: 'hider' }],
      pickerId: 'b',
      pictures: [],
      filledSlots: [1, 2, 3, 4],
      deadlineAt: 130000,
      searchStartedAt: null,
      graceUntil: 130000,
      readyIds: [],
      caughtIds: [],
      hiders: [],
      self: { nextSeq: 1, viewedSlot: null, cooldownUntil: null },
      winner: null,
    },
  };
  expect(serverEventSchema.parse(event).data).toMatchObject({
    graceUntil: 130000,
  });
  expect(
    serverEventSchema.safeParse({
      ...event,
      data: { ...event.data, graceUntil: null },
    }).success,
  ).toBe(true);
  for (const graceUntil of [-1, 1.5, '130000'])
    expect(
      serverEventSchema.safeParse({
        ...event,
        data: { ...event.data, graceUntil },
      }).success,
    ).toBe(false);
});
