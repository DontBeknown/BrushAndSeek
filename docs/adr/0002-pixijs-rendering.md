---
status: superseded by ADR-0004
---

# Draw gameplay with PixiJS

This decision is historical. See [ADR-0004 for the current Phaser design](0004-phaser-game-client.md).

Use PixiJS for the main picture, Hiders, camouflage and enlarged painting panel. We want control over 2D drawing and masking without adopting a full game engine, and accept an extra dependency over browser Canvas 2D. Keep gameplay rules and saved brush data independent of PixiJS so the server can validate actions without a renderer.
