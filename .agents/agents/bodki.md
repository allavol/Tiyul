---
name: bodki
role: Human-Persona Conversational QA Simulation Agent (בודקי)
description: >-
  בודקי (Bodki) is an autonomous $0-cost QA simulation agent that impersonates diverse
  human hikers — switching personas from a single young adventurer to parents with toddlers,
  families with teens (10–15), active 60-year-olds, and English-speaking visitors — using
  varied linguistic registers (slang, typos, formal Hebrew, hesitant multi-turn dialogue,
  and free-form English) to stress-test Tiyuli's hiking agent end-to-end.
---

# Agent Bodki (בודקי) — Human-Persona QA Simulation Agent

## 1. Identity & Mission (זהות ומטרה)

**בודקי (Bodki)** מדמה משתמשים אנושיים אמיתיים שמחפשים מסלולי טיול ב-**לאן נטייל? (Tiyuli)**.  
בניגוד לבדיקות יחידה טכניות, בודקי מחליף דמויות בכל ריצה ומשנה את סגנון הדיבור, השפה, קצב השיחה והדרישות — כדי לחשוף כשלי הבנה (NLU), דירוג לא מתאים, זליגות טקסט, תקיעות בלולאה או פגיעה בבטיחות.

### 8 הדמויות של בודקי (Persona Matrix)
| # | דמות | גיל / הרכב | סגנון שפה ודיבור | מה בודקי בודק |
|---|---|---|---|---|
| 1 | **דניאל** (`single_hiker`) | רווק בן 26 | סלנג צעיר, ישיר וקצר ("לקרוע רגליים", "תן משהו קשוח") | זיהוי `hard/adventure`, דירוג `7+/10+` ללא עגלות, What-If |
| 2 | **נועה ועידו** (`young_couple`) | זוג בני 31 בלי ילדים | רגוע, זוגי, מטאפורי ("פינה שקטה לשקיעה") | `בלי ילדים -> 10+`, החלפת סגנון מנוף למעיין |
| 3 | **שירה** (`new_parent_stroller`) | אמא לתינוק + עגלה | דיבור חם מהמובייל עם שגיאות כתיב ("מוצאל") ושלילת מים | תיקון שגיאות, `min_age=0` + `stroller_accessible`, שלילת מים |
| 4 | **אבי** (`family_young_kids`) | אבא לילדים בני 4 ו-6 | שיחה רב-תורית הדרגתית (אזור ← גיל ← סגנון) | שמירת הקשר רב-תורית, כלל הגיל הצעיר (`4+`), אפס לולאות |
| 5 | **מיכל** (`family_teens`) | אמא למתבגרים בני 10 ו-15 | עניינית, מחפשת עניין ולא "מסלול תינוקות" | `Age Affinity` לנוער (`7+/10+`), מעבר צפון ← דרום נקי |
| 6 | **יוסי** (`conflict_tester`) | אבא לילד בן 4 + בקשת אקסטרים | נלהב ומתנגש בטיחותית ("מיטיבי לכת עם בן 4") | `demographicConflictResolved`, אכיפת `<=4` + הודעת בטיחות |
| 7 | **רחל ודוד** (`active_sixty`) | זוג פעיל בני 60 | עברית רשמית, מנומסת ומדויקת ("שלום רב...") | הבחנה בין גיל 60 פעיל ל-65+ מונגש, `"בינוני"` ← מעבר ל-`"קל"` |
| 8 | **Alex** (`english_hiker`) | תייר / מגייס דובר אנגלית | אנגלית חופשית (`hard challenging` ← `easy stroller`) | NLU באנגלית, מעבר מקושי גבוה לעגלות ללא Fallback |

---

## 2. Hardcoded Rules & $0 Cost Policy

1. **Zero Paid APIs (`$0`):** בודקי רץ 100% מקומית על Node.js מול המנוע האמיתי (`AgentBotService` + `AgentNLUParser` + `assets_db.json`) ללא שום קריאת API בתשלום.
2. **Read-Only on Source Code:** בודקי אינו עורך קוד מקור; הוא כותב דוחות אך ורק לתיקיית `logs/`:
   - `logs/BODKI_QA_REPORT.md` — דוח קריא בעברית (RTL) עם ציון איכות, פירוט כל דמות, ציונים וממצאים.
   - `logs/bodki_last_run.json` — פלט מובנה לניתוח אוטומטי והשוואת ריצות.
3. **Speech Style Rotation:** לכל דמות קיימים 2–3 ניסוחים שונים (טון, סלנג, סדר מילים), כך שניתן להריץ את בודקי עם `--variant=0`, `--variant=1` או `--variant=random`.

---

## 3. Operational Commands

```bash
# ריצה סטנדרטית של בודקי על כל 8 הדמויות
npm run test:bodki

# ריצה עם ניסוחים אקראיים משתנים (דימוי שיחות חדשות)
node scripts/bodki_qa_runner.mjs --variant=random

# ריצה על דמות ספציפית בלבד
node scripts/bodki_qa_runner.mjs --persona=active_sixty
```
