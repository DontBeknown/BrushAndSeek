# Brush & Seek

Start with the [documentation index](docs/README.md) for game rules, architecture, implementation tickets and release guidance. Contributor instructions are in [AGENTS.md](AGENTS.md).

Tickets **01 Guest Lobby**, **02 Session safety**, **03 Preset selection**, **04 Private Hiding**, **05 Timed finish and rematch**, **06 Guesses and Seeker victory**, **07 Movement and ordered input**, **08 Camouflage while moving**, **09 Pose changes**, **10 Flip and spin**, **11 Picture switches under pursuit**, **12 Directional Sound Cues**, **13 Disconnects and returns**, **14 Checkpoint recovery**, **15 Room closure** and **16 Private picture uploads** are implemented locally. Guests share a live roster and recover their seats on reload; session warnings, safe tab takeover and recovery run on server deadlines. The Host can configure teams, draw roles and appoint a picker. The picker chooses four bundled scenes, or the server fills empty slots at timeout. Confirmation places white Hider silhouettes in Phaser and starts 90 seconds of private Hiding. Seekers decode backgrounds behind a waiting screen and enter Search only when ready. The original UI prototypes remain in `mockup/`. The [seven UI parity tickets](docs/implementation/mockup-ui.md) apply their artwork and layouts to real guest and Match state.

## Run locally

Use Node **26.13.1 LTS** (see `.node-version`) and npm **11.20.0**. Dependencies are pinned in `package-lock.json`.

```sh
npm ci
npm run dev
```

Open **https://localhost:8787** and accept the local development certificate. Use this exact address: the Worker checks the exact configured Origin. Local Wrangler needs permission to open loopback sockets. No Cloudflare account, credentials or deployment is needed.

**Solo testing with two players.** Run `npm run dev:2` to open one Seeker and one Hider in a shared Lobby. Click **Start match** in Player 1. Roles are drawn at start. The Host can set Hiding and Search independently from 0:30 to 3:00 in 30-second steps. Defaults are 1:30 and 2:00.

**Solo testing with three players.** Run `npm run dev:3` by itself. It builds the game, starts a separate local server on port 8793 and opens one Chromium window with three named tabs in the same Lobby. Click **Start match** in **Player 1** to play with one Seeker and two Hiders. Each tab uses a different local hostname so refresh keeps its seat. Close all three tabs or press Ctrl+C to stop. The next launch starts fresh. If Chromium is missing, run `npx playwright install chromium` once.

1. Choose **Create room**, enter a display name, then create the room.
2. Open a separate browser profile or private window, choose **Join room**, enter another display name and the room code, then join. Two ordinary tabs share the same room cookie and seat.
3. Both players see the same roster. Reload either browser: its secure room cookie restores the original seat.
4. For 1 vs. 1, leave the default team sizes and choose **Start match** with both players connected. For 2 vs. 4, use the +/− team controls to choose two Seekers and four Hiders, then connect all six guests before starting.
5. With two Seekers, the Host chooses the image picker within 15 seconds, or the server appoints one. The picker has 120 seconds to tap four gallery cards in play order and **Confirm pictures**. Tap an accepted card again to clear its slot. Empty slots fill automatically at the deadline. Reload to recover the same roles, picker, pictures and original deadline.

The four mockup landscapes are versioned as 960 × 540 PNGs under `apps/web/public/presets/v2/`; v1 assets remain available for saved Matches. Only the picker sees selected previews during selection. Everyone receives the locked manifest at Hiding entry. Hiders start in their assigned picture. Tap a picture thumbnail or press 1–4 to switch: instantly in Hiding or after two seconds in Search. During the delay, remain visible in the source and keep painting. Arrival preserves the proportional hip position when legal, otherwise uses the nearest open spot. They can move with WASD/arrows or drag their silhouette in Hiding and Search. Paint directly on your silhouette with Brush (B) or Eraser (R). Select Move (V) to drag; keyboard movement can run while painting. Toggle 3× zoom with Z or the zoom tool. Brush color, 1–100% size and opacity, swatches and the white eraser (R) apply to the next stroke. Paint follows the silhouette and restores on reload. Open **Pose** in the toolbar to choose among five silhouettes. Hiding changes are immediate; Search changes take two seconds, keep the original silhouette clickable and allow painting while movement is locked. Completion ends the old stroke and requires fresh movement and painting input. Search begins after the full 90 seconds if both Seekers are ready (or the sole Seeker in 1 vs. 1), otherwise Hiders freeze during a loading wait of up to 10 seconds. With nobody ready the match returns to Lobby without a result. Search runs for 120 seconds, freezes for 150 ms of settlement, then reveals survivors for 10 seconds. The results sheet lets the Host choose **Rematch** with the same connected seats or **Back to Lobby** to change settings. Rematches draw new roles from completed history and use a fresh match ID. Flip with F or the toolbar button. Hold Q/E or drag the Spin dial in the Pose flyout to rotate around the Hip Anchor. Rotation stops at picture edges, at 360°/s during Hiding and 90°/s during Search; Search flips share a 500 ms cooldown. Ticket 06 adds mouse/touch guesses, personal miss cooldowns and immediate Seeker victory on the last find.

Open **Menu → Search effects** before play to adjust horror volume, reduced motion and reduced gore. These settings carry through rematches in the current tab. Enable the header sound button for the Gallery ambience, wood creak and breaths. During Search, an ivory frame marks the searchable picture. Watch the smiling sun and five paint runs outside the picture. In some rounds a cloud hides a change of expression or a green bead creeps uphill. In longer rounds, a shadow can outlast a swallow or a swinging leaf. A distant pencil figure can change places behind a cloud and disappear behind leaves. During the Final Breath the sun leaves two pencil dots, the paint dries into five stains and the meadow freezes on the last beat. Reduced motion keeps the meadow still. Seekers aim with a crosshair or tap to leave a brief ring. The Hider’s pulse accelerates from halfway. During the hunt, a confirmed miss snaps shut and changing pictures sounds like an eyelid opening. The last 1/24 of Search is the Final Breath. A heartbeat and inhale replace the room noise, then the paper draws inward and holds still. A 30-second Search gives each beat 250 ms. You can still guess until zero. Set horror volume to zero to hear only the bundled Hider cues at halfway and three quarters of Search (60 and 90 seconds by default). Only unfound Hiders in your viewed picture sound; mouse panning follows the cursor and touch panning uses screen center. Missed cues never replay after reconnect or audio unlock.

`npm run dev` builds the browser once and watches the Worker. Restart it after browser source edits. Local SQLite is under `.wrangler/` and stays outside source control. The API and browser are served by the same Worker, including WSS. Room-specific cookies are HttpOnly and never stored in browser storage or URLs.

The local `dev:2` and `dev:3` launchers enable custom pictures for the image picker. Select a slot, choose a file and wait for its preview. Other players can keep copies. Standard development and deployment keep `UPLOADS_ENABLED=false` until staging validates decoder CPU and memory limits.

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

The [ticket 01](docs/implementation/01-guest-lobby.md), [ticket 02](docs/implementation/02-session-safety.md), [ticket 03](docs/implementation/03-preset-selection.md), [ticket 04](docs/implementation/04-private-hiding.md), [ticket 05](docs/implementation/05-timed-finish-rematch.md), [ticket 06](docs/implementation/06-guesses-seeker-victory.md), [ticket 07](docs/implementation/07-movement-ordered-input.md), [ticket 08](docs/implementation/08-camouflage-while-moving.md), [ticket 09](docs/implementation/09-pose-changes.md), [ticket 10](docs/implementation/10-flip-spin.md), [ticket 11](docs/implementation/11-picture-switches.md), [ticket 12](docs/implementation/12-directional-sound-cues.md), [ticket 13](docs/implementation/13-disconnects-and-returns.md), [ticket 14](docs/implementation/14-checkpoint-recovery.md), [ticket 15](docs/implementation/15-room-closure.md) and [ticket 16](docs/implementation/16-private-picture-uploads.md) records list coverage and limits. In a populated Lobby, disconnected seats remain for 30 seconds. When everyone disconnects in Lobby, existing seats have five minutes to return; newcomers must wait for an existing player's authenticated socket. During a Match, seats remain assigned while Host and picker grace run independently. **Leave Lobby** releases a seat only in Lobby. **Back to home** navigates locally and does not revoke another tab's session.

Idle sessions expire after 30 minutes; the private **Stay Connected** prompt appears two minutes before expiry and extends only that player's idle deadline. The six-hour absolute deadline remains fixed. Another tab replaces this tab until you choose **Resume here**. Admission now reserves seats and projected Match cost globally, with retry feedback and per-source/seat limits. The local write allowance is synthetic; staging must use actual provider limits. This build is for local evaluation, not a public playtest deployment.

The [ticket 18 record](docs/implementation/18-playtest-verification.md) contains combined local verification, the controlled load command and remaining release steps. Run `npm run test:load -- --self-test` to verify load controls without network access. Staging qualification is held on the write-budget projection and unrun device/load/rollback gates.

See the [implementation plan](docs/development/implementation.md) for the remaining tickets and [project structure](docs/development/project-structure.md) for package responsibilities.
