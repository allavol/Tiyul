import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AgentBotService } from '../src/services/AgentBotService.js';
import { WeatherService } from '../src/services/WeatherService.js';
import {
  isFeeInquiry,
  isReceptionInquiry,
  isRejectionOrMoreIntent,
  isInScope,
} from '../src/services/agent/AgentNLUParser.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(i) {
      return Array.from(store.keys())[i] ?? null;
    },
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  };
}

function makeOpenMeteoOkResponse(tempMax = 25) {
  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    json: async () => ({
      daily: {
        time: ['2026-12-23', '2026-12-24', '2026-12-25'],
        weather_code: [0, 1, 2],
        temperature_2m_max: [tempMax, tempMax + 1, tempMax - 1],
        temperature_2m_min: [15, 16, 14],
        precipitation_probability_max: [5, 10, 15],
        wind_speed_10m_max: [12, 14, 16],
      },
    }),
  };
}

describe('Explorer Bug Fixes (BUG-12, BUG-13, BUG-14, BUG-15)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_TOMORROW_IO_API_KEY', '');
    vi.stubGlobal('sessionStorage', createMemoryStorage());
    WeatherService.clearCache();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeOpenMeteoOkResponse(24)));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    WeatherService.clearCache();
  });

  describe('BUG-12 (#38): Direct site lookup + entry fee inquiry', () => {
    it('detects fee inquiry and keeps Caesarea fee query in scope', () => {
      expect(isFeeInquiry('כמה עולה כניסה לקיסריה?')).toBe(true);
      expect(isFeeInquiry('האם מצדה בתשלום?')).toBe(true);
      expect(isFeeInquiry('מחפשים מסלול מים בצפון')).toBe(false);
      expect(isInScope('כמה עולה כניסה לקיסריה?')).toBe(true);
    });

    it('answers about Caesarea National Park (id: 104) with entry_fee and INPA link (not Hermon Field School)', async () => {
      const res = await AgentBotService.processUserMessage('כמה עולה כניסה לקיסריה?');
      expect(res.proposals.length).toBe(1);
      expect(res.proposals[0].id).toBe(104);
      expect(res.proposals[0].name).toContain('קיסריה');
      expect(res.proposals[0].name).not.toContain('בית ספר שדה חרמון');
      expect(res.proposals[0].entry_fee).toBe('בתשלום (מנוי מטמון)');
      expect(res.proposals[0].payment_url).toContain('parks.org.il');
      expect(res.text).toContain('קיסריה');
      expect(res.text).toContain('בתשלום (מנוי מטמון)');
      expect(res.text).toContain('parks.org.il');
    });

    it('still answers about Caesarea mid-chat even after a North/Snir turn', async () => {
      const turn1 = await AgentBotService.processUserMessage('מה המרחק מתל אביב לנחל שניר?');
      const turn2 = await AgentBotService.processUserMessage('כמה עולה כניסה לקיסריה?', turn1.state);
      expect(turn2.proposals.length).toBe(1);
      expect(turn2.proposals[0].id).toBe(104);
      expect(turn2.proposals[0].name).not.toContain('בית ספר שדה חרמון');
      expect(turn2.text).toContain('בתשלום (מנוי מטמון)');
      expect(turn2.text).toContain('https://www.parks.org.il/');
    });
  });

  describe('BUG-13 (#35): Direct site lookup + cellular reception inquiry', () => {
    it('detects cellular reception inquiry and keeps Masada reception query in scope', () => {
      expect(isReceptionInquiry('יש קליטה סלולרית במצדה?')).toBe(true);
      expect(isReceptionInquiry('is there cell reception at Masada?')).toBe(true);
      expect(isReceptionInquiry('טיול מים בגליל מחר')).toBe(false);
      expect(isInScope('יש קליטה סלולרית במצדה?')).toBe(true);
    });

    it('identifies Masada (id: 102) instead of repeating Burma Road and points to official cellmaps', async () => {
      const staleState = {
        ...AgentBotService.getInitialState(),
        region: 'jerusalem',
        regionLabel: 'ירושלים וים המלח',
        timing: 'today',
        timingLabel: 'היום',
        minAge: 4,
        minAgeLabel: '4+',
        feature: 'any',
        lastProposals: [{ id: 999, name: 'שביל דרך בורמה ההיסטורית (שער הגיא)', region: 'הרי ירושלים ושער הגיא' }],
      };

      const res = await AgentBotService.processUserMessage('יש קליטה סלולרית במצדה?', staleState);
      expect(res.proposals.length).toBe(1);
      expect(res.proposals[0].id).toBe(102);
      expect(res.proposals[0].name).toContain('מצדה');
      expect(res.proposals[0].name).not.toContain('דרך בורמה');
      expect(res.text).toContain('מצדה');
      expect(res.text).toContain('data.gov.il');
      expect(res.text).toContain('https://israelmoc.cellmaps.com/?page=Map');
      expect(res.text).toContain('112');
      // Must not fabricate signal bars
      expect(res.text).not.toMatch(/\d\s*\/\s*5\s*קווים|קליטה מלאה 100%|5G/);
    });

    it('provides honest general reception advice with official map when no site is named', async () => {
      const res = await AgentBotService.processUserMessage('יש קליטה סלולרית בשטח?');
      expect(res.text).toContain('https://israelmoc.cellmaps.com/');
      expect(res.proposals).toEqual([]);
    });
  });

  describe('BUG-14 (#36): Mid-chat rejection / reset excludes previously proposed sites', () => {
    it('detects rejection/reset intents while ignoring water-avoidance "לא בא לי להירטב"', () => {
      expect(isRejectionOrMoreIntent('לא בא לי על כל מה שהצעת, תן משהו אחר לגמרי').isMoreOrReject).toBe(true);
      expect(isRejectionOrMoreIntent('לא בא לי על כל מה שהצעת, תן משהו אחר לגמרי').isStrongReset).toBe(true);
      expect(isRejectionOrMoreIntent('שכחתי את מה ששאלתי, תמליץ לי על משהו כיפי קרוב אלי').isMoreOrReject).toBe(true);
      expect(isRejectionOrMoreIntent('שכחתי את מה ששאלתי, תמליץ לי על משהו כיפי קרוב אלי').isStrongReset).toBe(true);
      expect(isRejectionOrMoreIntent('לא בא לי להירטב').isMoreOrReject).toBe(false);
    });

    it('returns fresh sites (no repeat of previous proposals) on rejection and forgot-what-I-asked prompts', async () => {
      const turn1 = await AgentBotService.processUserMessage('אנחנו באים עם סבתא וכיסא גלגלים לטיול בירושלים בשבת');
      expect(turn1.proposals.length).toBeGreaterThan(0);
      const turn1Ids = new Set(turn1.proposals.map((p) => p.id));

      const turn2 = await AgentBotService.processUserMessage(
        'לא בא לי על כל מה שהצעת, תן משהו אחר לגמרי',
        turn1.state
      );
      expect(turn2.proposals.length).toBeGreaterThan(0);
      const turn2Ids = turn2.proposals.map((p) => p.id);
      for (const id of turn2Ids) {
        expect(turn1Ids.has(id)).toBe(false);
      }

      const seenAfterTurn2 = new Set([...turn1Ids, ...turn2Ids]);
      const turn3 = await AgentBotService.processUserMessage(
        'שכחתי את מה ששאלתי, תמליץ לי על משהו כיפי קרוב אלי',
        turn2.state
      );
      expect(turn3.proposals.length).toBeGreaterThan(0);
      for (const prop of turn3.proposals) {
        expect(seenAfterTurn2.has(prop.id)).toBe(false);
      }
      expect(turn3.proposals[0].name).not.toBe(turn1.proposals[0].name);
    });
  });

  describe('BUG-15 (#37): WeatherService caching, deduplication & HTTP 429 cooldown', () => {
    it('caches forecast by rounded lat,lng with 20-minute TTL', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));

      const fetchSpy = vi.fn().mockResolvedValue(makeOpenMeteoOkResponse(26));
      vi.stubGlobal('fetch', fetchSpy);

      const siteA = { id: 104, name: 'גן לאומי קיסריה', lat: 32.5005, lng: 34.895 };
      const siteNearA = { id: 1040, name: 'חוף קיסריה סמוך', lat: 32.5031, lng: 34.898 };

      const w1 = await WeatherService.fetchSiteWeather(siteA, 0);
      expect(w1.isLive).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // Same coord within TTL -> cache hit
      const w2 = await WeatherService.fetchSiteWeather(siteA, 1);
      expect(w2.isLive).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // Nearby coord rounding to same 2-decimal key -> cache hit
      const w3 = await WeatherService.fetchSiteWeather(siteNearA, 0);
      expect(w3.isLive).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // Advance 21 minutes (past 20-minute TTL) -> fresh fetch
      vi.advanceTimersByTime(21 * 60 * 1000);
      const w4 = await WeatherService.fetchSiteWeather(siteA, 0);
      expect(w4.isLive).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('deduplicates concurrent in-flight requests for the same rounded coordinate', async () => {
      let resolveFetch;
      const fetchSpy = vi.fn().mockImplementation(
        () => new Promise((resolve) => { resolveFetch = resolve; })
      );
      vi.stubGlobal('fetch', fetchSpy);

      const site = { id: 102, name: 'גן לאומי מצדה', lat: 31.3156, lng: 35.3537 };
      const p1 = WeatherService.fetchSiteWeather(site, 0);
      const p2 = WeatherService.fetchSiteWeather(site, 1);
      const p3 = WeatherService.fetchOpenMeteoForecast(31.3156, 35.3537);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      resolveFetch(makeOpenMeteoOkResponse(29));

      const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
      expect(r1.isLive).toBe(true);
      expect(r2.isLive).toBe(true);
      expect(Array.isArray(r3)).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('activates cooldown/backoff on HTTP 429 and returns simulated fallback without spamming', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-23T12:00:00Z'));

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        headers: new Headers({ 'retry-after': '90' }),
      });
      vi.stubGlobal('fetch', fetchSpy);

      const sites = [
        { id: 101, name: 'תל דן', lat: 33.249, lng: 35.652 },
        { id: 102, name: 'מצדה', lat: 31.3156, lng: 35.3537 },
        { id: 103, name: 'עין גדי', lat: 31.466, lng: 35.388 },
        { id: 104, name: 'קיסריה', lat: 32.5005, lng: 34.895 },
      ];

      const results = [];
      for (const s of sites) {
        results.push(await WeatherService.fetchSiteWeather(s, 0));
      }

      // Only the first request hit Open-Meteo; next 3 honored the 429 cooldown
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(results.every((r) => r.isSimulated === true && r.isLive === false)).toBe(true);
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).not.toHaveBeenCalled();

      // After cooldown expires (91s), fetching is allowed again and resets cooldown on 200 OK
      fetchSpy.mockResolvedValueOnce(makeOpenMeteoOkResponse(23));
      vi.advanceTimersByTime(91 * 1000);
      const recovered = await WeatherService.fetchSiteWeather(sites[0], 0);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(recovered.isLive).toBe(true);
    });
  });
});
