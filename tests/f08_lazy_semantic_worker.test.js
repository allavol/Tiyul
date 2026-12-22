import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AgentSemanticService } from '../src/services/agent/AgentSemanticService.js';

describe('F08: Lazy Semantic Web Worker (#13)', () => {
  it('stays non-blocking and returns null immediately before worker is ready', async () => {
    const start = Date.now();
    const result = await AgentSemanticService.analyzeQuery('טיול מים בצפון', [101, 102]);
    const elapsed = Date.now() - start;
    expect(result).toBeNull();
    expect(elapsed).toBeLessThan(50);
  });

  it('defers AgentSemanticService.init() in AgentChatBot until chat is opened (not eager mount)', () => {
    const chatPath = path.resolve(process.cwd(), 'src/components/AgentChatBot.jsx');
    const src = fs.readFileSync(chatPath, 'utf8');
    // Must not call AgentSemanticService.init() unconditionally in the empty-deps mount effect
    expect(src).not.toMatch(/useEffect\(\(\)\s*=>\s*\{\s*const unsub = AgentSemanticService\.subscribe\(setSemanticStatus\);\s*AgentSemanticService\.init\(\);/);
    // Must guard init on isOpen / isPanelMode
    expect(src).toContain('if (!isOpen && !isPanelMode) return;');
    expect(src).toContain('semanticInitTriggeredRef');
  });
});
