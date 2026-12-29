# 04: Catch a Hider with The Fold

**What to build:** On a live confirmed find, fold a paper copy according to the Search act. Show a compact paper pinch to eligible Seekers. Keep every remaining player in control.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [Death sequence — The Canvas Feeds](../../../docs/game/the-painting-is-hungry.md#death-sequence--the-canvas-feeds) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/06-guesses-seeker-victory.md` and `docs/implementation/08-camouflage-while-moving.md` for hit feedback and paint replay.
- `apps/worker/src/room/room-object.ts` for previouslyVisible and hider.caught before publication. Read `packages/match/src/selection-match.ts` for caughtIds and removed bodies, then `apps/web/src/client/game-client.ts` for catchFeedback, guess.result and snapshot resets.
- `apps/web/src/gameplay/gameplay-scene.ts` for paintedBody(), paintCache, the 300 ms marker and clearPictures(). Check `apps/web/src/main.ts` and `apps/web/src/ui/gameplay-panel.ts` for hidden canvas, caught and complete states.

## Edit

1. `apps/web/src/client/game-client.ts` — expose the typed playerId and serverAt from the already received hider.caught in catchFeedback. Scope by Match and deduplicate by revision and player. Never trigger from a guess submission, reply alone or initial caughtIds. Drop stale feedback on connection changes.
2. `apps/web/src/gameplay/gameplay-scene.ts` — use the existing authorized body before removal for a temporary self-only cutout. Respect Pose, facing, spin and paint. Keep live textures untouched. Replace the matching-slot Seeker marker with a brief outline and paper pinch that cannot intercept guesses. Do not delay clearPictures().
3. `apps/web/src/gameplay/capture.ts` (new) — animate a disposable, faceless paper copy. Select the act once using the authorized event time and Search clock. Follow the [five catch treatments](../../../docs/game/the-painting-is-hungry.md#what-the-caught-hider-experiences). In I–III wrap the intact figure in about 1.8 s. Follow the [death variations](../../../docs/game/the-painting-is-hungry.md#death-variations) and [late catch timing](../../../docs/game/the-painting-is-hungry.md#late-catch-timing). In IV let the opposite flap trap the bracing arm. In V let the cutout reopen the page, then fold it across the supporting arm and slam it flat. Squeeze out the Hider’s own colors or milky white for a blank figure. Contain the impact hold, jolt, recoil and spill in the private scene. Fall back to ordinary caught feedback if the copy is unavailable and generic art on completion. Discard private pixels and derived colors on loss of permission.
4. `apps/web/src/ui/gameplay-panel.ts` and `apps/web/src/gameplay.css` — host the close-up outside the hidden play surface. Keep results immediately usable. For teammates, use only a centered flinch on an authorized new find. Suppress replays and cancel on exit. Coordinate with the sound control in `apps/web/src/ui/entry-view.ts` and `apps/web/src/gameplay/sound-cues.ts`. If 01 is absent, provide the same local volume, motion and gore settings here and reuse them when branches meet. Use dry page sounds in I–III. Use progressively heavier folds and wet compression in IV–V. End V in silence. Reduced gore uses an intact packet and paper rustles. Reduced motion uses a static outline. Neither mode shakes the view.

## Test and accept

- [ ] Verify the intact packet pops away in I, slips beneath the page in II and crumples only after closing in III. Lock the act at confirmation using the configured Search duration. Eligible settlement finds use V. Never ask for escape input or infer a catch from expiry.
- [ ] Check one brief Seeker pinch and satisfied breath per live find. Use a generic margin reaction if the find is disclosed without a position. Other Hiders get at most a centered rustle and flinch on an authorized disclosure. A doodle carries no identity, location or paint. Reserve the solo mark for results.
- [ ] `apps/web/src/client/game-client.test.ts` — test live event then removal, duplicate reply, rejected guess, wrong Match, reconnect with caughtIds, and direct transition to complete.
- [ ] `apps/web/src/gameplay/capture.test.ts` (new) — test exact act boundaries ±1 ms, late delivery across an act change, settlement, early last finds, the early packet and both acts’ distinct Fold sequences and durations, material follow-through, camera isolation, unpainted and missing textures, reduced modes, disposal and interrupted playback.
- [ ] `tests/e2e/guesses.spec.ts` — exercise both layouts, overlapping targets, two quick finds and last-find controls. Inspect recipient frames with `apps/worker/test/guesses.test.ts`. No added fields on the wire or coordinates for unauthorized viewers.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H04.
