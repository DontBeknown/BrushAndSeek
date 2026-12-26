# 03: Package isolated staging

**What to build:** Produce a deployable staging build with its own room storage, tester-only access and one exact browser origin.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Dry-run the browser and Worker bundle with both SQLite classes, migrations, real limits, cap 12 or lower and uploads off.
- [ ] Reject local or placeholder deployment targets and missing limits. Record revision and artifact digest without credentials.
