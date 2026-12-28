# Brush & Seek — The Painting Is Hungry

*Paint yourself. Hide yourself. Lose yourself.*

[Five-act Search mockup](#the-search-in-five-acts) · [Ten changes in the margins](#ten-changes-in-the-margins) · [Death scenes for Acts I–III](#the-paper-packet) · [The Fold](#the-fold) · [The Peel](#the-peel)

**A cheerful painting game where something gradually feels wrong.** Players should spend Search studying their friends’ brushwork. The best scare is a player interrupting the conversation to ask, “Was that sun looking at me?”

This is the design target for the [11 horror tickets](#ticket-order). [H01](../implementation/h01-awakening.md) and [H02](../implementation/h02-predator-and-prey.md) record earlier builds. Their timing and role work carries forward. The earlier mockups document the layout. Use the revised direction below for the next playtest. The [rules](game-design.md), [glossary](context.md) and [phase permissions](state-machine.md) still apply.

## The secret behind the canvas

> You're painting yourself to convince the monster that you're part of its world.

Something behind the four pictures feeds on what it recognizes as human. Seekers are its eyes. Leave that out of the tutorial. Let the group discover it through the sound of breathing, what happens to a caught friend and the words on the result sheet.

- **Keep the Sketchbook.** Preserve the watercolor, handwriting, paper controls and bright pictures. Keep every live Hider’s model, proportions, Pose, expressionless silhouette and paint exactly as they are. Leave the Lobby, selection and Hiding entirely playful.
- **Let sound lead.** The room gets quieter. Breathing becomes easier to hear. Give a player time to wonder whose breath it is.
- **Make the edges unreliable.** Use an occasional childlike pencil drawing, a shadow that stays behind or a corner that lifts by itself. A drawing can acknowledge the person at the screen. Keep the center trustworthy.
- **Reserve paper body horror for a confirmed catch in Acts IV–V.** Only the caught Hider gets that close-up. In IV the painting learns how to defeat the cutout’s resistance. In V it lets the cutout think it has escaped. Even at one second left, a player still searching sees an ordinary painting. No automatic full-screen jump scare, monster portrait or realistic anatomy.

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
| [Principles of animation](https://www.clipstudio.net/en/animation/12-principles/), Little Nightmares and Carrion | Let posture reveal the threat before contact. Give each attempt to resist a physical consequence. Let paper, liquid and loose fibers keep moving after the figure stops. |
| [DOOM’s Glory Kills, developer interview](https://www.youtube.com/watch?v=lanGzzCAlCc) and [DOOM Eternal comparisons](https://www.youtube.com/watch?v=zXes95xZ8uo) (graphic footage) | Compare how the direction of force, number of contacts and aftermath distinguish the finishers. Stage ours from the caught player’s point of view using folds, friction and wet paint. |
| [Skai Chow on animating the Revenant Leader in DOOM: The Dark Ages](https://80.lv/articles/preparing-character-animations-for-doom-the-dark-ages) | Block out the key poses first. The victim’s last reach tells a story. In The Peel, let the Hider catch their own brushwork and try to put it back. |
| [Masahiro Sakurai on hit stop](https://www.youtube.com/watch?v=tycbMSjDDLg) and [Jan Willem Nijman on screen shake](https://www.youtube.com/watch?v=AJdEqssNZ-U) | A brief contact hold and directional recoil can give a heavy impact weight. Keep that force inside the caught Hider’s view. |

## Framed painting

**Option A is the approved environment direction.** A thin, continuous ivory frame marks the searchable picture. Beyond it, the Sketchbook landscape carries on into the distance. At first the frame tells players where to look. By Feeding Time they should wonder whether it’s keeping something out or trapping them inside.

Use [the Act I meadow](#i-the-gallery) for composition and depth. Keep the original playable picture and faceless Hider at their existing scale. The frame stays visible on all four pictures.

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

These five stills follow a Seeker through one two-minute Search with four Hiders still hidden. Watch the sun at the upper left and the paint beneath the leaves at the lower right. The white Hider gives a reference for scale. In play, preserve the original picture pixels and keep act names and transitions out of the HUD.

If the Seeker finds someone, only the caught Hider sees [the paper packet](#the-paper-packet) in Acts I–III or one of two late scenes, [The Fold](#the-fold) or [The Peel](#the-peel), in Acts IV–V.

### I. The Gallery

**120–60 s left.** Flowers sway as clouds drift past the smiling sun. A brush stroke beneath the leaves ends in five uneven drips. You hear the room, paper, brush and one ordinary wooden creak.

![At 1:42 the sun smiles with closed eyes. Flowers and branches surround the ivory frame of the windmill meadow.](painting-is-hungry/framed-meadow.png)

### II. Something Is Listening

**60–30 s left.** A cloud passes over the sun. When it clears, one eye is open. One drip seems longer. Leave space for the first Sound Cue. As the room quiets, a distant inhale gives way to the Hider’s first pulse.

![At 0:47 one eye has opened above the cloud. A long drop of green paint hangs from the leaves.](painting-is-hungry/meadow-listening.png)

### III. The Hunt

**30–15 s left.** Something shifts behind the distant trees. A branch sweeps past and it’s gone. A bead of paint climbs toward the frame. After the second Sound Cue, something scratches under the paper. Hiders hear ragged breaths. Seekers hear a slow sniff.

![At 0:22 the sun stares with a flat mouth. Dark green drops gather under the branch, clear of the meadow.](painting-is-hungry/meadow-hunt.png)

### IV. Feeding Time

**15–5 s left.** A shadow moves against the wind. Leaves curl with the five paint runs. For a moment the gaps suggest fingers trying to pry up the outer trim. Paper pulls tight. A Hider struggles for air. The Seeker’s breathing is steady and far too close.

![At 0:09 five wet green trails curl sideways from the tree to the right edge of the frame. The sun has lost its mouth.](painting-is-hungry/meadow-feeding.png)

### V. The Final Breath

**5–0 s left.** The grip recedes. Ambience falls away. One pulse, a close breath, then silence. On the [last beat](#timing-and-the-last-five-beats), clouds, branches and flowers stop together. The Seeker can still guess.

![At 0:01 only two pencil dots remain where the sun was. Five dry stains sit outside the frame. The meadow is still bright.](painting-is-hungry/meadow-final-breath.png)

**Earlier studies** · [Sun expressions](painting-is-hungry/00-margin.png) · [I](painting-is-hungry/01-gallery.png) · [II](painting-is-hungry/02-listening.png) · [III](painting-is-hungry/03-hunt.png) · [IV](painting-is-hungry/04-feeding.png) · [V](painting-is-hungry/05-final-breath.png). The [framed painting](#framed-painting) replaces the isolated sun card and separate hand.

### Between glances

**Swap the drawing in a single cut.** Across an occasional picture switch, replace a smile with a flat mouth. Keep every surrounding mark fixed. No tween, flash, sting, prompt or reward. Sometimes restore the original before a player looks back. Sometimes let a friend see it too.

**Let material changes take time.** A bead moving uphill should be easy to dismiss at first. The grip depends on the space between the marks. Never add a wrist, knuckles or a detailed hand illustration.

Choose a few changes per Match and leave long stretches alone. The act sets the strongest permitted effect. Skip some events and vary their timing. Avoid changing all the motifs together or rewarding repeated switching. A drawing may face the viewer without tracking their gaze. Keep changes independent of picture identity, positions, hidden occupants and private actions. Omit a detail if there is no spare margin.

### Ten changes in the margins

[Open the full-screen comparison](painting-is-hungry/margin-preview.html) locally in a browser. Choose a detail or use the arrows, then select **Show original** to compare it with the Act I meadow. The preview keeps the same picture inside the ivory frame. Each still shows one possible moment in a separate Search.

| Full gameplay view | Act | Where to look |
| --- | --- | --- |
| [Bird and shadow](painting-is-hungry/view-bird.png) | II | A swallow’s shadow crosses the grass below the poplars. |
| [Independent shadows](painting-is-hungry/view-leaf.png) | II | A leaf hangs on the left while its shadow drifts away. |
| [Child’s pencil drawing](painting-is-hungry/view-family.png) | II | Two pencil figures reach across a gap beside the house. |
| [Peeling corner](painting-is-hungry/view-corner.png) | III | A figure in yellow appears under the lower left corner. |
| [Turning flowers](painting-is-hungry/view-flowers.png) | II | Pink flowers in the lower left face the viewer. |
| [Footsteps in grass](painting-is-hungry/view-grass.png) | III | A trail of flattened grass leads toward the poplars. |
| [Breathing paper](painting-is-hungry/view-breath.png) | II | The surface of the paper swells beside the right edge. |
| [Pressure beneath the page](painting-is-hungry/view-pressure.png) | IV | Paper gathers against the right edge of the frame. |
| [Distant figure](painting-is-hungry/view-figure.png) | III | A pencil figure stands on the path beyond the left edge. |
| [Paint fingerprints](painting-is-hungry/view-prints.png) | IV | Green prints trail down the right side of the frame. |

In I, establish the ordinary version of whichever details the round will use. A painted bird casts a shadow, a small pencil family stands beside a house, the paper lies flat. In II–IV let a few details change at separate moments. In V leave the evidence in place and follow the [last five beats](#timing-and-the-last-five-beats). Freeze every layer on the last beat.

#### Close-ups over time

Read each row from left to right. These close-ups enlarge the margins outside the searchable picture. The act beside each detail is the earliest it can change. Only the peeling corner depends on the drawing above it.

**Top · Bird and shadow (Act II).** A bird flies behind a branch. Only its shadow emerges, glides a little farther and stops.

**Bottom · Independent shadows (Act II).** A leaf settles. Its shadow moves once more, this time against the breeze.

![A blue swallow vanishes behind leaves while its shadow crosses the grass. Below, a leaf hangs still as its shadow swings to the left.](painting-is-hungry/margin-shadows.png)

**Top · Child’s pencil drawing (Act II).** Across a glance, one stick figure disappears from the family. The others still hold their arms out across the gap. Never match the drawing to the team or catch count.

**Bottom · Peeling corner (Act III).** A loose corner curls up just enough to reveal the missing stick figure on the sheet beneath. Use this reveal only if the drawing appeared earlier.

![A figure in yellow disappears from between two outstretched arms. Below, the paper curls up to reveal the same figure alone on the next sheet.](painting-is-hungry/margin-drawing.png)

**Top · Turning flowers (Act II).** One flower turns away from the sun. Later a few more face the viewer while their stems still sway in the wind.

**Bottom · Footsteps in grass (Act III).** Blades flatten in alternating patches, pause, then spring back. The last patch stays down. Nobody appears.

![One pink flower turns toward the viewer, then the other two follow. Below, a trail appears in the grass and fades until one hollow remains.](painting-is-hungry/margin-meadow.png)

**Top · Breathing paper (Act II).** The grain along the outer trim rises and falls with a faint inhale. The inner edge stays perfectly straight.

**Bottom · Pressure beneath the page (Act IV).** The broad rise of the paper narrows to a traveling bulge. It meets the outside of the ivory trim and flattens against it.

![The paper swells and settles. Below, a ridge travels to the right and bunches against the straight ivory frame.](painting-is-hungry/margin-paper.png)

**Top · Distant figure (Act III).** A tiny pencil mark beside the far road is closer after a cloud passes. A branch sweeps past and the road is empty. Keep it outside the frame and visually distinct from a playable Hider.

**Bottom · Paint fingerprints (Act IV).** Small wet prints appear one at a time along the outer trim. The first is already drying when the last arrives. Use the scenery’s palette and leave the source unseen.

![A pencil figure approaches along the road and vanishes behind a passing branch. Below, green prints appear on the trim. The last print is still dripping.](painting-is-hungry/margin-traces.png)

For example, one round might follow the pencil family from the house to the underside of the page. Another might follow a bird’s shadow, flattened grass and a dent in the trim. Leave enough quiet between changes for players to return to studying the paint. Keep these details silent around the Sound Cues. A cloud shaped like a mouth, a self-completing pencil line or a drop climbing the timer’s underline can substitute for a detail where space permits. Keep every digit legible.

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
| IV · Intelligent predator (B) | The Hider tries to protect themselves. The painting feels where they push back, changes its attack and takes away that support. The Hider feels helpless. | Let the effort register in a strained inhale. Answer it with the sound of the material giving way. End on a quiet exhale. |
| V · Cruel artist (C) | The desperate Hider fights back. The painting deliberately gives ground. Let the Hider achieve something visible before the painting turns that success against them and finishes its work. | Break the held silence only on confirmation. Leave space for a breath of relief. Interrupt it with the reversal. Let the last image settle in silence. |

**Keep the player faceless in every frame.** Start from the last authorized Pose, facing, rotation and brushwork. Only a disposable paper likeness can struggle. Its shoulders recoil, its feet brace and its weight shifts onto the arm holding it up. Show the instant that arm stops supporting it. Keep the live model, proportions, paint, hit mask and controls unchanged.

Give immediate caught feedback. Every attempt to escape is part of the animation. The painting responds to the cutout’s staged movements. Never ask for input, suggest the catch can be undone or react to a real player’s taps.

In Acts I–III the crease lands on the wrapping. Keep those brief scenes around **1.8 seconds**. Only in IV–V can the crease cross the figure and liquid paint spill out. A whole Match can end without body horror.

### The paper packet

Read each row left to right as a separate confirmed catch. From top to bottom, the packet pops away (I), slips under the page (II) or crumples (III). The boards use the same meadow Camouflage so you can follow the yellow flowers through the folds.

![Top row, Act I. The sealed packet pops into the air. Middle row, Act II. It slips beneath the page. Bottom row, Act III. The packet crumples only after the cutout is completely covered.](painting-is-hungry/early-catches.png)

### The Fold

**Act IV, top row.** One flap pins an arm. The cutout braces against the opposite flap, giving the painting its next point of attack. **Act V, bottom row.** The cutout gets an arm out. Hold just long enough to see it take the weight before the floor folds across it.

![In IV the closing flaps trap both arms and squeeze a wet square into a seam. In V the cutout lifts itself clear before a crosswise fold slams the paper flat, leaving a spray of meadow colors.](painting-is-hungry/fold-catches.png)

### The Peel

**Act IV, top row.** The cutout catches its own brushwork with both hands. The pull turns sideways. **Act V, bottom row.** The repair holds. Even after the paint comes away, the blank cutout almost gets back up. Watch where it plants its hand.

![In IV threads of pigment stretch sideways and snap over a slit. In V the seam opens under the supporting hand. Only a patch of meadow with a single yellow flower remains.](painting-is-hungry/peel-catches.png)

### Late catch timing

**Test 3.2–4.2 seconds for IV and 4.2–5.5 seconds for V**, including the aftermath. These are private animation targets. The Match clock, settlement, victory and rematch controls never wait for playback.

Give each scene a distinct action, rhythm and final image. Before animating, sketch the poses that show what the cutout wants, how the painting answers and what remains. Read them as plain silhouettes. The Fold should be recognizable from a body braced between closing planes, The Peel from a figure clutching a second surface. If the poses look interchangeable, revise them before adding liquid or camera movement.

**The Peel provides a timing example for comparing the two acts.** Each interval is measured from the start of the private scene. Other variations have their own beats.

| Beat | IV · The painting counters resistance | V · The painting allows hope |
| --- | --- | --- |
| Recognition | 0–0.35 s · Show the Hider’s own brushwork. A corner lifts at the shoulder. | 0–0.35 s · The same small flaw appears. |
| First attempt | 0.35–1.20 s · The cutout presses the corner flat. The lifted edge travels under its hand. | 0.35–1.40 s · The cutout smooths the corner down. The repair holds until the hand moves away. |
| Struggle | 1.20–2.35 s · The surface lifts the arm. The cutout catches the loose layer with both hands and leans back. | 1.40–2.65 s · The cutout pulls its colors back against its chest. The painting lets go. The figure regains its balance. |
| Reversal | 2.35–3.10 s · The pull changes direction. The paint tears free and the blank backing falls into the seam. | 2.65–3.55 s · A pull from below strips off the entire painted layer. The blank figure falls, plants a hand and starts to stand. |
| Aftermath | 3.10–3.80 s · Sticky threads part at different times. A last bead slips underneath. | 3.55–4.80 s · The seam takes the supporting hand and pulls the rest through. A colored impression remains where the figure tried to stand. |

**Camera and impact.** Some scenes build through friction or a slow stretch. Let those play in a steady shot. For a heavy contact, try a 40–60 ms hold followed by a short recoil opposite the force. Start at 4–7 CSS pixels at desktop scale and settle over 120–180 ms. Scale down on small screens. A slow 2–3% push can draw attention to a failing grip. Save the strongest jolt for the decisive contact. Let smaller impacts register through posture, sound and pigment. Keep the HUD, controls and other players’ views steady.

### Death variations

[Earlier Fold and Peel storyboard](painting-is-hungry/late-catches.png) · Keep the paper textures and direction of force. Show pressure, shadows and tension in pigment in place of illustrated hands. Keep the source of the force unseen.

**First playtest**

| Variation | IV · Intelligent predator | V · Cruel artist | Rhythm and final image |
| --- | --- | --- | --- |
| **The Fold** | The floor folds up. The cutout falls onto both hands. A flap pins one arm. When the free arm pushes back, the opposite flap traps it and folds the legs underneath. | The cutout pries the flap open and gets an arm outside. The page waits until the figure shifts its weight onto that arm. A crosswise fold takes the support away. The sheet doubles over and slams flat. | Three increasingly heavy folds squeeze color out at different edges. A soaked square slips into the seam. Test 4.2 s for V. |
| **The Peel** | The cutout tries to repair its shoulder, then hangs on to its own painting. The page pulls across the grip. | The repair works briefly. After losing its colors the blank figure almost stands before the page takes it too. | A long sticky peel, a tug in near silence, then a sharp separation. Let the audience recognize the detached brushwork. Use the [timing example](#late-catch-timing). |

**Follow-ups**

| Variation | IV · Intelligent predator | V · Cruel artist | Rhythm and final image |
| --- | --- | --- | --- |
| **The Bloom** | A stain pulses under the cutout’s hands. As it cups the spot, pleated petals push between its arms and force them apart. | The figure tears out the first petal and throws it away. The stain goes still. A new fold opens at every point the figure touched. It drops to its knees as the flower opens. | Pulses crowd together, then paper pops open in a shower of paint. A pencil eye at the flower’s center blinks once before the petals close. Test 4.5 s for V. |
| **The Unravel** | A tug at one foot trips the cutout. It seizes a loose thread. The thread winds around both arms and pulls the figure apart into painted fibers. | The thread goes slack. The cutout frees a foot and crawls away. Each movement winds another loop around its arms. A sudden pull spins it back into the seam. | Uneven tugs give way to rapid winding. The last suspended strand snaps and recoils. Test 4.3 s for V. |
| **The Eraser** | A sideways rub removes part of the paper arm. The figure turns to shield itself. The next stroke takes the supporting leg. A downward pass removes the rest. | The figure crawls clear of a stroke that deliberately misses. It reaches the trim and hoists itself up. A slow pass follows it down. After a pause the eraser returns for one surviving mark. | Short scrapes, a long drag, then a tiny finishing rub. Only colored crumbs remain. Keep the camera still. Test 5.0 s for V. |
| **The Wrong Side** | Ineligible. | The cutout’s shadow moves first and catches its feet. It braces both hands against the sheet and gets one foot loose. The shadow pins that foot again. The page turns the cutout through itself as its hands slip one at a time. | A reversed rustle stretches into a muffled wet snap. Pigment drains from a blank, reversed impression in the paper. Test 5.2 s in a separate intensity review. |

Choose one eligible variation on confirmation and preserve the act, choice and elapsed time across the result handoff. Only **The Fold** and **The Peel** enter the first playtest. When the follow-ups are available, keep **The Wrong Side exclusive to V**. A blank cutout can still lose a layer of milky paper and graphite. Keep all color and damage within the private copy.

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
| 02 | [Hunt as predator or prey](../../.scratch/horror/issues/02-predator-and-prey.md) | 01 | Retain role-specific breath and pulse. Vary a few [margin details](#ten-changes-in-the-margins) across rounds. Test a quiet interval, a change across a glance and a gradual change. Preserve aim and cooldown. |
| 03 | [Hold the final breath](../../.scratch/horror/issues/03-final-breath.md) | 02 | Retract the drips, play five beats, stop decorative motion and hold silence through settlement. Check 30, 120 and 180 seconds. |
| 04 | [Catch a Hider with The Fold](../../.scratch/horror/issues/04-the-fold.md) | None | Lock the act on confirmation. Wrap the intact figure in I–III. In IV counter the bracing arm. In V let it reopen the flap before the crosswise fold. Check privacy, overlap, last find and accessibility. |
| 05 | [Reveal the creature on Seeker victory](../../.scratch/horror/issues/05-the-masterpiece.md) | 04 | Close a pencil eye on the result sheet. Check early and late wins, immediate victory, no Reveal and usable rematch controls. |
| 06 | [Become the picture on Hider victory](../../.scratch/horror/issues/06-perfect-camouflage.md) | None | Keep survivor shapes and markers readable throughout the ten-second Reveal. Cover early grace expiry and a settlement reversal. |
| 07 | [Peel away the camouflage](../../.scratch/horror/issues/07-the-peel.md) | 04 | Contrast the sideways tug in IV with the successful repair and second fall in V. Test the [two timelines](#late-catch-timing), rotated paint, blank paper and fallback. |
| 08 | [Open The Bloom](../../.scratch/horror/issues/08-the-bloom.md) | 04 | In IV force the hands apart. In V let the cutout remove one petal before the others open. Verify one blink and cleanup. |
| 09 | [Unravel the silhouette](../../.scratch/horror/issues/09-the-unravel.md) | 04 | Catch the gripping arms in IV. Allow a brief crawl in V before the thread winds tight. Check retraction and cleanup. |
| 10 | [Erase a caught Hider](../../.scratch/horror/issues/10-the-eraser.md) | 04 | Vary the passes by act. In V include the deliberate miss and return for one mark. Verify static feedback and immediate cancellation. |
| 11 | [Turn the paper inside out](../../.scratch/horror/issues/11-the-wrong-side.md) | 04 | V only. Let the shadow catch the cutout, release a foot and turn it through the sheet. Review intensity separately. Suppress strong effects in reduced modes. |

## Shared verification

- On desktop and portrait touch, compare the [layered environment](#framed-painting) in motion and still. Check guesses at all four picture edges while the foreground sways. Confirm the inner frame stays fixed, the controls remain usable and reduced motion stops parallax. Ask players to point out the searchable area before explaining the frame.
- Check act boundaries one millisecond before, at and after each threshold. Confirm that a catch at 15,001 ms remaining in a 120-second Search stays gentle even if rendered late. At 15,000 ms it can fold the cutout. Repeat at 5,001 and 5,000 ms for the final escalation. Test settlement, early victory, interrupted playback and both reduced settings. No catch means no body horror.
- Compare seeded rounds with different [margin details](#ten-changes-in-the-margins). For the same seed and viewing sequence, empty pictures and different Hider positions must produce identical decorations and timing. Check that the pencil family appears before the corner lifts, reduced motion keeps the margins still and the last beat freezes every decorative layer.
- Replay the same painted catch in IV and V. With sound muted, ask what the figure tried to do, when it seemed safe and how the painting responded. With the picture hidden, compare the rhythms of The Fold and The Peel. Check that each leaves a different final image and the figure stays faceless.
- Check each variation’s own transitions and duration, including [both Peel timelines](#late-catch-timing). Force The Wrong Side in IV and verify it cannot play. Only the caught Hider sees the struggle, recoil or spill. Test blank paper, a last find, loss of permission and switching reduced settings between impacts. Verify a longer scene never delays a result or intercepts controls.
- Read [client architecture](../architecture/client-architecture.md), [UI guidance](../development/implementation.md#use-the-existing-mockup-ui) and the [definition of done](../development/implementation.md#definition-of-done). File paths in tickets are relative to the repository root. Files marked new are proposed. Check for existing work before adding one. Files introduced by a blocker become available when it lands.
- Start with a failing public behavior in the named suite. Use controlled server time and seeded fixtures. Cover success, rejection or interruption and every relevant timed boundary one millisecond before, at and after. Where variations are selectable, force each in tests without adding a production control.
- Use preset pictures and isolated browser contexts for 1 Seeker against 1 Hider and 2 Seekers against 4 Hiders. Compare Sketchbook on desktop and portrait touch. Inspect recipient frames for privacy and listen for cue masking on real speakers or headphones. Record any device checks still pending.
- Run the [root checks](../../README.md#run-locally) with the pinned toolchain. Use `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:worker`, `npm run build` and `npm run test:e2e`. Record revision, fixture, seed, test IDs, visual differences and gaps. Exclude room codes, private pictures and payloads.
- Keep server rules, recipient permissions, schemas, hit tests and paint history unchanged. Use the existing Phaser scene and HTML/CSS HUD. Use original visual and audio assets.
