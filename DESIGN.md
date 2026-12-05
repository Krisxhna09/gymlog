---
name: Gymlog
description: Body and strength record, read off one calibrated beam scale.
colors:
  enamel: "#eceff1"
  plate: "#f8f9fa"
  plate-sunk: "#e3e7ea"
  well-white: "#ffffff"
  nickel-1: "#f3f5f6"
  nickel-2: "#c9cfd4"
  nickel-3: "#9aa3aa"
  rule: "#d3d9dd"
  rule-strong: "#b3bbc1"
  ink: "#15191d"
  ink-2: "#3c444c"
  ink-3: "#5a636b"
  ink-4: "#7d868e"
  signal: "#c42a1f"
  signal-hover: "#a92117"
  signal-tint: "#f7e3e0"
  balanced: "#23664f"
  balanced-tint: "#dcebe4"
  caution: "#8a5200"
  caution-tint: "#f4e8d4"
  steel: "#245a7a"
  steel-tint: "#dde9f0"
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
  sm: "4px"
  md: "6px"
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
    backgroundColor: "{colors.signal}"
    textColor: "{colors.well-white}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.signal-hover}"
  button-secondary:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-secondary-hover:
    backgroundColor: "{colors.well-white}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-ghost-hover:
    backgroundColor: "{colors.plate-sunk}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.signal-tint}"
    textColor: "{colors.signal}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  input:
    backgroundColor: "{colors.well-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  plate:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.lg}"
    padding: "20px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.md}"
    padding: "9px 10px"
  nav-item-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.well-white}"
  chip:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.sm}"
    padding: "6px 11px"
  chip-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.well-white}"
  badge:
    rounded: "{rounded.tag}"
    padding: "3px 8px"
    typography: "{typography.label}"
  poise-reading:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.well-white}"
    rounded: "{rounded.tag}"
    padding: "5px 9px"
---

# Design System: Gymlog

## Overview

**Creative North Star: "The Calibrated Beam Scale"**

Gymlog is drawn as a physician's beam scale: cool white enamel, nickel rules, engraved near-black ink, and one red balance pointer. Every surface reads like part of the same instrument. The signature object is a graduated beam drawn in CSS, on which bodyweight and bar load sit as poises on parallel scales, with a pointer loop on the right that reads "balanced" (green) or "open" (red). Panels are enamel plates bolted onto that ground, carrying readings in condensed tabular numerals and maker's-plate labels in wide engraved caps.

The density is that of a measuring tool: hairline rules, ruled table rows, tight readable labels and large numbers. Decoration comes from the instrument's own grammar (graduation ticks, ruled grids at the beam's pitch, recency ink on records, dashed caution tags for missed days), never from gradients, glow, or imagery. It is a light world only (`color-scheme: light`), and it rejects the dark-neon fitness hero and the split hero with a phone mockup.

One variable family, Archivo, does all the typographic work through its width axis: wide (125%) for engraved headlines and the maker's plate, normal (100%) for prose, condensed (72-78%) for every measured number.

**Key Characteristics:**
- White enamel ground with nickel hairlines and engraved ink; one red signal.
- The beam scale as the signature component, reused on landing and home.
- One type family, three widths: wide caps, normal prose, condensed tabular readings.
- Enamel plates with a 1px nickel border and a soft, offset, inset-highlighted shadow.
- Instrument-native ornament only: ticks, ruled grids, graduation bands.

## Colors

A cool, low-chroma enamel-and-nickel palette carried by ink, with saturated color reserved for signals that mean something.

### Primary
- **Balance-Pointer Red** (signal): the needle, the primary submit, the "now" state (today's cell when a weigh-in is missing), unread notifications, the caret, the spinner's leading edge. Hover deepens to **Pressed Red** (signal-hover); **Red Wash** (signal-tint) backs error alerts and the danger button.

### Secondary
- **Enamel Green** (balanced): "balanced / logged". The pointer label in its balanced state, checkmarks on proof lines, the on-state of switches. **Green Wash** (balanced-tint) backs success badges.

### Tertiary
- **Brass Caution** (caution) with **Caution Wash** (caution-tint): missed weigh-in days, gap tags, warning alerts and badges.
- **Gauge Steel** (steel) with **Steel Wash** (steel-tint): informational badges and alerts only.

### Neutral
- **White Enamel** (enamel): the page ground everywhere, including scrollbar track and the sticky topbar (at 94% opacity with blur).
- **Enamel Plate** (plate): cards, sidebar, form plate, readings strip, dock.
- **Sunk Plate** (plate-sunk): segmented-tab wells, hover fill for ghost and nav items, empty poise.
- **Well White** (well-white): wells that receive input or data: inputs, the beam bar, chart frames, switch rows, unit cards, notification items. Also the text color on ink and red.
- **Nickel 1-3** (nickel-1, nickel-2, nickel-3): plate heads and footers (1), scrollbar thumb and poise hairline (2), the hover border and the hero-plate border (3).
- **Hairline / Strong Rule** (rule, rule-strong): row dividers (rule); plate borders, section dividers, control borders (rule-strong).
- **Engraved Ink 1-4** (ink, ink-2, ink-3, ink-4): headings and readings; body prose and secondary readings; labels, meta, captions; placeholders only.

### Named Rules
**The One Pointer Rule.** Signal red means "now" or "the primary action" and nothing else. One red primary button per view; never red for decoration, headings, or category color.

**The Ink Carries It Rule.** Hierarchy is built from the four ink steps and the rule weights, not from color. Active navigation and selected chips invert to solid ink on white, not to red.

**The Recency Ink Rule.** In a record list the newest row prints in full ink and older rows step down through ink-2 to ink-3. Recency is shown by ink weight, not badges.

## Typography

**Display Font:** Archivo Variable at width 125% (with Archivo, system-ui)
**Body Font:** Archivo Variable at width 100%
**Label/Mono Font:** Archivo Variable at width 72-78% with tabular numerals (no separate monospace)

**Character:** One grotesque stretched three ways, like the engraving, the instructions, and the dial of one instrument. Wide caps feel stamped into a maker's plate; condensed numerals read like a printed scale.

### Hierarchy
- **Display** (640, clamp(2rem, 3.9vw, 3.5rem), 1, wide, uppercase, max 15ch): landing headline only.
- **Headline** (640, clamp(1.45rem, 2.4vw, 2rem), 1.05, wide, uppercase, max 18ch): landing section heads and the closing call.
- **Title** (700, 1.3-1.35rem, width 110-115%, -0.02em): topbar page title, reading-plate head, auth plate title; card titles at 1.02rem.
- **Body** (400, 15px, 1.5): prose; landing lede at 1.08rem / 1.55 within 54ch, section prose within 46ch.
- **Plate Label** (700, 0.74-0.78rem, width 112%, 0.1em, uppercase): beam row names, spec-list terms, record-plate heads.
- **Label** (650, 0.7-0.72rem, 0.09em, uppercase, ink-3): table headers, reading-cell and KPI labels, foot labels.
- **Reading** (650, 2.1rem on home strip, 1.9rem KPI, width 72-75%, tabular): measured values. Units sit in a smaller weight-500 ink-3 `small` beside the number.
- **Reading inline** (560, width 78%, tabular): any number inside a table, input, or sentence (`.num` / `.mono`).

### Named Rules
**The Three Widths Rule.** Width encodes role: wide is engraved identity, normal is prose, condensed is measurement. Never set prose wide or headlines condensed.

**The Every Number Is A Reading Rule.** Every measured value (load, weight, date counts, deltas) uses condensed tabular numerals so columns align and values never jitter while counting.

## Layout

The landing is a single centered column, `min(1240px, 100% - clamp(32px, 6vw, 96px))`, on a hairline ruled grid (60px major, 12px minor lines in 5% / 2.2% ink) that matches the beam's graduation pitch. The beam runs full width at the top; below it a two-column hero (headline and lede left at 1.25fr, form plate right at 0.85fr, min 320px). Sections are divided by strong rules and close with a 7px graduation band (1px ink-3 ticks every 12px at 60% opacity).

The app shell is a 248px sticky plate sidebar plus a fluid main column with a sticky blurred topbar; content is capped at 1320px with `clamp(16px, 3vw, 36px)` padding and a 20px vertical gap between plates. Grids are 4-up readings, 2-up, or asymmetric 1.55fr / 1fr.

Spacing rhythm is 4 / 8 / 14 / 20 / 28px for component internals; section padding scales with clamp (56-120px on landing).

Breakpoints: 1080px (4-up strips go 2-up, all two-column grids stack, hero reorders to head, form, lede), 920px (sidebar removed for a fixed 5-button bottom dock; topbar shows the brand), 720px (beam collapses to one column with a narrower pointer, odd graduation numbers hide, day strip wraps to 7), 600px (form grids and spec lists go single column).

## Elevation & Depth

A hybrid: depth is mostly tonal (enamel ground, plate, sunk well, white well) and every plate also carries one soft offset shadow with a white inset top edge, so plates read as stamped metal resting on enamel. Shadows are ambient, never structural, and never hard-offset.

### Shadow Vocabulary
- **Plate** (`box-shadow: 0 1px 0 rgba(255,255,255,0.9) inset, 0 2px 4px -2px rgba(21,25,29,0.12), 0 12px 24px -16px rgba(21,25,29,0.22)`): every resting plate: cards, reading plate, readings strip, record plate.
- **Pop** (`box-shadow: 0 18px 40px -18px rgba(21,25,29,0.35), 0 2px 6px rgba(21,25,29,0.08)`): things lifted above the plates: the auth form plate, notification popover, toasts.
- **Well inset** (`box-shadow: 0 1px 2px rgba(21,25,29,0.06) inset`): inputs.
- **Primary press** (`box-shadow: 0 1px 0 rgba(255,255,255,0.2) inset, 0 2px 6px -2px rgba(196,42,31,0.5)`): the red primary button only.

### Named Rules
**The Selected Is A Ring Rule.** Selection on wells (today's day cell, active unit card) is a doubled 1px ink ring (`border-color` plus `0 0 0 1px` shadow), not a fill or a glow; red ring when today is a missed weigh-in.

## Shapes

Square-ish and machined. Controls (buttons, inputs, tabs, nav items, alerts) use 6px corners; plates and popovers 8px; chips and inner tab buttons 4px; tags, badges, poise readouts and day cells 3px; the beam bar and poise body 2px. Fully round (999px) only for switches, the spinner, and notification counts. Borders are always 1px (1.5-2px ink on the beam and pointer loop only). Dashed borders mean "missing": gap tags, missed days, the empty poise.

## Components

### Buttons
Tactile and short-throw: a 1px press on active, 140ms color transitions.
- **Shape:** gently squared (6px).
- **Primary:** signal red on white text with a darker red 1px border (10px 16px; 13px 22px large; 6px 11px small), weight 650.
- **Hover / Focus:** hover deepens to Pressed Red; focus is a 2px ink outline offset 2px (global).
- **Secondary:** plate with strong-rule border and a faint 1px drop; hover goes to white well with nickel-3 border.
- **Ghost:** transparent ink-2; hover fills sunk plate. **Danger:** red wash with red text.
- **Icon:** 36px square plate button with strong-rule border.

### Chips
- **Style:** plate, strong-rule border, ink-2, 4px corners, weight 550.
- **State:** hover darkens border to nickel-3; selected (`aria-pressed`) inverts to solid ink with white text.

### Cards / Containers
- **Corner Style:** 8px.
- **Background:** plate; heads and footers of instrument plates in nickel-1.
- **Shadow Strategy:** Plate shadow (see Elevation).
- **Border:** 1px rule-strong; hero plates (reading plate, record plate, form plate) use the darker nickel-3.
- **Internal Padding:** 20px (KPI 18px); multi-cell plates divide with internal rules, not gaps.

### Inputs / Fields
- **Style:** white well, 1px strong-rule border, 6px corners, 10px 12px padding, faint inset shadow; label above at 0.8rem / 600 / ink-2.
- **Focus:** border goes to ink with a 3px ink ring at 12%.
- **Hover:** border to nickel-3. Hints at 0.78rem ink-3.
- **Segmented tabs:** a sunk well (3px padding) holding two 4px buttons; active tab is a raised plate with a 1px ring.

### Navigation
- **Sidebar:** plate column, brand mark on top above a hairline; items are 0.92rem / 550 ink-2 with ink-3 icons, 6px corners, sunk-plate hover, and solid ink with white text and icons when active.
- **Mobile:** below 920px a fixed plate dock with five icon-over-label buttons (0.7rem / 600); active is ink on sunk plate. Toasts lift above it.

### Badges and Tags
3px corners, label type. Variants are tint-on-wash with a matching mid border: green (balanced), brass (caution), steel (info), red wash (alert), neutral plate, and solid red for the single "now" badge. The **gap tag** is caution wash with a dashed brass border; the **sample tag** is an outlined uppercase ink-3 tag marking demo data.

### The Beam Scale (signature)
A CSS-drawn graduated beam: a 46px white bar with a 1.5px ink border, repeating-gradient ticks (major 1.5px ink, minor 1px ink-2) and condensed ink-2 numbers. Each row carries a poise: an 18px ink body with a nickel hairline, topped by an ink readout tag with a caret pointing down, value in condensed tabular numerals and the unit in muted small type. An empty row shows a dashed sunk readout at zero with a faded poise. On the right a 30px pointer loop holds the red needle: level for "balanced" (green label), rotated -14deg for "open" (red label). On first load poises slide from zero and readouts count up over 1500ms with an exponential ease-out; reduced motion shows the final state. Rows can mix units (kg body, kg bar) because each has its own graduated range.

### Day Strip
Fourteen ruled 3px cells (day of week, condensed value, a 3px ink tick when trained). Missed days are hatched caution wash with a dashed brass border; today carries the ink ring.

### Maker's Plate (brand)
The BrandMark glyph (ink tile with an enamel beam, red poise and red needle) beside GYMLOG in wide 800-weight caps at 0.08em, with the tagline in small uppercase ink-3 at 90% width.

## Do's and Don'ts

### Do:
- **Do** use signal red only for the needle, the primary action, and "now / missing today" states.
- **Do** set every measured number in condensed (72-78% width) tabular Archivo at weight 560-650, with the unit in smaller ink-3 type.
- **Do** build panels as enamel plates: plate fill, 1px rule-strong or nickel-3 border, 8px corners, the Plate shadow.
- **Do** put user input and data into white wells (inputs, beam bar, chart frames) set into plates.
- **Do** mark missing data with dashed borders and the caution wash, and selection with a doubled 1px ink ring.
- **Do** reuse the beam scale wherever bodyweight and training load are read together.
- **Do** honor `prefers-reduced-motion`: every animation and transition collapses to its final state.

### Don't:
- **Don't** add a dark theme, neon accents, or a dark fitness hero; the world is light enamel only.
- **Don't** use a split hero with a phone mockup.
- **Don't** introduce a second typeface or a separate monospace; widths of Archivo do all roles.
- **Don't** use red for headings, decoration, category color, or more than one primary button per view.
- **Don't** use hard-offset shadows, glows, or gradient fills on plates or buttons.
- **Don't** round controls beyond 6px or plates beyond 8px; pills are only for switches and counts.
- **Don't** fabricate social proof, user counts, or prices; demo data is always labelled with a sample tag.
- **Don't** reference the legacy `--accent-*`, `--bg-*`, `--text-*` aliases in new work; they exist only so not-yet-redesigned views keep rendering and map onto the tokens above.
