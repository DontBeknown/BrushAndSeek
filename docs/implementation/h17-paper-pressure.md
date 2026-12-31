# H17 Feel pressure beneath the page

[H17](../../.scratch/horror/issues/17-paper-pressure.md) continues the [Search margin work](h13-painting-looks-back.md) on `feat/h17-paper-pressure` from `a17c489`. The commit containing this record identifies the implementation.

The [design studies](../game/the-painting-is-hungry.md#ten-changes-in-the-margins) put moving paper grain and wet pigment outside the ivory edge. The Sketchbook desktop layout uses a clipped strip beside the right edge. Tall portrait layouts use spare space below the picture and controls. Narrow landscape margins omit the effect.

- From Act II a swell rises with the existing inhale and releases more slowly. Muting leaves the paper motion visible.
- From Act IV a broad rise tightens as it travels toward the trim, gathers at the straight edge and settles flat. In other rounds four green fingerprints appear in order, spread slightly and turn matte. The last arrives while the first is dry.
- A seeded round can select one paper detail. Both cue windows stay clear. The last Search beat freezes the unfinished detail and its shadows. Reduced motion returns to the flat strip immediately. A Match exit clears the strip and its marks.

## Verification

The first six H17 unit cases failed on the missing schedule. The 120-second preset fixtures use `L`, `M` and `N` for breathing, pressure and fingerprints. The `0L`, `0M` and `0N` variants reach the final beat mid-effect. Cases cover both cue windows, a shortened Search with no room for the early event, and the millisecond on either side of the start, stop and final hold.

`tests/e2e/paper.spec.ts` tests each effect on 1366 × 768 desktop and 375 × 812 portrait touch using two- and six-seat presets. It checks that the existing inhale starts as the paper rises, the release remains when muted, the ridge moves to the fixed edge, and wet and dry prints appear together. All six cases verify that picture bounds stay fixed, reduced motion interrupts the effect, the last beat holds, and the detail resets on rematch and clears on return to Lobby. Still evidence goes to `test-results/h17/` and Chromium recordings to the case directories.

Node 26.13.1 and npm 11.20.0. Clean install, lint, type checking, 306 unit tests with three workers, 148 Worker tests, the dry-run build and 120 Chromium tests passed. Chromium includes live 1-vs-1 and 2-vs-4 matches.

Physical phones, speaker and headphone checks, player perception, staging and load remain unverified.
