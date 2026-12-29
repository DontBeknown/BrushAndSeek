# H14 Lose sight of the bird

[H14](../../.scratch/horror/issues/14-shadows.md) follows [H13](h13-painting-looks-back.md) on `feat/h14-shadows` from `3e78e88`. The commit containing this record identifies the implementation.

## What changed

The [first three details](../game/the-painting-is-hungry.md#ten-changes-in-the-margins) use the existing Search clock and match seed. A round selects at most one of these three. Picture identity, switches, aim and hidden occupants do not affect selection or progress. The ordinary drawing appears in Act I. Short acts skip an effect if there is insufficient time after the preceding sun or paint change and before the next cue or act.

- In Act II the blue swallow and its shadow move together. Leaves hide the swallow halfway through the four-second flight. Its shadow eases to a stop beyond the leaves.
- In another Act II sequence the leaf settles before its shadow swings back alone. Neither moves again.
- In Act III a cloud masks a single cut between two pencil marks beside the road. A passing branch hides the second cut to an empty road. No walking frames or new sound cues.

The subject and cover share one clipped SVG outside the picture. Seekers see it on the left, Hiders on the right away from the tool rail. Tall portrait screens use the lower left. Omit the drawing below 76 CSS pixels of available width or if required cover is missing. Reduced motion holds the original drawing. The final beat retains the settled artwork. Rematches clear the old drawing.

## Verification

The first three unit examples failed on missing detail schedules. The 120-second fixture seeds `E`, `F` and `G` select the swallow, leaf and figure respectively. Unit checks cover each endpoint at −1, 0 and +1 ms, the held state, a fresh timeline and a 30-second round with insufficient space between cues.

Chromium uses two and six seats, a controlled clock and preset pictures. Compare before, during and after each effect in `test-results/h14/`. Tests check SVG cover at cut points, a confirmed picture switch under the cloud, missing cover, reduced motion, final freeze, a fresh match and unchanged picture bounds. Layouts include 1366 × 768, 375 × 812 and 960 × 768. The live multiplayer suites use independent contexts with server role draws.

## Results

Node 26.13.1 and npm 11.20.0. Clean install, lint, type checking, 293 unit tests with three workers, 148 Worker tests, dry-run build and 103 Chromium tests passed.

Screenshot review exposed a Lobby entrance animation clipping gameplay after reduced motion was switched off. A regression check reproduced it. Disabling that animation on the gameplay screen restored the whole picture. Lint, type checking, build and 18 focused browser cases passed after the fix. After fading the bottom of the road into the grass, lint, type checking and all three H14 browser cases passed again. The full suite was not repeated after those adjustments.

Desktop and portrait recordings show three separate fixture rounds in sequence. Physical phones, player recognition of the pencil figure, staging and load remain unverified.
