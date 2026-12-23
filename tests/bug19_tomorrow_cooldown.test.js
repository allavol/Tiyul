import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WeatherService } from '../src/services/WeatherService.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() { return store.size; },
    key(i) { return Array.from(store.keys())[i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
  };
}

describe('BUG-19 (#43): Tomorrow.io HTTP 429 cooldown & zero console spam', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', createMemoryStorage());
    WeatherService.clearCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    WeatherService.clearCache();
  });

  it('pauses Tomorrow.io for 10m after HTTP 429 instead of spamming every site lookup', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T12:00:00Z'));

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers(),
    });
    vi.stubGlobal('fetch', fetchSpy);

    const r1 = await WeatherService.fetchTomorrowForecast(31.3156, 35.3537, 'fake_test_key_123456');
    const r2 = await WeatherService.fetchTomorrowForecast(31.4655, 35.3884, 'fake_test_key_123456');
    const r3 = await WeatherService.fetchTomorrowForecast(32.5005, 34.8950, 'fake_test_key_123456');

    expect(r1).toBeNull();
    expect(r2).toBeNull();
    expect(r3).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).not.toHaveBeenCalled();

    // After 11 minutes, cooldown expires and Tomorrow.io can be attempted again
    vi.advanceTimersByTime(11 * 60 * 1000);
    await WeatherService.fetchTomorrowForecast(31.3156, 35.3537, 'fake_test_key_123456');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
