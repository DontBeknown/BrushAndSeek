# 15 Room closure

Branch: `feat/15-room-closure`, based on `64a59c2`. Prerequisites: [02 Session safety](02-session-safety.md) and [06 Guesses](06-guesses-seeker-victory.md). The containing commit identifies the revision.

The existing empty-room check now closes an unoccupied completed Match on entry or last disconnect, including while Host grace is pending. Hider victory keeps the original full ten-second Reveal; a timely return keeps the occupied result available. An empty Lobby still holds seats for five minutes. Closure remains a room lifecycle flag, not a gameplay phase.

SQLite commits the outcome and role history before cleanup, immediately revokes sessions and cached replies, and keeps the private closing checkpoint/result while release is pending. The alarm scheduler arms a one-second retry before calling the reservation-release hook with the stable room ID. After successful release, one transaction deletes result data, replaces private state with a closed tombstone and marks release complete. Cleanup increments revision so an older save cannot restore deleted state. Repeated callbacks skip completed release and leave no alarms. A failed disconnect save enters the existing recovery path on retry, reconciling surviving sockets before checking occupancy again. New and returning joins receive the existing `ROOM_NOT_FOUND` response.

Ticket 17's admission ledger does not exist yet. The small release hook therefore has no production reservation to release; its code comment identifies where ticket 17 must connect an idempotent coordinator. Worker fixtures model both successful release and a lost acknowledgment: several attempts produce one effective release, while admission stays closed and the committed outcome survives until acknowledgment. No new dependency, binding, public wire field or UI was added.

Fixtures use constant draw **0** in pure Match tests, and controlled time **1910000000000 ms** with assignment discovery in real Worker SQLite/socket tests. `timed-finish.test.ts` covers both required layouts, Reveal expiry −1/0/+1 ms, return during Reveal, direct Seeker victory, pending Host grace, repeated closes, release ordering/retry, failed disconnect persistence, private row deletion and exact closed-room errors. Existing `session-safety.test.ts` covers five-minute Lobby recovery and now checks completed release at closure.

| Check | Result |
| --- | --- |
| `npm ci` | Passed; zero audit vulnerabilities |
| Unit | 248 passed across 40 files (`--maxWorkers=1`) |
| Worker | 107 passed across 13 files |
| Lint / typecheck | Passed |
| Links / whitespace | 185 valid file/heading links; diff check passed |
| Browser | 89 full-suite cases passed (8.8 minutes); six reconnect cases passed after the final failure-recovery guard change |
| Build | Passed; production build and Worker deployment dry run |

No staging deployment, load or physical-device run was performed. The real reservation coordinator awaits ticket 17; private uploads await ticket 16. Existing mockups, archives, logs and unrelated edits remain outside this change.
