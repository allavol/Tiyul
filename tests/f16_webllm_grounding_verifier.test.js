import { describe, it, expect } from 'vitest';
import {
  AgentWebLLMService,
  shouldBypassWebLLM,
  verifyGroundedNarration,
} from '../src/services/agent/AgentWebLLMService.js';

const SAMPLE_PROPOSALS = [
  {
    id: 102,
    name: 'גן לאומי מצדה',
    name_en: 'Masada National Park',
    min_age: 4,
    entry_fee: 'בתשלום (מנוי מטמון)',
    weather: { temp: '24°C' },
  },
  {
    id: 103,
    name: 'שמורת טבע עין גדי',
    name_en: 'Ein Gedi Nature Reserve',
    min_age: 4,
    entry_fee: 'בתשלום (מנוי מטמון)',
    weather: { temp: '25°C' },
  },
];

describe('Phase 4 WebLLM (Qwen2.5-0.5B-Instruct): Silent WebGPU Gate, Safety Bypass & Zero-Hallucination Verifier', () => {
  it('gracefully reports unsupported in Node / non-WebGPU environments and falls back instantly in 0ms', async () => {
    expect(AgentWebLLMService.isWebGPUSupported()).toBe(false);
    expect(AgentWebLLMService.ensureWarmup()).toBe('unsupported');

    const res = await AgentWebLLMService.verbalizeGroundedProposals({
      userQuery: 'טיול בדרום מחר',
      proposals: SAMPLE_PROPOSALS,
      lang: 'he',
      fallbackText: 'תשובה מאומתת דטרמיניסטית',
    });
    expect(res.usedWebLLM).toBe(false);
    expect(res.text).toBe('תשובה מאומתת דטרמיניסטית');
  });

  it('strictly bypasses WebLLM for SOS emergencies, flood/What-If crisis alerts, and empty-proposal refusals', () => {
    expect(shouldBypassWebLLM({ proposals: [], text: 'בחו"ל' })).toBe(true);
    expect(shouldBypassWebLLM({ proposals: SAMPLE_PROPOSALS, text: '🚨 מצב חירום SOS חייגו 100 ו-101' })).toBe(true);
    expect(shouldBypassWebLLM({ proposals: SAMPLE_PROPOSALS, toolActivity: '🚨 תרחיש What-If זוהה' })).toBe(true);
    expect(shouldBypassWebLLM({ proposals: SAMPLE_PROPOSALS, text: 'מצאתי עבורכם 2 מסלולים נהדרים בדרום.' })).toBe(false);
  });

  it('accepts faithful grounded summaries in Hebrew and English', () => {
    const okHe = verifyGroundedNarration(
      'ליום נעים מחר בדרום, בחרתי עבורכם את גן לאומי מצדה ושמורת טבע עין גדי — שניהם מתאימים לגיל 4+ ובכניסה בתשלום.',
      { proposals: SAMPLE_PROPOSALS, lang: 'he' }
    );
    expect(okHe.valid).toBe(true);

    const okEn = verifyGroundedNarration(
      'For tomorrow in Southern Israel, Masada National Park and Ein Gedi Nature Reserve are both great 4+ paid INPA parks with mild weather.',
      { proposals: SAMPLE_PROPOSALS, lang: 'en' }
    );
    expect(okEn.valid).toBe(true);
  });

  it('rejects hallucinated sites, language bleed, paid-vs-free contradictions, and foreign mentions', () => {
    // 1. Invented site not in proposals
    const invented = verifyGroundedNarration(
      'I recommend hiking the Grand Canyon or Petra tomorrow for an unforgettable family day.',
      { proposals: SAMPLE_PROPOSALS, lang: 'en' }
    );
    expect(invented.valid).toBe(false);
    expect(invented.reason).toBe('missing_grounded_site_reference');

    // 2. Hebrew bleed inside English response
    const bleed = verifyGroundedNarration(
      'Masada National Park (מצדה) is ready for your family hike tomorrow.',
      { proposals: SAMPLE_PROPOSALS, lang: 'en' }
    );
    expect(bleed.valid).toBe(false);
    expect(bleed.reason).toBe('hebrew_bleed_in_en');

    // 3. Calling paid INPA sites free
    const feeLie = verifyGroundedNarration(
      'Masada National Park is a wonderful free entry trail for kids age 4+.',
      { proposals: SAMPLE_PROPOSALS, lang: 'en' }
    );
    expect(feeLie.valid).toBe(false);
    expect(feeLie.reason).toBe('paid_fee_contradiction');

    // 4. Forbidden foreign / out-of-scope term
    const abroad = verifyGroundedNarration(
      'Masada National Park feels just like Rome or Greece on a sunny day.',
      { proposals: SAMPLE_PROPOSALS, lang: 'en' }
    );
    expect(abroad.valid).toBe(false);
    expect(abroad.reason).toContain('forbidden_term');
  });
});
