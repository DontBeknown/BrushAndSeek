# Brush & Seek — The Painting Is Hungry

*Paint yourself. Hide yourself. Lose yourself.*

**A cheerful painting game where something gradually feels wrong.** Players should spend Search studying their friends’ brushwork. The best scare is a player interrupting the conversation to ask, “Was that sun looking at me?”

This is the design target for the [11 horror tickets](#ticket-order). [H01](../implementation/h01-awakening.md) and [H02](../implementation/h02-predator-and-prey.md) record earlier builds. Their timing and role work carries forward. The earlier mockups document the layout. Use the revised direction below for the next playtest. The [rules](game-design.md), [glossary](context.md) and [phase permissions](state-machine.md) still apply.

## The secret behind the canvas

> You're painting yourself to convince the monster that you're part of its world.

Something behind the four pictures feeds on what it recognizes as human. Seekers are its eyes. Leave that out of the tutorial. Let the group discover it through the sound of breathing, what happens to a caught friend and the words on the result sheet.

- **Keep the Sketchbook.** Preserve the watercolor, handwriting, paper controls and bright pictures. Keep every live Hider’s model, proportions, Pose, expressionless silhouette and paint exactly as they are. Leave the Lobby, selection and Hiding entirely playful.
- **Let sound lead.** The room gets quieter. Breathing becomes easier to hear. Give a player time to wonder whose breath it is.
- **Make the edges unreliable.** Use an occasional childlike pencil drawing, a shadow that stays behind or a corner that lifts by itself. A drawing can acknowledge the person at the screen. Keep the center trustworthy.
- **Reserve paper body horror for a confirmed catch in Acts IV–V.** Only the caught Hider gets that close-up. Even at one second left, a player still searching sees an ordinary painting. No automatic full-screen jump scare, monster portrait or realistic anatomy.

## Creative references

These are influences for original work. The timings below are Brush & Seek playtest targets.

| Source | What to try in Brush & Seek |
| --- | --- |
| [Simons and colleagues on change blindness](https://pubmed.ncbi.nlm.nih.gov/11220207/) and [The Exit 8 developer interview](https://automaton-media.com/en/interviews/interview-the-exit-8-developer-kotake-create-on-the-perks-of-being-a-solo-dev-and-how-platform-8-came-to-be/) | Establish an ordinary detail, then change it across a glance or picture switch. Finding an anomaly earns nothing and never helps a guess. |
| [Noma Bar on negative space](https://www.newyorker.com/cartoons/cartoon-lounge/an-interview-with-noma-bar) and [illustration examples](https://www.dandad.org/work/d-ad-awards-archive/negative-space-by-noma-bar) | Let the gaps between five paint runs briefly describe a grip. Leave out the outline of the hand. |
| [Shaun Tan, The Red Tree](https://www.shauntan.net/red-tree-book) and [The Lost Thing](https://www.shauntan.net/the-lost-thing-book) | Borrow the recurring hidden detail and the illustrated margins. The sun belongs among other marks on the same sheet. |
| [SOMA](https://blog.playstation.com/2013/10/11/soma-frictional-games-brings-sci-fi-horror-to-ps4) and [Frictional Games, Gaps of the Imagination](https://frictionalgames.com/2017-06-gaps-of-the-imagination/) | Let the player infer what is behind the paper from its pressure, the sound of breathing and a stain left behind. |
| [OMORI](https://store.steampowered.com/app/1150690/OMORI/), Little Misfortune and Don't Starve | Use a child's uneven lines and small changes of expression. Keep the watercolor bright. |
| I'm on Observation Duty, The Mortuary Assistant, DOORS and Doki Doki Literature Club! | Change a familiar decoration, let a sound precede the threat and occasionally let the page look back. Keep written feedback reliable. |
| [Dead by Daylight](https://forums.bhvr.com/dead-by-daylight/kb/articles/383) and [Alien: Isolation](https://blog.playstation.com/archive/2014/10/07/creative-assembly-brought-iconic-monster-life-alien-isolation) | Contrast the prey’s rising pulse with a hunter patient enough to stop and listen. |
| [GRIS](https://www.devolverdigital.com/games/gris), [Nintendo on Splatoon’s visual identity](https://www.nintendo.com/en-gb/News/2016/October/Learn-all-about-Splatoon-s-unique-style-in-our-exclusive-interview--1146288.html) and [Daniel Smith on watercolor washes](https://danielsmith.com/tutorials/extra-fine-watercolors/four-basic-watercolor-washes/) | Let a wash spread slowly, give the burst a bold color silhouette and let pigment pool at wet edges. |
| [Principles of animation](https://www.clipstudio.net/en/animation/12-principles/), Little Nightmares and Carrion | Stage one readable pull. Show the cutout resisting before the strike. Let the paper, liquid and loose fibers keep moving after it disappears. |
| [Masahiro Sakurai on hit stop](https://www.youtube.com/watch?v=tycbMSjDDLg) and [Jan Willem Nijman on screen shake](https://www.youtube.com/watch?v=AJdEqssNZ-U) | Hold the contact pose for an instant and release into one short recoil. Keep that force inside the caught Hider’s view. |

## Framed painting

**Option A is the approved environment direction.** A thin, continuous ivory frame marks the searchable picture. Beyond it, the Sketchbook landscape carries on into the distance. At first the frame tells players where to look. By Feeding Time they should wonder whether it’s keeping something out or trapping them inside.

![Act I concept with the windmill meadow inside a fine ivory frame, a small sun among clouds, shaded branches overhead and soft flowers in the foreground.](painting-is-hungry/framed-meadow.png)

Use this meadow study for composition and depth. Keep the original playable picture and faceless Hider at their existing scale. The frame stays visible on all four pictures.

| Layer, far to near | What belongs here | How it moves |
| --- | --- | --- |
| 1 · Distance | Pale sky, a small yellow sun and mountains fading into haze | Almost still. |
| 2 · Background | Clouds, distant trees and fields beyond the frame | Drift slowly. A cloud can hide the sun long enough for its expression to change. |
| 3 · Playable picture | The sharp, framed picture and the Hiders in it | No environmental parallax. Preserve normal movement, painting, zoom and aiming. |
| 4 · Near scenery | Branches, leaves and grass along the outside edges | Sway independently. A branch can hide movement among the distant trees. |
| 5 · Foreground | Large, softly blurred flowers and darker foliage cropped by the screen corners | Give these the strongest relative movement. Keep it gentle enough to ignore while searching. |
| 6 · Interface | Timer, picture thumbnails and controls | Stay sharp, steady and clear of foliage. |

**Only the scenery outside the frame gets parallax.** Let those layers overlap each other. Clip every leaf, shadow and paint mark at the picture boundary. The outer trim can appear to buckle, but its inner edge and the tap area stay fixed. On narrow screens crop the foreground first and omit details that no longer fit. With reduced motion, keep the depth through scale, contrast and overlap alone.

## The Search in five acts

Use the [framed painting](#framed-painting) for every act. The linked stills below are earlier studies. The isolated sun card and separate hand are superseded. This is one possible round. Act names and transitions stay out of the HUD.

| Search act · earlier still | Default time left | A change at the edge of vision | What you hear |
| --- | --- | --- | --- |
| [I · The Gallery](painting-is-hungry/01-gallery.png) | 120–60 s | Flowers sway as clouds drift past the smiling sun. A brush stroke beneath the leaves ends in five uneven drips. | Room tone, paper and brush. One ordinary wooden creak. |
| [II · Something Is Listening](painting-is-hungry/02-listening.png) | 60–30 s | A cloud passes over the sun. When it clears, one eye is open. One drip seems longer. | Leave space for the first Sound Cue. Ambience recedes. A distant inhale, then a Hider’s first pulse. |
| [III · The Hunt](painting-is-hungry/03-hunt.png) | 30–15 s | Something shifts behind the distant trees. A branch sweeps past and it’s gone. A bead of paint climbs toward the frame. | After the second Sound Cue, a scratch under the paper. Hiders hear ragged breaths. Seekers hear a slow sniff. |
| [IV · Feeding Time](painting-is-hungry/04-feeding.png) | 15–5 s | A shadow moves against the wind. Leaves curl with the five paint runs. For a moment the gaps suggest fingers trying to pry up the outer trim. | Paper pulls tight. A Hider struggles for air. The Seeker’s breathing is steady and far too close. |
| [V · The Final Breath](painting-is-hungry/05-final-breath.png) | 5–0 s | The grip recedes, leaving five stains. Two pencil dots remain where the sun was. On the last beat, clouds, branches and flowers stop together. | Ambience falls away. One pulse, a close breath, then silence. |

[Earlier sun expression study](painting-is-hungry/00-margin.png) · Keep the progression from closed eyes to a stare and two erased dots. Draw it directly into the margin.

### Between glances

**Swap the drawing in a single cut.** Across an occasional picture switch, replace a smile with a flat mouth. Keep every surrounding mark fixed. No tween, flash, sting, prompt or reward. Sometimes restore the original before a player looks back. Sometimes let a friend see it too.

**Let material changes take time.** A bead moving uphill should be easy to dismiss at first. The grip depends on the space between the marks. Never add a wrist, knuckles or a detailed hand illustration.

Choose a few changes per Match and leave long stretches alone. The act sets the strongest permitted effect. Skip some events and vary their timing. Avoid changing all the motifs together or rewarding repeated switching. A drawing may face the viewer without tracking their gaze. Keep changes independent of picture identity, positions, hidden occupants and private actions. Omit a detail if there is no spare margin.

| Other details to try | What changes between glances |
| --- | --- |
| Clouds and birds | Two cloud edges almost form an open mouth. A bird disappears while its shadow stays. |
| Flowers and grass | Flowers turn toward the viewer. A few blades bend in sequence as if something has passed. |
| Paper and shadows | A corner lifts. Its shadow waits a beat before following, then moves once more after the paper settles. |
| Pencil and eraser | An unfinished line completes itself. Later only eraser crumbs remain. |
| Timer and brush marks | A drop of timer ink climbs back up. Two stray marks briefly suggest an eye. Keep every digit legible. |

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
| IV · Helpless | The cutout leans away, reaches for the edge and briefly holds on. The paper gives. Its colors squeeze out as the grip slips. | A strained inhale, tightening fibers, a graphite snap and a soft wet landing. |
| V · Disturbing | The cutout fights hard. Its free arm scrambles for purchase as the painted surface stretches in opposing directions. The tear takes it in one violent pull. A larger burst hits the page. | Break the held silence only on confirmation. A ragged breath stops just before the rip. Let the last drop land in silence. |

**Keep the player faceless in every frame.** Express fear through posture, resistance and timing. The live Hider’s model, Pose, proportions, paint and hit mask never change. Only a disposable paper likeness can struggle. Give the player immediate caught feedback. The reach is involuntary and never implies an escape input.

In Acts I–III the crease lands on the wrapping. Keep those brief scenes around **1.8 seconds**. Only in IV–V can the crease cross the figure and liquid paint spill out. A whole Match can end without body horror.

### Late catch timing

Test **3.2 seconds** for the caught Hider in IV–V. The act controls resistance and force. Both acts use the same timing so the audience can feel the approach, see one decisive action and understand the result. The Peel establishes the timing for every late variation.

| Time after confirmation | Beat | The Peel | What the caught player should feel |
| --- | --- | --- | --- |
| 0.00–0.35 s | Recognition | Show the last authorized Pose, orientation and unmistakable brushwork against clean paper. Muffle the room. One scratch comes from underneath. | *That’s me.* |
| 0.35–1.35 s | Anticipation | A dark wash advances from behind. The sheet rises and the figure leans away. One colored bead separates and floats toward the bulge. The sound of wet paper stretching grows closer. | *It’s coming for me.* |
| 1.35–1.50 s | False pause | Hold the taut strands and suspended droplet. Cut the breath. Nothing moves for 150 ms. | *Did it stop?* |
| 1.50–1.75 s | Action | The page splits vertically. At contact, the sound of a rip and a brief hold give the pull weight. The paint lashes outward and the backing vanishes into the tear. | *It took me.* |
| 1.75–2.65 s | Follow-through | The page springs back. Thick drops strike first, fine spray drifts, threads snap one by one and a scrap flutters down. Leave time to recognize the spilled colors. | *That was my paint.* |
| 2.65–3.20 s | Aftermath | The slit seals. A last drop creeps under it. The remaining color soaks into the sheet. A small satisfied exhale in IV, silence in V. Clear the private scene. | *The painting ate me.* |

**Camera and impact.** Try a slow 2–3% push toward the cutout during anticipation. At contact, hold the striking pose for 40–60 ms inside the action interval. This hit stop is separate from the earlier 150 ms pause. Release into one short camera jolt, starting at 4–7 CSS pixels at desktop scale and fading over 120–180 ms. Scale it down on smaller screens. Recoil once opposite the pull, then settle. Use the lower end for IV and the upper end for V. Keep the motion inside the private cutout view. The HUD, controls, other players’ cameras and Match clock stay steady.

### Death variations

[Earlier Fold and Peel storyboard](painting-is-hungry/late-catches.png) · Retain the direction of the folds and tears. Replace the illustrated hands with pressure under the paper and tension in the pigment.

| Variation | Anticipation | Action | Follow-through and aftermath |
| --- | --- | --- | --- |
| The Fold | A crease forms on either side. The figure braces between them. | The sheet folds the likeness backward like an accordion. | Pigment squeezes out between the layers. A soaked square slips into the seam. |
| The Peel | The painted surface pulls away from the backing. | The page tears the color off in a single stroke. | Threads snap and the last bead crawls under the tear. |
| The Bloom | A stain swells beneath the center of the cutout. | Pleated petals burst open around a pencil eye. | The eye blinks once. Paint rains down as the petals close. |
| The Unravel | One thread draws taut. | The silhouette unwinds into colored strands. | The loose ends recoil under the paper. |
| The Eraser | A broad eraser shadow approaches. | Alternating strokes scrub the likeness away. | Wet smears and colored crumbs settle. |
| The Wrong Side | The paper bulges behind the cutout. | The blank reverse turns outward. | Pigment drains from the exposed folds. Review this intensity separately. |

The Fold and The Peel are the first playtest pair. The other four come later. Choose one eligible variation per confirmed catch. Keep the act, choice and elapsed time through any result handoff.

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

**Paint serves as gore.** The Hider’s own Camouflage should be recognizable in the spill. A player who hid in a green and yellow meadow sees those greens and yellows squeezed out of the fold. A blank figure releases milky white pigment and flecks of graphite. Keep any crimson accent at the inside of a late tear. Avoid exposed anatomy and realistic blood.

| Material | What it does | What it communicates |
| --- | --- | --- |
| Watercolor | Seeps ahead of the tear, feathers into fibers and leaves a tide mark. | Something is approaching. A trace remains. |
| Gouache | Bursts in opaque clumps and heavy drops at contact. | The force of the strike. |
| Sticky pigment | Bridges the widening gap in thin strings that stretch, narrow and snap at different times. | The figure is resisting the pull. |

Keep all transferred color, splashes, scraps and stains inside the caught Hider’s private scene. Derive color only from authorized paint. Clear it with the likeness when permission ends. Use generic paper and pigment for any remaining result beat.

Keep six original sound layers independently adjustable. Use room tone, human breath, the hunter, canvas movement, paper damage and low sustained tension. Leave gaps between them. Let capture sounds follow the same act limits as the pictures. After the event, return to the ordinary page. Resume only the sounds permitted in the current phase.

## Playtest boundaries

- Preserve every picture pixel used for camouflage, all hit areas, touch and pointer aim, input timing, the one-second miss cooldown and original deadlines. Keep decorative changes outside the searchable area, including shadows and thumbnail art.
- Only the two existing directional Sound Cues convey position. Lower horror audio around both cue windows, including in empty pictures. Never vary atmosphere with cursor distance, picture occupancy or another player's private actions.
- Offer independent horror volume, reduced motion and reduced gore before exposure. Reduced gore always uses an intact paper packet and dry rustle. Omit the struggle, paint burst, violent sounds and impact jolt. Reduced motion uses a static margin and simple outline without push-in, shake, recoil or moving droplets. Apply changes immediately, including during a catch. Avoid flashing. Keep feedback readable when muted.
- Use existing authorized client views. If a shot needs more data, use the fallback and flag the gap for review. No new gameplay events, server timers or permissions are proposed.
- Test preset pictures with one Seeker against one Hider and two Seekers against four Hiders. Check desktop and touch, overlapping bodies, muted audio, late guesses, reconnects and rematches. Ask what players noticed without pointing out the sun. Could they still aim, hear both cues and enjoy painting with friends? When did they suspect who was breathing?

## Ticket order

Horror ticket numbers are local to this plan. The first playtest includes 01–07, with both The Fold and The Peel. Tickets 08–11 are approved follow-ups. Revisit the H01–H02 artwork when applying this direction. H04 and H06 can start independently. When independent changes meet, reuse one set of accessibility controls and one audio context.

| # | Title | Blocked by | What it delivers and how to verify it |
| --- | --- | --- | --- |
| 01 | [Hear the painting wake](../../.scratch/horror/issues/01-awakening.md) | None | Keep the Gallery warm. Test the creak, paper edge, embedded sun and dried wash, cue clarity, mute and reconnect. |
| 02 | [Hunt as predator or prey](../../.scratch/horror/issues/02-predator-and-prey.md) | 01 | Retain role-specific breath and pulse. Replace visible teeth and veins with a shifting shadow, a stare and paint that briefly suggests a grip. Preserve aim and cooldown. |
| 03 | [Hold the final breath](../../.scratch/horror/issues/03-final-breath.md) | 02 | Retract the drips, play five beats, stop decorative motion and hold silence through settlement. Check 30, 120 and 180 seconds. |
| 04 | [Catch a Hider with The Fold](../../.scratch/horror/issues/04-the-fold.md) | None | Select the act once. Wrap an intact figure in I–III. In IV–V test the late timing, resistance, impact and paint squeezing through folds. Check private feedback, overlap, last find and accessibility. |
| 05 | [Reveal the creature on Seeker victory](../../.scratch/horror/issues/05-the-masterpiece.md) | 04 | Close a pencil eye on the result sheet. Check early and late wins, immediate victory, no Reveal and usable rematch controls. |
| 06 | [Become the picture on Hider victory](../../.scratch/horror/issues/06-perfect-camouflage.md) | None | Keep survivor shapes and markers readable throughout the ten-second Reveal. Cover early grace expiry and a settlement reversal. |
| 07 | [Peel away the camouflage](../../.scratch/horror/issues/07-the-peel.md) | 04 | Stage the approach, pause, rip and lingering spill in IV–V. Check a rotated painted copy, blank paper and the clean fallback. |
| 08 | [Open The Bloom](../../.scratch/horror/issues/08-the-bloom.md) | 04 | Open pleated paper around a blinking eye. Verify closure and cleanup. |
| 09 | [Unravel the silhouette](../../.scratch/horror/issues/09-the-unravel.md) | 04 | Pull painted fibers taut without leaving fragments behind. |
| 10 | [Erase a caught Hider](../../.scratch/horror/issues/10-the-eraser.md) | 04 | Rub away the paper likeness in strokes. Check static feedback and immediate cancellation. |
| 11 | [Turn the paper inside out](../../.scratch/horror/issues/11-the-wrong-side.md) | 04 | Turn the cutout’s blank side outward. Review intensity separately and suppress strong effects in reduced modes. |

## Shared verification

- On desktop and portrait touch, compare the [layered environment](#framed-painting) in motion and still. Check guesses at all four picture edges while the foreground sways. Confirm the inner frame stays fixed, the controls remain usable and reduced motion stops parallax. Ask players to point out the searchable area before explaining the frame.
- Check act boundaries one millisecond before, at and after each threshold. Confirm that a catch at 15,001 ms remaining in a 120-second Search stays gentle even if rendered late. At 15,000 ms it can fold the cutout. Repeat at 5,001 and 5,000 ms for the final escalation. Test settlement, early victory, interrupted playback and both reduced settings. No catch means no body horror.
- Replay the same painted catch in IV and V. Check the reach and brief hold in IV, the stronger struggle and silence in V, and the faceless figure in both. Ask players what they expected before the strike and whose colors they recognized afterward.
- Check the [late catch timing](#late-catch-timing) at 350, 1,350, 1,500, 1,750, 2,650 and 3,200 ms. Verify that only the caught Hider sees the jolt or spill. Test an unpainted cutout, a last find, loss of permission and changing reduced settings mid-pull.
- Read [client architecture](../architecture/client-architecture.md), [UI guidance](../development/implementation.md#use-the-existing-mockup-ui) and the [definition of done](../development/implementation.md#definition-of-done). File paths in tickets are relative to the repository root. Files marked new are proposed. Check for existing work before adding one. Files introduced by a blocker become available when it lands.
- Start with a failing public behavior in the named suite. Use controlled server time and seeded fixtures. Cover success, rejection or interruption and every relevant timed boundary one millisecond before, at and after. Where variations are selectable, force each in tests without adding a production control.
- Use preset pictures and isolated browser contexts for 1 Seeker against 1 Hider and 2 Seekers against 4 Hiders. Compare Sketchbook on desktop and portrait touch. Inspect recipient frames for privacy and listen for cue masking on real speakers or headphones. Record any device checks still pending.
- Run the [root checks](../../README.md#run-locally) with the pinned toolchain. Use `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:worker`, `npm run build` and `npm run test:e2e`. Record revision, fixture, seed, test IDs, visual differences and gaps. Exclude room codes, private pictures and payloads.
- Keep server rules, recipient permissions, schemas, hit tests and paint history unchanged. Use the existing Phaser scene and HTML/CSS HUD. Use original visual and audio assets.
