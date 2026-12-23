import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';
import { bodyScale, HIP } from '@brush-and-seek/geometry';

function fixture() {
  const match = Match.start(
    'm1',
    players.slice(0, 2),
    1,
    1,
    1000,
    presets,
    () => 0.5,
  );
  const picker = match.viewFor('a').pickerId!;
  for (const [i, p] of presets.entries())
    match.setPreset(picker, i + 1, p.id, 2000);
  match.confirm(picker, 3000);
  match.ready(picker, 4000);
  return { match, picker, hider: match.checkpoint().hiders[0]! };
}
it('U03/I03: integrates old input, deduplicates sequence, rejects a gap and stops without drift', () => {
  const { match, hider } = fixture();
  const update = {
    seq: 1,
    move: [1, 0] as [number, number],
    strokes: [] as never[],
  };
  match.updateHider(hider.playerId, update, 4000);
  match.advanceTo(4050);
  expect(match.viewFor(hider.playerId).hiders[0]!.x - hider.x).toBeCloseTo(
    13.5 / 960,
  );
  match.updateHider(hider.playerId, update, 4050);
  expect(() =>
    match.updateHider(hider.playerId, { ...update, seq: 3 }, 4050),
  ).toThrow('SEQ_GAP');
  match.updateHider(hider.playerId, { ...update, seq: 2, move: [0, 0] }, 4100);
  const stopped = match.viewFor(hider.playerId).hiders[0]!;
  match.advanceTo(4200);
  expect(match.viewFor(hider.playerId).hiders[0]).toEqual(stopped);
  expect(match.viewFor(hider.playerId).self.nextSeq).toBe(3);
});
it('U03: Search speed is one third of Hiding and expiry freezes movement', () => {
  const { match, hider } = fixture();
  match.advanceTo(93_000);
  match.updateHider(
    hider.playerId,
    { seq: 1, move: [1, 0], strokes: [] },
    93_000,
  );
  match.advanceTo(93_050);
  expect(match.viewFor(hider.playerId).hiders[0]!.x - hider.x).toBeCloseTo(
    4.5 / 960,
  );
  match.advanceTo(213_000);
  const end = match.viewFor(hider.playerId).hiders;
  match.advanceTo(213_150);
  expect(match.viewFor(hider.playerId).hiders).toEqual(end);
});
it('U07: a capped rewind finds the earlier moving silhouette and survives a checkpoint', () => {
  const { match, picker, hider } = fixture();
  match.advanceTo(93_000);
  match.viewPicture(picker, hider.slot, 93_000);
  match.updateHider(
    hider.playerId,
    { seq: 1, move: [1, 0], strokes: [] },
    93_000,
  );
  match.advanceTo(93_150);
  const restored = Match.restore(match.checkpoint(), () => {
    throw new Error('No redraw');
  });
  const scale = bodyScale(960, 600);
  expect(
    restored.guess(
      picker,
      {
        slot: hider.slot,
        x: hider.x + ((47 - HIP.x) * scale) / 960,
        y: hider.y + ((139 - HIP.y) * scale) / 600,
      },
      { tapAt: 93_000, sceneAt: 93_000 },
      93_150,
    ).caughtId,
  ).toBe(hider.playerId);
  expect(() =>
    restored.updateHider(
      hider.playerId,
      { seq: 2, move: [1, 0], strokes: [] },
      93_200,
    ),
  ).toThrow('WRONG_PHASE');
});
it.each([-1, 0, 1])(
  'U03: Search expiry offset %i never includes frozen time',
  (offset) => {
    const { match, hider } = fixture();
    match.advanceTo(212_950);
    match.updateHider(
      hider.playerId,
      { seq: 1, move: [1, 0], strokes: [] },
      212_950,
    );
    match.advanceTo(213_000 + offset);
    expect(match.viewFor(hider.playerId).hiders[0]!.x - hider.x).toBeCloseTo(
      (90 * (50 + Math.min(offset, 0))) / 1000 / 960,
    );
  },
);
it('I03: invalid movement and nonempty paint leave the sequence available', () => {
  const { match, hider } = fixture();
  expect(() =>
    match.updateHider(
      hider.playerId,
      { seq: 1, move: [1, 1], strokes: [] },
      4000,
    ),
  ).toThrow('INVALID_INPUT');
  expect(() =>
    match.updateHider(
      hider.playerId,
      { seq: 1, move: [1, 0], dragTarget: [0.5, 0.5], strokes: [] },
      4000,
    ),
  ).toThrow('INVALID_INPUT');
  expect(match.viewFor(hider.playerId).self.nextSeq).toBe(1);
});
it('U03: touch follow reaches a nearby target without overshoot and a blocked step keeps z', () => {
  const { match, hider } = fixture();
  const target: [number, number] = [hider.x + 3 / 960, hider.y];
  match.updateHider(
    hider.playerId,
    { seq: 1, move: [0, 0], dragTarget: target, strokes: [] },
    4000,
  );
  match.advanceTo(4050);
  const reached = match.viewFor(hider.playerId).hiders[0]!;
  expect(reached.x).toBeCloseTo(target[0], 10);
  expect(reached.z).toBeGreaterThan(hider.z);
  match.advanceTo(4100);
  expect(match.viewFor(hider.playerId).hiders[0]).toEqual(reached);
});
it('I03: bounded receipt jitter is allowed but excess updates keep their sequence', () => {
  const { match, hider } = fixture();
  for (const seq of [1, 2])
    match.updateHider(hider.playerId, { seq, move: [0, 0], strokes: [] }, 4000);
  expect(() =>
    match.updateHider(
      hider.playerId,
      { seq: 3, move: [0, 0], strokes: [] },
      4000,
    ),
  ).toThrow('RATE_LIMITED');
  expect(match.viewFor(hider.playerId).self.nextSeq).toBe(3);
});
