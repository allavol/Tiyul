/**
 * issue50_card_safe_alternatives.test.js
 * Permanent Regression Suite for GitHub Issue #50 (D-022):
 * FloatingMapCard auto-safe-alternatives logic & getSiteWeather rain-safety integrity.
 *
 * Guarantees:
 * 1. During rain/FLOOD (both Today dayIndex=0 and Tomorrow dayIndex=1), getSafeAlternatives
 *    NEVER recommends streams, ponds, springs, canyons, or outdoor night campgrounds
 *    (e.g., never "אגמון עמק חפר ונחל אלכסנדר" or "פארק השרון ובריכת סמר - יער חדרה").
 * 2. During rain/FLOOD, getSafeAlternatives ONLY recommends verified sheltered Safe Havens
 *    (e.g., Ramat HaNadiv #109, Hof HaCarmel Field School #206) with honest reason tags.
 * 3. Opening a sheltered Safe Haven itself during rain/heat returns [] (zero circular loop).
 * 4. getSiteWeather(asset, 'FLOOD', 1) no longer bypasses rain danger for flood-vulnerable or water sites.
 * 5. Water quality ban (נחל צלמון) returns clean nearby alternatives without any water advisory.
 * 6. Heatwave alternatives exclude heat-vulnerable and exposed desert sites.
 */

import { describe, it, expect } from 'vitest';
import {
  getSafeAlternatives,
  getSiteWeather,
  isShelteredSafeHaven,
  isWaterAsset,
  getWaterAdvisory,
} from '../src/utils/weatherUtils.js';
import assetsData from '../assets_db.json' with { type: 'json' };

describe('GitHub Issue #50 — Card Safe Alternatives & Rain Safety Regression Suite', () => {
  const emekHefer = assetsData.find((a) => a.id === 704); // אגמון עמק חפר ונחל אלכסנדר
  const haderaPark = assetsData.find((a) => (a.name || '').includes('בריכת סמר'));
  const ramatHanadiv = assetsData.find((a) => a.id === 109); // Safe Haven
  const tzalmon = assetsData.find((a) => (a.name || '').includes('צלמון'));

  it('T1: Rain alternatives near Emek Hefer / Hadera (day 0 & day 1) NEVER return streams, ponds, or outdoor parks', () => {
    expect(emekHefer).toBeTruthy();

    for (const dayIndex of [0, 1]) {
      const altsFromEmek = getSafeAlternatives(emekHefer, assetsData, 'FLOOD', dayIndex, 2, 'rain');
      expect(altsFromEmek.length).toBe(2);
      for (const alt of altsFromEmek) {
        expect(isShelteredSafeHaven(alt), `Alternative #${alt.id} ${alt.name} must be a Safe Haven`).toBe(true);
        expect(isWaterAsset(alt), `Water asset #${alt.id} ${alt.name} must NOT be suggested in rain`).toBe(false);
        expect(alt.name).not.toMatch(/נחל|בריכת סמר|אגמון|חניון לילה/);
        expect(alt.safeReasonHe).toBe('מקלט מוגן');
      }

      if (haderaPark) {
        const altsFromHadera = getSafeAlternatives(haderaPark, assetsData, 'FLOOD', dayIndex, 2, 'rain');
        expect(altsFromHadera.length).toBe(2);
        for (const alt of altsFromHadera) {
          expect(isShelteredSafeHaven(alt)).toBe(true);
          expect(alt.id).not.toBe(704); // NEVER suggest Nahal Alexander 1.3km away!
        }
      }
    }
  });

  it('T2: Sheltered Safe Haven itself returns [] for rain/heat (prevents infinite reroute loop)', () => {
    expect(ramatHanadiv).toBeTruthy();
    expect(isShelteredSafeHaven(ramatHanadiv)).toBe(true);

    expect(getSafeAlternatives(ramatHanadiv, assetsData, 'FLOOD', 0, 2, 'rain')).toEqual([]);
    expect(getSafeAlternatives(ramatHanadiv, assetsData, 'FLOOD', 1, 2, 'rain')).toEqual([]);
    expect(getSafeAlternatives(ramatHanadiv, assetsData, 'HEATWAVE', 0, 2, 'heat')).toEqual([]);
  });

  it('T3: getSiteWeather in FLOOD scenario does NOT mark flood-vulnerable or water sites rain-safe on tomorrow (dayIndex=1)', () => {
    const einGedi = assetsData.find((a) => a.id === 103); // Flash Floods vulnerable
    expect(einGedi).toBeTruthy();

    expect(getSiteWeather(einGedi, 'FLOOD', 0).isRainSafe).toBe(false);
    expect(getSiteWeather(einGedi, 'FLOOD', 1).isRainSafe).toBe(false);
    expect(getSiteWeather(emekHefer, 'FLOOD', 1).isRainSafe).toBe(false);
    expect(getSiteWeather(ramatHanadiv, 'FLOOD', 1).isRainSafe).toBe(true);
  });

  it('T4: Water quality danger (Nahal Tzalmon) suggests clean alternatives with zero water advisory', () => {
    if (!tzalmon) return;
    const alts = getSafeAlternatives(tzalmon, assetsData, 'NORMAL', 0, 2, 'water');
    expect(alts.length).toBe(2);
    for (const alt of alts) {
      expect(alt.id).not.toBe(tzalmon.id);
      const adv = getWaterAdvisory(alt);
      expect(!adv || (adv.level !== 'danger' && adv.level !== 'warning')).toBe(true);
    }
  });

  it('T5: Heatwave alternatives exclude exposed desert & heat-vulnerable sites', () => {
    const masada = assetsData.find((a) => a.id === 102);
    expect(masada).toBeTruthy();
    const alts = getSafeAlternatives(masada, assetsData, 'HEATWAVE', 0, 2, 'heat');
    expect(alts.length).toBe(2);
    for (const alt of alts) {
      const w = getSiteWeather(alt, 'HEATWAVE', 0);
      expect(w.isTempSafe || isShelteredSafeHaven(alt)).toBe(true);
    }
  });
});
