# 06: Qualify player capacity

**What to build:** Determine the safe player cap from both room layouts on one staging revision and real target devices.

**Blocked by:** 04 Deploy and smoke-test staging (plan 22).

**Status:** ready-for-agent

- [ ] Require an explicit controlled target, player cap, duration, request budget and stop control. Enforce stop conditions and record quota deltas.
- [ ] Measure Thai network latency, frame times, privacy, retries and unanswered actions. Retain the previous cap unless both layouts pass.
