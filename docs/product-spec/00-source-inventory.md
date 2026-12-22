<div dir="rtl">

# Phase 0: מאגר מקורות (Source Inventory) — פרויקט Tiyuli ("לאן נטייל?")

**תאריך יצירה:** 2026-12-17  
**מטרת התהליך:** ביצוע Product Review מלא ומובנה על פרויקט קיים לפי מתודולוגיית `product-spec-process` (Phases 0–7), זיהוי פערים (מוצריים, ארכיטקטוניים, UX, אבטחה ונתונים), ויצירת Backlog מתועדף לשיפור ויישום.  
**ענף Git נוכחי:** `feature/what-if-on-every-site-card` (כולל שינויים שטרם עברו Commit ממעגל שדרוג ה-UX האחרון).

---

## 1. מסמכי מוצר, ממשל וארכיטקטורה

| קובץ / מקור | מה מכסה | אמינות / עדכניות | פערים וממצאי סקירה ראשוניים |
| :--- | :--- | :---: | :--- |
| `AGENTS.md` | כללי ברזל תפעוליים: מדיניות $0 עלות, חובת RTL, זרימת Branch→Test→Merge, סמכות BAAL ו-4 סוויטות בדיקה | **גבוהה (מקור סמכות)** | מגדיר סף עלות קשיח של $0 שמשפיע על כל אינטגרציה עתידית. |
| `README.md` | תיאור המוצר, Tech Stack, דוגמת Crisis Rerouting, פקודות הרצה ובדיקות | **בינונית (מיושן חלקית)** | מציין `51 verified sites` ו-`190/190 tests` בעוד שבפועל ב-`assets_db.json` יש **129 אתרים**. |
| `tiyuli-product-improvement-plan.md` | תוכנית שיפור מוצרית (8 משימות: מיתוג, Onboarding, Split-pane, Tokens, תמונות, בדיקות, XAI, עיצוב) | **בינונית (מיושן חלקית)** | מציין `19 entries, no photo field` — חלק מהמשימות כבר בוצעו (Onboarding, מיתוג TopBar, 54 תמונות) וחלקן עדיין חלקיות או ללא סטטוס מעודכן. |
| `docs/HIKING_AGENT_MASTER_PROMPT.md` | הפרומפט הקנוני של "הסוכן המטייל": גבולות ישראל, נוהל חירום SOS, שלילת מים, הכרעה דמוגרפית, סלנג, כלבים ומנגל | **גבוהה (מקור סמכות)** | מפרט עמוק ואיכותי — יש לוודא התאמה מלאה של הקוד לכל כלל (למשל פער מכתשים). |
| `docs/WEATHER_API_SPEC.md` (+ `_EN.md`) | ארכיטקטורת מזג אוויר 3 שכבות (Tomorrow.io → Open-Meteo → סימולציית אופליין עם תג "הערכה בלבד") ו-TTL של 30 דקות | **גבוהה** | מציין דרישת אבטחה להסתרת מפתח API ב-`.env`, אך ב-CI נמצא מפתח Fallback חשוף בקוד. |
| `agent_validation_plan.md` | תוכנית ולידציה ב-5 שכבות, 50 מבחני זהב, כיול ספי חום וגאופנסינג, ו-LLM-as-a-Judge | **גבוהה** | מגדיר KPI של `NLU Precision > 98%` ו-`0% הזיות`; חלק מהמספרים בתיעוד (23/19 בדיקות) קדמו להרחבת הסוויטה. |
| `baal.md` / `.agents/agents/*.md` | הגדרות פרסונות סוכני הפיתוח (`baal`, `ariel`, `shahar`, `auditor`) ו-15 סקילים ב-`.agents/skills/` | **גבוהה** | רלוונטי לסוכני עבודה ול-Data Ingestion; אינו מיועד למשתמש הקצה. |
| `logs/AUDIT_REPORT.md` & `logs/audit_registry.json` | דוחות ביקורת אוטומטיים על יומני שיחה של משתמשים | **גבוהה** | כלי איכות קיים; תועדו באגים אמיתיים מלוגי שימוש (כגון באג המכתשים). |

---

## 2. בסיס הנתונים וצינור הקליטה (Data & GIS)

| קובץ / מקור | מה מכסה | אמינות / עדכניות | פערים וממצאי סקירה ראשוניים |
| :--- | :--- | :---: | :--- |
| `assets_db.json` | מאגר האתרים המאומתים: **129 אתרים** (39 צפון, 28 דרום, 24 ירושלים, 19 מרכז, 10 שפלה, 9 חיפה/כרמל), **20 Safe Havens** | **גבוהה (מקור אמת)** | רק **54/129 אתרים** כוללים תמונה (`photo_url`/`image_url`) — 75 אתרים ללא תמונה! |
| `skills/*.py` (18 קבצים) | סקריפטי Python לקליטת אתרים (INPA, KKL, OSM, IAA, שבילים מסומנים), הערכת סיכון, זיהום מים, גיל מינימום ו-Safe Alternative | **גבוהה** | רצים אופליין/לוקאלית בלבד; אין מנגנון רענון אוטומטי מתוזמן בפרודקשן. |
| `scripts/agent_log_auditor.py`, `eval_xai_judge.py`, `google_drive_receiver.gs` | ביקורת לוגים, שופט XAI מקומי (Ollama), וקולט לוגים ל-Google Drive | **בינונית** | חלקם תלויי סביבה מקומית (Ollama / GAS). |

---

## 3. שכבת הממשק — Frontend (`src/components/`)

| רכיב | שורות קוד | סטטוס שימוש | ממצאי סקירה ראשוניים |
| :--- | :---: | :---: | :--- |
| `src/App.jsx` | 606 | **פעיל (ראשי)** | מנהל State מרכזי של מפה, פילטרים, תרחישים, Onboarding ועיר מוצא. |
| `src/components/AgentChatBot.jsx` | 1,109 | **פעיל** | קובץ ענק ("God Component"); **באג UI מזוהה**: תגית הפילטר השמאלית ב-Context Filter Bar נחתכת בגבול השמאלי ב-RTL. |
| `src/components/FloatingMapCard.jsx` | 637 | **פעיל** | שודרג לאחרונה לאופציה ב' (כותרת נקייה, תחזית 4 ימים, סליידר שעות, Waze + What-If). עדיין ארוך מאוד. |
| `src/components/TacticalMap.jsx` | 400 | **פעיל** | מפת Leaflet + שכבות מסלולים ווקטור ניתוב חירום; שם קובץ עדיין "Tactical". |
| `src/components/LuxeTopBar.jsx` | 166 | **פעיל** | עבר ל-Tailwind + מיתוג "לאן נטייל?"; **פער**: חסרות קטגוריות `שפלה` ו-`חיפה והכרמל` בדרופדאון האזורים (למרות 19 אתרים ב-DB). |
| `src/components/AgentOperationsModal.jsx` | 175 | **פעיל** | מודאל מבצעי/טקטי להצגת החלטות סוכן. |
| `src/components/OnboardingModal.jsx` | 164 | **פעיל** | זרימת פתיחה למשתמש חדש (נשמר ב-`localStorage`). |
| `src/components/NationalRadarCard.jsx` | 140 | **פעיל** | כרטיס מכ"ם ארצי על המפה. |
| `src/components/MapErrorBoundary.jsx` | 47 | **פעיל** | Error Boundary למניעת קריסת מפה. |
| **7 רכיבים ללא שימוש** (`AgentObservabilityDashboard`, `TacticalSidebar`, `SiteCardList`, `SiteChunkyCard`, `NexusTopBar`, `NexusFooter`, `AgentLogView`) | **1,557** | **מת (UNUSED)** | חוב טכני משמעותי (~37% מכלל קוד הרכיבים ב-`src/components/` אינו בשימוש כלל!). |

---

## 4. שכבת מנועי ה-AI והשירותים (`src/services/`, `src/utils/`, `src/workers/`)

| קובץ | שורות קוד | תפקיד | ממצאי סקירה ראשוניים |
| :--- | :---: | :--- | :--- |
| `src/services/agent/AgentNLUParser.js` | 2,112 | פרסר NLU בעברית, זיהוי גילאים, תאריכים, סלנג, שלילת מים וגארדריילס | קובץ מונוליטי ארוך מאוד; תחזוקתיות מאתגרת וסיכון לרגרסיות צולבות. |
| `src/services/AgentBotService.js` | 1,560 | מכונת מצבים של הסוכן השיחתי, זיכרון תורות והפקת המלצות | קובץ ארוך מאוד; מאחד תזמור שיחה, בניית תשובות ואינטגרציית מנועים. |
| `src/services/agent/AgentRulesEngine.js` | 482 | דירוג אתרים, גיוון אזורי והסברתיות XAI | **באג מזוהה**: שאילתת `"בא לי מסלול במכתש"` לא מסננת/מתעדפת מספיק אתרי מכתשים ומחזירה אתרי עתיקות בנגב (תל ערד, ממשית). |
| `src/services/agent/AgentCrisisEngine.js` | 403 | מנוע What-If, חירום וניתוב מחדש למקלטים בטוחים | משולב בכרטיס האתר ובמפה. |
| `src/services/agent/AgentGeoEngine.js` | 201 | סינון גיאוגרפי, ערי מוצא, Haversine ו-Nominatim | אינו מסנן קשיח לפי `subRegionKeyword === 'crater'` בשכבת הגיאו. |
| `src/services/agent/AgentSemanticService.js` + `src/workers/semanticWorker.js` | 246 | Web Worker לסמנטיקה לוקאלית (`@huggingface/transformers`) | מוסיף תלות משמעותית והורדת מודל בדפדפן — דורש בדיקת השפעה על ביצועים ו-PWA. |
| `src/services/agent/AgentTaxonomy.js` | 282 | טקסונומיית מאפיינים, מילים נרדפות ואזורים | תשתית מרכזית ל-NLU ולדירוג. |
| `src/services/agent/AgentTelemetryService.js` + `AgentAuditLogger.js` + `utils/telemetry.js` | 951 | לוגים, טלמטריה וייצוא JSON לולידציה | `AgentObservabilityDashboard` אינו מחובר ל-UI אך שירות הטלמטריה פעיל. |
| `src/services/WeatherService.js` + `utils/weatherUtils.js` | 752 | תחזית 3 שכבות + עומס חום + חישובי שעות | פעיל ומעוגן במפרט. |
| `src/services/osrmService.js` | 228 | חישוב זמני נסיעה והערכת פקקים מעיר מוצא | פעיל; דורש אימות עקביות ערים בין `osrmService.js` ל-`AgentGeoEngine.js`. |
| `src/services/AgentService.js` | 212 | מנוע Failsafe מקומי לבדיקת תרחישי גשם/חום | פעיל מ-`App.jsx`. |
| `src/utils/siteImages.js` | 60 | ניהול תמונות אתרים | **מת (UNUSED)** — לא מקושר לשום רכיב פעיל. |

---

## 5. תשתית, בדיקות, PWA ו-CI/CD

| קובץ / מקור | מה מכסה | אמינות / עדכניות | ממצאי סקירה ראשוניים |
| :--- | :--- | :---: | :--- |
| `.github/workflows/ci.yml` | CI ב-GitHub Actions: Python tests, Vitest, Resilience, Vite build ו-Deploy ל-GH Pages | **גבוהה** | **ממצא אבטחה**: שורה 46 מכילה מפתח `VITE_TOMORROW_IO_API_KEY` חשוף ב-Fallback! כמו כן, בדיקות Playwright E2E אינן רצות ב-`ci.yml`. |
| `.github/workflows/visual-tests.yml` | בדיקות רגרסיה ויזואלית (Playwright) | **גבוהה** | יש לוודא סנכרון Snapshots לאחר שדרוג `FloatingMapCard` ו-`AgentChatBot`. |
| `vite.config.js` | הגדרות Vite + `VitePWA` (Service Worker, Cache מפות ופונטים) | **גבוהה** | **פער מיתוג**: שם האפליקציה ב-Manifest עדיין `'לאן נטייל? // AI Tactical Hiking Guide'`. |
| `tests/*` | Vitest (`agent_modules`, `agent_telemetry`, `golden_dataset_eval`, `adversarial_redteam`, `adversarial_redteam_round2`), Node resilience, Python `test_skills.py`, Playwright E2E | **גבוהה** | כיסוי רחב וחזק, אך קיימים קובצי מוקאפ/HTML זמניים בשורש הפרויקט (`mockup-*.html`, `preview_proposals.html`, `redteam_audit.html`, `tiyuli-remaining-work-plan-sprint-2-3.html` ועוד) שמעמיסים על הריפו. |

</div>
