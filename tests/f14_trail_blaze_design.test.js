import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('F14 (#26): Trail Blaze & Limestone Palette (Light/Dark) + UX 1 Single-Row Header & Chanel Rule', () => {
  const indexCss = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const tailwindCfg = fs.readFileSync(path.resolve(process.cwd(), 'tailwind.config.js'), 'utf8');
  const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LuxeTopBar.jsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.jsx'), 'utf8');
  const chatSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AgentChatBot.jsx'), 'utf8');

  it('defines Trail Blaze & Limestone Light and Dark CSS tokens and removes legacy Surfline teal defaults', () => {
    // Light mode tokens
    expect(indexCss).toContain('#F7F8F5');
    expect(indexCss).toContain('#1B4D3E');
    expect(indexCss).toContain('#1D5B9B');
    expect(indexCss).toContain('#131A16');
    // Dark mode tokens
    expect(indexCss).toContain('#111715');
    expect(indexCss).toContain('#18211E');
    expect(indexCss).toContain('#4CAF82');
    expect(indexCss).toContain('#5EA3E8');
    // Authentic Israeli trail-blaze mark + accessibility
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

  it('integrates Safety Center, Theme Toggle, and Language Switcher into UX 1 Single-Row Header', () => {
    expect(topBarSrc).toContain('data-testid="ux1-command-header"');
    expect(topBarSrc).toContain('trail-blaze-mark');
    expect(topBarSrc).toContain('data-testid="header-safety-btn"');
    expect(topBarSrc).toContain('data-testid="header-theme-toggle"');
    expect(topBarSrc).toContain('data-testid="lang-toggle-btn"');
  });

  it('enforces Chanel Rule: removes "מוח" jargon, removes idle animate-ping, and removes middot chrome in chat proposals', () => {
    expect(appSrc).not.toContain('<span>מוח</span>');
    expect(appSrc).not.toContain('animate-ping');
    expect(chatSrc).not.toContain('<span>·</span>');
  });
});
