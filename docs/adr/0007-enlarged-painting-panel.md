---
status: superseded
---

# Keep the enlarged painting panel alongside movement

Ticket 08 resolves the interaction conflict identified in the implementation plan. Retain the accepted separate enlarged painting panel on desktop and touch. Dragging the silhouette in the main picture moves it; drawing anywhere in the enlarged panel paints only that Hider. Keyboard movement can run concurrently. Each pointer keeps its starting surface through cancellation or release.

Reuse the Sketchbook mockup's paper, ink, jade tool selection, Caveat actions, color swatches and size/opacity controls. Place the tools alongside the picture on desktop and below it on narrow screens. The enlarged panel adds a fixed, magnified view of the Hider and surrounding background; it uses the same paint texture and pose mapping as the main picture. No zoom shortcut or direct painting in the movement view is introduced.

This preserves the client architecture and mobile input decisions. It differs from the mockup's proposed direct painting and zoom interaction. Physical phone testing and performance measurements remain release gates.

Superseded by [ADR 0008](0008-direct-paint-and-zoom.md) after the user approved full mockup parity in UI04.
