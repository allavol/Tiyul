# MOD-01: Shell, Localization & Navigation

**Module ID:** `MOD-01` | **Release:** LinkedIn Launch MVP  
**Owned Files:** `src/App.jsx`, `src/components/LuxeTopBar.jsx`, `src/components/OnboardingModal.jsx`, `src/i18n/translations.js` (new), `vite.config.js`, `index.html`

## 1. Overview & Purpose
Provides the consumer-facing application frame, unified Light/Dark theming, bilingual **Hebrew (`RTL`) ↔ English (`LTR`)** switching (`D-014`), top filter controls across all 6 Israeli regions, origin city selector, visit date selector, first-run onboarding, and PWA metadata.

## 2. Users & Roles Involved
- `Consumer_Hiker` (Hebrew RTL default, Light Mode default)
- `Recruiter_Evaluator` (Hebrew RTL or English LTR via `EN / עב` toggle or `?lang=en`)

## 3. User Stories (by EPIC)
- **EP-01.1 (Must — Bilingual UI & Recruiter Demo Toggle):**
  - As a `Recruiter_Evaluator`, I want to switch the UI to English (`LTR`) or open `?lang=en`, so that I can evaluate Tiyuli's AI features without knowing Hebrew.
  - As a `Consumer_Hiker`, I want the app to open in native Hebrew (`RTL`) and remember my chosen language/theme, so that it feels natural every weekend.
- **EP-01.2 (Must — Consumer Branding & Region Filter Parity):**
  - As a `Consumer_Hiker`, I want to filter sites in `Shephelah` and `Haifa & Carmel` directly in the top bar, so that all 129 verified sites are reachable by filter.
  - As a `Recruiter_Evaluator`, I want clean consumer branding without leftover military/tactical jargon in the PWA manifest or headers, so that the brand voice matches a family hiking product.

## 4. Functional Requirements
- `MOD01-FR-01`: Read initial language from URL param `?lang=en|he` → `localStorage('tiyuli_lang')` → default `'he'`.
- `MOD01-FR-02`: Dynamically update `document.documentElement.lang` (`he`/`en`) and `document.documentElement.dir` (`rtl`/`ltr`) whenever language changes.
- `MOD01-FR-03`: Provide a visible `עב / EN` toggle pill in `LuxeTopBar` alongside the Light/Dark theme toggle.
- `MOD01-FR-04`: Localize all UI chrome strings in `LuxeTopBar`, `OnboardingModal`, `FloatingMapCard`, `AgentChatBot`, `AgentOperationsModal`, and `ConsentPill` via `src/i18n/translations.js`.
- `MOD01-FR-05`: Add `shephelah` ("שפלה / Shephelah") and `haifa_carmel` ("חיפה והכרמל / Haifa & Carmel") options to `LuxeTopBar` region filter so all 6 `region_group` values in `assets_db.json` are selectable.
- `MOD01-FR-06`: Update `vite.config.js` PWA manifest `name` and `package.json` `description` to consumer-friendly hiking advisor copy (zero `"Tactical"` / `"GeoGuard"` jargon, `D-011`).

## 5. Business Rules & Validations
- `BR-01-01`: Unknown `?lang=` query values fall back silently to `'he'`.
- `BR-01-02`: Visit dates > 5 days ahead display the forecast horizon notice cleanly in both `he` and `en`.
- `BR-01-03`: `Escape` key closes topmost modal/drawer (`AgentOperationsModal` → `AgentChatBot` → `FloatingMapCard` → `NationalRadarCard`).

## 6. Data (Owned Entity: `USER_PREFERENCES`)
| Field | Type | Required | Storage & Validation |
| :--- | :--- | :---: | :--- |
| `lang` | `'he' \| 'en'` | Yes | `localStorage('tiyuli_lang')`, default `'he'` |
| `theme` | `'light' \| 'dark'` | Yes | React state / `localStorage('tiyuli_theme')`, default `'light'` |
| `origin_city` | `string` | Yes | `osrmService` `localStorage`, default `'תל אביב'` |
| `onboarded` | `boolean` | Yes | `localStorage('tiyuli_onboarded')` |

## 7. Screens & Flows
- **Top Bar (`LuxeTopBar`):** Brand mark, site count pill, `עב/EN` toggle, Light/Dark toggle, filters (Origin City, Region [6], Category, Age/Difficulty, Date, Reset).
- **Onboarding Modal (`OnboardingModal`):** Localized welcome headline, sample AI query preview, primary CTA (`Start Planning`), dismiss button.
- **States:** Empty filter match displays clear reset CTA; loading weather shows non-blocking spinner; localStorage exceptions degrade gracefully without crash.

## 8. States & Lifecycle
- `BOOT` → check `?lang` & `localStorage` → `ONBOARDING` (first visit) or `ACTIVE_EXPLORE`.
- Switching `he` ↔ `en` preserves active map selection, selected site card, and chat history without page reload.

## 9. Permissions
- Accessible to all public browser roles (`Consumer_Hiker`, `Recruiter_Evaluator`, `QA_Auditor`).

## 10. Notifications
- In-app forecast horizon banner when `daysAhead > 5`.

## 11. Reports & Exports
- None owned directly (delegated to `MOD-05`).

## 12. Integrations
- `MOD-05` (`AnalyticsService.track('language_switch')`, `track('theme_toggle')`, `track('filter_applied')`, `track('onboarding_cta_click')`).

## 13. Acceptance Criteria (Given / When / Then)
- **AC-01.1:** Given a visitor opens `/?lang=en`, when the app renders, then `document.documentElement.dir === 'ltr'`, `lang === 'en'`, and the TopBar, Onboarding, and Chat CTA render in English.
- **AC-01.2:** Given a user selects `שפלה` or `חיפה והכרמל` in `LuxeTopBar`, when the map filters update, then only sites matching that `region_group` appear (10 and 9 sites respectively).
- **AC-01.3:** Given the production PWA manifest is built, when inspecting `manifest.webmanifest`, then no military/tactical strings (`Tactical`, `GeoGuard`, `חמ"ל`, `OSINT`) appear.

## 14. Out of Scope & Open Questions
- Out of scope: Full editorial English translation of long-form Hebrew historical descriptions inside `assets_db.json` (R2).
- Open questions: None.
