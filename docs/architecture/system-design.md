# Brush & Seek system design

First playtest plan. The [game design](../game/game-design.md) defines the rules and the [glossary](../game/context.md) defines player roles.

## Playtest targets

| Area | Decision | How to verify |
| --- | --- | --- |
| [Mobile web](#mobile-web) | Phaser at 60 FPS with a 30 FPS fallback | Compare frame times and camouflage visibility on Android and iOS |
| [Latency](#latency) | 95% of local feedback within 33 ms, remote movement within 150 ms and confirmed guesses within 200 ms | Measure input to visible result on Thai mobile networks and Wi-Fi |
| [Free-tier capacity](#free-tier-capacity) | One Cloudflare Durable Object per room, 15 player-hours per day | Compare measured usage against the 80% threshold for each daily quota |
| [Progressive rollout](#progressive-rollout) | 12 internal players, 30 at public launch, then 60 if tests pass | Test both full and two-player rooms before increasing the cap |

All figures are targets or estimates. No device or server load measurements have been collected.

## Workload

Use a full match with two Seekers and four Hiders for capacity planning. Compare it with a two-player match. Each match uses four shared pictures, 90 seconds of Hiding, up to 10 seconds of loading wait, up to 120 seconds of Search and a possible 10-second Reveal. Account for Lobby and image selection time separately.

Test two situations during Search. First, put all four Hiders in one picture, moving and painting while both Seekers watch. Then split the Seekers across pictures and switch a Hider just as a Seeker taps them.

## Multiplayer authority

[The server validates gameplay](../adr/0001-server-validates-gameplay.md). Browsers draw the scene and can show immediate brush feedback. During Hiding, withhold Hider positions and paint from Seekers. During Search, a Seeker who inspects received data may discover individual Hider positions.

The server's match module accepts player actions and returns confirmed outcomes and updates for each player. For a guess, the browser sends the picture and tap coordinates. The module checks the phase, role, cooldown and frontmost Hider at that point. It owns movement limits, switch timing, finds and victory. Test these rules through the same interface used for live actions.

### Seeker disconnection during Search

When the count of connected, ready Seekers drops to zero during Search, set a server deadline at the earlier of the original Search deadline and 30 seconds from now. Keep the simulation, Search clock and Sound Cues running. Cancel the grace deadline if an assigned Seeker returns or completes late entry before expiry. A new drop to zero starts a fresh grace period.

Before acting on a timer, verify the match, phase and current deadline. Ignore superseded timers. If the grace period expires strictly before the Search clock, award Hider victory immediately. If both deadlines coincide, use the normal final guess window and publish only one result. The pre-Search loading wait remains separate.

### Random placement at the start of Hiding

When Hiding begins, the match module independently draws one of five starting poses with equal probability for each Hider, including offline players. Allow repeated poses within and across matches. Draw Facing independently with equal odds of left and right. Set rotation to 0° relative to the pose.

Assign a random picture and position where the oriented silhouette fits. Enforce [minimum hip separation](../game/game-mechanics.md#collision-and-placement) at spawn, during movement and on picture arrival. Allow partial overlap. Shuffle the full Hider roster once per match for unique initial draw order. Persist draw order, pose, Facing, rotation, spot and unpainted appearance together. Use a controllable random source to verify that placement retries preserve pose and orientation and all four Hiders receive distinct spots. Restore the latest confirmed state on reconnect or restart.

During Hiding, preserve the last confirmed spot and paint on disconnect. On reconnect, restore the same state under the current phase's control rules. Never reroll on reconnect or at Search start. A Hider who sent no input remains a valid target.

### Hider disconnection during Search

Keep the Hider's match state independent of their WebSocket. On disconnect, stop applying continuous movement and retain the last confirmed position and paint. Let a previously accepted switch complete only if the Hider remains unfound and the switch finishes strictly before Search expiry. Use the same hit testing, Sound Cues, victory and Reveal rules for connected and disconnected Hiders. Never pause the clock or remove a Hider because a connection expired.

On reconnect, verify the player and match, replace the old connection and send the current role-specific state. Ignore stale input from the old connection. Accept fresh movement and paint only if the Hider is still in play. A reconnect cannot undo a find or restart Search.

## Mobile web

Target modern budget and mid-range phones on Android Chrome and iOS Safari. Use phones with 4–6 GB of device RAM as a starting sample. Aim for sustained 60 FPS (16.7 ms per frame) with a 30 FPS fallback (33.3 ms per frame). These are playtest targets. Device RAM does not specify how much memory the browser can use.

Reduce redundant drawing before lowering resolution. If resolution adapts, scale the picture and camouflage together and preserve the same tap coordinates. Replay the same painted pattern on both device classes at both frame rates. Check for visible seams, lost brush detail and changes in how easily Seekers spot the Hider.

Measure time until all four pictures are ready, peak memory, frame time and touch-to-visible-paint delay. Test uploaded pictures and presets separately. Check that reducing picture resolution preserves the fine details Hiders use to blend in.

### Rendering

Build the Phaser artwork and server [hit masks](../game/game-mechanics.md#hit-detection) from the same pose assets, with matching hip anchors and scale. Package the five 256 × 256 bit-packed masks as shared static assets. Room snapshots reference poses and transforms without duplicating mask data.

Use [Phaser for browser gameplay](../adr/0004-phaser-game-client.md). The gameplay scene draws the picture, Hiders and painting panel. It maps pointer input through the active view into picture coordinates. For painting, undo the Hider’s spin and flip around the Hip Anchor to obtain body coordinates. Keep Phaser objects out of match rules, network messages and saved strokes.

For guesses, send the picture slot and normalized tap coordinates even when the tap appears to miss. For touch input include the displayed picture’s shorter side in CSS pixels. The server checks the [silhouette masks](../game/game-mechanics.md#hit-detection) at the estimated scene time before applying any touch tolerance. Test a tap through a gap in a rotated Hider’s silhouette with a second Hider behind it.

Draw the main view and the enlarged panel from the same camouflage data. Cache unchanged paint and backgrounds. Test panel alignment and tap accuracy after resizing and after a resolution change. Profile the six-player workload on phones before claiming the frame targets.

### Hider touch controls

Give the rotation dial and flip button separate touch areas outside the picture and painting panel. Route each pointer to its starting control through release or cancellation. Stop dial rotation on release and clear pending dial input when a transition locks controls. Show the flip cooldown using the same deadline as desktop controls.

During Hiding and Search, drag the Hider in the main picture to move. Preserve the initial touch offset and send the normalized hip target. Phaser and the server both apply [speed-limited follow](../game/game-mechanics.md#movement). Clear the target on release or cancellation. Use a separate painting panel showing an enlarged view of the Hider and surrounding picture. A stroke in the panel paints only the Hider and never moves them. Map strokes back to the same body coordinates used for desktop painting. Magnification adds no extra source detail or color sampling.

Test a narrow screen by painting a stripe that continues a line in the background. Check that the stripe lines up in the main picture, that a stroke crossing the panel edge cannot move the Hider and that dragging the Hider carries the stripe with them.

### Seeker sound cues

On touchscreens, use the horizontal center of the game screen for both Sound Cues. Taps never move this reference. With a mouse, keep the cursor as the reference. Only Hiders in the picture being viewed at cue time are audible.

Test with a Hider at 40% of screen width and a Seeker's last tap at 20%. The touch player should hear the cue on the left. A mouse player with the cursor at 20% should hear it on the right.

## Latency

The balanced target is for 95% of guesses to show a server-confirmed find or miss within 200 ms of input. Measure on the Seeker's device from input to the first frame showing the outcome. An immediate tap marker does not count as confirmation. Report unanswered guesses separately and count them as missed targets.

Use these additional provisional 95th-percentile targets for the first playtest.

| Interaction | Measurement | Target |
| --- | --- | --- |
| Local painting | Stroke input to visible paint | 33 ms |
| Local movement | Drag input to visible movement | 33 ms |
| Remote movement | Hider input to movement visible to a Seeker watching the same picture | 150 ms |

Draw local feedback immediately. Test a persistent connection and compact action messages with the server near the intended players. Compare results by region, device and network type under the six-player workload. These targets have not been measured yet.

Use limited lag compensation for guesses during Search. The server estimates when the Seeker saw the scene from observed network timing and caps how far back it checks. Keep recent picture membership, hip positions, poses, facing, spin angles and draw order so the server can [test silhouette masks](../game/game-mechanics.md#hit-detection) in the displayed orientation. A browser timestamp alone cannot authorize a rewind.

Start playtesting with a proposed 150 ms rewind cap. For a switch at 2,000 ms and a guess received at 2,050 ms, an estimated view time of 1,950 ms lets the server check the source picture. A valid catch cancels the escape. Test that a guess cannot catch the Hider in the source picture when the switch is older than the cap.

### Final guess window

At the Search deadline, freeze the scene and retain hit history. For up to 150 ms, accept only pending guesses from eligible Seekers. Require server receipt by the deadline plus 150 ms and a server-estimated tap strictly before the deadline. Estimate tap time separately from the older scene displayed by interpolation. Apply normal cooldown and hit checks. Measure rewind from receipt so the two limits never add up to 300 ms.

End immediately on the last valid find. Otherwise publish Hider victory once the window closes and reveal survivors at their frozen positions. Ignore duplicate guesses and late callbacks. Test a tap estimated exactly at zero, a valid pre-deadline tap arriving 50 ms late, and a packet arriving 151 ms late.

Measure local brush feedback, the time until a Seeker sees a Hider move, and the time from a tap to a confirmed find or miss separately. Report the median and 95th percentile for each. Test a tap just before a two-second switch ends and a final guess just before Search expires.

## Network updates

While a Hider moves or paints, send at most one combined update every 50 ms (20 Hz). Apply movement changes immediately in the local view, including reversals and stops. Include the latest movement input and the ordered brush samples collected since the previous update. Flush the final stroke samples and movement stop at the next interval, then send no idle movement or paint messages. The server changes velocity at acceptance with no acceleration or coasting. Reconcile local prediction against confirmed positions. Send Seeker guesses immediately.

Keep local drawing independent of the network interval. Phaser and server hit history use [linear interpolation](../game/game-mechanics.md#decision-25--linear-interpolation-for-moving-targets) for hip position and signed spin between confirmed samples. Apply pose, facing, picture and draw order changes at their confirmed timestamps. Never interpolate between pictures. Include batching and interpolation in the 150 ms remote movement target. A change just after a send can spend nearly 50 ms waiting, leaving about 100 ms for transport, validation, interpolation and display.

Test that movement and painting together stay within 20 updates per second, that lifting a finger between sends preserves the final brush mark and that a stationary Hider stops generating updates.

### Camouflage as brush strokes

Use [one 512 × 512 paint texture per Hider](../game/game-mechanics.md#paint-rendering) for the main picture and enlarged panel across all poses. A single RGBA8 copy for four Hiders totals 4 MiB. Profile the five shared UV maps, temporary textures and extra copies separately. Keep texture resolution independent of hit masks and normalized stroke coordinates.

Initialize all paintable surfaces to opaque white (`#FFFFFF`) at match start. An empty stroke history represents this base. On reconnect or texture loss, rebuild from white and replay confirmed strokes once. Preserve the background through gaps in the silhouette.

Use [predefined UV maps](../adr/0006-predefined-uv-mapping.md). The server stores original ordered body coordinates with the confirmed drawing pose and pins the UV map version per match. Keep that asset set available through recovery. Phaser uses the same [linear dab interpolation](../game/game-mechanics.md#brush-strokes) for prediction, confirmed strokes and replay. Interpolate in drawing space, then map visible coverage to the texture. Blend each covered texture pixel once per dab.

Render input locally immediately. Send only new points in the combined 50 ms update, including a sequence number. The room validates ownership, phase, brush settings, coordinates and sequence before appending accepted points. Ignore duplicate batches. Keep strokes private from Seekers during Hiding and the loading wait.

Phaser presents one whole-body canvas and tracks a single brush path across joints. On reconnect, rebuild from confirmed strokes through the snapshot revision using each stroke’s drawing pose, then apply newer updates once. Display the texture through the current pose’s map. Test dots, cross-joint strokes and interrupted strokes on two phones. Compare the live painting against replay and measure the delay before the first playable frame after reconnect.

When a match ends, release its scene input handlers and match-specific textures after the last view that needs them closes. Run consecutive rematches and check that a single tap produces one action and texture memory does not grow with each match.

Use adaptive sampling up to 60 points per second during continuous drawing. Filter stationary duplicates before creating paint samples. Preserve every emitted sample, including points on straight segments and intentional returns to earlier positions. At full rate, each 50 ms update averages three points. Preserve taps and stroke endpoints even when a stroke begins and ends between updates. Test a fast zigzag, a held finger and several quick dots. Check that replay preserves color buildup without increasing the 20 Hz send rate.

For a proposed input layout with two 16-bit coordinates per point, continuous painting at 60 points per second for 210 playable seconds uses 50,400 bytes per Hider or 201,600 bytes across four Hiders for input coordinates alone. Measure stroke metadata, headers, message framing, snapshot rewrites and fan-out separately.

## Player region

The first playtest targets players in Thailand only. Test the deployed Cloudflare rooms from Thai mobile networks and Wi-Fi using the same six-player match. Check the 200 ms confirmation target on each network and report cold starts separately from gameplay.

## Free-tier capacity

Plan for a small public game in Thailand with daily play and a zero monthly hosting budget. Target a peak of 60 concurrent players across 10 full rooms while meeting the latency targets. This is a design goal. No provider has been verified at this load. Also test 30 two-player rooms to isolate costs that grow with room count.

Use the light daily workload of 60 players connected for 15 minutes each, including Lobby time. That totals 15 player-hours per day or 450 per 30-day month. All 60 could overlap for the full 15 minutes. Test that burst separately from distributed sessions.

Check provider limits against measured connections, compute time, message volume and outgoing bytes. Include picture delivery, lobby time and repeat matches. Increase simultaneous matches until a resource limit or latency target fails. Label estimates separately from load-test results.

### Selected host — Cloudflare Durable Objects

[Use one SQLite-backed Durable Object per room](../adr/0003-durable-object-per-room.md). A Worker routes WebSocket connections by room ID. Keep the same room across rematches to preserve role history. The room passes authenticated player actions and server time to the match module and distributes the resulting updates. Keep Cloudflare connection and storage code outside the match rules.

[Cloudflare pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) lists 100,000 requests and 13,000 GB-s per day on Free. Each 20 incoming WebSocket messages count as one request. Outgoing messages are unmetered for this request calculation.

At 20 incoming messages per second per player throughout 54,000 connected player-seconds, the model uses 1,080,000 messages or 54,000 request equivalents. Add connection requests, other calls and alarms separately. At 128 MB per active room, 10 rooms active for 900 seconds consume about 1,125 GB-s. With 30 two-player rooms that becomes 3,375 GB-s. Both assume rooms stop consuming duration when play ends.

This screens two quotas only. Verify actual message rates, idle time, storage, image delivery, CPU and Thai network latency before claiming peak capacity. The free plan allows 100,000 rows written daily. Writing one row per incoming update would exceed that allowance in this model. Keep transient movement in memory and budget durable checkpoints separately.

### Balanced quota protection

Start restricting new matches at 80% of any tracked daily allowance. Keep the project on the free plan. Cloudflare's [daily Durable Object limits](https://developers.cloudflare.com/durable-objects/platform/pricing/) reset at 00:00 UTC (07:00 in Thailand). Stored data persists across resets.

| Highest estimated usage | Admission policy |
| --- | --- |
| Below 80% | Admit normally after checking projected usage. |
| 80% to below 90% | Limit new starts. Admit only if the estimated cost to finish all active matches plus the proposed match stays below 90% of every daily allowance. |
| 90% or higher | Block new matches, including rematches. Prioritize active play, reconnects and required cleanup. |

Apply the stricter rule if a proposed start crosses a threshold. Reserve capacity for simultaneous starts before confirming them. Estimate usage from room-level counters, including connections, messages, image requests, alarms and writes. Reconcile against provider usage. Avoid a separate database write for every message. Rate-limit room creation and excessive input. Estimates can lag and do not guarantee completion if a provider limit is reached.

At 20 incoming messages per second for 900 seconds, one session consumes 900 request equivalents. The 80,000-request threshold covers 88 whole sessions before overhead. The planned 60 sessions leave 26,000 request equivalents before restrictions begin. These are daily volumes. Confirm the 60-player simultaneous target separately by testing both room sizes against the 200 ms confirmation target on Thai networks.

## Server restart recovery

The room saves one complete snapshot to SQLite every five seconds during an active match. Save immediately on a confirmed catch, phase transition or match result. Commit these changes before announcing them. Record the result and role history together once per match so retrying recovery cannot count a match twice. Stop periodic saves when the match ends.

Include the match ID, increasing revision, roles, current phase, original deadlines, picture references, Hider positions, draw order, paint, pending switches, caught Hiders and Seeker cooldowns. Keep uploaded image bytes separate. Never let an older periodic save replace a newer event save. The recovery snapshot contains private state. Send reconnecting players only the information allowed by their role and phase.

On restart, restore the latest committed revision and resolve elapsed deadlines in order before accepting input. Keep the original clock. Never replay missed Sound Cues or invent missing hit history. Recent movement and painting may roll back by about five seconds when saves succeed on schedule. A failed or delayed save can increase that gap.

The local ticket 14 implementation retains additional immediate action and movement-tick saves. Its five-second safety deadline is measured from SQLite's last successful checkpoint timestamp, so commits may occur more frequently. Restart tests currently measure zero rollback of confirmed positions and paint; capacity and write-budget qualification remain separate. Recovery clears continuous input and starts fresh hit history at the recovery timestamp. Reject older scene estimates instead of extrapolating targets across a restart gap. A failed mandatory or startup save retries after one second without extending gameplay deadlines or publishing an uncommitted outcome.

| Daily workload | Periodic row writes at one row per snapshot | Share of 100,000 daily row writes |
| --- | ---: | ---: |
| 10 rooms × 900 seconds ÷ 5 | 1,800 | 1.8% |
| 30 rooms × 900 seconds ÷ 5 | 5,400 | 5.4% |

Budget event saves, image writes, cleanup, indexes and retries separately. Test a restart just before the next save, immediately after a confirmed catch and after a result commit. Verify the catch persists, the timer never resets and role history advances only once.

## Match pictures

Store uploaded pictures temporarily in the room's Durable Object SQLite database. Serve presets as static website assets. The browser compresses each upload before sending it. Check room permissions, phase, image format, dimensions and byte limits before accepting a picture. Use a separate HTTP request for each picture so image data stays off the gameplay WebSocket. Authorize downloads by room, match, role and phase. During Hiding, Seekers may fetch the four backgrounds only.

### Preload during Hiding

While Hiders play for 90 seconds, each Seeker downloads and decodes all four backgrounds behind a waiting screen. Keep pictures hidden even for the image picker. A Seeker inspecting downloaded data can see the backgrounds. The server withholds Hider positions and camouflage until Search begins.

Each Seeker reports readiness for the current match after all four pictures decode. Early readiness never shortens Hiding. If all Seekers are ready when the Hiding timer expires, the server starts the configured Search clock and releases the Hider state. Test with two Seekers, one on a throttled connection. Verify that neither sees the scene early and that the first picture switch needs no download.

Keep uploaded pictures available through the final result or Reveal. Delete them when the match ends and schedule cleanup for abandoned rooms. Scope reads and cleanup to the match so an old request cannot access or erase a rematch's pictures.

### Loading wait

At the end of Hiding, the server freezes Hider movement and painting if any Seeker is unready. Keep Hider state hidden. Start Search immediately when all Seekers are ready, with a deadline 10 seconds after Hiding ends. At the deadline, start with the ready Seeker if one is available. Otherwise return everyone to the Lobby without a winner and clean up the abandoned match.

Process the transition only once even if the final readiness message and timeout arrive together. Anchor the 120-second countdown and both Sound Cues to the actual Search start. Ignore stale timers and readiness messages from earlier matches.

### Late Seeker entry

While Search is active, admit the delayed second Seeker as soon as all four pictures are ready. Verify the player was assigned that Seeker slot in this match. This does not open the slot to new players.

Send a snapshot with the current phase, original Search deadline, caught Hider IDs and the remaining Hiders' current pictures, positions, draw order, camouflage and pending switches. Include a revision so the browser applies only newer updates after the snapshot. Keep the shared deadline and send only future Sound Cues. If Search ends first, send the current result or Reveal instead and reject guesses. A late readiness message cannot revive an abandoned match.

### Balanced upload quality

Resize uploads to at most 1600 pixels on the longer edge, preserving aspect ratio without upscaling. Encode once as WebP targeting 500 KB per picture. This is a compression target, not a hard rejection threshold. Distribute the same encoded picture to every player, including the uploader. Test grass, leaves and fine stripes for lost detail and alignment between the painting panel and the main picture.

At the target size, four pictures require about 2 MB per uncached player or 120 MB across 60 players downloading all four. Ten full rooms store about 20 MB of uploads. Thirty two-player rooms need about 60 MB. These figures assume one set per room. Four decoded RGBA pictures at 1600 × 900 require 23.04 MB per phone for one copy alone. Four square pictures at 1600 × 1600 require 40.96 MB. Budget separately for GPU textures, drawing surfaces and temporary decoding buffers.

## Progressive rollout

Count simultaneous players across rooms. A reconnect to an existing seat does not consume a second seat. Keep the last passing public cap until the next stage passes controlled testing.

| Stage | Players | Full rooms | Two-player rooms | Estimated messaging requests for one 15-minute run |
| --- | ---: | ---: | ---: | ---: |
| Internal test | 12 | 2 | 6 | 10,800 |
| First public playtest | 30 | 5 | 15 | 27,000 |
| Target capacity | 60 | 10 | 30 | 54,000 |
| Stress test only | 90 | 15 | 45 | 81,000 |

Each row models one room layout at 20 incoming messages per second per player. Testing both layouts doubles the volume. A single 15-minute run at each of 12, 30 and 60 players totals 91,800 request equivalents before overhead. Split tests across quota days or shorten runs. For 90 players, start with five minutes (27,000 equivalents) on a day with sufficient remaining budget. Keep the public cap unchanged during stress tests.

### Criteria for raising the cap

1. Exercise both room layouts. Include a burst of simultaneous joins, continuous painting, picture switches, late guesses, reconnects and a room restart. Use real phones alongside simulated players.
2. Record median and 95th-percentile timings separately for each device and network. For remote movement, film the sending and receiving screens together to avoid clock differences. Check the 33, 150 and 200 ms targets above.
3. Confirm sustained 60 FPS or stable 30 FPS fallback with no loss of meaningful camouflage detail. Verify confirmed catches and results survive restart and any rollback stays within the documented snapshot behavior.
4. Project a full day from observed traffic, including overhead. Raise the cap only when every tracked daily quota stays below 80% and all gameplay checks pass. If a check fails, keep the previous cap, identify the limiting resource and repeat the failed scenario.

Record the date, room layout, peak players, run duration, devices, networks, frame times, latency percentiles, errors and quota deltas for each run. Report the highest passing tested load separately from daily session estimates.

### Local admission implementation (ticket 17)

The SQLite coordinator serializes reservations by stable seat/Match keys, preserves live holds across UTC rollover and reconciles cumulative room meters every five seconds or at a reservation change. Room-side persisted intents compensate failed local commits or uncertain RPC acknowledgments; closure tombstones prevent late resurrection. Repeated and older meter reports cannot reduce usage. Estimated requests include HTTP, socket equivalents and coordinator calls; duration uses elapsed room lifetime at 128 MiB, and writes count room SQL plus coordinator overhead. Reconcile these estimates with provider usage before release.

Completion reserves at least 420 seconds of request and duration traffic, plus any combined Hiding and Search time above 210 seconds. Add one alarm request per active 50 ms tick. Each tick reserves five writes per Hider for the checkpoint, seat and replay page lifecycle plus two for movement and scheduling. Allow six more writes per seat per active second for controls and 2,000 per Match for setup, metering and cleanup. These are planning estimates. See the [SQLite measurements](../implementation/20-write-budget.md).

The private pilot allocates 70,000 daily writes and rejects projected usage at 90%. Six seats reserve 30,560 writes with two 30-second timers and 101,960 with default timers. Only the shorter example fits. Local regressions use a synthetic 10,000,000-write allowance. Daily 15-player-hour qualification remains open.
