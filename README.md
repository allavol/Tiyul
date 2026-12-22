# Tiyuli ("לאן נטייל?") — Autonomous $0-Cost AI Hiking & Safety Advisor for Israel

> A consumer-grade, bilingual (**Hebrew RTL** & **English LTR**) AI trip planner for Israeli families and hikers. Describe your trip in natural language — kids' ages, region, date, style — and the agent recommends safety-verified outdoor trails from **129 grounded GIS sites** in real time, fusing live weather forecasts with automatic nearest-alternative rerouting during flash floods or extreme heat.

**[Live Demo — English (`?lang=en`)](https://allavol.github.io/Tiyul/?lang=en)** · **[Live Demo — עברית (RTL)](https://allavol.github.io/Tiyul/)** · **[Product Spec & Roadmap (`Phases 0–7`)](docs/product-spec/01-product-vision.md)** · [![CI](https://github.com/allavol/Tiyul/actions/workflows/ci.yml/badge.svg)](https://github.com/allavol/Tiyul/actions) · [![Cost](https://img.shields.io/badge/Operating%20Cost-%240%2Fmo-emerald)](https://allavol.github.io/Tiyul/)

---

## Why This Project Exists (AI Product Management & Engineering Highlights)

1. **Zero-Hallucination Grounding (129 Verified Sites):** Every recommendation is strictly grounded in verified Israeli open GIS records (`INPA`, `KKL-JNF`, `IAA`, `OSM`) — **129 sites** across all **6 regions** (`North`, `Haifa & Carmel`, `Center`, `Jerusalem`, `Shephelah`, `South`), including **20 Safe Havens** and clickable official fee/ticket links for paid national parks.
2. **Safety-First AI Guardrails:**
   - **5-Layer Guardrail Chain:** Blocks out-of-Israel routing, military firing zones, prompt injection, jailbreaks, and off-topic requests.
   - **Real-Time SOS Distress Trapdoor:** Immediately surfaces Israeli emergency numbers (`100 / 101 / 102 / 112`) on distress signals.
   - **Weakest-Link Demographic Rule:** Always matches trail terrain (`0+` strollers through `12+`) to the youngest/most restricted family member.
   - **Strict Water-Negation Gate:** Zero streams/pools when the user asks for a dry trail.
   - **Automatic Weather-Safe Rerouting:** When the selected trip day's forecast detects extreme heat or heavy rain/flood risk, the site card automatically proposes the nearest weather-safe alternative via Haversine distance.
3. **Bilingual Recruiter-Ready UX (`HE RTL ↔ EN LTR`):** Native Hebrew RTL default for Israeli families plus an instant **`EN / עב`** toggle and **`?lang=en`** deep-link so international reviewers can test the full AI chat, map, hourly comfort slider, and What-If safety flow in < 45 seconds.
4. **Radical $0/Month Architecture:** 100% client-side SPA/PWA — deterministic local NLU (~2ms) + lazy-loaded browser semantic worker (`@huggingface/transformers`), 3-tier weather (`Tomorrow.io` optional secret → `Open-Meteo` $0 → offline estimate with explicit warning badge), CartoDB Voyager / Dark Matter tiles, OSRM routing, and GitHub Pages hosting.
5. **Privacy-First Analytics (Opt-In GA4):** Optional `$0` Google Analytics 4 integration via `VITE_GA_MEASUREMENT_ID`, strictly blocked until visitor clicks **Accept** on the non-intrusive `ConsentPill`, with a hard PII sanitizer stripping all free-text queries and personal identifiers.
6. **Full Product Spec & Zero-Regression Discipline:** Documented end-to-end in [docs/product-spec/](docs/product-spec/01-product-vision.md) (Vision, Stakeholders/RACI, Domain Model, Module Map & Now/Next/Later Roadmap, 6 Module Specs, Cross-Cutting Requirements, and prioritized GitHub Backlog).

---

## System Architecture

```mermaid
flowchart LR
    User["User (HE RTL / EN LTR)"] --> UI["React 18 + Tailwind + Leaflet Map"]
    UI --> Agent["AgentBotService + Local NLU (~2ms)"]
    Agent --> Guard["5-Layer Guardrails + SOS + Age/Water Gates"]
    Agent --> Geo["AgentGeoEngine (Haversine + Sub-Regions)"]
    Agent --> Rules["AgentRulesEngine (Scoring + XAI)"]
    Agent -. "Lazy on 1st message" .-> Sem["Transformers.js Web Worker ($0)"]
    UI --> Weather["WeatherService (Tomorrow Secret -> Open-Meteo -> Offline)"]
    UI --> GA4["AnalyticsService (Opt-In GA4, No-PII)"]
    Geo --> DB[("assets_db.json — 129 Verified Sites")]
```

---

## Tech Stack ($0/Month)

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18 · Vite 6 · Tailwind CSS 3 · Leaflet (CartoDB Voyager & Dark Matter tiles) · PWA |
| **AI & NLU** | Deterministic Hebrew/English NLU + Haversine Geo-Engine + XAI Ranker + Lazy `@huggingface/transformers` Worker |
| **Weather** | 3-Tier $0 waterfall: optional `Tomorrow.io` (GitHub Secret) → `Open-Meteo` Live → Deterministic Offline Estimate |
| **GIS Data** | 129 verified Israeli sites across 6 regions + 20 Safe Havens (INPA, KKL-JNF, IAA, OSM) |
| **Analytics** | Opt-In Google Analytics 4 (`VITE_GA_MEASUREMENT_ID`, GDPR/Israeli Privacy compliant, strict No-PII filter) |
| **QA & Evals** | 4 Automated Suites: **Vitest** (Unit, Golden 77-Query & Red-Team) · **Node Resilience** (65 edge cases) · **Python GIS Skills** (22 tests) · **Playwright Chromium E2E** |

---

## Quick Start

```bash
npm install
npm run dev        # http://localhost:5173/  |  English: http://localhost:5173/?lang=en
```

Optional environment variables (`.env.example`):
- `VITE_TOMORROW_IO_API_KEY` — optional Tier-1 weather key (app runs 100% free on Open-Meteo when unset).
- `VITE_GA_MEASUREMENT_ID` — optional GA4 Measurement ID (`G-XXXXXXXXXX`, loaded only after user opt-in consent).

### Automated Quality Gate (All 4 Suites)
```bash
npm test                                                 # Vitest: Unit, Golden 77, Red-Team & Feature BDD suites
npm run test:resilience                                  # Node: 65 adversarial & infinite-loop resilience tests
python -m unittest tests/test_skills.py                  # Python: 22 tactical safety & GIS zero-hallucination tests
npx playwright test tests/chat_resilience.spec.js tests/e2e_regression_suite.spec.js  # Real Chromium E2E tests
npm run build                                            # Production Vite + PWA bundle verification
```

---

## Repository Structure

```text
src/
  components/
    LuxeTopBar.jsx            Bilingual top filter bar (6 regions, origin city, age, date, EN/עב toggle)
    TacticalMap.jsx           Leaflet map (CartoDB Voyager/Dark Matter), trail-level zoom-in, reroute vectors
    FloatingMapCard.jsx       Site card: 129/129 photo/region hero, 4-day forecast, hourly slider, auto-safe alternative, paid ticket link, Waze & What-If
    AgentChatBot.jsx          Conversational AI panel, wrapped RTL/LTR context pills, XAI proposal cards, QA audit export
    AgentOperationsModal.jsx  Bilingual consumer-friendly AI Safety Center modal
    OnboardingModal.jsx       First-run guided onboarding (HE/EN)
    ConsentPill.jsx           Lightweight opt-in GA4 privacy pill
  i18n/translations.js        Zero-dependency Hebrew (RTL) <-> English (LTR) localization
  services/
    AgentBotService.js        Conversational AI state machine & guardrail orchestrator
    WeatherService.js         3-tier $0 weather engine with 2s timeout & 30m cache
    AnalyticsService.js       Opt-in GA4 service with strict No-PII sanitizer
    agent/                    NLU Parser, Geo Engine, Rules/XAI Engine, Crisis Engine, Taxonomy, Lazy Semantic Bridge
docs/product-spec/            Complete 8-phase Product Specification & interactive Now/Next/Later Roadmap HTML
assets_db.json                129 verified Israeli nature reserves, parks, trails & 20 Safe Havens
tests/                        Vitest, Node Resilience, Python GIS & Playwright E2E suites
```

---

## License

MIT — built as an open $0-cost AI Product & Engineering showcase.
