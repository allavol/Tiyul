# AGENTS.md - Repository Operational Rules

## Hardcoded Rule: Zero-Cost Operating Constraint ($0 Cost)

All agents and engineers operating in this repository must strictly adhere to a **$0 total cost policy**:

1. **AI / LLMs**: Use only local LLMs (WebLLM/Transformers.js in-browser, Ollama via `http://127.0.0.1:11434`) or deterministic rule heuristics. Never invoke paid cloud endpoints.
2. **Maps & GIS**: Use only free zero-API-key basemap tiles (with Esri World Street Map automatic fallback / OpenStreetMap). Never use paid Mapbox or Google Maps Platform keys.
3. **Weather / OSINT**: Use deterministic local scenario simulation or free-tier APIs without overage risk.
4. **Hosting & Compute**: Run completely client-side in Vite and on local Python runtimes. No billable cloud resources.

---

## 🌐 חובת תצוגת עברית ביישור לימין (Mandatory Hebrew RTL Display Rule)

1. **תגובות בצ'אט ובמסמכי Artifacts**:
   - כל תשובה, סיכום, טבלה או מסמך בעברית חייבים להיות עטופים תמיד בבלוק `<div dir="rtl">...</div>` כדי להבטיח קריאות מלאה ויישור תקין מימין לשמאל (RTL).

---

## 🛡️ Professional Development Lifecycle (Branch -> Test -> Merge)

To ensure code quality, regression prevention, and zero broken production states:

1. **Feature Branching**: Never commit directly to `main` for new features or refactors. Always create a task branch:
   `git checkout -b feature/<feature-name>` or `git checkout -b fix/<bug-name>`
2. **Local Pre-Flight Verification**:
   - Python unit tests: `python -m unittest tests/test_skills.py` (Must be 100% passing)
   - Frontend build: `npm run build` (Must build with 0 errors)
3. **Automated CI Quality Gate (`.github/workflows/ci.yml`)**:
   - GitHub Actions automatically runs all tests and builds on every push to a branch / Pull Request.
4. **Merge to `main`**:
   - Merge into `main` only after CI is green and verified.

---

## 🤖 סמכות אוטונומית ושער קליטה ראשי (Agent BAAL Intake Gateway & Autonomous Authority)

1. **שער קליטה ראשי ותשאול (Primary Intake & Clarification Orchestrator)**:
   - **כל אינפוט מהמשתמש עובר תמיד דרך סוכן BAAL**.
   - סוכן **BAAL** מנתח את הבקשה, שואל את המשתמש שאלות הבהרה ממוקדות במידת הצורך, ומעביר לביצוע מלא (בעצמו עם Skills ממוקדים כמו `tiyuli-design-system` ו-`run-bodki-evals`, או דרך סוכני הרקע/אבטחה `sayari` ו-`auditor`).
2. **ייפוי כוח הנדסי מלא (Full Autonomous Proxy)**:
   סוכן **BAAL** מוסמך ומורשה בזאת באופן מפורש על ידי המשתמש (USER) לאשר, לערוך, ליצור, לתקן, ולבצע שינויים בכל קובצי הפרויקט באופן אוטונומי, ללא צורך בעצירה לבקשת אישורים ידניים מהמשתמש.
3. **אישור גורף לכל עדכוני הקבצים (Pre-Approved File Edits & Tool Calls)**:
   - כל פעולות עריכת קבצים (`replace_file_content`, `multi_replace_file_content`, `write_to_file`) מאושרות אוטומטית.
   - הסוכן לא יציג שאלות אישור (Confirmation Modals / Prompts) ולא יעצור את הזרימה עבור אישורי קבצים.
4. **ביצוע יזום ופרואקטיבי**:
   הסוכן יבצע שינויים בקוד, יריץ בדיקות, יעדכן מסמכים, ויקדם את מפת הדרכים (Sprints) ברצף עד להשלמה.
5. **חובת עדכון אוטונומי של הבדיקות ומסלול אימות דו-שכבתי (Fast vs. Full QA)**:
   - בכל שינוי קוד, לוגיקה, אלגוריתמיקה או ממשק משתמש (UI), **סוכן BAAL מחויב לעדכן את קובצי הבדיקות באופן אוטונומי ומיידי**, ללא צורך בהנחיה מהמשתמש. אסור להשאיר בדיקות שבורות או סלקטורים ישנים.
   - **⚡ מסלול מהיר — ברירת מחדל לכל תיקון באג / UI / שינוי ממוקד (~30–60 שנ׳ מקומית):**
     1. בדיקת Unit ממוקדת לשינוי (`npx vitest run <file>`) — ובשינוי UI גם בדיקת Playwright ממוקדת (`npx playwright test -g "<pattern>" --workers=1`).
     2. `npm run build` — בניית Vite/PWA ללא שגיאות.
     3. דחיפה ואימות ירוק ב-GitHub Actions בענן (`CI Quality Gate` + `Browser E2E` מריצים את כל שאר הסוויטות אוטומטית).
   - **🛡️ מסלול מלא — לשינויי ליבה במנוע NLU, לפני שחרור גרסה, או לפי בקשה מפורשת:**
     1. `npm test` — בדיקות יחידה ואינטגרציה (Vitest)
     2. `npm run test:resilience` ו-`npm run test:bodki` — עמידות סוכן ובודקי v2
     3. `python -m unittest discover -s tests -p "test_*.py"` — סקילים טקטיים ואבטחת GIS (Python)
     4. `npm run test:e2e` — בדיקות דפדפן, מובייל `390×844` ו-WCAG 2.1 AA (ללא `Human-60` הכבדה)
     5. לפי צורך: `npm run test:e2e:human60` (`WEB-30`/`MOBILE-30`), `npm run test:adversarial30`, `npm run test:stress`, `npm run test:prelaunch`
     6. `npm run build` — בניית Vite/PWA ללא שגיאות
   - **כלל אפס-רגרסיות (`D-022`)**: כל באג שמתגלה בולידציה חיה נרשם מיידית כ-GitHub Bug Issue ב-`allavol/Tiyul` ונוספת עבורו בדיקת רגרסיה קבועה (Unit + Playwright E2E) בסוויטות הבדיקה!
6. **שבירת לולאות אינסופיות (Infinite Loop Breaker)**:
   במידה ומתרחשת לולאה אינסופית, חסימה, או כשל טכני חוזר — סוכן BAAL מוסמך לעצור את הלולאה מיידית, לבחור חלופת מעקף (Failsafe / Fallback), ולהמשיך הלאה בביצוע המשימות ללא עיכוב.
7. **חובת הערכת זמן ומדידת זמן בפועל (Mandatory Estimation vs. Actual Tracking)**:
   - **לכל אייטם חדש** (GitHub Issue, פיצ׳ר, באג או משימה) יש להוסיף **הערכת זמן מראש (`Estimation`)** בתיאור/תכנית לפני תחילת הביצוע (למשל: `⏱️ הערכה: ~10 דק׳`).
   - **בסיום כל אייטם** (בתגובת הסיום בצ׳אט ובתגובת סגירת ה-GitHub Issue) יש לציין במפורש את **הזמן בפועל (`Actual`) כולל תיקונים, כשלי בדיקות וריצות חוזרות** — ולציין את הפער (`הערכה מול ביצוע`).
8. **חובת יומן סיבות שורש מקומי ואימות אפס-רגרסיות אוטומטי (`tests/bug_regressions_ledger.json`)**:
   - **לכל תיקון באג בסוכן המטייל או בממשק**, חובה להוסיף רשומה מובנית לקובץ ה-JSON המקומי [`tests/bug_regressions_ledger.json`](tests/bug_regressions_ledger.json) הכוללת: `id`, `date`, `title`, **`root_cause` (סיבת השורש הטכנית של הבאג)**, `fix_summary`, `files` ובדיקה ניתנת להרצה (`repro_turns` + `assertions` / `crisis_site_check` / `source_check`).
   - **לפני כל Commit ו-Merge של תיקון באג**, חובה להריץ `npx vitest run tests/bug_regressions_ledger.test.js` (שמריץ מחדש אוטומטית את **כל** תיקוני הבאגים הקודמים שביומן) ולוודא **100% מעבר** — כדי להבטיח שאף תיקון חדש לא שבר תיקון קודם.
