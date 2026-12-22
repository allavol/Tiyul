<div dir="rtl">

# יומן הנחות (Assumptions Log) — Tiyuli

> **מזהה יציב:** `A-XXX` | כל דרישה או עובדה שטרם אושרה במפורש על ידי המשתמש מסומנת כ-`[Assumption]`.

| ID | ההנחה (`[Assumption]`) | כיצד לאמת | סיכון אם ההנחה שגויה | סטטוס |
| :--- | :--- | :--- | :--- | :---: |
| **A-001** | `Validated (D-012)` Product remains 100% no-login client-side SPA/PWA for the LinkedIn launch. | Confirmed at Gate 1. | N/A | Validated |
| **A-002** | `Validated (D-008/D-009)` Spec docs are written in English in `docs/product-spec/` inside the repo as the single source of truth (flagging Hebrew/RTL needs). | אושר ב-Gate 0. | N/A | Validated |
| **A-003** | `Validated (D-007/D-010)` Dual audience: Israeli families (consumer UX) + AI PM / AI Builder recruiters (LinkedIn portfolio showcase). | אושר ב-Gate 0. | N/A | Validated |
| **A-004** | `Validated (D-016)` Remove 7 unused legacy components (1,557 LOC), unused `siteImages.js`, and root scratch HTMLs; keep QA audit export in `⋯`. | Confirmed at Gate 2. | N/A | Validated |
| **A-005** | `Validated (Gate 0)` No additional external sources beyond the repository files and validation audit logs. | אושר ב-Gate 0. | N/A | Validated |
| **A-006** | `Validated (D-020)` Render verified photo when present (54 sites) + curated region-themed visual header for the remaining 75 sites ($0 cost, zero broken images). | Confirmed at Gate 3. | N/A | Validated |
| **A-007** | `Validated (D-018)` Weather/OSRM receive only coordinates/city names; GA4 loads only after lightweight opt-in consent and logs strictly anonymized event metadata (never raw PII). | Confirmed at Gate 2. | N/A | Validated |
| **A-008** | `Validated (D-013)` Live GitHub Pages deployment from `main` (`https://allavol.github.io/Tiyul/`) is the primary public URL featured on LinkedIn. | Confirmed at Gate 1. | N/A | Validated |
| **A-009** | `[Assumption]` GA4 Measurement ID (`G-XXXXXXXXXX`) will be injected safely via `.env` / GitHub Actions Secret (`VITE_GA_MEASUREMENT_ID`), with automatic no-op when absent (e.g. in local tests/CI). | Confirm whether Measurement ID is ready now or configured at deploy time. | Analytics fails to initialize in production or throws errors in automated tests. | Open |

</div>
