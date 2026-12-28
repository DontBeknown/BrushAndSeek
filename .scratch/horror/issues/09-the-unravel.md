# 09: Unravel the silhouette

**What to build:** Pull colored paper fibers out of the cutout until the frame reels in the last thread.

**Blocked by:** [04 Catch a Hider with The Fold](04-the-fold.md).

**Status:** ready-for-agent

**Scope:** Later variation · Browser presentation only. Paths start at the repository root.

## Read first

- [Death sequence — The Canvas Feeds](../../../docs/game/the-painting-is-hungry.md#death-sequence--the-canvas-feeds) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/08-camouflage-while-moving.md` for paint ownership. Check `apps/web/src/gameplay/gameplay-scene.ts` for posePixels and cache disposal. Read `apps/web/src/ui/gameplay-panel.ts` for the close-up lifetime.
- Follow 04 in `apps/web/src/gameplay/capture.ts` and its tests for the confirmed event, disposable cutout, reduced modes and cleanup. Use the existing audio lifecycle in `apps/web/src/gameplay/sound-cues.ts`.

## Edit

1. `apps/web/src/gameplay/capture.ts` — Trip the cutout with a loose thread and wind it around the arms that grip it. In V let the thread go slack long enough for a crawl before the final spin. Recoil the last strand into the seam. Clip the strands to the private scene and bound their count on small screens. Follow the [death variations](../../../docs/game/the-painting-is-hungry.md#death-variations) and [late catch timing](../../../docs/game/the-painting-is-hungry.md#late-catch-timing). Offer this variation only for the caught Hider in Acts IV–V. Preserve H04’s act and choice across renders and result handoff. Reuse any selection logic already present. Keep the compact Seeker feedback unchanged.
2. `apps/web/src/gameplay/sound-cues.ts` — Follow the uneven tugs with faster winding. Let the last fiber pluck once and stop the tail at restoration. Route through horror gain. Use original effects, placing any bundled recordings in `apps/web/public/audio/`.
3. Keep the panel’s cancellation and result handoff. Use the paper alternative for reduced gore and static feedback for reduced motion. Clear transient visuals and audio together on disconnect, new Match or loss of permission.

## Test and accept

- [ ] `apps/web/src/gameplay/capture.test.ts` — force this choice deterministically. Check lying, upright and spun bodies near each edge. Verify no strand survives the final frame or cancellation.
- [ ] `apps/web/src/gameplay/sound-cues.test.ts` — verify silence for this variation in I–III, synchronization, mute, reduced settings, early cancellation and no playback on duplicate feedback.
- [ ] `tests/e2e/guesses.spec.ts` — Resize a portrait viewport during retraction and finish the Match mid-effect. Verify no strands or sustained sounds remain on results or rematch. Use separate contexts and a controlled fixture. Verify no new data reaches other players.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H09.
