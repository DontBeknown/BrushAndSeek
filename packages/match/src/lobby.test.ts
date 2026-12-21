import { describe, expect, it } from 'vitest';
import { Lobby } from './index';

describe('Guest Lobby', () => {
  it('shares one roster and gives each member their own identity', () => {
    const lobby = new Lobby('TESTROOM');
    lobby.join({ playerId: 'p1', displayName: 'นก' }, 0);
    lobby.join({ playerId: 'p2', displayName: 'Mali' }, 0);
    expect(lobby.viewFor('p1')).toMatchObject({
      selfId: 'p1',
      hostPlayerId: 'p1',
      players: [
        { playerId: 'p1', displayName: 'นก', connected: false },
        { playerId: 'p2', displayName: 'Mali', connected: false },
      ],
    });
    expect(lobby.viewFor('p2')).toMatchObject({
      selfId: 'p2',
      hostPlayerId: 'p1',
    });
  });

  it('rejects a seventh seat and does not expose a roster to an outsider', () => {
    const lobby = new Lobby('TESTROOM');
    for (let index = 1; index <= 6; index++)
      lobby.join({ playerId: `p${index}`, displayName: `Guest ${index}` }, 0);
    expect(() =>
      lobby.join({ playerId: 'p7', displayName: 'Extra' }, 0),
    ).toThrow('ROOM_FULL');
    expect(() => lobby.viewFor('outsider')).toThrow('UNAUTHORIZED');
  });
});
