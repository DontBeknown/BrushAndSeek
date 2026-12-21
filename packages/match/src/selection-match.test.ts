import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';

it('03: appoints the sole Seeker immediately with a full selection deadline', () => {
  const match = Match.start(
    'm1',
    [
      { playerId: 'a', completedMatches: 0, matchesAsSeeker: 0 },
      { playerId: 'b', completedMatches: 0, matchesAsSeeker: 0 },
    ],
    1,
    1,
    1000,
    presets,
    () => 0,
  );
  expect(match.viewFor('a')).toMatchObject({
    phase: 'selection',
    pickerId: 'b',
    deadlineAt: 121_000,
  });
});

it.each([-1, 0, 1])(
  '03: resolves appointment before manual requests at the deadline offset %i',
  (offset) => {
    const match = Match.start('m1', players, 2, 4, 1000, presets, () => 0);
    if (offset < 0) {
      match.appoint('a', 'a', 'f', 16_000 + offset);
      expect(match.viewFor('f')).toMatchObject({
        pickerId: 'f',
        deadlineAt: 135_999,
      });
    } else {
      expect(() => match.appoint('a', 'a', 'f', 16_000 + offset)).toThrow(
        'WRONG_PHASE',
      );
      expect(match.viewFor('e')).toMatchObject({
        pickerId: 'e',
        deadlineAt: 136_000,
      });
    }
  },
);

it('03: picker appointment rejects non-Host actors, Hiders and disconnected Seekers', () => {
  const match = Match.start('m1', players, 2, 4, 1000, presets, () => 0);
  expect(() => match.appoint('b', 'a', 'e', 2000)).toThrow('FORBIDDEN');
  expect(() => match.appoint('a', 'a', 'b', 2000)).toThrow('INVALID_INPUT');
  match.setConnected('e', false, 2000);
  expect(() => match.appoint('a', 'a', 'e', 2001)).toThrow('INVALID_INPUT');
  match.advanceTo(16_000);
  expect(match.viewFor('f')).toMatchObject({ pickerId: 'f' });
});

it('03: automatically appoints either connected Seeker from a fresh uniform draw', () => {
  const trace = [0, 0, 0, 0, 0.99];
  const match = Match.start(
    'm1',
    players,
    2,
    4,
    1000,
    presets,
    () => trace.shift() ?? 0,
  );
  match.advanceTo(16_000);
  expect(match.viewFor('a')).toMatchObject({
    pickerId: 'f',
    deadlineAt: 136_000,
  });
  expect(trace).toHaveLength(0);
});

it('03: confirms four accepted slots once, protects previews and rejects late edits', () => {
  const match = Match.start(
    'm1',
    players.slice(0, 2),
    1,
    1,
    1000,
    presets,
    () => 0,
  );
  expect(() => match.confirm('b', 2000)).toThrow('INVALID_INPUT');
  expect(() => match.setPreset('a', 1, 'meadow', 2000)).toThrow('FORBIDDEN');
  expect(() => match.setPreset('b', 1, 'unknown', 2000)).toThrow(
    'INVALID_INPUT',
  );
  for (const [index, preset] of presets.entries())
    match.setPreset('b', index + 1, preset.id, 2000);
  expect(match.viewFor('a')).toMatchObject({
    pictures: [],
    filledSlots: [1, 2, 3, 4],
  });
  match.confirm('b', 3000);
  expect(match.viewFor('a')).toMatchObject({
    phase: 'hiding',
    deadlineAt: 93_000,
    pictures: presets.map((preset, index) => ({
      slot: index + 1,
      url: preset.url,
    })),
  });
  expect(() => match.setPreset('b', 1, 'harbor', 3001)).toThrow('WRONG_PHASE');
});

it.each([-1, 0, 1])(
  '03: selection timeout preserves accepted slots at offset %i',
  (offset) => {
    const match = Match.start(
      'm1',
      players.slice(0, 2),
      1,
      1,
      1000,
      presets,
      () => 0,
    );
    match.setPreset('b', 2, 'shrine', 2000);
    match.advanceTo(121_000 + offset);
    expect(match.viewFor('b').phase).toBe(offset < 0 ? 'selection' : 'hiding');
    if (offset >= 0) {
      const view = match.viewFor('b');
      expect(view).toMatchObject({
        deadlineAt: 211_000,
        pictures: expect.arrayContaining([
          {
            slot: 2,
            kind: 'preset',
            url: '/presets/v1/shrine.svg',
            width: 960,
            height: 600,
          },
        ]),
      });
      const restored = Match.restore(match.checkpoint(), () => {
        throw new Error('Committed pictures must not redraw');
      });
      restored.advanceTo(121_001);
      expect(restored.viewFor('b')).toEqual(view);
    }
  },
);

it('03: grants a returning Seeker the original appointment-wait window only', () => {
  const match = Match.start('m1', players, 2, 4, 1000, presets, () => 0);
  match.setConnected('e', false, 2000);
  match.setConnected('f', false, 3000);
  match.advanceTo(16_000);
  expect(match.viewFor('a')).toMatchObject({
    phase: 'appointment_wait',
    pickerId: null,
    deadlineAt: 46_000,
  });
  match.setConnected('f', true, 45_999);
  expect(match.viewFor('f')).toMatchObject({
    phase: 'selection',
    pickerId: 'f',
    deadlineAt: 165_999,
  });
});

it('03: transfers the picker without extending selection and waits only for remaining picker grace', () => {
  const match = Match.start('m1', players, 2, 4, 1000, presets, () => 0);
  match.appoint('a', 'a', 'e', 2000);
  match.setPreset('e', 1, 'harbor', 3000);
  match.setConnected('e', false, 5000);
  match.advanceTo(35_000);
  expect(match.viewFor('f')).toMatchObject({
    pickerId: 'f',
    deadlineAt: 122_000,
  });
  expect(() => match.setPreset('e', 1, 'meadow', 35_001)).toThrow('FORBIDDEN');
  match.setConnected('f', false, 112_000);
  match.advanceTo(122_000);
  expect(match.viewFor('a')).toMatchObject({
    phase: 'selection_wait',
    deadlineAt: 142_000,
    filledSlots: [1, 2, 3, 4],
  });
  match.setConnected('e', true, 141_999);
  expect(match.viewFor('a')).toMatchObject({
    phase: 'hiding',
    deadlineAt: 231_999,
  });
});

it.each([0, 1])(
  '03: abandons a selection wait before a return at its deadline +%i',
  (offset) => {
    const match = Match.start(
      'm1',
      players.slice(0, 2),
      1,
      1,
      1000,
      presets,
      () => 0,
    );
    match.setConnected('b', false, 111_000);
    match.setConnected('b', true, 141_000 + offset);
    expect(match.viewFor('a')).toMatchObject({ phase: 'abandoned' });
  },
);
