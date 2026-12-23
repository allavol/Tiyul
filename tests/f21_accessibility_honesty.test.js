import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  evaluateSiteAccessibility,
  summarizeProposalsAccessibility,
  OFFICIAL_ACCESSIBILITY_URL,
  STROLLER_FALLBACK_TOOLTIP_HE,
  STROLLER_FALLBACK_TOOLTIP_EN,
} from '../src/services/AccessibilityService.js';
import { AgentBotService } from '../src/services/AgentBotService.js';

const ROOT = resolve(process.cwd());

describe('F21 (#39): Verified Accessibility Honesty, Wheelchair & Service Dogs', () => {
  const sampleFeed = {
    schema_version: 1,
    sources: { official_verification_url: OFFICIAL_ACCESSIBILITY_URL },
    sites: {
      '1': {
        wheelchair: 'yes',
        disabled_parking: true,
        accessible_toilets: true,
        surface: ['paved'],
        physical_hazards_for_dogs: [],
        source: 'osm',
        wheelchair_evidence: 'OSM leisure=nature_reserve @ 120m',
      },
      '2': {
        wheelchair: 'limited',
        disabled_parking: null,
        accessible_toilets: null,
        surface: ['gravel'],
        physical_hazards_for_dogs: ['steps'],
        source: 'osm',
        wheelchair_evidence: 'OSM highway=footway @ 45m',
      },
      '3': {
        wheelchair: 'no',
        disabled_parking: null,
        accessible_toilets: null,
        surface: ['rock'],
        physical_hazards_for_dogs: ['ladder', 'cliff'],
        source: 'osm',
        wheelchair_evidence: 'OSM highway=path @ 30m',
      },
      '4': {
        wheelchair: 'unverified',
        disabled_parking: null,
        accessible_toilets: null,
        surface: [],
        physical_hazards_for_dogs: [],
        source: 'none',
        wheelchair_evidence: null,
      },
    },
  };

  it('never promotes stroller_accessible=true to wheelchair=yes when unverified', () => {
    const he = evaluateSiteAccessibility({ id: 4, stroller_accessible: true }, sampleFeed, { lang: 'he' });
    expect(he.wheelchair).toBe('unverified');
    expect(he.verified).toBe(false);
    expect(he.badgeLabel).toBe('נגיש לעגלות');
    expect(he.badgeLabel).not.toContain('נכים');
    expect(he.badgeLabel).not.toContain('שירות');
    expect(he.tooltip).toBe(STROLLER_FALLBACK_TOOLTIP_HE);

    const en = evaluateSiteAccessibility({ id: 4, stroller_accessible: true }, sampleFeed, { lang: 'en' });
    expect(en.wheelchair).toBe('unverified');
    expect(en.badgeLabel).toBe('Stroller OK');
    expect(en.tooltip).toBe(STROLLER_FALLBACK_TOOLTIP_EN);

    const missing = evaluateSiteAccessibility({ id: 99999, stroller_accessible: true }, sampleFeed, { lang: 'he' });
    expect(missing.wheelchair).toBe('unverified');
    expect(missing.verified).toBe(false);
    expect(missing.badgeLabel).toBe('נגיש לעגלות');
  });

  it('renders honest labels and citations for verified yes / limited / no tags', () => {
    const yesHe = evaluateSiteAccessibility({ id: 1, stroller_accessible: true }, sampleFeed, { lang: 'he' });
    expect(yesHe.wheelchair).toBe('yes');
    expect(yesHe.verified).toBe(true);
    expect(yesHe.badgeLabel).toBe('נגיש לנכים');
    expect(yesHe.tooltip).toContain('OSM leisure=nature_reserve @ 120m');
    expect(yesHe.tooltip).toContain('חניית נכים');

    const limitedEn = evaluateSiteAccessibility({ id: 2, stroller_accessible: true }, sampleFeed, { lang: 'en' });
    expect(limitedEn.wheelchair).toBe('limited');
    expect(limitedEn.badgeLabel).toBe('Partial access');
    expect(limitedEn.tooltip).toContain('steps');

    const noHe = evaluateSiteAccessibility({ id: 3, stroller_accessible: false }, sampleFeed, { lang: 'he' });
    expect(noHe.wheelchair).toBe('no');
    expect(noHe.badgeLabel).toBe('לא נגיש לכיסא גלגלים');
    expect(noHe.tooltip).toContain('סולמות');
  });

  it('returns neutral non-stroller fallback when not stroller_accessible and unverified', () => {
    const res = evaluateSiteAccessibility({ id: 4, stroller_accessible: false }, sampleFeed, { lang: 'he' });
    expect(res.wheelchair).toBe('unverified');
    expect(res.badgeLabel).toBe('לא לעגלות');
    expect(res.badgeClass).toBeNull();
  });

  it('summarizes verified vs unverified proposals and dog hazards accurately', () => {
    const summary = summarizeProposalsAccessibility(
      [
        { id: 1, name: 'אתר 1' },
        { id: 2, name: 'אתר 2' },
        { id: 3, name: 'אתר 3' },
        { id: 4, name: 'אתר 4' },
      ],
      sampleFeed
    );
    expect(summary.yes).toEqual(['אתר 1']);
    expect(summary.limited).toEqual(['אתר 2']);
    expect(summary.no).toEqual(['אתר 3']);
    expect(summary.unverified).toEqual(['אתר 4']);
    expect(summary.dogHazardSites.length).toBe(2);
  });

  it('removes misleading hardcoded "נגיש · 🦮 שירות" label from FloatingMapCard.jsx', () => {
    const cardSrc = readFileSync(resolve(ROOT, 'src/components/FloatingMapCard.jsx'), 'utf8');
    expect(cardSrc).not.toContain('נגיש · 🦮 שירות');
    expect(cardSrc).toContain('evaluateSiteAccessibility');
    expect(cardSrc).toContain('data-testid="accessibility-fact-badge"');
  });

  it('AgentBotService serviceDog response distinguishes legal entry from unverified physical hazards with parks.org.il and zero asterisks', async () => {
    const res = await AgentBotService.processUserMessage('מחפש טיול בצפון מחר עם כלב שירות', null);
    expect(res.state.serviceDog).toBe(true);
    expect(res.text).toContain('חוק שוויון זכויות');
    expect(res.text).toContain('זכות הכניסה החוקית');
    expect(res.text).toContain('בטיחות פיזית');
    expect(res.text).toContain('https://www.parks.org.il/');
    expect(res.text).not.toContain('*');
  });

  it('AgentBotService wheelchair/specialNeeds response honestly states fallback to stroller_accessible and zero asterisks', async () => {
    const res = await AgentBotService.processUserMessage('מחפשים טיול נגיש לאנשים עם צרכים מיוחדים במרכז בשבת', null);
    expect(res.state.specialNeeds).toBe(true);
    expect(res.state.wheelchairNote).toBe(true);
    expect(res.text).toContain('נגישות וצרכים מיוחדים');
    expect(res.text).toContain('לא מאומת לנכים');
    expect(res.text).toContain('stroller_accessible');
    expect(res.text).toContain('https://www.parks.org.il/');
    expect(res.text).not.toContain('*');
  });
});
