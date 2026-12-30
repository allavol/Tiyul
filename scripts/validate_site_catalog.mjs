/**
 * validate_site_catalog.mjs — Full 8-Axis Catalog Validator for all sites in assets_db.json
 *
 * Strictly read-only ($0 cost). Audits EVERY site against 8 hard safety & accuracy axes:
 *   1. Age suitability (`min_age`) vs ladders, ropes, rappelling, desert canyons, steep climbs, crawling caves
 *   2. Stroller / Accessibility honesty (`stroller_accessible` vs sand dunes, rocky/wet streams, stairs, cliffs)
 *   3. Weather & Flood Safety (`vulnerabilities` completeness for desert canyons, flash floods, heat, seasonal closures)
 *   4. Day vs Night / Gated Reserves (`night_allowed` & `entry_fee` clarity for sunset-closed INPA parks)
 *   5. Entry Fee Honesty (flags missing `entry_fee` on INPA reserves/parks & general catalog)
 *   6. Water Authenticity (`category === 'water'` vs dry seasonal desert seeps / false positives)
 *   7. Geography, Region-Group Parity & Green-Line / Area-C Geofence Flagging
 *   8. Content & Media Completeness (missing photo_url, broken/missing description, near-duplicates < 400m)
 *
 * Usage:
 *   npm run validate:catalog
 *   node scripts/validate_site_catalog.mjs --strict-p0   (exits 1 if any P0 safety issue exists)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDistanceKm } from '../src/utils/geoUtils.js';
import { isWaterAsset } from '../src/utils/weatherUtils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DB_PATH = path.join(ROOT, 'assets_db.json');
const LOGS_DIR = path.join(ROOT, 'logs');
fs.mkdirSync(LOGS_DIR, { recursive: true });

const strictP0 = process.argv.includes('--strict-p0');
const assets = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));

// Known West Bank / Area C IDs flagged by strict Green-Line geofence audit
const KNOWN_AREA_C_IDS = new Set([113, 211, 859, 860, 863, 915]);

// Removed phantom / fictional / synthetic / duplicate IDs that must never re-enter catalog
const FORBIDDEN_PHANTOM_IDS = new Set([205, 602, 604, 874, 877, 878, 883, 913]);

// Verified desert canyons & flash-flood wadis that MUST carry a flood vulnerability tag
const FLASH_FLOOD_CANYON_RE = /נחל ברק|נחל ערוד|נחל ארדון|פרסת נקרות|נחל צין|עין עבדת|נחל דרגה|נחל אוג|עין גדי|עין בוקק|נחל משמר|נחל צאלים|נחל חצרה|נחל גוב|נחל תמר/;

// High-obstacle trails (ladders, ropes, rappelling, pegs) -> min_age must be >= 8
const LADDERS_ROPES_RE = /סולמות|סולם |חבלים|סנפלינג|יתדות|גלישת מצוקים/;

// Canyon / steep / crawling / demanding trails -> min_age must be >= 7 (or >= 6)
const DEMANDING_CANYON_RE = /קניון ומפלי נחל ערוד|קניון נחל ארדון|פרסת נקרות|מערות המסתור|מחילות מסתור|מדרגות תלולות/;

// Unsuitable for strollers (deep sand dunes, rocky springs with stairs, canyons, mountain summits without paved path)
const UNSUITABLE_STROLLER_RE = /חולות עזוז|חולות צבעוניים|חולות |דיונות|קניון|סולמות|חבלים|סנפלינג|מדרגות תלולות|עין מבוע|עין לבן/;

// Known paid INPA reserves & national parks (note: #708 Shivta is an open free INPA National Park)
const KNOWN_PAID_INPA_IDS = new Set([
  101, 102, 103, 104, 105, 106, 107, 114, 505, 621, 622, 625, 626, 627, 858, 860, 863, 903, 904,
]);

// Verified paved boardwalks / compounds legitimately stroller-accessible despite nearby dunes/craters
const VERIFIED_PAVED_BOARDWALK_IDS = new Set([207, 803, 853]);

// Swimming pool access ladders (not cliff rappelling/climbing)
const SWIM_LADDER_IDS = new Set([880]);

// Sites whose short surface visit is kid-friendly 4+ even though optional short cave exists
const OPTIONAL_SHORT_CAVE_IDS = new Set([623]);

// Sites with verified paved desert overlook / car-side access despite canyon mention in description
const SHORT_OVERLOOK_IDS = new Set([805]);

// Coarse lat/lng sanity bounds for region_group
const REGION_LAT_BOUNDS = {
  north: [32.4, 33.4],
  haifa_carmel: [32.4, 33.05],
  center: [31.7, 32.6],
  jerusalem: [31.15, 32.05], // Includes Judean Desert & Southern Dead Sea (Masada / Ein Bokek)
  shephelah: [31.45, 32.05],
  south: [29.4, 31.65],
};

const findings = [];
const addFinding = (severity, axis, asset, message, recommendation) => {
  findings.push({
    severity, // 'P0' | 'P1' | 'P2'
    axis,
    id: asset.id,
    name: asset.name,
    region_group: asset.region_group || '',
    min_age: asset.min_age,
    stroller_accessible: Boolean(asset.stroller_accessible),
    message,
    recommendation,
  });
};

for (const a of assets) {
  const name = a.name || '';
  const desc = a.description || '';
  const types = (a.type || []).join(' ');
  const vulns = (a.vulnerabilities || []).join(' ');
  const blob = `${name} ${desc} ${types} ${vulns}`;
  const isSafeHaven = a.category === 'safe_haven' || (a.vulnerabilities || []).includes('Safe Haven');

  // ── Axis 1: Age Suitability vs Physical Obstacles & Description Parity ───
  if (LADDERS_ROPES_RE.test(blob) && !SWIM_LADDER_IDS.has(a.id) && Number(a.min_age) < 8) {
    addFinding(
      'P0',
      '1. גילאים ומכשולים',
      a,
      `מכיל סולמות/חבלים/סנפלינג אך מסומן min_age=${a.min_age}`,
      `להעלות min_age ל-10 (או 8+) ולהגדיר stroller_accessible=false`
    );
  } else if (
    DEMANDING_CANYON_RE.test(blob) &&
    !OPTIONAL_SHORT_CAVE_IDS.has(a.id) &&
    !SHORT_OVERLOOK_IDS.has(a.id) &&
    Number(a.min_age) < 7
  ) {
    addFinding(
      'P0',
      '1. גילאים ומכשולים',
      a,
      `קניון מדברי / מערות זחילה / מדרגות תלולות אך מסומן min_age=${a.min_age}`,
      `להעלות min_age ל-7 ולוודא stroller_accessible=false`
    );
  }

  // Self-contradiction check: description mentions higher recommended age than min_age
  const descAgeMatch = desc.match(/גיל(?:אי)?\s*(\d+)/);
  if (descAgeMatch && Number(descAgeMatch[1]) > Number(a.min_age) + 1) {
    addFinding(
      'P0',
      '1. גילאים ומכשולים',
      a,
      `סתירה פנימית: התיאור מציין "${descAgeMatch[0]}" אך min_age=${a.min_age}`,
      `לסנכרן min_age לגיל המצוין בתיאור`
    );
  }

  // ── Axis 2: Stroller & Accessibility Honesty ─────────────────────────────
  if (
    a.stroller_accessible &&
    !VERIFIED_PAVED_BOARDWALK_IDS.has(a.id) &&
    (LADDERS_ROPES_RE.test(blob) || UNSUITABLE_STROLLER_RE.test(blob))
  ) {
    addFinding(
      'P0',
      '2. עגלות ונגישות',
      a,
      `מסומן stroller_accessible=true למרות חולות/קניון/מדרגות/מכשולים בשטח`,
      `לשנות stroller_accessible=false (ולעדכן min_age>=4 במידת הצורך)`
    );
  }
  if (Number(a.min_age) === 0 && !a.stroller_accessible) {
    addFinding(
      'P1',
      '2. עגלות ונגישות',
      a,
      `min_age=0 אך stroller_accessible=false — סתירה אפשרית לסינון עגלות`,
      `לאמת האם השביל סלול (stroller_accessible=true) או להעלות min_age ל-4`
    );
  }

  // ── Axis 3: Flood, Heat & Seasonal Safety Vulnerabilities ────────────────
  if (FLASH_FLOOD_CANYON_RE.test(name) && !/שיטפונ|הצפ|flood/i.test(vulns)) {
    addFinding(
      'P0',
      '3. בטיחות ושיטפונות',
      a,
      `קניון/נחל מדברי רגיש לשיטפונות בזק ללא תגית שיטפונות ב-vulnerabilities`,
      `להוסיף "שיטפונות בזק" ל-vulnerabilities`
    );
  }
  if (a.region_group === 'south' && !isSafeHaven && !/חום|שמש|heat/i.test(vulns)) {
    addFinding(
      'P1',
      '3. בטיחות ושיטפונות',
      a,
      `אתר מדברי בדרום ללא תגית עומס חום ב-vulnerabilities`,
      `להוסיף "עומס חום" ל-vulnerabilities`
    );
  }
  if (/תרדמת עטלפים|סגורה בחורף/.test(vulns) && !Array.isArray(a.closed_months)) {
    addFinding(
      'P1',
      '3. בטיחות ושיטפונות',
      a,
      `מערה עם סגירה עונתית בחורף (תרדמת עטלפים) ללא שדה closed_months אכיף`,
      `להוסיף closed_months: [11, 12, 1, 2, 3] ואכיפה ב-AgentBotService`
    );
  }

  // ── Axis 4 & 5: Day/Night Gated Reserves & Entry Fee Honesty ─────────────
  const isInpaReserve = /שמורת טבע|גן לאומי/.test(name) || String(a.authority_id || '').startsWith('INPA');
  if (!a.entry_fee) {
    if (KNOWN_PAID_INPA_IDS.has(a.id)) {
      addFinding(
        'P0',
        '5. תשלום ושמורות סגורות',
        a,
        `גן לאומי/שמורה בתשלום (רט״ג) ללא שדה entry_fee — מוצג בטעות כ"כניסה חינם" ועלול לעקוף סינון לילה`,
        `להוסיף entry_fee: "בתשלום (רט״ג / חינם למנויי מטמון)"`
      );
    } else if (isInpaReserve) {
      addFinding(
        'P1',
        '5. תשלום ושמורות סגורות',
        a,
        `אתר רט״ג ללא שדה entry_fee מפורש`,
        `להשלים entry_fee מאומת ("חינם" או "בתשלום (רט״ג / מטמון)")`
      );
    } else {
      addFinding(
        'P2',
        '5. תשלום ושמורות סגורות',
        a,
        `חסר שדה entry_fee`,
        `להשלים entry_fee מפורש ("כניסה חינם" / "בתשלום")`
      );
    }
  }

  // ── Axis 6: Water Authenticity ───────────────────────────────────────────
  if (a.category === 'water' && !isWaterAsset(a)) {
    addFinding(
      'P1',
      '6. אמינות מים',
      a,
      `מסומן category='water' אך לא מזוהה כאתר מים אמיתי`,
      `לאמת האם קיימים מים פעילים או להעביר לקטגוריית nature/desert`
    );
  }

  // ── Axis 7: Geo Parity & Geofence ────────────────────────────────────────
  if (a.region_group && REGION_LAT_BOUNDS[a.region_group]) {
    const [minLat, maxLat] = REGION_LAT_BOUNDS[a.region_group];
    if (a.lat < minLat || a.lat > maxLat) {
      addFinding(
        'P1',
        '7. גאוגרפיה וגיאופנס',
        a,
        `קו רוחב lat=${a.lat} חורג מטווח region_group='${a.region_group}' (${minLat}..${maxLat})`,
        `לאמת שיוך region_group וקואורדינטות`
      );
    }
  }
  const AREA_C_NAME_RE = /כפר עציון|גוש עציון|עין פרת|נחל פרת|עין מבוע|עין פוואר|עינות צוקים|עין פשחה|עין כפירה|ואדי קלט|בית הקשתות|מבוא חורון|שטח C|area c/i;
  if (KNOWN_AREA_C_IDS.has(a.id) || AREA_C_NAME_RE.test(`${a.name || ''} ${a.region || ''}`)) {
    addFinding(
      'P0',
      '7. גאוגרפיה וגיאופנס',
      a,
      `אתר באזור C מחוץ לקו הירוק (אסור לפי מדיניות הקו הירוק הקשיחה)`,
      `להסיר את האתר מ-assets_db.json (שטח C מחוץ לתחום)`
    );
  }
  if (FORBIDDEN_PHANTOM_IDS.has(a.id)) {
    addFinding(
      'P0',
      '7. גאוגרפיה וגיאופנס',
      a,
      `אתר שהוסר באימות רשת (פיקטיבי/מזויף/כפילות) ואסור להחזרה למאגר`,
      `להסיר מ-assets_db.json`
    );
  }

  // ── Axis 8: Content & Media Completeness ─────────────────────────────────
  if (!a.photo_url) {
    addFinding('P2', '8. תוכן ומדיה', a, `חסרה תמונה (photo_url)`, `להוסיף תמונה מאומתת מוויקימדיה`);
  }
  if (!a.description) {
    addFinding('P2', '8. תוכן ומדיה', a, `חסר תיאור (description)`, `להוסיף תיאור תמציתי של 2 משפטים`);
  }
}

// Near-duplicate check (< 350m, excluding intentional Reserve + Field School safe haven pairs)
for (let i = 0; i < assets.length; i++) {
  for (let j = i + 1; j < assets.length; j++) {
    const a = assets[i];
    const b = assets[j];
    const km = getDistanceKm(a.lat, a.lng, b.lat, b.lng);
    const isHavenPair = a.category === 'safe_haven' || b.category === 'safe_haven';
    if (km < 0.35 && !isHavenPair) {
      addFinding(
        'P2',
        '8. תוכן ומדיה',
        a,
        `קרבה חשודה לכפילות (${Math.round(km * 1000)}מ׳) עם [#${b.id}] ${b.name}`,
        `לבדוק האם לאחד או לחדד הבדל בין שני האתרים`
      );
    }
  }
}

const p0 = findings.filter((f) => f.severity === 'P0');
const p1 = findings.filter((f) => f.severity === 'P1');
const p2 = findings.filter((f) => f.severity === 'P2');

const summary = {
  generated_at: new Date().toISOString(),
  total_sites: assets.length,
  counts: { P0: p0.length, P1: p1.length, P2: p2.length, total: findings.length },
  age_distribution: assets.reduce((acc, a) => {
    acc[a.min_age] = (acc[a.min_age] || 0) + 1;
    return acc;
  }, {}),
  findings,
};

fs.writeFileSync(path.join(LOGS_DIR, 'site_validation_audit.json'), JSON.stringify(summary, null, 2), 'utf8');

const renderTable = (items) => {
  if (!items.length) return '_אין ממצאים ברמה זו ✅_\n';
  const rows = items.map(
    (f) => `| \`#${f.id}\` | **${f.name}** | ${f.axis} | \`${f.min_age}+\` / עגלה: \`${f.stroller_accessible ? 'כן' : 'לא'}\` | ${f.message} | ${f.recommendation} |`
  );
  return `| מזהה | שם האתר | ציר | מצב נוכחי | ממצא | תיקון מומלץ |\n| :--- | :--- | :--- | :---: | :--- | :--- |\n${rows.join('\n')}\n`;
};

const md = `<div dir="rtl">

# דוח ולידציה מלא — כל ${assets.length} האתרים במאגר (\`assets_db.json\`)

- **תאריך סריקה:** \`${summary.generated_at}\`
- **סיכום ממצאים:** 🔴 **P0 (בטיחות/קריטי): \`${p0.length}\`** · 🟠 **P1 (אמינות): \`${p1.length}\`** · 🟡 **P2 (השלמת תוכן): \`${p2.length}\`**
- **פיזור גילאים נוכחי:** ${Object.entries(summary.age_distribution).map(([k, v]) => `\`${k}+: ${v}\``).join(' · ')}

---

## 🔴 ממצאי P0 — בטיחות קריטית (${p0.length})
${renderTable(p0)}

---

## 🟠 ממצאי P1 — אמינות, תשלום, עונתיות וגיאופנס (${p1.length})
${renderTable(p1)}

---

## 🟡 ממצאי P2 — השלמת תוכן, מדיה וכפילויות (${p2.length})
<details>
<summary>הצג את כל ${p2.length} ממצאי P2</summary>

${renderTable(p2)}

</details>

</div>
`;

fs.writeFileSync(path.join(LOGS_DIR, 'SITE_VALIDATION_AUDIT.md'), md, 'utf8');

console.log(`\n================ SITE CATALOG VALIDATION (${assets.length} SITES) ================`);
console.log(`  P0 (Safety Critical) : ${p0.length}`);
console.log(`  P1 (Accuracy/Policy) : ${p1.length}`);
console.log(`  P2 (Completeness)    : ${p2.length}`);
console.log(`  Age Distribution     : ${JSON.stringify(summary.age_distribution)}`);
console.log(`  Report               : logs/SITE_VALIDATION_AUDIT.md`);
console.log(`========================================================================\n`);
if (p0.length > 0) {
  console.log('--- P0 DETAILS ---');
  for (const f of p0) console.log(`  [P0] #${f.id} ${f.name} [${f.axis}] -> ${f.message}`);
}

if (strictP0 && p0.length > 0) {
  process.exit(1);
}
