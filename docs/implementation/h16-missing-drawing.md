# H16 Find the missing drawing

[H16](../../.scratch/horror/issues/16-missing-drawing.md) follows [H13](h13-painting-looks-back.md) on `feat/h16-missing-drawing` from `62f622a`. The commit containing this record identifies the implementation.

The [design study](../game/the-painting-is-hungry.md#ten-changes-in-the-margins) shows a house and two outstretched figures with a yellow figure between them. A passing leaf hides the single cut in Act II. The lower corner can lift from Act III, and the fold shadow moves with it. Both positions use the same yellow drawing. In the Sketchbook layout the full sheet sits outside the picture, beside it on desktop and below it on tall phones.

The match seed and Search clock set the schedule. A browser must display the intact drawing during Act I and the uncovered gap before the curl starts. A missed step leaves the corner flat. A hidden browser tab, loss of Search access, reduced motion or a rematch clears the viewing history. Cropping the sheet before the final beat also clears the history. Reduced motion displays the complete family. On the final beat the renderer holds the fold and its shadow through settlement.

## Verification

The first H16 unit cases failed on the missing schedule. The 120-second preset fixtures use `J` for the early sequence and `Z` for a fold interrupted by the final beat. Unit checks cover both Sound Cue windows, at least one shortened Search without room for the cut and the millisecond on either side of the cut, curl and final hold.

`tests/e2e/family.spec.ts` uses two seats at 1366 × 768 and six seats at 375 × 812, with controlled clocks and a narrow landscape interruption. It checks opaque cover, fixed pencil marks and picture bounds, the moving shadow, the late hold, settlement, reduced motion, rematch, and the flat fallback after a late arrival, a cropped sheet or a skipped gap. It changes the viewed slot and removes a found Hider during the gap. Still evidence goes to `test-results/h16/` and Chromium recordings go to each case’s output directory.

Node 26.13.1 and npm 11.20.0. Clean install, lint, type checking, 300 unit tests with three workers, 148 Worker tests, the dry-run build and 114 Chromium tests passed. Chromium includes all seven H16 cases and live 1-vs-1 and 2-vs-4 matches.

Physical phones, player recognition of the drawing, staging and load remain unverified.
