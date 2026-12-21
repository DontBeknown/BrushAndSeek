# Brush & Seek

Tickets **01 Guest Lobby** and **02 Session safety** are implemented locally: create a room, join with another browser, share a live roster and restore your seat on reload, including at six-seat capacity. Session warnings, manual tab takeover, timed seat release, Host transfer and Empty Lobby recovery now run on server deadlines. Gameplay begins in later tickets. The original UI prototypes remain in `mockup/`.

## Run locally

Use Node **26.13.1 LTS** (see `.node-version`) and npm **11.20.0**. Dependencies are pinned in `package-lock.json`.

```sh
npm ci
npm run dev
```

Open **https://localhost:8787** and accept the local development certificate. Use this exact address: the Worker checks the exact configured Origin. Local Wrangler needs permission to open loopback sockets. No Cloudflare account, credentials or deployment is needed.

1. Enter a name and choose **Create a Lobby**.
2. Open a separate browser profile or private window, enter another name and the room code, then choose **Join a Lobby**. Two ordinary tabs share the same room cookie and seat.
3. Both players see the same roster. Reload either browser: its secure room cookie restores the original seat.

`npm run dev` builds the browser once and watches the Worker. Restart it after browser source edits. Local SQLite is under `.wrangler/` and stays outside source control. The API and browser are served by the same Worker, including WSS. Room-specific cookies are HttpOnly and never stored in browser storage or URLs.

## Checks

```sh
npx playwright install chromium
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

`typecheck` generates Worker runtime and binding types first. `build` bundles the browser and performs a Worker deployment **dry run**; it does not publish. `test:worker` runs against local SQLite-backed Durable Objects using the [Cloudflare Vitest plugin](https://developers.cloudflare.com/workers/testing/vitest-integration/). Browser tests start their own HTTPS server on port 8787, so stop `npm run dev` before running them. Their certificate exception applies only to the disposable local test browser.

The [ticket 01 run record](docs/implementation/01-guest-lobby.md) and [ticket 02 run record](docs/implementation/02-session-safety.md) list coverage and limits. In a populated Lobby, disconnected seats remain for 30 seconds. When everyone disconnects, existing seats have five minutes to return; newcomers must wait for an existing player's authenticated socket. **Leave Lobby** releases your seat immediately. **Back to home** navigates locally and does not revoke another tab's session.

Idle sessions expire after 30 minutes; the private **Stay Connected** prompt appears two minutes before expiry and extends only that player's idle deadline. The six-hour absolute deadline remains fixed. Another tab replaces this tab until you choose **Resume here**. Admission and rate budgets are ticket 17 work. This build is for local evaluation, not a public playtest deployment.

See [IMPLEMENTATION.md](IMPLEMENTATION.md) for the remaining tickets and [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) for package responsibilities.
