# 02 Session safety run record

## Scope and revision

Implementation: **02 Session safety**, direct prerequisite **01 Guest Lobby**. Date: 2026-12-21. Branch: `feat/02-session-safety`, based on foundation commit `28c962a`. The final ticket commit is the commit containing this record; use `git log -1 --format=%h -- docs/implementation/02-session-safety.md` to identify it without a self-referential hash.

Fixture: `guest-session-v2`; disposable guests and a controlled server clock. Seed: not applicable (no gameplay draws). The original mockups, archives and logs remain outside these commits. No remote, push, merge or deployment is assumed.

## Behavior

- A new connection supersedes the previous generation. Old input and close/error callbacks cannot evict the replacement. Authentication fails before replacing any socket. The replaced browser stops automatic retries and offers manual Resume here or a local Return to home.
- Durable Object alarms coalesce private warning, session expiry, Host grace, offline-seat and Empty Lobby deadlines. Duplicate and late delivery resolves the persisted deadlines, never a new duration from callback time. An unchanged alarm is preserved across hibernation.
- Idle warnings begin two minutes before the 30-minute deadline; absolute warnings begin ten minutes before the six-hour deadline. Automatic pings, sync, reads, roster traffic and reconnects never refresh idle time. Silent sockets expire without sending another frame. Only newly accepted explicit confirmation extends idle time; absolute expiry remains fixed.
- `session.stay` success and its original reply deadlines commit in one SQLite transaction. Retries after hibernation return the cached deadlines; they do not extend them twice. Expiry and current socket generation are checked before replay. Confirmation IDs conflict with other supported commands using the same ID.
- Warning banners preserve focus and announce a warning once. Countdown text is outside the live region. GameClient uses a monotonic clock anchored to server timestamps and the ping/pong exchange, rather than trusting the browser wall clock. Confirmation is disabled while pending and at expiry; pending confirmation is discarded on reconnect.
- Populated Lobbies hold offline seats for 30 seconds. Host succession follows original join order. Empty Lobbies protect every remaining seat for five minutes while Host grace proceeds independently. An HTTP seat lookup does not end recovery; only a valid socket reconnect does. Other offline seats then receive fresh 30-second seat grace without restarting Host grace.
- Voluntary Lobby departure atomically releases the seat, revokes its session and transfers Host to the earliest connected remaining player. A trailing socket close does nothing. Leaving the final seat closes the room. Empty recovery expiry removes all seats, session digests and confirmation replies, retaining only a closed-room tombstone to reject reopening.
- A rejected authorization clears the routed room's cookie, allowing a later explicit new join after release. Leave and guest JSON requests are bounded to 1 KiB before parsing.

## Persistence and compatibility

SQLite migration adds warning/expiry fields, a versioned private Lobby checkpoint and the confirmation reply table. Existing ticket 01 token digests and original idle/absolute deadlines are preserved. Join order is monotonically allocated and does not reuse a removed seat's number. Restoring a Lobby validates the checkpoint from `unknown`. Public views explicitly select roster fields and never serialize private deadlines, checkpoints or token digests.

Room rules own seat, Host and recovery deadlines; the Worker owns session authority, sockets, SQLite and alarm scheduling. There are no matches yet: phase-independent Host persistence during gameplay will be exercised when those phases exist. This increment changes no accepted ADR.

## Checks

| Check | Result |
| --- | --- |
| `npm ci` | Passed; 0 audit vulnerabilities |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed, including generated Worker types |
| `npm run test:unit` | 26 passed on final run |
| `npm run test:worker` | 32 passed on final run |
| `npm run build` | Passed; browser build and Worker deployment dry run |
| `npm run test:e2e` | 5 passed on final run |
| Documentation links / `git diff --check` | 66 relative links checked, no missing targets; diff check passed |

I01/I02 cases include stale generations and late closes, denied upgrade while another socket remains live, private warning boundaries, early confirmation, one durable confirmation across hibernation, silent idle/absolute expiry, expired-cookie recovery, rejected leave requests, empty recovery/newcomer rejection, original Host deadlines, atomic departure, actual private-row deletion on closure, and migration from the original SQLite schema. Pure rule tests exercise returns one millisecond before, at and after seat/Host expiry, late callbacks after a fresh grace period, recovery expiry and original deadlines restored from checkpoints. Browser cases exercise two tabs sharing one seat, manual takeover, returning home without revocation, leaving and cookie removal, warning focus, one confirmation and absolute countdown.

## Limits

No public deployment, load gate, physical-device or assistive-technology run is claimed. Full crash/failure recovery remains ticket 14; future gameplay combinations remain ticket 13. At ticket 02, the additional empty-room forced-eviction test stalled. Ticket 03 traced this to an unread HTTP response body in the fixture: draining the response completes the exchange, permits eviction and makes the original-deadline recovery scenario pass. See the [selection record](03-preset-selection.md). Live empty-room reconnect/expiry rules and hibernation/retry with active sockets remain covered.

Admission reservations and global budgets remain ticket 17. Room closure currently has no admission ledger to release; the local closed-room tombstone prevents reuse and retains no player/session data. Ticket 03 has not started.
