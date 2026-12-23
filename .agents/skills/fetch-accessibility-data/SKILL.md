---
name: fetch-accessibility-data
description: Collects verified wheelchair accessibility, disabled parking, accessible toilets, surface types, and physical service-dog trail hazards from OpenStreetMap Overpass API ($0 cost) and audits data.gov.il availability without ever inferring wheelchair access from stroller_accessible.
---

# fetch-accessibility-data — אימות כנות נגישות, כיסא גלגלים וכלבי שירות ($0 Cost)

## מתי להפעיל
כאשר מעדכנים נתוני נגישות אמיתיים עבור האתרים ב-`assets_db.json`, או בעת הוספת אתרים חדשים דרך סיירי (`sayari`).

## ממצאי מקורות פתוחים ($0 · ללא API Key)
1. **data.gov.il (נבדק מול CKAN API ב-2026-12-23):**
   - חיפושים עבור `נגישות`, `שמורות טבע`, `גנים לאומיים`, `רשות הטבע`, `נגיש`, `נכים`, `טיולים` העלו כי **לא קיימת שכבה ממשלתית ארצית מובנית של נגישות לכיסא גלגלים בשמורות טבע, גנים לאומיים ושבילי טיול**.
   - המאגרים הקיימים עוסקים בצווי פיקוח/אכיפה (`supervisionfiles`, `accessibilityorders`), קלפיות נגישות, מתקני ספורט וקובץ CSV מקומי למעלה אדומים (מחוץ לתחום).
2. **OpenStreetMap Overpass API (המקור המובנה העיקרי):**
   - Endpoints: `https://overpass-api.de/api/interpreter` (גיבוי: `overpass.kumi.systems`, `overpass.openstreetmap.fr`).
   - רדיוס קרבה מוקפד: `<= 600 מטר` סביב קואורדינטות כל אתר.
   - רישיון: ODbL 1.0.
3. **קישור אימות רשמי (רט״ג):** `https://www.parks.org.il/`

## כללי ברזל — כנות אפיסטמית ואפס-הזיות
1. **איסור מוחלט על היסק מ-`stroller_accessible`:** אתר שמסומן כנגיש לעגלות **לעולם לא** מקבל `wheelchair: "yes"`. ללא תג מפורש מ-OSM/רשות רשמית, הערך הוא תמיד `"unverified"` (`לא מאומת`).
2. **הפרדת מתקנים משביל:** תג `wheelchair=yes` על שירותים, חניה, בית קפה או חנות **אינו** מסמן את המסלול עצמו כנגיש לכיסא גלגלים — הוא נרשם בנפרד ב-`accessible_toilets` או `disabled_parking`.
3. **כללי סכנה פיזית לכלב שירות:** הפרדה מפורשת בין **הזכות החוקית לכניסה** (חוק שוויון זכויות לאנשים עם מוגבלות) לבין **מכשולים פיזיים אמיתיים** הנצפים ב-OSM (`steps`, `ladder`, `via_ferrata`, `ford`, `cliff`).
4. **נתיב קובץ תואם Vite:** הקובץ נשמר ב-`src/data/accessibility_data.json` (לא ב-`public/`) כדי למנוע אזהרות ב-Vite/PWA/Vitest.

## הפעלה ואימות
```bash
python scripts/fetch_accessibility_data.py
python -m unittest tests/test_accessibility_data.py
npx vitest run tests/f21_accessibility_honesty.test.js
```
