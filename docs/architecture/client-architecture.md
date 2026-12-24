# Brush & Seek client architecture

This is the first playtest design. See the [decision register](design-decisions.md) for alternatives and the [security design](../operations/security.md) for trust boundaries.

## Browser UI and gameplay

Use native HTML and CSS for menus, forms and results. Use [Phaser](../adr/0004-phaser-game-client.md) for gameplay rendering and pointer input. This keeps file selection, keyboard focus and responsive layout in the browser while Phaser handles the picture and painting surfaces. The main coordination cost is keeping both views in sync when the match changes phase.

| Surface | Responsibility |
| --- | --- |
| HTML and CSS | Lobby, image selection and uploads, waiting screens, results and rematch controls |
| Phaser | Main picture, Hider silhouettes and camouflage, zoomed painting view, dragging, brush strokes and Seeker taps |
| GameClient | Connection, confirmed player view, outgoing actions and reconciliation of predicted input |

Following the [client boundary](architecture.md), both views use the same confirmed role and phase from GameClient. The [match state machine](../game/state-machine.md) determines which controls are available. A local countdown reaching zero cannot start Search.

For example, during Hiding a Seeker sees a waiting screen while the browser decodes all four backgrounds. Send `pictures.ready` after decoding succeeds. Keep the pictures hidden until Search and wait for the server to authorize gameplay input. The [API](api-design.md) withholds Hider positions and paint from the waiting Seeker.
## Gameplay scene lifecycle

Use one Phaser `GameplayScene` across Hiding, loading, Search, settling and Reveal. Keep the picture and paint textures alive across phase changes. The scene coordinates picture, Hider and paint renderers. Separate Hider and Seeker input handlers translate gestures into actions.

Because phase changes no longer tear down input handlers, recheck allowed actions whenever the phase, role or player status changes. Cancel any gesture that has become invalid and clear its pointer capture. Never interpret the end of a canceled gesture as a new action.

| Transition | Scene behavior |
| --- | --- |
| Hiding to Search | Keep the Hider's picture and paint intact. Enable guesses only for ready Seekers. |
| Hiding to loading | Freeze Hiders and keep Seekers on the waiting screen. |
| Hider caught during Search | Stop movement and painting immediately. Other players continue. |
| Search to settling | Freeze the scene and disable gameplay input while the server resolves pending guesses. |
| Reveal | Show surviving Hiders at their frozen spots. Keep gameplay input disabled. |
| Match ends or returns to Lobby | Release match textures, listeners and pending gestures, including when the last find skips Reveal. |

On reconnect, apply the latest authorized snapshot directly. The scene must work even if the browser missed earlier transitions.

UI04 adopts direct painting with Move and 3× zoom ([ADR 0008](../adr/0008-direct-paint-and-zoom.md)). GameplayScene owns the shared canvas and independent captured Move/Brush contacts. Keyboard movement can run concurrently. Brush/Pose settings use closed HTML flyouts.

## In-game HUD

Place an HTML/CSS overlay above the Phaser canvas. Use HTML for the timer, remaining Hider count, connection status, brush settings, pose controls, rotation dial, flip button, picture selector and cooldowns. Phaser draws the picture and handles strokes directly on the Hider. CSS can adapt the controls to screen size, while the browser client must coordinate input across both layers.

Keep the rotation dial and flip button outside both drawing surfaces. Let pointer events pass through empty overlay space and read-only labels. Enable pointer events on interactive controls. Follow the [mobile input rules](system-design.md#mobile-web) independently for each pointer.

- A pointer belongs to the control or canvas surface where it started until release or cancellation. Capture it on that surface and ignore it in other handlers.
- Dragging from the dial onto the picture continues rotation. Releasing there stops rotation without moving the Hider. A stroke crossing a toolbar cannot activate a button.
- When a control becomes unavailable, cancel its active gesture, clear pending input and release capture. Ignore the rest of that contact until a fresh pointer-down.

## Shared client state

Use one custom `GameStore` per browser game session. GameClient owns the store and applies each server update as a single change before notifying subscribers. HTML and Phaser read the same state and submit actions through GameClient. This keeps the two views consistent without a library. The client must implement subscriptions, cleanup and snapshot replacement.

| State | Contents | Update rule |
| --- | --- | --- |
| Confirmed | Authorized room, match and player data, including deadlines and accepted paint | Only GameClient applies server messages. |
| Predicted | Local movement and brush samples awaiting confirmation | Reconcile against confirmed state. Match paint by sequence so an echo never darkens a stroke. |
| Local UI | Selected brush settings and open panels | Change locally and reset controls that no longer apply. |

Subscribe to just the fields a view needs. For example, a confirmed catch updates the Hider's status once. Phaser stops that player's controls and the HUD derives the remaining count from the same update. Unsubscribe when a view closes. Keep Phaser textures, DOM nodes and pointer capture in their respective views.

On reconnect, discard pending gameplay input and replace confirmed state from the authorized snapshot before enabling controls. Rebuild paint from confirmed strokes and apply newer updates once. Never resend old input or guesses. Rebuilding a view must not replay one-time effects such as sounds.

Ticket 09 separates `canPaint` from `canMove`: a pending Search Pose keeps painting available while movement is locked. Confirmed `poseRevision` changes discard pending paint and movement, release captured gestures and require fresh input. Match ends the old confirmed stroke. The client never predicts a new silhouette before server confirmation.

## Adaptive movement correction

When GameClient reconciles local movement, update the simulated Hip Anchor immediately. In Phaser, measure the offset from that corrected prediction to the currently displayed Hip Anchor in picture coordinates. For small and moderate errors, reduce the visual offset to zero over about 50 ms and 100 ms respectively. Apply new movement immediately throughout the correction. On another correction, recalculate the offset from the current display instead of queuing animations.

Snap immediately for large errors, invalid positions, picture changes and reconnects. Clear any remaining offset when gameplay freezes. Use the displayed transform for brush input in both views so that a mark stays under the pointer. Never feed the visual offset back into movement simulation.

Measure the straight-line distance between the two Hip Anchors in picture coordinates. Divide by [standing height](../game/game-mechanics.md#decision-17--standing-height-is-15-of-the-shorter-picture-dimension), which is 15% of the shorter picture dimension regardless of Pose, Facing or rotation. Use the same correction in the main picture and zoomed painting view.

| Error as a percentage of standing height | Visual correction |
| --- | --- |
| Below 5% | Smooth over 50 ms |
| 5% through 20%, inclusive | Smooth over 100 ms |
| Above 20% | Snap immediately |

Treat these thresholds and durations as playtest values. For a 1600 × 1000 picture, standing height is 150 picture pixels. Errors of exactly 7.5 and 30 pixels both use 100 ms. Test just below and above those boundaries at different display sizes.

## Replaced tab

On WebSocket close code `4009`, cancel retries and gestures, discard pending input, mute game audio and hide the game view. Show “This game is open in another tab” with two HTML controls.

- **Resume here** opens one connection using the existing room session. Disable the button while connecting. Restore gameplay only after installing the fresh authorized snapshot.
- **Return to home** navigates away locally. Do not call the leave endpoint or clear the shared cookie.

Only transient network failures use automatic backoff. On expiry or revocation (`4001`), stop retries and remove the resume option.

## Session warnings

Use an accessible HTML banner with the [private server deadlines](api-design.md#session-deadlines). Estimate server time from the clock exchange. Recalculate on tab visibility changes. Announce the warning once to screen readers and leave keyboard focus where it is. Do not pause the match.

- At two minutes before idle expiry, show “Still playing?” with the countdown and **Stay Connected**. Offer **Leave Lobby** only in Lobby. Keep the banner clear of play controls.
- Send one `session.stay` per click and disable the button while pending. Wait for updated server status before clearing the warning. On rejection, show the reason and use the latest deadlines. Never retry a confirmation automatically.
- At ten minutes before absolute expiry, show “Your session ends in {time remaining}”. If idle expiry comes first, show both times and explain which deadline the button extends. When absolute expiry is earlier or tied, show only that countdown.
- Start an idle countdown only on a current server warning. An earlier status can become stale as actions extend the deadline. At countdown zero disable confirmation and await server status or closure. On confirmed expiry clear private state and textures and offer a return home. A new join requires an available Lobby seat.

## Rendering and frame budget

Use Phaser's automatic renderer selection with WebGL preferred. Keep a Canvas path for devices without WebGL. Verify identical paint coverage before enabling either path for play. Use a fixed picture coordinate system and fit the picture inside the available area without stretching. Recompute the display rectangle, panel transform and input mapping together on resize. Ignore taps in the margins.

1. Decode match backgrounds once per slot. Key resources by match and slot and invalidate replacements. Use the server-accepted picture even for the picker. Discard late loads from previous matches.
2. Draw the background, then visible Hiders in increasing confirmed z order, then effects. Rotate and flip around the Hip Anchor. The zoomed view uses the same pose and paint at a different scale.
3. Keep one cached paint texture per visible Hider. Start white. Interpolate dabs in drawing space, clip to the silhouette and map them through the drawing Pose's versioned UV map. Blend each affected texture pixel once per dab. Display using the current Pose. Follow [paint replay rules](../game/game-mechanics.md) for gaps, erasing and joint crossings.
4. On a rejected prediction or lost texture, rebuild affected paint from confirmed samples before adding still-valid predictions once. Keep the ordered stroke history independent of GPU resources.

Target 60 FPS. If sustained frame times exceed the 16.7 ms budget, reduce optional effects first, then use a stable 30 FPS presentation target. Keep picture resolution, brush sampling, hit geometry, input timing and network cadence unchanged. Profile both paths on phones with four Hiders. Four decoded 1600 × 1600 RGBA backgrounds alone need about 41 MB before GPU copies.

## Controls and input mapping

| Intent | Desktop | Touch |
| --- | --- | --- |
| Move | Normalize WASD or arrows, including diagonals | Select Move, then drag the Hider in the picture, preserving initial finger offset and limiting follow speed |
| Paint | Brush/B or Eraser/R, then hold the left button in the picture | Select Brush/Eraser, then draw in the picture |
| Zoom | Z or zoom tool, 3× around own Hip Anchor | Zoom tool |
| Spin and flip | Hold Q/E or use dial, press F once or click flip | Dial and flip button |
| Erase | R or eraser button | Eraser button |
| Guess | Click inside the picture | Tap inside the picture and include its displayed shorter side in CSS pixels |

Ignore gameplay shortcuts while editing a field and key repeats for toggles. Allow one movement pointer and one paint pointer concurrently. Reject a second pointer for an occupied control. On focus loss or pointer cancellation, clear held inputs, end the stroke and send a stop in the next allowed batch if still connected. During a pending picture switch, lock movement, spin and flip while permitting valid paint.

For a picture rectangle with origin (left, top), map a pointer to `((clientX - left) / width, (clientY - top) / height)`. Use CSS pixels throughout this step. Convert to picture pixels before rotating. Invert the camera transform first, including zoom. Undo spin and Facing about the displayed Hip Anchor and convert to body coordinates. Keep tracking across silhouette gaps. Clip paint per dab.

## Network timing and recovery

| Path | Client behavior |
| --- | --- |
| Local Hider | Predict movement and paint immediately. Collect up to 60 brush points/s. Every 50 ms send at most one combined update with current movement and ordered stroke fragments. Flush final samples and stop, then stay silent. |
| Remote Hider | Interpolate hip position and signed spin linearly between confirmed samples. Apply Pose, Facing and z at confirmed times. Never interpolate across pictures. Hold the last sample if the next one is late. |
| Seeker | Send each eligible guess immediately, including apparent misses. Wait for the room's result and cooldown. Play live cues only for the authorized picture. |
| Lost connection | Freeze controls. Retry transient failures with jittered backoff from 500 ms to 10 s. Check all four backgrounds again before Seeker readiness. |

Install replacement views atomically, queue later updates during installation and ignore already-applied revisions. Process direct replies independently. On a new connection reset the revision baseline, even if recovery restored an older revision. Resume at `self.nextSeq`. Request `state.sync` if required state is missing. Keep private session status separate from room revisions.

## Playtest checks

- Resize during a stroke, then compare a painted joint in both views, after a Pose change and after reconnect. Verify no double blending.
- Interrupt a drag with a catch or switch. Verify the next contact starts cleanly. Tap a HUD control over a Hider and verify no guess.
- Run repeated rematches and check listener counts, texture memory and one action per tap. Test a late Seeker and two tabs exchanging control.
- Measure local brush delay, remote movement delay and guess confirmation separately against the [system targets](system-design.md). Record median and 95th percentile on Android and iOS.

Ticket 11 routes Hider thumbnail taps and 1–4 shortcuts to hider.switch; Seekers retain seeker.view. Keep the source picture selected during transit and mark the destination with the mockup progress stroke. Painting remains enabled. On a confirmed slot/switchRevision change, discard queued gameplay input, release old captures without flushing into the new picture and select the confirmed destination. End the server stroke at arrival; require fresh input without resetting nextSeq. Reconnect restores the original pending deadline.
