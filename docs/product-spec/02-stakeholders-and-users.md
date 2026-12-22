# Phase 2: Stakeholders, Personas & Permissions — Tiyuli ("לאן נטייל?")

**Status:** Locked (Gate 2 Approved — `D-016`, `D-017`, `D-018`)  
**Date:** 2026-12-22  
**Depends On:** [01-product-vision.md](01-product-vision.md) (Locked)

---

## 1. Stakeholder Map & RACI

| Stakeholder | Role | Primary Interest / Motivation | R | A | C | I |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **Founder / Product Owner** | Creator, AI PM & Repo Owner | Showcase product rigor, AI safety, clean architecture, and a bug-free live demo on LinkedIn (`D-007`, `D-010`) | X | **X** | | |
| **AI PM / Hiring Managers & Recruiters** | External Evaluators (LinkedIn / GitHub) | Quickly assess product thinking, AI guardrails/evals, UX clarity, and zero-cost engineering within 45–120 seconds (in Hebrew or English) | | | | **X** |
| **Israeli Parents & Weekend Hikers** | End Users (Consumers) | Find safe, age-appropriate, weather-verified trails effortlessly without fear of flash floods, heatstroke, or inaccessible terrain | | | **X** | |
| **BAAL / Engineering AI Agents** | Autonomous Dev, QA & Audit Maintainers | Execute code refactors, maintain 4 automated test suites, enforce $0 cost & security guardrails | **X** | | X | |
| **Open Data & Safety Authorities** *(INPA, KKL-JNF, OSM, Open-Meteo, OSRM, MoH)* | Upstream Data Providers (External) | Accurate attribution, zero abuse of free endpoints, clear disclaimers that users must verify live INPA closures before departure | | | | **X** |

*(R = Responsible, A = Accountable, C = Consulted, I = Informed)*

---

## 2. Personas & User Roles

Because Tiyuli is a **no-login client-side SPA/PWA** (`D-012`), roles are **functional/contextual roles** rather than authenticated database accounts:

### Role 1: `Consumer_Hiker` — "Noa, The Weekend Family Planner" *(Primary Consumer Persona)*
- **Profile:** Israeli parent (32–45) with two kids (e.g., age 2 in stroller + age 6), planning a Saturday morning trip on Thursday/Friday evening or Saturday 07:30 AM.
- **Goals:** Ask in natural Hebrew ("טיול מוצל עם עגלה עד 45 דקות מתל אביב"), verify heat/flood safety at exact departure hour, tap Waze and go.
- **Pain Points:** Outdated hiking blogs, trails with hidden cliffs/ladders unsuitable for toddlers, sudden desert flash-flood or heatwave risk, cluttered military-style dashboards.
- **Frequency of Use:** 2–4× per month (weekends, school holidays).
- **Devices:** 75% Mobile (iOS/Android Safari/Chrome, Hebrew RTL, Light Mode outdoors), 25% Desktop.
- **Tech Literacy:** Moderate — expects consumer polish (Waze / Spotify / Airbnb simplicity), zero patience for jargon or broken UI.

### Role 2: `Recruiter_Evaluator` — "Alex, AI Product Lead / Hiring Manager" *(Primary LinkedIn Portfolio Persona)*
- **Profile:** Hiring manager or senior recruiter clicking the LinkedIn project link (may be Hebrew-speaking in Israel OR English-speaking globally).
- **Goals:** Understand the product vision in 15 seconds (`README` / Onboarding), try 1–2 AI queries (or one-click demo prompts), trigger a **What-If flood/heatwave crisis reroute** (`D-011`), inspect XAI rationale & guardrails, and verify engineering rigor (clean repo, CI passing, no leaked keys, structured specs).
- **Pain Points:** Hebrew-only UI blocking non-Hebrew evaluators (`D-014`), dead links, broken sample queries (e.g., `"מכתש"` returning ruins), obvious UI clipping, or inflated/mismatched README claims.
- **Frequency of Use:** 1–2 visits (2–5 minutes total evaluation window).
- **Devices:** 80% Desktop (Chrome/Edge/Safari, often clicking from LinkedIn web), 20% Mobile (LinkedIn in-app browser).
- **Tech Literacy:** High — actively tests edge cases, inspects GitHub code structure, CI workflows, and architecture decisions.

### Role 3: `QA_Auditor` — "Quality & Safety Reviewer (Founder / Self-Audit Mode)"
- **Profile:** Founder or technical reviewer inspecting AI decision quality, exporting conversation validation logs (`JSON` / Markdown audit report), and checking telemetry/guardrail traces.
- **Goals:** Export structured session audit logs from the chat overflow menu (`⋯`), inspect crisis reasoning in the Safety Operations modal, and verify zero hallucinations.
- **Pain Points:** Audit tools cluttering the main consumer header (already mitigated by `⋯` menu), stale audit schema, or unlinked observability data.
- **Frequency of Use:** Weekly during development/release cycles.
- **Devices:** Desktop.
- **Tech Literacy:** High.

### Role 4: `Data_Maintainer` — "GIS & Content Curator (Offline / Repo Maintainer)"
- **Profile:** Founder + Python ingestion skills (`skills/*.py`) maintaining `assets_db.json`, verifying authority IDs (`INPA-`, `KKL-`, `OSM-REL-`), images, and CI workflows (`Q-006`).
- **Goals:** Ingest verified sites without duplicates (`Haversine < 150m`), maintain complete regional/image metadata, keep CI green and secrets clean.
- **Frequency of Use:** Periodic / per release.
- **Devices:** Local dev environment + GitHub Actions.
- **Tech Literacy:** Expert.

---

## 3. First-Draft Permissions Matrix (Roles × Capabilities)

> Since there is no user login (`D-012`), `Consumer_Hiker`, `Recruiter_Evaluator`, and `QA_Auditor` all operate in the public browser runtime; capabilities are separated by **UI prominence** (Primary Surface vs. Overflow/Secondary Menu vs. Repo/CLI-Only) to protect consumer simplicity and system integrity.

| Capability / Action | `Consumer_Hiker` (Primary UI) | `Recruiter_Evaluator` (Primary + Demo) | `QA_Auditor` (In-App `⋯` Menu) | `Data_Maintainer` (Repo / CLI) |
| :--- | :---: | :---: | :---: | :---: |
| Browse interactive map, filter by region / category / age / origin city / date | ✅ Primary | ✅ Primary | ✅ | ✅ |
| Switch UI Language (`עב RTL` ↔ `EN LTR`) & Theme (`Light` ↔ `Dark`) | ✅ Primary | ✅ Primary (`?lang=en`) | ✅ | ✅ |
| Chat with Hiking AI Agent, tap quick prompts, clear live context pills | ✅ Primary | ✅ Primary | ✅ | ✅ |
| View site detail card (4-day weather, hourly comfort slider, drive time, Waze) | ✅ Primary | ✅ Primary | ✅ | ✅ |
| Trigger **What-If** flood / extreme-heat crisis simulation & reroute vector | ✅ Visible on Card | ✅ Visible on Card | ✅ | ✅ |
| View AI Safety Rationale / Operations breakdown modal | ✅ Secondary (opt-in) | ✅ Secondary (opt-in) | ✅ Primary | ✅ |
| Export session validation audit log (`JSON` / Markdown quality report) | ➖ Hidden in `⋯` | ➖ Available in `⋯` | ✅ Primary (`⋯`) | ✅ |
| Review aggregated user activity & LinkedIn funnel metrics (Google Analytics 4) | ❌ No access | ❌ No access | ✅ GA4 Dashboard (`D-015`) | ✅ GA4 Admin |
| Reset chat session / dismiss onboarding | ✅ | ✅ | ✅ | ✅ |
| Modify `assets_db.json`, NLU rules, GIS ingestion scripts, CI secrets | ❌ No access | ❌ No access | ❌ Read-only | ✅ Git PR + CI |
| Deploy to GitHub Pages (`main`) | ❌ No access | ❌ No access | ❌ No access | ✅ GitHub Actions |

---

## 4. Open Questions & Assumptions Impacting Phase 2
- **`Q-006` (Open):** How frequently will `Data_Maintainer` refresh `assets_db.json` after LinkedIn launch (one-time verified snapshot for launch vs. scheduled GitHub Action)?
- **`A-004` (Open):** Should `QA_Auditor` capabilities remain strictly in the `⋯` export menu + Safety modal, allowing us to remove/archive the unused `AgentObservabilityDashboard.jsx` (621 LOC)?
