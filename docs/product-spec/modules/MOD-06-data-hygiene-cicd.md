# MOD-06: GIS Data, Repo Hygiene & CI/CD Portfolio Platform

**Module ID:** `MOD-06` | **Release:** LinkedIn Launch MVP  
**Owned Files:** `assets_db.json`, `.github/workflows/ci.yml`, `.github/workflows/visual-tests.yml`, `README.md`, `package.json`, `skills/*.py`, `tests/*`

## 1. Overview & Purpose
Ensures the repository, data catalog, CI/CD pipeline, and public GitHub Pages deployment meet top-tier AI PM / Engineering portfolio standards: zero leaked secrets, zero dead legacy code (`D-016`), verified 129-site GIS dataset (`D-017`), 4 green automated test suites, and an accurate, compelling LinkedIn-ready `README.md`.

## 2. Users & Roles Involved
- `Data_Maintainer`, `Recruiter_Evaluator` (inspecting GitHub repo & live demo).

## 3. User Stories (by EPIC)
- **EP-06.1 (Must — CI Security & Secret Scrubbing):**
  - As the `Founder`, I want zero hardcoded API keys in `.github/workflows/ci.yml` and clean GitHub Secret wiring for `VITE_TOMORROW_IO_API_KEY` and `VITE_GA_MEASUREMENT_ID`, so that recruiters auditing the repo see strong security hygiene.
- **EP-06.2 (Must — Repo Hygiene & Dead-Code Cleanup):**
  - As a `Recruiter_Evaluator` browsing `src/components/`, I want to see only active, purposeful components without 1,557 lines of dead legacy code or stray root `.html` mockup files (`D-016`).
- **EP-06.3 (Must — LinkedIn Showcase README & Live GH Pages Deploy):**
  - As a `Recruiter_Evaluator` clicking from LinkedIn, I want an accurate, scannable `README.md` (129 sites, architecture diagram, live Hebrew + `?lang=en` English demo links, 4-suite test badges, Product Spec link) and a live GitHub Pages deployment on `main` (`D-013`).

## 4. Functional Requirements
- `MOD06-FR-01`: Remove the hardcoded fallback string `'2HESE6nVPsY0maF3uYCOwT0B3OcAx6lu'` from `.github/workflows/ci.yml`; pass `${{ secrets.VITE_TOMORROW_IO_API_KEY }}` and `${{ secrets.VITE_GA_MEASUREMENT_ID }}` cleanly (empty string when unset).
- `MOD06-FR-02`: Remove the 7 unused legacy React components (`AgentLogView.jsx`, `AgentObservabilityDashboard.jsx`, `NexusFooter.jsx`, `NexusTopBar.jsx`, `SiteCardList.jsx`, `SiteChunkyCard.jsx`, `TacticalSidebar.jsx`), unused `src/utils/siteImages.js`, and temporary root HTML mockups (`mockup-clarity.html`, `mockup-trailhead.html`, `preview_proposals.html`, `redteam_audit.html`, `observability_tests_dashboard.html`, `agent_comparison_table.html`, `tiyuli-remaining-work-plan-sprint-2-3.html`).
- `MOD06-FR-03`: Update `.env.example` documenting optional `VITE_TOMORROW_IO_API_KEY` and `VITE_GA_MEASUREMENT_ID` with clear setup comments.
- `MOD06-FR-04`: Rewrite `README.md` with accurate metrics (`129 verified sites`, `20 Safe Havens`, exact passing test counts across all 4 suites), direct links to Live Demo (`Hebrew` & `English ?lang=en`), link to `docs/product-spec/` (showcasing AI PM methodology!), architecture diagram, and zero-cost breakdown.
- `MOD06-FR-05`: Verify all 4 mandatory test suites + `npm run build` pass 100% before merging to `main` and deploying to GitHub Pages.

## 5. Business Rules & Validations
- `BR-06-01`: No file deleted in `MOD06-FR-02` may be referenced by any active component or passing test (verified via `git grep` + full test run).
- `BR-06-02`: `assets_db.json` continues to pass all Python zero-hallucination validations (`tests/test_skills.py`).

## 6. Data (`SITE_ASSET` Source of Truth)
- `assets_db.json`: 129 verified records across 6 `region_group` values (`north`: 39, `south`: 28, `jerusalem`: 24, `center`: 19, `shephelah`: 10, `haifa_carmel`: 9), 20 `Safe Haven` assets, 54 photo URLs.

## 7. Screens & Flows
- GitHub Repository Landing (`README.md` + `docs/product-spec/`) → Live GitHub Pages URL (`https://allavol.github.io/Tiyul/` & `https://allavol.github.io/Tiyul/?lang=en`).

## 8. States & Lifecycle
- Feature branch → Local 4-suite verification → PR / CI Green → Merge to `main` → Automated `gh-pages` deployment.

## 9. Permissions
- Repo write/deploy restricted to `Data_Maintainer` (Founder).

## 10. Notifications
- GitHub Actions CI status badges & workflow run results.

## 11. Reports & Exports
- CI test logs, Playwright artifacts, `docs/product-spec/` deliverables.

## 12. Integrations
- GitHub Actions, GitHub Pages (`peaceiris/actions-gh-pages`), Python offline GIS skills (`INPA`, `KKL-JNF`, `IAA`, `OSM`).

## 13. Acceptance Criteria (Given / When / Then)
- **AC-06.1:** Given `.github/workflows/ci.yml` is scanned for hardcoded secrets, then zero raw API keys exist anywhere in the repo.
- **AC-06.2:** Given all 7 unused components and scratch root HTML files are removed, when running `npm test`, `npm run test:resilience`, `python -m unittest tests/test_skills.py`, `npx playwright test tests/chat_resilience.spec.js`, and `npm run build`, then all 5 pass with exit code 0.
- **AC-06.3:** Given `README.md` is reviewed, then site counts (`129`), test counts, live demo links (`HE` & `?lang=en`), and product spec links match reality 100%.

## 14. Out of Scope & Open Questions
- Out of scope: Automated weekly GIS scraping in CI (`D-017`).
- Open questions: None.
