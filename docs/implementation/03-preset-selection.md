# 03 Preset selection run record

## Scope and revision

Implementation: **03 Preset selection**, direct prerequisite **01 Guest Lobby**; retained **02 Session safety**. Branch: `feat/03-preset-selection`, stacked on `0942039` because local `main` still contains only ticket 01. No merge, remote, push or public deployment is assumed. The final ticket revision is the commit containing this record; find it with `git log -1 --format=%h -- docs/implementation/03-preset-selection.md`.

The implemented path configures teams, checks starts, draws roles, appoints a picker and confirms four presets manually or by timeout. It stops at locked pictures and Hiding entry, as specified by the 03 → 04 integration checkpoint. Placement, silhouettes, readiness, Hiding expiry and Search belong to ticket 04 and later. The UI identifies this boundary as a local preview.

## Rules and contract

- Host configuration accepts 1–2 Seekers and 1–4 Hiders. Start checks Host authority, phase, expected revision, exact seat count and a live authenticated connection for every seat before drawing roles.
- Match draws Hiders in Lobby join order by weighted roulette without replacement. Weights use unrounded completed Seeker share; newcomers use the configured Seeker ratio. Assignments are committed once. Drawing and abandonment do not invent or increment completed history; result/history commits remain ticket 05.
- A sole Seeker becomes picker immediately. Two Seekers get 15 seconds for Host appointment; timeout uses a fresh equal-chance draw over connected Seekers, or chooses the sole connected Seeker without drawing. If none are connected, only the original additional 30-second appointment wait is available.
- The first picker appointment starts one 120-second selection deadline. Picker transfer keeps it and accepted pictures. At expiry only empty slots fill, without repeating selected preset IDs. Manual preset re-use across slots is allowed: the source contract restricts duplicates in automatic filling, not manual slot replacement. This is an explicit implementation assumption, not an accepted ADR change.
- Confirmation locks all four pictures and the next phase/deadline in the same SQLite commit. With no connected Seeker at timeout, only the remaining picker grace is available. Timely return enters Hiding for the full 90 seconds; an exact-deadline return cannot revive an abandoned match.
- Host grace runs during selection independently of picker grace. Match seats are never released by Lobby offline-seat or Empty Lobby timers. Abandonment restores Lobby seat rules without changing history or restarting existing Host grace.
- Preset PUTs require exact Origin, a valid room session, current Match scope and current picker authority. Authority and deadlines are rechecked after reading the body, so a pending replacement cannot overwrite the accepted slot after timeout. Unknown IDs, malformed/oversized bodies, stale Match IDs and late edits are rejected. An identical accepted PUT during selection has no additional revision or idle refresh.
- Socket mutations persist canonical requests and direct replies with the decision. Identical accepted or rejected retries do not reapply the action; changed payloads under the same scoped ID fail. Current generation, expiry and Match scope are validated before replay.
- Non-pickers receive filled slot numbers without preview URLs during selection. Recipient Views contain no private checkpoints, histories, token digests, connection generations or Hider state. The additive `filledSlots` View field supports reconnect progress when URLs are withheld.

## Assets and browser

The fixed catalogue contains Meadow, Harbor, Shrine and Maples: original, trusted 960 × 600 SVG files under `apps/web/public/presets/v1/`. Only their metadata reaches the Worker bundle. The versioned catalogue is pinned in the private Match checkpoint. Uploads remain unsupported; no unbounded image decoder is introduced. Existing mockups and archives are untouched.

HTML and GameClient use the same store. Native radio groups and explicit Apply/Save buttons preserve drafts without sending on change. Only server snapshots change confirmed selection state. Roster updates preserve the current Match view, including same-revision start/phase replacement. Pending intentions are discarded on reconnect; uncertain controls request sync instead of replaying old input. Seeker thumbnails are hidden after Hiding entry.

## Verification

Fixture: `selection-v1`, disposable guests and controlled time. Deterministic random traces: U01 uses `[0.25, 0.50]` against weights 3/2/1; the automatic-appointment fixture uses four zero role draws followed by `0.99`. Runtime tests use platform randomness and assert role counts and legal outcomes without recording secret RNG state. No live room identifiers or credentials are included in evidence.

| Check | Result |
| --- | --- |
| `npm ci` | Passed; 0 audit vulnerabilities |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm run test:unit` | 53 passed |
| `npm run test:worker` | 40 passed |
| `npm run build` | Passed; Vite build and Worker deployment dry run |
| `npm run test:e2e` | 7 passed, including both required layouts |
| Relative links / staged diff | Passed |

U01 tests cover weighted history through both the role-draw entry point and restored Lobby state, equal newcomer weights and strict cumulative boundaries. Rule tests cover appointment and selection deadlines at −1/0/+1 ms, permission rejections, delayed/duplicate alarms, picker transfer, original appointment waits, selection waits, lock/reload identity, Host succession during a Match and unchanged history. Worker cases drive actual sockets, PUTs, SQLite and alarms, including disconnected starts, rejected retries, no preview leakage, stale scopes and preserved accepted slots. Browser scenarios exercise both 1-vs-1 and 2-vs-4 layouts, all four image decodes, Host appointment, read-only guest controls, confirmation, reload and a 375 px layout.

The earlier empty-room forced-eviction gap is resolved. Unread streaming response bodies kept the test request active; consuming the body before eviction lets the actual runtime restore the same recovery deadline. The corresponding session test and the locked-manifest hibernation test now pass. A browser run overlapping source formatting encountered a temporary recovery rejection during development reload; final browser checks run with source files unchanged.

## Remaining gates

No playable Hiding, Hider geometry, paint, guesses, results, rematches, uploads, global admission, rate qualification or release cap is claimed. Hiding's original deadline is recorded for ticket 04, but this increment intentionally schedules no Hiding-to-Search transition. A new Lobby can be used for another local selection preview. Full crash/failure recovery remains ticket 14; public playtest qualification remains ticket 18. No load test or physical-device/assistive-technology run was performed. This is the historical ticket 03 boundary; ticket 04 is now recorded in [04 Private Hiding](04-private-hiding.md).
