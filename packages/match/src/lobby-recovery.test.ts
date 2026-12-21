import { describe, expect, it } from 'vitest';
import { Lobby } from './index';

function populated() {
  const lobby = new Lobby('TESTROOM');
  for (const playerId of ['a', 'b', 'c']) {
    lobby.join({ playerId, displayName: playerId }, 1000);
    lobby.connect(playerId, 1000);
  }
  return lobby;
}

describe('02 Lobby deadlines through timed operations', () => {
  it.each([-1, 0, 1])(
    'resolves Host and seat grace before a return at offset %i',
    (offset) => {
      const lobby = populated();
      lobby.disconnect('a', 2000);
      if (offset < 0) {
        lobby.connect('a', 32_000 + offset);
        expect(lobby.viewFor('a')).toMatchObject({ hostPlayerId: 'a' });
      } else {
        expect(() => lobby.connect('a', 32_000 + offset)).toThrow(
          'UNAUTHORIZED',
        );
        expect(lobby.viewFor('b')).toMatchObject({
          hostPlayerId: 'b',
          players: [{ playerId: 'b' }, { playerId: 'c' }],
        });
      }
    },
  );

  it('ignores the first grace deadline after a return and another disconnect', () => {
    const lobby = populated();
    lobby.disconnect('a', 2000);
    lobby.connect('a', 31_000);
    lobby.disconnect('a', 31_500);
    lobby.advanceTo(32_000);
    expect(lobby.viewFor('b')).toMatchObject({ hostPlayerId: 'a' });
    lobby.advanceTo(61_500);
    expect(lobby.viewFor('b')).toMatchObject({ hostPlayerId: 'b' });
  });

  it('retains every seat while empty, rejects newcomers and restores original deadlines', () => {
    const lobby = populated();
    lobby.disconnect('a', 2000);
    lobby.disconnect('b', 2500);
    lobby.disconnect('c', 3000);
    lobby.advanceTo(33_000);
    expect(lobby.viewFor('a')).toMatchObject({
      hostPlayerId: null,
      players: [{ playerId: 'a' }, { playerId: 'b' }, { playerId: 'c' }],
    });
    expect(() =>
      lobby.join({ playerId: 'd', displayName: 'Newcomer' }, 33_000),
    ).toThrow('LOBBY_RECOVERING');
    const restored = new Lobby('TESTROOM', lobby.checkpoint());
    restored.connect('b', 302_999);
    expect(restored.viewFor('b')).toMatchObject({ hostPlayerId: 'b' });
    restored.advanceTo(303_000);
    expect(restored.viewFor('b').players).toHaveLength(3);
    restored.advanceTo(332_999);
    expect(restored.viewFor('b')).toMatchObject({
      hostPlayerId: 'b',
      players: [{ playerId: 'b' }],
    });
  });

  it.each([0, 1])(
    'closes an empty Lobby before a reconnect at recovery expiry +%i',
    (offset) => {
      const lobby = populated();
      for (const id of ['a', 'b', 'c']) lobby.disconnect(id, 2000);
      expect(() => lobby.connect('b', 302_000 + offset)).toThrow('ROOM_CLOSED');
      expect(lobby.checkpoint()).toMatchObject({ closed: true, players: [] });
    },
  );

  it('keeps Host grace independent of the refreshed offline seat grace on recovery', () => {
    const lobby = populated();
    for (const id of ['a', 'b', 'c']) lobby.disconnect(id, 2000);
    lobby.connect('b', 22_000);
    lobby.advanceTo(32_000);
    expect(lobby.viewFor('b')).toMatchObject({ hostPlayerId: 'b' });
    lobby.connect('a', 40_000);
    expect(lobby.viewFor('a')).toMatchObject({ hostPlayerId: 'b' });
  });

  it('transfers Host immediately on voluntary leave and ignores a later close', () => {
    const lobby = populated();
    lobby.leave('a', 2000);
    lobby.disconnect('a', 2001);
    expect(lobby.viewFor('b')).toMatchObject({
      hostPlayerId: 'b',
      players: [{ playerId: 'b' }, { playerId: 'c' }],
    });
    lobby.leave('b', 2002);
    lobby.leave('c', 2003);
    expect(lobby.checkpoint()).toMatchObject({ closed: true, players: [] });
  });
});
