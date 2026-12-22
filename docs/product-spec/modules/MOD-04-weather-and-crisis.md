# MOD-04: Weather Fusion & Crisis Rerouting Engine

**Module ID:** `MOD-04` | **Release:** LinkedIn Launch MVP  
**Owned Files:** `src/services/WeatherService.js`, `src/utils/weatherUtils.js`, `src/services/AgentService.js`, `src/services/agent/AgentCrisisEngine.js`, `src/components/AgentOperationsModal.jsx`

## 1. Overview & Purpose
Provides 100%-available, $0-cost 3-tier weather intelligence (`Tomorrow.io` via secret → `Open-Meteo` → deterministic Tier-3 offline simulation with explicit `"⚠️ הערכה בלבד / Estimate Only"` badge) and dynamic Haversine crisis rerouting for flash floods and extreme heatwaves, surfaced via visible site-card What-If controls and a consumer-friendly Safety Operations Modal (`D-011`).

## 2. Users & Roles Involved
- `Consumer_Hiker`, `Recruiter_Evaluator`, `QA_Auditor`.

## 3. User Stories (by EPIC)
- **EP-04.1 (Should — Consumer-Friendly Safety Operations Modal):**
  - As a `Consumer_Hiker` or `Recruiter_Evaluator`, when I trigger a What-If flood/heatwave simulation or open the AI safety summary modal, I want clear, trustworthy family-safety wording in Hebrew or English (not military C4I jargon), so that the safety intelligence feels empowering and credible.

## 4. Functional Requirements
- `MOD04-FR-01`: Maintain strict 3-tier weather waterfall with 30-min coordinate cache (`lat3,lng3`): Tier 1 (`Tomorrow.io` ONLY when `import.meta.env.VITE_TOMORROW_IO_API_KEY` is configured) → Tier 2 (`Open-Meteo`, $0) → Tier 3 (local offline estimate with `isEstimateOnly: true` and mandatory visible warning badge).
- `MOD04-FR-02`: Dynamically evaluate `FLOOD` and `HEATWAVE` What-If scenarios for any site by matching vulnerability profile against `Safe Haven` assets via Haversine distance + estimated drive time (zero hardcoded fallback IDs).
- `MOD04-FR-03`: Localize `AgentOperationsModal` and scenario alert banners into both Hebrew (`RTL`) and English (`LTR`) using consumer safety language (`"מרכז בטיחות AI"` / `"AI Safety Center"` instead of `"חמ"ל טקטי / C4I"`).
- `MOD04-FR-04`: Emit `what_if_crisis_triggered` event (`{ scenario, site_id, safe_haven_id, lang }`) to `AnalyticsService`.

## 5. Business Rules & Validations
- `BR-04-01`: Thermal escalation thresholds: `>= 33°C` raises exposed stroller trails to `4+`; `>= 36°C` raises exposed trails to `7+`; `>= 40°C` blocks exposed desert routes and recommends `Safe Haven` alternatives.
- `BR-04-02`: Tier-3 offline fallback MUST always expose `isEstimateOnly: true` and display the amber estimate warning pill.

## 6. Data (`WEATHER_SNAPSHOT`, `CRISIS_EVENT`)
- `WEATHER_SNAPSHOT`: `{ cacheKey, tier, isLive, isEstimateOnly, tempMax, tempMin, precipProb, conditions, heatLoad, hourly[], expiresAt }`.
- `CRISIS_EVENT`: `{ scenario, affectedSiteId, safeHavenId, distanceKm, driveMinutes, rationale }`.

## 7. Screens & Flows
- **What-If Bar** inside `FloatingMapCard` + **Active Crisis Banner** on map + **Safety Operations Modal** (`AgentOperationsModal`).
- **Empty/Loading/Error:** Instant deterministic failsafe when APIs are offline.

## 8. States & Lifecycle
- `NORMAL` → `PROCESSING` → `ALERT_REROUTED` (animated vector to Safe Haven) → `RESET_TO_NORMAL`.

## 9. Permissions
- All browser roles can run non-destructive What-If simulations.

## 10. Notifications
- In-app amber warning (offline estimate) and red crisis alert banner (flood/heatwave reroute with Safe Haven CTA).

## 11. Reports & Exports
- Crisis decisions logged into session audit trail (`MOD-05`).

## 12. Integrations
- `Tomorrow.io` (optional secret), `Open-Meteo` ($0 live), `MOD-05` (`AnalyticsService`), `MOD-06` (`assets_db.json`).

## 13. Acceptance Criteria (Given / When / Then)
- **AC-04.1:** Given `VITE_TOMORROW_IO_API_KEY` is unset, when weather is fetched, then Tier 1 is skipped cleanly and Tier 2 (`Open-Meteo`) returns live weather with zero console errors.
- **AC-04.2:** Given a flood-vulnerable site is selected, when the user triggers What-If Flood, then the site status becomes `CRITICAL`, the nearest `Safe Haven` is calculated dynamically, a reroute vector renders on the map, and consumer-friendly copy appears in the active language (`he`/`en`).

## 14. Out of Scope & Open Questions
- Out of scope: Paid real-time push SMS/email alerts.
- Open questions: None.
