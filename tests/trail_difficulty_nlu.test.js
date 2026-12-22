import { describe, it, expect } from 'vitest';
import { extractParameters, isInScope, normalizeEnglishHikingTerms, parseAgeFromText } from '../src/services/agent/AgentNLUParser.js';
import { AgentBotService } from '../src/services/AgentBotService.js';

describe('BUG-07 (#25): Trail Difficulty, Age 10-15 Affinity, Conflicts & Free-Form English NLU', () => {
  it('recognizes explicit Hebrew difficulty words: קל, בינוני, קשה', () => {
    const easy = extractParameters('מחפש מסלול קל בצפון למחר', {});
    expect(easy.difficultyLevel).toBe('easy');
    expect(easy.minAge).toBe(0);
    expect(easy.feature).toBe('stroller');

    const moderate = extractParameters('מחפש מסלול ברמת קושי בינונית בצפון למחר', {});
    expect(moderate.difficultyLevel).toBe('moderate');
    expect(moderate.minAge).toBe(7);
    expect(moderate.feature).toBe('any');

    const hard = extractParameters('מחפש מסלול קשה בדרום למחר', {});
    expect(hard.difficultyLevel).toBe('hard');
    expect(hard.minAge).toBe(10);
    expect(hard.feature).toBe('adventure');
  });

  it('does NOT misclassify "פציעה קשה" or "קשה ללכת" as hard hiking difficulty', () => {
    const senior = extractParameters('טיול בצפון למחר עם סבתא שקשה ללכת לה', {});
    expect(senior.isSenior).toBe(true);
    expect(senior.minAge).toBe(0);
    expect(senior.difficultyLevel).not.toBe('hard');
  });

  it('delivers proposals immediately for explicit קל / בינוני / קשה prompts', async () => {
    const easyRes = await AgentBotService.processUserMessage('מחפש מסלול קל בצפון למחר', null);
    expect(easyRes.proposals.length).toBeGreaterThan(0);
    expect(easyRes.proposals.every((p) => p.min_age === 0)).toBe(true);

    const modRes = await AgentBotService.processUserMessage('מחפש מסלול ברמת קושי בינונית בצפון למחר', null);
    expect(modRes.proposals.length).toBeGreaterThan(0);

    const hardRes = await AgentBotService.processUserMessage('מחפש מסלול קשה בדרום למחר', null);
    expect(hardRes.proposals.length).toBeGreaterThan(0);
    expect(hardRes.proposals[0].min_age).toBeGreaterThanOrEqual(7);
  });

  it('ranks genuine adventure/cliff/ladder trails above 0+ stroller parks in South & North', async () => {
    const southHard = await AgentBotService.processUserMessage('רוצה מסלול אתגרי עם סולמות ויתדות בדרום למחר', null);
    expect(southHard.proposals.length).toBeGreaterThan(0);
    expect(southHard.proposals[0].min_age).toBeGreaterThanOrEqual(4);
    expect(southHard.proposals[0].stroller_accessible).toBeFalsy();

    const northIntense = await AgentBotService.processUserMessage('מחפש מסלול למיטיבי לכת בצפון למחר', null);
    expect(northIntense.proposals.length).toBeGreaterThan(0);
    expect(northIntense.proposals[0].min_age).toBeGreaterThanOrEqual(7);
    expect(northIntense.proposals.some((p) => p.min_age === 0)).toBe(false);
  });

  it('applies Age Affinity for ages 10 and 15 so teens get 7+/10+/4+ trails ahead of 0+ stroller parks', async () => {
    const age10Water = await AgentBotService.processUserMessage('טיול מים בצפון למחר עם ילד בן 10', null);
    expect(age10Water.state.minAge).toBe(10);
    expect(age10Water.proposals.length).toBeGreaterThan(0);
    expect(age10Water.proposals[0].min_age).toBeGreaterThanOrEqual(7);

    const age15WaterSouth = await AgentBotService.processUserMessage('טיול מים בדרום למחר עם נער בן 15', null);
    expect(age15WaterSouth.state.minAge).toBe(10);
    expect(age15WaterSouth.proposals.length).toBeGreaterThan(0);
    expect(age15WaterSouth.proposals[0].min_age).toBeGreaterThanOrEqual(4);
    expect(age15WaterSouth.proposals[0].stroller_accessible).toBeFalsy();

    const ages10And15 = await AgentBotService.processUserMessage('טיול נוף ואתגרי בצפון למחר עם ילדים בני 10 ו-15', null);
    expect(ages10And15.proposals.length).toBeGreaterThan(0);
    expect(ages10And15.proposals[0].min_age).toBeGreaterThanOrEqual(7);
    expect(ages10And15.proposals.every((p) => p.min_age >= 4)).toBe(true);
  });

  it('resolves conflict transparently when intense/hard trail is combined with a young child (age 4)', async () => {
    const res = await AgentBotService.processUserMessage('מסלול למיטיבי לכת בצפון למחר עם ילד בן 4', null);
    expect(res.state.minAge).toBe(4);
    expect(res.state.demographicConflictResolved).toBe(true);
    expect(res.state.conflictReason).toBe('young_child');
    expect(res.text).toContain('התחשבות בבטיחות');
    expect(res.proposals.length).toBeGreaterThan(0);
    expect(res.proposals.every((p) => p.min_age <= 4)).toBe(true);
  });

  it('recognizes free-form English difficulty, region, timing, and age prompts', async () => {
    const prompt = 'Looking for a hard challenging hike in the North tomorrow';
    expect(isInScope(prompt)).toBe(true);
    const normalized = normalizeEnglishHikingTerms(prompt);
    expect(normalized).toContain('מסלול קשה');
    expect(normalized).toContain('בצפון');
    expect(normalized).toContain('מחר');

    const res = await AgentBotService.processUserMessage(prompt, null);
    expect(res.proposals.length).toBeGreaterThan(0);
    expect(res.state.region).toBe('north');
    expect(res.state.difficultyLevel).toBe('hard');
    expect(res.proposals[0].min_age).toBeGreaterThanOrEqual(7);
  });

  it('BUG-09 (#28): extracts child age from Hebrew mobile typos like "ילד ב-6", "ילדה ב-8", "ילדים ב-4 ו-7" without clock-time false positives', async () => {
    expect(parseAgeFromText('טיול בשבת לרמת הגולן עם ילד ב-6')).toBe(6);
    expect(parseAgeFromText('טיול עם ילדה ב-8 בצפון')).toBe(8);
    expect(parseAgeFromText('עם ילד ב 6 במרכז')).toBe(6);
    expect(parseAgeFromText('עם ילד ב6 בדרום')).toBe(6);
    expect(parseAgeFromText('עם ילד בן-6 בצפון')).toBe(6);
    expect(parseAgeFromText('עם ילדה בת-9 בירושלים')).toBe(9);
    expect(parseAgeFromText('עם פעוט ב-3 בצפון')).toBe(3);
    expect(parseAgeFromText('עם ילדים ב-4 ו-7 בגליל')).toBe(4);
    expect(parseAgeFromText('עם נער ב-14 בדרום')).toBe(14);

    // Negative guards: clock times without child noun or with time-of-day must NOT parse as age
    expect(parseAgeFromText('יוצאים לטיול ב-6 בבוקר לצפון')).toBeNull();
    expect(parseAgeFromText('טיול בשבת לרמת הגולן ב-6 בבוקר')).toBeNull();
    expect(parseAgeFromText('הגעה ב-8:30 בבוקר')).toBeNull();

    // End-to-end bot state verification for the exact reported prompt
    const res = await AgentBotService.processUserMessage('טיול בשבת לרמת הגולן עם ילד ב-6', null);
    expect(res.state.region).toBe('golan');
    expect(res.state.minAge).toBe(4);
    expect(res.state.exactAge).toBe(6);
    expect(res.text).not.toContain('מה גיל המטייל הצעיר ביותר');
  });
});
