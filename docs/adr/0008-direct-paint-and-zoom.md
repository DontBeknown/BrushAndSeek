---
status: accepted
---

# Paint directly in the picture with Move and zoom tools

UI04 adopts the user-approved Sketchbook mockup interaction and supersedes [ADR 0007](0007-enlarged-painting-panel.md). One GameplayScene canvas displays the picture and Hiders. Brush and Eraser contacts paint directly; Move contacts drag only the player's silhouette. WASD/arrows remain available while painting. Each captured contact keeps its starting intent until release/cancellation, so a Move contact may continue while another paints after a tool change.

Z and the zoom tool toggle 3× magnification centered on the player's Hip Anchor. Invert the camera, displayed Hip Anchor, spin and Facing transforms before mapping to body paint coordinates. Zoom is local and never changes server coordinates, hit masks, UV maps or brush spacing. Close strokes when changing picture, zoom or confirmed Pose. On disconnection or stale Pose revision, discard pending contacts. Preserve the combined movement/paint sequence and 50 ms cadence.

Brush and Pose controls live in closed flyouts. Keep B/R/V shortcuts, separate brush/eraser sizes and captured brush settings. Flip and spin remain unavailable until their gameplay ticket and API contract are implemented. The mockup's demo skip and sound buttons are omitted. Physical phone testing remains a release gate.
