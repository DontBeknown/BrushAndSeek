# Brush & Seek security

This playtest design protects guest seats, private uploads, hidden game data, match outcomes and room availability. See the [decision register](../architecture/design-decisions.md) for trade-offs. These controls require implementation and testing before release.

## Threat model

| Actor and scenario | Primary control | Remaining risk |
| --- | --- | --- |
| Outsider guesses a room code | Require membership for private reads and allow new seats only in an eligible Lobby | Anyone who knows the code can attempt a permitted join |
| Guest modifies a client or replays actions | Validate each action against server time, role, match and sequence | Legal inputs can be automated |
| Seeker inspects network traffic | Filter snapshots and events before serialization | Search reveals renderable targets |
| Picker uploads misleading or expensive content | Allow only bounded still WebP or known presets and validate before commit | Valid images may still contain objectionable content |
| Another website attempts to use the guest cookie | Same-origin transport, exact Origin checks and restricted cookies | Same-origin script compromise remains dangerous |
| Guest floods joins, frames or uploads | Limit requests, bytes and concurrent decoding before expensive work | Shared networks can hit IP limits |

## Guest identity and browser boundary

On creation or permitted join, issue a random 256-bit opaque token. Store only its digest and session deadlines alongside the room seat. Follow the [cookie contract](../architecture/api-design.md#guest-sessions) with Secure, HttpOnly, SameSite=Strict, no Domain and a room-specific Path. Authenticate against the routed room even if the cookie arrives. Names and room codes cannot recover seats.

Use HTTPS and WSS. Check the exact configured Origin on writes and WebSocket upgrades, rejecting missing or unexpected origins. Authenticate private reads. Derive player identity, role, Host and picker permissions on the server for every action. A Host has no additional right to inspect gameplay. Keep tokens out of URLs, local storage, analytics and logs.

Render names and errors as text. Start with same-origin scripts and styles, explicitly allow the game's WSS endpoint and restrict blob URLs to image previews. Block embedded objects and framing. Verify the policy against Phaser and image previews before enforcing it. See OWASP guidance on [sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [WebSockets](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html).

## Gameplay trust boundary

Under [ADR-0001](../adr/0001-server-validates-gameplay.md), the room validates actions and decides catches and match outcomes. Treat browser input as untrusted even when the standard client disables a control. A Seeker submits a picture and tap position. The room determines the hit.

During Hiding, Seekers can inspect preloaded backgrounds. Withhold Hider positions and paint from Seeker snapshots and updates until Search and readiness both permit access. During Search, a modified client can expose positions it receives for rendering. This is an accepted cheating risk. Server validation alone cannot distinguish a legal tap guided by those positions from a genuine find.

## Guest session lifetime

The room enforces two server-side deadlines. Start with 30 minutes of inactivity and a 6-hour absolute lifetime for the playtest. At issuance, set both deadlines from server time. Only a newly accepted player action resets that player's idle deadline to 30 minutes after server acceptance.

| Activity | Refresh idle deadline? |
| --- | --- |
| Change Lobby settings, start a match or rematch, return to Lobby, appoint a picker | Yes, for the actor only |
| Successfully set a picture slot or confirm selection | Yes |
| Move, stop, paint, change Pose or orientation, switch pictures or change Seeker view | Yes |
| Make a valid guess, including a miss | Yes |
| Explicit Stay Connected confirmation during an eligible idle warning | Yes |
| Automatic readiness, clock ping, state sync, private reads, reconnect or incoming updates | No |
| Rejected actions, duplicate retries or empty updates with no input change | No |

Test a player who receives updates and sends pings for 30 minutes without acting. Their session expires even if the Host repeatedly starts rematches. A valid guess at minute 29 moves the guessing player's idle deadline to minute 59. Retrying that guess leaves the deadline unchanged.

Check the earlier deadline before accepting a request, socket upgrade or action. At or after that deadline, deny access and close any active socket with `4001`, even if the guest sends no further messages. Reconnects, tab changes, rematches and room recovery preserve the original absolute deadline.

Revoke on explicit Lobby departure, permanent seat release or room destruction. Session lifetime does not extend the [Lobby seat grace period](../game/state-machine.md#lobby-seat-grace-period). Mid-match expiry follows the normal disconnect rules. Keep the assigned player in the match.

Test a guest active at 5 hours 59 minutes. Access still ends at 6 hours. Also test an idle socket with no new traffic and a reconnect after the seat has been released.

### Warnings and confirmation

Schedule a private [session status](../architecture/api-design.md#session-deadlines) at two minutes before idle expiry and ten minutes before absolute expiry. Recheck current deadlines on timer delivery. When both warnings apply, show the earliest expiry and retain the absolute warning after confirmation. If absolute expiry comes first or ties, omit the idle prompt. Automatic traffic never confirms presence.

Validate membership, connection generation, deadline and action ID before accepting `session.stay`. Reject early requests with `INVALID_INPUT`. A duplicate success returns its prior result without extending again. Do not treat confirmation as proof of human presence. A modified client could automate it. Keep the absolute deadline fixed.

Schedule expiry independently of incoming traffic. Store both deadlines with session state, coalescing high-frequency idle updates into the room's existing checkpoints. Persist explicit confirmations before replying. After recovery, use the last durable deadlines without granting extra time. A crash can lose recent activity since the last checkpoint. Verify recovery at the warning boundary.

## Replacing a connection

The [API design](../architecture/api-design.md) permits one active WebSocket per seat. When the same guest reconnects, the room replaces the previous connection and ignores its input and late close callbacks. The replaced client stops automatic retries on close code `4009`. Verify that an old tab cannot move the player or disconnect the replacement.

The [replaced tab](../architecture/client-architecture.md#replaced-tab) may reclaim control through **Resume here**. Validate the room session before replacing the active socket. A failed authorization must leave the current connection intact. Returning home from the replaced tab must not revoke the active tab's session.

Test with two tabs sharing a seat. Open B after A, then resume in A. B must stay disconnected until manual action. Confirm that the room still has one seat for this guest and that neither tab automatically takes control back.

## Action validation and cheating prevention

1. Check connection generation, session deadlines, byte limits and rate limits. Parse the expected protocol version and schema. Reject unknown fields, non-finite coordinates and stale match IDs.
2. Deduplicate by player, match and action ID. Return prior direct results for identical retries. Reject changed payloads under a reused ID. Validate Hider sequences before committing paint. Rejections never reset inactivity.
3. Enforce phase, role, catch status, transition locks and cooldowns. Compute movement from server elapsed time and speed limits. Validate ordered brush points, padded bounds, brush settings and stroke continuity against the [API](../architecture/api-design.md). Apply accepted changes once.
4. For guesses, validate readiness and picture membership. Test historical silhouettes front to back. Use server-estimated timing with at most 150 ms total rewind. Apply capped touch tolerance only after all exact tests miss. Never accept a claimed target or win. Follow [settlement rules](../game/state-machine.md) at the deadline.
5. Build recipient-specific snapshots, sync replies and deltas. Keep the recovery snapshot private. During Hiding and loading send Seekers no Hider positions, paint, switch events or cues. During Search require readiness before releasing targets. Reveal only survivors during Reveal. Send private session deadlines and guess replies only to their owner.

## Upload security and retention

The [picture contract](../architecture/api-design.md#http) uses one authenticated HTTP PUT per slot. Follow [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) for layered checks.

1. Require the current picker, match, selection phase and a slot from 1 through 4. Resolve preset IDs from a fixed catalog. Never fetch a supplied URL or use a client filename as a path.
2. In the browser, preserve aspect ratio, avoid upscaling, strip metadata and target 500 KB. On the server enforce a 1 MiB streaming cap even without Content-Length. Reject oversized bodies with 413.
3. Require WebP content type and verify the actual container and dimensions. Require positive dimensions with both sides at most 1600 pixels. Reject animation, metadata, trailing data and unsupported chunks. Fully decode one still image in a bounded decoder before accepting it. Reject malformed images with 415. Limit decoding to one in flight per room. If safe decoding cannot run within measured resource limits, use presets only until validated.
4. Recheck authorization, phase, match and slot immediately before atomic replacement. On failure retain the previous picture. Store only the validated encoding under room, match and slot in temporary room SQLite storage. All players receive identical accepted bytes.
5. Allow picker preview during selection and assigned players from Hiding through the final playable or Reveal frame. Recheck access on every read. Serve uploads with `Content-Type: image/webp`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`. Revoke local preview URLs when replaced or closed.
6. Deny reads at completion or abandonment. Delete match uploads immediately and retry failed cleanup by match ID with a room alarm. Verify an old cleanup cannot remove a rematch's pictures. Recipients can retain copies, so warn pickers to share only images suitable for everyone in the room.

## Abuse limits and diagnostics

| Playtest limit | Response |
| --- | --- |
| 5 room creations per IP per minute | Return 429 and retry delay. Measure shared-network impact. |
| 60 incoming messages per seat per second, including retries | Rate-limit excess traffic. Disconnect sustained offenders. |
| 16 KiB per client message | Close with 1009. Outbound snapshots have separate resource budgets. |
| 20 combined movement and paint updates per Hider per second | Reject excess updates. Apply separate guess cooldowns. |
| One active upload decode per room | Reject concurrent attempts with a retry delay. Serialize picker uploads. |

Use bounded per-source budgets for failed joins and upgrades. Start at 30 failed attempts per minute per IP and tune with shared-network tests. Count rejected attempts before expensive processing. Respect [capacity limits](../architecture/system-design.md) while preserving active play and cleanup.

Record time, operation, rejection code, size bucket and short-lived correlation ID. Exclude raw cookies, room codes, full URLs, names, picture bytes, positions and stroke payloads. Keep detailed diagnostics for up to 24 hours for the playtest, then retain aggregate counts only. Review repeated failures before penalizing a player.

## Verification before playtest

- Check cross-room access, unauthorized origins, revoked cookies and superseded sockets. Verify no private response reaches the wrong guest.
- Inspect every Seeker message through loading and late entry. Include sync, reconnect and room recovery. Confirm a hidden Hider cannot leak through a delta.
- Replay a valid action and a changed duplicate. Verify one effect, one idle refresh and no duplicate paint. Test guesses at both sides of the settlement boundary.
- Test invalid formats, dimensions, oversize streams, animation, late replacement and interrupted cleanup. Verify old content remains intact on failure and disappears at match end.
- Exercise idle confirmation at minute 28, exactly at expiry and with five minutes remaining before absolute expiry. Check that only the idle deadline can move.
