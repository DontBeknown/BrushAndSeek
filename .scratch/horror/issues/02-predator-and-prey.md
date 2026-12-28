# 02: Hunt as predator or prey

**What to build:** At one quarter remaining, each role hears a different hunter. At one eighth, five paint runs briefly suggest a grip. A miss snaps on air without affecting the next legal guess.

**Blocked by:** [01 Hear the painting wake](01-awakening.md).

**Status:** Implemented locally. See the [H02 run record](../../../docs/implementation/h02-predator-and-prey.md) for device checks still pending.

**Scope:** First playtest · Browser presentation only. Paths start at the repository root.

## Read first

- [Two sides of the hunt](../../../docs/game/the-painting-is-hungry.md#two-sides-of-the-hunt) and [playtest boundaries](../../../docs/game/the-painting-is-hungry.md#playtest-boundaries).
- `apps/web/src/client/game-client.ts` for guess.result, guessFeedback, viewedSlot and readiness. Read `apps/web/src/gameplay/gameplay-scene.ts` for zoom, pointer conversion, touch and cue playback.
- `docs/implementation/06-guesses-seeker-victory.md` and `docs/implementation/12-directional-sound-cues.md` for the protected interactions.

## Edit

1. `apps/web/src/gameplay/horror-timing.ts` — add The Hunt at duration / 4 and Feeding Time at duration / 8 remaining. Base pulse progression only on Search time, about 65 to 155 BPM. Derive role from the authorized assignment.
2. `apps/web/src/ui/gameplay-panel.ts` and `apps/web/src/gameplay.css` — let the sun look out from the clouds. Draw a bead climbing the stain. Curl five paint runs independently so the gaps briefly suggest fingers. Vary the timing and skip some anomalies. Keep a private Hider pulse, unchanged pointer hotspot and a non-interactive touch echo. Only add a generic margin mark for a disclosed find. Save the single-Hider mark for victory. Use static decoration for reduced motion.
3. `apps/web/src/gameplay/sound-cues.ts` — mix centered panicked breaths and brush texture for the Hider, controlled sniffing and growls for the Seeker. Lower them around both cues. In the panel, trigger one snap per confirmed miss and one eyelid sound per actual viewedSlot change. Initial sync, denied actions and repeated frames stay quiet. Leave find audio to the capture path.

## Test and accept

- [ ] Revisit the original H02 trim against the revised [five acts](../../../docs/game/the-painting-is-hungry.md#the-search-in-five-acts). Replace the repeating veins, teeth, claw and meal eyes. Check that no shadow reaches the picture and that the live Hider stays unchanged.

- [x] `apps/web/src/gameplay/horror-timing.test.ts` — check each threshold ±1 ms and equality, role selection and a jump directly into Feeding Time.
- [x] `apps/web/src/gameplay/sound-cues.test.ts` — identical ambience for the same role and time despite changes in pointer distance or picture occupancy. Verify only the scheduled cues pan.
- [x] `tests/e2e/horror.spec.ts` and `tests/e2e/guesses.spec.ts` — compare two roles in isolated contexts. Exercise touch after resize, zoom, a miss, the one-second personal cooldown, another Seeker guessing immediately, rejected guesses and picture changes. Check no overlays cover the playable image.
- [ ] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record the fixture, evidence and any gaps for H02.
