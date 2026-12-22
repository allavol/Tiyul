/**
 * regionHero.js — Curated $0 Region-Themed Visual Hero Fallback (MOD-02 / F07 / D-020)
 *
 * Guarantees 129/129 sites in FloatingMapCard display either a verified photo_url
 * or a crisp, zero-broken-image regional nature banner tailored to each of Israel's 6 regions.
 */

export const REGION_HERO_THEMES = {
  north: {
    gradient: 'linear-gradient(135deg, #065f46 0%, #0d9488 55%, #0284c7 100%)',
    icon: '🌲',
    labelHe: 'גליל, גולן ונחלי הצפון',
    labelEn: 'Galilee, Golan & Northern Streams',
    silhouette: 'M0,85 Q45,32 95,62 T200,45 T310,68 T400,52 L400,110 L0,110 Z',
  },
  haifa_carmel: {
    gradient: 'linear-gradient(135deg, #115e59 0%, #0f766e 50%, #0369a1 100%)',
    icon: '⛰️',
    labelHe: 'הר הכרמל וחוף הים',
    labelEn: 'Mount Carmel & Mediterranean Coast',
    silhouette: 'M0,88 Q70,40 150,68 T290,50 T400,76 L400,110 L0,110 Z',
  },
  center: {
    gradient: 'linear-gradient(135deg, #15803d 0%, #0d9488 60%, #38bdf8 100%)',
    icon: '🌾',
    labelHe: 'מרכז, שרון ומקורות הירקון',
    labelEn: 'Center, Sharon & Coastal Springs',
    silhouette: 'M0,90 Q90,62 180,78 T340,66 T400,82 L400,110 L0,110 Z',
  },
  jerusalem: {
    gradient: 'linear-gradient(135deg, #92400e 0%, #b45309 45%, #0f766e 100%)',
    icon: '🕍',
    labelHe: 'הרי ירושלים ויהודה',
    labelEn: 'Jerusalem & Judean Hills',
    silhouette: 'M0,85 Q60,42 130,66 T260,44 T360,70 T400,58 L400,110 L0,110 Z',
  },
  shephelah: {
    gradient: 'linear-gradient(135deg, #a16207 0%, #65a30d 55%, #0d9488 100%)',
    icon: '🏛️',
    labelHe: 'שפלת יהודה ומערות פעמון',
    labelEn: 'Judean Lowlands & Heritage Caves',
    silhouette: 'M0,88 Q80,55 160,72 T310,56 T400,78 L400,110 L0,110 Z',
  },
  south: {
    gradient: 'linear-gradient(135deg, #9a3412 0%, #d97706 55%, #f59e0b 100%)',
    icon: '🏜️',
    labelHe: 'נגב, מכתשים ומדבר יהודה',
    labelEn: 'Negev Desert, Craters & Canyons',
    silhouette: 'M0,86 L55,58 L95,58 L135,80 L195,46 L255,46 L295,74 L350,55 L400,80 L400,110 L0,110 Z',
  },
};

export function getRegionHeroTheme(asset) {
  const key = asset?.region_group && REGION_HERO_THEMES[asset.region_group]
    ? asset.region_group
    : 'north';
  return { key, ...REGION_HERO_THEMES[key] };
}

export function getSitePhotoUrl(asset) {
  const url = asset?.photo_url || asset?.image_url || '';
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}
