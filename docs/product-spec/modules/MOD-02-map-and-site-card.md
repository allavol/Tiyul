# MOD-02: Map Exploration & Site Detail Card

**Module ID:** `MOD-02` | **Release:** LinkedIn Launch MVP  
**Owned Files:** `src/components/TacticalMap.jsx`, `src/components/FloatingMapCard.jsx`, `src/components/NationalRadarCard.jsx`, `src/components/MapErrorBoundary.jsx`, `src/services/osrmService.js`

## 1. Overview & Purpose
Renders the interactive Leaflet map of all 129 verified Israeli nature sites, crisis reroute vectors, and the consumer-grade Site Detail Card (`FloatingMapCard`) featuring a visual hero header (`D-020`), 4-day weather strip, hourly comfort slider, OSRM drive time, Waze navigation CTA, and visible What-If safety simulation (`D-011`).

## 2. Users & Roles Involved
- `Consumer_Hiker`, `Recruiter_Evaluator`.

## 3. User Stories (by EPIC)
- **EP-02.1 (Must — Site Card Visual Cover 129/129):**
  - As a `Consumer_Hiker`, I want every site card to show a real photo or a clean, region-themed nature hero banner without broken images, so that destinations feel inviting and visual.
  - As a `Recruiter_Evaluator`, I want the site card to work cleanly in both `HE RTL` and `EN LTR`, Light and Dark modes, with instant Waze and What-If actions.

## 4. Functional Requirements
- `MOD02-FR-01`: Render a compact visual hero strip at the top of `FloatingMapCard`: use `asset.photo_url || asset.image_url` when available (54 sites), and fall back seamlessly (both when absent and on `onError`) to a curated region-themed SVG/gradient hero banner keyed by `region_group` (`north`, `haifa_carmel`, `center`, `jerusalem`, `shephelah`, `south`) (`D-020`).
- `MOD02-FR-02`: Display `asset.name_en` as primary (or subtitle) when UI language is `'en'`, and `asset.name` when `'he'`.
- `MOD02-FR-03`: Support logical RTL/LTR alignment across header pills, 4-day forecast cards, hourly comfort slider, drive-time strip, and Waze + What-If footer hub.
- `MOD02-FR-04`: Trigger `AnalyticsService.track('site_card_open', { site_id, region })` on card open and `track('waze_navigate_click', { site_id })` on Waze CTA click.
- `MOD02-FR-05`: Ensure `MapErrorBoundary` catches Leaflet render errors and presents a localized recovery button.

## 5. Business Rules & Validations
- `BR-02-01`: Image loading MUST use `loading="lazy"` and `onError` state fallback so a blocked Wikimedia URL never renders a broken image icon.
- `BR-02-02`: Drive time uses OSRM live estimate when available, falling back smoothly to Haversine `× 1.25` min (minimum 10 min).

## 6. Data (`SITE_ASSET` View Fields)
- Required: `id`, `name`, `region_group`, `location { lat, lng }`, `min_age`, `status`.
- Optional: `name_en`, `photo_url`, `image_url`, `trail_length_km`, `stroller_accessible`, `entrance_fee`, `vulnerabilities[]`.

## 7. Screens & Flows
- **Map Canvas:** Pins colored by safety status (`SAFE`, `WARNING`, `CRITICAL`, `SAFE HAVEN`); clicking pin flies map and opens `FloatingMapCard`.
- **Site Detail Card:** Hero visual → Title & badges → 4-day forecast strip → Hourly slider + comfort badge + drive time → Waze CTA + What-If trigger.
- **Empty/Loading/Error:** Skeleton pulse while weather/OSRM loads; Tier-3 `"⚠️ הערכה בלבד / Estimate Only"` badge if offline; fallback hero gradient on image error.

## 8. States & Lifecycle
- `CLOSED` → `OPEN_SAFE` → `OPEN_SIMULATING_CRISIS` (red banner + Safe Haven reroute CTA) → `REROUTED_TO_SAFE_HAVEN`.

## 9. Permissions
- Public read + interactive simulation for all browser roles.

## 10. Notifications
- Inline safety status banner (`SAFE`, `WARNING`, `CRITICAL`) + offline weather estimate warning pill.

## 11. Reports & Exports
- None.

## 12. Integrations
- Leaflet (CartoDB / OSM tiles), OSRM public routing, Waze deep-link (`https://waze.com/ul?ll=...`), `MOD-04` (`WeatherService`, `AgentCrisisEngine`), `MOD-05` (`AnalyticsService`).

## 13. Acceptance Criteria (Given / When / Then)
- **AC-02.1:** Given any of the 129 sites is selected, when `FloatingMapCard` opens, then either a verified photo or a curated region-themed hero visual renders with zero broken `<img>` elements.
- **AC-02.2:** Given a site's external image URL fails to load, when `onError` fires, then the card switches immediately to the region-themed hero fallback.
- **AC-02.3:** Given UI language is `'en'`, when `FloatingMapCard` renders, then all labels, forecast headings, slider status, Waze button, and What-If prompt render in English (`dir="ltr"`).

## 14. Out of Scope & Open Questions
- Out of scope: Downloading/hosting 75 new real photos locally (R2 `EP-02.2`).
- Open questions: None.
