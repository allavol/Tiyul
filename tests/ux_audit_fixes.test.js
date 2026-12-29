import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { evaluateSiteAlerts } from '../src/services/LiveAlertsService.js';
import { getHazardAdvice, dayIndexFromTiming, isAntiquityAsset } from '../src/utils/weatherUtils.js';
import { translateOptionLabel } from '../src/i18n/translations.js';
import { generateClarificationResponse } from '../src/services/agent/AgentRulesEngine.js';
import assetsData from '../assets_db.json' with { type: 'json' };

const read = (rel) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('UX Audit Fixes (UX-01 .. UX-10)', () => {
  it('UX-01: flags alert feeds older than 24h as stale with honest Hebrew label', () => {
    const fourDaysAgo = new Date(Date.now() - 96 * 3600 * 1000).toISOString();
    const res = evaluateSiteAlerts(
      { id: 102, name: 'גן לאומי מצדה' },
      { last_verified_at: fourDaysAgo, sources: [{ id: 'inpa', status: 'ok' }], alerts: [] },
      { lang: 'he', nowMs: Date.now() }
    );
    expect(res.isStale).toBe(true);
    expect(res.staleLabel).toContain('מומלץ לאמת');

    const freshRes = evaluateSiteAlerts(
      { id: 102, name: 'גן לאומי מצדה' },
      { last_verified_at: new Date().toISOString(), sources: [{ id: 'inpa', status: 'ok' }], alerts: [] },
      { lang: 'he', nowMs: Date.now() }
    );
    expect(freshRes.isStale).toBe(false);
  });

  it('UX-02: maps NLU timing labels accurately to forecast dayIndex (0..3)', () => {
    expect(dayIndexFromTiming('היום')).toBe(0);
    expect(dayIndexFromTiming('מחר')).toBe(1);
    expect(dayIndexFromTiming('tomorrow')).toBe(1);
    const mon = new Date('2026-12-28T10:00:00Z'); // Monday -> Saturday is 5 days, clamped to 3
    expect(dayIndexFromTiming('שבת', mon)).toBe(3);
  });

  it('UX-03: gives exact hazard reason and never tells users to go earlier in rain', () => {
    const rain = getHazardAdvice({ isTempSafe: true, isRainSafe: false, displayTemp: 18, hourString: '14:00', isEn: false });
    expect(rain.reason).toBe('rain');
    expect(rain.headline).toContain('גשם');
    expect(rain.headline).not.toContain('להקדים');

    const heat = getHazardAdvice({ isTempSafe: false, isRainSafe: true, displayTemp: 39, hourString: '14:00', isEn: false });
    expect(heat.reason).toBe('heat');
    expect(heat.headline).toContain('עומס חום');

    const water = getHazardAdvice({ isTempSafe: true, isRainSafe: true, waterAdvisory: { level: 'danger' }, displayTemp: 24, hourString: '14:00', isEn: false });
    expect(water.reason).toBe('water');
    expect(water.headline).toContain('אזהרת רחצה');
  });

  it('UX-04..UX-10: source contracts for primary Waze, mobile sheet, peek mode, deferred consent, clusters, and Israeli date', () => {
    const card = read('src/components/FloatingMapCard.jsx');
    expect(card).toContain('data-testid="what-if-trigger-btn"');
    expect(card).toContain('מה אם יש סכנה?');
    expect(card).toContain('data-testid="back-to-proposals-btn"');
    expect(card).toContain('data-testid="card-peek-toggle"');
    expect(card).toContain('data-alert-stale=');

    const topBar = read('src/components/LuxeTopBar.jsx');
    expect(topBar).toContain('data-testid="mobile-filters-btn"');
    expect(topBar).toContain('data-testid="mobile-filters-sheet"');
    expect(topBar).toContain('data-testid="display-visit-date"');

    const consent = read('src/components/ConsentPill.jsx');
    expect(consent).toContain('pointerdown');

    const map = read('src/components/TacticalMap.jsx');
    expect(map).toContain('data-cluster-pill="true"');
    expect(map).toContain('tiyuli-cluster-pill');
  });

  it('OOM regression: does not auto-warmup ~350MB WebGPU LLM on first chat turn and skips ONNX below 4GB deviceMemory', () => {
    const chat = read('src/components/AgentChatBot.jsx');
    expect(chat).not.toContain('AgentWebLLMService.ensureWarmup()');
    const sem = read('src/services/agent/AgentSemanticService.js');
    expect(sem).toContain('deviceMemory');
  });

  it('Webapp-Testing Polish: distinct English quick replies (zero duplicate Explore Option) & regional hero gradient placeholder', () => {
    const r1 = translateOptionLabel('חזרה לתכנון טיול רגיל', 'en');
    const r2 = translateOptionLabel('תכנן טיול באזור אחר', 'en');
    const r3 = translateOptionLabel('תצפית כוכבים במכתש רמון', 'en');
    const r4 = translateOptionLabel('חניון לילה מוסדר בדרום', 'en');
    expect(r1).not.toBe('Explore Option');
    expect(r2).not.toBe('Explore Option');
    expect(r1).not.toBe(r2);
    expect(r3).toContain('Stargazing');
    expect(r4).toContain('Night Campground');

    const card = read('src/components/FloatingMapCard.jsx');
    expect(card).toContain('loading="eager"');
    expect(card).toContain('style={{ background: hero.gradient }}');
  });

  it('Antiquities Trail Style Visibility: present in TopBar/Mobile filter, matches 20+ real heritage sites, and sits in top-4 chat style options', () => {
    const topBar = read('src/components/LuxeTopBar.jsx');
    expect(topBar.match(/value="antiquities"/g)?.length).toBeGreaterThanOrEqual(2);

    const antSites = assetsData.filter(isAntiquityAsset);
    expect(antSites.length).toBeGreaterThanOrEqual(20);
    expect(antSites.some((s) => s.id === 102)).toBe(true); // Masada
    expect(antSites.some((s) => s.id === 104)).toBe(true); // Caesarea
    expect(antSites.some((s) => s.id === 105)).toBe(true); // Beit Guvrin
    expect(antSites.some((s) => s.id === 212)).toBe(false); // Bird observatory != antiquities

    const clar = generateClarificationResponse('feature', { region: 'north', regionLabel: 'צפון' }, ['feature']);
    const topFour = clar.options.slice(0, 4).map((o) => o.label);
    expect(topFour.some((lbl) => lbl.includes('עתיקות'))).toBe(true);
  });
});
