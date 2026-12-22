# Phase 4: Module Map, EPICs & MVP Cut — Tiyuli ("לאן נטייל?")

**Status:** Locked (Gate 4 Approved — proceeding to Phase 5–7 & GitHub Backlog Generation)  
**Date:** 2026-12-22  
**Depends On:** [01-product-vision.md](01-product-vision.md), [02-stakeholders-and-users.md](02-stakeholders-and-users.md), [03-domain-and-journeys.md](03-domain-and-journeys.md) (All Locked)

---

## 1. Bounded Modules

| Module ID | Module Name | Purpose | Main Users | Owned Entities | Dependencies |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **MOD-01** | **Shell, Localization & Navigation** | App shell, consumer branding, `HE (RTL) ↔ EN (LTR)` toggle (`?lang=en`), Light/Dark theme, top filter bar (all 6 regions, category, difficulty/age, origin city, date), onboarding modal, PWA manifest | `Consumer_Hiker`, `Recruiter_Evaluator` | `USER_PREFERENCES` | `MOD-05` (analytics events), `MOD-06` (`assets_db.json`) |
| **MOD-02** | **Map Exploration & Site Detail Card** | Interactive Leaflet map, pin filtering, route/reroute vector rendering, National Radar, and upgraded `FloatingMapCard` (verified photo or curated region hero, 4-day forecast, hourly comfort slider, OSRM drive time, Waze CTA) | `Consumer_Hiker`, `Recruiter_Evaluator` | `SITE_ASSET` (view state) | `MOD-01` (lang/theme/filters), `MOD-04` (weather & What-If), `MOD-05` (analytics), `MOD-06` (GIS data) |
| **MOD-03** | **Conversational AI Hiking Agent** | Local Hebrew/English NLU, multi-turn state machine, 5-layer safety guardrails (SOS, Israel bounds, water negation, weakest-link age), sub-region strict filtering (Makhtesh/crater fix), lazy semantic Web Worker, wrapped RTL/LTR live context pills, XAI proposal cards | `Consumer_Hiker`, `Recruiter_Evaluator`, `QA_Auditor` | `CONVERSATION_SESSION`, `CONVERSATION_TURN`, `PROPOSAL_RESULT` | `MOD-01` (lang/theme), `MOD-04` (weather/crisis), `MOD-05` (audit + analytics), `MOD-06` (GIS data) |
| **MOD-04** | **Weather Fusion & Crisis Rerouting** | 3-tier $0 weather engine (Tomorrow.io secret → Open-Meteo → Offline estimate with mandatory warning badge), heat-load age escalation, What-If flood/heatwave simulation, dynamic Haversine Safe-Haven rerouting, consumer-friendly Safety Operations modal | `Consumer_Hiker`, `Recruiter_Evaluator`, `QA_Auditor` | `WEATHER_SNAPSHOT`, `CRISIS_EVENT` | `MOD-01` (lang), `MOD-05` (analytics), `MOD-06` (GIS data) |
| **MOD-05** | **Analytics, Privacy & QA Audit** | Opt-in Google Analytics 4 (`VITE_GA_MEASUREMENT_ID`) with lightweight first-visit consent pill (`D-015`, `D-018`), anonymized funnel event instrumentation, session audit logger (`JSON`/Markdown export in `⋯`) | `Founder / QA_Auditor`, `Consumer_Hiker` (consent), `Recruiter_Evaluator` | `AUDIT_LOG_ENTRY`, `USER_PREFERENCES.analytics_consent` | `MOD-01` (lang/theme) |
| **MOD-06** | **GIS Data, Repo Hygiene & CI/CD Portfolio Platform** | Verified 129-site `assets_db.json`, Python offline ingestion/safety skills, secret-free GitHub Actions CI + Playwright E2E gate, dead-code removal (7 unused components + scratch HTMLs), LinkedIn-ready `README.md`, live GitHub Pages deployment | `Data_Maintainer`, `Recruiter_Evaluator` | `SITE_ASSET` (source of truth) | None (Foundational) |

---

## 2. Module Dependency Diagram

```mermaid
flowchart TD
    MOD06["MOD-06: GIS Data, Repo Hygiene & CI/CD"]
    MOD05["MOD-05: Analytics, Privacy & QA Audit"]
    MOD01["MOD-01: Shell, Localization (HE/EN) & Navigation"]
    MOD04["MOD-04: Weather Fusion & Crisis Rerouting"]
    MOD02["MOD-02: Map Exploration & Site Detail Card"]
    MOD03["MOD-03: Conversational AI Hiking Agent"]

    MOD01 --> MOD06
    MOD01 --> MOD05
    MOD04 --> MOD06
    MOD04 --> MOD01
    MOD04 --> MOD05
    MOD02 --> MOD01
    MOD02 --> MOD04
    MOD02 --> MOD05
    MOD02 --> MOD06
    MOD03 --> MOD01
    MOD03 --> MOD04
    MOD03 --> MOD05
    MOD03 --> MOD06
    MOD05 --> MOD01
```

---

## 3. EPICs per Module (MoSCoW Prioritization)

| EPIC ID | Module | EPIC Title | One-Line Goal | MoSCoW | Release |
| :--- | :---: | :--- | :--- | :---: | :---: |
| **EP-06.1** | `MOD-06` | **CI Security & Secret Scrubbing** | Remove the hardcoded `VITE_TOMORROW_IO_API_KEY` fallback in `ci.yml`, wire `VITE_GA_MEASUREMENT_ID` via GitHub Secrets, and ensure CI passes cleanly. | **Must** | **MVP** |
| **EP-06.2** | `MOD-06` | **Repo Hygiene & Dead-Code Cleanup** | Delete 7 unused legacy components (1,557 LOC), unused `siteImages.js`, and root scratch HTML mockups so the GitHub repo is recruiter-ready (`D-016`). | **Must** | **MVP** |
| **EP-03.1** | `MOD-03` | **Sub-Region Precision & RTL Pill Overflow Fix** | Fix `"בא לי מסלול במכתש"` so crater queries strictly return Makhtesh sites (with regression test), and fix left-edge RTL clipping on the live context filter bar. | **Must** | **MVP** |
| **EP-01.1** | `MOD-01` | **Bilingual UI & Recruiter Demo Toggle (`עב / EN`)** | Add instant Hebrew (`RTL`) ↔ English (`LTR`) switcher + `?lang=en` deep-link covering TopBar, Onboarding, Site Card, What-If, and Chat chrome + sample prompts (`D-014`). | **Must** | **MVP** |
| **EP-01.2** | `MOD-01` | **Consumer Branding & Region Filter Parity** | Remove remaining military/C4I jargon from PWA manifest, `package.json`, and modals (`D-011`), and add missing `Shephelah` & `Haifa & Carmel` filters to `LuxeTopBar`. | **Must** | **MVP** |
| **EP-05.1** | `MOD-05` | **Opt-In Google Analytics 4 & Funnel Tracking** | Build privacy-safe `AnalyticsService` + non-intrusive first-visit consent pill (`D-015`, `D-018`) tracking key LinkedIn/consumer funnel events without PII. | **Must** | **MVP** |
| **EP-02.1** | `MOD-02` | **Site Card Visual Cover (129/129)** | Render verified photos where present (54 sites) and curated region-themed hero visuals for the remaining 75 sites with graceful error fallback (`D-020`). | **Must** | **MVP** |
| **EP-03.2** | `MOD-03` | **Lazy Semantic Worker Performance** | Defer `@huggingface/transformers` Web Worker download until first chat open so initial page load stays fast on desktop & mobile (`D-019`). | **Must** | **MVP** |
| **EP-06.3** | `MOD-06` | **LinkedIn Showcase README & Live GH Pages Deploy** | Update `README.md` with accurate 129-site & test metrics, architecture overview, `?lang=en` demo link, and deploy verified build to GitHub Pages (`D-013`). | **Must** | **MVP** |
| **EP-04.1** | `MOD-04` | **Consumer-Friendly Safety Operations Modal** | Polish `AgentOperationsModal` copy and bilingual support so What-If / safety explanations read like a consumer AI trust center rather than military C4I. | **Should** | **MVP** |
| **EP-03.3** | `MOD-03` | **Modularize Monolithic Agent Files** | Split `AgentNLUParser.js` (2,112 LOC), `AgentBotService.js` (1,560 LOC), and `AgentChatBot.jsx` (1,109 LOC) into focused submodules. | **Could** | **R2** |
| **EP-02.2** | `MOD-02` | **Full 129-Site Photography & English Editorial Copy** | Source verified Wikimedia Commons photography for remaining 75 sites and full English trail descriptions. | **Could** | **R2** |
| **EP-01.3** | `MOD-01` | **Local Saved Favorites & Shareable Trip Link** | Allow families to bookmark favorite trails in `localStorage` and copy/share a formatted WhatsApp itinerary. | **Could** | **R2** |
| **EP-05.2** | `MOD-05` | **User Accounts, Cloud Sync & Social Reviews** | Authenticated user accounts, cross-device trip sync, and community trail reports. | **Won't** | **Later** |

---

## 4. Release Outline & MVP Cut

### Release 1 — **LinkedIn Launch MVP** *(All 9 Must + 1 Should EPICs above)*
- **Theme:** Zero security/hygiene red flags, zero known live bugs, instant bilingual (`HE RTL` / `EN LTR`) demoability, opt-in GA4 activity tracking, clean repo, 100% green across all 4 test suites, live on `https://allavol.github.io/Tiyul/`.
- **Definition of Done:** Every Must/Should EPIC implemented, verified by Vitest + Node Resilience + Python Unittest + Playwright E2E + `npm run build`, pushed to `main`, and live on GitHub Pages.

### Release 2 — **R2 (Architecture & Content Expansion)**
- Refactor monolithic NLU/Chat files (`EP-03.3`), expand photography to 129/129 real photos + full English descriptions (`EP-02.2`), add WhatsApp itinerary share + local favorites (`EP-01.3`).

### Release 3 — **Later (Platform Evolution)**
- Optional cloud accounts, live INPA closure webhooks, and community reports (`EP-05.2`) — only if moving beyond the $0 client-side constraint.
