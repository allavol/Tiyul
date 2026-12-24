/**
 * FamilyMemoryService.js — F17 (#32): Local Family Memory (localStorage, $0, zero login)
 *
 * Locked-in user decisions:
 * 1. Visited marking is strictly EXPLICIT only (button click / explicit chat statement).
 *    NEVER auto-mark a site as visited from viewing a card or clicking Waze.
 * 2. Visited sites are DEMOTED below unvisited peers and tagged "כבר הייתם כאן ✓" — NEVER hidden.
 * 3. Reset supports both single-site removal (removeVisited / unmarkVisited) and full reset (resetMemory).
 * 4. Stores kidsAges (+ updatedYear with stale-year reminder), hasMatmonPass, and originCity
 *    strictly in localStorage ($0, zero backend, zero login).
 */

export const MEMORY_STORAGE_KEY = 'tiyuli_family_memory_v1';

// Safe in-memory fallback when localStorage is unavailable (e.g. Node/Vitest or blocked storage)
const fallbackStore = new Map();

function getDefaultStorage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null) {
      return localStorage;
    }
  } catch {
    // Accessing localStorage can throw SecurityError in restricted environments
  }
  return {
    getItem: (key) => (fallbackStore.has(key) ? fallbackStore.get(key) : null),
    setItem: (key, value) => {
      fallbackStore.set(key, String(value));
    },
    removeItem: (key) => {
      fallbackStore.delete(key);
    },
  };
}

function resolveStorage(storage) {
  return storage || getDefaultStorage();
}

function notifyMemoryChange(memory) {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('tiyuli:family-memory-changed', { detail: memory }));
    }
  } catch {
    // Ignore event dispatch failures in non-browser contexts
  }
}

export function getDefaultMemory() {
  return {
    visitedIds: [],
    kidsAges: [],
    kidsAgesUpdatedYear: null,
    hasMatmonPass: false,
    originCity: null,
    updatedAt: null,
  };
}

function normalizeId(siteId) {
  if (siteId === null || siteId === undefined || siteId === '') return null;
  if (typeof siteId === 'number') {
    return Number.isFinite(siteId) ? siteId : null;
  }
  if (typeof siteId === 'string') {
    const trimmed = siteId.trim();
    if (!trimmed) return null;
    const asNum = Number(trimmed);
    return Number.isFinite(asNum) && String(asNum) === trimmed ? asNum : trimmed;
  }
  return null;
}

function normalizeVisitedIds(rawIds) {
  if (!Array.isArray(rawIds)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of rawIds) {
    const id = normalizeId(raw);
    if (id === null) continue;
    const key = String(id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(id);
  }
  return out;
}

function normalizeKidsAges(ages) {
  if (!Array.isArray(ages)) return [];
  const out = [];
  for (const raw of ages) {
    if (raw === null || raw === undefined || raw === '') continue;
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    const rounded = Math.round(n);
    if (rounded < 0 || rounded > 18) continue;
    out.push(rounded);
  }
  return out.sort((a, b) => a - b);
}

function normalizeMemory(raw) {
  const defaults = getDefaultMemory();
  if (!raw || typeof raw !== 'object') return defaults;

  const kidsAges = normalizeKidsAges(raw.kidsAges);
  const rawYear = raw.kidsAgesUpdatedYear;
  const kidsAgesUpdatedYear =
    rawYear !== null && rawYear !== undefined && Number.isFinite(Number(rawYear))
      ? Math.round(Number(rawYear))
      : null;

  const originCity =
    typeof raw.originCity === 'string' && raw.originCity.trim().length > 0
      ? raw.originCity.trim()
      : null;

  return {
    visitedIds: normalizeVisitedIds(raw.visitedIds),
    kidsAges,
    kidsAgesUpdatedYear: kidsAges.length > 0 ? kidsAgesUpdatedYear : null,
    hasMatmonPass: Boolean(raw.hasMatmonPass),
    originCity,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

/**
 * Load the full family memory object from localStorage (or safe in-memory fallback).
 */
export function getMemory(storage = null) {
  const store = resolveStorage(storage);
  try {
    const raw = store.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return getDefaultMemory();
    const parsed = JSON.parse(raw);
    return normalizeMemory(parsed);
  } catch {
    return getDefaultMemory();
  }
}

/**
 * Persist the normalized family memory object to localStorage (or safe in-memory fallback).
 */
export function saveMemory(memory, storage = null) {
  const store = resolveStorage(storage);
  const normalized = normalizeMemory({
    ...getDefaultMemory(),
    ...(memory || {}),
    updatedAt: new Date().toISOString(),
  });
  try {
    store.setItem(MEMORY_STORAGE_KEY, JSON.stringify(normalized));
    if (!storage) notifyMemoryChange(normalized);
    return normalized;
  } catch {
    // Fallback to in-memory store if quota exceeded or localStorage blocked
    fallbackStore.set(MEMORY_STORAGE_KEY, JSON.stringify(normalized));
    if (!storage) notifyMemoryChange(normalized);
    return normalized;
  }
}

/**
 * Return the list of explicitly visited site IDs.
 */
export function getVisitedIds(storage = null) {
  return getMemory(storage).visitedIds;
}

/**
 * Check whether a site ID has been explicitly marked as visited.
 */
export function isVisited(siteId, storage = null) {
  const id = normalizeId(siteId);
  if (id === null) return false;
  const key = String(id);
  return getVisitedIds(storage).some((v) => String(v) === key);
}

/**
 * Explicitly mark a site ID as visited. Never throws on invalid input or duplicates.
 */
export function markVisited(siteId, storage = null) {
  const id = normalizeId(siteId);
  const current = getMemory(storage);
  if (id === null) return current;
  const key = String(id);
  if (current.visitedIds.some((v) => String(v) === key)) {
    return current;
  }
  return saveMemory(
    { ...current, visitedIds: [...current.visitedIds, id] },
    storage
  );
}

/**
 * Remove a single site ID from the visited list.
 */
export function unmarkVisited(siteId, storage = null) {
  const id = normalizeId(siteId);
  const current = getMemory(storage);
  if (id === null) return current;
  const key = String(id);
  const nextIds = current.visitedIds.filter((v) => String(v) !== key);
  if (nextIds.length === current.visitedIds.length) {
    return current;
  }
  return saveMemory({ ...current, visitedIds: nextIds }, storage);
}

/**
 * Alias for unmarkVisited to match removal semantics.
 */
export function removeVisited(siteId, storage = null) {
  return unmarkVisited(siteId, storage);
}

/**
 * Toggle explicit visited state for a site ID.
 */
export function toggleVisited(siteId, storage = null) {
  const id = normalizeId(siteId);
  if (id === null) return getMemory(storage);
  return isVisited(id, storage)
    ? unmarkVisited(id, storage)
    : markVisited(id, storage);
}

/**
 * Set INPA Matmon pass ownership status.
 */
export function setMatmonPass(hasPass, storage = null) {
  const current = getMemory(storage);
  return saveMemory({ ...current, hasMatmonPass: Boolean(hasPass) }, storage);
}

/**
 * Save family kids ages (0-18) along with the year they were updated.
 */
export function setKidsAges(ages, year = new Date().getFullYear(), storage = null) {
  const current = getMemory(storage);
  const normalizedAges = normalizeKidsAges(ages);
  const validYear =
    year !== null && year !== undefined && Number.isFinite(Number(year))
      ? Math.round(Number(year))
      : new Date().getFullYear();
  return saveMemory(
    {
      ...current,
      kidsAges: normalizedAges,
      kidsAgesUpdatedYear: normalizedAges.length > 0 ? validYear : null,
    },
    storage
  );
}

/**
 * Detect whether stored kids ages are from a previous calendar year (stale).
 * Returns false if no kids ages are stored.
 */
export function isKidsAgesStale(currentYear = new Date().getFullYear(), storage = null) {
  const memory = getMemory(storage);
  if (!memory.kidsAges || memory.kidsAges.length === 0) return false;
  if (!memory.kidsAgesUpdatedYear) return true;
  return Number(memory.kidsAgesUpdatedYear) < Number(currentYear);
}

/**
 * Save preferred origin city in local family memory.
 */
export function setMemoryOriginCity(city, storage = null) {
  const current = getMemory(storage);
  const trimmed = typeof city === 'string' && city.trim().length > 0 ? city.trim() : null;
  return saveMemory({ ...current, originCity: trimmed }, storage);
}

/**
 * One-click full reset of all local family memory.
 */
export function resetMemory(storage = null) {
  const store = resolveStorage(storage);
  const empty = getDefaultMemory();
  try {
    store.removeItem(MEMORY_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
  if (!storage) {
    fallbackStore.delete(MEMORY_STORAGE_KEY);
    notifyMemoryChange(empty);
  }
  return empty;
}

/**
 * Stable partition helper: demotes visited sites BELOW unvisited peers without ever hiding them.
 * Preserves relative ranking order inside both unvisited and visited groups.
 */
export function applyVisitedDemotion(proposals, visitedIds = []) {
  if (!Array.isArray(proposals)) return [];
  if (!Array.isArray(visitedIds) || visitedIds.length === 0) {
    return [...proposals];
  }
  const visitedSet = new Set(visitedIds.map((id) => String(id)));
  const unvisited = [];
  const visited = [];
  for (const item of proposals) {
    const key = item && item.id !== undefined && item.id !== null ? String(item.id) : null;
    if (key !== null && visitedSet.has(key)) {
      visited.push(item);
    } else {
      unvisited.push(item);
    }
  }
  return [...unvisited, ...visited];
}

/**
 * Returns true if a site's verified entry_fee indicates INPA Matmon pass coverage.
 */
export function isMatmonSite(site) {
  return Boolean(site && typeof site.entry_fee === 'string' && site.entry_fee.includes('מטמון'));
}
