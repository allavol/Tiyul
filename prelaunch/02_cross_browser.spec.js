import fs from 'fs';
import path from 'path';
import { test, expect, webkit, firefox } from '@playwright/test';

const BASE_URL = process.env.PRELAUNCH_BASE_URL || 'http://localhost:4173';
const OUT_JSON = path.resolve(process.cwd(), 'logs/prelaunch_02_browsers.json');

function saveResult(payload) {
  const dir = path.dirname(OUT_JSON);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2), 'utf8');
}

async function auditEngine(engine, engineName, mode) {
  const isMobile = mode === 'mobile';
  const viewport = isMobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const browser = await engine.launch();
  const context = await browser.newContext({
    viewport,
    isMobile: isMobile && engineName === 'webkit',
    hasTouch: isMobile,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(20000);

  const pageErrors = [];
  const findings = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.route(/open-meteo\.com|tomorrow\.io|nominatim\.openstreetmap\.org/i, (r) => r.abort());

  console.log(`  ▶ [${engineName}/${mode}] loading ${BASE_URL}...`);
  const t0 = Date.now();
  let loadMs = 0;
  let overflowPx = 0;
  let inputFontSizePx = null;
  let cardWithinViewport = true;

  try {
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.locator('.leaflet-container').waitFor({ state: 'visible', timeout: 15000 });
    loadMs = Date.now() - t0;

    // Check horizontal overflow
    overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflowPx > 2) {
      findings.push({ severity: 'P1', area: `${engineName}/${mode}`, msg: `גלילה אופקית לא רצויה (${overflowPx}px)` });
    }

    if (isMobile) {
      // 1. Mobile Filters Bottom-Sheet
      const filterBtn = page.locator('[data-testid="mobile-filters-btn"]');
      const filterVisible = await filterBtn.waitFor({ state: 'visible', timeout: 6000 }).then(() => true).catch(() => false);
      if (!filterVisible) {
        findings.push({ severity: 'P0', area: `${engineName}/mobile`, msg: 'כפתור מסננים (Bottom-Sheet) לא נראה במובייל' });
      } else {
        await filterBtn.click();
        const sheetVisible = await page.locator('[data-testid="mobile-filters-sheet"]').waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false);
        if (!sheetVisible) findings.push({ severity: 'P0', area: `${engineName}/mobile`, msg: 'חלונית מסננים Bottom-Sheet לא נפתחה' });
        else await page.locator('[data-testid="mobile-filters-apply-btn"]').click();
      }

      // 2. Open Mobile Chat Drawer -> measure input font-size -> send query -> open proposal card
      const fab = page.locator('button[aria-label*="סוכן הטיולים"]').first();
      await fab.click();
      const dialog = page.locator('[role="dialog"][aria-label="סוכן הטיולים החכם"]');
      await dialog.waitFor({ state: 'visible', timeout: 8000 });

      const input = dialog.locator('input[type="text"]').first();
      inputFontSizePx = await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      if (engineName === 'webkit' && inputFontSizePx < 16) {
        findings.push({
          severity: 'P1',
          area: 'iOS Safari Auto-Zoom',
          msg: `גודל פונט תיבת הצ׳אט במובייל הוא ${inputFontSizePx}px (<16px) — גורם ל-iPhone Safari לבצע זום אוטומטי מרגיז בעת הקלדה`,
        });
      }

      await input.fill('טיול מים בצפון לשבת לגיל 4');
      await dialog.locator('button[type="submit"]').first().click();
      const propRow = dialog.locator('[data-testid="chat-proposal-row"]').first();
      const gotProposals = await propRow.waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false);
      if (!gotProposals) {
        findings.push({ severity: 'P0', area: `${engineName}/mobile`, msg: 'הצ׳אט לא החזיר הצעות במובייל' });
      } else {
        await propRow.click();
        const card = page.locator('[data-testid="floating-map-card"]');
        const cardVisible = await card.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
        if (!cardVisible) {
          findings.push({ severity: 'P0', area: `${engineName}/mobile`, msg: 'לחיצה על הצעה לא פתחה כרטיס אתר במובייל' });
        } else {
          const box = await card.boundingBox();
          if (box && (box.y < 0 || box.y + box.height > viewport.height + 12)) {
            cardWithinViewport = false;
            findings.push({
              severity: 'P1',
              area: `${engineName}/mobile`,
              msg: `כרטיס האתר במובייל חורג מגובה המסך (top=${Math.round(box.y)}px, bottom=${Math.round(box.y + box.height)}px vs ${viewport.height}px)`,
            });
          }
          const peekBtn = page.locator('[data-testid="card-peek-toggle"]');
          if (await peekBtn.isVisible().catch(() => false)) {
            await peekBtn.click();
          }
        }
      }
    } else {
      // Desktop: chat -> open card -> check height <= 605 -> weather tab
      const chatScope = page.locator('[role="complementary"][aria-label="סוכן הטיולים החכם"]');
      await chatScope.waitFor({ state: 'visible', timeout: 8000 });
      const input = chatScope.locator('input[type="text"]').first();
      await input.fill('טיול מים בצפון לשבת לגיל 4');
      await chatScope.locator('button[type="submit"]').first().click();
      const propRow = chatScope.locator('[data-testid="chat-proposal-row"]').first();
      const gotProposals = await propRow.waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false);
      if (!gotProposals) {
        findings.push({ severity: 'P0', area: `${engineName}/desktop`, msg: 'הצ׳אט לא החזיר הצעות בדסקטופ' });
      } else {
        await propRow.click();
        const card = page.locator('[data-testid="floating-map-card"]');
        const cardVisible = await card.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
        if (!cardVisible) {
          findings.push({ severity: 'P0', area: `${engineName}/desktop`, msg: 'לחיצה על הצעה לא פתחה כרטיס אתר בדסקטופ' });
        } else {
          const box = await card.boundingBox();
          if (box && box.height > 605) {
            findings.push({ severity: 'P2', area: `${engineName}/desktop`, msg: `גובה כרטיס בדסקטופ ${Math.round(box.height)}px (>605px)` });
          }
          await card.locator('[data-testid="tab-weather"]').click();
          const sliderOk = await card.locator('input[type="range"]').first().waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false);
          if (!sliderOk) {
            findings.push({ severity: 'P1', area: `${engineName}/desktop`, msg: 'סליידר השעות בטאב התחזית לא הופיע' });
          }
        }
      }
    }
  } catch (err) {
    findings.push({ severity: 'P0', area: `${engineName}/${mode}`, msg: `שגיאת ריצה ב-${engineName}: ${err?.message?.split('\n')[0] || String(err)}` });
  }

  console.log(`  ✓ [${engineName}/${mode}] done (${loadMs}ms, findings=${findings.length})`);

  if (pageErrors.length > 0) {
    findings.push({ severity: 'P0', area: `${engineName}/${mode}`, msg: `שגיאות JS: ${pageErrors.join(' | ')}` });
  }

  await context.close();
  await browser.close();

  return {
    engine: engineName,
    mode,
    viewport: `${viewport.width}x${viewport.height}`,
    loadMs,
    overflowPx,
    inputFontSizePx,
    cardWithinViewport,
    pageErrors,
    findings,
    passed: findings.filter((f) => f.severity === 'P0').length === 0,
  };
}

test.describe('Pre-Launch 02: Triple Cross-Browser Audit (WebKit Mobile + WebKit Desktop + Firefox Desktop)', () => {
  test('audits WebKit Mobile 390x844, WebKit Desktop 1280x800, and Firefox Desktop 1280x800 sequentially', async () => {
    test.setTimeout(150000);

    const results = [];
    results.push(await auditEngine(webkit, 'webkit', 'mobile'));
    results.push(await auditEngine(webkit, 'webkit', 'desktop'));
    results.push(await auditEngine(firefox, 'firefox', 'desktop'));

    const allFindings = results.flatMap((r) => r.findings);
    saveResult({
      suite: '02_cross_browser',
      baseUrl: BASE_URL,
      results,
      findings: allFindings,
      passed: allFindings.filter((f) => f.severity === 'P0').length === 0,
    });

    const p0 = allFindings.filter((f) => f.severity === 'P0');
    expect(p0, `Cross-browser P0 errors: ${JSON.stringify(p0)}`).toEqual([]);
  });
});
