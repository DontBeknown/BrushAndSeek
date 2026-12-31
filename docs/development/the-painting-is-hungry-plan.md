# The Painting Is Hungry — implementation plan

Use the [game design and mockups](../game/the-painting-is-hungry.md) for the five Search acts, private catches and endings. Follow the [playtest boundaries](../game/the-painting-is-hungry.md#playtest-boundaries) for every ticket.

[H01](../implementation/h01-awakening.md) and [H02](../implementation/h02-predator-and-prey.md) record earlier builds. [H12](../implementation/h12-framed-pictures.md) replaces their visual effects with the framed meadow and preserves role timing and sound.

## Ticket order

**First playtest** includes H01–H07 and H12–H18. Only The Fold and The Peel are eligible late catches. **Follow-ups** H08–H11 stay out of this build. Numbers identify tickets within this plan. Follow the blockers in the table.

H01 and H02 are local baselines. [H03](../implementation/h03-final-breath.md) supplies the final clock. [H13](../implementation/h13-painting-looks-back.md) connects the H12 frame to the final clock. [H14](../implementation/h14-shadows.md) adds three margin details. [H15](../implementation/h15-meadow.md) adds turning flowers and footsteps in the grass. [H16](../implementation/h16-missing-drawing.md) links the missing pencil figure to the lifting corner. [H17](../implementation/h17-paper-pressure.md) adds the three paper and pigment effects. H04 and H06 can start now. H18 joins the role and capture sounds. Reuse one set of accessibility controls and one audio context.

| # | Title | Blocked by | What it delivers and how to verify it |
| --- | --- | --- | --- |
| 01 | [Hear the painting wake](../../.scratch/horror/issues/01-awakening.md) | None | Local baseline for the Gallery, creak, cue clarity, mute and reconnect. H12 and H13 own the revised visuals. |
| 02 | [Hunt as predator or prey](../../.scratch/horror/issues/02-predator-and-prey.md) | 01 | Local baseline for role-specific breath, pulse, misses and switches. Preserve aim and cooldown. H12–H17 own the revised visuals. |
| 03 | [Hold the final breath](../../.scratch/horror/issues/03-final-breath.md) | 02 | Play five beats, freeze decoration and hold silence through settlement. Check all six Search durations. |
| 04 | [Catch a Hider with The Fold](../../.scratch/horror/issues/04-the-fold.md) | None | Lock the act on confirmation. Wrap the intact figure in I–III. In IV counter the bracing arm. In V let it reopen the flap before the crosswise fold. Check privacy, overlap, last find and accessibility. |
| 05 | [Reveal the creature on Seeker victory](../../.scratch/horror/issues/05-the-masterpiece.md) | 04 | Close a pencil eye on the result sheet. Check early and late wins, immediate victory, no Reveal and usable rematch controls. |
| 06 | [Become the picture on Hider victory](../../.scratch/horror/issues/06-perfect-camouflage.md) | None | Keep survivor shapes and markers readable throughout the ten-second Reveal. Cover early grace expiry and a settlement reversal. |
| 07 | [Peel away the camouflage](../../.scratch/horror/issues/07-the-peel.md) | 04 | Contrast the sideways tug in IV with the successful repair and second fall in V. Test the [two timelines](../game/the-painting-is-hungry.md#late-catch-timing), rotated paint, blank paper and fallback. |
| 08 | [Open The Bloom](../../.scratch/horror/issues/08-the-bloom.md) | 04 | In IV force the hands apart. In V let the cutout remove one petal before the others open. Verify one blink and cleanup. |
| 09 | [Unravel the silhouette](../../.scratch/horror/issues/09-the-unravel.md) | 04 | Catch the gripping arms in IV. Allow a brief crawl in V before the thread winds tight. Check retraction and cleanup. |
| 10 | [Erase a caught Hider](../../.scratch/horror/issues/10-the-eraser.md) | 04 | Vary the passes by act. In V include the deliberate miss and return for one mark. Verify static feedback and immediate cancellation. |
| 11 | [Turn the paper inside out](../../.scratch/horror/issues/11-the-wrong-side.md) | 04 | V only. Let the shadow catch the cutout, release a foot and turn it through the sheet. Review intensity separately. Suppress strong effects in reduced modes. |
| 12 | [Frame all four pictures](../../.scratch/horror/issues/12-framed-pictures.md) | 02 | Local baseline for the fixed ivory frame and moving meadow. Verify all four edges, reduced motion and the last beat. |
| 13 | [Let the painting look back](../../.scratch/horror/issues/13-painting-looks-back.md) | 12, 03 | Local baseline for cloud cuts, the rising bead, curling paint and five dry stains. Check seeded timing, cue gaps, reduced motion and rematch. |
| 14 | [Lose sight of the bird](../../.scratch/horror/issues/14-shadows.md) | 13 | Local baseline for the swallow, leaf and pencil figure. Check independent shadow movement, opaque cover, narrow margins and rematches. |
| 15 | [Turn the meadow toward the player](../../.scratch/horror/issues/15-meadow.md) | 13 | Turn flowers toward the viewer and leave a trail through the grass without showing a walker. |
| 16 | [Find the missing drawing](../../.scratch/horror/issues/16-missing-drawing.md) | 13 | Let a familiar pencil figure disappear and later turn up under a loose corner of the same sheet. |
| 17 | [Feel pressure beneath the page](../../.scratch/horror/issues/17-paper-pressure.md) | 13 | Let the page breathe, press against the trim and collect wet fingerprints from an unseen source. |
| 18 | [Mix the six sound layers](../../.scratch/horror/issues/18-sound-layers.md) | 02, 04 | Let players hear the hunt and a confirmed catch clearly while both directional Sound Cues remain distinct. |

## Margin animation rules

H12–H17 must pass these checks against the [ten full gameplay views and close-ups](../game/the-painting-is-hungry.md#ten-changes-in-the-margins). The stills show placement. Verify motion with a controlled clock and a recording of each effect.

- **H12 owns the frame.** Clip all scenery, shadows and paint outside the playable picture. Keep the HUD, hit areas and picture pixels fixed. Give nearer layers more movement. In reduced motion, immediately hold a static composition without parallax or swaps.
- **H13 owns timing.** Establish ordinary details in I. The listed act is the earliest change, never a guarantee. Choose a few events, vary their timing and allow long quiet gaps. Neither picture identity, occupancy, aim nor private actions may select an effect. Keep both Sound Cue windows clear.
- **H14–H17 own the individual effects.** For a hidden change, swap in one cut during cover or a glance without a tween, flash, sound or reward. For physical motion, show the initial force, ease into movement and let loose material settle. Never move an object just to announce a hidden cut.
- **All ten effects** must work independently except the linked drawing and corner. Force each in tests, check the ordinary state before its first eligible act, then verify the motion and end state below. Interrupt each with reduced motion and with a rematch. In V retain evidence and freeze every decorative layer on the last beat, including unfinished movement. Keep live input and the clock running until expiry.

| Owner | Detail | Earliest act | Motion and end state |
| --- | --- | --- | --- |
| H14 | Bird and shadow | II | Track the bird with its shadow. Hide the bird behind a branch. Only the shadow glides beyond it, slows and stops. |
| H14 | Independent shadows | II | Let a leaf settle. Hold the leaf still while its shadow moves once against the breeze and comes to rest. |
| H16 | Child’s pencil drawing | II | Cut out one figure between glances. The reaching arms stay fixed across the empty gap. |
| H16 | Peeling corner | III | After the disappearance, gradually lift the corner. Move its shadow with the curl until the missing figure shows beneath. |
| H15 | Turning flowers | II | Ease one bloom away from the sun, then stagger the others toward the viewer. Let stems sway independently. |
| H15 | Footsteps in grass | III | Compress alternating patches, pause, then let blades spring back in sequence. Leave the last patch down. |
| H17 | Breathing paper | II | Raise and lower the paper grain gently with a faint inhale and release. Keep the inner edge straight. |
| H17 | Pressure beneath the page | IV | Narrow a broad swell into a moving ridge. Compress it against the outside of the trim until it flattens. |
| H14 | Distant figure | III | Move the pencil mark closer only under cloud cover. Remove it behind a passing branch. Show no walking frames. |
| H17 | Paint fingerprints | IV | Place wet prints one by one. Let pigment spread a little and lose its sheen. The first dries as the last arrives. |

## Shared verification

- Test preset pictures with one Seeker against one Hider and two Seekers against four Hiders. Check desktop and touch, overlapping bodies, muted audio, late guesses, reconnects and rematches. Ask what players noticed without pointing out the sun. Could they still aim, hear both cues and enjoy painting with friends? When did they suspect who was breathing?
- On desktop and portrait touch, compare the [layered environment](../game/the-painting-is-hungry.md#framed-painting) in motion and still. Check guesses at all four picture edges while the foreground sways. Confirm the inner frame stays fixed, the controls remain usable and reduced motion stops parallax. Ask players to point out the searchable area before explaining the frame.
- Check act boundaries one millisecond before, at and after each threshold. Confirm that a catch at 15,001 ms remaining in a 120-second Search stays gentle even if rendered late. At 15,000 ms it can fold the cutout. Repeat at 5,001 and 5,000 ms for the final escalation. Test settlement, early victory, interrupted playback and both reduced settings. No catch means no body horror.
- Compare seeded rounds with different [margin details](../game/the-painting-is-hungry.md#ten-changes-in-the-margins). For the same seed and viewing sequence, empty pictures and different Hider positions must produce identical decorations and timing. Check that the pencil family appears before the corner lifts, reduced motion keeps the margins still and the last beat freezes every decorative layer.
- Replay the same painted catch in IV and V. With sound muted, ask what the figure tried to do, when it seemed safe and how the painting responded. With the picture hidden, compare the rhythms of The Fold and The Peel. Check that each leaves a different final image and the figure stays faceless.
- Check each variation’s own transitions and duration, including [both Peel timelines](../game/the-painting-is-hungry.md#late-catch-timing). Force The Wrong Side in IV and verify it cannot play. Only the caught Hider sees the struggle, recoil or spill. Test blank paper, a last find, loss of permission and switching reduced settings between impacts. Verify a longer scene never delays a result or intercepts controls.
- Read [client architecture](../architecture/client-architecture.md), [UI guidance](implementation.md#use-the-existing-mockup-ui) and the [definition of done](implementation.md#definition-of-done). File paths in tickets are relative to the repository root. Files marked new are proposed. Check for existing work before adding one. Files introduced by a blocker become available when it lands.
- Start with a failing public behavior in the named suite. Use controlled server time and seeded fixtures. Cover success, rejection or interruption and every relevant timed boundary one millisecond before, at and after. Where variations are selectable, force each in tests without adding a production control.
- Use preset pictures and isolated browser contexts for 1 Seeker against 1 Hider and 2 Seekers against 4 Hiders. Compare Sketchbook on desktop and portrait touch. Inspect recipient frames for privacy and listen for cue masking on real speakers or headphones. Record any device checks still pending.
- Run the [root checks](../../README.md#run-locally) with the pinned toolchain. Use `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:worker`, `npm run build` and `npm run test:e2e`. Record revision, fixture, seed, test IDs, visual differences and gaps. Exclude room codes, private pictures and payloads.
- Keep server rules, recipient permissions, schemas, hit tests and paint history unchanged. Use the existing Phaser scene and HTML/CSS HUD. Use original visual and audio assets.
