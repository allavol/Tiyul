import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  getCityDisplayName,
  translateOptionLabel,
  translateContextPill,
  formatBotTextForLang,
} from '../src/i18n/translations.js';

describe('F09 & BUG-03: Bilingual AI Safety Center + Full English Bot Responses (#16, #21)', () => {
  it('replaces legacy military/brain jargon in AgentOperationsModal with bilingual AI Safety Center copy', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AgentOperationsModal.jsx'), 'utf8');
    expect(src).toContain('AI Safety Center');
    expect(src).toContain('מרכז בטיחות AI');
    expect(src).not.toContain('aria-label="מוח"');
    expect(src).toContain('isLightMode');
    expect(src).toContain("lang = 'he'");
  });

  it('translates origin cities, quick options, context pills, and bot summaries into English when lang=en', () => {
    expect(getCityDisplayName('תל אביב', 'en')).toBe('Tel Aviv');
    expect(getCityDisplayName('באר שבע', 'en')).toBe('Beer Sheva');
    expect(translateOptionLabel('שנה אזור', 'en')).toBe('Change Region');
    expect(translateOptionLabel('בדיקת בטיחות ומזג אוויר לכל המסלולים', 'en')).toBe('Safety & Weather Check for All Picks');

    const pill = translateContextPill('region', { region: 'south', subRegionKeyword: 'crater' }, 'en');
    expect(pill).toBe('Makhtesh Ramon & Craters');

    const enSummary = formatBotTextForLang(
      {
        id: 'bot-1',
        text: 'הנה 2 המלצות במכתש רמון',
        proposals: [{ name: 'הר רמון', name_en: 'Mount Ramon' }],
      },
      'en'
    );
    expect(enSummary).toContain('Mount Ramon');
    expect(enSummary).not.toMatch(/[\u0590-\u05FF]/);
  });
});
