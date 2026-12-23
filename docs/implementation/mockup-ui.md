# Mockup UI execution record

The seven user-approved UI tickets are local files under `.scratch/mockup-ui/issues`. Each ships as a separate commit on main. The supplied Sketchbook mockup is the visual contract, with real GameClient state replacing demo players and clocks.

## UI01 Home and guest entry

Original lake/tree backgrounds, logo, portrait art, paper, wash, fonts and entry CSS are reused. Create/Join are separate real forms, Help and navigation use native dialogs, and invalid input retains focus. Screenshots: `test-results/ui-01/{home,create}-{1366,375,812,768}.png`. Compared by inspection with the supplied mockup at 1366×768, 375×812, 812×375 and 768×1024. Motion is disabled in deterministic captures. The prototype scene menu and unimplemented sound control are not production actions.

Checks: lint, typecheck, 176 unit tests, 62 Worker tests, browser build and Worker dry run passed. Entry, guest, selection and session browser journeys passed (11 cases). Existing line-ending-only differences and user mockups/archives are preserved outside task commits.
