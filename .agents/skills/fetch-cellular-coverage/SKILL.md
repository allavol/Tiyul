---
name: fetch-cellular-coverage
description: Collects official Israeli active cellular antenna data from data.gov.il (zero-cost CKAN API), projects ITM to WGS84, excludes indoor repeaters, and generates honest proximity-based cellular reception estimates for Tiyuli's hiking sites.
---

# fetch-cellular-coverage — מיפוי קליטה סלולרית ממשלתי ($0 Cost)

## מתי להפעיל
כאשר מעדכנים שכבת קליטה סלולרית לטיולים בישראל או מוסיפים אתרים חדשים ל-`assets_db.json`.

## מקורות ממשלתיים רשמיים ($0 · ללא API Key)
1. **data.gov.il — אנטנות סלולריות פעילות (`antennaactive`)**
   - CKAN Resource ID: `8935c8e5-ec77-421f-af86-d970583195f8`
   - נתונים: קואורדינטות `X_ITM`/`Y_ITM`, מפעיל תשתית (`חברה`), טכנולוגיה (`דור 3/4/5`), וסוג אתר (`סוג אתר`).
2. **מפת ביצועי הסלולר של משרד התקשורת (Ookla)** — קישור רשמי להשוואת עוצמת אות ומהירות לכל חברה:
   - `https://israelmoc.cellmaps.com/?page=Map`

## הפרדה נכונה: Skill מול Script
- **הסקיל הזה** מתעד את המתודולוגיה, ספי המרחק, וכללי הבטיחות ואפס-ההזיות.
- **הסקריפט הדטרמיניסטי** `scripts/fetch_cellular_coverage.py` רץ ב-GitHub Actions Cron שבועי (`.github/workflows/cellular-coverage.yml`) ומייצר את `src/data/cellular_coverage.json` ללא עלות וללא בעיות CORS בדפדפן.

## כללי אפס-הזיות ובטיחות למטיילים
1. **סינון אנטנות פנימיות (`אתר זעיר פנימי`):** לא מחשיבים מגברי קליטה בקניונים/משרדים כהוכחה לקליטה בשביל טבע פתוח.
2. **ללא המצאת dBm או פסי קליטה מזויפים:** הרמה מחושבת בשקיפות אך ורק לפי מרחק הוורסין מהאנטנה החיצונית הפעילה הקרובה ביותר:
   - `good` (טובה): `≤ 2.5 ק״מ`
   - `partial` (חלקית): `2.5–5.5 ק״מ`
   - `weak` (חלשה / ללא קליטה): `> 5.5 ק״מ`
   - `unknown`: חוסר מידע.
3. **אזהרת שטח חובה:** ערוצי נחלים, מערות ומצוקים עלולים לחסום אות גם בקרבת אנטנה.

## הפעלה ואימות
```bash
python scripts/fetch_cellular_coverage.py
python -m unittest tests/test_cellular_coverage.py
```
