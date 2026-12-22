import React, { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { AnalyticsService } from '../services/AnalyticsService';
import { t } from '../i18n/translations';

/**
 * ConsentPill — Lightweight, non-intrusive opt-in GA4 consent banner (MOD-05 / D-018)
 * Renders ONLY when VITE_GA_MEASUREMENT_ID is configured and consent is still 'unset'.
 */
export default function ConsentPill({ lang = 'he', isLightMode = true }) {
  const [visible, setVisible] = useState(
    () => AnalyticsService.isConfigured() && AnalyticsService.getConsent() === 'unset'
  );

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
      className={`fixed bottom-4 ${isEn ? 'right-4' : 'left-4'} z-[1600] max-w-sm rounded-2xl border px-3.5 py-2.5 shadow-xl backdrop-blur-xl flex items-center gap-3 animate-fade-in ${
        isLightMode
          ? 'bg-white/95 border-slate-200 text-slate-700'
          : 'bg-brand-card/95 border-white/15 text-zinc-200'
      }`}
    >
      <BarChart3 className="w-4 h-4 text-accent shrink-0" />
      <p className="text-[11px] leading-snug flex-1 m-0">
        {t(lang, 'consentText')}
      </p>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleAccept}
          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-accent text-white hover:opacity-90 transition cursor-pointer"
        >
          {t(lang, 'consentAccept')}
        </button>
        <button
          type="button"
          onClick={handleDecline}
          className={`px-2 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
            isLightMode ? 'text-slate-500 hover:bg-slate-100' : 'text-zinc-400 hover:bg-white/10'
          }`}
        >
          {t(lang, 'consentDecline')}
        </button>
      </div>
    </div>
  );
}
