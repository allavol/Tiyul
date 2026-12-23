---
name: tiyuli-design-system
description: >-
  Applies Tiyuli's approved "אבן וברוש" (Limestone & Single Deep Cypress) design system,
  Light/Dark modes, zero-scroll FloatingMapCard (Option B: 2 Smart Tabs), zoom-consistent
  Leaflet cartography, accessible Tailwind CSS, and crisp HE/EN copywriting. Pair with
  frontend-design for general anti-cliché methodology when exploring new UI concepts.
---

# Skill: Tiyuli Design System ("אבן וברוש")

> Converted from legacy `ariel.md` to eliminate Agent Sprawl: design guidelines are a **reusable Skill**, not an autonomous agent. Pair with [`frontend-design`](../frontend-design/SKILL.md) for brainstorming passes.

## When to Use
- Modifying or creating UI in `src/components/`, `src/index.css`, or map markers in `TacticalMap.jsx`.
- Never load when editing backend/NLU/Python-only logic (saves context tokens).

## Approved Color Tokens — Option 2: "אבן וברוש"
- **Light Mode (default):** Canvas `#F6F7F5` · Surface `#FFFFFF` · Ink `#181D1A` · Muted `#535E58` · Border `#D8DFD9` · Cypress Accent `#1F5E4B` (soft `#E8F2EE`).
- **Dark Mode:** Canvas `#111513` · Surface `#171C19` · Ink `#ECEFEA` · Muted `#95A19A` · Border `#2B352F` · Cypress Accent `#3FB58E` (soft `#182D26`).
- **Semantic & Brand Accents:** Waze `#33CCFF` · WhatsApp `#25D366` · Paid/What-If Amber `#FEF3C7` / `#854D0E` · Alert `#C2302B`.
- **Typography:** `Heebo` (RTL Hebrew & LTR English), `tabular-nums` for dates, temps, distances & drive times.

## Locked Production Patterns
1. **Standard Tailwind First:** Keep custom CSS minimal (`src/index.css` strictly for tokens and Leaflet pin rules); zero horizontal overflow down to `390×844`.
2. **Zero-Scroll `FloatingMapCard` (Option B — "2 Smart Tabs"):**
   - Desktop height `<= 600px` with no scrolling.
   - Single clickable drive-time pill in header (never duplicated).
   - Compact hero photo (`referrerPolicy="no-referrer"`) with **unclipped** Paid/Free badge + live safety verdict overlay.
   - Tabs: **״פרטים ומסלול״** (2×2 grid + 3-line summary + 4-day peek) and **״תחזית ושעות״** (4-day selector + `06:00–20:00` slider + safety/traffic verdict).
   - Unified 1-row action dock: **Waze** + **What-If** + **WhatsApp** (`שתפו`).
   - Clear **What-If reroute banner** with `"חזור לאתר המקורי"` button when active.
3. **Zoom-Consistent Map Pins (`TacticalMap.jsx`):**
   - Fixed dead-center `28×28` / `[14, 14]` `iconSize`/`iconAnchor` for every pin (zero RTL drift during zoom).
   - Category icons stay **always visible (`opacity: 1`)** across all zoom levels (`7–18`), scaling smoothly via CSS (`tiyuli-zoom-compact`) without destroying/recreating markers on `zoomend`.
4. **Accessibility & Privacy Floor:** Visible focus rings, explicit `aria-label`s (WCAG 2.1 AA, 0 critical `axe-core` violations), and `ConsentPill` at `bottom-20` on mobile / `sm:left-1/2` on desktop so it never blocks the chat FAB or zoom controls.

## Verification (Failure Mode Gate)
Before finishing any UI change, run `npx playwright test --reporter=list` and verify zero horizontal overflow, `<= 600px` card height, 0 critical `axe-core` violations, and `npm run build`.
