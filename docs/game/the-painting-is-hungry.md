# Brush & Seek — The Painting Is Hungry

*Paint yourself. Hide yourself. Lose yourself.*

**A cheerful painting game where something gradually feels wrong.** Players should spend Search studying their friends’ brushwork. The best scare is a player interrupting the conversation to ask, “Was that sun looking at me?”

This is the design target for the [11 horror tickets](#ticket-order). [H01](../implementation/h01-awakening.md) and [H02](../implementation/h02-predator-and-prey.md) record earlier builds. Their timing and role work carries forward. The illustrations below are proposals for review. The [rules](game-design.md), [glossary](context.md) and [phase permissions](state-machine.md) still apply.

## The secret behind the canvas

> You're painting yourself to convince the monster that you're part of its world.

Something behind the four pictures feeds on what it recognizes as human. Seekers are its eyes. Leave that out of the tutorial. Let the group discover it through the sound of breathing, what happens to a caught friend and the words on the result sheet.

- **Keep the Sketchbook.** Preserve the watercolor, handwriting, paper controls and bright pictures. Keep every live Hider’s model, proportions, Pose, expressionless silhouette and paint exactly as they are. Leave the Lobby, selection and Hiding entirely playful.
- **Let sound lead.** The room gets quieter. Breathing becomes easier to hear. Give a player time to wonder whose breath it is.
- **Make the edges unreliable.** Use an occasional childlike pencil drawing, a shadow that stays behind or a corner that lifts by itself. A drawing can acknowledge the person at the screen. Keep the center trustworthy.
- **Reserve paper body horror for a confirmed catch in Acts IV–V.** Only the caught Hider gets that close-up. Even at one second left, a player still searching sees an ordinary painting. No automatic full-screen jump scare, monster portrait or realistic anatomy.

## Creative references

| Reference | What to borrow |
| --- | --- |
| OMORI and Little Misfortune | Let a childish line drawing carry an uncomfortable implication while the rest of the page stays cheerful. |
| I'm on Observation Duty and The Exit 8 | Change something familiar between glances. Spotting it earns nothing and has no bearing on a guess. |
| The Mortuary Assistant and DOORS | Stage a movement at the edge of vision. Start with a harmless sound the room could plausibly make. |
| Don't Starve | Give graphite a nervous, uneven line. Keep our watercolor palette. |
| Doki Doki Literature Club! | Let one familiar illustration address the viewer directly. Leave controls and written feedback reliable. |
| [Dead by Daylight](https://forums.bhvr.com/dead-by-daylight/kb/articles/383) and [Alien: Isolation](https://blog.playstation.com/archive/2014/10/07/creative-assembly-brought-iconic-monster-life-alien-isolation) | Contrast the prey’s rising pulse with a hunter patient enough to stop and listen. |
| Little Nightmares and Carrion | Borrow the imbalance of scale and the weight of a pull for late catches. Draw it with scribbled fingers and taut paper fibers. |

## The Search in five acts

**Review the full screens first.** Open the act names below in order. Each still uses the same six-player Seeker fixture, meadow, unpainted Hider and four thumbnails. The clock and decoration change. These are individual moments a player might glimpse, not five persistent warnings or titles displayed in play.

| Act and full mockup | Default time left | What might catch your eye | What you hear |
| --- | --- | --- | --- |
| [I · The Gallery](painting-is-hungry/01-gallery.png) | 120–60 s | A smiling sun drawn in yellow crayon on a taped scrap. Both eyes closed. Give players time to forget it. | Room tone, paper and brush. One ordinary wooden creak. |
| [II · Something Is Listening](painting-is-hungry/02-listening.png) | 60–30 s | The same smile, one eye glancing sideways. It can be closed again by the time you look. The paper edge cools and timer ink feathers slightly. | Leave space for the first Sound Cue. Ambience recedes. A distant inhale, then a Hider’s first pulse. |
| [III · The Hunt](painting-is-hungry/03-hunt.png) | 30–15 s | A flat mouth and two scribbled eyes look straight out of the page. The shadow falls the wrong way. | After the second Sound Cue, a scratch under the paper. Hiders hear ragged breaths. Seekers hear a slow sniff. |
| [IV · Feeding Time](painting-is-hungry/04-feeding.png) | 15–5 s | Someone has crossed out the eyes and drawn a wider grin. Across the page, a penciled hand briefly grips a torn edge. | Paper pulls tight. A Hider struggles for air. The Seeker’s breathing is steady and far too close. |
| [V · The Final Breath](painting-is-hungry/05-final-breath.png) | 5–0 s | The hand is gone. Someone erased the sun. Two pencil dots remain in the rubbed patch. Everything decorative goes still. | Ambience falls away. One pulse, a close breath, then silence. |

![Enlarged margin studies. A smiling sun peeks, stares, grins beneath scratched-out eyes, then disappears except for two dots.](painting-is-hungry/00-margin.png)

### Between glances

The sun is one motif to try. Introduce the ordinary version early. Later, swap the drawing in a single cut while attention is elsewhere, for example across a picture switch. Leave the tape in exactly the same place. No tween, flash, sting, prompt or reward. Sometimes restore the original. Sometimes leave the change long enough for a friend to see it.

Use these moments sparingly. Skip some on each playthrough. Never make every picture switch trigger a change. A doodle can face the viewer without tracking their gaze or pointing toward anything in the picture. Keep changes independent of the active picture, player positions, hidden occupants and private actions. In a narrow layout omit a detail if there is no spare margin.

### Timing and the last five beats

Enter each later act at **1/2, 1/4, 1/8 and 1/24** of Search remaining. The exact boundary belongs to the later act. Use the unrounded Search clock. A 30-second Search crosses at 15, 7.5, 3.75 and 1.25 seconds. A late arrival or reconnect joins the current act without replaying missed events.

Divide the final interval into five equal beats. On short rounds let them merge into one breath and drop secondary sounds before they overlap.

| Default seconds left | The Final Breath |
| --- | --- |
| 5 | Drop environmental ambience. |
| 4 | One enormous heartbeat. |
| 3 | A close inhale seems to come from behind the player. |
| 2 | The paper margin draws inward a fraction, staying outside the picture. |
| 1 | Hold the breath. Freeze all decoration. The clock, controls and live game continue. |
| 0 | Freeze controls as usual. Hold silence through settlement, up to 150 ms. Wait for the confirmed outcome. |

## Two sides of the hunt

**Hider — the prey.** After the first cue the pulse builds from about 65 to 155 BPM. Let the timer ink answer it gently. Breathing loses its rhythm. Brush bristles catch on the paper. Keep the silhouette perfectly dependable, even in the last second.

**Seeker — the predator.** Keep breathing deep and controlled. A picture switch sounds like a heavy eyelid opening. A miss gets a dry pencil snap. Keep the pointer precise and the touch echo brief. A find gets a small paper pinch and a breath of satisfaction. The realization should be *That breathing has been coming from me.*

**After a find.** When a find is already public to a viewer, a tiny doodle can appear in the margin. It might resemble a missing friend. Use generic marks with no location, identity or copied paint. In a one-Hider Match save the mark for the result sheet. Never add a permanent row of watching eyes.

## Death sequence — The Canvas Feeds

A death is the personal presentation of a live, confirmed find. Pick the act once using the server time on the authorized `hider.caught` event and the Match’s Search clock. Keep it through playback and result handoff. A delayed Act III catch stays in III even if it arrives during IV. An eligible find confirmed during settlement uses V. A timer crossing, miss, disconnect or initial list of caught players never triggers a death.

### What the caught Hider experiences

| Act at confirmation | What happens to the paper copy | Sound |
| --- | --- | --- |
| I | A neat little page folds around the intact figure and pops out of sight. | A playful flap. |
| II | The page folds itself. Something pulls the sealed packet under the edge. | A dry rustle that continues a beat too long. |
| III | The page closes over the intact figure, then crumples abruptly. Keep the figure hidden during the crush. | A paper crunch and a muffled breath. |
| IV | For the first time the **figure itself** creases or peels in an impossible direction. A pencil hand pulls it into a slit. | A graphite snap, taut fibers, a sharp intake. |
| V | The same materials give way all at once. The cutout tries to pull free, then vanishes. The page looks innocent again. | Break the held silence only on confirmation. One sharp rip, then quiet. |

**The distinction is where the crease lands.** In I–III it runs through the wrapping paper. In IV–V it can run through the likeness of the caught player. A round can end without anyone seeing body horror.

### Death variations

![Late-catch studies only. The Fold bends a painted cutout into a zigzag. The Peel pulls watercolor layers toward a tear with scribbled fingers.](painting-is-hungry/late-catches.png)

The first playtest offers **The Fold** (left) and **The Peel** (right) for late catches. Both preserve a recognizable brush stroke before the paper gives way. Use the Hider’s last authorized appearance for a disposable copy. Keep the original silhouette, texture and hit mask untouched. A blank cutout stays white.

| Time | The Fold | The Peel |
| --- | --- | --- |
| 0.00–0.15 s | Briefly outline the caught cutout. | Hold the painted shape just long enough to recognize it. |
| 0.15–0.45 s | One crease catches the cutout across a limb. | A painted corner curls away from the white backing. |
| 0.45–0.85 s | A second fold forces the outline backward like an accordion. | White fibers pull taut across a widening gap. A thin line of red watercolor wicks along one edge. |
| 0.85–1.40 s | Scribbled fingers tug the folded square through a narrow slit. | The strips pull sideways through a vertical tear. The backing follows. |
| 1.40–1.80 s | The slit seals. One pencil mark remains. | A hand briefly presses from underneath. The page lies flat again. |

Later variations share the **same IV–V restriction** and private audience. The Bloom opens pleated paper petals around a pencil eye. The Unravel pulls painted paper into threads. The Eraser removes the struggling cutout in alternating strokes. The Wrong Side turns the cutout’s blank reverse outward, pending separate intensity review.

### What each player receives

- **Caught Hider** gets the personal scene once. Use ordinary caught feedback if the appearance or timing is missing. Clear private pixels on loss of permission.
- **Seeker** gets a brief outline at the authorized find location and a compact paper pinch. Clear it immediately so a second Hider underneath stays clickable. Use a margin reaction if no position is authorized.
- **Other Hiders** may hear a centered rustle and see the paper flinch only when their existing view discloses a find. Never disclose a new location, picture or identity.
- **Last find** moves immediately to Seeker victory. Only the caught Hider may finish an eligible close-up on the result sheet, using generic paper once private art expires. Keep the outcome and controls usable. Never upgrade an early catch, replay after reconnect or trigger from a rejected guess.

## Endings

### Seeker victory — The Masterpiece

The four little picture frames on the result sheet line up like a child’s drawing of a face. The last pointer or touch mark becomes its pencil pupil. It closes. Use original illustrated stand-ins where picture access ends. Skip Reveal. An early victory gets the same quiet realization without a violent finale.

> **ALL HIDERS FOUND**
>
> *Thank you for feeding me.*

### Hider victory — Perfect Camouflage

A frustrated exhale. The warm trim returns. During the existing 10-second Reveal show survivors where they finished. Fade their outlines into the watercolor without bending or reshaping the players. Separate markers stay legible through the end. A small doodle on the page looks oddly familiar.

> **HIDERS WIN**
>
> *You belong here now.*

Use the same ending for an early win on Seeker grace expiry. Wait for the confirmed result even when the clock reads zero.

## Art and audio direction

Keep the existing Sketchbook colors and scale. Use aged paper (`#E8DCC3`), soft yellow crayon, scuffed graphite (`#160F15`) and restrained purple shadows (`#402839`). A little red pigment (`#A42D32`) can wick along a late tear. Avoid photorealism, exposed anatomy, a permanent monster frame, screen-wide grading and jump cuts to a face.

For late captures, suggest force through the materials. Folded paper bends like joints, pencil leads snap, fibers stretch, torn edges catch and narrow gaps swallow a cutout. Keep the lines uneven enough that a player could have drawn them during the Lobby.

Keep six original sound layers independently adjustable. Use room tone, human breath, the hunter, canvas movement, paper damage and low sustained tension. Leave gaps between them. Let capture sounds follow the same act limits as the pictures. After the event, return immediately to the ordinary page and the current act’s ambience.

## Playtest boundaries

- Preserve every picture pixel used for camouflage, all hit areas, touch and pointer aim, input timing, the one-second miss cooldown and original deadlines. Keep decorative changes outside the searchable area, including shadows and thumbnail art.
- Only the two existing directional Sound Cues convey position. Lower horror audio around both cue windows, including in empty pictures. Never vary atmosphere with cursor distance, picture occupancy or another player's private actions.
- Offer independent horror volume, reduced motion and reduced gore before exposure. Reduced gore always uses an intact paper packet and dry rustle. Reduced motion uses a static margin and simple outline. Apply changes immediately, including during a catch. Avoid flashing. Keep feedback readable when muted.
- Use existing authorized client views. If a shot needs more data, use the fallback and flag the gap for review. No new gameplay events, server timers or permissions are proposed.
- Test preset pictures with one Seeker against one Hider and two Seekers against four Hiders. Check desktop and touch, overlapping bodies, muted audio, late guesses, reconnects and rematches. Ask what players noticed without pointing out the sun. Could they still aim, hear both cues and enjoy painting with friends? When did they suspect who was breathing?

## Ticket order

Horror ticket numbers are local to this plan. The first playtest includes 01–07, with both The Fold and The Peel. Tickets 08–11 are approved follow-ups. Revisit the H01–H02 artwork when applying this direction. H04 and H06 can start independently. When independent changes meet, reuse one set of accessibility controls and one audio context.

| # | Title | Blocked by | What it delivers and how to verify it |
| --- | --- | --- | --- |
| 01 | [Hear the painting wake](../../.scratch/horror/issues/01-awakening.md) | None | Keep the Gallery warm. Test the creak, paper edge, first sideways glance, cue clarity, mute and reconnect. |
| 02 | [Hunt as predator or prey](../../.scratch/horror/issues/02-predator-and-prey.md) | 01 | Retain role-specific breath and pulse. Replace visible teeth and veins with the uncertain shadow, stare and fleeting pencil hand. Preserve aim and cooldown. |
| 03 | [Hold the final breath](../../.scratch/horror/issues/03-final-breath.md) | 02 | Play five beats, stop decorative motion and hold silence through settlement. Check 30, 120 and 180 seconds. |
| 04 | [Catch a Hider with The Fold](../../.scratch/horror/issues/04-the-fold.md) | None | Select the act once. Wrap an intact figure in I–III. Allow impossible folds only in IV–V. Check private feedback, overlap, last find and accessibility. |
| 05 | [Reveal the creature on Seeker victory](../../.scratch/horror/issues/05-the-masterpiece.md) | 04 | Close a pencil eye on the result sheet. Check early and late wins, immediate victory, no Reveal and usable rematch controls. |
| 06 | [Become the picture on Hider victory](../../.scratch/horror/issues/06-perfect-camouflage.md) | None | Keep survivor shapes and markers readable throughout the ten-second Reveal. Cover early grace expiry and a settlement reversal. |
| 07 | [Peel away the camouflage](../../.scratch/horror/issues/07-the-peel.md) | 04 | Peel painted paper from the backing only in IV–V. Check a rotated painted copy, blank paper and the clean fallback. |
| 08 | [Open The Bloom](../../.scratch/horror/issues/08-the-bloom.md) | 04 | Open pleated paper around a blinking eye. Verify closure and cleanup. |
| 09 | [Unravel the silhouette](../../.scratch/horror/issues/09-the-unravel.md) | 04 | Pull painted fibers taut without leaving fragments behind. |
| 10 | [Erase a caught Hider](../../.scratch/horror/issues/10-the-eraser.md) | 04 | Rub away the paper likeness in strokes. Check static feedback and immediate cancellation. |
| 11 | [Turn the paper inside out](../../.scratch/horror/issues/11-the-wrong-side.md) | 04 | Turn the cutout’s blank side outward. Review intensity separately and suppress strong effects in reduced modes. |

## Shared verification

- Check act boundaries one millisecond before, at and after each threshold. Confirm that a catch at 15,001 ms remaining in a 120-second Search stays gentle even if rendered late. At 15,000 ms it can fold the cutout. Repeat at 5,001 and 5,000 ms for the final escalation. Test settlement, early victory, interrupted playback and both reduced settings. No catch means no body horror.

- Read [client architecture](../architecture/client-architecture.md), [UI guidance](../development/implementation.md#use-the-existing-mockup-ui) and the [definition of done](../development/implementation.md#definition-of-done). File paths in tickets are relative to the repository root. Files marked new are proposed. Check for existing work before adding one. Files introduced by a blocker become available when it lands.
- Start with a failing public behavior in the named suite. Use controlled server time and seeded fixtures. Cover success, rejection or interruption and every relevant timed boundary one millisecond before, at and after. Where variations are selectable, force each in tests without adding a production control.
- Use preset pictures and isolated browser contexts for 1 Seeker against 1 Hider and 2 Seekers against 4 Hiders. Compare Sketchbook on desktop and portrait touch. Inspect recipient frames for privacy and listen for cue masking on real speakers or headphones. Record any device checks still pending.
- Run the [root checks](../../README.md#run-locally) with the pinned toolchain. Use `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:worker`, `npm run build` and `npm run test:e2e`. Record revision, fixture, seed, test IDs, visual differences and gaps. Exclude room codes, private pictures and payloads.
- Keep server rules, recipient permissions, schemas, hit tests and paint history unchanged. Use the existing Phaser scene and HTML/CSS HUD. Use original visual and audio assets.
