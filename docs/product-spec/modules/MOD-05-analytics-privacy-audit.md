# MOD-05: Analytics, Privacy & QA Audit

**Module ID:** `MOD-05` | **Release:** LinkedIn Launch MVP  
**Owned Files:** `src/services/AnalyticsService.js` (new), `src/components/ConsentPill.jsx` (new), `src/services/AgentAuditLogger.js`, `src/services/agent/AgentTelemetryService.js`, `src/utils/telemetry.js`

## 1. Overview & Purpose
Gives the founder real visibility into LinkedIn recruiter & family user activity via **$0 Google Analytics 4 (GA4)** (`D-015`) governed by a lightweight, privacy-first opt-in consent pill (`D-018`), alongside the existing local session audit logger (`JSON`/Markdown export in `⋯`).

## 2. Users & Roles Involved
- `Consumer_Hiker` & `Recruiter_Evaluator` (see consent pill, grant/decline anonymized analytics)
- `Founder / QA_Auditor` (reviews GA4 dashboard & exports session audit JSON)

## 3. User Stories (by EPIC)
- **EP-05.1 (Must — Opt-In Google Analytics 4 & Funnel Tracking):**
  - As the `Founder`, I want GA4 to track anonymized funnel events (page views, language switches, onboarding CTAs, AI queries, site cards, What-If simulations, Waze clicks) so I can evaluate real user & recruiter engagement after posting on LinkedIn.
  - As a `Consumer_Hiker` or `Recruiter_Evaluator`, I want a subtle, non-blocking first-visit consent pill where I can accept or decline anonymous analytics, respecting my privacy under GDPR and Israeli Privacy Law.

## 4. Functional Requirements
- `MOD05-FR-01`: Create `src/services/AnalyticsService.js` reading `import.meta.env.VITE_GA_MEASUREMENT_ID`. When absent or consent !== `'granted'`, all `track()` calls MUST be silent zero-network no-ops.
- `MOD05-FR-02`: Dynamically inject `https://www.googletagmanager.com/gtag/js?id=<ID>` ONLY after `localStorage('tiyuli_analytics_consent') === 'granted'` (never before consent!).
- `MOD05-FR-03`: Configure GA4 with `anonymize_ip: true` and `allow_google_signals: false`.
- `MOD05-FR-04`: Create `src/components/ConsentPill.jsx` — a compact, dismissible bottom floating pill (bilingual `HE RTL` / `EN LTR`, Light/Dark themed) shown only when `consent === 'unset'`, with **Accept** (`אישור`) and **Decline** (`לא תודה`) buttons.
- `MOD05-FR-05`: Instrument the canonical PII-free event catalog:
  - `page_view` (`lang`, `theme`, `referrer_source`)
  - `language_switch` (`from_lang`, `to_lang`)
  - `theme_toggle` (`theme`)
  - `onboarding_action` (`action: 'cta_start' | 'dismiss'`, `lang`)
  - `filter_applied` (`filter_type`, `value`)
  - `agent_query_sent` (`region`, `sub_region`, `min_age`, `feature`, `proposals_count`, `lang` — **NEVER raw text**)
  - `site_card_open` (`site_id`, `region_group`, `lang`)
  - `what_if_crisis_triggered` (`scenario`, `site_id`, `safe_haven_id`, `lang`)
  - `waze_navigate_click` (`site_id`, `region_group`)
- `MOD05-FR-06`: Preserve `AgentAuditLogger` JSON & Markdown report export inside `AgentChatBot`'s `⋯` overflow menu.

## 5. Business Rules & Validations
- `BR-05-01`: **Strict No-PII Rule** — `AnalyticsService.track()` MUST strip/reject any key named `query`, `text`, `message`, `email`, `phone`, `name`, or `lat/lng` raw user coordinates.
- `BR-05-02`: Consent decision (`'granted'` or `'denied'`) persists in `localStorage('tiyuli_analytics_consent')` so the pill never re-prompts after choice.
- `BR-05-03`: Script load failure (e.g., ad-blocker or offline) MUST NEVER throw unhandled exceptions or affect UI rendering.

## 6. Data (`USER_PREFERENCES.analytics_consent`, `AUDIT_LOG_ENTRY`)
| Field | Type | Required | Validation |
| :--- | :--- | :---: | :--- |
| `analytics_consent` | `'unset' \| 'granted' \| 'denied'` | Yes | Stored in `localStorage('tiyuli_analytics_consent')` |
| `measurement_id` | `string` (`/^G-[A-Z0-9]+$/`) | Optional | `import.meta.env.VITE_GA_MEASUREMENT_ID` |

## 7. Screens & Flows
- **Consent Pill (`ConsentPill`):** Compact floating pill at bottom corner (does not cover map search, chat button, or onboarding CTA). Disappears immediately on Accept/Decline.
- **Empty/Loading/Error:** Invisible when Measurement ID is unset or choice already saved; ad-blocker safe.

## 8. States & Lifecycle
- `UNSET` (pill visible if GA ID configured) → `GRANTED` (inject `gtag.js` + flush initial `page_view`) | `DENIED` (hide pill, zero Google network calls).

## 9. Permissions
- Visitors control their own consent; only Founder accesses GA4 dashboard; `QA_Auditor` accesses `⋯` audit JSON export.

## 10. Notifications
- One-time non-intrusive consent pill on first visit.

## 11. Reports & Exports
- GA4 real-time & funnel reports (external GA4 console); local JSON & Markdown audit log export (`AgentAuditLogger`).

## 12. Integrations
- Google Analytics 4 (`googletagmanager.com/gtag/js`, $0 tier) via GitHub Secret `VITE_GA_MEASUREMENT_ID`.

## 13. Acceptance Criteria (Given / When / Then)
- **AC-05.1:** Given a first-time visitor lands on the app before clicking Accept, when inspecting the DOM/network, then NO `googletagmanager.com` script tag is loaded.
- **AC-05.2:** Given a visitor clicks Accept (and `VITE_GA_MEASUREMENT_ID` is set), when they switch language, open a site card, and run a What-If crisis simulation, then `gtag('event', ...)` is invoked with structured non-PII parameters.
- **AC-05.3:** Given a caller attempts to pass raw user text (`message` or `text`) into `AnalyticsService.track()`, when sanitized, then those keys are stripped before forwarding.

## 14. Out of Scope & Open Questions
- Out of scope: Server-side analytics proxy, session replay (Hotjar/FullStory), or paid analytics tiers.
- Open questions: Founder to paste `VITE_GA_MEASUREMENT_ID` into GitHub Repository Secrets before final deploy (`A-009`).
