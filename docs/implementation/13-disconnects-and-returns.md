# 13 Disconnects and returns

Branch: `feat/13-disconnects-and-returns`, based on `2823c4b`. Prerequisites: [02 Session safety](02-session-safety.md) and [06 Guesses](06-guesses-seeker-victory.md). The commit containing this record identifies the revision. Local verification does not qualify a public playtest.

Search now starts a private persisted Seeker grace deadline when its last ready Seeker disconnects or replaces their socket. The deadline is the earlier of Search expiry and 30 seconds after loss. Socket return alone does not cancel it; fresh picture readiness strictly before expiry does. Another ready Seeker prevents grace. A later loss starts a fresh window. Earlier expiry commits Hider victory and ten seconds of Reveal; a tie preserves ordinary Search settlement through the inclusive D + 150 ms receipt boundary. Original Search deadlines never change.

Existing picker appointment, selection waits, Host succession and offline Hider rules remain in use. Lobby now forwards Match's active `graceUntil` instead of replacing it with null, and the protocol accepts a nullable server timestamp. The existing selection timer displays picker return grace alongside the independent picture deadline. Locked-selection and appointment waits retain their original server countdowns. No new actions or accepted decisions were introduced; see the [wire contract](../architecture/api-design.md#disconnects-and-returns-ticket-13).

Fixtures: `returns`/`empty-returns`, constant draw **0.5**, Search at 93000 ms, original expiry at 213000 ms. Worker fixtures use disposable authenticated seats, actual socket frames, real Durable Object SQLite and controlled time at 1910000000000 ms; production role randomness is exercised by identifying assignments rather than assuming seat roles. New cases in `disconnects.test.ts`, `disconnects-protocol.test.ts`, `preset-selection.test.ts`, `private-hiding.test.ts` and `session-safety.spec.ts` cover both required layouts, boundary offsets −1/0/+1 ms, concurrent appointment returns, sole picker return at 135 s versus abandonment at 140 s, independent Host/picker transfer, one result/history update, offline catches, stopped movement with original switch arrival, fresh readiness, caught-return control denial and empty-match abandonment without history. Private checkpoints and role history remain off the wire.

The UI reuses the Sketchbook [picker and interruption scenes](../../mockup/README.md) and existing waiting/caught cards. Desktop and portrait browser captures are `test-results/ticket-13/{wait,caught-return}-{1366,375}.png`. Inspected the desktop/portrait captures against the existing watercolor paper, Caveat headings and responsive waiting/caught cards; text fits without horizontal overflow. Only countdown text changes; no new visual style or controls are introduced.

| Check | Result |
| --- | --- |
| `npm ci` | Passed; zero audit vulnerabilities |
| Unit | 239 passed across 40 files (`--maxWorkers=1`) |
| Worker | 92 passed across 12 files; real sockets and SQLite |
| Browser | 89 passed (7.9 minutes), including four ticket 13 desktop/portrait cases |
| Lint / typecheck | Passed |
| Build | Passed; production browser build and Worker deployment dry run |

No deployment, load test, capacity promotion or physical-device run is claimed. No staging automation exists under `.github/workflows`. Upload cleanup, broader crash/failure recovery, completed-room closure and admission remain tickets 14–17. Unrelated line-ending changes, mockups, archives and logs stay outside the commit.
