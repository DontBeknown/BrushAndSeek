# Brush & Seek documentation

Use the root [README](../README.md) to run the game and check its current implementation status. Read [AGENTS.md](../AGENTS.md) before changing the project.

## Reading paths

- **Plan the horror playtest** with [The Painting Is Hungry](game/the-painting-is-hungry.md) and its [implementation plan](development/the-painting-is-hungry-plan.md). See the verification records for [H01](implementation/h01-awakening.md), [H02](implementation/h02-predator-and-prey.md), [H03](implementation/h03-final-breath.md), [H12](implementation/h12-framed-pictures.md), [H13](implementation/h13-painting-looks-back.md), [H14](implementation/h14-shadows.md), [H15](implementation/h15-meadow.md), [H16](implementation/h16-missing-drawing.md) and [H17](implementation/h17-paper-pressure.md).
- **Understand the game:** [product brief](game/product.md) → [glossary](game/context.md) → [game design](game/game-design.md) → [mechanics](game/game-mechanics.md) → [state machine](game/state-machine.md).
- **Implement a ticket:** [implementation plan](development/implementation.md) → its direct prerequisites and run records → [project structure](development/project-structure.md) → the relevant specs below.
- **Prepare a playtest:** [test plan](operations/test-plan.md) → [security](operations/security.md) → [deployment](operations/deployment.md). Local ticket completion does not qualify a public release.

## Specifications

| Area | Document | Owns |
| --- | --- | --- |
| Game | [Product brief](game/product.md) | Audience, platform, visual commitments and prototype context |
| Game | [Glossary](game/context.md) | Shared domain terms used in code, tests and UI |
| Game | [Game design](game/game-design.md) | Player experience, teams, victory and open playtest questions |
| Game | [Game mechanics](game/game-mechanics.md) | Role draws, movement, silhouettes, paint, transforms and hits |
| Game | [State machine](game/state-machine.md) | Phase permissions, deadline ordering and disconnect behavior |
| Architecture | [Architecture](architecture/architecture.md) | Component responsibilities and server authority |
| Architecture | [System design](architecture/system-design.md) | Latency, persistence, recovery, capacity and rollout targets |
| Architecture | [Client architecture](architecture/client-architecture.md) | Browser state, rendering, input and reconnect behavior |
| Architecture | [API design](architecture/api-design.md) | HTTP, WebSocket messages, recipient views and wire examples |
| Architecture | [Design decisions](architecture/design-decisions.md) | Interview answers and accepted implementation defaults |
| Development | [Implementation plan](development/implementation.md) | Ticket order, prerequisites and coding conventions |
| Development | [Project structure](development/project-structure.md) | Workspace layout, dependency rules and module interfaces |
| Operations | [Security](operations/security.md) | Guest identity, privacy, validation and abuse controls |
| Operations | [Test plan](operations/test-plan.md) | Acceptance cases, suite responsibilities and release gates |
| Operations | [Deployment](operations/deployment.md) | Environments, rollout, recovery and rollback |

## Decision records

ADRs preserve accepted decisions and superseded alternatives. Keep historical records when a new decision replaces them.

| Record | Status |
| --- | --- |
| [0001 Server validates gameplay](adr/0001-server-validates-gameplay.md) | Accepted |
| [0002 PixiJS rendering](adr/0002-pixijs-rendering.md) | Superseded by 0004 |
| [0003 One SQLite-backed Durable Object per room](adr/0003-durable-object-per-room.md) | Accepted |
| [0004 Phaser game client](adr/0004-phaser-game-client.md) | Accepted |
| [0005 Per-part paint](adr/0005-body-part-paint.md) | Superseded by 0006 |
| [0006 Predefined UV mapping](adr/0006-predefined-uv-mapping.md) | Accepted |
| [0007 Enlarged painting panel](adr/0007-enlarged-painting-panel.md) | Superseded by 0008 |
| [0008 Direct paint and zoom](adr/0008-direct-paint-and-zoom.md) | Accepted |

## Implementation records

The [implementation plan](development/implementation.md) owns the roadmap. These records describe each completed ticket's behavior, fixtures, checks and limits at the time of implementation.

1. [01 Guest Lobby](implementation/01-guest-lobby.md)
2. [02 Session safety](implementation/02-session-safety.md)
3. [03 Preset selection](implementation/03-preset-selection.md)
4. [04 Private Hiding](implementation/04-private-hiding.md)
5. [05 Timed finish and rematch](implementation/05-timed-finish-rematch.md)
6. [06 Guesses and Seeker victory](implementation/06-guesses-seeker-victory.md)
7. [07 Movement and ordered input](implementation/07-movement-ordered-input.md)
8. [08 Camouflage while moving](implementation/08-camouflage-while-moving.md)
9. [09 Pose changes](implementation/09-pose-changes.md)
10. [10 Flip and spin](implementation/10-flip-spin.md)
11. [11 Picture switches under pursuit](implementation/11-picture-switches.md)
12. [12 Directional Sound Cues](implementation/12-directional-sound-cues.md)
13. [13 Disconnects and returns](implementation/13-disconnects-and-returns.md)
14. [14 Checkpoint recovery](implementation/14-checkpoint-recovery.md)
15. [15 Room closure](implementation/15-room-closure.md)
16. [16 Private picture uploads (gated)](implementation/16-private-picture-uploads.md)
17. [17 Admission and abuse limits](implementation/17-admission-abuse-limits.md)
18. [18 Playtest verification (local; release gates held)](implementation/18-playtest-verification.md)
19. [Mockup UI parity: UI01–UI07](implementation/mockup-ui.md)

The original UI prototypes have their own [guide](../mockup/README.md). Keep specifications in the topic folders above, accepted decision changes in `adr/`, and ticket evidence in `implementation/`. Use lowercase kebab-case filenames and update relative links whenever a document moves. Keep the root README focused on setup and current behavior.
