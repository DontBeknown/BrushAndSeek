# 12 Directional Sound Cues — awaiting audio asset

Implementation branch: `feat/12-directional-sound-cues`, based on `97d122f`. Prerequisite: [04 Private Hiding](04-private-hiding.md), integrated with ticket 11 switches. The code is pending completion and is not a staging/playtest qualification.

Match schedules cues at 60 and 90 seconds from actual Search start. Movement and arrivals resolve first; same-time view changes, guesses and readiness follow. Each ready connected Seeker receives only unfound Hiders in the sampled picture, including offline Hiders. A committed private cue cursor prevents duplicate emissions; transient cue data is excluded from checkpoints and snapshots. Room recovery discards missed cues. Delivery older than one second is dropped. This freshness limit is an implementation choice for ephemeral audio, independent of gameplay tap/rewind allowances.

GameClient routes live, validated, match-scoped events to GameplayScene, deduplicates the two scheduled timestamps and discards pre-connection or stale events. The scene maps x into CSS screen coordinates before stereo panning. Touch stays relative to screen center; mouse uses the cursor. A shared mockup-style sound button unlocks decoding and mutes active sources. All Hider clips in one event start at one audio-context time with bounded aggregate gain. No cues are queued while audio is locked/loading.

**Blocker:** Sound generated a 0.6-second wooden tap, but both supported local transfer attempts failed. No WAV or continuation was saved, and no alternative sound was synthesized. Audible playback cannot be verified. Supply an existing short WAV at `apps/web/public/audio/hider-cue.wav` (or attach one) before completing this ticket and integrating it into main. The UI handles a missing file as Sound unavailable. The generated task receipt is retained privately for reference; it is not committed.

Fixtures use Match ID `cues`, constant random draw **0.5**, Search at 93000 ms and cue times 153000/183000. Unit checks cover both cue deadlines, switch offsets -1/0/+1 ms, offline Hiders, caught targets, readiness, exact-once delivery, restoring a consumed cursor, client deduplication and pan signs. Worker fixtures use controlled time, real SQLite, both required layouts, actual socket frames, same-time view changes and eviction/reconnect. Browser tests in ui-seeker.spec.ts use a test-only AudioContext/decoder to inspect the actual panning graph without creating audio; they do not verify the missing WAV or audibility. References are the mockup's header sound control and desktop/portrait Seeker scenes. Captures use ignored test-results/ticket-12/{mouse,touch}.png.

Full browser regression and actual WAV decode/listening remain pending until the asset is supplied. Existing unrelated edits, archives and mockups remain outside this task. No deployment, load test, cap promotion or physical-device qualification ran.

| Independent check | Result |
| --- | --- |
| Unit | 228 passed across 38 files |
| Worker | 80 passed across 12 files |
| Browser | 10 Seeker cases passed with mock decoder; 2 cue cases passed again for same-time final-catch playback |
| Lint / typecheck / build | Passed, including Worker deployment dry run |
| Remaining release checks | Bundled WAV, actual decode/listening and full browser regression pending |

The new touch case first exposed the added header control overlapping the Seeker counter; the narrow header now reserves room for both controls. A second regression reproduced a valid cue being cancelled by a same-time final catch; an already accepted cue now finishes naturally, while mute, disconnect and Match replacement stop playback. No generated substitutes or oscillator synthesis were used.
