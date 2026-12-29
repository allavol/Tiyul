/**
 * tests/vitest.setup.js — Deterministic Offline Network Default for Unit Tests
 *
 * Ensures Vitest suites never make slow/flaky live HTTP calls to Open-Meteo, Tomorrow.io,
 * or Nominatim in CI (which caused 5s timeouts and Bodki SLA flakes on GitHub Actions).
 * Any individual test that explicitly stubs `globalThis.fetch` (e.g. weather resilience /
 * cooldown tests) overrides this default cleanly.
 */
if (typeof globalThis.fetch === 'function') {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : (input?.url || '');
    if (/open-meteo\.com|tomorrow\.io|nominatim\.openstreetmap\.org|overpass-api\.de/i.test(url)) {
      throw new Error('vitest-offline-stub');
    }
    return originalFetch(input, init);
  };
}
