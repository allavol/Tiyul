/**
 * translations.js — Lightweight $0 Bilingual Localization (Hebrew RTL <-> English LTR)
 *
 * Implements MOD-01 / EP-01.1 (D-014):
 * - Native Hebrew RTL ('he', dir='rtl') default for Israeli families
 * - Instant English LTR ('en', dir='ltr') toggle + `?lang=en` deep-link for LinkedIn evaluators
 */

export const LANG_STORAGE_KEY = 'tiyuli_lang';

export const TRANSLATIONS = {
  he: {
    brandTitle: 'לאן נטייל?',
    sitesCountSuffix: 'אתרים',
    langToggleLabel: 'EN',
    langToggleTitle: 'Switch interface to English (LTR)',
    originPrefix: 'מ',
    originTitle: 'נקודת מוצא לחישוב זמני נסיעה ועומסי פקקים',
    allRegions: 'כל האזורים',
    regionNorth: '🌲 צפון וגליל',
    regionHaifaCarmel: '⛰️ חיפה והכרמל',
    regionCenter: '🌾 מרכז ושרון',
    regionJerusalem: '🕍 ירושלים וההר',
    regionShephelah: '🏛️ השפלה',
    regionSouth: '☀️ דרום ונגב',
    allCategories: 'כל סוגי הטיול',
    catWater: '💧 מים ונחלים',
    catNature: '🌿 טבע וחי בר',
    catDesert: '🏜️ מדבר ונגב',
    catCoast: '🏖️ חוף וים',
    catSafeHaven: '🛡️ מקלטים בטוחים',
    allLevels: 'כל הרמות',
    lvlStroller: '🟢 קל — עגלות (0+)',
    lvlKids: '🟡 קל — ילדים (4+)',
    lvlJuniors: '🟠 בינוני — לכת (7+)',
    lvlChallenge: '🔴 מאתגר — 10+',
    outOfHorizon: '⚠️ מחוץ לתחזית',
    today: 'היום',
    daysAheadPrefix: '+',
    daysAheadSuffix: ' ימים',
    reset: 'איפוס',
    resetTitle: 'איפוס פילטרים וחיפוש',
    close: 'סגור',
    // Crisis strip & buttons
    safetyCheckTitle: 'בדוק תרחיש בטיחות',
    simFlood: 'גשם / שיטפון',
    simFloodTitle: 'סמלץ גשם כבד — הסוכן יחסום אתרי שיטפון וינתב למקלט הקרוב',
    simHeat: 'שרב קיצוני',
    simHeatTitle: 'סמלץ שרב קיצוני — הסוכן יחסום אתרים חשופים וינתב למקלט מוצל',
    safetyCenterBtn: 'מרכז בטיחות AI',
    safetyCenterTitle: 'מרכז בטיחות והחלטות AI',
    themeToggleTitle: 'החלף מצב תצוגה',
    mobileChatTitle: 'סוכן הטיולים 🧭',
    mobileChatSub: 'תכנון מסלולים מותאם אישית',
    // Map filter pills
    mapProposals: 'הצעות',
    mapAll: 'הכל',
    mapWater: 'מים',
    mapStroller: 'עגלות',
    mapSafeNow: 'בטוח כעת',
    // Site card
    wazeCta: 'נווט ב-Waze',
    whatIfBtn: 'בדיקת What-If',
    safeAltsPrefix: 'הצג',
    safeAltsSuffix: 'חלופות בטוחות באזור',
    safeAltsHeader: 'חלופות מאובטחות',
    cardDisclaimer: 'הנתונים מבוססים על מודלים ואומדנים. חובה לוודא אישור פתיחה והתרעות באתר רט״ג טרם היציאה.',
    // Chat header & composer
    chatTitle: 'סוכן הטיולים',
    semanticReady: '🧠 סמנטיקה פעילה',
    semanticLoading: '⏳ טוען מנוע סמנטי...',
    chatResetTitle: 'איפוס שיחה',
    chatMoreTitle: 'אפשרויות נוספות ובקרת איכות',
    chatDownloadJson: 'הורד יומן ולידציה (JSON)',
    chatQualityReport: 'דיווח ובקרת איכות',
    chatPlaceholder: 'כתבו בקשה חופשית... (למשל: טיול מים מחר בצפון לגיל 4)',
    chatFooter: '🌿 נתונים רשמיים מרשות הטבע והגנים (רט״ג) • פרטיות מלאה',
    chatWelcome:
      'שלום וברוכים הבאים! 🧭 אני סוכן הטיולים החכם שלכם.\n\nספרו לי: לאן תרצו לטייל ומתי? (למשל: "רוצים לטייל מחר בצפון עם ילדים קטנים בני 3, מחפשים מים").',
    // Onboarding
    obTitle: 'שלום! 👋 אני סוכן הטיולים החכם שלך',
    obSub: 'מחפש טיול? ספר לי — אני אמצא את המקום המושלם',
    obExample: 'לדוגמה:',
    obOriginQ: 'מאיפה אתם נוסעים?',
    obOriginHint: 'לחישוב זמני נסיעה',
    obCta: 'בוא נמצא טיול 🧭',
    obDismiss: 'כבר יודע, תראה לי את המפה',
    // Analytics consent pill (F06)
    consentText: 'עזרו לשפר את "לאן נטייל?" באמצעות סטטיסטיקת שימוש אנונימית (GA4, ללא מידע אישי).',
    consentAccept: 'אישור',
    consentDecline: 'לא תודה',
  },
  en: {
    brandTitle: 'Tiyuli — Where to Hike?',
    sitesCountSuffix: 'sites',
    langToggleLabel: 'עב',
    langToggleTitle: 'החלף ממשק לעברית (RTL)',
    originPrefix: 'From ',
    originTitle: 'Departure city for drive-time and traffic estimates',
    allRegions: 'All Regions',
    regionNorth: '🌲 North & Galilee',
    regionHaifaCarmel: '⛰️ Haifa & Carmel',
    regionCenter: '🌾 Center & Sharon',
    regionJerusalem: '🕍 Jerusalem Hills',
    regionShephelah: '🏛️ Judean Lowlands (Shephelah)',
    regionSouth: '☀️ South & Negev',
    allCategories: 'All Trail Types',
    catWater: '💧 Streams & Water',
    catNature: '🌿 Nature & Wildlife',
    catDesert: '🏜️ Desert & Craters',
    catCoast: '🏖️ Coast & Sea',
    catSafeHaven: '🛡️ Safe Havens',
    allLevels: 'All Ages / Levels',
    lvlStroller: '🟢 Easy — Strollers (0+)',
    lvlKids: '🟡 Easy — Young Kids (4+)',
    lvlJuniors: '🟠 Moderate — Juniors (7+)',
    lvlChallenge: '🔴 Challenging — 10+',
    outOfHorizon: '⚠️ Beyond Forecast',
    today: 'Today',
    daysAheadPrefix: '+',
    daysAheadSuffix: 'd',
    reset: 'Reset',
    resetTitle: 'Reset all filters and search',
    close: 'Close',
    // Crisis strip & buttons
    safetyCheckTitle: 'Test AI Safety Scenario (What-If)',
    simFlood: 'Flash Flood',
    simFloodTitle: 'Simulate heavy rain — AI blocks flood-prone canyons and reroutes to nearest Safe Haven',
    simHeat: 'Extreme Heat',
    simHeatTitle: 'Simulate extreme heatwave — AI blocks exposed desert trails and reroutes to shaded Safe Haven',
    safetyCenterBtn: 'AI Safety Center',
    safetyCenterTitle: 'AI Safety Decisions & Thresholds',
    themeToggleTitle: 'Toggle Light / Dark theme',
    mobileChatTitle: 'Hiking AI Agent 🧭',
    mobileChatSub: 'Personalized safe trail planner',
    // Map filter pills
    mapProposals: 'AI Picks',
    mapAll: 'All',
    mapWater: 'Water',
    mapStroller: 'Strollers',
    mapSafeNow: 'Safe Now',
    // Site card
    wazeCta: 'Navigate (Waze)',
    whatIfBtn: 'What-If Safety',
    safeAltsPrefix: 'Show',
    safeAltsSuffix: 'Safe Alternatives Nearby',
    safeAltsHeader: 'Verified Safe Alternatives',
    cardDisclaimer: 'Estimates based on live/regional weather models. Verify official INPA trail status before departure.',
    // Chat header & composer
    chatTitle: 'Hiking AI Agent',
    semanticReady: '🧠 Semantic Active',
    semanticLoading: '⏳ Loading Semantic Engine...',
    chatResetTitle: 'Reset conversation',
    chatMoreTitle: 'More options & QA audit',
    chatDownloadJson: 'Download Validation Log (JSON)',
    chatQualityReport: 'QA & Safety Report',
    chatPlaceholder: 'Ask in English or Hebrew... (e.g., Water hike in North tomorrow, age 4)',
    chatFooter: '🌿 Verified Open GIS Data (INPA / KKL / OSM) • $0 Client-Side AI',
    chatWelcome:
      'Welcome! 🧭 I am Tiyuli — an autonomous $0-cost AI hiking advisor for Israel.\n\nTry a one-tap demo prompt below or ask for a region, kids\' age, and date (Hebrew or English):',
    // Onboarding
    obTitle: 'Hi! 👋 I am your AI Hiking Advisor',
    obSub: 'Describe your trip — I match 129 verified Israeli trails with live weather & safety guardrails',
    obExample: 'Live Example:',
    obOriginQ: 'Departing from:',
    obOriginHint: 'For drive-time estimates',
    obCta: 'Start Exploring 🧭',
    obDismiss: 'Skip — show me the map',
    // Analytics consent pill (F06)
    consentText: 'Help improve Tiyuli with anonymous usage analytics (GA4, zero personal data).',
    consentAccept: 'Accept',
    consentDecline: 'Decline',
  },
};

export const DEMO_QUICK_OPTIONS = {
  he: [
    { label: 'תפתיע אותי!', value: 'תפתיע אותי עם מסלול טיול מומלץ ומותאם להיום' },
    { label: 'טיול מים בצפון למחר (גיל 4+)', value: 'אני רוצה לטייל מחר בצפון עם ילדים קטנים בני 4, מחפשים מסלול מים' },
    { label: 'מסלול במכתש רמון (4+)', value: 'בא לי מסלול במכתש' },
    { label: 'טיול עגלות מוצל בשרון (0+)', value: 'מחפשים מסלול נגיש לעגלות מוצל בשרון לתינוק 0+' },
  ],
  en: [
    { label: '🏜️ Makhtesh Ramon Crater (Age 4+)', value: 'בא לי מסלול במכתש' },
    { label: '💧 North Water Hike Tomorrow (Age 4+)', value: 'אני רוצה לטייל מחר בצפון עם ילדים קטנים בני 4, מחפשים מסלול מים' },
    { label: '👶 Shaded Stroller Trail in Center (0+)', value: 'מחפשים מסלול נגיש לעגלות מוצל בשרון לתינוק 0+' },
    { label: '✨ Surprise Safe Trip Today', value: 'תפתיע אותי עם מסלול טיול מומלץ ומותאם להיום' },
  ],
};

export const ONBOARDING_SAMPLES = {
  he: [
    { sender: 'user', text: 'טיול עם ילד בן 4 ותינוק עם עגלה, מחר בצפון 🌿' },
    { sender: 'bot', text: 'מצוין! מצאתי 3 מסלולים מתאימים לגיל 0+ ו-4+ בצפון. מזג האוויר מחר: 24°C שמשי — תנאים אידיאליים לטיול עם עגלה 👇' },
    { sender: 'bot', text: '1. שמורת תל דן — גליל עליון · עגלה-ידידותי · נחל זורם\n2. נחל עמוד — גליל תחתון · מסלול מים · גיל 4+\n3. יער ביריה — צפת · צל מלא · 0+' },
  ],
  en: [
    { sender: 'user', text: 'Family hike in North Israel tomorrow with a 4-year-old and a stroller 🌿' },
    { sender: 'bot', text: 'Found 3 safety-verified trails for ages 0+ & 4+ in the North. Tomorrow: 24°C sunny — ideal for strollers 👇' },
    { sender: 'bot', text: '1. Tel Dan Reserve — Upper Galilee · Stroller Accessible · Flowing Stream\n2. Ein Afek — Shaded Boardwalk · 0+\n3. Biriya Forest — Safed · Full Shade · 0+' },
  ],
};

export function getInitialLang(searchStr, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const query = typeof searchStr === 'string'
      ? searchStr
      : (typeof window !== 'undefined' ? window.location.search : '');
    const params = new URLSearchParams(query);
    const urlLang = (params.get('lang') || '').toLowerCase();
    if (urlLang === 'en' || urlLang === 'he') return urlLang;

    const stored = storage?.getItem?.(LANG_STORAGE_KEY);
    if (stored === 'en' || stored === 'he') return stored;
  } catch {
    // Ignore storage/URL errors
  }
  return 'he';
}

export function setStoredLang(lang, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const normalized = lang === 'en' ? 'en' : 'he';
  try {
    storage?.setItem?.(LANG_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

export function applyDocumentLang(lang) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const isEn = lang === 'en';
  document.documentElement.lang = isEn ? 'en' : 'he';
  document.documentElement.dir = isEn ? 'ltr' : 'rtl';
}

export function t(lang, key) {
  const dict = TRANSLATIONS[lang === 'en' ? 'en' : 'he'] || TRANSLATIONS.he;
  return dict[key] ?? TRANSLATIONS.he[key] ?? key;
}

export function getAssetDisplayName(asset, lang = 'he') {
  if (!asset) return '';
  if (lang === 'en' && asset.name_en && asset.name_en.trim()) {
    return asset.name_en;
  }
  return asset.name || asset.name_en || '';
}

const CITY_EN_MAP = {
  'תל אביב': 'Tel Aviv',
  'ירושלים': 'Jerusalem',
  'חיפה': 'Haifa',
  'באר שבע': 'Beer Sheva',
  'אילת': 'Eilat',
  'נתניה': 'Netanya',
  'ראשון לציון': 'Rishon LeZion',
  'פתח תקווה': 'Petah Tikva',
  'אשדוד': 'Ashdod',
  'מודיעין': 'Modiin',
  'טבריה': 'Tiberias',
  'צפת': 'Safed',
  'מצפה רמון': 'Mitzpe Ramon',
  'מרכז / שרון': 'Center / Sharon',
};

export function getCityDisplayName(city, lang = 'he') {
  if (!city) return '';
  if (lang !== 'en') return city;
  return CITY_EN_MAP[city] || city;
}

const REGION_GROUP_EN = {
  north: 'North & Galilee',
  haifa_carmel: 'Haifa & Carmel',
  center: 'Center & Sharon',
  jerusalem: 'Jerusalem Hills',
  shephelah: 'Judean Lowlands',
  south: 'South & Negev',
  golan: 'Golan Heights',
  upper_galilee: 'Upper Galilee',
  west_galilee: 'Western Galilee',
  carmel: 'Mount Carmel',
  radius: 'Nearby Area',
  all: 'All Israel',
};

export function translateRegionGroup(regionKey, lang = 'he', fallback = '') {
  if (lang !== 'en') return fallback || regionKey || '';
  return REGION_GROUP_EN[regionKey] || fallback || 'Israel';
}

export function translateAgeLabel(minAge, lang = 'he', fallback = '') {
  if (lang !== 'en') return fallback || `גיל ${minAge ?? 0}+`;
  const age = Number(minAge ?? 0);
  if (age <= 0) return '0+ (Strollers)';
  if (age <= 4) return '4+ (Young Kids)';
  if (age <= 7) return '7+ (Juniors)';
  return `${age}+ (Adventure)`;
}

const OPTION_EN_MAP = {
  'שנה אזור': 'Change Region',
  'שנה גיל מטיילים': "Change Kids' Age",
  'בדוק תאריך אחר': 'Check Another Date',
  'בדיקת בטיחות ומזג אוויר לכל המסלולים': 'Safety & Weather Check for All Picks',
  'התחל מחדש': 'Start Over',
  'הכל מתאים': 'Any Style',
  'צפון': 'North',
  'מרכז': 'Center',
  'ירושלים': 'Jerusalem',
  'דרום': 'South',
};

export function translateOptionLabel(label, lang = 'he') {
  if (lang !== 'en' || !label) return label || '';
  const stripped = label.replace(/^[^\u0590-\u05FFA-Za-z0-9]+/, '').trim();
  for (const [he, en] of Object.entries(OPTION_EN_MAP)) {
    if (stripped.includes(he)) return en;
  }
  return stripped || label;
}

const FEATURE_EN_MAP = {
  water: 'Streams & Water',
  shade: 'Shaded Forest',
  stroller: 'Stroller Accessible',
  view: 'Scenic Views',
  history: 'Heritage & Ruins',
  challenge: 'Adventure Trail',
  any: 'Best Overall Picks',
};

export function translateContextPill(key, state, lang = 'he') {
  if (lang !== 'en') {
    if (key === 'region') return state.regionLabel;
    if (key === 'timing') return state.timingLabel;
    if (key === 'minAge') return state.minAgeLabel;
    if (key === 'feature') return state.featureLabel;
    return '';
  }
  if (key === 'region') {
    if (state.subRegionKeyword === 'crater') return 'Makhtesh Ramon & Craters';
    return translateRegionGroup(state.region, 'en', 'Israel');
  }
  if (key === 'timing') {
    if (state.timing === 'today') return 'Today';
    if (state.timing === 'tomorrow') return 'Tomorrow';
    if (state.timing === 'weekend') return 'Weekend';
    return 'Selected Date';
  }
  if (key === 'minAge') return translateAgeLabel(state.minAge, 'en');
  if (key === 'feature') return FEATURE_EN_MAP[state.feature] || 'Curated Nature';
  return '';
}

export function formatBotTextForLang(msg, lang = 'he') {
  if (lang !== 'en' || !msg) return msg?.text || '';
  if (msg.id === 'welcome') return TRANSLATIONS.en.chatWelcome;
  // Already English
  if (!/[\u0590-\u05FF]/.test(msg.text || '')) return msg.text || '';
  if (Array.isArray(msg.proposals) && msg.proposals.length > 0) {
    const names = msg.proposals.map((p) => getAssetDisplayName(p, 'en')).join(' · ');
    return `Found ${msg.proposals.length} safety-verified Israeli trail${msg.proposals.length > 1 ? 's' : ''} matching your filters (weather, age & guardrails checked):\n${names}\n\nTap any trail below to zoom in on the map and inspect live hourly weather & What-If safety.`;
  }
  if (msg.text.includes('100') && msg.text.includes('101')) {
    return '🚨 Emergency Field Protocol 🚨\n100 — Police & Search/Rescue | 101 — MDA Medical | 102 — Fire & Rescue | 112 — Cellular Emergency.\nStay together, move to high ground if flash flooding occurs, and share GPS with emergency services.';
  }
  if (msg.text.includes('מחוץ לגבולות') || msg.text.includes('בישראל בלבד')) {
    return 'I specialize exclusively in verified nature reserves, national parks, and hiking trails within safe Israeli borders. Pick a region in Israel to get started!';
  }
  return 'Tell me your preferred region in Israel (North, Center, Jerusalem, South / Makhtesh Ramon), kids\' ages, and trip day — or pick a quick option below.';
}

