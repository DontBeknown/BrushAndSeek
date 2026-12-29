# H13 Let the painting look back

[H13](../../.scratch/horror/issues/13-painting-looks-back.md) follows [H12](h12-framed-pictures.md) and [H03](h03-final-breath.md) on `feat/h13-painting-looks-back` from `7dca998`. The commit containing this record identifies the implementation.

## What changed

The [five acts](../game/the-painting-is-hungry.md#the-search-in-five-acts) use the authorized Search clock. The match ID seeds a shared schedule. The renderer samples elapsed time directly, so a reconnect skips past movements and a rematch starts with fresh marks. Pictures, occupancy, aim and switching cannot select or advance an event. No new audio, messages or server state.

- A cloud covers each expression cut. One eye opens, then both stare, then the mouth disappears. Some rounds stay quiet, show just one cut, restore the smile under another cloud or only move a bead.
- One of five paint runs lengthens, a bead climbs and the leafy stroke curls toward the frame. Portrait layouts use spare space below the pictures. The drawing has no pointer targets.
- Keep the half-second lead and 4.5 seconds following each Sound Cue clear. Skip a pass if it cannot finish in the available interval. Short rounds can omit entire changes.
- The first final beat leaves pencil dots and draws the paint back to five stains. H03 pulls the trim inward on beat four. H12 freezes the meadow on beat five. Reduced motion immediately returns the ordinary still composition.

The [ten additional details](../game/the-painting-is-hungry.md#ten-changes-in-the-margins) remain assigned to H14–H17.

## Verification

- The first unit run failed because the margin module was missing. H13 uses fixture seeds `A`, `B`, `C`, `D` and `visual` for quiet, single cut, gradual, restored and full sequences. The six duration cases check cloud cover and both cue windows. H03 checks beat boundaries and last-beat input.
- Chromium uses `visual` with two and six seats at 1366 × 768 and 375 × 812. The fixtures vary the viewed picture, Hider position and pointer location. Compare the face, cover, bead, leaves, dry stains, reduced motion and fixed canvas across clock jumps. Screenshots go to `test-results/h13/`. H01/H02 cover real rematches with random role draws.

## Results

Node 26.13.1 and npm 11.20.0. Clean install, lint, type checking, 290 unit tests, 148 Worker tests, dry-run build and all 100 Chromium tests passed. The combined local playtest received seven of seven guess replies with a wire p95 of 321 ms. This run does not measure staging capacity.

On a second unit run the existing U02 standing mask test exceeded five seconds. All 290 passed again with three workers and the original timeout.

Desktop and portrait recordings use the full sequence with skipped quiet intervals. They show the cloud cuts, changing paint and final freeze. In the 30-second round the first final beat lasts only 250 ms, so the renderer requests animation frames immediately on entering the finale. Physical phones, player perception, audio balance, staging and load remain unverified.
