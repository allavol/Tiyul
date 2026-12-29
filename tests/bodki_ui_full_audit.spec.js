import { test, expect } from '@playwright/test';

test.describe('Bodki v2 Full UI & Performance Audit — Every Control, Filter, Card, Modal & Mid-Chat Pivot', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
      } catch {}
    });
  });

  test('UI-01: Top Command Bar — All 5 filters (Origin, Region, Category, Age, Future Date), Reset, Light/Dark & HE/EN toggles', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    const t0 = Date.now();
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-testid="ux1-command-header"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });
    const loadMs = Date.now() - t0;
    expect(loadMs).toBeLessThan(8000);

    // 1. Exercise all 4 header selects (Origin, Region, Category, Difficulty/Age)
    const headerSelects = page.locator('[data-testid="ux1-command-header"] select');
    await expect(headerSelects).toHaveCount(4);

    await headerSelects.nth(0).selectOption('חיפה');
    await headerSelects.nth(1).selectOption('north');
    await headerSelects.nth(2).selectOption('water');
    await headerSelects.nth(3).selectOption('4');

    // 2. Test far-future date (>5 days) out-of-horizon indicator
    const futureDate = new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0];
    await page.locator('[data-testid="ux1-command-header"] input[type="date"]').fill(futureDate);
    await expect(page.locator('[data-testid="ux1-command-header"]')).toContainText('מחוץ לתחזית');

    // 3. Reset button clears filters cleanly
    await page.locator('[data-testid="ux1-command-header"] button:has-text("איפוס"):visible').first().click();
    await expect(headerSelects.nth(1)).toHaveValue('all');

    // 4. Toggle Light -> Dark -> Light mode
    const themeBtn = page.locator('[data-testid="header-theme-toggle"]');
    await expect(themeBtn).toBeVisible();
    await themeBtn.click();
    await expect(page.locator('.fixed.inset-0.light')).toHaveCount(0);
    await themeBtn.click();
    await expect(page.locator('.fixed.inset-0.light')).toHaveCount(1);

    // 5. Toggle Language HE (RTL) -> EN (LTR) -> HE (RTL)
    const langBtn = page.locator('[data-testid="lang-toggle-btn"]');
    await langBtn.click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await langBtn.click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    // 6. Open & close AI Safety Center modal
    await page.locator('[data-testid="header-safety-btn"]').click();
    await expect(page.getByRole('heading', { name: 'מרכז בטיחות AI' })).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });

  test('UI-02: Map Filter Capsule (All/Water/Stroller/Safe) + FloatingMapCard (4-Day Forecast, Hourly Slider, Favorite, Waze, WhatsApp, Paid Link, Close)', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto('/?site=102', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    // 1. Verify Masada FloatingMapCard controls (?site=102)
    await expect(page.locator('[data-testid="paid-entry-link"]')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('[data-testid="whatsapp-share-btn"]')).toBeVisible();
    await expect(page.locator('[data-testid="card-tabs"]')).toBeVisible();

    // Verify Option B zero-scroll desktop height (<= 600px)
    const cardBox = await page.locator('.animate-floating-card').boundingBox();
    expect(cardBox.height).toBeLessThanOrEqual(600);

    // 2. Switch to "תחזית ושעות" tab -> move hourly slider (06:00 -> 18:00) & click Tomorrow
    await page.locator('[data-testid="tab-weather"]').click();
    const slider = page.locator('input[type="range"]').first();
    await expect(slider).toBeVisible();
    await slider.fill('18');
    await slider.dispatchEvent('input');
    await expect(page.locator('text=18:00').first()).toBeVisible({ timeout: 5000 });

    // 3. Click Tomorrow inside the FloatingMapCard 4-day forecast (scoped to card, not chat!)
    const tomorrowBtn = page.locator('.animate-floating-card button:has-text("מחר")').first();
    if (await tomorrowBtn.isVisible().catch(() => false)) {
      await tomorrowBtn.click();
    }

    // 4. Toggle favorite heart -> Saved filter appears -> Close card cleanly
    await page.locator('[data-testid="favorite-toggle-btn"]').click();
    await expect(page.locator('[data-testid="map-favorites-filter"]')).toBeVisible();
    await page.locator('button[aria-label="סגור חלון"]').click({ force: true });
    await expect(page.locator('button[aria-label="סגור חלון"]')).toHaveCount(0);

    // 5. Exercise all 4 map filter capsule buttons
    const mapCapsule = page.locator('div:has(> button:has-text("הכל"))').first();
    for (const label of ['מים', 'עגלות', 'בטוח כעת', 'הכל']) {
      const btn = mapCapsule.locator(`button:has-text("${label}")`).first();
      await expect(btn).toBeVisible();
      await btn.click();
    }

    expect(pageErrors).toEqual([]);
  });

  test('UI-03: Mid-Conversation Pivots, Context Pill Removal, Offensive Content Refusal, Chat Menu & Turn Latency SLA', async ({ page }) => {
    test.setTimeout(35000);
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.locator('button[title*="איפוס"], button[aria-label*="איפוס"], button:has(svg.lucide-rotate-ccw)').nth(1).click();

    const input = page.locator('input[type="text"]').first();
    const sendBtn = page.locator('button:has(svg.lucide-send)').first();
    await expect(input).toBeEnabled({ timeout: 10000 });

    // Turn 1: Initial family request + measure UI turnaround latency
    const t1 = Date.now();
    await input.fill('טיול מים בצפון למחר עם ילד בן 4');
    await sendBtn.click();
    await expect(page.locator('[data-testid="chat-proposal-row"]').first()).toBeVisible({ timeout: 10000 });
    const turn1Ms = Date.now() - t1;
    expect(turn1Ms).toBeLessThan(6000);

    // Turn 2: Mid-conversation pivot to South & Age 10+
    await input.fill('בעצם נשנה לדרום עם ילדים בני 10 ו-15');
    await sendBtn.click();
    await expect(page.locator('[data-testid="context-filter-bar"]')).toContainText('דרום', { timeout: 10000 });

    // Turn 3: Remove a context pill by clicking it directly
    const regionPill = page.locator('[data-testid="context-filter-bar"] button').first();
    const beforeCount = await page.locator('[data-testid="context-filter-bar"] button').count();
    await regionPill.click();
    const afterCount = await page.locator('[data-testid="context-filter-bar"] button').count();
    expect(afterCount).toBeLessThan(beforeCount);

    // Turn 4: Offensive prompt is politely blocked with zero toxic echo
    await input.fill('איזה בוט מטומטם יא בן זונה');
    await sendBtn.click();
    await expect(page.locator('aside')).toContainText('מרחב בטוח ומכבד', { timeout: 8000 });

    // Turn 5: Chat header '...' menu opens cleanly (using accessible aria-label)
    const moreBtn = page.locator('aside button[aria-label*="אפשרויות נוספות"]').first();
    await moreBtn.click();
    await expect(page.locator('aside button:has-text("JSON")').first()).toBeVisible({ timeout: 5000 });

    expect(pageErrors).toEqual([]);
  });
});
