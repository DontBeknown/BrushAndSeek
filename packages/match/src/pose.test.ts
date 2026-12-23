import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';
import { bodyScale, HIP } from '@brush-and-seek/geometry';

function fixture() {
  const match = Match.start(
    'pose',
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
  const hider = match.checkpoint().hiders[0]!;
  match.ready(seeker, 4000);
  return { match, seeker, hider };
}
const stroke = {
  strokeId: 'open',
  begin: true,
  end: false,
  color: '#547A39',
  opacity: 0.5,
  size: 0.1,
  points: [[0.5, 0.5]] as [number, number][],
};
it('U04: Hiding changes immediately, closes paint and requires fresh movement', () => {
  const { match, hider, seeker } = fixture();
  match.updateHider(
    hider.playerId,
    { seq: 1, move: [1, 0], strokes: [stroke] },
    4000,
  );
  match.changePose(hider.playerId, 'standing', 0, 4050);
  const changed = match.viewFor(hider.playerId).hiders[0]!;
  expect(changed).toMatchObject({
    pose: 'standing',
    poseRevision: 1,
    pendingPose: null,
  });
  expect(changed.strokes).toMatchObject([
    { drawingPose: 'lying', begin: true },
    { drawingPose: 'lying', begin: false, end: true, points: [] },
  ]);
  match.advanceTo(4100);
  expect(match.viewFor(hider.playerId).hiders[0]!.x).toBe(changed.x);
  expect(match.viewFor(seeker).hiders).toEqual([]);
});
it.each([-1, 0, 1])(
  'U04: Search completion at offset %i retains source paint and freezes discarded movement',
  (offset) => {
    const { match, hider } = fixture();
    match.advanceTo(93000);
    match.changePose(hider.playerId, 'standing', 0, 94000);
    expect(match.nextDeadline()).toBe(96000);
    match.updateHider(
      hider.playerId,
      { seq: 1, move: [1, 0], strokes: [stroke] },
      95000,
    );
    expect(() => match.changePose(hider.playerId, 'sitting', 0, 95001)).toThrow(
      'TRANSITION_PENDING',
    );
    const restored = Match.restore(match.checkpoint(), () => {
      throw new Error('No redraw');
    });
    restored.advanceTo(96000 + offset);
    const view = restored.viewFor(hider.playerId),
      body = view.hiders[0]!;
    expect(body.pose).toBe(offset < 0 ? 'lying' : 'standing');
    expect(body.x).toBe(hider.x);
    expect(body.z).toBe(offset < 0 ? hider.z : hider.z + 1);
    expect(body.strokes[0]!.drawingPose).toBe('lying');
    expect(body.strokes).toHaveLength(offset < 0 ? 1 : 2);
    restored.advanceTo(96100);
    expect(restored.viewFor(hider.playerId).hiders[0]!.x).toBe(hider.x);
  },
);
it.each([-1, 0])(
  'U04/U07: a rewound guess at completion offset %i uses the discrete historical mask after restore',
  (offset) => {
    const { match, hider, seeker } = fixture();
    match.changePose(hider.playerId, 'standing', 0, 5000);
    match.advanceTo(93000);
    match.viewPicture(seeker, hider.slot, 93000);
    match.changePose(hider.playerId, 'crouching', 1, 94000);
    match.advanceTo(96050);
    const restored = Match.restore(match.checkpoint(), () => 0.5),
      scale = bodyScale(960, 600);
    const result = restored.guess(
      seeker,
      {
        slot: hider.slot,
        x: hider.x,
        y: hider.y + ((47 - HIP.y) * scale) / 600,
      },
      { tapAt: 96000 + offset, sceneAt: 96000 + offset },
      96050,
    );
    expect(result.outcome).toBe(offset < 0 ? 'find' : 'miss');
  },
);
it.each([-1, 0, 1])(
  'U04: a completion relative to Search expiry %i applies only strictly before expiry',
  (offset) => {
    const { match, hider } = fixture();
    match.advanceTo(93000);
    match.changePose(hider.playerId, 'standing', 0, 211000 + offset);
    match.advanceTo(213100);
    expect(match.viewFor(hider.playerId).hiders[0]).toMatchObject({
      pose: offset < 0 ? 'standing' : 'lying',
      pendingPose: null,
    });
  },
);
it('I03: stale pose input rejects without consuming the paint sequence', () => {
  const { match, hider } = fixture();
  match.changePose(hider.playerId, 'standing', 0, 4000);
  expect(() =>
    match.updateHider(
      hider.playerId,
      { seq: 1, poseRevision: 0, move: [1, 0], strokes: [stroke] },
      4100,
    ),
  ).toThrow('STALE_POSE');
  expect(match.viewFor(hider.playerId).self.nextSeq).toBe(1);
});
it('U04: a catch during the delay cancels the pending Pose', () => {
  const { match, hider, seeker } = fixture();
  match.advanceTo(93000);
  match.viewPicture(seeker, hider.slot, 93000);
  match.changePose(hider.playerId, 'standing', 0, 94000);
  expect(
    match.guess(
      seeker,
      { slot: hider.slot, x: hider.x, y: hider.y },
      { tapAt: 95000, sceneAt: 95000 },
      95000,
    ).outcome,
  ).toBe('find');
  match.advanceTo(97000);
  expect(match.checkpoint().hiders[0]).toMatchObject({
    pose: 'lying',
    pendingPose: null,
    poseRevision: 0,
  });
});
it('U04: invalid ownership, unchanged Poses and edges do not start transitions', () => {
  const { match, hider, seeker } = fixture();
  expect(() => match.changePose(seeker, 'standing', 0, 4000)).toThrow(
    'FORBIDDEN',
  );
  expect(() => match.changePose(hider.playerId, 'lying', 0, 4000)).toThrow(
    'INVALID_INPUT',
  );
  const saved = match.checkpoint();
  saved.hiders[0]!.y = 0.04;
  const edge = Match.restore(saved, () => 0.5);
  expect(() => edge.changePose(hider.playerId, 'standing', 0, 4000)).toThrow(
    'OUT_OF_BOUNDS',
  );
  expect(edge.checkpoint().hiders[0]!.poseRevision).toBe(0);
});

it('I04: pending Pose checkpoint data cannot create a transition outside Search', () => {
  const { match } = fixture();
  const saved = match.checkpoint();
  saved.hiders[0]!.pendingPose = { toPose: 'standing', completesAt: 6000 };
  expect(() => Match.restore(saved, () => 0.5)).toThrow(
    'Invalid pending Pose checkpoint',
  );
});
