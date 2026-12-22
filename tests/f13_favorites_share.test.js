import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  FAVORITES_STORAGE_KEY,
  loadFavoriteIds,
  toggleFavoriteId,
  getInitialSiteIdFromUrl,
  buildSiteDeepLink,
  buildWhatsAppShareText,
  buildWhatsAppShareUrl,
} from '../src/services/FavoritesService.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

describe('F13 (#14) & F12 (#11): Local Favorites, WhatsApp Share, ?site= Deep-Link & 129/129 English Descriptions', () => {
  it('persists and toggles favorite site IDs cleanly in storage without duplicates', () => {
    const storage = createMemoryStorage();
    expect(loadFavoriteIds(storage)).toEqual([]);

    const afterAdd = toggleFavoriteId([], 102, storage);
    expect(afterAdd).toEqual([102]);
    expect(loadFavoriteIds(storage)).toEqual([102]);
    expect(JSON.parse(storage.getItem(FAVORITES_STORAGE_KEY))).toEqual([102]);

    const afterSecond = toggleFavoriteId(afterAdd, 103, storage);
    expect(afterSecond).toEqual([102, 103]);

    const afterRemove = toggleFavoriteId(afterSecond, 102, storage);
    expect(afterRemove).toEqual([103]);
  });

  it('parses ?site=<id> deep-link parameters safely and builds valid bilingual WhatsApp share URLs', () => {
    expect(getInitialSiteIdFromUrl('?site=102')).toBe(102);
    expect(getInitialSiteIdFromUrl('?lang=en&site=103')).toBe(103);
    expect(getInitialSiteIdFromUrl('?site=invalid')).toBeNull();
    expect(getInitialSiteIdFromUrl('')).toBeNull();

    const masada = {
      id: 102,
      name: 'גן לאומי מצדה',
      name_en: 'Masada National Park',
      region: 'מדבר יהודה וים המלח',
      region_group: 'south',
      min_age: 4,
      entry_fee: 'בתשלום (מנוי מטמון)',
      lat: 31.3156,
      lng: 35.3536,
    };

    const deepEn = buildSiteDeepLink(102, 'en', 'https://allavol.github.io/Tiyul/');
    expect(deepEn).toBe('https://allavol.github.io/Tiyul/?lang=en&site=102');

    const heText = buildWhatsAppShareText(masada, 'he', { temp: '24°C', baseUrl: 'https://allavol.github.io/Tiyul/' });
    expect(heText).toContain('גן לאומי מצדה');
    expect(heText).toContain('כניסה בתשלום');
    expect(heText).toContain('waze.com/ul?ll=31.3156,35.3536');
    expect(heText).toContain('?site=102');

    const enUrl = buildWhatsAppShareUrl(masada, 'en', { temp: '24°C', baseUrl: 'https://allavol.github.io/Tiyul/' });
    expect(enUrl.startsWith('https://wa.me/?text=')).toBe(true);
    const decodedEn = decodeURIComponent(enUrl.replace('https://wa.me/?text=', ''));
    expect(decodedEn).toContain('Masada National Park');
    expect(decodedEn).toContain('Paid Entry');
    expect(decodedEn).toContain('lang=en&site=102');
    expect(decodedEn).not.toMatch(/[\u0590-\u05FF]/);
  });

  it('ensures 129/129 sites in assets_db.json have factual English descriptions (description_en)', () => {
    const assetsDb = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'assets_db.json'), 'utf8'));
    expect(assetsDb.length).toBeGreaterThanOrEqual(129);
    const missing = assetsDb.filter((a) => !a.description_en || a.description_en.trim().length < 15);
    expect(missing).toEqual([]);
  });

  it('F12 (#11) & WhatsApp UX: removes broken legacy 640px Wikimedia URLs, populates >=95 verified HTTPS photos, and renders authentic WhatsApp icon + label', () => {
    const assetsDb = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'assets_db.json'), 'utf8'));
    const legacyBroken = assetsDb.filter((a) =>
      typeof a.photo_url === 'string' &&
      a.photo_url.includes('upload.wikimedia.org') &&
      a.photo_url.includes('/640px-')
    );
    expect(legacyBroken).toEqual([]);

    const withPhotos = assetsDb.filter((a) => typeof a.photo_url === 'string' && a.photo_url.startsWith('https://'));
    expect(withPhotos.length).toBeGreaterThanOrEqual(95);

    for (const id of [101, 102, 103]) {
      const site = assetsDb.find((a) => a.id === id);
      expect(site?.photo_url).toMatch(/^https:\/\//);
    }

    const cardSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingMapCard.jsx'), 'utf8');
    expect(cardSrc).toContain('שתפו אתר בוואטסאפ');
    expect(cardSrc).toContain('Share Site on WhatsApp');
    expect(cardSrc).toContain('#25D366');
    expect(cardSrc).toContain('referrerPolicy="no-referrer"');
    expect(cardSrc).toContain('data-testid="tab-overview"');
    expect(cardSrc).toContain('data-testid="tab-weather"');
  });

  it('shows heritage icon (🏛️) rather than water droplet (💧) for Tel Be\'er Sheva archaeological site', async () => {
    const { getCategoryIconChar, isWaterAsset } = await import('../src/utils/weatherUtils.js');
    const assetsDb = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'assets_db.json'), 'utf8'));
    const telBeerSheva = assetsDb.find((a) => a.id === 626);
    expect(telBeerSheva).toBeTruthy();
    expect(isWaterAsset(telBeerSheva)).toBe(false);
    expect(getCategoryIconChar(telBeerSheva)).toBe('🏛️');
  });
});
