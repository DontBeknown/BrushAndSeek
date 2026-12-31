# H15 Turn the meadow toward the player

[H15](../../.scratch/horror/issues/15-meadow.md) continues the framed-meadow work after [H14](h14-shadows.md) at `3188c3a`. The commit containing this record identifies the implementation.

The [design study](../game/the-painting-is-hungry.md#ten-changes-in-the-margins) shows three pink blooms turning in sequence and four alternating hollows in the grass. H15 draws both subjects as clipped artwork in the lower outer margin of the existing Sketchbook layout. Wide screens use the side margin. Portrait uses the space below the picture. Narrow landscape margins omit the detail.

- Flowers first turn in Act II. The middle flower opens toward the viewer first while the three stems sway at independent rates.
- Grass first compresses in Act III. The four patches fall in sequence, pause together and recover in order, leaving one hollow.
- The match seed selects at most one foreground detail. A late schedule can hold an unfinished turn or recovering patch on beat five. Settlement preserves that frame. Reduced motion shows the ordinary artwork immediately. A new match starts with its own schedule.
- Both effects are silent and use only the match seed and Search clock. They have no pointer targets or dependency on the selected picture, players or their positions.

## Verification

The first four H15 unit cases failed with no meadow schedule. The 120-second preset fixture uses `H` and `I` for the early sequences and `X` and `Y` for the late freeze. The cases cover both cue windows and the millisecond before, at and after the start or last beat.

`tests/e2e/meadow.spec.ts` uses two- and six-seat fixtures with a controlled clock, desktop at 1366 × 768 and portrait touch at 375 × 812. It checks the ordered changes, guess input and fixed canvas bounds, reduced motion, settlement and rematch. Still evidence goes to `test-results/h15/` and Chromium recordings go to the corresponding case directories. The portrait trail sits farther into the grass so the existing foreground flowers leave the hollows visible.

Node 26.13.1 and npm 11.20.0. Clean install, lint, type checking, 298 unit tests with three workers, 148 Worker tests, the dry-run build and 107 Chromium tests passed. The Chromium suite includes live 1-vs-1 and 2-vs-4 matches and all four controlled H15 cases.

Physical phones, player recognition of the two effects, staging and load remain unverified.
