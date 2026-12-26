import { expect, it } from 'vitest';
import { Lobby } from './lobby';
import { presets } from './selection-fixtures';

it.each([-1, 0, 1])(
  '15: empty Reveal closes only at its original expiry offset %i, despite Host grace',
  (offset) => {
    const lobby = fixture();
    lobby.advanceTo(213151);
    lobby.disconnect('a', 220000);
    lobby.disconnect('b', 220000);
    lobby.advanceTo(223150 + offset);
    expect(lobby.checkpoint().closed).toBe(offset >= 0);
    expect(lobby.checkpoint().match!.winner).toBe('hiders');
    expect(
      lobby.checkpoint().players.every((p) => p.completedMatches === 1),
    ).toBe(true);
    if (offset >= 0) expect(lobby.nextDeadline()).toBeNull();
  },
);

it('15: return during Reveal keeps the result until the last completed-room disconnect', () => {
  const lobby = fixture();
  lobby.advanceTo(213151);
  lobby.disconnect('a', 220000);
  lobby.disconnect('b', 220000);
  lobby.connect('b', 223149);
  lobby.advanceTo(223150);
  expect(lobby.checkpoint().closed).toBe(false);
  expect(lobby.matchViewFor('b').winner).toBe('hiders');
  lobby.disconnect('b', 223151);
  expect(lobby.checkpoint().closed).toBe(true);
  expect(lobby.checkpoint().hostUntil).toBeNull();
  const revision = lobby.checkpoint().revision;
  lobby.disconnect('b', 223152);
  expect(lobby.checkpoint().revision).toBe(revision);
  expect(() => lobby.connect('a', 223152)).toThrow('ROOM_CLOSED');
});

it('U09: seeded six-seat finish withholds settlement from an unready Seeker and releases survivors during Reveal', () => {
  let seed = 505;
  const lobby = new Lobby(
    'ROOM',
    undefined,
    () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 0x1_0000_0000;
    },
    presets,
  );
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
    lobby.join({ playerId: id, displayName: id }, 1000);
    lobby.connect(id, 1000);
  }
  lobby.configure('a', 2, 4, 1000);
  lobby.start('a', lobby.checkpoint().revision, 'm1', 1000);
  const seekers = lobby
    .matchViewFor('a')
    .assignments.filter((p) => p.role === 'seeker')
    .map((p) => p.playerId);
  const picker = seekers[0]!,
    late = seekers[1]!;
  lobby.appoint('a', picker, 2000);
  for (const [index, preset] of presets.entries())
    lobby.setPreset(picker, index + 1, preset.id, 2000);
  lobby.confirm(picker, 3000);
  lobby.ready(picker, 4000);
  lobby.advanceTo(223_000);
  expect(lobby.matchViewFor(late).hiders).toEqual([]);
  expect(lobby.matchViewFor(picker).hiders).toHaveLength(4);
  expect(() => lobby.ready(late, 223_000)).toThrow('WRONG_PHASE');
  lobby.advanceTo(223_151);
  expect(lobby.matchViewFor(late).hiders).toHaveLength(4);
  const revision = lobby.checkpoint().revision;
  lobby.advanceTo(223_000); // An old alarm cannot repeat a transition or history update.
  expect(lobby.checkpoint().revision).toBe(revision);
  expect(lobby.checkpoint().players.map((p) => p.completedMatches)).toEqual([
    1, 1, 1, 1, 1, 1,
  ]);
  expect(
    lobby
      .checkpoint()
      .players.reduce((sum, p) => sum + (p.matchesAsSeeker ?? 0), 0),
  ).toBe(2);
});

it('U09: restores ticket 04 Search checkpoints without redrawing or losing deadlines', () => {
  const lobby = fixture();
  lobby.advanceTo(93_000);
  const checkpoint = lobby.checkpoint();
  const legacy = {
    ...checkpoint,
    match: {
      ...checkpoint.match,
      version: 2,
      winner: undefined,
      endedAt: undefined,
      historyRecorded: undefined,
    },
  };
  const restored = Lobby.restore(
    legacy,
    () => {
      throw new Error('No redraw');
    },
    presets,
  );
  restored.advanceTo(223_151);
  expect(restored.matchViewFor('a').winner).toBe('hiders');
  expect(restored.checkpoint().players.map((p) => p.completedMatches)).toEqual([
    1, 1,
  ]);
  for (const invalid of [
    { ...restored.checkpoint().match, endedAt: 1 },
    { ...restored.checkpoint().match, winner: null },
    { ...restored.checkpoint().match, historyRecorded: undefined },
  ])
    expect(() =>
      Lobby.restore(
        { ...restored.checkpoint(), match: invalid },
        () => 0,
        presets,
      ),
    ).toThrow();
});

it('1v1: only the Host sets round timers and recovery preserves custom deadlines', () => {
  const lobby = fixture({ hidingMs: 30000, searchMs: 60000 });
  expect(lobby.matchViewFor('b').deadlineAt).toBe(33000);
  const restored = Lobby.restore(lobby.checkpoint(), () => 0, presets);
  restored.advanceTo(32999);
  expect(restored.phase).toBe('hiding');
  restored.advanceTo(33000);
  expect(restored.matchViewFor('a').deadlineAt).toBe(93000);
  const search = Lobby.restore(restored.checkpoint(), () => 0, presets);
  for (const offset of [-1, 0, 1, 150, 151]) {
    search.advanceTo(93000 + offset);
    expect(search.phase).toBe(
      offset < 0 ? 'search' : offset <= 150 ? 'settling' : 'reveal',
    );
    expect(Lobby.restore(search.checkpoint(), () => 0, presets).phase).toBe(
      search.phase,
    );
  }
});

function fixture(timers?: { hidingMs: number; searchMs: number }) {
  const lobby = new Lobby('ROOM', undefined, () => 0, presets);
  for (const id of ['a', 'b']) {
    lobby.join({ playerId: id, displayName: id }, 1000);
    lobby.connect(id, 1000);
  }
  if (timers) {
    expect(() => lobby.configure('b', 1, 1, 1000, timers)).toThrow();
    expect(() =>
      lobby.configure('a', 1, 1, 1000, { ...timers, hidingMs: 1 }),
    ).toThrow();
    lobby.configure('a', 1, 1, 1000, timers);
  }
  lobby.start('a', lobby.checkpoint().revision, 'm1', 1000);
  for (const [index, preset] of presets.entries())
    lobby.setPreset('b', index + 1, preset.id, 2000);
  lobby.confirm('b', 3000);
  lobby.ready('b', 4000);
  return lobby;
}

it.each([-1, 0, 1, 149, 150, 151])(
  'U09: Search expiry offset %i freezes before awarding one result and role update',
  (offset) => {
    const lobby = fixture();
    const bodies = lobby.matchViewFor('a').hiders;
    lobby.advanceTo(213_000 + offset);
    const view = lobby.matchViewFor('b');
    expect(view.room.phase).toBe(
      offset < 0 ? 'search' : offset <= 150 ? 'settling' : 'reveal',
    );
    expect(view.hiders).toEqual(bodies);
    expect(view.winner).toBe(offset <= 150 ? null : 'hiders');
    expect(
      lobby.checkpoint().players.map((p) => p.completedMatches ?? 0),
    ).toEqual(offset <= 150 ? [0, 0] : [1, 1]);
    if (offset > 150) {
      expect(
        lobby.checkpoint().players.map((p) => p.matchesAsSeeker ?? 0),
      ).toEqual([0, 1]);
      lobby.advanceTo(213_151);
      expect(lobby.checkpoint().players.map((p) => p.completedMatches)).toEqual(
        [1, 1],
      );
    }
  },
);

it.each([-1, 0, 1])(
  'U09: Reveal expires on its original deadline offset %i after recovery',
  (offset) => {
    const lobby = fixture();
    lobby.advanceTo(213_151);
    const restored = Lobby.restore(
      lobby.checkpoint(),
      () => {
        throw new Error('No redraw');
      },
      presets,
    );
    restored.advanceTo(223_150 + offset);
    expect(restored.phase).toBe(offset < 0 ? 'reveal' : 'complete');
    expect(restored.matchViewFor('b').winner).toBe('hiders');
    expect(restored.matchViewFor('b').hiders).toHaveLength(offset < 0 ? 1 : 0);
    expect(
      restored.checkpoint().players.map((p) => p.completedMatches),
    ).toEqual([1, 1]);
  },
);

it('U09: rematch keeps seats and history, resets match data and rejects interrupted starts', () => {
  const lobby = fixture();
  expect(() =>
    lobby.rematch('a', lobby.checkpoint().revision, 'm2', 213_150),
  ).toThrow('WRONG_PHASE');
  lobby.advanceTo(223_151);
  expect(() =>
    lobby.rematch('b', lobby.checkpoint().revision, 'm2', 223_151),
  ).toThrow('FORBIDDEN');
  expect(() => lobby.rematch('a', 0, 'm2', 223_151)).toThrow('STALE_REVISION');
  lobby.disconnect('b', 223_151);
  expect(() =>
    lobby.rematch('a', lobby.checkpoint().revision, 'm2', 223_152),
  ).toThrow('ROSTER_NOT_READY');
  expect(lobby.matchId).toBe('m1');
  lobby.connect('b', 223_153);
  expect(() =>
    lobby.rematch('a', lobby.checkpoint().revision, 'm1', 223_154),
  ).toThrow('STALE_MATCH');
  const seats = lobby.checkpoint().players;
  lobby.rematch('a', lobby.checkpoint().revision, 'm2', 223_154);
  expect(lobby.checkpoint().players).toEqual(seats);
  expect(lobby.matchViewFor('a')).toMatchObject({
    room: { phase: 'selection', matchId: 'm2' },
    winner: null,
    pictures: [],
    hiders: [],
    readyIds: [],
    searchStartedAt: null,
  });
});

it('U09: returning to Lobby retains history and allows a new match', () => {
  const lobby = fixture();
  expect(() => lobby.returnToLobby('a', 213_150)).toThrow('WRONG_PHASE');
  lobby.returnToLobby('a', 223_150);
  expect(lobby.matchViewFor('a')).toMatchObject({
    room: { phase: 'lobby', matchId: null },
    winner: null,
    hiders: [],
    pictures: [],
  });
  expect(lobby.checkpoint().players.map((p) => p.completedMatches)).toEqual([
    1, 1,
  ]);
  lobby.start('a', lobby.checkpoint().revision, 'm2', 223_151);
  expect(lobby.matchId).toBe('m2');
});
