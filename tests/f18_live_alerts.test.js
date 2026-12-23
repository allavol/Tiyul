import { describe, it, expect, beforeEach } from 'vitest';
import {
  resetLiveAlertsCache,
  formatFreshnessLabel,
  evaluateSiteAlerts,
  checkSiteLiveAlerts,
} from '../src/services/LiveAlertsService.js';

const MOCK_FEED = {
  schema_version: 1,
  last_verified_at: '2026-12-23T10:00:00Z',
  sources: [
    { id: 'open_meteo', status: 'ok' },
    { id: 'moh_water', status: 'fallback_manual' },
  ],
  alerts: [
    {
      site_id: 506,
      severity: 'warning',
      category: 'water',
      title_he: 'אזהרת רחצה זמנית',
      title_en: 'Temporary swimming advisory',
      source_url: 'https://www.gov.il/he/departments/topics/swimming_water',
    },
  ],
};

describe('F18 (#33): Live Official Alerts Service (CORS-free static feed + non-blocking fallback)', () => {
  beforeEach(() => {
    resetLiveAlertsCache();
  });

  it('formats elapsed freshness clearly in Hebrew and English', () => {
    const base = Date.parse('2026-12-23T10:00:00Z');
    expect(formatFreshnessLabel('2026-12-23T10:00:00Z', 'he', base + 30000)).toBe('אומת הרגע');
    expect(formatFreshnessLabel('2026-12-23T10:00:00Z', 'he', base + 25 * 60000)).toBe('אומת לפני 25 דק׳');
    expect(formatFreshnessLabel('2026-12-23T10:00:00Z', 'en', base + 3 * 3600000)).toBe('checked 3h ago');
  });

  it('evaluates clear, warning, and unverified states accurately without hallucinating', () => {
    const masada = { id: 102, name: 'מצדה', website: 'https://www.parks.org.il/' };
    const majrasa = { id: 506, name: 'מג׳רסה' };

    const clearRes = evaluateSiteAlerts(masada, MOCK_FEED, { lang: 'he', nowMs: Date.parse('2026-12-23T10:30:00Z') });
    expect(clearRes.status).toBe('clear');
    expect(clearRes.alerts).toEqual([]);
    expect(clearRes.freshnessLabel).toBe('אומת לפני 30 דק׳');

    const warnRes = evaluateSiteAlerts(majrasa, MOCK_FEED, { lang: 'en', nowMs: Date.parse('2026-12-23T11:00:00Z') });
    expect(warnRes.status).toBe('warning');
    expect(warnRes.alerts[0].title_en).toBe('Temporary swimming advisory');

    const offlineRes = evaluateSiteAlerts(masada, null, { lang: 'he' });
    expect(offlineRes.status).toBe('unverified');
    expect(offlineRes.officialUrl).toBe('https://www.parks.org.il/');
  });

  it('degrades gracefully when fetch fails offline', async () => {
    const res = await checkSiteLiveAlerts(
      { id: 102, name: 'מצדה' },
      { lang: 'he', fetchImpl: async () => { throw new Error('offline'); } }
    );
    expect(res.status).toBe('unverified');
    expect(res.officialUrl).toContain('parks.org.il');
  });
});
