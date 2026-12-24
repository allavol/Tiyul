import React from 'react';
import { MapPin, Tag, Calendar, RotateCcw, Footprints, Car, Globe, Sun, Moon, ShieldAlert, BookmarkCheck } from 'lucide-react';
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
  onOpenMemory,
  agentStatus = 'ONLINE',
}) {
  const selectText = isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]';
  const optionClass = isLightMode ? 'bg-white text-[#181D1A]' : 'bg-[#171C19] text-[#ECEFEA]';
  const dividerClass = isLightMode ? 'border-[#D8DFD9]' : 'border-[#2B352F]';
  const isCrisis = agentStatus === 'ALERT_REROUTED';

  return (
    <header
      data-testid="ux1-command-header"
      dir={lang === 'en' ? 'ltr' : 'rtl'}
      className={`w-full px-3 sm:px-4 py-2 border-b z-[1000] transition-colors ${
        isLightMode
          ? 'bg-white border-[#D8DFD9] shadow-[0_1px_8px_rgba(24,29,26,0.04)]'
          : 'bg-[#171C19] border-[#2B352F] shadow-[0_4px_16px_rgba(0,0,0,0.35)]'
      }`}
    >
      {/* Limestone & Single Deep Cypress — Single-Row Header */}
      <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-1.5 w-full">

        {/* 1. Brand Identity (Quiet Limestone + Single Deep Cypress Mark) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="trail-blaze-mark" aria-hidden="true" />
          <div className="flex items-center gap-1.5">
            <h1 className={`m-0 text-base sm:text-[17px] font-extrabold tracking-tight leading-none whitespace-nowrap font-display ${
              isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]'
            }`}>
              {t(lang, 'brandTitle')}
            </h1>
            <span className={`text-[10.5px] px-1.5 py-0.5 rounded-full font-semibold whitespace-nowrap tabular-nums ${
              isLightMode
                ? 'bg-[#F1F3F0] text-[#535E58] border border-[#D8DFD9]'
                : 'bg-[#1E2521] text-[#95A19A] border border-[#2B352F]'
            }`}>
              {totalAssetsCount} {t(lang, 'sitesCountSuffix')}
            </span>
          </div>
        </div>

        {/* 2. Unified Limestone Filter Strip */}
        <div className={`order-3 xl:order-2 flex items-center flex-nowrap overflow-x-auto no-scrollbar max-w-full rounded-xl border p-0.5 gap-0 ${
          isLightMode
            ? 'bg-[#F6F7F5] border-[#D8DFD9]'
            : 'bg-[#111513] border-[#2B352F]'
        }`}>
          {onOriginCityChange && (
            <div className={`flex items-center gap-1 h-8 px-1.5 shrink-0 border-e ${dividerClass}`}>
              <Car size={12} className="text-[#535E58] dark:text-[#95A19A] shrink-0" />
              <select
                value={originCity}
                onChange={(e) => onOriginCityChange(e.target.value)}
                aria-label={t(lang, 'originTitle')}
                className={`bg-transparent text-[11.5px] font-semibold outline-none cursor-pointer border-0 p-0 ${selectText}`}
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

          <div className={`flex items-center gap-1 h-8 px-1.5 shrink-0 border-e ${dividerClass}`}>
            <MapPin size={12} className="text-[#535E58] dark:text-[#95A19A] shrink-0" />
            <select
              data-testid="region-filter-select"
              value={selectedRegion}
              onChange={(e) => onRegionChange(e.target.value)}
              aria-label={t(lang, 'allRegions')}
              className={`bg-transparent text-[11.5px] font-semibold outline-none cursor-pointer border-0 p-0 ${selectText}`}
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

          <div className={`flex items-center gap-1 h-8 px-1.5 shrink-0 border-e ${dividerClass}`}>
            <Tag size={12} className="text-[#535E58] dark:text-[#95A19A] shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              aria-label={t(lang, 'allCategories')}
              className={`bg-transparent text-[11.5px] font-semibold outline-none cursor-pointer border-0 p-0 ${selectText}`}
            >
              <option value="all" className={optionClass}>{t(lang, 'allCategories')}</option>
              <option value="water" className={optionClass}>{t(lang, 'catWater')}</option>
              <option value="spni" className={optionClass}>{t(lang, 'catNature')}</option>
              <option value="desert" className={optionClass}>{t(lang, 'catDesert')}</option>
              <option value="coast" className={optionClass}>{t(lang, 'catCoast')}</option>
              <option value="safe_haven" className={optionClass}>{t(lang, 'catSafeHaven')}</option>
            </select>
          </div>

          <div className={`flex items-center gap-1 h-8 px-1.5 shrink-0 border-e ${dividerClass}`}>
            <Footprints size={12} className="text-[#535E58] dark:text-[#95A19A] shrink-0" />
            <select
              value={selectedDifficulty}
              onChange={(e) => onDifficultyChange(e.target.value)}
              aria-label={t(lang, 'allLevels')}
              className={`bg-transparent text-[11.5px] font-semibold outline-none cursor-pointer border-0 p-0 ${selectText}`}
            >
              <option value="all" className={optionClass}>{t(lang, 'allLevels')}</option>
              <option value="0" className={optionClass}>{t(lang, 'lvlStroller')}</option>
              <option value="4" className={optionClass}>{t(lang, 'lvlKids')}</option>
              <option value="7" className={optionClass}>{t(lang, 'lvlJuniors')}</option>
              <option value="10" className={optionClass}>{t(lang, 'lvlChallenge')}</option>
            </select>
          </div>

          {/* Visit Date + High-Contrast Deep Cypress Badge (AAA white text) */}
          <div className={`flex items-center gap-1 h-8 px-1.5 shrink-0 border-e ${dividerClass}`}>
            <Calendar size={12} className={isOutOfHorizon ? 'text-[#B56812] shrink-0' : 'text-[#535E58] dark:text-[#95A19A] shrink-0'} />
            <input
              type="date"
              value={visitDate}
              onChange={(e) => onDateChange(e.target.value)}
              aria-label={lang === 'en' ? 'Trip date' : 'תאריך הטיול'}
              className={`bg-transparent border-0 text-[11px] font-semibold outline-none cursor-pointer leading-none tabular-nums w-[90px] ${
                isOutOfHorizon ? 'text-[#B56812]' : selectText
              }`}
            />
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap tabular-nums ${
                isOutOfHorizon
                  ? 'bg-[#FEF4E6] text-[#9A550B] border border-[#ECCB9E]'
                  : isLightMode
                    ? 'bg-[#1F5E4B] bg-cypress text-pure-white'
                    : 'bg-[#3FB58E] text-[#0B1612]'
              }`}
              style={!isOutOfHorizon && isLightMode ? { color: '#FFFFFF' } : undefined}
            >
              {isOutOfHorizon
                ? t(lang, 'outOfHorizon')
                : `${daysAhead === 0 ? t(lang, 'today') : `${t(lang, 'daysAheadPrefix')}${daysAhead}${t(lang, 'daysAheadSuffix')}`}`}
            </span>
          </div>

          <button
            type="button"
            onClick={onClear}
            disabled={isProcessing}
            title={t(lang, 'resetTitle')}
            className={`flex items-center gap-1 h-8 px-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition disabled:opacity-50 shrink-0 whitespace-nowrap ${
              isLightMode
                ? 'text-[#535E58] hover:bg-white hover:text-[#181D1A]'
                : 'text-[#95A19A] hover:bg-[#1E2521] hover:text-[#ECEFEA]'
            }`}
          >
            <RotateCcw size={11} />
            <span>{t(lang, 'reset')}</span>
          </button>
        </div>

        {/* 3. Right-Edge System Actions — Calm Mineral Stone (Zero clashing mint greens) */}
        <div className="order-2 xl:order-3 flex items-center gap-1 shrink-0">
          {onOpenMemory && (
            <button
              type="button"
              data-testid="header-memory-btn"
              onClick={onOpenMemory}
              title={lang === 'en' ? 'Family Memory (local, zero login)' : 'זיכרון משפחתי (מקומי, ללא הרשמה)'}
              aria-label={lang === 'en' ? 'Open Family Memory' : 'פתח זיכרון משפחתי'}
              className={`inline-flex items-center gap-1.5 h-8 px-2 rounded-lg text-[11.5px] font-semibold border transition cursor-pointer whitespace-nowrap ${
                isLightMode
                  ? 'bg-[#F1F3F0] hover:bg-[#E8F2EE] text-[#181D1A] border-[#D8DFD9]'
                  : 'bg-[#1E2521] hover:bg-[#182D26] text-[#ECEFEA] border-[#2B352F]'
              }`}
            >
              <BookmarkCheck size={13} className={isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'} />
              <span className="hidden sm:inline">{lang === 'en' ? 'Memory' : 'זיכרון'}</span>
            </button>
          )}

          {onOpenSafetyModal && (
            <button
              type="button"
              data-testid="header-safety-btn"
              onClick={onOpenSafetyModal}
              title={t(lang, 'safetyCenterTitle')}
              className={`hidden md:inline-flex items-center gap-1.5 h-8 px-2 rounded-lg text-[11.5px] font-semibold border transition cursor-pointer whitespace-nowrap ${
                isCrisis
                  ? 'bg-[#FDECEC] text-[#B42318] border-[#F2B5B2] animate-pulse'
                  : isLightMode
                    ? 'bg-[#F1F3F0] hover:bg-[#E8F2EE] text-[#181D1A] border-[#D8DFD9]'
                    : 'bg-[#1E2521] hover:bg-[#182D26] text-[#ECEFEA] border-[#2B352F]'
              }`}
            >
              {isCrisis ? (
                <ShieldAlert size={13} className="text-[#C2302B]" />
              ) : (
                <span className={`w-2 h-2 rounded-full ${isLightMode ? 'bg-[#1F5E4B]' : 'bg-[#3FB58E]'}`} />
              )}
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
                  ? 'bg-white hover:bg-[#F1F3F0] text-[#181D1A] border-[#D8DFD9]'
                  : 'bg-[#1E2521] hover:bg-[#2B352F] text-[#ECEFEA] border-[#2B352F]'
              }`}
            >
              {isLightMode ? <Moon size={14} className="text-[#535E58]" /> : <Sun size={14} className="text-[#E8A849]" />}
            </button>
          )}

          {onToggleLang && (
            <button
              type="button"
              data-testid="lang-toggle-btn"
              onClick={onToggleLang}
              title={t(lang, 'langToggleTitle')}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-bold border transition active:scale-95 cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-[#F1F3F0] text-[#181D1A] border-[#D8DFD9]'
                  : 'bg-[#1E2521] hover:bg-[#2B352F] text-[#ECEFEA] border-[#2B352F]'
              }`}
            >
              <Globe size={13} className={isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'} />
              <span>{t(lang, 'langToggleLabel')}</span>
            </button>
          )}
        </div>

      </div>
    </header>
  );
}
