import { expect, it } from 'vitest';
import { Lobby } from './lobby';
import { presets } from './selection-fixtures';

it.each([2, 6])(
  'U06: seed 606 completes the %i-seat layout with one history award per assigned player',
  (size) => {
    let seed = 606;
    const lobby = new Lobby(
      'ROOM',
      undefined,
      () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0x1_0000_0000;
      },
      presets,
    );
    for (const playerId of ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, size)) {
      lobby.join({ playerId, displayName: playerId }, 1000);
      lobby.connect(playerId, 1000);
    }
    lobby.configure('a', size === 6 ? 2 : 1, size === 6 ? 4 : 1, 1000);
    lobby.start('a', lobby.checkpoint().revision, 'm1', 1000);
    const seekers = lobby
        .matchViewFor('a')
        .assignments.filter((p) => p.role === 'seeker')
        .map((p) => p.playerId),
      picker = seekers[0]!;
    if (size === 6) lobby.appoint('a', picker, 2000);
    for (const [index, p] of presets.entries())
      lobby.setPreset(picker, index + 1, p.id, 2000);
    lobby.confirm(picker, 3000);
    for (const id of seekers) lobby.ready(id, 4000);
    lobby.advanceTo(93_000);
    const bodies = lobby.matchViewFor(picker).hiders.sort((a, b) => b.z - a.z);
    for (const body of bodies) {
      lobby.viewPicture(picker, body.slot, 94_000);
      expect(
        lobby.guess(picker, body, { tapAt: 94_000, sceneAt: 94_000 }, 94_000)
          .outcome,
      ).toBe('find');
    }
    expect(lobby.matchViewFor(picker).winner).toBe('seekers');
    expect(
      lobby.checkpoint().players.every((p) => p.completedMatches === 1),
    ).toBe(true);
  },
);

function fixture(size = 2) {
  const lobby = new Lobby('ROOM', undefined, () => 0, presets);
  for (const playerId of ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, size)) {
    lobby.join({ playerId, displayName: playerId }, 1000);
    lobby.connect(playerId, 1000);
  }
  if (size === 6) lobby.configure('a', 2, 4, 1000);
  lobby.start('a', lobby.checkpoint().revision, 'm1', 1000);
  const picker = size === 6 ? 'e' : 'b';
  if (size === 6) lobby.appoint('a', picker, 2000);
  for (const [index, p] of presets.entries())
    lobby.setPreset(picker, index + 1, p.id, 2000);
  lobby.confirm(picker, 3000);
  for (const id of size === 6 ? ['e', 'f'] : ['b']) lobby.ready(id, 4000);
  lobby.advanceTo(93_000);
  return lobby;
}

it('U06: the last find commits a Seeker result, skips Reveal and awards history once', () => {
  const lobby = fixture();
  const hider = lobby.matchViewFor('b').hiders[0]!;
  lobby.viewPicture('b', hider.slot, 94_000);
  expect(
    lobby.guess('b', hider, { tapAt: 94_000, sceneAt: 94_000 }, 94_000),
  ).toEqual({ outcome: 'find', caughtId: 'a', cooldownUntil: null });
  expect(lobby.matchViewFor('b')).toMatchObject({
    room: { phase: 'complete' },
    winner: 'seekers',
    caughtIds: ['a'],
    hiders: [],
    deadlineAt: null,
  });
  const restored = Lobby.restore(lobby.checkpoint(), () => 0, presets);
  restored.advanceTo(300_000);
  expect(restored.checkpoint().players.map((p) => p.completedMatches)).toEqual([
    1, 1,
  ]);
});

it.each([-1, 0, 1])(
  'I06: personal miss cooldown boundary offset %i',
  (offset) => {
    const lobby = fixture(6);
    expect(
      lobby.guess(
        'e',
        { slot: 1, x: 0, y: 0 },
        { tapAt: 94_000, sceneAt: 94_000 },
        94_000,
      ),
    ).toMatchObject({ outcome: 'miss', cooldownUntil: 95_000 });
    expect(lobby.matchViewFor('f').self.cooldownUntil).toBeNull();
    expect(
      lobby.guess(
        'f',
        { slot: 1, x: 0, y: 0 },
        { tapAt: 94000, sceneAt: 94000 },
        94000,
      ),
    ).toMatchObject({ outcome: 'miss' });
    const action = () =>
      lobby.guess(
        'e',
        { slot: 1, x: 0, y: 0 },
        { tapAt: 95_000 + offset, sceneAt: 95_000 + offset },
        95_000 + offset,
      );
    if (offset < 0) expect(action).toThrow('COOLDOWN');
    else expect(action()).toMatchObject({ outcome: 'miss' });
  },
);

it.each([
  [50, -50, -50, true],
  [50, 0, -50, false],
  [150, -1, 0, true],
  [151, -1, 1, false],
  [149, -1, -1, true],
  [150, -1, -1, false],
])(
  'I06: receipt offset %i, tap offset %i, scene offset %i gives eligible=%s',
  (receiptOffset, tapOffset, sceneOffset, allowed) => {
    const lobby = fixture(),
      hider = lobby.matchViewFor('b').hiders[0]!;
    lobby.viewPicture('b', hider.slot, 94_000);
    const action = () =>
      lobby.guess(
        'b',
        hider,
        { tapAt: 213_000 + tapOffset, sceneAt: 213_000 + sceneOffset },
        213_000 + receiptOffset,
      );
    if (allowed) {
      expect(action().outcome).toBe('find');
      expect(lobby.matchViewFor('b').winner).toBe('seekers');
    } else {
      expect(action).toThrow('TOO_LATE');
      lobby.advanceTo(213_151);
      expect(lobby.matchViewFor('b').winner).toBe('hiders');
    }
  },
);

it('I06: closing alarms cannot precede any receipt at the inclusive settlement boundary', () => {
  const lobby = fixture(),
    hider = lobby.matchViewFor('b').hiders[0]!;
  lobby.viewPicture('b', hider.slot, 94_000);
  lobby.advanceTo(213_150);
  expect(lobby.phase).toBe('settling');
  expect(
    lobby.guess('b', hider, { tapAt: 212_999, sceneAt: 213_000 }, 213_150)
      .outcome,
  ).toBe('find');
});

it('U06: rejects wrong role, readiness, view and coordinates without a cooldown', () => {
  const lobby = fixture();
  const timing = { tapAt: 94_000, sceneAt: 94_000 };
  expect(() =>
    lobby.guess('a', { slot: 1, x: 0, y: 0 }, timing, 94_000),
  ).toThrow('FORBIDDEN');
  expect(() =>
    lobby.guess('b', { slot: 2, x: 0, y: 0 }, timing, 94_000),
  ).toThrow('INVALID_INPUT');
  expect(() =>
    lobby.guess('b', { slot: 1, x: -1, y: 0 }, timing, 94_000),
  ).toThrow('INVALID_INPUT');
  expect(lobby.matchViewFor('b').self.cooldownUntil).toBeNull();
  lobby.connect('b', 94_000);
  expect(() =>
    lobby.guess('b', { slot: 1, x: 0, y: 0 }, timing, 94_000),
  ).toThrow('FORBIDDEN');
});
