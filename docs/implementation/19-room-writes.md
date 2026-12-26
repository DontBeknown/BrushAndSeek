# 19 Measure room writes

Baseline game revision `29bc84e`, local Worker SQLite, preset v2 fixture, server time 1,910,000,000,000 ms. Run `npm run test:worker -- apps/worker/test/write-cost.test.ts`. The fixture uses server role draws and selects every assigned Hider, so the measurement requires no fixed role seed.

During Hiding, each Hider sends one movement update with a completed paint dab every 50 ms for 20 updates. Wait for each acknowledgement, then replay one identical action at the final timestamp. Measure the room store's cumulative SQLite rows written before and after each interval.

| Layout | Updates | Active rows | Rows per update | Extra rows for one retry | Admission estimate for a default Match |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 Seeker, 1 Hider | 20 | 160 | 8 | 3 | 54,200 |
| 2 Seekers, 4 Hiders | 80 | 1,280 | 16 | 7 | 264,200 |

At this rate, 210 seconds of active input alone would write 33,600 or 268,800 rows. The six-seat projection exceeds even the existing reservation. These extrapolations exclude setup, coordinator traffic, separately fired alarms, extra retries, Search guesses, results and cleanup. They cannot establish a daily capacity or a Cloudflare bill.

Settlement currently saves a checkpoint and every retained seat before duplicate detection. An accepted action saves the room and seats again, plus the replay record and its index. Ticket 20 must measure improvements without weakening durable replies or admitting unsafe starts. Keep the staging hold and existing cap.
