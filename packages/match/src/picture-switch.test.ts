import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';
function fixture() {
  const match = Match.start(
    'switch',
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
  match.ready(seeker, 4000);
  return { match, seeker, hider: match.checkpoint().hiders[0]! };
}
it('U08: Hiding arrives immediately and preserves transforms and paint', () => {
  const { match, hider, seeker } = fixture();
  match.switchPicture(hider.playerId, 1, 5000);
  expect(match.viewFor(hider.playerId).hiders[0]).toMatchObject({
    slot: 1,
    x: hider.x,
    y: hider.y,
    pose: hider.pose,
    facing: hider.facing,
    spinAngle: 0,
    strokes: [],
    pendingSwitch: null,
    switchRevision: 1,
    z: hider.z + 1,
  });
  expect(match.viewFor(seeker).hiders).toEqual([]);
});
it.each([-1, 0, 1])(
  'U08: Search arrival offset %i preserves source until its original deadline',
  (offset) => {
    const { match, hider } = fixture();
    match.advanceTo(93000);
    match.switchPicture(hider.playerId, 1, 94000);
    expect(match.nextDeadline()).toBe(96000);
    expect(() => match.switchPicture(hider.playerId, 2, 94500)).toThrow(
      'TRANSITION_PENDING',
    );
    expect(() =>
      match.changePose(hider.playerId, 'standing', 0, 94500),
    ).toThrow('TRANSITION_PENDING');
    match.updateHider(
      hider.playerId,
      { seq: 1, move: [1, 0], turn: 360, strokes: [] },
      95000,
    );
    const restored = Match.restore(match.checkpoint(), () => 0.5);
    restored.advanceTo(96000 + offset);
    expect(restored.checkpoint().hiders[0]).toMatchObject({
      slot: offset < 0 ? hider.slot : 1,
      x: hider.x,
      y: hider.y,
      spinAngle: 0,
    });
    restored.advanceTo(97000);
    expect(restored.checkpoint().hiders[0]!.x).toBe(hider.x);
  },
);
it.each([-1, 0, 1])(
  'U08: an arrival relative to Search expiry %i applies only strictly before it',
  (offset) => {
    const { match, hider } = fixture();
    match.advanceTo(93000);
    match.switchPicture(hider.playerId, 1, 211000 + offset);
    match.advanceTo(213100);
    expect(match.checkpoint().hiders[0]).toMatchObject({
      slot: offset < 0 ? 1 : hider.slot,
      pendingSwitch: null,
    });
  },
);
it.each([-1, 0])(
  'U08: a historical source guess at arrival offset %i after recovery uses discrete membership',
  (offset) => {
    const { match, hider, seeker } = fixture();
    match.advanceTo(93000);
    match.viewPicture(seeker, hider.slot, 93000);
    match.switchPicture(hider.playerId, 1, 94000);
    match.advanceTo(96050);
    const restored = Match.restore(match.checkpoint(), () => 0.5);
    expect(
      restored.guess(
        seeker,
        { slot: hider.slot, x: hider.x, y: hider.y },
        { tapAt: 96000 + offset, sceneAt: 96000 + offset },
        96050,
      ).outcome,
    ).toBe(offset < 0 ? 'find' : 'miss');
  },
);
it('U08: a transit catch cancels arrival and an offline survivor arrives on schedule', () => {
  const { match, hider, seeker } = fixture();
  match.advanceTo(93000);
  match.viewPicture(seeker, hider.slot, 93000);
  match.switchPicture(hider.playerId, 1, 94000);
  match.setConnected(hider.playerId, false, 94500);
  const saved = match.checkpoint();
  expect(
    match.guess(
      seeker,
      { slot: hider.slot, x: hider.x, y: hider.y },
      { tapAt: 95000, sceneAt: 95000 },
      95000,
    ).outcome,
  ).toBe('find');
  expect(match.checkpoint().hiders[0]!.pendingSwitch).toBeNull();
  const offline = Match.restore(saved, () => 0.5);
  offline.advanceTo(97000);
  expect(offline.checkpoint().hiders[0]!.slot).toBe(1);
});

it('U08: an occupied arrival is nearest and remains valid after checkpoint recovery', () => {
  const match = Match.start('crowded', players, 2, 4, 1000, presets, () => 0.5),
    picker = match
      .checkpoint()
      .players.find((p) => p.role === 'seeker')!.playerId;
  match.appoint(picker, picker, picker, 1500);
  presets.forEach((p, i) => match.setPreset(picker, i + 1, p.id, 2000));
  match.confirm(picker, 3000);
  const saved = match.checkpoint(),
    a = saved.hiders[0]!,
    other = saved.hiders[1]!;
  other.slot = 1;
  other.x = a.x;
  other.y = a.y;
  const crowded = Match.restore(saved, () => 0.5);
  crowded.switchPicture(a.playerId, 1, 5000);
  const body = crowded.checkpoint().hiders[0]!;
  expect(Math.hypot((body.x - a.x) * 960, (body.y - a.y) * 600)).toBeCloseTo(
    9,
    7,
  );
  expect(() =>
    Match.restore(crowded.checkpoint(), () => {
      throw new Error('No redraw');
    }),
  ).not.toThrow();
});
it('I03: arrival closes the source stroke, requires the new switch revision and consumes no rejected sequence', () => {
  const { match, hider } = fixture();
  match.advanceTo(93000);
  match.switchPicture(hider.playerId, 1, 94000);
  const stroke = {
    strokeId: 's',
    begin: true,
    end: false,
    color: '#FF0000',
    opacity: 0.5,
    size: 0.1,
    points: [[0.5, 0.5]] as [number, number][],
  };
  match.updateHider(
    hider.playerId,
    { seq: 1, move: [1, 0], turn: 360, strokes: [stroke] },
    95000,
  );
  match.advanceTo(96000);
  expect(match.checkpoint().hiders[0]!.strokes.at(-1)).toMatchObject({
    end: true,
    points: [],
  });
  expect(() =>
    match.updateHider(
      hider.playerId,
      { seq: 2, move: [1, 0], strokes: [] },
      96050,
    ),
  ).toThrow('STALE_SWITCH');
  expect(match.viewFor(hider.playerId).self.nextSeq).toBe(2);
  match.updateHider(
    hider.playerId,
    { seq: 2, switchRevision: 1, move: [1, 0], strokes: [] },
    96100,
  );
  match.advanceTo(96150);
  expect(match.checkpoint().hiders[0]!.x).toBeGreaterThan(hider.x);
});

it.each([149, 150])(
  'U08: source rewind received %i ms after arrival never stacks the rewind allowance',
  (offset) => {
    const { match, hider, seeker } = fixture();
    match.advanceTo(93000);
    match.viewPicture(seeker, hider.slot, 93000);
    match.switchPicture(hider.playerId, 1, 94000);
    const guess = () =>
      match.guess(
        seeker,
        { slot: hider.slot, x: hider.x, y: hider.y },
        { tapAt: 95999, sceneAt: 95999 },
        96000 + offset,
      );
    if (offset === 149) expect(guess().outcome).toBe('find');
    else expect(guess).toThrow('TOO_LATE');
  },
);
it('U08/I06: an expiry-tied switch stays catchable in the source at the inclusive final receipt', () => {
  const { match, hider, seeker } = fixture();
  match.advanceTo(93000);
  match.viewPicture(seeker, hider.slot, 93000);
  match.switchPicture(hider.playerId, 1, 211000);
  expect(
    match.guess(
      seeker,
      { slot: hider.slot, x: hider.x, y: hider.y },
      { tapAt: 212999, sceneAt: 213000 },
      213150,
    ).outcome,
  ).toBe('find');
  expect(match.checkpoint().hiders[0]).toMatchObject({
    slot: hider.slot,
    pendingSwitch: null,
  });
  expect(match.checkpoint().winner).toBe('seekers');
});
it('U08: invalid slot, own slot and Seeker ownership are rejected before starting a switch', () => {
  const { match, hider, seeker } = fixture();
  for (const slot of [0, 5, hider.slot])
    expect(() => match.switchPicture(hider.playerId, slot, 5000)).toThrow(
      'INVALID_INPUT',
    );
  expect(() => match.switchPicture(seeker, 1, 5000)).toThrow('FORBIDDEN');
  expect(match.checkpoint().hiders[0]!.pendingSwitch).toBeNull();
});

it('U08: simultaneous arrivals use switch acceptance order after recovery', () => {
  const match = Match.start('ordered', players, 2, 4, 1000, presets, () => 0.5),
    picker = match
      .checkpoint()
      .players.find((p) => p.role === 'seeker')!.playerId;
  match.appoint(picker, picker, picker, 1500);
  presets.forEach((p, i) => match.setPreset(picker, i + 1, p.id, 2000));
  match.confirm(picker, 3000);
  for (const p of match.checkpoint().players.filter((p) => p.role === 'seeker'))
    match.ready(p.playerId, 4000);
  const saved = match.checkpoint(),
    a = saved.hiders[0]!,
    b = saved.hiders[1]!;
  a.slot = 2;
  b.slot = 3;
  a.x = b.x = 0.5;
  a.y = b.y = 0.5;
  saved.hiders[2]!.slot = 4;
  saved.hiders[2]!.x = 0.3;
  saved.hiders[3]!.slot = 4;
  saved.hiders[3]!.x = 0.7;
  const ordered = Match.restore(saved, () => 0.5);
  ordered.advanceTo(93000);
  ordered.switchPicture(b.playerId, 1, 94000);
  ordered.switchPicture(a.playerId, 1, 94000);
  const restored = Match.restore(ordered.checkpoint(), () => 0.5);
  restored.advanceTo(96000);
  expect(
    restored.checkpoint().hiders.find((h) => h.playerId === b.playerId),
  ).toMatchObject({ x: 0.5, y: 0.5, slot: 1 });
  expect(
    restored.checkpoint().hiders.find((h) => h.playerId === a.playerId)!.x,
  ).not.toBe(0.5);
});
