# 04: Catch a Hider with The Fold

**What to build:** On a live confirmed find, fold the caught player into a tiny painted square. Show a compact bite to eligible Seekers. Keep every remaining player in control.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [Death sequence — The Canvas Feeds](../../../docs/game/the-painting-is-hungry.md#death-sequence--the-canvas-feeds) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/06-guesses-seeker-victory.md` and `docs/implementation/08-camouflage-while-moving.md` for hit feedback and paint replay.
- `apps/worker/src/room/room-object.ts` for previouslyVisible and hider.caught before publication. Read `packages/match/src/selection-match.ts` for caughtIds and removed bodies, then `apps/web/src/client/game-client.ts` for catchFeedback, guess.result and snapshot resets.
- `apps/web/src/gameplay/gameplay-scene.ts` for paintedBody(), paintCache, the 300 ms marker and clearPictures(). Check `apps/web/src/main.ts` and `apps/web/src/ui/gameplay-panel.ts` for hidden canvas, caught and complete states.

## Edit

1. `apps/web/src/client/game-client.ts` — expose the typed playerId from the already received hider.caught in catchFeedback. Scope by Match and deduplicate by revision and player. Never trigger from a guess submission, reply alone or initial caughtIds. Drop stale feedback on connection changes.
2. `apps/web/src/gameplay/gameplay-scene.ts` — use the existing authorized body before removal for a temporary self-only cutout. Respect Pose, facing, spin and paint. Keep live textures untouched. Replace the matching-slot Seeker marker with a brief outline and bite that cannot intercept guesses. Do not delay clearPictures().
3. `apps/web/src/gameplay/capture.ts` (new) — animate a disposable cutout for about 1.8 s. Recognize at 0 ms, crease at 150 and 450 ms, swallow the square at 850 ms, seal at 1400 ms and dispose at 1800 ms. Use paper for blank bodies, ordinary caught feedback if unavailable and generic art on completion. Never retain private pixels across loss of permission.
4. `apps/web/src/ui/gameplay-panel.ts` and `apps/web/src/gameplay.css` — host the close-up outside the hidden play surface. Keep results immediately usable. For teammates, use only a centered flinch on an authorized new find. Suppress replays and cancel on exit. Coordinate with the sound control in `apps/web/src/ui/entry-view.ts` and `apps/web/src/gameplay/sound-cues.ts`. If 01 is absent, provide the same local volume, motion and gore settings here and reuse them when branches meet. Pair creases with cracks, then a swallow. Reduced gore uses paper rustles, reduced motion a static outline.

## Test and accept

- [ ] `apps/web/src/client/game-client.test.ts` — test live event then removal, duplicate reply, rejected guess, wrong Match, reconnect with caughtIds, and direct transition to complete.
- [ ] `apps/web/src/gameplay/capture.test.ts` (new) — verify timed folds, unpainted and missing textures, reduced modes, disposal and interrupted playback.
- [ ] `tests/e2e/guesses.spec.ts` — exercise both layouts, overlapping targets, two quick finds and last-find controls. Inspect recipient frames with `apps/worker/test/guesses.test.ts`. No added fields on the wire or coordinates for unauthorized viewers.
- [ ] Follow the [shared verification plan](../../../docs/game/the-painting-is-hungry.md#shared-verification). Record the fixture, evidence and any gaps for H04.
