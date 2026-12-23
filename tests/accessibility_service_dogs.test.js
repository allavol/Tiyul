import { describe, it, expect } from 'vitest';
import { AgentBotService } from '../src/services/AgentBotService.js';

describe('Accessibility & Service Dogs (Equal Rights Law & Special Needs)', () => {
  it('permits certified service/guide dogs with legal guidance instead of pet-ban warning', async () => {
    const res = await AgentBotService.processUserMessage('מחפש טיול בצפון מחר עם כלב שירות', null);
    expect(res.proposals.length).toBeGreaterThan(0);
    expect(res.state.serviceDog).toBe(true);
    expect(res.state.dogWarning).toBe(false);
    expect(res.text).toContain('כלבי שירות ונחייה');
    expect(res.text).toContain('חוק שוויון זכויות');
    expect(res.text).not.toContain('אוסרים כניסת כלבי מחמד');
  });

  it('recognizes guide dog (כלב נחייה) and English service dog queries', async () => {
    const he = await AgentBotService.processUserMessage('טיול בירושלים בשבת עם כלב נחייה', null);
    expect(he.proposals.length).toBeGreaterThan(0);
    expect(he.state.serviceDog).toBe(true);
    expect(he.text).toContain('מותרים בכניסה');

    const en = await AgentBotService.processUserMessage('Looking for a trail in the North tomorrow with a service dog', null);
    expect(en.proposals.length).toBeGreaterThan(0);
    expect(en.state.serviceDog).toBe(true);
  });

  it('keeps pet-dog restriction warning while noting the legal service-dog exception', async () => {
    const res = await AgentBotService.processUserMessage('אפשר לטייל בצפון מחר עם כלב?', null);
    expect(res.proposals.length).toBeGreaterThan(0);
    expect(res.state.dogWarning).toBe(true);
    expect(res.state.serviceDog).toBe(false);
    expect(res.text).toContain('כלבי מחמד');
    expect(res.text).toContain('כלבי שירות ונחייה מותרים');
  });

  it('filters accessible paved trails for people with special needs (צרכים מיוחדים)', async () => {
    const res = await AgentBotService.processUserMessage('מחפשים טיול נגיש לאנשים עם צרכים מיוחדים במרכז בשבת', null);
    expect(res.proposals.length).toBeGreaterThan(0);
    expect(res.state.specialNeeds).toBe(true);
    expect(res.state.wheelchairNote).toBe(true);
    expect(res.text).toContain('נגישות וצרכים מיוחדים');
    expect(res.proposals.every((p) => p.stroller_accessible || p.min_age === 0)).toBe(true);
  });
});
