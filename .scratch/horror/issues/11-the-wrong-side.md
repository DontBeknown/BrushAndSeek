# 11: Turn the paper inside out

**What to build:** Deliver the strongest body-horror variation for intensity review. Keep it out of the first playtest.

**Blocked by:** [04 Catch a Hider with The Fold](04-the-fold.md).

**Status:** ready-for-agent

**Scope:** Later variation · Browser presentation only. Paths start at the repository root.

## Read first

- [Death sequence — The Canvas Feeds](../../../docs/game/the-painting-is-hungry.md#death-sequence--the-canvas-feeds) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/08-camouflage-while-moving.md` for paint ownership. Check `apps/web/src/gameplay/gameplay-scene.ts` for posePixels and cache disposal. Read `apps/web/src/ui/gameplay-panel.ts` for the close-up lifetime.
- Follow 04 in `apps/web/src/gameplay/capture.ts` and its tests for the confirmed event, disposable cutout, reduced modes and cleanup. Use the existing audio lifecycle in `apps/web/src/gameplay/sound-cues.ts`.

## Edit

1. `apps/web/src/gameplay/capture.ts` — Let the shadow catch the feet, briefly release one and pin it again. Turn the cutout through the page as the hands slip separately. Drain pigment from the reversed impression. Check reduced gore before preparing any graphic frame and fall back immediately if preferences change. Follow the [death variations](../../../docs/game/the-painting-is-hungry.md#death-variations) and [late catch timing](../../../docs/game/the-painting-is-hungry.md#late-catch-timing). Offer this variation only for the caught Hider in Act V. Preserve H04’s act and choice across renders and result handoff. Reuse any selection logic already present. Keep the compact Seeker feedback unchanged.
2. `apps/web/src/gameplay/sound-cues.ts` — Stretch a reversed rustle into a muffled wet snap. End in silence. Cancel graphic sound tails as soon as reduced gore is enabled. Route through horror gain. Use original effects, placing any bundled recordings in `apps/web/public/audio/`.
3. Keep the panel’s cancellation and result handoff. Use the paper alternative for reduced gore and static feedback for reduced motion. Clear transient visuals and audio together on disconnect, new Match or loss of permission.

## Test and accept

- [ ] `apps/web/src/gameplay/capture.test.ts` — force this choice deterministically. Reject this choice in IV, including a delayed IV event arriving in V. In V check the brief release, inversion, preference changes mid-pull, muted start, static mode, missing art and disposal on the final find.
- [ ] `apps/web/src/gameplay/sound-cues.test.ts` — verify silence for this variation in I–IV, synchronization, mute, reduced settings, early cancellation and no playback on duplicate feedback.
- [ ] `tests/e2e/guesses.spec.ts` — Review intensity on desktop and touch before wider rollout. On the last catch verify no graphic image or sound in reduced gore, including the result handoff. Reconnect to confirm the sequence stays finished. Use separate contexts and a controlled fixture. Verify no new data reaches other players.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H11.
