import { expect, it } from 'vitest';
import { lobbyActionSchema, roomViewSchema, viewSchema } from './index';

it.each(['match.rematch', 'lobby.return'])(
  '05: %s requires the finished match scope and its exact payload',
  (type) => {
    const action = {
      type,
      id: 'again',
      matchId: 'finished-match',
      data: type === 'match.rematch' ? { expectedRevision: 9 } : {},
    };
    expect(lobbyActionSchema.safeParse(action).success).toBe(true);
    for (const invalid of [
      { ...action, matchId: null },
      { ...action, data: { ...action.data, winner: 'hiders' } },
      { ...action, data: { expectedRevision: -1 } },
    ])
      expect(lobbyActionSchema.safeParse(invalid).success).toBe(false);
  },
);

it('05: validates end phases and a server supplied winner', () => {
  for (const phase of ['settling', 'reveal', 'complete'])
    expect(roomViewSchema.shape.phase.safeParse(phase).success).toBe(true);
  expect(viewSchema.shape.winner.parse('hiders')).toBe('hiders');
  expect(viewSchema.shape.winner.parse(null)).toBeNull();
  expect(viewSchema.shape.winner.safeParse('host').success).toBe(false);
});
