/**
 * webllmWorker.js — Silent Background In-Browser WebGPU LLM Worker ($0 Cost)
 *
 * Uses @mlc-ai/web-llm with Qwen2.5-0.5B-Instruct-q4f16_1-MLC (~350MB, cached in IndexedDB).
 * Strictly operates as a Grounded Verbalizer ONLY:
 * - Never selects sites, never overrides safety/SOS/geo-fence rules
 * - Only synthesizes a warm 1-2 sentence consumer intro from already-verified proposal facts
 */

import { CreateMLCEngine } from '@mlc-ai/web-llm';

const MODEL_ID = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
let engine = null;

self.addEventListener('message', async (event) => {
  const { type, id, payload } = event.data || {};

  if (type === 'INIT') {
    try {
      self.postMessage({ type: 'STATUS', status: 'loading' });
      engine = await CreateMLCEngine(MODEL_ID, {
        initProgressCallback: () => {},
      });
      self.postMessage({ type: 'STATUS', status: 'ready' });
    } catch (err) {
      self.postMessage({
        type: 'STATUS',
        status: 'unavailable',
        error: err?.message || 'WebGPU / WebLLM initialization failed',
      });
    }
    return;
  }

  if (type === 'VERBALIZE' && engine) {
    try {
      const { systemPrompt, userPrompt } = payload || {};
      const reply = await engine.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.25,
        max_tokens: 130,
      });

      const content = reply?.choices?.[0]?.message?.content?.trim() || null;
      self.postMessage({ type: 'VERBALIZE_RESULT', id, payload: content });
    } catch (err) {
      self.postMessage({
        type: 'VERBALIZE_RESULT',
        id,
        payload: null,
        error: err?.message || 'WebLLM generation failed',
      });
    }
  }
});
