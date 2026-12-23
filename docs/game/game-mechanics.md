# Brush & Seek game mechanics

First playtest draft. The rules below come from [Game design](game-design.md), [System design](../architecture/system-design.md) and the [API contract](../architecture/api-design.md). The open decisions still need playtest defaults.

## Decision 1 — Human silhouette

Each Hider paints a human silhouette. A brush stroke crossing a gap between the legs leaves the picture visible in that gap.

**Benefits.** A recognizable figure gives Seekers a shape to look for. Hiders can disguise individual limbs by aligning them with details such as branches.

**Costs.** Thin limbs leave less room for brushwork and can be difficult to tap on a phone. The outline also makes an exact hit test more complex than a circle test.

## Decision 2 — Multiple predefined poses

Hiders choose from a shared set of Poses. Each Pose defines the outline that clips brush strokes.

**Benefits.** Hiders can match a scene’s geometry before painting. A standing figure can follow a tree trunk while a reclining figure can follow a branch. Presets keep selection simple on touchscreens.

**Costs.** Each Pose needs artwork and tests for paint coverage and hit detection. A compact Pose may be harder to spot or tap, so compare find rates across Poses.

## Decision 3 — Delayed pose changes during Search

Hiders can change Pose during Hiding and Search. For the first playtest, apply the change immediately during Hiding. During Search, use a two-second delay with no additional cooldown.

When the server accepts a change during Search, stop movement and keep the original Pose active and clickable. If the Hider is caught during the delay, discard the change. Otherwise, while Search is still active, replace the old silhouette with the new one at completion and unlock movement.

**Benefits.** Hiders can adapt to a new hiding place. Seekers still have time to hit the original silhouette, so crouching cannot instantly dodge a guess.

**Costs.** Changing Pose leaves the Hider exposed for two seconds. Guesses near completion require the server to check the Pose at the estimated scene time.

**Playtest check.** A standing Hider starts crouching at 40 seconds. Test a point covered only by the standing head. With no other Hider there, a guess evaluated at 41.999 seconds finds the Hider and cancels the change. In a separate run, a guess evaluated at 42 seconds misses.

## Decision 4 — Paint follows body parts

All Poses share one set of Camouflage. When a stroke crosses several body parts, each part carries its portion of the mark. Changing Pose preserves paint even when a limb temporarily hides it. Repainting a forearm changes that same forearm in every Pose.

**Benefits.** Hiders keep their work and can predict where a painted detail will move. A single disguise works across all Poses.

**Costs.** A stripe aligned with a branch can break when an elbow bends. Each Pose needs a consistent mapping between the visible silhouette and the painted body parts.

**Playtest check.** Paint a stripe across a straight elbow, bend the arm, then return to the original Pose without repainting. The stripe should follow both arm segments and return to its original alignment. Repeat after reconnecting while the elbow is bent.

**Replay requirement.** Decision 43 preserves each mark’s original Pose and coverage on each body part.

## Decision 5 — Paint visible body parts only

For each point covered by the brush, find the frontmost body part of the painting Hider at that point in the active Pose. Apply paint only to that part. Skip gaps in the silhouette. Evaluate the whole brush footprint, so a single dab can paint both a forearm and the exposed chest beside it.

**Benefits.** Hiders can paint what they see without overwriting earlier work underneath a limb.

**Costs.** Hiders may need to change Pose to reach a hidden area. Rendering and stroke replay must agree on which part is in front wherever parts overlap.

**Playtest check.** Paint the chest blue, cover part of it with a forearm, then brush green across the arm and exposed chest. Move the arm away. The arm and exposed stripe should be green, and the previously covered chest should still be blue.

## Decision 6 — Keep painting the original Pose during the delay

During the two-second Search delay, the brush continues to paint visible parts of the original Pose. At completion, end any open stroke before applying the new Pose. Carry accepted marks with their body parts. Painting in the new Pose starts a separate stroke.

**Benefits.** Hiders can finish a detail while waiting, just as they can during an image switch. The brush always acts on the Pose they see.

**Costs.** A new mark may move away from the background detail it matched. The pose change interrupts a continuous stroke, and replay must preserve that break.

**Playtest check.** Hold the brush on a raised wrist as the arm lowers. The last accepted mark follows the wrist. No line connects the two wrist positions, and the brush leaves no mark on the newly exposed area until a new stroke begins.

## Decision 7 — One transition per Hider during Search

While a Pose change or image switch is pending, reject any new request from that Hider for either action. Keep the original completion time and queue nothing. Painting remains available. Other Hiders act independently. During Hiding both actions are immediate.

**Benefits.** The Hider chooses which change to make first. Seekers can track one change at a time, and the server only needs one pending action per Hider.

**Costs.** Doing both takes at least four seconds and requires a fresh input after the first change finishes.

**Playtest check.** Start a Pose change at 10 seconds and request an image switch at 11. The Pose changes at 12 in the original picture. Only a fresh request can start the switch. Repeat in reverse order and verify that another Hider can switch independently throughout.

## Decision 8 — Five poses for the first playtest

| Pose | Silhouette | Example hiding place |
| --- | --- | --- |
| Standing | Tall and narrow | Tree trunk |
| Crouching | Short and compact | Bush |
| Lying down | Long and horizontal | Rooftop |
| Arms raised | Y-shaped | Fork in a tree |
| Sitting | Broad triangular base | Rock pile |

**Benefits.** Five outlines cover vertical, horizontal and compact hiding places while keeping the pose menu short.

**Costs.** Every pose needs artwork, paint mapping and hit tests. Crouching and sitting may offer similar hiding opportunities, so compare their use during playtests.

**Playtest check.** Paint both forearms and one knee in distinct colors. Cycle through all five poses and return to the first. Check that each mark stays on the correct body part whenever visible.

## Decision 9 — Random starting pose

At the start of Hiding, draw one of the five Poses for each Hider, including offline players. Start unpainted. Keep the draw if placement needs a retry. A Hider who never acts enters Search in the drawn Pose. Reconnecting restores the latest confirmed Pose. Draw again for each new match.

**Benefits.** Players encounter different silhouettes across matches and can try an unfamiliar Pose or change it immediately during Hiding.

**Costs.** Some starting poses may fit the assigned scenery better than others. Inactive Hiders keep that advantage or disadvantage into Search.

**Playtest check.** Force a duplicate starting spot and retry placement. Confirm the Pose stays the same. Change it, disconnect and rejoin. Verify the chosen Pose survives.

## Decision 10 — Independent, uniform pose draws

For each Hider, draw a uniform integer from 0 through 4 and use it as a zero-based index into the five poses in Decision 8. Each pose has a 20% chance on every draw. Other Hiders’ results and previous matches have no effect. Repeated poses are valid. Only Hiding Spots must be distinct.

**Benefits.** Everyone gets the same odds without tracking pose history. Hiders can change an unwanted pose immediately during Hiding.

**Costs.** A group may start with little visual variety, and a player may draw the same pose in consecutive matches.

**Playtest check.** Feed the pose draw four results of 2. All four Hiders should start lying down at distinct spots. Verify that no duplicate pose triggers a redraw.

## Decision 11 — Left-right flip and free 2D spin

Each Pose has one flat silhouette. Flip mirrors it left to right. Spin rotates it freely through 360° in the picture plane around the Hip Anchor. Both carry the paint with the body. Neither reveals a new surface or changes which limb is in front.

**Benefits.** Hiders can face either way and line up with a sloping branch using one drawing per Pose.

**Costs.** A flip reverses painted patterns, so a stripe may lose its alignment with the background.

**Coordinate rule.** Work in picture pixels relative to the Hip Anchor. Mirror the local x coordinate when flipped, then rotate by the spin angle. For a brush sample or guess, undo the rotation first, then undo the mirror. A rewound guess uses the historical angle and Facing.

**Playtest check.** Mark one wrist, spin 30° and flip. The dot stays on the same wrist and the angle stays at 30°. Flip again to restore the exact starting arrangement at 30°. A half spin turns the figure upside down.

## Decision 12 — Speed-limited rotation

Hiders can turn while moving and painting. Start playtesting at 360°/s during Hiding and 90°/s during Search. A half turn takes at least 0.5 seconds and 2 seconds respectively. During either two-second Search transition, hold the current angle and discard rotation input. Require fresh input after completion.

**Benefits.** Hiders can align paint quickly during preparation. The slower Search limit gives Seekers time to track a turning limb.

**Costs.** A large adjustment exposes motion for longer. The server must track angle over time so delayed guesses use the orientation the Seeker saw.

**Algorithm.** Advance the previous turn input to the current server time before accepting new input. For each interval with constant input and phase, clamp signed angular speed to the phase limit, multiply by elapsed seconds, add to the angle and wrap into [0°, 360°). Split intervals at phase and lock boundaries. Stop turning on disconnect, capture or a control freeze. Never apply new input retroactively or grant extra rotation for duplicate packets.

**Playtest check.** Start at 358° during Search. Turning at the positive limit for 50 ms gives 2.5°. Two 25 ms steps give the same result. Start a pose change and hold the angle at 2.5° for both seconds, even if turn requests arrive.

## Decision 13 — Hip joint as the pivot

Give each Pose one hip anchor at the midpoint between the left and right hip joints. The Hider’s picture position is this anchor. Rotation and pose changes keep it fixed. Movement translates it. An image switch targets the same normalized hip coordinates in the destination, subject to the occupied-spot rule.

**Benefits.** The same point locates a Hider across all five Poses. Raising an arm or crouching changes the outline without shifting the player’s position.

**Costs.** A head or foot can swing past a picture edge while the hip stays inside. Each Pose needs a consistently placed anchor.

**Playtest check.** Place the hip at (0.25, 0.5) on a 1200 × 800 picture. Rotate and change Pose. Verify the hip stays at (300, 400) pixels. Switch to an unoccupied 800 × 1200 picture and verify it lands at (200, 600).

## Decision 14 — Keep the entire body inside the picture

The silhouette may touch any picture edge. No part may cross it. Use the full outline of the current Pose after flipping and spinning, including unpainted areas. Ignore empty space around the artwork.

**Benefits.** Every Hider stays fully in play. A player cannot hide a limb beyond the picture or shrink the clickable area by moving into a corner.

**Costs.** Near an edge, a Hider may have to move inward before flipping, spinning or changing Pose.

**Boundary test.** In picture pixels, find the transformed outline’s extreme offsets from the hip. For a picture of width W and height H, valid hip coordinates satisfy both inequalities.

- `-minX ≤ hipX ≤ W - maxX`
- `-minY ≤ hipY ≤ H - maxY`

| Action | Boundary response |
| --- | --- |
| Move | Clamp each axis to its valid interval so diagonal movement slides along an edge. |
| Spin | Stop at the first angle where continuing would cross an edge. Check the swept arc even when the final angle fits. |
| Flip or change Pose | Test the proposed outline at the current hip. Reject an invalid request before starting any transition. |
| Spawn | Draw a distinct spot within the valid intervals for the assigned silhouette. |
| Switch pictures | Try the proportional hip position, then the nearest distinct position where the full silhouette fits. |

**Playtest check.** With a wrist 30 pixels left of the hip at the widest point, a hip at x = 30 is legal. Moving left stops there. A flip that would extend 40 pixels left fails without shifting the hip. Repeat at a corner and after a picture switch.

## Decision 15 — Instant flip with a Search cooldown

Flip instantly while moving or spinning. Preserve the Hip Anchor, Pose, spin angle and paint. During Hiding there is no cooldown. During Search, start with a 500 ms cooldown per Hider.

**Benefits.** Hiders can line up a disguise immediately. The cooldown limits repeated changes to the clickable outline.

**Costs.** A flip can still dodge a guess. Players who flip by mistake must wait before reversing it.

**Server rule.** Reject a flip while a pose change or image switch is pending, before the Hider’s cooldown expires, or if the mirrored body would cross a picture edge. Discard rejected requests without changing the deadline. On success, toggle Facing immediately and, during Search, set the next allowed flip time to the server acceptance time plus 500 ms.

**Playtest check.** Flip at 10.000 seconds during Search. Reject a second flip at 10.499 and accept one at 10.500 if the silhouette fits. A different Hider can flip throughout.

## Decision 16 — Random facing and 0° starting rotation

At the start of Hiding, independently draw left or right with equal probability for each Hider. Set spin to 0° relative to the selected Pose. A lying Hider starts horizontal. Use that orientation to find a valid spot. Retry placement without redrawing Facing or Pose.

**Benefits.** Hiders get variety while each Pose starts in its familiar orientation.

**Costs.** Matching a slope requires an initial spin. Mirroring a symmetric Pose may make no visible difference.

**Playtest check.** Force two Hiders to start lying down with opposite Facings. Both should be horizontal. Flip one, spin 30° and reconnect. Verify the latest Facing and 30° angle survive.

## Decision 17 — Standing height is 15% of the shorter picture dimension

Use the unrotated standing silhouette from head to foot as the reference. Set its height to `0.15 × min(pictureWidth, pictureHeight)` in picture pixels. Use the same uniform scale for every Hider and Pose in that picture. Keep fractional values for geometry. Crouching shortens the outline naturally. Spinning, flipping and resizing the browser preserve the scale relative to the picture.

On an image switch, compute the destination scale before checking placement. Scale the body and its paint together. Use the same silhouette geometry for rendering and hit detection.

**Benefits.** The shorter side gives portrait and landscape pictures the same reference scale when their dimensions are reversed. Players can change Pose without stretching their paint.

**Costs.** A narrow picture displayed on a phone can make limbs difficult to tap. The zoomed painting view helps Hiders but does not enlarge the Seeker’s target.

**Playtest check.** A standing Hider measures 162 picture pixels on both 1920 × 1080 and 1080 × 1920 pictures, and 150 on a 1000 × 1000 picture. Crouch and stand again to verify the original height returns.

## Hit detection

### Decision 18 — Pixel-perfect silhouette masks

Each Pose has a binary mask aligned with its artwork and Hip Anchor. A 1 marks body and a 0 marks background, including gaps between limbs. Paint color, brush coverage and display smoothing never change the mask.

**Benefits.** A Seeker can click through gaps to a Hider behind them. Painted and unpainted limbs are equally clickable. All angles and both Facings reuse one mask per Pose.

**Costs.** Artwork and masks must stay aligned. A small aiming error near a thin limb can cause a miss, especially on touchscreens.

**Server algorithm for a direct hit**

1. Validate role, readiness, timing and personal cooldown. Use the server’s estimated scene time under the existing rewind limit.
2. Visit still-unfound Hiders in the guessed picture at that scene time, highest draw order first. Use each Hider’s historical Pose, hip position, spin and Facing.
3. Convert the guess and hip to picture pixels. Subtract the hip from the guess, rotate by the negative spin angle, then negate local x if mirrored.
4. Divide both offsets by the scale in picture pixels per mask pixel. Add the Pose’s hip coordinates in the mask and floor each result to get a column and row.
5. Skip out-of-bounds indices and zero cells. Stop at the first 1 and catch only that Hider. If no mask matches, apply Decision 19 before declaring a miss.

**Playtest check.** Click through a gap between the front Hider’s legs. With a rear Hider’s arm there, catch only the rear Hider. With empty background, miss. Repeat after flipping and rotating the front Hider, then test a delayed click against the earlier orientation.

### Decision 19 — Mobile-only touch tolerance

Use a 4 CSS pixel radius for touchscreen taps in the first playtest. Mouse clicks require a direct hit, including on a phone with a connected mouse. Treat touch input as the mobile signal for now.

**Benefits.** A small margin helps players tap narrow limbs. A direct hit through a gap always takes priority over a nearby limb.

**Costs.** A tap on nearby background can count. Browser reports of touch input and display size can be inaccurate or spoofed. A server cap limits the advantage but cannot prove the input came from a finger.

1. Finish the direct hit pass across every eligible Hider first. Only a touch guess with no direct hit proceeds to the tolerance check.
2. Convert 4 CSS pixels to picture pixels using the displayed picture’s shorter side, excluding letterboxing. For a uniformly scaled picture, use `min(4 × pictureShortSide / displayShortCssPx, serverCapPx)`. Both terms are in picture pixels.
3. Using the same historical scene, measure the shortest distance from the tap to each transformed solid mask region. Choose the nearest within the radius, including the boundary. Break equal distances by frontmost draw order.
4. Catch at most one Hider. If neither pass succeeds, apply the one-second miss cooldown once to that Seeker.

**Playtest check.** With the cap above 4 CSS pixels, a touch 4 CSS pixels from a wrist hits and one 4.1 pixels away misses. A mouse click at either position misses. A direct hit on a rear Hider wins over a nearer layer’s tolerance match.

### Decision 20 — Cap touch tolerance at 10% of standing height

The server calculates `serverCapPx = 0.10 × standingHeightPx` using the guessed picture and Decision 17. At the current scale this equals 1.5% of the picture’s shorter side. Keep fractional precision. Crouching, lying down and spinning leave the cap unchanged.

**Benefits.** The margin stays proportional to the Hider on small screens. Even a falsely reported display size cannot increase it past the cap.

**Costs.** A small target may receive less than 4 CSS pixels of assistance. A client that falsely reports touch can still receive the capped margin.

**Playtest check.** For a 1600 × 1000 picture, standing height is 150 picture pixels and the cap is 15. With the shorter side displayed at 200 CSS pixels, a tap 3 CSS pixels away hits and one 3.1 away misses. At 400 CSS pixels, the radius is 4 CSS pixels. Repeat in a crouching Pose.

### Decision 21 — 256 × 256 silhouette masks

Generate one 256 × 256 binary mask per Pose from the unpainted silhouette at build time. Store one bit per cell. Share each mask across Hiders, Facings and spin angles. Five masks use 40 KiB of raw bit data (8 KiB each), excluding metadata and artwork.

**Benefits.** The grid preserves finer limb and gap details than a 128 × 128 mask. Direct hits need a single bit lookup per candidate after transforming the tap.

**Costs.** Each mask uses four times the storage of a 128 × 128 mask. Features narrower than a cell can disappear, and the smoothed artwork may differ slightly at an edge.

**Alignment.** Export the Hip Anchor and artwork scale with each mask. Use a common anatomical scale across poses and leave unused cells empty. For Decision 17, measure the standing figure from head to foot inside its mask, excluding padding. The mask resolution does not set the painting resolution.

**Build check.** Verify five masks of 8,192 bytes each. Overlay each mask on the corresponding artwork at its Hip Anchor. Check narrow wrists, gaps between limbs and empty corners before and after flipping and spinning.

### Decision 22 — Last moved on top

When a Hider moves within a picture, bring them in front of all other Hiders there. Keep the others in their existing relative order. Stopping leaves the order unchanged.

**Benefits.** A moving Hider cannot slip behind a stationary teammate. Staying still can help a Hider keep their camouflage intact when another player crosses their spot.

**Costs.** Overlapping silhouettes can change order frequently when both players move. Delayed guesses must use the draw order visible at the estimated scene time.

**Server rule.** Compare the confirmed Hip Anchor before and after each movement step, including boundary checks. If it changes, assign the mover a z value greater than all current Hider values. Process simultaneous steps in server commit order. A blocked step, duplicate input or paint-only update leaves z unchanged. Send position and z together and record both in hit history.

**Playtest check.** Alex overlaps Sam. Alex moves in front, then Sam slides along a picture edge and becomes frontmost. Alex pushes against the edge without moving. Sam stays in front. In separate runs, a guess at a shared body pixel just before Sam’s slide catches Alex and one just after catches Sam.

### Decision 23 — All body transformations and image arrivals bring a Hider forward

During Hiding and Search, apply Decision 22 whenever the server confirms a change in position, spin angle, Facing or Pose, or an arrival in another picture. Arrival counts even at identical hip coordinates. Use the destination picture’s draw order.

For a delayed transition, update z only at completion. Starting or cancelling a transition, painting, reconnecting and blocked inputs leave z unchanged. If several changes commit together for one Hider, assign one new z and record it alongside the resulting body state in hit history.

**Benefits.** Stationary Hiders keep their place behind teammates who turn or arrive. Seekers see the changing silhouette when bodies overlap.

**Costs.** A small spin can expose a Hider. Two overlapping Hiders spinning together may change layers frequently.

**Playtest check.** Start Alex behind Sam. Alex requests a pose change and stays behind for the two-second delay. At completion Alex moves in front. Sam flips and retakes the front. A third Hider arriving at the overlap becomes frontmost, even without walking.

### Decision 24 — Random unique starting order

When Hiding begins, shuffle all assigned Hiders once, including offline players. Use Fisher–Yates on a list of N Hiders. For each index i from N − 1 down to 1, choose j uniformly from 0 through i inclusive and swap entries i and j. Assign each Hider their resulting zero-based index as z. Higher z draws in front.

Use one order across all pictures. Within a picture containing k Hiders, each has a 1/k chance of starting frontmost. Initial placement does not count as an arrival. Apply Decision 23 to subsequent actions. Preserve the current order across Search start, reconnects and recovery. Shuffle again for each rematch.

**Benefits.** Every starting layer is equally likely regardless of lobby join order. Unique values avoid ties between overlapping Hiders.

**Costs.** One player may start in front repeatedly by chance. The server must save the actual order to reproduce a match.

**Playtest check.** Start four Hiders split between two pictures. Verify z values 0 through 3 occur once each. Move the rear Hider in one picture and verify the other picture’s order stays unchanged. Reconnect and confirm the updated order persists.

### Decision 25 — Linear interpolation for moving targets

Use the same interpolation rules for Phaser’s remote view and the server’s historical hit tests. Reconstruct the scene at the server-estimated displayed time t, within the existing 150 ms rewind limit measured from receipt. Use that scene for both direct hits and touch tolerance.

1. Find confirmed samples at times a and b bracketing t in the same continuous movement segment. At an exact timestamp use the last committed state at that time. For a < t < b, calculate `u = (t - a) / (b - a)`.
2. For each Hip Anchor coordinate, use `p(t) = p(a) + u × (p(b) - p(a))`. Interpolate spin using the signed angle travelled, then wrap the result into [0°, 360°). Record a sample when movement stops or reverses so the path follows the change.
3. Apply Pose, Facing, picture and z changes at their confirmed times. At a picture switch, end the source path and begin a separate destination path. Never interpolate through the jump.
4. After the latest sample, hold the last confirmed state without extrapolating. Keep the sample immediately before the rewind window to bracket its oldest eligible time.

**Benefits.** A guess between updates can hit the silhouette where the Seeker saw it, even when neither endpoint covers the tap.

**Costs.** The server needs timestamped samples and transition history. Network jitter can still affect the estimated scene time.

**Playtest check.** From 1,000 to 1,050 ms, move x from 100 to 120 pixels and spin forward from 358° to 2°. At 1,025 ms expect x = 110 and angle = 0°. If a flip occurs at 1,025 ms, use the old Facing at 1,024 ms and the new Facing at 1,025 ms.

## Movement

Keyboard movement and touch dragging use the same picture coordinates. Both axes run from 0 to 1, starting at the top left and increasing right and down. During a Search switch, hold the Hider at the source for two seconds. If still hidden, transfer their proportional position and latest Camouflage.

### Decision 26 — Phase-dependent movement speed

Use the standing height from Decision 17 for all Poses and orientations. Keyboard and touch share these first-playtest limits.

| Phase | Maximum speed | On a 1920 × 1080 picture |
| --- | --- | --- |
| Hiding | 3 standing heights per second | 486 picture pixels/s |
| Search | 1 standing height per second | 162 picture pixels/s |

**Benefits.** Hiders can explore quickly during preparation. During Search, Seekers have more time to follow a moving target.

**Costs.** A familiar input covers less ground once Search begins. Crossing a wide picture during Search can leave a Hider exposed for several seconds.

**Server rule.** Use elapsed server time and a movement vector of length at most one. Normalize nonzero keyboard directions so diagonals and straight movement share the same maximum speed. For each interval with a constant phase and input, multiply the vector by the phase speed and elapsed seconds in picture pixels. Divide the resulting x and y offsets by picture width and height respectively to update normalized coordinates. Apply the boundary rules in Decision 14. Split intervals at phase or lock changes. Frozen time contributes no movement.

**Playtest check.** At full speed on a 1920 × 1080 picture, 50 ms permits 24.3 pixels in Hiding and 8.1 in Search. Repeat on a 1080 × 1920 picture and check the same distances horizontally, vertically and diagonally away from edges.

### Decision 27 — Instant movement

Keyboard movement reaches the phase speed immediately. Reversing direction switches velocity immediately. Releasing all movement keys or ending a touch drag sets velocity to zero with no drift. Movement still respects the speed and boundary limits.

**Benefits.** Players can stop precisely when a painted detail lines up with the background. Direction changes need no acceleration state.

**Costs.** Sharp reversals can look abrupt. A stop can reach the server after the local view has stopped, causing a small position correction.

**Timing.** Apply input locally immediately. Send the latest vector, including a final zero, in the next 50 ms batch. On acceptance, advance the previous velocity to the server timestamp, record the change in hit history and apply the new velocity from that instant. Reconcile the local position with the confirmed result.

**Playtest check.** Away from edges at 162 pixels/s, accept right for 100 ms, left for 50 ms, then stop for 200 ms. Expect a net 8.1 pixels right, with zero displacement after the stop. Repeat the stop by releasing a touch drag.

### Decision 28 — Speed-limited touch follow

When a drag begins on the Hider, save the offset from the Hip Anchor to the finger in picture pixels. Subtract that offset from each finger position to get the target hip position. Clamp the target to the valid hip region from Decision 14. Touching the head keeps the head under the finger when the body catches up.

**Movement rule.** With a finger down, move toward the latest target by the smaller of the remaining distance and the phase speed times elapsed seconds. Measure distance in picture pixels. Stop at the target without overshooting. A stationary finger remains a target until release. Release or touch cancellation clears the target immediately in the local view and sends a stop in the next batch. Clear targets on disconnect, control freeze or transition start. Ignore locked drags and require a fresh drag after unlock.

**Benefits.** Slow drags allow precise positioning. A fast swipe respects the same speed limit as keyboard movement.

**Costs.** The body can trail the finger. The server needs the target position to stop accurately between input updates.

**Playtest check.** At 162 pixels/s, a target 3 pixels away is reached within 50 ms without overshoot. A target 30 pixels away permits only 8.1 pixels in that time. Release before arrival and verify that movement stops when the server accepts the stop.

### Decision 29 — Hybrid desktop controls

| Action | Desktop input |
| --- | --- |
| Move | WASD or arrow keys |
| Spin counterclockwise or clockwise | Hold Q or E respectively, or drag the on-screen rotation dial |
| Flip horizontally | Press F once or click the flip button |
| Paint | Hold the left mouse button anywhere in the painting area |
| Toggle white eraser | Press R or use the eraser button |

Both rotation controls share the phase speed limit and stop at picture boundaries. Both flip controls share one cooldown. Ignore F key repeat. Dial and button interactions never start brush strokes. A pending transition locks both sets of rotation and flip controls.

**Benefits.** Keyboard shortcuts leave the mouse available for painting. Visible controls help players discover how to spin and flip.

**Costs.** The dial and button take screen space. Both input paths need tests for the same limits and transitions.

**Playtest check.** During Search, press F and click the flip button 200 ms later. Only the first flip succeeds. Compare a full second of clockwise keyboard and dial input away from edges. Neither may exceed 90°.

### Decision 30 — Mobile rotation dial and flip button

Drag the dial in either direction to spin continuously around the Hip Anchor. Measure the signed change between successive finger angles around the dial center, wrapping across 0° by the shorter arc. Apply the phase speed limit and picture boundaries. Release or cancellation stops rotation and discards any remaining turn.

Tap the separate flip button once to mirror the body. Show the remaining 500 ms cooldown during Search after a successful flip. Disable both controls during a pending transition. Keep each touch assigned to the control where it began until release or cancellation.

**Benefits.** One finger can rotate the body without covering the Hider. The visible button shows when another flip is available.

**Costs.** Both controls need room beside the painting tools. A finger moving near the dial center can cause abrupt angle changes.

**Playtest check.** Drag clockwise from 359° to 1° over 100 ms. Expect a 2° clockwise turn. Slide the finger across the painting panel and release. Verify that rotation stops and no stroke or movement begins.

## Collision and placement

### Decision 31 — Minimum hip separation of 10% of standing height

An open position fits the whole silhouette inside the picture and keeps the Hip Anchor at least 10% of standing height from every other unfound Hider’s Hip Anchor in that picture. Equality is valid. Partial silhouette overlap remains legal. Disconnected Hiders still occupy space until caught. Pose, Facing and spin do not affect the minimum.

**Distance test.** For normalized hip positions, calculate `dx = (x1 - x2) × pictureWidth` and `dy = (y1 - y2) × pictureHeight`. Require `dx² + dy² ≥ (0.10 × standingHeightPx)²`. Use picture pixels without rounding. The threshold is the total distance between hips.

| Action | Rule |
| --- | --- |
| Spawn | Retry the random position if it is too close to an assigned hip. Keep the assigned Pose and Facing. |
| Move | Check the full movement path so a long step cannot skip through another Hider’s minimum distance. |
| Switch pictures | At arrival, test the requested spot using the destination’s standing height. If needed, find the nearest open position satisfying both separation and edge rules. |

**Benefits.** Hiders can share cover while keeping their centers apart. The same distance test works for every pose.

**Costs.** Nearly complete overlap remains possible. Crowded spots can block a direct route or displace an arriving Hider.

**Playtest check.** On a 1920 × 1080 picture, reject a separation of 16.1 pixels and accept 16.2 pixels. Repeat vertically on a portrait picture. Place a disconnected Hider at the requested arrival spot and verify that the arrival respects the same minimum.

### Decision 32 — Slide around other Hiders

Head-on movement stops at minimum hip separation. An angled approach keeps the part of the movement that runs along the contact tangent. Moving away remains unrestricted. A collision never pushes another Hider.

**Benefits.** Players can steer around teammates without disturbing their camouflage. Keyboard and drag inputs follow the same rule at Hiders and picture edges.

**Costs.** Sliding changes the requested path. The server must check the remaining path after every contact, particularly near edges or multiple Hiders.

**Server algorithm**

1. Resolve movers in server commit order using the latest confirmed hips. Sweep the moving hip along its requested displacement in picture pixels. Stop at the first blocking contact with a picture edge or a circle of radius Decision 31’s minimum distance around another hip.
2. At contact, let d be the unspent displacement and n the unit vector pointing from the other hip toward the mover, or inward from a picture edge. Use `d − min(0, dot(d, n)) × n`. Keep the resulting length without scaling it back up.
3. For simultaneous contacts, consider d, its projection onto each contact tangent and zero. Choose the candidate closest to d whose dot product with every contact normal is nonnegative. Stop if only zero is feasible.
4. Sweep the revised displacement again. Ignore contacts the mover is leaving or travelling tangent to. Stop when the displacement is spent or no progress is possible. Record direction changes for hit history so interpolation follows the slide. A fully blocked move leaves draw order unchanged.

**Playtest check.** At the right side of a stationary Hider, the contact normal is (1, 0). A remaining move of (−6, 8) pixels becomes (0, 8). A move of (−6, 0) stops. If the lower picture edge also blocks downward motion, (−6, 8) stops too. The stationary hip stays fixed throughout.

### Decision 33 — Geometric placement on image arrival

At arrival, choose the legal Hip Anchor closest to the requested proportional position in destination picture pixels. Keep the current Pose, Facing and spin. Resolve arrivals in server commit order so each placement accounts for earlier arrivals.

**Benefits.** The smallest possible displacement preserves the intended alignment. At most three other Hiders contribute circles, so the server can check every boundary intersection.

**Costs.** Tangencies and coincident points need careful handling. Several positions can be equally close.

**Server algorithm**

1. Convert the requested hip to destination pixels, keeping the original point P for all distance comparisons. Build the legal hip rectangle from Decision 14 and the open exclusion disks from Decision 31. Their circumferences are legal. Return P immediately if valid.
2. Add the four rectangle corners and the closest point to P on each edge segment.
3. For each circle with center C and radius r, add the radial projection `C + r × (P − C) / |P − C|`. If P equals C, every point on that circle is equally near. Include its four cardinal points and retain any legal arcs for tie-breaking.
4. Add every circle–edge intersection on the edge segment and every circle–circle intersection. Count tangencies once. Discard candidates outside the rectangle or strictly inside any exclusion disk.
5. Minimize squared distance to P over the remaining candidates. Use the same numerical tolerance for boundary comparisons and ties. Convert the selected hip back to normalized picture coordinates for the confirmed arrival.

**Why these candidates suffice.** When P is blocked, the closest legal point lies on an edge or circular arc. It is the nearest projection onto that boundary or an endpoint where boundaries meet.

**Playtest check.** With radius 15 and hips at (388, 400) and (412, 400), a request at (400, 400) has two nearest solutions, (400, 391) and (400, 409). Both are 9 pixels away. A top hip limit of y = 400 leaves only the lower solution.

### Decision 34 — Random selection among nearest legal spots

The server selects once at arrival. Keep only the closest legal solutions from Decision 33. Merge duplicate points before drawing so a point found by several calculations gets no extra weight.

- For one nearest point, use it without a draw. For N distinct tied points, give each probability 1/N.
- If the requested hip coincides with another hip, a full circle or several arcs may tie. Split the circle at boundary intersections and test each interval’s midpoint for legality. Sample uniformly along the combined legal length. A full legal circle gives every direction equal odds. Isolated points have zero weight when legal arcs have positive length. If only isolated points remain, use the discrete draw.
- Commit the selected position with the completed switch. Retries, reconnects and recovery reuse the committed result.

**Benefits.** No direction gets a fixed preference, and randomness never increases the required displacement.

**Costs.** Players cannot predict which side they will land on. Replaying a switch requires the saved result or a controlled random source.

**Playtest check.** In Decision 33’s two-point example, each spot gets 50%. With the lower spot as the only valid choice, consume no random draw. For two legal arcs spanning 30° and 90°, expect 25% and 75% respectively.

## Brush strokes

### Decision 35 — Hard round brush with adjustable color opacity

Use one circular brush with a hard edge. The selected opacity applies uniformly across the brush footprint with no fade toward the edge. Blend the chosen color over the existing paint or unpainted body color. The Hider stays opaque and fully clickable, even with faint paint.

Capture color, opacity and diameter at stroke start. Changes apply to the next stroke. Save opacity with the stroke so the main view, zoomed view and reconnect replay use the same value.

**Benefits.** A player can tint an existing color or cover it completely with one tool. Hard edges help trace sharp features in the picture.

**Costs.** Soft gradients require several passes. Reapplying a translucent stroke accidentally can visibly change its color.

**Playtest check.** Tap once at 50% opacity on an unpainted arm. Verify a uniform tint over the arm, no background showing through and identical color after replay. A 100% tap should cover the previous color inside the brush.

Paint belongs to the Hider and moves with them. Apply ordered points in body coordinates, with brush diameter measured as a fraction of standing body width. A tap makes a dot. Never connect separate strokes. Clip paint to the Hider’s body.

### Decision 36 — Per-sample opacity

Each accepted brush sample applies one hard round dab. A pixel covered by several dabs receives color each time, even within one continuous stroke. For each color channel use `result = existing × (1 − opacity) + brush × opacity`. The body remains opaque.

**Benefits.** Players can build up color by brushing repeatedly without lifting the pointer or changing opacity.

**Costs.** Closely spaced samples produce stronger color. Drawing speed and sampling density can affect the result. Removing a sample from a straight line can change its appearance.

**Replay rule.** Preserve sample order and count across batches, prediction and reconnects. Ignore network duplicates, but keep intentional passes over earlier points. Under the existing sampling rule, holding still adds no samples. Screen refreshes and empty stroke endings add no paint.

**Playtest check.** Four overlapping 50% dabs of the same color contribute 50%, 75%, 87.5% and 93.75% of that color before rounding. Use four points close enough to need no intermediate dabs. Replay them in two batches and retry the first batch. The final color must match a single uninterrupted replay.

### Decision 37 — Fine opacity slider

Use one slider from 1% to 100% in 1% steps on desktop and touchscreens. Display the selected percentage beside it. Start at 100% for the first playtest. Capture the percentage at stroke start and divide by 100 for the per-sample blend.

**Benefits.** Small steps let players build subtle tints with repeated passes. One slider leaves more room for the painting panel.

**Costs.** Selecting an exact percentage can be difficult on a small touchscreen. Switching between favorite values requires moving the slider each time.

**Playtest check.** Begin a stroke at 1%, move the slider to 65% and finish the stroke. Every fragment of the first stroke should retain 0.01 opacity. The next stroke should use 0.65. Check both strokes after reconnecting.

### Decision 38 — Brush diameter from 1% to 100% of standing width

Measure the unrotated standing silhouette from its leftmost to rightmost body edge, excluding artwork padding. Scale it to the current picture using Decision 17. Multiply that width by the selected percentage divided by 100 to obtain the brush diameter. Preserve fractional values. Changing Pose, flipping or spinning leaves the reference width unchanged.

**Benefits.** Players can quickly lay down a base color during Hiding and then switch to fine details. The same setting produces consistent marks across poses.

**Costs.** A large dab can cover earlier details. At the smallest setting, a mark can be narrower than one display pixel and difficult to see outside the zoomed view.

**Playtest check.** For a standing width of 60 picture pixels, verify diameters of 0.6, 15 and 60 pixels at 1%, 25% and 100%. Repeat while lying down and after a 90° spin. Even at 100%, paint stays clipped to visible body parts.

### Decision 39 — Fine brush size slider

Use a 1%–100% slider in 1% steps on desktop and mobile. Start at 10% for the first playtest. Show the percentage and a live circular preview at the painting view’s scale. Moving the slider updates the preview immediately. The new diameter applies to the next stroke.

**Benefits.** The size and opacity sliders work alike. The preview helps players judge how much of a detail the next dab will cover.

**Costs.** Switching between fine and broad strokes takes more effort than tapping presets. Small changes can be hard to see at low magnification.

**Playtest check.** Begin a stroke at 10% and change the slider to 25%. Verify that the preview changes without painting, the active stroke stays at 10% and the next stroke uses 25%.

### Decision 40 — Linear interpolation between brush samples

Start playtesting with a maximum dab spacing of 25% of the brush diameter. Measure distance and diameter in the same body units with equal scale on both axes. Display resolution and panel magnification must not change the number of dabs.

1. Draw the first point once. A single tap produces one dab.
2. For each subsequent point B, take the preceding point A in the same stroke, even across a batch boundary. Skip zero-length segments.
3. Set `n = ceil(distance(A, B) / (0.25 × diameter))`. For i from 1 through n, place a dab at `A + (B − A) × (i / n)`. This includes B exactly once and avoids repainting A.
4. Clip each dab to visible body parts and apply its full selected opacity using Decision 36. Reset the previous point at stroke end. Send and store only original points. Regenerate intermediate dabs identically for live drawing and replay.

**Benefits.** Fast strokes remain continuous without sending extra points. Straight segments preserve the sampled path and corners.

**Costs.** Small brushes can generate many dabs. Each intermediate dab adds color, so changing spacing changes the appearance of translucent strokes.

**Playtest check.** With diameter 8, a stroke from (0, 0) to (5, 0) to (5, 4) produces six dabs including the first. Split the batch at the corner. The corner still receives one centered dab and replay produces the same six positions.

### Decision 41 — Continuous clipping at silhouette edges

Once a stroke begins, keep tracking the pointer across gaps and outside the silhouette until release, cancellation or a forced stroke end. Interpolate the actual path before clipping. For each dab, paint only the portion of its circle that overlaps visible body parts. A center outside the body can still paint an edge. A fully outside dab adds no paint.

**Benefits.** Players can sweep across separate limbs in one stroke and cover the outline with a large brush. The background and hidden body parts stay untouched.

**Costs.** Replay needs the path through empty space. Dropping outside points can create a false straight line through the body when the pointer returns.

**Coordinate rule.** Use a body-space rectangle padded on each side by the maximum brush radius (half the standing width). Preserve path samples inside this rectangle. For excursions beyond it, end the transmitted path at the exit and resume at the entry with a separate fragment marked as a new stroke, preserving the original brush settings. Keep tracking the same gesture. Never clamp outside motion along the edge or connect across an omitted excursion.

**Playtest check.** Sweep across an arm, a gap and the torso. Only the visible body regions receive color. With a 10-pixel radius, a center 4 pixels beyond a straight edge still paints 6 pixels inward at the closest point. Trace a detour outside the padded rectangle and verify that replay adds no shortcut across the torso.

### Decision 42 — Start anywhere in the painting area

With Brush/Eraser selected, accept pointer-down anywhere in the picture, including empty background. Capture brush settings immediately. A captured Move contact keeps its movement intent until release; keyboard movement can run while painting. Only visible parts of the painting Hider receive color.

Track the path from pointer-down. Clip each segment to the padded rectangle before generating dabs, including segments with both endpoints outside that cross the body. Until the first dab touches the silhouette, retain only the previous sample needed to reconstruct the next segment. If a segment first makes contact, send its start and end so replay includes the same intermediate dabs. A first tap that overlaps the body needs only its single point. Discard gestures with no contact without sending or saving a stroke.

**Benefits.** Players can start a sweep in empty space and cover a thin limb without first tapping it precisely.

**Costs.** The client must check for contact before sending a stroke. A quick pass can paint a limb even if neither sampled endpoint touched it.

**Playtest check.** Drag across a wrist with both sampled endpoints outside the padded rectangle. Verify the live and replayed marks match. Repeat entirely above the wrist and verify that no stroke is saved. On mobile, neither drag moves the Hider.

### Decision 43 — Internal paint storage for pose changes

The player draws one continuous path across the whole body. The mapping below is automatic and requires no part selection.

The server stores ordered strokes. Phaser caches one paint texture per Hider using the predefined mappings in Decision 52.

1. Send sampled points in the padded body coordinates from Decision 41. The server binds each accepted stroke to the confirmed drawing Pose. End the stroke before changing Pose.
2. Persist the original points, stroke settings, drawing Pose and order. Pin the mapping version for the match. Reconstruct dabs in the original drawing space using Decision 40.
3. On reconnect or texture loss, start from white and replay each confirmed stroke through its original Pose map. Apply newer revisions once. Use the current Pose to display the result. Never blend an already predicted mark a second time.

**Benefits.** Pose changes reuse the existing texture. The same history can restore paint on another device without uploading images of the Hider.

**Costs.** Replay needs the original mapping assets and can take longer as stroke history grows. Measure snapshot size, texture memory and rebuild time on phones.

**Playtest check.** Paint a 50% stripe across a forearm covering the chest. Change Pose to expose the chest and reconnect. The covered region should remain untouched, the stripe should stay on the arm and visible chest, and neither mark should darken.

### Decision 44 — One whole-body painting canvas

Present the entire visible Hider Silhouette as one canvas. A single drag can start in empty space, cross an arm, the chest and the other arm, and finish outside the silhouette. Keep the same brush and stroke across every joint. Show no selectable limbs, part outlines or separate painting modes. The zoomed painting view shows the same canvas.

**Benefits.** A player can line up a stripe with the background in one gesture. The brush works the same wherever it crosses the body.

**Costs.** The player cannot isolate a limb to protect an adjacent visible area from a broad brush. The renderer must prevent seams and double blending at joints.

**Playtest check.** Draw one diagonal line from wrist to shoulder and across the torso without lifting the pointer. Check for a continuous line across touching surfaces, clear background through gaps and no extra opacity at joints. Change Pose and verify the paint follows the body.

### Decision 45 — Solid white starting canvas

Every Hider starts each match with an opaque white body (`#FFFFFF`). Apply this base to all paintable surfaces, including areas hidden by the starting Pose. Leave gaps outside the silhouette clear. Blend the first dab over white using Decision 36. Changing Pose or picture preserves existing colors.

**Benefits.** Everyone starts with the same blank canvas. Low-opacity colors produce light tints on the first pass.

**Costs.** Missed patches stand out against dark pictures. Reaching a dark color with low opacity can take several passes.

**Playtest check.** Paint a forearm that covers the chest, then move it away. The untouched chest should be white. Reconnect and check that the forearm retains its paint and the chest stays white. A rematch starts fully white.

### Decision 46 — White eraser

Press R on desktop or tap the eraser button to toggle between painting and erasing. The eraser uses the hard round brush at 100% opacity with color `#FFFFFF`. Use the same 1–100% diameter slider. Keep the brush’s previous color, opacity and size when returning to paint. A tool change during a stroke takes effect on the next stroke.

Erase only visible body surfaces using the normal clipping and interpolation rules. Store each pass as a standard opaque white stroke. The body stays clickable, and earlier strokes remain in history.

**Benefits.** Players can restore white without losing their selected paint settings. The existing stroke format handles replay and reconnects.

**Costs.** Erasing a layered area covers every previous color there. Recovering a specific earlier color requires repainting.

**Playtest check.** Draw blue over red, then erase across the stripe and a gap between limbs. Verify white on the touched body, unchanged background in the gap and the same result after reconnecting. Switch back and check that the blue brush settings return.

### Decision 47 — No undo or redo

During Hiding and Search, players correct mistakes by painting over them or using the white eraser. Neither tool can reverse a previous stroke. Keep the confirmed stroke history for replay and reconnection.

**Benefits.** Players use the same two tools for every correction. The server can append accepted strokes without synchronizing history edits across clients.

**Costs.** An accidental stroke can take time to repair, especially over detailed camouflage. An erased pattern must be painted again.

**Playtest check.** Paint a stripe, erase part of it and press Ctrl+Z. The erased section stays white. Reconnect and verify that the correction remains visible.

## Role assignment

Fill the configured slots by weighted draw. A higher Seeker share increases the chance of drawing Hider. Equal shares give equal weights.

### Decision 48 — Expected role ratio for newcomers

At each draw, use the current Lobby’s completed match history. For a player with history, use `matchesAsSeeker / completedMatches`. For a Newcomer, use `seekerSlots / (seekerSlots + hiderSlots)` as the input to the weighting formula. This input does not guarantee a particular assignment probability in a mixed lobby.

Recalculate the fallback at each draw without adding fictional matches to history. Record assigned roles once when a winner is committed. An abandoned match leaves history unchanged. Reconnecting to the same seat preserves history.

**Benefits.** Everyone starts with equal odds in a fresh Lobby. A newcomer’s baseline reflects the configured team sizes.

**Costs.** Reconfiguring slots changes the baseline for newcomers. After one completed match, the player’s actual share jumps to either 0% or 100%.

**Playtest check.** Start with one Seeker and four Hiders. A newcomer receives 1/5. Abandon before Search, then reconfigure the same group for two Seekers and three Hiders. The newcomer now receives 2/5. After completing a match as Hider, their next draw uses 0/1.

### Decision 49 — Balanced Hider weights

Use the unrounded share from Decision 48 to calculate `HiderWeight = 1 + 2 × SeekerShare` for each player before the draw. Weights range from 1 to 3. Round only for display. The final probability of receiving a Hider slot depends on the full roster, slot counts and sampling method.

**Benefits.** Frequent Seekers receive a stronger preference for Hider while everyone retains a positive weight. Equal shares produce equal weights regardless of match count.

**Costs.** A single completed match can produce an extreme weight. The draw can still assign the same role repeatedly.

**Playtest check.** Shares of 0, 1/2 and 1 give weights of 1, 2 and 3. A newcomer in a two-Seeker, four-Hider lobby receives 5/3, the same weight as a player who was Seeker once in three completed matches.

### Decision 50 — Weighted roulette without replacement

At match or rematch start, require every configured slot to be filled and every player connected. The server draws all Hiders before assigning Seekers.

1. List eligible players once in Lobby join order for reproducible tests. Calculate each weight once using Decisions 48 and 49. Join order adds no weight.
2. Sum the remaining weights as W. Draw a fresh uniform number u in [0, 1). Walk the list and select the first player whose cumulative weight is strictly greater than `u × W`.
3. Assign that player to Hider and remove them from the pool. Repeat with the smaller pool until all Hider slots are filled. Keep the other players’ weights unchanged.
4. Assign all remaining players to Seeker. Save the assignments with the match before publishing them. Reconnects and retries reuse the same assignments. Update role history only when a winner is committed.

**Benefits.** Each player receives one role. Equal weights give equal chances of drawing Hider. At most four draws over six players are needed.

**Costs.** The server recomputes the remaining total after each pick. With several Hider slots, a player’s first-pick probability alone cannot predict their final chance of becoming a Hider.

**Playtest check.** For two Hiders and one Seeker, use weights 3, 2 and 1 in that order. Draws of 0.25 and 0.50 select the first two players. Across all possible draws their individual chances of becoming Hider are 85%, 73.33% and 41.67% respectively. In a fresh lobby with H Hider slots and N players, each player’s chance is H/N.

## Paint rendering

### Decision 51 — 512 × 512 paint budget per Hider

Share one 512 × 512 texture budget across the whole body. Allocate space to each paintable region in proportion to its surface area at a consistent pixel density. Reuse the same painted surfaces across all five Poses and both views. Players draw on one continuous canvas. The 256 × 256 silhouette masks from Decision 21 remain independent.

**Benefits.** The zoomed painting view can show finer marks than a 256 × 256 canvas. Sharing the budget keeps the cost independent of the number of poses.

**Costs.** One uncompressed RGBA8 copy uses 1 MiB per Hider, or 4 MiB for four Hiders. Temporary buffers, additional copies and other rendering resources increase actual memory use. Thin strokes can still lose detail when scaled down.

**Playtest check.** Draw a 1% stripe across a joint at 50% opacity. Check for seams in both views, switch poses and reconnect. Compare the restored stripe with the original and measure peak texture memory with four painted Hiders.

### Decision 52 — Predefined UV mapping

Author one UV map for each of the five Poses. A UV map links each visible point on a silhouette to a location on the shared 512 × 512 paint texture. Reserve distinct texture areas for surfaces that can overlap, such as a forearm and the chest. The same point on the same wrist must use the same texture coordinates across poses.

**Painting and display**

1. Undo the spin and flip around the Hip Anchor. Reconstruct the brush path and circular dabs in the drawing Pose before mapping to the texture. A straight line between UV coordinates could cross unrelated surfaces.
2. Map only the visible portion of each dab to the texture. Gaps have no mapping. Where limbs overlap, only the front surface receives paint. Blend a covered texture pixel at most once per dab, even when several samples of its footprint map there. Separate dabs still accumulate opacity.
3. To display a different Pose, read the same texture through that Pose’s map. Leave hidden paint intact. Apply flip and spin to the resulting silhouette. Use the same mapping in the main view and zoomed view. Keep the 256 × 256 hit masks independent.

**Benefits.** Pose changes preserve paint without moving or copying painted pixels. A single gesture can cross several limbs without the player selecting them.

**Costs.** All five maps need careful alignment and versioning. Distortion, seams and color bleeding can appear where separate surfaces meet.

**Playtest check.** Paint the two wrists different colors and draw a translucent stripe across an elbow. Cycle through all five Poses, flip and spin, then reconnect. Verify that left and right retain their own colors, the elbow has no dark seam, and returning to the drawing Pose restores the original stripe.

UI04 follows [ADR 0008](../adr/0008-direct-paint-and-zoom.md): paint directly in the picture, select Move to drag, and toggle 3× zoom with Z or the zoom tool. Camera zoom does not alter brush spacing or authority.
