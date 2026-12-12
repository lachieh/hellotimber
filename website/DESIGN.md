---
name: heywood.dev
description: A working Nokia 3310 shown as the exhibit in a 1960s Braun product catalogue; every page around it is set like the catalogue's spec sheets.
colors:
  paper: "#f4f3f0"
  ink: "#191816"
  ink-2: "#565552"
  hairline: "#cbcac7"
  signal: "#00fe92"
  lcd-tint: "#c7f0d8"
typography:
  display:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "3.5rem wide, 2.5rem narrow"
    fontWeight: 600
    lineHeight: "3.75rem wide, 3rem narrow"
    letterSpacing: "-0.03em"
  heading:
    fontSize: "1.5rem"
    lineHeight: "1.875rem"
  standfirst:
    fontSize: "1.25rem"
    lineHeight: "1.875rem"
  reading:
    fontSize: "1.0625rem"
    lineHeight: "1.875rem"
  body:
    fontSize: "1rem"
    lineHeight: "1.5rem"
  label:
    fontSize: "0.8125rem"
    lineHeight: "1.125rem"
rounded:
  none: "0"
  keycap: "3px"
  button: "2px"
spacing:
  baseline: "0.375rem"
  margin: "clamp(1.5rem, 3vw, 3rem) wide, 1.25rem narrow"
  gutter: "clamp(1.5rem, 3.5vw, 4rem)"
components:
  index-link:
    textColor: "{colors.ink}"
    typography: "{typography.body}"
  spec-row:
    textColor: "{colors.ink}"
    typography: "{typography.body}"
  keycap:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.keycap}"
    padding: "0 0.35em"
  strip-toggle:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "8px 14px"
---

# Design System: heywood.dev

## Overview

**Creative North Star: "The 3310 in the Braun catalogue"**

The site is a product catalogue of the kind Braun printed in the 1960s and 70s, with one product in it: a working Nokia 3310. Off-white paper, near-black type, a precise grid ruled with hairlines, the product photographed on the page as the exhibit, and spec-sheet captions in tabular figures. One functional colour, signal green (the background of Lachlan's GitHub avatar), is used the way Braun used its power marks: rarely, and only to say "here" or "on".

The phone arrives as a technical drawing, its front elevation with dimension lines (113 mm by 48 mm), and a fine rule sweeps down the figure turning it into the 3D phone, which pitches up off the page and settles. That reveal is the page's one authored moment. Everything else is quick and quiet.

The catalogue is refined, not skeuomorphic: no paper texture, no props, no imitation objects. It reads in daylight, so it is light only.

**Key Characteristics:**

- The phone is the exhibit, at about its real size, and nothing covers it.
- One typeface, Archivo, in three weights; numbers in tabular figures wherever they're data.
- Hairline rules organise everything: an ink rule opens tables and editorial lists, and grey hairlines separate rows.
- The signal green appears in exactly two places: the section you're on (in the index, or in a post's menu diagram), and the sound lamp when sound is on (plus the focus ring, caret and `accent-color`).
- Section numbers are the phone's own menu numbers, the figure its LCD shows in the corner.

## Colors

Paper and ink, a grey for secondary text, a grey for hairlines, and one signal. Defined in OKLCH in `packages/ui/src/tokens/color.stylex.ts`; hex here is the sRGB equivalent.

### Primary

- **Ink** (`ink`, `oklch(21% 0.004 95)`): all type, the opening rule of tables and editorial lists, the running head's rule, keycap borders, the drawing's lines. 16:1 on paper.

### Secondary

- **Signal** (`signal`, `oklch(87.5% 0.218 155)`): the square hung in the index's margin beside the current route's section (and, in a post's StateMachine figure, beside the state the phone is on); the sound lamp when sound is on; focus rings; the caret; `accent-color`. Never type, never a fill larger than 8px. Only 1.2:1 on paper by luminance; its saturation is what carries it.

### Neutral

- **Paper** (`paper`, `oklch(96.4% 0.004 95)`): the ground of every page, the drawing's ground, the selection's text.
- **Ink 2** (`ink-2`, `oklch(45% 0.005 95)`): spec labels, captions, dates, the section number before a heading, the running head's second line. 6.7:1 on paper.
- **Hairline** (`hairline`, `oklch(84% 0.005 95)`): row rules in tables, the index and lists; the caption's rule; the scrollbar thumb. Decorative only (1.5:1); nothing reads by it alone.
- **LCD tint** (`lcd-tint`): the drawing's LCD pane at 55% over paper, the one colour in the figure.

### Named Rules

**The Power Mark Rule.** The signal colour marks state ("the phone is here", "sound is on", "focus is here"), never decoration, never text, never a region. If a second thing wants it, it doesn't get it.

**The Paper Rule.** No gradients, textures, glass or tinted panels. Ground is paper; structure is rules and space.

## Typography

**Face:** Archivo (Omnibus-Type, SIL Open Font License 1.1), a grotesque in the late-nineteenth-century lineage Akzidenz-Grotesk comes from. Self-hosted variable woff2 (weights 400–700) in `public/fonts/` in latin and latin-ext subsets, `font-display: swap`, the latin file preloaded. Fallbacks: Helvetica Neue, Arial. The licence is `public/fonts/Archivo-OFL.txt`.

**Character:** firm and slightly narrow, with real ink at small sizes, so 13px spec labels and captions hold up. `tnum` is on for every spec value, date and number.

### Hierarchy

| Role                             | Size             | Line height | Steps |
| -------------------------------- | ---------------- | ----------- | ----- |
| Display, wide                    | 3.5rem           | 3.75rem     | 10    |
| Display, narrow                  | 2.5rem           | 3rem        | 8     |
| Heading                          | 1.5rem           | 1.875rem    | 5     |
| Standfirst                       | 1.25rem          | 1.875rem    | 5     |
| Reading                          | 1.0625rem        | 1.875rem    | 5     |
| Body and entry titles            | 1rem / 1.0625rem | 1.5rem      | 4     |
| Labels, captions and code blocks | 0.8125rem        | 1.125rem    | 3     |

Weights step 400 → 500 (index links) → 600 (headings, labels) → 650 (the current page in the index). Headings and prose inherit `text-wrap: pretty` where supported and otherwise use browser defaults.

### Named Rules

**The One Face Rule.** Archivo for everything on the catalogue, including the drawing's lettering (the SVG inherits the page's font). No monospace costume, no second family. The one exception is code in a post (code blocks and inline code), set in the system's monospace (`ui-monospace`, no web font) because code's alignment depends on it.

## Layout

The Müller-Brockmann grid uses a **0.375rem step**, one quarter of the 1.5rem body line. At a 16px root, the step is 6px. Set line heights, vertical gaps, and block padding in whole steps using `packages/ui/src/tokens/rhythm.stylex.ts`. Paint horizontal hairlines inside the box to keep their thickness from adding to row heights. Inline code inherits the surrounding line height.

**Fields.** At 900px and above, phone pages use three columns: the 11rem index, the handset stage, and the remaining space for the main field. The running head spans all columns and uses their edges. Posts, catalogue experiments and error pages use the same index field and start the main field at the second column. The colophon uses the index field. Margins and gutters come from the shared UI page tokens. At 899px and below, the catalogue uses one column with 1.25rem margins. The index folds into the running head. A post's details precede its title. The spread reads up to 32rem, section pages up to 42rem, and prose and its figures up to 68ch.

**Field tops.** Align the first line's capital edge across neighbouring columns. The headline, first sidebar label and post's back link use `text-box-trim` at the start of the line. The heading restores Archivo's trimmed space below its last line so the next block keeps the rhythm. The exhibit is positioned so the handset starts on the same field line. Ordinary rows use the selected line heights and align adjacent values on their text baseline.

**Artwork.** The stage remains `min(100svh − 10rem, real size)` on desktop. The phone has a physical fit and the 3D canvas overscans the stage. On narrow screens, the space below the exhibit absorbs its fractional height. Supporting browsers round post figure surrounds up to the next step and leave the art at its intrinsic size. The dark full-bleed experiment chrome uses the same rem rhythm around each experiment's own interactive canvas.

**Inspect the grid.** Add `?grid` to a site URL on the development server. The overlay marks horizontal steps from the top of the page and draws the current column fields. Remove the query parameter to dismiss it. The production build omits the overlay.

## Elevation & Depth

Flat paper, one shadow: the phone's, a soft blurred handset shape in `oklch(21% 0.004 95 / 0.28)` like a product photographed on a sheet. It is absent while the phone is a drawing and grows as it forms and lifts (PhoneSlot sets `--phone-rest` and `--phone-leap`). Nothing else casts a shadow, lifts on hover or glows.

## Shapes

Rectangles and rules. Corners are square except keycaps (3px) and the strip's button (2px). The sound lamp is a round 8px lamp, ringed in ink when off and filled signal when on.

## Components

### Running head

The name (Label, links home) over the index column and "Software Engineer, Atlanta" (Ink 2) over the rest, closed by a 1px ink rule. On narrow screens they sit at either end of one line.

### Index (contents)

`nav` labelled "Contents": an ordered list of every section, always present, rendered on the server, plain links in tab order. Each row: the menu number (tabular, Ink 2) in a 1.75rem column, the label (500), a hairline under it. The first row starts on the same capital line as the main heading. The current route is `aria-current="page"` and 650. The current route's section gets a 7px signal square hung 1rem into the margin; scrolling the phone's menu past a section doesn't move it, entering one does. On narrow screens the same list folds into the running head as a "Contents" disclosure, dropping over the page beneath the head's rule.

### Exhibit and figure caption

The phone's stage, then a caption under a hairline, as wide as the stage: on `/`, "**Fig. 1** Nokia 3310, front. 113 × 48 × 22 mm, 133 g. Shown at about actual size."; beside a page, "The phone at About. [C] goes back to the menu."

### Spread

The highlighted section's menu number and name (Display), its summary (Standfirst), its spec sheet, and a link to the section ("About →"). At standby it is the introduction: the name, the tagline and the phone's spec sheet, with the live stats as its last rows. It changes as the carousel moves.

### Spec sheet

`dl`: an ink rule, then rows of label (Caption, Ink 2, 6–10rem column) and value (Body, tabular), each closed by a hairline. Used for specs, About's Work and Projects (each sheet titled by a Label above its rule, the entry's name linking to where it lives), Contact's links, Chat's contacts and the key guide.

### Section page

Heading and standfirst, then the reading column: paragraphs; lists as hairline-ruled rows; entries (Writing, Experiments) as rows with the title and its date (tabular, Ink 2, right-aligned) above the body, with the link inline at its end.

### Key guide

The game pages: heading, standfirst, a spec sheet whose labels are keycaps (`kbd`: 1px ink border, 3px corners, Label), then the section's specs.

### Colophon

Under a hairline: the **sound switch** (`role="switch"`, labelled "Sound", the lamp and "On"/"Off"; persisted), then the emulator and source links.

### Reading layout (posts)

`/writing/<slug>` (`src/features/writing/PostPage.tsx`): the running head, then two columns: the **index column** (11rem, sticky) holds "← Writing" (back to the list), the post's details as a spec sheet (Published and Updated as `<time>`, Reading in minutes) and its contents ("On this page": the `##`/`###` headings as links, the one being read at 650, a rail filling in ink down to it); the **main column** holds the title (Display), the summary (Standfirst) and the body. No phone docks here (D10). The body is one 68ch measure at the Reading size: paragraphs, square-bulleted lists, `h2`s opened by an ink rule (1.5rem, 600), and code blocks between an ink rule and a hairline on paper, highlighted at build time by Shiki in ink and Ink 2 only (bold keywords and names, italic comments; `code-theme.ts`). Narrow screens: one column, the details as a wrapped line above the title.

### Figures (posts)

A figure takes the measure: the exhibit, then the caption under a hairline, "**Fig. n**" numbered down the post by a CSS counter (no rule over it). The frame, caption and controls follow the catalogue; a phone figure's keys are the technical drawing's own (its line and print, filled ink while held, a signal outline on keyboard focus), under the LCD or, `sideBySide`, beside it; a figure's choices are set like the index (a rule over each, the chosen one ruled in ink at 650); the subject keeps its own look: the LCD in the 3310's green-grey (`#c7f0d8`, pixels `#43523d`) in a dark surround, at native 84×48 scaled with `image-rendering: pixelated`. The StateMachine's tree is drawn like the index (menu numbers in tabular Ink 2, hairline rails); the state the phone is on gets the signal square, the screens above it go ink. Phone figures and the 3D phone load as they near the screen; before that (and on the server) the LCD is a blank pane and the reveal is the drawing.

### Technical drawing (the reveal's first frame)

`@heywood.dev/phone-3d/sketch`: the 3310's front elevation traced from the model. A 1.5px contour, 0.8px detail lines, 0.6px shading lines down the right side (away from the light) and dimension lines, all fixed in screen pixels at any scale (`vector-effect: non-scaling-stroke`); filled arrowheads; the height (113) and width (48) set in the page's font on paper knock-outs; key legends in Archivo. Its LCD shows "Loading…" over a ten-segment bar as the page, three.js, the firmware and the model arrive, or "Can't switch on. Reload to try again" when WebGL or the model fails, and the page works around it. The emulator draws it light on its dark stage (`ink`/`paper` props).

### Spec callouts (off)

`Nokia3310Callouts` draws leader lines from the formed phone's display, Navi key, C key and keypad to labels beside it. `SPEC_CALLOUTS` in `routes/_home/route.tsx` is **false**: in the browser the labels run into the spread and the key guide and repeat what the caption and the drawing's dimensions already say.

## Motion

- **The reveal** (the one authored moment): the drawing's rule sweeps top to bottom over 650ms (ease-in-out) while the 3D phone pitches up and leaps off the page from 100ms (`formPose`, 1.6s), then settles. Under reduced motion it jumps to the formed phone.
- **The spread turning**: 260ms on `cubic-bezier(0.16, 1, 0.3, 1)`, from 15% opacity and 6px down. Reduced motion: a 150ms fade.
- **Docking**: the stage's size eases over 320ms on the same curve. Reduced motion: none.
- **Small states**: link underlines and the sound lamp, 150ms; a figure's key filling as it's pressed, 100ms.
- Tilting a device moves the light across the phone; the phone stays put.

## Browser surfaces

Selection is paper on ink. Focus is a 2px signal outline 3px off the element. The caret and `accent-color` are signal. Scrollbars are a hairline thumb on paper. Links carry a 1px underline at 35% ink, 0.22em below, going full ink on hover. `color-scheme: light`.

## Do's and Don'ts

### Do:

- **Do** keep the phone the exhibit: at most its real size, uncovered, top-aligned with the index and the heading.
- **Do** set every new piece of information as a spec row, a caption or a ruled list before reaching for anything else.
- **Do** use tabular figures for numbers that are data, and the phone's menu numbers for sections.
- **Do** name the visitor's keys in the phone's terms first, the keyboard's in brackets: "Select (Enter)".
- **Do** keep the index plain links, server-rendered and first in tab order after the running head.

### Don't:

- **Don't** add a second accent, a second typeface, gradients, textures, glass, cards or rounded panels.
- **Don't** put a kicker or eyebrow above a heading; the section number sits beside it, in the heading.
- **Don't** animate anything else on load; the reveal is the moment.
- **Don't** turn the spec callouts on without checking they no longer meet the spread.
- **Don't** reuse the desk's or the template's old tokens (biro, laminate, sea/lagoon); they are gone.
