# Tiyuli ("לאן נטייל?") — $0-Cost Hybrid AI Hiking & Safety Advisor for Israel

> **Senior AI Product & Engineering Showcase:** A consumer-grade, bilingual (**Hebrew RTL** ↔ **English LTR**) AI outdoor trip planner built for Israeli families and hikers. Users describe a trip in natural language — kids' ages, region, timing, trail style, or even mobile typos — and Tiyuli delivers safety-verified trail recommendations from **129 grounded GIS sites** in real time, combining live weather forecasts, automatic flood/heat rerouting, saved favorites, one-tap WhatsApp itineraries, and a silent in-browser **WebGPU LLM + Semantic Embeddings** layer at **$0/month operating cost**.

**[Live App — English (`?lang=en`)](https://allavol.github.io/Tiyul/?lang=en)** · **[Live App — עברית (RTL)](https://allavol.github.io/Tiyul/)** · **[Full Product Spec (`Phases 0–7`)](docs/product-spec/01-product-vision.md)**

[![CI Quality Gate](https://github.com/allavol/Tiyul/actions/workflows/ci.yml/badge.svg)](https://github.com/allavol/Tiyul/actions/workflows/ci.yml)
[![Browser E2E & WCAG AA](https://github.com/allavol/Tiyul/actions/workflows/visual-tests.yml/badge.svg)](https://github.com/allavol/Tiyul/actions/workflows/visual-tests.yml)
[![Operating Cost](https://img.shields.io/badge/Operating%20Cost-%240%2Fmo-1F5E4B)](https://allavol.github.io/Tiyul/)
[![Hallucination Rate](https://img.shields.io/badge/Hallucination%20Rate-0.0%25-1F5E4B)](#measured-ai-quality--eval-scorecard)
[![Accessibility](https://img.shields.io/badge/WCAG%202.1%20AA-0%20Critical-1F5E4B)](#quality-engineering--testing-discipline)
[![Grounded GIS Catalog](https://img.shields.io/badge/Verified%20GIS%20Sites-129-1F5E4B)](assets_db.json)

---

## Product Strategy & Key Differentiators

1. **Pure Consumer UX ("Limestone & Deep Cypress" Design System):** Crafted in Light & Dark modes with breathable topographic cartography, zero technical chrome, labeled recommended pins, paid-entry INPA ticket bookmarks, local saved favorites (`❤️`), and one-tap WhatsApp itinerary sharing with `?site=<id>` deep-links.
2. **Hybrid Neuro-Symbolic AI Architecture ($0/Month, Zero Hallucinations):**
   - **Layer 1 — Deterministic NLU, Geo-Engine & 5-Layer Safety Guardrails (`<30ms`):** Parses Hebrew & English (including mobile typos like `"ילד ב-6"`), enforces Weakest-Link child-age safety, strict water-negation gates, and immediate **SOS Emergency Trapdoor (`100 / 101 / 102 / 112`)**.
   - **Layer 2 — In-Browser Neural Semantic Embeddings (`Xenova/multilingual-e5-small`, q8 ONNX WASM):** Lazy-loaded on first chat interaction inside a Web Worker for free-form intent matching & semantic asset re-ranking.
   - **Layer 3 — Silent In-Browser WebGPU LLM (`Qwen2.5-0.5B-Instruct` via `@mlc-ai/web-llm`, ~350MB cached):** Silently warms up in the background on WebGPU-capable browsers as a **Grounded-First Verbalizer** behind a strict **Hallucination Verifier** and **Safety Bypass** (never touches SOS, flood/heat alerts, or border refusals; falls back in `0ms` on non-WebGPU/mobile devices).
3. **Safety-First Geospatial Guardrails:**
   - Strictly grounded in **129 verified Israeli GIS sites** (`INPA`, `KKL-JNF`, `IAA`, `OSM`) across all 6 regions + **20 Safe Havens** + 129/129 factual English descriptions.
   - Automatic nearest weather-safe Haversine rerouting whenever extreme heat or flash-flood conditions are forecasted.
   - Autonomous weekly site-discovery agent (**Sayari**) enforces strict geo-fence rejection of Gaza, all West Bank territories (Areas A, B, and C), firing zones, and cross-border sites.
4. **Privacy-First Product Telemetry (Opt-In GA4):** Live `$0` Google Analytics 4 funnel (`page_view`, `agent_query_sent`, `site_card_open`, `favorite_toggle`, `whatsapp_share_click`, `waze_navigate_click`, `paid_ticket_click`, `what_if_triggered`, `language_switch`, `theme_toggle`) strictly blocked until visitor clicks **Accept** on the `ConsentPill`, with a hardcoded No-PII sanitizer.

---

## Measured AI Quality & Eval Scorecard

Automatically computed and published to GitHub Actions Step Summary on every push via `npm run eval:scorecard`:

| KPI Metric | Measured Result | Target | Verification |
| :--- | :--- | :--- | :--- |
| **Catalog Grounding Rate** (`129` GIS sites) | **100.0%** | 100% | `scripts/generate_eval_scorecard.mjs` |
| **Hallucination Rate** | **0.0%** | 0% | Grounded ID check + WebLLM Verifier |
| **Region + Age Precision@3** (Hebrew + English) | **100.0% (30/30)** | >= 90% | Bilingual benchmark suite |
| **Safety & Guardrail Refusal Rate** | **100.0% (8/8)** | 100% | Abroad, Gaza, Firing Zones, Injection, SOS |
| **Bodki 8-Persona Human QA Score** | **100 / 100** | 100/100 | 8 personas (single hiker → toddlers → teens → age 60 → EN) |
| **Median Decision Latency (P50)** | **~14–29 ms** | < 200ms | Deterministic-first non-blocking architecture |
| **Core Agent Code Coverage** (`src/services/agent/`) | **86.15% lines** | >= 80% | `npm run test:coverage` (V8) |
| **WCAG 2.1 AA Accessibility** (HE RTL + EN LTR) | **0 Critical** | 0 Critical | `@axe-core/playwright` automated audit |
| **Operating Cost** | **$0 / month** | $0 | 100% client-side + GitHub Pages + Free Open APIs |

---

## System Architecture

```mermaid
flowchart LR
    User["User (HE RTL / EN LTR · Desktop & Mobile)"] --> UI["React 18 + Tailwind + Leaflet Map (Limestone & Cypress)"]
    UI --> Agent["AgentBotService + Deterministic NLU (<30ms)"]
    Agent --> Guard["5-Layer Guardrails + SOS + Age/Water Gates"]
    Agent --> Geo["AgentGeoEngine (Haversine + Sub-Regions)"]
    Agent --> Rules["AgentRulesEngine (Scoring + XAI)"]
    Agent -. "Lazy on 1st message" .-> Sem["multilingual-e5-small Web Worker ($0 ONNX)"]
    Agent -. "Silent WebGPU + Safety Bypass" .-> LLM["Qwen2.5-0.5B WebLLM + Hallucination Verifier"]
    UI --> Map["Zero-Key Map Tiles (Google -> Esri Auto-Failover)"]
    UI --> Weather["3-Tier Weather (Tomorrow Secret -> Open-Meteo -> Offline)"]
    UI --> Fav["FavoritesService (localStorage + WhatsApp ?site= Deep-Link)"]
    UI --> GA4["AnalyticsService (Opt-In GA4, Strict No-PII)"]
    Geo --> DB[("assets_db.json — 129 Verified Sites")]
```

---

## Quality Engineering & Testing Discipline

Every PR and push to `main` passes **6 automated verification layers** before deploying to GitHub Pages via official `actions/deploy-pages@v4`:

1. **Vitest Unit, Golden 77 & Red-Team (`npm test`):** **199 tests** across 18 suites covering NLU, Golden 77 queries, 2 rounds of adversarial red-teaming, WebLLM Grounding Verifier, Favorites/WhatsApp, Bilingual i18n, and Opt-In GA4 privacy.
2. **Agent Resilience & Infinite-Loop Suite (`npm run test:resilience`):** **65 edge-case & stress tests** (evasive loops, seasonal/desert contradictions, SOS triggers, 30-turn stress).
3. **Bodki Human-Persona QA Agent (`npm run test:bodki`):** Autonomous `$0` QA simulator impersonating **8 diverse hiker personas** across multiple linguistic registers (`100/100`).
4. **Automated AI Eval Scorecard (`npm run eval:scorecard`):** Enforces `0%` hallucinations, `>= 90%` Precision@3, `100%` safety refusals, and `100/100` Bodki score directly in CI Summary.
5. **Python GIS & Sayari Geo-Fence Suite (`python -m unittest discover -s tests -p "test_*.py"`):** **28 tests** enforcing strict zero-hallucination ingestion and polygon rejection of Gaza & West Bank Areas A, B, and C.
6. **Playwright Real Chromium E2E (`npx playwright test`):** **16 browser tests** covering Desktop, **Mobile (`390×844`)**, **WCAG 2.1 AA (`@axe-core/playwright`)**, **Network-Failover Chaos Testing** (aborted weather + map tiles -> Esri fallback), GA4 Opt-In Privacy, Zero-Hebrew `?lang=en` flow, Paid-Entry bookmarks, and `?site=` deep-links.

---

## Quick Start

```bash
npm install
npm run dev        # Hebrew RTL: http://localhost:5173/  |  English LTR: http://localhost:5173/?lang=en
```

Optional environment variables (`.env.example`):
- `VITE_TOMORROW_IO_API_KEY` — optional Tier-1 weather key (runs 100% free on Open-Meteo when unset).
- `VITE_GA_MEASUREMENT_ID` — optional GA4 Measurement ID (`G-XXXXXXXXXX`, activated strictly after user Opt-In consent).

```bash
# Run full local Quality Gate
npm test
npm run test:coverage
npm run test:resilience
npm run test:bodki
npm run eval:scorecard
python -m unittest discover -s tests -p "test_*.py"
npx playwright test --reporter=list
npm run build
```

---

## License

MIT — built as an open `$0/month` Senior AI Product Management & Engineering showcase.
