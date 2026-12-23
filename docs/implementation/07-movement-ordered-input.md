# 07 Movement and ordered input — in progress

Branch: `feat/07-movement-ordered-input`, based on `cb2f404`. Ticket 07 is **not complete** and has not been integrated into main. The existing untracked mockups, archives and logs are preserved.

The first increment adds `moveHip` through the geometry public entry point. It sweeps picture-pixel displacement against legal Hip Anchor bounds and the minimum separation circles around other unfound Hiders. At contact it keeps the feasible tangent component without renormalizing speed or pushing another Hider. Simultaneous contacts constrain the remaining movement together. A bounded iteration limit stops remaining movement safely in degenerate contact configurations.

Five U03 tests exercise head-on tunneling prevention, tangent sliding, simultaneous hip/edge blocking, departure from contact and diagonal edge sliding. Fixtures use explicit positions on a 1000 × 1000 picture with a 15-pixel minimum hip separation; no randomness or private gameplay data is used. Tests first failed against a stationary implementation, then passed with swept movement.

Remaining work: phase-dependent server integration and movement deadlines; sequence validation, duplicate/gap handling and checkpoint migration; historical moving-target samples and rewind interaction with ticket 06; authenticated Worker commands, persistence and recipient privacy; GameClient prediction, reconciliation and 50 ms batches with final stop and silence; keyboard and offset-preserving pointer controls; browser checks in both layouts and a full run record. Painting remains ticket 08. Review the existing Move tool and desktop/touch references in the Sketchbook mockup before wiring controls.

This increment does not change live gameplay. The roadmap continues to list ticket 07 as unimplemented until the complete acceptance path passes.
