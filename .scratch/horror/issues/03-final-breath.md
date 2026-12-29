# 03: Hold the final breath

**What to build:** Replace the hunt with five shrinking beats. Fall silent at zero and wait for a confirmed result, including a valid last-moment find.

**Blocked by:** [02 Hunt as predator or prey](02-predator-and-prey.md).

**Status:** Implemented locally. See the [H03 run record](../../../docs/implementation/h03-final-breath.md) for verification and remaining device checks.

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [The Search in five acts](../../../docs/game/the-painting-is-hungry.md#the-search-in-five-acts) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `docs/game/state-machine.md` for deadline priority and `docs/implementation/05-timed-finish-rematch.md` for settlement.
- `apps/web/src/ui/gameplay-panel.ts` for the rounded display timer. Read `apps/web/src/client/game-client.ts` for serverNow() and the authorized phase.

## Edit

1. `apps/web/src/gameplay/horror-timing.ts` — calculate the closing interval as searchMs / 24 and each beat as searchMs / 120. For 30 s, enter beats at 1250, 1000, 750, 500 and 250 ms left. For 120 s use 5 s total, for 180 s use 7.5 s. At zero return silence even if the Search snapshot is still present.
2. `apps/web/src/ui/gameplay-panel.ts` and `apps/web/src/gameplay.css` — use absolute beat boundaries and current serverNow(), independent of the rounded HUD. Recompute on resume, skip expired beats and avoid duplicate triggers. Use the start of the final interval for H13’s retreating paint runs. Draw the paper margin inward on beat four. Freeze decoration on beat five, leaving the clock and gameplay live. Use static trim in reduced motion. Clear scheduled work on disconnect, early result, Match change or exit.
3. `apps/web/src/gameplay/sound-cues.ts` — drop ambience, play one heartbeat, one inhale, paper tension, then held breath. Shorten overlapping tails on short rounds. Stop atmospheric sources at zero and through settling. Keep confirmed outcome feedback separate.

## Test and accept

- [x] For 30, 60, 90, 120, 150 and 180 s rounds, use five equal beats. At 30 s each lasts 250 ms. Drop secondary sounds before they overlap. On the last beat freeze only decoration. At zero stop input and hold silence through settlement until confirmed feedback. H13 applies these beats to the revised sun and paint runs.
- [x] `apps/web/src/gameplay/horror-timing.test.ts` — table-test all five boundaries and zero at −1, 0 and +1 ms for every allowed duration. Simulate a delayed render, clock correction and reconnect during beat four.
- [x] `apps/web/src/gameplay/sound-cues.test.ts` — no stacked audio after a background tab resumes, no stale sounds after mute or early victory.
- [x] `tests/e2e/horror.spec.ts` and `tests/e2e/timed-finish.spec.ts` — verify the shortest finale, silence through settlement, no premature winner, a valid late find, early grace expiry and clean rematch. Reuse `apps/worker/test/timed-finish.test.ts` for authoritative deadline cases.
- [x] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H03.
- [ ] Check the mix on physical speakers and headphones and verify last-beat input on a touch device.
