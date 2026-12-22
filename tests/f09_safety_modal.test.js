import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  getCityDisplayName,
  translateOptionLabel,
  translateContextPill,
  formatBotTextForLang,
  formatUserTextForLang,
} from '../src/i18n/translations.js';
import { generateClarificationResponse } from '../src/services/agent/AgentRulesEngine.js';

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

  it('BUG-08 (#27): zero Hebrew bleed across ALL clarification prompts, quick-reply options, timing pills & clicked user bubbles in EN mode', () => {
    const hebrewRegex = /[\u0590-\u05FF]/;
    const fields = ['region', 'timing', 'minAge', 'feature'];
    const botPrompts = new Set();

    for (const field of fields) {
      const clar = generateClarificationResponse(field, {}, [field]);
      const enText = formatBotTextForLang({ id: `bot-${field}`, text: clar.text, proposals: [] }, 'en');
      expect(enText).not.toMatch(hebrewRegex);
      botPrompts.add(enText);

      for (const opt of clar.options) {
        const enLabel = translateOptionLabel(opt.label, 'en');
        expect(enLabel, `Option label "${opt.label}" leaked Hebrew`).not.toMatch(hebrewRegex);
        const enUserBubble = formatUserTextForLang({ text: opt.value }, 'en');
        expect(enUserBubble, `User bubble "${opt.value}" leaked Hebrew`).not.toMatch(hebrewRegex);
      }
    }
    expect(botPrompts.size).toBe(4);
    expect(translateContextPill('timing', { timing: 'day_after' }, 'en')).toBe('In 2 Days');
    expect(translateOptionLabel('🏛️ השפלה (שפלת יהודה)', 'en')).toBe('Judean Lowlands (Shephelah)');
  });
});
