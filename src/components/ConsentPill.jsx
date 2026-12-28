import React, { useState, useEffect } from 'react';
import { BarChart3 } from 'lucide-react';
import { AnalyticsService } from '../services/AnalyticsService';
import { t } from '../i18n/translations';

/**
 * ConsentPill — Lightweight, non-intrusive opt-in GA4 consent banner (MOD-05 / D-018)
 * UX-08: Deferred until after the user's first interaction so landing stays clean on mobile & desktop.
 * Renders ONLY when VITE_GA_MEASUREMENT_ID is configured and consent is still 'unset'.
 */
export default function ConsentPill({ lang = 'he', isLightMode = true, hideOnMobile = false }) {
  const shouldPrompt = () => AnalyticsService.isConfigured() && AnalyticsService.getConsent() === 'unset';
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!shouldPrompt()) return;
    const reveal = () => {
      if (shouldPrompt()) setVisible(true);
    };
    window.addEventListener('pointerdown', reveal, { once: true, passive: true });
    window.addEventListener('keydown', reveal, { once: true, passive: true });
    window.addEventListener('scroll', reveal, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', reveal);
      window.removeEventListener('keydown', reveal);
      window.removeEventListener('scroll', reveal);
    };
  }, []);

  if (!visible) return null;

  const isEn = lang === 'en';

  const handleAccept = () => {
    AnalyticsService.grantConsent({
      lang,
      theme: isLightMode ? 'light' : 'dark',
    });
    setVisible(false);
  };

  const handleDecline = () => {
    AnalyticsService.denyConsent();
    setVisible(false);
  };

  return (
    <div
      data-testid="analytics-consent-pill"
      dir={isEn ? 'ltr' : 'rtl'}
      className={`fixed bottom-20 left-3 right-3 sm:bottom-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[1600] sm:max-w-sm rounded-2xl border px-3.5 py-2.5 shadow-xl backdrop-blur-xl items-center gap-3 animate-fade-in ${hideOnMobile ? 'hidden lg:flex' : 'flex'} ${
        isLightMode
          ? 'bg-white/95 border-[#D8DFD9] text-[#181D1A]'
          : 'bg-[#171C19]/95 border-[#2B352F] text-[#ECEFEA]'
      }`}
    >
      <BarChart3 className={`w-4 h-4 shrink-0 ${isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'}`} />
      <p className="text-[11px] leading-snug flex-1 m-0">
        {t(lang, 'consentText')}
      </p>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          data-testid="consent-accept-btn"
          onClick={handleAccept}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
            isLightMode
              ? 'bg-[#1F5E4B] hover:bg-[#174839] bg-cypress text-pure-white'
              : 'bg-[#3FB58E] hover:bg-[#4EC59D] text-[#0B1612]'
          }`}
          style={isLightMode ? { color: '#FFFFFF' } : undefined}
        >
          {t(lang, 'consentAccept')}
        </button>
        <button
          type="button"
          data-testid="consent-decline-btn"
          onClick={handleDecline}
          className={`px-2 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
            isLightMode ? 'text-[#535E58] hover:bg-[#F1F3F0]' : 'text-[#95A19A] hover:bg-[#1E2521]'
          }`}
        >
          {t(lang, 'consentDecline')}
        </button>
      </div>
    </div>
  );
}
