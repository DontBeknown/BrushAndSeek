# H01 Hear the painting wake

[Ticket](../../.scratch/horror/issues/01-awakening.md) on `feat/h01-awakening`, based on `0d74ecb`. This is the first [horror playtest](../development/the-painting-is-hungry-plan.md#ticket-order) change. The Gallery and Something Is Listening cover Search until H02 and H03 add the later acts.

The existing HUD samples the authorized Search clock on state changes and every 250 ms. The frame and timer change at the first sample with half or less remaining. A late snapshot establishes the current state. A caught Hider, unready Seeker, disconnect or Search exit stops the atmosphere. The menu beside Sound keeps settings in the page through rematches. Reduced motion starts from the system preference. H01 has no gore.

The unlocked cue context supplies filtered noise for air, a creak a quarter of the way through Search, and two breaths 4.75 and 7.75 seconds after halfway. Horror gain fades out from 500 ms before each scheduled cue until 4.5 seconds after, even in an empty picture. This allows one second of network delay and the [3.261-second cue](12-directional-sound-cues.md). A beat inside a cue window is skipped. No new assets, messages, gameplay permissions or server timers are required.

## Local evidence

- H01 timing uses Match fixture `h01`, Search start 1000 ms and durations of 30, 120 and 180 seconds. Boundary assertions cover halfway, both cue windows and expiry within one millisecond. Audio tests cover failure to unlock, mute, cue independence, skipped beats and repeated updates.
- H01 Playwright uses the four presets, 30 seconds of Hiding and 60 seconds of Search, isolated 1 vs. 1 and 2 vs. 4 sessions, actual recipient frames and server role draws. No seed override is used. Unit timing is deterministic and the existing ticket 12 cue fixtures use draw 0.5.
- Local references are the Sketchbook Seeker (`mockup/hunt.jpg`) and portrait Hider (`mockup/small.jpg`). Captures are under `test-results/h01/`. The existing HUD keeps its timer in the header. A browser check measures the lower crack against the picture edge, including when paint controls sit below it. The changes are the settings fieldset, warm then cracked trim and timer ink. The canvas, paint and hit coordinates are unchanged.
- Node 26.13.1 and npm 11.20.0. Clean install, lint, typecheck, 272 unit tests, 148 SQLite Worker tests and dry-run build passed. The full browser run passed all 93 existing cases and failed the first combined H01 fixture. The final focused run passed 13 cases, including three H01 cases, UI05 and ticket 12 mouse/touch audio. The layouts now run separately to allow picture decoding during reconnect. No single full browser run was repeated after that change.
- Real speakers, headphones, physical touch devices and staging remain unverified.
