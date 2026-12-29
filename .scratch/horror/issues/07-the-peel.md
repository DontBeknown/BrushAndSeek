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

1. `apps/web/src/gameplay/capture.ts` — Start from the authorized Pose. Show the shoulder repair and a two-handed tug. In IV change the direction of the pull. In V let the repair hold, separate the painted layer, then catch the blank figure as it stands. Use white pigment and graphite on blank paper. Follow the [death variations](../../../docs/game/the-painting-is-hungry.md#death-variations) and [late catch timing](../../../docs/game/the-painting-is-hungry.md#late-catch-timing). Offer this variation only for the caught Hider in Acts IV–V. Preserve H04’s act and choice across renders and result handoff. Reuse any selection logic already present. Keep the compact Seeker feedback unchanged.
2. `apps/web/src/gameplay/sound-cues.ts` — Time sticky peeling, tension, a sharp separation and wet drops to each act’s movements. End IV on an exhale and V in silence. Route through horror gain. Use original effects, placing any bundled recordings in `apps/web/public/audio/`.
3. Keep the panel’s cancellation and result handoff. Use the paper alternative for reduced gore and static feedback for reduced motion. Clear transient visuals and audio together on disconnect, new Match or loss of permission.

## Test and accept

- [ ] Compare The Fold and The Peel with the same painted Hider, first muted and then audio alone. In IV verify the sideways separation at 2.35–3.10 s and settling by 3.80 s. In V let the repair hold, then take the supporting hand during 3.55–4.80 s. Verify no sticky threads, pigment or private pixels persist on loss of permission.
- [ ] `apps/web/src/gameplay/capture.test.ts` — force this choice deterministically. Check both Peel timelines at each transition ±1 ms, the repair and attempted recovery in V, flipped and rotated painted silhouettes, blank paper, absent cutout and unchanged source pixels.
- [ ] `apps/web/src/gameplay/sound-cues.test.ts` — verify silence for this variation in I–III, synchronization, mute, reduced settings, early cancellation and no playback on duplicate feedback.
- [ ] `tests/e2e/guesses.spec.ts` — Stage both first-playtest deaths with controlled variation selection. Verify a recognizable stroke before separation, no leaked overlay after a switch, and no second pull on the final find. Use separate contexts and a controlled fixture. Verify no new data reaches other players.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H07.
