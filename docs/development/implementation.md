# Brush & Seek implementation plan

The first playtest needs two playable layouts, one Seeker against one Hider and two Seekers against four Hiders. Start with two guests sharing a Lobby. By 05 they can finish a timed preset match and play again. By 06 either team can win.

Tickets **01 Guest Lobby**, **02 Session safety**, **03 Preset selection**, **04 Private Hiding**, **05 Timed finish and rematch**, **06 Guesses and Seeker victory**, **07 Movement and ordered input**, **08 Camouflage while moving**, **09 Pose changes**, **10 Flip and spin**, **11 Picture switches under pursuit**, **12 Directional Sound Cues**, **13 Disconnects and returns**, **14 Checkpoint recovery**, **15 Room closure** and **16 Private picture uploads** are implemented for local evaluation. See [local setup](../../README.md) and the [01](../implementation/01-guest-lobby.md), [02](../implementation/02-session-safety.md), [03](../implementation/03-preset-selection.md), [04](../implementation/04-private-hiding.md), [05](../implementation/05-timed-finish-rematch.md), [06](../implementation/06-guesses-seeker-victory.md), [07](../implementation/07-movement-ordered-input.md), [08](../implementation/08-camouflage-while-moving.md), [09](../implementation/09-pose-changes.md), [10](../implementation/10-flip-spin.md), [11](../implementation/11-picture-switches.md), [12](../implementation/12-directional-sound-cues.md), [13](../implementation/13-disconnects-and-returns.md), [14](../implementation/14-checkpoint-recovery.md), [15](../implementation/15-room-closure.md) and [16](../implementation/16-private-picture-uploads.md) records for checks and limits. Ticket 17 admission and abuse limits are implemented locally; ticket 18 combined local verification and controlled load tooling are implemented; staging release gates remain held (see the [18 run record](../implementation/18-playtest-verification.md)); ticket 16 uploads stay gated pending staging decoder validation. Ticket 05 finishes timed Search, commits one result and history update, and supports rematch or return to Lobby. Ticket 06 adds guesses and Seeker victory; movement belongs to 07 and paint to 08. Local ticket completion does not qualify a public playtest release.

## Working agreements

Use the [glossary](../game/context.md) in code and reviews. Follow the [game rules](../game/game-design.md), [mechanics](../game/game-mechanics.md) and [phase transitions](../game/state-machine.md) for behavior. Keep the [wire contract](../architecture/api-design.md) and its examples in sync with changes. Record changes to accepted decisions in [ADRs](../adr/).

### Use the existing mockup UI

Use the [Sketchbook mockup](../../mockup/index.html) and its [guide](../../mockup/README.md) as the visual baseline for every ticket that changes the browser UI. Implement the existing design in `apps/web`: reuse its artwork, bundled fonts, colors, typography, layouts, controls, feedback and desktop/touch adaptations. Adapt its HTML, CSS and assets where practical. Do not create a replacement UI or introduce a new visual style as part of a gameplay ticket.

- Before changing a screen, inspect its matching mockup scene and the guide's previews. Carry the design through home, Lobby, role draw, picture selection, waiting, Hider and Seeker play, Reveal, results and interruption states as each ticket implements them.
- Connect those views to GameClient and authorized server state. Keep HTML/CSS menus and HUD with Phaser gameplay as specified in the [client architecture](../architecture/client-architecture.md). The mockup's simulated players, scene menu, role choice and Skip ahead are review tools; its local clocks and approximate gameplay are not production rules.
- For a state missing from the mockup, extend the same visual language and record the addition. Flag conflicts with accepted behavior before implementing the affected interaction. UI04 adopts direct painting, Move and zoom after user approval in [ADR 0008](../adr/0008-direct-paint-and-zoom.md), superseding the separate painting panel. Record changes to accepted decisions in an ADR and update affected specs together.
- Compare each implemented screen with the matching mockup on desktop and touch layouts, including both required team sizes where relevant. Record the reference scene, viewport and screenshots or other comparison evidence in the ticket run record. Explain any necessary deviation.

Tickets 01–04 being locally implemented does not establish visual parity. Compare their existing screens against the mockup when updating them and record any remaining UI gaps explicitly.

### Folder structure

Use the [proposed repository tree](project-structure.md#proposed-repository) and [dependency rules](project-structure.md#dependency-rules) for source, tests and generated files. Maintain the tree there. The first ticket establishes only the workspaces and tooling it exercises. Add the rest with their first use.

### Coding conventions

These are proposed defaults for new TypeScript code.

- Enable strict checking. Parse external data from `unknown` at the receiving module’s interface. Infer message types from runtime schemas and handle action variants exhaustively.
- Use `PascalCase` for types and classes, `camelCase` for functions and values, `UPPER_SNAKE_CASE` for shared constants and `kebab-case.ts` for modules. Pair `role-draw.ts` with `role-draw.test.ts`. Preserve names fixed by the toolchain and protocol.
- Use verbs for actions and questions for predicates, such as `assignHidingSpots` and `canGuess`. Distinguish `playerId`, `roomId` and `matchId`. Use the same term for the same concept across UI, rules and tests.
- Follow [wire units](../architecture/api-design.md#conventions). Use `At` or `Until` for server timestamps and `Ms` for durations. Distinguish picture points, body points and CSS pixels in types. Convert pointer input to the appropriate space before submitting an intention.
- Let the workspace formatter and ESLint enforce style. Keep formatting-only edits separate from behavior changes.

### Human readability

- Write the normal path in execution order. Use early returns for rejected actions and name the rule that decides each rejection. Keep same-time decisions together in [deadline priority order](../game/state-machine.md#deadline-priority).
- Prefer a named domain operation over a boolean mode argument. A reader should be able to follow a guess from eligibility through hit testing to publication without decoding flags.
- Comment on the reason for surprising behavior. For instance, a tap received after Search can still count because its estimated time and receipt time have separate limits. Link the rule and test both boundaries.
- Name tests after observable outcomes, such as “a returning Seeker keeps the original Search deadline”. Keep the initial state, action and expected views visible in the test. Extract shared setup when it obscures the case.

### Coding principles

1. **Give each rule one owner.** Match decides legality using supplied time and randomness. The Worker authenticates the seat, serializes events and persists decisions. The [browser](../architecture/client-architecture.md) predicts input and reconciles against confirmed state. HTML and Phaser share one GameStore.
2. **Build each view for its recipient.** Select allowed fields for snapshots, deltas and replay. Inspect actual socket frames in privacy tests. Hiding an element in the UI cannot protect data already sent.
3. **Make retries safe.** Commit mandatory changes before announcing them. Replay the same request without repeating its effect. Test stale sockets, alarms and saves against newer state.
4. **Keep changes small.** Start from a failing example at a public interface. If existing code obstructs the change, isolate the behavior-preserving refactor first. Add abstractions when a real caller or test needs them.

## Module design

Keep the [module interfaces](project-structure.md#interfaces-and-invariants) small. A caller should be able to request an outcome without knowing which internal steps run first. Use this table to locate changes and choose the interface to test.

| Module | What callers do | What stays in the implementation |
| --- | --- | --- |
| GameClient | Submit an intention, subscribe to a view, resume or disconnect | Own GameStore, predict input, batch Hider updates, reconcile replies and cancel gestures. Send guesses immediately. |
| Lobby and Match | Submit a timed event, advance time, request a player view or restore a checkpoint | Apply deadlines, permissions, roles, hit history, visibility and victory rules. Return decisions, next deadlines and persistence requirements. |
| Geometry | Place a silhouette, transform a point or test a mask | Hip Anchor math, bounds, separation, interpolation and versioned pose maps. Match chooses the eligible targets and resolves the winner of a hit. |
| RoomObject | Handle a request, socket event or alarm | Authenticate the seat, reject stale connections, serialize work, commit required changes, publish authorized results and schedule the next alarm. |
| RoomStore | Load the latest checkpoint, save a newer revision or commit an outcome once | Schema upgrades, transactions, stale writes and duplicate results. A failed mandatory commit blocks publication until recovery. |
| AdmissionCoordinator | Reserve, reconcile or release by stable key | Atomic capacity checks, projected usage and retry accounting. Keep this work off the per-frame path. |

### Two ordering rules to keep private

**Match owns deadline priority.** RoomObject supplies a receipt time with each action or connection change. Match resolves due transitions and the event in one operation. An alarm advances the same rules without a player action. Callers never pre-advance the clock to prepare a guess. Doing so could close settlement before processing an eligible tap received exactly 150 ms after Search ends. Test [deadline priority](../game/state-machine.md#deadline-priority) through this interface, including a late alarm and receipts at 150 and 151 ms.

**GameClient owns the Hider update stream.** HTML and Phaser submit movement and paint independently. GameClient combines both into [one ordered batch](../architecture/api-design.md#gameplay-examples) per active 50 ms interval at most. It tracks one sequence per Hider per match, flushes the final stop and stroke, then stays silent. Match accepts each batch once. On a gap, GameClient requests sync and reconciles against confirmed state. After reconnect, discard stale input. Neither view manages sequences, retries or acknowledgments.

### Design and review checks

- **Depth and locality.** Export operations through the package entry point. Keep helpers private. A change to touch tolerance should affect hit testing and its examples without requiring changes to transport or persistence.
- **Deletion test.** Imagine removing a proposed module. If callers would each have to reconstruct the same rule, keep it together. If only forwarding disappears, remove the extra layer.
- **Seams and adapters.** Supply server time and random draws to Match. Controlled time and seeded draws give tests real alternatives. Exercise SQLite in the Worker runtime. Introduce another storage adapter only for a concrete failure the runtime cannot reproduce.
- **Test the caller’s interface.** Drive Match with the events RoomObject submits and inspect decisions and authorized views. Drive GameClient with intentions and inspect subscriber updates and outgoing frames. Avoid assertions about private helper calls or internal queues.

## Ticket order

Numbers identify tickets. **Blocked by** lists only direct prerequisites. Start any row whose blockers are complete. Each row includes the smallest working path through the relevant controls, messages, rules, storage and tests. Use the case IDs from the [test plan](../operations/test-plan.md).

| # | Ticket | Blocked by | What players or testers can verify |
| --- | --- | --- | --- |
| 01 | Guest Lobby | None | From a clean checkout, run the local browser and Worker. Create a Lobby, join from another browser and see the same roster. Reload at capacity and regain the original seat. Reject cross-room credentials and invalid origins (I01). |
| 02 | Session safety | 01 | Replace a tab and confirm its stale close cannot evict the new one. Show private warnings, confirm presence once, enforce absolute expiry and transfer Host on time. Exercise Empty Lobby recovery and reject new joins during recovery (I01–I02). |
| 03 | Preset selection | 01 | Configure both layouts, reject a disconnected start and draw roles from seeded history (U01). Appoint the sole Seeker or let the Host choose between two. Race automatic appointment and confirm four presets manually or by timeout. Verify the locked set. |
| 04 | Private Hiding | 03 | On confirmation place every Hider once with a distinct spot, random Pose and Facing, and a white silhouette (U02). Render Hiders in Phaser. Show Seekers only backgrounds behind the waiting screen. Exercise 90 seconds of Hiding, the loading freeze, late readiness and abandonment with nobody ready (I04). |
| 05 | Timed finish and rematch | 04 | Let Search expire with survivors. Freeze play, settle for up to 150 ms and show survivors for 10 seconds. Commit one result and one history update even on retry. Rematch with fresh identities for the match and unchanged seats. Reject stale actions (U09, I07). |
| 06 | Guesses and Seeker victory | 05 | Tap an overlap, a gap and a touch near miss. Resolve one frontmost direct hit before tolerance. Apply a one-second miss cooldown only to the guessing Seeker. Race two guesses, settle final taps at the receipt boundary and end immediately on the last find (U06, I06, deadline matrix). |
| 07 | Movement and ordered input | 04 | Move by keyboard and pointer in both phases. Enforce speed, bounds and Hip Anchor separation. Slide past another Hider and update draw order. Send movement with empty strokes through GameClient. Reconcile a duplicate and a gap, then verify a final stop followed by silence (U03, U07, I03). |
| 08 | Camouflage while moving | 07 | Adjust brush size, color and opacity, cross a joint and a gap, then erase with white. Drag and paint together in one sequence. Verify clipping in both views, restore an open stroke with the pinned UV map and retry a mixed batch without darkening paint twice (I03). |
| 09 | Pose changes | 08 | Change among five Poses instantly during Hiding. During the two-second Search delay, stay clickable and paint the original Pose. Reject a second transition, end the stroke on completion and require fresh movement. Verify wrist colors after replay (U04). |
| 10 | Flip and spin | 08 | Mirror painted wrists and rotate around the Hip Anchor. Verify phase speed limits, edge rejection, draw order, angle wraparound and replay. Reject a Search flip at 499 ms and accept a legal flip at 500 ms (U04–U05, U07). |
| 11 | Picture switches under pursuit | 06, 07 | Switch immediately during Hiding and after two seconds in Search. Catch the source during transit or within valid rewind. Otherwise arrive at the nearest legal spot. Verify an arrival exactly at Search expiry leaves the survivor in the source (U08). |
| 12 | [Directional Sound Cues](#12-directional-sound-cues) | 04 | Put Seekers in different views at 60 and 90 seconds. Hear only unfound Hiders in the viewed picture. Check mouse and touch reference points, same-time view changes and no replay of past cues on late entry. |
| 13 | [Disconnects and returns](#13-disconnects-and-returns) | 02, 06 | Disconnect the picker, Host, Hiders and Seekers in separate runs. Exercise appointment and selection waits, Host transfer and Seeker grace. Catch an offline Hider and verify control stays disabled on return. Admit a late Seeker on the original clock only after readiness (I04). |
| 14 | [Checkpoint recovery](#14-checkpoint-recovery) | 06 | Restart before a periodic save, after a catch and after result commit. Delay an older save and fail a mandatory commit. Restore the latest committed state, original deadlines and authorized views. Verify no premature outcome, lost catch or repeated history (I04, I06–I07). |
| 15 | [Room closure](#15-room-closure) | 02, 06 | Close an empty completed room immediately on entry or last disconnect, even during Host grace. Reconnect during Reveal and verify the occupied result survives. Compare with a Lobby holding seats for five minutes. Reject joins after closure and ignore repeated close events. |
| 16 | [Private picture uploads](#16-private-picture-uploads) | 03 | Mix presets with validated WebP pictures. Reject unsafe or concurrent decodes without replacing the old slot. Recheck picker authority after decoding. Deny unauthorized reads and prove delayed cleanup cannot delete a later match’s picture (I05, I07). |
| 17 | [Admission and abuse limits](#17-admission-and-abuse-limits) | 03 | Race joins and starts near capacity and usage thresholds. Reconnect without an extra reservation. Reconcile releases across UTC midnight. Reject excessive requests and frames, inspect redacted diagnostics and verify actionable UI errors (I08–I09). |
| 18 | [Playtest verification](#18-playtest-verification) | 09, 10, 11, 12, 13, 14, 15, 16, 17 | Run both layouts on the same revision. Combine movement, paint, transforms, switches, guesses and reconnects. Verify device performance, privacy, recovery, capacity and rollback. Record the highest passing cap or the failed gate and retest owner. |

### Cloudflare release tickets

[Ticket 18](../implementation/18-playtest-verification.md) remains on hold for staging. Its local checks and [ticket 17](../implementation/17-admission-abuse-limits.md) provide the starting point. The local tracker numbers 01–08 correspond to plan tickets 19–26. [19 measured both layouts](../implementation/19-room-writes.md). [21 packaged staging locally](../implementation/21-staging-package.md). The six-seat playtest allows guests without Cloudflare sign-in.

| # | Ticket | Blocked by | What players or testers can verify |
| --- | --- | --- | --- |
| 19 | [Measure room writes](../../.scratch/cloudflare-release/issues/01-measure-room-writes.md) | None | Measure the cost of one second of simultaneous movement and paint in both required layouts, including a retried input. |
| 20 | [Fit the write budget](../../.scratch/cloudflare-release/issues/02-fit-the-write-budget.md) | 19 | Let a preset Match finish within the real write allowance without losing confirmed actions on recovery. |
| 21 | [Package isolated staging](../../.scratch/cloudflare-release/issues/03-package-isolated-staging.md) | None | Produce a deployable staging build with its own room storage, guest access and one exact browser origin. |
| 22 | [Deploy and smoke-test staging](../../.scratch/cloudflare-release/issues/04-deploy-and-smoke-test-staging.md) | 20, 21 | Deploy the tested main revision to guest staging and let testers finish both preset layouts. |
| 23 | [Rehearse rollback](../../.scratch/cloudflare-release/issues/05-rehearse-rollback.md) | 22 | Restore a known good staging release while preserving recoverable Matches and their original deadlines. |
| 24 | [Qualify player capacity](../../.scratch/cloudflare-release/issues/06-qualify-player-capacity.md) | 22 | Determine the safe player cap from both room layouts on one staging revision and real target devices. |
| 25 | [Qualify custom pictures](../../.scratch/cloudflare-release/issues/07-qualify-custom-pictures.md) | 22 | Allow private uploads only where the staged decoder and access controls have passed. |
| 26 | [Release preset matches](../../.scratch/cloudflare-release/issues/08-release-preset-matches.md) | 23, 24 | Promote the tested preset build to a protected production target at the last passing cap. |

[20 measured private playtest costs](../implementation/20-write-budget.md). The daily 15-player-hour target remains unqualified. Use the [deployment runbook](../operations/deployment.md) and [release gates](../operations/test-plan.md#load-and-release-gates). Keep the preset release independent of upload qualification. Record the tested revision, observed limits and any failed gate before promotion.

### Integration checkpoints

- **03 → 04**. Picture confirmation and entry into Hiding are one transition. Test the locked set at the transition boundary in 03. Connect placement and the playable scene in 04. Keep incomplete flows local.
- **09 and 10**. Ticket 09 specifies Pose payloads, acknowledgments, rejections, pending state and reconnect examples in the [socket contract](../architecture/api-design.md#pose-changes-ticket-09) and implements them. Ticket 10 must specify flip/spin commands and updates before wiring its controls. Use [ADR 0006](../adr/0006-predefined-uv-mapping.md) for replay. Rule tests can proceed independently.
- **When branches meet**, add the interaction test with the later change. Check moving targets against rewind, reject flips and turns during Pose changes or switches, prevent overlapping transitions, sample cues after arrivals and exclude caught Hiders. Restore confirmed paint after a restart, verify upload cleanup across rematches and release reservations once on closure. Use fixtures for independent branches until both behaviors exist.

## Ticket guides

Follow the ticket links above for the files and checks behind each acceptance case. Paths start at the repository root. The **new** label marks a proposed file. Start with a failing test at the public interface, then extend existing behavior where coverage is missing. For wire changes, update [API design](../architecture/api-design.md), `packages/protocol/src/index.ts` and matching protocol fixtures together.

### 12 Directional Sound Cues

- **Read** [04 Private Hiding](../implementation/04-private-hiding.md), [switch and cue order](../game/state-machine.md#switches-and-sound-cues), [Seeker sound cues](../architecture/system-design.md#seeker-sound-cues) and [contract tests](../architecture/api-design.md#contract-tests-before-implementation-sign-off).
- **Edit** `packages/match/src/selection-match.ts` for cue deadlines and sampling, `packages/match/src/lobby.ts` for each ready Seeker’s view and `apps/worker/src/room/room-object.ts` for alarms and private `sound.cue` delivery. Route cues through `apps/web/src/client/game-client.ts` and use `apps/web/src/gameplay/gameplay-scene.ts` to map sources to screen coordinates.
- **Test** in **new** `apps/worker/test/sound-cues.test.ts` and existing `tests/e2e/ui-seeker.spec.ts`. At both 60 s and 90 s from actual Search start, put Seekers in Forest and Beach. Finish a Forest-to-Beach switch at −1, 0 and +1 ms. Expect Beach, Beach and Forest respectively, once each, even for an offline Hider. Apply same-time view changes afterward. Inspect frames for caught targets, unready recipients and replay on return (I04). A source at 40% pans left on touch and right with a mouse at 20%.

### 13 Disconnects and returns

- **Read** [02 Session safety](../implementation/02-session-safety.md), [06 Guesses](../implementation/06-guesses-seeker-victory.md), [timers and disconnects](../game/state-machine.md#timers-and-disconnects) and [late Seeker entry](../architecture/system-design.md#late-seeker-entry).
- **Edit** `packages/match/src/lobby.ts` for Host succession and `packages/match/src/selection-match.ts` for picker waits, offline Hiders and ready Seeker counts. Connect socket replacement, disconnects and alarms in `apps/worker/src/room/room-object.ts`. Show the remaining wait in `apps/web/src/ui/selection-panel.ts` and restore controls from the authorized view in `apps/web/src/client/game-client.ts`.
- **Test** in `apps/worker/test/preset-selection.test.ts`, `apps/worker/test/private-hiding.test.ts` and `tests/e2e/session-safety.spec.ts`. Lose both Seekers at appointment and race their returns. Disconnect the sole picker at 110 s, lock at 120 s and compare return at 135 s with abandonment at 140 s. Verify independent Host transfer and no history on abandonment. Catch an offline Hider and deny controls on return. Require fresh readiness before sending targets (I04). Test return just before, at and after 30 s of Search grace. Earlier expiry awards Hiders victory and a tie with Search expiry follows settlement.

### 14 Checkpoint recovery

- **Read** [06 Guesses](../implementation/06-guesses-seeker-victory.md), [restart recovery](../architecture/system-design.md#server-restart-recovery), [deadline priority](../game/state-machine.md#deadline-priority) and [reconnect ordering](../architecture/api-design.md#ordering-retries-and-reconnects).
- **Edit** `packages/match/src/lobby.ts` and `packages/match/src/selection-match.ts` for private checkpoint validation and restoration. In `apps/worker/src/storage/room-store.ts` guard SQLite writes by revision and commit results with history. In `apps/worker/src/room/room-object.ts` coordinate five-second saves, mandatory commits before publication and overdue deadlines before input.
- **Test** in `packages/match/src/lobby-recovery.test.ts` and **new** `apps/worker/test/checkpoint-recovery.test.ts` (I04, I06–I07). Restart with real Worker SQLite just before a save, after a catch and after victory. Finish an older save last. Fail a mandatory write, inspect frames for premature publication and retry. Verify original deadlines, one history update, retained catches and role-filtered views. Measure paint and movement rollback. Never invent hit history or replay missed cues.

### 15 Room closure

- **Read** [02 Session safety](../implementation/02-session-safety.md), [06 Guesses](../implementation/06-guesses-seeker-victory.md), [closing a completed room](../game/state-machine.md#closing-a-completed-room) and [Empty Lobby](../game/state-machine.md#empty-lobby).
- **Edit** `packages/match/src/lobby.ts` to check occupancy on entry to `complete` and every disconnect there. In `apps/worker/src/room/room-object.ts` and `apps/worker/src/storage/room-store.ts` commit the outcome first, close admission, invalidate sessions and cancel gameplay alarms. Retry reservation release idempotently before deleting room data. Exercise reservation release with a fixture until ticket 17 lands.
- **Test** in `packages/match/src/timed-finish.test.ts`, `apps/worker/test/timed-finish.test.ts` and `apps/worker/test/session-safety.test.ts`. Cover direct Seeker victory, all 10 seconds of Hider Reveal, a return during Reveal and last disconnect with Host grace pending. Repeat close callbacks and verify one release and `ROOM_NOT_FOUND` on rejoin. An Empty Lobby instead holds seats for five minutes.

### 16 Private picture uploads

- **Read** [03 Preset selection](../implementation/03-preset-selection.md), [HTTP picture routes](../architecture/api-design.md#http), [upload security and retention](../operations/security.md#upload-security-and-retention) and [upload quality](../architecture/system-design.md#balanced-upload-quality).
- **Edit** `apps/web/src/ui/selection-panel.ts` for serial uploads, preview cleanup and the sharing warning. Route requests in `apps/worker/src/index.ts`. Add **new** `apps/worker/src/room/webp.ts` for bounded validation. Recheck picker, phase, match and slot after decode in `apps/worker/src/room/room-object.ts`. Store validated bytes by room, match and slot in `apps/worker/src/storage/room-store.ts`. Keep presets as the only enabled option until staging validates decoder limits.
- **Test** in **new** `apps/worker/test/uploads.test.ts` and existing `tests/e2e/ui-picker.spec.ts` (I05, I07). Mix presets and uploads. Reject a streamed body over 1 MiB, 1601 px edges, animation, metadata, malformed data and concurrent decode. Transfer picker authority mid-decode and verify the old slot survives. Check picker-only preview, identical private no-store reads for assigned players from Hiding through Reveal, denial on completion or abandonment and delayed cleanup against a reused rematch slot.

### 17 Admission and abuse limits

- **Read** [03 Preset selection](../implementation/03-preset-selection.md), [quota protection](../architecture/system-design.md#balanced-quota-protection), [abuse limits](../operations/security.md#abuse-limits-and-diagnostics) and [Worker configuration](../operations/deployment.md#wrangler-configuration).
- **Edit** the **new** `apps/worker/src/admission/admission-coordinator.ts` for atomic reservations and daily usage. Wire the binding in `apps/worker/wrangler.jsonc` and `apps/worker/src/index.ts`. Enforce seat and frame budgets in `apps/worker/src/room/room-object.ts`. Show rejection reasons and retry delays in `apps/web/src/ui/entry-view.ts` and `apps/web/src/main.ts`.
- **Test** in **new** `apps/worker/test/admission.test.ts` and existing `tests/e2e/ui-entry.spec.ts` (I08–I09). Race joins at the cap and starts around 80% and 90%. At 80% require projected completion below 90% for every allowance. At 90% block starts and rematches while preserving reconnects. Cross UTC midnight with live reservations, retry releases and verify no double counting. Exceed creation, failed join, upgrade and message budgets. Check retry feedback, close 1009 above 16 KiB and inspect redacted logs.

### 18 Playtest verification

- **Read** the [09 Pose](../implementation/09-pose-changes.md), [10 transform](../implementation/10-flip-spin.md) and [11 switch](../implementation/11-picture-switches.md) records, tickets [12](#12-directional-sound-cues)–[17](#17-admission-and-abuse-limits) above, [release gates](../operations/test-plan.md#load-and-release-gates) and [rollback procedure](../operations/deployment.md#recovery-and-rollback).
- **Edit** the **new** `tests/e2e/playtest.spec.ts` for the combined scenario and **new** `tests/load/room-driver.ts` for budgeted staging runs. Save redacted evidence in **new** `docs/implementation/18-playtest-verification.md` using the [run record](../operations/test-plan.md#run-record).
- **Test** 1 Seeker vs. 1 Hider and 2 Seekers vs. 4 Hiders on one revision with isolated browsers. Paint while moving, change Pose, flip, spin, switch, guess, reconnect and rematch. Inspect actual frames, interrupt recovery and rehearse rollback. Record device frame times, p95 latency, unanswered guesses and quota projections. Run load only with an explicit staging target, budget and stop control. Keep the previous cap unless both layouts pass every gate. Record the failed case, owner and retest result on failure.

## Definition of done

- [ ] For browser UI changes, reuse the [existing mockup UI](#use-the-existing-mockup-ui), compare the affected screens on desktop and touch, and record the reference scenes, evidence and any deviations. Resolve affected interaction conflicts before wiring controls.
- [ ] Exercise the same module interface as production callers. Keep ordering rules private and explain what varies at each new seam.
- [ ] Demonstrate the row’s outcome and a rejected or interrupted case. Check both the visible result and the authoritative state, including what other players receive.
- [ ] Run lint, type checking, build and applicable [suites](../operations/test-plan.md#how-to-run-the-suites) once scaffolded. Use seeded draws, controlled time and isolated browser sessions. Test timed boundaries one millisecond before, at and after expiry.
- [ ] Record revision, fixture, seed, checks run and any gaps. Update affected contracts and fixtures together. Keep private inputs and credentials out of evidence.
- [ ] For 18, attach the [run record](../operations/test-plan.md#run-record) and follow the [deployment runbook](../operations/deployment.md). Run load tests only against an explicit staging target with a budget and stop control. Keep the previous cap if any promotion gate fails.
