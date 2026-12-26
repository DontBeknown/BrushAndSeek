# 02: Fit the write budget

**What to build:** Let a preset Match finish within the real write allowance without losing confirmed actions on recovery.

**Blocked by:** 01 Measure room writes (plan 19).

**Status:** ready-for-agent

- [ ] Remove redundant writes and measure both layouts at default and maximum durations. Include alarms, indexes, retries, coordinator traffic and cleanup.
- [ ] Preserve stale-save rejection, atomic results and deduplication through eviction. Deny starts when projected usage crosses the configured threshold.
