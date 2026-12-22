# 05 Timed finish and rematch run record

Implementation: **05 Timed finish and rematch**, direct prerequisite **04 Private Hiding**. Branch `feat/05-timed-finish-rematch` starts from `80467dc`. The ticket revision is the commit containing this record. The repository guide authorizes committing, integrating into `main` and pushing after passing checks. Unrelated ZIP archives, logs and the original untracked `mockup/` directory remain outside the task commit.

Search now freezes at its original 120-second deadline D. Settlement lasts until D + 150 ms. With survivors, Match records a Hider victory and starts a 10-second Reveal from that scheduled time. Late alarms preserve the original deadlines, including when a single callback crosses multiple phases. During settlement only eligible Seekers retain the frozen scene. Reveal releases survivors to every member, including unready or reconnecting Seekers. Completion retains the winner and withholds the scene, pictures and phase deadline. Gameplay input remains unavailable after Search.

Match checkpoint version 3 adds the winner, outcome time and history marker. Ticket 04 version-2 Search checkpoints upgrade without drawing new roles or placements. Lobby applies each assigned player's completed-match count and Seeker count once, including offline players. RoomStore commits this checkpoint with a uniquely keyed `match_results` row in one SQLite transaction. Failed writes publish nothing; retrying from committed state cannot award history twice. Abandonment still awards nothing. Result/history internals never enter recipient Views. `match.ended` announces the committed victory once in the live flow; Reveal expiry sends only `phase.changed`. Reconnect uses the current snapshot rather than replaying victory.

The connected Host can rematch only in `complete`, at the current revision with every configured seat occupied and connected. A rematch uses a fresh match ID, draws roles from updated history and resets pictures, readiness, placements and deadlines while preserving player IDs, join order, sessions and team sizes. Back to Lobby clears match state and retains history. Scoped command replies are persisted with the mutation; identical retries replay the original ack without drawing again or refreshing idle expiry. Changed payloads fail with `ID_CONFLICT`; fresh old-match actions and picture writes fail with `STALE_MATCH`. Host, phase, revision and roster failures leave the prior result intact.

The browser uses the existing Phaser scene through settlement and Reveal. Reveal groups only pictures containing survivors and shows the actual frozen silhouettes with the mockup's location rings. Two-picture grids use one row. Match pictures are released at completion; the same scene is reused on rematch. Delayed image decoding after victory cannot send readiness. HTML results offer Host actions or the guest waiting message; disconnected-roster rematches remain disabled.

## Fixtures and coverage

Fixture: `timed-finish-v1`. Fast two-seat traces use the explicit constant-zero draw; the six-seat privacy/history trace uses LCG seed **505**. Confirmation is at 3000 ms, Hiding ends at 93000, Search ends at 213000, settlement at 213150 and Reveal at 223150. The partial-readiness six-seat fixture adds the 10-second loading wait. Worker fixtures use controlled epoch time, synthetic guests, actual SQLite and platform randomness. Browser fixtures use eight isolated contexts across the two required layouts and run the real server clocks. No real guest credentials, room codes or private gameplay payloads are recorded in evidence.

- **U09:** Search and Reveal boundaries at −1/0/+1 ms, settlement at 149/150/151 ms, an old alarm, one history award, restore without redraw, version-2 migration, malformed outcome rejection, unauthorized/stale/interrupted rematch, fresh match state and Lobby return.
- **I07:** one SQLite result and history update across retries, duplicate and conflicting rematch commands, stale picture writes, retained results after Durable Object eviction, unchanged authenticated seats, both layouts and Lobby return. A SQLite abort trigger proves result/history rollback; subsequent production alarms commit and publish once. Broader crash windows, publication recovery and staging qualification remain ticket 14.
- **Protocol/GameClient:** strict rematch/return payloads and match scope, new end phases, shared winner state, readiness suppression after a delayed decode, image cleanup and the rematch intention's current revision.
- **Browser:** both layouts complete Hiding, Search, Reveal and rematch; survivor data, winner, guest/Host controls, unchanged seats and fresh match identity are verified. Desktop and touch layouts have no horizontal overflow.

## Visual comparison

References inspected: [Sketchbook guide](../../mockup/README.md), [Reveal](../../mockup/book-reveal.jpg), [results](../../mockup/book-won.jpg), and their matching scenes in `mockup/game.js` and `mockup/sketchbook.css`. The new screens reuse the original watercolor sheet, lake artwork, Caveat font, crown path, brush action, rust titles, ink text and guest/Host copy. Caveat's bundled license accompanies the font. Presets and body masks remain the ticket 04 prototype assets.

Playwright captures `test-results/ticket-05/{reveal,results}-{2,6}-{desktop,touch}.png` at **1366 × 768** and **375 × 812**; these generated synthetic-fixture images stay ignored and can be regenerated with `npm run test:e2e`. Comparison checks the watercolor frame, title/action hierarchy, responsive width, survivor grouping, location rings and Host versus guest controls. The first review found an empty second row for two pictures, an unnecessary retry button and generic captions; the final layout removes those gaps. A deterministic two-picture touch regression also caught the need to update Phaser FIT sizing with setGameSize and refresh a canvas revealed after hidden startup; it verifies the rendered aspect ratio and Back to Lobby control. The live server countdown replaces mockup Skip ahead. Actual prototype silhouettes replace the mockup's approximate white markers. Necessary timing and permissions follow the accepted contract; no ADR changes.

Existing home, Lobby, role draw, selection and playable HUD remain the earlier implementations. They still lack full Sketchbook visual parity, including the illustrated title composition, role cards, picker prints and in-play tools. Ticket 05 does not claim to retrofit those screens. Physical touch devices, Thai localization and assistive-technology review remain unqualified.

## Verification

Verification uses the final ticket working tree based on `80467dc`; the containing commit identifies the integrated revision.

| Check | Result |
| --- | --- |
| `npm ci` | Passed; 0 vulnerabilities |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm run test:unit` | 93 passed |
| `npm run test:worker` | 49 passed |
| `npm run build` | Passed; browser bundle and Worker deployment dry run |
| `npm run test:e2e` | 9 passed, including both full timed layouts and the focused touch regression |
| Relative links / diff whitespace | 109 links checked, no missing targets; diff whitespace passed |

Windows sandboxing required local loopback access for Worker/browser checks and permission to create npm workspace symlinks. Wrangler logs stay in ignored `.wrangler/logs`. Git's CRLF checkout initially failed Prettier; normalizing to LF introduced no unrelated content changes. One browser rerun failed during team-configuration setup while a build was running concurrently. The final run uses a stable artifact and explicitly checks the selected team radios before submission. The final build retains the existing Phaser chunk-size warning.

Remaining scope: guesses, Seeker victory and the inclusive final-tap receipt boundary are ticket 06; movement and paint are 07–08; Seeker disconnect grace is 13; broader recovery and completed-room closure are 14–15. No upload cleanup or admission/load qualification is claimed. No `.github/workflows/` automation exists, so a push to `main` must not be treated as evidence of staging deployment. No deployment or load test was run.
