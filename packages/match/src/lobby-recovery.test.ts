import { describe, expect, it } from 'vitest';
import { Lobby } from './index';
import { presets } from './selection-fixtures';

function playing() {
  const lobby = new Lobby('ROOM', undefined, () => 0.5, presets);
  for (const id of ['a', 'b']) {
    lobby.join({ playerId: id, displayName: id }, 1000);
    lobby.connect(id, 1000);
  }
  lobby.start('a', lobby.checkpoint().revision, 'recovery', 1000);
  const seeker = lobby.matchViewFor('a').pickerId!;
  for (const [i, preset] of presets.entries())
    lobby.setPreset(seeker, i + 1, preset.id, 2000);
  lobby.confirm(seeker, 3000);
  lobby.ready(seeker, 4000);
  lobby.advanceTo(93000);
  return { lobby, seeker };
}

it('14/I04: restart retains confirmed state and sequences, drops old input and refuses missing hit history', () => {
  const { lobby, seeker } = playing(),
    body = lobby.matchViewFor(seeker).hiders[0]!;
  lobby.updateHider(
    body.playerId,
    { seq: 1, move: [1, 0], strokes: [] },
    94000,
  );
  const saved = lobby.checkpoint();
  const restored = Lobby.restore(
    saved,
    () => {
      throw Error('No redraw');
    },
    presets,
  );
  restored.recover(95000);
  expect(restored.matchViewFor(seeker)).toMatchObject({
    deadlineAt: 213000,
    searchStartedAt: 93000,
  });
  expect(restored.matchViewFor(seeker).hiders[0]!.x).toBe(body.x);
  expect(restored.matchViewFor(body.playerId).self.nextSeq).toBe(2);
  expect(
    restored.checkpoint().match?.motion?.inputs.every((s) => s.input === null),
  ).toBe(true);
  expect(
    restored.checkpoint().match?.motion?.history.every((s) => s.at >= 95000),
  ).toBe(true);
  const again = Lobby.restore(restored.checkpoint(), () => 0.5, presets);
  again.viewPicture(seeker, body.slot, 95000);
  expect(() =>
    again.guess(
      seeker,
      { slot: body.slot, x: body.x, y: body.y },
      { tapAt: 94999, sceneAt: 94999 },
      95000,
    ),
  ).toThrow('TOO_LATE');
  expect(
    again.guess(
      seeker,
      { slot: body.slot, x: body.x, y: body.y },
      { tapAt: 95000, sceneAt: 95000 },
      95000,
    ).outcome,
  ).toBe('find');
  expect(JSON.stringify(restored.matchViewFor(seeker))).not.toMatch(
    /motion|historyFromAt/,
  );
});

it.each([-1, 0, 1])(
  '14: recovery at Search expiry offset %i preserves deadline priority',
  (offset) => {
    const { lobby } = playing();
    const restored = Lobby.restore(lobby.checkpoint(), () => 0.5, presets);
    restored.recover(213000 + offset);
    expect(restored.phase).toBe(offset < 0 ? 'search' : 'settling');
    expect(restored.checkpoint().match?.winner).toBeNull();
    restored.advanceTo(213150);
    expect(restored.phase).toBe('settling');
    restored.advanceTo(213151);
    expect(restored.matchViewFor('a').deadlineAt).toBe(223150);
    expect(
      restored.checkpoint().players.every((p) => p.completedMatches === 1),
    ).toBe(true);
  },
);

it('14: private restore rejects duplicate seats, missing members and forged recovery clocks', () => {
  const { lobby } = playing(),
    saved = lobby.checkpoint();
  const invalid = [
    { ...saved, players: [saved.players[0], saved.players[0]] },
    { ...saved, hostPlayerId: 'missing' },
    { ...saved, nextJoinOrder: 1 },
    { ...saved, players: saved.players.slice(1) },
    { ...saved, match: { ...saved.match, historyFromAt: -1 } },
  ];
  for (const value of invalid)
    expect(() => Lobby.restore(value, () => 0.5, presets)).toThrow();
});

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
