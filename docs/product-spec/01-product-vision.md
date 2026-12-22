# Phase 1: Product Vision — Tiyuli ("לאן נטייל?")

**Status:** Locked (Gate 1 Approved with Revision `D-014`)  
**Date:** 2026-12-22  
**Owner:** Founder / AI Product Builder  
**Language Policy:** English portfolio & engineering documentation; **Hebrew (RTL)** primary consumer UI (`dir="rtl"`, `lang="he"`) **plus an English UI / Recruiter Demo toggle (`en`, `dir="ltr"`)** so global LinkedIn recruiters can evaluate the live app effortlessly (`D-014`).

---

## 1. Problem Statement
Israeli families and weekend hikers face fragmented, static trip-planning tools (Google Maps, blogs, INPA announcements, separate weather apps) that fail to answer a single, safety-critical question in real time: *"Where can I safely hike with my specific family (stroller, toddler, or teen) on this specific day, given live weather, flash-flood, and heat-load risks?"*  
General-purpose AI chatbots hallucinate nonexistent trails, ignore Israeli seasonal/flood hazards, and incur cloud LLM API costs.

## 2. Target Users & Market
- **Primary Consumer Users:** Israeli parents, families, couples, and weekend hikers planning 1-day nature trips across Israel (mobile-first and desktop web, Hebrew RTL native).
- **Primary Portfolio Evaluators (LinkedIn Launch):** AI Product Managers, Hiring Managers, and Engineering Leaders (both Hebrew-speaking and international English-speaking) reviewing the live GitHub Pages demo (`https://allavol.github.io/Tiyul/`) and repository to assess product rigor, AI safety/guardrail architecture, evaluation methodology, and execution quality (`D-007`, `D-010`, `D-013`, `D-014`).

## 3. Value Proposition
**Tiyuli ("לאן נטייל?")** is a **$0/month autonomous AI hiking advisor** that combines deterministic local Hebrew/English NLU, 129 verified Israeli GIS sites, multi-tier live weather fusion, and dynamic crisis rerouting:
- **Zero-hallucination grounding:** Every recommendation comes strictly from verified open GIS records (`INPA`, `KKL-JNF`, `OSM`, `IAA`) — never invented trails.
- **Safety-first intelligence:** Enforces minimum-age suitability (`0+` strollers through `12+`), strict water-negation gates, weakest-link demographic rules, SOS emergency trapdoors (`100/101/102`), and automatic flash-flood / extreme-heat rerouting to the nearest `Safe Haven`.
- **Consumer-friendly safety UX:** Keeps interactive **What-If crisis simulations** visible on every site card as a signature AI capability while replacing military/C4I jargon with warm, trustworthy family safety language (`D-011`).
- **Radical $0 cost architecture:** 100% no-login client-side SPA/PWA (`D-012`) with free open data (Open-Meteo, CartoDB/OSM, OSRM) and local browser inference.

## 4. Goals & Success Metrics (KPIs)

| Category | Metric (KPI) | Target for LinkedIn-Ready Release | Current Baseline (Intake) |
| :--- | :--- | :--- | :--- |
| **AI Quality & Safety** | Hallucination Rate (sites outside `assets_db.json`) | **0%** | 0% (verified in tests) |
| **AI Quality & Safety** | Golden + Adversarial Eval Pass Rate (incl. sub-regions like Makhtesh) | **100%** (all 4 suites + Makhtesh regression) | 1 known live bug (`מכתש`) |
| **Localization & Dual-Directionality** | Hebrew RTL + English LTR Toggle Integrity (desktop + mobile, light + dark) | **0 clipping/overlap defects** in RTL & LTR; working `עב / EN` switch (`?lang=en` supported) | 1 RTL pill clip; no EN UI toggle yet |
| **Data Completeness** | Verified Sites Coverage & Region Filter Parity | **129/129** sites filterable across all 6 regions; **100% visual card cover** (photo or curated regional hero) | 54/129 photos; 2 regions missing in TopBar |
| **Security & Repo Hygiene** | Exposed Secrets & Dead Component Bloat | **0 hardcoded keys**; **0 unused components**; consumer-clean PWA manifest | 1 hardcoded CI key; 7 unused components (1,557 LOC); tactical manifest |
| **Portfolio Activation** | Recruiter "Time-to-Wow" (LinkedIn → Live Demo → First AI Trip + What-If Reroute) | **< 45 seconds** in either Hebrew or English, hosted live on GitHub Pages | Stale README (`51` vs `129`), Hebrew-only UI |

## 5. Scope

### In Scope (LinkedIn-Ready Release — MVP Cut)
- **Conversational AI Trip Planner** (`AgentChatBot` + `AgentBotService` + `AgentNLUParser` + `AgentRulesEngine`) with live context filter pills, XAI rationale, and fixed Makhtesh/sub-region routing.
- **English UI & Recruiter Demo Toggle (`עב / EN`)** (`D-014`): Instant switch between Hebrew (`dir="rtl"`) and English (`dir="ltr"`) for top bar, onboarding, sample prompts, site cards, What-If simulation, and chat UI chrome (plus `?lang=en` deep-link for LinkedIn!).
- **Interactive Map & Upgraded Site Card** (`FloatingMapCard`) with 4-day forecast, hourly comfort slider, drive-time estimation, Waze deep-link, and visible consumer-friendly **What-If** crisis rerouting (`D-011`).
- **Multi-Tier Weather Service** (`Tomorrow.io` via secret only → `Open-Meteo` → Offline fallback with `"⚠️ הערכה בלבד"` / `"⚠️ Estimate Only"` badge).
- **Security, Brand & Repo Hygiene**: Remove hardcoded CI key, eliminate military/C4I jargon from user surfaces & PWA manifest, clean/archive 7 unused legacy components and root scratch HTMLs, add missing region filters (`Shephelah`, `Haifa & Carmel`), and update `README.md` with accurate metrics & architecture overview.
- **Verification, Analytics & Live Deploy**: Instrument **$0 Google Analytics 4 (GA4)** (`D-015`) with privacy-safe funnel events (onboarding, language toggle, AI queries, site cards, What-If reroutes, Waze clicks); 100% pass across all 4 automated test suites + deploy live to GitHub Pages (`https://allavol.github.io/Tiyul/`) (`D-013`).

### Out of Scope (Deferred / Won't for Now)
- User accounts, login/authentication, cloud user profiles, or paid subscriptions (`D-012`).
- Paid cloud LLM APIs, paid Google Maps/Mapbox tiles, or paid backend hosting (`D-001`).
- Full English translation of every long-form Hebrew historical paragraph inside `assets_db.json` (MVP translates UI chrome, labels, regions, tags, sample prompts, and site `name_en` — full editorial translation is R2).
- Multi-day trip booking, hotel/restaurant reservations, or live user-generated reviews.
- Routing outside safe sovereign Israeli borders or into military firing zones (`D-003`).

## 6. Constraints
- **Budget:** Strictly **$0/month** operating cost (`D-001`).
- **Localization & Dual Directionality:** Native **Hebrew RTL** (`dir="rtl"`) default + **English LTR** (`dir="ltr"`) toggle across Light Mode (default) and Dark Mode (`D-002`, `D-005`, `D-014`).
- **Tech Stack:** React 18, Vite 6, Tailwind CSS 3, Leaflet, Vitest, Playwright, Python 3.11 (offline GIS skills), GitHub Actions + GitHub Pages (`D-013`).
- **Privacy & Regulation:** Israeli Privacy Protection Law / GDPR alignment — no server-side user database or raw PII; external APIs receive only coordinates/city names, and GA4 tracks strictly anonymized product events (never raw user text or personal info) (`A-007`, `D-015`).
- **Team:** Solo founder + AI engineering agents (BAAL).

## 7. Key Risks & Mitigations
1. **Recruiter First-Impression Friction:** Non-Hebrew recruiters bouncing because UI is Hebrew-only, or seeing stale README counts / exposed CI key → *Mitigation:* Add `?lang=en` / `EN` toggle (`D-014`), scrub CI secrets, and sync README metrics.
2. **RTL ↔ LTR Layout Regressions:** Switching `dir` dynamically can break icons, margins, or pill scrolling → *Mitigation:* Use CSS logical properties (`ms-`, `me-`, `ps-`, `pe-`, `flex-wrap`) and verify both modes in Playwright.
3. **Client-Side Model Weight (`@huggingface/transformers`):** Browser model download can impact mobile performance → *Mitigation:* Non-blocking lazy worker load with instant deterministic NLU fallback (`Q-007`).
4. **External Free-API Throttling:** Open-Meteo / OSRM / Nominatim limits during LinkedIn traffic spikes → *Mitigation:* 30-min cache + Tier-3 deterministic fallback with explicit transparency badge (`D-004`).

## 8. Key Validated Assumptions
- `A-001` (`Validated`, `D-012`): 100% no-login client-side SPA/PWA.
- `A-003` (`Validated`, `D-007/D-010`): Dual audience — Israeli families + AI PM / Builder recruiters.
- `A-008` (`Validated`, `D-013`): GitHub Pages from `main` is the LinkedIn live URL.
- `A-006` (`Open`): Visual cover for all 129 sites stays strictly $0 cost.
