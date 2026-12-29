# Brush & Seek API design

**Proposed v1 contract for the first playtest.** The [architecture](architecture.md) assigns one authoritative room to each lobby. The [game rules](../game/game-design.md) and [system design](system-design.md) define gameplay and timing. Paths, message names, wire formats and provisional limits below are design choices for implementation.

Use HTTPS for membership and individual pictures. Use one ordered WebSocket per seat for live actions, outcomes and recovery. The browser draws immediately. Only the room can confirm a find, change phase or declare a winner.

## Conventions

- Use same-origin `/api/v1` and the WebSocket subprotocol `brush-seek.v1`. Send UTF-8 JSON objects, one per text message. Image transfers use raw WebP. Consider binary gameplay frames only after profiling.
- IDs are opaque, case-sensitive strings. A room ID doubles as its shareable join code. A player ID identifies one seat within that room. A match ID changes on every start, including rematches.
- All `*At` and `*Until` times are integer Unix milliseconds from the server. Durations use milliseconds. Coordinates are finite numbers in [0, 1], measured right and down from the top left. Use picture space for positions and taps, body space for paint. A Hider’s position refers to the Hip Anchor in every pose. Slots are integers 1–4.
- Fields listed in schemas are required unless marked `?`. A nullable field uses `| null`. Clients ignore unknown response fields. Servers reject unknown actions, invalid types and unexpected input fields. Breaking changes require a new path and socket protocol version.

## Guest sessions

Creating or joining a room returns a seat and sets a room-scoped cookie. For room `K7PD`, an illustrative response header is

```http
Set-Cookie: guest=REDACTED; Path=/api/v1/rooms/K7PD; Secure; HttpOnly; SameSite=Strict
```

Omit Domain. Use the [guest session design](architecture.md#authentication-and-authorization) for token generation, digest storage, expiry and revocation. Check the exact allowed Origin for writes and upgrades. Validate membership on private reads. Never put the token in a URL, action, log or snapshot.

The room derives the actor from the session and checks the current phase and permissions for every action. The Host may also be a Hider. Hosting grants no extra access to gameplay data. A valid cookie restores the same seat even at capacity. A join code or display name alone cannot reclaim it.

Tickets 01–03 implement the Lobby, guest sessions and preset-selection subset locally; see the [selection run record](../implementation/03-preset-selection.md). New room codes are eight uppercase hexadecimal characters. Display names are trimmed, 1–24 UTF-16 code units and contain no embedded C0 or DEL control characters. A supplied invalid or expired cookie is rejected rather than allocating another seat. A 401 also clears only the routed room's cookie, allowing a later explicit fresh join when admission permits it.

### Session deadlines

In Seat, `expiresAt` is the earlier of the two deadlines at response time. Follow [guest session lifetime](../operations/security.md#guest-session-lifetime). After the initial snapshot send the current socket a private `session.status`. Send it again when either warning becomes due, on recovery, on successful confirmation and when accepted activity clears an existing idle warning. Include any warning already due on connection. No per-frame countdown messages are needed.

For a synthetic session issued at `1900000000000`, the idle warning becomes due at `1900001680000`. Only that guest receives this frame (revision is illustrative):

```json
{"type":"session.status","matchId":null,"revision":2,"serverAt":1900001680000,"data":{"idleExpiresAt":1900001800000,"absoluteExpiresAt":1900021600000}}
```

An explicit confirmation and its private reply are:

```json
{"type":"session.stay","id":"stay-1","matchId":null,"data":{}}
```

```json
{"type":"session.status","matchId":null,"revision":2,"serverAt":1900001680000,"replyTo":"stay-1","data":{"idleExpiresAt":1900003480000,"absoluteExpiresAt":1900021600000}}
```

Persist the confirmation and its original deadlines atomically before replying. An identical retry, including after hibernation, returns those deadlines without extending again. Clients ignore an older idle deadline after installing a newer status. Early confirmations fail with `INVALID_INPUT`; a different supported command reusing a confirmation ID fails with `ID_CONFLICT`. Expiry is checked before replay, so an expired guest cannot revive the session with a cached success. No Host or room revision changes for these private events.

## HTTP

Paths below follow `/api/v1`. Expand `{room}` to `/rooms/{roomId}` and `{picture}` to `{room}/matches/{matchId}/pictures/{slot}`. Including the match ID prevents a delayed upload or read from targeting a rematch. Use `Cache-Control: private, no-store` on private responses.

| Method and path | Request | Success and authorization |
| --- | --- | --- |
| POST `/rooms` | JSON `{displayName}` | 201 Seat. Reserve the creator's seat and make them Host. |
| POST `{room}/join` | JSON `{displayName}` | 201 Seat for a new Lobby member. During [empty Lobby recovery](../game/state-machine.md#empty-lobby), reject new seats with 409 `LOBBY_RECOVERING`. Return 200 Seat for an existing valid session without changing the name or allocating a seat. Only an authenticated socket reconnect ends recovery early. |
| GET `{room}` | No body | 200 RoomView for a member. Use the socket for gameplay state. |
| POST `{room}/leave` | JSON `{}` | 204. In Lobby revoke the session, clear the cookie and release the seat. If the Host leaves with others connected, [transfer immediately](../game/state-machine.md#voluntary-host-departure). During a match return 409. Closing a socket only disconnects. |
| PUT `{picture}` | `image/webp` bytes or JSON `{presetId}` | 200 Picture. Only the designated picker in `selection`. Replace the slot atomically. |
| GET `{picture}` | No body | 200 `image/webp` for an authorized upload. For presets use the static URL in Picture. |
| GET `{room}/socket` | WebSocket upgrade with cookie and subprotocol | 101 then `state.snapshot`. Reject an invalid origin, session or version before upgrading. |

**Seat** is `{roomId, playerId, hostPlayerId, expiresAt}`. **RoomView** is `{roomId, selfId, hostPlayerId, players, seekerSlots, hiderSlots, timers, phase, matchId, revision}`. Each player has `{playerId, displayName, connected}`. In Lobby `matchId` is null. Default to one slot per team. `timers` defaults to `{"hidingMs":90000,"searchMs":120000}` for new rooms and older views. Both values must be multiples of 30000 from 30000 through 180000. Publish confirmed settings to all seats and keep them through reconnects and rematches. Admit at most six seats and require the roster to match configured slots at start.

Example request to `POST /api/v1/rooms` and its 201 response

```json
{"displayName":"Nok"}
```

```json
{"roomId":"K7PD","playerId":"p1","hostPlayerId":"p1","expiresAt":1800043200000}
```

**Picture** is `{slot, kind, url, width, height}`. Kind is `upload` or `preset`. The picker awaits all four PUT responses before confirming selection. Retry the same PUT only while that slot still needs the same content. Serialize replacements per slot. Freeze the manifest on confirmation.

The preset path accepts JSON `{presetId}` with one of `meadow`, `harbor`, `shrine` or `maples`. Each resolves to a fixed `/presets/v2/<presetId>.png` URL and a 960 × 540 image. Existing Match checkpoints retain their pinned v1 SVG catalogue and dimensions. A repeated identical PUT during selection returns the accepted Picture without changing revision or extending idle time. Recheck session, Match scope, phase and picker authority after reading the complete body; a replacement completed after the selection deadline cannot overwrite an already accepted slot. Manually accepted presets may repeat in separate slots; automatic filling never repeats an already selected preset or a preset from the same fill.

Ticket 16 gates WebP PUTs with `UPLOADS_ENABLED` (default false); disabled uploads return 503 `UNAVAILABLE`. `GET /config` returns `{uploadsEnabled:boolean}`. Enabled PUTs allow one in-flight decode per room, cap streamed bytes at 1 MiB (413 `TOO_LARGE`) and still-image edges at 1600 pixels; malformed/animated/metadata-bearing containers reject 415 `UNSUPPORTED_MEDIA`. Concurrent work returns 429 `RATE_LIMITED`. Recheck session, current picker, Match and unlocked selection after full decode. Return `{slot:1,kind:"upload",url:"/api/v1/rooms/TESTROOM/matches/m1/pictures/1?v=version",width:32,height:24}` only after committing bytes and metadata together. No bytes enter socket frames or private checkpoints. View privacy remains recipient-specific.

The version query prevents a cached preview URL from silently reading replacement bytes; an old version returns 404. Authenticated picker reads are allowed during selection; assigned players can read from Hiding through Reveal, including background preload before readiness. Completion or abandonment denies reads and deletes scoped bytes. Responses are `image/webp`, `private, no-store`, `nosniff`. A delayed cleanup for an old Match cannot touch a rematch. The browser serializes preparation/uploads, revokes bitmap resources and discards the intent if selection changes. The staging decoder resource gate remains required before enabling this path.

For example, a PUT body `{"presetId":"meadow"}` for slot 1 returns:

```json
{"slot":1,"kind":"preset","url":"/presets/v2/meadow.png","width":960,"height":540}
```

Only the current picker receives selected Picture entries during selection. Other participants receive the filled slot numbers, then all four locked Pictures on Hiding entry. Static preset files are public; recipient filtering protects the current manifest and also establishes the boundary needed by later private uploads.

```json
{"slot":2,"kind":"upload","url":"/api/v1/rooms/K7PD/matches/m8/pictures/2","width":1600,"height":900}
```

The browser preserves aspect ratio, avoids upscaling and targets 500 KB. Validate actual WebP data, dimensions, byte count and preset IDs server-side. Serve the exact accepted encoding to everyone. Allow the picker to preview during selection and assigned players to fetch from Hiding through the last playable or Reveal frame. Delete temporary data after completion or abandonment. Reject stale match IDs even if the slot exists again.

## WebSocket protocol

Connect to `wss://<host>/api/v1/rooms/K7PD/socket`. Wait for the first snapshot before sending actions.

| Direction | Envelope |
| --- | --- |
| Client → room | `{type, id, matchId, data}`. Generate a unique action ID per player. Use null for Lobby commands. |
| Room → client | `{type, matchId, revision, serverAt, data, replyTo?}`. Echo the action ID as `replyTo` on direct responses. |

### Client actions

| Type | Data | Acceptance rule |
| --- | --- | --- |
| `lobby.configure` | `{seekerSlots, hiderSlots, timers?}` | Host in Lobby. Allow 1–2 Seekers and 1–4 Hiders. Optional `timers` replaces both durations. Omission preserves current values. |
| `match.start` | `{expectedRevision}` | Host in Lobby. Apply [start checks](../game/state-machine.md#start-checks), including exact seat count and every player connected. Reserve capacity, draw roles using room history and enter selection. |
| `match.rematch` | `{expectedRevision}` | Host after completion, scoped to the finished match. Repeat all start checks with the same seats connected, then draw roles for a fresh match ID. |
| `lobby.return` | `{}` | Host after completion. Return to Lobby to change the roster or configuration. |
| `pictures.appoint` | `{playerId}` | Host chooses a connected Seeker during the [15-second appointment window](../game/state-machine.md#picker-appointment). Reject new appointments after the window closes or a picker is assigned with `WRONG_PHASE`. |
| `pictures.clear` | `{slot}` | Picker in selection only. Remove the accepted slot, commit before publishing recipient views; empty slots are a no-op. Standard action-ID retries replay the prior reply and never clear a subsequent replacement. Stale Match IDs and non-pickers are rejected. Reconnect snapshots restore accepted slots; non-pickers receive only filled slot numbers until lock. |
| `pictures.confirm` | `{}` | Picker in selection with four valid slots. Start Hiding and assign distinct random spots once. |
| `pictures.ready` | `{}` | Assigned Seeker after decoding all four backgrounds in Hiding, loading or active Search. Repeats have no additional effect. |
| `hider.flip` | `{}` | Uncaught owner in Hiding or Search; reject pending transitions, edges and the 500 ms Search cooldown. See [flip and spin](#flip-and-spin-ticket-10). |
| `hider.update` | `{seq, poseRevision?, switchRevision?, move, dragTarget?, turn?, turnDegrees?, strokes}` | Uncaught owner in Hiding or Search. During a [pending Search transition](../game/state-machine.md#hider-controls-during-a-search-switch), send `move: [0,0]` without a drag target with paint samples. |
| `hider.switch` | `{slot}` | Uncaught Hider chooses a different picture. During Search reject without queuing while that Hider has a pending image switch or pose change. |
| `seeker.view` | `{slot}` | Ready Seeker in Search. Changes only that player's view for taps and cues. Default slot 1. |
| `seeker.guess` | `{slot, x, y, touch?}` | Ready Seeker. For touchscreen taps include `touch: {displayShortCssPx}`. Omit for exact-only guesses. |
| `state.sync` | `{}` | Any connected member. Return a fresh authorized snapshot even if the supplied match ID is stale. |
| `clock.ping` | `{}` | Any member. Measure round-trip time using the matching pong. The server also issues an opaque timing challenge. |
| `clock.observed` | `{probeId}` | Echo the current `clock.pong` challenge immediately on the same socket. This supplies no client timestamp and never refreshes idle expiry. |
| `session.stay` | `{}` | Explicit Stay Connected click on the current authenticated socket. Use current match ID or null in Lobby. Accept only during the idle warning while the idle deadline is earlier than the absolute deadline. Check expiry first. Deduplicate by action ID. Reply with updated `session.status` instead of an ack. |

### Server events

| Type | Data and audience |
| --- | --- |
| `state.snapshot` | Complete recipient-specific View on connect, sync, late entry or recovery. |
| `lobby.updated` | RoomView after a roster, connection, Host or configuration change in any phase. Apply [Host succession](../game/state-machine.md#lobby-host-disconnect) without clearing the current match view. |
| `match.presence` | `{readyIds, graceUntil}` for participants when connected readiness or the Seeker grace deadline changes. Clear grace with null. |
| `match.started` | View with new match ID and assignments. With two Seekers send null `pickerId` and the appointment deadline. With one, send the picker and selection deadline immediately. |
| `phase.changed` | Replacement View at a phase transition. On abandonment due to appointment or picker timeout, include `reason: "NO_CONNECTED_SEEKER"` alongside the Lobby View fields. Loading abandonment uses `reason: "NO_READY_SEEKER"`. |
| `pictures.updated` | `{pickerId, filledSlots, deadlineAt}` during selection. Broadcast the first appointment and [selection deadline](../game/state-machine.md#image-selection-timer) to everyone. On transfer preserve the deadline and accepted slots. No private image URLs. |
| `hider.updated` | `{playerId, seq, slot, x, y, z, strokes}` with confirmed position, draw order and only newly accepted stroke fragments. Apply position and z together. A confirmed move within the picture brings the mover to the front. Movement-only ticks use empty strokes and the last accepted sequence. |
| `hider.switching` | `{playerId, toSlot, completesAt}`. Source position stays active. |
| `hider.switched` | `{playerId, slot, x, y, z}`. Clear the pending switch and apply the destination position and frontmost z together. |
| `guess.result` | Direct reply `{outcome, caughtId, cooldownUntil}`. Outcome is `find` or `miss`. Inapplicable fields are null. |
| `hider.caught` | `{playerId, slot, x, y}` for active viewers. Outline briefly, remove from play and cancel any switch. |
| `sound.cue` | `{slot, sources}` for each ready Seeker. Sample unfound Hiders' horizontal positions [after due switches and before same-time view changes](../game/state-machine.md#switches-and-sound-cues). |
| `match.ended` | Replacement View containing the committed winner and either Reveal or the completed phase. Emit once per match. |
| `action.ack` | Direct `{seq?}` for accepted commands without another direct reply. Include seq for Hider batches. |
| `clock.pong` | Direct `{probeId?}`. Read `serverAt` from the envelope and echo a present probe with `clock.observed`. The field is optional for older fixtures. |
| `session.status` | Private `{idleExpiresAt, absoluteExpiresAt}` in server milliseconds. Use `replyTo` for a direct response. No room revision change. Ignore older statuses from superseded sockets or retries. |
| `error` | Direct Error object. Rejected actions have no gameplay effect. |

**View** contains `{room, assignments, pickerId, pictures, filledSlots, deadlineAt, searchStartedAt, uvMapVersion, graceUntil, readyIds, caughtIds, hiders, self, winner}`. Room is RoomView. Assignments are `{playerId, role}` pairs using `hider` or `seeker`. Pictures are Picture entries. `filledSlots` is the sorted list of accepted slot numbers, including when Picture URLs are withheld; it is an additive v1 field, defaulting to `[]` when reading earlier fixtures. Winner is `hiders`, `seekers` or null. Use null for unavailable scalar values and empty arrays for unavailable collections. The deadline belongs to the current phase. During settlement the original Search deadline is `searchStartedAt + room.timers.searchMs` (120000 ms of Search by default).

During the local selection flow, recipient snapshots may accompany `lobby.updated` or `pictures.updated` so picker transfers and reconnects replace preview permissions atomically. A `match.started` or `phase.changed` View replaces the Match view, even when it shares a revision with `lobby.updated`. A roster update alone never clears the current Match view. Mutating socket commands persist their direct ack or rejection with the canonical request; identical retries replay it, changed payloads under the same scoped ID fail with `ID_CONFLICT` and never refresh activity.

Use `guess.result`, `clock.pong`, `state.snapshot` and `session.status` as direct successes for guesses, pings, sync requests and Stay Connected respectively. All other accepted actions receive `action.ack` in addition to any broadcast. On disconnect or replacement by a new socket generation remove the Seeker from `readyIds` before its first snapshot. A returning Seeker confirms readiness again after checking the four decoded pictures.

Each visible Hider has `{playerId, slot, x, y, z, pose, facing, spinAngle, strokes, pendingSwitch, poseRevision, pendingPose, switchRevision?, flipUntil?}`. Higher z draws in front. A pending switch is null or `{toSlot, completesAt}`. Self contains `{nextSeq, viewedSlot, cooldownUntil}` with nulls for irrelevant fields. Match snapshots include `uvMapVersion` and confirmed stroke history including any open stroke. Use the matching asset set for replay.

| Phase | State available to Seekers | Timing and exit |
| --- | --- | --- |
| `lobby`, `selection` | Roster, then assignments and picker. | In selection with null `pickerId`, `deadlineAt` is selection entry + 15000 ms. Auto-appoint a connected Seeker at expiry. Once appointed, use first appointment time + 120000 ms. Confirm early or [auto-fill and lock](../game/state-machine.md#automatic-picture-selection) at timeout. |
| `appointment_wait` | No picker or pictures. Reject appointment and edits. | [Wait for a Seeker](../game/state-machine.md#waiting-for-an-appointment) until the original appointment deadline + 30000 ms. Send `phase.changed` on entry and exit. On a timely return include the assigned picker and new 120-second deadline in the selection View. Otherwise abandon to Lobby. |
| `selection_wait` | [Pictures locked](../game/state-machine.md#waiting-for-a-seeker). No Hider data or editing. | Send `phase.changed` with `deadlineAt` set to the existing picker grace deadline. Either Seeker reconnecting before expiry starts Hiding. Otherwise return to Lobby with `NO_CONNECTED_SEEKER`. |
| `hiding` | Backgrounds behind a waiting screen. No Hider scene or deltas. | Full `hidingMs` even if everyone is ready early. |
| `loading` | Same restriction. Freeze Hider input. | Start when all ready or after 10 seconds with at least one ready. Otherwise abandon without a result. |
| `search` | Ready Seekers receive all remaining Hiders, caught IDs and future cues. Late entrants receive a snapshot with the original deadline. | Up to `searchMs` from actual start. Cues at 50% and 75% elapsed. |
| `settling` | Frozen scene for eligible Seekers. | Up to 150 ms for pending guesses only. |
| `reveal` | Frozen survivors only. | 10 seconds after a Hider win. Then send `phase.changed` to complete. |
| `complete` | Winner and final caught IDs. No further guesses. | Allow rematch or return to Lobby while occupied. [Close immediately](../game/state-machine.md#closing-a-completed-room) when empty, including on entry. |

Apply visibility to snapshots **and** outgoing events. Hiders receive the scene during Hiding, loading and Search. Unready Seekers never receive live Hider events. A late arrival after play ends receives the current result or Reveal. Never serialize the private SQLite checkpoint as a client View.

### Timed finish and rematch examples (ticket 05)

For Search ending at D, enter `settling` at D with `deadlineAt = D + 150`. Eligible Seekers keep the frozen scene; unready Seekers still receive no Hiders. Ticket 06 keeps every receipt through D + 150 eligible before closing: with millisecond server timestamps, the closing alarm runs at D + 151. If survivors remain, commit their Hider result, role-history increments and Reveal checkpoint in one SQLite transaction before sending `match.ended`. The logical outcome time remains D + 150 and Reveal ends at D + 10150. Reveal releases frozen survivors to every member, including unready Seekers. Reveal expiry sends only `phase.changed` to `complete` with the same winner, empty Hiders and no picture manifest or deadline. Late alarms use the original scheduled times. A last find instead commits immediate Seeker victory and skips Reveal.

```json
{"type":"match.rematch","id":"again-1","matchId":"finished-match","data":{"expectedRevision":42}}
{"type":"lobby.return","id":"return-1","matchId":"finished-match","data":{}}
```

Both commands require the connected Host in `complete`. Rematch repeats start checks, draws from the updated history, clears old pictures/readiness/placements and publishes `match.started` with a fresh match ID and unchanged player IDs. Return publishes `phase.changed` with a Lobby View and null match ID. Success also replies with `action.ack`; identical retries replay the persisted ack without creating another match, incrementing history or refreshing idle expiry. A rematch retry is valid only while its resulting match remains current; a return retry only while its resulting Lobby remains current. Reusing the ID with a changed payload returns `ID_CONFLICT`. Fresh old-match commands return `STALE_MATCH`. Wrong Host, phase, revision and roster return `FORBIDDEN`, `WRONG_PHASE`, `STALE_REVISION` and `ROSTER_NOT_READY` respectively. Reconnect receives the current authorized `state.snapshot`, including the retained winner or original Reveal deadline, without another `match.ended`.

## Gameplay examples

### Pose changes (ticket 09)

`hider.pose` submits `{"pose":"crouching","expectedPoseRevision":0}` with the current match ID and an action ID. Only a connected, uncaught Hider can change their own Pose during Hiding or Search. The five Pose IDs are unchanged. Reject an unchanged/unknown Pose with `INVALID_INPUT`, an outline crossing the picture edge with `OUT_OF_BOUNDS`, a second pending transition with `TRANSITION_PENDING`, and a mismatched revision with `STALE_POSE`. Preserve the accepted transition's deadline on rejection. Normal `FORBIDDEN`, `WRONG_PHASE`, `STALE_MATCH`, stale-generation and action-ID retry rules apply.

Hiding applies the change immediately. Search records `pendingPose: {toPose, completesAt}` for exactly 2000 ms, holds the source Pose and Hip Anchor, and stops movement. Painting remains available on the source Pose; valid movement in mixed updates is discarded rather than queued. Starting the delay preserves z. Completing it strictly before Search expiry changes Pose, increments `poseRevision`, ends an open stroke with an empty confirmed ending and brings the Hider to the front. Require fresh movement and a new paint gesture. A catch cancels the pending change. At Search expiry, cancel changes whose completion is at or after expiry, preserving the source Pose. Disconnect does not extend or cancel an unfound Hider's accepted transition.

Success replies with `action.ack` and authorized replacement Views. Each visible Hider adds `poseRevision` (initially 0) and nullable `pendingPose`. Legacy snapshots/checkpoints may omit these fields, meaning revision 0 and no pending change. These fields follow the same recipient permissions as Pose and paint; Seekers receive no pending Hider data during Hiding/loading or before readiness.

Every new client `hider.update` includes the confirmed `poseRevision`. Omission means 0 for legacy input. An expected-sequence batch whose revision differs from the Hider's current revision returns `STALE_POSE` without consuming sequence or applying paint/movement. Lower sequences still acknowledge without reapplying. The server continues to supply `drawingPose` on confirmed fragments; clients never submit it. Sync discards old intentions and restores `self.nextSeq`, Pose, revision, pending transition and the original completion time. Rebuild paint with each fragment's recorded drawing Pose and the pinned UV map.

Example: at server time 100000, a Search request `{"type":"hider.pose","id":"pose-1","matchId":"m8","data":{"pose":"crouching","expectedPoseRevision":0}}` receives an ack and a View containing `{"pose":"standing","poseRevision":0,"pendingPose":{"toPose":"crouching","completesAt":102000}}`. Reconnect at 101500 returns the same completion time; painting uses revision 0 and standing. At 102000 the View contains `{"pose":"crouching","poseRevision":1,"pendingPose":null}`. A revision-0 paint batch arriving then receives `STALE_POSE`; sync, discard the old gesture and start fresh with revision 1. An identical retry of `pose-1` returns its cached success and never restarts the transition.

### Movement and painting payloads

Send eraser marks as ordinary strokes with `color: "#FFFFFF"`, `opacity: 1` and the selected eraser diameter in `size`. Reuse the same validation, clipping and replay rules. No erase command or history deletion is needed.

**Input and confirmed strokes.** The example below shows client input. At stroke start the server records the confirmed pose as `drawingPose`. Include it with the original ordered points, ID and settings in confirmed fragments and snapshots. End open strokes at pose changes. The client [maps dabs to paint](../game/game-mechanics.md#paint-rendering) using the recorded drawing pose and the match’s UV map version. Clients submit neither texture coordinates nor texture images.

Pointer-down alone does not require a stroke message. When the first contact occurs between samples, include the segment’s starting point even if it lies outside the silhouette. Apply the padded bounds below. Omit gestures with no brush contact. Continue sending any independent movement updates.

Normalize paint points to the [padded body rectangle](../game/game-mechanics.md#brush-strokes) in the drawing pose. For prototype v1, use the full 256 × 256 body frame padded by 43 body units on every side (standing width 86): a normalized point `(u,v)` denotes `(342u − 43,342v − 43)` body units. Include half the standing width as padding on each side. Accept points in gaps and outside the silhouette. Denormalize before measuring dab spacing. If a path leaves the rectangle, close the stroke at the exit and use a fresh stroke ID at reentry with the same brush settings. Never join the two paths on replay.

Send only original stroke points. Preserve their order and count across fragments. Renderers [interpolate brush dabs](../game/game-mechanics.md#brush-strokes) from the previous point of the same stroke, including across fragments. Each dab applies opacity once. A retried sequence or an empty ending contributes no additional paint.

For touch follow, send `move: [0,0]` with `dragTarget: [x,y]`, the desired normalized hip position after offset and boundary adjustment. Reject a nonzero direction combined with a target. The server validates coordinates, clamps the target to the legal hip region and limits each step to the remaining distance and phase speed budget. A target never sets position directly. Each accepted input replaces the previous movement command. On release or cancellation send zero movement without a target. During a transition discard both forms of movement while processing valid paint.

Batch at most once every 50 ms while active. Move is a direction vector of length at most one in picture-pixel axes. Use `[0,0]` to stop. The server integrates movement using its own clock and the [phase speed limit](../game/game-mechanics.md#movement) of three standing heights per second in Hiding and one in Search. Number batches from 1 per Hider per match. Require the next sequence, acknowledge duplicates without reapplying and request sync on a gap.

**Tickets 07–08 implemented transport.** Send `{"type":"hider.update","id":"move-1","matchId":"m8","data":{"seq":1,"move":[1,0],"strokes":[]}}`. Paint fragments below are accepted in the same stream. Each batch contains at most 16 fragments, each with at most 64 original points. Reject malformed fragments, reused stroke IDs and continuations with changed settings or no matching open stroke with `INVALID_INPUT`, without consuming sequence or applying any paint from that batch. Bind `drawingPose` on the server; reject it in client input. A fresh stroke ID can supersede an interrupted open stroke after reconnect. Success returns `action.ack` and authorized replacement Views with confirmed position/z and private `self.nextSeq`. Movement ticks also use replacement Views; `hider.updated` remains a proposed incremental transport. A lower sequence is acknowledged without reapplying. A gap returns `{"code":"SEQ_GAP","message":"Refresh the movement stream.","expectedSeq":2}` in `error.data`; sync, discard old intentions and send a fresh zero at the restored sequence. Reconnect restores sequence but stops the old command. The server's 20/s budget allows two receipts together for jitter; excess returns `RATE_LIMITED` without consuming sequence. Clients remain limited to one batch per 50 ms. Loading and Search expiry clear input. Private bounded history records contacts, stops and reversals for moving-target guesses under the existing scene cap; recipient Views never include that history. Ticket 09 adds discrete Pose history and transition deadlines. Spin and picture-transit history remain later tickets.

```json
{
  "type":"hider.update","id":"a17","matchId":"m8",
  "data":{"seq":17,"move":[1,0],"strokes":[
    {"strokeId":"s9","begin":true,"end":true,"color":"#547A39","opacity":0.5,"size":0.03,"points":[[0.42,0.31],[0.46,0.34]]}
  ]}
}
```

If the example above arrives during a pending Search switch and 17 is the expected sequence, validate the update normally. Ignore `[1,0]`, append stroke `s9` once and send `action.ack`. The confirmed position stays fixed and `self.nextSeq` becomes 18. Discard the movement permanently. Only fresh movement input after arrival can move the Hider.

Require each of `size` and `opacity` to equal `p / 100` for an integer p from 1 through 100. For example, 1% sends 0.01, 10% sends 0.10 and 100% sends 1. Reject zero and fractional percentage steps for either field. Size represents brush diameter relative to the unrotated standing silhouette’s width, excluding padding.

Keep the same Hider-scoped ID, RGB color, opacity and size across fragments. Append points in order. A single point with both flags draws a dot. Permit an empty final fragment to close an existing stroke. Sample adaptively up to 60 points/s, preserving turns and endpoints. Flush final marks and the stop at the next interval, then stay silent. Reconcile predicted marks by sequence so an echoed stroke draws once.

During Search a switch takes two seconds. Stay clickable in the source until completion, then use the same relative location or nearest open spot. A valid rewind can still catch the Hider in the source. At [Search expiry](../game/state-machine.md#search-expiry-and-pending-switches), clear any remaining `pendingSwitch` without sending `hider.switched`, including for completion exactly at zero. During Hiding both image switches and pose changes are immediate.

Pose requests follow the same exclusion rule as image switches. A confirmed change of position, spin angle, facing or pose carries the new frontmost z in the same revision. Starting a transition leaves z unchanged. The pose request and pending transition message formats remain open.

### Seeker guess and confirmation

```json
{"type":"seeker.guess","id":"g42","matchId":"m8","data":{"slot":2,"x":0.41,"y":0.63}}
```

```json
{"type":"guess.result","matchId":"m8","revision":82,"serverAt":1800000000050,"replyTo":"g42","data":{"outcome":"find","caughtId":"p2","cooldownUntil":null}}
```

Test [silhouette masks](../game/game-mechanics.md#hit-detection) front to back using server-observed timing and historical picture membership, hip position, pose, facing, spin angle and draw order. Cap rewind at 150 ms from receipt.

For a touch guess, `displayShortCssPx` is the shorter side of the displayed picture in CSS pixels, excluding margins. Require a finite positive number. Treat it as an untrusted hint. Only after all direct tests miss may the server apply `min(4 × pictureShortSidePx / displayShortCssPx, 0.10 × standingHeightPx)` in picture pixels. Derive both picture dimensions and standing height on the server. Use the same cap for every pose and rotation.

A miss starts a 1000 ms cooldown for that Seeker only. Commit a find before confirmation. On the last find commit the result and role history together, then publish the result once.

At Search deadline D, freeze the scene. Accept only eligible pending guesses received by D + 150 ms with estimated tap time strictly before D. Estimate displayed scene time separately. Never add another 150 ms of rewind. A tap estimated at D fails even when received within the window.

**Ticket 06 timing and stationary scenes.** `clock.pong` includes a fresh opaque `probeId`; respond with `{"type":"clock.observed","id":"echo-1","matchId":"m8","data":{"probeId":"server-probe"}}`. The Worker measures elapsed server time from issuance to the matching echo, consumes the probe once, and retains the last eight valid round trips (0–10000 ms) on that socket generation. A missing, old or duplicate probe supplies no sample. Use half the minimum retained round trip to estimate tap time: `tapAt = receiptAt - halfRttMs`. Without a sample use zero delay. Use `sceneAt = receiptAt - min(150, halfRttMs)` independently; no client timestamp or extra rewind is accepted. Replacement connections start without timing samples. This is a bounded network estimate, not proof of when a human tapped; delaying echoes can distort it, while the receipt cutoff and scene cap remain fixed.

At D + 150 with an observed 302 ms round trip, tap time is D − 1 and the capped scene time is D, so an otherwise valid final hit can count. At D + 151 it cannot. A tap estimate of D fails even inside the receipt window. No state-changing guess is pre-advanced by RoomObject: submit the receipt and server estimates together to Lobby/Match. Session expiry retains its scheduled priority. An accepted find, its reply, catches and any final result/history share the SQLite transaction before publication. Identical retries return the saved `guess.result`; changed payloads return `ID_CONFLICT`, with no repeated catch, cooldown or idle extension. Unknown fields such as `tapAt` in a guess are `INVALID_INPUT`.

Ticket 06 retains the immutable Search placements privately and filters caught players from each recipient's scene. Ready Seekers have an authoritative viewed slot (initially 1) and must guess there; other slots are `INVALID_INPUT`. Reconnect preserves the viewed slot and personal cooldown but clears readiness and timing observations. During Search/settling unready Seekers receive neither Hiders, caught IDs nor `hider.caught`; Reveal/completion use their own permissions. Reject wrong role/readiness, wrong phase, active cooldown and failed timing with `FORBIDDEN`, `WRONG_PHASE`, `COOLDOWN` and `TOO_LATE`; these rejections impose no new cooldown. Movement, interpolation samples, Pose/flip/spin and picture-transit history are added with their owning tickets; ticket 06 never invents moving history.

If an action cannot be committed, publish no decision and close the affected socket with 1011. Reconnect restores committed state; never replay the browser's old guess automatically.

For cues, map each source into screen space. Pan from screen center on touch or the current cursor on desktop. Ignore past cues on reconnect.

## Ordering, retries and reconnects

1. Serialize actions and deadlines in the room. Apply [deadline priority](../game/state-machine.md#deadline-priority) before evaluating same-time input, preserving the inclusive final guess cutoff. Guard gameplay timers by match, phase and deadline. Guard Host grace by room, current Host, disconnection and deadline across phases. Increment revision for state changes. Several events can share a revision. Apply them in socket order, including distinct events at the same revision. Private events can create gaps.
2. A replacement View at revision N supersedes earlier state. Queue subsequent deltas until the View is installed, then apply only revisions above N. Process direct replies independently. On a new connection or recovery, discard the old revision baseline even if the restored revision is lower.
3. Deduplicate by player, match and action ID. Reuse the previous direct response for an identical retry and reject changed payloads under the same ID. Keep recent replies in memory and persist accepted sequence numbers with checkpoints. Never automatically replay guesses or old input after reconnect. After an uncertain start, inspect current state before retrying.
4. Replace the old socket when the same guest reconnects. Ignore stale input and old close callbacks. Retry transient failures with jittered exponential backoff from 500 ms to 10 seconds. Stop on revocation, expiry or replacement. Rebuild paint and resume from `self.nextSeq` using fresh input.
5. On Hider disconnect stop movement, retain paint and allow an accepted switch to finish. On loss of the last connected ready Seeker during Search set grace expiry to the earlier of D and now + 30 seconds. Cancel on a ready return before expiry. Earlier expiry awards Hiders victory. A tie uses normal settlement.
6. Restore the latest committed checkpoint, resolve elapsed deadlines and send fresh Views. Normal five-second saves can lose recent movement or paint. Never reconstruct missing hit history or replay cues. Commit phase changes, catches and results before announcing them.

Ticket 14 retains immediate per-action saves in addition to the five-second safety save. On restart, stop stored input and begin a fresh hit-history window at recovery time. A guess with an estimated scene before that boundary receives `TOO_LATE`, without a miss cooldown, even if its receipt is within the usual 150 ms allowance. Fresh input resumes at the committed `self.nextSeq`. No private history boundary or checkpoint is sent. A failed mandatory save publishes no snapshot, catch or result; return the existing generic 503 for HTTP or close the affected socket with 1011, then retry storage on an alarm after one second. Reconnect obtains committed state and does not replay old input. Startup recovery must commit successfully before accepting gameplay.

## Errors and limits

Ticket 15 closes an unoccupied completed room immediately, including during Host grace, and invalidates its guest sessions. For Hider victory, closure waits until the original ten-second Reveal ends. A return before that deadline preserves the result while occupied. New and returning joins to a closed room receive HTTP 404 with `ROOM_NOT_FOUND`, including while reservation release is retrying. No closure phase or new event is introduced. An Empty Lobby instead retains its five-minute seat recovery window. Cleanup retains the committed outcome privately until idempotent reservation release succeeds, then removes it and leaves a closed-room tombstone.

HTTP failures return `{error: Error}`. Socket failures use `error` with the same Error object in data. Error is `{code, message, retryAfterMs?, expectedSeq?}`. Branch on code. For example, an early second guess returns

```json
{"type":"error","matchId":"m8","revision":85,"serverAt":1800000001200,"replyTo":"g44","data":{"code":"COOLDOWN","message":"Wait before guessing again.","retryAfterMs":600}}
```

| HTTP equivalent | Codes | Client behavior |
| --- | --- | --- |
| 400 | `INVALID_INPUT`, `UNKNOWN_ACTION` | Correct the payload. |
| 401 / 403 | `SESSION_EXPIRED`, `FORBIDDEN`, `ORIGIN_DENIED` | Stop retries. Check membership and permission. |
| 409 | `ROSTER_NOT_READY` | Check seat count and connection status. Wait for reconnects or adjust the roster in Lobby. |
| 409 | `LOBBY_RECOVERING` | Wait for an existing player to reconnect before trying to join again. |
| 404 | `ROOM_NOT_FOUND`, `PICTURE_NOT_FOUND` | Discard stale references. |
| 409 | `ROOM_FULL`, `WRONG_PHASE`, `STALE_MATCH`, `STALE_REVISION`, `SEQ_GAP`, `ID_CONFLICT`, `COOLDOWN`, `TOO_LATE` | Refresh state on conflicts. Respect cooldown. Never resend an expired guess. |
| 413 / 415 | `TOO_LARGE`, `UNSUPPORTED_MEDIA` | Resize or re-encode the upload, or reduce the batch. |
| 429 / 503 | `RATE_LIMITED`, `CAPACITY_LIMIT`, `UNAVAILABLE` | Respect retry delay. Preserve existing sessions when admission closes. |

Use socket close codes 4001 for expired or revoked sessions, 4009 for a replaced connection and 1009 for oversized messages. Use 1012 for a restart when graceful closure is possible.

| Limit | First playtest policy |
| --- | --- |
| Movement and paint | Enforce 20 combined updates/s per Hider. Guesses bypass batching. |
| Upload | Long edge ≤1600 pixels. Proposed hard cap 1 MiB per image, separate from the 500 KB compression target. |
| Abuse controls | Proposed starting limits of 5 room creations/minute per IP, 60 client messages/s per seat and 16 KiB per client message. Exempt outbound snapshots from the client limit. Measure shared-network impact and replay sizes. |
| Admission | Count seats once across rooms. Reserve projected cost before starts and rematches. Restrict at 80% and block starts at 90% per the [quota policy](system-design.md#balanced-quota-protection). |

## Contract tests before implementation sign-off

- Join twice with the same cookie at capacity. Expect one seat. Replace the socket and send an action on the old connection. Expect no effect.
- Try another room's cookie, a previous match's picture URL and a Hider upload. Verify denial. Inspect all Seeker frames before readiness for leaked paint or positions.
- Try start and rematch at the current revision with six seats, two Seeker slots, four Hider slots and one disconnected player. Expect `ROSTER_NOT_READY`. Repeat with a disconnect processed during reservation. Verify no role draw, new match or retained match reservation. Reconnect and retry at the latest revision with a fresh action ID.
- In a populated Lobby, reconnect at 29 seconds and verify the [seat](../game/state-machine.md#lobby-seat-grace-period) survives its old deadline. Then disconnect the Host for 30 seconds. Expect one roster update at expiry with the old seat removed, the earliest connected player promoted and slot counts unchanged. Repeat with everyone offline and verify no seat is released at 30 seconds.
- Disconnect the picker with three slots filled and a fourth upload pending. Reconnect at 29 seconds and verify no transfer. Repeat without reconnecting and keep the other Seeker connected. At 30 seconds verify the other Seeker can preview the three slots. Reject the former picker's late upload with `FORBIDDEN` before it changes a slot. Let the new picker fill the fourth slot and confirm.
- Disconnect the sole Seeker, then repeat with two Seekers and disconnect the second 25 seconds after the picker. At 30 seconds expect one Lobby transition with `NO_CONNECTED_SEEKER`, null match ID, unchanged history and no victory event. Reconnect and send the old confirmation. Expect `STALE_MATCH`.
- Disconnect the picker 80 seconds after appointment. Verify transfer at 110 seconds leaves 10 seconds on every player's countdown, including a fresh snapshot. Confirm at 115 seconds and verify a full 90 seconds of Hiding.
- Let selection expire with a connected Seeker and 0–4 accepted slots. Verify exactly the missing slots receive distinct unused presets and one Hiding transition occurs. Finish a pending replacement after the transition and expect 409 `WRONG_PHASE`. Restart and verify identical pictures and starting spots before any movement.
- Disconnect the sole picker at 110 seconds. Verify lock at 120 and a snapshot after restart still showing expiry at 140. Reject a late upload with `WRONG_PHASE`. A return at 135 starts Hiding until 225. Repeat without a return and verify abandonment at 140. Disconnect at 90 to test coincident deadlines and a single Lobby transition at 120.
- Start with two Seekers and disconnect a Hider who hosts at 5 seconds. Verify automatic appointment at 15 seconds, a selection deadline at 135 seconds, and no reset when Host ownership changes at 35 seconds. Retry with a manual appointment at 8 seconds. Expect one appointment and a deadline at 128 seconds.
- At appointment timeout, use a controlled random source to exercise both halves of the equal draw. Verify each Seeker can win, including when one is Host. Restart after commitment, repeat the timer and send a late Host appointment. Expect the same picker and deadline, no second draw and `WRONG_PHASE` for the late request. With only one connected Seeker, verify automatic appointment without a draw.
- Disconnect both Seekers before appointment. Verify `appointment_wait` at 15 seconds and the original 45-second expiry after restart. Return both at 44 seconds and verify the first processed Seeker gets the only appointment with a deadline at 164 seconds. Repeat with first return at 45 seconds and verify one abandonment, no draw and no result.
- Send the only Seeker's readiness at 9999, 10000 and 10001 ms into loading in separate runs. Expect Search only in the first run. With another Seeker already ready, readiness at 10000 ms joins Search after it starts. Repeat with delayed timer callbacks and verify identical results.
- Schedule a Forest-to-Beach switch for D − 1 ms, D and D + 1 ms in separate runs. Expect Beach, Forest and Forest respectively in settlement and Reveal for a survivor. Reverse callback order and repeat offline. For the tie, verify a valid last find in Forest skips Reveal.
- At both 60 and 90 seconds, put one ready Seeker in Forest and one in Beach. Finish a Forest-to-Beach switch 1 ms before, exactly at and 1 ms after the cue in separate runs. Expect that Hider in Beach, Beach and Forest respectively, exactly once at the resolved position. Repeat with the Hider offline and with a Seeker changing views at cue time.
- Test pending guesses received exactly at D + 150 ms and at D + 151 ms. Only the first passes the receipt cutoff. Reject a tap estimated at D in both cases.
- Begin a Search switch while moving. Verify movement stops immediately. Paint halfway through with zero movement, then verify the source position stays fixed, the destination retains the paint and fresh movement works at arrival. Repeat with a reconnect during the delay and verify the original arrival time.
- During a switch send the mixed update at sequence 17, then retry it before and after arrival. Verify one stroke, `nextSeq` 18, no movement from the update and no queued movement after arrival. Send a fresh movement update at 18 and verify normal motion.
- Duplicate a paint batch, skip a sequence and reconnect mid-stroke. Verify one copy of each accepted point and the expected next sequence.
- Send simultaneous guesses at overlapping Hiders. Confirm serialized outcomes, personal cooldowns and a single final result. Test receipt 50 ms and 151 ms after D.
- Restart after a committed catch and after victory. Verify no restored target, repeated history increment, stale cue or rematch picture deletion.

- Have the Host leave while two others are connected. Verify immediate promotion in join order, then deliver the old socket close and verify ownership remains unchanged after 30 seconds.
- Disconnect everyone in the [Lobby](../game/state-machine.md#empty-lobby). Reconnect one seated player after 299 seconds and verify Host assignment, preserved history and no cleanup at 300 seconds. Reconnect a second player at 310 seconds. All remaining offline seats expire at 329 seconds. Repeat without reconnecting. At 300 seconds expect room closure, reservation release and `404 ROOM_NOT_FOUND` on a fresh join.
- Disconnect everyone, then reconnect only a non-Host at 20 seconds. Verify Host transfer at 30 seconds. Reconnect the former Host at 40 seconds and verify their seat survives the 50-second deadline without reclaiming ownership.

- With spare seats during recovery, try a new join using an existing display name. Expect 409 `LOBBY_RECOVERING` and no reservation. Look up an existing seat with its cookie and verify the restriction persists. Connect that seat's socket and retry the new join. Expect 201 if capacity allows.

- Disconnect a Hider who hosts with 10 seconds left in Hiding and all Seekers ready. Expect Search on schedule and one Host transfer 20 seconds into Search. Verify the former Host remains a target and the Search deadline is unchanged. Repeat with a reconnect at 29 seconds after disconnection and expect no transfer.

- Disconnect everyone with 20 seconds of Hiding left. With no returns, verify abandonment after 30 seconds and empty Lobby expiry 300 seconds later. Repeat during Search with 60 seconds left. Verify one Hider win after 30 seconds, a full Reveal and immediate closure at 40 seconds. A join at 41 seconds returns 404 `ROOM_NOT_FOUND`.
- Reconnect during Reveal and stay through completion. Verify the result remains available until the last socket disconnects, then verify immediate closure even with Host grace pending. Repeat after a direct Seeker win and verify no duplicate result or reservation release.

**Playtest validation** includes checking whether the proposed abuse limits fit measured mobile traffic.

## Local ticket 04 contract

The local implementation now accepts `pictures.ready` with a non-null current Match ID. Only connected assigned Seekers may send it, after all four locked backgrounds decode at their accepted dimensions. It replies with `action.ack`; a new readiness changes the recipient snapshots, and readiness completing loading also emits `phase.changed`. Presence currently travels in full recipient snapshots; the proposed `match.presence` delta is deferred. Readiness, including its first acceptance, never refreshes idle expiry. Repeated readiness changes neither revision nor deadline. The normal scoped action-ID retry rules apply; after reconnect use a fresh ID.

Before Hiding, readiness fails with `WRONG_PHASE`; a Hider receives `FORBIDDEN` in a readiness phase. A stale Match ID receives `STALE_MATCH`. Resolve due phase deadlines before readiness: the first ready Seeker at loading expiry cannot save an abandoned match. If another Seeker was already ready, start Search at the original loading deadline and admit the late entrant without extending it. Readiness at or after Search expiry is rejected; ticket 05 implements that phase's finish.

Local View phases add `loading` and `search`. `uvMapVersion` is `"v1"` for a Match and null in Lobby; parsers default omitted legacy values to null. Local Pose IDs are `standing`, `crouching`, `lying`, `arms-raised` and `sitting`. Facing is `left` or `right`. Spawn spin is zero, `strokes` starts empty (white), and `pendingSwitch` is null. Ticket 08 extends strokes to confirmed fragments, each including `drawingPose`. The pinned prototype masks are shared geometry; Ticket 08 implements paint replay with those pinned prototype UV maps.

An example direct readiness exchange (synthetic IDs):

```json
{"type":"pictures.ready","id":"ready-1","matchId":"fixture-match","data":{}}
{"type":"action.ack","matchId":"fixture-match","revision":12,"serverAt":1000,"replyTo":"ready-1","data":{}}
```

At Hiding confirmation time H, every Hider's View includes placed bodies; every Seeker's View has `hiders: []`, even after readiness. `deadlineAt = H + 90000`. With an unready Seeker at that deadline, loading uses `deadlineAt = H + 100000` and still withholds every body from Seekers. Search sets `searchStartedAt` to its actual start S and `deadlineAt = S + 120000`; only ready Seekers receive bodies. On replacement, the first snapshot keeps S and that deadline but removes the returning Seeker from `readyIds` and has `hiders: []`. Fresh readiness returns the current scene on the original clock. No private checkpoint, placement candidates or random draws appear on the wire.

## Flip and spin (ticket 10)

Use the action envelope with current matchId, unique id and strict empty data for hider.flip. Success toggles Facing at receipt time and publishes the authorized replacement View plus action.ack. Identical action retries replay the cached reply; changed payloads reject with ID_CONFLICT. Reject stale matches/generations, non-Hiders or caught/disconnected actors, non-play phases, pending Pose/switch transitions, a Search cooldown and mirrored outlines outside the picture (STALE_MATCH, FORBIDDEN, WRONG_PHASE, TRANSITION_PENDING, COOLDOWN, OUT_OF_BOUNDS). Rejections preserve Facing and cooldown.

Visible Hiders add optional flipUntil (server timestamp or null; omitted means null). Hiding flips have no cooldown; Search accepts at flipUntil and sets it to receipt time + 500 ms. Accept at 94000, reject at 94499, accept at 94500. Only recipients already permitted to receive that Hider receive these fields.

hider.update.data adds optional finite signed turn in degrees/second (-360 through 360; omitted means 0). It shares the movement/paint sequence, 50 ms batching, duplicate acknowledgment and gap recovery. Match advances the previous input before accepting new input, clamps speed to 360 degrees/s in Hiding or 90 in Search, and stops at the first picture-edge contact along the swept outline. Positive is clockwise. Keyboard and dial send the same input; release sends zero and discards unsent dial motion. A pending transition discards movement and turn but permits source-Pose paint. Completion, phase freeze, capture and disconnect stop turning and require fresh input.

Example: {seq:2, poseRevision:0, move:[0,0], turn:90, strokes:[]} accepted at 94000 rotates a 358-degree Hider to 2.5 degrees at 94050. A new batch with turn:0 stops it. Published Views contain confirmed spinAngle, facing, z and flipUntil; reconnect uses the same fields with ordered original paint and pinned UV map. Reconnect discards old local input and restores the confirmed angle and original cooldown, e.g. 2.5 degrees / left / 94500 at 94100. Private checkpoints include turn input and historical signed rotation and never go to browsers.

Dial batches may also include turnDegrees (0 through 180), an unsigned cap on the remaining requested turn in the direction of turn. The server consumes this budget at the phase speed, preventing a slow two-degree gesture from becoming an unlimited turn. Release/cancellation discards the local remainder and sends turn:0. Both fields share the same sequence and never authorize an angle teleport.

Example flip exchange (illustrative public IDs):

```json
{"type":"hider.flip","id":"flip-1","matchId":"match-10","data":{}}
{"type":"action.ack","replyTo":"flip-1","matchId":"match-10","revision":42,"serverAt":94000,"data":{}}
{"type":"error","replyTo":"flip-2","matchId":"match-10","revision":42,"serverAt":94499,"data":{"code":"COOLDOWN","message":"COOLDOWN"}}
```

The associated authorized replacement View contains the new Facing and flipUntil: 94500. A reconnect at 94100 carries that same deadline and the confirmed spinAngle. Old socket generations cannot flip or restart rotation. A duplicate flip-1 replays its original acknowledgment without mirroring the Hider again. The rejected flip-2 does not change revision or deadline.

## Picture switches (ticket 11)

The scoped action is `{type:"hider.switch",id:"switch-1",matchId:"m11",data:{slot:2}}`. Slot is an integer from 1 through 4. Only a connected unfound Hider in Hiding/Search can request it. Reject a current slot, invalid slot, stale Match/socket, wrong role, frozen phase or either pending transition with INVALID_INPUT, STALE_MATCH, FORBIDDEN, WRONG_PHASE or TRANSITION_PENDING. Rejections queue nothing. Identical action-ID retries replay action.ack without restarting a transition; changed payloads reject ID_CONFLICT. Commit the accepted change before publishing authorized replacement Views and the acknowledgment.

Hiding arrives immediately. Search preserves source slot, hip and z and publishes pendingSwitch: {toSlot:2, completesAt:96000} for a request accepted at 94000. The original body remains clickable; painting continues on its confirmed Pose. Movement, turn, flip, Pose and further switches are locked; valid ordered paint batches still advance nextSeq once while movement/turn are discarded. At 96000, arrive only if still uncaught and strictly before Search expiry. Arrival uses the nearest legal destination hip in picture pixels, preserves proportional position when legal, paint, Pose, Facing, spin and flipUntil, and brings the body forward. Resolve simultaneous arrivals in switch acceptance order, preserved privately through recovery, each using the latest occupied spots. Existing bodies never move. Disconnect/recovery keep the original completion time.

Visible Hiders add optional switchRevision (omitted means 0); increment it once per successful arrival. hider.update adds the confirmed optional switchRevision, with omitted legacy values meaning 0. An expected-sequence batch on an older revision rejects STALE_SWITCH without consuming sequence; duplicate lower sequences remain acknowledgments. Arrival ends an open stroke and discards local captured gestures, queued paint, movement and turn, requiring fresh input for the new picture. This prevents a screen-space gesture from connecting across the jump. The sequence itself does not reset.

For example, reconnect at 95000 restores the same source body, pendingSwitch deadline 96000, ordered paint and nextSeq. Reconnect at 96050 restores the committed destination, null pendingSwitch and switchRevision:1; it does not draw placement again. Published Views omit private motion history and follow existing Hiding/readiness/settlement/Reveal recipient permissions. A delayed source guess at sceneAt:95999 received at 96050 can still find that Hider; sceneAt:96000 uses the destination. Rewind remains bounded independently to 150 ms from receipt. A source catch during transit cancels the pending switch; a valid historical source catch after arrival removes the destination body as well. At Search expiry D, cancel any completion at D or later and retain the source for settlement and Reveal.

## Directional Sound Cues (ticket 12)

sound.cue uses the normal server envelope with current matchId, committed revision and serverAt equal to the scheduled cue time. Data is {slot, sources:[{x}]}: a slot from 1 through 4 and one through four normalized horizontal positions. There are no player IDs, paint, private checkpoints or hit history. A picture with no unfound Hiders emits no event. Only the connected ready Seeker whose authoritative viewed slot was sampled receives the event; Hiders and unready Seekers receive none.

At actual Search start plus half and three quarters of `searchMs` (60000 and 90000 ms by default), Match advances movement, completes due arrivals, samples unfound Hiders (including offline Hiders), then processes incoming same-time actions. A same-time seeker.view cannot redirect that cue. A private consumed-cue cursor is committed before transient delivery. Snapshots contain no cues or cursor. Restarts consume missed deadlines without replaying them; new sockets and late readiness never receive a backlog. A failed mandatory commit publishes no cue.

Example: {type:"sound.cue",matchId:"m12",revision:42,serverAt:153000,data:{slot:1,sources:[{x:0.4}]}}. No acknowledgment or retry command exists. The client accepts only the two scheduled times for its current Search, rejects duplicates/old matches and pre-connection timestamps, and drops delivery older than 1000 ms. Unlocking browser audio never buffers or replays missed cues. Live events may refer to the prior viewed slot when a same-time view change is already predicted locally; the server event remains authoritative.

Map each x through GameplayScene's displayed picture rectangle into CSS screen coordinates. Pan is clamped to [-1,1] from twice the horizontal distance divided by game screen width. Touch uses screen center even after a tap elsewhere; mouse uses the current cursor. All sources in one cue start together. The shared header sound button unlocks audio or mutes active clips without altering system volume. Playback decodes a bundled WAV at /audio/hider-cue.wav; missing/failed audio stays silent and shows Sound unavailable.

## Disconnects and returns (ticket 13)

All recipient Views include `graceUntil: number | null`, an absolute server timestamp. During unlocked selection it carries disconnected-picker grace, while `deadlineAt` remains the independent picture deadline. During `selection_wait`, both refer to the remaining picker grace. `appointment_wait` uses `deadlineAt` for the original appointment expiry plus 30 seconds. During Search, `graceUntil` is the last-ready-Seeker recovery deadline; it is null when no such wait is active. Private checkpoint cursors and role history are never included.

For example, Search beginning at 93000 has `deadlineAt:213000`. Loss of the last ready Seeker at 100000 produces `graceUntil:130000`. Their replacement socket receives `readyIds:[]`, `hiders:[]` and `caughtIds:[]`; the Search clock and grace stay unchanged. Existing `pictures.ready` with the current Match ID and empty data at 129999 receives `action.ack`, clears grace and publishes recipient-authorized current targets and catches. At 130000 or later, resolve Hider victory first, send `match.ended` with the committed Reveal View (`deadlineAt:140000`) and reject readiness with `WRONG_PHASE`. Reveal permissions apply independently of readiness. Grace tied with Search expiry instead follows the normal settlement window.

A socket replacement invalidates the previous generation and clears readiness. Stale input and close callbacks cannot affect the replacement. Identical action retries keep their existing cached replies; they never restore readiness on a new connection. No missed sound cue or browser gameplay input replays. A caught Hider's reconnect View retains their caught ID and excludes their body; new move/paint/transform/switch actions reject `FORBIDDEN` while Search remains playable. Finished phases reject `WRONG_PHASE`.

At appointment wait, the first serialized assigned Seeker connection strictly before expiry becomes picker once and starts the full 120-second selection window. At or after expiry it receives Lobby and cannot revive the old Match (`STALE_MATCH` for its actions). A sole picker disconnecting at 110 seconds keeps grace until 140; picture lock at 120 enters `selection_wait`. Return at 135 begins Hiding until 225. Without a timely return, publish `phase.changed` with `NO_CONNECTED_SEEKER`, preserve Lobby seats/settings and award no result or history. Host grace proceeds independently throughout.

### Admission limits (ticket 17)

HTTP 429/503 and socket `error.data` include a positive `retryAfterMs`; HTTP also sends `Retry-After` in whole seconds. `CAPACITY_LIMIT` preserves existing seats. Seat creation reserves globally before persistence; authenticated reload/replacement consumes no new seat. New starts and rematches reserve projected completion before publishing role draws. Quota denial leaves Lobby/result/history unchanged. Source creation is limited to 5/minute; join and upgrade attempts share a conservative 30/minute budget, counting successful attempts too. Seats allow 60 incoming frames/second including retries; sustained excess closes 1008. Frames over 16 KiB, including binary, close 1009 before parsing. New Hider update attempts have a separate 20/second ceiling; retries still consume the overall frame budget. UI errors preserve entry and display the reason and retry delay.
