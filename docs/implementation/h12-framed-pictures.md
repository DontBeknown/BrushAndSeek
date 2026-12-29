# H12 Frame all four pictures

[H12](../../.scratch/horror/issues/12-framed-pictures.md) follows [H02](h02-predator-and-prey.md) on `feat/h12-framed-pictures` from `099fdab`. The commit containing this record identifies the implementation.

## What changed

During live Search the [meadow](../game/the-painting-is-hungry.md#framed-painting) surrounds every preset. Four independent watercolor layers sit behind the existing Phaser picture and HTML interface. The fields share the distant mountain painting, clouds drift separately, branches sway and blurred flowers move fastest. Portrait crops the foreground. The frame is an outer shadow so all four corners remain playable. No changes to Match, wire messages, zoom, paint or hit calculations.

The Seeker uses a crosshair and a 220 ms touch ring. The Hider keeps the tools and pulse. The old cracks, veins, teeth, claw, jaw and eyes are retired. Reduced motion stops the scenery. [Final Breath](h03-final-breath.md) freezes it on beat five. The smiling sun stays unchanged until H13 adds act timing and paint runs.

## Verification

- UI05 first failed on missing scenery. The deterministic `searchView` fixture switches through all four slots at 1366 × 768, 375 × 812, 812 × 375 and 768 × 1024 with two and six seats. Check the ivory rim, fixed bounds, corner targets, guesses, cooldown and motion settings.
- Separate Chromium recordings of the two-seat fixture used mouse and emulated touch. At 1366 × 768 and 375 × 812 the four transforms changed, canvas bounds held across all presets and the four transforms remained still after switching on reduced motion. Local recordings are under `test-results/h12/`. The next Playwright run clears this directory.
- H01/H02 use isolated 1 vs. 1 and 2 vs. 4 preset rooms with server role draws and no seed override. Check both roles, Hider zoom, reload and rematch. H03 uses a controlled 30-second Search and verifies the held foreground and last-beat input. Tickets 06/07 cover touch coordinates and movement. Paint tests exercise the Hider tools.

## Results

Node 26.13.1 and npm 11.20.0. Clean install, lint, type checking, 283 unit tests, 148 Worker tests and the dry-run build passed.

The full Chromium run passed 96 of 98 cases. The six-player touch drag passed unchanged on rerun. The combined playtest repeatedly timed out waiting for paint. A mask check at 202 CSS pixels high showed that aiming three pixels above the Hip Anchor misses the lying Pose. The anchor hits all five Poses. Changing aim alone did not eliminate the timeout. The fixture now waits for the brush cursor, clicks once at the anchor and waits up to 15 seconds for confirmation instead of sending repeated clicks.

The focused ticket 18 rerun passed both layouts with seven replies, no unanswered guesses and a local wire p95 of 604 ms. The full suite was not repeated after this fixture change. Local timing under eight browser contexts cannot establish staging readiness. Physical phones, player recognition of the search area, cue audibility, staging and load remain unverified.
