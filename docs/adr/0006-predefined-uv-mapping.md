---
status: accepted
---

# Share one paint texture across five predefined pose maps

This decision supersedes [ADR-0005](0005-body-part-paint.md). The server keeps ordered strokes with their drawing poses. Phaser uses [predefined UV maps](../game/game-mechanics.md#paint-rendering) to paint and display one texture per Hider.

This preserves continuous strokes across joints and avoids splitting stroke history by limb. Each map must consistently identify visible surfaces. Pin the map version per match so replay and reconnects reproduce the same markings.
