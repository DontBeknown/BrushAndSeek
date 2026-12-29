# 06: Become the picture on Hider victory

**What to build:** During the ten-second Reveal let survivor outlines fade into the paintings. Keep markers readable and close with HIDERS WIN and “You belong here now.”

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [Endings](../../../docs/game/the-painting-is-hungry.md#endings) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/implementation/05-timed-finish-rematch.md` and `docs/game/state-machine.md` for grace expiry and Reveal duration. Read `packages/match/src/selection-match.ts` for the survivor view.
- `apps/web/src/gameplay/gameplay-scene.ts` for dirty redraw, slot offsets, body transforms and marker circles. Check `apps/web/src/ui/gameplay-panel.ts` for the result sheet and deadline.

## Edit

1. `apps/web/src/gameplay/gameplay-scene.ts` — on authorized reveal with winner hiders, draw only view.hiders. In the closing moments fade outlines without reshaping the silhouettes using remaining server time. Keep marker circles and picture labels separate and fully visible. Account for the dirty redraw guard. Preserve positions, rotation and slot scaling. Never mutate paint or cache a Reveal after complete.
2. `apps/web/src/ui/gameplay-panel.ts` and `apps/web/src/results.css` — restore warm trim, announce the closing line once and respect the original Reveal deadline on reconnect. Use a still composition for reduced motion. Keep winner and Host controls intact at complete.
3. `apps/web/src/gameplay/sound-cues.ts` — give a live transition one centered frustrated exhale, then quiet. Respect mute and horror volume. Reuse settings in `apps/web/src/ui/entry-view.ts` or add the needed volume and motion controls if this lands first. Suppress audio on an initial Reveal snapshot.

## Test and accept

- [ ] Include a familiar generic doodle on the warm page. Compare timeout and early Seeker grace expiry. Preserve survivor markers throughout Reveal and skip this ending if settlement awards Seekers the win.
- [ ] `tests/e2e/timed-finish.spec.ts` — cover one, two and four occupied pictures, touch orientation, marker visibility, reconnect midway and the unchanged 10 s transition. Verify only survivors appear.
- [ ] `tests/e2e/ui-results.spec.ts` — review reduced motion, sound off, result copy, Lobby return and rematch. No Hider ending on a last-moment Seeker win.
- [ ] `apps/worker/test/timed-finish.test.ts` — run existing settlement checks. Verify early Seeker grace expiry with `packages/match/src/disconnects.test.ts` and inspect survivor-only Reveal frames.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H06.
