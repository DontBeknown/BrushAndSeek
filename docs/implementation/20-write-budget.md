# 20 Fit the write budget
| 6 | 210 | 38,449 | 92 | 4,202 | 101,960 |
| 6 | 360 | 65,827 | 83 | 7,202 | 173,360 |

**Private pilot.** The first change removed redundant saves. The second packs movement replies into the seat update and reserves completion costs for the actual timers.

The [19 fixture](19-room-writes.md) on base `75ae8a0` measures real SQLite writes for one second of movement plus paint during Hiding. The regression test also clears the previous reply before retrying and requires an identical acknowledgement from the socket.

| Layout | Rows before | Rows after | Retry before | Retry after |
| --- | ---: | ---: | ---: | ---: |
| 1 Seeker, 1 Hider | 160 | 99 | 3 | 0 |
| 2 Seekers, 4 Hiders | 1,280 | 339 | 7 | 0 |

Skip the pre-action save between deadlines when no session warning or expiry is due. Preserve the five-second active Match checkpoint, deadlines, transactional replies and alarms. Update seat rows only when a mutable value changes, including transitions to and from null.

## Continuous input

The same one-second sample now costs 59 and 179 rows respectively. Successful Hider updates append replay data in the seat write that renews the idle deadline. Seal pages at 32 KiB and remove them on departure, Match replacement or room closure. Keep reading existing standalone replies. Test 20 replays the first and last of 160 drag actions after eviction and rejects conflicting retries.

Run `$env:FULL_WRITE_RUN='1'; npm run test:worker -- apps/worker/test/write-cost.test.ts -t "finish and clean up" --reporter=verbose` in a fresh PowerShell session. The normal suite sends one-second bursts every 30 seconds. The full run uses the same preset v2 clock and server role draw as ticket 19, one dab then continuous 20 Hz movement per Hider, one retry per Hider per second, a guess per Seeker and independent alarms through settlement and closure.

| Seats | Active seconds | Room writes | Coordinator writes | Alarm calls | Reserved writes |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 60 | 3,660 | 82 | 1,202 | 11,120 |
| 2 | 210 | 12,640 | 172 | 4,202 | 33,920 |
| 2 | 360 | 21,622 | 262 | 7,202 | 56,720 |
| 6 | 60 | 11,082 | 74 | 1,202 | 30,560 |

These are local SQLite cursor counts including index writes and cleanup. They exclude room schema initialization and separate alarm billing. See the [reservation model](../architecture/system-design.md) for headroom. The pilot budgets 70,000 writes, 70,000 requests and 9,000 GB-s per UTC day. Admission rejects projections at 90%, including outstanding holds. Start with two seats and 30 seconds per phase. Six seats at default or maximum timers are denied even on an empty budget.

Actual [Free usage](https://developers.cloudflare.com/durable-objects/platform/pricing/) includes other account traffic. Local counts cannot establish remaining quota, CPU limits, read costs, or [15-player-hour capacity](../operations/test-plan.md#load-and-release-gates). Keep public release on hold.
