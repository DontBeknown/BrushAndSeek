# Brush & Seek architecture

**First playtest design · 2–6 players per room · Thailand**

One room owns a lobby and all of its rematches. Each match gets a new ID. Players keep their seats and role history across rematches, while pictures, readiness, timers and actions belong to a single match. Reconnecting changes the connection and preserves the seat.

The [system design](system-design.md), [game rules](../game/game-design.md), [mechanics](../game/game-mechanics.md) and [glossary](../game/context.md) define the requirements. The project has selected [server validation](../adr/0001-server-validates-gameplay.md), [Phaser for browser gameplay](../adr/0004-phaser-game-client.md) and [one SQLite-backed Durable Object per room](../adr/0003-durable-object-per-room.md). The guest sessions, class names, schema and shared admission coordinator below are implementation proposals.

## Runtime architecture

```mermaid
flowchart LR
    B[Browser with Phaser] -->|HTTPS| A[Static app and presets]
    B <-->|HTTPS and WSS| W[Cloudflare Worker]
    W <-->|Route by room ID| R[Room Durable Object]
    R -->|Seat and match reservations| Q[Shared admission coordinator]
    Q --> L[(Reservation ledger)]
    subgraph Room scope
        R <-->|Actions and outcomes| M[Match rules in memory]
        R <-->|Checkpoints and uploads| D[(Room SQLite)]
    end
```

| Module | Responsibilities |
| --- | --- |
| Browser | The Phaser gameplay scene maps taps and drags into picture coordinates and strokes into body coordinates. It draws immediate feedback and interpolates remote movement. GameClient owns the connection and reconciles predicted input with confirmed state. |
| Worker | Check request origin, rate-limit creation and route HTTP requests and WebSocket upgrades to the same room. Keep uploaded pictures off the gameplay socket. |
| Room | Authenticate connections, timestamp receipt, apply [deadline priority](../game/state-machine.md#deadline-priority), commit durable changes and distribute a separate view to each player. |
| Match | Decide roles, placement, legal movement, painting, switches, cooldowns, finds and victory. Produce player views independently of Cloudflare, SQLite and Phaser. |
| Admission coordinator | Reserve seats and projected daily usage across rooms. Keep this work off the movement and guess paths. |

## Authentication and authorization

For the playtest, use **room-scoped guest sessions**. A room code locates a lobby. It cannot restore someone else's seat. No account database or password flow is required.

1. On room creation or an allowed Lobby join, reserve capacity and create a player ID. The creator becomes Lobby Host. Issue a random 256-bit opaque token in a room-specific, host-only cookie with `Secure`, `HttpOnly`, `SameSite=Strict` and a path covering the room's HTTP and WebSocket routes. Store only its digest and expiry.
2. Use HTTPS and WSS on the same origin. Check the exact allowed Origin on upgrades and state-changing requests. Validate the session against the routed room before serving private data. Keep tokens out of URLs and logs.
3. Bind the socket to the player and a new connection generation. Reject messages and close events from superseded sockets. Derive identity, role and picker privileges from room state. Reject stale match IDs, duplicate actions, oversized payloads and invalid coordinates.
4. Apply the [guest session deadlines](../operations/security.md#guest-session-lifetime) of 30 minutes idle and 6 hours absolute for the playtest. On expiry or revocation, close the socket and deny further access. Keep the assigned player in the running match under the disconnect rules. A lost token cannot be recovered by entering a display name.

These controls follow OWASP guidance on [sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [WebSockets](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html).

| Action | Required permission and state |
| --- | --- |
| Configure teams | Lobby Host in Lobby. Fill 1–2 Seeker and 1–4 Hider seats. |
| Select pictures | Current picker during image selection. Check authority at commit after validating upload format, dimensions and byte limit. Persist the [picker grace deadline](../game/state-machine.md#image-picker-disconnect) with the match independently of Host grace. |
| Read uploaded pictures | Current match participants with phase access. Seekers may preload backgrounds during Hiding and the loading wait. Presets are public assets. |
| Move or paint | Uncaught Hider acting on their own body during Hiding or Search. Freeze controls during the loading wait and final settlement. |
| Report readiness or guess | Assigned Seeker reports four decoded pictures. Only ready Seekers may guess during Search, subject to cooldown and final-window rules. |
| Receive a scene | Withhold Hider state from Seekers until Search and readiness. Send only surviving Hiders in Reveal. Never send the private recovery record. |

During Search, a Seeker can inspect positions delivered to their browser. Server validation prevents a fabricated find but cannot hide data the browser needs to draw.

## Class diagram

The room calls the same match interface for live play and tests. A test supplies time, a controlled random source and actions, then checks outcomes and each player's view.

```mermaid
classDiagram
    class GameClient {
        queueInput(sample)
        applyView(revision, delta)
    }
    class PhaserGameplayScene {
        mapInput(pointer)
        applyView(view)
        update(time, delta)
    }
    class RoomObject {
        connect(session)
        receive(socket, action)
        onAlarm(now)
        recover(now)
    }
    class RoomStore {
        loadLatest()
        saveIfNewer(snapshot)
        commitResult(snapshot, result)
    }
    class Lobby {
        configureTeams(seekers, hiders)
        drawRoles(history, random)
    }
    class Match {
        matchId
        uvMapVersion
        revision
        phase
        apply(playerId, action, now)
        advanceTo(now)
        viewFor(playerId)
    }
    class HiderState {
        spot
        pose
        facing
        spinAngle
        drawOrder
        pendingSwitch
        caught
    }
    class Stroke {
        strokeId
        color
        opacity
        size
        drawingPose
        orderedPoints
    }
    class SeekerState {
        ready
        pictureId
        cooldownUntil
    }
    GameClient --> PhaserGameplayScene : supplies player view
    PhaserGameplayScene --> GameClient : submits game input
    GameClient ..> RoomObject : HTTP and WebSocket
    RoomObject --> SessionGuard : authenticates with
    RoomObject --> RoomStore
    RoomObject --> AdmissionCoordinator
    RoomObject *-- Lobby
    RoomObject *-- "0..1" Match
    Match *-- "1..4" HiderState
    Match *-- "1..2" SeekerState
    Match *-- HitHistory
    HiderState *-- "0..*" Stroke
```

The [paint mapping decision](../adr/0006-predefined-uv-mapping.md) keeps the five pose maps in a versioned asset set. The match snapshot stores its version and each stroke’s drawing pose. Phaser rebuilds one paint texture per Hider from the ordered points.

## Database model

Each room has its own SQLite database. The object ID supplies the room key. Keep one mutable snapshot per match so a checkpoint costs one logical row regardless of the number of strokes. Keep uploaded bytes separate to avoid rewriting pictures every five seconds.

```mermaid
erDiagram
    ROOM ||--|{ PLAYER : retains
    PLAYER ||--o| SESSION : authenticates
    ROOM ||--o{ MATCH_SNAPSHOT : records
    MATCH_SNAPSHOT ||--o{ UPLOAD : references
    MATCH_SNAPSHOT ||--o| RESULT : settles
    ROOM {
        int singleton PK
        text host_player_id FK
        int host_grace_until_ms
        int lobby_expires_at_ms
        int seeker_slots
        int hider_slots
        text current_match_id FK
    }
    PLAYER {
        text player_id PK
        int join_order UK
        int lobby_seat_expires_at_ms
        int matches_played
        int matches_as_seeker
    }
    SESSION {
        text player_id PK, FK
        blob token_digest UK
        int idle_expires_at_ms
        int absolute_expires_at_ms
    }
    MATCH_SNAPSHOT {
        text match_id PK
        int revision
        text phase
        int saved_at_ms
        blob state
    }
    UPLOAD {
        text match_id PK, FK
        int slot PK
        int width
        int height
        blob webp
    }
    RESULT {
        text match_id PK, FK
        text winner
        int decided_at_ms
    }
```

- **Lobby seats.** Persist each offline seat's [30-second deadline](../game/state-machine.md#lobby-seat-grace-period). Clear it on reconnect. At expiry in a populated Lobby, commit any Host transfer and seat removal together. Release the reservation by room and player ID. Ignore stale callbacks and suppress seat removal during empty Lobby recovery.
- **Lobby Host succession.** Assign each new seat a unique increasing join order within the room. Preserve it across reconnects and rematches. Persist the nullable Host grace deadline so a restart cannot reset the [30-second disconnect wait](../game/state-machine.md#lobby-host-disconnect). On [voluntary departure](../game/state-machine.md#voluntary-host-departure), transfer immediately if another player is connected.
- **Empty Lobby.** Allow a vacant Host while all seats are offline. Persist the [five-minute deadline](../game/state-machine.md#empty-lobby) separately from Host grace. On recovery, check expiry before admitting connections. Mark the room closed before releasing reservations so retries cannot reopen it. Retain the identifiers needed to retry cleanup until the ledger confirms release.
- **Lobby history.** Keep one ROOM row. Its current match is nullable. Compute [Hider weights](../game/game-mechanics.md#role-assignment) as `1 + 2 × SeekerShare`. For zero completed matches use the current Seeker slot ratio without modifying history. Draw Hiders by weighted roulette without replacement, then assign the remaining players to Seeker. Persist the full assignment once per match.
- **Private snapshot.** Encode a versioned payload with roster, roles, picker, picture references, readiness, absolute deadlines, cue schedule, spots, draw order, strokes, pending switches, caught IDs, cooldowns and accepted action sequences. Keep live sockets and transient hit history in memory.
- **Pictures.** Slots 1–4 each reference a static preset or an UPLOAD keyed by match and slot. Resize to at most 1600 pixels on the long edge without upscaling. Aim for 500 KB per WebP. The hard byte limit remains open. Serve everyone the same encoding. Delete uploads after the result or completed Reveal, and clean up abandoned matches by ID.
- **Completed room cleanup.** On [completion with zero connections](../game/state-machine.md#closing-a-completed-room), close admission immediately after committing the result. Apply the same closure on the final disconnect in `complete`. Cancel outstanding deadlines, invalidate sessions and retry reservation release idempotently before deleting room data. Recovery must finish pending cleanup without reopening the room.
- **Atomic outcome.** In one transaction, save the winning revision, insert RESULT once and increment the assigned players' counters only on a new insertion. A retry returns the existing result. An abandoned match has no result and contributes no history.
- **Shared ledger.** Outside room storage, key seat reservations by room and player, match reservations by room and match, and daily counters by UTC date and quota. Retry with the same keys. Release or reconcile expired reservations after failed starts. Reconnects reuse the original seat.

## Sequence diagrams

### Join and reconnect

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Worker
    participant R as Room
    participant A as Admission
    participant D as Room SQLite
    opt New seat requested in Lobby
        B->>W: POST join with room ID
        W->>R: Route join
        break Empty Lobby recovery active
            R-->>B: 409 LOBBY_RECOVERING via Worker
        end
        R->>A: Reserve seat
        A-->>R: Granted or denied
        alt Granted
            R->>D: Save player and session digest
            R-->>B: Set guest cookie via Worker
        else Denied
            R-->>B: Reject join via Worker
        end
    end
    B->>W: Upgrade with room cookie
    W->>R: Forward allowed origin
    R->>D: Validate session and membership
    alt Valid session
        R->>R: Advance deadlines and replace old socket
        opt Returning seat before empty Lobby expiry
            R->>D: Clear expiry and fill vacant Host if needed
            R->>D: Reset offline seat deadlines to now + 30 seconds without extending Host grace
            R->>R: Reopen new seat admission
        end
        R-->>B: Authorized view at revision N
        R-->>B: Only updates newer than N
    else Invalid session
        R-->>B: Reject upgrade
    end
```

### From image selection to Search

```mermaid
sequenceDiagram
    participant P as Image picker
    participant R as Room
    participant D as Room SQLite
    participant H as Hiders
    participant S as Seekers
    opt Both Seekers offline at appointment deadline
        R->>D: Commit appointment_wait until appointment deadline plus 30 seconds
        break Neither Seeker returns in time
            R->>D: Commit abandonment and return to Lobby
        end
        S->>R: First Seeker reconnects before expiry
        R->>D: Commit returning Seeker as picker and start 120 seconds
    end
    P->>R: Select presets or send individual HTTP uploads
    alt Four accepted pictures confirmed early
        P->>R: Confirm selection
    else Selection deadline
        break No connected Seeker and grace already expired
            R->>D: Commit abandonment and return to Lobby
        end
        R->>R: Fill empty slots with distinct unused random presets
        opt No connected Seeker
            R->>D: Commit selection_wait with locked pictures and original grace deadline
            R-->>H: Show remaining grace
            break No Seeker returns before grace expires
                R->>D: Commit abandonment and return to Lobby
            end
            S->>R: Reconnect before expiry
        end
    end
    R->>D: Commit locked pictures, random spots and Hiding deadline together
    R-->>H: Start 90 seconds of Hiding
    R-->>S: Background references only
    S->>S: Fetch and decode behind waiting screen
    S->>R: Ready for this match
    R->>R: Reach Hiding deadline
    opt Any Seeker unready
        R-->>H: Freeze movement and paint
        R->>R: Wait for all ready or 10 seconds
    end
    alt At least one ready at transition
        R->>D: Commit Search start and deadline
        R-->>H: Enable Search controls
        R-->>S: Send scene only to ready Seekers
        opt Assigned second Seeker becomes ready during Search
            S->>R: Ready for current match
            R-->>S: Current scene, caught IDs and original deadline
        end
    else Nobody ready at timeout
        R->>D: Commit abandonment and clean up uploads
        R-->>H: Return to Lobby
        R-->>S: Return to Lobby
    end
```

Assign distinct spots once, including offline Hiders. Partial overlap is legal. Serialize readiness and timeout callbacks so Search starts once. Schedule Sound Cues at 60 and 90 seconds after the actual Search start. Only unfound Hiders in each Seeker's viewed picture sound. Pan relative to the cursor on desktop or screen center on touch.

### Guess during a switch or at timeout

```mermaid
sequenceDiagram
    participant S as Seeker
    participant R as Room
    participant M as Match
    participant D as Room SQLite
    participant B as Authorized browsers
    S->>R: Guess with match ID, action ID, picture and tap
    R->>M: Apply authenticated action with receipt time
    M->>M: Check eligibility, timing and cooldown
    alt Invalid or duplicate
        M-->>R: No new effect
    else Eligible
        M->>M: Test frontmost Hider in bounded view history
        alt Miss
            M-->>R: Set personal cooldown for one second
            R-->>S: Confirm miss
        else Find
            M-->>R: Mark caught and cancel escape
            R->>D: Commit catch plus result and history if last
            D-->>R: Committed
            R-->>B: Confirm find and any Seeker victory
        end
    end
    opt Final window closes with survivors and no winner
        R->>M: Settle frozen scene
        R->>D: Commit Hider win, history and Reveal
        R-->>B: Reveal survivors for 10 seconds
    end
```

**Switch timing.** Stop movement when a Search switch begins. For two seconds the Hider stays fixed and clickable in the source picture while painting remains enabled. Carry accepted paint to the destination and restore movement on arrival. Use the same relative position or nearest open spot. Retain recent picture membership, positions and draw order. A guess received at 2050 ms with an estimated view at 1950 ms can catch a Hider who switched at 2000 ms.

**Final guesses.** Freeze at the 120-second Search deadline. Require receipt no later than deadline + 150 ms and a server-estimated tap strictly before the deadline. Estimate displayed scene time separately, with a proposed maximum rewind of 150 ms from receipt. Never stack the two allowances. The last find ends play immediately without Reveal.

## Live updates and failure handling

| Event | Room behavior |
| --- | --- |
| Movement and paint | Accept at most one combined update per active Hider every 50 ms. Validate sequence, ownership, brush and points. Preserve stroke IDs, start/end markers, dots and endpoints at up to 60 sampled points/s. Flush stops and final points, then stay idle. Send guesses immediately. |
| Hider disconnect | Stop continuous input. Keep the Hider targetable and audible. Complete an accepted switch unless caught or Search ends. Restore control only if still hidden and the phase permits it. |
| [Everyone disconnects](../game/state-machine.md#everyone-disconnects-during-a-match) | Schedule the next room deadline even without sockets. Persist a vacant Host on grace expiry and assign the first returning seat if still vacant. Resolve overdue phases in order using original deadlines. Commit results even with no recipients. |
| Last ready Seeker disconnects | Set grace expiry to the earlier of Search end and now + 30 seconds. Keep play running. Cancel on a ready return before expiry. An earlier grace expiry awards Hiders victory immediately. A tie uses normal final guesses. |
| Checkpoint | Save every five seconds during active play. Commit catches, phase changes and results before publishing. Reject older revisions, retry failed writes and withhold uncommitted outcomes. Stop periodic saves at match end. |
| Restart | Load the latest commit, process elapsed deadlines in order, then accept input. Check match, phase and deadline on gameplay callbacks. Validate Host grace against the room's disconnected Host and persisted deadline across all phases. Never replay missed cues or invent hit history. Movement and paint can roll back about five seconds, longer after delayed saves. |

## Admission and verification

Start with 12 internal players. Raise the public cap to 30 and then 60 only after [rollout checks](system-design.md#criteria-for-raising-the-cap) pass. Before each start or rematch, reserve projected costs atomically across rooms. Include ongoing matches and apply the stricter rule when crossing a threshold.

| Highest daily usage | Decision |
| --- | --- |
| Below 80% | Admit within the player cap and projected budget. |
| 80% to below 90% | Admit only if all projected totals including active matches remain below 90%. |
| 90% or more | Block starts and rematches. Prioritize active games, reconnects and cleanup. |

Aggregate traffic, image requests, alarms and writes per room. Reconcile with provider usage and roll daily counters at 00:00 UTC. Include coordinator overhead. The planning workload is 15 player-hours per day. Capacity and latency remain unmeasured.

Test both two-player and six-player rooms on Thai mobile networks and Wi-Fi. Measure p95 local feedback, remote movement and confirmed guesses against 33, 150 and 200 ms respectively. Check 60 FPS and the 30 FPS fallback on Android and iOS. Exercise stale sockets, private views, simultaneous guesses, restart after a result commit and cleanup racing a rematch against the [playtest scenarios](../game/game-design.md).
