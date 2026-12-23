import { describe, it, expect, beforeEach } from 'vitest';
import {
  evaluateSiteCellularCoverage,
  fetchCellularCoverageFeed,
  resetCellularCoverageCache,
  OFFICIAL_CELLULAR_MAP_URL,
} from '../src/services/CellularCoverageService.js';

describe('F20: Government Cellular Coverage Service (data.gov.il)', () => {
  beforeEach(() => {
    resetCellularCoverageCache();
  });

  const sampleFeed = {
    schema_version: 1,
    source: { official_map_url: OFFICIAL_CELLULAR_MAP_URL },
    sites: {
      '101': { level: 'good', nearest_km: 1.2, antennas_3km: 4, carriers: ['פלאפון', 'סלקום'], techs: ['5G', '4G'] },
      '102': { level: 'weak', nearest_km: 7.4, antennas_3km: 0, carriers: [], techs: [] },
      '103': { level: 'partial', nearest_km: 3.8, antennas_3km: 0, carriers: ['פרטנר'], techs: ['4G'] },
    },
  };

  it('evaluates good, partial, weak, and unknown sites cleanly in HE and EN', () => {
    const goodHe = evaluateSiteCellularCoverage({ id: 101 }, sampleFeed, { lang: 'he' });
    expect(goodHe.level).toBe('good');
    expect(goodHe.bars).toBe(3);
    expect(goodHe.label).toContain('טובה');
    expect(goodHe.techs).toContain('5G');

    const weakEn = evaluateSiteCellularCoverage({ id: 102 }, sampleFeed, { lang: 'en' });
    expect(weakEn.level).toBe('weak');
    expect(weakEn.bars).toBe(1);
    expect(weakEn.label.toLowerCase()).toContain('weak');

    const partialHe = evaluateSiteCellularCoverage({ id: 103 }, sampleFeed, { lang: 'he' });
    expect(partialHe.level).toBe('partial');
    expect(partialHe.nearestKm).toBe(3.8);

    const unknown = evaluateSiteCellularCoverage({ id: 999999 }, sampleFeed, { lang: 'he' });
    expect(unknown.level).toBe('unknown');
    expect(unknown.officialMapUrl).toBe(OFFICIAL_CELLULAR_MAP_URL);
  });

  it('gracefully degrades on network failure without throwing', async () => {
    const failingFetch = async () => { throw new Error('offline'); };
    const result = await fetchCellularCoverageFeed(failingFetch);
    expect(result).toBeNull();
    const fallback = evaluateSiteCellularCoverage({ id: 101 }, null, { lang: 'he' });
    expect(fallback.level).toBe('unknown');
    expect(fallback.officialMapUrl).toBe(OFFICIAL_CELLULAR_MAP_URL);
  });

  it('caches fetched feed in memory', async () => {
    let calls = 0;
    const mockFetch = async () => {
      calls += 1;
      return { ok: true, json: async () => sampleFeed };
    };
    const first = await fetchCellularCoverageFeed(mockFetch);
    const second = await fetchCellularCoverageFeed(mockFetch);
    expect(calls).toBe(1);
    expect(first).toEqual(second);
  });
});
