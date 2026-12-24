import { describe, it, expect } from 'vitest';
import officialUrlsData from '../src/data/official_urls.json' with { type: 'json' };
import { resolveSiteOfficialSource } from '../src/services/OfficialSourceService.js';
import { evaluateSiteAlerts } from '../src/services/LiveAlertsService.js';

describe('Official Source Exact URL Resolution (zero generic homepage)', () => {
  it('resolves exact INPA page URL for Masada (102), Tel Dan (101), and Ein Gedi (103)', () => {
    const masada = resolveSiteOfficialSource({ id: 102, name: 'גן לאומי מצדה', lat: 31.3156, lng: 35.3536 });
    expect(masada.isOfficial).toBe(true);
    expect(masada.url).toContain('parks.org.il/reserve-park/');
    expect(decodeURIComponent(masada.url)).toContain('גן-לאומי-מצדה');
    expect(masada.label).toBe('מקור רשמי ↗');

    const telDan = resolveSiteOfficialSource({ id: 101, name: 'שמורת טבע תל דן', lat: 33.249, lng: 35.652 });
    expect(telDan.isOfficial).toBe(true);
    expect(decodeURIComponent(telDan.url)).toContain('תל-דן');

    const einGedi = resolveSiteOfficialSource({ id: 103, name: 'שמורת טבע עין גדי', lat: 31.4655, lng: 35.3884 });
    expect(einGedi.isOfficial).toBe(true);
    expect(decodeURIComponent(einGedi.url)).toContain('עין-גדי');
  });

  it('never falls back to bare parks.org.il homepage even for unmapped sites', () => {
    const unknown = resolveSiteOfficialSource({ id: 999999, name: 'מעיין דוגמה', lat: 32.1234, lng: 35.5678 });
    expect(unknown.url).not.toBe('https://www.parks.org.il/');
    expect(unknown.url).toContain('openstreetmap.org/?mlat=32.1234&mlon=35.5678');
    expect(unknown.isOfficial).toBe(false);
    expect(unknown.sourceType).toBe('osm');

    const alertEval = evaluateSiteAlerts({ id: 102, name: 'גן לאומי מצדה', lat: 31.3156, lng: 35.3536 }, null);
    expect(alertEval.officialUrl).toContain('parks.org.il/reserve-park/');
    expect(alertEval.officialUrl).not.toBe('https://www.parks.org.il/');
  });

  it('contains zero generic homepages or junk gov/product URLs in src/data/official_urls.json', () => {
    const entries = Object.values(officialUrlsData.sites || {});
    expect(entries.length).toBeGreaterThan(80);
    for (const entry of entries) {
      expect(entry.url).not.toMatch(/^https?:\/\/(www\.)?parks\.org\.il\/?$/i);
      expect(entry.url).not.toMatch(/cbs\.gov\.il|izkor\.gov\.il|archives\.mod\.gov\.il|free-justice\.openapi\.gov\.il/i);
      expect(entry.url).not.toMatch(/\.(xlsx?|pdf|jpg|png)(\?|$)/i);
      if (entry.source_type === 'official') {
        expect(entry.url).not.toMatch(/\/product\/|-catalog/i);
      }
    }
  });
});
