import { expect, it } from 'vitest';
import { Match } from './selection-match';
import { players, presets } from './selection-fixtures';
function fixture(searchMs = 120000) {
  const match = Match.start('cues', players, 2, 4, 1000, presets, () => 0.5, {
    hidingMs: 90000,
    searchMs,
  });
  const seekers = match
    .checkpoint()
    .players.filter((p) => p.role === 'seeker')
    .map((p) => p.playerId);
  match.appoint(seekers[0]!, seekers[0]!, seekers[0]!, 2000);
  presets.forEach((p, i) => match.setPreset(seekers[0]!, i + 1, p.id, 2500));
  match.confirm(seekers[0]!, 3000);
  seekers.forEach((s) => match.ready(s, 4000));
  const saved = match.checkpoint();
  saved.hiders.forEach((h, i) => {
    h.slot = (i % 2) + 1;
    h.x = i < 2 ? 0.4 : 0.7;
    h.y = 0.5;
  });
  const restored = Match.restore(saved, () => 0.5);
  restored.advanceTo(93000);
  restored.viewPicture(seekers[0]!, 1, 93000);
  restored.viewPicture(seekers[1]!, 2, 93000);
  return { match: restored, seekers, hider: saved.hiders[0]! };
}
it.each([
  [120000, 60000],
  [120000, 90000],
  [30000, 15000],
  [30000, 22500],
])(
  '12: Search lasting %i ms samples ready Seekers once at +%i',
  (duration, offset) => {
    const { match, seekers } = fixture(duration),
      at = 93000 + offset;
    match.advanceTo(at - 1);
    expect(match.takeSoundCues().filter((c) => c.at === at)).toEqual([]);
    match.advanceTo(at);
    const cues = match.takeSoundCues();
    expect(cues.filter((c) => c.at === at)).toEqual(
      seekers.map((playerId, i) => ({
        playerId,
        matchId: 'cues',
        at,
        slot: i + 1,
        sources: [{ x: 0.4 }, { x: 0.7 }],
      })),
    );
    match.advanceTo(at + 1);
    expect(match.takeSoundCues()).toEqual([]);
    const restored = Match.restore(match.checkpoint(), () => 0.5);
    restored.advanceTo(at + 1);
    expect(restored.takeSoundCues()).toEqual([]);
  },
);
it.each([60000, 90000])(
  '12: arrival offsets -1/0/+1 resolve before cue +%i and before a view change',
  (offset) => {
    for (const delta of [-1, 0, 1]) {
      const { match, seekers, hider } = fixture(),
        at = 93000 + offset;
      match.switchPicture(hider.playerId, 2, at - 2000 + delta);
      match.setConnected(hider.playerId, false, at - 1000);
      match.viewPicture(seekers[0]!, 2, at);
      const cues = match.takeSoundCues().filter((c) => c.at === at);
      expect(cues.find((c) => c.playerId === seekers[0])!.sources).toHaveLength(
        delta <= 0 ? 1 : 2,
      );
      expect(cues.find((c) => c.playerId === seekers[1])!.sources).toHaveLength(
        delta <= 0 ? 3 : 2,
      );
    }
  },
);
it('12: caught targets and unready Seekers are excluded, late readiness never replays', () => {
  const { match, seekers, hider } = fixture();
  match.guess(
    seekers[0]!,
    { slot: 1, x: hider.x, y: hider.y },
    { tapAt: 94000, sceneAt: 94000 },
    94000,
  );
  match.resetReadiness(seekers[1]!, 95000);
  match.advanceTo(153000);
  expect(match.takeSoundCues()).toMatchObject([
    { playerId: seekers[0], sources: [{ x: 0.7 }] },
  ]);
  match.ready(seekers[1]!, 153001);
  expect(match.takeSoundCues()).toEqual([]);
});
