import { expect, it } from 'vitest';
import {
  guestRequestSchema,
  lobbyActionSchema,
  serverEventSchema,
} from './index';

it.each([
  null,
  {},
  { displayName: '   ' },
  { displayName: 'x'.repeat(25) },
  { displayName: 'Nok', playerId: 'victim' },
])('rejects invalid guest input %#', (input) => {
  expect(guestRequestSchema.safeParse(input).success).toBe(false);
});
it('accepts Thai display names and trims surrounding space', () => {
  expect(guestRequestSchema.parse({ displayName: ' นก ' })).toEqual({
    displayName: 'นก',
  });
});
it.each([
  { type: 'state.sync', id: 's1', matchId: null, data: { playerId: 'victim' } },
  { type: 'lobby.configure', id: 's1', matchId: null, data: {} },
  { type: 'clock.ping', id: '', matchId: null, data: {} },
])('rejects unsupported or malformed Lobby actions %#', (input) => {
  expect(lobbyActionSchema.safeParse(input).success).toBe(false);
});
it('rejects a malformed incoming server frame', () => {
  expect(
    serverEventSchema.safeParse({ type: 'lobby.updated', data: {} }).success,
  ).toBe(false);
});
