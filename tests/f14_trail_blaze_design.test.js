import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Option 2 (אבן וברוש): Limestone & Single Deep Cypress Palette (Light/Dark) + Breathable Pins & Chanel Rule', () => {
  const indexCss = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const tailwindCfg = fs.readFileSync(path.resolve(process.cwd(), 'tailwind.config.js'), 'utf8');
  const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LuxeTopBar.jsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.jsx'), 'utf8');
  const chatSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AgentChatBot.jsx'), 'utf8');
  const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMap.jsx'), 'utf8');

  it('defines Limestone & Single Deep Cypress Light and Dark CSS tokens and removes legacy Surfline teal defaults', () => {
    // Light mode tokens (Limestone & Single Deep Cypress)
    expect(indexCss).toContain('#F6F7F5');
    expect(indexCss).toContain('#1F5E4B');
    expect(indexCss).toContain('#181D1A');
    expect(indexCss).toContain('.light-map-tiles');
    // Dark mode tokens
    expect(indexCss).toContain('#111513');
    expect(indexCss).toContain('#171C19');
    expect(indexCss).toContain('#3FB58E');
    // Accessibility & reduced motion
    expect(indexCss).toContain('.trail-blaze-mark');
    expect(indexCss).toContain('prefers-reduced-motion');
    expect(indexCss).toContain(':focus-visible');
    // Legacy Surfline charcoal/neon-teal removed
    expect(indexCss).not.toContain('#2DD4BF');
    expect(indexCss).not.toContain('#1c1c21');
  });

  it('loads Heebo typography in index.html and tailwind.config.js', () => {
    expect(indexHtml).toContain('family=Heebo');
    expect(tailwindCfg).toContain("'Heebo'");
  });

  it('integrates Safety Center, Theme Toggle, Language Switcher, and crisp white-on-cypress Today badge in UX 1 Header', () => {
    expect(topBarSrc).toContain('data-testid="ux1-command-header"');
    expect(topBarSrc).toContain('trail-blaze-mark');
    expect(topBarSrc).toContain('data-testid="header-safety-btn"');
    expect(topBarSrc).toContain('data-testid="header-theme-toggle"');
    expect(topBarSrc).toContain('data-testid="lang-toggle-btn"');
    expect(topBarSrc).toContain('text-pure-white');
  });

  it('replaces noisy black 100✓ map pins and loud emerald chat pills with breathable Limestone & Cypress styling', () => {
    expect(mapSrc).not.toContain("<span>${isAlert ? 'ALERT' : '100'}</span>");
    expect(mapSrc).not.toContain('#222228');
    expect(chatSrc).not.toContain('bg-emerald-600');
    expect(chatSrc).not.toContain('<span>·</span>');
    expect(appSrc).not.toContain('<span>מוח</span>');
    expect(appSrc).not.toContain('animate-ping');
  });

  it('BUG-10 (#29) & BUG-11 (#30): auto-closes old map cards on new search, renders labeled recommended pins, and marks paid sites with bookmark badge', () => {
    expect(appSrc).toContain('nextIds.includes(prevId) ? prevId : null');
    expect(mapSrc).toContain('data-recommended-pin="true"');
    expect(chatSrc).toContain('data-testid="proposal-paid-badge"');
    expect(chatSrc).toContain('data-testid="proposal-paid-link"');

    const assetsDb = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'assets_db.json'), 'utf8'));
    for (const paidId of [101, 102, 103, 105, 858]) {
      const site = assetsDb.find((a) => a.id === paidId);
      expect(site).toBeDefined();
      expect(site.entry_fee).toContain('בתשלום');
    }
  });
});
