# Brush & Seek deployment runbook

**Proposed first playtest deployment.** One Cloudflare Worker serves the built browser, routes HTTPS and upgrades WebSockets on one origin. Each lobby uses one SQLite-backed RoomObject across rematches. A separate AdmissionCoordinator serializes capacity reservations. See the [architecture](../architecture/architecture.md), [workspace plan](../development/project-structure.md) and [release tests](test-plan.md).

Ticket 01 now includes local Wrangler configuration, browser builds and automated checks; see [README.md](../../README.md). Ticket 21 adds a [staging package](../implementation/21-staging-package.md). Live release jobs and production configuration remain proposed. No deployed Cloudflare resources, credentials or release workflows are included.

## Environments

| Target | Isolation | Use |
| --- | --- | --- |
| Local | Local Wrangler runtime, disposable SQLite, synthetic guests and local HTTPS | Daily development, integration tests and failure injection. No production bindings. |
| Staging | Separate Worker name and origin, own RoomObject and coordinator namespaces | Smoke tests, migration rehearsals and scheduled load runs. Start at 12 seats. |
| Production | Dedicated Worker name and origin, isolated namespaces, protected release credentials | Start with internal access. Admit 30 public players only after controlled qualification, then 60 after the next passing stage. |

Keep browser and Worker on the same origin in each environment. Restrict staging to testers and the load driver. Configure one exact allowed origin per environment. Disable unused preview routes and prevent staging credentials from reaching production.

Separate namespaces isolate game data. If environments share a Cloudflare account, budget their combined usage. Deduct a staging allocation from production headroom before testing. Two isolated coordinators cannot enforce a shared account limit independently.

## Wrangler configuration

Use one complete config per target under `apps/worker/`. Reserve `wrangler.jsonc` for local development, with `wrangler.staging.jsonc` and `wrangler.production.jsonc` for releases. Keep scripts explicit about the config path. This avoids depending on binding inheritance across [Wrangler environments](https://developers.cloudflare.com/workers/wrangler/environments/).

### Prepare tester-only staging

Run `npm run build:staging` at the repository root. It checks [the staging config](../../apps/worker/wrangler.staging.jsonc), prints the source HEAD and browser digest, then runs Wrangler in dry-run mode. It never deploys. Local and staging storage are separate. The staging entry point guards all requests, including static files.

1. In **Workers & Pages**, verify the account subdomain is `enezor0612.workers.dev`. The staging Worker name gives the exact hostname `brush-and-seek-staging.enezor0612.workers.dev`. No custom domain or DNS change is required for [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/).
2. In **Zero Trust → Access → Applications**, add a **Self-hosted** application for this exact public hostname with no path restriction. Allow only intended testers. Follow [hostname-based Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/). Worker-level policies block WebSocket upgrades. Never bypass Access or trust a client-supplied identity header.
3. Verify the intended account through `npx wrangler whoami` after local sign-in with `npx wrangler login`. Keep authentication details private. Check account limits and outstanding usage before allocating a budget.
4. Run the local checks before publishing tested main with `npx wrangler deploy --config apps/worker/wrangler.staging.jsonc`. The private pilot permits six players and allocates 70,000 requests, 70,000 writes and 9,000 GB-s daily. Start with two players, 30 seconds each for Hiding and Search. Keep uploads off through ticket 25.
5. Verify signed-out denial and authenticated WebSocket upgrades before inviting testers. The Static Assets router drops `ctx.access`, so [validate the signed assertion](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) against the pinned team issuer, application audience and rotating public keys. If recreating the Access application, update [staging](../../apps/worker/src/staging.ts) and [its test](../../apps/worker/test/staging.test.ts) together.

### Worker configuration checks

- Export the Worker request handler and both named classes from `src/index.ts`. Validate string flags and integer caps at startup. Fail closed on missing or invalid configuration. Use [Worker-first routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/) for the protocol paths. An unknown protocol route must return a JSON error, never the browser shell.
- Use the [declarative class exports](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/) supported by the pinned toolchain. Check the installed Wrangler schema before deploying. Do not combine this declaration with the legacy migrations array. Keep class names and namespaces stable across releases.
- Resolve room IDs consistently through `ROOMS`. Use one stable coordinator key per environment through `ADMISSION`. Reserve capacity at join and match start, including rematches. Reconnects reuse seats. Never call the coordinator for each stroke.
- For local use omit remote routes and set the allowed origin to the actual local HTTPS origin. For production change the Worker name, route, origin, environment and approved cap together. Compare resolved bindings before deployment.
- Serve static presets and versioned pose assets from the browser build. Preserve previous UV map versions while a live or recoverable match references them. Keep uploads and SQLite checkpoints outside the static directory.

## Credentials and data safety

Use the [Cloudflare CI authentication guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) when provisioning `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Store them in protected environment settings. Use narrowly scoped deployment tokens for each target. Restrict route changes to the intended zone. Keep deployment credentials out of Worker runtime variables, browser builds, repository files and untrusted pull requests.

Enforce the [security design](security.md) before opening access. Check Origin, secure guest cookies, socket replacement and private picture headers on the deployed hostname. Start with presets only. Enable uploads after bounded WebP decoding passes malformed-input, CPU and memory checks in staging. If validation fails, keep uploads disabled and continue testing presets.

### Storage upgrades

1. Maintain a schema version inside each room and coordinator database. Class registration and application table upgrades are separate operations.
2. On first access, before accepting input, apply incremental changes transactionally and update the schema version. Reopening the same version must be safe. Prefer additive changes readable by the preceding build.
3. Rehearse a fresh database, an existing active match, an interrupted upgrade and a second activation in staging. Load the latest checkpoint and resolve elapsed deadlines before accepting actions. Keep result recording and role increments atomic.
4. On failure, prevent writes to the affected room, report a redacted error and preserve its data. Never delete a namespace to fix a migration. Delay destructive schema changes until older readers and recoverable snapshots are retired.

## CI/CD

Proposed GitHub Actions jobs use the [root scripts](../development/project-structure.md#build-order-and-checks). Run from the repository root unless indicated. Pin the toolchain and workflow actions. Serialize releases per environment so an older build cannot overtake a newer one.

| Trigger | Job | Required outcome |
| --- | --- | --- |
| Task branch, before direct merge to main | Install from lockfile, lint, check imports and types, run unit and Worker suites, build web, run local browser tests and dry-run bundle | All checks pass without deployment credentials. Validate both release configurations. |
| Merge to main | Deploy the tested revision to staging and run smoke tests | Record commit, Worker version, asset digest, schema version and smoke outcome. Block promotion on failure. |
| Protected release | Verify staging evidence and approved cap. Deploy the same source, lockfile and browser artifact with production configuration. | Confirm production origin and bindings before publishing. Smoke test and observe a complete match before widening access. |
| Manual qualification | Run [load and mobile checks](test-plan.md#load-and-release-gates) with a declared budget | Record highest passing cap separately from peak attempted load. |

### Proposed commands

After scaffolding, run the following checks in order. Stop on any nonzero exit. The browser suite should start its own local Worker against the built assets.

```sh
npm ci
npm run lint
npm run typecheck
npm run test:unit
npm run test:worker
npm run build
npm run test:e2e
npm run build:staging
```

Run only the selected release job from `apps/worker/` with the corresponding credentials. Staging uses `npm exec -- wrangler deploy --config wrangler.staging.jsonc`. The protected production job uses `npm exec -- wrangler deploy --config wrangler.production.jsonc`. Capture the deployed version ID. A successful dry run verifies packaging only.

### Smoke test after deployment

1. Fetch the home page, a preset and the pinned pose assets. Verify TLS, expected origin and JSON errors under `/api/v1`.
2. Create a disposable room. Join from a second browser context, upgrade both sockets and verify the first authorized snapshots. Reject a wrong-origin upgrade.
3. Play a preset match through Hiding, readiness, Search and a confirmed catch. Reconnect one seat. Verify unchanged deadlines and no early Hider data.
4. Rematch with the same room and fresh match ID. Check that the old picture route fails. If uploads are enabled, verify one valid upload and one invalid replacement in staging.
5. Release test seats and verify cleanup, error counts and capacity recovery. Store redacted pass/fail evidence only.

## Monitoring and incident response

Use [Worker metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/) alongside room counters and client timing samples. Reconcile with [Durable Object accounting](https://developers.cloudflare.com/durable-objects/platform/pricing/). Raw incoming message counts and request equivalents differ. Budget connections, alarms, coordinator activity, CPU, duration, storage, reads, writes and picture delivery.

| Signal | Trigger | Response |
| --- | --- | --- |
| Daily usage | Any estimate reaches 80% | Restrict starts. Reserve only if projected totals including active matches stay below 90% for every allowance. Stop discretionary tests. |
| Capacity | Any estimate reaches 90%, or reservation state is unavailable | Block starts and rematches. Prioritize active games, reconnects and cleanup. Reconcile after the 00:00 UTC reset (07:00 Thailand). |
| Player experience | p95 local feedback over 33 ms, remote movement over 150 ms or confirmed guesses over 200 ms | Hold cap increases. Separate cold starts, devices and networks. Compare with the last passing build. |
| Integrity | Any leaked private view, repeated result or lost committed catch | Stop new starts, isolate affected traffic and investigate immediately. Disable the affected path if privacy is at risk. |
| Reliability | Repeated failed checkpoints, increasing cleanup backlog, decoder failures or a reconnect spike after deployment | Check the release version and storage health. Disable uploads for decoder faults. Revert or repair the release if correlated. |

Retain detailed diagnostics for at most 24 hours and then keep aggregates only. Record operation, code, size bucket, time and short-lived correlation ID. Exclude cookies, room codes, full URLs, names, picture bytes, positions and strokes. Check automatic access logs and trace retention before enabling them. Leave detailed collection disabled if these controls cannot be met.

## Recovery and rollback

1. Record the failing version, last passing build and schema versions. Set `STARTS_ENABLED=false` through a reviewed configuration deployment if admission needs to stop. Keep existing rooms reachable. Configuration flags in this proposal take effect on deployment.
2. Check [Cloudflare rollback restrictions](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/). A Durable Object class lifecycle change can block rollback. Verify older code can read current rows, snapshots and pose assets. A code rollback does not reverse SQLite writes.
3. If compatible, restore the previous tested Worker and matching browser assets. Verify admission flags and cap again. If incompatible, ship a forward fix retaining the current bindings and schema. Preserve committed results.
4. Reconnect a test room, check remaining time, replay paint, finish a match and inspect quota headroom. Restore starts at the last passing cap only after smoke tests and monitoring recover. Record the incident and add a regression case to [test-plan.md](test-plan.md).
