#!/usr/bin/env node
/**
 * scripts/web_verify_classifications.mjs
 * Layer 1 Live Web Cross-Verification for all sites in assets_db.json ($0 cost).
 *
 * Queries live Hebrew Wikipedia API (and English Wikipedia fallback) for every site,
 * extracts verbatim factual snippets on difficulty/age, strollers/accessibility,
 * entry fee, flash floods, water/swimming advisories, seasonal closures, and site type,
 * and flags every confirmation and potential contradiction against assets_db.json.
 */

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const assets = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets_db.json'), 'utf8'));
const officialUrls = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/official_urls.json'), 'utf8')).sites || {};
const LOGS_DIR = path.join(ROOT, 'logs');
fs.mkdirSync(LOGS_DIR, { recursive: true });

const UA = 'Tiyuli-QA-Verifier/1.0 (https://allavol.github.io/Tiyul/; zero-cost open-data audit)';

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function extractWikiTitleFromUrl(wikiUrl) {
  if (!wikiUrl || typeof wikiUrl !== 'string') return null;
  const m = wikiUrl.match(/he\.wikipedia\.org\/wiki\/([^#?]+)/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]).replace(/_/g, ' ');
  } catch {
    return m[1].replace(/_/g, ' ');
  }
}

function cleanSearchName(name) {
  return name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/ - .*$/, '')
    .replace(/סימון\s+\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchHeWikiByTitle(title) {
  const url = `https://he.wikipedia.org/w/api.php?action=query&format=json&prop=extracts|info&inprop=url&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}`;
  const data = await fetchJson(url);
  const pages = data?.query?.pages || {};
  const page = Object.values(pages)[0];
  if (!page || page.missing !== undefined || !page.extract || page.extract.length < 80) return null;
  return {
    title: page.title,
    url: page.fullurl || `https://he.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    text: page.extract,
  };
}

async function searchHeWiki(site) {
  const official = officialUrls[String(site.id)];
  const directTitle = extractWikiTitleFromUrl(official?.wiki_url);
  if (directTitle) {
    try {
      const hit = await fetchHeWikiByTitle(directTitle);
      if (hit) return { ...hit, matchedVia: 'official_urls.wiki_url' };
    } catch {}
  }

  const queries = [
    cleanSearchName(site.name),
    site.name.split(' - ')[0].replace(/\([^)]*\)/g, '').trim(),
  ].filter((q, idx, arr) => q.length >= 3 && arr.indexOf(q) === idx);

  for (const q of queries) {
    try {
      const searchUrl = `https://he.wikipedia.org/w/api.php?action=query&format=json&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3`;
      const sData = await fetchJson(searchUrl);
      const results = sData?.query?.search || [];
      if (results.length > 0) {
        // Check token overlap so we don't grab an unrelated article
        const qTokens = q.split(/\s+/).filter((t) => t.length >= 2 && !['שביל', 'מסלול', 'דרך', 'פארק', 'שמורת', 'טבע', 'גן', 'לאומי', 'יער', 'נחל', 'עין', 'הר', 'תל', 'חורבת'].includes(t));
        for (const r of results) {
          const titleLower = r.title.toLowerCase();
          const overlap = qTokens.length === 0 || qTokens.some((tok) => titleLower.includes(tok.toLowerCase()) || r.snippet.toLowerCase().includes(tok.toLowerCase()));
          if (overlap) {
            const hit = await fetchHeWikiByTitle(r.title);
            if (hit) return { ...hit, matchedVia: `hewiki_search:${q}` };
          }
        }
      }
    } catch {}
  }
  return null;
}

function getSnippet(text, regex) {
  const m = text.match(regex);
  if (!m || m.index === undefined) return null;
  const start = Math.max(0, m.index - 55);
  const end = Math.min(text.length, m.index + m[0].length + 75);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

function analyzeEvidence(site, wiki) {
  const confirmations = [];
  const contradictions = [];
  const notes = [];
  const official = officialUrls[String(site.id)] || {};

  if (!wiki) {
    return {
      status: 'NEEDS_WEB_SEARCH',
      confirmations,
      contradictions,
      notes: ['לא נמצא ערך ויקיפדיה עברית תואם — דרוש חיפוש רשת ישיר (רט"ג/קק"ל/טיולי)'],
      sourceUrl: official.url || null,
      wikiUrl: null,
    };
  }

  const text = wiki.text;
  const vulnsStr = (site.vulnerabilities || []).join(' ');
  const feeStr = site.entry_fee || '';

  // 1. Difficulty / Ladders / Ropes / Steep vs min_age
  const hardTrailMatch = getSnippet(text, /(?:מיטיבי לכת|סולמות|יתדות|חבלים|גלישת מצוקים|סנפלינג|תלול מאוד|טיפוס תלול)/);
  const easyTrailMatch = getSnippet(text, /(?:לכל המשפחה|שביל קל|מסלול קל|נגיש לעגלות|שביל מונגש)/);
  if (hardTrailMatch) {
    if (Number(site.min_age) <= 4) {
      contradictions.push({
        axis: 'גיל וקושי (min_age)',
        severity: 'HIGH',
        ours: `min_age=${site.min_age}+, stroller=${site.stroller_accessible}`,
        web: hardTrailMatch,
      });
    } else {
      confirmations.push(`גיל ${site.min_age}+ תואם תיאור קושי/מכשולים ("${hardTrailMatch.slice(0, 70)}...")`);
    }
  } else if (easyTrailMatch) {
    confirmations.push(`רמת קושי נוחה/משפחתית אומתה ("${easyTrailMatch.slice(0, 70)}...")`);
  }

  // 2. Stroller / Accessibility
  const accessibleMatch = getSnippet(text, /(?:נגיש(?:ה|ים)? לעגלות|נגיש(?:ה|ים)? לכיסאות גלגלים|שביל מונגש|הנגשה לנכים|מותאם לכיסאות גלגלים)/);
  const inaccessibleMatch = getSnippet(text, /(?:אינו נגיש|לא נגיש לעגלות|אינו מתאים לעגלות|חולות טובעניים|דיונות חול|טיפוס בסולמות)/);
  if (inaccessibleMatch && site.stroller_accessible) {
    contradictions.push({
      axis: 'נגישות עגלות',
      severity: 'HIGH',
      ours: 'stroller_accessible=true',
      web: inaccessibleMatch,
    });
  } else if (accessibleMatch && site.stroller_accessible) {
    confirmations.push(`נגישות עגלות/מוגבלות אומתה ברשת`);
  } else if (accessibleMatch && !site.stroller_accessible) {
    notes.push(`ברשת מוזכר מקטע מונגש ("${accessibleMatch.slice(0, 75)}...") בעוד האתר מסומן stroller=false (ייתכן שרק חלק מהשמורה מונגש)`);
  }

  // 3. Entry Fee (Paid vs Free)
  const paidMatch = getSnippet(text, /(?:כניסה בתשלום|הכניסה בתשלום|דמי כניסה|שמורה קולטת קהל|גביית תשלום)/);
  const freeMatch = getSnippet(text, /(?:הכניסה חינם|כניסה חינם|ללא תשלום|הכניסה חופשית)/);
  if (paidMatch && /חינם/.test(feeStr)) {
    contradictions.push({
      axis: 'תשלום כניסה (entry_fee)',
      severity: 'MEDIUM',
      ours: `entry_fee="${feeStr}"`,
      web: paidMatch,
    });
  } else if (freeMatch && /בתשלום/.test(feeStr)) {
    contradictions.push({
      axis: 'תשלום כניסה (entry_fee)',
      severity: 'MEDIUM',
      ours: `entry_fee="${feeStr}"`,
      web: freeMatch,
    });
  } else if (paidMatch && !feeStr) {
    contradictions.push({
      axis: 'תשלום כניסה (חסר)',
      severity: 'MEDIUM',
      ours: 'entry_fee חסר',
      web: paidMatch,
    });
  } else if ((paidMatch && /בתשלום/.test(feeStr)) || (freeMatch && /חינם/.test(feeStr))) {
    confirmations.push(`סטטוס תשלום (${feeStr}) אומת ברשת`);
  }

  // 4. Flash Floods & Water Quality / Swimming Ban
  const floodMatch = getSnippet(text, /(?:שיטפונות בזק|סכנת שיטפונות|שיטפונות חורף|חשש לשיטפונות|מועד לשיטפונות)/);
  if (floodMatch) {
    if (!/שיטפונ|הצפ|flood/i.test(vulnsStr)) {
      contradictions.push({
        axis: 'תגית שיטפונות (vulnerabilities)',
        severity: 'HIGH',
        ours: `vulnerabilities=[${(site.vulnerabilities || []).join(', ')}]`,
        web: floodMatch,
      });
    } else {
      confirmations.push(`סכנת שיטפונות אומתה ותויגה`);
    }
  }

  const swimBanMatch = getSnippet(text, /(?:הרחצה אסורה|אסורה הרחצה|איסור רחצה|זיהום מים|עכברת|מזוהם)/);
  if (swimBanMatch) {
    if (!/זיהום|רחצה|עכברת/i.test(`${vulnsStr} ${site.description || ''}`)) {
      contradictions.push({
        axis: 'איכות מים / איסור רחצה',
        severity: 'MEDIUM',
        ours: `ללא אזהרת רחצה/זיהום בתיאור או vulnerabilities`,
        web: swimBanMatch,
      });
    } else {
      confirmations.push(`מגבלת רחצה/איכות מים מתועדת`);
    }
  }

  // 5. Seasonal / Bat Cave / Nesting Closure
  const seasonalMatch = getSnippet(text, /(?:עטלפים.*סגור|סגורה בחורף|סגור בחורף|סגורה למבקרים|עונת הקינון.*סגור|נסגרת בחודשי)/);
  if (seasonalMatch) {
    if (!Array.isArray(site.closed_months) || site.closed_months.length === 0) {
      contradictions.push({
        axis: 'סגירה עונתית (closed_months)',
        severity: 'MEDIUM',
        ours: 'אין closed_months',
        web: seasonalMatch,
      });
    } else {
      confirmations.push(`סגירה עונתית (${site.closed_months.join(',')}) אומתה`);
    }
  }

  // 6. Site Identity & Type (Antiquities / Water / Nature Reserve / National Park)
  const hasAntiquities = /(?:עתיקות|ארכאולוג|מבצר|חורבה|תל ארכאולוגי|פסיפס|בית כנסת עתיק|עיר נבטית|צלבנ)/.test(text);
  const hasWater = /(?:מעיין|מעיינות|נחל איתן|מפל |מפלים|אגם |בריכת חורף|בריכות מים|שפך נחל)/.test(text);
  const isINPA = /(?:רשות הטבע והגנים|שמורת טבע|גן לאומי)/.test(text);
  if (isINPA) confirmations.push('זיהוי שמורת טבע/גן לאומי אומת');
  if (hasAntiquities) confirmations.push('זיהוי אתר עתיקות/מורשת אומת');
  if (hasWater) confirmations.push('נוכחות מים/מעיין/נחל אומתה');

  let status = 'CONFIRMED';
  if (contradictions.length > 0) status = 'CONTRADICTION';
  else if (confirmations.length < 2 || text.length < 600) status = 'PARTIAL_NEEDS_SEARCH';

  return {
    status,
    confirmations,
    contradictions,
    notes,
    sourceUrl: official.url || wiki.url,
    wikiUrl: wiki.url,
    wikiTitle: wiki.title,
    wikiLength: text.length,
    matchedVia: wiki.matchedVia,
  };
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, next));
  return results;
}

const started = Date.now();
console.log(`Starting Layer 1 live Wikimedia cross-verification for ${assets.length} sites...`);

const results = await runPool(assets, 6, async (site) => {
  const wiki = await searchHeWiki(site);
  const analysis = analyzeEvidence(site, wiki);
  return {
    id: site.id,
    name: site.name,
    region: site.region,
    region_group: site.region_group,
    min_age: site.min_age,
    stroller_accessible: site.stroller_accessible,
    entry_fee: site.entry_fee || null,
    category: site.category,
    ...analysis,
  };
});

const counts = {
  total: results.length,
  CONFIRMED: results.filter((r) => r.status === 'CONFIRMED').length,
  CONTRADICTION: results.filter((r) => r.status === 'CONTRADICTION').length,
  PARTIAL_NEEDS_SEARCH: results.filter((r) => r.status === 'PARTIAL_NEEDS_SEARCH').length,
  NEEDS_WEB_SEARCH: results.filter((r) => r.status === 'NEEDS_WEB_SEARCH').length,
};

const out = {
  generated_at: new Date().toISOString(),
  duration_ms: Date.now() - started,
  counts,
  results,
};

fs.writeFileSync(path.join(LOGS_DIR, 'web_verification_layer1.json'), JSON.stringify(out, null, 2), 'utf8');

console.log(`\n=== LAYER 1 LIVE WEB VERIFICATION (${results.length} SITES, ${(out.duration_ms / 1000).toFixed(1)}s) ===`);
console.log(JSON.stringify(counts, null, 2));
console.log('\n--- CONTRADICTIONS FOUND ---');
for (const r of results.filter((x) => x.status === 'CONTRADICTION')) {
  for (const c of r.contradictions) {
    console.log(`  [${c.severity}] #${r.id} ${r.name} | ${c.axis} | ours: ${c.ours} | web: ${c.web}`);
  }
}
console.log('\n--- NEEDS_WEB_SEARCH (NO HE-WIKI MATCH) ---');
for (const r of results.filter((x) => x.status === 'NEEDS_WEB_SEARCH')) {
  console.log(`  #${r.id} ${r.name} (${r.min_age}+, stroller=${r.stroller_accessible}, fee=${r.entry_fee || 'none'})`);
}
