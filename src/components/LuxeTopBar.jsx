import React, { useState } from 'react';
import { MapPin, Tag, Calendar, RotateCcw, Footprints, Car, Globe, Sun, Moon, ShieldAlert, BookmarkCheck, SlidersHorizontal, X } from 'lucide-react';
import { KNOWN_CITIES } from '../services/osrmService';
import { t, getCityDisplayName } from '../i18n/translations';

function formatDisplayDate(isoDate, lang) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return lang === 'en' ? `${d}/${m}/${y}` : `${d}/${m}/${y}`;
}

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
  visibleAssetsCount,
  isLightMode = false,
  lang = 'he',
  onToggleLang,
  onToggleTheme,
  onOpenSafetyModal,
  onOpenMemory,
  agentStatus = 'ONLINE',
}) {
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const selectText = isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]';
  const optionClass = isLightMode ? 'bg-white text-[#181D1A]' : 'bg-[#171C19] text-[#ECEFEA]';
  const dividerClass = isLightMode ? 'border-[#D8DFD9]' : 'border-[#2B352F]';
  const isCrisis = agentStatus === 'ALERT_REROUTED';
  const displayDateStr = formatDisplayDate(visitDate, lang);
  const activeFilterCount =
    (selectedRegion !== 'all' ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0) +
    (selectedDifficulty !== 'all' ? 1 : 0) +
    (daysAhead > 0 ? 1 : 0);
  const shownCount = typeof visibleAssetsCount === 'number' ? visibleAssetsCount : totalAssetsCount;

  return (
    <>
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

        {/* 1. Brand Identity — Tiyuli Original Stepped Trail-Blaze Logo */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="trail-blaze-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="22" height="22" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="4" y="12" width="6" height="16" rx="2" fill="#F5F0E6" />
              <rect x="13" y="8" width="6" height="16" rx="2" fill="#38A3A5" />
              <rect x="22" y="4" width="6" height="16" rx="2" fill="#E09F5A" />
            </svg>
          </div>
          <div className="flex items-center gap-1.5">
            <h1 className={`m-0 text-base sm:text-[17px] font-extrabold tracking-tight leading-none whitespace-nowrap font-display ${
              isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]'
            }`}>
              {t(lang, 'brandTitle')}
            </h1>
            <span className={`hidden sm:inline text-xs font-medium whitespace-nowrap ${
              isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]'
            }`}>
              — {t(lang, 'brandSubtitle')}
            </span>
            <span className={`text-[10.5px] px-1.5 py-0.5 rounded-full font-semibold whitespace-nowrap tabular-nums ${
              isLightMode
                ? 'bg-[#F1F3F0] text-[#535E58] border border-[#D8DFD9]'
                : 'bg-[#1E2521] text-[#95A19A] border border-[#2B352F]'
            }`}>
              {shownCount} {t(lang, 'sitesCountSuffix')}
            </span>
          </div>
        </div>

        {/* 2A. UX-05: Clean Mobile Filter Trigger Button (replaces clipped 766px horizontal strip) */}
        <div className="order-3 flex md:hidden items-center justify-between gap-2 w-full pt-1">
          <button
            type="button"
            data-testid="mobile-filters-btn"
            onClick={() => setIsMobileFiltersOpen(true)}
            className={`flex-1 min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-between gap-2 cursor-pointer transition ${
              activeFilterCount > 0
                ? isLightMode
                  ? 'bg-[#E8F2EE] text-[#1F5E4B] border-[#C4DAD0]'
                  : 'bg-[#182D26] text-[#3FB58E] border-[#2A4F42]'
                : isLightMode
                  ? 'bg-[#F6F7F5] text-[#181D1A] border-[#D8DFD9]'
                  : 'bg-[#111513] text-[#ECEFEA] border-[#2B352F]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal size={14} />
              <span>{lang === 'en' ? `Filters (${activeFilterCount})` : `מסננים (${activeFilterCount})`}</span>
            </span>
            <span className={`text-[11px] font-semibold tabular-nums ${isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]'}`}>
              {selectedRegion !== 'all' ? t(lang, 'region' + selectedRegion.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join('')).replace(/^[^\s]+\s/, '') : (lang === 'en' ? 'All regions' : 'כל הארץ')} · {daysAhead === 0 ? t(lang, 'today') : displayDateStr}
            </span>
          </button>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onClear}
              aria-label={t(lang, 'reset')}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                isLightMode
                  ? 'bg-white text-[#535E58] border-[#D8DFD9]'
                  : 'bg-[#1E2521] text-[#95A19A] border-[#2B352F]'
              }`}
            >
              <RotateCcw size={13} />
              <span>{t(lang, 'reset')}</span>
            </button>
          )}
        </div>

        {/* 2B. Option B Unified Calm Rounded Filter Rail */}
        <div className={`order-3 xl:order-2 hidden md:flex items-center flex-nowrap overflow-x-auto no-scrollbar max-w-full rounded-full border px-1.5 py-0.5 gap-0 ${
          isLightMode
            ? 'bg-[#F6F7F5] border-[#E2E7E3]'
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
              <option value="antiquities" className={optionClass}>{t(lang, 'catAntiquities')}</option>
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

          {/* UX-10: Israeli DD/MM/YYYY date display layered over native picker */}
          <div className={`flex items-center gap-1 h-8 px-1.5 shrink-0 border-e ${dividerClass}`}>
            <Calendar size={12} className={isOutOfHorizon ? 'text-[#B56812] shrink-0' : 'text-[#535E58] dark:text-[#95A19A] shrink-0'} />
            <label className="relative inline-flex items-center cursor-pointer">
              <span
                data-testid="display-visit-date"
                className={`text-[11px] font-semibold leading-none tabular-nums whitespace-nowrap px-0.5 ${
                  isOutOfHorizon ? 'text-[#B56812]' : selectText
                }`}
              >
                {displayDateStr}
              </span>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => onDateChange(e.target.value)}
                aria-label={lang === 'en' ? 'Trip date' : 'תאריך הטיול'}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
              />
            </label>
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

        {/* 3. Option B Quiet Ghost System Actions (zero competing borders) */}
        <div className="order-2 xl:order-3 flex items-center gap-0.5 shrink-0">
          {onOpenMemory && (
            <button
              type="button"
              data-testid="header-memory-btn"
              onClick={onOpenMemory}
              title={lang === 'en' ? 'Family Memory (local, zero login)' : 'זיכרון משפחתי (מקומי, ללא הרשמה)'}
              aria-label={lang === 'en' ? 'Open Family Memory' : 'פתח זיכרון משפחתי'}
              className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2.5 sm:px-2.5 rounded-full text-[11.5px] font-semibold transition cursor-pointer whitespace-nowrap ${
                isLightMode
                  ? 'text-[#5A6660] hover:bg-[#F6F7F5] hover:text-[#181D1A]'
                  : 'text-[#95A19A] hover:bg-[#1E2521] hover:text-[#ECEFEA]'
              }`}
            >
              <BookmarkCheck size={14} className={isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'} />
              <span className="hidden sm:inline">{lang === 'en' ? 'Memory' : 'זיכרון'}</span>
            </button>
          )}

          {onOpenSafetyModal && (
            <button
              type="button"
              data-testid="header-safety-btn"
              onClick={onOpenSafetyModal}
              title={t(lang, 'safetyCenterTitle')}
              className={`hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-[11.5px] font-semibold transition cursor-pointer whitespace-nowrap ${
                isCrisis
                  ? 'bg-[#FDF1F0] text-[#B42318] border border-[#F3CBC7] animate-pulse'
                  : isLightMode
                    ? 'text-[#5A6660] hover:bg-[#F6F7F5] hover:text-[#181D1A]'
                    : 'text-[#95A19A] hover:bg-[#1E2521] hover:text-[#ECEFEA]'
              }`}
            >
              {isCrisis ? (
                <ShieldAlert size={13} className="text-[#C2302B]" />
              ) : (
                <span className={`w-1.5 h-1.5 rounded-full ${isLightMode ? 'bg-[#1F5E4B]' : 'bg-[#3FB58E]'}`} />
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
              className={`hidden md:inline-flex items-center justify-center h-8 w-8 rounded-full transition cursor-pointer ${
                isLightMode
                  ? 'text-[#5A6660] hover:bg-[#F6F7F5] hover:text-[#181D1A]'
                  : 'text-[#95A19A] hover:bg-[#1E2521] hover:text-[#ECEFEA]'
              }`}
            >
              {isLightMode ? <Moon size={14} /> : <Sun size={14} className="text-[#E8A849]" />}
            </button>
          )}

          {onToggleLang && (
            <button
              type="button"
              data-testid="lang-toggle-btn"
              onClick={onToggleLang}
              title={t(lang, 'langToggleTitle')}
              className={`flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2.5 rounded-full text-xs font-bold transition active:scale-95 cursor-pointer ${
                isLightMode
                  ? 'text-[#181D1A] hover:bg-[#F6F7F5]'
                  : 'text-[#ECEFEA] hover:bg-[#1E2521]'
              }`}
            >
              <Globe size={13} className={isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'} />
              <span>{t(lang, 'langToggleLabel')}</span>
            </button>
          )}
        </div>

      </div>
    </header>

    {/* UX-05: Mobile Filters Bottom-Sheet */}
    {isMobileFiltersOpen && (
      <div
        className="fixed inset-0 z-[1800] md:hidden flex items-end bg-black/45 backdrop-blur-[2px]"
        onClick={() => setIsMobileFiltersOpen(false)}
        dir={lang === 'en' ? 'ltr' : 'rtl'}
      >
        <div
          data-testid="mobile-filters-sheet"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'en' ? 'Trail filters' : 'מסנני טיולים'}
          onClick={(e) => e.stopPropagation()}
          className={`w-full rounded-t-3xl border-t p-4 pb-6 shadow-2xl space-y-3.5 max-h-[82vh] overflow-y-auto ${
            isLightMode
              ? 'bg-white border-[#D8DFD9] text-[#181D1A]'
              : 'bg-[#171C19] border-[#2B352F] text-[#ECEFEA]'
          }`}
        >
          <div className="w-10 h-1 rounded-full bg-[#D8DFD9] dark:bg-[#2B352F] mx-auto -mt-1" aria-hidden="true" />
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold m-0">
              {lang === 'en' ? 'Filter Trails' : 'סינון מסלולים'}
            </h2>
            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen(false)}
              aria-label={t(lang, 'close')}
              className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer ${
                isLightMode ? 'bg-[#F6F7F5] border-[#D8DFD9] text-[#535E58]' : 'bg-[#1E2521] border-[#2B352F] text-[#ECEFEA]'
              }`}
            >
              <X size={16} />
            </button>
          </div>

          <div className="space-y-3 text-sm">
            {onOriginCityChange && (
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#535E58] dark:text-[#95A19A]">
                  {lang === 'en' ? 'Departure city' : 'עיר מוצא'}
                </span>
                <select
                  value={originCity}
                  onChange={(e) => onOriginCityChange(e.target.value)}
                  className={`w-full min-h-[42px] px-3 rounded-xl border font-semibold ${
                    isLightMode ? 'bg-[#F6F7F5] border-[#D8DFD9]' : 'bg-[#111513] border-[#2B352F]'
                  }`}
                >
                  {Object.keys(KNOWN_CITIES).map((city) => (
                    <option key={city} value={city} className={optionClass}>
                      {t(lang, 'originPrefix')}{getCityDisplayName(city, lang)}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#535E58] dark:text-[#95A19A]">
                {lang === 'en' ? 'Region' : 'אזור'}
              </span>
              <select
                value={selectedRegion}
                onChange={(e) => onRegionChange(e.target.value)}
                className={`w-full min-h-[42px] px-3 rounded-xl border font-semibold ${
                  isLightMode ? 'bg-[#F6F7F5] border-[#D8DFD9]' : 'bg-[#111513] border-[#2B352F]'
                }`}
              >
                <option value="all" className={optionClass}>{t(lang, 'allRegions')}</option>
                <option value="north" className={optionClass}>{t(lang, 'regionNorth')}</option>
                <option value="haifa_carmel" className={optionClass}>{t(lang, 'regionHaifaCarmel')}</option>
                <option value="center" className={optionClass}>{t(lang, 'regionCenter')}</option>
                <option value="jerusalem" className={optionClass}>{t(lang, 'regionJerusalem')}</option>
                <option value="shephelah" className={optionClass}>{t(lang, 'regionShephelah')}</option>
                <option value="south" className={optionClass}>{t(lang, 'regionSouth')}</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#535E58] dark:text-[#95A19A]">
                {lang === 'en' ? 'Trail type' : 'סוג טיול'}
              </span>
              <select
                value={selectedCategory}
                onChange={(e) => onCategoryChange(e.target.value)}
                className={`w-full min-h-[42px] px-3 rounded-xl border font-semibold ${
                  isLightMode ? 'bg-[#F6F7F5] border-[#D8DFD9]' : 'bg-[#111513] border-[#2B352F]'
                }`}
              >
                <option value="all" className={optionClass}>{t(lang, 'allCategories')}</option>
                <option value="water" className={optionClass}>{t(lang, 'catWater')}</option>
                <option value="antiquities" className={optionClass}>{t(lang, 'catAntiquities')}</option>
                <option value="spni" className={optionClass}>{t(lang, 'catNature')}</option>
                <option value="desert" className={optionClass}>{t(lang, 'catDesert')}</option>
                <option value="coast" className={optionClass}>{t(lang, 'catCoast')}</option>
                <option value="safe_haven" className={optionClass}>{t(lang, 'catSafeHaven')}</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#535E58] dark:text-[#95A19A]">
                {lang === 'en' ? 'Difficulty / Ages' : 'רמה וגילאים'}
              </span>
              <select
                value={selectedDifficulty}
                onChange={(e) => onDifficultyChange(e.target.value)}
                className={`w-full min-h-[42px] px-3 rounded-xl border font-semibold ${
                  isLightMode ? 'bg-[#F6F7F5] border-[#D8DFD9]' : 'bg-[#111513] border-[#2B352F]'
                }`}
              >
                <option value="all" className={optionClass}>{t(lang, 'allLevels')}</option>
                <option value="0" className={optionClass}>{t(lang, 'lvlStroller')}</option>
                <option value="4" className={optionClass}>{t(lang, 'lvlKids')}</option>
                <option value="7" className={optionClass}>{t(lang, 'lvlJuniors')}</option>
                <option value="10" className={optionClass}>{t(lang, 'lvlChallenge')}</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#535E58] dark:text-[#95A19A]">
                {lang === 'en' ? 'Trip date' : 'תאריך טיול'}
              </span>
              <div className={`relative flex items-center justify-between w-full min-h-[42px] px-3 rounded-xl border font-semibold tabular-nums ${
                isLightMode ? 'bg-[#F6F7F5] border-[#D8DFD9]' : 'bg-[#111513] border-[#2B352F]'
              }`}>
                <span>{displayDateStr}</span>
                <Calendar size={16} className={isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]'} />
                <input
                  type="date"
                  value={visitDate}
                  onChange={(e) => onDateChange(e.target.value)}
                  aria-label={lang === 'en' ? 'Trip date' : 'תאריך טיול'}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                />
              </div>
            </label>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => { onClear(); setIsMobileFiltersOpen(false); }}
              className={`min-h-[42px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${
                isLightMode ? 'bg-white border-[#D8DFD9] text-[#535E58]' : 'bg-[#1E2521] border-[#2B352F] text-[#95A19A]'
              }`}
            >
              {lang === 'en' ? 'Clear all' : 'נקה הכל'}
            </button>
            <button
              type="button"
              data-testid="mobile-filters-apply-btn"
              onClick={() => setIsMobileFiltersOpen(false)}
              className={`flex-1 min-h-[42px] px-4 rounded-xl text-xs font-extrabold cursor-pointer ${
                isLightMode ? 'bg-[#1F5E4B] bg-cypress text-pure-white' : 'bg-[#3FB58E] text-[#0B1612]'
              }`}
              style={isLightMode ? { color: '#FFFFFF' } : undefined}
            >
              {lang === 'en' ? `Show ${shownCount} trails` : `הצג ${shownCount} מסלולים`}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
