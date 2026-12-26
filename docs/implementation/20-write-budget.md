# 20 Fit the write budget

**In progress.** The first change removes redundant saves. It does not qualify staging or change admission.

The [19 fixture](19-room-writes.md) on base `75ae8a0` measures real SQLite writes for one second of movement plus paint during Hiding. The regression test also clears the previous reply before retrying and requires an identical acknowledgement from the socket.

| Layout | Rows before | Rows after | Retry before | Retry after |
| --- | ---: | ---: | ---: | ---: |
| 1 Seeker, 1 Hider | 160 | 99 | 3 | 0 |
| 2 Seekers, 4 Hiders | 1,280 | 339 | 7 | 0 |

Skip the pre-action save between deadlines when no session warning or expiry is due. Preserve the five-second active Match checkpoint, deadlines, transactional replies and alarms. Update seat rows only when a mutable value changes, including transitions to and from null.

## Remaining gate

[Cloudflare's Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) lists 100,000 SQLite rows written per day on Workers Free. Confirm the target account and other usage before allocating a staging budget.

The six-seat sample projects to 71,190 rows over 210 active seconds and 122,040 over 360 seconds. At the same continuous rate, 15 player-hours across six-seat rooms would use 3,051,000 room writes. These projections exclude setup, coordinator usage, results and cleanup. They cannot justify lowering the reservation or promoting a cap.

Measure complete default and longest rounds in both layouts, including independent alarms, guesses, retries, eviction and cleanup. Account for coordinator writes and the UTC boundary. Verify the [release thresholds](../operations/test-plan.md#load-and-release-gates) against the real account allowance. Further work must address per-input checkpoint and replay writes while preserving mandatory commits and deduplication. Keep rejecting starts that cannot be covered.
