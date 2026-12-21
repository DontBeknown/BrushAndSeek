import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';

function hiding(size = 6) {
  const match = Match.start(
    'm1',
    players.slice(0, size),
    size === 6 ? 2 : 1,
    size === 6 ? 4 : 1,
    1000,
    presets,
    () => 0,
  );
  const picker = size === 6 ? 'e' : 'b';
  if (size === 6) match.appoint('a', 'a', picker, 2000);
  for (const [index, preset] of presets.entries())
    match.setPreset(picker, index + 1, preset.id, 2000);
  if (size === 6) match.setConnected('a', false, 2500);
  match.confirm(picker, 3000);
  return match;
}

it('U02: places offline Hiders once, preserves white bodies and withholds all bodies from Seekers', () => {
  const match = hiding();
  const view = match.viewFor('a');
  expect(view.hiders).toHaveLength(4);
  expect(
    new Set(view.hiders.map(({ slot, x, y }) => `${slot}:${x}:${y}`)).size,
  ).toBe(4);
  expect(new Set(view.hiders.map(({ z }) => z)).size).toBe(4);
  expect(
    view.hiders.every(
      (hider) => hider.strokes.length === 0 && hider.spinAngle === 0,
    ),
  ).toBe(true);
  expect(match.viewFor('e').hiders).toEqual([]);
  const restored = Match.restore(match.checkpoint(), () => {
    throw new Error('Do not redraw');
  });
  expect(restored.viewFor('a')).toEqual(view);
  expect(() => restored.confirm('e', 3001)).toThrow('WRONG_PHASE');
});

it.each([-1, 0, 1])(
  'I04: keeps the full Hiding clock at expiry offset %i',
  (offset) => {
    const match = hiding(2);
    match.ready('b', 4000);
    match.advanceTo(93_000 + offset);
    expect(match.phase).toBe(offset < 0 ? 'hiding' : 'search');
    expect(match.viewFor('b').hiders).toHaveLength(offset < 0 ? 0 : 1);
    if (offset >= 0) expect(match.viewFor('b').deadlineAt).toBe(213_000);
  },
);

it.each([-1, 0, 1])(
  'I04: resolves loading before first readiness at expiry offset %i',
  (offset) => {
    const match = hiding(2);
    match.advanceTo(93_000);
    expect(match.phase).toBe('loading');
    expect(match.viewFor('b').hiders).toEqual([]);
    if (offset < 0) {
      match.ready('b', 103_000 + offset);
      expect(match.phase).toBe('search');
      expect(match.viewFor('b').deadlineAt).toBe(222_999);
    } else {
      expect(() => match.ready('b', 103_000 + offset)).toThrow('STALE_MATCH');
      expect(match.phase).toBe('abandoned');
    }
  },
);

it('I04: starts with one ready Seeker, admits the other late on the same clock and clears readiness on loss', () => {
  const match = hiding();
  expect(() => match.ready('a', 4000)).toThrow('FORBIDDEN');
  match.ready('e', 4000);
  const revision = match.revision;
  match.ready('e', 4001);
  expect(match.revision).toBe(revision);
  match.advanceTo(93_000);
  expect(match.phase).toBe('loading');
  match.ready('f', 103_000);
  expect(match.viewFor('f')).toMatchObject({
    phase: 'search',
    searchStartedAt: 103_000,
    deadlineAt: 223_000,
  });
  match.setConnected('f', false, 104_000);
  match.setConnected('f', true, 105_000);
  expect(match.viewFor('f').hiders).toEqual([]);
  match.ready('f', 106_000);
  expect(match.viewFor('f').deadlineAt).toBe(223_000);
  expect(match.viewFor('f').hiders).toHaveLength(4);
});

it('U02: restores only a complete, legal, match-pinned Hiding checkpoint', () => {
  const checkpoint = hiding().checkpoint();
  for (const invalid of [
    { ...checkpoint, uvMapVersion: 'unknown' },
    { ...checkpoint, hiders: [] },
    { ...checkpoint, readyIds: ['a'] },
    {
      ...checkpoint,
      hiders: checkpoint.hiders.map((h) => ({ ...h, x: 0, y: 0 })),
    },
  ])
    expect(() => Match.restore(invalid, () => 0)).toThrow();
});
