# 14: Lose sight of the bird

**What to build:** Let a bird and a leaf lose control of their shadows, then let a distant pencil figure approach unseen.

**Blocked by:** [13 Let the painting look back](13-painting-looks-back.md).

**Status:** Implemented locally. See the [H14 run record](../../../docs/implementation/h14-shadows.md) for verification and remaining playtest checks.

**Scope:** First playtest · Browser presentation only.

## Test and accept

- [x] Force the bird and leaf separately in II. Show the shadow continuing beyond the branch and the settled leaf staying still through its shadow’s final movement.
- [x] In III compare frames before, during and after the cloud and branch pass. Verify the figure never walks in view, resembles a playable Hider or enters the picture.
- [x] Skip a change when its cover is missing. Test narrow margins and a switch during occlusion without exposing the swap.
- [x] Apply the [margin animation rules](../../../docs/development/the-painting-is-hungry-plan.md#margin-animation-rules) and compare the [design studies](../../../docs/game/the-painting-is-hungry.md#ten-changes-in-the-margins).
- [x] Follow the [shared verification plan](../../../docs/development/the-painting-is-hungry-plan.md#shared-verification). Record evidence and gaps for H14.
