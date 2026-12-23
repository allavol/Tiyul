# Tiyuli Field Reports Worker (F19 #34) — $0 Deploy Guide

<div dir="rtl">

## פריסת Cloudflare Workers + D1 ב-3 צעדים (עלות $0, ללא שינה כמו Supabase)

1. **יצירת מסד הנתונים והסכמה (D1):**
   ```bash
   cd workers/field-reports
   npx wrangler login
   npx wrangler d1 create tiyuli-field-reports
   # העתיקו את ה-database_id שהתקבל לתוך wrangler.toml
   npx wrangler d1 execute tiyuli-field-reports --remote --file=./schema.sql
   ```

2. **הגדרת Salt סודי ופריסת ה-Worker:**
   ```bash
   npx wrangler secret put RATE_LIMIT_SALT
   npx wrangler deploy
   ```

3. **חיבור ה-Frontend (אופציונלי — כברירת מחדל רץ מקומית ב-localStorage):**
   ```env
   VITE_FIELD_REPORTS_API_URL=https://tiyuli-field-reports.<your-subdomain>.workers.dev
   ```

### עקרונות פרטיות ואבטחה נעולים
- **אפס טקסט חופשי:** רק 4 קטגוריות וערכי enum סגורים (`parking`, `water`, `trail`, `crowd`).
- **אפס שמירת GPS:** רק דגל בוליאני `geo_verified` (`0`/`1`). אין עמודות `lat`/`lng` בטבלה.
- **מניעת ספאם ללא הרשמה:** הגבלה של דיווח אחד לכל `(SHA-256 יומי של IP + salt, site_id, category)` בשעה. כתובת IP גולמית לעולם לא נשמרת.
- **פקיעת תוקף אוטומטית:** חניה/עומס — 4 שעות · מים/שביל — 48 שעות (כולל ניקוי אוטומטי ב-D1).

</div>

---

## English 3-Step `$0` Deploy

1. **Create D1 database & apply schema:**
   ```bash
   cd workers/field-reports
   npx wrangler login
   npx wrangler d1 create tiyuli-field-reports
   # Paste the returned database_id into wrangler.toml
   npx wrangler d1 execute tiyuli-field-reports --remote --file=./schema.sql
   ```

2. **Set rate-limit salt secret & deploy:**
   ```bash
   npx wrangler secret put RATE_LIMIT_SALT
   npx wrangler deploy
   ```

3. **Connect the frontend (optional — defaults to `localStorage` when unset):**
   ```env
   VITE_FIELD_REPORTS_API_URL=https://tiyuli-field-reports.<your-subdomain>.workers.dev
   ```

### Endpoints
- `GET /health` — service health check
- `GET /reports?site_id=<id>` — active (non-expired) reports + per-category summary
- `POST /reports` — `{ site_id, category, status, geo_verified }` (max 512 bytes, strict allowlist, 1/hr rate limit)
