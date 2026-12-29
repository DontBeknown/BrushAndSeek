# 05: Reveal the creature on Seeker victory

**What to build:** Let the last find become The Masterpiece. Show ALL HIDERS FOUND and “Thank you for feeding me.” while the four frames become a face and its pupil closes.

**Blocked by:** [04 Catch a Hider with The Fold](04-the-fold.md).

**Status:** ready-for-agent

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [Endings](../../../docs/game/the-painting-is-hungry.md#endings) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/05-timed-finish-rematch.md` and `docs/implementation/06-guesses-seeker-victory.md` for direct completion.
- `apps/web/src/main.ts` for sheet visibility. Read `apps/web/src/gameplay/gameplay-scene.ts` for clearPictures() and `apps/web/src/ui/gameplay-panel.ts` for result-emblem, winner and Host actions.

## Edit

1. `apps/web/src/ui/gameplay-panel.ts` — enter only on an authorized complete view with winner seekers. Show the result immediately. Only the caught Hider may finish the live final capture on the result sheet. Keep its original act, variation and elapsed time. Replace all private art and derived colors with generic paper and pigment. Never shake the result controls. On reload show the finished illustration without replay. Check current Match identity before any delayed callback.
2. `apps/web/src/results.css` — arrange four illustrated pictures to suggest a child’s penciled face with a closing pupil. Use a decorative pointer or tap echo where available and a centered pupil otherwise. Preserve keyboard focus, result heading, Host controls and narrow layouts. Use a still pencil eye in reduced modes. Never introduce body horror in the ending itself.
3. `apps/web/src/gameplay/capture.ts` and `apps/web/src/gameplay/sound-cues.ts` — hand off the closing beat once, stop leftover hunt audio and let the Act IV exhale finish or hold silence for Act V. Cancel on rematch, return or recovery. Never reacquire backgrounds or carry painted textures into complete.

## Test and accept

- [ ] On a single-Hider win, keep the generic find doodle on the result sheet only. Test early wins and a last find during settlement. Keep the original catch act and elapsed time, discard private pixels and let the Host use controls immediately.
- [ ] `tests/e2e/ui-results.spec.ts` — compare both winners at existing widths with mouse, touch, reduced modes and missing art. Only the Seeker win gets the creature.
- [ ] `tests/e2e/guesses.spec.ts` — verify last find during Search and eligible settlement, immediate complete without Reveal, one ending despite duplicate feedback, reconnect without replay, instant rematch and return to Lobby.
- [ ] `apps/web/src/gameplay/capture.test.ts` — interrupt the handoff and verify no late audio, stale picture or delayed action.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H05.
