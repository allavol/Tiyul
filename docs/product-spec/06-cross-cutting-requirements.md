# Phase 6: Cross-Cutting Requirements — Tiyuli ("לאן נטייל?")

**Status:** Draft for Gate 6 Review  
**Date:** 2026-12-22  
**Referenced By:** `MOD-01` through `MOD-06`

---

## 1. Authentication & Identity (`D-012`)
- **No-Login Architecture:** Public browser SPA/PWA with zero user registration, passwords, sessions, or cloud identity store.
- **Role Separation:** Functional separation by UI prominence (`Primary` vs `⋯` QA menu vs `Git/CLI Maintainer`).

## 2. Security & Secrets Hygiene (`EP-06.1`)
- **Zero Hardcoded Secrets:** No API keys, tokens, or fallback secrets committed anywhere in code, `.env.example`, or `.github/workflows/*.yml`.
- **Environment Injection:** Optional keys (`VITE_TOMORROW_IO_API_KEY`, `VITE_GA_MEASUREMENT_ID`) injected strictly via GitHub Repository Secrets at build time.
- **Prompt Injection & Safety Guardrails:** 5-layer local defense blocking jailbreaks, out-of-Israel routing, military firing zones, and political/violent off-topic prompts (`docs/HIKING_AGENT_MASTER_PROMPT.md`).
- **XSS / Safe Rendering:** Zero `dangerouslySetInnerHTML` on user-supplied chat strings; all chat messages rendered via React text nodes.

## 3. Privacy & Regulation (Israeli Privacy Protection Law & GDPR) (`D-015`, `D-018`)
- **Opt-In Analytics:** Google Analytics 4 (`gtag.js`) MUST NOT load or transmit data until the visitor explicitly clicks **Accept** on the first-visit `ConsentPill` (`localStorage('tiyuli_analytics_consent') === 'granted'`).
- **Strict No-PII Policy:** `AnalyticsService` strips any free-text/PII fields (`text`, `query`, `message`, `email`, `phone`, raw user GPS) before sending structured event metadata (`lang`, `region`, `min_age`, `scenario`, `site_id`).
- **Third-Party Data Minimization:** Weather (`Open-Meteo` / `Tomorrow.io`) and routing (`OSRM`) receive only site/origin-city coordinates — zero user identity headers.
- **IP Anonymization:** GA4 configured with `anonymize_ip: true` and `allow_google_signals: false`.

## 4. Localization, Hebrew RTL & English LTR (`D-002`, `D-014`)
- **Default Locale:** Hebrew (`lang="he"`, `dir="rtl"`).
- **Secondary Locale:** English (`lang="en"`, `dir="ltr"`) toggleable in 1 click (`עב / EN`) or via `?lang=en` URL parameter for LinkedIn recruiters.
- **Layout Resilience:** Use CSS logical properties (`ms-`, `me-`, `ps-`, `pe-`, `flex-wrap`) so context pills, icons, cards, and modals never clip or invert across RTL ↔ LTR switches.
- **Theme Parity:** Full visual contrast parity across **Light Mode** (default) and **Dark Mode** (`D-005`).

## 5. Accessibility (WCAG 2.1 AA Target)
- Keyboard navigation: `Escape` closes topmost modal/drawer (`App.jsx`); all buttons and pills have `aria-label` / `title` attributes and visible focus rings.
- Contrast: Text contrast ratio `>= 4.5:1` in both Light and Dark themes; status alerts combine color + iconography + explicit text (never color alone).
- Semantic landmarks: `<header>`, `<main>`, dialog roles for `OnboardingModal` and `AgentOperationsModal`.

## 6. Performance & Scale (`D-019`)
- **Initial Load:** Deterministic Hebrew/English NLU responds in `< 10ms` client-side; `@huggingface/transformers` Web Worker is **lazy-loaded only on first chat open** (`D-019`) so cold page load stays lean on mobile and LinkedIn in-app browsers.
- **Caching:** Weather responses cached for 30 min per rounded coordinate (`lat3,lng3`); Leaflet map tiles & Google Fonts cached via Workbox PWA (`vite-plugin-pwa`).
- **Scale Cost:** Static GitHub Pages CDN + client-side inference guarantees **$0/month** even during viral LinkedIn traffic spikes (`D-001`).

## 7. Audit Log (`MOD-05`)
- Local turn-by-turn session audit log (`AgentAuditLogger.js`) capturing ISO-8601 timestamp, extracted state, proposals, and latency — exportable as `JSON` or Markdown report via the chat `⋯` menu.
- Never uploaded automatically without explicit user action.

## 8. Analytics & Funnel Tracking (`D-015`)
- Canonical GA4 events: `page_view`, `language_switch`, `theme_toggle`, `onboarding_action`, `filter_applied`, `agent_query_sent`, `site_card_open`, `what_if_crisis_triggered`, `waze_navigate_click`.
- Graceful silent no-op when `VITE_GA_MEASUREMENT_ID` is unset (CI / Vitest / Playwright / local dev).

## 9. Admin, Content Maintenance & Back-Office (`D-017`)
- Curated static `assets_db.json` updated via offline Python skills (`skills/ingest_verified_sites.py`) enforcing Authority ID, Israel BBox, Haversine `< 150m` deduplication, and Jaccard `>= 0.75` name similarity.
- Zero runtime admin panel required (minimizes attack surface & keeps cost at $0).

## 10. Environments, Backups & Monitoring
- **Environments:** Local Dev (`localhost:5173`), CI Verification (`GitHub Actions ubuntu-latest`), Production (`https://allavol.github.io/Tiyul/` via `gh-pages`).
- **Backups:** Full version history in Git (`allavol/Tiyul`); `assets_db.json` backed up with every commit.
- **Monitoring:** GitHub Actions CI status badges + GA4 real-time engagement dashboard + `MapErrorBoundary` UI recovery.

## 11. Data Migration & Cleanliness (`D-016`)
- Removing 7 unused legacy components and root scratch HTML files requires zero user data migration.
- Existing `localStorage` keys (`tiyuli_onboarded`, origin city) remain backwards-compatible; new keys (`tiyuli_lang`, `tiyuli_analytics_consent`) default cleanly when absent.
