# Brush & Seek implementation plan

The first playtest needs two playable layouts, one Seeker against one Hider and two Seekers against four Hiders. Start with two guests sharing a Lobby. By 05 they can finish a timed preset match and play again. By 06 either team can win.

Tickets **01 Guest Lobby**, **02 Session safety**, **03 Preset selection**, **04 Private Hiding**, **05 Timed finish and rematch**, **06 Guesses and Seeker victory**, **07 Movement and ordered input**, **08 Camouflage while moving** and **09 Pose changes** are implemented for local evaluation. See [local setup](../../README.md) and the [01](../implementation/01-guest-lobby.md), [02](../implementation/02-session-safety.md), [03](../implementation/03-preset-selection.md), [04](../implementation/04-private-hiding.md), [05](../implementation/05-timed-finish-rematch.md), [06](../implementation/06-guesses-seeker-victory.md), [07](../implementation/07-movement-ordered-input.md), [08](../implementation/08-camouflage-while-moving.md) and [09](../implementation/09-pose-changes.md) run records for checks and limits. Tickets 10–18 remain unimplemented. Ticket 05 finishes timed Search, commits one result and history update, and supports rematch or return to Lobby. Ticket 06 adds guesses and Seeker victory; movement belongs to 07 and paint to 08. Local ticket completion does not qualify a public playtest release.

## Working agreements

Use the [glossary](../game/context.md) in code and reviews. Follow the [game rules](../game/game-design.md), [mechanics](../game/game-mechanics.md) and [phase transitions](../game/state-machine.md) for behavior. Keep the [wire contract](../architecture/api-design.md) and its examples in sync with changes. Record changes to accepted decisions in [ADRs](../adr/).

### Use the existing mockup UI

Use the [Sketchbook mockup](../../mockup/index.html) and its [guide](../../mockup/README.md) as the visual baseline for every ticket that changes the browser UI. Implement the existing design in `apps/web`: reuse its artwork, bundled fonts, colors, typography, layouts, controls, feedback and desktop/touch adaptations. Adapt its HTML, CSS and assets where practical. Do not create a replacement UI or introduce a new visual style as part of a gameplay ticket.

- Before changing a screen, inspect its matching mockup scene and the guide's previews. Carry the design through home, Lobby, role draw, picture selection, waiting, Hider and Seeker play, Reveal, results and interruption states as each ticket implements them.
- Connect those views to GameClient and authorized server state. Keep HTML/CSS menus and HUD with Phaser gameplay as specified in the [client architecture](../architecture/client-architecture.md). The mockup's simulated players, scene menu, role choice and Skip ahead are review tools; its local clocks and approximate gameplay are not production rules.
- For a state missing from the mockup, extend the same visual language and record the addition. Flag conflicts with accepted behavior before implementing the affected interaction. In particular, the mockup proposes painting directly on the silhouette with zoom, while the client specification requires a separate enlarged painting panel. Ticket 08 resolves this in [ADR 0007](../adr/0007-enlarged-painting-panel.md): retain the enlarged panel on desktop and touch, and preserve the mockup's visual design around it. Record any change to an accepted decision in an ADR and update the affected specs together.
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
| 12 | Directional Sound Cues | 04 | Put Seekers in different views at 60 and 90 seconds. Hear only unfound Hiders in the viewed picture. Check mouse and touch reference points, same-time view changes and no replay of past cues on late entry. |
| 13 | Disconnects and returns | 02, 06 | Disconnect the picker, Host, Hiders and Seekers in separate runs. Exercise appointment and selection waits, Host transfer and Seeker grace. Catch an offline Hider and verify control stays disabled on return. Admit a late Seeker on the original clock only after readiness (I04). |
| 14 | Checkpoint recovery | 06 | Restart before a periodic save, after a catch and after result commit. Delay an older save and fail a mandatory commit. Restore the latest committed state, original deadlines and authorized views. Verify no premature outcome, lost catch or repeated history (I04, I06–I07). |
| 15 | Room closure | 02, 06 | Close an empty completed room immediately on entry or last disconnect, even during Host grace. Reconnect during Reveal and verify the occupied result survives. Compare with a Lobby holding seats for five minutes. Reject joins after closure and ignore repeated close events. |
| 16 | Private picture uploads | 03 | Mix presets with validated WebP pictures. Reject unsafe or concurrent decodes without replacing the old slot. Recheck picker authority after decoding. Deny unauthorized reads and prove delayed cleanup cannot delete a later match’s picture (I05, I07). |
| 17 | Admission and abuse limits | 03 | Race joins and starts near capacity and usage thresholds. Reconnect without an extra reservation. Reconcile releases across UTC midnight. Reject excessive requests and frames, inspect redacted diagnostics and verify actionable UI errors (I08–I09). |
| 18 | Playtest verification | 09, 10, 11, 12, 13, 14, 15, 16, 17 | Run both layouts on the same revision. Combine movement, paint, transforms, switches, guesses and reconnects. Verify device performance, privacy, recovery, capacity and rollback. Record the highest passing cap or the failed gate and retest owner. |

### Integration checkpoints

- **03 → 04**. Picture confirmation and entry into Hiding are one transition. Test the locked set at the transition boundary in 03. Connect placement and the playable scene in 04. Keep incomplete flows local.
- **09 and 10**. Ticket 09 specifies Pose payloads, acknowledgments, rejections, pending state and reconnect examples in the [socket contract](../architecture/api-design.md#pose-changes-ticket-09) and implements them. Ticket 10 must specify flip/spin commands and updates before wiring its controls. Use [ADR 0006](../adr/0006-predefined-uv-mapping.md) for replay. Rule tests can proceed independently.
- **When branches meet**, add the interaction test with the later change. Check moving targets against rewind, reject flips and turns during Pose changes or switches, prevent overlapping transitions, sample cues after arrivals and exclude caught Hiders. Restore confirmed paint after a restart, verify upload cleanup across rematches and release reservations once on closure. Use fixtures for independent branches until both behaviors exist.

## Definition of done

- [ ] For browser UI changes, reuse the [existing mockup UI](#use-the-existing-mockup-ui), compare the affected screens on desktop and touch, and record the reference scenes, evidence and any deviations. Resolve affected interaction conflicts before wiring controls.
- [ ] Exercise the same module interface as production callers. Keep ordering rules private and explain what varies at each new seam.
- [ ] Demonstrate the row’s outcome and a rejected or interrupted case. Check both the visible result and the authoritative state, including what other players receive.
- [ ] Run lint, type checking, build and applicable [suites](../operations/test-plan.md#how-to-run-the-suites) once scaffolded. Use seeded draws, controlled time and isolated browser sessions. Test timed boundaries one millisecond before, at and after expiry.
- [ ] Record revision, fixture, seed, checks run and any gaps. Update affected contracts and fixtures together. Keep private inputs and credentials out of evidence.
- [ ] For 18, attach the [run record](../operations/test-plan.md#run-record) and follow the [deployment runbook](../operations/deployment.md). Run load tests only against an explicit staging target with a budget and stop control. Keep the previous cap if any promotion gate fails.
