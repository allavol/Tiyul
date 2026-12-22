/**
 * AnalyticsService.js — Opt-In $0 Google Analytics 4 (GA4) Instrumentation
 *
 * Implements MOD-05 / EP-05.1 (D-015, D-018):
 * - Strictly $0 GA4 free tier via `VITE_GA_MEASUREMENT_ID`
 * - Zero network requests / zero script injection until visitor explicitly grants consent
 * - Strict No-PII sanitizer: strips free-text queries, emails, phones, names, or raw GPS
 * - Silent no-op when Measurement ID is unset, in Node/Vitest, or when ad-blocked
 */

export const CONSENT_STORAGE_KEY = 'tiyuli_analytics_consent';

const FORBIDDEN_PII_KEYS = new Set([
  'text',
  'query',
  'message',
  'prompt',
  'rawtext',
  'raw_text',
  'email',
  'phone',
  'name',
  'username',
  'user_name',
  'lat',
  'lng',
  'coords',
  'ip',
]);

const GA_ID_REGEX = /^G-[A-Z0-9]{4,}$/i;

export function sanitizeAnalyticsParams(params = {}) {
  const clean = {};
  if (!params || typeof params !== 'object') return clean;
  for (const [k, v] of Object.entries(params)) {
    if (!k || FORBIDDEN_PII_KEYS.has(k.toLowerCase())) continue;
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      clean[k] = typeof v === 'string' ? v.slice(0, 64) : v;
    }
  }
  return clean;
}

class AnalyticsServiceClass {
  constructor() {
    this._loaded = false;
    this._overrideId = null;
  }

  getMeasurementId() {
    if (this._overrideId !== null) {
      return GA_ID_REGEX.test(this._overrideId) ? this._overrideId.trim() : null;
    }
    try {
      const id =
        (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GA_MEASUREMENT_ID) ||
        (typeof process !== 'undefined' ? process.env?.VITE_GA_MEASUREMENT_ID : '');
      if (id && GA_ID_REGEX.test(id.trim())) {
        return id.trim();
      }
    } catch {
      // Ignore env read errors
    }
    return null;
  }

  isConfigured() {
    return Boolean(this.getMeasurementId());
  }

  getConsent(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    try {
      const val = storage?.getItem?.(CONSENT_STORAGE_KEY);
      if (val === 'granted' || val === 'denied') return val;
    } catch {
      // Ignore storage errors
    }
    return 'unset';
  }

  grantConsent(initialPageMeta = {}, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    try {
      storage?.setItem?.(CONSENT_STORAGE_KEY, 'granted');
    } catch {
      // Ignore storage errors
    }
    this._injectScript();
    this.track('page_view', initialPageMeta);
  }

  denyConsent(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    try {
      storage?.setItem?.(CONSENT_STORAGE_KEY, 'denied');
    } catch {
      // Ignore storage errors
    }
  }

  initIfConsented(initialPageMeta = {}) {
    if (this.getConsent() === 'granted' && this.isConfigured()) {
      this._injectScript();
      this.track('page_view', initialPageMeta);
    }
  }

  _injectScript() {
    const id = this.getMeasurementId();
    if (!id || this._loaded || typeof window === 'undefined' || typeof document === 'undefined') {
      return false;
    }
    try {
      window.dataLayer = window.dataLayer || [];
      if (typeof window.gtag !== 'function') {
        window.gtag = function gtag() {
          window.dataLayer.push(arguments);
        };
      }
      window.gtag('js', new Date());
      window.gtag('config', id, {
        anonymize_ip: true,
        allow_google_signals: false,
        send_page_view: false,
      });

      const existing = document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${id}"]`);
      if (!existing && document.head) {
        const script = document.createElement('script');
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
        script.onerror = () => {};
        document.head.appendChild(script);
      }
      this._loaded = true;
      return true;
    } catch {
      return false;
    }
  }

  track(eventName, params = {}) {
    if (!eventName || typeof eventName !== 'string') return false;
    if (!this.isConfigured() || this.getConsent() !== 'granted') return false;
    if (typeof window === 'undefined') return false;

    if (!this._loaded) {
      this._injectScript();
    }

    const safeParams = sanitizeAnalyticsParams(params);
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, safeParams);
        return true;
      }
    } catch {
      // Ignore ad-blocker or runtime errors
    }
    return false;
  }

  // Test helper
  _resetForTest(overrideId = null) {
    this._loaded = false;
    this._overrideId = overrideId;
  }
}

export const AnalyticsService = new AnalyticsServiceClass();
