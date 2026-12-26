# 21 Package isolated staging

**Local dry run passed.** The containing commit identifies the revision. Browser SHA-256 on the local Windows build was `cf8760fa15a9404fec6a6d0cc0d566181564f26aeee5bca9f6b4e3124c109309`. Rebuild from a clean checkout with `npm run build:staging` and capture the emitted revision and digest together.

The package targets `brush-and-seek-staging.enezor0612.workers.dev` with previews disabled. It uses the pinned Wrangler declarative SQLite exports for RoomObject and AdmissionCoordinator. The package checks the exact target, guarded entry point, both local bindings, limits, cap of 12, and disabled starts and uploads. Three negative packaging fixtures rejected localhost, a placeholder hostname and a missing write allowance. Wrangler's dry run resolved the browser assets and both classes.

The local Worker suite covers unauthenticated static, API and socket requests with spoofed identity headers, a simulated authenticated configuration request and a rejected alternate origin. These tests do not prove a live Access policy or availability of the hostname.

No deployment, load run, DNS change or credential provisioning occurred. Follow [tester-only staging setup](../operations/deployment.md#prepare-tester-only-staging). Ticket 22 remains blocked by the [write budget](20-write-budget.md). Verify the actual account limits, authenticated socket upgrade, signed-out denial and both layouts before promoting anything.
