import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import assetsData from '../assets_db.json' with { type: 'json' };

describe('F05: Consumer Branding & 6-Region Filter Parity (#17)', () => {
  it('exposes all 6 region_group categories from assets_db.json in LuxeTopBar', () => {
    const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LuxeTopBar.jsx'), 'utf8');
    const expectedGroups = ['north', 'haifa_carmel', 'center', 'jerusalem', 'shephelah', 'south'];

    let totalCovered = 0;
    for (const grp of expectedGroups) {
      expect(topBarSrc).toContain(`value="${grp}"`);
      const count = assetsData.filter((a) => a.region_group === grp).length;
      expect(count).toBeGreaterThan(0);
      totalCovered += count;
    }
    expect(totalCovered).toBe(assetsData.length);
  });

  it('removes military/tactical branding jargon from PWA manifest, package.json, and index.html', () => {
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.js'), 'utf8');
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');

    expect(viteCfg).not.toMatch(/Tactical|GeoGuard|C4I|חמ"ל/i);
    expect(pkg.description).not.toMatch(/Tactical|GeoGuard|C4I/i);
    expect(html).not.toMatch(/Tactical|GeoGuard|C4I|חמ"ל/i);
  });
});
