/**
 * AgentSemanticService.js - Hybrid Browser Semantic Embeddings Bridge ($0 Cost)
 *
 * Manages the Transformers.js Web Worker lifecycle:
 * - Immediate background download & caching on chat open
 * - Instant 0ms non-blocking fallback to deterministic rules while loading or offline
 * - Semantic concept classification + candidate asset re-ranking when ready
 */

import { TAXONOMY_CONCEPTS } from './AgentTaxonomy.js';
import assetsData from '../../../assets_db.json' with { type: 'json' };

class AgentSemanticServiceClass {
  constructor() {
    this.worker = null;
    this.status = 'idle'; // 'idle' | 'loading' | 'ready' | 'unavailable'
    this.listeners = new Set();
    this.pending = new Map();
    this.reqCounter = 0;
  }

  /**
   * Subscribe to semantic engine status changes ('idle' | 'loading' | 'ready' | 'unavailable')
   */
  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  _setStatus(newStatus) {
    this.status = newStatus;
    for (const listener of this.listeners) {
      try {
        listener(newStatus);
      } catch {
        // Ignore listener errors
      }
    }
  }

  /**
   * Initialize the Web Worker immediately in browser environments.
   * Safe no-op in Node.js / Vitest / SSR.
   */
  init() {
    if (this.worker || typeof window === 'undefined' || typeof Worker === 'undefined') {
      if (typeof window === 'undefined') {
        this._setStatus('unavailable');
      }
      return;
    }

    // Memory guard: skip ONNX/WASM model download on low-memory devices (<4GB)
    // Deterministic rules handle 100% of queries in <20ms with 0 MB extra RAM.
    const devMem = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined;
    if (typeof devMem === 'number' && devMem < 4) {
      this._setStatus('unavailable');
      return;
    }

    try {
      this._setStatus('loading');
      this.worker = new Worker(new URL('../../workers/semanticWorker.js', import.meta.url), {
        type: 'module',
      });

      this.worker.addEventListener('message', (event) => {
        const { type, id, status, payload } = event.data || {};
        if (type === 'STATUS' && status) {
          this._setStatus(status);
          return;
        }
        if (type === 'ANALYZE_RESULT' && id && this.pending.has(id)) {
          const { resolve, timer } = this.pending.get(id);
          clearTimeout(timer);
          this.pending.delete(id);
          resolve(payload || null);
        }
      });

      this.worker.addEventListener('error', () => {
        this._setStatus('unavailable');
      });

      const concepts = Object.values(TAXONOMY_CONCEPTS).map((c) => ({
        key: c.key,
        featureKey: c.featureKey,
        label: c.label,
        anchorText: `${c.label}. ${c.queryKeywords.join(', ')}. ${c.siteTags.join(', ')}`,
      }));

      const assets = assetsData.map((a) => ({
        id: a.id,
        descriptor: `${a.name} (${a.region}): ${(a.type || []).join(', ')} ${(a.type_en || []).join(', ')}`,
      }));

      this.worker.postMessage({
        type: 'INIT',
        payload: { concepts, assets },
      });
    } catch {
      this._setStatus('unavailable');
    }
  }

  /**
   * Analyze a query semantically against concepts and candidate site IDs.
   * Returns null immediately if the model is not yet ready (non-blocking fallback).
   * @param {string} query
   * @param {Array<number>} candidateIds
   * @param {number} timeoutMs
   * @returns {Promise<{topConcept: Object|null, conceptScores: Array, assetScores: Object}|null>}
   */
  analyzeQuery(query, candidateIds = [], timeoutMs = 450) {
    if (this.status !== 'ready' || !this.worker || !query || !query.trim()) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      const id = `sem_${++this.reqCounter}`;
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          resolve(null);
        }
      }, timeoutMs);

      this.pending.set(id, { resolve, timer });
      this.worker.postMessage({
        type: 'ANALYZE',
        id,
        payload: { query, candidateIds },
      });
    });
  }
}

export const AgentSemanticService = new AgentSemanticServiceClass();

