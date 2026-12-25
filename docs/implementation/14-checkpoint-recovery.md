# 14 Checkpoint recovery

Branch: `feat/14-checkpoint-recovery`, based on `68faed0`. Prerequisite: [06 Guesses and Seeker victory](06-guesses-seeker-victory.md). The commit containing this record identifies the revision. Local checks do not qualify a public release.

SQLite now records each successful checkpoint's server timestamp in an additive `checkpoint_at` column. Active Matches schedule a safety save no later than five seconds after the last successful commit, alongside existing gameplay/session alarms. Phase transitions, catches, results, role history and direct replies still commit before publication. The existing per-action and movement-tick commits remain: both required layouts measured **zero confirmed position/paint rollback** when restarting one millisecond before the next safety save. This is stronger durability than the permitted five-second rollback; it does not establish the projected write budget or capacity. Periodic saves stop once a winner is committed; Reveal and session deadlines remain scheduled.

Recovery stops stored continuous input before processing overdue deadlines. It preserves confirmed paint, accepted sequence numbers, placements, pending transitions, caught IDs, cooldowns and original deadlines. Hit history restarts at the recovery timestamp; guesses whose estimated scene precedes that boundary reject `TOO_LATE` without a miss penalty. No missing history or input is reconstructed, and missed sound cues remain suppressed. Hibernating sockets receive fresh recipient-specific Views after successful recovery; new sockets require fresh Seeker readiness as before.

Room saves expose a typed internal failure with the underlying cause retained privately. Failed mandatory writes roll back result/history/reply changes, publish no decision and retry after one second using the original gameplay deadlines. Socket failures close with 1011; HTTP storage failures use the existing generic 503 response. Startup recovery stays pending until a commit succeeds, so a failed constructor-time outcome can retry without breaking the event gate. The existing revision guard rejects delayed stale saves before changing seats or replies. Lobby restoration additionally rejects duplicate seat identities/order, invalid next join order, missing Hosts and inconsistent Match membership; the private recovery-history timestamp is validated from unknown.

Fixtures: pure `recovery` at constant draw **0.5**, Search start 93000 ms and expiry 213000 ms; Worker fixtures use disposable authenticated seats, controlled time 1910000000000 ms, actual SQLite and socket frames. Production role randomness is handled by reading assignments. `lobby-recovery.test.ts` covers recovery input/history, Search expiry −1/0/+1 ms, inclusive settlement and invalid checkpoints. New `checkpoint-recovery.test.ts` covers periodic saves, delayed older writes, both layouts before a save and after a catch/victory, privacy, zero confirmed rollback, stopped inputs and atomic phase/result/startup failure retries. Existing I06 failure injection continues to prove that an uncommitted catch is never announced. No wire payload or browser UI changed.

| Check | Result |
| --- | --- |
| `npm ci` | Passed; zero audit vulnerabilities |
| Unit | 244 passed across 40 files (`--maxWorkers=1`) |
| Worker | 101 passed across 13 files |
| Lint / typecheck | Passed |
| Browser | 89 passed (7.6 minutes) |
| Relative links / whitespace | 199 valid file/heading links; diff check passed |
| Build | Passed; production browser build and Worker deployment dry run |

No deployment, load test, cap promotion or physical-device run was performed. No staging automation exists under `.github/workflows`; a local merge/push is not a verified deployment. Room closure, upload cleanup and admission remain tickets 15–17. Existing unrelated edits, mockups, ZIP archives and logs stay outside this commit.
