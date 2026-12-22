import React from 'react';
import { MapPin, Tag, Calendar, RotateCcw, Footprints, Car, Globe, Sun, Moon, ShieldCheck, ShieldAlert } from 'lucide-react';
import { KNOWN_CITIES } from '../services/osrmService';
import { t, getCityDisplayName } from '../i18n/translations';

export default function LuxeTopBar({
  selectedRegion,
  onRegionChange,
  selectedCategory,
  onCategoryChange,
  selectedDifficulty,
  onDifficultyChange,
  originCity = 'תל אביב',
  onOriginCityChange,
  visitDate,
  daysAhead,
  isOutOfHorizon,
  onDateChange,
  onClear,
  isProcessing,
  totalAssetsCount,
  isLightMode = false,
  lang = 'he',
  onToggleLang,
  onToggleTheme,
  onOpenSafetyModal,
  agentStatus = 'ONLINE',
}) {
  const selectText = isLightMode ? 'text-[#131A16]' : 'text-[#EEF2EF]';
  const optionClass = isLightMode ? 'bg-white text-[#131A16]' : 'bg-[#18211E] text-[#EEF2EF]';
  const dividerClass = isLightMode ? 'border-[#DCE2D8]' : 'border-[#2C3B35]';
  const isCrisis = agentStatus === 'ALERT_REROUTED';

  return (
    <header
      data-testid="ux1-command-header"
      dir={lang === 'en' ? 'ltr' : 'rtl'}
      className={`w-full px-3 sm:px-4 py-2 border-b z-[1000] transition-colors ${
        isLightMode
          ? 'bg-white border-[#DCE2D8] shadow-[0_2px_12px_rgba(19,26,22,0.05)]'
          : 'bg-[#141C19] border-[#2C3B35] shadow-[0_4px_18px_rgba(0,0,0,0.35)]'
      }`}
    >
      {/* UX 1 Single-Row Command Strip (Desktop) / Compact 2-tier scrollable strip (Mobile) */}
      <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 w-full">

        {/* 1. Brand Identity with Authentic Israeli Trail Blaze Mark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="trail-blaze-mark" aria-hidden="true" />
          <div className="flex items-center gap-2">
            <h1 className={`m-0 text-base sm:text-lg font-extrabold tracking-tight leading-none whitespace-nowrap font-display ${
              isLightMode ? 'text-[#131A16]' : 'text-[#EEF2EF]'
            }`}>
              {t(lang, 'brandTitle')}
            </h1>
            <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold whitespace-nowrap tabular-nums ${
              isLightMode
                ? 'bg-[#E4F0EB] text-[#1B4D3E]'
                : 'bg-[#4CAF82]/15 text-[#4CAF82]'
            }`}>
              {totalAssetsCount} {t(lang, 'sitesCountSuffix')}
            </span>
          </div>
        </div>

        {/* 2. Unified Single-Line Command Filter Strip */}
        <div className={`order-3 xl:order-2 flex items-center flex-nowrap overflow-x-auto no-scrollbar max-w-full rounded-xl border p-1 gap-0.5 ${
          isLightMode
            ? 'bg-[#EFF2EC] border-[#DCE2D8]'
            : 'bg-[#18211E] border-[#2C3B35]'
        }`}>
          {/* Origin City */}
          {onOriginCityChange && (
            <div className={`flex items-center gap-1.5 h-8 px-2.5 shrink-0 border-e ${dividerClass}`}>
              <Car size={14} className="text-accent shrink-0" />
              <select
                value={originCity}
                onChange={(e) => onOriginCityChange(e.target.value)}
                className={`bg-transparent text-xs font-bold outline-none cursor-pointer border-0 p-0 ${selectText}`}
                title={t(lang, 'originTitle')}
              >
                {Object.keys(KNOWN_CITIES).map((city) => (
                  <option key={city} value={city} className={optionClass}>
                    {t(lang, 'originPrefix')}{getCityDisplayName(city, lang)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Region Filter — all 6 Israeli region groups */}
          <div className={`flex items-center gap-1.5 h-8 px-2.5 shrink-0 border-e ${dividerClass}`}>
            <MapPin size={14} className="text-accent shrink-0" />
            <select
              data-testid="region-filter-select"
              value={selectedRegion}
              onChange={(e) => onRegionChange(e.target.value)}
              className={`bg-transparent text-xs font-bold outline-none cursor-pointer border-0 p-0 ${selectText}`}
            >
              <option value="all" className={optionClass}>{t(lang, 'allRegions')}</option>
              <option value="north" className={optionClass}>{t(lang, 'regionNorth')}</option>
              <option value="haifa_carmel" className={optionClass}>{t(lang, 'regionHaifaCarmel')}</option>
              <option value="center" className={optionClass}>{t(lang, 'regionCenter')}</option>
              <option value="jerusalem" className={optionClass}>{t(lang, 'regionJerusalem')}</option>
              <option value="shephelah" className={optionClass}>{t(lang, 'regionShephelah')}</option>
              <option value="south" className={optionClass}>{t(lang, 'regionSouth')}</option>
            </select>
          </div>

          {/* Category Filter */}
          <div className={`flex items-center gap-1.5 h-8 px-2.5 shrink-0 border-e ${dividerClass}`}>
            <Tag size={14} className="text-accent shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className={`bg-transparent text-xs font-bold outline-none cursor-pointer border-0 p-0 ${selectText}`}
            >
              <option value="all" className={optionClass}>{t(lang, 'allCategories')}</option>
              <option value="water" className={optionClass}>{t(lang, 'catWater')}</option>
              <option value="spni" className={optionClass}>{t(lang, 'catNature')}</option>
              <option value="desert" className={optionClass}>{t(lang, 'catDesert')}</option>
              <option value="coast" className={optionClass}>{t(lang, 'catCoast')}</option>
              <option value="safe_haven" className={optionClass}>{t(lang, 'catSafeHaven')}</option>
            </select>
          </div>

          {/* Difficulty / Age Filter */}
          <div className={`flex items-center gap-1.5 h-8 px-2.5 shrink-0 border-e ${dividerClass}`}>
            <Footprints size={14} className="text-accent shrink-0" />
            <select
              value={selectedDifficulty}
              onChange={(e) => onDifficultyChange(e.target.value)}
              className={`bg-transparent text-xs font-bold outline-none cursor-pointer border-0 p-0 ${selectText}`}
            >
              <option value="all" className={optionClass}>{t(lang, 'allLevels')}</option>
              <option value="0" className={optionClass}>{t(lang, 'lvlStroller')}</option>
              <option value="4" className={optionClass}>{t(lang, 'lvlKids')}</option>
              <option value="7" className={optionClass}>{t(lang, 'lvlJuniors')}</option>
              <option value="10" className={optionClass}>{t(lang, 'lvlChallenge')}</option>
            </select>
          </div>

          {/* Visit Date + Compact Forecast Pill */}
          <div className={`flex items-center gap-1.5 h-8 px-2.5 shrink-0 border-e ${dividerClass}`}>
            <Calendar size={14} className={isOutOfHorizon ? 'text-amber-600 dark:text-amber-400 shrink-0' : 'text-accent shrink-0'} />
            <input
              type="date"
              value={visitDate}
              onChange={(e) => onDateChange(e.target.value)}
              className={`bg-transparent border-0 text-xs font-bold outline-none cursor-pointer leading-none tabular-nums ${
                isOutOfHorizon ? 'text-amber-700 dark:text-amber-400' : selectText
              }`}
            />
            <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap tabular-nums ${
              isOutOfHorizon
                ? 'bg-amber-500 text-black'
                : isLightMode
                  ? 'bg-[#1B4D3E] text-white'
                  : 'bg-[#4CAF82] text-[#0B1611]'
            }`}>
              {isOutOfHorizon
                ? t(lang, 'outOfHorizon')
                : `✓ ${daysAhead === 0 ? t(lang, 'today') : `${t(lang, 'daysAheadPrefix')}${daysAhead}${t(lang, 'daysAheadSuffix')}`}`}
            </span>
          </div>

          {/* Quiet Reset Action */}
          <button
            type="button"
            onClick={onClear}
            disabled={isProcessing}
            title={t(lang, 'resetTitle')}
            className={`flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-bold cursor-pointer transition disabled:opacity-50 shrink-0 ${
              isLightMode
                ? 'text-[#4A5A51] hover:bg-white hover:text-[#131A16]'
                : 'text-[#A2B3AA] hover:bg-[#202C28] hover:text-[#EEF2EF]'
            }`}
          >
            <RotateCcw size={13} />
            <span>{t(lang, 'reset')}</span>
          </button>
        </div>

        {/* 3. Right-Edge System Actions: Safety Status + Theme + Language (Integrated into Header) */}
        <div className="order-2 xl:order-3 flex items-center gap-1.5 shrink-0">
          {onOpenSafetyModal && (
            <button
              type="button"
              data-testid="header-safety-btn"
              onClick={onOpenSafetyModal}
              title={t(lang, 'safetyCenterTitle')}
              className={`hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                isCrisis
                  ? 'bg-[#FDECEC] text-[#B71C1C] border-[#F3B2B2] animate-pulse'
                  : isLightMode
                    ? 'bg-[#E5F4EC] hover:bg-[#D5ECDF] text-[#145A38] border-[#A7D7BE]'
                    : 'bg-[#4CAF82]/15 hover:bg-[#4CAF82]/25 text-[#7CE0B0] border-[#4CAF82]/35'
              }`}
            >
              {isCrisis ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
              <span>{t(lang, 'safetyCenterBtn')}</span>
            </button>
          )}

          {onToggleTheme && (
            <button
              type="button"
              data-testid="header-theme-toggle"
              onClick={onToggleTheme}
              title={lang === 'en' ? 'Toggle Light / Dark mode' : 'החלף מצב בהיר / כהה'}
              aria-label={lang === 'en' ? 'Toggle Light / Dark mode' : 'החלף מצב בהיר / כהה'}
              className={`hidden md:inline-flex items-center justify-center h-8 w-8 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-[#EFF2EC] text-[#131A16] border-[#DCE2D8]'
                  : 'bg-[#18211E] hover:bg-[#202C28] text-[#EEF2EF] border-[#2C3B35]'
              }`}
            >
              {isLightMode ? <Moon size={14} className="text-[#1D5B9B]" /> : <Sun size={14} className="text-amber-400" />}
            </button>
          )}

          {onToggleLang && (
            <button
              type="button"
              data-testid="lang-toggle-btn"
              onClick={onToggleLang}
              title={t(lang, 'langToggleTitle')}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-extrabold border transition active:scale-95 cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-[#E4F0EB] text-[#1B4D3E] border-[#DCE2D8]'
                  : 'bg-[#18211E] hover:bg-[#202C28] text-[#4CAF82] border-[#2C3B35]'
              }`}
            >
              <Globe size={13} />
              <span>{t(lang, 'langToggleLabel')}</span>
            </button>
          )}
        </div>

      </div>
    </header>
  );
}
