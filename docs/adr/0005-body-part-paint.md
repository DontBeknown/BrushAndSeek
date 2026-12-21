---
status: superseded by ADR-0006
---

# Store strokes by body part and cache paint in Phaser

This decision is historical. See [ADR-0006](0006-predefined-uv-mapping.md) for the shared texture design.

Camouflage must follow moving limbs and preserve paint hidden beneath them. The server stores ordered part-local strokes with their drawing pose and geometry version. Phaser caches a texture per part and can rebuild it from [confirmed strokes](../game/game-mechanics.md#brush-strokes).

Pose changes can reuse paint without replaying every gesture. The trade-off is larger records for strokes spanning several parts and a dependency on matching visibility masks during recovery.
