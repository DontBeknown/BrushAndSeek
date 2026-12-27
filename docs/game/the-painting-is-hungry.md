# Brush & Seek — The Painting Is Hungry

**Approved design · Implementation pending**

*Paint yourself. Hide yourself. Lose yourself.*

This is a creative brief and approved work order. The [game rules](game-design.md), [glossary](context.md) and [phase permissions](state-machine.md) remain in force. See the [11 implementation tickets](#ticket-order).

## The secret behind the canvas

> You're painting yourself to convince the monster that you're part of its world.

Something lives behind all four pictures. It feeds on whatever it recognizes as human. A Hider's white silhouette is a person already losing their humanity. Each brush stroke helps them pass for scenery. Each successful guess tells the creature where to bite.

The Seekers are its eyes. Every meal makes the paintings look more alive. Let the players piece that together from the breathing, the finds and the endings. Keep this explanation out of the tutorial.

Start with friends laughing at someone trying to pass for a tree. End with the same group holding their breath. The emotional sequence is **fun → suspicion → unease → panic → body horror → disturbing realization**.

## Creative references

Use these as direction for original artwork, motion and sound. The right column describes our interpretation.

| Reference | What to bring into Brush & Seek |
| --- | --- |
| [Dead by Daylight — heartbeat visual support](https://forums.bhvr.com/dead-by-daylight/kb/articles/383) | Pair the prey's pulse with a visible beat in the paper frame. Drive it by time so it cannot reveal proximity. |
| [Alien: Isolation — animating the predator](https://blog.playstation.com/archive/2014/10/07/creative-assembly-brought-iconic-monster-life-alien-isolation) | Keep the hunter patient and deliberate as the prey panics. Give it time to sniff, listen and go still before striking. |
| DOORS | Warn players with a familiar environmental detail. The first creak comes from the picture frame. |
| The Mortuary Assistant | Change details people thought they knew. A painted flower gradually opens an eye. |
| [Dead Space — remake systems](https://www.gamedeveloper.com/design/diving-into-the-nightmarish-new-systems-of-the-dead-space-remake) | Reveal anatomy in layers, beginning with the player's own camouflage. |
| Little Nightmares | Convey helplessness with oversized fingers and joints that bend the wrong way. |
| Carrion | Give the tendrils weight as they pull a body under the canvas. |
| Doki Doki Literature Club! | Let the cheerful interface itself betray the player. |

## The Search in five acts

Keep the Lobby, picture selection and Hiding warm and playful. Preserve the hand-painted Sketchbook look. The first warning arrives during Search.

| Default time left | Stage | What players see | What players hear |
| --- | --- | --- | --- |
| 120–60 s | The Gallery | Warm watercolor, friendly timer, ordinary paper controls. | Gentle ambience, brush on paper, one wooden creak like someone shifting behind a wall. |
| 60–30 s | Something Is Listening | Warmth drains from the frame. Hairline cracks appear. Timer ink bleeds. Something shifts under the border. | Give the first Sound Cue space. Ambience recedes. A distant inhale sounds almost human. The next one doesn't. Wet clicks and the Hider's first heartbeat follow. |
| 30–15 s | The Hunt | Crimson travels along fine veins. The frame breathes like lungs. The timer pulses and the Seeker's pointer begins to change. | After the second Sound Cue, introduce nasal sniffing, nails on stretched canvas, an irregular pulse and a huge animal's low purr. |
| 15–5 s | Feeding Time | Fingers curl over the frame. The wood bows inward. Teeth show beneath the trim. | Prey gasps for air. The hunter answers each confirmed find with a satisfied growl. |
| 5–0 s | The Final Breath | The frame prepares to bite. Keep the timer legible and the play area clear. | Strip sounds away until the players can hear themselves breathing. |

**Approved timing.** Enter each later act at 1/2, 1/4, 1/8 and 1/24 of Search remaining. Scale the five beats below evenly across that last interval. A 30-second Search crosses at 15, 7.5, 3.75 and 1.25 seconds. For short rounds, let the beats merge into one breath, dropping secondary sounds before they overlap. A late arrival or reconnect picks up the current act without replaying missed events.

| Default seconds left | The Final Breath |
| --- | --- |
| 5 | Drop environmental ambience. |
| 4 | One enormous heartbeat. |
| 3 | A close inhale seems to come from behind the player. |
| 2 | The frame contracts like a jaw, entirely inside its decorative margin. |
| 1 | The creature holds its breath. |
| 0 | Freeze controls as usual. Hold silence through settlement, up to 150 ms. Wait for the confirmed outcome. |

## Two sides of the hunt

**Hider — the prey.** Take the pulse from roughly 65 to 155 BPM. Human breathing becomes ragged. Veins pulse through the paper. The brush starts to sound wet and fleshy. The timer mimics a failing heartbeat. In the final seconds the animal sounds impossibly close. An optional private muscle twitch belongs in a Hider portrait or decorative reflection, away from the silhouette used to aim and paint.

**Seeker — the predator.** Keep breathing deep and controlled. A pointer develops a claw, then a pupil, with the same aim point. On touch, a jaw closes around the tap. A confirmed miss snaps shut on air. A find ends in a bite and swallow. Switching pictures sounds like a heavy eyelid opening. Sniffing accelerates near the end. The realization should be *That breathing has been coming from me.*

**After each meal.** Where a find is already public to the viewer, let one more painted flower on the frame open an eye. Use only information that viewer already has. In a one-Hider Match, save the eye for the victory screen.

## Death sequence — The Canvas Feeds

The signature close-up lasts about 1.8 seconds. This storyboard describes **The Peel**. **The Fold** uses the same recognition, consumption and restoration beats, replacing the middle with a paper-folding death.

| Time | Picture | Sound |
| --- | --- | --- |
| 0.00–0.15 s · Recognition | On a confirmed find, outline the body in white. The head twists toward the viewer from any pose. Two black eyes open. | A sharp intake of breath. |
| 0.15–0.45 s · Separation | The player's brush strokes stretch and peel like wet skin. Pale unfinished anatomy and red muscle fibers appear. The mouth opens too far. | Wet adhesive lifting from paper. |
| 0.45–0.85 s · Inversion | The spine arches backward. Elbows and knees reverse. Ribs spread like spider legs. Something grabs the body from behind. | Three bone cracks and a muffled scream. |
| 0.85–1.40 s · Consumption | A vertical mouth opens in the canvas. Long black fingers fold the body into an impossibly narrow gap. The arms reach toward the viewer. | A deep bite, tearing canvas, a heavy swallow. |
| 1.40–1.80 s · Restoration | The canvas seals. The original picture returns. A hand presses against the underside for a moment, then disappears. | One satisfied exhale. |

### Death variations

| Variation | Direction | Scope |
| --- | --- | --- |
| The Fold | Crease the body like paper, halving it again and again. Break a joint on each crease. Finish with a tiny painted square slipping between the teeth. | First playtest, signature death |
| The Peel | Strip the painted surface away with the outer layer of the body. | First playtest |
| The Bloom | The rib cage flowers open around a blinking eye. | Later, surreal horror |
| The Unravel | Painted flesh separates into strings that the frame pulls taut and reels in. | Later, organic horror |
| The Eraser | An unseen hand rubs the struggling silhouette away in violent strokes. | Later, psychological horror |
| The Wrong Side | Turn the body inside out before pulling it behind the canvas. | Later, strongest gore, separate review |

### What each player receives

- **Caught Hider** gets the personal close-up using their last authorized appearance. An unpainted body folds as white paper. A disconnect or missing artwork falls back to the ordinary caught state.
- **Seeker** gets a brief outline at the authorized find location and a compact bite that clears immediately. A second Hider directly underneath remains clickable. Use a frame-only reaction if no authorized position is available.
- **Other Hiders** may hear a centered, muffled scream and see the frame flinch only when their existing view already discloses a find. Never disclose a new location, picture or identity.
- **Last find** moves immediately to Seeker victory. Carry the close-up onto the result screen for authorized viewers. Keep the outcome and controls available. Never replay a death after reconnect or show one for a rejected guess.

## Endings

### Seeker victory — The Masterpiece

The final swallow becomes a slow pullback on the victory screen. The wooden frame resolves into twisted human bodies. The four pictures sit in the face of one enormous creature. The Seeker's cursor, or the last touch mark, becomes its pupil. The eye closes.

> **ALL HIDERS FOUND**
>
> *Thank you for feeding me.*

Use illustrated stand-ins where the viewer lacks access to picture content. Seeker victory skips Reveal.

### Hider victory — Perfect Camouflage

The creature screams in frustration. The warm palette returns. During the existing 10-second Reveal, show the surviving Hiders where they finished. In the final moments, their outlines dissolve, limbs flatten into the artwork and eyes close. Keep their locations readable with separate markers until Reveal ends.

> **HIDERS WIN**
>
> *You belong here now.*

The survivors have become permanent scenery. Use the same ending for an early win on Seeker grace expiry. Never start it just because the clock reads zero.

## Art and audio direction

| Familiar material | What it becomes |
| --- | --- |
| Watercolor | Bleeding pigment |
| Gouache | Thick organic tissue |
| Paper fibers | Muscle fibers |
| Wooden frame | Exposed bone |
| Decorative flowers | Wounds that open like flowers |
| Ink splashes | Coagulated blood |
| Brush bristles | Teeth and hair |
| Paint palette | Blinking eyes |

| Color | Hex | Use |
| --- | --- | --- |
| Aged paper | `#E8DCC3` | Innocent surface |
| Dead flesh | `#B99483` | Exposed anatomy |
| Dried blood | `#651D25` | Borders |
| Fresh pigment | `#A42D32` | Find effects |
| Bruised purple | `#402839` | Shadows |
| Living black | `#160F15` | Mouths and eyes |

Mix six independently adjustable layers of original sound. Leave space between events. The hunter goes quiet just before it strikes.

| Layer | Sound sources |
| --- | --- |
| Environment | Wind, rustling paper, distant room tone |
| Human | Heartbeats, breathing, swallowing, trembling |
| Predator | Sniffs, growls, moving jaws, inhalation |
| Canvas | Stretched fabric, cracking wood, wet paint |
| Body horror | Tendons stretching, joints breaking, flesh folding |
| Tension | Low drones, bowed textures, dissonant sustained tones |

## Playtest boundaries

- Preserve every picture pixel used for camouflage, all hit areas, input timing, the one-second miss cooldown and the original deadlines. Keep decoration outside the searchable area.
- Only the two existing directional Sound Cues convey position. Lower horror audio around both cue windows, including in empty pictures. Never vary atmosphere with cursor distance, picture occupancy or another player's private actions.
- Offer independent horror volume, reduced motion and reduced gore before exposure. Reduced gore substitutes a clean paper fold and dry rustle. Reduced motion uses static changes and a simple outline. Avoid flashing. Retain readable feedback with audio muted.
- Use existing authorized client views. If a desired shot needs more data, use the fallback described above and flag the gap for review. No new gameplay events, server timers or permissions are proposed.
- Test preset pictures with one Seeker against one Hider and two Seekers against four Hiders. Check desktop and touch, overlapping bodies, muted audio, late guesses, reconnects and rematches. Ask when players realized who was breathing, whether the fear helped the social experience and whether they could still aim and hear both cues.

## Ticket order

Horror ticket numbers are local to this plan. The first playtest includes 01–07, with both The Fold and The Peel. Tickets 08–11 are approved follow-ups. Start with 01, 04 or 06. When independent changes meet, reuse one set of accessibility controls and one audio context.

| # | Title | Blocked by | What it delivers and how to verify it |
| --- | --- | --- | --- |
| 01 | [Hear the painting wake](../../.scratch/horror/issues/01-awakening.md) | None | Play from the quiet Gallery into Something Is Listening with the creak, breathing, cracking paper and accessible volume and motion controls. Verify the midpoint one millisecond before, at and after, cue clarity, mute and reconnect. |
| 02 | [Hunt as predator or prey](../../.scratch/horror/issues/02-predator-and-prey.md) | 01 | Experience role-specific breathing, pulse, living frame, pointer or touch feedback, picture switches and misses through The Hunt and Feeding Time. Verify both roles, empty pictures, cue priority and unchanged aim and cooldown. |
| 03 | [Hold the final breath](../../.scratch/horror/issues/03-final-breath.md) | 02 | The hunt falls silent in five beats and holds through settlement. Exercise 30, 120 and 180 seconds, late finds, early endings and rematch reset. |
| 04 | [Catch a Hider with The Fold](../../.scratch/horror/issues/04-the-fold.md) | None | A confirmed find folds the caught Hider, gives authorized viewers compact reactions and supports reduced gore, motion and horror volume. Check unpainted and painted poses, overlapping Hiders, rejected guesses, final finds and reconnects. Reuse any controls already present. |
| 05 | [Reveal the creature on Seeker victory](../../.scratch/horror/issues/05-the-masterpiece.md) | 04 | Carry the last capture into The Masterpiece with the pupil reveal and closing line. Verify immediate victory, no Reveal, touch and mouse, reduced effects and usable rematch controls. |
| 06 | [Become the picture on Hider victory](../../.scratch/horror/issues/06-perfect-camouflage.md) | None | Show Perfect Camouflage with survivor markers and the closing line. Verify the full 10 seconds, multiple pictures, early grace expiry and a settlement find that reverses the apparent win. Respect reduced motion. |
| 07 | [Peel away the camouflage](../../.scratch/horror/issues/07-the-peel.md) | 04 | Play the five timed beats with recognizable paint and synchronized sound. Verify a rotated painted body, a blank body and clean paper fallback. |
| 08 | [Open The Bloom](../../.scratch/horror/issues/08-the-bloom.md) | 04 | A confirmed find opens the rib flower and eye. Verify the eye closes on cleanup and reduced gore hides anatomy. |
| 09 | [Unravel the silhouette](../../.scratch/horror/issues/09-the-unravel.md) | 04 | Painted strands retract into the frame with a tightening sound. Verify a lying pose and interruption by results or rematch. |
| 10 | [Erase a caught Hider](../../.scratch/horror/issues/10-the-eraser.md) | 04 | A struggling silhouette disappears under audible eraser passes. Verify static feedback with reduced motion and uninterrupted play for remaining Seekers. |
| 11 | [Turn the body inside out](../../.scratch/horror/issues/11-the-wrong-side.md) | 04 | Play The Wrong Side with synchronized sound. Verify reduced gore suppresses both anatomy and graphic audio, including on the last find. |

## Shared verification

- Read [client architecture](../architecture/client-architecture.md), [UI guidance](../development/implementation.md#use-the-existing-mockup-ui) and the [definition of done](../development/implementation.md#definition-of-done). File paths in tickets are relative to the repository root. Files marked new are proposed. Check for existing work before adding one. Files introduced by a blocker become available when it lands.
- Start with a failing public behavior in the named suite. Use controlled server time and seeded fixtures. Cover success, rejection or interruption and every relevant timed boundary one millisecond before, at and after. Where variations are selectable, force each in tests without adding a production control.
- Use preset pictures and isolated browser contexts for 1 Seeker against 1 Hider and 2 Seekers against 4 Hiders. Compare Sketchbook on desktop and portrait touch. Inspect recipient frames for privacy and listen for cue masking on real speakers or headphones. Record any device checks still pending.
- Run the [root checks](../../README.md#run-locally) with the pinned toolchain. Use `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:worker`, `npm run build` and `npm run test:e2e`. Record revision, fixture, seed, test IDs, visual differences and gaps. Exclude room codes, private pictures and payloads.
- Keep server rules, recipient permissions, schemas, hit tests and paint history unchanged. Use the existing Phaser scene and HTML/CSS HUD. Use original visual and audio assets.
