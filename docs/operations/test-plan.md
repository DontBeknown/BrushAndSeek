# Brush & Seek test plan

**First playtest acceptance criteria.** Tickets 01–03 have local automated coverage recorded in the [Lobby record](../implementation/01-guest-lobby.md), [session record](../implementation/02-session-safety.md) and [selection record](../implementation/03-preset-selection.md). The remaining cases are planned; no passing load or physical-device results are claimed. Use the [project layout](../development/project-structure.md) for test locations and the [deployment runbook](deployment.md) for release gates.

## How to run the suites

The unit, integration and multiplayer root scripts now exist for the implemented Lobby/session tickets. Controlled load tooling is implemented; staging load and physical-device checks remain unrun. See [ticket 18 evidence and required next steps](../implementation/18-playtest-verification.md). Give each run a build revision, fixture version and reproducible random seed where randomness affects outcomes. Use synthetic pictures and disposable guests.

| Suite | Proposed command | Where and when |
| --- | --- | --- |
| Unit | `npm run test:unit` | Vitest in Node on every change. Drive public module interfaces with fake time and deterministic draws. |
| Integration | `npm run test:worker` | [Workers Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/) with isolated local Durable Objects and SQLite on every change. |
| Multiplayer | `npm run test:e2e` | Playwright against the built client and local Worker on each pull request. Repeat a smoke subset on staging. |
| Load | `npm run test:load -- --self-test` then the explicit staging command in the ticket 18 record | Explicit staging runs only. Require an allowed target, budget check and stop control. |
| Mobile | Physical-device checklist below | Before increasing the cap and after changes to input, rendering, textures or network timing. |

Start with a 1 Seeker / 1 Hider fixture and a 2 Seeker / 4 Hider fixture. Include portrait, landscape, square and high-detail backgrounds. Exercise four presets, four validated uploads and a mixed set. For protocol cases record the expected decisions and authorized recipient views. Inspect the actual frames as well as the UI.

## Unit tests

Use [game mechanics](../game/game-mechanics.md) and the [state machine](../game/state-machine.md) as the expected behavior. Call the same action, time advancement and view interfaces as RoomObject. Advance simulated time explicitly. Avoid real sleeps.

| ID | Stimulus | Expected result |
| --- | --- | --- |
| U01 | Draw two Hiders from weights 3, 2, 1 with random values 0.25 and 0.50. Repeat with equal histories. | First two selected without replacement. Equal histories have equal weights. Only completed matches affect history. |
| U02 | Force duplicate placement draws with one offline Hider. Reconnect during Hiding and again during Search. | Four distinct valid spots, initial unpainted bodies, no reroll. Partial overlap remains possible. |
| U03 | Move for 50 ms at full speed on 1920×1080 and 1080×1920. Repeat diagonally. | Maximum distance 24.3 px in Hiding and 8.1 px in Search away from edges. No diagonal speed gain. Entire body stays inside. |
| U04 | Start Search spin at 358° and turn forward for 50 ms. Trigger a two-second pose change and attempt a switch, turn and paint. | Reach 2.5°. Hold angle, reject concurrent transition, paint the original pose, require fresh movement afterward. |
| U05 | Flip at 499 and 500 ms after a successful Search flip. Repeat against a picture edge. | Reject the early flip without extending cooldown. Accept at 500 ms only if the body fits. |
| U06 | Overlap two masks, then put a direct hit behind a touch near miss. Supply an extremely small display size. | Frontmost direct hit wins. Touch tolerance runs only after all direct misses and stays within 10% of standing height. Catch at most one. |
| U07 | Interpolate x from 100 to 120 and angle from 358° to 2° over 50 ms. Flip halfway. | Midpoint x is 110 and angle is 0°. Facing changes discretely. Never interpolate across pictures. |
| U08 | Start a switch, disconnect, and tap the source 50 ms after arrival with an estimated view 50 ms before arrival. Repeat outside the 150 ms rewind bound. | First valid hit cancels escape. An old source view outside the bound cannot score. |
| U09 | Apply an old alarm, repeat a result callback and retry a rejected action. | No extra phase transition, result, role increment or idle refresh. |

For every timed transition test one millisecond before, exactly at and one millisecond after the deadline. At Search deadline D, use an eligible Seeker with no cooldown and a valid target in retained history.

| Estimated tap | Receipt | Expected |
| --- | --- | --- |
| D − 50 ms | D + 50 ms | Accept if hit checks pass. |
| D | D + 50 ms | Reject. The tap must precede D. |
| D − 1 ms | D + 150 ms | Pass the receipt check before closing settlement. Rewind still starts at receipt. |
| D − 1 ms | D + 151 ms | Reject even if the settlement callback ran late. |

## Integration and security

Exercise [wire contracts](../architecture/api-design.md), actual SQLite writes and [security controls](security.md). Validate errors, persistent effects and the absence of unauthorized events.

| ID | Exercise | Pass condition |
| --- | --- | --- |
| I01 | Wrong origin, cross-room cookie, expired session, superseded socket and stale close callback. | No private response or state change. New socket remains active. Replaced tab waits for manual resume. |
| I02 | Send only pings for 30 minutes. Confirm presence at minute 28, retry and repeat at expiry. Continue valid activity for six hours. | Only fresh accepted activity extends idle time. Confirmation persists before acknowledgment. Expired guests cannot revive a session. Absolute deadline never moves. |
| I03 | Duplicate an action, reuse its ID with different data, skip a paint sequence and sync. | One effect for identical input, conflict on changed payload, expected sequence on gap. Replay adds each confirmed point once. |
| I04 | Inspect every Seeker snapshot and delta before Search, during loading, after restart and before late readiness. | Backgrounds only during preload. No hidden positions, pose, paint, pending switches or movement events. |
| I05 | Send a malformed or animated WebP, metadata, 1601 px dimension, a streamed body over 1 MiB and two simultaneous decodes. | Reject invalid content, limit to one decoder and preserve the previous slot. Recheck picker and phase after decoding. |
| I06 | Restart before a five-second save, after a catch and after result commit. Delay a periodic save past an event save. | Latest committed revision wins. Original deadlines survive. No lost committed catch, repeated history or invented cue. Measure movement and paint rollback. |
| I07 | Fail an outcome commit and interrupt upload cleanup. Retry after a rematch using the same slot. | No premature outcome. Recovery commits once. Old cleanup cannot access the new match's bytes. |
| I08 | Race starts near the seat cap and at 80% and 90% projected usage. Repeat reservations and cross midnight UTC. | Atomic reservations, stricter threshold applied, reconnect free of extra seats. Reset daily counters while retaining live reservations. |
| I09 | Exceed creation, failed-join, frame-size and message budgets. Inspect diagnostics. | Enforce the [abuse limits](security.md#abuse-limits-and-diagnostics), including close 1009 for oversized input. No tokens, codes, pictures or gameplay payloads in logs. |

## Multiplayer scenarios

Use separate browser contexts for different players. Use two tabs in the same context only for replacement tests. Synchronize on phase events and revisions. For each race reverse the order and verify exactly one authoritative outcome.

1. **Lobby and selection.** Reject starts with a disconnected seat. Race Host appointment against 15 seconds. With neither Seeker present, test return inside the 30-second appointment wait and expiry without history. At the 120-second selection deadline verify preset filling. With no Seeker and remaining picker grace, lock slots and preserve that grace deadline.
2. **Readiness.** Finish decoding early, four seconds late and beyond ten seconds. Hiding lasts 90 seconds. Waiting freezes Hiders. First readiness exactly at loading expiry loses to abandonment. With one already ready, a second readiness at expiry joins the same Search clock.
3. **Shared hunt.** Move and paint four Hiders in one picture, then split Seekers across pictures. Miss once and verify only that Seeker waits 1000 ms. Race two taps on one target. One catch stands. Check cues at 60 and 90 seconds only for unfound Hiders in each view.
4. **Disconnects.** Catch an offline Hider during a transition. Reconnect and verify no control. Lose both Seekers with 60 seconds left, restore one after 29 seconds and drop again. Verify fresh grace. Repeat with 12 seconds left and use normal settlement on the tie.
5. **Recovery and rematch.** Transfer Host at grace expiry before processing a simultaneous return. Verify roles stay fixed. Exercise immediate Seeker victory and a Hider victory with 10-second Reveal. Rematch in the same room with a new match ID. Reject old actions, alarms and picture requests.

Pose, flip and spin tests can run against Match immediately after implementation. Keep their end-to-end cases marked blocked until the socket formats are specified.

## Mobile and rendering

Test Android Chrome and iOS Safari on budget and mid-range phones from Thailand over Wi-Fi and mobile data. Include 4–6 GB devices where available. Record device, OS, browser, display size, renderer, network, cold or warm start and image set. Browser emulation supplements physical devices.

- Prefer WebGL and exercise Canvas fallback. Target sustained 60 FPS (16.7 ms/frame) or stable 30 FPS (33.3 ms/frame). Report median and p95 frame times, visible stalls, peak memory, four-picture decode time and reconnect-to-playable time.
- Draw different wrist colors and a translucent stripe across a joint. Cycle five poses, flip, spin, resize and reconnect. Compare main view, enlarged panel and replay against the same versioned UV maps. Fail on swapped colors, seams, missing dots or changed tap alignment.
- Drag and paint simultaneously. Cross a panel edge, cancel a pointer, change phase and catch the player mid-gesture. Verify no unintended drag, paint or guess. Repeat rematches and check texture and listener counts return to baseline.
- Place a Hider at 40% width. A touch user's last tap at 20% still yields a left cue. A mouse cursor at 20% yields a right cue.

## Load and release gates

Exercise both layouts separately, with simultaneous joins and staggered arrivals. Repeat matches for the run duration. Include continuous drawing at up to 60 sampled points/s, movement at 20 combined updates/s, switches, idle periods, reconnections and image downloads. Verify final stop and stroke delivery followed by silence.

| Stage | Players | Six-player rooms | Two-player rooms | Duration per layout | Estimated message request equivalents |
| --- | ---: | ---: | ---: | ---: | ---: |
| Internal | 12 | 2 | 6 | 15 min | 10,800 |
| First public | 30 | 5 | 15 | 15 min | 27,000 |
| Target | 60 | 10 | 30 | 15 min | 54,000 |
| Stress only | 90 | 15 | 45 | 5 min | 27,000 |

Estimates assume 20 messages/s per player and 20 messages per request equivalent. Include connections, coordinator calls, storage, alarms and image delivery separately. Both 60-player runs alone exceed the modeled daily message allowance combined. Split runs across quota days. Abort before exhausting headroom for live games. Never raise the public cap for stress tests.

Report median and p95 per device and network. Measure local paint and movement separately from input to first visible change (≤33 ms p95). Film both screens together for remote movement (≤150 ms). Measure guesses to the first frame showing confirmed find or miss (≤200 ms). Count unanswered guesses as failures and report them separately. Record sample counts and cold starts.

**Promotion requires** both layouts passing gameplay, privacy, recovery, visual and latency checks, plus a projected 15 player-hour day below 80% of every tracked daily allowance. Keep the last passing cap on failure. Follow [rollout criteria](../architecture/system-design.md#criteria-for-raising-the-cap).

### Run record

```text
UTC date / build / seed / fixture version / tester
Environment / layout / peak players / duration / image set
Device / OS / browser / network / renderer
Metric / sample count / median / p95 / unanswered / errors
Quota before and after / projected daily usage / highest passing cap
Failed case IDs / redacted evidence / owner / retest result / release decision
```
