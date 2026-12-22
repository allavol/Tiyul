# MOD-03: Conversational AI Hiking Agent

**Module ID:** `MOD-03` | **Release:** LinkedIn Launch MVP  
**Owned Files:** `src/components/AgentChatBot.jsx`, `src/services/AgentBotService.js`, `src/services/agent/AgentNLUParser.js`, `src/services/agent/AgentRulesEngine.js`, `src/services/agent/AgentGeoEngine.js`, `src/services/agent/AgentTaxonomy.js`, `src/services/agent/AgentSemanticService.js`, `src/workers/semanticWorker.js`

## 1. Overview & Purpose
Delivers the core differentiating AI experience: a deterministic, zero-hallucination, $0-cost conversational trip advisor with multi-turn memory, strict safety guardrails (SOS, Israel bounds, water negation, weakest-link age), sub-region precision (Makhtesh/crater), lazy browser embeddings (`D-019`), live editable context filter pills, and inline XAI rationale chips.

## 2. Users & Roles Involved
- `Consumer_Hiker`, `Recruiter_Evaluator`, `QA_Auditor` (via `⋯` audit menu).

## 3. User Stories (by EPIC)
- **EP-03.1 (Must — Sub-Region Precision & RTL Pill Overflow Fix):**
  - As a `Consumer_Hiker`, when I ask `"בא לי מסלול במכתש"`, I want strictly crater trails (Makhtesh Ramon / Great Crater) rather than unrelated Negev ruins like Tel Arad, so that I trust the agent's geographic intelligence.
  - As a `Consumer_Hiker`, when 4 context filter pills are active in Hebrew RTL, I want all pills fully visible and clickable without clipping at the left border.
- **EP-03.2 (Must — Lazy Semantic Worker Performance):**
  - As a `Recruiter_Evaluator` on mobile or desktop, I want the map and landing page to load instantaneously without downloading the semantic model until I open the chat (`D-019`).
- **EP-01.1 (Shared — Bilingual Chat Demo):**
  - As an English-speaking `Recruiter_Evaluator`, I want English chat chrome, one-tap English sample prompts, and clean English/bilingual proposal cards so I can test the AI agent end-to-end.

## 4. Functional Requirements
- `MOD03-FR-01`: In `AgentGeoEngine.filterCandidatesByGeo`, when `state.subRegionKeyword === 'crater'`, strictly restrict candidates to verified crater sites (`מכתש`, `רמון`, `מנסרה`, `יורקעם`, `ארדון`, `סהרונים`, `חרוט`, `ערוד`, `נקרות`, `מעלה אברהם`) whenever crater candidates exist, and exclude non-crater sites (`תל ערד`, `תל באר שבע`, `ממשית`).
- `MOD03-FR-02`: In `AgentRulesEngine.rankCandidates`, boost verified crater hiking trails decisively (`+100`) and keep field schools / facilities penalized (`-20`) so flagship trails (`פארק צבעי מכתש רמון והמנסרה`, `עין יורקעם`, `חולות צבעוניים - המכתש הגדול`, `הר רמון`) lead top 3.
- `MOD03-FR-03`: In `AgentChatBot.jsx`, change the Live Context Filter Bar from single-line `overflow-x-auto` clipping to `flex-wrap` with balanced horizontal padding (`px-3 py-2 gap-1.5`) so 4+ pills wrap cleanly on 1–2 rows in both RTL and LTR with zero clipping.
- `MOD03-FR-04`: Trigger `AgentSemanticService.init()` lazily only when `isOpen` transitions to `true` (first chat open), never on initial page boot (`D-019`); deterministic NLU responds immediately while the worker warms up.
- `MOD03-FR-05`: Provide localized chat header, quick-prompt chips (including a crater & family demo prompt in both HE and EN), input placeholder, context pill labels, and proposal card labels when `lang === 'en'`.
- `MOD03-FR-06`: Emit anonymized `agent_query_sent` event to `AnalyticsService` (`{ region, sub_region, min_age, feature, lang, proposals_count }` — zero raw text).

## 5. Business Rules & Validations
- `BR-03-01`: Zero-hallucination invariant — every returned proposal MUST exist in `assets_db.json`.
- `BR-03-02`: Weakest-link age rule — `site.min_age <= targetAge` always enforced.
- `BR-03-03`: Water negation gate — zero water/stream sites when `excludeWater === true`.
- `BR-03-04`: SOS distress trapdoor (`100/101/102`) overrides all normal trip planning immediately.
- `BR-03-05`: Loop breaker — after 3 evasive replies, select safe defaults and produce grounded proposals.

## 6. Data (`CONVERSATION_SESSION`, `CONVERSATION_TURN`, `PROPOSAL_RESULT`)
- `sessionState`: `{ region, regionLabel, subRegionKeyword, timing, timingLabel, minAge, minAgeLabel, feature, featureLabel, excludeWater, excludeRegions[], originCoords, maxDistanceKm, lastProposals[] }`.

## 7. Screens & Flows
- **Chat Drawer / Panel:** Compact header (brand, semantic status pill, reset, `⋯` QA menu) → Live Context Filter Bar (`flex-wrap`) → Message stream (bot/user bubbles + compact proposal cards with XAI chips + quick replies) → Composer input.
- **Empty/Loading/Error:** Initial welcome + 3–4 quick demo chips; typing indicator while weather resolves; graceful fallback message on zero-result contradictory query.

## 8. States & Lifecycle
- `CLOSED` (worker dormant) → `OPEN_WARMING` (deterministic NLU active, worker lazy-initializing) → `ACTIVE_CONVERSATION` → `SOS_ALERT` or `RESET`.

## 9. Permissions
- Public chat for all roles; `⋯` export/quality report targeted at `QA_Auditor`.

## 10. Notifications
- Inline SOS emergency banner, dog/BBQ regulation notices, seasonal contradiction notices, and offline weather disclaimer inside proposal rationale.

## 11. Reports & Exports
- `⋯` menu → `Download Validation Log (JSON)` and `Quality Report` modal (handled by `MOD-05`).

## 12. Integrations
- `MOD-04` (`WeatherService`, `AgentCrisisEngine`), `MOD-05` (`AgentAuditLogger`, `AnalyticsService`), `MOD-06` (`assets_db.json`).

## 13. Acceptance Criteria (Given / When / Then)
- **AC-03.1:** Given a fresh session, when the user sends `"בא לי מסלול במכתש"`, then all returned proposals are verified Makhtesh/crater sites and none are `תל ערד`, `תל באר שבע`, or `ממשית`.
- **AC-03.2:** Given 4 context pills (`region`, `timing`, `minAge`, `feature`) are active in Hebrew RTL on desktop (380px drawer) and mobile, when rendered, then every pill's bounding box stays fully within the chat panel width (zero left-edge clipping).
- **AC-03.3:** Given the app loads cold before chat is opened, when inspecting network/worker activity, then `semanticWorker.js` is NOT started until the user opens the chat.

## 14. Out of Scope & Open Questions
- Out of scope: Splitting `AgentNLUParser.js` / `AgentBotService.js` / `AgentChatBot.jsx` into smaller files (deferred to R2 `EP-03.3`).
- Open questions: None.
