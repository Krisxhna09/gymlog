---
version: 1
slug: "src-client-components-authscreen-tsx"
primary_target: "src/client/components/AuthScreen.tsx"
related_targets: ["src/client/components/DashboardView.tsx","src/client/App.tsx"]
---

## Scope

Landing (signed-out AuthScreen, Persuade) and Home (DashboardView inside the app shell, Operate). Audience: serious lifters. Action: create an account or sign in, in place. Proof: real product capabilities and a labelled demo record; no prices, testimonials or user counts.

## Direction contract

THESIS: Gymlog is a calibrated instrument. One graduated beam reads bodyweight and bar load together. Refuses the dark-neon fitness hero and the split hero with phone mockup.

OWN-WORLD: Cool white enamel ground (#eceff1 family), nickel-grey rules, engraved near-black ink, one signal-red pointer used only for "now / primary action", deep enamel green for "balanced / logged". Hairline ruled grid at the beam's graduation pitch. Wide engraved caps for the maker's plate and headlines, condensed tabular numerals for every reading. Panels are enamel plates with a 1px nickel border and a soft offset shadow, square-ish 6px corners.

STORY: The visitor sees their two numbers living on one beam, understands body and training are tracked together with reminders keeping the record complete, believes it is a precise tool, and creates an account without scrolling.

FIRST VIEWPORT: Maker's plate brand bar top. Full-width engraved beam (flat ink on white enamel, drawn in CSS so readings stay legible at every width; never wraps, scales) with two poises: bodyweight and top lift from a labelled demo record, red pointer at the right. Below the beam, left: headline at ~4.5rem and one paragraph; right: the sign-in/create form on an enamel plate, primary red submit. Mobile: beam on top scaled, form directly under the headline.

FORM: Beam Scale, candidate 3 of my grounded list. seed:ada46a1733375820

Signature interaction: poises slide into position once on load (from zero mark), with readouts counting; reduced motion shows the final state. Recency ink: newest rows darkest. Missed weigh-in days shown as tagged gaps.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
