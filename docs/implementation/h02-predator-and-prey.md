# H02 Hunt as predator or prey

[H02](../../.scratch/horror/issues/02-predator-and-prey.md) builds on [H01](h01-awakening.md), revision `43e74dc`. The work is local to the browser. Game rules, server clocks and wire messages are unchanged.

## Behavior

The private Hider pulse starts at 65 BPM halfway through Search, reaches 110 BPM at The Hunt and approaches 155 BPM at expiry. Its beat comes from elapsed Search time. Both roles use the same cue windows, even in empty pictures. Only [directional Sound Cues](12-directional-sound-cues.md) use stereo panning. The Hider hears breathing and wet brush sounds. The Seeker hears sniffs and a low growl. Atmosphere never reads aim, occupancy or another player's input.

With one quarter left the frame shows veins. With one eighth left it shows fingers and teeth. The timer pulses only for the Hider. The Seeker gets a claw and then a pupil at the original pointer hotspot, or a brief touch jaw that ignores input. Reduced motion keeps the frame still and uses a static touch outline. Reduced gore omits the teeth and fingers. Eye count comes from the viewer's caught IDs. Solo matches reserve the eye for victory.

GameClient still shows a selected picture immediately. It also retains the server's latest viewed slot so speculative switches cannot play the eyelid sound. Each confirmed miss produces one snap, subject to mute and cue windows. Initial snapshots, denied actions and repeated frames stay quiet. Find sounds and the Final Breath belong to later tickets.

## Verification

- H02 timing tests use controlled 30, 120 and 180 second Search clocks and check both thresholds at −1, 0 and +1 ms. The audio fixture compares identical beats across empty and occupied pictures and verifies that only the cue creates a stereo panner.
- I06 uses draw 0 and a shared receipt time of 94000 ms to exercise simultaneous guesses and personal cooldown boundaries. U06 uses seed 606. The H02 socket fixture uses a six-seat preset view, one public catch, rejected actions, duplicate replies, picture changes and a miss.
- H01/H02 use isolated Chromium players in 1 vs. 1 and 2 vs. 4 with the four presets, 30 seconds of Hiding and 60 seconds of Search. The server draws roles without a seed override. The tests inspect recipient frames, check both picture edges with Hider zoom active, and capture Feeding Time in `test-results/h02/`. Compare with the local Sketchbook `hunt.jpg` and `small.jpg` previews. The existing HUD and picture geometry are preserved.
- Node 26.13.1 and npm 11.20.0. Clean install, lint, typecheck, 274 unit tests, 148 Worker tests and the dry-run build passed. Three Worker cases failed during concurrent browser testing and passed when run separately with unchanged timeouts. The full browser run passed 97 cases. After adjusting the pulse ramp to start at halfway, all four horror cases passed again on the final build.
- Real speaker and headphone balance, physical touch devices, staging and load remain unverified.
