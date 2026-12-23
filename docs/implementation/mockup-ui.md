# Mockup UI execution record

The seven user-approved UI tickets are local files under `.scratch/mockup-ui/issues`. Each ships as a separate commit on main. The supplied Sketchbook mockup is the visual contract, with real GameClient state replacing demo players and clocks.

## UI01 Home and guest entry

Original lake/tree backgrounds, logo, portrait art, paper, wash, fonts and entry CSS are reused. Create/Join are separate real forms, Help and navigation use native dialogs, and invalid input retains focus. Screenshots: `test-results/ui-01/{home,create}-{1366,375,812,768}.png`. Compared by inspection with the supplied mockup at 1366×768, 375×812, 812×375 and 768×1024. Motion is disabled in deterministic captures. The prototype scene menu and unimplemented sound control are not production actions.

Checks: lint, typecheck, 176 unit tests, 62 Worker tests, browser build and Worker dry run passed. Entry, guest, selection and session browser journeys passed (11 cases). Existing line-ending-only differences and user mockups/archives are preserved outside task commits.

## UI02 Lobby and role handoff

The Lobby uses the original sheet, two-column pigment roster, compact Host steppers and copy icon. Steppers submit server configuration directly; guests cannot change them. Role handoff uses the actual assignment with the mockup emblem rather than prototype role-choice buttons. Picker appointment remains server-authorized. Captures: `test-results/ui-02/lobby-{2,6}-{1366,375}.png`, inspected against the supplied Lobby reference. Legacy browser flows now use the visible steppers. Lint, typecheck, 176 unit tests, 62 Worker tests, build/dry run and 9 applicable browser cases passed.

## UI03 Picture selection and waiting screens

The original four landscape quadrants are served as pinned v2 960 × 540 PNG presets; existing v1 Match checkpoints remain supported. The numbered gallery saves choices immediately and lets the picker clear an accepted slot through an authenticated, deduplicated command. Other roles receive filled slot numbers only until lock. Waiting screens use real readiness and decoded-image counts. Main/Reveal framing now follows 16:9. Captures: test-results/ui-03/picker-{1366,375}.png, inspected against the supplied art. Lint, typecheck, 177 unit tests, 63 Worker tests, build/dry run and four browser cases passed, including both required team layouts and reload.

## UI04 Hider gameplay

The original full landscape, dark backdrop, phase clock, thumbnail strip and icon dock replace the separate painting sheet. Closed brush/Pose flyouts expose real controls. Brush/Eraser paint directly; V selects captured movement and Z toggles local 3× zoom around the Hider. Keyboard movement and separately captured touch contacts preserve mixed input sequencing, clipping and Pose cancellation. ADR 0008 supersedes 0007 and updates the input specs. Flip/spin and demo skip/sound controls await their gameplay implementation. Captures: test-results/ticket-08/tools-{2,6}-{1366,375,812,768}.png. Inspected against tools.jpg; the original body art is retained through the accepted geometry rather than the prototype drawing. Lint, typecheck, 178 unit tests, 63 Worker tests, build/dry run and 12 desktop/touch painting/Pose browser cases passed. Physical device performance remains a release gate.

## UI05 Seeker gameplay

Search now uses the original wide picture, compact live clock/hidden count and numbered landscape thumbnails. Only ready Seekers receive this surface; waiting and recipient privacy stay authoritative. Immediate guesses, private miss cooldown and find feedback use the existing API. Captures: test-results/ui-05/search-{2,6}-{1366,375,812,768}.png. Lint, typecheck, 178 unit tests, 63 Worker tests, build/dry run and 10 browser cases passed, including real-clock Hiding privacy, keyboard/touch movement, resized touch coordinates, personal cooldown and last-find victory in both required layouts.

## UI06 Reveal, results and rematch

Settlement freezes the canvas and shows the Time’s up paper card. Survivor Reveal uses the original landscape framing and a separate clock above the sheet; victory sheets retain Home/Menu, the crown and actual Host or guest actions. Rematch/return continue through the server. Captures: test-results/ui-06/{reveal,hiders,seekers,guest,settling}-{1366,375,812,768}.png, with the mobile clock overlap corrected and recaptured. Lint, typecheck, 178 unit tests, 63 Worker tests and build/dry run passed. Twenty-two browser cases passed, including full server-clock Hiding/Search/Reveal, both team layouts, survivor-only framing, fresh Match IDs and unchanged seats; twenty visual cases were rerun after the clock fix.
