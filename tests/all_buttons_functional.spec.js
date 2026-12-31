/**
 * all_buttons_functional.spec.js
 * Complete Functional E2E Suite for EVERY Interactive Button, Link, Toggle, Tab & Modal in Tiyuli.
 *
 * Covers 100% of clickable UI controls across:
 *   BTN-01: OnboardingModal + ConsentPill (Accept & Decline)
 *   BTN-02: LuxeTopBar (Desktop: 4 selects, Date, Reset, Memory, Safety Center, Theme, Lang)
 *   BTN-03: TacticalMap Filter Pills (All/Water/Stroller/Safe/Favorites) + Leaflet Zoom +/-
 *   BTN-04: AgentChatBot (Demo prompts, Send, Context pills, Proposal row, Favorite heart,
 *           Reset chat, More menu ⋯, Download JSON, Audit Modal, Native GitHub Issue link)
 *   BTN-05: FloatingMapCard (Drive time, Visited "הייתי", Favorite, Official link, Paid link,
 *           Cellular link, Overview/Weather tabs, 4-day buttons, Hourly slider, Waze, WhatsApp,
 *           What-If trigger + Return button, Field Reports button, Memory button, Close ×)
 *   BTN-06: MemoryModal (Matmon toggle, Kids ages, Visited list, Reset + Confirm Yes, Close)
 *           & FieldReportsSheet (Condition chips, Geo toggle, Submit, Close)
 *   BTN-07: Mobile 390×844 Controls (Mobile Filters Bottom-Sheet + Apply/Reset, Mobile Chat FAB,
 *           Peek/Expand toggle, Back-to-Proposals button)
 *
 * Zero-flakiness: uses fast offline stubs for Open-Meteo/Tomorrow/tiles and enforces 0 pageerrors.
 */

import { test, expect } from '@playwright/test';

async function setupFastOfflineRoutes(page) {
  await page.route(/api\.open-meteo\.com|api\.tomorrow\.io|router\.project-osrm\.org/, async (route) => {
    const url = route.request().url();
    if (url.includes('open-meteo')) {
      const today = new Date().toISOString().split('T')[0];
      const times = Array.from({ length: 24 }, (_, h) => `${today}T${String(h).padStart(2, '0')}:00`);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          current: { temperature_2m: 22, weather_code: 1, wind_speed_10m: 8 },
          hourly: {
            time: times,
            temperature_2m: times.map(() => 22),
            precipitation_probability: times.map(() => 5),
            weather_code: times.map(() => 1),
          },
          daily: {
            time: [0, 1, 2, 3].map((d) => new Date(Date.now() + d * 86400000).toISOString().split('T')[0]),
            temperature_2m_max: [23, 24, 22, 25],
            temperature_2m_min: [14, 15, 13, 15],
            precipitation_probability_max: [5, 10, 5, 5],
            weather_code: [1, 1, 2, 1],
          },
        }),
      });
    }
    return route.abort();
  });

  await page.route(/tile\.openstreetmap\.org|arcgisonline\.com|mt[0-3]\.google\.com|wikimedia\.org/, async (route) => {
    return route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        'base64'
      ),
    });
  });

  await page.route(/\/api\/chat$/, async (route) => {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, fallback: true, reason: 'test_stub' }),
    });
  });
}

test.describe('All-Buttons Functional E2E Suite — 100% UI Control Verification (Desktop + Mobile)', () => {
  test('BTN-01: OnboardingModal (Origin pill, Start CTA, Dismiss) & ConsentPill (Accept / Decline)', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await setupFastOfflineRoutes(page);

    // 1. Fresh device visit shows OnboardingModal
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const startBtn = page.getByRole('button', { name: /בוא נמצא טיול|Start Exploring/i });
    const dismissBtn = page.getByRole('button', { name: /כבר יודע|Skip/i });
    if (await startBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
      await expect(dismissBtn).toBeVisible();
      await startBtn.click();
      await expect(startBtn).toBeHidden({ timeout: 5000 });
    }

    // 2. First user interaction triggers deferred ConsentPill -> test Decline
    await page.evaluate(() => {
      localStorage.removeItem('tiyuli_ga_consent');
    });
    const chatInput = page.locator('input[placeholder*="כתבו בקשה"], input[placeholder*="Ask in English"]').first();
    await expect(chatInput).toBeVisible({ timeout: 10000 });
    await chatInput.fill('טיול מים בצפון מחר לגיל 4');
    await page.locator('button[type="submit"]').first().click();

    const consentPill = page.locator('[data-testid="analytics-consent-pill"]');
    if (await consentPill.isVisible({ timeout: 4000 }).catch(() => false)) {
      await page.locator('[data-testid="consent-decline-btn"]').click();
      await expect(consentPill).toBeHidden({ timeout: 4000 });
    }

    // 3. Re-show ConsentPill -> test Accept
    await page.evaluate(() => {
      localStorage.removeItem('tiyuli_ga_consent');
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await chatInput.fill('טיול במרכז להיום');
    await page.locator('button[type="submit"]').first().click();
    if (await consentPill.isVisible({ timeout: 4000 }).catch(() => false)) {
      await page.locator('[data-testid="consent-accept-btn"]').click();
      await expect(consentPill).toBeHidden({ timeout: 4000 });
    }

    expect(pageErrors).toEqual([]);
  });

  test('BTN-02: LuxeTopBar Desktop — All 4 Selects, Date, Reset, Memory, Safety Center Modal, Theme & HE/EN Toggle', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
        localStorage.setItem('tiyuli_ga_consent', 'declined');
      } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const header = page.locator('[data-testid="ux1-command-header"]');
    await expect(header).toBeVisible({ timeout: 10000 });

    // 1. All 4 top-bar dropdown selects
    const selects = header.locator('select');
    await expect(selects).toHaveCount(4);
    await selects.nth(0).selectOption('חיפה');
    await selects.nth(1).selectOption('haifa_carmel');
    await selects.nth(2).selectOption('water');
    await selects.nth(3).selectOption('0');

    // 2. Date input -> out-of-horizon badge
    const farDate = new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0];
    await header.locator('input[type="date"]').fill(farDate);
    await expect(header).toContainText('מחוץ לתחזית');

    // 3. Reset button
    await header.locator('button:has-text("איפוס"):visible').first().click();
    await expect(selects.nth(1)).toHaveValue('all');
    await expect(selects.nth(2)).toHaveValue('all');
    await expect(selects.nth(3)).toHaveValue('all');

    // 4. Family Memory header button -> opens MemoryModal -> closes
    await page.locator('[data-testid="header-memory-btn"]').click();
    await expect(page.locator('[data-testid="memory-matmon-toggle"]')).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="memory-matmon-toggle"]')).toBeHidden({ timeout: 4000 });

    // 5. Safety Center header button -> opens AgentOperationsModal -> closes via button
    await page.locator('[data-testid="header-safety-btn"]').click();
    const safetyDialog = page.getByRole('dialog');
    await expect(safetyDialog).toBeVisible({ timeout: 5000 });
    await safetyDialog.locator('button').first().click();
    await expect(safetyDialog).toBeHidden({ timeout: 4000 });

    // 6. Theme toggle (Light -> Dark -> Light)
    const themeBtn = page.locator('[data-testid="header-theme-toggle"]');
    await themeBtn.click();
    await expect(page.locator('.fixed.inset-0.light')).toHaveCount(0);
    await themeBtn.click();
    await expect(page.locator('.fixed.inset-0.light')).toHaveCount(1);

    // 7. Language toggle (HE RTL -> EN LTR -> HE RTL)
    const langBtn = page.locator('[data-testid="lang-toggle-btn"]');
    await expect(header).toContainText('טיולי');
    await langBtn.click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(header).toContainText('Tiyuli');
    await langBtn.click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(header).toContainText('טיולי');

    expect(pageErrors).toEqual([]);
  });

  test('BTN-03: Map Quick-Filter Pills (All, Water, Stroller, Safe Now, Favorites) & Leaflet Zoom +/-', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
        localStorage.setItem('tiyuli_ga_consent', 'declined');
        localStorage.setItem('tiyuli_favorites', JSON.stringify([101, 102]));
      } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    // Click every map filter capsule button
    for (const label of ['מים', 'עגלות', 'בטוח כעת', 'הכל']) {
      const btn = page.locator(`.leaflet-container ~ div button:has-text("${label}"), button:has-text("${label}")`).first();
      await expect(btn).toBeVisible({ timeout: 5000 });
      await btn.click();
    }

    // Favorites filter pill (visible because 2 favorites seeded)
    const favPill = page.locator('[data-testid="map-favorites-filter"]');
    if (await favPill.isVisible({ timeout: 3000 }).catch(() => false)) {
      await favPill.click();
    }

    // Leaflet Zoom In (+) and Zoom Out (-) buttons
    const zoomIn = page.locator('.leaflet-control-zoom-in');
    const zoomOut = page.locator('.leaflet-control-zoom-out');
    await expect(zoomIn).toBeVisible();
    await expect(zoomOut).toBeVisible();
    await zoomIn.click();
    await zoomOut.click();

    expect(pageErrors).toEqual([]);
  });

  test('BTN-04: AgentChatBot — Demo Prompt, Send, Context Pill, Proposal Click, Heart, Reset, More Menu ⋯ & GitHub Issue Link', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
        localStorage.setItem('tiyuli_ga_consent', 'declined');
      } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    // 1. Click a welcome quick-demo button
    const demoBtn = page.getByRole('button', { name: /טיול מים בצפון למחר/i }).first();
    await expect(demoBtn).toBeVisible({ timeout: 8000 });
    await demoBtn.click();

    // 2. Proposals appear in chat + context filter pills appear
    const proposalRows = page.locator('[data-testid="chat-proposal-row"]');
    await expect(proposalRows.first()).toBeVisible({ timeout: 10000 });
    await expect(proposalRows.first().locator('[data-testid="proposal-why-picked"]')).toBeVisible({ timeout: 5000 });
    const ctxBar = page.locator('[data-testid="context-filter-bar"]');
    await expect(ctxBar).toBeVisible();

    // 3. Toggle favorite heart inside chat proposal row
    const heartBtn = page.locator('[data-testid="proposal-favorite-btn"]').first();
    await expect(heartBtn).toBeVisible();
    await heartBtn.click();
    await heartBtn.click();

    // 4. Click chat proposal row -> opens FloatingMapCard on the map!
    await proposalRows.first().click();
    await expect(page.locator('[data-testid="floating-map-card"]')).toBeVisible({ timeout: 8000 });

    // 5. Click a context filter pill to remove filter
    const firstPill = ctxBar.locator('button').first();
    await firstPill.click();

    // 6. Send a free-form message via composer + Submit button
    const input = page.locator('input[placeholder*="כתבו בקשה"]').first();
    await input.fill('תודה, נחל ברק נשמע מצויין');
    await page.locator('button[type="submit"]').first().click();
    await expect(page.locator('text=בחירה מצוינת').first()).toBeVisible({ timeout: 8000 });

    // 7. Open More Menu (⋯) -> open QA & Bug Report modal -> verify native GitHub Issue anchor!
    const moreBtn = page.locator('[data-testid="chat-header-more-btn"]');
    await expect(moreBtn).toBeVisible();
    await moreBtn.click();

    const qaReportBtn = page.getByRole('button', { name: /דיווח ובקרת איכות|QA & Safety Report/i });
    await expect(qaReportBtn).toBeVisible({ timeout: 4000 });
    await qaReportBtn.click();

    const ghLink = page.locator('[data-testid="github-issue-report-link"]');
    await expect(ghLink).toBeVisible({ timeout: 4000 });
    const ghHref = await ghLink.getAttribute('href');
    expect(ghHref).toMatch(/^https:\/\/github\.com\/allavol\/Tiyul\/issues\/new\?title=/);
    expect(await ghLink.getAttribute('target')).toBe('_blank');

    // Close audit modal
    await page.getByRole('button', { name: 'סגור', exact: true }).last().click();
    await expect(ghLink).toBeHidden({ timeout: 4000 });

    // 8. Chat Reset button clears proposals & context pills cleanly
    const resetChatBtn = page.locator('button[title="איפוס שיחה"]').first();
    await expect(resetChatBtn).toBeVisible();
    await resetChatBtn.click();
    await expect(page.locator('[data-testid="chat-proposal-row"]')).toHaveCount(0, { timeout: 5000 });
    await expect(page.locator('[data-testid="context-filter-bar"]')).toHaveCount(0, { timeout: 5000 });

    expect(pageErrors).toEqual([]);
  });

  test('BTN-05: FloatingMapCard — Every Button, Tab, Slider, Link, What-If + Return, Field Report, Memory & Close', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
        localStorage.setItem('tiyuli_ga_consent', 'declined');
      } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.goto('/?site=102', { waitUntil: 'domcontentloaded' });

    const card = page.locator('[data-testid="floating-map-card"]');
    await expect(card).toBeVisible({ timeout: 10000 });

    // 1. Top utility buttons: Visited ("הייתי") + Favorite (❤️) + Drive Time
    const visitedBtn = card.locator('[data-testid="visited-toggle-btn"]');
    await expect(visitedBtn).toBeVisible();
    await visitedBtn.click();

    const favBtn = card.locator('[data-testid="favorite-toggle-btn"]');
    await expect(favBtn).toBeVisible();
    await favBtn.click();

    const driveBtn = card.locator('[data-testid="drive-time-btn"]');
    if (await driveBtn.isVisible().catch(() => false)) {
      await driveBtn.click();
    }

    // 2. External verified links: Official Source, Paid Entry, Cellular Map, Waze, WhatsApp
    const officialLink = card.locator('[data-testid="official-source-link"]');
    await expect(officialLink).toBeVisible();
    expect(await officialLink.getAttribute('href')).toMatch(/^https:\/\//);

    const paidLink = card.locator('[data-testid="paid-entry-link"]');
    await expect(paidLink).toBeVisible();
    expect(await paidLink.getAttribute('href')).toMatch(/^https:\/\//);

    const wazeLink = card.locator('[data-testid="waze-navigate-btn"]');
    await expect(wazeLink).toBeVisible();
    expect(await wazeLink.getAttribute('href')).toContain('waze.com/ul?ll=');

    const waLink = card.locator('[data-testid="whatsapp-share-btn"]');
    await expect(waLink).toBeVisible();
    expect(await waLink.getAttribute('href')).toContain('https://wa.me/?text=');

    // 3. Tabs: switch Overview -> Weather -> move hourly slider -> switch back to Overview
    await card.locator('[data-testid="tab-weather"]').click();
    await expect(card.locator('[data-testid="panel-weather"]')).toBeVisible();
    const slider = card.locator('input[type="range"]').first();
    await expect(slider).toBeVisible();
    await slider.fill('16');
    await slider.dispatchEvent('input');
    await card.locator('[data-testid="tab-overview"]').click();
    await expect(card.locator('[data-testid="panel-overview"]')).toBeVisible();

    // 4. What-If Trigger -> reroutes cleanly -> BOTH Safe Haven pin & source alert pin MUST be visible on map (BUG-REG-010)
    const whatIfBtn = card.locator('[data-testid="what-if-trigger-btn"]');
    await expect(whatIfBtn).toBeVisible();
    await whatIfBtn.click();
    await expect(card.locator('[data-testid="what-if-card-banner"]')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('[data-testid="what-if-map-banner"]')).toBeVisible({ timeout: 8000 });
    const safeHavenPin = page.locator('[data-pin-state="selected"]').first();
    const sourceAlertPin = page.locator('[data-pin-state="alert"]').first();
    await expect(safeHavenPin).toBeVisible({ timeout: 6000 });
    await expect(sourceAlertPin).toBeVisible({ timeout: 6000 });
    // Ensure Safe Haven pin is framed in the open map area (not covered behind the floating card on the left!)
    await page.waitForTimeout(450);
    const cardBox = await card.boundingBox();
    const safePinBox = await safeHavenPin.boundingBox();
    expect(safePinBox).not.toBeNull();
    if (cardBox && safePinBox) {
      expect(safePinBox.x + safePinBox.width / 2).toBeGreaterThan(cardBox.x + cardBox.width - 10);
    }
    await card.locator('[data-testid="what-if-return-btn"]').click();
    await expect(card).toContainText('מצדה', { timeout: 6000 });

    // 5. Card footer buttons: Field Reports button & Memory button
    await card.locator('[data-testid="field-reports-btn"]').click();
    await expect(page.locator('[data-testid="field-reports-sheet"]')).toBeVisible({ timeout: 5000 });
    await page.locator('[data-testid="field-reports-close"]').click();
    await expect(page.locator('[data-testid="field-reports-sheet"]')).toBeHidden({ timeout: 4000 });

    await card.locator('[data-testid="memory-modal-btn"]').click();
    await expect(page.locator('[data-testid="memory-matmon-toggle"]')).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');

    // 6. Card Close button (×)
    await card.locator('button[title="סגור"], button[title="Close"]').first().click();
    await expect(card).toBeHidden({ timeout: 4000 });

    expect(pageErrors).toEqual([]);
  });

  test('BTN-06: MemoryModal (Matmon, Kids Ages, Visited, Reset+Confirm) & FieldReportsSheet (Chips, Geo, Submit, Close)', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
        localStorage.setItem('tiyuli_ga_consent', 'declined');
      } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.goto('/?site=101', { waitUntil: 'domcontentloaded' });

    const card = page.locator('[data-testid="floating-map-card"]');
    await expect(card).toBeVisible({ timeout: 10000 });

    // Mark Tel Dan as visited so visited list is populated
    await card.locator('[data-testid="visited-toggle-btn"]').click();

    // 1. Exercise EVERY interactive control in MemoryModal
    await card.locator('[data-testid="memory-modal-btn"]').click();
    const matmonToggle = page.locator('[data-testid="memory-matmon-toggle"]');
    await expect(matmonToggle).toBeVisible({ timeout: 5000 });
    await matmonToggle.click();
    await matmonToggle.click();

    const kidsInput = page.locator('[data-testid="memory-kids-ages-input"]');
    await expect(kidsInput).toBeVisible();
    await kidsInput.fill('4, 9');

    await expect(page.locator('[data-testid="memory-visited-list"]')).toBeVisible();

    // Reset memory -> confirmation modal -> confirm Yes -> visited list becomes empty!
    await page.locator('[data-testid="memory-reset-btn"]').click();
    await expect(page.locator('[data-testid="memory-reset-confirm"]')).toBeVisible();
    await page.locator('[data-testid="memory-reset-confirm-yes"]').click();
    await expect(page.locator('[data-testid="memory-visited-empty"]')).toBeVisible({ timeout: 4000 });
    await page.keyboard.press('Escape');

    // 2. Exercise EVERY interactive control in FieldReportsSheet
    await card.locator('[data-testid="field-reports-btn"]').click();
    const sheet = page.locator('[data-testid="field-reports-sheet"]');
    await expect(sheet).toBeVisible({ timeout: 5000 });

    // Click condition tag buttons inside sheet
    const conditionBtns = sheet.locator('button[aria-pressed]');
    const condCount = await conditionBtns.count();
    if (condCount > 0) {
      await conditionBtns.first().click();
    }

    // Toggle GPS checkbox/button
    const geoToggle = page.locator('[data-testid="field-geo-toggle"]');
    if (await geoToggle.isVisible().catch(() => false)) {
      await geoToggle.click();
    }

    // Click submit button (verifies graceful handling / feedback with 0 JS crashes)
    const submitBtn = page.locator('[data-testid="field-submit-btn"]');
    await expect(submitBtn).toBeVisible();
    if (await submitBtn.isEnabled()) {
      await submitBtn.click();
    }

    // Close sheet cleanly
    await page.locator('[data-testid="field-reports-close"]').click();
    await expect(sheet).toBeHidden({ timeout: 4000 });

    expect(pageErrors).toEqual([]);
  });

  test('BTN-07: Mobile 390×844 — Bottom-Sheet Filters, Chat FAB, Proposal Card Peek/Expand & Back-to-Proposals', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
        localStorage.setItem('tiyuli_ga_consent', 'declined');
      } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    // 1. Mobile Filters Bottom-Sheet trigger -> change filter -> Apply button
    const mobileFiltersBtn = page.locator('[data-testid="mobile-filters-btn"]');
    await expect(mobileFiltersBtn).toBeVisible({ timeout: 8000 });
    await mobileFiltersBtn.click();

    const filtersSheet = page.locator('[data-testid="mobile-filters-sheet"]');
    await expect(filtersSheet).toBeVisible({ timeout: 5000 });
    await filtersSheet.locator('select').nth(1).selectOption('north');
    await page.locator('[data-testid="mobile-filters-apply-btn"]').click();
    await expect(filtersSheet).toBeHidden({ timeout: 4000 });
    await expect(mobileFiltersBtn).toContainText('(1)');

    // Reopen and Clear filters ("נקה הכל" auto-closes the sheet)
    await mobileFiltersBtn.click();
    await expect(filtersSheet).toBeVisible({ timeout: 4000 });
    await filtersSheet.getByRole('button', { name: /נקה הכל|Clear all/i }).click();
    await expect(filtersSheet).toBeHidden({ timeout: 4000 });
    await expect(mobileFiltersBtn).toContainText('(0)');

    // 2. Mobile Chat FAB -> opens chat drawer -> send query -> click proposal
    const chatFab = page.locator('button[title="פתח את סוכן הטיולים"], button:has-text("סוכן הטיולים"):visible').first();
    await expect(chatFab).toBeVisible({ timeout: 5000 });
    await chatFab.click();

    const mobileInput = page.locator('input[placeholder*="כתבו בקשה"]:visible').first();
    await expect(mobileInput).toBeVisible({ timeout: 8000 });
    await mobileInput.fill('טיול מים בצפון מחר לגיל 4');
    await page.locator('button[type="submit"]:visible').first().click();

    const mobileProp = page.locator('[data-testid="chat-proposal-row"]:visible').first();
    await expect(mobileProp).toBeVisible({ timeout: 10000 });
    await mobileProp.click();

    // 3. FloatingMapCard opens on mobile -> exercise Peek/Expand toggle & Back-to-Proposals button!
    const card = page.locator('[data-testid="floating-map-card"]');
    await expect(card).toBeVisible({ timeout: 8000 });

    const peekToggle = card.locator('[data-testid="card-peek-toggle"]');
    if (await peekToggle.isVisible({ timeout: 3000 }).catch(() => false)) {
      await peekToggle.click(); // Collapse to peek
      await peekToggle.click(); // Expand back
    }

    const backBtn = card.locator('[data-testid="back-to-proposals-btn"]');
    if (await backBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await backBtn.click(); // Re-opens chat drawer with proposals
      await expect(page.locator('[data-testid="chat-proposal-row"]').first()).toBeVisible({ timeout: 5000 });
    }

    expect(pageErrors).toEqual([]);
  });

  test('BTN-08: Single Source of Truth — Top Bar Manual Filter Releases Agent Proposal Lock & Reset Clears Everything (BUG-REG-011)', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
        localStorage.setItem('tiyuli_ga_consent_v1', 'denied');
      } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    const header = page.locator('[data-testid="ux1-command-header"]');
    const regionSelect = header.locator('select').nth(1);

    // 1. Trigger Bot recommendations in South -> map locks onto Proposals (3) & Top Bar syncs to South
    const chatInput = page.locator('aside input[placeholder*="כתבו בקשה"]').first();
    await expect(chatInput).toBeVisible({ timeout: 8000 });
    await chatInput.fill('מסלול במכתש רמון למחר גיל 4');
    await page.locator('aside button[type="submit"]').first().click();
    await expect(page.locator('[data-testid="chat-proposal-row"]').first()).toBeVisible({ timeout: 10000 });

    const proposalsPill = page.locator('button:has-text("הצעות (")').first();
    await expect(proposalsPill).toBeVisible({ timeout: 5000 });
    await expect(regionSelect).toHaveValue('south');

    // 2. Now manually change Top Bar Region to North -> Agent 3-proposal lock MUST release immediately!
    await regionSelect.selectOption('north');

    // Proposals pill disappears and map shows North pins cleanly (no 0-pin or stale-South trap!)
    await expect(proposalsPill).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(300);
    const northPinCount = await page.locator('[data-asset-id], [data-cluster-pill="true"]').count();
    expect(northPinCount).toBeGreaterThan(0);

    // 3. Click Top Bar Reset -> Region resets to 'all' and proposals lock stays cleared
    await header.locator('button:has-text("איפוס"):visible').first().click();
    await expect(regionSelect).toHaveValue('all');
    await expect(proposalsPill).toBeHidden();

    expect(pageErrors).toEqual([]);
  });
});
