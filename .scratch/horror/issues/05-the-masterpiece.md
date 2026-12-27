# 05: Reveal the creature on Seeker victory

**What to build:** Let the last bite become The Masterpiece. Show ALL HIDERS FOUND and “Thank you for feeding me.” while the four frames become a face and its pupil closes.

**Blocked by:** [04 Catch a Hider with The Fold](04-the-fold.md).

**Status:** ready-for-agent

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [Endings](../../../docs/game/the-painting-is-hungry.md#endings) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/05-timed-finish-rematch.md` and `docs/implementation/06-guesses-seeker-victory.md` for direct completion.
- `apps/web/src/main.ts` for sheet visibility. Read `apps/web/src/gameplay/gameplay-scene.ts` for clearPictures() and `apps/web/src/ui/gameplay-panel.ts` for result-emblem, winner and Host actions.

## Edit

1. `apps/web/src/ui/gameplay-panel.ts` — enter only on an authorized complete view with winner seekers. Show the result immediately. Continue the live final capture on the result sheet using generic art. On reload show the finished illustration without replay. Check current Match identity before any delayed callback.
2. `apps/web/src/results.css` — compose four original illustrated frames into a face with a closing pupil. Use a decorative pointer or tap echo where available and a centered pupil otherwise. Preserve keyboard focus, result heading, Host controls and narrow layouts. Replace body imagery with wood and use a still eye in reduced modes.
3. `apps/web/src/gameplay/capture.ts` and `apps/web/src/gameplay/sound-cues.ts` — hand off the closing beat once, stop leftover hunt audio and let the final exhale finish. Cancel on rematch, return or recovery. Never reacquire backgrounds or carry painted textures into complete.

## Test and accept

- [ ] `tests/e2e/ui-results.spec.ts` — compare both winners at existing widths with mouse, touch, reduced modes and missing art. Only the Seeker win gets the creature.
- [ ] `tests/e2e/guesses.spec.ts` — verify last find during Search and eligible settlement, immediate complete without Reveal, one ending despite duplicate feedback, reconnect without replay, instant rematch and return to Lobby.
- [ ] `apps/web/src/gameplay/capture.test.ts` — interrupt the handoff and verify no late audio, stale picture or delayed action.
- [ ] Follow the [shared verification plan](../../../docs/game/the-painting-is-hungry.md#shared-verification). Record the fixture, evidence and any gaps for H05.
