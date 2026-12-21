---
status: accepted
---

# Use Phaser for browser gameplay

This decision supersedes [ADR-0002](0002-pixijs-rendering.md). Use Phaser for the browser game loop, scene rendering and player input. The main picture and enlarged painting panel share one view of the Hider’s pose, orientation and camouflage.

## Trade-offs

Phaser gives the client a common place to handle pointer input, update the scene and draw each frame. Adopting the framework also ties the browser presentation to its scene lifecycle. Check texture memory and input cleanup across reconnects and rematches on mobile.

## Server boundary

Keep Phaser objects in the browser. The server uses picture coordinates, ordered brush samples and [binary silhouette masks](../game/game-mechanics.md#hit-detection) to apply the rules. A Seeker sends a picture and tap position. The server decides which Hider, if any, was hit.
