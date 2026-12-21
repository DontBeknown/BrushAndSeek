# 04 Private Hiding run record

Implementation: **04 Private Hiding**, direct prerequisite **03 Preset selection**. Branch `feat/04-private-hiding` starts from `4547175`, which contains tickets 01–03; local `main` contains only ticket 01. The ticket revision is the commit containing this record. The user authorized committing this work and integrating it into local `main`, including its ticket 02–03 prerequisites. No remote is configured; no push, deployment or load test is part of this integration.

Confirmation and automatic selection now commit four locked pictures, every Hider's initial placement, and the 90-second Hiding deadline together. All assigned Hiders participate, including offline players. Each independently draws one of five Poses and either Facing; spin starts at zero and camouflage starts white. One Fisher–Yates shuffle assigns initial z order. Placement retries respect the full silhouette and minimum Hip Anchor separation without redrawing Pose or Facing. A bounded fallback handles a degenerate random source without an infinite loop.

The new geometry workspace provides five original prototype silhouettes as 256 × 256 bit-packed masks, a shared Hip Anchor, scaling and spawn bounds. Phaser 3.90.0 renders those same masks, so placement uses the visible outline. Standing height is 15% of the picture's shorter dimension. These are playtest prototype shapes, not approved final artwork. The match pins geometry version `v1`; UV paint maps, shared 512 × 512 camouflage textures and the enlarged painting panel belong to ticket 08. No accepted design decision changes.

Hiders receive the scene during Hiding and loading. Seekers receive the locked backgrounds behind an HTML waiting screen and no Hider bodies. GameClient checks all four decoded pictures, reports readiness once and discards stale asynchronous loads. Decode failure offers a manual retry. New socket generations clear Seeker readiness before the first snapshot, including replacement tabs. Readiness never refreshes idle expiry. Search scene data reaches only ready Seekers; reconnect and late readiness preserve its original clock. All published views are built per recipient after the SQLite commit.

The full 90 seconds run even when everyone is ready early. Otherwise loading freezes Hiders for up to 10 seconds. All-ready loading starts Search immediately; timeout starts it with at least one ready Seeker or returns to Lobby without a winner or history update. Due deadlines precede same-time readiness, including when an alarm is late. Search starts with a full 120 seconds. Its timed finish is ticket 05, and no result, Reveal or rematch is claimed here. Picture tabs inspect the local scene; authoritative Seeker view actions for guesses and cues arrive with their later tickets.

Match checkpoint version 2 stores placements, readiness, the pinned version and Search start time. Restore validates new fields, legal bounds and distinct placement without random draws. Existing ticket 03 selection checkpoints upgrade normally. Its old Hiding previews have no placement to restore and migrate to Lobby without a result, drawing nothing. Seat retention uses the saved preview deadline rather than restart time. Current version-2 Hiding/loading/Search placements restore unchanged. Broader crash and failed-commit qualification remains ticket 14.

Fixture: `private-hiding-v1`. Placement seed: **404** (LCG); degenerate zero and explicit retry traces exercise collision retries. Match clocks use confirmation at 3000 ms, Hiding expiry at 93000 and loading expiry at 103000. Worker fixtures use synthetic guests, controlled server time and platform randomness; evidence includes neither credentials nor private gameplay payloads.

U02 covers all five mask bounds in both Facings, landscape/portrait/square scale, binary gaps, minimum separation including equality, offline placement, independent Pose draws, initial z, retry stability, restore and malformed checkpoints. I04 covers the 90-second boundary at −1/0/+1 ms, first readiness at loading expiry at −1/0/+1 ms, all-ready and partial-ready Search, abandonment, duplicate readiness, permission rejection, late entry and replacement. Worker tests inspect raw JSON before schema parsing, exercise real SQLite and force eviction. Browser tests use isolated contexts in both 1-vs-1 and 2-vs-4 layouts, verify automatic readiness and the waiting screen, and sample actual white silhouette pixels at the assigned Hip Anchor.

Verification on the ticket working tree based on revision `4547175` (before its integration commit):

| Check | Result |
| --- | --- |
| `npm ci` | Passed; 0 audit vulnerabilities |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm run test:unit` | 76 passed |
| `npm run test:worker` | 45 passed |
| `npm run build` | Passed; Vite and Worker deployment dry run |
| `npm run test:e2e` | 7 passed, including both required layouts |
| Relative links / diff whitespace | 70 checked, no missing targets; `git diff --check` passed |

The first browser run exposed a stale ticket 03 checkpoint migration gap and a roster-before-snapshot race selecting the Hider's initial picture. Regression checks now cover both. An earlier migration assertion compared omitted history fields with restore's explicit zero defaults; the fixture now compares normalized history. Local Worker and browser runs require loopback access beyond the filesystem sandbox. Wrangler diagnostics were directed into the ignored workspace directory.

Remaining limits: no movement, painting, Pose/flip/spin controls, guesses, Search finish, results, rematches, uploads, rate qualification, physical-device performance or release-cap claim. Phaser's bundle currently produces Vite's chunk-size warning. WebGL-preferred rendering has desktop browser coverage; physical Android/iOS, Canvas fallback coverage and paint equivalence remain release gates. No public playtest qualification is implied.
