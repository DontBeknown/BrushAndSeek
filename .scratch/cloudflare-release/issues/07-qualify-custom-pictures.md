# 07: Qualify custom pictures

**What to build:** Allow private uploads only where the staged decoder and access controls have passed.

**Blocked by:** 04 Deploy and smoke-test staging (plan 22).

**Status:** ready-for-agent

- [ ] Measure CPU and peak memory on valid, malformed, oversized and concurrent WebP inputs. Verify picker-only writes and no cross-room reads.
- [ ] Verify cleanup after rematch and closure, disable uploads on failure and confirm preset games still work.
