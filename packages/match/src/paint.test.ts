import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';

function fixture() {
  const match = Match.start(
    'paint',
    players.slice(0, 2),
    1,
    1,
    1000,
    presets,
    () => 0.5,
  );
  const seeker = match.viewFor('a').pickerId!;
  presets.forEach((p, i) => match.setPreset(seeker, i + 1, p.id, 2000));
  match.confirm(seeker, 3000);
  return { match, seeker, hider: match.checkpoint().hiders[0]! };
}
const stroke = {
  strokeId: 's1',
  begin: true,
  end: false,
  color: '#547A39',
  opacity: 0.5,
  size: 0.1,
  points: [[0.5, 0.5]] as [number, number][],
};
it('I03: mixed input appends paint once, binds the drawing Pose and restores an open stroke', () => {
  const { match, seeker, hider } = fixture();
  const input = { seq: 1, move: [1, 0] as [number, number], strokes: [stroke] };
  match.updateHider(hider.playerId, input, 4000);
  match.updateHider(hider.playerId, input, 4050);
  expect(match.viewFor(seeker).hiders).toEqual([]);
  expect(match.viewFor(hider.playerId).hiders[0]!.strokes).toEqual([
    { ...stroke, drawingPose: hider.pose },
  ]);
  expect(match.viewFor(hider.playerId).hiders[0]!.x).toBeGreaterThan(hider.x);
  const restored = Match.restore(match.checkpoint(), () => {
    throw new Error('No redraw');
  });
  restored.updateHider(
    hider.playerId,
    {
      seq: 2,
      move: [0, 0],
      strokes: [{ ...stroke, begin: false, end: true, points: [] }],
    },
    4100,
  );
  expect(restored.viewFor(hider.playerId).hiders[0]!.strokes).toHaveLength(2);
  expect(restored.viewFor(hider.playerId).uvMapVersion).toBe('v1');
});
it('I03: invalid continuations reject the whole mixed batch without consuming sequence', () => {
  const { match, hider } = fixture();
  expect(() =>
    match.updateHider(
      hider.playerId,
      { seq: 1, move: [1, 0], strokes: [{ ...stroke, begin: false }] },
      4000,
    ),
  ).toThrow('INVALID_INPUT');
  expect(match.viewFor(hider.playerId).self.nextSeq).toBe(1);
  expect(match.viewFor(hider.playerId).hiders[0]!.strokes).toEqual([]);
});

it.each([-1, 0, 1])(
  'I03: paint at Hiding expiry offset %i obeys the loading freeze',
  (offset) => {
    const { match, hider } = fixture();
    const update = () =>
      match.updateHider(
        hider.playerId,
        { seq: 1, move: [0, 0], strokes: [stroke] },
        93_000 + offset,
      );
    if (offset < 0) {
      update();
      expect(match.viewFor(hider.playerId).hiders[0]!.strokes).toHaveLength(1);
    } else {
      expect(update).toThrow('WRONG_PHASE');
      expect(match.viewFor(hider.playerId).hiders[0]!.strokes).toEqual([]);
    }
  },
);
it.each([-1, 0, 1])(
  'I03: paint at Search expiry offset %i obeys settlement permissions',
  (offset) => {
    const { match, seeker, hider } = fixture();
    match.ready(seeker, 4000);
    const update = () =>
      match.updateHider(
        hider.playerId,
        { seq: 1, move: [0, 0], strokes: [stroke] },
        213_000 + offset,
      );
    if (offset < 0) {
      update();
      expect(match.viewFor(seeker).hiders[0]!.strokes).toHaveLength(1);
    } else {
      expect(update).toThrow('WRONG_PHASE');
      expect(match.viewFor(hider.playerId).hiders[0]!.strokes).toEqual([]);
    }
  },
);
