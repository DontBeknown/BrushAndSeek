# 18 Playtest verification

Branch `test/18-playtest-verification`, base `da937f9`; the containing commit identifies the final revision. Prerequisites are the [09 Pose](09-pose-changes.md), [10 transform](10-flip-spin.md), [11 switch](11-picture-switches.md), [12 cue](12-directional-sound-cues.md), [13 return](13-disconnects-and-returns.md), [14 recovery](14-checkpoint-recovery.md), [15 closure](15-room-closure.md), [16 upload](16-private-picture-uploads.md) and [17 admission](17-admission-abuse-limits.md) records.

**Release decision: HOLD.** Local verification and controlled load tooling are implemented. Staging, physical-device, provider-usage and rollback qualification remain incomplete. No staging target/budget was supplied; the user requested the remaining instructions at the end. Cap stays 12, uploads stay disabled, and no deployment or public promotion is claimed. There is no `.github/workflows` deployment automation in this checkout.

## Local combined scenario

`tests/e2e/playtest.spec.ts` runs both layouts concurrently on the same local Worker/browser build, with eight isolated guest contexts at desktop/portrait widths. The shared scenario creates the configured Lobby, selects synthetic presets, paints while moving, changes Pose, flips, spins, releases input, reconnects with confirmed paint and the original deadline, enters Search, switches pictures with a reconnect in transit, restores a Seeker with fresh readiness, misses, finds all Hiders, wins and starts a fresh-ID rematch.

Actual received socket frames are parsed and checked for pre-Search/unready Seeker targets and private checkpoint fields. Browser draws use production randomness; tests discover assignments from committed recipient views rather than depend on a particular role draw. Worker fixtures use controlled time 1910000000000 and the deterministic fixtures/seeds in prerequisite records. The 132-case Worker suite covers restart faults, mandatory commit failures, original deadlines, retained catches, no repeated history, closure and privacy. This is local recovery evidence; deployed recovery and rollback still need rehearsal.

The first combined run exposed a test attempting to paint before the scene became interactive. It now waits for an actual confirmed stroke before holding movement and paint. A brief continuous-input segment exercises all Hiders locally; the staging driver keeps that segment active through Hiding and repeats rematches in the same seats. The input client retains its 50 ms cadence; three pointer samples per iteration exercise painting while moving. This workload does not establish physical-device performance or maximum point throughput.

## Controlled driver

`npm run test:load -- --self-test` checks required controls and rejected configurations with no network access. `--dry-run` prints only the aggregate plan. Real runs require every argument below, including explicit acknowledgment that the HTTPS origin is controlled staging, complete 2/6-seat rooms within an explicit cap, a positive request budget, bounded duration and an initially absent stop-file path. There is no target or budget default. The driver rejects credentials/query/path in the target URL, local HTTP origins, runs above 900 seconds (300 above 60 players), partial rooms and plans without 20% budget headroom.

Example planning only; replace the invalid example origin and choose the budget from actual provider headroom before any real run:

```sh
npm run test:load -- --target https://staging.example.invalid --players 12 --cap 12 --room-size 6 --seconds 900 --request-budget 40000 --stop-file .wrangler/load-stop --ack-staging --dry-run
```

Create the stop file, press Ctrl+C, or send SIGTERM to stop. The monitor also closes browsers at the requested duration or 80% of the observed request budget; non-duration stops and scenario failures exit nonzero. After manual stop, inspect the run before manually removing the stop file. Output contains only aggregate counts, stop reason, elapsed time, guess wire round-trip median/p95, unanswered guesses and rejection counts by code. Rejections or unanswered guesses produce a nonzero exit. It excludes room codes, guest identifiers, URLs, cookies and gameplay payloads. Browser HTTP requests plus outgoing messages/20 are an estimate: provider-side alarms, coordinator work, CPU, SQL, image delivery and shared-account traffic require independent monitoring and a provider-side stop control. Guess wire round-trip ends at the received result, so it does not measure the first displayed frame required by the release gate.

Source limits remain enforced. Twelve players in two-player rooms create six rooms from one source and can hit the five-creation/minute limit; use an approved staggered-arrival run or separate controlled sources and record the shared-network result. Do not silently bypass the admission policy or increase public limits. Continuous-input staged load and stop behavior under a live remote workload have not been run.

## Evidence and open gates

UTC run date: 2026-12-26; tester: Codex local automation; fixture: synthetic presets v2, disposable guests; environment: Windows/local HTTPS Worker and Chromium, no Thai network or physical phone. No private gameplay evidence is committed.

| Check / gate | Result / evidence | Owner and next action |
| --- | --- | --- |
| Regression | 250 unit, 132 Worker and 92 browser regression cases passed on ticket 17; lint/types/build passed | Maintainer reruns affected checks after changes |
| Combined layouts | Passed; both layouts, 7 answers, 0 unanswered; wire p95 245.56 ms (not qualified) | Maintainer retains both-layout regression |
| Driver controls | 13 assert-based safety checks, shared-scenario import check and dry-run passed; zero network requests | Release owner rehearses stop controls in controlled staging |
| I04, I06–I09 | Local privacy, recovery, reservation and abuse coverage passed | Release owner repeats against deployed namespaces |
| Free-tier write gate | **Fails projection:** six-seat completion reserves 264,200 row writes versus documented 100,000/day | Persistence owner reduces durable write amplification and measures actual provider cost; retest both layouts and the 15-player-hour projection below 80% |
| Upload gate I05 | Local bounds/permissions pass; CPU/memory qualification unrun | Release owner runs adversarial WebP tests before enabling uploads |
| Capacity / device / latency | Unrun; no highest passing staging cap established | Release owner tests Android Chrome/iOS Safari in Thailand on Wi-Fi/mobile; records frame times, paint/move p95, remote movement, confirmed guesses and unanswered cases |
| Rollback / storage upgrade | Runbook reviewed; deployed rehearsal unrun | Release owner stops starts, checks class/schema compatibility, restores matched assets/code or forward-fixes, reconnects/finishes a room and preserves results |

## What the release owner must do

1. Resolve the write-cost failure first. Keep the real daily allowances in staging (`DAILY_WRITES=100000` in the documented free-tier model); the local 10,000,000 allowance is synthetic. Obtain measured request/duration/write deltas and prove the full daily workload stays below 80%. Do not qualify a free-tier release by raising the modeled allowance.
2. Provision a controlled staging origin with isolated RoomObject and AdmissionCoordinator namespaces, exact Origin, matching tested Worker/browser assets and real provider allowances. Deploy explicitly: merging main currently has no configured deployment automation. Keep `PLAYER_CAP=12` and `UPLOADS_ENABLED=false`.
3. Declare the target, allowed cap, per-layout request/provider resource budget, 900-second duration and stop file, plus a provider-side stop control and monitor. Dry-run the command first; then run both `--room-size 2` and `--room-size 6` at 12 players with approved source scheduling. Split quota days or reduce the approved schedule if combined headroom is insufficient. Capture aggregate results and the highest passing cap, not merely the attempted cap.
4. Exercise physical Thai devices/networks, decoder resource bounds before enabling uploads, deployed privacy/recovery and the [rollback procedure](../operations/deployment.md#recovery-and-rollback). Film paired screens for displayed latency. Record device/OS/browser/network/renderer, samples, median/p95, unanswered guesses, errors, quota before/after and a retest owner for each failure using the [release gates](../operations/test-plan.md#load-and-release-gates).
5. Keep promotion blocked until both layouts pass every gate on one revision. Retain the previous cap on any failure and append dated evidence/retest results here.
## Final local result

The combined case passed for both layouts (2.4 minutes), after an earlier passing 2.3-minute run. The final seven-guess sample had zero unanswered guesses, median wire round-trip **138.15 ms** and p95 **245.56 ms**. These are local automation/DevTools wire observations, not filmed first-visible-frame measurements; the small sample does not qualify latency. The observed p95 is above the 200 ms displayed-confirmation target and needs investigation/retest by the performance owner under the required device/network setup. Do not mark that gate passed.

There are 92 passing browser regressions plus this combined scenario, 250 unit cases and 132 Worker cases. Driver self-check: 13 safety assertions passed, shared scenario imports and polling work outside the test runner, and a 12-player/6-seat/900-second dry-run planned 24,000 request equivalents against a declared 40,000 budget without any network requests. No remote workload ran. Relative file/heading validation passed 242 links.

Windows branch checkout exposed Git CRLF conversion breaking Prettier after an otherwise passing run. A one-line `.gitattributes` now keeps text checkouts LF; only task files are staged, with unrelated user changes preserved. The clean install and final local check outcomes are appended below.
Final clean-install checks: `npm ci` passed with zero audit vulnerabilities; lint, complete typecheck, 250 unit tests, 132 Worker tests, browser build and Worker deployment dry run passed. The driver self-check passed again after installation. Existing large Phaser bundle and Worker listener-return warnings remain. No staging credentials, resource provisioning, deployment or load run was attempted.

## Staging checklist review

**Decision: HOLD** on game revision `9705a1e`. The staging smoke and qualification gates below require a deployed build and measured evidence.

Local verification used Node 26.13.1 and npm 11.20.0. The clean install, lint, typecheck, 257 unit tests, 133 Worker tests, 93 Chromium tests, browser build and local Worker packaging dry run passed. The load driver passed 13 self-checks. Both 12-player, 900-second layout dry runs estimated 24,000 request equivalents against the example 40,000 budget without contacting a staging target.

The local combined browser scenario passed for both layouts with synthetic presets v2 and production role draws. Seven guesses received replies, with zero unanswered. Wire round-trip latency was 139.69 ms median and 170.96 ms p95. The staging gate measures latency to the first visible confirmation on physical devices.

- [ ] **Write budget.** `completionCost(6, 4)` still reserves 264,200 row writes per six-seat Match against the documented 100,000 daily allowance. Reduce and measure writes, then verify that the 15 player-hour projection stays below 80% of every tracked allowance.
- [ ] **Staging configuration and packaging.** The checkout has only the local Wrangler config and no deployment workflow. Validate the staging config and dry run with a controlled HTTPS origin, isolated Durable Object namespaces, real provider allowances, `PLAYER_CAP=12` and `UPLOADS_ENABLED=false`. Follow the [deployment runbook](../operations/deployment.md#wrangler-configuration).
- [ ] **Deployed smoke, privacy and recovery.** Run the [staging smoke test](../operations/deployment.md#smoke-test-after-deployment), covering both layouts, exact Origin rejection, recipient-specific views, reconnect with the original deadline, and rematch with a fresh Match ID.
- [ ] **Controlled load and device checks.** Test 1 Seeker against 1 Hider and 2 Seekers against 4 Hiders in separate 12-player runs. Declare the staging target, budget, duration and stop controls first. Measure visible input and confirmation latency on physical Android Chrome and iOS Safari devices in Thailand. Record the highest passing cap and usage against the [release gates](../operations/test-plan.md#load-and-release-gates).
- [ ] **Rollback and storage recovery.** Rehearse the [rollback procedure](../operations/deployment.md#recovery-and-rollback) with deployed namespaces and verify that a recoverable room can finish with its committed state.
- [ ] **Upload enablement.** Keep uploads disabled until malformed WebP and decoder CPU and memory checks pass in staging. Preset matches can be tested while this gate is open.
