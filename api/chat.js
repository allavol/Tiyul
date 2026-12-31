/**
 * api/chat.js — Grounded Hybrid AI Narration Endpoint (Vercel Node.js Fluid Compute Function)
 *
 * Strictly zero-hallucination design ($0 Free Tier — Gemini Flash-Lite or Groq):
 * - NEVER selects sites or overrides safety/geofence/What-If rules.
 * - Receives ONLY the 1–3 verified Green-Line sites already selected by the deterministic engine.
 * - Produces either a concise comparative intro (`mode: "intro"`) or answers a grounded follow-up
 *   question about those shown sites (`mode: "followup"`).
 * - If no free API key is configured, returns `{ ok: false, fallback: true }` cleanly so the client
 *   falls back to deterministic copy with zero user-facing errors.
 */

const MAX_QUERY_CHARS = 320;
const MAX_PROPOSALS = 3;
const LLM_TIMEOUT_MS = 4500;

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/tiyuli\.vercel\.app$/i,
  /^https:\/\/[a-z0-9-]+\.vercel\.app$/i,
  /^https:\/\/allavol\.github\.io$/i,
  /^http:\/\/localhost(?::\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(?::\d+)?$/i,
];

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function isAllowedOrigin(origin) {
  if (!origin) return true; // Same-origin or server-to-server check
  return ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

function sanitizeSiteForPrompt(site, lang) {
  const name = String((lang === 'en' ? site.name_en || site.name : site.name) || '').slice(0, 90);
  const region = String(site.region || '').slice(0, 60);
  const entryFee = String(site.entry_fee || (lang === 'en' ? 'Free entry' : 'כניסה חינם')).slice(0, 80);
  const description = String((lang === 'en' ? site.description_en || site.description : site.description) || '').slice(0, 240);
  const vulnerabilities = Array.isArray(site.vulnerabilities)
    ? site.vulnerabilities.slice(0, 4).map((v) => String(v).slice(0, 80))
    : [];
  const temp = site.weather?.temp ? String(site.weather.temp).slice(0, 16) : null;
  const condition = site.weather?.condition ? String(site.weather.condition).slice(0, 40) : null;

  return {
    name,
    region,
    min_age: Number.isFinite(Number(site.min_age)) ? Number(site.min_age) : 0,
    stroller_accessible: Boolean(site.stroller_accessible),
    entry_fee: entryFee,
    description,
    vulnerabilities,
    ...(temp || condition ? { weather: [temp, condition].filter(Boolean).join(' ') } : {}),
  };
}

export function buildGroundedPrompts({ mode = 'intro', query = '', lang = 'he', proposals = [], state = {} }) {
  const isEn = lang === 'en';
  const safeSites = proposals.slice(0, MAX_PROPOSALS).map((s) => sanitizeSiteForPrompt(s, lang));
  const contextLine = [
    state.timingLabel ? `Timing: ${String(state.timingLabel).slice(0, 40)}` : null,
    state.regionLabel ? `Region: ${String(state.regionLabel).slice(0, 50)}` : null,
    state.minAgeLabel ? `Ages: ${String(state.minAgeLabel).slice(0, 50)}` : null,
    state.featureLabel ? `Style: ${String(state.featureLabel).slice(0, 50)}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  if (mode === 'followup') {
    const systemPrompt = isEn
      ? [
          'You are Tiyuli, a warm, practical Israeli family hiking guide.',
          'Answer the user’s follow-up question in 2–3 concise sentences in English ONLY.',
          'Use ONLY the verified JSON facts below for the currently shown trails. Never invent new sites, never claim a paid park is free, and respect every min_age, stroller_accessible, and vulnerability warning.',
          'Do not output markdown code blocks or JSON.',
        ].join(' ')
      : [
          'אתה "טיולי" — מדריך טיולים ישראלי חם, חד ופרקטי למשפחות.',
          'ענה לשאלת ההמשך של המשתמש ב-2 עד 3 משפטים קצרים וברורים בעברית בלבד.',
          'הסתמך אך ורק על הנתונים המאומתים של המסלולים המוצגים למטה. לעולם אל תמציא מסלולים או אתרים נוספים, לעולם אל תהפוך אתר בתשלום לחינם, וכבד כל הגבלת גיל, עגלות, איסור רחצה או שעות סגירה.',
          'אל תחזיר JSON או בלוקים של קוד.',
        ].join(' ');

    const userPrompt = `User follow-up question: "${String(query).slice(0, MAX_QUERY_CHARS)}"\nContext: ${contextLine || 'General'}\nVerified shown trails JSON:\n${JSON.stringify(safeSites)}`;
    return { systemPrompt, userPrompt };
  }

  // Default: mode === 'intro'
  const systemPrompt = isEn
    ? [
        'You are Tiyuli, a warm, concise Israeli family hiking guide.',
        'Write 2 short, natural sentences in English ONLY introducing and contrasting the verified trails below for the user’s exact request and weather.',
        'Mention at least one trail by its exact name. Use ONLY the verified JSON facts below—never invent trails, never claim a paid site is free, and highlight key tradeoffs (shade, strollers, fees, or reservation/Saturday-only notes) when relevant.',
        'Do not output bullet lists, JSON, or markdown code blocks.',
      ].join(' ')
    : [
        'אתה "טיולי" — מדריך טיולים ישראלי חם, חד ותמציתי למשפחות.',
        'כתוב 2 משפטים קצרים וטבעיים בעברית בלבד שמציגים ומשווים בקצרה בין המסלולים המאומתים שלמטה לפי הבקשה והתחזית של המשתמש.',
        'הזכר לפחות מסלול אחד בשמו המדויק. הסתמך אך ורק על העובדות שב-JSON שלמטה — לעולם אל תמציא אתרים, לעולם אל תטען שאתר בתשלום הוא חינם, וציין בקצרה הבדל שימושי (עגלות, מים/צל, חינם מול מטמון, או תיאום מראש).',
        'אל תחזיר רשימת תבליטים ארוכה, JSON או קוד.',
      ].join(' ');

  const userPrompt = `User request: "${String(query).slice(0, MAX_QUERY_CHARS)}"\nContext: ${contextLine || 'General'}\nVerified trails JSON:\n${JSON.stringify(safeSites)}`;
  return { systemPrompt, userPrompt };
}

async function callGeminiFreeTier({ apiKey, systemPrompt, userPrompt, fetchFn = fetch }) {
  const model = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 220,
      },
    }),
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p?.text || '')
    .join('')
    .trim();
  return { text: text || null, provider: `gemini:${model}` };
}

async function callGroqFreeTier({ apiKey, systemPrompt, userPrompt, fetchFn = fetch }) {
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const res = await fetchFn('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.35,
      max_tokens: 220,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Groq HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  return { text: text || null, provider: `groq:${model}` };
}

export async function handleChatRequest(request, { env = process.env, fetchFn = fetch } = {}) {
  const origin = request.headers.get('origin') || '';
  if (!isAllowedOrigin(origin)) {
    return jsonResponse({ ok: false, fallback: true, reason: 'forbidden_origin' }, 403);
  }

  const geminiKey = (env.GEMINI_API_KEY || '').trim();
  const groqKey = (env.GROQ_API_KEY || '').trim();
  if (!geminiKey && !groqKey) {
    return jsonResponse({ ok: false, fallback: true, reason: 'unconfigured' }, 200);
  }

  let body;
  try {
    const raw = await request.text();
    if (!raw || raw.length > 14000) {
      return jsonResponse({ ok: false, fallback: true, reason: 'payload_too_large' }, 400);
    }
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ ok: false, fallback: true, reason: 'invalid_json' }, 400);
  }

  const mode = body?.mode === 'followup' ? 'followup' : 'intro';
  const lang = body?.lang === 'en' ? 'en' : 'he';
  const query = typeof body?.query === 'string' ? body.query.trim() : '';
  const proposals = Array.isArray(body?.proposals) ? body.proposals : [];
  const state = body?.state && typeof body.state === 'object' ? body.state : {};

  if (!query || proposals.length === 0) {
    return jsonResponse({ ok: false, fallback: true, reason: 'missing_context' }, 400);
  }

  const { systemPrompt, userPrompt } = buildGroundedPrompts({ mode, query, lang, proposals, state });

  try {
    const result = geminiKey
      ? await callGeminiFreeTier({ apiKey: geminiKey, systemPrompt, userPrompt, fetchFn })
      : await callGroqFreeTier({ apiKey: groqKey, systemPrompt, userPrompt, fetchFn });

    if (!result?.text) {
      return jsonResponse({ ok: false, fallback: true, reason: 'empty_output' }, 200);
    }

    return jsonResponse({
      ok: true,
      text: result.text,
      provider: result.provider,
      mode,
    });
  } catch (err) {
    console.error('[api/chat] Upstream LLM fallback:', err?.message || err);
    return jsonResponse({ ok: false, fallback: true, reason: 'upstream_error' }, 200);
  }
}

export async function GET() {
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const hasGroq = Boolean((process.env.GROQ_API_KEY || '').trim());
  return jsonResponse({
    ok: true,
    configured: hasGemini || hasGroq,
    provider: hasGemini ? 'gemini' : hasGroq ? 'groq' : 'none',
  });
}

export async function POST(request) {
  return handleChatRequest(request);
}
