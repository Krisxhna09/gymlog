---
name: Gymlog
description: Body and strength record, read off one calibrated beam scale in black enamel.
colors:
  enamel: "#0a0b0c"
  plate: "#131517"
  plate-raised: "#1a1d20"
  plate-sunk: "#0d0e10"
  beam-face: "#050607"
  nickel-1: "#17191c"
  nickel-2: "#3a3f45"
  nickel-3: "#5d656d"
  rule: "#24272b"
  rule-strong: "#33373c"
  ink: "#eef0f2"
  ink-2: "#c4c9ce"
  ink-3: "#9aa1a8"
  ink-4: "#80878e"
  on-ink: "#0b0c0e"
  poise-steel: "#c9ced3"
  glass-tint: "rgba(255, 255, 255, 0.055)"
  milk-glass: "rgba(232, 235, 238, 0.9)"
  signal: "#e5493b"
  signal-text: "#ff8f84"
  signal-fill: "#b3261e"
  signal-tint: "rgba(229, 73, 59, 0.12)"
typography:
  display:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "clamp(2rem, 3.9vw, 3.5rem)"
    fontWeight: 640
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 125"
  headline:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "clamp(1.45rem, 2.4vw, 2rem)"
    fontWeight: 640
    lineHeight: 1.05
    letterSpacing: "0em"
    fontVariation: "'wdth' 125"
  brand:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.08em"
    fontVariation: "'wdth' 125"
  title:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 115"
  body:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
    fontVariation: "'wdth' 100"
  plate-label:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 700
    letterSpacing: "0.1em"
    fontVariation: "'wdth' 112"
  label:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 650
    letterSpacing: "0.09em"
  reading:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "2.1rem"
    fontWeight: 650
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 72"
  reading-inline:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontWeight: 560
    letterSpacing: "0.005em"
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 78"
rounded:
  hair: "2px"
  tag: "3px"
  md: "8px"
  lg: "8px"
  pill: "999px"
spacing:
  2xs: "4px"
  xs: "8px"
  sm: "14px"
  md: "20px"
  lg: "28px"
components:
  button-primary:
    backgroundColor: "{colors.milk-glass}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.pill}"
    padding: "10px 18px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "rgba(244, 246, 248, 0.95)"
  button-secondary:
    backgroundColor: "{colors.glass-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "10px 18px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "rgba(255, 255, 255, 0.09)"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "10px 18px"
  button-ghost-hover:
    backgroundColor: "rgba(255, 255, 255, 0.07)"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "rgba(229, 73, 59, 0.1)"
    textColor: "{colors.signal-text}"
    rounded: "{rounded.pill}"
    padding: "10px 18px"
  button-icon:
    backgroundColor: "{colors.glass-tint}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    size: "38px"
  chip:
    backgroundColor: "{colors.glass-tint}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "6px 13px"
  chip-active:
    backgroundColor: "{colors.milk-glass}"
    textColor: "{colors.on-ink}"
  segmented-tabs:
    backgroundColor: "{colors.plate-sunk}"
    textColor: "{colors.ink-3}"
    rounded: "{rounded.pill}"
    padding: "4px"
  input:
    backgroundColor: "{colors.plate-sunk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  plate:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.lg}"
    padding: "20px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.ink-3}"
    rounded: "{rounded.pill}"
    padding: "9px 14px"
  nav-item-active:
    backgroundColor: "rgba(255, 255, 255, 0.075)"
    textColor: "{colors.ink}"
  mobile-dock:
    backgroundColor: "rgba(24, 26, 29, 0.58)"
    rounded: "{rounded.pill}"
    padding: "5px"
  badge:
    rounded: "{rounded.tag}"
    padding: "3px 8px"
    typography: "{typography.label}"
  poise-reading:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.tag}"
    padding: "5px 9px"
---

# Design System: Gymlog

## Overview

**Creative North Star: "The Black Enamel Beam Scale"**

Gymlog is drawn as a physician's beam scale finished in black enamel. The ground is near-black enamel, panels are graphite plates bolted onto it, rules are nickel-grey hairlines, and every mark is white-filled engraving. The signature object is a graduated beam drawn in CSS: bodyweight and bar load sit as steel poises on parallel scales, and a pointer loop on the right carries the one red needle, level when today is logged and tipped when the weigh-in is due. Hierarchy comes entirely from grey steps; there is no category hue anywhere in the world.

The controls are a second material laid over the instrument: liquid glass. Every button, chip, icon button, the account switch's lens, the active nav item and the mobile dock are glass capsules with a gradient rim, a frosted backdrop and a sheen that follows the pointer. The primary action is milk glass, bright and opaque with dark text; ghost actions are bare until reached for. In Chromium the glass also refracts what sits behind it through an SVG displacement lens; other browsers keep the frosted glass. A press squeezes the capsule.

The density is that of a measuring tool: hairline rules, ruled table rows, tight uppercase labels and big condensed numbers. Motion is a single grammar: on load the poises settle and readouts count up; as the page scrolls each section and card rises into focus (slides up, fades in, sharpens from blur) in reading order. The world is dark only (`color-scheme: dark`, theme-color enamel). It rejects the dark-neon fitness hero and the split hero with a phone mockup.

**Key Characteristics:**
- Black enamel ground, graphite plates, nickel hairlines, white-filled engraving in four grey steps.
- One red: the beam needle, the today mark, and errors. Status is shown without hue.
- Liquid-glass capsules for every control; milk glass for the primary; machined 8px plates for everything else.
- One type family, three widths: wide engraved caps, normal prose, condensed tabular readings.
- The beam scale as the signature, reused on landing and Home.
- Scroll reveals that rise, fade and sharpen in reading order; reduced motion keeps only the fade.

## Colors

A colorless instrument: black, graphite and grey carry everything, and one red appears only where something is pointed at or wrong.

### Primary
- **Needle Red** (signal): the beam needle, the BrandMark needle, the today cell's doubled ring and the today legend swatch. Nowhere else outside errors.
- **Error Red family**: **Readable Red** (signal-text) for error and danger text; **Red Wash** (signal-tint) with a half-strength red border behind error alerts and error badges; **Deep Red** (signal-fill) as the solid ground of an error toast with white text. The danger button is red-washed glass with a red rim.

### Neutral
- **Black Enamel** (enamel): the page ground everywhere, the scrollbar track, the browser theme color, and (at 72% with a 16px blur) the sticky topbar.
- **Graphite Plate** (plate): cards, reading plate, readings strip, form plate, record plate.
- **Raised Plate** (plate-raised): popovers, toasts, the active unit card, the empty poise readout, gap tags, the BrandMark tile.
- **Sunk Plate** (plate-sunk): wells that receive input or data: inputs, the segmented-tab track, the sidebar, day cells, chart frames, switch rows, unit cards.
- **Beam Face** (beam-face): the black face of the beam bar and the pointer loop only.
- **Nickel 1-3** (nickel-1, nickel-2, nickel-3): plate heads and footers (1); scrollbar thumb and switch border (2); hover borders, dashed "missing" borders, the poise hairline and link underlines (3).
- **Hairline / Strong Rule** (rule, rule-strong): row dividers and sidebar edges (rule); plate borders, section dividers and control borders (rule-strong).
- **Engraved Ink 1-4** (ink, ink-2, ink-3, ink-4): headings, readings and the major graduations; body prose, graduation numbers and secondary readings; labels, meta, captions and minor graduations; placeholders only.
- **Dark Ink** (on-ink): text on any light fill (milk glass, poise readout, solid badges, selection).
- **Poise Steel** (poise-steel): the poise bodies on the beam.
- **Glass Tint** (glass-tint) and **Milk Glass** (milk-glass): the fills of clear and primary glass capsules. Both are translucent by design.

### Named Rules
**The One Needle Rule.** Red means "the needle points here" (the pointer, today) or "this went wrong" (errors, destructive actions). Never red for a primary action, a heading, decoration or a category.

**The Grey Steps Carry It Rule.** Hierarchy is built from the four ink steps and two rule weights. Selected and active states brighten (ink instead of ink-3, milk glass instead of clear glass); they never change hue.

**The Status Without Hue Rule.** Logged reads as a solid fill (solid ink badge, filled trained tick, solid poise); missed reads as hatching (a 135deg 1.5px stripe at 12% ink every 6px, with a dashed nickel-3 border). No green, amber or blue status colors exist.

**The Recency Ink Rule.** In a record list the newest row prints in full ink and older rows step down to ink-2 and ink-3. Recency is ink weight, not badges.

## Typography

**Display Font:** Archivo Variable at width 125% (with Archivo, system-ui)
**Body Font:** Archivo Variable at width 100%
**Label/Mono Font:** Archivo Variable at width 72-78% with tabular numerals (no separate monospace)

**Character:** One grotesque stretched three ways through its `wdth` axis, like the engraving, the instructions and the dial of one instrument. Wide caps read as stamped into a maker's plate; condensed numerals read like a printed scale.

### Hierarchy
- **Display** (640, clamp(2rem, 3.9vw, 3.5rem), 1, wide, uppercase, max 15ch): the landing headline only.
- **Headline** (640, clamp(1.45rem, 2.4vw, 2rem), 1.05, wide, uppercase, max 18ch): landing section heads; the closing call at clamp(1.35rem, 2.3vw, 1.85rem).
- **Brand** (800, 1.05rem, wide, 0.08em): GYMLOG on the maker's plate; tagline beneath at 0.7rem / 500 / 90% width, uppercase ink-3.
- **Title** (700, 1.3-1.35rem, width 112-115%, -0.02em): topbar page title, reading-plate head, auth plate title; card titles at 1.02rem / 110%.
- **Body** (400, 15px, 1.5): prose; landing lede at 1.08rem / 1.55 within 54ch, section prose within 46ch.
- **Plate Label** (700, 0.74-0.8rem, width 112%, 0.1em, uppercase): beam row names, spec-list terms, record-plate heads.
- **Label** (650, 0.7-0.72rem, 0.09em, uppercase, ink-3): table headers, reading-cell and KPI labels, foot labels.
- **Reading** (650, 2.1rem on the Home strip, 1.9rem KPI, 1.15rem in the poise, width 72-75%, tabular): measured values. Units sit beside the number in a smaller weight-500 ink-3 `small`.
- **Reading inline** (560, width 78%, tabular): every number inside a table, input, chart axis or sentence.

### Named Rules
**The Three Widths Rule.** Width encodes role: wide is engraved identity, normal is prose, condensed is measurement. Never set prose wide or headlines condensed.

**The Every Number Is A Reading Rule.** Every measured value (load, weight, counts, deltas, times) uses condensed tabular numerals so columns align and values never jitter while counting.

## Layout

The landing is one centered column, `min(1240px, 100% - clamp(32px, 6vw, 96px))`, on plain enamel: no grid or texture on the ground. A maker's-plate header bar sits over a strong rule; the beam runs full width beneath it with a one-line caption; then a two-column hero (headline and lede left at 1.25fr, form plate right at 0.85fr, min 320px), a record section (0.8fr prose and spec list, 1.2fr record plate), a closing call and a footer. The hero and record sections end on a strong rule plus a 7px graduation band (1px ink-4 ticks every 12px at 55% opacity), the beam's own marking reused as a section close.

The app shell is a 248px sticky sunk sidebar plus a fluid main column with a sticky blurred topbar; content is capped at 1320px with `clamp(16px, 3vw, 36px)` padding and a 20px gap between plates. Home stacks the reading plate (beam over a two-cell foot: 14-day strip and weigh-in), a 4-up readings strip, then asymmetric 1.55fr / 1fr and 2-up grids.

Spacing rhythm is 4 / 8 / 14 / 20 / 28px inside components; landing section padding scales with clamp (48-120px).

Breakpoints: 1080px (4-up strips go 2-up, two-column grids stack, hero reorders to head, form, lede), 920px (sidebar removed for a floating glass dock; topbar shows the brand), 720px (beam collapses to one column with a narrower pointer, odd graduation numbers hide, day strip wraps to 7), 600px (form grids and spec lists go single column, low-priority table columns hide).

## Elevation & Depth

Two materials, two depth systems. Plates are tonal: enamel ground, graphite plate, raised and sunk plates, each with a 1px rule-strong border and a soft dark drop under a faint white top edge, so they read as machined metal on enamel. Glass sits above the plates: translucent fill, `backdrop-filter: blur(10px) saturate(170%)`, a 1px gradient rim drawn with a masked pseudo-element (bright top-left, near-clear middle, bright again bottom-right), inner highlights top and bottom, and a short dark drop. Shadows are ambient and never hard-offset.

### Shadow Vocabulary
- **Plate** (`box-shadow: 0 1px 0 rgba(255,255,255,0.045) inset, 0 2px 4px -2px rgba(0,0,0,0.6), 0 16px 32px -20px rgba(0,0,0,0.85)`): every resting plate.
- **Pop** (`box-shadow: 0 1px 0 rgba(255,255,255,0.06) inset, 0 26px 50px -22px rgba(0,0,0,0.92), 0 2px 8px rgba(0,0,0,0.5)`): the auth form plate, notification popover, toasts.
- **Glass shade** (`box-shadow: inset 0 1px 0.5px rgba(255,255,255,0.42), inset 0 -1px 0.5px rgba(255,255,255,0.1), inset 0 -10px 14px -12px rgba(255,255,255,0.2), 0 10px 22px -12px rgba(0,0,0,0.85), 0 1px 2px rgba(0,0,0,0.55)`): clear glass capsules, the segmented lens, the active nav item, ghost buttons on hover.
- **Milk glass** (`box-shadow: inset 0 1px 0.5px #fff, inset 0 -1.5px 1px rgba(0,0,0,0.16), inset 0 -12px 16px -14px rgba(0,0,0,0.4), 0 12px 26px -12px rgba(0,0,0,0.95), 0 1px 2px rgba(0,0,0,0.6)`): the primary button only.
- **Well inset** (`box-shadow: 0 1px 2px rgba(0,0,0,0.5) inset`): inputs; segmented track at `inset 0 1px 3px rgba(0,0,0,0.5)`.

### Named Rules
**The Glass Is For Hands Rule.** Glass is the material of things you press or that move over the record (buttons, chips, the switch lens, active nav, the dock). Plates, wells, tables and the beam are never glass.

**The Selected Is A Ring Rule.** Selection on a well (today's day cell, the active unit card) is a doubled 1px ring (`border-color` plus `0 0 0 1px`), ink-2 for a chosen unit and red for today; never a fill or a glow.

## Shapes

Two silhouettes. Plates and wells are machined: 8px corners on plates, inputs, alerts, toasts, chart frames and unit cards; 3px on tags, badges, poise readouts and day cells; 2px on the beam bar and poise bodies. Everything you press is a full pill (999px): buttons, icon buttons, chips, segmented tabs and their lens, nav items, the mobile dock and its buttons, the switch. Borders are 1px (1.5-2px on the beam and pointer loop). Dashed borders mean "missing": gap tags, missed day cells, the empty poise, the not-logged badge.

## Components

### Buttons
Liquid-glass capsules: a sheen gliding after the pointer, a squeeze on press.
- **Shape:** full pill (999px); 40px tall (10px 18px), large 48px (13px 24px, 1rem), small 32px (7px 13px, 0.82rem); weight 650, 0.92rem.
- **Primary:** milk glass with dark ink text, a pure-white rim fading to grey, bright radial sheen at the pointer and the Milk glass shadow. One per view.
- **Secondary:** clear glass (glass tint, rim, frosted backdrop, Glass shade) with ink text.
- **Ghost:** rim-only: transparent, faint rim, no backdrop or shadow, ink-2 text; on hover it gathers a glass tint, a brighter rim and the Glass shade.
- **Danger:** red-washed glass with a red rim and Readable Red text.
- **Icon:** 38px round clear glass in ink-2; a bare 28px variant drops the glass entirely.
- **Hover / Press / Focus:** hover raises the tint and rim brightness; press scales to 0.965 over 280ms on the expo-out curve; focus is a 2px ink outline offset 3px. Disabled is 45% opacity.
- **Refraction:** in Chromium, clear landing buttons and the segmented lens add `backdrop-filter: url(#lg-lens)`; the dock uses a wider lens. The sheen position is two registered custom properties transitioned over 420ms.

### Chips
- **Style:** small clear-glass pills (6px 13px, 0.82rem / 550, ink-2).
- **State:** selected (`aria-pressed` or `.active`) turns to milk glass with dark text.

### Cards / Containers
- **Corner Style:** 8px.
- **Background:** graphite plate; instrument heads and feet in nickel-1.
- **Shadow Strategy:** Plate shadow; the form plate uses Pop.
- **Border:** 1px rule-strong.
- **Internal Padding:** 20px (KPI 18px, form plate clamp(20px, 2.4vw, 24px)); multi-cell plates divide with internal rules, not gaps.

### Inputs / Fields
- **Style:** sunk-plate well, 1px rule-strong border, 8px corners, 10px 12px, Well inset shadow; label above at 0.8rem / 600 / ink-2; placeholder ink-4.
- **Focus:** border to ink-2 with a 3px ring at 12% ink. **Hover:** border to nickel-3.
- **Segmented switch:** a sunk pill track (4px padding) holding two text tabs; a glass lens slides under the chosen tab in 460ms on the expo-out curve while the swapped form fields fade in over 160ms.

### Navigation
- **Sidebar:** sunk plate with the maker's plate on top; pill items at 0.92rem / 550 in ink-3; hover a 4% white wash; active is a clear-glass capsule with rim and Glass shade in ink.
- **Mobile:** below 920px a floating glass capsule dock (10px from the edges, 18px blur, 58% graphite) holds five icon-over-label buttons; the active one is an inner glass pill. Press squeezes to 0.95. Toasts lift above it.

### Badges and Tags
3px corners, label type, all grey: solid ink for logged/positive, outlined ink-2 for info and neutral, hatched raised plate with a dashed nickel-3 border for missed or not-logged, red wash for errors. The **gap tag** is the hatched dashed tag for a missed weigh-in; the **sample tag** is an outlined uppercase ink-3 tag marking demo data.

### The Beam Scale (signature)
A CSS-drawn graduated beam: a 46px black bar (beam face) with a 1.5px ink-2 border, repeating-gradient ticks (major 1.5px ink, minor 1px ink-3) and condensed ink-2 numbers; a number that would sit under a poise hides. Each row carries a poise: an 18px poise-steel body with a nickel hairline, topped by a white ink readout tag whose caret points down, value in condensed tabular numerals and the unit in small grey type. An empty row shows a dashed raised readout and a faded poise. On the right a 30px pointer loop holds the red needle: level and "Logged today" when balanced, rotated -14deg over 1200ms and "Weigh-in due" when open. On first load poises slide from zero and readouts count up over 1500ms with an exponential ease-out.

### Day Strip
Fourteen 3px cells on sunk plate (day, condensed value, a 3px ink-2 tick when trained). Missed days are hatched with a dashed nickel-3 border; today carries the doubled red ring.

### Charts
A sunk-plate frame; one ink line (2.5px, round joins) over a 14%-to-0 ink area fade, dashed 10% grid lines, condensed ink-3 axis numbers, hollow sunk points that fill with ink when selected, and a dashed 32% guide at the pointer.

### Scroll Reveal
Every section and card carries `data-reveal`; an IntersectionObserver (6% threshold, bottom margin -6%) reveals each once. Elements arriving together are ordered top to bottom then left to right (rows within 24px count as one line) and staggered by slot, capped at slot 3 so a jump never queues for seconds. Landing: 24px rise, 5px blur, 620ms, 55ms step. Home: 18px rise, 6px blur, 600ms, 70ms step, and content already on screen when you return to the tab appears at rest. Opacity runs at 75% and blur at 80% of the duration, all on the expo-out curve. Content is visible by default and in print; the hidden state is armed only when the observer exists.

### Maker's Plate (brand)
The BrandMark glyph (a raised-plate tile with an ink beam, ink-3 poise, ink loop and red needle) beside GYMLOG in the Brand style, with the tagline beneath.

## Do's and Don'ts

### Do:
- **Do** keep the world black and grey: enamel ground, graphite plates, the four ink steps; red only on the needle, the today mark and errors.
- **Do** show status without hue: solid for logged, hatching plus a dashed border for missed.
- **Do** make every pressable control a liquid-glass pill with the gradient rim, pointer sheen and a 0.965 press squeeze; milk glass for the one primary, rim-only ghost for quiet actions.
- **Do** keep plates machined: graphite fill, 1px rule-strong border, 8px corners, the Plate shadow.
- **Do** set every measured number in condensed (72-78% width) tabular Archivo at 560-650, with the unit in smaller ink-3 type.
- **Do** give new sections and cards `data-reveal` so they rise in reading order with the surface's reveal timing.
- **Do** honor reduced motion: reveals become opacity-only (380ms, 40ms step), the segmented lens, tab labels and needle snap, glass loses its squeeze, poises show their final reading, and the spinner slows to 1.6s.
- **Do** reuse the beam scale wherever bodyweight and training load are read together.

### Don't:
- **Don't** add a light theme, a second hue, neon accents, or a dark-neon fitness hero.
- **Don't** use a split hero with a phone mockup.
- **Don't** use red for a primary button, a heading, decoration or a status category.
- **Don't** put a grid, texture or gradient on the page ground; the beam (and its band closing a landing section) is the only graduated marking.
- **Don't** make plates, wells, tables or the beam out of glass, and don't give glass a hard-offset shadow or a colored glow.
- **Don't** round plates beyond 8px or square off controls; plates are machined, controls are pills.
- **Don't** introduce a second typeface or a separate monospace; widths of Archivo do all roles.
- **Don't** fabricate social proof, user counts or prices; demo data is always labelled with a sample tag.
- **Don't** reference the legacy `--accent-*`, `--bg-*`, `--text-*` aliases in new work; they remain only so the not-yet-redesigned views keep rendering, and they map onto the grey tokens above.
