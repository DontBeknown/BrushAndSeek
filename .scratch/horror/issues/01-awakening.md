# 01: Hear the painting wake

**What to build:** Start Search in a warm Gallery. At halfway, let the paper crack and the creature inhale after the first Sound Cue. Give players control before any horror plays.

**Blocked by:** None (can start immediately).

**Status:** Implemented locally. See the [H01 run record](../../../docs/implementation/h01-awakening.md) for device checks still pending.

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [The Search in five acts](../../../docs/game/the-painting-is-hungry.md#the-search-in-five-acts) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/12-directional-sound-cues.md` for live-only playback. Use the current configurable durations in `docs/game/game-design.md`.
- `apps/web/src/client/game-client.ts` for serverNow(), searchStartedAt, room.timers.searchMs, deadlineAt and onSoundCue().
- `apps/web/src/ui/gameplay-panel.ts` for the client subscription, 250 ms render interval and CueAudio ownership. Check `apps/web/src/gameplay/gameplay-scene.ts` for existing panning and cancellation.

## Edit

1. `apps/web/src/gameplay/horror-timing.ts` (new) — derive the current act from the authorized Search clock in milliseconds. Use remaining time ≤ duration / 2 for the first transition. Return inactive outside a connected playable Search, for unready Seekers and caught Hiders. Never count down locally.
2. `apps/web/src/ui/entry-view.ts` and `apps/web/src/ui/gameplay-panel.ts` — add labeled horror volume, reduced motion and reduced gore controls beside the existing sound control. Wire keyboard and touch, respect system motion preference and keep settings through rematches. Render a decorative frame from the current act. Treat a first snapshot as current state, never a backlog of effects.
3. `apps/web/src/gameplay.css` and `apps/web/src/style.css` — keep the Sketchbook layout, draw cracks and bleeding timer ink outside the picture, use static alternatives and preserve focus and contrast.
4. `apps/web/src/gameplay/sound-cues.ts` — reuse the button-unlocked context. Give original ambience, wood creak and breaths a separate gain and stop path. Duck at both scheduled cue windows even if no cue arrives. Leave cuePan, eligibility and the bundled cue untouched. Cancel on mute, loss of connection or Match exit. Optional recordings belong in `apps/web/public/audio/`.

## Test and accept

- [ ] Revised [Sketchbook direction](../../../docs/game/the-painting-is-hungry.md#between-glances) — blend the sun into the clouds and a dried brush stroke into the margin. Avoid separate cards. Test one unannounced sideways glance in the margin, independent of Hider activity. Omit it when space is tight or motion is reduced.

- [x] `apps/web/src/gameplay/horror-timing.test.ts` (new) — drive 30, 120 and 180 s clocks across halfway ±1 ms, including exact equality, missing clock and late join.
- [x] `apps/web/src/gameplay/sound-cues.test.ts` — verify disabled audio, unlock failure, independent zero horror gain, unchanged cue pan and no duplicate inhale on repeated renders.
- [x] `tests/e2e/horror.spec.ts` (new) — use `tests/e2e/helpers/playtest.ts` for separate players. Check quiet Hiding, cracks at halfway, keyboard access, muted and reduced modes, reconnect and rematch reset. Compare empty and occupied pictures.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H01.
