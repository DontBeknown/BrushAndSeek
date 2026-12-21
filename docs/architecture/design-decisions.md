# Brush & Seek design questions and answers

The first ten answers came from the design interview. The remaining answers apply the recommended defaults for the playtest, including existing project constraints. See [client architecture](client-architecture.md) and [security](../operations/security.md) for behavior and checks.

## Interview choices

| # | Question | Answer | Benefit | Cost or limitation |
| --- | --- | --- | --- | --- |
| 1 | Who renders menus and gameplay? | HTML/CSS for menus, Phaser for gameplay | Native forms and responsive layout | Coordinate two views |
| 2 | How many gameplay scenes? | One GameplayScene | Preserve paint and textures across phases | Explicitly cancel invalid input |
| 3 | Who renders the HUD? | HTML/CSS overlay | Accessible buttons and flexible layout | Prevent gestures crossing layers |
| 4 | Where does shared state live? | Custom GameStore owned by GameClient | Consistent snapshots and predictions | Maintain subscriptions and cleanup |
| 5 | How do we correct movement? | Adaptive visual smoothing with immediate simulation correction | Reduce jitter and snap invalid positions | Display can briefly lag simulation |
| 6 | How do we measure errors? | Standing height. Below 5% use 50 ms, 5–20% use 100 ms, above 20% snap | Consistent scale across devices | Needs playtesting |
| 7 | How does a replaced tab return? | Manual Resume here | No automatic takeover loop | Tabs can still compete manually |
| 8 | How long is a session valid? | 30 minutes idle, 6 hours absolute | Bounds inactive and active sessions | Expiry can interrupt play |
| 9 | What refreshes inactivity? | Newly accepted player actions only | Passive traffic cannot preserve a seat indefinitely | Quiet players need a prompt |
| 10 | How do warnings work? | Stay Connected at 2 minutes idle remaining, fixed warning at 10 minutes absolute remaining | Passive players can respond | Extra server action and timer handling |

## Client defaults

| # | Question | Answer | Benefit | Cost or limitation |
| --- | --- | --- | --- | --- |
| 11 | Which renderer and frame budget? | Prefer WebGL, verify Canvas fallback, aim for 60 FPS with 30 FPS fallback | More device coverage | Test both paths on phones |
| 12 | How are pictures loaded? | Decode four slots during Hiding for Seekers | Immediate switching when ready | Higher peak memory |
| 13 | How does paint survive Pose changes? | Cache one texture per Hider and replay ordered strokes with versioned UV maps | Consistent main and enlarged views | Replay costs time after recovery |
| 14 | How do gestures share the screen? | Bind each pointer to its starting surface and allow concurrent movement and painting | Prevent accidental guesses and drags | Requires cancellation handling |
| 15 | How are actions sent? | Predict locally, batch movement and paint at 20 Hz, send guesses immediately | Responsive controls with bounded traffic | Reconcile rejected predictions |
| 16 | How do remote characters move? | Interpolate confirmed samples within one picture | Smooth movement without extrapolating through boundaries | Adds display delay |
| 17 | How does recovery work? | Back off on transient failures and restore from a fresh authorized snapshot | Avoid stale input and duplicate paint | Unconfirmed input may be lost |

## Security defaults

| # | Question | Answer | Benefit | Cost or limitation |
| --- | --- | --- | --- | --- |
| 18 | Who decides hits and wins? | Room validates actions, timing and historical hit masks | Reject fabricated outcomes | Legal inputs may be automated |
| 19 | When can Seekers see targets? | Release only during Search after readiness, then follow settlement and Reveal rules | Protects Hiding | Search data exposes positions to inspection |
| 20 | How does a guest prove seat ownership? | Room-scoped opaque cookie, digest on server and exact Origin checks | Passwordless recovery | Lost cookie cannot be replaced by a name |
| 21 | How are uploads validated? | Picker-only still WebP, 1600 px maximum edge, 1 MiB hard cap, bounded decode or presets | Constrains decoder work | Valid photos may need recompression |
| 22 | Who can retrieve pictures and for how long? | Authorized match participants by phase, delete on completion or abandonment | Limits retention and cross-room access | Recipients can keep copies |
| 23 | How is abuse limited? | Per-seat, IP and room limits with retry delays | Protects shared resources | Shared networks may need tuning |
| 24 | What diagnostics are kept? | Minimal event details for 24 hours, then aggregate counts | Reduces sensitive data retention | Short investigation window |
| 25 | How do deadlines survive restarts? | Checkpoint activity and persist explicit confirmation before replying | Bounds writes during painting | A crash may lose recent idle extensions |
