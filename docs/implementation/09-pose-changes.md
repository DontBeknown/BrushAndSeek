# 09 Pose changes

Implementation: **09 Pose changes**, prerequisite **08 Camouflage while moving**. Branch `feat/09-pose-changes` starts at `b317e4a`; the containing completion commit identifies the final revision. Existing line-ending differences, mockups, archives and logs are preserved.

The Hider tool sheet adds the mockup's figure icon, Pose disclosure and five named silhouettes using its native select, paper, ink and Caveat treatment. Hiding changes apply immediately. Search accepts one two-second pending change, stops movement and keeps painting and hits on the source silhouette. A second request is rejected without changing the deadline. On completion, Match ends an open stroke with an empty ending, changes Pose, increments `poseRevision`, brings the Hider to the front and requires fresh movement and a fresh paint gesture. Hip position, Facing, paint history and the pinned map version stay intact.

The [API contract](../architecture/api-design.md#pose-changes-ticket-09) was specified before controls were wired: `hider.pose`, expected revision, acknowledgments, edge/phase/role/pending/stale rejections, replacement Views and reconnect examples. New Hider fields are additive; omitted legacy fields mean revision 0 and no pending change. Batches carry their confirmed Pose revision, preventing delayed old-Pose paint from being rebound to a new silhouette. Invalid expected-sequence batches consume no sequence. Lower sequences retain duplicate acknowledgment semantics. Loading and settlement reject gameplay. Pending data uses the existing recipient visibility rules and mandatory commit before publication.

Match schedules Pose completion alongside phase and movement deadlines. Only completions strictly before Search expiry apply; ties and later completions retain the source Pose. A catch cancels the transition. A disconnected uncaught Hider completes at the original time, including after recovery. Historical mask samples on both sides of the exact completion time preserve rewind behavior. Restored checkpoints validate pending state and permit historical Poses to differ from the current Pose.

Wrist replay testing exposed white atlas texels between forward paint samples when a different Pose read them. Paint now evaluates covered atlas texels through the drawing Pose's inverse UV footprint. Each texel blends once per dab, with hidden surfaces excluded. UV coordinates and the pinned v1 map identity stay unchanged. Source Pose, ordered samples, interpolation, opaque-white erasing and retry semantics remain shared by both views.

Fixture: `pose-v1`. Match tests use the constant **0.5** draw, Hiding entry at 3000 ms, Search at 93000 ms and expiry at 213000 ms. U04/I03/I04 cover immediate changes, rejection, source-Pose paint, duplicates, cancellation, fresh input, checkpoint recovery and completion offsets −1/0/+1 ms. U07 verifies a late guess against the old mask at completion −1 ms and the new mask at completion, after restoring history. Geometry checks independently paint red/blue wrists, cycle five maps, read the raised wrists and compare replay. Worker tests use real SQLite, controlled time, both layouts, movement to a legal central spot and actual recipient socket frames. Browser Pose fixtures use deterministic authorized snapshots; production Match/Worker behavior is verified in their suites.

Visual references: [Sketchbook desktop Hider](../../mockup/paint.jpg), [portrait Hider](../../mockup/small.jpg) and the Pose/select flyout in `mockup/game.js`. Screenshots are under ignored `test-results/ticket-09/{pending,changed}-{2,6}-{1366,375}.png` at 1366 × 768 and 375 × 812. The selector sits in the ticket 08 tool sheet, beside the picture on desktop and below on portrait. Pending feedback names the target, shows the server countdown and says painting remains available. The separate enlarged panel remains the accepted ADR 0007 deviation; earlier HUD/background/artwork parity gaps remain.

Toolchain: Node 26.13.1 and npm 11.20.0. No dependency changes were needed.

| Check | Result |
| --- | --- |
| Lint / typecheck | Passed |
| Unit | 176 passed across 27 files |
| Worker | 62 passed across 9 files |
| Build | Passed; browser build and Worker deployment dry run |
| Browser | 19 passed; both layouts, Pose/paint controls, movement, guesses, timed finish and rematch |
| Links / whitespace | 251 relative links checked, no missing targets; staged diff whitespace passed |

Tests first failed for the missing Pose interface, contract, Worker command routing and browser selector. Pending painting exposed a remaining movement-permission check in the panel pointer handler; that now uses painting permission. The wrist replay test failed before inverse-footprint coverage fixed the sampling gap. Final checks pass with those cases covered. Prettier also normalized checkout line endings in earlier-ticket files; no unrelated content changes are included. Existing Phaser bundle-size, Node color and Worker listener warnings remain. Worker and browser runs required elevated local runtime access.

Physical Android/iOS, Thai copy, prolonged play, Canvas fallback and measured frame-time/latency remain playtest gates. Flip/spin controls and picture switching remain tickets 10–11. No deployment or load test runs, and no player cap changes. No GitHub Actions deployment workflow exists.
