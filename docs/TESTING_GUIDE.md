<div dir="rtl">

# מדריך הבדיקות המלא — טיולי (Tiyuli QA & Testing Guide)

> **מטרת המסמך:** מפה אחת מסודרת של כל סוגי הבדיקות במאגר, מה בדיוק כל בדיקה תופסת, פקודת ההרצה המדויקת, איפה נשמר הדוח, והנחיות בטיחות זיכרון ל-Windows (מניעת קריסות IDE / OOM).  
> **עלות הפעלה:** **`$0.00`** — כל הבדיקות רצות מקומית או ב-GitHub Actions ללא קריאות API בתשלום.

---

## טבלת-על: כל סוגי הבדיקות ופקודות ההרצה

| # | סוג הבדיקה | מה היא בודקת? | פקודת הרצה | דוח / פלט |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **בדיקות יחידה ואינטגרציה (Vitest)** | לוגיקת NLU, גילאים, זיכרון משפחתי, דיווחי שטח, קליטה סלולרית, נגישות, קישורים רשמיים, GA4, AI היברידי (`F22`) ורגרסיות UX (`37` קבצים). | `npm test` *(או במצב חסכוני ב-Windows: `npx vitest run --pool=forks --maxWorkers=1`)* | פלט מסוף |
| **1ב** | **יומן רגרסיות וסיבות שורש (`Bug Regressions Ledger`)** | משחזר אוטומטית את **כל** תיקוני הבאגים ההיסטוריים מתוך [tests/bug_regressions_ledger.json](../tests/bug_regressions_ledger.json) ומוודא שתיקון חדש לא שבר תיקון קודם (כלל #8 ב-`AGENTS.md`). | `npx vitest run tests/bug_regressions_ledger.test.js` | פלט מסוף |
| **2** | **עמידות ומניעת לופים (Resilience)** | 65 תרחישי קיצון: תשובות מתחמקות, מחזורי איפוס, סתירות אקלים, SOS, שטחי אש, גזרות חסומות, וריצת 30 תורות רצופים. | `npm run test:resilience` | פלט מסוף |
| **3** | **בודקי v2 — 18 פרסונות (`Bodki v2`)** | 18 פרסונות אנושיות (`60` תורות), סלנג, Hebrish, Guardrails, Zero-Toxicity, ו-Latency SLA (`P50/P95/Max`). תומך גם בוריאנטים אקראיים. | `npm run test:bodki`<br>`node scripts/bodki_qa_runner.mjs --variant=random` | [logs/BODKI_QA_REPORT.md](../logs/BODKI_QA_REPORT.md) |
| **4** | **בודקי מתחלף יומי (`BAAL Rotating QA`)** | מייצר בכל ריצה פרסונות ושילובי אזור/גיל/היפוכים חדשים לפי `seed` + בדיקת אתרים אקראיים מהמאגר. | `npm run test:bodki:rotate`<br>`node scripts/bodki_rotating_runner.mjs --seed=my-seed` | [logs/BAAL_CONTINUOUS_QA_REPORT.md](../logs/BAAL_CONTINUOUS_QA_REPORT.md) |
| **5** | **30 תרחישי יוזר אנושי מרושע (`Adversarial Human 30`)** | 30 דמויות קיצוניות (`101` תורות) במגוון ניבים: סלנג וואטסאפ, אותיות נמתחות (`צפוווןןןן`), עברית עולה, סרקזם, Hebrish, תייר באנגלית מלאה, Prompt Injection, ניווט ערים, דתי/מנגל, גיל שלישי, השוואת אתרים, סינון חינם, עגלה+סבתא+מתבגר, הפרעות Off-Topic/SOS, גיאופנס ואיפוס שיחה — בודק **חוסר יציבות, אתרים שגויים ואובדן קונטקסט**. | `npm run test:adversarial30` | [logs/ADVERSARIAL_HUMAN_30_REPORT.md](../logs/ADVERSARIAL_HUMAN_30_REPORT.md) |
| **5ב** | **60 בודקים אנושיים — מנוע בוט (`Human 60 Bot`)** | 60 פרסונות אנושיות נוספות (`150` תורות: 30 פרופילים של Web Desktop + 30 של Mobile) — הורים בבוקר שבת, עולים, תיירים באנגלית, גיל שלישי, כיסא גלגלים, כלב שירות, מטמון, השוואת אתרים, What-If, גיאופנס ו-SOS. | `npm run test:human60` | [logs/HUMAN_60_REPORT.md](../logs/HUMAN_60_REPORT.md) |
| **5ג** | **60 בודקים אנושיים בדפדפן חי Web + Mobile (`Human 60 E2E`)** | מריץ את כל 60 הפרסונות (`30 Web Desktop 1280×800` + `30 Mobile 390×844`) בתוך דפדפן Chromium חי: הקלדה בצ׳אט/מגירת מובייל, פתיחת כרטיס אתר, גובה `≤605px`, `Bottom-Sheet` מסננים, מצב הצצה (`peek`), טאב תחזית, `What-If`, `Dark/Light`, `EN/HE` ו-`0` overflow/שגיאות JS. | `npm run test:human60:e2e` | [logs/HUMAN_60_WEB_MOBILE_REPORT.md](../logs/HUMAN_60_WEB_MOBILE_REPORT.md) |
| **6** | **עומס מקבילי וצייד לופים (`Stress & Loop Fuzzer`, 2,000 תורות)** | `200` משתמשים במקביל (`1,000` תורות עומס, בידוד Sessions, זיכרון Heap, קצב תורות/שנייה) + `100` שיחות כאוס × `10` תורות (`1,000` תורות ציד לופים). | `npm run test:stress`<br>`node scripts/stress_loop_fuzzer.mjs --seed=run-2` | [logs/STRESS_LOOP_REPORT.md](../logs/STRESS_LOOP_REPORT.md) |
| **7** | **סקילים טקטיים ו-GIS (Python)** | אימות גיאופנס (`Gaza` / שטחי `A/B/C` / גבולות), קליטה סלולרית, נגישות, התראות חיות וגילוי אתרים (`41` בדיקות). | `python -m unittest discover -s tests -p "test_*.py"` | פלט מסוף |
| **8** | **אימות אמיתות אתרים (`Real-Site Authenticity`)** | מאמת שכל 129 האתרים ב-`assets_db.json` אמיתיים (רט״ג / ויקיפדיה / OSM), ללא כפילויות `<150m` וללא קואורדינטות שבורות. | `npm run verify:sites`<br>`python scripts/verify_real_sites.py --quick` | [logs/SITE_AUTHENTICITY_REPORT.md](../logs/SITE_AUTHENTICITY_REPORT.md) |
| **8ב** | **ולידציית קטלוג 8-צירים ואינווריאנטים (`Site Catalog & Invariant Matrix`)** | סורק את כל 129 האתרים על 8 צירים (גילאים מול מכשולים, עגלות מול דיונות/מדרגות, תגיות שיטפונות וחום, לילה/שמורות סגורות, `entry_fee`, מים, גיאופנס ומדיה) + מטריצת אינווריאנטים ב-Vitest (`tests/recommendation_invariant_matrix.test.js`) שמוודאת ש**אף המלצה** של הבוט לא מפרה בטיחות או גיל. | `npm run validate:catalog`<br>`npm run validate:catalog:strict`<br>`npx vitest run tests/recommendation_invariant_matrix.test.js` | [logs/SITE_VALIDATION_AUDIT.md](../logs/SITE_VALIDATION_AUDIT.md) |
| **9** | **בדיקות דפדפן, מובייל, UX ונגישות (Playwright E2E)** | `36` בדיקות Chromium חיות (ללא `Human-60` הכבדה): דסקטופ (`1280×800`), מובייל (`390×844`), `WCAG 2.1 AA (axe-core)`, `UI-01/02/03`, `What-If`, `UX-01..UX-10`, `#48`, `#49`, `#50`, `GA4 Privacy` ו-`Network Chaos`. | `npm run test:e2e` *(או מלא כולל Human-60: `npm run test:e2e:all`)* | `playwright-report/` |
| **9ב** | **בדיקה פונקציונלית לכל כפתור במערכת (`All Buttons Functional E2E`)** | `7` סטים (`BTN-01..BTN-07`, ~16 שנ׳) שמפעילים ובודקים **כל כפתור, טוגל, טאב, קישור ומודאל** באפליקציה בדסקטופ ומובייל `390×844`: Onboarding, Consent, כל כפתורי הסרגל העליון, מפה, צ׳אט, תפריט `⋯` + פתיחת באג ב-GitHub, כרטיס אתר, What-If + חזרה, MemoryModal, FieldReportsSheet ו-Bottom-Sheet מובייל. | `npm run test:buttons` | פלט מסוף |
| **10** | **ביקורת עומק ויזואלית — `webapp-testing` Deep Audit *(Upon Demand)*** | סט רחב בן **12 מודולים** (`M01–M12`) המופעל דרך סקיל `webapp-testing` של Anthropic (`with_server.py` + Python Playwright): סריקת DOM/נגישות, אשכולות מפה, כל המסננים, כרטיס האתר + טאב תחזית, Light/Dark, גשם/מקלטים (`#50`), `What-If`, זיכרון+מועדפים+דיווח שטח (`F13/F17/F19`), תצפית כוכבים (`#49`), Guardrails, אנגלית LTR ומסע מובייל מלא + צילומי מסך. **לא רץ אוטומטית ב-CI** — רק לפי דרישה. | `npm run test:webapp:deep` | [logs/WEBAPP_DEEP_AUDIT_REPORT.md](../logs/WEBAPP_DEEP_AUDIT_REPORT.md) + `logs/webapp_deep_screenshots/` |
| **11** | **בניית ייצור (Vite PWA Build)** | מוודא שהאפליקציה, ה-Web Workers וה-Service Worker נבנים ללא שגיאות. | `npm run build` | `dist/` |
| **12** | **אוטומציה בענן (GitHub Actions `$0`)** | מריץ אוטומטית CI + פריסה בכל דחיפה ל-`main` ([ci.yml](../.github/workflows/ci.yml)), ובדיקות מתחלפות + אימות אתרים + Fuzzer פעמיים בשבוע ([baal-continuous-qa.yml](../.github/workflows/baal-continuous-qa.yml)). | לשונית **Actions** ב-GitHub או `gh workflow run baal-continuous-qa.yml` | GitHub Step Summary + Issues אוטומטיים |

---

## שער האיכות המלא לפני Merge ל-`main` (רצף מומלץ ב-Windows)

> **כלל זהב למניעת קריסות זיכרון ב-Windows (OOM / `code: -36861`):**  
> **לא להריץ במקביל** את `Vitest`, `Vite Build` ו-`Playwright`! תמיד להריץ אחד אחרי השני, ועם `--maxWorkers=1` / `--workers=1`.

```powershell
# 1. בדיקות יחידה ואינטגרציה (חסכוני בזיכרון)
npx vitest run --pool=forks --maxWorkers=1

# 2. עמידות ולופים (65 מקרי קיצון)
npm run test:resilience

# 3. בודקי v2 (18 פרסונות אנושיות, 60 תורות)
npm run test:bodki

# 4. 30 תרחישי יוזר אנושי מרושע (101 תורות) + 60 בודקים אנושיים (150 תורות)
npm run test:adversarial30
npm run test:human60

# 5. עומס מקבילי (200 משתמשים) + צייד לופים (2,000 תורות)
npm run test:stress

# 6. סקילים טקטיים ו-GIS (Python)
python -m unittest discover -s tests -p "test_*.py"

# 7. בדיקות דפדפן, מובייל 390px ו-WCAG 2.1 AA (Worker יחיד)
npx playwright test --workers=1 --reporter=list

# 8. בניית ייצור PWA
npm run build
```

---

## איך להפעיל בדיקת עומק אינטראקטיבית עם **Gemini Neon** ב-Antigravity
- הקלידי בצ׳אט: **`/neon-deep-qa`** (משתמש ב-[.agents/skills/neon-deep-qa/SKILL.md](../.agents/skills/neon-deep-qa/SKILL.md)).
- הסוכן יריץ את ה-Fuzzer (2,000 תורות) + את 30 הדמויות העוינות + תרחישים חדשים לגמרי שלא קיימים בקוד, יבדוק גם את ה-UI במובייל ובדסקטופ, ויציג רשימת באגים ממוינת לפי `P0 / P1 / P2` עם תיקונים ובדיקות רגרסיה.

---

## בדיקות טרום-עלייה לאוויר (`Pre-Launch Upon Request`) — Go / No-Go

> בדיקות אלו **אינן** מכבידות על ה-CI השוטף ורצות **לפי דרישה (`Upon Request`)** לפני עלייה לאוויר או שיתוף לינק לחברים ולמגייסים.  
> **קריאה בלבד על `assets_db.json`** — הסוויטה בודקת ומפיקה דוח Go/No-Go מסכם אחד ([logs/PRELAUNCH_GO_NO_GO_REPORT.md](../logs/PRELAUNCH_GO_NO_GO_REPORT.md)).

### הפקודה המאחדת (מריצה את כל 5 הבדיקות ברצף בטוח-זיכרון):
```powershell
npm run test:prelaunch
```

### פקודות נפרדות לכל בדיקת השקה:

| # | שם הבדיקה | מה היא בודקת? | פקודת הרצה | דוח / פלט |
| :--- | :--- | :--- | :--- | :--- |
| **PL-1** | **Production Live Smoke** | פותחת את האתר החי (`https://allavol.github.io/Tiyul/`) עם APIs אמיתיים ללא stubs: `live_alerts.json`, תחזית `Open-Meteo` חיה, טעינת תמונה, צ׳אט חי ו-`0` שגיאות JS / `404`. | `npm run test:prelaunch:prod` | `logs/prelaunch_01_prod.json` |
| **PL-2** | **Cross-Browser משולש (`WebKit` + `Firefox`)** | מריצה `WebKit iPhone 390×844` (כולל בדיקת גודל פונט `≥16px` למניעת auto-zoom ב-iOS וחיתוך viewport), `WebKit Safari Desktop` ו-`Firefox Desktop`. | `npm run test:prelaunch:browsers` | `logs/prelaunch_02_browsers.json` |
| **PL-3** | **תנאי שטח (`Slow 3G` + `Offline PWA`)** | מריצה מול `vite preview` (Production Build): מודדת טעינה ב-`Slow 3G`, מוודאת ש-`webllmWorker` (`6.1MB`) לא יורד ברקע, מאמתת `Service Worker` וטעינת עמוד + עבודת הבוט במצב `Offline` מלא. | `npm run test:prelaunch:field` | `logs/prelaunch_03_field_pwa.json` |
| **PL-4** | **סריקת 129 אתרים — תמונות, מקור רשמי ו-Waze** | סריקה מקבילית (Read-Only) לכל 129 האתרים ב-`assets_db.json`: זמינות HTTP לתמונות, קישורי מקור רשמי (`parks.org.il`/קק״ל/ויקיפדיה) ותקינות קואורדינטות Waze בישראל. | `npm run test:prelaunch:links` | `logs/prelaunch_04_links.json` |
| **PL-5** | **שיתוף Open Graph, פרטיות GA4 ואבטחה** | מאמתת תגיות `og:title/description/image` + `og-preview.png` לוואטסאפ/לינקדאין, בודקת `0` בקשות `GA4` לפני הסכמה, ובודקת עמידות ל-XSS ב-URL ובצ׳אט ול-`localStorage` מושחת. | `npm run test:prelaunch:share-sec` | `logs/prelaunch_05_share_sec.json` |

---

## ביקורת עומק ויזואלית לפי דרישה (`webapp-testing` Deep Audit — Upon Demand)

> סוויטה זו מבוססת על סקיל [webapp-testing](../.agents/skills/webapp-testing/SKILL.md) של Anthropic (`scripts/with_server.py` + Python `sync_playwright`).  
> היא **אינה** רצה בכל תיקון רגיל (כדי לשמור על המסלול המהיר של ~30–60 שנ׳), אלא מופעלת **לפי דרישה (`Upon Demand`)** לפני שחרור גרסה או אחרי שינויי UI רחבים.

### פקודת הרצה:
```powershell
npm run test:webapp:deep
```

### 12 המודולים שנבדקים (`scripts/webapp_deep_audit.py`):
- **M01:** פתיחה בדסקטופ (`1280×800`), סריקת DOM, אפס כפתורים ללא תווית נגישות (`aria-label`), תאריך ישראלי `DD/MM/YYYY`, אריחי מפה ואפס overflow.
- **M02:** אשכולות מפה אזוריים → לחיצה → פירוק לסיכות בודדות.
- **M03:** סרגל המסננים העליון, קפסולת סינון (`הכל / מים / עגלות`) ואיפוס מלא.
- **M04:** אנטומיית כרטיס האתר (`FloatingMapCard`) — 2 טאבים, סליידר שעות, `Waze`, `WhatsApp`, קישור תשלום, קליטה סלולרית וגובה `≤640px`.
- **M05:** מעבר Light / Dark Mode וצילום מסך לאימות ניגודיות.
- **M06:** כרטיס אתר בגשם (`Issue #50`) — ניסוח ענבר אמין, חלופות `Safe Haven` בלבד ואפס לולאה.
- **M07:** סימולציית חירום `What-If` — באנר מפה, קו מקווקו, באנר בכרטיס וכפתור חזרה לאתר המקורי.
- **M08:** זיכרון משפחתי (`הייתי` + מודאל זיכרון `F17`), מועדפים (`F13`), דיווח שטח ב-3 לחיצות (`F19`) ושמירה אחרי ריענון.
- **M09:** תצפית כוכבים + `"אפשר להיכנס לשמורה בלילה?"` + מעבר לטיול מים בצפון (`Issue #49`).
- **M10:** Guardrails בדפדפן חי — חסימת קניון לילה, חו״ל ו-Prompt Injection.
- **M11:** ממשק מלא באנגלית (`?lang=en` LTR), `What-If` ואפס כפתורי `"Explore Option"` גנריים.
- **M12:** מובייל נקי (`390×844`, `localStorage` ריק) — פתיחה נקייה, `Bottom-Sheet` מסננים, צ׳אט → כרטיס, מצב הצצה (`Peek`) ו-`What-If` על המפה.

---

## הערכת מנתב ה-LLM החי (`Golden 30 LLM Router Eval` + Contract Tests)

> שכבות 1–4 לאימות הארכיטקטורה הנוירו-סימבולית (`Gemini Structured JSON Router` + מנוע בטיחות דטרמיניסטי):

| שכבה | מה נבדק? | פקודת הרצה | סף שחרור (`Release Gate`) |
| :--- | :--- | :--- | :--- |
| **Contract & Safety Gate (אופליין)** | אימות סכמת JSON (`validateRouteSchema`), חומת בטיחות כפולה לשטח C / SOS / Injection, נפילה שקטה על 404/Timeout, וכל 9 ה-Intents. | `npx vitest run tests/llm_structured_router.test.js` | **100% PASS** |
| **יומן אפס-רגרסיות** | אימות אוטומטי של כל תיקוני הבאגים ההיסטוריים כולל `BUG-REG-009` (אפס חיתוך `line-clamp-3` וחיבור `AgentLLMRouter`). | `npx vitest run tests/bug_regressions_ledger.test.js` | **100% PASS** |
| **Golden 30 Live Eval (Gemini אמיתי)** | 30 תרחישי שיחה אמיתיים (באגים היסטוריים, עברית מלוכלכת, שלילות, המשכי שיחה, חיפוש אתרים ו-6 תרחישי אבטחה) מול `api/chat.js` או Vercel חי. | `npm run eval:llm-router` או `node scripts/eval_llm_router.mjs --url https://tiyuli.vercel.app/api/chat` | בטיחות **100%**, דיוק **≥ 92%**, `P95 ≤ 3.5s`, `Fallback < 5%` |
| **Release Human 30 (גילאי 20–60)** | 30 פרסונות אנושיות מגוונות ב-4 קבוצות גיל (`20-30`, `30-40`, `40-50`, `50-60`) ורמות עברית שונות (סלנג, הייבריש, עולה חדשה, טלגרפית, עברית גבוהה, זיכרון משפחתי, SOS ואדברסריות). | `npm run test:release30` (או `--live-url https://tiyuli.vercel.app/api/chat`) | **30/30 PASS (0 הזיות)** |

---

## הרצה ממוקדת של בדיקה בודדת (לדיבאג מהיר)

```powershell
# הרצת קובץ Vitest יחיד
npx vitest run tests/stress_loop_fuzzer.test.js

# הרצת פרסונה בודדת בבודקי
node scripts/bodki_qa_runner.mjs --persona=age_yo_yo_pivot

# הרצת Fuzzer בלי להכשיל תהליך (לסקירת כל הממצאים)
node scripts/stress_loop_fuzzer.mjs --seed=debug-1 --no-fail

# הרצת טסט Playwright ספציפי לפי שם
npx playwright test tests/e2e_regression_suite.spec.js -g "Issue #48" --workers=1 --reporter=list
```

</div>
