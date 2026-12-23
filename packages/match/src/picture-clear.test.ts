import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';
it('UI03: a picker can remove an accepted gallery picture, while other players cannot', () => {
  const match = Match.start(
    'gallery',
    players.slice(0, 2),
    1,
    1,
    1000,
    presets,
    () => 0.5,
  );
  const picker = match.viewFor('a').pickerId!,
    other = picker === 'a' ? 'b' : 'a';
  match.setPreset(picker, 1, presets[0]!.id, 2000);
  expect(() => match.clearPicture(other, 1, 2100)).toThrow('FORBIDDEN');
  match.clearPicture(picker, 1, 2100);
  expect(match.viewFor(picker).filledSlots).toEqual([]);
  match.advanceTo(121000);
  expect(() => match.clearPicture(picker, 1, 121001)).toThrow('WRONG_PHASE');
});
