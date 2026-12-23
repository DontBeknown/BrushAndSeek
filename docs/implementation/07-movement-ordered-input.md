# 07 Movement and ordered input

Implementation: **07 Movement and ordered input**, prerequisite **04 Private Hiding**, integrated with ticket 06 guesses. Branch `feat/07-movement-ordered-input` starts from `cb2f404`; `116f49c` contains the geometry increment. The containing completion commit identifies the final revision. Existing untracked mockups, archives and logs are preserved.

The first increment adds `moveHip` through the geometry public entry point. It sweeps picture-pixel displacement against legal Hip Anchor bounds and the minimum separation circles around other unfound Hiders. At contact it keeps the feasible tangent component without renormalizing speed or pushing another Hider. Simultaneous contacts constrain the remaining movement together. A bounded iteration limit stops remaining movement safely in degenerate contact configurations.

Five U03 tests exercise head-on tunneling prevention, tangent sliding, simultaneous hip/edge blocking, departure from contact and diagonal edge sliding. Fixtures use explicit positions on a 1000 × 1000 picture with a 15-pixel minimum hip separation; no randomness or private gameplay data is used. Tests first failed against a stationary implementation, then passed with swept movement.

Uncaught connected Hiders use normalized WASD/arrows or offset-preserving captured drags on their own silhouette. Editing fields retains normal keyboard behavior. Extra pointers are ignored. Release, cancellation, focus loss, picture inspection, disconnect and freezes cancel movement. Loading and Search expiry require fresh input. Hiding permits three standing heights per second and Search permits one. Targets are approached without overshoot; only actual position changes bring a Hider forward.

GameClient predicts locally and sends one ordered `hider.update` with empty strokes per active 50 ms interval. It flushes a final stop before staying silent. On a movement error it discards pending intentions, syncs and flushes a fresh stop at the restored sequence. Reconnect restores `self.nextSeq` while discarding old input. Remote bodies interpolate with a 50 ms delay and hold the latest sample. Local corrections update prediction immediately and fade small/moderate visual offsets over 50/100 ms; large corrections and freezes snap. Stationary scenes stop rebuilding after interpolation finishes.

Match integrates previous input using server time before installing the next command. Alarms advance active movement at most 50 ms at a time and split at phase boundaries. The server replenishes a 20/s update budget with a two-update receipt burst for jitter; the client still sends at most once per 50 ms. Excess receipts return `RATE_LIMITED` without consuming sequence. Gaps return `SEQ_GAP` with `expectedSeq`. Lower sequences acknowledge without reapplying or refreshing activity. Action-ID retries retain identical/conflicting-payload semantics.

Checkpoint version 4 has an additive optional private `motion` field for commands, cadence budget, sequence and rolling history, including the sample before the 200 ms retention window. Old checkpoints restore stationary with sequence 1. History records collision contacts, stops and reversals. Guesses reconstruct historical positions under the independent 150 ms scene cap, keep discrete z at its confirmed time and exclude currently caught targets. Stored history is parsed from unknown; a seat connection stops its previous command.

RoomObject commits position/z, sequence, history, replies and catch/results before publication. Movement uses recipient-specific replacement Views; incremental `hider.updated` transport remains a later optimization. Seekers receive no bodies during Hiding or before readiness. Views never include private commands, cadence budgets or hit history. Automatic ticks do not refresh session activity.

Fixture: `movement-v1`. Fast Match traces use the constant **0.5** draw, confirmation at 3000 ms and Search at 93000–213000 ms. Worker tests use controlled time, platform randomness, actual SQLite and synthetic guests in both layouts. Browser tests use isolated contexts and real clocks. U03 covers geometry, phase speed, touch follow, blocked z and expiry −1/0/+1 ms; U07 covers persisted moving-target rewind and remote interpolation with discrete z; I03 covers duplicates, gaps, sync, privacy, recovery and final stop/silence. Browser flows exercise keyboard in 1-vs-1 and touch in 2-vs-4 during both phases, followed by Seeker victory.

| Check | Result |
| --- | --- |
| Lint / typecheck | Passed |
| Unit | 144 passed across 21 files |
| Worker | 58 passed across 7 files |
| Build | Passed; browser bundle and Worker deployment dry run |
| Browser | 11 passed; both required layouts, movement, guesses and timed rematches |
| Links / whitespace | 125 relative links checked, no missing targets; diff whitespace passed |

The initial full browser run missed transient feedback after a near-edge mouse click. The final test clicks safely inside the canvas and asserts an outgoing guess before feedback; idle scenes also stop unnecessary per-frame object rebuilding. Final review verifies that a rejected gap between movement ticks still commits and publishes movement due before receipt. Wrangler logs stay under ignored `.wrangler/logs`; local runtime checks required elevated loopback access. Existing Phaser bundle-size and test-listener warnings remain.

Visual references: [Sketchbook guide](../../mockup/README.md), [desktop Hider](../../mockup/paint.jpg), [portrait Hider](../../mockup/small.jpg). Move reuses jade, ink, Caveat action text and the cross-direction icon, beside the desktop picture and below on portrait. Its visible label makes the single available tool discoverable and wider than the mockup's icon-only control. Evidence: `test-results/ticket-07/{hiding-2,hiding-6,search-2,search-6}.png` at 1366 × 768 and 375 × 812; panel captures omit the outside desktop gutter. Existing prototype presets/masks and earlier HUD/roster layout gaps remain; full Sketchbook parity is not claimed. Physical Android/iOS, network latency, load, Canvas fallback, Thai copy and accessibility remain release qualification work.

Painting and its unresolved panel interaction remain ticket 08. Pose/spin interpolation and picture transit remain tickets 09–11. Seeker grace, broader crash windows, room closure and admission remain tickets 13–17. No deployment or load test ran; no workflow exists under `.github/workflows/`.
