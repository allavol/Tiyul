import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Sparkles, 
  AlertTriangle, 
  ShieldCheck,
  ShieldAlert,
  Radio,
  Heart,
  Share2,
} from 'lucide-react';
import { getSiteWeather, getWaterAdvisory, getAgeBadge, getCategoryIconChar, getSafeAlternatives, formatAuthorityBadge, getAuthorityFullName } from '../utils/weatherUtils';
import { WeatherService } from '../services/WeatherService';
import { getDriveTimeFromOrigin, setOriginCity, getOriginCity, KNOWN_CITIES } from '../services/osrmService';
import { getSiteHazardScenario } from '../services/AgentBotService';
import { AnalyticsService } from '../services/AnalyticsService';
import { buildWhatsAppShareUrl } from '../services/FavoritesService';
import { t, getAssetDisplayName } from '../i18n/translations';
import { getRegionHeroTheme, getSitePhotoUrl } from '../utils/regionHero';
import assetsData from '../../assets_db.json';

/**
 * FloatingMapCard - Simplified, High-Clarity Parent Sentinel Card
 * Features:
 * - Waze as an icon-only button (swapped with X on the far edge)
 * - 4 universal, site-intrinsic metrics (no irrelevant Tel Aviv distance)
 * - Specific hour timeline slider (06:00 - 20:00) with dynamic diurnal temperature & safety indicator
 * - Clean 4-day forecast
 * - Clean text-only trail specs
 * - Subtle, elegant legal disclaimer
 * - 100% theme support (Dark / Light mode)
 */
export default function FloatingMapCard({
  asset,
  onClose,
  activeScenario = 'NORMAL',
  selectedDayIndex = 0,
  onSelectAlternative,
  isFavorite = false,
  onToggleFavorite = null,
  isLightMode = false,
  lang = 'he',
  onAskAgentAboutSite,
}) {
  if (!asset) return null;

  const [activeDay, setActiveDay] = useState(selectedDayIndex);
  const [selectedHour, setSelectedHour] = useState(14); // 06 to 20
  const [liveWeather, setLiveWeather] = useState(null);
  const [driveInfo, setDriveInfo] = useState(null);
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [originCity, setOriginCityState] = useState(() => getOriginCity());
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [alternatives, setAlternatives] = useState([]);
  const [imgFailed, setImgFailed] = useState(false);

  // Reset image error state whenever user selects a different site
  useEffect(() => {
    setImgFailed(false);
  }, [asset?.id]);

  // Fetch travel time incorporating origin city and target hour traffic
  useEffect(() => {
    let isMounted = true;
    if (asset?.lat && asset?.lng) {
      getDriveTimeFromOrigin(asset.lat, asset.lng, selectedHour)
        .then((info) => {
          if (isMounted && info?.durationMins) setDriveInfo(info);
        })
        .catch(() => {});
    } else {
      setDriveInfo(null);
    }
    return () => { isMounted = false; };
  }, [asset?.lat, asset?.lng, selectedHour, originCity]);

  // Synchronize origin city if changed elsewhere
  useEffect(() => {
    const handleCityEvent = (e) => {
      const newCity = e.detail?.city || getOriginCity();
      setOriginCityState(newCity);
    };
    window.addEventListener('tiyuli_origin_city_changed', handleCityEvent);
    return () => window.removeEventListener('tiyuli_origin_city_changed', handleCityEvent);
  }, []);

  // Build 4-day forecast data
  const fourDaysForecast = useMemo(() => {
    const days = [];
    const now = new Date();
    const dayNames = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'];

    for (let i = 0; i < 4; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);

      const label = i === 0 ? 'היום' : i === 1 ? 'מחר' : `יום ${dayNames[d.getDay()]}`;
      const dateStr = `${d.getDate()}/${d.getMonth() + 1}`;
      const weather = getSiteWeather(asset, activeScenario, i);
      const waterAdv = getWaterAdvisory(asset);
      const isDaySafe = weather.isTempSafe && weather.isRainSafe && (!waterAdv || waterAdv.level !== 'danger');
      const isDayWarning = waterAdv && waterAdv.level === 'warning';
      const isFloodRisk = activeScenario === 'FLOOD' && weather.isFloodVulnerable;

      const rainStr = (weather.rain || '').split('•')[0].trim();
      const rainMatch = rainStr.match(/(\d+)/);
      const rainMmVal = rainMatch ? Number(rainMatch[1]) : 0;

      let weatherIcon = '☀️';
      if (isFloodRisk) weatherIcon = '🌊';
      else if (activeScenario === 'FLOOD' || rainMmVal > 0) weatherIcon = '🌧️';
      else if (activeScenario === 'HEATWAVE' || !weather.isTempSafe) weatherIcon = '🌡️';
      else if (weather.tempVal < 23) weatherIcon = '🌤️';

      days.push({
        index: i,
        label,
        dateStr,
        weather,
        weatherIcon,
        isFloodRisk,
        isSafe: isDaySafe,
        isWarning: isDayWarning,
      });
    }
    return days;
  }, [asset, activeScenario]);

  const fallbackWeather = getSiteWeather(asset, activeScenario, activeDay);
  const waterAdvisory = getWaterAdvisory(asset);
  const ageBadge = getAgeBadge(asset.min_age, isLightMode);
  const categoryIcon = getCategoryIconChar(asset);

  // Fetch live Open-Meteo / Tomorrow.io forecast for ANY selected trip day (0..3)
  useEffect(() => {
    let isMounted = true;
    if (activeScenario === 'NORMAL') {
      WeatherService.fetchLiveWeather(asset, activeDay)
        .then((data) => {
          if (isMounted && data) setLiveWeather(data);
        })
        .catch(() => {});
    } else {
      setLiveWeather(null);
    }
    return () => { isMounted = false; };
  }, [asset?.id, activeDay, activeScenario]);

  // Base weather calculation (uses live forecast on any chosen day when available)
  const effectiveWeather = (liveWeather && activeScenario === 'NORMAL')
    ? {
        ...fallbackWeather,
        tempVal: liveWeather.tempMax || parseInt(liveWeather.temp, 10) || fallbackWeather.tempVal,
        isTempSafe: liveWeather.isTempSafe,
        isRainSafe: liveWeather.isRainSafe,
        isLive: liveWeather.isLive ?? true,
        sourceLabel: liveWeather.badgeText || `${liveWeather.source || 'Live Weather'} (${liveWeather.fetchTime})`,
      }
    : {
        ...fallbackWeather,
        isLive: false,
        sourceLabel: activeDay === 0 ? 'מודל מקומי (Open-Meteo)' : `תחזית ליום ${activeDay + 1}`,
      };

  // Diurnal hourly calculation based on selectedHour (06:00 to 20:00)
  // Peak at 14:00, coolest at 06:00
  const hourDelta = useMemo(() => {
    if (selectedHour <= 8) return -6;
    if (selectedHour <= 11) return -3;
    if (selectedHour <= 15) return 0;
    if (selectedHour <= 18) return -3;
    return -5;
  }, [selectedHour]);

  const displayTemp = effectiveWeather.tempVal + hourDelta;
  const isPeriodTempSafe = displayTemp < 37;
  const isSafe = isPeriodTempSafe && effectiveWeather.isRainSafe && (!waterAdvisory || waterAdvisory.level !== 'danger');
  const isWarning = waterAdvisory && waterAdvisory.level === 'warning';

  // Compute nearest weather-safe alternatives automatically whenever extreme weather is forecasted on the trip day
  const extremeWeatherScenario = !effectiveWeather.isRainSafe
    ? 'FLOOD'
    : (!isPeriodTempSafe || !effectiveWeather.isTempSafe)
      ? 'HEATWAVE'
      : activeScenario;

  useEffect(() => {
    if (!isSafe && asset) {
      setAlternatives(getSafeAlternatives(asset, assetsData, extremeWeatherScenario, activeDay, 3));
      // Automatically surface the nearest weather-safe alternative without requiring a manual click
      setShowAlternatives(true);
    } else {
      setAlternatives([]);
      setShowAlternatives(false);
    }
  }, [isSafe, asset, extremeWeatherScenario, activeDay]);

  // Entry fee label + official payment/booking link for paid sites
  const isFree = !asset.entry_fee || asset.entry_fee.includes('חינם') || asset.entry_fee.toLowerCase().includes('free');
  const entryFeeLabel = isFree
    ? (lang === 'en' ? 'Free' : 'חינם')
    : (lang === 'en' ? 'Paid Entry' : 'בתשלום');
  const paymentUrl = !isFree
    ? (asset.payment_url || asset.booking_url || asset.website || `https://www.parks.org.il/?s=${encodeURIComponent(asset.name || '')}`)
    : null;

  // Format hour label
  const hourString = `${selectedHour < 10 ? '0' : ''}${selectedHour}:00`;

  // Dynamic Theme Palette Tokens — Option 2: Limestone & Single Deep Cypress (אבן וברוש)
  const theme = {
    cardBg: isLightMode
      ? 'bg-white/98 text-[#181D1A] border-[#D8DFD9] shadow-[0_16px_40px_rgba(24,29,26,0.12)]'
      : 'bg-[#171C19]/98 text-[#ECEFEA] border-[#2B352F] shadow-[0_20px_50px_rgba(0,0,0,0.55)]',
    boxBg: isLightMode
      ? 'bg-[#F6F7F5] border-[#D8DFD9]'
      : 'bg-[#111513]/85 border-[#2B352F]',
    titleColor: isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]',
    subTextColor: isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]',
    accentText: isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]',
    activeDayBorder: isLightMode
      ? 'bg-[#E8F2EE] border-[#1F5E4B] text-[#181D1A]'
      : 'bg-[#182D26] border-[#3FB58E] text-[#ECEFEA]',
    inactiveDayBg: isLightMode
      ? 'bg-white hover:bg-[#F1F3F0] text-[#535E58] border-[#D8DFD9]'
      : 'bg-[#1E2521]/70 hover:bg-[#1E2521] text-[#95A19A] border-[#2B352F]',
  };

  return (
    <div 
      className={`fixed top-20 left-3 right-3 sm:absolute sm:top-16 sm:left-4 sm:right-auto sm:w-[372px] z-[1300] backdrop-blur-xl p-3.5 rounded-2xl border animate-floating-card font-body select-none pointer-events-auto max-h-[88vh] overflow-y-auto no-scrollbar transition-colors duration-200 tabular-nums ${theme.cardBg}`}
      style={{ direction: lang === 'en' ? 'ltr' : 'rtl' }}
    >
      {/* ── 1. Top Header: Clean Title & Isolated Close X (Trail Dossier) ──── */}
      <div className="flex items-start justify-between gap-2.5 pb-2.5 border-b mb-2.5" style={{ borderColor: isLightMode ? '#DCE2D8' : '#2C3B35' }}>
        
        {/* Right side: Site Avatar & Title & Subtitle */}
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 border mt-0.5" style={{
            background: isLightMode ? '#E4F0EB' : 'rgba(76,175,130,0.16)',
            borderColor: isLightMode ? '#A7D7BE' : 'rgba(76,175,130,0.34)',
          }}>
            <span>{categoryIcon}</span>
          </div>

          <div className="min-w-0 flex-1">
            <h3 className={`text-base font-extrabold truncate leading-tight font-display tracking-tight ${theme.titleColor}`}>
              {getAssetDisplayName(asset, lang)}
            </h3>

            {/* Subtitle row: Region and Travel Time (clean spacing, no middot noise) */}
            <div className="flex items-center gap-2.5 mt-1 flex-wrap text-[11px] tabular-nums">
              <span className={`font-bold ${theme.accentText}`}>
                {asset.region}
              </span>
              {driveInfo && (
                <div className="relative inline-block">
                  <button
                    onClick={() => setShowCityPicker((prev) => !prev)}
                    className={`font-semibold transition flex items-center gap-1 cursor-pointer ${
                      isLightMode ? 'text-[#1D5B9B] hover:text-[#1B4D3E]' : 'text-[#5EA3E8] hover:text-[#4CAF82]'
                    }`}
                    title={`נסיעה מ${originCity}. לחצו לשינוי נקודת מוצא`}
                  >
                    <span>~{driveInfo.durationMins} דק׳ מ{originCity}</span>
                  </button>

                  {/* Inline Origin City Picker Popup */}
                  {showCityPicker && (
                    <div className="absolute top-full right-0 mt-1 z-50 p-2.5 rounded-2xl shadow-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 min-w-[200px] text-xs animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-slate-800 dark:text-zinc-200 text-[11px]">מאיפה יוצאים?</span>
                        <button
                          onClick={() => setShowCityPicker(false)}
                          className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                        >
                          ✕
                        </button>
                      </div>
                      <select
                        value={originCity}
                        onChange={(e) => {
                          const c = e.target.value;
                          setOriginCity(c);
                          setOriginCityState(c);
                          setShowCityPicker(false);
                        }}
                        className="w-full p-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-zinc-100 font-bold outline-none cursor-pointer text-xs"
                      >
                        {Object.keys(KNOWN_CITIES).map((city) => (
                          <option key={city} value={city}>
                            🚗 מ{city}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Left side: Favorite Heart + Isolated Clean Close X */}
        <div className="shrink-0 pt-0.5 flex items-center gap-1.5">
          {onToggleFavorite && (
            <button
              type="button"
              data-testid="favorite-toggle-btn"
              onClick={() => onToggleFavorite(asset.id)}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? (lang === 'en' ? 'Remove from favorites' : 'הסר ממועדפים') : (lang === 'en' ? 'Save to favorites' : 'שמור למועדפים')}
              title={isFavorite ? (lang === 'en' ? 'Remove from favorites' : 'הסר ממועדפים') : (lang === 'en' ? 'Save to favorites' : 'שמור למועדפים')}
              className={`w-8 h-8 rounded-full border transition flex items-center justify-center active:scale-95 cursor-pointer ${
                isFavorite
                  ? 'bg-rose-50 border-rose-300 text-rose-600 dark:bg-rose-500/20 dark:border-rose-500/40 dark:text-rose-300'
                  : isLightMode
                    ? 'bg-[#F6F7F5] hover:bg-rose-50 text-[#535E58] hover:text-rose-600 border-[#D8DFD9]'
                    : 'bg-[#1E2521] hover:bg-rose-500/15 text-[#95A19A] hover:text-rose-300 border-[#2B352F]'
              }`}
            >
              <Heart size={14} className={isFavorite ? 'fill-current' : ''} />
            </button>
          )}
          <button
            onClick={onClose}
            className={`w-8 h-8 rounded-full border transition flex items-center justify-center active:scale-95 ${
              isLightMode 
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200' 
                : 'bg-slate-800/80 hover:bg-slate-700 text-zinc-300 border-white/10'
            }`}
            title={lang === 'en' ? 'Close' : 'סגור'}
            aria-label="סגור חלון"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* ── 1.5 Hero Visual Cover (129/129: Verified Photo or Curated Region Hero — F07) ── */}
      {(() => {
        const photoUrl = getSitePhotoUrl(asset);
        const hero = getRegionHeroTheme(asset);
        if (photoUrl && !imgFailed) {
          return (
            <div className="w-full h-36 rounded-2xl overflow-hidden mb-2.5 bg-slate-900 flex-shrink-0 relative">
              <img
                src={photoUrl}
                alt={getAssetDisplayName(asset, lang)}
                className="w-full h-full object-cover"
                loading="lazy"
                onError={() => setImgFailed(true)}
              />
            </div>
          );
        }
        return (
          <div
            data-testid="region-hero-fallback"
            className="w-full h-24 rounded-2xl overflow-hidden mb-2.5 flex-shrink-0 relative flex items-end p-3 text-white shadow-inner"
            style={{ background: hero.gradient }}
          >
            <svg
              viewBox="0 0 400 110"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
              aria-hidden="true"
            >
              <path d={hero.silhouette} fill="#0f172a" />
            </svg>
            <div className="relative z-10 flex items-center gap-2">
              <span className="text-lg leading-none">{hero.icon}</span>
              <span className="text-[11px] font-bold tracking-tight drop-shadow-sm">
                {lang === 'en' ? hero.labelEn : hero.labelHe}
              </span>
            </div>
          </div>
        );
      })()}

      {/* ── 2. Upper Metrics: Spotify-Style Horizontal Chips (Option B) ─────── */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-2.5">
        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border whitespace-nowrap shadow-2xs ${ageBadge.color}`}>
          <span>{ageBadge.icon}</span>
          <span>{ageBadge.label}</span>
        </span>

        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border whitespace-nowrap shadow-2xs ${
          asset.stroller_accessible 
            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' 
            : isLightMode ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-slate-800 text-zinc-400 border-white/10'
        }`}>
          <span>♿</span>
          <span>{asset.stroller_accessible ? 'נגיש לעגלות' : 'ללא עגלות'}</span>
        </span>

        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border whitespace-nowrap shadow-2xs ${
          isLightMode ? 'bg-white text-slate-800 border-slate-200' : 'bg-slate-800 text-zinc-200 border-white/10'
        }`}>
          <span>🚶‍♂️</span>
          <span>{asset.trail_length_km ? `${asset.trail_length_km} ק״מ (${asset.difficulty || 'קל'})` : asset.difficulty || 'מסלול קל'}</span>
        </span>

        {isFree ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border whitespace-nowrap shadow-2xs text-emerald-700 bg-emerald-500/10 dark:text-emerald-300 border-emerald-500/30">
            <span>🎟️</span>
            <span>{entryFeeLabel}</span>
          </span>
        ) : (
          <a
            href={paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="paid-entry-link"
            onClick={() => AnalyticsService.track('paid_ticket_click', { site_id: asset.id, source: 'floating_card', lang })}
            title={lang === 'en' ? 'View official ticket fees & reservation details' : `פרטי תשלום והזמנת כרטיסים עבור ${asset.name}`}
            className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border whitespace-nowrap shadow-2xs text-amber-900 bg-amber-500/20 hover:bg-amber-500/30 dark:text-amber-200 border-amber-500/40 underline underline-offset-2 transition cursor-pointer"
          >
            <span>💳</span>
            <span>{lang === 'en' ? 'Paid — Fees & Tickets ↗' : 'בתשלום · פרטי תשלום ↗'}</span>
          </a>
        )}

        {asset.type?.includes('מים') && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border whitespace-nowrap shadow-2xs bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30">
            <span>💧</span>
            <span>{lang === 'en' ? 'Springs & Water' : 'מעיינות ומים'}</span>
          </span>
        )}
      </div>

      {/* English/Hebrew Factual Trail Summary (F12) */}
      {(lang === 'en' ? asset.description_en : asset.description) && (
        <p className={`text-[11px] leading-relaxed mb-2.5 px-2.5 py-2 rounded-xl border ${theme.boxBg} ${theme.subTextColor}`}>
          {lang === 'en' ? asset.description_en : asset.description}
        </p>
      )}

      {/* ── 3. Water Advisory Banner (if active) ───────────────────────────── */}
      {waterAdvisory && (
        <div className={`p-2 rounded-2xl text-xs flex items-center gap-2 border mb-2.5 ${
          waterAdvisory.level === 'danger'
            ? 'bg-red-500/10 text-red-700 dark:text-red-200 border-red-500/30'
            : 'bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-500/30'
        }`}>
          <AlertTriangle size={15} className="shrink-0 text-red-500" />
          <div className="min-w-0">
            <strong className="block text-[10.5px] font-bold">{waterAdvisory.title}</strong>
            <span className="text-[9.5px] opacity-90">{waterAdvisory.desc}</span>
          </div>
        </div>
      )}

      {/* ── 4. 4-Day Forecast Strip ────────────────────────────────────────── */}
      <div className={`p-2 rounded-2xl border mb-2.5 ${theme.boxBg}`}>
        <div className="flex items-center justify-between mb-1.5 px-1 gap-2">
          <span className={`text-[10px] font-bold uppercase tracking-wider ${theme.subTextColor}`}>
            תחזית ל-4 ימים
          </span>
          <span className={`text-[10px] font-bold truncate ${theme.accentText}`}>
            {fourDaysForecast[activeDay]?.label} ({fourDaysForecast[activeDay]?.dateStr})
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          {fourDaysForecast.map((day) => {
            const isSelected = activeDay === day.index;
            return (
              <button
                key={day.index}
                onClick={() => setActiveDay(day.index)}
                className={`p-1.5 rounded-xl flex flex-col items-center justify-between border transition-all text-center relative ${
                  isSelected ? theme.activeDayBorder : theme.inactiveDayBg
                }`}
              >
                <span className={`text-[10px] font-bold leading-tight ${isSelected ? theme.accentText : ''}`}>
                  {day.label}
                </span>

                <div className="text-base my-0.5">
                  {day.weatherIcon}
                </div>

                <span className={`text-xs font-black font-mono leading-none ${isSelected ? theme.titleColor : theme.subTextColor}`}>
                  {day.weather.tempVal}°
                </span>

                <span className={`text-[7.5px] font-bold px-1 py-0.2 mt-1 rounded leading-tight w-full truncate ${
                  day.isSafe && !day.isWarning
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : day.isWarning
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-red-500/15 text-red-600 dark:text-red-300'
                }`}>
                  {day.isSafe && !day.isWarning ? 'בטוח' : day.isWarning ? 'זהירות' : 'סגור'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 5. Hourly Slider Widget (06:00 to 20:00) ───────────────────────── */}
      <div className={`p-2.5 rounded-2xl border mb-2.5 ${theme.boxBg}`}>
        <div className="flex items-center justify-between mb-1">
          <span className={`text-[10px] font-bold uppercase tracking-wider ${theme.subTextColor}`}>
            סליידר שעות (בדיקת שעה ספציפית)
          </span>
          <div className="flex items-center gap-1.5">
            <span className={`text-xs font-black font-mono ${theme.titleColor}`}>
              {hourString}
            </span>
            <span className="text-xs font-black font-mono text-teal-500">
              {displayTemp}°C
            </span>
          </div>
        </div>

        {/* Slider Input */}
        <div className="py-1">
          <input
            type="range"
            min="6"
            max="20"
            step="1"
            value={selectedHour}
            onChange={(e) => setSelectedHour(Number(e.target.value))}
            className="w-full h-2 rounded-lg cursor-pointer accent-teal-500"
            aria-label="סליידר בחירת שעה"
          />
        </div>

        {/* Time tick labels */}
        <div className="flex justify-between text-[8.5px] font-mono font-bold text-slate-400 -mt-0.5 px-0.5">
          <span>06:00</span>
          <span>09:00</span>
          <span>12:00</span>
          <span>15:00</span>
          <span>18:00</span>
          <span>20:00</span>
        </div>

        {/* Dynamic Safety Pill based on selected hour & temp */}
        <div className={`mt-2 py-1.5 px-2.5 rounded-xl text-center text-[11px] font-black border transition-all flex items-center justify-center gap-1.5 ${
          isSafe && !isWarning
            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
            : isWarning
            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
            : 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/30'
        }`}>
          {isSafe && !isWarning ? (
            <>
              <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
              <span>
                {displayTemp >= 33 
                  ? `בטוח לטיול ב-${hourString} (${displayTemp}°C) — שעות חמות, חובה כובע ומים רבים` 
                  : `בטוח ומומלץ לטיול ב-${hourString} (${displayTemp}°C) ✓`}
              </span>
            </>
          ) : isWarning ? (
            <>
              <AlertTriangle size={14} className="text-amber-500 shrink-0" />
              <span>זהירות — עומס שטח או אזהרת מים ב-${hourString} ({displayTemp}°C)</span>
            </>
          ) : (
            <>
              <ShieldAlert size={14} className="text-red-500 shrink-0" />
              <span>עומס חום כבד ב-${hourString} (${displayTemp}°C) — מומלץ להקדים לבוקר</span>
            </>
          )}
        </div>

        {/* Dynamic Traffic & Drive Time based on selected hour */}
        {driveInfo && (
          <div className="mt-2 py-1.5 px-2.5 rounded-xl border flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm">🚗</span>
              <div className="text-[10.5px] truncate">
                <span className="font-bold text-slate-700 dark:text-zinc-200">
                  נסיעה מ{originCity} ({hourString}):
                </span>{' '}
                <span className="font-black text-teal-600 dark:text-teal-400 font-mono">
                  ~{driveInfo.durationMins} דק׳
                </span>
                <span className={`mr-1 text-[10px] font-bold ${driveInfo.isPeak ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  ({driveInfo.trafficStatus} {driveInfo.trafficIcon})
                </span>
              </div>
            </div>
            <button
              onClick={() => setShowCityPicker((prev) => !prev)}
              className="text-[9.5px] font-bold text-teal-600 hover:text-teal-700 dark:text-teal-400 hover:underline shrink-0 mr-1 cursor-pointer"
              title="שינוי נקודת מוצא"
            >
              שנה עיר ✏️
            </button>
          </div>
        )}
      </div>

      {/* ── 6. Bottom Specs & Features (Pure Text, No Emojis Next to Words) ─── */}
      <div className={`p-2 rounded-2xl border mb-2 flex items-center justify-between text-[11px] font-bold ${theme.boxBg}`}>
        <span className={theme.titleColor}>
          {asset.trail_length_km ? `${asset.trail_length_km} ק״מ` : 'מסלול מעגלי'}
        </span>
        <span className="text-slate-300 dark:text-slate-600">•</span>
        <span className={theme.accentText}>
          {asset.type?.includes('מים') ? 'מעיינות ומים זורמים' : asset.type?.[0] || 'שמורת טבע'}
        </span>
        <span className="text-slate-300 dark:text-slate-600">•</span>
        <span className={theme.subTextColor}>
          {asset.difficulty || 'קל למשפחות'}
        </span>
      </div>

      {/* ── Dual Action Hub: Waze Navigation & What-If Simulation (Option B) ── */}
      <div className="grid grid-cols-2 gap-2 mb-2.5">
        {/* Waze Primary CTA Button */}
        <a
          href={`https://waze.com/ul?ll=${asset.lat},${asset.lng}&navigate=yes`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => AnalyticsService.track('waze_navigate_click', { site_id: asset.id, region_group: asset.region_group || 'unknown', lang })}
          title={t(lang, 'wazeCta')}
          aria-label={t(lang, 'wazeCta')}
          className="py-2.5 px-3 rounded-2xl font-bold text-xs bg-[#33ccff] hover:bg-[#28b8eb] text-slate-900 shadow-md flex items-center justify-center gap-1.5 transition active:scale-98 border border-[#1cb8e8]/40"
        >
          {/* Authentic Waze Vector */}
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 32 32" fill="none">
            <circle cx="10" cy="24" r="2.2" fill="#0f172a" />
            <circle cx="22" cy="24" r="2.2" fill="#0f172a" />
            <path 
              d="M26 15c0-5.523-4.477-10-10-10S6 9.477 6 15c0 2.2.71 4.23 1.92 5.88L6.5 24.5l4.15-1.12C12.18 24.36 14.04 25 16 25c5.523 0 10-4.477 10-10z" 
              fill="#ffffff" 
              stroke="#0f172a" 
              strokeWidth="1.6" 
              strokeLinejoin="round"
            />
            <circle cx="12" cy="14" r="1.5" fill="#0f172a" />
            <circle cx="20" cy="14" r="1.5" fill="#0f172a" />
            <path 
              d="M12.5 17.5c1 1.2 2.2 1.8 3.5 1.8s2.5-.6 3.5-1.8" 
              stroke="#0f172a" 
              strokeWidth="1.6" 
              strokeLinecap="round" 
            />
          </svg>
          <span className="truncate font-black">{t(lang, 'wazeCta')}</span>
        </a>

        {/* What-If Simulation Button */}
        {onAskAgentAboutSite && (() => {
          const scenario = getSiteHazardScenario(asset);
          return (
            <button
              onClick={() => {
                AnalyticsService.track('what_if_crisis_triggered', {
                  scenario: scenario.type || 'hazard',
                  site_id: asset.id,
                  region_group: asset.region_group || 'unknown',
                  lang,
                });
                onAskAgentAboutSite(asset, scenario.prompt);
              }}
              className={`py-2.5 px-3 rounded-2xl font-bold text-xs border flex items-center justify-center gap-1.5 transition active:scale-98 shadow-xs cursor-pointer ${
                isLightMode
                  ? 'bg-amber-50/90 hover:bg-amber-100/90 text-amber-900 border-amber-300'
                  : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}
              title={`What-If safety simulation for ${getAssetDisplayName(asset, lang)}`}
            >
              <ShieldAlert size={14} className="text-amber-500 shrink-0" />
              <span className="truncate">{t(lang, 'whatIfBtn')}</span>
            </button>
          );
        })()}
      </div>

      {/* One-Tap WhatsApp Family Itinerary Share (F13 / #14) */}
      <a
        href={buildWhatsAppShareUrl(asset, lang, { temp: `${displayTemp}°C` })}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="whatsapp-share-btn"
        onClick={() => AnalyticsService.track('whatsapp_share_click', { site_id: asset.id, source: 'floating_card', lang })}
        className={`w-full mb-2.5 py-2 px-3 rounded-xl font-bold text-xs border flex items-center justify-center gap-2 transition active:scale-[0.98] ${
          isLightMode
            ? 'bg-[#E8F2EE] hover:bg-[#D8EAE2] text-[#1F5E4B] border-[#C9DED5]'
            : 'bg-[#182D26] hover:bg-[#1E3B31] text-[#3FB58E] border-[#26463B]'
        }`}
      >
        <Share2 size={13} className="shrink-0" />
        <span>{lang === 'en' ? 'Share Trail Plan on WhatsApp' : 'שתפו מסלול מוכן בוואטסאפ'}</span>
      </a>

      {/* ── 7. Automatic Nearest Weather-Safe Alternative (when forecast shows extreme weather) ── */}
      {!isSafe && alternatives.length > 0 && (
        <div className="mb-2" data-testid="auto-safe-alternatives">
          <div className={`p-2.5 rounded-2xl border space-y-1.5 ${
            isLightMode
              ? 'bg-emerald-50/80 border-emerald-300'
              : 'bg-emerald-950/30 border-emerald-500/30'
          }`}>
            <div className="flex items-center justify-between gap-2">
              <h5 className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <Sparkles size={13} />
                <span>
                  {lang === 'en'
                    ? 'Extreme weather forecast — Nearest safe alternative:'
                    : 'זוהה מזג אוויר קיצוני ביום הטיול — החלופה הבטוחה הקרובה ביותר:'}
                </span>
              </h5>
            </div>
            {alternatives.map((alt, idx) => (
              <div
                key={alt.id}
                onClick={() => onSelectAlternative && onSelectAlternative(alt)}
                className={`flex items-center justify-between p-2 rounded-xl border cursor-pointer transition ${
                  idx === 0
                    ? isLightMode
                      ? 'bg-white hover:bg-emerald-100/70 border-emerald-400 shadow-xs'
                      : 'bg-slate-900/90 hover:bg-emerald-900/40 border-emerald-400/50'
                    : isLightMode
                      ? 'bg-white/80 hover:bg-emerald-50 border-slate-200'
                      : 'bg-slate-950/60 hover:bg-slate-900 border-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm shrink-0">{getCategoryIconChar(alt)}</span>
                  <div className="flex flex-col min-w-0">
                    <span className={`text-[11px] font-bold truncate ${theme.titleColor}`}>
                      {getAssetDisplayName(alt, lang)}
                    </span>
                    <span className={`text-[9px] truncate ${theme.subTextColor}`}>{alt.region}</span>
                  </div>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <span className={`text-[9.5px] font-mono ${theme.subTextColor}`}>
                    {alt.distanceKm.toFixed(1)} {lang === 'en' ? 'km' : 'ק"מ'}
                  </span>
                  <span className="text-[8px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded font-bold">
                    {idx === 0 ? (lang === 'en' ? 'Closest Safe ✓' : 'הכי קרוב ובטוח ✓') : (lang === 'en' ? 'Safe ✓' : 'בטוח ✓')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── 8. Compact Safety Disclaimer (Subtle 1-Line Text) ──────────────── */}
      <div className={`text-[9.5px] leading-relaxed text-center pt-1.5 pb-0.5 border-t ${theme.subTextColor}`} style={{ borderColor: isLightMode ? '#e2e8f0' : 'rgba(255,255,255,0.08)' }}>
        {t(lang, 'cardDisclaimer')}
      </div>

      {/* ── 9. Live Source & Attribution Footer ────────────────────────────── */}
      <div className="pt-1 text-[8px] flex items-center justify-between opacity-70" style={{ color: isLightMode ? '#64748b' : '#94a3b8' }}>
        <span className={`flex items-center gap-1 ${effectiveWeather.isLive ? 'text-teal-600 dark:text-teal-400 font-bold' : ''}`}>
          <Radio size={8} className={effectiveWeather.isLive ? 'animate-pulse' : ''} />
          <span>{effectiveWeather.sourceLabel}</span>
        </span>
        <span>{asset.org || 'רט"ג ומשרד הבריאות'}</span>
      </div>
    </div>
  );
}
