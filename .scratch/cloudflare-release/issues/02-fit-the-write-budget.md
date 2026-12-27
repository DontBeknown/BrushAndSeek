# 02: Fit the write budget

**What to build:** Let a preset Match finish within the real write allowance without losing confirmed actions on recovery.

**Blocked by:** 01 Measure room writes (plan 19).

**Status:** done for the private pilot. [Private pilot measurements](../../../docs/implementation/20-write-budget.md) cover all six timer and layout combinations.

- [x] Skip redundant room and seat writes. Replay a duplicate update between deadlines without any SQLite writes.

- [x] Measure both layouts at default and maximum durations. Include alarms, indexes, retries, coordinator traffic and cleanup.
- [x] Preserve stale-save rejection, atomic results and deduplication through eviction. Deny starts when projected usage crosses the configured threshold.
