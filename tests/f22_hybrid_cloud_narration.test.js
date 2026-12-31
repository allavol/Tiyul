import { describe, it, expect, beforeEach } from 'vitest';
import {
  AgentCloudNarrationService,
  isGroundedFollowupQuestion,
  shouldBypassCloudLLM,
  verifyCloudNarration,
} from '../src/services/agent/AgentCloudNarrationService.js';
import { handleChatRequest, buildGroundedPrompts } from '../api/chat.js';

const MOCK_PROPOSALS = [
  {
    id: 951,
    name: 'נחל השופט (פארק רמות מנשה)',
    name_en: 'Nahal HaShofet (Ramat Menashe Park)',
    region: 'רמות מנשה וחוף הכרמל',
    min_age: 0,
    stroller_accessible: true,
    entry_fee: 'כניסה חינם',
    description: 'מסלול מעגלי מוצל וסלול לעגלות לאורך פלגי מים.',
    vulnerabilities: ['איסור רחצה בבריכות רגישות'],
    weather: { temp: '24°C', condition: 'נעים' },
  },
  {
    id: 953,
    name: 'גן לאומי בית שערים',
    name_en: "Beit She'arim National Park",
    region: 'גבעות אלונים והכרמל',
    min_age: 0,
    stroller_accessible: true,
    entry_fee: 'בתשלום (מנוי מטמון)',
    description: 'מערות קבורה תת-קרקעיות קרירות מתקופת המשנה.',
    vulnerabilities: ['גן לאומי מגודר (נסגר 16:00–17:00)'],
    weather: { temp: '25°C', condition: 'נעים' },
  },
];

describe('F22: Hybrid Cloud Narration Layer (/api/chat + Zero-Hallucination Gate)', () => {
  beforeEach(() => {
    AgentCloudNarrationService.resetCooldown();
  });

  it('detects genuine grounded follow-up questions while ignoring region pivots, What-If, and pagination', () => {
    const stateWithProposals = { lastProposals: MOCK_PROPOSALS };
    expect(isGroundedFollowupQuestion('מי מהם הכי קצר להליכה?', stateWithProposals)).toBe(true);
    expect(isGroundedFollowupQuestion('מה להביא בתיק למסלול הזה?', stateWithProposals)).toBe(true);
    expect(isGroundedFollowupQuestion('מתי כדאי להגיע מחר?', stateWithProposals)).toBe(true);
    expect(isGroundedFollowupQuestion('What to pack for these trails?', stateWithProposals)).toBe(true);

    // Must NOT hijack pivots, What-If, pagination, fee lookups, or empty state
    expect(isGroundedFollowupQuestion('מה להביא בתיק?', { lastProposals: [] })).toBe(false);
    expect(isGroundedFollowupQuestion('עוד אפשרויות', stateWithProposals)).toBe(false);
    expect(isGroundedFollowupQuestion('מה אם יש שיטפון?', stateWithProposals)).toBe(false);
    expect(isGroundedFollowupQuestion('שנה לצפון למחר', stateWithProposals)).toBe(false);
    expect(isGroundedFollowupQuestion('כמה עולה כניסה?', stateWithProposals)).toBe(false);
  });

  it('strictly bypasses cloud LLM for SOS, flash floods, What-If, refusals, and single-site confirmations', () => {
    expect(shouldBypassCloudLLM({ proposals: MOCK_PROPOSALS, toolActivity: '🚨 חירום SOS 100 101', mode: 'intro' })).toBe(true);
    expect(shouldBypassCloudLLM({ proposals: MOCK_PROPOSALS, toolActivity: 'What-If סימולציית שיטפון', mode: 'intro' })).toBe(true);
    expect(shouldBypassCloudLLM({ proposals: MOCK_PROPOSALS, toolActivity: '🛡️ סירוב תקני', mode: 'intro' })).toBe(true);
    expect(shouldBypassCloudLLM({ proposals: [MOCK_PROPOSALS[0]], toolActivity: '✅ אושרה בחירת יעד', mode: 'intro' })).toBe(true);
    expect(shouldBypassCloudLLM({ proposals: MOCK_PROPOSALS, toolActivity: 'בדיקת מזג אוויר', mode: 'intro' })).toBe(false);
  });

  it('enforces Zero-Hallucination Gate: accepts grounded Hebrew/English and rejects paid lies, Area C, or foreign leaks', () => {
    const goodHe = verifyCloudNarration(
      'למחר בכרמל עם עגלה: נחל השופט נותן שביל מוצל בחינם, וגן לאומי בית שערים מציע מערות קרירות (כלול במטמון).',
      { proposals: MOCK_PROPOSALS, lang: 'he', mode: 'intro' }
    );
    expect(goodHe.valid).toBe(true);

    const hallucinatedForeign = verifyCloudNarration(
      'נחל השופט נהדר, אבל אפשר גם לטייל בפריז או בעין פרת.',
      { proposals: MOCK_PROPOSALS, lang: 'he', mode: 'intro' }
    );
    expect(hallucinatedForeign.valid).toBe(false);

    const paidLie = verifyCloudNarration(
      'גן לאומי בית שערים מציע כניסה חינם לכולם בשבת.',
      { proposals: [MOCK_PROPOSALS[1]], lang: 'he', mode: 'followup' }
    );
    expect(paidLie.valid).toBe(false);
    expect(paidLie.reason).toBe('paid_fee_contradiction');

    const englishScriptLeak = verifyCloudNarration(
      'Nahal HaShofet is great with נחל השופט.',
      { proposals: MOCK_PROPOSALS, lang: 'en', mode: 'intro' }
    );
    expect(englishScriptLeak.valid).toBe(false);
  });

  it('handles api/chat.js gracefully when unconfigured, rejects forbidden origins, and calls Gemini/Groq cleanly', async () => {
    // 1. Forbidden origin -> 403
    const badOriginReq = new Request('https://tiyuli.vercel.app/api/chat', {
      method: 'POST',
      headers: { origin: 'https://evil.example.com', 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'intro', query: 'טיול', proposals: MOCK_PROPOSALS }),
    });
    const res403 = await handleChatRequest(badOriginReq, { env: { GEMINI_API_KEY: 'test' } });
    expect(res403.status).toBe(403);

    // 2. Unconfigured env -> HTTP 200 fallback: true
    const okReq = new Request('https://tiyuli.vercel.app/api/chat', {
      method: 'POST',
      headers: { origin: 'https://tiyuli.vercel.app', 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'intro', query: 'טיול עגלות בכרמל', lang: 'he', proposals: MOCK_PROPOSALS }),
    });
    const resUnconf = await handleChatRequest(okReq, { env: {} });
    const dataUnconf = await resUnconf.json();
    expect(resUnconf.status).toBe(200);
    expect(dataUnconf.fallback).toBe(true);
    expect(dataUnconf.reason).toBe('unconfigured');

    // 3. Mock Gemini Free Tier response -> passes through cleanly
    const mockGeminiFetch = async (url, init) => {
      expect(url).toContain('generativelanguage.googleapis.com');
      expect(init.headers['x-goog-api-key']).toBe('mock-gemini-key');
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: 'למחר בכרמל עם עגלה: נחל השופט מציע שביל מים מוצל בכניסה חינם, וגן לאומי בית שערים נותן מפלט מערות קריר (מטמון).',
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const reqGemini = new Request('https://tiyuli.vercel.app/api/chat', {
      method: 'POST',
      headers: { origin: 'https://tiyuli.vercel.app', 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'intro', query: 'טיול עגלות בכרמל', lang: 'he', proposals: MOCK_PROPOSALS }),
    });
    const resGemini = await handleChatRequest(reqGemini, {
      env: { GEMINI_API_KEY: 'mock-gemini-key' },
      fetchFn: mockGeminiFetch,
    });
    const dataGemini = await resGemini.json();
    expect(dataGemini.ok).toBe(true);
    expect(dataGemini.provider).toContain('gemini:');
    expect(dataGemini.text).toContain('נחל השופט');

    // 4. Client service integrates with mock endpoint & sets cooldown on static 404 host
    const clientOk = await AgentCloudNarrationService.requestCloudNarration({
      mode: 'intro',
      query: 'טיול עגלות בכרמל',
      proposals: MOCK_PROPOSALS,
      lang: 'he',
      fallbackText: 'fallback',
      fetchFn: async () => new Response(JSON.stringify(dataGemini), { status: 200 }),
    });
    expect(clientOk.usedCloudLLM).toBe(true);
    expect(clientOk.text).toContain('נחל השופט');

    const client404 = await AgentCloudNarrationService.requestCloudNarration({
      mode: 'intro',
      query: 'טיול עגלות בכרמל',
      proposals: MOCK_PROPOSALS,
      lang: 'he',
      fallbackText: 'deterministic fallback',
      fetchFn: async () => new Response('Not Found', { status: 404 }),
    });
    expect(client404.usedCloudLLM).toBe(false);
    expect(client404.text).toBe('deterministic fallback');
    expect(AgentCloudNarrationService.isTemporarilyDisabled()).toBe(true);

    // 5. Prompts strictly ground only the provided trails
    const { systemPrompt, userPrompt } = buildGroundedPrompts({
      mode: 'followup',
      query: 'מה להביא בתיק?',
      lang: 'he',
      proposals: MOCK_PROPOSALS,
    });
    expect(systemPrompt).toContain('טיולי');
    expect(userPrompt).toContain('נחל השופט');
  });
});
