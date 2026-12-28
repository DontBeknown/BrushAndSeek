# 08: Open The Bloom

**What to build:** Let a paper copy flower open around a single blinking eye.

**Blocked by:** [04 Catch a Hider with The Fold](04-the-fold.md).

**Status:** ready-for-agent

**Scope:** Later variation · Browser presentation only. Paths start at the repository root.

## Read first

- [Death sequence — The Canvas Feeds](../../../docs/game/the-painting-is-hungry.md#death-sequence--the-canvas-feeds) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/08-camouflage-while-moving.md` for paint ownership. Check `apps/web/src/gameplay/gameplay-scene.ts` for posePixels and cache disposal. Read `apps/web/src/ui/gameplay-panel.ts` for the close-up lifetime.
- Follow 04 in `apps/web/src/gameplay/capture.ts` and its tests for the confirmed event, disposable cutout, reduced modes and cleanup. Use the existing audio lifecycle in `apps/web/src/gameplay/sound-cues.ts`.

## Edit

1. `apps/web/src/gameplay/capture.ts` — Anchor the pulsing stain to the chest in every Pose. In IV push pleats between the hands. In V let the cutout remove one petal before more unfold. Blink the pencil eye once as pigment rains down, then close the petals. Follow the [death variations](../../../docs/game/the-painting-is-hungry.md#death-variations) and [late catch timing](../../../docs/game/the-painting-is-hungry.md#late-catch-timing). Offer this variation only for the caught Hider in Acts IV–V. Preserve H04’s act and choice across renders and result handoff. Reuse any selection logic already present. Keep the compact Seeker feedback unchanged.
2. `apps/web/src/gameplay/sound-cues.ts` — Build from uneven pulses to overlapping paper pops. Give the blink a pencil tick and let the petals settle. Route through horror gain. Use original effects, placing any bundled recordings in `apps/web/public/audio/`.
3. Keep the panel’s cancellation and result handoff. Use the paper alternative for reduced gore and static feedback for reduced motion. Clear transient visuals and audio together on disconnect, new Match or loss of permission.

## Test and accept

- [ ] `apps/web/src/gameplay/capture.test.ts` — force this choice deterministically. Check chest alignment for crouched and mirrored poses, one blink and disposal when interrupted mid-blink.
- [ ] `apps/web/src/gameplay/sound-cues.test.ts` — verify silence for this variation in I–III, synchronization, mute, reduced settings, early cancellation and no playback on duplicate feedback.
- [ ] `tests/e2e/guesses.spec.ts` — Catch a seated Hider, then leave during the blink. Verify no eye persists in Lobby or on rematch and a reduced-gore player sees only the intact packet. Use separate contexts and a controlled fixture. Verify no new data reaches other players.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H08.
