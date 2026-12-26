# Brush & Seek match state machine

First playtest specification. The [game rules](game-design.md) define outcomes. Phase and command names follow the [proposed API](../architecture/api-design.md). The [room](../architecture/architecture.md) serializes actions and timers using server time.

## Lifecycle

The room persists across matches. In `lobby` the match ID is null. Each successful start or rematch creates a fresh ID, draws roles using room history and resets all match-specific state.

### Match flow

```mermaid
stateDiagram-v2
    [*] --> lobby
    lobby --> selection : Start
    selection --> appointment_wait : No Seeker at appointment timeout
    appointment_wait --> selection : Seeker returns
    appointment_wait --> lobby : Recovery expires
    selection --> lobby : Picker grace expires without a Seeker
    selection --> selection_wait : Pictures locked, no Seeker
    selection_wait --> lobby : Grace expires
    selection_wait --> hiding : Seeker returns
    selection --> hiding : Pictures confirmed
    hiding --> loading : Any Seeker unready
    hiding --> search : All ready
    loading --> search : All ready or timeout with one ready
    loading --> lobby : Timeout with none ready
    search --> settling : Clock reaches zero
    search --> reveal : Seeker grace ends early
    search --> complete : Last find
    settling --> complete : Last find
    settling --> reveal : Survivors
    reveal --> complete : 10 seconds
    complete --> selection : Rematch
    complete --> lobby : Return
    complete --> [*] : Room empty
    lobby --> [*] : Last seat released or recovery expires
```

### Transitions

| From | Trigger and conditions | To and effects |
| --- | --- | --- |
| `lobby` | Host passes [start checks](#start-checks) with every seat connected | `selection`. Appoint a sole Seeker immediately. With two Seekers start the 15-second appointment countdown. |
| `selection` without a picker | Host appoints a connected Seeker before the deadline, or the room automatically appoints one at expiry | Stay in `selection`. Publish the picker and start the full 120-second selection countdown. |
| `selection` without a picker | Neither Seeker is connected at the 15-second appointment deadline | `appointment_wait`. Wait 30 additional seconds for a Seeker. |
| `appointment_wait` | First assigned Seeker reconnects before expiry | `selection`. Automatically appoint that Seeker and start 120 seconds immediately. |
| `appointment_wait` | No Seeker returns before expiry | `lobby`. Abandon without a winner or role history update. |
| `selection` | Picker confirms four valid slots | `hiding`. Lock pictures, assign distinct random spots once and start the configured Hiding timer (default 90 seconds). Seekers preload backgrounds without Hider data. |
| `selection` | Selection deadline arrives with at least one connected Seeker | `hiding`. Fill empty slots with random presets, auto-confirm all four and apply normal Hiding entry rules. |
| `selection` | Selection deadline arrives with no connected Seeker and picker grace remaining | `selection_wait`. Fill and lock all four slots. Keep the original picker grace deadline. |
| `selection_wait` | Either assigned Seeker reconnects strictly before grace expires | `hiding`. Use the locked pictures, assign spots once and start the full Hiding timer. |
| `selection_wait` | Picker grace expires | `lobby`. Apply the same abandonment rules as in selection. |
| `selection` | Picker grace expires with no connected Seeker | `lobby`. Abandon without a winner or role history update. |
| `hiding` | Time expires | All Seekers ready → `search`. Otherwise → `loading`, freeze Hiders and keep them hidden. |
| `loading` | All Seekers ready, or 10 seconds elapse with at least one ready | `search`. Give the team the full Search timer (default 120 seconds). |
| `loading` | 10 seconds elapse with none ready | `lobby`. Clean up pictures. Record no winner or role history. |
| `search` | Last ready Seeker's grace expires strictly before Search ends | `reveal`. Hiders win immediately. |
| `search` | Search reaches zero, including a tie with grace expiry | `settling`. Freeze the scene and controls. |
| `search` or `settling` | Valid guess catches the last Hider | `complete`. Seekers win immediately. Skip Reveal. |
| `settling` | Final guess window closes with survivors | `reveal`. Hiders win. Show only survivors at their frozen spots. |
| `reveal` | 10 seconds elapse | `complete`. Retain the result without awarding it again. |
| `complete` | No connected players on entry, or the last connection closes | Close the room immediately. No recovery window. |
| `complete` | Host returns to Lobby or requests a rematch | `lobby` to edit seats or settings, or `selection` after repeating start checks with the same seats. |

Commit phase changes and catches before broadcasting. Commit the winner and assigned players' role history together once per match. Emit `match.ended` on victory. Reveal expiry emits only `phase.changed`. Scope picture cleanup to the finished or abandoned match.

### Start checks

For `match.start` in `lobby` and `match.rematch` in `complete`, verify the Host, phase, match scope and expected revision. Require 1–2 Seeker slots and 1–4 Hider slots. The occupied seat count must equal the sum of those slots, and every seat must have a live authenticated connection. Picture readiness is checked later.

Check before reserving capacity. If the room can change while waiting for admission, recheck before drawing roles and committing `selection`. On failure release any reservation for this attempt, leave the current phase and history intact and emit no `match.started`. A disconnect processed after the commit belongs to `selection`.

## Timers and disconnects

### Deadline priority

For an incoming action or connection event stamped at server receipt time T, resolve valid deadlines at or before T in chronological order first. Use the scheduled times even when a callback runs late. Then validate the event against the resulting room, match, phase and permissions. An action can still succeed if the new phase allows it.

| Event at the exact deadline | Outcome |
| --- | --- |
| First Seeker sends readiness at loading expiry | With nobody ready before expiry, abandon to Lobby. Reject the old match's readiness with `STALE_MATCH`. |
| Second Seeker sends readiness at loading expiry | Start Search with the already-ready Seeker, then admit the second as a late entrant. Keep one Search clock. |
| Host appoints a picker at the 15-second limit | Resolve automatic appointment or enter `appointment_wait` first. Reject the late appointment with `WRONG_PHASE`. |
| Host reconnects at Host grace expiry during a match with another player connected | Transfer ownership first. The returning player keeps their gameplay role. |
| Seeker guesses exactly as their cooldown ends during Search | The cooldown has elapsed. Apply the other guess checks. |
| Hider flips exactly 500 ms after their last successful Search flip | The flip cooldown has elapsed. Check transition and boundary rules. |

Final guesses have one inclusive receipt boundary. Freeze Search at D and reject taps estimated at or after D. Process eligible pending guesses received through D + 150 ms, including that exact instant, before closing settlement. A receipt at D + 151 ms cannot change the result.

With millisecond timestamps the closing alarm runs at D + 151, so it cannot race ahead of another receipt stamped D + 150. The logical Hider outcome time remains D + 150 and its Reveal still ends at D + 10150. Match handles a guess and its receipt in one operation; RoomObject does not advance the match first. A final find completes immediately and has no Reveal deadline.

### Hider controls during a Search switch

Starting a transition preserves draw order. Completing a pose change or arriving in the destination picture brings the Hider to the front. A cancelled transition has no effect on draw order.

Each Hider can have one pending transition during Search. A pose change blocks image switches and an image switch blocks pose changes. Both last two seconds and allow painting while movement and rotation are locked. Stop turning at acceptance and discard turn input until completion. A pose change ends the active stroke at completion. See [the transition rules](game-mechanics.md).

When the room accepts `hider.switch`, stop continuous movement at the confirmed source position. For two seconds the Hider cannot move or start another switch. They can keep painting their own body and remain clickable and eligible for Sound Cues in the source picture. Movement input during the lock cannot queue a move for arrival.

For an otherwise valid `hider.update` during the switch, ignore the movement vector and apply the paint once. Advance the expected sequence once and send `action.ack`. A retry cannot apply the same paint or movement again, even after arrival. Keep normal ownership, sequence, input and brush validation.

If the Hider reconnects before arrival, restore the remaining lock and allow painting while still unfound. On successful arrival, carry the latest accepted camouflage to the same relative position or nearest open spot and restore movement immediately. A catch cancels the switch and ends both controls. Search expiry freezes both controls even if the switch was pending.

### Search expiry and pending Poses

Ticket 09 applies a Pose completion only strictly before Search expiry. Resolve an earlier completion at its scheduled time, end the old stroke and require fresh input. Cancel a completion tied with or after Search expiry and retain the source Pose in settlement and Reveal. A catch cancels the pending change; a disconnect keeps the original completion deadline.

### Search expiry and pending switches

A switch must finish strictly before Search expires. At Search deadline D, apply any overdue switch with `completesAt < D` for an unfound Hider. Cancel switches with `completesAt >= D` and freeze those Hiders in their source pictures. Never publish a destination arrival for a canceled switch. Use scheduled times even if callbacks run late or in reverse order.

Settlement can remove a Hider through a valid pre-deadline guess. It cannot advance a switch. Reveal shows each survivor at the frozen position. For a Forest-to-Beach switch, completion at 119.999 seconds shows Beach, while 120.000 or 120.001 shows Forest.

### Switches and Sound Cues

At a shared timestamp, apply the following order for Search events.

1. Resolve Search expiry or an earlier Seeker grace expiry. If play ends, skip switches and cues at that instant.
2. Complete due switches for unfound Hiders. Resolve occupied destinations before sampling positions.
3. At 50% or 75% of Search elapsed, emit one Sound Cue per unfound Hider using their current picture and horizontal position. Only ready Seekers viewing that picture hear it.
4. Process incoming actions for that timestamp. A simultaneous `seeker.view` cannot move a cue to the new view.

If a Forest-to-Beach switch completes exactly at 60 seconds, only Seekers already viewing Beach hear that Hider. If completion is one millisecond later, only Forest viewers hear them. The same rule applies at 90 seconds, including for disconnected Hiders.

### Lobby seat grace period

While at least one player remains connected in `lobby`, reserve each disconnected player's seat for 30 seconds. The seat counts toward capacity and blocks Match start. Reconnecting before expiry cancels that seat's timer and preserves join order. A later disconnect starts a fresh 30 seconds.

At expiry, verify the same seat is still offline, the deadline is current and the Lobby still has a connected player. Release the seat and its reservation. A later return requires a new join subject to capacity. If the seat belonged to the Host, transfer ownership in the same update. Broadcast one `lobby.updated`. Keep team sizes unchanged and wait for the Host to start once the roster is valid.

If the Lobby becomes empty, the [five-minute recovery window](#empty-lobby) protects all remaining seats from release. Host grace still runs. These seat timers never remove players during a match.

### Lobby Host disconnect

In every phase, including `selection`, `reveal` and `complete`, start a 30-second Host grace period when the Host disconnects. Keep the original deadline across phase changes. If the Host reconnects before expiry, cancel the transfer. At expiry, promote the earliest connected player in original Lobby join order if one is available. Announce the new `hostPlayerId` via `lobby.updated` without changing phase.

If nobody is connected when Host grace expires, clear the Host in any phase. The first existing player to reconnect while ownership is vacant becomes Host. Resolve simultaneous returns in room order. This requires a valid seat connection, even if the returning Seeker has not yet decoded the pictures. Becoming Host does not establish Seeker readiness.

Transfer only Host permissions. Keep match seats, team assignments, picker, visibility and gameplay deadlines unchanged. Apply the disconnected player's role rules independently. For example, if the Host is the last ready Seeker, handing ownership to a Hider cannot cancel Seeker grace. Only a ready Seeker can do that.

Reconnecting preserves a seat's join order. A new seat joins at the end. Once ownership transfers, returning players cannot displace the new Host. For example, if Alex, Sam and Kim joined in that order and only Kim is connected at expiry, Kim becomes Host and keeps the role when Sam and Alex return.

Before transferring, verify the same Host is still disconnected and the original deadline still applies. For example, a return at 29 seconds followed by another disconnect starts a fresh 30 seconds. The first timer cannot transfer ownership.

### Voluntary Host departure

When the Host explicitly leaves in `lobby` and another player is connected, immediately promote the earliest connected remaining player in Lobby join order. Skip the 30-second grace period. Commit the new Host, revoke the departing session, release its seat and clear any pending Host deadline together. Preserve team settings and remaining players' role history. Publish one `lobby.updated` with the new roster and Host.

If the departing Host's socket closes afterward, ignore that close event. It must never start a timer for the new Host.

### Empty Lobby

When the last connected player disconnects or leaves in `lobby`, check remaining seats. If no seats remain, close the room immediately. Otherwise preserve the Lobby for five minutes from the loss of the last connection. Keep its settings, remaining seats, reservations, join order and role history. The 30-second Host grace period runs independently.

During recovery only a valid session for a remaining seat can reconnect. Reject new joins before reserving capacity, even if seats are free. A room code, matching name or HTTP seat lookup cannot stop the timer. Once a returning player's authenticated socket connects before expiry, reopen normal Lobby admission subject to capacity. The Host grace period can still be running.

| Event | Effect |
| --- | --- |
| Host grace expires with nobody connected, or the Host explicitly leaves while all remaining seats are offline | Clear the Host. Keep the original Lobby expiry. |
| First seated player reconnects before Lobby expiry | Cancel Lobby expiry. Give every still-offline seat a fresh 30 seconds from this reconnect. Fill a vacant Host position with the returning player. Keep any unexpired Host grace deadline unchanged. |
| More players reconnect while the Lobby is populated | Cancel only their own seat timers. Other offline seats keep their deadlines. |
| Five minutes elapse | Verify the room is still in `lobby`, the deadline still matches and nobody is connected. Close the room, invalidate sessions, release reservations and delete room data. |

For example, everyone disconnects at 12:00:00. Host grace ends at 12:00:30. A return at 12:04:59 restores the Lobby and assigns the returning player as Host. The old 12:05:00 callback has no effect. Remaining offline seats expire at 12:05:29 if the Lobby stays populated.

If a non-Host returns at 12:00:20 instead, the offline Host keeps ownership until 12:00:30 and their seat until 12:00:50. A return between those deadlines restores the seat as a regular player.

### Picker appointment

With two Seekers, show everyone a 15-second countdown from entry to `selection`, including on rematches. Only the Host may appoint a connected Seeker before expiry. Host disconnection, reconnection or succession never changes this deadline. With one Seeker, skip the appointment countdown.

At expiry, verify the match is still in selection without a picker. If both Seekers are connected, the room draws once with a 50% chance for each. Host status, join order and role history carry no weight. If only one Seeker is connected, appoint that player without a draw.

Commit the picker and selection deadline together before announcing the appointment. Restore both on restart. Ignore stale appointment timers and reject new appointment requests once a picker exists. For example, an appointment at 8 seconds leaves the selection deadline at 128 seconds even when the original callback runs at 15 seconds.

### Waiting for an appointment

If both Seekers are offline at the appointment deadline, enter `appointment_wait` with no picker or locked pictures. Set expiry to the original appointment deadline plus 30 seconds. Show the remaining time to everyone. Host succession, a Hider returning and server recovery cannot extend this wait.

Process reconnects in room order. The first assigned Seeker to reconnect strictly before expiry becomes picker. Commit the appointment and return to `selection` with the full 120 seconds. Skip the Host appointment countdown and random draw. If neither returns in time, follow the [abandonment rules](#image-picker-disconnect).

For example, the Host has until 15 seconds to appoint a picker. If both Seekers are offline then, recovery ends at 45 seconds. A return at 44 seconds sets the selection deadline to 164 seconds. A first return at 45 seconds cannot revive the match.

### Image selection timer

Start one 120-second countdown on the first manual or automatic appointment. Show the same server deadline to everyone. Uploads, disconnects, reconnects and transfers never pause or reset it.

Picker grace runs separately. For example, a disconnect at 80 seconds followed by a transfer at 110 seconds leaves the new picker 10 seconds. Clear picker grace on entry to Hiding or abandonment.

### Automatic picture selection

At the deadline, keep the last accepted picture in each slot. A pending replacement leaves the previous picture intact. Fill only empty slots with random presets, excluding preset IDs already selected and drawing without replacement. Provide at least four distinct presets so a completely empty selection can finish.

If four pictures are already accepted, confirm them unchanged. Commit the locked pictures with the next phase and its deadline before broadcasting. Assign spots only on entry to Hiding. A restart or duplicate callback must never redraw a committed selection.

### Waiting for a Seeker

If nobody on the Seeker team is connected at timeout and picker grace remains, enter `selection_wait`. Carry the absolute grace deadline into this phase. Reject picture changes, appointment, confirmation and gameplay input. A Seeker connection suffices to begin Hiding. Picture readiness is checked later during Hiding and loading.

For example, a sole picker disconnecting at 110 seconds leaves 20 seconds of grace at the 120-second picture lock. A return at 135 starts Hiding until 225. Without a return, abandon at 140. If both deadlines coincide with no connected Seeker, abandon directly. There is no remaining grace to wait out.

### Image picker disconnect

During `selection`, start a 30-second picker grace period when the picker disconnects, including when they are the sole Seeker. The picker's return before expiry cancels the timer. At expiry, verify the match, phase, picker, disconnection and deadline still match.

| Connected Seekers at expiry | Action |
| --- | --- |
| The other Seeker | Transfer the assignment to them, publish `pictures.updated` and stay in `selection`. |
| None | Abandon the match and return to `lobby`, even if all four slots are filled. The second Seeker disconnecting during grace does not restart the timer. |

On abandonment, clear the current match ID, cancel match timers and clean up temporary pictures by the abandoned ID. Preserve Lobby settings, seats and role history. Apply Lobby seat rules from re-entry, including empty Lobby recovery if nobody is connected. Preserve any Host grace deadline. Send `phase.changed` with the Lobby view and the reason. Do not emit `match.ended` or enter Reveal. Late reconnects cannot resume the abandoned selection.

Keep all accepted picture slots. The new picker can preview, replace and confirm them. Check picker authority again before committing an upload or confirmation. Reject requests from the former picker after transfer with `FORBIDDEN`. Reconnecting restores their Seeker role without returning picker privileges.

Host and picker grace run independently. If the same player held both roles, the earliest connected player can become Host while the other Seeker becomes picker. Neither transfer cancels the other.

### Everyone disconnects during a match

Process each disconnect normally. Reaching zero connections never pauses the match, adds another deadline or releases match seats. Continue resolving deadlines even with no connected clients. On reconnect, resolve elapsed deadlines before sending the current role-specific view.

| Phase when the last connection closes | If nobody returns |
| --- | --- |
| `selection`, `appointment_wait`, `selection_wait` | Apply the existing appointment, selection and picker deadlines. Abandon when the applicable recovery window expires. |
| `hiding`, `loading` | Finish Hiding, then finish the loading wait. With no ready Seeker, abandon to Lobby without a winner. |
| `search`, `settling` | Keep the original Seeker grace and Search deadlines. Earlier grace expiry awards Hiders victory. A tie follows normal settlement. |
| `reveal` | Finish the original 10-second Reveal and enter `complete`. Preserve the committed result. |

If abandonment returns an empty room to `lobby`, start the five-minute Lobby recovery window at that transition. Time spent offline during the match does not count toward Lobby expiry.

### Closing a completed room

Check the connection count on entry to `complete` and after each disconnect in that phase. If zero, close the room immediately, even with Host grace pending. Closure ends the room lifecycle. It is not a playable phase or an abandonment.

Commit the outcome once before cleanup. For a Hider win, finish the full Reveal first. For a Seeker win, check on direct entry to `complete`. Invalidate sessions, cancel callbacks, release reservations and remove room data. Late joins receive `ROOM_NOT_FOUND`. The result is no longer available through that room.

While anyone remains connected, keep the result screen and normal Host succession rules. If the Host returns the group to `lobby` before the final disconnect, the five-minute empty Lobby rule applies instead.

### Match timers and disconnects

- Let D be Search start plus the configured Search duration. Emit Sound Cues at 50% and 75% elapsed for unfound Hiders in each ready Seeker's current picture. Never replay missed cues.
- During settlement require estimated tap time < D and server receipt ≤ D + 150 ms. Apply ordinary hit and cooldown checks. Cap scene rewind at 150 ms from receipt, including transit during settlement.
- Remove a disconnected Seeker from the ready set. Require fresh readiness after decoding all pictures. During Search, losing the last ready Seeker starts grace until the earlier of D and 30 seconds from loss. A ready return strictly before expiry cancels grace. A later loss starts fresh grace. Search keeps running.
- Late Seekers joining during Search receive current targets, caught IDs and the original deadline. Readiness cannot reopen a finished match.
- Stop disconnected Hiders' movement and painting. Keep their confirmed spots and paint. During Search they remain clickable and audible. A pending two-second switch stays in the source until arrival unless caught or play ends. Restore controls only for unfound Hiders in a playable phase.
- Ignore gameplay callbacks for superseded matches, phases or deadlines. Host grace belongs to the room and survives phase changes. After restart, restore the last commit and process elapsed deadlines in order before input. Never reconstruct lost hit history.

## Action permissions

Use the [API contract](../architecture/api-design.md#websocket-protocol) for payloads and responses. Apply these checks after advancing deadlines.

| Actor | Allowed actions and phases |
| --- | --- |
| Lobby Host | Configure teams and start in `lobby`. Appoint a picker during the initial two-Seeker window. Return to Lobby or request a rematch in `complete`. |
| Image picker | Write picture slots and confirm four valid pictures during unlocked `selection`. |
| Assigned Seeker | Report readiness after decoding all four pictures in `hiding`, `loading` or `search`. Repeated readiness has no additional effect. |
| Ready Seeker | Change view and guess in the viewed picture in `search`. In `settling`, only eligible in-transit guesses can count. |
| Unfound Hider | Move, spin, flip, change pose, paint their own body and switch pictures in `hiding` or `search`. During a [pending Search transition](#hider-controls-during-a-search-switch), only painting remains available. |
| Connected member | Request a role-filtered snapshot or clock sync in any phase. A stale match ID on `state.sync` still returns the current authorized snapshot. |

## Invalid actions

Reject unauthorized or out-of-phase actions without applying their gameplay effects. A rejected guess incurs no miss penalty. A valid miss imposes a one-second cooldown on that Seeker alone.

| Situation | Handling |
| --- | --- |
| Current revision but roster size differs from configured slots or any seat is offline | Reject start or rematch with `ROSTER_NOT_READY`. Keep seats and team sizes unchanged. |
| Host appointment, picture edits, confirmation or gameplay during `appointment_wait` | Reject with `WRONG_PHASE`. Only a returning assigned Seeker can end the wait early. |
| Upload, appointment or confirmation for the current match after picture lock | Reject new requests with `WRONG_PHASE`, including during `selection_wait`. An unfinished upload cannot replace a locked picture. |
| Wrong role or seat | Reject with `FORBIDDEN`. Hosting grants no extra gameplay rights. |
| Mutation for an old match or stale expected revision | Reject with `STALE_MATCH` or `STALE_REVISION`. Refresh the view. |
| Malformed payload or unknown command | Return `INVALID_INPUT` or `UNKNOWN_ACTION`. |
| Input or close event from a replaced socket | Ignore it. Keep the replacement connected. |
| Hider update skips the expected sequence | Return `SEQ_GAP` with the expected sequence. Never apply duplicate paint twice. |
| Valid movement and paint in one update during a Search switch | Ignore movement, apply paint once and acknowledge the sequence. Never buffer movement for arrival. |
| Movement or painting during loading, readiness after completion, leave during a match | Reject with `WRONG_PHASE`. |
| Pose change or image switch while either is pending for that Hider | Reject without queuing and preserve the original completion time. |
| Flip during a pending transition, during flip cooldown or across a picture edge | Reject without queuing. Preserve Facing and the existing flip deadline. |
| Guess during cooldown or outside the final timing bounds | Reject with `COOLDOWN` or `TOO_LATE` respectively. |
| Duplicate action ID for the same player and match | Return the cached response for an identical retry. Reject a changed payload with `ID_CONFLICT`. |

## Verification

Use the [playtest scenarios](game-design.md#first-playtest-checks) for player-visible behavior and [API contract tests](../architecture/api-design.md#contract-tests-before-implementation-sign-off) for timing boundaries, invalid actions, retries and recovery.
