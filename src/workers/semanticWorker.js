/**
 * semanticWorker.js - Browser Web Worker for Zero-Cost Semantic Embeddings
 *
 * Lazy-loads @huggingface/transformers (Xenova/multilingual-e5-small, q8) from
 * jsDelivr CDN ($0 cost, CORS enabled) so minified model-registry class names
 * (e.g. Mistral3ForConditionalGeneration) are not bundled into GitHub Pages artifacts
 * and initial PWA precache drops by ~560 KB.
 */

const TRANSFORMERS_CDN_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MODEL_ID = 'Xenova/multilingual-e5-small';

let extractor = null;
let conceptEmbeddings = []; // [{ key, featureKey, label, vector }]
let assetEmbeddings = new Map(); // id -> Float32Array

/**
 * Compute cosine similarity between two normalized vectors
 */
function cosineSimilarity(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

async function embedText(text, prefix = 'query: ') {
  const output = await extractor(`${prefix}${text}`, { pooling: 'mean', normalize: true });
  return output.data;
}

self.addEventListener('message', async (event) => {
  const { type, id, payload } = event.data || {};

  if (type === 'INIT') {
    try {
      self.postMessage({ type: 'STATUS', status: 'loading' });
      const { pipeline, env } = await import(/* @vite-ignore */ TRANSFORMERS_CDN_URL);
      // Configure for browser Cache API, no local FS models
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      extractor = await pipeline('feature-extraction', MODEL_ID, { dtype: 'q8' });

      // Pre-compute concept anchor embeddings
      if (Array.isArray(payload?.concepts)) {
        conceptEmbeddings = [];
        for (const c of payload.concepts) {
          const vector = await embedText(c.anchorText, 'passage: ');
          conceptEmbeddings.push({
            key: c.key,
            featureKey: c.featureKey,
            label: c.label,
            vector,
          });
        }
      }

      // Pre-compute asset embeddings in background
      if (Array.isArray(payload?.assets)) {
        for (const asset of payload.assets) {
          const vector = await embedText(asset.descriptor, 'passage: ');
          assetEmbeddings.set(asset.id, vector);
        }
      }

      self.postMessage({ type: 'STATUS', status: 'ready' });
    } catch (err) {
      self.postMessage({ type: 'STATUS', status: 'unavailable', error: err?.message || 'Worker init failed' });
    }
    return;
  }

  if (type === 'ANALYZE' && extractor) {
    try {
      const queryVec = await embedText(payload?.query || '', 'query: ');

      // 1. Score concepts
      const conceptScores = conceptEmbeddings
        .map((c) => ({
          key: c.key,
          featureKey: c.featureKey,
          label: c.label,
          score: cosineSimilarity(queryVec, c.vector),
        }))
        .sort((a, b) => b.score - a.score);

      // 2. Score requested candidate assets
      const assetScores = {};
      if (Array.isArray(payload?.candidateIds)) {
        for (const assetId of payload.candidateIds) {
          const vec = assetEmbeddings.get(assetId);
          if (vec) {
            assetScores[assetId] = cosineSimilarity(queryVec, vec);
          }
        }
      }

      self.postMessage({
        type: 'ANALYZE_RESULT',
        id,
        payload: {
          topConcept: conceptScores[0] || null,
          conceptScores: conceptScores.slice(0, 3),
          assetScores,
        },
      });
    } catch (err) {
      self.postMessage({ type: 'ANALYZE_RESULT', id, payload: null, error: err?.message });
    }
  }
});

