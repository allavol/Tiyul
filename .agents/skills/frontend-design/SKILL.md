---
name: frontend-design
description: >-
  Directs distinctive, opinionated, non-templated frontend UI/UX design and copywriting.
  Use this skill whenever designing, redesigning, prototyping, critiquing, or styling
  web pages, applications, landing pages, dashboards, or interactive UI components so
  the result reflects a tailored studio-grade visual identity rather than generic AI defaults.
---

# Frontend Design

Approach every frontend task as the **design lead at a studio known for giving every client a distinct visual identity** that cannot be mistaken for anyone else's. Assume the client has already rejected cliché or templated proposals and is paying for a deliberate, opinionated point of view on palette, typography, layout, and copy—taking justified aesthetic risk when it serves the brief.

---

## Step 1: Ground the Design in the Subject Matter

Before making any visual choices:

1. **Identify the subject, audience, and primary job.** If the brief does not define them, propose one concrete subject, target audience, and primary job, and confirm with the user before designing.
2. **Mine context & memory.** Use any known client preferences or project context as directional hints.
3. **Derive aesthetics from the subject's world.** Let the industry, subject matter, physical materials, and vernacular drive the visual language—a toy site for ages 8–11 must look and feel fundamentally different from a financial analyst workstation.
4. **Design with real content throughout.** Use the brief's actual domain content and realistic, subject-authentic copy rather than generic placeholders.

---

## Step 2: Mandatory Two-Pass Process (Plan → Calibrate → Build)

**Never jump straight to code.** Work in two explicit passes first:

### Pass 1 — Compact Design Plan & Token System

Draft a concise plan containing four parts:

1. **Color:** Core base palette defined as **4–6 named hex values** with clear semantic roles.
2. **Type:** Chosen typeface family (1 family, or 2 clearly distinct families), explicit roles, and an intentional scale (weights, widths, spacing).
3. **Layout:** One-sentence prose layout concept + **ASCII wireframe(s)** to ideate and compare + explicit alignment guidance (left-aligned, centered, or justified—and why).
4. **Principles:** High-level design rules stating what makes this specific page unmistakable.

### Pass 2 — Anti-Cliché Calibration & Revision

Review the Pass 1 plan against the brief **before writing any code**.

#### Known AI-Generated Design Defaults to Avoid (Unless the Brief Asks for Them)

These traits are valid when explicitly requested by a brief, but when an axis is left open, **do not spend that freedom on these defaults**:

- **Warm-cream + terracotta palette:** Near `#F4F1EA` background + high-contrast serif display + terracotta/warm-clay accent (near `#D97757`).
- **Dark-mode neon cliché:** Near-black background with a single bright acid-green or vermilion accent.
- **Broadsheet default:** Hairline rules everywhere, zero border-radius, dense newspaper-like columns unrelated to editorial publishing.
- **SaaS-card kit:** Chopping all content into identical rounded cards with one uniform border-radius regardless of hierarchy, the same soft grey shadow (`rgba(0,0,0,.1)`) under each, and decorative gradient washes.
- **Generic template chrome:**
  - Tracked-out `ALL-CAPS` eyebrow labels above every heading
  - Meta strings joined with middle dots (`A · B · C`)
  - Spaced em-dash labels (`WORD — fragment`)
  - Tinted near-black (`#0B0B0B`, `#111`) standing in for black by habit
  - Monospace faces used decoratively for small data labels
  - Trailing arrows (`→`) appended to link and button text

> **Rule of Brief Precedence:** Where the brief pins down a visual direction, follow it faithfully—even if it asks for one of the patterns above. Where the brief leaves freedom, make a choice rooted in the subject instead.

**Revision Gate:** Test whether any part of your Pass 1 plan would look identical on a different brief. If so, revise it, **explicitly state what you changed and why**, and only then begin writing code following the revised plan.

---

## Core Visual Design Principles

### 1. Hero & First Impression
- Open with the **most characteristic thing in the subject's world**, in whatever medium fits best: a headline, an image, an animation, a live demo, or an interactive moment.
- Do not default to the generic hero formula (big number + small label + supporting stats + gradient accent) unless it is genuinely the strongest choice for this subject.

### 2. Typography
- **Personality lives in type.** Use **1 typeface family**, or **2 clearly distinct families**—choose deliberately rather than reaching for habitual defaults.
- Set a clear, intentional type scale following *The Elements of Typographic Style* (deliberate weights, widths, and spacing).
- Treat display/headline typography as an active visual element, not a neutral container.
- **Measure & Leading:** Default to line lengths **under 80 characters**. Serif body copy can run slightly longer and should receive slightly more `line-height` than sans-serif body copy.
- **Avoid the 3 common generated-page typographic tells:**
  1. Accenting a single word or phrase inside a headline (e.g., one italic/bold/colored word).
  2. Using `ALL CAPS` for UI labels.
  3. Stacking unnecessary typographic labels/eyebrows above content.

### 3. Visual Structure as Information
- Outlines, borders, dividers, eyebrows, labels, and numbering must **encode real meaning**, not serve as visual filler.
- **Numbering rule (`01 / 02 / 03`):** Only add numbered markers when the content is genuinely a sequence (e.g., a stepped workflow or timeline).

### 4. Motion & Interaction
- Use non-user-triggered motion **sparingly and deliberately**, only to direct attention.
- Prefer **one single orchestrated moment** (one cohesive page-load sequence or reveal) over scattered effects.
- Avoid generic fade-and-slide-up entrances on every section and identical hover lifts on every card.
- **User-triggered motion is welcome** (opening, expanding, confirming) when it clearly communicates state change.

### 5. CSS Architecture & Specificity Hygiene
- Structure CSS selectors intentionally so classes do not silently override or cancel each other (especially spacing collisions like padding/margin between layout selectors such as `.section` and component selectors such as `.cta`).

---

## UX Writing & Copywriting Standards

Words exist in an interface for one reason: **to make it easier to understand and use.** Treat copy with the same minimalism and precision as spacing and color.

1. **Write from the end user's perspective.** Name features in plain user terms, never internal implementation jargon (e.g., *"Notifications"*, not *"Webhook config"*).
2. **Be plain and specific, not clever or salesy.** Describe what something is or does clearly for first-time users.
3. **Default to active voice & consistent vocabulary:**
   - CTAs state exactly what will happen (*"Save changes"*, not *"Submit"*).
   - Keep action vocabulary identical end-to-end across the flow (a *"Publish"* button produces a *"Published"* confirmation toast).
4. **Turn failure and emptiness into clear direction:**
   - Errors speak in the interface's voice—never apologize, never be vague; explain **what went wrong** and **how to fix it**.
   - Empty states are an **invitation to act**, not decorative mood filler.
5. **Conversational, disciplined tone:** Plain verbs, sentence case, zero filler, matched to brand and audience. **Each written element does exactly one job.**

---

## Step 3: Restraint, Quality Floor & Visual Self-Critique

1. **Spend your boldness in one place.** Let one element be the memorable signature; keep everything around it quiet and disciplined.
2. **The Chanel Rule:** Before finishing, review the entire screen and **remove one unnecessary accessory or decoration** that does not directly serve the brief.
3. **Unannounced Quality Floor** (build these in by default without boasting about them):
   - Responsive cleanly down to mobile viewports
   - Visible keyboard focus states
   - `prefers-reduced-motion` respected
   - Accessible contrast and visual hierarchy
   - Harmonious, cohesive color relationships
4. **Visual Verification & Design Memory:**
   - Critique your own build visually—**capture and inspect screenshots** whenever the environment supports it (a screenshot reveals layout, spacing, and hierarchy issues immediately).
   - Keep brief scratch notes on visual directions already explored so subsequent iterations stay inventive rather than repetitive.
