# Brush & Seek

**Game design document · First playtest · 2D multiplayer browser game · 2–6 players**

Hiders paint their bodies to blend into four pictures. Seekers scan those pictures for a misplaced brushstroke or a sudden movement, then click to catch the Hider. **Seekers must find everyone. One Hider still hidden when time runs out wins the match for the entire Hider team.**

## What players do

**Hiders** choose a spot, match colors by eye, and paint details that continue the surrounding picture across their bodies. Once Search begins, they can stay still, move, switch images, or repaint. Moving can give away an excellent disguise. Staying put risks letting a Seeker follow the next sound cue.

**Seekers** switch between pictures, look for breaks in patterns, listen for two brief clues, and click suspected Hiders. A correct click removes one Hider. A miss costs that Seeker one second before their next guess.

For example, a Hider paints a dark stripe across their body to line up with a tree branch. A Seeker hears a cue to the left of their cursor. The Hider starts switching to another picture. For two seconds, the Seeker can still catch them on the branch.

## Match flow

The Host sets Hiding and Search independently in the Lobby. Each timer runs from 30 seconds to 3 minutes in 30-second steps. Everyone sees the same settings. The table and examples below use the defaults. Rematches keep both timers.

| Phase | First playtest timing | What happens |
| --- | --- | --- |
| Lobby | Before play | The host sets team sizes and the game draws roles. |
| Picker appointment | Up to 15 seconds with two Seekers | The Host chooses a connected Seeker. If time expires, the game chooses one when available. |
| Waiting for a picker | Up to 30 additional seconds | If both Seekers are offline at appointment timeout, the first to return becomes picker. |
| Image selection | Up to 120 seconds from picker appointment | One Seeker chooses four images for both teams. |
| Waiting for a Seeker | Up to 30 seconds of remaining picker grace | With pictures locked and all Seekers offline, wait for either Seeker to reconnect. |
| Hiding | 90 seconds | Hiders move and paint while Seekers cannot see the play area. |
| Loading wait | 0–10 seconds | If any Seeker is still loading, freeze Hider controls until all Seekers are ready or the wait expires. |
| Search | Up to 120 seconds | Seekers hunt while Hiders can move, repaint, and switch images. |
| Seeker victory | Immediately after the last find | Show the Seeker victory screen and skip the Reveal. |
| Hider victory and Reveal | 10 seconds after a Hider win | Show where the remaining Hiders escaped detection. |

The last two rows are alternative endings. Allow up to 150 ms to settle final guesses after the Search clock reaches zero. From Hiding through Reveal, allow up to **230.15 seconds** with the full loading wait or **220.15 seconds** without it. From picker appointment, budget up to **380.15 seconds** including 120 seconds of selection and up to 30 seconds of remaining picker grace.

Start Search as soon as all Seekers are ready after Hiding. If the wait expires, start with the ready Seeker if there is one. If nobody on the Seeker team is ready, return everyone to the Lobby without declaring a winner. The wait never uses up Search time.

If everyone disconnects during a match, all existing timers keep running. If the Lobby Host's 30 seconds expire with everyone offline, the first player back while the room is open becomes Host. A returning Seeker must still finish loading before they can play.

After a Seeker win or the full Hider Reveal, the room closes immediately if nobody is connected. Otherwise it stays open until the last player disconnects, the Host starts a rematch or the group returns to the Lobby. Once the room closes, players cannot return to see results or request a rematch.

## Lobby and role assignment

The Lobby Host sets **1–2 Seeker slots** and **1–4 Hider slots**. A match or rematch can start only when the player count matches the configured slots and every player is connected. The game fills those slots with a weighted random draw before image selection.

For each player, calculate their **Seeker share** by dividing their completed matches as Seeker by all their completed matches in this lobby. A higher share gives that player a higher chance of drawing Hider. Everyone starts with equal odds in a fresh lobby.

Newcomers use the fraction of slots reserved for Seekers until they complete their first match. With two Seekers and four Hiders, the draw uses 2/6 for a newcomer. Abandoned matches do not count.

The game gives each player a Hider draw weight of `1 + 2 × SeekerShare`. It uses the full fraction and rounds only the displayed values. The server [draws one Hider at a time](game-mechanics.md#role-assignment). Each remaining player’s chance on that draw is their weight divided by the remaining total. Once all Hider slots are filled, the remaining players become Seekers.

| Player | Matches as Seeker | Matches played here | Seeker share | Hider weight |
| --- | --- | --- | --- | --- |
| Alex | 2 | 3 | 67% | 2.33 |
| Sam | 3 | 10 | 30% | 1.60 |

Alex has a higher chance of drawing Hider than Sam. The draw can still assign Alex to Seeker.

## Image selection

With one Seeker, that player immediately becomes the picker. With two Seekers, everyone sees a 15-second appointment countdown. If the Host has not chosen by then, each connected Seeker has an equal chance of becoming picker. A single connected Seeker gets the assignment automatically. The timer continues if the Host disconnects.

If both Seekers are offline at the end of those 15 seconds, wait another 30 seconds. The first Seeker back gets the full 120 seconds to choose pictures. If neither returns in time, everyone goes back to the Lobby without a winner or a change to role history. Including both appointment windows, budget up to **425.15 seconds** from the role draw through Reveal.

The picker can upload images or choose presets. Both teams use the same four pictures throughout the match.

Everyone sees a 120-second countdown from the first picker appointment. It continues during uploads and disconnections. A replacement picker inherits the remaining time.

If the image picker disconnects during selection, allow 30 seconds to reconnect. At expiry, the other Seeker takes over if connected and keeps the accepted pictures. The original picker returns as a regular Seeker after a transfer. If no Seeker is connected, return everyone to the Lobby without a winner or a change to role history. This also applies when the sole Seeker disconnects.

When selection time runs out, the game keeps accepted pictures, fills empty slots with random presets without repeating presets and locks all four pictures. Unfinished uploads cannot change them. If a Seeker is connected, Hiding begins immediately. Otherwise wait only for the time left on the picker's original grace period. Either Seeker returning before expiry starts the full configured Hiding duration. If nobody returns in time, go back to the Lobby without a result.

During Hiding, the four pictures load behind a waiting screen for every Seeker, including the player who selected them. The pictures stay hidden until Search, and Seekers receive no Hider positions or camouflage during Hiding.

## Hiding and camouflage

When Hiding begins, every Hider gets a random Hiding Spot and a random starting pose. Each pose has a 20% chance for each Hider, independent of other players and previous matches. Hiders may share a pose but must start at distinct spots. The game randomly orders Hiders so everyone in the same picture has an equal chance of starting in front.

For the first playtest, a standing Hider measures 15% of the picture’s shorter side. All five poses use the same body scale.

Every Hider starts with a solid white silhouette (`#FFFFFF`), an equal chance of facing left or right and 0° rotation relative to their pose. Hiders have the Hiding phase to change their spot or pose and paint. The same movement and painting controls remain available during Search.

If a Hider disconnects during Hiding, their last confirmed spot, pose and paint stay in place. A Hider who never acts enters Search unpainted at their starting spot in their assigned pose. Reconnecting restores the confirmed state without restarting the clock.

| Action | Control or rule |
| --- | --- |
| Choose a pose | Choose standing, crouching, lying down, arms raised or sitting. Changes are instant during Hiding. During Search, stay still and clickable for two seconds while you can keep painting the original pose. The change ends the current stroke. No additional cooldown applies. |
| Move within a picture | Use WASD, arrow keys or touch dragging. Start, reverse and stop instantly. Move up to three standing body heights per second during Hiding and one per second during Search. |
| Flip left or right | Press F or click the flip button to mirror the body and paint instantly. Flip freely during Hiding. During Search, wait half a second between flips. A pending pose change or image switch blocks flipping. |
| Spin | Hold Q to spin counterclockwise, hold E to spin clockwise or drag the rotation dial. The body and paint rotate around the hips at up to 360°/s during Hiding and 90°/s during Search. A pending pose change or image switch locks spinning. |
| Choose a brush color | Use the color wheel and judge the match by eye. No eyedropper can sample the picture. |
| Adjust opacity | Use the hard round brush’s slider from 1% to 100% in 1% steps. It starts at 100%. Lower opacity tints the existing body color. Changes take effect on the next stroke. |
| Adjust brush size | Use the slider to set the diameter from 1% to 100% of standing body width in 1% steps. It starts at 10%. The circle previews the next stroke. Changing pose or spinning preserves the size. |
| Erase | Press R or tap the eraser button. Sweep over visible paint to cover it with solid white. Adjust the eraser with the size slider. Toggle back to restore your brush settings. |
| Correct a mistake | Paint over it or erase it. Neither painting nor erasing supports undo or redo during Hiding or Search. |
| Apply camouflage | Your whole silhouette is one canvas. Hold the left mouse button or drag in the mobile painting panel. Start anywhere and sweep across arms, torso and legs without selecting any part. Only the visible body receives paint. Overlapping marks build up color. Holding still adds no paint. Paint follows the body across pose changes. |
| Share a hiding area | Bodies may overlap, but hips must stay at least 10% of a standing Hider’s height apart. Move straight toward a teammate and you stop at that distance. Approach at an angle and you slide past without pushing them. |

On touchscreens, drag the Hider by any visible body part. If you drag faster than the speed limit, hold your finger still to let the Hider catch up. Lift your finger to stop immediately. Drag the rotation dial to spin and release to stop. Tap the flip button to mirror the body. During Search, the button shows the remaining cooldown.

The entire body must stay inside the picture. You can slide along an edge, but spinning stops when continuing would push any part outside. Move inward if a flip or pose change needs more room.

When Search begins, all four pictures become visible to the Seekers. Hiders can keep improving unfinished camouflage while the Seekers search.

## Search

A second Seeker assigned to this match who finishes loading late can join at any point while Search is active. They see the current scene and remaining time. Caught Hiders stay out, missed Sound Cues never replay, and the clock keeps running. Once Search ends, a late arrival cannot resume it.

Each Seeker can inspect any of the four pictures. Two Seekers can look at different pictures at the same time. They share the goal of finding every Hider before the timer reaches zero.

### Seeker disconnection during Search

When the last active Seeker disconnects, a 30-second grace period begins. Search continues without pausing. If any assigned Seeker joins or returns ready to play before the grace period ends, cancel it. A later loss of all active Seekers starts a fresh grace period. If nobody returns, the Hiders win when the grace period or the Search clock expires, whichever comes first.

### Hider disconnection during Search

An unfound Hider who disconnects stays in play with their last confirmed position and camouflage. Movement and painting stop, but a switch already underway follows its usual two-second rule. The Hider remains clickable, emits scheduled Sound Cues and can win for the team at timeout. The clock keeps running.

The player may reconnect throughout Search. They regain control only if still hidden. A find made while they were disconnected stands.

### Switching images as a Hider

During Hiding, image switches and pose changes are instant. During Search, each Hider can make only one of these changes at a time. While either change is underway, you can keep painting. Wait until it finishes to request the next change. Early requests are discarded.

1. Choose a destination picture. A **2-second delay** begins.
2. During the delay the Hider stays fixed in the source picture. They can keep painting, remain clickable and still emit scheduled Sound Cues. A successful find ends the escape attempt.
3. If still hidden when the delay ends, the Hider arrives with their latest camouflage and can move immediately. A spot one quarter of the way across and halfway down stays at those proportions even if the image dimensions change.
4. If the body would cross an edge or the hips would be too close to another Hider, the server [finds the nearest legal spot](game-mechanics.md#collision-and-placement) by straight-line distance in the destination picture. If several spots tie, the server chooses randomly among them. The Hider keeps their pose, facing and rotation.

### Directional sound

If a Hider arrives in Beach from Forest exactly as a Sound Cue plays, the cue comes from their new spot on Beach. Seekers viewing Forest no longer hear that Hider. This applies to both cues.

Every Hider still hidden emits one brief sound at each cue. The sounds occur together. Each Seeker hears only the Hiders in the picture they are viewing at that moment. A picture with no remaining Hiders is silent.

The cues scale with Search duration. For example, a 30-second Search gives cues at 15 and 22.5 seconds.

| Cue | Search time elapsed | Countdown remaining |
| --- | --- | --- |
| Half of Search remains | 60 seconds | 60 seconds |
| One quarter of Search remains | 90 seconds | 30 seconds |

On touchscreens, measure direction from the horizontal center of the game screen, regardless of the Seeker’s last tap. With a mouse, measure from the Seeker’s cursor. A Hider left of that reference sounds to the left, and one to the right sounds to the right.

### Clicks and feedback

| Seeker action | Result |
| --- | --- |
| Click directly on a Hider | Painted and unpainted body parts count. Gaps between limbs let the click pass through. A brief outline confirms the find before the Hider disappears and stops emitting cues. |
| Click where two Hiders overlap | Moving, spinning, flipping, completing a pose change or arriving in a picture brings a Hider to the front. A click covering both catches only the front Hider. The other needs a separate click. |
| Tap just outside a Hider on a touchscreen | If there is no direct hit, the nearest silhouette within 4 CSS pixels counts, up to a maximum distance of 10% of standing height. Mouse clicks require an exact hit. |
| Miss a Hider | That Seeker must wait **1 second** before guessing again. The other Seeker can keep guessing. |
| Find the last Hider | End Search immediately and show the Seeker victory screen. |

### Last-second guesses

At zero, controls freeze. The server allows up to 150 ms for guesses already in transit. A guess counts only if the server estimates the tap happened before zero and the usual hit rules pass. A valid last find wins for the Seekers immediately. No one gets extra playing time.

## Hider victory and Reveal

If a Hider remains after final guesses are resolved, or the Seeker grace period ends Search early, the Hiders win. The **10-second Reveal** shows only the surviving Hiders in the pictures and positions they occupied when Search ended.

For example, a Hider who starts switching from Forest to Beach with exactly two seconds left stays in Forest when time runs out. The switch must finish before zero for Reveal to show Beach. A valid final guess can still catch the Hider in Forest during settlement.

## First playtest checks

| Set up the situation | Check the result |
| --- | --- |
| Run a 1 vs. 1 match, then a 2 vs. 4 match. | The game fills the configured slots. In the larger match the host appoints one Seeker to choose all four images. |
| Repeat role draws with Alex’s and Sam’s histories held fixed. | Alex draws Hider more often across many draws. Each draw respects the slot counts. |
| Choose an uploaded image and a preset. Paint across a visible pattern. | Seekers lose sight of the play area during Hiding. The Hider can match colors by eye, move, and keep painting after Search starts. |
| Start with four Hiders. Leave one idle and disconnect another before they act. Reconnect during Search. | All four start at distinct spots. Both inactive Hiders enter Search unpainted and clickable. Reconnecting restores the same spot if still hidden. |
| Delay the second Seeker by 4 seconds, then repeat with a delay over 10 seconds. | Hiders cannot move or paint during the wait. Search starts with 120 seconds remaining after 4 seconds in the first match and 10 seconds in the second. |
| Keep the only Seeker loading until the wait expires. | Everyone returns to the Lobby without a winner. |
| Join as the delayed second Seeker 70 seconds into Search after one find. | The clock shows 50 seconds left. The caught Hider stays out. Only the 90-second Sound Cue remains. |
| Finish loading just after the last Hider is caught. | The late Seeker sees the victory screen and cannot guess. |
| Tap the last Hider at 119.950 seconds. Simulate receipt at 120.050 seconds with the same estimated tap time. Repeat with receipt at 120.151 seconds. | The first find wins for the Seekers. The second arrives too late and cannot reverse the Hider win. |
| Disconnect both Seekers with 60 seconds left. Reconnect one after 29 seconds. | Search continues past the original grace deadline. No time is added. |
| Lose the last Seeker with 60 seconds left, then repeat with 12 seconds left. Nobody returns. | Hiders win after 30 seconds and 12 seconds respectively. Each match has one 10-second Reveal. |
| Disconnect a Hider just before a Sound Cue. Catch them while offline, then reconnect. | The cue plays for Seekers viewing that picture. The find stands and control stays disabled. |
| Disconnect midway through a switch scheduled to finish before zero and leave the Hider unfound through timeout. | The switch finishes on schedule. The Hiders win and the Reveal shows the survivor in the destination picture. |
| Catch a Hider during a switch. Repeat with an uninterrupted switch to an occupied spot. | The first Hider is caught in the source picture. The second arrives after two seconds at the nearest open position. |
| Put Seekers on different images at the first cue. Catch a Hider before the second cue. | At both cues, each Seeker hears only the Hiders still hidden in their own view. The caught Hider stays silent. |
| Click an overlap, then have one Seeker miss. | The front Hider disappears. The other remains clickable. Only the Seeker who missed waits one second. |
| End one match by finding everyone. Let another expire with survivors in two pictures. | The first ends immediately. The second reveals only the survivors at their final positions for 10 seconds. |

## Decisions still open for playtesting

- How often do players draw the same role in consecutive matches with the balanced weights?
- At 15% standing height, can Seekers tap narrow limbs on phones and track a Hider moving at one standing height per second? Which brush sizes let Hiders paint recognizable details?
- How should the game show survivors across several pictures within the 10-second Reveal?

See the [project glossary](context.md) for shared terms and the [design brief](https://chatgpt.com/space/page_24779bc0f9a081918418f77286f5c28c) for the planning record.
