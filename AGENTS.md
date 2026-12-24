# Brush & Seek agent guide

Brush & Seek is a 2D multiplayer browser game. Hiders paint their silhouettes to blend into four pictures. Seekers tap suspected hiding places. The first playtest targets Thailand, with 1 Seeker against 1 Hider and 2 Seekers against 4 Hiders as the required test layouts.

## Start here

Start with the [documentation index](docs/README.md) and [local setup](README.md). Tickets 01–11 have local implementations and [run records](docs/implementation/). Check the current checkout before assuming a script, deployment or passing suite exists.

1. Use [context.md](docs/game/context.md) for domain terms in code, tests and UI. Keep Lobby seats, players, rooms and matches distinct.
2. Find the requested ticket in [Ticket order](docs/development/implementation.md#ticket-order). Check its **Blocked by** column and read the direct prerequisites’ run records. Ticket numbers identify work and do not require sequential execution.
3. For tickets 12–18, follow the [ticket guides](docs/development/implementation.md#ticket-guides). **Read** links to the relevant specs. **Edit** identifies files and responsibilities. **Test** names suites and expected outcomes. Paths start at the repository root. Check whether a file marked **new** has since been added before creating it.
4. Check the [integration checkpoints](docs/development/implementation.md#integration-checkpoints) and [definition of done](docs/development/implementation.md#definition-of-done). Keep rules, wire examples, fixtures and tests in sync. Record changes to accepted decisions in [docs/adr](docs/adr/). Flag unresolved conflicts that affect the task and explain any assumption.

## Where to look

| Task | Read |
| --- | --- |
| Player experience, team sizes, victory and open playtest questions | [Game design](docs/game/game-design.md) |
| Role weights, movement, masks, paint and transforms | [Game mechanics](docs/game/game-mechanics.md) |
| Phase permissions, disconnects, timers and ties | [State machine](docs/game/state-machine.md), especially [deadline priority](docs/game/state-machine.md#deadline-priority) |
| Runtime ownership, persistence, recovery, latency and capacity | [Architecture](docs/architecture/architecture.md) and [System design](docs/architecture/system-design.md) |
| Browser state, rendering, controls and design rationale | [Client architecture](docs/architecture/client-architecture.md) and [Design decisions](docs/architecture/design-decisions.md) |
| Browser UI and interaction changes | [Existing mockup UI](docs/development/implementation.md#use-the-existing-mockup-ui) and [UI parity tickets](docs/implementation/mockup-ui.md) |
| HTTP, WebSockets, authorized views, sessions and uploads | [API design](docs/architecture/api-design.md) and [Security](docs/operations/security.md) |
| Workspace layout, dependencies and naming | [Project structure](docs/development/project-structure.md) and [Implementation conventions](docs/development/implementation.md#coding-conventions) |
| Acceptance cases, rollout and rollback | [Test plan](docs/operations/test-plan.md) and [Deployment](docs/operations/deployment.md) |

## Keep responsibilities separate

Follow the accepted decisions on [server validation](docs/adr/0001-server-validates-gameplay.md), [one SQLite-backed Durable Object per room](docs/adr/0003-durable-object-per-room.md), [Phaser](docs/adr/0004-phaser-game-client.md) and [predefined UV maps](docs/adr/0006-predefined-uv-mapping.md). The [PixiJS](docs/adr/0002-pixijs-rendering.md) and [per-part paint](docs/adr/0005-body-part-paint.md) decisions are superseded.

The strict TypeScript workspaces allow these imports through public package entry points.

| Workspace | May import | Owns |
| --- | --- | --- |
| `apps/web` | protocol, geometry | GameClient, GameStore, transport, HTML/CSS menus and HUD, one Phaser GameplayScene |
| `apps/worker` | protocol, match | Cloudflare routing, seat authentication, serialized room events, SQLite, alarms and admission |
| `packages/match` | geometry | Lobby and Match rules, deadlines, hit history, recipient views and private checkpoints |
| `packages/geometry` | No workspace dependencies | Hip Anchor transforms, bounds, masks and pose maps. Keep rendering assets out of Worker bundles. |
| `packages/protocol` | No workspace dependencies | Runtime wire schemas, public types and errors |

Parse external data from `unknown`, infer wire types from schemas and handle variants exhaustively. Distinguish picture coordinates, body coordinates and CSS pixels. Use `At` or `Until` for server timestamps and `Ms` for durations. Keep fast tests beside their modules, e.g. `role-draw.test.ts`.

## Rules to preserve

- **Time and authority.** Inject server time and randomness into Match. Submit receipt time and the event together so Match resolves deadlines in order. At Search expiry D, the estimated tap must precede D. Process eligible receipts through D + 150 ms before closing settlement. Measure rewind from receipt separately and never add the allowances.
- **Privacy.** Authenticate the room-scoped guest cookie, check exact Origin on writes and upgrades, and reject stale socket generations and match IDs. Build snapshots, deltas and replay for each recipient. Seekers preload backgrounds only. Release live Hider data only to ready Seekers during Search. Apply settlement and Reveal permissions separately. Never send private checkpoints.
- **Retries and recovery.** Commit mandatory changes before publication. Reject stale saves, deduplicate actions and commit results and role history atomically once. Abandonment adds no history. Rematches use fresh match IDs. Restore original deadlines on recovery.
- **Client input.** HTML and Phaser share GameClient's store. Send guesses immediately. Combine active movement and paint in one sequence per Hider per match, at most once per 50 ms. Flush the final stop and stroke, then stay silent. Sync on a sequence gap. Discard stale input on reconnect.
- **Paint and hits.** Replay ordered strokes using the confirmed drawing Pose and match-pinned UV map version. Share one 512 × 512 texture per Hider across five Poses and both views. The server tests historical binary silhouettes and resolves frontmost direct hits before touch tolerance.
- **Wire contracts.** When changing actions or events, update [API design](docs/architecture/api-design.md), `packages/protocol/src/index.ts` and protocol fixtures together. Cover replies, rejections, recipient-specific updates and reconnect behavior.

## Git commits and branches

Check that Git is initialized, inspect the current branch and working tree, and preserve unrelated changes before starting. Do not assume a remote or branch exists. This guide does not require initializing Git for a documentation edit.

- **Branches.** Use `main` as the integration branch. Create short-lived branches from the latest available `main`, with one ticket or focused change per branch. Use `<type>/<ticket>-<short-description>` for implementation tickets, such as `feat/01-guest-lobby`, or `<type>/<short-description>` for unticketed work, such as `docs/git-conventions`. Use lowercase kebab-case. Branch types are `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build` and `ci`. Merge completed task branches directly into `main`; no long-lived `develop` branch is required.
- **Commits.** Use Conventional Commits: `<type>(<optional-scope>): <description>`. Use the branch types above, plus `perf` and `revert` where appropriate. Write a concise, imperative description without a trailing period. Prefer domain or workspace scopes such as `lobby`, `match`, `web`, `worker`, `protocol` or `geometry`. Examples: `feat(lobby): restore guest seats on reload`, `fix(worker): reject stale socket generations`, and `docs: document Git conventions`.
- **Scope and traceability.** Keep each commit focused and include related specs, fixtures and tests together. Reference the relevant implementation ticket in the commit body, for example `Implementation: 01 Guest Lobby`. Mark breaking changes with `!` after the type or scope and explain the impact and migration in a `BREAKING CHANGE:` footer.
- **Integration.** Do not open or attempt to create a pull request. Once all applicable local checks below pass, or all required GitHub Actions checks pass for the current revision, commit the task changes and merge the task branch directly into local `main` without asking for further confirmation. Prefer a fast-forward merge when possible. When a remote is configured, fetch its latest `main` before integration, preserve remote changes, and push the updated `main`. This is standing authorization for these routine commits, merges and pushes. When no remote is configured, complete the integration locally. Resolve merge conflicts and any known failing required checks before merging. Report the behavior changed, ticket, revision, checks run and any gaps in the final response. A merge to `main` is the documented staging deployment trigger in [Deployment](docs/operations/deployment.md#cicd); verify that automation exists before relying on it.
- **History and user work.** Review the diff and stage only files belonging to the task. Never commit credentials or private gameplay data. Do not discard unrelated edits, rewrite shared history or force-push without explicit authorization. The integration rule above authorizes routine commits, branch pushes and merges after passing checks; other Git actions still require task authorization.

## Verify changes

Start with a failing example at the public interface. Cover success and rejection or interruption. Use seeded draws and controlled time. Check timed boundaries one millisecond before, at and after expiry. Inspect actual socket frames for privacy, exercise SQLite in the Worker runtime and use isolated browser contexts for different players.

For docs-only changes, check relative links, heading anchors, referenced paths and consistency with the affected specs. For implementation changes, run the applicable checks from the repository root using the versions in [local setup](README.md#run-locally).

```sh
npm ci
npm run lint
npm run typecheck
npm run test:unit
npm run test:worker
npm run build
npm run test:e2e
```

Report the revision if available, fixture, seed, relevant test IDs, checks run and gaps. Keep credentials, room codes, private pictures and gameplay payloads out of logs and evidence.

Use presets until bounded WebP validation passes staging checks. Run load tests only against an explicit staging target with a budget and stop control. Keep the last passing player cap until both layouts pass the [release gates](docs/operations/test-plan.md#load-and-release-gates).
