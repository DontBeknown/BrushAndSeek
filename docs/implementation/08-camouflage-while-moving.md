# 08 Camouflage while moving

Implementation: **08 Camouflage while moving**, prerequisite **07 Movement and ordered input**. Branch `feat/08-camouflage-while-moving` starts at `0bb4b7a`; the containing completion commit identifies the final revision. Existing line-ending-only working tree differences, mockups, archives and logs are preserved.

Hiders select color, size and opacity in 1% steps, use the Sketchbook swatches and erase with opaque white. Settings are captured at pointer-down. R toggles the eraser; B selects the brush. Main-picture drags and keyboard input move, while the separate enlarged panel paints. [ADR 0007](../adr/0007-enlarged-painting-panel.md) resolves the mockup's proposed direct-paint/zoom interaction in favor of the accepted separate panel on desktop and touch. Each contact retains its starting surface. Cancellation, focus loss, freezes and reconnect discard stale input.

GameClient predicts marks immediately and combines queued fragments with movement in one sequence at most every 50 ms. Final marks and empty stroke endings flush before silence. Confirmed sequence removes echoed predictions; the cached atlas appends only a matching history suffix and rebuilds if predictions are rejected. Match validates all paint in a batch before consuming its sequence, binds drawing Pose, rejects mismatched continuations and records original points. Duplicate sequences add no paint. A fresh stroke ID supersedes an interrupted open stroke. Empty endings paint nothing. The Worker uses its existing mandatory SQLite commit and recipient-specific replacement Views; incremental deltas remain deferred.

Prototype map v1 reserves distinct atlas islands for the head, torso, arms and upper/lower legs. One 512 × 512 RGBA8 atlas per visible Hider starts white; all five maps and both views read it. The hit mask stays independent. Renderers interpolate in drawing body space at no more than one-quarter diameter between dabs, then map only visible surface coverage. A texture pixel blends at most once per dab. Separate dabs accumulate. Gaps remain clear. Stored drawing Pose and the match-pinned map version reproduce open strokes after restore. The full 256-unit body frame is padded by 43 units on every side; normalized paint coordinates map to the resulting 342-unit square.

Gestures start anywhere in the panel. Empty gestures send nothing. Contact between samples transmits the original clipped segment. Leaving the padded square closes a fragment; reentry starts a fresh ID with the captured settings, preventing shortcuts across omitted excursions. Stationary duplicate samples do not add dabs.

Fixture: `paint-v1`. Match tests use a constant **0.5** draw, confirmation at 3000 ms, Hiding expiry at 93000 ms and Search expiry at 213000 ms, including offsets −1/0/+1 ms. Geometry fixtures use explicit body points, a 50% black dab, white erasing, wrist correspondences and every visible half-unit sample in all five masks. I03 tests cover mixed input, invalid continuations, duplicates, sync/reconnect behavior and open-stroke replay. Worker tests use controlled time, actual SQLite, both team layouts and captured socket frames to check Hiding privacy and ready Search disclosure. Browser fixtures exercise both layouts with mouse and real simulated touch contacts; tall desktop checks independent drag and paint pointers in a combined batch. These browser paint fixtures supply deterministic server snapshots; actual persistence/privacy is verified separately in the Worker suite.

Visual references: [Sketchbook tools](../../mockup/tools.jpg), [desktop Hider](../../mockup/paint.jpg), [portrait Hider](../../mockup/small.jpg). Evidence is under ignored `test-results/ticket-08/`: `main-{2,6}-{1366,375}.png` and `tools-{2,6}-{1366,375}.png`, captured at 1366 × 768 and 375 × 812. The paper, ink, jade selection, circular swatches and Caveat actions follow the reference. Desktop keeps settings beside the picture; portrait places a compact two-column settings/panel sheet below it. The enlarged panel is the documented deviation. Existing prototype masks, backgrounds and earlier HUD layout gaps remain.

Toolchain: Node 26.13.1 and npm 11.20.0. No dependency changes were needed.

| Check | Result |
| --- | --- |
| Lint / typecheck | Passed |
| Unit | 160 passed across 25 files |
| Worker | 60 passed across 8 files |
| Build | Passed; browser bundle and Worker deployment dry run |
| Browser regression | 15 passed; both layouts, movement, paint, guesses, timed finish and rematch |
| Links / whitespace | 245 relative links checked, no missing targets; diff whitespace passed |

Final review added a failing sequence-gap example and disabled controls until sync, cancelling the old gesture. It also removed unused white Pose textures and widened the desktop play area for the painting sheet. Unit/Worker, lint, typecheck and build checks were repeated after the sync/render cleanup; the four focused painting browser cases were rerun after the final layout change. Existing Phaser bundle-size, Node color and Worker listener warnings remain. Initial local-runtime attempts required elevated registry/loopback access; the elevated suites passed.

Physical Android/iOS, Thai copy, frame-time and latency measurements, prolonged four-Hider painting, Canvas fallback and playtest release gates remain unverified. Pose/flip/spin controls remain tickets 09–10. No deployment, load test or cap increase is part of this ticket; no GitHub Actions deployment workflow exists.

## Paint and movement performance follow-up

Base `ebec834`. Brush dabs now visit nearby 16-unit tiles of the inverse pose map. Phaser reuses the display buffer and visible sprites across movement frames. Local paint invalidates the scene without rebuilding the HTML interface for every sample. Wire cadence and authoritative paint replay stay unchanged.

A local Node benchmark ran 50 synthetic strokes per warmed Pose with 6% brush size and 33% opacity. Mean append plus pose projection per Pose fell from 10.1–12.8 ms to 1.2–1.8 ms with identical combined pixel output. A separate local headless Chromium sample with three isolated guests, one Seeker and two moving and painting Hiders, recorded 146 animation frame intervals over four seconds on one Hider. Median was 33.3 ms and p95 was 33.4 ms. These are local measurements. Physical device FPS and long-session performance remain open.

Lint, types, build, 251 unit and 132 Worker cases passed. On an isolated port, 52 focused browser checks passed in parallel. The combined two- and six-seat scenario timed out on a pose change during that run and passed with the usual single worker. It completed both rematches with seven answered guesses. Roles were discovered from live assignments. No staging changes.

## Drag and palette follow-up

Base `cc907a0`, tickets 07–08. An eight-second Worker regression starts a standing, right-facing Hider at a deterministic position and sends 160 drag updates 50 ms apart toward the upper corners. Before the fix, rounding at contact produced an invalid placement on SQLite restore and the socket stopped receiving acknowledgments. Movement now clamps the final normalized position. Older saves within 1e-12 of the edge snap to it during restore. The same socket reaches sequence 161.

The Sketchbook UI04 palette stays open while painting. It sits beside the picture on desktop and below the tools on portrait phones. Pick color samples one background pixel through the zoom-aware picture transform and returns to Brush without emitting paint. The existing color control and Escape dismiss the palette. Checked the desktop and phone layouts against the Hider scene with synthetic presets in two- and six-seat fixtures at widths 1366, 375, 812 and 768. Local captures use `test-results/ui-04/brush-{count}-{width}.png`.

Forward samples supplement the existing v1 inverse footprint where edges and overlapping surfaces lost coverage. A dab blends each atlas texel once. An opaque sweep previously missed 56 to 810 visible pixels depending on Pose. It now covers all visible pixels in each of the five Poses. Replay uses the same mapping and corrected footprint, so older strokes may fill previously white gaps. No protocol or asset changes.

Local checks passed for 256 unit tests, 133 Worker tests, lint, typecheck, build and 20 focused browser cases covering paint, Pose changes, switches and transforms. Physical devices and remote networks were not tested.
