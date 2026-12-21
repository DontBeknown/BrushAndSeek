import { expect, it } from 'vitest';
import { lobbyActionSchema, serverEventSchema } from './index';

it.each([
  {
    type: 'lobby.configure',
    id: 'a1',
    matchId: null,
    data: { seekerSlots: 2, hiderSlots: 4 },
  },
  {
    type: 'match.start',
    id: 'a2',
    matchId: null,
    data: { expectedRevision: 3 },
  },
  {
    type: 'pictures.appoint',
    id: 'a3',
    matchId: 'm1',
    data: { playerId: 'p2' },
  },
  { type: 'pictures.confirm', id: 'a4', matchId: 'm1', data: {} },
])('03: validates the implemented selection intention %#', (input) => {
  expect(lobbyActionSchema.safeParse(input).success).toBe(true);
});
it('03: validates a recipient selection View with assignments and a picker deadline', () => {
  const room = {
    roomId: 'TESTROOM',
    selfId: 'p1',
    hostPlayerId: 'p1',
    players: [{ playerId: 'p1', displayName: 'Nok', connected: true }],
    seekerSlots: 1,
    hiderSlots: 1,
    phase: 'selection',
    matchId: 'm1',
    revision: 3,
  };
  expect(
    serverEventSchema.safeParse({
      type: 'match.started',
      matchId: 'm1',
      revision: 3,
      serverAt: 1000,
      data: {
        room,
        assignments: [{ playerId: 'p1', role: 'seeker' }],
        pickerId: 'p1',
        pictures: [],
        filledSlots: [],
        deadlineAt: 121_000,
        searchStartedAt: null,
        graceUntil: null,
        readyIds: [],
        caughtIds: [],
        hiders: [],
        self: { nextSeq: null, viewedSlot: null, cooldownUntil: null },
        winner: null,
      },
    }).success,
  ).toBe(true);
});
