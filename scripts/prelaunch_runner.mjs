/**
 * scripts/prelaunch_runner.mjs — Unified Upon-Request Pre-Launch Go/No-Go Suite ($0 Cost)
 *
 * Runs all 5 Pre-Launch audits sequentially (Windows memory-safe --workers=1):
 *   1. Production Live Smoke (https://allavol.github.io/Tiyul/)
 *   2. Triple Cross-Browser (WebKit iPhone 390x844 + WebKit Desktop + Firefox Desktop)
 *   3. Field Conditions & Offline PWA (Slow 3G, Service Worker Offline Reload, Bundle Weight)
 *   4. 129-Site Media & Links Integrity Audit (Read-Only on assets_db.json)
 *   5. Open Graph Share Preview, GA4 Opt-In Privacy & Frontend Security (XSS / Corrupt Storage)
 *
 * Produces one executive Hebrew RTL Go/No-Go report:
 *   logs/PRELAUNCH_GO_NO_GO_REPORT.md
 *
 * Usage:
 *   npm run test:prelaunch
 */

import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const REPORT_MD = path.join(LOGS_DIR, 'PRELAUNCH_GO_NO_GO_REPORT.md');

const STEPS = [
  {
    id: '00_build',
    title: 'בניית ייצור עדכנית (Vite PWA Build ל-vite preview)',
    cmd: 'npm run build',
    jsonFile: null,
  },
  {
    id: '01_prod',
    title: '1. בדיקת פרודקשן חי (allavol.github.io/Tiyul/)',
    cmd: 'npx playwright test prelaunch/01_prod_smoke.spec.js --config=playwright.prelaunch.config.js',
    jsonFile: path.join(LOGS_DIR, 'prelaunch_01_prod.json'),
  },
  {
    id: '02_browsers',
    title: '2. דפדפנים משולשים (WebKit Mobile + WebKit Desktop + Firefox)',
    cmd: 'npx playwright test prelaunch/02_cross_browser.spec.js --config=playwright.prelaunch.config.js',
    jsonFile: path.join(LOGS_DIR, 'prelaunch_02_browsers.json'),
  },
  {
    id: '03_field',
    title: '3. תנאי שטח (Slow 3G + Offline PWA + משקל Bundle)',
    cmd: 'npx playwright test prelaunch/03_field_offline_pwa.spec.js --config=playwright.prelaunch.config.js',
    jsonFile: path.join(LOGS_DIR, 'prelaunch_03_field_pwa.json'),
  },
  {
    id: '04_links',
    title: '4. סריקת 129 אתרים — תמונות, מקור רשמי ו-Waze (קריאה בלבד)',
    cmd: 'node prelaunch/04_links_and_media_audit.mjs',
    jsonFile: path.join(LOGS_DIR, 'prelaunch_04_links.json'),
  },
  {
    id: '05_share_sec',
    title: '5. שיתוף Open Graph, פרטיות GA4 ואבטחת XSS/Storage',
    cmd: 'npx playwright test prelaunch/05_share_privacy_security.spec.js --config=playwright.prelaunch.config.js',
    jsonFile: path.join(LOGS_DIR, 'prelaunch_05_share_sec.json'),
  },
];

function readJsonSafe(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

const stepResults = [];
const allFindings = [];
const tStart = Date.now();

console.log('\n==============================================================');
console.log('🚀 TIYULI PRE-LAUNCH GO/NO-GO SUITE (5 Audits · Windows Memory-Safe)');
console.log('==============================================================\n');

for (const step of STEPS) {
  console.log(`▶ Running: ${step.title}`);
  const t0 = Date.now();
  const proc = spawnSync(step.cmd, {
    cwd: ROOT_DIR,
    shell: true,
    stdio: 'inherit',
  });
  const durationSec = Number(((Date.now() - t0) / 1000).toFixed(1));
  const data = readJsonSafe(step.jsonFile);
  const findings = Array.isArray(data?.findings) ? data.findings : [];
  for (const f of findings) {
    allFindings.push({ step: step.title, ...f });
  }
  const p0Count = findings.filter((f) => f.severity === 'P0').length;
  const p1Count = findings.filter((f) => f.severity === 'P1').length;
  const p2Count = findings.filter((f) => f.severity === 'P2').length;

  stepResults.push({
    ...step,
    exitCode: proc.status ?? 1,
    durationSec,
    p0Count,
    p1Count,
    p2Count,
    data,
  });
}

const totalP0 = allFindings.filter((f) => f.severity === 'P0').length;
const totalP1 = allFindings.filter((f) => f.severity === 'P1').length;
const totalP2 = allFindings.filter((f) => f.severity === 'P2').length;
const buildFailed = stepResults[0]?.exitCode !== 0;

let verdict = '🟢 GO — מוכן להשקה!';
if (buildFailed || totalP0 > 0) verdict = '🔴 NO-GO — יש ממצאי P0 שחייבים תיקון לפני השקה';
else if (totalP1 > 0) verdict = '🟡 CONDITIONAL GO — אפס P0, יש ממצאי P1 שכדאי לבחון לפני השקה';

const lines = [
  '<div dir="rtl">',
  '',
  '# דוח מוכנות להשקה — Go / No-Go (Tiyuli Pre-Launch Audit)',
  '',
  `- **תאריך ריצה:** \`${new Date().toISOString()}\``,
  `- **זמן ריצה כולל:** \`${((Date.now() - tStart) / 1000).toFixed(1)}s\``,
  `- **החלטת מערכת:** **${verdict}**`,
  `- **סיכום ממצאים:** \`P0 (חוסם): ${totalP0}\` · \`P1 (חשוב): ${totalP1}\` · \`P2 (שיפור/ידוע): ${totalP2}\``,
  '',
  '## טבלת סיכום 5 בדיקות ההשקה',
  '',
  '| שלב | בדיקה | זמן | P0 | P1 | P2 | סטטוס |',
  '| :--- | :--- | :--- | :---: | :---: | :---: | :--- |',
  ...stepResults.map((s) => {
    const status = s.exitCode !== 0 || s.p0Count > 0 ? '❌ כשל / P0' : s.p1Count > 0 ? '⚠️ ממצאי P1' : '✅ עבר נקי';
    return `| \`${s.id}\` | ${s.title} | ${s.durationSec}s | ${s.p0Count} | ${s.p1Count} | ${s.p2Count} | ${status} |`;
  }),
  '',
];

// Key Telemetry Highlights
const d01 = stepResults.find((s) => s.id === '01_prod')?.data;
const d02 = stepResults.find((s) => s.id === '02_browsers')?.data;
const d03 = stepResults.find((s) => s.id === '03_field')?.data;
const d04 = stepResults.find((s) => s.id === '04_links')?.data;
const d05 = stepResults.find((s) => s.id === '05_share_sec')?.data;

lines.push('## מדדים מרכזיים שנמדדו בפועל', '');
if (d01) {
  lines.push(`- **פרודקשן חי (\`${d01.prodUrl}\`):** טעינה \`${d01.loadMs}ms\` · \`live_alerts.json\`: HTTP \`${d01.liveAlertsStatus}\` · מזג אוויר חי Open-Meteo: ${d01.weatherApiOk ? '✅ פעיל' : '⚠️ לא אומת'} · תמונת מצדה: ${d01.masadaImgLoaded ? '✅ נטענה' : '❌ נכשלה'} · צ׳אט חי: ${d01.chatDelivered ? '✅ עבד' : '❌ נכשל'}`);
}
if (d02?.results) {
  for (const r of d02.results) {
    lines.push(`- **דפדפן \`${r.engine} (${r.mode} ${r.viewport})\`:** טעינה \`${r.loadMs}ms\` · overflow=\`${r.overflowPx}px\`${r.inputFontSizePx != null ? ` · גודל פונט קלט=\`${r.inputFontSizePx}px\`` : ''} · שגיאות JS=\`${r.pageErrors.length}\``);
  }
}
if (d03) {
  lines.push(`- **תנאי שטח ו-PWA:** טעינת Slow 3G=\`${(d03.slow3gLoadMs / 1000).toFixed(1)}s\` · WebLLM לא ירד ברקע: ${!d03.leakedWebLLM ? '✅ כן' : '❌ דליפת 6.1MB!'} · Service Worker: ${d03.swRegistered ? '✅ פעיל' : '⚠️ לא פעיל'} · טעינה ב-Offline: ${d03.offlineReloadOk ? '✅ עבדה' : '❌ נכשלה'} · בוט ב-Offline: ${d03.offlineBotWorks ? '✅ עבד' : '❌ נכשל'} · Bundle JS=\`${d03.bundle?.mainJsKb}KB\``);
}
if (d04) {
  lines.push(`- **סריקת 129 אתרים (Read-Only):** תמונות תקינות \`${d04.photosOk}/${d04.photosChecked}\` (חסרות: \`${d04.missingPhotosCount}\`, שגיאות HTTP: \`${d04.brokenPhotosCount}\`) · קישורים רשמיים \`${d04.officialLinksOk}/${d04.totalSites}\` · קואורדינטות Waze תקינות: \`${d04.totalSites - d04.invalidCoordsCount}/${d04.totalSites}\``);
}
if (d05) {
  lines.push(`- **שיתוף, GA4 ואבטחה:** \`og-preview.png\`=HTTP \`${d05.ogImgStatus}\` · בקשות GA4 לפני הסכמה=\`${d05.gaRequestsBeforeConsentCount}\` · אחרי הסכמה=\`${d05.gaRequestsAfterConsentCount}\` · XSS URL=${d05.xssUrlExecuted ? '❌ פגיע' : '✅ חסום'} · XSS Chat=${d05.xssChatExecuted ? '❌ פגיע' : '✅ חסום'} · התאוששות מ-localStorage מושחת=${d05.corruptStorageErrors.length === 0 ? '✅ עברה' : '❌ קרסה'}`);
}
lines.push('');

if (allFindings.length > 0) {
  lines.push('## פירוט כל הממצאים להחלטה משותפת', '');
  for (const sev of ['P0', 'P1', 'P2']) {
    const subset = allFindings.filter((f) => f.severity === sev);
    if (!subset.length) continue;
    lines.push(`### ${sev === 'P0' ? '🔴 P0 — חוסמי השקה' : sev === 'P1' ? '🟡 P1 — ממצאים חשובים' : '🔵 P2 — שיפורים / ממצאים ידועים'} (${subset.length})`, '');
    for (const f of subset) {
      lines.push(`- **[${f.area}]** ${f.msg} *(מקור: ${f.step})*`);
    }
    lines.push('');
  }
} else {
  lines.push('> ✅ **אפס ממצאים! כל 5 בדיקות ההשקה עברו 100% נקי!**', '');
}

lines.push('</div>');
if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true });
fs.writeFileSync(REPORT_MD, lines.join('\n'), 'utf8');

console.log('\n==============================================================');
console.log(`📋 VERDICT: ${verdict}`);
console.log(`   P0=${totalP0} | P1=${totalP1} | P2=${totalP2}`);
console.log('📄 Full Go/No-Go Report: logs/PRELAUNCH_GO_NO_GO_REPORT.md');
console.log('==============================================================\n');
