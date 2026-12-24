import { PaintTexture, posePixels, paintPoint } from '@brush-and-seek/geometry';
import { sampleMotion } from './movement';
import { rotatedBounds } from '@brush-and-seek/geometry';
import { bodyScale, HIP } from '@brush-and-seek/geometry';
import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';
function fixture() {
  const match = Match.start(
    'transform',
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
it('U04/U05: flip preserves hip and paint with exact Search cooldown after recovery', () => {
  const { match, hider, seeker } = fixture();
  match.flip(hider.playerId, 5000);
  match.flip(hider.playerId, 5001);
  expect(match.checkpoint().hiders[0]!.facing).toBe(hider.facing);
  expect(match.viewFor(seeker).hiders).toEqual([]);
  match.advanceTo(93000);
  match.flip(hider.playerId, 94000);
  const restored = Match.restore(match.checkpoint(), () => 0.5);
  expect(() => restored.flip(hider.playerId, 94499)).toThrow('COOLDOWN');
  expect(restored.checkpoint().hiders[0]!.flipUntil).toBe(94500);
  restored.flip(hider.playerId, 94500);
  expect(restored.checkpoint().hiders[0]).toMatchObject({
    x: hider.x,
    y: hider.y,
    spinAngle: 0,
    facing: hider.facing,
    z: 4,
    strokes: [],
    flipUntil: 95000,
  });
});
it('U04/U05: spin clamps phase speed, wraps and stops for a Pose', () => {
  const { match, hider } = fixture();
  match.updateHider(
    hider.playerId,
    { seq: 1, move: [0, 0], turn: 360, strokes: [] },
    5000,
  );
  match.advanceTo(5500);
  expect(match.checkpoint().hiders[0]!.spinAngle).toBeCloseTo(180);
  match.advanceTo(93000);
  const saved = match.checkpoint();
  saved.hiders[0]!.spinAngle = 358;
  const search = Match.restore(saved, () => 0.5);
  search.updateHider(
    hider.playerId,
    { seq: 2, move: [0, 0], turn: 360, strokes: [] },
    94000,
  );
  search.advanceTo(94050);
  expect(search.checkpoint().hiders[0]!.spinAngle).toBeCloseTo(2.5);
  search.changePose(hider.playerId, 'standing', 0, 94050);
  expect(() => search.flip(hider.playerId, 94051)).toThrow(
    'TRANSITION_PENDING',
  );
  search.updateHider(
    hider.playerId,
    { seq: 3, move: [0, 0], turn: 360, strokes: [] },
    94100,
  );
  search.advanceTo(96100);
  expect(search.checkpoint().hiders[0]!.spinAngle).toBeCloseTo(2.5);
});
it('U05: edge flip rejects without changing Facing or cooldown', () => {
  const { match, hider, seeker } = fixture();
  const saved = match.checkpoint();
  saved.hiders[0]!.x = 0.0465;
  const edge = Match.restore(saved, () => 0.5);
  expect(() => edge.flip(hider.playerId, 5000)).toThrow('OUT_OF_BOUNDS');
  expect(edge.checkpoint().hiders[0]!.facing).toBe(hider.facing);
  expect(edge.checkpoint().hiders[0]!.flipUntil ?? null).toBeNull();
  expect(() => edge.flip(seeker, 5000)).toThrow('FORBIDDEN');
});

it('U07: rewound guesses retain pre-flip Facing and interpolate spin across zero', () => {
  const { match, hider, seeker } = fixture();
  match.advanceTo(93000);
  match.viewPicture(seeker, hider.slot, 93000);
  const saved = match.checkpoint();
  saved.hiders[0]!.spinAngle = 358;
  const search = Match.restore(saved, () => 0.5);
  search.updateHider(
    hider.playerId,
    { seq: 1, move: [0, 0], turn: 90, strokes: [] },
    94000,
  );
  search.advanceTo(94050);
  search.flip(hider.playerId, 94050);
  const recovered = Match.restore(search.checkpoint(), () => 0.5);
  expect(recovered.checkpoint().hiders[0]!.facing).not.toBe(hider.facing);
  expect(recovered.checkpoint().hiders[0]!.spinAngle).toBeCloseTo(2.5);
  const p = presets[0]!,
    scale = bodyScale(p.width, p.height),
    a = (0.25 * Math.PI) / 180;
  const dx = (47 - HIP.x) * scale,
    dy = (139 - HIP.y) * scale;
  expect(
    recovered.guess(
      seeker,
      {
        slot: hider.slot,
        x: hider.x + (dx * Math.cos(a) - dy * Math.sin(a)) / p.width,
        y: hider.y + (dx * Math.sin(a) + dy * Math.cos(a)) / p.height,
      },
      { tapAt: 94025, sceneAt: 94025 },
      94050,
    ).outcome,
  ).toBe('find');
});

it('U07: rewind holds a rotation stopped at the picture edge', () => {
  const { match, hider } = fixture();
  const saved = match.checkpoint();
  const body = saved.hiders[0]!;
  body.y = rotatedBounds(body.pose, body.facing, 960, 600, 0).minY + 0.001;
  const edge = Match.restore(saved, () => 0.5);
  edge.updateHider(
    hider.playerId,
    { seq: 1, move: [0, 0], turn: 360, strokes: [] },
    5000,
  );
  edge.advanceTo(5050);
  const end = edge.checkpoint(),
    angle = end.hiders[0]!.spinAngle;
  expect(angle).toBeLessThan(18);
  const sample = sampleMotion(end.motion, end.hiders, 5049)[0]!;
  expect(sample.spinAngle).toBeCloseTo(angle, 8);
  expect(() => Match.restore(end, () => 0.5)).not.toThrow();
});

it.each([499, 500, 501])(
  'U05: Search flip at %i ms preserves the exact acceptance boundary',
  (offset) => {
    const { match, hider } = fixture();
    match.advanceTo(93000);
    match.flip(hider.playerId, 94000);
    if (offset < 500)
      expect(() => match.flip(hider.playerId, 94000 + offset)).toThrow(
        'COOLDOWN',
      );
    else {
      match.flip(hider.playerId, 94000 + offset);
      expect(match.checkpoint().hiders[0]!.flipUntil).toBe(94500 + offset);
    }
  },
);
it('I03/U04: painted wrists survive spin, flip and checkpoint replay', () => {
  const { match, hider } = fixture();
  match.changePose(hider.playerId, 'standing', 0, 4500);
  const strokes = [
    {
      strokeId: 'left',
      begin: true,
      end: true,
      color: '#FF0000',
      opacity: 1,
      size: 0.3,
      points: [paintPoint(94, 137)],
    },
    {
      strokeId: 'right',
      begin: true,
      end: true,
      color: '#0000FF',
      opacity: 1,
      size: 0.3,
      points: [paintPoint(162, 137)],
    },
  ];
  match.updateHider(
    hider.playerId,
    { seq: 1, poseRevision: 1, move: [0, 0], turn: 90, strokes },
    5000,
  );
  match.flip(hider.playerId, 5100);
  const body = match.checkpoint().hiders[0]!,
    restored = Match.restore(match.checkpoint(), () => 0.5).checkpoint()
      .hiders[0]!;
  expect(restored.spinAngle).toBeCloseTo(9);
  expect(restored.facing).not.toBe(hider.facing);
  const live = new PaintTexture(),
    replay = new PaintTexture();
  live.append(body.strokes);
  replay.append(restored.strokes);
  expect(posePixels(replay, 'standing')).toEqual(posePixels(live, 'standing'));
  const pixels = posePixels(replay, 'standing');
  expect([
    ...pixels.slice((274 * 512 + 188) * 4, (274 * 512 + 188) * 4 + 4),
  ]).toEqual([255, 0, 0, 255]);
  expect([
    ...pixels.slice((274 * 512 + 324) * 4, (274 * 512 + 324) * 4 + 4),
  ]).toEqual([0, 0, 255, 255]);
  match.setConnected(hider.playerId, false, 5150);
  const angle = match.checkpoint().hiders[0]!.spinAngle;
  match.advanceTo(5300);
  expect(match.checkpoint().hiders[0]!.spinAngle).toBe(angle);
});

it('U05/U07: moving and spinning together keep the intermediate outline inside the picture', () => {
  const { match, hider } = fixture(),
    saved = match.checkpoint(),
    body = saved.hiders[0]!;
  body.spinAngle = 350;
  body.x =
    Math.max(
      ...Array.from(
        { length: 181 },
        (_, i) =>
          rotatedBounds(body.pose, body.facing, 960, 600, 350 + i / 10).minX,
      ),
    ) + 1e-8;
  const edge = Match.restore(saved, () => 0.5);
  edge.updateHider(
    hider.playerId,
    { seq: 1, move: [-1, 0], turn: 360, strokes: [] },
    5000,
  );
  edge.advanceTo(5050);
  const end = edge.checkpoint();
  for (let at = 5000; at <= 5050; at++) {
    const h = sampleMotion(end.motion, end.hiders, at)[0]!,
      b = rotatedBounds(h.pose, h.facing, 960, 600, h.spinAngle);
    expect(h.x + 1e-10).toBeGreaterThanOrEqual(b.minX);
  }
});

it('U05: simultaneous spin and movement sweep all five outlines without crossing an edge', () => {
  for (const pose of [
    'standing',
    'crouching',
    'lying',
    'arms-raised',
    'sitting',
  ] as const)
    for (let start = 0; start < 360; start += 10) {
      const { match, hider } = fixture(),
        saved = match.checkpoint(),
        body = saved.hiders[0]!;
      body.pose = pose;
      body.spinAngle = start;
      body.x =
        Math.max(
          ...Array.from(
            { length: 181 },
            (_, i) =>
              rotatedBounds(pose, body.facing, 960, 600, start + i / 10).minX,
          ),
        ) + 1e-8;
      const edge = Match.restore(saved, () => 0.5);
      edge.updateHider(
        hider.playerId,
        { seq: 1, move: [-1, 0], turn: 360, strokes: [] },
        5000,
      );
      edge.advanceTo(5050);
      const end = edge.checkpoint();
      for (let at = 5000; at <= 5050; at++) {
        const h = sampleMotion(end.motion, end.hiders, at)[0]!,
          b = rotatedBounds(h.pose, h.facing, 960, 600, h.spinAngle);
        expect(h.x + 1e-9).toBeGreaterThanOrEqual(b.minX);
      }
    }
});
