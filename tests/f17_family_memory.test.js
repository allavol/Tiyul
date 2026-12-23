import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  MEMORY_STORAGE_KEY,
  getMemory,
  saveMemory,
  isVisited,
  markVisited,
  unmarkVisited,
  removeVisited,
  toggleVisited,
  getVisitedIds,
  setMatmonPass,
  setKidsAges,
  isKidsAgesStale,
  setMemoryOriginCity,
  resetMemory,
  applyVisitedDemotion,
  isMatmonSite,
} from '../src/services/FamilyMemoryService.js';
import { AgentBotService } from '../src/services/AgentBotService.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

function createThrowingStorage() {
  return {
    getItem: () => {
      throw new Error('Storage blocked');
    },
    setItem: () => {
      throw new Error('Quota exceeded');
    },
    removeItem: () => {
      throw new Error('Storage blocked');
    },
  };
}

describe('F17 (#32): Local Family Memory (localStorage, $0, zero login)', () => {
  beforeEach(() => {
    resetMemory();
  });

  afterEach(() => {
    resetMemory();
  });

  it('persists under tiyuli_family_memory_v1 and safely falls back when storage fails or is absent', () => {
    const storage = createMemoryStorage();
    expect(MEMORY_STORAGE_KEY).toBe('tiyuli_family_memory_v1');
    expect(getMemory(storage)).toEqual({
      visitedIds: [],
      kidsAges: [],
      kidsAgesUpdatedYear: null,
      hasMatmonPass: false,
      originCity: null,
      updatedAt: null,
    });

    markVisited(101, storage);
    const raw = JSON.parse(storage.getItem(MEMORY_STORAGE_KEY));
    expect(raw.visitedIds).toEqual([101]);

    // Throwing storage never crashes
    const broken = createThrowingStorage();
    expect(() => getMemory(broken)).not.toThrow();
    expect(() => saveMemory({ visitedIds: [102] }, broken)).not.toThrow();
    expect(getMemory(broken).visitedIds).toEqual([]);
  });

  it('supports explicit mark, unmark, removeVisited, toggle without duplicates (never auto-marking)', () => {
    const storage = createMemoryStorage();

    // Reading or viewing a site must never mark it visited
    expect(isVisited(103, storage)).toBe(false);
    expect(getVisitedIds(storage)).toEqual([]);

    markVisited(103, storage);
    markVisited(103, storage); // idempotent
    markVisited('103', storage); // numeric string normalized to same ID
    expect(getVisitedIds(storage)).toEqual([103]);
    expect(isVisited(103, storage)).toBe(true);
    expect(isVisited('103', storage)).toBe(true);

    markVisited(101, storage);
    expect(getVisitedIds(storage)).toEqual([103, 101]);

    // Single-site removal leaves other visited sites intact
    removeVisited(103, storage);
    expect(isVisited(103, storage)).toBe(false);
    expect(getVisitedIds(storage)).toEqual([101]);

    unmarkVisited(101, storage);
    expect(getVisitedIds(storage)).toEqual([]);

    // Toggle on & off
    toggleVisited(102, storage);
    expect(isVisited(102, storage)).toBe(true);
    toggleVisited(102, storage);
    expect(isVisited(102, storage)).toBe(false);
  });

  it('demotes visited sites below unvisited peers while preserving order and NEVER hiding them', () => {
    const sample = [
      { id: 101, name: 'תל דן' },
      { id: 102, name: 'מצדה' },
      { id: 103, name: 'עין גדי' },
      { id: 104, name: 'קיסריה' },
    ];

    const demoted = applyVisitedDemotion(sample, [101, 103]);
    // All 4 items still present (never hidden!)
    expect(demoted.length).toBe(4);
    expect(demoted.map((s) => s.id)).toEqual([102, 104, 101, 103]);

    // If ALL sites are visited, all are still returned in original relative order
    const allVisited = applyVisitedDemotion(sample, [101, 102, 103, 104]);
    expect(allVisited.map((s) => s.id)).toEqual([101, 102, 103, 104]);
  });

  it('tracks kidsAges with updatedYear, detects stale years, stores originCity, and resets fully', () => {
    const storage = createMemoryStorage();

    // Empty kidsAges is never stale
    expect(isKidsAgesStale(2026, storage)).toBe(false);

    // Previous year -> stale
    setKidsAges([7, 2, 11], 2025, storage);
    expect(getMemory(storage).kidsAges).toEqual([2, 7, 11]);
    expect(getMemory(storage).kidsAgesUpdatedYear).toBe(2025);
    expect(isKidsAgesStale(2026, storage)).toBe(true);
    expect(isKidsAgesStale(2025, storage)).toBe(false);

    // Invalid ages filtered safely; duplicates (twins) preserved
    setKidsAges([4, 4, -2, 25, 'abc'], 2026, storage);
    expect(getMemory(storage).kidsAges).toEqual([4, 4]);
    expect(isKidsAgesStale(2026, storage)).toBe(false);

    setMemoryOriginCity('חיפה', storage);
    setMatmonPass(true, storage);
    markVisited(101, storage);

    const reset = resetMemory(storage);
    expect(reset).toEqual({
      visitedIds: [],
      kidsAges: [],
      kidsAgesUpdatedYear: null,
      hasMatmonPass: false,
      originCity: null,
      updatedAt: null,
    });
    expect(storage.getItem(MEMORY_STORAGE_KEY)).toBeNull();
  });

  it('identifies INPA Matmon pass sites accurately', () => {
    expect(isMatmonSite({ entry_fee: 'בתשלום (מנוי מטמון)' })).toBe(true);
    expect(isMatmonSite({ entry_fee: 'חינם' })).toBe(false);
    expect(isMatmonSite({ entry_fee: null })).toBe(false);
  });

  it('handles explicit chat memory commands with zero asterisks and avoids colliding with fee questions', async () => {
    // Matmon question must NOT set hasMatmonPass
    await AgentBotService.processUserMessage('כמה עולה כניסה למצדה?');
    expect(getMemory().hasMatmonPass).toBe(false);

    // Explicit Matmon pass command
    const matmonRes = await AgentBotService.processUserMessage('תזכור שיש לנו מנוי מטמון');
    expect(getMemory().hasMatmonPass).toBe(true);
    expect(matmonRes.text).toContain('מנוי מטמון');
    expect(matmonRes.text).not.toContain('*');

    // Also accepts shorter variant after reset
    const resetRes1 = await AgentBotService.processUserMessage('אפס זיכרון');
    expect(getMemory().hasMatmonPass).toBe(false);
    expect(resetRes1.text).not.toContain('*');

    const matmonRes2 = await AgentBotService.processUserMessage('יש לנו מטמון');
    expect(getMemory().hasMatmonPass).toBe(true);
    expect(matmonRes2.text).not.toContain('*');

    // Explicit visited site command
    const visitRes = await AgentBotService.processUserMessage('כבר היינו בעין גדי');
    expect(isVisited(103)).toBe(true);
    expect(visitRes.text).toContain('עין גדי');
    expect(visitRes.text).toContain('כבר הייתם כאן ✓');
    expect(visitRes.text).not.toContain('*');

    // Full reset command clears visited + Matmon
    const clearRes = await AgentBotService.processUserMessage('נקה זיכרון');
    expect(getVisitedIds()).toEqual([]);
    expect(getMemory().hasMatmonPass).toBe(false);
    expect(clearRes.text).not.toContain('*');
  });

  it('demotes visited sites, sets visitedBefore: true, and notes Matmon pass coverage in recommendations', async () => {
    setMatmonPass(true);

    // First run without any visited sites to capture the natural #1 recommendation
    const baseState = {
      ...AgentBotService.getInitialState(),
      timing: 'tomorrow',
      timingLabel: 'מחר',
      dayIndex: 1,
      region: 'north',
      regionLabel: 'צפון',
      minAge: 4,
      minAgeLabel: '4+ (ילדים קטנים)',
      feature: 'water',
      featureLabel: 'מים ונחלים',
    };
    const baseline = await AgentBotService.generateRecommendations({ ...baseState }, 'מסלול מים בצפון למחר');
    expect(baseline.proposals.length).toBeGreaterThanOrEqual(2);
    const firstSiteId = baseline.proposals[0].id;

    // Any Matmon site returned should include the subtle Matmon note
    const matmonProposal = baseline.proposals.find((p) => p.matmonIncluded);
    if (matmonProposal) {
      expect(matmonProposal.matchRationale).toContain('כלול במנוי מטמון שלכם');
      expect(matmonProposal.matchRationale).not.toContain('*');
    }

    // Mark the #1 site as visited -> it must be demoted below unvisited peers (NOT rank #1)
    markVisited(firstSiteId);
    const afterVisit = await AgentBotService.generateRecommendations({ ...baseState }, 'מסלול מים בצפון למחר');
    expect(afterVisit.proposals.length).toBeGreaterThanOrEqual(1);
    expect(afterVisit.proposals[0].id).not.toBe(firstSiteId);

    // Check direct lookup flags visitedBefore + Matmon note cleanly (and never hides the site!)
    const directRes = await AgentBotService.processUserMessage('כמה עולה כניסה למצדה?');
    markVisited(102);
    const directAfterVisit = await AgentBotService.processUserMessage('כמה עולה כניסה למצדה?');
    expect(directRes.proposals[0].matmonIncluded).toBe(true);
    expect(directRes.proposals[0].matchRationale).toContain('כלול במנוי מטמון שלכם');
    expect(directRes.text).toContain('כלול במנוי מטמון שלכם');
    expect(directRes.text).not.toContain('*');
    expect(directAfterVisit.proposals[0].visitedBefore).toBe(true);
    expect(directAfterVisit.proposals[0].matchRationale).toContain('כבר הייתם כאן ✓');
    expect(directAfterVisit.text).not.toContain('*');

    // When all candidates in a tight pool are visited, visited sites are still shown with visitedBefore: true
    const tightState = {
      ...AgentBotService.getInitialState(),
      timing: 'tomorrow',
      timingLabel: 'מחר',
      dayIndex: 1,
      region: 'radius',
      regionLabel: 'רדיוס 5 ק"מ ממצדה',
      originCoords: [31.3156, 35.3537],
      originName: 'מצדה',
      maxDistanceKm: 5,
      minAge: 10,
      minAgeLabel: '10+',
      feature: 'any',
      featureLabel: 'כל הסגנונות',
    };
    const tightRes = await AgentBotService.generateRecommendations(tightState, '');
    expect(tightRes.proposals.some((p) => p.id === 102)).toBe(true);
    const masadaProposal = tightRes.proposals.find((p) => p.id === 102);
    expect(masadaProposal.visitedBefore).toBe(true);
    expect(masadaProposal.matchRationale).toContain('כבר הייתם כאן ✓');
    expect(masadaProposal.matchRationale).not.toContain('*');
  });

  it('MemoryModal.jsx includes required controls, privacy line, and no window.confirm', () => {
    const modalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MemoryModal.jsx'), 'utf8');
    expect(modalSrc).not.toContain('window.confirm');
    expect(modalSrc).toContain('יש לנו מנוי מטמון');
    expect(modalSrc).toContain('נקה את כל הזיכרון');
    expect(modalSrc).toContain('הסר');
    expect(modalSrc).toContain('נשמר מקומית בדפדפן שלכם בלבד · ללא הרשמה · $0');
    expect(modalSrc).toContain('isKidsAgesStale');
    expect(modalSrc).toContain('removeVisited');
    expect(modalSrc).toContain('resetMemory');
    expect(modalSrc).toContain('memory-stale-ages-badge');
    expect(modalSrc).toContain('memory-reset-confirm');
  });
});
