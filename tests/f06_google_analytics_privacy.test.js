import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  AnalyticsService,
  CONSENT_STORAGE_KEY,
  sanitizeAnalyticsParams,
} from '../src/services/AnalyticsService.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('F06: Opt-In Google Analytics 4 & No-PII Guardrails (#7)', () => {
  beforeEach(() => {
    AnalyticsService._resetForTest(null);
  });

  it('strips all forbidden PII and free-text keys before forwarding events', () => {
    const clean = sanitizeAnalyticsParams({
      region: 'south',
      min_age: 4,
      lang: 'en',
      message: 'My name is Avi and my phone is 050-1234567',
      query: 'secret user query',
      email: 'avi@example.com',
      phone: '0501234567',
      lat: 31.46,
      lng: 35.38,
      text: 'raw text',
    });
    expect(clean).toEqual({ region: 'south', min_age: 4, lang: 'en' });
    expect(clean.message).toBeUndefined();
    expect(clean.query).toBeUndefined();
    expect(clean.email).toBeUndefined();
    expect(clean.phone).toBeUndefined();
    expect(clean.lat).toBeUndefined();
    expect(clean.lng).toBeUndefined();
    expect(clean.text).toBeUndefined();
  });

  it('is a silent no-op when Measurement ID is unset or invalid', () => {
    AnalyticsService._resetForTest('');
    expect(AnalyticsService.isConfigured()).toBe(false);
    expect(AnalyticsService.track('page_view', { lang: 'en' })).toBe(false);

    AnalyticsService._resetForTest('INVALID-ID');
    expect(AnalyticsService.isConfigured()).toBe(false);
  });

  it('never fires events before explicit opt-in consent and persists granted/denied state', () => {
    const storage = createMemoryStorage();
    AnalyticsService._resetForTest('G-TEST12345');
    expect(AnalyticsService.isConfigured()).toBe(true);
    expect(AnalyticsService.getConsent(storage)).toBe('unset');

    // Denied blocks tracking
    AnalyticsService.denyConsent(storage);
    expect(AnalyticsService.getConsent(storage)).toBe('denied');
    expect(AnalyticsService.track('site_card_open', { site_id: 103 })).toBe(false);

    // Granted persists consent
    const gtagMock = vi.fn();
    globalThis.window = { dataLayer: [], gtag: gtagMock };
    globalThis.localStorage = storage;
    globalThis.document = { querySelector: () => null, head: { appendChild: vi.fn() }, createElement: () => ({}) };

    AnalyticsService.grantConsent({ lang: 'en', theme: 'light' }, storage);
    expect(AnalyticsService.getConsent(storage)).toBe('granted');
    expect(gtagMock).toHaveBeenCalledWith('config', 'G-TEST12345', expect.objectContaining({
      anonymize_ip: true,
      allow_google_signals: false,
    }));
    expect(gtagMock).toHaveBeenCalledWith('event', 'page_view', { lang: 'en', theme: 'light' });

    delete globalThis.window;
    delete globalThis.localStorage;
    delete globalThis.document;
  });
});
