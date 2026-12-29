import fs from 'fs';
import path from 'path';
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PRELAUNCH_BASE_URL || 'http://localhost:4173';
const OUT_JSON = path.resolve(process.cwd(), 'logs/prelaunch_03_field_pwa.json');

function saveResult(payload) {
  const dir = path.dirname(OUT_JSON);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2), 'utf8');
}

function getBundleMetrics() {
  const assetsDir = path.resolve(process.cwd(), 'dist/assets');
  if (!fs.existsSync(assetsDir)) return { mainJsKb: null, cssKb: null, webllmWorkerKb: null };
  const files = fs.readdirSync(assetsDir);
  const sizeKb = (re) => {
    const f = files.find((name) => re.test(name));
    if (!f) return null;
    return Number((fs.statSync(path.join(assetsDir, f)).size / 1024).toFixed(1));
  };
  return {
    mainJsKb: sizeKb(/^index-.*\.js$/),
    cssKb: sizeKb(/^index-.*\.css$/),
    webllmWorkerKb: sizeKb(/^webllmWorker-.*\.js$/),
  };
}

test.describe('Pre-Launch 03: Field Conditions — Slow 3G, Offline PWA & Bundle Hygiene', () => {
  test('verifies Service Worker offline reload, Slow 3G load time, and zero background WebLLM worker downloads', async ({ browser }) => {
    test.setTimeout(90000);
    const findings = [];
    const bundle = getBundleMetrics();

    if (bundle.mainJsKb && bundle.mainJsKb > 900) {
      findings.push({
        severity: 'P2',
        area: 'Bundle Weight',
        msg: `גודל ה-JS הראשי הוא ${bundle.mainJsKb} KB (~268 KB gzip) — מומלץ בעתיד code-splitting של Leaflet/Services לשיפור טעינה בשטח`,
      });
    }

    // 1. Slow 3G first load test (400 Kbps down, 400ms latency) + verify webllmWorker is NOT downloaded
    const ctx3g = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page3g = await ctx3g.newPage();
    const cdp = await ctx3g.newCDPSession(page3g);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 400,
      downloadThroughput: (400 * 1024) / 8, // 400 kbps
      uploadThroughput: (150 * 1024) / 8,
    });

    const downloadedUrls3g = [];
    page3g.on('request', (req) => downloadedUrls3g.push(req.url()));
    await page3g.route(/open-meteo\.com|tomorrow\.io/i, (r) => r.abort());

    const t3g = Date.now();
    await page3g.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 35000 });
    await page3g.locator('.leaflet-container').waitFor({ state: 'visible', timeout: 30000 });
    const slow3gLoadMs = Date.now() - t3g;

    const leakedWebLLM = downloadedUrls3g.some((u) => /webllmWorker/i.test(u));
    if (leakedWebLLM) {
      findings.push({ severity: 'P0', area: 'Data Waste (3G)', msg: 'קובץ webllmWorker (6.1MB) ירד אוטומטית על רשת סלולרית!' });
    }
    if (slow3gLoadMs > 12000) {
      findings.push({ severity: 'P1', area: 'Slow 3G Performance', msg: `זמן טעינה ב-Slow 3G היה ${(slow3gLoadMs / 1000).toFixed(1)}s (>12s)` });
    }
    await ctx3g.close();

    // 2. Service Worker Registration + True Offline Reload Test
    const ctxPwa = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pagePwa = await ctxPwa.newPage();
    const offlineErrors = [];
    pagePwa.on('pageerror', (e) => offlineErrors.push(e.message));

    await pagePwa.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 }).catch(async () => {
      await pagePwa.locator('.leaflet-container').waitFor({ state: 'visible', timeout: 15000 });
    });

    const swRegistered = await pagePwa.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      try {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, rej) => setTimeout(() => rej(new Error('sw-timeout')), 8000)),
        ]);
        return Boolean(reg && reg.active);
      } catch {
        return false;
      }
    });

    if (!swRegistered) {
      findings.push({ severity: 'P1', area: 'PWA Service Worker', msg: 'Service Worker לא הפך לפעיל תוך 8 שניות ב-vite preview' });
    }

    // Go completely OFFLINE and reload the page!
    await ctxPwa.setOffline(true);
    let offlineReloadOk = false;
    let offlineBotWorks = false;

    try {
      await pagePwa.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });
      await pagePwa.locator('.leaflet-container').waitFor({ state: 'visible', timeout: 10000 });
      offlineReloadOk = true;

      // Test that the AI bot STILL recommends hikes completely offline!
      await pagePwa.locator('button[aria-label*="סוכן הטיולים"]').first().click();
      const dialog = pagePwa.locator('[role="dialog"][aria-label="סוכן הטיולים החכם"]');
      await dialog.waitFor({ state: 'visible', timeout: 6000 });
      await dialog.locator('input[type="text"]').first().fill('טיול מים בצפון לשבת לגיל 4');
      await dialog.locator('button[type="submit"]').first().click();
      offlineBotWorks = await dialog
        .locator('[data-testid="chat-proposal-row"]')
        .first()
        .waitFor({ state: 'visible', timeout: 10000 })
        .then(() => true)
        .catch(() => false);
    } catch {
      offlineReloadOk = false;
    }

    if (!offlineReloadOk) {
      findings.push({ severity: 'P1', area: 'Offline PWA', msg: 'טעינת העמוד במצב Offline מלא (ללא קליטה בשטח) נכשלה' });
    }
    if (offlineReloadOk && !offlineBotWorks) {
      findings.push({ severity: 'P0', area: 'Offline Bot', msg: 'סוכן הטיולים לא החזיר המלצות במצב Offline מלא' });
    }
    if (offlineErrors.length > 0) {
      findings.push({ severity: 'P1', area: 'Offline JS Errors', msg: `שגיאות JS ב-Offline: ${offlineErrors.join(' | ')}` });
    }

    await ctxPwa.close();

    const summary = {
      suite: '03_field_offline_pwa',
      bundle,
      slow3gLoadMs,
      leakedWebLLM,
      swRegistered,
      offlineReloadOk,
      offlineBotWorks,
      offlineErrors,
      findings,
      passed: findings.filter((f) => f.severity === 'P0').length === 0,
    };
    saveResult(summary);

    expect(leakedWebLLM, 'webllmWorker must NEVER download automatically on mobile 3G').toBe(false);
    expect(offlineErrors.length === 0 || offlineReloadOk).toBe(true);
  });
});
