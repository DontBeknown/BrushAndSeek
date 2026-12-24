# Brush & Seek project structure

**Implementation layout for the first playtest.** Ticket 01 establishes `apps/web`, `apps/worker`, `packages/protocol`, `packages/match` and the root verification tooling. The rest of the tree below remains proposed and is added with its first caller. The browser and Worker ship together, while Lobby and Match rules run independently in tests. See [local setup](../../README.md).

## Stack

| Area | Choice | Reason |
| --- | --- | --- |
| Browser | Native HTML/CSS, TypeScript, Phaser and Vite | Keep menus, forms and HUD accessible. One [GameplayScene](../architecture/client-architecture.md) retains textures across phases. Vite emits static assets. |
| Server | Cloudflare Worker, WebSockets and SQLite-backed Durable Objects | Serialize decisions inside [one room per lobby](../adr/0003-durable-object-per-room.md). Keep temporary pictures and checkpoints local to that room. |
| Protocol | JSON over HTTPS and WSS, raw WebP for uploads, Zod for runtime schemas | Infer TypeScript wire types from the validators used at both ends of the [v1 contract](../architecture/api-design.md). |
| Tooling | npm workspaces, strict TypeScript, ESLint, Wrangler | Use one lockfile and pin the Node LTS release and npm version in the root toolchain. Generate Worker binding types from configuration. |
| Verification | Vitest, Cloudflare Workers Vitest integration, Playwright and a scripted WebSocket driver | Exercise deterministic rules, real storage behavior, browser interaction and concurrent rooms separately. |

Phaser and the [versioned pose maps](../adr/0006-predefined-uv-mapping.md) are accepted decisions. Ticket 01 pins npm, Vite, Zod and the testing tools in the workspace manifests and lockfile. Ticket 04 adds the geometry workspace, Phaser 3.90.0 and the gameplay directory. Geometry owns five versioned prototype masks and placement bounds; Ticket 08 adds v1 prototype UV paint maps and deterministic dab replay in `geometry/src/paint.ts`. Later-ticket directories remain deferred.

Ticket 06 adds binary-mask distance tests in `geometry/src/hit-mask.ts`, hit resolution in `match/src/guesses.ts`, and socket-generation timing observations in `worker/src/room/guess-timing.ts`. Geometry remains independent of rendering assets and Worker APIs; Match owns target eligibility and priority.

Ticket 08 adds fragment validation and ordered history in `match/src/paint.ts`, runtime wire schemas in protocol, and `web/src/gameplay/paint-gesture.ts` and `paint-panel.ts`. GameplayScene owns one atlas and a cached display surface per visible Hider, shared by the main picture and the enlarged panel. GameClient combines predicted paint with movement in its existing sequence and discards pending paint on sync or reconnect.

Ticket 09 adds `match/src/poses.ts`, pending Pose deadlines, discrete historical masks and the `hider.pose` contract. The browser exposes the five-Pose selector in the existing tool sheet. Painting uses inverse UV footprints so another Pose can read every covered texel without white sampling gaps.

## Proposed repository

Ticket 07 adds swept Hip Anchor movement in `geometry/src/movement.ts`, server input/history in `match/src/movement.ts`, and captured keyboard/pointer controls in `web/src/gameplay/hider-controls.ts`. GameClient owns cadence and prediction; Match owns sequence acceptance, server integration and historical hits. Worker continues to publish recipient-specific replacement Views.

```text
BrushAndSeek/
├── README.md                     Local setup and current implementation status
├── AGENTS.md                     Contributor instructions
├── docs/
│   ├── README.md                 Documentation index and reading paths
│   ├── game/                     Product, glossary, game rules and phases
│   ├── architecture/             Runtime, client, API and design rationale
│   ├── development/              Implementation plan and project structure
│   ├── operations/               Security, testing and deployment
│   ├── adr/                      Decisions and superseded alternatives
│   └── implementation/           Ticket run records and verification limits
├── package.json                  Private workspace and root scripts
├── package-lock.json
├── tsconfig.base.json            Strict options, platform libraries set per project
├── apps/
│   ├── web/
│   │   ├── index.html
│   │   ├── public/presets/       Static, approved backgrounds
│   │   ├── src/
│   │   │   ├── main.ts           Compose browser dependencies
│   │   │   ├── client/           GameClient, GameStore, prediction and recovery
│   │   │   ├── transport/        HTTP, socket and reconnect adapter
│   │   │   ├── ui/               HTML screens, HUD and session warnings
│   │   │   └── gameplay/         Phaser scene, controls, audio and texture cache
│   │   └── dist/                 Generated static output
│   └── worker/
│       ├── wrangler.jsonc
│       ├── src/
│       │   ├── index.ts          Route requests and export both object classes
│       │   ├── room/             RoomObject, sessions, timers and connections
│       │   ├── storage/          SQLite adapter, schema upgrades and checkpoints
│       │   ├── pictures/         Upload validation, decoder and authorized reads
│       │   └── admission/        AdmissionCoordinator and reservation ledger
│       └── test/                 Runtime integration tests
├── packages/
│   ├── protocol/src/             Wire schemas, errors and public view types
│   ├── geometry/src/             Pose definitions, masks, transforms and UV data
│   └── match/src/                Lobby, Match, rules, history and private state
├── tests/
│   ├── fixtures/                 Synthetic pictures, action traces and old snapshots
│   ├── e2e/                      Isolated browser sessions
│   └── load/                     Room driver and aggregate reports
└── .github/workflows/            Proposed CI and protected releases
```

Give each workspace its own package.json and tsconfig.json. Put fast tests beside their module. Expose each package through its public entry point. Keep generated builds, local SQLite data, credentials, uploads and browser traces out of source control.

## Dependency rules

An arrow means the module on the left can import the module on the right. Network traffic between applications never requires importing the other application.

```text
web    -> protocol, geometry
worker -> protocol, match
match  -> geometry
protocol and geometry -> no other workspace packages
```

- **Web** owns Phaser and DOM objects. UI and gameplay subscribe to the same GameStore. Both submit intentions through GameClient. Neither opens a socket or advances the match clock.
- **Worker** translates validated wire messages into authenticated actions and maps authorized results back to wire schemas. Keep cookies, WebSocket generations, alarms, SQL and provider bindings here.
- **Match** owns the [state machine](../game/state-machine.md), role history rules, placement, movement, ordered strokes, hit history, cooldowns, timers and victory. Its private checkpoint includes data a Seeker must never receive. No browser, network, SQL or Worker imports.
- **Geometry** owns coordinate transforms, Hip Anchor math, binary masks, interpolation and five pose maps. Pin the data version per match. Use separate public entry points for shared math and client-only texture data so Worker bundles omit rendering assets.
- **Protocol** validates structure, ranges and versions. Match decides whether an otherwise valid action is legal now. Keep private snapshots outside this package.

Enforce the graph with workspace dependencies, package exports and restricted-import lint rules. Fail CI on cross-application imports, deep imports into another package or platform globals in match. Compile web with DOM types and worker with generated runtime types.

## Interfaces and invariants

| Module | Caller-facing interface | Behavior kept inside |
| --- | --- | --- |
| GameClient | Subscribe to a view, submit an intention, resume or disconnect | Predict local input, batch at 20 Hz, send guesses immediately, reconcile once and cancel invalid gestures. |
| Lobby and Match | Start with roster and history, apply an action, advance time, read a player view, checkpoint or restore | Accept monotonic server time within a live run and an injected random source. Return decisions, rejection codes, next deadlines and persistence requirements. Never send a frame directly. |
| RoomObject | Handle an authenticated request, socket event or alarm | Serialize events, reject stale generations, commit required changes before publication and reschedule the earliest deadline. |
| RoomStore | Load latest, save if newer, commit outcome once | Keep schema versions, transactions and result deduplication local. A failed mandatory commit prevents publication. Recover before accepting more play. |
| AdmissionCoordinator | Reserve, reconcile and release by stable seat or match key | Apply the global cap and projected daily budget atomically. Reuse reservations on retries. Keep coordination off the per-frame path. |

Use a controlled clock and seeded random source in tests. Production supplies server time and fresh randomness. These are useful seams because both implementations are exercised. Test SQLite behavior in the Worker runtime. Add a storage adapter for fault injection only when a failure cannot be reproduced there.

### Example change through the modules

For a Seeker tap, Phaser converts the pointer to picture coordinates. GameClient sends a guess immediately. The Worker validates the frame and resolves the seat. Match reconstructs the visible scene, tests silhouettes and returns a decision. RoomObject commits any find before it sends authorized events. GameClient removes the caught Hider on confirmation. Changing touch tolerance belongs in [hit detection](../game/game-mechanics.md#hit-detection) and its tests. It should leave transport and storage unchanged.

## Build order and checks

1. Define protocol fixtures and geometry reference cases. Resolve the missing pose, flip and spin action formats and corresponding state updates in [api-design.md](../architecture/api-design.md) before wiring those controls. Include the map version needed for replay.
2. Implement Match with deterministic traces, then connect RoomObject and SQLite. Prove a two-player preset match can finish and recover.
3. Connect GameClient, HTML and Phaser. Exercise a six-player rematch, late entry and texture cleanup. Enable uploads only after decoder checks pass.
4. Run the [test plan](../operations/test-plan.md) and promote the same revision through [deployment](../operations/deployment.md).

Proposed root scripts are `lint`, `typecheck`, `test:unit`, `test:worker`, `build`, `test:e2e` and `test:load`. Build shared packages first, then web, then validate the Worker bundle against the built assets. Keep load runs opt-in with an explicit target and budget.

Ticket 11 adds nearest legal arrival geometry in `geometry/src/arrival.ts` and private pending-switch parsing in `match/src/picture-switches.ts`. Match owns switch eligibility, deadlines, randomness and historical membership; GameClient owns switch intentions and cancellation of old-picture gestures. The existing thumbnail filmstrip supplies controls and progress.
