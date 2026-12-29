# H03 Hold the final breath

[H03](../../.scratch/horror/issues/03-final-breath.md) follows [H02](h02-predator-and-prey.md) on `feat/h03-final-breath` from `f3c925a`. The commit containing this record identifies the implementation.

## What changes

The last 1/24 of Search has [five equal beats](../game/the-painting-is-hungry.md#timing-and-the-last-five-beats). The client samples the unrounded server clock and wakes at nearby boundaries between HUD updates. A late arrival joins the current beat. A clock correction cuts off the previous sound without replaying expired beats.

1. Remove the hunt trim, pulse and eyes. Stop room tone and miss or switch sounds.
2. Play one centered heartbeat.
3. Inhale once. Shorten the sound to fit the time left in the beat.
4. Draw the outer paper shadow inward. Skip the paper sound with less than 300 ms available.
5. Hold the trim still in silence. Keep the canvas and controls live until the Search deadline.

Reduced motion keeps a static trim. At zero, wait for the confirmed outcome under the [existing settlement rules](05-timed-finish-rematch.md). No changes to Match, input deadlines or wire messages. H12 and H13 own the layered scenery, sun and retracting paint runs.

## Verification

- H03 unit tests use Search start 1000 ms and all six durations. Check each boundary at −1, 0 and +1 ms. Audio fixtures cover 30 and 120 seconds, mute, delayed samples and clock corrections.
- The H03 Chromium fixture uses a controlled 30-second Search with two preset players. It steps through five 250 ms beats, compares canvas bounds, checks reduced motion, submits a last-beat guess and waits through 149 ms of settlement. The screenshot is local to `test-results/h03/held-breath.png`.
- H01/H02 live rounds use four presets, isolated 1 vs. 1 and 2 vs. 4 contexts, 30 seconds of Hiding and 60 seconds of Search with server role draws and no seed override. Both check entry into the finale and reset on rematch. I06 covers receipt timing and ticket 13 covers Seeker grace.

## Results

Node 26.13.1 and npm 11.20.0. Clean install, lint, type checking, the SQLite Worker suite, dry-run build and 98 browser cases passed. A separate clock-jump test exposed an inhale that could outlast a corrected beat. After cutting off the previous beat’s audio, lint, type checking, 283 unit tests, the dry-run build and 15 focused horror and Seeker browser cases passed. The full browser and Worker suites were not repeated after this client-only correction.

The 1280 × 720 held-breath capture shows the existing Sketchbook Seeker layout with a narrow ivory rim, unobstructed timer and four thumbnails. The preset picture stays fixed as the rim contracts. Physical touch devices, speaker and headphone balance, staging and load remain unverified.
