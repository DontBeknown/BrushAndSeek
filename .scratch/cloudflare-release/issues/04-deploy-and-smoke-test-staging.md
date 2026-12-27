# 04: Deploy and smoke-test staging

**What to build:** Deploy the tested main revision to guest staging and let testers finish both preset layouts.

**Blocked by:** 02 Fit the write budget (plan 20), 03 Package isolated staging (plan 21).

**Status:** in-progress. Private deployment from main `eb34b51` passed signed-out checks. The guest pilot supersedes that login requirement. Verify public access and room authentication separately. Protected CI remains open.

- Cloudflare Worker `brush-and-seek-staging` version `12f793f8-19ff-4edd-b477-aefe9e6d3cf6`. Initial locked version `285f8ece-1bd4-4278-9de6-ab322094de1a` had starts disabled. No prior playable version or rehearsed rollback.
- Browser SHA-256 `cf8760fa15a9404fec6a6d0cc0d566181564f26aeee5bca9f6b4e3124c109309`. SQLite RoomObject and AdmissionCoordinator, additive seats.input_page and input_pages from ticket 20. No explicit schema version.
- Manual Wrangler deployment after local checks. The browser suite passed 93 cases on the same browser artifact. All 150 Worker tests passed including signed, expired and wrong-audience Access assertions with local keys. Signed-out homepage, config and WebSocket upgrade returned 302 to the team login.
- First guest trial uses two isolated sessions and 30 seconds each for Hiding and Search. Six seats maximum, presets only. No load test or production promotion.

- [ ] Gate deployment on clean checks and protected staging credentials. Record version, assets, storage schema and previous working version.
- [ ] Verify exact Origin rejection, isolated seats, privacy, WebSocket replacement, recovery, rematch and retired picture URLs. Report failures and hold promotion.
