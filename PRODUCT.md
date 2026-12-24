# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Two primary audiences weighted equally:
- **Israeli families & outdoor hikers** (mobile-first `390×844` and desktop): planning safe, age-appropriate weekend or same-day trips across Israel using natural Hebrew (including typos, colloquialisms, Hebrish, or indirect phrasing) — checking weather, flood/heat hazards, cellular reception, accessibility, entry fees, and sharing plans via WhatsApp.
- **AI Product / Product Management recruiters & interviewers** (desktop & mobile, Hebrew or English via `?lang=en`): evaluating real end-to-end AI orchestration, guardrails, epistemic honesty, evaluation harnesses, `$0` architecture, and product craft.

## Product Purpose
Tiyuli ("לאן נטייל?") turns messy natural-language trip requests into **safety-verified, grounded Israeli hiking recommendations** in real time on an interactive map, with zero hallucinations, zero account friction, and `$0/month` operating cost.

Success means:
- Families immediately land on a clean, usable map, find a safe site suited to their youngest hiker and real weather conditions, see honest accessibility/reception/fee facts, and act (Waze, WhatsApp share, What-If safe reroute, Been-here memory, 3-tap field report).
- Recruiters can inspect transparent AI architecture (3 true agents + focused skills), 6 automated QA suites, live real-user/tour-guide browser audits, and measured `0%` hallucination rate.

## Positioning
**Safety-first, zero-hallucination, `$0/month` grounding in verified Israeli open data** — combining:
- A strictly grounded catalog of **129 verified Israeli GIS sites** (INPA, KKL-JNF, IAA, OSM) plus **20 Safe Havens**.
- Real open government & community telemetry (`data.gov.il` active outdoor cellular antennas, OpenStreetMap explicit accessibility/hazard tags, Open-Meteo live forecasts, and CORS-free 4h official alert checks).
- Deterministic safety guardrails that refuse invented prices, invented accessibility claims (`unverified` instead of guessing from `stroller_accessible`), unapproved zones, and emergencies (immediate `100 / 101 / 102 / 112` SOS trapdoor).
- An emerging `$0` local-first community layer (explicit family memory + zero-free-text 3-tap field reports with non-stored `geo_verified` proximity check).

## Operating Context
- **Mobile & desktop web / PWA** hosted on GitHub Pages (`https://allavol.github.io/Tiyul/`), offline-resilient with Service Worker precache and graceful API fallbacks.
- **Bilingual RTL/LTR:** Hebrew (`he`, RTL default) and English (`en`, LTR via `?lang=en` or UI toggle) with zero cross-language bleed.
- **Interview / portfolio context:** Accompanied by `docs/interview-presentation.html` and automated GitHub Actions CI & cron workflows (`ci.yml`, `visual-tests.yml`, `live-alerts.yml`, `cellular-coverage.yml`, `accessibility-data.yml`).
- **First-time device load:** Must land directly on the clean initial map state with no auto-opening onboarding popup blocking the map.
- **Mobile What-If UX:** Tapping `What-If` on mobile stays on the map showing both the endangered site and nearest Safe Haven connected by a reroute line (never hijacking the screen with the full-screen chat modal).

## Capabilities and Constraints
- **Hardcoded `$0` Operating Cost:** Zero paid cloud LLMs, zero paid map keys (free OSM/Esri failover), zero billable databases (no sleeping Supabase), client-side Vite/React + free GitHub Actions cron + deploy-ready Cloudflare Workers D1 scaffold.
- **No Login / Privacy-First:** Zero mandatory accounts. Opt-in GA4 (`ConsentPill`) strictly blocked until visitor accepts, with No-PII sanitization. Field reports store zero raw GPS coordinates (boolean `geo_verified` only).
- **Zero Free Text in Community Reports:** Structured 3-tap enums only (`parking`, `water`, `trail`, `crowd`) with auto-expiring TTLs (`4h` / `48h`) and hourly rate limiting — eliminating spam and moderation overhead.
- **Strict Geographic Safety Fence:** Strictly rejects Gaza, all West Bank territories (Areas A, B, and C), closed military firing zones, and cross-border sites (shared across agent guardrails and weekly `sayari` discovery).
- **Epistemic Honesty (Zero Fabrication):**
  - Never invent NIS ticket prices (link official INPA page instead).
  - Never infer wheelchair accessibility or physical service-dog trail safety from `stroller_accessible === true` (mark missing explicit evidence as `unverified` / `לא מאומת`).
  - Distinguish legal entry rights for certified service/guide dogs (Israel's Equal Rights for Persons with Disabilities Law) from pet-dog restrictions and from unverified physical terrain hazards.
- **Explicit Memory Only:** Sites are marked visited only via explicit `"הייתי כאן ✓"` click (or explicit chat command), demoted with a tag rather than hidden, and removable individually or via one-click full reset.
- **Core Agent Architecture:** 3 true agents (`baal`, `sayari`, `auditor`) plus modular reusable skills (no agent sprawl).
- **Undecided / Deferred Facts:**
  - Live Cloudflare Worker deployment of `workers/field-reports/` (`VITE_FIELD_REPORTS_API_URL`) is scaffolded and ready, awaiting a user-owned free Cloudflare account if/when moving past `localStorage`.
  - Monolith agent refactor (`F11 #8`) is intentionally deferred; project emphasizes AI orchestration and product quality over developer refactoring.

## Brand Commitments
- **Name:** `Tiyuli` / `לאן נטייל?`
- **Voice & Terminology:** Consumer-friendly, warm, calm, plain family-oriented Hebrew and English. Avoid military/tactical jargon (`חמ"ל`, `OSINT`, `GeoGuard`, `טקטי`) on user-facing surfaces. Active, clear labels; honest error and safety direction without vague apologies.
- **Binding Constraints:** Mandatory Hebrew RTL wrapping (`<div dir="rtl">...</div>`) in docs/reports/chat; zero markdown asterisks (`*`/`**`) in chatbot responses.

## Evidence on Hand
- **Grounded site catalog:** `assets_db.json` (129 verified Israeli sites + 20 Safe Havens, 125/129 verified HTTP-200 photos, 129/129 English descriptions).
- **Official cellular antenna proximity dataset:** `src/data/cellular_coverage.json` (8,614 live records scanned from `data.gov.il`, 6,989 outdoor antennas after excluding indoor repeaters; links to `https://israelmoc.cellmaps.com/?page=Map`).
- **Verified OSM accessibility & dog-hazard dataset:** `src/data/accessibility_data.json` (13/13 Overpass batches: `yes=2`, `limited=3`, `no=5`, `unverified=119`, `disabled_parking=4`, `accessible_toilets=7`, `surface=71`, `dog_hazards=62`; live `data.gov.il` probe verified no national INPA trail accessibility CSV exists).
- **Official live alert health feed:** `public/live_alerts.json` (refreshed every 4h by `.github/workflows/live-alerts.yml`).
- **Quality & evaluation suites:** Python (`41/41`), Vitest (`247/247`), Resilience (`65/65`), Bodki v2 (`100/100`, 18 personas / 60 turns), Playwright E2E (`24/24` desktop + `390×844` mobile + axe-core WCAG 2.1 AA), and Tour Guide Field Audit (`npm run explore:guide`, `100/100` across 18 guide checks).
- **Portfolio deck:** `docs/interview-presentation.html`.
- **Absences not to fabricate:** Exact NIS ticket prices for paid sites; real-time cellular dBm signal bars; unverified wheelchair/slope/handrail specs for the 119 `unverified` sites; real-time ranger closures where official sites block automated scraping.

## Product Principles
1. **Safety & honesty over completeness:** Saying `"לא מאומת"` or `"אין לי נתון"` beats guessing — especially for child ages, flash floods, heat, wheelchair access, and service-dog trail hazards.
2. **Map-first clarity, zero window clutter:** The map is the primary stage on both desktop and mobile; never pile popups, consent pills, cards, or chat drawers on top of each other.
3. **Zero-cost resilience by default:** Every critical flow must keep working free and gracefully degrade offline (deterministic NLU, cached forecasts, bundled datasets, local-first storage).
4. **Actionable, zero-friction journeys:** Plain natural language (typos/slang/Hebrish welcome), 3-tap structured community inputs, one-tap Waze/WhatsApp/What-If, no forced signup.
5. **Measured AI, not vibes:** Every bug caught in live exploration becomes a permanent GitHub issue and automated regression test, with `Estimation` vs `Actual` tracked transparently.

## Accessibility & Inclusion
- **Required standard:** WCAG 2.1 AA (verified automatically via `@axe-core/playwright` — 0 critical violations in both Hebrew RTL and English LTR).
- **Mobility & special-needs honesty:** Distinguish stroller access from verified wheelchair access; expose verified disabled parking, accessible toilets, surface types, and terrain hazards (`steps`, `ladder`, `cliff`).
- **Service & guide dogs:** Explicitly cite legal entry rights under Israel's Equal Rights for Persons with Disabilities Law while warning about unverified physical trail hazards.
- **Keyboard & focus:** Full `Escape` handling closes only the topmost dialog (`capture` phase + `stopImmediatePropagation`) without dismissing the underlying site card.
