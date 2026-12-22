/**
 * FavoritesService.js — $0 Client-Side Saved Trails & One-Tap WhatsApp Share (F13 / #14)
 *
 * - Persists favorite hiking site IDs in localStorage (zero backend, zero PII)
 * - Generates clean, ready-to-send Hebrew/English WhatsApp trip cards with Waze link & deep-link (?site=<id>)
 */

export const FAVORITES_STORAGE_KEY = 'tiyuli_favorite_site_ids_v1';

export function loadFavoriteIds(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const raw = storage?.getItem?.(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id) => typeof id === 'number' || typeof id === 'string'))];
  } catch {
    return [];
  }
}

export function saveFavoriteIds(ids, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    storage?.setItem?.(FAVORITES_STORAGE_KEY, JSON.stringify([...new Set(ids)]));
    return true;
  } catch {
    return false;
  }
}

export function toggleFavoriteId(currentIds, siteId, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const exists = currentIds.includes(siteId);
  const next = exists ? currentIds.filter((id) => id !== siteId) : [...currentIds, siteId];
  saveFavoriteIds(next, storage);
  return next;
}

export function getInitialSiteIdFromUrl(search = typeof window !== 'undefined' ? window.location.search : '') {
  try {
    const params = new URLSearchParams(search || '');
    const raw = params.get('site');
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export function buildSiteDeepLink(siteId, lang = 'he', baseUrl = null) {
  const origin =
    baseUrl ||
    (typeof window !== 'undefined' && window.location?.origin && window.location?.pathname
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://allavol.github.io/Tiyul/');
  const cleanBase = origin.endsWith('/') ? origin : `${origin}/`;
  const params = new URLSearchParams();
  if (lang === 'en') params.set('lang', 'en');
  if (siteId) params.set('site', String(siteId));
  return `${cleanBase}?${params.toString()}`;
}

export function buildWhatsAppShareText(asset, lang = 'he', options = {}) {
  if (!asset) return '';
  const isEn = lang === 'en';
  const name = isEn ? (asset.name_en || asset.name) : asset.name;
  const region = isEn ? (asset.region_group || asset.region || 'Israel') : (asset.region || 'ישראל');
  const minAge = asset.min_age ?? 0;
  const ageText = isEn
    ? (minAge === 0 ? 'Stroller friendly (0+)' : `Age ${minAge}+`)
    : (minAge === 0 ? 'גיל 0+ (נגיש לעגלות)' : `גיל ${minAge}+`);
  const isPaid = Boolean(
    asset.entry_fee &&
    !asset.entry_fee.includes('חינם') &&
    !asset.entry_fee.toLowerCase().includes('free')
  );
  const feeText = isEn
    ? (isPaid ? 'Paid Entry (INPA)' : 'Free Entry')
    : (isPaid ? 'כניסה בתשלום (רט"ג)' : 'כניסה חינם');
  const temp = options.temp || asset.weather?.temp || '';
  const wazeUrl = `https://waze.com/ul?ll=${asset.lat},${asset.lng}&navigate=yes`;
  const deepLink = buildSiteDeepLink(asset.id, lang, options.baseUrl);

  if (isEn) {
    const lines = [
      `🌿 Tiyuli Trail Recommendation: ${name}`,
      `📍 Region: ${region} | 🥾 ${ageText} | 🎟️ ${feeText}`,
    ];
    if (temp) lines.push(`☀️ Forecast: ${temp}`);
    lines.push(`🚗 Navigate with Waze: ${wazeUrl}`);
    lines.push(`🗺️ View safety & map details: ${deepLink}`);
    return lines.join('\n');
  }

  const lines = [
    `🌿 המלצת טיול מ"לאן נטייל?": ${name}`,
    `📍 אזור: ${region} | 🥾 ${ageText} | 🎟️ ${feeText}`,
  ];
  if (temp) lines.push(`☀️ תחזית: ${temp}`);
  lines.push(`🚗 ניווט ישיר ב-Waze: ${wazeUrl}`);
  lines.push(`🗺️ פרטים, שעות ותחזית במפה: ${deepLink}`);
  return lines.join('\n');
}

export function buildWhatsAppShareUrl(asset, lang = 'he', options = {}) {
  const text = buildWhatsAppShareText(asset, lang, options);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
