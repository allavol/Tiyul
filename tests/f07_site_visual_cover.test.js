import { describe, it, expect } from 'vitest';
import assetsData from '../assets_db.json' with { type: 'json' };
import {
  REGION_HERO_THEMES,
  getRegionHeroTheme,
  getSitePhotoUrl,
} from '../src/utils/regionHero.js';

describe('F07: 129/129 Site Card Visual Cover (Photo + Region Hero Fallback) (#10)', () => {
  it('provides a valid photo URL or curated region hero theme for 100% of all 129 sites', () => {
    expect(assetsData.length).toBeGreaterThanOrEqual(129);

    let photoCount = 0;
    let fallbackCount = 0;
    for (const site of assetsData) {
      const photo = getSitePhotoUrl(site);
      const hero = getRegionHeroTheme(site);
      expect(hero.gradient).toContain('linear-gradient');
      expect(hero.labelHe.length).toBeGreaterThan(2);
      expect(hero.labelEn.length).toBeGreaterThan(2);
      expect(hero.silhouette.startsWith('M0')).toBe(true);
      if (photo) photoCount++;
      else fallbackCount++;
    }
    expect(photoCount).toBeGreaterThan(50);
    expect(photoCount + fallbackCount).toBe(assetsData.length);
  });

  it('defines all 6 Israeli region themes and handles missing/invalid region_group safely', () => {
    expect(Object.keys(REGION_HERO_THEMES).sort()).toEqual([
      'center',
      'haifa_carmel',
      'jerusalem',
      'north',
      'shephelah',
      'south',
    ]);
    expect(getRegionHeroTheme({}).key).toBe('north');
    expect(getSitePhotoUrl({ photo_url: 'not-a-url' })).toBeNull();
  });
});
