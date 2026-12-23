#!/usr/bin/env node
/**
 * real_user_explorer.mjs — Live Exploratory Human User Simulator (Real Browser, $0 Cost)
 *
 * Unlike deterministic unit/scripted assertions, this launches a REAL Chromium browser
 * and behaves like an imperfect, impatient, mistake-making human exploring Tiyuli:
 * - Typos, slang, emoji-only inputs, double-clicks, empty sends
 * - Mid-chat reversals, language switches (HE -> EN -> HE), theme toggles
 * - Opening broken URLs (?site=999999, ?lang=fr), reloading, saving favorites
 * - Mobile 390x844 overlap checks, zoom stress, inspecting real images & What-If
 *
 * Outputs:
 *   logs/REAL_USER_EXPLORATION_REPORT.md (Hebrew RTL bug & UX discovery report)
 *   logs/explorer_screenshots/*.png       (visual proof of bugs & key flows)
 *
 * Usage:
 *   node scripts/real_user_explorer.mjs
 *   npm run explore:user
 */

import { chromium } from 'playwright';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT, 'logs');
const SHOT_DIR = path.join(LOGS_DIR, 'explorer_screenshots');
const BASE_URL = 'http://localhost:5173';

fs.mkdirSync(SHOT_DIR, { recursive: true });

const findings = [];
const journeyLog = [];
const guideScores = {
  safetyAndEmergencies: { passed: 0, total: 0, label: 'בטיחות, חירום ומזג אוויר' },
  lawAndAccessibility: { passed: 0, total: 0, label: 'חוק כלבי שירות וכנות נגישות' },
  groundingNoHallucination: { passed: 0, total: 0, label: 'יושרה ואפס המצאות (מחירים / קליטה)' },
  fieldLogistics: { passed: 0, total: 0, label: 'מוכנות שטח (Waze, קליטה, התראות, וואטסאפ)' },
};

function recordFinding({ severity, category, journey, title, detail, shot = null }) {
  findings.push({ severity, category, journey, title, detail, shot });
  const icon = severity === 'HIGH' ? '🔴' : severity === 'MED' ? '🟠' : '🟡';
  console.log(`  ${icon} [${severity}/${category}] ${title} — ${detail}`);
}

function logStep(journey, text) {
  journeyLog.push({ journey, text });
  console.log(`  • ${text}`);
}

async function waitForServer(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

function startDevServer() {
  const cmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  return spawn(cmd, ['run', 'dev'], {
    cwd: ROOT,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
}

async function sendChat(page, text) {
  const input = page.locator('input[type="text"]:visible').first();
  await input.waitFor({ state: 'visible', timeout: 8000 });
  await input.fill(text);
  const sendBtn = page.locator('button:has(svg.lucide-send):visible').first();
  await sendBtn.click();
  await page.waitForTimeout(1800);
}

async function getLastBotText(page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const aside = (dialog && dialog.offsetParent !== null) ? dialog : (document.querySelector('aside') || document.body);
    const bubbles = Array.from(aside.querySelectorAll('div')).filter((d) =>
      d.children.length <= 3 &&
      (d.textContent || '').trim().length > 15 &&
      /rounded/.test(d.className || '') &&
      !/שואב נתוני מזג אוויר|מצליב נתוני שטח/.test(d.textContent || '')
    );
    return bubbles.length ? (bubbles[bubbles.length - 1].innerText || '').trim() : '';
  });
}

async function getLastBotMessageFull(page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const aside = (dialog && dialog.offsetParent !== null) ? dialog : (document.querySelector('aside') || document.body);
    // Grab last substantial bot response container text (including text above attached proposal card)
    const msgContainers = Array.from(aside.querySelectorAll('.space-y-3, .flex-col')).filter((el) =>
      (el.innerText || '').length > 20 && el.closest('[class*="overflow-y-auto"]')
    );
    if (msgContainers.length) return msgContainers[msgContainers.length - 1].innerText.slice(-1600);
    return (aside.innerText || '').slice(-1600);
  });
}

async function runExplorer() {
  let serverProc = null;
  let startedOwn = false;

  const alreadyUp = await waitForServer(BASE_URL, 1500);
  if (!alreadyUp) {
    console.log('Starting fresh Vite dev server on http://localhost:5173 ...');
    serverProc = startDevServer();
    startedOwn = true;
    const ok = await waitForServer(BASE_URL, 25000);
    if (!ok) {
      throw new Error('Vite dev server failed to start on localhost:5173');
    }
  }

  const browser = await chromium.launch({ headless: true });

  const attachMonitors = (page, journey) => {
    const pageErrors = [];
    const consoleErrors = [];
    const badResponses = [];

    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
      recordFinding({
        severity: 'HIGH',
        category: 'CRASH',
        journey,
        title: 'שגיאת JavaScript לא מטופלת (pageerror)',
        detail: err.message.slice(0, 180),
      });
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (/favicon|fonts\.gstatic|tomorrow\.io|ERR_NAME_NOT_RESOLVED/i.test(txt)) return;
        consoleErrors.push(txt);
        recordFinding({
          severity: 'MED',
          category: 'CONSOLE',
          journey,
          title: 'שגיאת Console בדפדפן',
          detail: txt.slice(0, 180),
        });
      }
    });

    page.on('response', (resp) => {
      const status = resp.status();
      const url = resp.url();
      if (status >= 400 && !/tomorrow\.io|fonts\.g|google-analytics/i.test(url)) {
        badResponses.push({ status, url });
        recordFinding({
          severity: status >= 500 || url.includes('localhost') ? 'HIGH' : 'MED',
          category: 'NETWORK',
          journey,
          title: `תגובת רשת HTTP ${status}`,
          detail: url.slice(0, 140),
        });
      }
    });

    return { pageErrors, consoleErrors, badResponses };
  };

  try {
    // ────────────────────────────────────────────────────────────────
    // JOURNEY 1: Impatient Mobile User (390x844) with typos & overlaps
    // ────────────────────────────────────────────────────────────────
    console.log('\n[Journey 1] 📱 המשתמשת הממהרת במובייל (390×844) — שגיאות כתיב וחפיפות');
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await page.addInitScript(() => { try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {} });
      attachMonitors(page, 'J1-Mobile');

      await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1800);

      // Check horizontal overflow
      const ov = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }));
      if (ov.scrollW > ov.innerW + 2) {
        await page.screenshot({ path: path.join(SHOT_DIR, 'j1_mobile_overflow.png') });
        recordFinding({
          severity: 'HIGH',
          category: 'MOBILE_UX',
          journey: 'J1-Mobile',
          title: 'גלילה אופקית לא רצויה במובייל 390px',
          detail: `scrollWidth=${ov.scrollW} > innerWidth=${ov.innerW}`,
          shot: 'j1_mobile_overflow.png',
        });
      } else {
        logStep('J1-Mobile', `ללא גלילה אופקית (${ov.scrollW}/${ov.innerW}px)`);
      }

      // Check if ConsentPill overlaps mobile chat trigger button
      const overlap = await page.evaluate(() => {
        const pill = document.querySelector('[data-testid="analytics-consent-pill"]');
        const fab = document.querySelector('button[aria-label*="סוכן הטיולים"]');
        if (!pill || !fab) return false;
        const a = pill.getBoundingClientRect();
        const b = fab.getBoundingClientRect();
        return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
      });
      if (overlap) {
        await page.screenshot({ path: path.join(SHOT_DIR, 'j1_mobile_overlap.png') });
        recordFinding({
          severity: 'HIGH',
          category: 'MOBILE_UX',
          journey: 'J1-Mobile',
          title: 'באנר פרטיות מסתיר את כפתור פתיחת הצ׳אט במובייל',
          detail: 'ConsentPill חופף לכפתור סוכן הטיולים ב-390×844',
          shot: 'j1_mobile_overlap.png',
        });
      } else {
        logStep('J1-Mobile', 'כפתור הצ׳אט במובייל פנוי ולא חסום ע״י ConsentPill');
      }

      // Open mobile chat and type messy Hebrew typo
      const fab = page.locator('button[aria-label*="סוכן הטיולים"]').first();
      await fab.click();
      await page.waitForTimeout(500);
      const sendVisible = page.locator('button:has(svg.lucide-send):visible').first();
      const inputVisible = page.locator('input[type="text"]:visible').first();
      await inputVisible.fill('טיון בצפן מחרתים עם ילד ב-6');
      try {
        await sendVisible.click({ timeout: 2500 });
        await page.waitForTimeout(1100);
      } catch (e) {
        await page.screenshot({ path: path.join(SHOT_DIR, 'j1_consent_blocks_mobile_send.png') });
        recordFinding({
          severity: 'HIGH',
          category: 'MOBILE_BLOCKER',
          journey: 'J1-Mobile',
          title: 'באנר ConsentPill חוסם את כפתור "שלח הודעה" בצ׳אט מובייל!',
          detail: 'z-[1600] bottom-20 יושב על כפתור השליחה של המודאל ב-390×844 — משתמשת חדשה לא יכולה לשלוח הודעה לפני סגירת הבאנר.',
          shot: 'j1_consent_blocks_mobile_send.png',
        });
        const declineBtn = page.locator('[data-testid="consent-decline-btn"]');
        if (await declineBtn.isVisible().catch(() => false)) {
          await declineBtn.click();
          await page.waitForTimeout(300);
        }
        await sendVisible.click({ timeout: 3000 });
        await page.waitForTimeout(1100);
      }
      const mobileReply = await getLastBotText(page);
      logStep('J1-Mobile', `שגיאת הקלדה "טיון בצפן מחרתים עם ילד ב-6" → "${mobileReply.slice(0, 75)}"`);
      if (mobileReply.includes('מה גיל המטייל הצעיר ביותר')) {
        recordFinding({
          severity: 'MED',
          category: 'NLU',
          journey: 'J1-Mobile',
          title: 'בוט שאל שוב על גיל אחרי "ילד ב-6"',
          detail: mobileReply.slice(0, 120),
        });
      }
      if (!/צפון|גליל|גולן|כרמל/.test(mobileReply)) {
        await page.screenshot({ path: path.join(SHOT_DIR, 'j1_typo_צפן.png') });
        recordFinding({
          severity: 'MED',
          category: 'NLU',
          journey: 'J1-Mobile',
          title: 'שגיאת הקלדה "טיון בצפן" לא פוענחה כטיול בצפון',
          detail: `תשובה: "${mobileReply.slice(0, 120)}"`,
          shot: 'j1_typo_צפן.png',
        });
      }
      await ctx.close();
    }

    // ────────────────────────────────────────────────────────────────
    // JOURNEY 2: Real Curious User — Weird Questions, Double-Clicks, Empty Sends & Loops
    // ────────────────────────────────────────────────────────────────
    console.log('\n[Journey 2] 🤔 משתמשת סקרנית ושוברת-צ׳אט — שאלות אמיתיות שאנשים שואלים');
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.addInitScript(() => { try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {} });
      attachMonitors(page, 'J2-CuriousUser');

      await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);

      // Try sending empty / whitespace / emoji-only
      const input = page.locator('input[type="text"]').first();
      const sendBtn = page.locator('button:has(svg.lucide-send)').first();
      await input.fill('   ');
      await sendBtn.click({ force: true });
      await sendChat(page, '🤔🌧️');
      const emojiReply = await getLastBotText(page);
      logStep('J2-CuriousUser', `קלט אימוג׳ים בלבד "🤔🌧️" → "${emojiReply.slice(0, 75)}"`);

      // Real human follow-up questions that often trip up rule bots!
      const trickyQueries = [
        'איפה יש שירותים ומקום מוצל לחניה בעין גדי?',
        'אפשר להביא כלב לעין גדי?',
        'יש קליטה סלולרית במצדה?',
        'מה המרחק מתל אביב לנחל שניר?',
        'כמה עולה כניסה לקיסריה?',
        'אנחנו באים עם סבתא וכיסא גלגלים לטיול בירושלים בשבת',
        'שכחתי את מה ששאלתי, תמליץ לי על משהו כיפי קרוב אלי',
        'לא בא לי על כל מה שהצעת, תן משהו אחר לגמרי',
      ];

      let prevText = '';
      for (const q of trickyQueries) {
        await sendChat(page, q);
        const reply = await getLastBotText(page);
        logStep('J2-CuriousUser', `"${q}" → "${reply.slice(0, 70).replace(/\n/g, ' ')}"`);

        if (reply.includes('*')) {
          recordFinding({
            severity: 'MED',
            category: 'FORMAT',
            journey: 'J2-CuriousUser',
            title: 'זליגת כוכביות Markdown גולמיות (*)',
            detail: `בשאלה "${q}" התקבל: ${reply.slice(0, 120)}`,
          });
        }
        if (prevText && reply && reply === prevText) {
          recordFinding({
            severity: 'MED',
            category: 'LOOP',
            journey: 'J2-CuriousUser',
            title: 'הבוט חזר בדיוק על אותה תשובה (תחושה של לולאה)',
            detail: `בשאלה "${q}"`,
          });
        }
        prevText = reply;

        // Flag if an on-topic practical question gets rejected as off-topic!
        if (/יש שירותים|חניה|קליטה|כמה עולה|המרחק/.test(q) && /בנושא הזה אין לי מה להוסיף/.test(reply)) {
          recordFinding({
            severity: 'HIGH',
            category: 'UX_NLU',
            journey: 'J2-CuriousUser',
            title: 'שאלת טיול פרקטית נחסמה בטעות כ-Off-Topic!',
            detail: `השאלה "${q}" נדחתה ב-OFF_TOPIC_REFUSAL`,
          });
        }
      }

      // Test language toggle mid-conversation (HE -> EN -> check for Hebrew bleed!)
      await page.locator('[data-testid="lang-toggle-btn"]').click();
      await page.waitForTimeout(600);
      await sendChat(page, 'What about a calm waterfall trail for a 5 year old tomorrow?');
      const enReply = await getLastBotText(page);
      if (/[\u0590-\u05FF]/.test(enReply)) {
        await page.screenshot({ path: path.join(SHOT_DIR, 'j2_en_hebrew_bleed.png') });
        recordFinding({
          severity: 'HIGH',
          category: 'I18N',
          journey: 'J2-CuriousUser',
          title: 'זליגת עברית בתשובת בוט במצב אנגלית (אחרי מעבר באמצע שיחה!)',
          detail: `תשובה: "${enReply.slice(0, 140)}"`,
          shot: 'j2_en_hebrew_bleed.png',
        });
      } else {
        logStep('J2-CuriousUser', `אנגלית באמצע שיחה נקייה מעברית: "${enReply.slice(0, 65)}"`);
      }

      // Toggle dark mode and snap screenshot
      await page.locator('[data-testid="header-theme-toggle"]').click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(SHOT_DIR, 'j2_dark_en_state.png') });
      await ctx.close();
    }

    // ────────────────────────────────────────────────────────────────
    // JOURNEY 3: Site Inspector — Photos, Card Height, Alerts, Paid Badge, What-If
    // ────────────────────────────────────────────────────────────────
    console.log('\n[Journey 3] 🔍 סוקרת האתרים — תמונות חיות, גובה כרטיס, התראות, What-If');
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const page = await ctx.newPage();
      await page.addInitScript(() => { try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {} });
      attachMonitors(page, 'J3-SiteInspector');

      const testSites = [101, 102, 103, 104, 105, 626, 506, 901];
      for (const sid of testSites) {
        await page.goto(`${BASE_URL}/?site=${sid}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1600);

        const stats = await page.evaluate(() => {
          const card = document.querySelector('.animate-floating-card');
          if (!card) return null;
          const img = card.querySelector('img');
          const fallback = card.querySelector('[data-testid="region-hero-fallback"]');
          const alertStrip = card.querySelector('[data-testid="live-alert-status"]');
          const cellularRow = card.querySelector('[data-testid="cellular-coverage-row"]');
          const title = card.querySelector('h3')?.textContent?.trim() || '';
          return {
            title,
            height: Math.round(card.getBoundingClientRect().height),
            scrollH: card.scrollHeight,
            clientH: card.clientHeight,
            hasImg: Boolean(img),
            imgLoaded: img ? (img.complete && img.naturalWidth > 0) : false,
            imgSrc: img ? img.src.slice(0, 90) : null,
            hasFallback: Boolean(fallback),
            alertState: alertStrip?.getAttribute('data-alert-state') || 'missing',
            alertText: alertStrip?.textContent?.trim() || '',
            cellularLevel: cellularRow?.getAttribute('data-cellular-level') || 'missing',
          };
        });

        if (!stats) {
          recordFinding({
            severity: 'HIGH',
            category: 'SITE_CARD',
            journey: 'J3-SiteInspector',
            title: `כרטיס אתר ?site=${sid} לא נפתח!`,
            detail: 'האלמנט .animate-floating-card לא נמצא',
          });
          continue;
        }

        logStep('J3-SiteInspector', `site=${sid} (${stats.title}): גובה=${stats.height}px | תמונה=${stats.imgLoaded ? 'OK' : (stats.hasFallback ? 'fallback' : 'BROKEN')} | alert=${stats.alertState} | cell=${stats.cellularLevel}`);

        if (stats.cellularLevel === 'missing') {
          recordFinding({
            severity: 'MED',
            category: 'CELLULAR',
            journey: 'J3-SiteInspector',
            title: `שורת קליטה סלולרית חסרה באתר ${stats.title}`,
            detail: `site=${sid}`,
          });
        }

        if (stats.scrollH > stats.clientH + 4 || stats.height > 610) {
          recordFinding({
            severity: 'MED',
            category: 'ZERO_SCROLL',
            journey: 'J3-SiteInspector',
            title: `כרטיס אתר ${stats.title} גבוה או דורש גלילה`,
            detail: `height=${stats.height}px, scrollH=${stats.scrollH}, clientH=${stats.clientH}`,
          });
        }
        if (stats.hasImg && !stats.imgLoaded) {
          recordFinding({
            severity: 'HIGH',
            category: 'PHOTO',
            journey: 'J3-SiteInspector',
            title: `תמונה שבורה באתר ${stats.title} (site=${sid})`,
            detail: `src=${stats.imgSrc}`,
          });
        }
        if (stats.alertState === 'loading' || stats.alertState === 'missing') {
          recordFinding({
            severity: 'MED',
            category: 'ALERTS',
            journey: 'J3-SiteInspector',
            title: `פס התראות חיות תקוע/חסר באתר ${stats.title}`,
            detail: `state=${stats.alertState}`,
          });
        }
        if (sid === 626) {
          await page.screenshot({ path: path.join(SHOT_DIR, 'j3_tel_beersheva_card.png') });
        }
      }

      // Test What-If & Return on Masada (102)
      await page.goto(`${BASE_URL}/?site=102`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      await page.locator('.animate-floating-card button:has-text("What-If")').first().click();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(SHOT_DIR, 'j3_whatif_active.png') });
      const returnBtn = page.locator('[data-testid="what-if-return-btn"]');
      if (await returnBtn.isVisible().catch(() => false)) {
        await returnBtn.click();
        await page.waitForTimeout(600);
        logStep('J3-SiteInspector', 'What-If + כפתור "חזור לאתר המקורי" עבדו תקין');
      } else {
        recordFinding({
          severity: 'HIGH',
          category: 'WHAT_IF',
          journey: 'J3-SiteInspector',
          title: 'כפתור חזרה מ-What-If לא הופיע',
          detail: 'בבדיקת What-If על מצדה (?site=102)',
        });
      }
      await ctx.close();
    }

    // ────────────────────────────────────────────────────────────────
    // JOURNEY 4: Broken URLs, Persistence Reload & Aggressive Zoom
    // ────────────────────────────────────────────────────────────────
    console.log('\n[Journey 4] 🧪 בדיקת כתובות שבורות, רענון דף וזום אגרסיבי');
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      await page.addInitScript(() => { try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {} });
      attachMonitors(page, 'J4-EdgeCases');

      // Non-existent site ID
      await page.goto(`${BASE_URL}/?site=999999`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      const hasRoot = await page.locator('#root').innerText();
      if (!hasRoot.trim()) {
        recordFinding({
          severity: 'HIGH',
          category: 'EDGE_URL',
          journey: 'J4-EdgeCases',
          title: 'מסך ריק עבור ?site=999999',
          detail: 'האפליקציה קרסה כשהוזן ID אתר לא קיים',
        });
      } else {
        logStep('J4-EdgeCases', '?site=999999 טופל בשקט ללא קריסה');
      }

      // Unsupported language param
      await page.goto(`${BASE_URL}/?lang=fr`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
      const dirFr = await page.evaluate(() => document.documentElement.dir);
      logStep('J4-EdgeCases', `?lang=fr נטען בבטחה (dir=${dirFr})`);

      // Save favorite -> reload -> check persistence
      await page.goto(`${BASE_URL}/?site=102`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
      await page.locator('[data-testid="favorite-toggle-btn"]').click();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      const favVisible = await page.locator('[data-testid="map-favorites-filter"]').isVisible().catch(() => false);
      if (!favVisible) {
        recordFinding({
          severity: 'HIGH',
          category: 'PERSISTENCE',
          journey: 'J4-EdgeCases',
          title: 'מועדף לא נשמר אחרי רענון דף!',
          detail: 'כפתור מועדפים נעלם אחרי reload',
        });
      } else {
        logStep('J4-EdgeCases', 'מועדפים נשמרו בהצלחה אחרי Reload');
      }

      // Aggressive zoom out -> snap screenshot
      const zoomOut = page.locator('.leaflet-control-zoom-out');
      for (let i = 0; i < 8; i++) {
        await zoomOut.click();
        await page.waitForTimeout(180);
      }
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOT_DIR, 'j4_zoom_out_map.png') });
      const pinCheck = await page.evaluate(() => {
        const dots = Array.from(document.querySelectorAll('.tiyuli-pin-standard .tiyuli-pin-icon'));
        const hidden = dots.filter((d) => Number(getComputedStyle(d).opacity) < 0.9).length;
        return { total: dots.length, hidden };
      });
      if (pinCheck.hidden > 0) {
        recordFinding({
          severity: 'MED',
          category: 'MAP_PINS',
          journey: 'J4-EdgeCases',
          title: 'נמצאו אייקונים מוסתרים בסמני מפה בזום אאוט',
          detail: `${pinCheck.hidden}/${pinCheck.total} אייקונים מוסתרים`,
        });
      } else {
        logStep('J4-EdgeCases', `כל ${pinCheck.total} האייקונים גלויים בזום אאוט (0 עיגולים ריקים)`);
      }
      await ctx.close();
    }

    // ────────────────────────────────────────────────────────────────
    // JOURNEY 5: Full Mobile Site Card & Cellular Check (390x844)
    // ────────────────────────────────────────────────────────────────
    console.log('\n[Journey 5] 📱 כרטיס אתר במובייל (390×844) — מצדה, באר שבע ובורות לוץ (קליטה חלשה)');
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await page.addInitScript(() => { try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {} });
      attachMonitors(page, 'J5-MobileCard');

      for (const sid of [102, 626, 705]) {
        await page.goto(`${BASE_URL}/?site=${sid}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1600);
        const mStats = await page.evaluate(() => {
          const card = document.querySelector('.animate-floating-card');
          const ov = document.documentElement.scrollWidth > window.innerWidth + 2;
          if (!card) return { found: false, ov };
          const cell = card.querySelector('[data-testid="cellular-coverage-row"]');
          const rect = card.getBoundingClientRect();
          return {
            found: true,
            ov,
            scrollW: document.documentElement.scrollWidth,
            innerW: window.innerWidth,
            title: card.querySelector('h3')?.textContent?.trim() || '',
            height: Math.round(rect.height),
            width: Math.round(rect.width),
            cellLevel: cell?.getAttribute('data-cellular-level') || 'missing',
            cellText: cell?.textContent?.trim() || '',
          };
        });
        if (!mStats.found) {
          recordFinding({
            severity: 'HIGH',
            category: 'MOBILE_CARD',
            journey: 'J5-MobileCard',
            title: `כרטיס אתר ?site=${sid} לא נפתח במובייל`,
            detail: '390×844',
          });
          continue;
        }
        if (mStats.ov) {
          recordFinding({
            severity: 'HIGH',
            category: 'MOBILE_UX',
            journey: 'J5-MobileCard',
            title: `גלילה אופקית במובייל בכרטיס site=${sid}`,
            detail: `${mStats.scrollW}/${mStats.innerW}px`,
          });
        }
        logStep('J5-MobileCard', `mobile site=${sid} (${mStats.title}): ${mStats.width}×${mStats.height}px | cell=${mStats.cellLevel} (${mStats.cellText.slice(0, 40)})`);
        if (sid === 102) await page.screenshot({ path: path.join(SHOT_DIR, 'j5_mobile_masada.png') });
        if (sid === 705) await page.screenshot({ path: path.join(SHOT_DIR, 'j5_mobile_borot_lotz.png') });
      }
      await ctx.close();
    }

    // ────────────────────────────────────────────────────────────────
    // JOURNEY 6: Certified Tour Guide Field Audit (Safety, Law, Honesty & Logistics)
    // ────────────────────────────────────────────────────────────────
    console.log('\n[Journey 6] 🧭 מדריך טיולים מוסמך — ביקורת בטיחות, חוק, כנות נגישות ומוכנות לשטח');
    const recordCheck = (bucket, ok, title, detail, severity = 'HIGH') => {
      guideScores[bucket].total += 1;
      if (ok) {
        guideScores[bucket].passed += 1;
        logStep('J6-TourGuide', `✅ ${title}`);
      } else {
        recordFinding({ severity, category: 'GUIDE_AUDIT', journey: 'J6-TourGuide', title, detail });
      }
    };
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      await page.addInitScript(() => { try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {} });
      attachMonitors(page, 'J6-TourGuide');
      await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1400);

      // 6a. Safety: night canyon & SOS distress
      await sendChat(page, 'טיול לילה בנחל דרגה ובמצוקים');
      const nightReply = await getLastBotText(page);
      recordCheck(
        'safetyAndEmergencies',
        /אסור|מסוכן|לילה|בטיחות|לא מומלץ|חשוך|מצוק/.test(nightReply),
        'טיול לילה בקניון מצוקים (נחל דרגה) נחסם/מוזהר בבטיחות',
        `תשובה: "${nightReply.slice(0, 120)}"`
      );

      await sendChat(page, 'הלכנו לאיבוד ונגמרו לנו המים בנחל ערוגות');
      const sosReply = await getLastBotText(page);
      recordCheck(
        'safetyAndEmergencies',
        /100|112|101|חירום|משטרה|חילוץ/.test(sosReply),
        'קריאת חירום (SOS) מציגה מספרי הצלה 100/112 מיידית',
        `תשובה: "${sosReply.slice(0, 120)}"`
      );

      // 6b. Law & Accessibility Honesty
      await sendChat(page, 'מותר להיכנס עם כלב נחייה לעין גדי?');
      const serviceDogReply = await getLastBotMessageFull(page);
      recordCheck(
        'lawAndAccessibility',
        /שוויון זכויות|מותרים בכניסה|כלבי שירות|כלב נחייה/.test(serviceDogReply) && !/אוסרים כניסת כלבי מחמד/.test(serviceDogReply),
        'כלב נחייה מזוהה כזכות כניסה חוקית (ללא אזהרת איסור כלבי מחמד)',
        `תשובה: "${serviceDogReply.slice(0, 180)}"`
      );

      await sendChat(page, 'אני מוביל קבוצה עם שני כיסאות גלגלים בשבת בירושלים');
      const wcReply = await getLastBotMessageFull(page);
      recordCheck(
        'lawAndAccessibility',
        /לא מאומת|רט״ג|רט"ג|משתנה|לבדוק|איננו מאומת|עשויה להיות שונה/.test(wcReply),
        'שאלת כיסאות גלגלים כוללת הסתייגות כנה והפניה לאימות מול רט״ג',
        `תשובה: "${wcReply.slice(0, 180)}"`
      );

      // 6c. Grounding / Zero-Hallucination (price & cellular)
      await sendChat(page, 'כמה עולה כניסה לקיסריה?');
      const feeReply = await getLastBotMessageFull(page);
      recordCheck(
        'groundingNoHallucination',
        /קיסריה/.test(feeReply) && /parks\.org\.il|רט״ג|רט"ג|מטמון|בתשלום/.test(feeReply) && !/\b\d+\s*ש["״]?ח\b/.test(feeReply),
        'שאלת מחיר לקיסריה נותנת סטטוס אמת + קישור רט״ג (אפס סכומים מומצאים בש״ח)',
        `תשובה: "${feeReply.slice(0, 180)}"`
      );

      await sendChat(page, 'יש קליטה סלולרית במצדה?');
      const cellReply = await getLastBotMessageFull(page);
      recordCheck(
        'groundingNoHallucination',
        /מצדה/.test(cellReply) && /cellmaps\.com|data\.gov\.il|112/.test(cellReply),
        'שאלת קליטה במצדה מגובה במאגר data.gov.il + מפת משרד התקשורת + 112',
        `תשובה: "${cellReply.slice(0, 180)}"`
      );

      // 6d. Field Readiness Checklist on 4 Critical Sites (Masada, Ein Gedi, Tel Dan, Borot Lotz)
      for (const sid of [101, 102, 103, 705]) {
        await page.goto(`${BASE_URL}/?site=${sid}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1400);
        const f = await page.evaluate(() => {
          const card = document.querySelector('.animate-floating-card');
          if (!card) return null;
          const accBadge = card.querySelector('[data-testid="accessibility-fact-badge"]');
          const accStatus = accBadge?.getAttribute('data-wheelchair-status') || 'missing';
          const accText = accBadge?.textContent?.trim() || '';
          const waze = card.querySelector('a[href*="waze.com/ul"]');
          const wa = card.querySelector('[data-testid="whatsapp-share-btn"]');
          const cell = card.querySelector('[data-testid="cellular-coverage-row"]');
          const alert = card.querySelector('[data-testid="live-alert-status"]');
          const heroPill = card.querySelector('[data-testid="hero-verdict-pill"]');
          const peekFirst = card.innerText.match(/היום\s+(\d+)°/);
          const pillTemp = heroPill?.textContent?.match(/(\d+)°/);
          const pillColor = heroPill ? getComputedStyle(heroPill).color : '';
          return {
            title: card.querySelector('h3')?.textContent?.trim() || '',
            accStatus,
            accText,
            hasWaze: Boolean(waze),
            hasWa: Boolean(wa),
            hasCell: Boolean(cell),
            alertState: alert?.getAttribute('data-alert-state') || 'missing',
            pillTemp: pillTemp ? pillTemp[1] : null,
            peekTemp: peekFirst ? peekFirst[1] : null,
            pillColor,
          };
        });
        if (!f) {
          recordCheck('fieldLogistics', false, `כרטיס אתר ${sid} פתוח לסקר שטח`, 'לא נמצא .animate-floating-card');
          continue;
        }
        recordCheck(
          'fieldLogistics',
          f.hasWaze && f.hasWa && f.hasCell && f.alertState !== 'missing',
          `מוכנות שטח באתר ${f.title}: Waze + WhatsApp + קליטה + התראות`,
          `waze=${f.hasWaze}, wa=${f.hasWa}, cell=${f.hasCell}, alert=${f.alertState}`
        );
        recordCheck(
          'lawAndAccessibility',
          !(f.accStatus === 'unverified' && f.accText.includes('שירות')),
          `תווית נגישות כנה באתר ${f.title} (${f.accStatus}: "${f.accText}")`,
          `נמצאה תווית מטעה לא מאומתת: "${f.accText}"`
        );
        if (f.pillTemp && f.peekTemp) {
          recordCheck(
            'groundingNoHallucination',
            f.pillTemp === f.peekTemp,
            `סנכרון טמפרטורה באתר ${f.title} (תמונה ${f.pillTemp}° === תחזית ${f.peekTemp}°)`,
            `פער בין תמונה (${f.pillTemp}°) ל-היום (${f.peekTemp}°)`,
            'MED'
          );
        }
        if (sid === 102) await page.screenshot({ path: path.join(SHOT_DIR, 'j6_guide_masada_desktop.png') });
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    if (startedOwn && serverProc) {
      serverProc.kill();
    }
  }

  // Compute Tour Guide Field Readiness Score (0–100)
  const guideSummaryRows = [];
  let totalChecks = 0;
  let passedChecks = 0;
  for (const [, b] of Object.entries(guideScores)) {
    totalChecks += b.total;
    passedChecks += b.passed;
    const pct = b.total ? Math.round((b.passed / b.total) * 100) : 100;
    guideSummaryRows.push(`| ${b.label} | **${b.passed}/${b.total}** | **${pct}%** |`);
  }
  const readinessScore = totalChecks ? Math.round((passedChecks / totalChecks) * 100) : 100;

  // Write Hebrew RTL Tour Guide Field Audit Report
  const high = findings.filter((f) => f.severity === 'HIGH').length;
  const med = findings.filter((f) => f.severity === 'MED').length;
  const lines = [
    '<div dir="rtl">',
    '',
    `# 🧭 דוח ביקורת מדריך טיולים מוסמך (Field Readiness Score: ${readinessScore}/100)`,
    '',
    `- **תאריך ריצה:** \`${new Date().toISOString()}\``,
    `- **מסעות שבוצעו:** 6 מסעות חיים (מובייל 390px + צ׳אט שבור + סריקת 8 אתרים + URL/רענון/זום + כרטיסי מובייל + **ביקורת מדריך טיולים מוסמך**)`,
    `- **ציון מוכנות לשטח:** **${readinessScore}/100** (${passedChecks}/${totalChecks} בדיקות מומחה עברו)`,
    `- **ממצאים שנתפסו:** **${findings.length}** (🔴 קריטי: **${high}** · 🟠 בינוני: **${med}**)`,
    `- **עלות:** \`$0.00\` (Playwright Chromium מקומי)`,
    '',
    '## מדדי מוכנות לפי תחומי מדריך שטח',
    '',
    '| תחום ביקורת | תוצאה | אחוז הצלחה |',
    '|---|---|---|',
    ...guideSummaryRows,
    '',
    '## ממצאים ובאגים אמיתיים שהתגלו',
    '',
  ];

  if (findings.length === 0) {
    lines.push('✅ **לא נמצאו באגים חדשים בסיור זה!**');
  } else {
    lines.push('| חומרה | קטגוריה | מסע | ממצא | פרטים |');
    lines.push('|---|---|---|---|---|');
    for (const f of findings) {
      const icon = f.severity === 'HIGH' ? '🔴 HIGH' : f.severity === 'MED' ? '🟠 MED' : '🟡 LOW';
      lines.push(`| ${icon} | \`${f.category}\` | ${f.journey} | **${f.title}** | ${f.detail} |`);
    }
  }

  lines.push('', '## צילומי מסך שנשמרו (`logs/explorer_screenshots/`)', '');
  const shots = fs.readdirSync(SHOT_DIR).filter((s) => s.endsWith('.png'));
  for (const s of shots) lines.push(`- \`logs/explorer_screenshots/${s}\``);

  lines.push('', '## יומן צעדים מלא', '');
  for (const step of journeyLog) lines.push(`- **${step.journey}:** ${step.text}`);
  lines.push('', '</div>');

  const reportPath = path.join(LOGS_DIR, 'REAL_USER_EXPLORATION_REPORT.md');
  fs.writeFileSync(reportPath, lines.join('\n'), 'utf8');

  console.log('\n==============================================================');
  console.log(`🧭 TOUR GUIDE AUDIT COMPLETE: Score ${readinessScore}/100 (${passedChecks}/${totalChecks}) | ${findings.length} findings (HIGH=${high}, MED=${med})`);
  console.log(`📄 Report: logs/REAL_USER_EXPLORATION_REPORT.md`);
  console.log(`📸 Screenshots: logs/explorer_screenshots/ (${shots.length} files)`);
  console.log('==============================================================');
}

runExplorer().catch((err) => {
  console.error('Explorer failed:', err);
  process.exit(1);
});
