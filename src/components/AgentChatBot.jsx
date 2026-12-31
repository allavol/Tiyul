import React, { useState, useEffect, useRef } from 'react';
import { 
  Compass, 
  Send, 
  X, 
  Sparkles, 
  Bot, 
  User, 
  MapPin, 
  ShieldCheck, 
  ShieldAlert,
  Sun, 
  Droplets, 
  Baby, 
  Trees, 
  ExternalLink,
  RotateCcw,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Navigation,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Activity,
  Download,
  Bug,
  Share2,
  MoreHorizontal,
  Heart
} from 'lucide-react';
import { AgentBotService, getSiteHazardScenario } from '../services/AgentBotService';
import { AgentSemanticService } from '../services/agent/AgentSemanticService';
import { AgentWebLLMService } from '../services/agent/AgentWebLLMService';
import {
  AgentCloudNarrationService,
  isGroundedFollowupQuestion,
  shouldBypassCloudLLM,
} from '../services/agent/AgentCloudNarrationService';
import { AgentLLMRouter } from '../services/agent/AgentLLMRouter';
import { AgentAuditLogger } from '../services/AgentAuditLogger';
import { AnalyticsService } from '../services/AnalyticsService';
import { buildWhatsAppShareUrl } from '../services/FavoritesService';
import { getCategoryIconChar, getAgeBadge, formatAuthorityBadge, getAuthorityFullName } from '../utils/weatherUtils';
import {
  t,
  DEMO_QUICK_OPTIONS,
  getAssetDisplayName,
  translateAgeLabel,
  translateRegionGroup,
  translateOptionLabel,
  translateContextPill,
  formatBotTextForLang,
  formatUserTextForLang,
} from '../i18n/translations';

const ThinkingIndicator = () => {
  const [phaseIndex, setPhaseIndex] = useState(0);
  const phases = [
    '📡 שואב נתוני מזג אוויר וחירום מקומיים...',
    '🗺️ מצליב נתוני שטח למסלולים מותאמים...',
    '🧠 מגבש המלצות בטיחות מותאמות אישית...'
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setPhaseIndex((prev) => (prev + 1) % phases.length);
    }, 280);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col gap-2 items-start mt-2">
      <div className="bg-brand-card text-zinc-300 border border-white/[0.06] shadow-md max-w-[88%] rounded-2xl p-3.5 leading-relaxed text-sm flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-accent">
          <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
          <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
          <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
        </div>
        <div className="text-xs text-zinc-400 animate-pulse transition-all duration-300">
          {phases[phaseIndex]}
        </div>
      </div>
    </div>
  );
};

// Renders clean formatted text, turning **bold** into stylish strong elements while preserving line breaks (Finding H7)
export function renderFormattedText(text) {
  if (!text || typeof text !== 'string') return '';
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-bold text-white bg-white/10 px-1 py-0.5 rounded">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part.replace(/\*/g, '');
  });
}

// Clean any markdown asterisks formatting so raw stars are never shown in chat bubbles
export function stripAsterisks(text) {
  if (!text || typeof text !== 'string') return '';
  return text.replace(/\*{1,2}/g, '');
}

export default function AgentChatBot({
  isOpen,
  onClose,
  onSelectSite,
  onProposalsUpdate,
  onWhatIfResult = null,
  assets = [],
  selectedAssetId = null,
  favoriteIds = [],
  onToggleFavorite = null,
  onFiltersSync = null,
  queryTrigger = null,
  onClearQueryTrigger = null,
  onOpenObservability = null,
  isLightMode = true,
  isPanelMode = false,   // when true: always visible, fills parent container, no floating positioning
  lang = 'he',
}) {
  const isEn = lang === 'en';
  const CHAT_STORAGE_KEY = 'tiyul_agent_chat_messages_v2';
  const SESSION_STORAGE_KEY = 'tiyul_agent_session_state_v2';
  const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24-hour session expiration window

  const defaultWelcomeMessages = [
    {
      id: 'welcome',
      sender: 'bot',
      text: t(lang, 'chatWelcome'),
      options: DEMO_QUICK_OPTIONS[isEn ? 'en' : 'he'],
      proposals: [],
      toolActivity: null,
    }
  ];

  const [messages, setMessages] = useState(() => {
    try {
      // Purge legacy untimed v1 sessions to ensure clean slate
      localStorage.removeItem('tiyul_agent_chat_messages_v1');
      localStorage.removeItem('tiyul_agent_session_state_v1');
      localStorage.removeItem('tiyul_chat_messages');
      localStorage.removeItem('tiyul_session_state');

      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const isFresh = parsed?.timestamp && (Date.now() - parsed.timestamp < SESSION_TTL_MS);
        const msgs = parsed?.messages || (Array.isArray(parsed) && !parsed.timestamp ? parsed : null);
        if (isFresh && Array.isArray(msgs) && msgs.length > 0) {
          // Keep welcome options in sync with latest definitions
          if (msgs[0]?.id === 'welcome') {
            msgs[0].options = defaultWelcomeMessages[0].options;
          }
          return msgs;
        } else {
          // Stale / Expired (>24h) session -> Purge
          localStorage.removeItem(CHAT_STORAGE_KEY);
        }
      }
    } catch (e) {}
    return defaultWelcomeMessages;
  });

  const [sessionState, setSessionState] = useState(() => {
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const isFresh = parsed?.timestamp && (Date.now() - parsed.timestamp < SESSION_TTL_MS);
        const state = parsed?.state || (parsed && typeof parsed === 'object' && !parsed.timestamp ? parsed : null);
        if (isFresh && state && typeof state === 'object') {
          return state;
        } else {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        }
      }
    } catch (e) {}
    return AgentBotService.getInitialState();
  });

  const [inputVal, setInputVal] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [expandedCards, setExpandedCards] = useState({});
  const [expandedOptionMsgIds, setExpandedOptionMsgIds] = useState({});
  const [exportedAudit, setExportedAudit] = useState(false);
  const [reportedIssue, setReportedIssue] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const messagesEndRef = useRef(null);
  const latestBotMsgRef = useRef(null);

  const clearContextPill = (pillKey) => {
    setSessionState((prev) => {
      const next = { ...prev };
      if (pillKey === 'region') {
        next.region = null;
        next.regionLabel = null;
        next.originCity = null;
        next.originName = null;
        next.originCoords = null;
        next.maxDistanceKm = null;
        next.subRegionKeyword = null;
      } else if (pillKey === 'timing') {
        next.timing = null;
        next.timingLabel = null;
      } else if (pillKey === 'minAge') {
        next.minAge = null;
        next.minAgeLabel = null;
        next.exactAge = null;
      } else if (pillKey === 'feature') {
        next.feature = null;
        next.featureLabel = null;
        next.concept = null;
        next.excludeWater = false;
      }
      return next;
    });
  };

  const toggleCardExpansion = (cardId) => {
    setExpandedCards((prev) => ({
      ...prev,
      [cardId]: !prev[cardId],
    }));
  };

  const [semanticStatus, setSemanticStatus] = useState('idle');
  const semanticInitTriggeredRef = useRef(false);

  // Subscribe to semantic worker status without eagerly downloading 27MB model on cold boot (F08 / D-019)
  useEffect(() => {
    return AgentSemanticService.subscribe(setSemanticStatus);
  }, []);

  // Lazy-init lightweight semantic Web Worker ONLY on first actual user message.
  // Heavy WebGPU LLM warmup (~350MB+) is intentionally NOT auto-triggered on first chat turn
  // to prevent browser/IDE tab OOM crashes (e.g. Windows code -36861) on constrained devices.
  const ensureSemanticWorkerStarted = () => {
    if (semanticInitTriggeredRef.current) return;
    semanticInitTriggeredRef.current = true;
    AgentSemanticService.init();
  };

  // Sync welcome bubble language & quick demo prompts whenever UI language toggles (F04)
  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === 'welcome'
          ? { ...m, text: t(lang, 'chatWelcome'), options: DEMO_QUICK_OPTIONS[lang === 'en' ? 'en' : 'he'] }
          : m
      )
    );
  }, [lang]);

  // Sync messages to localStorage with timestamp for 24h expiration
  useEffect(() => {
    try {
      const payload = {
        timestamp: Date.now(),
        messages,
      };
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }, [messages]);

  // Sync sessionState to localStorage with timestamp for 24h expiration
  useEffect(() => {
    try {
      const payload = {
        timestamp: Date.now(),
        state: sessionState,
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }, [sessionState]);

  // UX-10: Auto-scroll to the START of the newest bot response when it includes proposal cards
  // so the bot explanation is NEVER pushed off the top of the viewport.
  const scrollToBottom = () => {
    const lastMsg = messages[messages.length - 1];
    if (lastMsg?.sender === 'bot' && lastMsg?.proposals?.length > 0 && latestBotMsgRef.current) {
      latestBotMsgRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, isProcessing]);

  // Handle external query trigger (e.g. from FloatingMapCard "שאל את הסוכן" / "What-If")
  useEffect(() => {
    if (queryTrigger && isOpen) {
      handleSendMessage(queryTrigger);
      onClearQueryTrigger?.();
    }
  }, [queryTrigger, isOpen]);

  // Copy recommendation to clipboard
  const handleCopyProposal = (prop) => {
    const text = `🧭 המלצת טיול: ${prop.name} (${prop.region})
🌡️ מזג אוויר: ${prop.weather?.temp || ''} (${prop.weather?.conditions || ''})
💡 נימוק: ${prop.matchRationale || ''}
🚗 Waze: https://waze.com/ul?ll=${prop.lat},${prop.lng}&navigate=yes`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
    }
    setCopiedId(prop.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Handle Send message (supports translated English displayText when clicking quick-reply buttons)
  const handleSendMessage = async (textToSend, displayLabelEn = null) => {
    const text = (textToSend || inputVal).trim();
    if (!text || isProcessing) return;

    // Warm semantic worker lazily in background on first user interaction (never blocks cold boot)
    ensureSemanticWorkerStarted();

    // 1. Append User Message
    const userMsg = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      ...(displayLabelEn ? { displayTextEn: displayLabelEn } : {}),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputVal('');
    setIsProcessing(true);

    // 2. Process with Neuro-Symbolic Pipeline:
    //    Layer 1: Fast Deterministic Security & Command Bypass (<1ms)
    //    Layer 2: Gemini Structured JSON Router (mode: "route", with 4-turn conversation history)
    //    Layer 3: 100% Deterministic Verified Catalog + Weather + Safety Engine (0% Hallucinations)
    //    Layer 4: Graceful Deterministic Fallback on offline/timeout/unconfigured
    const startTime = performance.now();
    const recentHistory = messages.slice(-4).map((m) => ({
      role: m.sender === 'bot' ? 'bot' : 'user',
      text: String(m.text || '').slice(0, 180),
    }));

    const runGroundedFollowup = async (shownList) => {
      const groundedShown = (shownList || []).slice(0, 3).map((p) => {
        const full = assets.find((a) => a.id === p.id) || {};
        return { ...full, ...p };
      });
      if (groundedShown.length === 0) return false;
      const followupRes = await AgentCloudNarrationService.requestCloudNarration({
        mode: 'followup',
        query: text,
        proposals: groundedShown,
        state: sessionState,
        history: recentHistory,
        lang,
        fallbackText: '',
      });
      if (followupRes.usedCloudLLM && followupRes.text) {
        const followupLatencyMs = performance.now() - startTime;
        AgentAuditLogger.recordTurn({
          query: text,
          response: followupRes.text,
          nluState: sessionState,
          proposals: groundedShown,
          toolActivity: `✨ מענה המשך מאומת על המסלולים המוצגים (${followupRes.provider})`,
          latencyMs: followupLatencyMs,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `bot-${Date.now()}`,
            sender: 'bot',
            text: followupRes.text,
            options: [
              { label: '🔄 עוד אפשרויות', value: 'עוד אפשרויות' },
              { label: '📍 שנה אזור', value: 'רוצה לשנות אזור' },
            ],
            proposals: [],
            toolActivity: '✨ תשובת המשך מבוססת נתוני המסלולים המאומתים',
          },
        ]);
        return true;
      }
      return false;
    };

    try {
      // Natural responsive micro-delay for smooth UI transition (<100ms, Finding H6)
      await new Promise((r) => setTimeout(r, 80));

      // 2A. Fast-path obvious grounded follow-up question about currently displayed trails
      if (isGroundedFollowupQuestion(text, sessionState)) {
        const handled = await runGroundedFollowup(sessionState.lastProposals);
        if (handled) return;
      }

      // 2B. Structured LLM Router (only when not bypassed by SOS/Guardrails/What-If/Memory/UI Commands)
      let response = null;
      let routerMode = 'deterministic_fallback';
      let routerReason = null;

      const routeRes = await AgentLLMRouter.routeUserMessage({
        query: text,
        state: sessionState,
        history: recentHistory,
        shownSites: sessionState?.lastProposals || [],
        lang,
      });

      if (routeRes.ok && routeRes.route) {
        const structuredResp = await AgentBotService.processWithStructuredRoute(
          text,
          routeRes.route,
          sessionState
        );
        if (structuredResp?.needsCloudFollowup) {
          const handled = await runGroundedFollowup(structuredResp.proposals);
          if (handled) return;
        } else if (structuredResp) {
          response = structuredResp;
          routerMode = 'llm_structured';
          routerReason = routeRes.provider || 'cloud';
        }
      } else {
        routerMode = routeRes.bypassed ? 'deterministic_bypass' : 'deterministic_fallback';
        routerReason = routeRes.reason || null;
      }

      // 2C. Seamless Deterministic Fallback whenever Router bypassed, timed out, or offline
      if (!response) {
        response = await AgentBotService.processUserMessage(text, sessionState);
      }
      const latencyMs = performance.now() - startTime;

      // Silent Grounded WebLLM Verbalization (only if WebGPU Qwen2.5-0.5B is ready & passes 0%-hallucination gate)
      let finalBotText = response.text;
      if (response.proposals && response.proposals.length > 0) {
        const verbalized = await AgentWebLLMService.verbalizeGroundedProposals({
          userQuery: text,
          proposals: response.proposals,
          state: response.state,
          lang,
          toolActivity: response.toolActivity,
          fallbackText: response.text,
        });
        finalBotText = verbalized.text;
      }

      // Record to validation audit trail with immutable timestamp & router mode telemetry
      AgentAuditLogger.recordTurn({
        query: text,
        response: finalBotText,
        nluState: response.state,
        proposals: response.proposals,
        toolActivity: response.toolActivity
          ? `${response.toolActivity} [${routerMode}${routerReason ? `:${routerReason}` : ''}]`
          : `[${routerMode}${routerReason ? `:${routerReason}` : ''}]`,
        latencyMs
      });

      // Record anonymized non-PII funnel event to GA4 if visitor consented (F06 / D-015)
      AnalyticsService.track('agent_query_sent', {
        region: response.state?.region || 'unset',
        sub_region: response.state?.subRegionKeyword || 'none',
        min_age: response.state?.minAge ?? -1,
        feature: response.state?.feature || 'unset',
        proposals_count: response.proposals?.length || 0,
        router_mode: routerMode,
        lang,
      });

      setSessionState(response.state);
      if (onFiltersSync && response.state) {
        onFiltersSync(response.state);
      }

      const botMsgId = `bot-${Date.now()}`;
      const botMsg = {
        id: botMsgId,
        sender: 'bot',
        text: finalBotText,
        options: response.options || [],
        proposals: response.proposals || [],
        toolActivity: response.toolActivity,
        traceId: response.traceId || null,
      };

      setMessages((prev) => [...prev, botMsg]);

      // 2D. Non-blocking Progressive Cloud Narration Upgrade (cards/map already rendered!)
      if (
        response.proposals &&
        (response.proposals.length >= 2 || response.missingSiteName) &&
        !response.whatIfMeta &&
        !shouldBypassCloudLLM({
          proposals: response.proposals,
          toolActivity: response.toolActivity,
          text: finalBotText,
          mode: 'intro',
        })
      ) {
        const enrichedForCloud = response.proposals.slice(0, 3).map((p) => {
          const full = assets.find((a) => a.id === p.id) || {};
          return { ...full, ...p };
        });
        AgentCloudNarrationService.requestCloudNarration({
          mode: 'intro',
          query: text,
          proposals: enrichedForCloud,
          state: response.state,
          history: recentHistory,
          missingSiteName: response.missingSiteName || null,
          lang,
          toolActivity: response.toolActivity,
          fallbackText: finalBotText,
        }).then((upgraded) => {
          if (upgraded?.usedCloudLLM && upgraded.text) {
            setMessages((prev) =>
              prev.map((m) => (m.id === botMsgId ? { ...m, text: upgraded.text } : m))
            );
          }
        }).catch(() => {});
      }

      // Coordinated What-If Crisis UX (red source pin + dashed reroute vector + safe destination + clear banners)
      if (response.whatIfMeta && onWhatIfResult) {
        onWhatIfResult(response.whatIfMeta);
      } else {
        // If recommendations were generated, notify parent map to show ONLY them!
        if (response.proposals && response.proposals.length > 0 && onProposalsUpdate) {
          onProposalsUpdate(response.proposals);
        }

        // If a single site was directly requested/returned, automatically select and pop it up on the map!
        if (response.proposals && response.proposals.length === 1 && onSelectSite) {
          const singleSite = response.proposals[0];
          const fullAsset = assets.find((a) => a.id === singleSite.id) || singleSite;
          onSelectSite(fullAsset, { auto: true });
        }
      }
    } catch (err) {
      console.error('Agent bot processing error:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          sender: 'bot',
          text: 'סליחה, אירעה שגיאה בעיבוד הבקשה. אנא נסו שוב או בחרו באחת האפשרויות למטה.',
          options: [
            { label: '🏞️ מסלול מים בצפון למחר', value: 'אני רוצה לטייל מחר בצפון עם ילדים, מחפש מים' }
          ],
          proposals: [],
        }
      ]);
    } finally {
      setIsProcessing(false);
    }
  };

  // Reset conversation
  const handleReset = () => {
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem('tiyul_agent_chat_messages_v1');
      localStorage.removeItem('tiyul_agent_session_state_v1');
      localStorage.removeItem('tiyul_chat_messages');
      localStorage.removeItem('tiyul_session_state');
      AgentAuditLogger.clearLog();
    } catch (e) {}
    setSessionState(AgentBotService.getInitialState());
    if (onFiltersSync) {
      onFiltersSync(AgentBotService.getInitialState());
    }
    if (onProposalsUpdate) {
      onProposalsUpdate([]);
    }
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'bot',
        text: isEn
          ? 'Conversation reset! Which region in Israel would you like to explore?'
          : 'השיחה וההיסטוריה אופסו בהצלחה! 🌿 ספרו לי: לאיזה אזור בארץ תרצו לטייל ומתי?',
        options: [
          { label: '🏞️ צפון (גליל, גולן וכרמל)', value: 'באזור הצפון' },
          { label: '🌾 מרכז והשרון', value: 'באזור המרכז והשרון' },
          { label: '🏛️ השפלה (שפלת יהודה)', value: 'באזור השפלה ושפלת יהודה' },
          { label: '🏰 ירושלים וים המלח', value: 'באזור ירושלים וים המלח' },
          { label: '🏜️ נגב ודרום', value: 'באזור הנגב והדרום' },
        ],
        proposals: [],
        toolActivity: null,
      }
    ]);
  };

  if (!isOpen && !isPanelMode) return null;

  return (
    /* Panel mode (desktop side panel) or floating drawer (mobile) */
    <div
      role={isPanelMode ? 'complementary' : 'dialog'}
      aria-modal={isPanelMode ? undefined : 'true'}
      aria-label="סוכן הטיולים החכם"
      className={
        isPanelMode
          ? `w-full h-full flex flex-col overflow-hidden font-body select-none pointer-events-auto ${
              isLightMode
                ? 'bg-white text-slate-800'
                : 'bg-brand-card text-zinc-100'
            }`
          : `fixed inset-3 bottom-16 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[420px] sm:h-[580px] sm:max-h-[85vh] z-[1200] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-floating-card font-body select-none pointer-events-auto border backdrop-blur-2xl ${
              isLightMode
                ? 'bg-white/95 text-slate-800 border-slate-200/90 shadow-slate-900/10'
                : 'glass-panel text-zinc-100 border-[var(--border-accent)]'
            }`
      }
    >
      {/* Option B Quiet Header — pulsing Cypress dot replaces noisy yellow loading badge */}
      <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
        isLightMode ? 'bg-white border-[#EEF1EE]' : 'bg-[#171C19] border-[#26302A]'
      }`}>
          <div className="flex items-center gap-2 min-w-0">
            <span
              title={
                semanticStatus === 'ready'
                  ? (isEn ? 'Local browser semantic engine active ($0)' : 'מנוע סמנטי מקומי פעיל ($0)')
                  : semanticStatus === 'loading'
                    ? (isEn ? 'Warming local semantic engine...' : 'טוען מנוע סמנטי ברקע...')
                    : (isEn ? 'Hiking AI Agent ready' : 'סוכן הטיולים מוכן')
              }
              className={`w-2 h-2 rounded-full shrink-0 ${
                semanticStatus === 'loading'
                  ? 'bg-amber-400 animate-pulse'
                  : isLightMode
                    ? 'bg-[#1F5E4B] ring-[3px] ring-[#1F5E4B]/15'
                    : 'bg-[#3FB58E] ring-[3px] ring-[#3FB58E]/20'
              }`}
              aria-hidden="true"
            />
            <h3 className={`font-extrabold text-[14.5px] tracking-tight font-display truncate ${isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]'}`}>
              {t(lang, 'chatTitle')}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 relative shrink-0">
            <button
              onClick={handleReset}
              title={t(lang, 'chatResetTitle')}
              aria-label={t(lang, 'chatResetTitle')}
              className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11.5px] font-bold transition cursor-pointer ${
                isLightMode
                  ? 'text-[#535E58] hover:bg-[#E8F2EE] hover:text-[#1F5E4B]'
                  : 'text-[#95A19A] hover:bg-white/[0.08] hover:text-[#3FB58E]'
              }`}
            >
              <span>{t(lang, 'reset')}</span>
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              data-testid="chat-header-more-btn"
              onClick={() => setShowHeaderMenu((prev) => !prev)}
              title={isEn ? 'More options and audit log' : 'אפשרויות נוספות ולוג'}
              aria-label={isEn ? 'More options and audit log' : 'אפשרויות נוספות ולוג'}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 hover:text-white'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showHeaderMenu && (
              <div
                className={`absolute left-0 top-10 z-[1200] w-52 rounded-xl border p-1.5 shadow-xl ${
                  isLightMode
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-brand-card border-white/10 text-zinc-200'
                }`}
              >
                <button
                  onClick={() => {
                    const ok = AgentAuditLogger.exportAsJsonFile();
                    if (ok) {
                      setExportedAudit(true);
                      setTimeout(() => setExportedAudit(false), 2000);
                    }
                    setShowHeaderMenu(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition ${
                    isLightMode ? 'hover:bg-slate-100' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  {exportedAudit ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Download className="w-3.5 h-3.5" />}
                  <span>{t(lang, 'chatDownloadJson')}</span>
                </button>
                <button
                  onClick={() => {
                    try {
                      const fullReport = AgentAuditLogger.generateFullReportMarkdown();
                      if (navigator?.clipboard?.writeText) {
                        navigator.clipboard.writeText(fullReport).catch(() => {});
                      }
                    } catch (e) {}
                    setShowAuditModal(true);
                    setShowHeaderMenu(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition ${
                    isLightMode ? 'hover:bg-slate-100' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  <Bug className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t(lang, 'chatQualityReport')}</span>
                </button>
              </div>
            )}

            {/* Close button - only on floating/mobile drawer mode */}
            {!isPanelMode && onClose && (
              <button
                onClick={onClose}
                title="סגור"
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                  isLightMode
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Quiet Compact Active Context Strip (wraps cleanly in RTL — zero horizontal clipping) */}
        {(sessionState.regionLabel || sessionState.timingLabel || sessionState.minAgeLabel || sessionState.featureLabel) && (
          <div
            data-testid="context-filter-bar"
            className={`px-3.5 py-1.5 border-b flex flex-wrap items-center gap-1 ${
              isLightMode ? 'bg-[#F6F7F5] border-[#EEF1EE]' : 'bg-[#111513]/70 border-[#26302A]'
            }`}
          >
            {[
              sessionState.regionLabel ? { key: 'region', label: translateContextPill('region', sessionState, lang) } : null,
              sessionState.timingLabel ? { key: 'timing', label: translateContextPill('timing', sessionState, lang) } : null,
              sessionState.minAgeLabel ? { key: 'minAge', label: translateContextPill('minAge', sessionState, lang) } : null,
              sessionState.featureLabel ? { key: 'feature', label: translateContextPill('feature', sessionState, lang) } : null,
            ]
              .filter(Boolean)
              .map((pill) => (
                <button
                  key={pill.key}
                  onClick={() => clearContextPill(pill.key)}
                  title={`לחץ להסרת ${pill.label}`}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 transition active:scale-95 cursor-pointer ${
                    isLightMode
                      ? 'bg-white hover:bg-rose-50 text-[#181D1A] hover:text-rose-700 border-[#E2E7E3] hover:border-rose-200'
                      : 'bg-[#171C19] hover:bg-rose-500/15 text-[#ECEFEA] hover:text-rose-200 border-[#2B352F] hover:border-rose-400/30'
                  }`}
                >
                  <span>{pill.label}</span>
                  <X className="w-2.5 h-2.5 opacity-55" />
                </button>
              ))}
          </div>
        )}

        {/* Chat Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5 text-sm no-scrollbar">
          {messages.map((msg, msgIdx) => {
            const isBot = msg.sender === 'bot';
            const isLatestBotMsg = isBot && msgIdx === messages.length - 1;

            return (
              <div
                key={msg.id}
                ref={isLatestBotMsg ? latestBotMsgRef : undefined}
                data-testid={isBot ? 'chat-msg-bot' : 'chat-msg-user'}
                className={`flex flex-col gap-2 ${isBot ? 'items-start' : 'items-end'}`}
              >
                {/* Option B Editorial Bot Reply (zero border box!) vs Cypress User Pill */}
                <div
                  className={`leading-relaxed ${
                    isBot
                      ? `w-full px-0.5 ${isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]'}`
                      : `max-w-[88%] rounded-2xl px-3.5 py-2 font-semibold ${
                          isLightMode
                            ? 'bg-[#1F5E4B] bg-cypress text-pure-white rounded-be-sm'
                            : 'bg-[#3FB58E] text-[#0B1612] rounded-be-sm'
                        }`
                  }`}
                  style={!isBot && isLightMode ? { color: '#FFFFFF' } : undefined}
                >
                  <div className="whitespace-pre-line text-[13px]">
                    {renderFormattedText(isBot ? formatBotTextForLang(msg, lang) : formatUserTextForLang(msg, lang))}
                  </div>

                  {/* Quiet consumer forecast attribution */}
                  {msg.toolActivity && (
                    <div className={`mt-1 text-[11px] truncate ${
                      isLightMode ? 'text-[#88948E]' : 'text-[#95A19A]'
                    }`}>
                      {isEn ? 'Verified regional safety & weather check' : 'בדיקת בטיחות ותחזית אזורית מאומתת'}
                    </div>
                  )}
                </div>

                {/* Option B Scannable Borderless Proposal List — Click anywhere, zero repeated CTA buttons */}
                {msg.proposals && msg.proposals.length > 0 && (
                  <div
                    className={`w-full border-y divide-y my-0.5 ${
                      isLightMode
                        ? 'border-[#EEF1EE] divide-[#EEF1EE]'
                        : 'border-[#26302A] divide-[#26302A]'
                    }`}
                  >
                    {msg.proposals.map((prop) => {
                      const ageBadge = getAgeBadge(prop.min_age, isLightMode);
                      const fullAsset = assets.find((a) => a.id === prop.id) || prop;
                      const cardKey = `${msg.id || 'msg'}-${prop.id}`;
                      const isExpanded = !!expandedCards[cardKey];

                      // ── Build reason chips from available proposal data ──
                      const reasonChips = [];
                      if (prop.min_age === 0) reasonChips.push({ label: 'עגלה-ידידותי', color: 'chip-age' });
                      else reasonChips.push({ label: `גיל ${prop.min_age}+`, color: 'chip-age' });
                      const types = prop.type || [];
                      if (types.some((t) => t.includes('מים') || t.includes('נחל') || t.includes('מעיין') || t.includes('בריכה'))) {
                        reasonChips.push({ label: '💧 מים', color: 'chip-water' });
                      }
                      if (types.some((t) => t.includes('יער') || t.includes('חורש'))) {
                        reasonChips.push({ label: '🌲 צל', color: 'chip-shade' });
                      }
                      if (types.some((t) => t.includes('מדבר') || t.includes('נגב') || t.includes('מכתש'))) {
                        reasonChips.push({ label: '🏜️ מדבר', color: 'chip-desert' });
                      }
                      if (prop.weather?.temp) {
                        reasonChips.push({ label: prop.weather.temp, color: 'chip-weather' });
                      }
                      if (prop._distKm) {
                        reasonChips.push({ label: `📍 ${Math.round(prop._distKm)} ק"מ`, color: 'chip-dist' });
                      }

                      const displayChips = (prop._matchReasons && prop._matchReasons.length > 0)
                        ? prop._matchReasons
                        : reasonChips.map((c) => c.label);

                      const photoUrl = fullAsset?.photo_url || prop.photo_url;
                      const rawEntryFee = prop.entry_fee || fullAsset?.entry_fee || '';
                      const isPaidEntry = Boolean(
                        rawEntryFee &&
                        !rawEntryFee.includes('חינם') &&
                        !rawEntryFee.toLowerCase().includes('free')
                      );
                      const paymentUrl = isPaidEntry
                        ? (prop.payment_url || fullAsset?.payment_url || fullAsset?.booking_url || fullAsset?.website || `https://www.parks.org.il/?s=${encodeURIComponent(prop.name || fullAsset?.name || '')}`)
                        : null;
                      const isSelectedOnMap = selectedAssetId != null && String(selectedAssetId) === String(prop.id);
                      const openOnMap = () => {
                        if (onSelectSite) onSelectSite(fullAsset);
                        if (typeof window !== 'undefined' && window.innerWidth < 768 && onClose) {
                          onClose();
                        }
                      };

                      return (
                        <div
                          key={cardKey}
                          data-testid="chat-proposal-row"
                          data-selected-on-map={isSelectedOnMap ? 'true' : 'false'}
                          onClick={openOnMap}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openOnMap();
                            }
                          }}
                          className={`relative w-full px-2.5 py-2.5 rounded-xl transition-colors duration-150 group cursor-pointer ${
                            isSelectedOnMap
                              ? isLightMode
                                ? 'bg-[#EBF4F0]'
                                : 'bg-[#182D26]/75'
                              : isLightMode
                                ? 'bg-transparent hover:bg-[#F6F7F5]'
                                : 'bg-transparent hover:bg-[#1E2521]/70'
                          }`}
                        >
                          {isSelectedOnMap && (
                            <span
                              className={`absolute top-2 bottom-2 ${isEn ? 'left-0' : 'right-0'} w-[3px] rounded-full ${
                                isLightMode ? 'bg-[#1F5E4B]' : 'bg-[#3FB58E]'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          {/* Option B Scannable Borderless Row — entire row opens FloatingMapCard */}
                          <div className="flex items-center gap-2.5">
                            {photoUrl && (
                              <div
                                className={`w-12 h-12 rounded-[11px] overflow-hidden flex-shrink-0 ${
                                  isLightMode ? 'bg-[#EFF2EC]' : 'bg-[#202C28]'
                                }`}
                              >
                                <img
                                  src={photoUrl}
                                  alt={prop.name}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <h4 className={`text-[13.5px] font-extrabold transition-colors font-display truncate ${
                                isLightMode ? 'text-[#181D1A] group-hover:text-[#1F5E4B]' : 'text-[#ECEFEA] group-hover:text-[#3FB58E]'
                              }`}>
                                {getAssetDisplayName(prop, lang)}
                              </h4>

                              <div className={`flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] mt-0.5 tabular-nums ${
                                isLightMode ? 'text-[#5A6660]' : 'text-[#95A19A]'
                              }`}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openOnMap();
                                  }}
                                  className={`font-bold hover:underline cursor-pointer ${
                                    isSelectedOnMap
                                      ? isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'
                                      : isLightMode ? 'text-[#5A6660] group-hover:text-[#1F5E4B]' : 'text-[#95A19A] group-hover:text-[#3FB58E]'
                                  }`}
                                >
                                  {isSelectedOnMap
                                    ? (isEn ? 'Open on Map' : 'מוצג במפה')
                                    : (isEn ? 'Show on Map' : translateRegionGroup(prop.region_group, lang, prop.region))}
                                </button>
                                <span className="opacity-40">·</span>
                                <span className="whitespace-nowrap">{translateAgeLabel(prop.min_age, lang, ageBadge.label)}</span>
                                {isPaidEntry && (
                                  <>
                                    <span className="opacity-40">·</span>
                                    <a
                                      href={paymentUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      data-testid="proposal-paid-link"
                                      title={rawEntryFee}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        AnalyticsService.track('paid_ticket_click', { site_id: prop.id, source: 'chat_proposal', lang });
                                      }}
                                      className={`font-bold whitespace-nowrap hover:underline ${
                                        isLightMode ? 'text-[#8A520A]' : 'text-amber-300'
                                      }`}
                                    >
                                      <span data-testid="proposal-paid-badge">{isEn ? 'Paid ↗' : 'בתשלום ↗'}</span>
                                    </a>
                                  </>
                                )}
                              </div>

                              {(isEn ? (prop.whyPickedEn || prop.whyPicked) : prop.whyPicked) && (
                                <div
                                  data-testid="proposal-why-picked"
                                  className={`text-[11px] font-medium truncate mt-0.5 tabular-nums ${
                                    isLightMode ? 'text-[#1F5E4B]' : 'text-[#74C8A9]'
                                  }`}
                                >
                                  {isEn ? (prop.whyPickedEn || prop.whyPicked) : prop.whyPicked}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col items-end justify-center gap-1 shrink-0">
                              {prop.weather?.temp && (
                                <span className={`text-[12.5px] font-extrabold whitespace-nowrap tabular-nums ${
                                  isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'
                                }`}>
                                  {prop.weather.temp}
                                </span>
                              )}
                              {onToggleFavorite && (
                                <button
                                  type="button"
                                  data-testid="proposal-favorite-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleFavorite(prop.id);
                                  }}
                                  aria-pressed={favoriteIds.includes(prop.id)}
                                  aria-label={favoriteIds.includes(prop.id) ? (isEn ? 'Remove from favorites' : 'הסר ממועדפים') : (isEn ? 'Save to favorites' : 'שמור למועדפים')}
                                  title={favoriteIds.includes(prop.id) ? (isEn ? 'Remove from favorites' : 'הסר ממועדפים') : (isEn ? 'Save to favorites' : 'שמור למועדפים')}
                                  className={`p-1 rounded-full transition active:scale-95 cursor-pointer ${
                                    favoriteIds.includes(prop.id)
                                      ? 'text-rose-600 dark:text-rose-300'
                                      : isLightMode
                                        ? 'text-[#88948E] hover:text-rose-600'
                                        : 'text-[#95A19A] hover:text-rose-300'
                                  }`}
                                >
                                  <Heart className={`w-3.5 h-3.5 ${favoriteIds.includes(prop.id) ? 'fill-current' : ''}`} />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick Selection Options — Capped at 4 focused rounded-full pills + "+ עוד אפשרויות" */}
                {msg.options && msg.options.length > 0 && (() => {
                  const filteredOptions = msg.options.filter((opt) => {
                    if (msg.proposals && msg.proposals.length > 0 && (opt.label?.includes('What-If') || opt.value?.includes('מה אם'))) {
                      return false;
                    }
                    return true;
                  });
                  const isOptsExpanded = Boolean(expandedOptionMsgIds[msg.id]);
                  const visibleOptions = isOptsExpanded ? filteredOptions : filteredOptions.slice(0, 4);
                  const hasMore = filteredOptions.length > 4;

                  return (
                    <div className="flex flex-wrap gap-1.5 mt-1 max-w-[96%]">
                      {visibleOptions.map((opt, idx) => {
                        const cleanLabel = (opt.label || '').replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E0}-\u{1F1FF}\u{FE00}-\u{FE0F}]/gu, '').trim();
                        const displayLabel = isEn ? translateOptionLabel(cleanLabel || opt.label, 'en') : (cleanLabel || opt.label);
                        return (
                          <button
                            key={idx}
                            onClick={() => handleSendMessage(opt.value, isEn ? displayLabel : null)}
                            disabled={isProcessing}
                            className={`inline-flex items-center px-3 py-1.5 rounded-full font-body font-semibold text-[11.5px] active:scale-[0.98] border transition-colors cursor-pointer ${isEn ? 'text-left' : 'text-right'} disabled:opacity-50 disabled:cursor-not-allowed ${
                              isLightMode
                                ? 'bg-[#F2F4F1] hover:bg-[#E8F2EE] text-[#181D1A] border-[#D5DDD6] hover:border-[#1F5E4B]'
                                : 'bg-[#1E2521] hover:bg-[#182D26] text-[#ECEFEA] border-[#2B352F] hover:border-[#3FB58E]'
                            }`}
                          >
                            <span>{displayLabel}</span>
                          </button>
                        );
                      })}
                      {hasMore && (
                        <button
                          type="button"
                          data-testid="more-options-btn"
                          onClick={() => setExpandedOptionMsgIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                          className={`inline-flex items-center px-3 py-1.5 rounded-full font-body font-semibold text-[11.5px] border border-dashed transition-colors cursor-pointer ${
                            isLightMode
                              ? 'text-[#1F5E4B] border-[#BDD6CB] hover:bg-[#E8F2EE]'
                              : 'text-[#3FB58E] border-[#2A4F42] hover:bg-[#182D26]'
                          }`}
                        >
                          {isOptsExpanded
                            ? (isEn ? 'Less' : 'פחות')
                            : (isEn ? '+ More options' : '+ עוד אפשרויות')}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}

          {/* Thinking Indicator */}
          {isProcessing && <ThinkingIndicator />}

          <div ref={messagesEndRef} />
        </div>

        {/* Chat Input Bar */}
        <div className={`p-3 border-t ${
          isLightMode ? 'bg-[#F8F9F7] border-[#D8DFD9]' : 'bg-[#171C19] border-[#2B352F]'
        }`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className={`flex items-center gap-2 border rounded-2xl px-3 py-1.5 transition-colors shadow-inner ${
              isLightMode
                ? 'bg-white border-[#D8DFD9] focus-within:border-[#1F5E4B]'
                : 'bg-[#111513] border-[#2B352F] focus-within:border-[#3FB58E]'
            }`}
          >
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder={t(lang, 'chatPlaceholder')}
              aria-label={t(lang, 'chatPlaceholder')}
              disabled={isProcessing}
              className={`flex-1 bg-transparent text-base sm:text-xs py-1.5 ${isEn ? 'text-left' : 'text-right'} font-body focus:outline-none ${
                isLightMode ? 'text-[#181D1A] placeholder-[#6F7B74]' : 'text-[#ECEFEA] placeholder-[#7B8881]'
              }`}
            />
            <button
              type="submit"
              disabled={!inputVal.trim() || isProcessing}
              aria-label={isEn ? 'Send message' : 'שלח הודעה'}
              title={isEn ? 'Send message' : 'שלח הודעה'}
              className={`w-8 h-8 rounded-xl disabled:opacity-30 flex items-center justify-center transition flex-shrink-0 font-bold ${
                isLightMode
                  ? 'bg-[#1F5E4B] hover:bg-[#174839] bg-cypress text-pure-white'
                  : 'bg-[#3FB58E] hover:bg-[#4EC59D] text-[#0B1612]'
              }`}
              style={isLightMode ? { color: '#FFFFFF' } : undefined}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
          <div className={`flex items-center justify-center text-[10px] mt-2 px-1 ${
            isLightMode ? 'text-slate-500' : 'text-zinc-500'
          }`}>
            <span>{t(lang, 'chatFooter')}</span>
          </div>
        </div>

        {/* Audit Log Modal */}
        {showAuditModal && (
          <div className={`fixed inset-0 z-[2500] flex items-center justify-center p-4 animate-fade-in ${
            isLightMode ? 'bg-slate-900/30 backdrop-blur-[2px]' : 'bg-black/70 backdrop-blur-sm'
          }`} dir="rtl" onClick={(e) => { if (e.target === e.currentTarget) setShowAuditModal(false); }}>
            <div className={`relative w-full max-w-md border rounded-2xl shadow-2xl p-4 flex flex-col gap-3 max-h-[90vh] overflow-y-auto ${
              isLightMode
                ? 'bg-white border-slate-200 text-slate-900 shadow-xl'
                : 'bg-zinc-900 border-white/10 text-zinc-100'
            }`}>
              {/* Header */}
              <div className={`flex items-center justify-between border-b pb-3 ${
                isLightMode ? 'border-slate-200' : 'border-white/10'
              }`}>
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    isLightMode
                      ? 'bg-teal-50 border border-teal-200 text-teal-700'
                      : 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
                  }`}>
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>שליחת לוג ובקרת איכות</h3>
                    <p className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>פרוטוקול השיחה מתועד ומוכן לשיתוף</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAuditModal(false)}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                    isLightMode ? 'bg-slate-100 hover:bg-slate-200 text-slate-500' : 'bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Auto-copy Alert */}
              <div className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                isLightMode
                  ? 'bg-teal-50/80 border-teal-200 text-teal-900'
                  : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300'
              }`}>
                <Check className={`w-4 h-4 shrink-0 mt-0.5 ${isLightMode ? 'text-teal-600' : 'text-emerald-400'}`} />
                <p className="text-xs leading-relaxed">
                  <strong>הפרוטוקול המלא וה-JSON הועתקו ללוח!</strong> כעת תוכלו לשתף אותו ישירות או להדביקו בכל מקום.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-2.5">
                {/* Native Mobile Share */}
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    onClick={async () => {
                      await AgentAuditLogger.shareAuditLog();
                      setShowAuditModal(false);
                    }}
                    className={`w-full p-3.5 rounded-xl border flex items-center gap-3 transition group text-right shadow-sm ${
                      isLightMode
                        ? 'bg-teal-600 hover:bg-teal-700 border-teal-700 text-white'
                        : 'bg-accent/20 hover:bg-accent/30 border border-accent/40 text-white'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isLightMode ? 'bg-white/20 text-white' : 'bg-accent/20 text-accent'
                    }`}>
                      <Share2 className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <div className="text-xs font-bold text-white">שיתוף ישיר בנייד (WhatsApp / Drive / מייל)</div>
                      <div className={`text-[10px] ${isLightMode ? 'text-teal-100' : 'text-zinc-400'}`}>פתיחת תפריט השיתוף הטבעי של הטלפון לשליחה מיידית</div>
                    </div>
                  </button>
                )}

                {/* GitHub Issue with Native Anchor Link (never blocked by browser popup blockers!) */}
                <a
                  href={AgentAuditLogger.buildSafeGitHubIssueUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="github-issue-report-link"
                  onClick={() => {
                    try {
                      const fullReport = AgentAuditLogger.generateFullReportMarkdown();
                      if (navigator?.clipboard?.writeText) {
                        navigator.clipboard.writeText(fullReport).catch(() => {});
                      }
                    } catch (e) {}
                    setShowAuditModal(false);
                  }}
                  className={`w-full p-3.5 rounded-xl border flex items-center gap-3 transition group text-right no-underline ${
                    isLightMode
                      ? 'bg-amber-50/70 hover:bg-amber-100/70 border-amber-200 text-slate-800'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-white'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    isLightMode ? 'bg-amber-100 text-amber-700' : 'bg-amber-500/10 text-amber-400'
                  }`}>
                    <Bug className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-bold">פתיחה ב-GitHub Issues</div>
                    <div className={`text-[10px] ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>פתיחת דיווח קצר ונקי (עשו 'הדבק' כדי לצרף את הלוג המלא)</div>
                  </div>
                </a>

                {/* Download JSON File */}
                <button
                  onClick={() => {
                    AgentAuditLogger.exportAsJsonFile();
                    setExportedAudit(true);
                    setTimeout(() => setExportedAudit(false), 2000);
                  }}
                  className={`w-full p-3.5 rounded-xl border flex items-center gap-3 transition group text-right ${
                    isLightMode
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-white'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    isLightMode ? 'bg-slate-200 text-slate-700' : 'bg-emerald-500/10 text-emerald-400'
                  }`}>
                    <Download className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-bold">הורדת קובץ לוג (JSON)</div>
                    <div className={`text-[10px] ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>שמירת קובץ הנתונים המלא ישירות למכשיר</div>
                  </div>
                </button>
              </div>

              {/* Close Footer */}
              <div className={`pt-2 border-t flex justify-end ${isLightMode ? 'border-slate-200' : 'border-white/10'}`}>
                <button
                  onClick={() => setShowAuditModal(false)}
                  className={`px-4 py-1.5 text-xs font-medium rounded-lg transition ${
                    isLightMode ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-white/10 hover:bg-white/15 text-zinc-300'
                  }`}
                >
                  סגור
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
  );
}
