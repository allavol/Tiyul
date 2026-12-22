import { describe, it, expect } from 'vitest';
import {
  TRANSLATIONS,
  DEMO_QUICK_OPTIONS,
  getInitialLang,
  setStoredLang,
  getAssetDisplayName,
  t,
} from '../src/i18n/translations.js';
import { AgentBotService } from '../src/services/AgentBotService.js';

describe('F04: Bilingual HE (RTL) <-> EN (LTR) & Recruiter Demo (#15)', () => {
  it('resolves ?lang=en and ?lang=he from URL and safely falls back to he on invalid values', () => {
    const mockStorage = {
      data: {},
      getItem(k) { return this.data[k] ?? null; },
      setItem(k, v) { this.data[k] = v; },
    };
    expect(getInitialLang('?lang=en', mockStorage)).toBe('en');
    expect(getInitialLang('?lang=he', mockStorage)).toBe('he');
    expect(getInitialLang('?lang=fr', mockStorage)).toBe('he');
    setStoredLang('en', mockStorage);
    expect(getInitialLang('', mockStorage)).toBe('en');
  });

  it('maintains 100% translation key parity between Hebrew and English dictionaries', () => {
    const heKeys = Object.keys(TRANSLATIONS.he).sort();
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    expect(enKeys).toEqual(heKeys);
    for (const k of heKeys) {
      expect(t('he', k).length).toBeGreaterThan(0);
      expect(t('en', k).length).toBeGreaterThan(0);
    }
  });

  it('returns name_en in English mode with safe fallback to Hebrew name', () => {
    expect(getAssetDisplayName({ name: 'עין גדי', name_en: 'Ein Gedi Reserve' }, 'en')).toBe('Ein Gedi Reserve');
    expect(getAssetDisplayName({ name: 'עין גדי', name_en: 'Ein Gedi Reserve' }, 'he')).toBe('עין גדי');
    expect(getAssetDisplayName({ name: 'עין גדי' }, 'en')).toBe('עין גדי');
  });

  it('delivers verified grounded proposals for every English one-tap demo prompt', async () => {
    for (const opt of DEMO_QUICK_OPTIONS.en) {
      const res = await AgentBotService.processUserMessage(opt.value);
      expect(res.proposals.length).toBeGreaterThan(0);
    }
  });
});
