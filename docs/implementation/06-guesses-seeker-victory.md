# 06 Guesses and Seeker victory run record

Implementation: **06 Guesses and Seeker victory**, direct prerequisite **05 Timed finish and rematch**. This work extends the ticket 05 working tree based on `80467dc`. The containing commit identifies the ticket 06 revision; ticket 05 is preserved in its own prerequisite commit. The original untracked mockups, ZIP archives and logs stay outside the task changes. Local verification does not qualify a public playtest or deployment.

## Behavior

Ready Seekers can select an authoritative picture slot and send immediate mouse or touch guesses in picture coordinates. Match checks membership, readiness, phase, slot, finite input, personal cooldown and server timing before resolving a hit. It tests every eligible binary mask front to back for direct hits first. Only if all direct tests miss does it measure touch distance to solid mask cells, including rotated/mirrored outlines and limb gaps. Touch tolerance is the smaller of four displayed CSS pixels converted to picture pixels and 10% of standing height. Nearest distance wins, with frontmost order breaking equal distances; comparison allows only floating-point roundoff in tie ordering. Tiny display hints cannot enlarge the cap. Mouse guesses have no tolerance.

A valid miss starts a 1000 ms cooldown for that Seeker only. Rejections impose no new cooldown or activity refresh. Finds remove one target from recipient scenes; subsequent guesses cannot catch it again. The final find commits immediate Seeker victory, the catch, cached direct reply, result row and role-history update before publication and skips Reveal. Hider wins still reveal only survivors. `guess.result` is private to its sender; `hider.caught` is released only to viewers already authorized for the scene. Unready Seekers receive neither live bodies, caught IDs nor catch coordinates. Reconnect restores caught IDs, personal cooldown and viewed slot while requiring readiness again.

The Worker submits each guess with its receipt time and server-observed estimates to Lobby/Match, without first advancing gameplay. Search freezes at D; guesses received through D + 150 with estimated tap time strictly before D remain eligible. Closure runs at D + 151 to preserve that inclusive boundary. The logical Hider outcome remains D + 150 and Reveal ends at D + 10150. A failed or late guess still resolves due deadlines and commits the correct timed outcome once.

The timing handshake adds an optional opaque challenge to `clock.pong` and an empty-clock `clock.observed` echo. The server measures the matching round trip once on the authenticated socket generation, uses half the minimum of eight valid recent samples for estimated tap time, and independently caps the scene estimate at 150 ms from receipt. Without samples it uses receipt time. It accepts no client timestamps. An observed 302 ms round trip can make a receipt at D + 150 represent tap D − 1 while its capped scene is D. A packet at D + 151 still fails. These are bounded estimates, not proof of a human tap; delayed echoes can distort network estimates but cannot extend the receipt or scene bounds.

Match checkpoint version 4 preserves caught IDs and private per-Seeker slot/cooldown state. Previous ticket 05 checkpoints upgrade with no catches, slot 1 and no cooldown. Immutable placements form the full stationary Search history for this ticket; found targets remain only in private checkpoints. Moving history, interpolation, Pose/flip/spin and picture-transit samples arrive with their owning tickets. No moving-history or public playtest qualification is claimed.

The browser converts Phaser input to normalized picture points and sends guesses immediately in socket order, independently of control acknowledgments. Touch alone supplies the displayed shorter CSS side. Server replies drive miss/find marks, the personal countdown and the caught-Hider message. Confirmed catches briefly mark the location and the results sheet displays the committed winning team. Reconnect clears pending guesses, and old input is never replayed. A roster phase envelope without a winner shows no inferred winner while awaiting its authorized replacement View.

If an action transaction fails, RoomObject publishes no decision and closes the affected socket with 1011. It discards the local decision and loads committed state for subsequent events. This avoids aborting the room's concurrency gate; reconnect requires readiness again. A real SQLite abort trigger verifies the missing catch/reply/result and successful retry after storage recovers.

Phaser refreshes parent bounds after scene creation and parent resizing, including direct entry into Search after hidden startup. A controlled browser regression verifies normalized touch coordinates and the displayed CSS-size hint after a portrait resize.

## Fixtures and checks

Fixture: `guesses-v1`. Fast layout fixtures use LCG seed **606** for both required layouts, plus constant-zero traces for exact mask, priority and deadline cases. Hiding confirmation is at 3000 ms; Search starts at 93000 and ends at 213000. Timed cases exercise D − 1/D/D + 1, receipt offsets 149/150/151 and cooldown −1/0/+1. Geometry checks cover all five prototype Poses, both Facings, rotated head/hip points and binary gaps.

- **U06:** overlapping masks, rear direct hit before front tolerance, nearest touch hit, frontmost ties, exact four-pixel and standing-height-cap boundaries, mouse rejection, one catch per serialized event and seeded wins in both layouts.
- **I06:** personal cooldowns, wrong role/readiness/slot/input, final tap and receipt matrix, missing/client-supplied timing, a closing alarm before the last eligible receipt, duplicate/conflicting guesses, committed results after eviction and unready-recipient frame privacy. Simultaneous socket guesses find each target once; the final race commits one result and one history award per player. Real SQLite failure injection checks no find publication before a mandatory commit.
- **U09/I07 regressions:** the ticket 05 timer assertions now distinguish the inclusive D + 150 receipt from D + 151 closure while preserving the original outcome/Reveal deadlines, history counts and retry behavior.
- **GameClient/protocol:** strict guess payloads reject client clocks, send view/guess intentions immediately in socket order, accept feedback once, echo timing challenges and discard old input on reconnect.

| Check | Result |
| --- | --- |
| Lint | Passed |
| Typecheck | Passed |
| Unit | 126 passed across 18 files |
| Worker | 56 passed across 6 files; actual SQLite and socket frames |
| Build | Passed; Vite and Worker deployment dry run |
| Browser | 11 passed, including both required layouts, touch resizing, session safety and timed rematches; 2 ticket 06 cases passed again after waiting for decoded artwork in screenshots |
| Relative links / whitespace | 132 relative links checked, none missing; working-tree diff whitespace passed |

## Visual references and remaining limits

Inspected the [Sketchbook guide](../../mockup/README.md), [Seeker scene](../../mockup/hunt.jpg), [results sheet](../../mockup/book-won.jpg), and the find/miss/caught scenes in `mockup/game.js`. New feedback uses the existing check/cross marks, apricot/jade colors and short confirmation copy. Seeker victory reuses ticket 05's watercolor paper, Caveat title, crown and Host/guest result controls. No new art style or accepted decision changes are introduced.

The browser fixture uses isolated guests in both 1-vs-1 and 2-vs-4 layouts and records mouse/touch intentions, personal miss feedback, all catches and immediate completion. Generated evidence is `test-results/ticket-06/{miss-2,miss-6,win-2-desktop,win-2-touch,win-6-desktop,win-6-touch}.png`, at 1366 × 768 and 375 × 812. Touch tests scroll the canvas into view before using screen coordinates; mouse locator clicks scroll automatically. The session regression waits for cookie removal because socket closure can precede the HTTP leave response.

Compared the generated desktop and portrait results with the Sketchbook victory reference: watercolor paper, crown, rust Caveat title, ink copy and responsive width carry through. The result capture waits for background and mask decoding so partially loaded artwork cannot pass visual review. Live Seeker play retains the earlier prototype presets and HUD; its existing visual gaps remain explicit. Transient miss text is asserted while visible; screenshots may show the subsequent tap hint after feedback expires.

Movement/paint and transforms remain later tickets. Seeker disconnect grace, broader recovery, completed-room closure, admission and upload cleanup remain tickets 13–17. No deployment or load tests ran; no staging automation exists under `.github/workflows/`.

The initial sandbox Worker run could not open loopback sockets (OS 10013). Elevated local execution ran the runtime suites. Wrangler logs use ignored `.wrangler/logs`. The browser build retains the existing Phaser chunk-size warning. Earlier home/Lobby/selection/play HUD visual gaps remain as recorded in ticket 05. Physical touch devices, Thai localization, network latency and accessibility qualification remain release work.
