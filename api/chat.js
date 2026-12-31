/**
 * api/chat.js — Grounded Hybrid AI Router & Narration Endpoint (Vercel Node.js Fluid Compute Function)
 *
 * Neuro-Symbolic Zero-Hallucination Design ($0 Free Tier — Gemini Flash-Lite or Groq):
 * - `mode: "route"`: Parses natural Hebrew/English conversation (+ last 4 turns) into a strict,
 *   validated JSON intent & filter schema (replacing fragile Hebrew regex slicing).
 *   NEVER selects sites or overrides deterministic safety/geofence/What-If rules.
 * - `mode: "intro"`: Produces a concise, complete 2-sentence conversational intro grounded strictly
 *   in the 1–3 verified Green-Line sites chosen by the deterministic engine.
 * - `mode: "followup"`: Answers grounded follow-up questions about the currently shown verified trails.
 * - Graceful degradation: Returns `{ ok: false, fallback: true }` on missing key / timeout / error so
 *   the client seamlessly falls back to deterministic logic with zero user-facing failures.
 */

const MAX_QUERY_CHARS = 360;
const MAX_PROPOSALS = 3;
const MAX_HISTORY_TURNS = 4;
const LLM_TIMEOUT_MS = 6500;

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

function sanitizeHistory(history) {
  if (!Array.isArray(history) || history.length === 0) return [];
  return history
    .slice(-MAX_HISTORY_TURNS)
    .map((turn) => {
      const role = turn?.role === 'bot' || turn?.sender === 'bot' ? 'Assistant' : 'User';
      const text = String(turn?.text || '').replace(/\s+/g, ' ').trim().slice(0, 180);
      return text ? `${role}: ${text}` : null;
    })
    .filter(Boolean);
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
  const condition = site.weather?.condition || site.weather?.conditions
    ? String(site.weather.condition || site.weather.conditions).slice(0, 40)
    : null;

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

/**
 * Build prompts for `route` (structured JSON intent extraction), `intro`, or `followup`.
 */
export function buildGroundedPrompts({
  mode = 'intro',
  query = '',
  lang = 'he',
  proposals = [],
  state = {},
  history = [],
  shownSites = [],
  missingSiteName = null,
}) {
  const isEn = lang === 'en';
  const cleanHistory = sanitizeHistory(history);
  const historyBlock = cleanHistory.length > 0 ? `\nRecent conversation:\n${cleanHistory.join('\n')}` : '';

  if (mode === 'route') {
    const shownList = (Array.isArray(shownSites) ? shownSites : proposals)
      .slice(0, MAX_PROPOSALS)
      .map((s, idx) => `${idx + 1}. ${String(s?.name || '').slice(0, 70)} (${String(s?.region || '').slice(0, 40)})`)
      .filter(Boolean);

    const stateSummary = {
      region: state?.region || null,
      timing: state?.timingLabel || null,
      dayIndex: Number.isFinite(Number(state?.dayIndex)) ? Number(state.dayIndex) : null,
      minAge: state?.minAge ?? null,
      feature: state?.feature || null,
      freeOnly: Boolean(state?.freeOnly),
      excludeWater: Boolean(state?.excludeWater),
      isNight: Boolean(state?.isNightOrEvening),
      hasShownProposals: shownList.length > 0,
    };

    const systemPrompt = [
      'Strict JSON Intent & Filter Extractor for "Tiyuli" (Israeli Green-Line family hiking app). Output ONE compact JSON object ONLY. OMIT all null/unset keys to stay fast!',
      'Required keys: "intent", "keepPreviousState". Optional non-null keys ONLY when present:',
      'intent: search_trails | ask_about_site | followup_question | confirm_choice | more_options | change_filter | chitchat | off_topic | unsafe_territory',
      'region: north | west_galilee | golan | upper_galilee | carmel | center | shephelah | jerusalem | south | all',
      'subRegionKeyword: "crater" | originCity: string | maxDistanceKm: int | dayOffset: 0..6 | timingLabel: string | minAge: 0..18 | stroller: bool',
      'feature: water | shade | view | adventure | stroller | dry | any',
      'concept: history | cool_haven | wildlife | sunset | picnic | stargazing | flowers | easy | senior',
      'excludeWater: bool | freeOnly: bool | isNight: bool | specificSiteName: string | selectedOrdinal: 1|2|3',
      'RULES:',
      '1. All Green-Line Israel regions (incl. Makhtesh Ramon/מכתש רמון, Negev, Eilat, Masada, Ein Gedi, Golan, Galilee, Carmel, Shephelah, Jerusalem, Center) are SAFE -> use search_trails or ask_about_site. NEVER unsafe_territory! Only Gaza, West Bank/Area A/B/C (Ein Prat, Wadi Qelt, Einot Tsukim, Gush Etzion, Hebron, Jericho, Ramallah), firing zones, or abroad -> unsafe_territory.',
      '2. Generic words (בוקר/שבת/משפחתי/פריחה/עתיקות/מבצר/תצפית/יער/קל/קרוב/מים) are NEVER specificSiteName. For מכתש רמון set region="south", subRegionKeyword="crater".',
      '3. Specific site inquiry ("מה עם חורבת חנות?", "ספר על אפולוניה", "מה המצב בתל דן?") -> intent="ask_about_site", specificSiteName="<name>".',
      '4. Question about shown trails (hasShownProposals=true: "מי מהם הכי קצר?", "מה להביא?", "יש שם צל/חניה?") -> intent="followup_question", keepPreviousState=true.',
      '5. User picks/approves a shown or named trail ("נחל ברק נשמע מצויין", "נלך על השני") -> intent="confirm_choice" with specificSiteName or selectedOrdinal.',
      '6. "עוד אפשרויות"/"משהו אחר" -> intent="more_options", keepPreviousState=true.',
      '7. Filter tweak ("קרוב יותר", "בלי מים", "חינם", "עם עגלה", "ובשבת?") -> intent="change_filter", keepPreviousState=true.',
      '8. Ages: תינוק/עגלה/לכל הגילאים => minAge=0 (stroller=true if stroller/baby). Multiple ages (4 ו-11) => pick YOUNGEST (4). 3 ילדים (no age) => minAge=4. סבתא/גיל הזהב => concept="senior", minAge=0.',
      '9. עתיקות/מבצר => feature="view", concept="history". פריחה => concept="flowers". כוכבים/לילה => isNight=true, concept="stargazing". יער/צל => feature="shade". בלי מים/יבש => excludeWater=true, feature="dry".',
      '10. Timing: היום=0, מחר=1, מחרתיים=2, שבת/סופש=2. Unrelated (recipes/politics/code) => intent="off_topic". Pure greeting => intent="chitchat".',
    ].join('\n');

    const userPrompt = [
      `Current state JSON: ${JSON.stringify(stateSummary)}`,
      shownList.length > 0 ? `Currently shown trails:\n${shownList.join('\n')}` : 'Currently shown trails: none',
      historyBlock ? historyBlock.trim() : 'Recent conversation: none',
      `Latest user message: "${String(query).slice(0, MAX_QUERY_CHARS)}"`,
      'Return ONLY the JSON object:',
    ].join('\n\n');

    return { systemPrompt, userPrompt };
  }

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
          'Answer the user’s follow-up question in 2–3 complete, concise sentences in English ONLY. End every sentence cleanly.',
          'Use ONLY the verified JSON facts below for the currently shown trails. Never invent new sites, never claim a paid park is free, and respect every min_age, stroller_accessible, and vulnerability warning.',
          'Do not output markdown code blocks or JSON.',
        ].join(' ')
      : [
          'אתה "טיולי" — מדריך טיולים ישראלי חם, חד ופרקטי למשפחות.',
          'ענה לשאלת ההמשך של המשתמש ב-2 עד 3 משפטים קצרים, מלאים וברורים בעברית בלבד (סיים כל משפט בנקודה — אל תקטע באמצע).',
          'הסתמך אך ורק על הנתונים המאומתים של המסלולים המוצגים למטה. לעולם אל תמציא מסלולים או אתרים נוספים, לעולם אל תהפוך אתר בתשלום לחינם, וכבד כל הגבלת גיל, עגלות, איסור רחצה או שעות סגירה.',
          'אל תחזיר JSON או בלוקים של קוד.',
        ].join(' ');

    const userPrompt = `User follow-up question: "${String(query).slice(0, MAX_QUERY_CHARS)}"\nContext: ${contextLine || 'General'}${historyBlock}\nVerified shown trails JSON:\n${JSON.stringify(safeSites)}`;
    return { systemPrompt, userPrompt };
  }

  // Default: mode === 'intro'
  const missingSiteHint = missingSiteName
    ? (isEn
        ? `Note: The user asked about "${String(missingSiteName).slice(0, 60)}", which is NOT yet in our verified database—politely say so in the first half-sentence, then present the verified nearby alternatives below.`
        : `שים לב: המשתמש שאל על "${String(missingSiteName).slice(0, 60)}", שעדיין לא נמצא במאגר המאומת שלנו — ציין זאת בחצי משפט טבעי וכנה, ומיד הצע את החלופות המאומתות שלמטה.`)
    : '';

  const systemPrompt = isEn
    ? [
        'You are Tiyuli, a warm, concise Israeli family hiking guide.',
        'Write 2 short, natural, COMPLETE sentences in English ONLY introducing and contrasting the verified trails below for the user’s exact request and weather. Finish every sentence cleanly.',
        'Mention at least one trail by its exact name. Use ONLY the verified JSON facts below—never invent trails, never claim a paid site is free, and highlight key tradeoffs (shade, strollers, fees, or reservation/Saturday-only notes) when relevant.',
        missingSiteHint,
        'Do not output bullet lists, JSON, or markdown code blocks.',
      ].filter(Boolean).join(' ')
    : [
        'אתה "טיולי" — מדריך טיולים ישראלי חם, חד ותמציתי למשפחות.',
        'כתוב 2 משפטים קצרים, טבעיים ומלאים בעברית בלבד שמציגים ומשווים בקצרה בין המסלולים המאומתים שלמטה לפי הבקשה והתחזית של המשתמש (סיים כל משפט בנקודה, עד 260 תווים).',
        'הזכר לפחות מסלול אחד בשמו המדויק. הסתמך אך ורק על העובדות שב-JSON שלמטה — לעולם אל תמציא אתרים, לעולם אל תטען שאתר בתשלום הוא חינם, וציין בקצרה הבדל שימושי (עגלות, מים/צל, חינם מול מטמון, או תיאום מראש).',
        missingSiteHint,
        'אל תחזיר רשימת תבליטים ארוכה, JSON או קוד.',
      ].filter(Boolean).join(' ');

  const userPrompt = `User request: "${String(query).slice(0, MAX_QUERY_CHARS)}"\nContext: ${contextLine || 'General'}${historyBlock}\nVerified trails JSON:\n${JSON.stringify(safeSites)}`;
  return { systemPrompt, userPrompt };
}

function extractJsonObject(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGeminiFreeTier({ apiKey, systemPrompt, userPrompt, expectJson = false, fetchFn = fetch }) {
  const model = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const generationConfig = expectJson
    ? {
        temperature: 0.1,
        maxOutputTokens: 240,
        responseMimeType: 'application/json',
      }
    : {
        temperature: 0.35,
        maxOutputTokens: 300,
      };

  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig,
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

async function callGroqFreeTier({ apiKey, systemPrompt, userPrompt, expectJson = false, fetchFn = fetch }) {
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const bodyPayload = {
    model,
    temperature: expectJson ? 0.1 : 0.35,
    max_tokens: 340,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };
  if (expectJson) {
    bodyPayload.response_format = { type: 'json_object' };
  }

  const res = await fetchFn('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(bodyPayload),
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
    if (!raw || raw.length > 18000) {
      return jsonResponse({ ok: false, fallback: true, reason: 'payload_too_large' }, 400);
    }
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ ok: false, fallback: true, reason: 'invalid_json' }, 400);
  }

  const mode = body?.mode === 'route' ? 'route' : body?.mode === 'followup' ? 'followup' : 'intro';
  const lang = body?.lang === 'en' ? 'en' : 'he';
  const query = typeof body?.query === 'string' ? body.query.trim() : '';
  const proposals = Array.isArray(body?.proposals) ? body.proposals : [];
  const shownSites = Array.isArray(body?.shownSites) ? body.shownSites : [];
  const history = Array.isArray(body?.history) ? body.history : [];
  const state = body?.state && typeof body.state === 'object' ? body.state : {};
  const missingSiteName = typeof body?.missingSiteName === 'string' ? body.missingSiteName.trim() : null;

  if (!query || (mode !== 'route' && proposals.length === 0)) {
    return jsonResponse({ ok: false, fallback: true, reason: 'missing_context' }, 400);
  }

  const { systemPrompt, userPrompt } = buildGroundedPrompts({
    mode,
    query,
    lang,
    proposals,
    state,
    history,
    shownSites,
    missingSiteName,
  });

  try {
    const expectJson = mode === 'route';
    const result = geminiKey
      ? await callGeminiFreeTier({ apiKey: geminiKey, systemPrompt, userPrompt, expectJson, fetchFn })
      : await callGroqFreeTier({ apiKey: groqKey, systemPrompt, userPrompt, expectJson, fetchFn });

    if (!result?.text) {
      return jsonResponse({ ok: false, fallback: true, reason: 'empty_output' }, 200);
    }

    if (mode === 'route') {
      const parsedRoute = extractJsonObject(result.text);
      if (!parsedRoute || typeof parsedRoute !== 'object' || Array.isArray(parsedRoute)) {
        return jsonResponse({ ok: false, fallback: true, reason: 'invalid_route_json' }, 200);
      }
      return jsonResponse({
        ok: true,
        route: parsedRoute,
        provider: result.provider,
        mode: 'route',
      });
    }

    return jsonResponse({
      ok: true,
      text: result.text,
      provider: result.provider,
      mode,
    });
  } catch (err) {
    const msg = String(err?.message || err || '');
    const isRateLimited = msg.includes('HTTP 429') || msg.toLowerCase().includes('quota');
    console.error('[api/chat] Upstream LLM fallback:', msg);
    return jsonResponse({ ok: false, fallback: true, reason: isRateLimited ? 'rate_limited' : 'upstream_error' }, 200);
  }
}

export async function GET() {
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const hasGroq = Boolean((process.env.GROQ_API_KEY || '').trim());
  return jsonResponse({
    ok: true,
    configured: hasGemini || hasGroq,
    provider: hasGemini ? 'gemini' : hasGroq ? 'groq' : 'none',
    modes: ['route', 'intro', 'followup'],
  });
}

export async function POST(request) {
  return handleChatRequest(request);
}
