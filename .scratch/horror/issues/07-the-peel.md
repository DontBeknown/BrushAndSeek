# 07: Peel away the camouflage

**What to build:** Give The Peel equal billing with The Fold in the first playtest. Let recognizable brush strokes stretch away to expose the white paper backing.

**Blocked by:** [04 Catch a Hider with The Fold](04-the-fold.md).

**Status:** ready-for-agent

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [Death sequence — The Canvas Feeds](../../../docs/game/the-painting-is-hungry.md#death-sequence--the-canvas-feeds) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/08-camouflage-while-moving.md` for paint ownership. Check `apps/web/src/gameplay/gameplay-scene.ts` for posePixels and cache disposal. Read `apps/web/src/ui/gameplay-panel.ts` for the close-up lifetime.
- Follow 04 in `apps/web/src/gameplay/capture.ts` and its tests for the confirmed event, disposable cutout, reduced modes and cleanup. Use the existing audio lifecycle in `apps/web/src/gameplay/sound-cues.ts`.

## Edit

1. `apps/web/src/gameplay/capture.ts` — At 150 ms separate a masked copy of the painted surface from the pale underlayer. At 450 ms stretch taut paper fibers between the curling strips. At 850 ms pull the cutout through a vertical tear. At 1400 ms seal it with one last hand impression. Preserve Pose orientation and use white paper on an unpainted body. Use the existing 1.8 s lifetime. Offer this variation only for the caught Hider in Acts IV–V. Preserve H04’s act and choice across renders and result handoff. Reuse any selection logic already present. Keep the compact Seeker feedback unchanged.
2. `apps/web/src/gameplay/sound-cues.ts` — Use lifting paper, taut fibers, a muffled breath and one sharp rip. Trim each to its beat. Route through horror gain. Use original effects, placing any bundled recordings in `apps/web/public/audio/`.
3. Keep the panel’s cancellation and result handoff. Use the paper alternative for reduced gore and static feedback for reduced motion. Clear transient visuals and audio together on disconnect, new Match or loss of permission.

## Test and accept

- [ ] `apps/web/src/gameplay/capture.test.ts` — force this choice deterministically. Check all five boundaries ±1 ms, flipped and rotated painted silhouettes, blank paper, absent cutout and unchanged source pixels.
- [ ] `apps/web/src/gameplay/sound-cues.test.ts` — verify silence for this variation in I–III, synchronization, mute, reduced settings, early cancellation and no playback on duplicate feedback.
- [ ] `tests/e2e/guesses.spec.ts` — Stage both first-playtest deaths with controlled variation selection. Verify a recognizable stroke before separation, no leaked overlay after a switch, and no second pull on the final find. Use separate contexts and a controlled fixture. Verify no new data reaches other players.
- [ ] Follow the [shared verification plan](../../../docs/game/the-painting-is-hungry.md#shared-verification). Record the fixture, evidence and any gaps for H07.
