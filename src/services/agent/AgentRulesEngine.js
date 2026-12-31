/**
 * AgentRulesEngine.js - Candidate Ranking, Diversity Selection & Clarification Rules
 * 
 * Part of Agent BAAL Architecture.
 * Applies multi-factor scoring (age safety, heat load, stroller check,
 * subregion keywords, attraction type bonus), cluster diversity selection,
 * and user clarification prompts.
 */
import { TAXONOMY_CONCEPTS } from './AgentTaxonomy.js';
import { calculateHaversineDistanceKm, estimateDriveMinutes } from '../../utils/geoUtils.js';
import { getOriginCity, KNOWN_CITIES } from '../osrmService.js';

/**
 * Build a concise, transparent 1-line "Why picked?" summary (2–3 concrete ranking reasons)
 * grounded strictly in the site's verified attributes, user's query, and drive time from origin city.
 */
export function buildWhyPickedLine(site, state = {}, rawText = '', { driveMinutes = null, originCityName = null, matmonIncluded = false, visitedBefore = false, lang = 'he' } = {}) {
  const isEn = lang === 'en';
  const types = `${(site.type || []).join(' ')} ${site.name || ''}`;
  const raw = String(rawText || '').toLowerCase();
  const parts = [];

  // 1. Primary style / match factor
  const wantsFlowing = /(?:מים\s+זורמים|נחל\s+זורם|נחלים\s+זורמים|מפל|פלג)/.test(raw);
  const isFlowingSite = site.name.includes('נחל') || site.name.includes('תל דן') || site.name.includes('מג׳רסה') || site.name.includes('בניאס') || site.name.includes('שניר') || types.includes('מפל') || types.includes('מסלול מים רטוב');
  const isWaterSite = site.category === 'water' || types.includes('מים') || types.includes('מעיין') || types.includes('נחל') || types.includes('בריכ');
  const isShadeSite = types.includes('יער') || types.includes('חורש') || types.includes('מוצל') || types.includes('צל') || types.includes('אלונים');
  const isArchSite = types.includes('עתיקות') || types.includes('ארכיאולוגיה') || types.includes('מבצר') || types.includes('מצוד') || types.includes('תל') || types.includes('מורשת');

  if (state.isNightOrEvening || state.concept === 'stargazing') {
    parts.push(isEn ? 'Open night stargazing' : (types.includes('חניון לילה') ? 'חניון לילה מוסדר' : 'תצפית לילה פתוחה'));
  } else if (wantsFlowing && isFlowingSite) {
    parts.push(isEn ? 'Flowing stream' : 'נחל זורם');
  } else if ((state.feature === 'water' || state.feature === 'spring') && isWaterSite) {
    parts.push(isEn ? 'Water trail' : (isFlowingSite ? 'נחל זורם' : 'מעיין ומים'));
  } else if (state.feature === 'shade' && isShadeSite) {
    parts.push(isEn ? 'Shaded forest' : 'יער מוצל');
  } else if ((state.concept === 'history' || state.feature === 'view') && isArchSite) {
    parts.push(isEn ? 'Heritage & fortress' : 'עתיקות ומורשת');
  } else if (state.feature === 'adventure') {
    parts.push(isEn ? 'Challenging hike' : 'מסלול אתגרי');
  } else if (isFlowingSite) {
    parts.push(isEn ? 'Flowing stream' : 'נחל זורם');
  } else if (isArchSite) {
    parts.push(isEn ? 'Heritage & views' : 'עתיקות ונוף');
  } else if (isShadeSite) {
    parts.push(isEn ? 'Shaded trail' : 'שביל מוצל');
  } else if (types.includes('מכתש') || site.category === 'desert') {
    parts.push(isEn ? 'Desert crater view' : 'נוף מדברי');
  } else {
    parts.push(isEn ? 'Verified nature trail' : 'מסלול טבע מאומת');
  }

  // 2. Key suitability / fee / memory factor
  const rawFee = String(site.entry_fee || '').toLowerCase();
  const isFree = !rawFee || rawFee.includes('חינם') || rawFee.includes('free');
  if (visitedBefore) {
    parts.push(isEn ? 'Visited before' : 'הייתם כאן');
  } else if (matmonIncluded) {
    parts.push(isEn ? 'Included in Matmon' : 'כלול במטמון');
  } else if (site.stroller_accessible && (state.minAge === 0 || state.feature === 'stroller')) {
    parts.push(isEn ? 'Stroller-friendly' : 'נגיש לעגלות');
  } else if (state.freeOnly || isFree) {
    parts.push(isEn ? 'Free entry' : 'כניסה חינם');
  } else if (state.exactAge != null && state.exactAge >= 4) {
    parts.push(isEn ? `Fits age ${state.exactAge}` : `מתאים לגיל ${state.exactAge}`);
  } else if (site.stroller_accessible) {
    parts.push(isEn ? 'Stroller-friendly' : 'נגיש לעגלות');
  }

  // 3. Drive time from origin city (when available)
  const mins = Number.isFinite(Number(driveMinutes)) && Number(driveMinutes) > 0
    ? Math.round(Number(driveMinutes))
    : (Number.isFinite(Number(site._originDriveMins)) ? Math.round(Number(site._originDriveMins)) : null);
  if (mins && mins <= 300) {
    const shortOrigin = originCityName || state.originName || getOriginCity() || 'תל אביב';
    const cleanOrigin = shortOrigin.replace(/^תל אביב$/, 'ת״א');
    parts.push(isEn ? `~${mins}m drive` : `~${mins} דק׳ מ${cleanOrigin}`);
  }

  return parts.slice(0, 3).join(' · ');
}
/**
 * Compute human-readable match reasons ("Why this site?") for an asset proposal card
 * @param {Object} site - Hiking site asset
 * @param {Object} state - Current conversational session state
 * @param {string} [rawText=''] - Raw user message text
 * @returns {Array<string>} List of 2-4 concise reason chips
 */
export function computeSiteReasons(site, state = {}, rawText = '') {
  const reasons = [];
  const types = (site.type || []).join(' ') + ' ' + (site.name || '');
  const raw = rawText || '';

  // 1. Primary Feature / Intent match
  const isWaterIntent = state.feature === 'water' || state.feature === 'spring' || raw.includes('מים') || raw.includes('רטוב') || raw.includes('מעיין') || raw.includes('שכשוך');
  const isWaterSite = site.category === 'water' || types.includes('מים') || types.includes('מעיין') || types.includes('נחל') || types.includes('בריכ') || types.includes('שכשוך') || types.includes('שניר') || types.includes('דן') || types.includes('דליות') || types.includes('מג׳רסה') || types.includes('מג\'רסה');

  const isShadeIntent = state.feature === 'shade' || raw.includes('צל') || raw.includes('מוצל') || raw.includes('יער') || raw.includes('חורש');
  const isShadeSite = types.includes('חורש') || types.includes('יער') || types.includes('כרמל') || types.includes('מירון') || types.includes('מוצל') || types.includes('צל') || types.includes('אלונים') || types.includes('אורנים') || types.includes('כלח') || types.includes('ביריה') || types.includes('שווייצריה');

  const isAdventureIntent = state.feature === 'adventure' || raw.includes('אתגרי') || raw.includes('סנפלינג') || raw.includes('מצוק');
  const isAdventureSite = types.includes('הרים') || types.includes('אתגרי') || types.includes('מצוק') || types.includes('סנפלינג');

  const isViewIntent = state.feature === 'view' || raw.includes('תצפית') || raw.includes('נוף') || raw.includes('מצפור') || raw.includes('עתיקות') || raw.includes('ארכיאולוגיה') || raw.includes('היסטור') || raw.includes('מצוד') || raw.includes('מבצר');
  const isViewSite = types.includes('תצפית') || types.includes('מצפור') || types.includes('נוף') || types.includes('עתיקות') || types.includes('ארכיאולוגיה') || types.includes('מבצר') || types.includes('מצוד') || types.includes('מורשת') || types.includes('תל') || types.includes('מערות') || site.category === 'desert';

  if (isWaterIntent && isWaterSite) {
    reasons.push('💧 נחל/מים');
  } else if (isShadeIntent && isShadeSite) {
    reasons.push('🌲 יער מוצל');
  } else if (isAdventureIntent && isAdventureSite) {
    reasons.push('🧗 מסלול אתגרי');
  } else if (isViewIntent && isViewSite) {
    reasons.push(types.includes('עתיקות') || types.includes('ארכיאולוגיה') || types.includes('מורשת') || types.includes('מבצר') || types.includes('מצוד') ? '🏛️ עתיקות ומורשת' : '🌅 תצפית נוף');
  }

  // 2. Age / Accessibility suitability
  if (site.stroller_accessible || site.min_age === 0) {
    reasons.push('🚼 נגיש לעגלות');
  } else if (site.min_age !== undefined && site.min_age !== null) {
    reasons.push(`✅ גיל ${site.min_age}+`);
  }

  // 3. Fallback feature if none pushed yet
  if (!reasons.some((r) => r.includes('💧') || r.includes('🌲') || r.includes('🧗') || r.includes('🌅') || r.includes('🏛️'))) {
    if (isViewSite) reasons.push(types.includes('עתיקות') || types.includes('ארכיאולוגיה') || types.includes('מורשת') ? '🏛️ עתיקות ומורשת' : '🌅 תצפית נוף');
    else if (isWaterSite) reasons.push('💧 נחל/מים');
    else if (isShadeSite) reasons.push('🌲 יער מוצל');
    else if (isAdventureSite) reasons.push('🧗 מסלול אתגרי');
  }

  // 4. Semantic Concept / Theme boosts
  if (state.concept === 'stargazing' || state.isNightOrEvening || raw.includes('כוכב')) {
    reasons.push(types.includes('חניון לילה') ? '🏕️ חניון לילה מוסדר' : '🌌 תצפית כוכבים');
  }

  // Seasonal closure note (e.g., #912 Twins Cave closed Nov–Mar; #855 Ein Tayasim Aug–Oct fallow deer season)
  if (Array.isArray(site.closed_months) && site.closed_months.length > 0) {
    const tripMonth = state.targetMonth || (new Date().getMonth() + 1);
    if (site.closed_months.includes(tripMonth)) {
      reasons.push(
        site.id === 912
          ? '🦇 המערה סגורה בחורף (שביל חיצוני פתוח)'
          : '⚠️ סגירה עונתית בחודש זה (שמירת טבע)'
      );
    }
  } else if ((state.concept === 'cool_haven' || raw.includes('קריר') || raw.includes('מערה')) && (types.includes('מער') || site.name.includes('גוברין') || site.category === 'safe_haven')) {
    reasons.push('❄️ מערה קרירה');
  } else if ((state.concept === 'history' || raw.includes('עתיקות') || raw.includes('ארכיאולוגיה') || raw.includes('מצוד') || raw.includes('מבצר') || raw.includes('תל')) && (types.includes('עתיקות') || types.includes('ארכיאולוגיה') || types.includes('מבצר') || types.includes('מצוד') || types.includes('תל') || types.includes('מורשת') || types.includes('עיר'))) {
    reasons.push(site.name.includes('תל') ? '🏛️ עתיקות ותל מקראי' : '🏛️ עתיקות ומורשת');
  } else if ((state.concept === 'wildlife' || raw.includes('חיות') || raw.includes('ציפור')) && (types.includes('צפרות') || types.includes('אגם') || types.includes('עופות') || site.name.includes('צבאים') || site.name.includes('גמלא'))) {
    reasons.push('🦅 צפרות וטבע');
  } else if ((state.concept === 'sunset' || raw.includes('שקיעה') || raw.includes('תצפית')) && (types.includes('מצפור') || types.includes('תצפית') || site.name.includes('שלום') || site.name.includes('בנטל'))) {
    reasons.push('🌅 תצפית נוף');
  } else if ((state.concept === 'picnic' || raw.includes('קפה') || raw.includes('פיקניק')) && (types.includes('יער') || types.includes('חניון') || types.includes('פארק'))) {
    reasons.push('☕ פיקניק וקפה');
  } else if (types.includes('מכתש') || site.name.includes('מכתש') || site.name.includes('רמון')) {
    reasons.push('🏜️ מכתש ומדבר');
  }

  // 5. Geographic context (Distance if present, otherwise Region)
  if (site._distKm !== undefined && site._distKm !== null && !isNaN(site._distKm)) {
    reasons.push(`📍 ${Math.round(site._distKm)} ק"מ`);
  } else if (site.region) {
    const regionName = site.region === 'north' ? 'צפון' :
                       site.region === 'south' ? 'דרום' :
                       site.region === 'center' ? 'מרכז' :
                       site.region === 'shephelah' || site.region_group === 'shephelah' ? 'השפלה' :
                       site.region === 'jerusalem' ? 'ירושלים' : site.region;
    reasons.push(`📍 ${regionName}`);
  }

  // Deduplicate and cap at 4 chips max
  return Array.from(new Set(reasons)).slice(0, 4);
}

/**
 * Rank candidates by feature preference, proximity, age suitability, and keyword boosts
 * @param {Array<Object>} candidates - List of candidate hiking site assets
 * @param {Object} state - Current conversational session state
 * @param {string} [rawText=''] - Raw user message text
 * @returns {Array<Object>} Sorted list of ranked candidates
 */
export function rankCandidates(candidates, state, rawText = '', semanticScores = null) {
  const targetAge = (state.minAge !== null && state.minAge !== undefined && !Number.isNaN(Number(state.minAge))) ? Number(state.minAge) : 4;
  const activeSubRegion = state.subRegionKeyword || (
    (rawText.includes('מכתש') || rawText.includes('מכתשים') || rawText.includes('רמון') || rawText.includes('מנסרה')) ? 'crater' :
    (rawText.includes('יהב') || rawText.includes('עין יהב') || rawText.includes('ספיר') || rawText.includes('שיזף')) ? 'yahav' : null
  );

  // Pre-compute distance & estimated drive time from user's configured origin city (for transparent tie-breaking)
  const configuredOriginName = state.originName || state.originCity || getOriginCity() || 'תל אביב';
  const configuredOriginCoords = Array.isArray(state.originCoords) && state.originCoords.length === 2
    ? { lat: state.originCoords[0], lng: state.originCoords[1] }
    : (KNOWN_CITIES[configuredOriginName] || KNOWN_CITIES['תל אביב']);
  const tripMonth = state.targetMonth || (new Date().getMonth() + 1);

  for (const site of candidates) {
    if (configuredOriginCoords && typeof site.lat === 'number' && typeof site.lng === 'number') {
      const km = calculateHaversineDistanceKm(configuredOriginCoords.lat, configuredOriginCoords.lng, site.lat, site.lng);
      site._originDistKm = km;
      site._originDriveMins = estimateDriveMinutes(km);
    }
  }

  candidates.sort((a, b) => {
    const aTypes = (a.type || []).join(' ') + ' ' + (a.name || '');
    const bTypes = (b.type || []).join(' ') + ' ' + (b.name || '');

    let scoreA = 0;
    let scoreB = 0;

    // Semantic Embeddings Similarity Boost (when Transformers.js worker is active)
    if (semanticScores) {
      const simA = semanticScores[a.id];
      const simB = semanticScores[b.id];
      if (typeof simA === 'number' && simA > 0.72) scoreA += Math.round((simA - 0.72) * 120);
      if (typeof simB === 'number' && simB > 0.72) scoreB += Math.round((simB - 0.72) * 120);
    }

    // Primary nature attraction bonus vs facility / field school / base / night campground
    // In stargazing / evening / night mode, official night campgrounds & Dark Sky hubs are TOP choices!
    const isNightMode = Boolean(state.concept === 'stargazing' || state.isNightOrEvening);
    if (!isNightMode) {
      if (a.name.includes('בית ספר שדה') || aTypes.includes('חניון לילה')) scoreA -= 20;
      if (b.name.includes('בית ספר שדה') || bTypes.includes('חניון לילה')) scoreB -= 20;
    } else {
      const DARK_SKY_TOP = new Set([803, 706, 805, 705]);
      const NIGHT_OPEN_GOOD = new Set([502, 801, 709, 209, 304]);
      if (DARK_SKY_TOP.has(Number(a.id))) scoreA += 120;
      else if (NIGHT_OPEN_GOOD.has(Number(a.id)) || aTypes.includes('חניון לילה')) scoreA += 80;
      if (DARK_SKY_TOP.has(Number(b.id))) scoreB += 120;
      else if (NIGHT_OPEN_GOOD.has(Number(b.id)) || bTypes.includes('חניון לילה')) scoreB += 80;
    }

    // Targeted subregion boosts
    if (activeSubRegion === 'crater') {
      if (aTypes.includes('מכתש') || a.name.includes('מכתש') || a.name.includes('רמון') || a.name.includes('מנסרה') || a.name.includes('יורקעם')) scoreA += 100;
      if (bTypes.includes('מכתש') || b.name.includes('מכתש') || b.name.includes('רמון') || b.name.includes('מנסרה') || b.name.includes('יורקעם')) scoreB += 100;
    } else if (activeSubRegion === 'yahav') {
      if (aTypes.includes('עין יהב') || a.name.includes('יהב') || a.name.includes('ספיר') || a.name.includes('שיזף')) scoreA += 40;
      if (bTypes.includes('עין יהב') || b.name.includes('יהב') || b.name.includes('ספיר') || b.name.includes('שיזף')) scoreB += 40;
    }

    // Explicit keyword boost if user mentioned site/stream/region name in current message
    if (rawText.includes('דליות') || rawText.includes('מג\'רסה') || rawText.includes('מג׳רסה') || rawText.includes('מגרסה')) {
      if (a.name.includes('דליות') || a.name.includes('מג׳רסה') || a.name.includes('מג\'רסה')) scoreA += 25;
      if (b.name.includes('דליות') || b.name.includes('מג׳רסה') || b.name.includes('מג\'רסה')) scoreB += 25;
    }
    if (rawText.includes('מכתש') || rawText.includes('מכתשים') || rawText.includes('רמון') || rawText.includes('מנסרה')) {
      if (aTypes.includes('מכתש') || a.name.includes('מכתש') || a.name.includes('רמון') || a.name.includes('מנסרה')) scoreA += 30;
      if (bTypes.includes('מכתש') || b.name.includes('מכתש') || b.name.includes('רמון') || b.name.includes('מנסרה')) scoreB += 30;
    }
    if (rawText.includes('יהב') || rawText.includes('עין יהב') || rawText.includes('ספיר') || rawText.includes('שיזף')) {
      if (aTypes.includes('עין יהב') || a.name.includes('יהב') || a.name.includes('ספיר')) scoreA += 30;
      if (bTypes.includes('עין יהב') || b.name.includes('יהב') || b.name.includes('ספיר')) scoreB += 30;
    }

    // Flagship regional nature pillars (when general South is selected without a specific subregion)
    if (state.region === 'south' && !activeSubRegion) {
      const isFlagshipSouth = (types, name) => (
        types.includes('מכתש') || types.includes('מכתשים') || name.includes('מכתש') || name.includes('רמון') || name.includes('המנסרה') ||
        types.includes('עין יהב') || types.includes('ערבה') || name.includes('יהב') || name.includes('ספיר') || name.includes('שיזף') ||
        name.includes('עין גדי')
      );
      if (isFlagshipSouth(aTypes, a.name)) scoreA += 15;
      if (isFlagshipSouth(bTypes, b.name)) scoreB += 15;
    }

    // Kid-friendly bonus for young kids (targetAge <= 5)
    if (targetAge <= 5) {
      if (a.stroller_accessible || aTypes.includes('חולות') || aTypes.includes('גשר עץ') || aTypes.includes('אגם') || aTypes.includes('מונגש') || a.min_age === 0) scoreA += 10;
      if (b.stroller_accessible || bTypes.includes('חולות') || bTypes.includes('גשר עץ') || bTypes.includes('אגם') || bTypes.includes('מונגש') || b.min_age === 0) scoreB += 10;
    }

    if (state.feature === 'water' || state.feature === 'spring') {
      if (aTypes.includes('מים') || aTypes.includes('בריכות') || aTypes.includes('מעיין') || aTypes.includes('שניר') || aTypes.includes('דן') || aTypes.includes('דליות') || aTypes.includes('מג׳רסה')) scoreA += 10;
      if (bTypes.includes('מים') || bTypes.includes('בריכות') || bTypes.includes('מעיין') || bTypes.includes('שניר') || bTypes.includes('דן') || bTypes.includes('דליות') || bTypes.includes('מג׳רסה')) scoreB += 10;

      // Flowing stream boost ("מים זורמים" / "נחל זורם" / "מפל"): prioritize actual flowing streams over standing pools
      const wantsFlowingStream = /(?:מים\s+זורמים|נחל\s+זורם|נחלים\s+זורמים|זרימת\s+מים|מפל|מפלים|פלג|פלגי\s+מים)/.test(rawText);
      if (wantsFlowingStream) {
        const isFlowing = (site, types) => (
          site.name.includes('נחל') ||
          site.name.includes('תל דן') ||
          site.name.includes('מג׳רסה') ||
          site.name.includes('בניאס') ||
          site.name.includes('שניר') ||
          site.name.includes('מפל') ||
          types.includes('נחל') ||
          types.includes('מפל') ||
          types.includes('זרימה') ||
          types.includes('מסלול מים רטוב')
        );
        if (isFlowing(a, aTypes)) scoreA += 28;
        else scoreA -= 14;
        if (isFlowing(b, bTypes)) scoreB += 28;
        else scoreB -= 14;
      }
    }

    // Age Affinity for school-age kids (5..9, no stroller): surface fun 4+ family trails alongside 0+ icons
    if (
      targetAge >= 5 &&
      targetAge <= 9 &&
      !state.isSenior &&
      state.feature !== 'stroller' &&
      state.difficultyLevel !== 'easy' &&
      state.concept !== 'easy'
    ) {
      if ((a.min_age || 0) === 4) scoreA += 12;
      if ((b.min_age || 0) === 4) scoreB += 12;
    }
    if (state.feature === 'shade') {
      const isShadeForest = (types) => (
        types.includes('חורש') || types.includes('יער') || types.includes('כרמל') || 
        types.includes('מירון') || types.includes('מוצל') || types.includes('צל') || 
        types.includes('אלונים') || types.includes('אורנים') || types.includes('שווייצריה הקטנה') ||
        types.includes('כלח') || types.includes('ביריה')
      );
      if (isShadeForest(aTypes)) scoreA += 25;
      if (isShadeForest(bTypes)) scoreB += 25;

      // Special highlight for flagship shaded forest hiking trails in Carmel
      if (aTypes.includes('שווייצריה') || aTypes.includes('פארק הכרמל') || a.name.includes('כלח') || a.name.includes('נוף הכרמל')) scoreA += 15;
      if (bTypes.includes('שווייצריה') || bTypes.includes('פארק הכרמל') || b.name.includes('כלח') || b.name.includes('נוף הכרמל')) scoreB += 15;

      // When user asks for a shaded forest walk and NOT water, don't let water/swimming reserves push forests down
      const isWaterIntent = rawText.includes('מים') || rawText.includes('רטוב') || rawText.includes('שכשוך') || state.feature === 'water';
      if (!isWaterIntent) {
        if (a.category === 'water' && !isShadeForest(aTypes)) scoreA -= 20;
        if (b.category === 'water' && !isShadeForest(bTypes)) scoreB -= 20;
      }
    }
    if (state.feature === 'adventure' || state.difficultyLevel === 'hard') {
      const isHardTerrain = (types, site) => (
        types.includes('הרים') || types.includes('אתגרי') || types.includes('מצוק') || types.includes('סנפלינג') ||
        types.includes('סולמות') || types.includes('חבלים') || types.includes('קניון') || types.includes('מיטיבי לכת') ||
        types.includes('פסגת הר') || types.includes('גבעת חרוט') || types.includes('ארבל') || types.includes('ברק') ||
        types.includes('בזלת') || types.includes('שחייה') || types.includes('מקפצה') || (site.min_age || 0) >= 7
      );
      if (isHardTerrain(aTypes, a)) scoreA += 35;
      if (isHardTerrain(bTypes, b)) scoreB += 35;

      // Strongly prioritize genuinely challenging age tiers (10+ > 7+ > 4+) and demote stroller-only 0+ parks
      if ((a.min_age || 0) >= 10) scoreA += 55;
      else if ((a.min_age || 0) >= 7) scoreA += 40;
      else if ((a.min_age || 0) >= 4) scoreA += 15;
      else if (a.stroller_accessible && (a.min_age || 0) === 0) scoreA -= 45;

      if ((b.min_age || 0) >= 10) scoreB += 55;
      else if ((b.min_age || 0) >= 7) scoreB += 40;
      else if ((b.min_age || 0) >= 4) scoreB += 15;
      else if (b.stroller_accessible && (b.min_age || 0) === 0) scoreB -= 45;
    } else if (state.difficultyLevel === 'moderate') {
      if ((a.min_age || 0) === 7) scoreA += 24;
      else if ((a.min_age || 0) === 4) scoreA += 20;
      else if (a.stroller_accessible && (a.min_age || 0) === 0) scoreA -= 12;
      if ((a.difficulty || '').includes('בינוני')) scoreA += 25;

      if ((b.min_age || 0) === 7) scoreB += 24;
      else if ((b.min_age || 0) === 4) scoreB += 20;
      else if (b.stroller_accessible && (b.min_age || 0) === 0) scoreB -= 12;
      if ((b.difficulty || '').includes('בינוני')) scoreB += 25;
    } else if (state.difficultyLevel === 'easy' || state.concept === 'easy') {
      if (a.stroller_accessible || (a.min_age || 0) === 0) scoreA += 30;
      if ((a.difficulty || '').includes('קל')) scoreA += 20;
      if (b.stroller_accessible || (b.min_age || 0) === 0) scoreB += 30;
      if ((b.difficulty || '').includes('קל')) scoreB += 20;
    }

    // Age Affinity Boost for older kids & teens (10+ / 15+): prefer age-appropriate 7+/10+/4+ trails over 0+ stroller parks
    if (
      targetAge >= 10 &&
      !state.isSenior &&
      state.feature !== 'stroller' &&
      state.difficultyLevel !== 'easy' &&
      state.concept !== 'easy'
    ) {
      if ((a.min_age || 0) >= 10) scoreA += 28;
      else if ((a.min_age || 0) >= 7) scoreA += 22;
      else if ((a.min_age || 0) >= 4) scoreA += 12;
      else if (a.stroller_accessible && (a.min_age || 0) === 0) scoreA -= 14;

      if ((b.min_age || 0) >= 10) scoreB += 28;
      else if ((b.min_age || 0) >= 7) scoreB += 22;
      else if ((b.min_age || 0) >= 4) scoreB += 12;
      else if (b.stroller_accessible && (b.min_age || 0) === 0) scoreB -= 14;
    }
    if (state.feature === 'stroller') {
      if (a.stroller_accessible) scoreA += 15;
      if (b.stroller_accessible) scoreB += 15;
    }
    if (state.feature === 'view' || state.concept === 'sunset' || rawText.includes('תצפית') || rawText.includes('מצפור') || rawText.includes('נוף') || rawText.includes('עתיקות') || rawText.includes('ארכיאולוג') || rawText.includes('היסטור') || rawText.includes('מצוד') || rawText.includes('מבצר')) {
      const isViewOrHistoryA = aTypes.includes('תצפית') || aTypes.includes('מצפור') || aTypes.includes('נוף') || aTypes.includes('עתיקות') || aTypes.includes('ארכיאולוגיה') || aTypes.includes('מבצר') || aTypes.includes('מצוד') || aTypes.includes('מורשת') || aTypes.includes('תל') || a.name.includes('שלום') || a.name.includes('בנטל');
      const isViewOrHistoryB = bTypes.includes('תצפית') || bTypes.includes('מצפור') || bTypes.includes('נוף') || bTypes.includes('עתיקות') || bTypes.includes('ארכיאולוגיה') || bTypes.includes('מבצר') || bTypes.includes('מצוד') || bTypes.includes('מורשת') || bTypes.includes('תל') || b.name.includes('שלום') || b.name.includes('בנטל');
      if (isViewOrHistoryA) scoreA += 25;
      if (isViewOrHistoryB) scoreB += 25;

      const isWaterIntent = rawText.includes('מים') || rawText.includes('רטוב') || rawText.includes('שכשוך') || rawText.includes('מעיין');
      if (!isWaterIntent) {
        if (a.category === 'water' && !isViewOrHistoryA) scoreA -= 30;
        if (b.category === 'water' && !isViewOrHistoryB) scoreB -= 30;
      }
    }

    // Semantic Conceptual Boosts
    if (state.concept === 'picnic') {
      if (aTypes.includes('יער') || aTypes.includes('חניון') || aTypes.includes('פארק') || aTypes.includes('חורש')) scoreA += 15;
      if (bTypes.includes('יער') || bTypes.includes('חניון') || bTypes.includes('פארק') || bTypes.includes('חורש')) scoreB += 15;
    }
    if (state.concept === 'cool_haven') {
      if (aTypes.includes('מער') || aTypes.includes('גוברין') || aTypes.includes('חורש') || aTypes.includes('אלונים') || aTypes.includes('מוצל')) scoreA += 25;
      if (bTypes.includes('מער') || bTypes.includes('גוברין') || bTypes.includes('חורש') || bTypes.includes('אלונים') || bTypes.includes('מוצל')) scoreB += 25;
      if (a.id === 105 || a.name.includes('בית גוברין') || aTypes.includes('גוברין') || a.category === 'safe_haven') scoreA += 25;
      if (b.id === 105 || b.name.includes('בית גוברין') || bTypes.includes('גוברין') || b.category === 'safe_haven') scoreB += 25;
    }
    if (state.concept === 'wildlife') {
      if (aTypes.includes('צפרות') || aTypes.includes('אגם') || aTypes.includes('עופות') || a.name.includes('צבאים') || a.name.includes('גמלא') || a.name.includes('ציפורי ירושלים') || a.name.includes('חי-בר')) scoreA += 38;
      if (bTypes.includes('צפרות') || bTypes.includes('אגם') || bTypes.includes('עופות') || b.name.includes('צבאים') || b.name.includes('גמלא') || b.name.includes('ציפורי ירושלים') || b.name.includes('חי-בר')) scoreB += 38;
    }
    if (state.concept === 'sunset') {
      if (aTypes.includes('מצפור') || aTypes.includes('תצפית') || a.name.includes('שלום') || a.name.includes('בנטל') || a.name.includes('מונפורט') || a.name.includes('אפולוניה')) scoreA += 20;
      if (bTypes.includes('מצפור') || bTypes.includes('תצפית') || b.name.includes('שלום') || b.name.includes('בנטל') || b.name.includes('מונפורט') || b.name.includes('אפולוניה')) scoreB += 20;
    }
    if (state.concept === 'history' || rawText.includes('עתיקות') || rawText.includes('ארכיאולוג') || rawText.includes('מצוד') || rawText.includes('מבצר') || (rawText.includes('תל') && !rawText.includes('תל אביב'))) {
      const histConcept = TAXONOMY_CONCEPTS.history;
      for (const tag of histConcept.siteTags) {
        if (aTypes.includes(tag)) scoreA += 15;
        if (bTypes.includes(tag)) scoreB += 15;
      }
      for (const kw of histConcept.queryKeywords) {
        if (a.name.includes(kw)) scoreA += 10;
        if (b.name.includes(kw)) scoreB += 10;
      }
      if (rawText.includes('ארכיאולוג') || rawText.includes('עתיקות')) {
        const isArchA = aTypes.includes('ארכיאולוג') || aTypes.includes('עתיקות') || a.name.includes('תל ') || a.name.includes('עתיק') || aTypes.includes('מבצר') || aTypes.includes('מצוד');
        const isArchB = bTypes.includes('ארכיאולוג') || bTypes.includes('עתיקות') || b.name.includes('תל ') || b.name.includes('עתיק') || bTypes.includes('מבצר') || bTypes.includes('מצוד');
        if (isArchA) scoreA += 40;
        if (isArchB) scoreB += 40;
      }
      if (rawText.includes('מצוד') || rawText.includes('מבצר')) {
        if (aTypes.includes('מצוד') || aTypes.includes('מבצר') || a.name.includes('מצוד') || a.name.includes('מבצר')) scoreA += 35;
        if (bTypes.includes('מצוד') || bTypes.includes('מבצר') || b.name.includes('מצוד') || b.name.includes('מבצר')) scoreB += 35;
      }
    }
    if (state.concept === 'blooming') {
      if (aTypes.includes('פריחה') || aTypes.includes('חורש') || aTypes.includes('אלונים') || a.name.includes('גמלא') || a.name.includes('אלוני אבא') || a.name.includes('גורן')) scoreA += 15;
      if (bTypes.includes('פריחה') || bTypes.includes('חורש') || bTypes.includes('אלונים') || b.name.includes('גמלא') || b.name.includes('אלוני אבא') || b.name.includes('גורן')) scoreB += 15;
    }
    if (state.concept === 'quiet') {
      if (aTypes.includes('מצפור') || aTypes.includes('חורש') || aTypes.includes('נוף') || a.name.includes('שלום') || a.name.includes('אודם') || a.name.includes('גמלא')) scoreA += 15;
      if (bTypes.includes('מצפור') || bTypes.includes('חורש') || bTypes.includes('נוף') || b.name.includes('שלום') || b.name.includes('אודם') || b.name.includes('גמלא')) scoreB += 15;
    }

    if (rawText.includes('ים המלח') || rawText.includes('מדבר יהודה')) {
      if (a.region && (a.region.includes('ים המלח') || a.region.includes('מדבר יהודה'))) scoreA += 40;
      if (b.region && (b.region.includes('ים המלח') || b.region.includes('מדבר יהודה'))) scoreB += 40;
    }

    // Seasonal Closure Penalty: demote trails whose primary attraction is closed in the trip month
    // (e.g., #912 Twins Cave Nov-Mar bat hibernation, #855 Ein Tayasim Aug-Oct fallow deer season)
    if (Array.isArray(a.closed_months) && a.closed_months.includes(tripMonth)) scoreA -= 45;
    if (Array.isArray(b.closed_months) && b.closed_months.includes(tripMonth)) scoreB -= 45;

    // Verified Flagship Quality Signal (prevents arbitrary JSON-order tie-breaking)
    const isFlagshipAuthority = (site) => {
      const auth = String(site.authority_id || '').toUpperCase();
      return (auth.startsWith('INPA') || auth.startsWith('KKL') || auth.startsWith('SPNI') || auth.startsWith('MUNI')) && Boolean(site.photo_url);
    };
    if (isFlagshipAuthority(a)) scoreA += 8;
    if (isFlagshipAuthority(b)) scoreB += 8;

    // Gentle proximity preference when searching "all of Israel" without a specific region
    if (state.region === 'all' && a._originDistKm != null && b._originDistKm != null) {
      if (a._originDistKm <= 60) scoreA += 6;
      else if (a._originDistKm <= 110) scoreA += 3;
      if (b._originDistKm <= 60) scoreB += 6;
      else if (b._originDistKm <= 110) scoreB += 3;
    }

    if (scoreB !== scoreA) {
      return scoreB - scoreA;
    }

    // Explicit query distance tie-breaker first, then configured Top Bar origin city distance tie-breaker
    if (a._distKm !== undefined && b._distKm !== undefined) {
      return a._distKm - b._distKm;
    }
    if (a._originDistKm !== undefined && b._originDistKm !== undefined) {
      return a._originDistKm - b._originDistKm;
    }

    return 0;
  });

  // Attach _matchReasons to each candidate (cap at 4 chips)
  for (const site of candidates) {
    site._matchReasons = computeSiteReasons(site, state, rawText);
  }

  return candidates;
}

/**
 * Select diverse top candidates preventing repetitive single-cluster recommendations
 * @param {Array<Object>} candidates - Ranked candidate sites
 * @param {Object} state - Current conversational session state
 * @param {string} [rawText=''] - Raw user message text
 * @param {number} [limit=3] - Maximum number of diverse proposals to return
 * @returns {Array<Object>} Diverse selection of top candidate sites
 */
export function selectDiverseTopCandidates(candidates, state, rawText = '', limit = 3) {
  const activeSubRegion = state.subRegionKeyword || (
    (rawText.includes('מכתש') || rawText.includes('מכתשים') || rawText.includes('רמון') || rawText.includes('מנסרה')) ? 'crater' :
    (rawText.includes('יהב') || rawText.includes('עין יהב') || rawText.includes('ספיר') || rawText.includes('שיזף')) ? 'yahav' : null
  );

  const topSites = [];
  const seenClusters = new Set();

  for (const site of candidates) {
    const aTypes = (site.type || []).join(' ') + ' ' + (site.name || '');
    let clusterKey = site.name;

    if (!activeSubRegion) {
      if (site.name.includes('עין גדי') || aTypes.includes('מדבר יהודה') || aTypes.includes('ים המלח')) {
        clusterKey = 'dead_sea_oasis';
      } else if (site.name.includes('רמון') || aTypes.includes('מכתש') || aTypes.includes('מכתשים') || site.name.includes('המנסרה') || site.name.includes('יורקעם')) {
        clusterKey = 'crater_region';
      } else if (site.name.includes('יהב') || site.name.includes('ספיר') || aTypes.includes('ערבה') || aTypes.includes('עין יהב')) {
        clusterKey = 'arava_yahav';
      }
    } else {
      if (site.name.includes('עין גדי')) clusterKey = 'ein_gedi';
      else if (site.name.includes('מנסרה') || site.name.includes('צבעי מכתש רמון')) clusterKey = 'ramon_boardwalk';
      else if (site.name.includes('סהרונים')) clusterKey = 'ramon_saharonim';
      else if (site.name.includes('המכתש הגדול')) clusterKey = 'great_crater';
      else if (site.name.includes('ספיר')) clusterKey = 'sapir';
      else if (site.name.includes('שיזף') || site.name.includes('מצפור השלום')) clusterKey = 'shizaf';
    }

    if (site.name.includes('דן')) clusterKey = 'tel_dan';
    if (site.name.includes('שניר')) clusterKey = 'snir';
    
    // North Sub-Regional Diversity: ensures representation across Upper Galilee, Western Galilee, Golan, Carmel & Valleys
    if (state.region === 'north' && !state.subRegionKeyword) {
      const siteRegionFull = (site.region || '') + ' ' + (site.region_group || '') + ' ' + aTypes;
      if (siteRegionFull.includes('גולן') || siteRegionFull.includes('חרמון') || siteRegionFull.includes('יהודיה') || siteRegionFull.includes('משושים') || siteRegionFull.includes('מג׳רסה') || siteRegionFull.includes('מג\'רסה') || siteRegionFull.includes('עלמין') || siteRegionFull.includes('דליות')) {
        clusterKey = 'north_golan';
      } else if (siteRegionFull.includes('כרמל') || siteRegionFull.includes('רמות מנשה') || siteRegionFull.includes('תנינים') || siteRegionFull.includes('אביאל') || siteRegionFull.includes('נדיב') || siteRegionFull.includes('כלח') || siteRegionFull.includes('שוויצריה')) {
        clusterKey = 'north_carmel_menashe';
      } else if (siteRegionFull.includes('גליל מערבי') || siteRegionFull.includes('כזיב') || siteRegionFull.includes('חרדלית') || siteRegionFull.includes('מונפורט') || siteRegionFull.includes('גורן') || siteRegionFull.includes('ראש הנקרה') || siteRegionFull.includes('בצת')) {
        clusterKey = 'north_west_galilee';
      } else if (siteRegionFull.includes('גליל עליון') || siteRegionFull.includes('אצבע הגליל') || siteRegionFull.includes('דן') || siteRegionFull.includes('שניר') || siteRegionFull.includes('חצבני') || siteRegionFull.includes('חולה') || siteRegionFull.includes('מירון')) {
        clusterKey = 'north_upper_galilee';
      } else if (siteRegionFull.includes('מעיינות') || siteRegionFull.includes('מודע') || siteRegionFull.includes('שוקק') || siteRegionFull.includes('קיבוצים') || siteRegionFull.includes('ציפורי') || siteRegionFull.includes('תבור')) {
        clusterKey = 'north_valleys';
      }
    }
    
    if (!seenClusters.has(clusterKey)) {
      seenClusters.add(clusterKey);
      topSites.push(site);
    }
    if (topSites.length === limit) break;
  }

  if (topSites.length < limit) {
    for (const site of candidates) {
      if (!topSites.some((s) => s.id === site.id)) {
        topSites.push(site);
      }
      if (topSites.length === limit) break;
    }
  }

  return topSites;
}

/**
 * Generate gentle, polite clarification prompt with quick-reply buttons
 * @param {string} targetField - Target missing parameter ('region' | 'timing' | 'minAge' | 'feature')
 * @param {Object} state - Current conversational session state
 * @param {Array<string>} allMissing - All missing mandatory parameters
 * @returns {{text: string, state: Object, options: Array<{label: string, value: string, field: string}>, proposals: Array, toolActivity: null}}
 */
export function generateClarificationResponse(targetField, state, allMissing) {
  let text = '';
  let options = [];

  const knownParts = [];
  if (state.timingLabel) knownParts.push(`📅 **מועד:** ${state.timingLabel}`);
  if (state.regionLabel) knownParts.push(`📍 **אזור:** ${state.regionLabel}`);
  if (state.minAgeLabel) {
    const ageIcon = state.isSenior ? '🧓' : state.minAge === 0 ? '👶' : state.minAge <= 4 ? '🧒' : '🥾';
    knownParts.push(`${ageIcon} **גילאים:** ${state.minAgeLabel}`);
  }
  if (state.featureLabel) knownParts.push(`💧 **סגנון:** ${state.featureLabel}`);

  const summaryPrefix = knownParts.length > 0 
    ? `מעולה, רשמתי לפניי:\n${knownParts.join(' • ')}\n\n` 
    : '';

  switch (targetField) {
    case 'region':
      text = `${summaryPrefix}באיזה **אזור בארץ** תרצו לטייל? 🗺️`;
      options = [
        { label: '🏞️ צפון (גליל, גולן וכרמל)', value: 'באזור הצפון', field: 'region' },
        { label: '🌾 מרכז והשרון', value: 'באזור המרכז והשרון', field: 'region' },
        { label: '🏛️ השפלה (שפלת יהודה)', value: 'באזור השפלה ושפלת יהודה', field: 'region' },
        { label: '🏰 ירושלים וים המלח', value: 'באזור ירושלים וים המלח', field: 'region' },
        { label: '🏜️ נגב ודרום', value: 'באזור הנגב והדרום', field: 'region' },
        { label: '🎲 לא משנה לי / כל הארץ', value: 'לא משנה לי האזור, בכל הארץ', field: 'region' },
      ];
      break;

    case 'timing':
      text = `${summaryPrefix}**מתי** אתם מתכננים לצאת למסלול? 📅`;
      options = [
        { label: '☀️ היום', value: 'מתכננים להיום', field: 'timing' },
        { label: '🌅 מחר', value: 'מתכננים למחר', field: 'timing' },
        { label: '📆 מחרתיים', value: 'מתכננים למחרתיים', field: 'timing' },
        { label: '🏕️ סוף השבוע (שבת)', value: 'מתכננים לסוף השבוע', field: 'timing' },
        { label: '🎲 לא משנה לי התאריך', value: 'לא משנה לי התאריך, בימים הקרובים', field: 'timing' },
      ];
      break;

    case 'minAge':
      text = `${summaryPrefix}מה **גיל המטייל הצעיר ביותר** שמצטרף אליכם? 👶`;
      options = [
        { label: '👶 0+ (תינוק / עגלה)', value: 'מטיילים עם עגלה ותינוק 0+', field: 'minAge' },
        { label: '🧒 4+ (ילדים קטנים)', value: 'הילד הצעיר בן 4', field: 'minAge' },
        { label: '🧗 7+ (ילדים בוגרים)', value: 'הילד הצעיר בן 7', field: 'minAge' },
        { label: '🧗‍♂️ 10+ (נוער / מבוגרים)', value: 'כולם בני 10 ומעלה', field: 'minAge' },
        { label: '🎲 לכל הגילאים / לא משנה', value: 'לכל הגילאים, מתאים לכולם', field: 'minAge' },
      ];
      break;

    case 'feature':
      text = `${summaryPrefix}איזה **סגנון מסלול** הכי מתאים לכם? 🌿`;
      options = [
        { label: '💧 הליכה בתוך המים', value: 'רוצים מסלול רטוב עם הליכה במים', field: 'feature' },
        { label: '🌲 יער מוצל וקריר', value: 'מעדיפים יער מוצל ושבילי הליכה', field: 'feature' },
        { label: '🏛️ עתיקות ותצפית', value: 'מעוניינים בעתיקות, מבצר ותצפית נוף', field: 'feature' },
        { label: '🧗 סנפלינג / מסלול אתגרי', value: 'מחפשים סנפלינג או מסלול אתגרי', field: 'feature' },
        { label: '🏊‍♂️ מעיין / בריכת שכשוך', value: 'מחפשים מעיין או בריכה נעימה', field: 'feature' },
        { label: '✨ גם וגם / שילוב סגנונות', value: 'מעדיפים שילוב של מים, צל ונוף - גם וגם', field: 'feature' },
        { label: '🎲 לא משנה לי / הכל מתאים', value: 'לא משנה לי סגנון המסלול, מה שהכי מומלץ ובטוח', field: 'feature' },
      ];
      break;
  }

  return {
    text,
    state,
    options,
    proposals: [],
    toolActivity: null,
  };
}

/**
 * Build explainable rationale (XAI) for site cards
 * @param {Object} site - Candidate site asset
 * @param {Object} state - Current conversational session state
 * @param {Object} [weather] - Weather telemetry object
 * @returns {string} Human-readable Hebrew explainable rationale string
 */
export function buildRationale(site, state, weather) {
  const parts = [];
  const city = state.originCity || state.originName;
  if (site._distKm !== undefined && city) {
    const driveMins = site._driveMinutes || Math.max(10, Math.round(site._distKm * 1.25));
    if (driveMins >= 60) {
      const hours = Math.floor(driveMins / 60);
      const mins = driveMins % 60;
      parts.push(`🚗 כ-${hours} שע' ו-${mins} דק' נסיעה מ${city} (${site._distKm} ק"מ)`);
    } else {
      parts.push(`🚗 כ-${driveMins} דק' נסיעה מ${city} (${site._distKm} ק"מ)`);
    }
  }

  if (site.stroller_accessible || site.min_age === 0) {
    parts.push('נגיש לעגלות ושביל סלול ובטוח');
  } else {
    parts.push(`מתאים בול לגילאי ${site.min_age}+`);
  }

  if (weather) {
    if (weather.isEstimateOnly || weather.isSimulated || weather.isLive === false) {
      parts.push(`${weather.temp} (${weather.conditions}) • הערכה בלבד (Offline)`);
    } else {
      parts.push(`${weather.temp} (${weather.conditions}) ב-${weather.source || 'Tomorrow.io'}`);
    }
  }

  if (site.type?.includes('מים') || site.type?.includes('בריכות')) {
    parts.push('כולל גישה נוחה למים ושכשוך');
  } else if (site.type?.includes('חורש') || site.type?.includes('יער')) {
    parts.push('מסלול עשיר בצל טבעי');
  }

  return parts.join(' • ');
}
