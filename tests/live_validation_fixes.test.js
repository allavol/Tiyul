import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import assetsData from '../assets_db.json' with { type: 'json' };
import { getSafeAlternatives } from '../src/utils/weatherUtils.js';

describe('Live Validation Fixes: Auto-Weather Alternatives, Map Zoom, Paid Links & Fast Load', () => {
  it('removes manual Flood/Heatwave simulation strip from bottom of desktop chat in App.jsx', () => {
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.jsx'), 'utf8');
    expect(appSrc).not.toContain('Crisis Scenario Strip');
    expect(appSrc).not.toContain("t(lang, 'simFlood')");
    expect(appSrc).not.toContain("t(lang, 'simHeat')");
  });

  it('automatically finds the nearest weather-safe alternative when extreme weather is present', () => {
    const einGedi = assetsData.find((a) => a.name.includes('עין גדי'));
    expect(einGedi).toBeDefined();
    const alts = getSafeAlternatives(einGedi, assetsData, 'FLOOD', 0, 3);
    expect(alts.length).toBeGreaterThan(0);
    // Sorted strictly by nearest distance first
    for (let i = 1; i < alts.length; i++) {
      expect(alts[i].distanceKm).toBeGreaterThanOrEqual(alts[i - 1].distanceKm);
    }
    expect(alts.every((a) => a.id !== einGedi.id)).toBe(true);
  });

  it('zooms in to trail level (zoom 14), avoids Carto API-key watermark tiles, and resolves selectedAsset from full assets list', () => {
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMap.jsx'), 'utf8');
    expect(mapSrc).toContain('map.flyTo([targetAsset.lat, targetAsset.lng], 14');
    expect(mapSrc).toContain('const lookupPool = allAssets.length > 0 ? allAssets : assets;');
    expect(mapSrc).toContain('const selectedAsset = lookupPool.find((a) => String(a.id) === String(selectedAssetId));');
    expect(mapSrc).not.toContain('cartocdn.com');
  });

  it('renders a clickable official payment/ticket details link on FloatingMapCard for paid sites', () => {
    const cardSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingMapCard.jsx'), 'utf8');
    expect(cardSrc).toContain('data-testid="paid-entry-link"');
    expect(cardSrc).toContain('https://www.parks.org.il/?s=');
    expect(cardSrc).toContain('data-testid="auto-safe-alternatives"');
  });
});
