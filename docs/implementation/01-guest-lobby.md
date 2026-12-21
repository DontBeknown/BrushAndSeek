# 01 Guest Lobby run record

Historical ticket 01 record. Its foundation is now captured in commit `28c962a`. The [ticket 02 record](02-session-safety.md) supersedes the session-related gaps listed below.

## Scope

Implements ticket 01 through the production HTTP and WebSocket interfaces. `apps/web` owns HTML/CSS, GameClient, GameStore and same-origin transport. `apps/worker` authenticates and serializes room events. `packages/match` owns Lobby roster, Host assignment, capacity and recipient views. `packages/protocol` owns runtime schemas and inferred wire types. Geometry and Phaser are deferred until the tickets that use them.

Each room is a SQLite-backed Durable Object. A transaction commits the roster and token digest before a new seat is returned or published. Hibernatable sockets retain a player ID and connection generation in their attachments; credentials remain in the HTTP-only cookie and SQLite digest column. Public snapshots are built separately for each recipient.

## Contract choices

- New room codes use eight uppercase hexadecimal characters; routes accept 4–32 uppercase letters/digits to retain the illustrative contract format. Codes locate rooms and do not authenticate seats.
- Display names trim surrounding whitespace and accept 1–24 UTF-16 code units, including Thai. Embedded C0 and DEL control characters are rejected. These limits are checked in the runtime schema; rendering uses text nodes.
- Lobby capacity is six seats, independent of the default one Seeker / one Hider configuration. Exact team counts are start checks in ticket 03. Existing sessions are authenticated before capacity checks and never rename or allocate another seat.
- A supplied invalid, expired or cross-room cookie fails authorization rather than silently creating a new seat. Private reads and reconnects preserve both session deadlines.
- This increment supports `state.sync` and `clock.ping`. Other actions are rejected until their owning tickets. Sync accepts a stale match ID and returns a fresh authorized Lobby snapshot; ping rejects a non-null match ID.
- Initial snapshots include the full Lobby View, with unavailable arrays empty and scalars null, followed by a private `session.status`. Roster changes use recipient-specific `lobby.updated`.
- Static assets and API share local HTTPS at `https://localhost:8787`. The local config uses Wrangler's supported declarative SQLite class exports.

These choices implement proposed details without changing an accepted ADR.

## Verification

Date: 2026-12-20. Revision: unavailable; this workspace is not a Git repository. Fixture: `guest-lobby-v1`, disposable synthetic guests, no pictures. Seed: not applicable; no role draws or gameplay randomness in ticket 01. Authentication tokens use the platform random generator; no token values are recorded.

| Check | Result |
| --- | --- |
| `npm ci` | Passed; 0 audit vulnerabilities |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed, including generated Worker types |
| `npm run test:unit` | 16 passed |
| `npm run test:worker` | 18 passed |
| `npm run build` | Passed; browser bundle and Worker deployment dry run |
| `npm run test:e2e` | 3 passed on final rerun after clean install |
| Relative documentation links | 80 checked, no missing target files |

I01 coverage: exact and missing Origin rejection on writes/upgrades; cross-room cookies on reads, joins and upgrades; member-only reads; protocol negotiation; restoration twice at capacity; two last-seat joins racing in SQLite; room eviction and recovery; idle and absolute deadlines at −1/0/+1 ms; correlation of rejected commands; recipient-specific socket snapshots and absence of token/digest leakage. Browser cases cover two isolated guests, live presence, reload identity, six-seat capacity, a rejected seventh guest, cookie flags, HTML-safe names, native validation focus and a 375 px layout.

Tests were first observed failing against unimplemented domain, wire, Worker and browser interfaces. The Cloudflare runtime rejected `PRAGMA user_version`, so schema v1 uses initial table creation without unsupported pragmas. Dependency selection uses the supported renamed Cloudflare plugin, avoiding the deprecated pool package. No deployment or load test ran.

## Remaining work

Ticket 02 still owns private warnings and presence confirmation, scheduled idle/absolute expiry, timed seat release, Host succession and Empty Lobby recovery/admission. This build checks expiry on HTTP requests, upgrades and incoming socket messages, but does not proactively close a silent expired socket. Offline seats remain reserved indefinitely in this increment. Explicit leave is not exposed yet. Basic generation guards exist to make reload safe; the full superseded-socket/stale-close I01 matrix belongs to ticket 02.

No global admission coordinator, rate budgets, gameplay, uploads, deployment automation, staging checks or player-cap qualification is claimed. Ticket 17 and ticket 18 remain required before a public playtest.
