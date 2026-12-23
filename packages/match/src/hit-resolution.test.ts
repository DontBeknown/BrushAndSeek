import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';
import { bodyScale, HIP } from '@brush-and-seek/geometry';

function scene(hips = [0.5, 0.5 + 10 / 960]) {
  const match = Match.start('m1', players, 2, 4, 1000, presets, () => 0);
  match.appoint('a', 'a', 'e', 2000);
  for (const [index, p] of presets.entries())
    match.setPreset('e', index + 1, p.id, 2000);
  match.confirm('e', 3000);
  match.ready('e', 4000);
  match.ready('f', 4000);
  match.advanceTo(93_000);
  const checkpoint = match.checkpoint();
  checkpoint.motion = undefined; // Explicit stationary scene replaces the placement fixture.
  checkpoint.hiders = checkpoint.hiders.map((h, index) => ({
    ...h,
    pose: 'standing',
    facing: 'right',
    x: hips[index] ?? 0.5,
    y: 0.5,
    z: 4 - index,
    slot: index < hips.length ? 1 : index + 1,
  }));
  return Match.restore(checkpoint, () => 0);
}
it('U06: frontmost direct hit wins, while a rear direct hit outranks a front touch near miss', () => {
  expect(
    scene().guess(
      'e',
      { slot: 1, x: 0.5 + 5 / 960, y: 0.5 },
      { tapAt: 94_000, sceneAt: 94_000 },
      94_000,
    ).caughtId,
  ).toBe('a');
  expect(
    scene().guess(
      'e',
      {
        slot: 1,
        x: 0.5 + 9.5 / 960,
        y: 0.5,
        touch: { displayShortCssPx: 600 },
      },
      { tapAt: 94_000, sceneAt: 94_000 },
      94_000,
    ).caughtId,
  ).toBe('b');
});
it('I06: serialized guesses by two Seekers catch a target once and penalize only the later miss', () => {
  const match = scene([0.5]),
    data = { slot: 1, x: 0.5, y: 0.5 },
    timing = { tapAt: 94_000, sceneAt: 94_000 };
  expect(match.guess('e', data, timing, 94_000)).toMatchObject({
    outcome: 'find',
    caughtId: 'a',
  });
  expect(match.guess('f', data, timing, 94_000)).toMatchObject({
    outcome: 'miss',
    cooldownUntil: 95_000,
  });
  expect(match.viewFor('e').caughtIds).toEqual(['a']);
  expect(match.viewFor('e').self.cooldownUntil).toBeNull();
});
it.each([
  [undefined, 4, false],
  [600, 4, true],
  [600, 4.1, false],
  [0.0001, 9, true],
  [0.0001, 9.1, false],
] as const)(
  'U06: display hint %s, head distance %s honors touch/cap eligibility %s',
  (hint, distance, hit) => {
    const match = scene([0.5]),
      scale = bodyScale(960, 600);
    const result = match.guess(
      'e',
      {
        slot: 1,
        x: 0.5,
        y: 0.5 + ((30 - HIP.y) * scale - distance) / 600,
        ...(hint ? { touch: { displayShortCssPx: hint } } : {}),
      },
      { tapAt: 94_000, sceneAt: 94_000 },
      94_000,
    );
    expect(result.outcome).toBe(hit ? 'find' : 'miss');
  },
);
it('U06: touch selects the nearest mask, breaking equal distance by frontmost order', () => {
  const match = scene([0.5 - 10 / 960, 0.5 + 10 / 960]);
  expect(
    match.guess(
      'e',
      { slot: 1, x: 0.5, y: 0.5, touch: { displayShortCssPx: 1 } },
      { tapAt: 94_000, sceneAt: 94_000 },
      94_000,
    ).caughtId,
  ).toBe('a');
  expect(
    scene([0.5 - 10 / 960, 0.5 + 10 / 960]).guess(
      'e',
      { slot: 1, x: 0.5 + 1 / 960, y: 0.5, touch: { displayShortCssPx: 1 } },
      { tapAt: 94_000, sceneAt: 94_000 },
      94_000,
    ).caughtId,
  ).toBe('b');
});
