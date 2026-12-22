# Phase 3: Domain & User Journeys — Tiyuli ("לאן נטייל?")

**Status:** Locked (Gate 3 Approved — `D-019`, `D-020`)  
**Date:** 2026-12-22  
**Depends On:** [01-product-vision.md](01-product-vision.md) (Locked), [02-stakeholders-and-users.md](02-stakeholders-and-users.md) (Locked)

---

## 1. Main User Journeys (One per Persona)

### Journey J1 — `Consumer_Hiker`: Plan a Safe Weekend Family Hike (Hebrew RTL Default)
- **Trigger:** Parent opens `https://allavol.github.io/Tiyul/` on mobile/desktop Friday evening to plan a Saturday morning trip with a 4-year-old.
- **Steps:**
  1. App loads in **Hebrew (`dir="rtl"`)**, Light Mode. First-time user sees the **Onboarding Modal** (one-tap CTA *"בוא נמצא טיול"*) and a non-intrusive bottom **Analytics Consent Pill** (`D-018`).
  2. User opens the AI Hiking Agent chat and types a free-text Hebrew query (e.g., *"בא לי מסלול במכתש בשבת עם ילד בן 4"*).
  3. Local NLU extracts `{ region: 'south', subRegionKeyword: 'crater', timing: 'sat', minAge: 4 }` in ~2ms; **Live Context Filter Pills** appear cleanly (wrapped, zero RTL clipping).
  4. Agent checks multi-tier live weather (Open-Meteo / Tomorrow.io / Tier-3 offline fallback), applies safety gates (age, heat load, flood risk, water negation), ranks strictly grounded crater sites from `assets_db.json`, and returns **3 curated proposals** with XAI rationale chips.
  5. User taps a proposal → map flies to pin and opens the **Site Detail Card** (`FloatingMapCard`) showing 4-day forecast, **Hourly Comfort Slider** (e.g., `09:00`), estimated drive time from origin city (OSRM), and age/stroller badges.
  6. User optionally clicks **What-If Simulation** to test flash-flood / heatwave safety, then clicks **Navigate with Waze**.
- **Outcome:** Family selects a verified, weather-safe, age-appropriate destination and launches Waze navigation; if analytics consent was granted, anonymized `agent_query_sent`, `site_card_open`, and `waze_navigate_click` events fire to GA4.

### Journey J2 — `Recruiter_Evaluator`: 60-Second LinkedIn Portfolio Evaluation (Hebrew RTL or English LTR)
- **Trigger:** AI PM / Hiring Manager clicks the live demo link from the founder's LinkedIn project card (either standard URL or `?lang=en`).
- **Steps:**
  1. Evaluator lands on the live GitHub Pages site. If non-Hebrew, clicks the top-bar **`EN / עב`** toggle (or lands directly via `?lang=en`) → UI flips smoothly to **English (`dir="ltr"`)** with localized onboarding, filter controls, sample demo prompts, site card labels, and What-If copy (`D-014`).
  2. Evaluator clicks a one-tap demo prompt in chat (e.g., *"Family trip in Makhtesh Ramon tomorrow with a 4-year-old"* or Hebrew equivalent) and observes instant, grounded AI proposals with transparent XAI rationale and editable context pills.
  3. Evaluator opens a desert canyon site card (e.g., Ein Gedi / Nahal David) and clicks the visible **What-If Crisis Simulation** (`D-011`) → site transitions to `CRITICAL`, safety alert banner activates, and an animated reroute vector draws on the map to the nearest `Safe Haven` (e.g., Beit Guvrin) with distance & drive time.
  4. Evaluator optionally toggles **Dark / Light Mode**, inspects the **Safety Operations Modal** (consumer-friendly AI rationale), and visits the GitHub repo to inspect `README.md`, `docs/product-spec/`, clean component tree (`D-016`), and passing CI badges.
- **Outcome:** Evaluator verifies real AI PM craft (safety guardrails, eval rigor, $0 architecture, dual-language UX) in < 60 seconds.

### Journey J3 — `QA_Auditor`: Session Quality & Safety Audit
- **Trigger:** Founder or reviewer tests adversarial queries or inspects a reported bug (e.g., sub-region routing or guardrail behavior).
- **Steps:**
  1. Runs multi-turn conversation in `AgentChatBot`, testing edge cases (water negation, SOS distress, abroad refusal, sub-region constraints).
  2. Opens the chat header overflow menu (`⋯`) and clicks **"Download Validation Log (JSON)"** or **"Quality Report"**.
  3. Inspects exported JSON turn-by-turn state (`extractedParams`, `proposals`, `latencyMs`, `weatherTier`) and reviews aggregated GA4 funnel drops in the GA4 dashboard (`D-015`).
- **Outcome:** Defective NLU or ranking branches are reproduced, converted into Vitest / Resilience regression tests, and fixed before release.

### Journey J4 — `Data_Maintainer`: Curated GIS Ingestion & Safe Release (`D-017`)
- **Trigger:** Founder prepares a release update (adding trails, refreshing photos, or fixing bugs).
- **Steps:**
  1. Creates a feature branch (`feature/...` or `fix/...`).
  2. Optionally runs offline Python GIS ingestion skills (`skills/ingest_verified_sites.py`) enforcing Authority ID, Israel Bounding Box, Haversine `< 150m` deduplication, and Jaccard `>= 0.75` name merge.
  3. Runs all 4 automated quality gates locally (`npm test`, `npm run test:resilience`, `python -m unittest tests/test_skills.py`, `npx playwright test`, plus `npm run build`).
  4. Opens PR → GitHub Actions CI verifies Python, Vitest, Resilience, Playwright, and build with zero hardcoded secrets → merges to `main` → auto-deploys to GitHub Pages (`D-013`).
- **Outcome:** Verified, zero-regression release live on GitHub Pages with clean git history.

---

## 2. Business & Operational Processes

| Process | Cadence | Owner | Steps & Guardrails |
| :--- | :--- | :--- | :--- |
| **BP-01: Zero-Hallucination GIS Curation** | Per release (`D-017`) | `Data_Maintainer` | Pull open GIS (INPA/KKL/OSM/IAA) → Validate Israel BBox `[29.45–33.35, 34.20–35.90]` & Authority ID → Deduplicate (`< 150m` / Jaccard `>= 0.75`) → Commit `assets_db.json`. |
| **BP-02: Multi-Tier Weather Degradation** | Runtime (every query/card) | Client App (`WeatherService`) | Check 30-min coordinate cache → Try Tier 1 (`Tomorrow.io` if secret set) → Fallback Tier 2 (`Open-Meteo`, $0) → Fallback Tier 3 (deterministic offline model + mandatory `"⚠️ הערכה בלבד"` / `"⚠️ Estimate Only"` badge). |
| **BP-03: Crisis Detection & Safe-Haven Reroute** | Runtime (live or What-If) | Client App (`AgentService` / `AgentCrisisEngine`) | Evaluate site vulnerability vs. weather/scenario → If `CRITICAL`, filter `Safe Haven` assets → Compute Haversine nearest safe haven + OSRM/estimated drive time → Render alert + map vector. |
| **BP-04: Privacy-Safe Analytics Funnel Review** | Weekly post-LinkedIn launch | Founder (`QA_Auditor`) | Visitor opts in via consent pill (`D-018`) → GA4 collects anonymized events (no raw text/PII) → Founder reviews drop-offs (`Landing → Onboarding → Chat → Card → What-If / Waze`). |
| **BP-05: CI/CD Release & Secret Hygiene Gate** | Every push/PR | GitHub Actions (`ci.yml`) | Run Python unittest + Vitest + Node Resilience + Vite build (secrets injected only via GitHub Secrets — zero hardcoded fallbacks) → Deploy `dist/` to `gh-pages` on `main`. |

---

## 3. Core Domain Entities (Conceptual Data Model)

```mermaid
erDiagram
    SITE_ASSET ||--o{ WEATHER_SNAPSHOT : "has cached forecast"
    SITE_ASSET ||--o{ CRISIS_EVENT : "triggers or serves as safe haven"
    CONVERSATION_SESSION ||--|{ CONVERSATION_TURN : "contains"
    CONVERSATION_TURN ||--o{ PROPOSAL_RESULT : "recommends (0..3)"
    PROPOSAL_RESULT }o--|| SITE_ASSET : "strictly grounded in"
    CONVERSATION_SESSION ||--o{ AUDIT_LOG_ENTRY : "exports to"
    USER_PREFERENCES ||--o| CONVERSATION_SESSION : "configures lang/theme/origin"

    SITE_ASSET {
        number id PK
        string authority_id "INPA- / KKL- / OSM-REL-"
        string name "Hebrew display name"
        string name_en "English display name"
        string region "Sub-region label"
        string region_group "north|haifa_carmel|center|jerusalem|shephelah|south"
        number lat
        number lng
        number min_age "0 | 4 | 7 | 10 | 12"
        boolean stroller_accessible
        string[] vulnerabilities "Flash Flood | Extreme Heat | Safe Haven"
        string photo_url "optional verified open URL"
        string status "SAFE | WARNING | CRITICAL | SAFE_HAVEN"
    }

    CONVERSATION_SESSION {
        string session_id PK
        string region "north|center|jerusalem|shephelah|haifa_carmel|south|radius|all"
        string sub_region_keyword "crater|yahav|null"
        string timing "today|tomorrow|weekend|day_X|calendar_X"
        number min_age
        string feature "water|shade|view|stroller|challenge|history|all"
        boolean exclude_water
        number[] origin_coords
        number max_distance_km
        string ui_lang "he | en"
    }

    PROPOSAL_RESULT {
        number rank "1..3"
        number site_id FK
        number score
        string[] match_reasons "XAI chips"
        string weather_badge
        number drive_minutes
    }

    WEATHER_SNAPSHOT {
        string cache_key PK "lat3,lng3"
        string tier "TIER1_TOMORROW | TIER2_OPEN_METEO | TIER3_OFFLINE"
        boolean is_estimate_only
        number temp_max
        number precip_prob
        timestamp expires_at "TTL 30m"
    }

    CRISIS_EVENT {
        string scenario "NORMAL | FLOOD | HEATWAVE"
        number affected_site_id FK
        number safe_haven_id FK
        number reroute_distance_km
        number reroute_drive_min
        string rationale_text
    }

    USER_PREFERENCES {
        string lang "he | en"
        string theme "light | dark"
        string origin_city
        boolean onboarded
        string analytics_consent "unset | granted | denied"
    }

    AUDIT_LOG_ENTRY {
        string turn_id PK
        timestamp iso_timestamp
        string user_text
        json extracted_state
        number[] proposed_site_ids
        number latency_ms
    }
```

### Entity Lifecycle States
- **`SITE_ASSET.status`:** `SAFE` ↔ `WARNING` ↔ `CRITICAL` (triggers reroute) | `SAFE_HAVEN` (fallback target).
- **`CONVERSATION_SESSION`:** `EMPTY` → `COLLECTING_CONSTRAINTS` → `PROPOSALS_READY` → `FOLLOW_UP / REFINING` → `SOS_OVERRIDE` (emergency trapdoor) or `RESET`.
- **`WEATHER_SNAPSHOT`:** `COLD` → `FETCHING` → `LIVE_CACHED` (Tier 1/2, 30m TTL) or `OFFLINE_ESTIMATE` (Tier 3, explicit warning badge) → `EXPIRED`.
- **`USER_PREFERENCES.analytics_consent`:** `unset` (show non-intrusive pill) → `granted` (load GA4 `gtag.js` & emit anonymized events) | `denied` (never load GA4 script; zero network requests to Google).

---

## 4. External Integrations

| External System | Direction | Data Exchanged | Cost & Fallback | Owner / Module |
| :--- | :---: | :--- | :--- | :--- |
| **Open-Meteo API** (`api.open-meteo.com`) | Outbound GET → Inbound JSON | Sends `(lat, lng)` → receives 4-day + hourly temp, precip, wind, weather codes | **$0 unlimited free** → Tier 3 offline model (`WeatherService`) | Weather Module |
| **Tomorrow.io API** *(Optional Tier 1)* | Outbound GET → Inbound JSON | Sends `(lat, lng)` + GitHub Secret key → receives forecast JSON | Free tier (500/day); skipped if secret unset → Open-Meteo | Weather Module |
| **OSRM Public Routing** (`router.project-osrm.org`) | Outbound GET → Inbound JSON | Sends origin city `(lat, lng)` + site `(lat, lng)` → receives drive duration & route distance | **$0 public** → Haversine `× 1.25` drive-time estimate (`osrmService`) | Geo & Routing Module |
| **OSM Nominatim Geocoder** | Outbound GET → Inbound JSON | Sends Hebrew/English city query → receives Israeli BBox coordinates | **$0 public** → Local `KNOWN_ORIGIN_CITIES` dictionary (`AgentGeoEngine`) | Geo & Routing Module |
| **CartoDB / OpenStreetMap Tiles** | Outbound GET → Raster Tiles | Map viewport tile requests | **$0 open** + PWA Workbox 14-day tile cache | Map Module |
| **Waze Deep-Link** (`waze.com/ul`) | Outbound Navigation Link | Opens `ll=lat,lng&navigate=yes` in user's browser/app | **$0** (no API key) | Site Card Module |
| **Google Analytics 4 (GA4)** (`googletagmanager.com`) | Outbound Events *(Opt-In Only)* | Sends `page_view` + anonymized product event params (`lang`, `region`, `scenario`, `site_id`) — **never raw PII** (`D-015`, `D-018`) | **$0 free tier**; strictly no-op when consent != `granted` or ID unset | Analytics Module |
| **GitHub Actions & GitHub Pages** | Repo CI → Static CDN | Runs test suites, builds `dist/`, deploys live HTTPS site (`D-013`) | **$0** (public repo free tier) | Platform / CI |
| **INPA / KKL-JNF / IAA / OSM GIS** *(Offline)* | Offline Python Ingestion (`D-017`) | Verified trail & park metadata → `assets_db.json` | **$0 open gov/community data** | Data Pipeline |
