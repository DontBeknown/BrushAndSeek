import { expect, it } from 'vitest';
import { Lobby } from './index';
import { presets } from './selection-fixtures';

function lobbyOf(size: number) {
  const lobby = new Lobby('TESTROOM', undefined, () => 0, presets);
  for (let index = 0; index < size; index++) {
    const id = `p${index}`;
    lobby.join({ playerId: id, displayName: id }, 1000);
    lobby.connect(id, 1000);
  }
  return lobby;
}
it('03: configures the six-player layout and keeps disconnected starts from drawing roles', () => {
  const lobby = lobbyOf(6);
  lobby.configure('p0', 2, 4, 2000);
  expect(lobby.viewFor('p0')).toMatchObject({ seekerSlots: 2, hiderSlots: 4 });
  expect(() => lobby.configure('p1', 1, 1, 2000)).toThrow('FORBIDDEN');
  lobby.disconnect('p5', 3000);
  expect(() =>
    lobby.start('p0', lobby.checkpoint().revision, 'm1', 3001),
  ).toThrow('ROSTER_NOT_READY');
  expect(lobby.viewFor('p0')).toMatchObject({ phase: 'lobby', matchId: null });
});

it.each([
  [1, 1],
  [2, 4],
])(
  '03: starts %i Seekers and %i Hiders without consuming room history',
  (seekers, hiders) => {
    const lobby = lobbyOf(seekers + hiders);
    lobby.configure('p0', seekers, hiders, 2000);
    lobby.start('p0', lobby.checkpoint().revision, 'm1', 3000);
    const view = lobby.matchViewFor('p0');
    expect(
      view.assignments.filter((player) => player.role === 'seeker'),
    ).toHaveLength(seekers);
    expect(
      view.assignments.filter((player) => player.role === 'hider'),
    ).toHaveLength(hiders);
    expect(
      lobby
        .checkpoint()
        .players.every((player) => (player.completedMatches ?? 0) === 0),
    ).toBe(true);
    expect(() => lobby.leave('p0', 4000)).toThrow('WRONG_PHASE');
    lobby.disconnect('p0', 4000);
    lobby.advanceTo(34_000);
    expect(lobby.viewFor('p1').players).toHaveLength(seekers + hiders);
    expect(lobby.viewFor('p1').hostPlayerId).toBe('p1');
  },
);
it('03: rejects stale revisions and unfilled team sizes without changing seats', () => {
  const lobby = lobbyOf(2);
  expect(() =>
    lobby.start('p0', lobby.checkpoint().revision - 1, 'm1', 2000),
  ).toThrow('STALE_REVISION');
  lobby.configure('p0', 2, 4, 2000);
  expect(() =>
    lobby.start('p0', lobby.checkpoint().revision, 'm1', 2001),
  ).toThrow('ROSTER_NOT_READY');
  expect(lobby.viewFor('p0').players).toHaveLength(2);
});

it('U01 / 03: restores completed history and uses the fixed role trace through Lobby.start', () => {
  const base = lobbyOf(3);
  base.configure('p0', 1, 2, 2000);
  const checkpoint = base.checkpoint();
  checkpoint.players = checkpoint.players.map((player, index) => ({
    ...player,
    completedMatches: index === 1 ? 2 : 1,
    matchesAsSeeker: index === 2 ? 0 : 1,
  }));
  const trace = [0.25, 0.5];
  const restored = Lobby.restore(checkpoint, () => trace.shift() ?? 0, presets);
  restored.start('p0', checkpoint.revision, 'm-history', 3000);
  expect(restored.matchViewFor('p0').assignments).toEqual([
    { playerId: 'p0', role: 'hider' },
    { playerId: 'p1', role: 'hider' },
    { playerId: 'p2', role: 'seeker' },
  ]);
  expect(
    restored
      .checkpoint()
      .players.map(({ completedMatches, matchesAsSeeker }) => [
        completedMatches,
        matchesAsSeeker,
      ]),
  ).toEqual([
    [1, 1],
    [2, 1],
    [1, 0],
  ]);
});

it('04: migrates a ticket 03 Hiding preview back to Lobby without inventing placement or history', () => {
  const lobby = lobbyOf(2);
  lobby.start('p0', lobby.checkpoint().revision, 'legacy', 2000);
  lobby.advanceTo(122_000);
  const checkpoint = lobby.checkpoint();
  const legacyMatch: Record<string, unknown> = {
    ...checkpoint.match,
    version: 1,
  };
  for (const key of ['hiders', 'readyIds', 'uvMapVersion', 'searchStartedAt'])
    delete legacyMatch[key];
  const legacy = { ...checkpoint, match: legacyMatch };
  const restored = Lobby.restore(
    legacy,
    () => {
      throw new Error('Never redraw a saved match');
    },
    presets,
  );
  expect(restored.phase).toBe('lobby');
  expect(restored.matchId).toBeNull();
  expect(restored.checkpoint().players).toEqual(
    checkpoint.players.map((player) => ({
      ...player,
      completedMatches: 0,
      matchesAsSeeker: 0,
    })),
  );
  expect(restored.matchViewFor('p0').hiders).toEqual([]);
});

it('I04: no ready Seekers returns to Lobby without a result or role history', () => {
  const lobby = lobbyOf(2);
  lobby.start('p0', lobby.checkpoint().revision, 'no-ready', 2000);
  lobby.advanceTo(222_000);
  expect(lobby.phase).toBe('lobby');
  expect(lobby.matchId).toBeNull();
  expect(
    lobby
      .checkpoint()
      .players.every(
        (p) =>
          (p.completedMatches ?? 0) === 0 && (p.matchesAsSeeker ?? 0) === 0,
      ),
  ).toBe(true);
  expect(lobby.matchViewFor('p0').winner).toBeNull();
});
