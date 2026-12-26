# 08: Release preset matches

**What to build:** Promote the tested preset build to a protected production target at the last passing cap.

**Blocked by:** 05 Rehearse rollback (plan 23), 06 Qualify player capacity (plan 24).

**Status:** ready-for-agent

- [ ] Require evidence for the same revision and artifact, separate production storage, a controlled origin and a recovery plan. Keep uploads off unless separately qualified.
- [ ] Smoke-test both layouts, monitor quotas and rehearse a stop on failed checks. Record release version and rollback owner.
