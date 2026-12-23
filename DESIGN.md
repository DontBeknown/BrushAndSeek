---
name: Brush & Seek
description: An illustrated Sketchbook world of lake, paper and painted silhouettes.
colors:
  ink: "#193e46"
  paper: "#faf5e7"
  ivory: "#f2eedc"
  apricot: "#ffad79"
  jade: "#aed9c7"
  rust: "#964129"
  action-ink: "#245355"
  action-label: "#fff6df"
  muted-ink: "#416063"
  game-wash: "#102734f5"
typography:
  display:
    fontFamily: "Caveat, cursive"
    fontSize: "clamp(40px, 6svh, 56px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0px"
  body:
    fontFamily: "Nunito, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.4
  action:
    fontFamily: "Caveat, cursive"
    fontSize: "29px"
    fontWeight: 700
    lineHeight: 1.1
  picture-label:
    fontFamily: "Caveat, cursive"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.1
rounded:
  sheet: "0px"
  canvas: "5px"
  flyout: "2px 6px 3px 5px"
  circle: "50%"
spacing:
  control-gap: "8px"
  sheet-gap: "14px"
  film-gap: "18px"
  flyout-padding: "16px"
components:
  button-primary:
    backgroundColor: "{colors.action-ink}"
    textColor: "{colors.action-label}"
    typography: "{typography.action}"
    padding: "10px 24px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.action-ink}"
    padding: "10px 18px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "6px 2px"
  tool:
    backgroundColor: "transparent"
    rounded: "{rounded.circle}"
    size: "44px"
  paper-sheet:
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "52px 46px 100px"
  picture-card:
    textColor: "{colors.ink}"
    typography: "{typography.picture-label}"
    rounded: "{rounded.sheet}"
  flyout:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.flyout}"
    padding: "{spacing.flyout-padding}"
    width: "220px"
---

# Brush & Seek visual contract

## Overview

**Creative North Star: "The Sketchbook"**

The approved Sketchbook mockup is the spatial and artwork reference, not a mood board. Reuse its original assets, Nunito and Caveat, paper sheets, illustrated lake/tree, picture framing and icon strokes. Home and gameplay are Experience surfaces; forms, Lobby and recovery are Operate surfaces.

The illustrated world carries the atmosphere; paper, ink and brush marks carry the controls. Production screens reflect real server state and recipient permissions. The seven approved UI tickets are tracked individually under `.scratch/mockup-ui/issues`, with rendered comparisons for each ticket and independent integration.

**Key Characteristics:**

- Original illustrated scenery and watercolor paper.
- Handwritten headings with legible, rounded body text.
- Paint dabs, brush strokes and lightly framed pictures.

## Colors

Warm paper and apricot sit against lake ink and jade. Frontmatter records the final Sketchbook palette; inherited dark-theme variables in `entry.css` are context-specific supporting colors.

- **Primary:** Ink for paper text; action ink for brush-stroke actions; apricot for the home menu's current or hovered choice.
- **Secondary:** Jade for painted tool selection; rust for paper focus, selected pictures, validation and leave/back actions.
- **Neutral:** Paper for flyouts, ivory for the illustrated world's light text, muted ink for paper metadata. Gameplay uses the translucent game wash above the original lake image.

## Typography

Load the supplied `/fonts/nunito.ttf` and `/fonts/caveat.ttf`; retain `font-display: swap`. Caveat carries handwritten headings and primary actions; Nunito carries forms, roster entries, explanations and numeric information.

- **Display:** The frontmatter display role scales general sheet headings; Lobby uses 56px desktop and 44px mobile, selection uses 48px and 40px.
- **Body:** The frontmatter body role is the default; mobile sheet copy is 16px, metadata and gameplay hints are 14px.
- **Action:** Handwritten primary actions use the action role; secondary controls retain Nunito and weight 800.
- **Picture label:** Use the picture-label role for framed selections, reducing to 17px on mobile. Timers use tabular numerals.

## Layout

Preserve the mockup's measured layouts at 1366 × 768, 375 × 812, 812 × 375 and 768 × 1024. Use viewport-aware sizing and portrait/short-landscape rules rather than scaling the entire UI.

Sheets cap at 560px with a 20px viewport allowance and desktop left placement at 7vw; mobile sheets center. General sheet padding is the frontmatter paper-sheet token; Lobby uses 38px 46px 95px, and mobile sheets use 36px 24px 85px. Roster and preset gallery use two columns. Selection and Reveal can expand to 760px.

Gameplay keeps a 16:9 picture, a left tool rail and a filmstrip beneath. The desktop Hider studio is `min(calc(100% - 128px), calc((100svh - 155px) * 16 / 9))`; Seekers use the available width without reserving the tool rail. At width 760px or height 550px, tools move into a horizontal row and flyouts open above it. Short landscape restores a compact left rail. Keep 44px tool controls and 48px general action minimum heights; small pigment swatches retain their observed 24–29px sizes.

## Elevation & Depth

Paper has asset-defined edges, not a generic elevated card. Use `drop-shadow(1px 9px 18px #092e3966)` for sheets, `0 8px 32px #07172444` for the canvas, `2px 5px 16px #102a3544` for flyouts and `0 2px 6px #173c4333` for picture frames. The gameplay rail stays transparent.

Page turns belong to scene changes. Use the existing 320ms page-in motion and brief paint/ink reveals for local feedback; changing a control only repaints that control. Honor reduced motion for elements and pseudo-elements.

## Shapes

Use the original `/sketchbook/watercolor.png` for sheets, `/sketchbook/wash.png` for textured brush marks and `/sketchbook/stroke.svg` where already used by recovery actions. Preserve the original landscape/portrait scenery, logo and supplied picture assets. Do not substitute generated artwork or fonts.

Paper and picture frames have square geometry; flyouts have the small uneven frontmatter radius. Tool selection is an irregular jade dab rotated −12°, and roster avatars use irregular pigment silhouettes. Retain the original SVG icon path vocabulary and stroke treatment.

## Components

- **Primary and secondary actions:** Primary labels sit over a dark painted stroke; hover adds a second wash. Secondary paper actions are transparent with ink labels and underline on hover. Disabled paper actions use opacity 0.48. Preserve visible focus around the complete control.
- **Inputs:** Transparent paper fields have a 1px bottom rule in `#779797`; focus strengthens the ink line with a `#487c73` shadow. Invalid fields use rust and explanatory text.
- **Paper sheets:** Shared material for entry forms, Lobby, waiting, results and recovery; content changes without inventing a new visual language. Session interruption uses a smaller fixed paper banner.
- **Picture cards and navigation:** Presets have a 4px `#fffdf3` frame, handwritten paper caption and 2px rust selected outline. Gameplay filmstrip buttons retain picture thumbnails, compact captions and a light selected outline.
- **Tools and flyouts:** Icon tools use painted jade selection rather than solid boxed tabs. Brush, Eraser, Move and 3× zoom share the picture canvas; Brush and Pose settings start closed in paper flyouts. Show a brush-size cursor in picture scale, including zoom. Preserve B/R/V/Z shortcuts, keyboard movement, captured contact intent and local zoom under [ADR 0008](docs/adr/0008-direct-paint-and-zoom.md).
- **Status and feedback:** Keep the handwritten gameplay status above the picture and short feedback near the filmstrip. Expose waiting, reconnect, terminal recovery and interruption states from real state. Maintain native focus, keyboard input and accessible names; paper focus uses 2px rust and gameplay uses a 2px light outline with a 3px offset.

## Do's and Don'ts

### Do:

- **Do** reuse the original Sketchbook art and supplied Nunito/Caveat fonts.
- **Do** preserve measured layouts at all four reference viewports and support reduced motion.
- **Do** keep HTML controls and Phaser gameplay consistent with real server state and privacy permissions.

### Don't:

- **Don't** replace paper assets, brush marks or icon strokes with a generic card system.
- **Don't** ship prototype role choice, gameplay simulation, Skip ahead or sound controls.
- **Don't** expose flip or spin controls before their gameplay tickets and API contract exist.

Sources: `mockup/style.css`, `mockup/sketchbook.css`, `mockup/game.js`, and `apps/web/src/{entry,lobby,selection,gameplay,results,recovery}.css`. Frontmatter captures reusable values; source styles retain contextual variations.
