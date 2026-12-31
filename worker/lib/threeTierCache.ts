// 3-Tier Cache Coordinator (L1 Isolate Memory -> L2 Cloudflare Edge/KV -> L3 Browser ETag/SWR)
// + Single-Flight Coalescing & D1 Read/Write Throttling (Zero-LLM, Deterministic)
import type { DatabaseState } from '../../src/types.ts';
import { SECURITY_HEADERS } from './security.ts';
import type { WorkerEnv, WorkerExecutionContext } from './types.ts';

export type CacheTierHit = 'L1-MEMORY' | 'L2-EDGE' | 'L2-KV' | 'MISS';

interface L1ResponseEntry {
  body: string;
  contentType: string;
  etag: string;
  status: number;
  tagsKey: string;
  tagVersion: string;
  expiresAt: number;
  extraHeaders?: Record<string, string>;
}

const MAX_L1_ENTRIES = 160;
const l1Responses = new Map<string, L1ResponseEntry>();
const inFlightTasks = new Map<string, Promise<unknown>>();

// D1 Read/Write Guard state (isolate-scoped)
let l1StateSnapshot: {
  state: DatabaseState;
  loadedAt: number;
  version: number;
} | null = null;
let l1BootstrapSnapshot: {
  version: number;
  payload: string;
  expiresAt: number;
} | null = null;
let inFlightStateLoad: Promise<DatabaseState> | null = null;
let lastRelationalSyncAt = 0;
let lastRelationalSignature = '';

/**
 * Fast deterministic weak ETag using FNV-1a 32-bit hash + byte length.
 */
export function buildWeakEtag(payload: string, versionPrefix = 'v2'): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `W/"${versionPrefix}-${payload.length.toString(36)}-${hex}"`;
}

export function isEtagMatched(request: Request, etag: string): boolean {
  const inm = request.headers.get('If-None-Match');
  if (!inm) return false;
  if (inm.trim() === '*') return true;
  const normalizedTarget = etag.replace(/^W\//, '').trim();
  return inm
    .split(',')
    .map((part) => part.trim().replace(/^W\//, ''))
    .some((part) => part === normalizedTarget);
}

/**
 * Single-flight coalescing: prevents thundering herd D1/KV reads when multiple concurrent
 * requests hit the same cache key simultaneously during a cold start or post-invalidation.
 */
export async function coalesceInFlight<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const existing = inFlightTasks.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const task = loader().finally(() => {
    if (inFlightTasks.get(key) === task) {
      inFlightTasks.delete(key);
    }
  });
  inFlightTasks.set(key, task);
  return task;
}

function pruneL1IfNeeded(): void {
  if (l1Responses.size < MAX_L1_ENTRIES) return;
  const now = Date.now();
  for (const [k, v] of l1Responses.entries()) {
    if (v.expiresAt <= now) {
      l1Responses.delete(k);
    }
  }
  while (l1Responses.size >= MAX_L1_ENTRIES) {
    const oldestKey = l1Responses.keys().next().value;
    if (!oldestKey) break;
    l1Responses.delete(oldestKey);
  }
}

export function clearL1ResponsesByTags(tags?: string[]): void {
  if (!tags || tags.length === 0) {
    l1Responses.clear();
    l1BootstrapSnapshot = null;
    return;
  }
  const tagSet = new Set(tags);
  if (tagSet.has('bootstrap') || tagSet.has('public') || tagSet.has('courses')) {
    l1BootstrapSnapshot = null;
  }
  for (const [key, entry] of l1Responses.entries()) {
    const entryTags = entry.tagsKey.split(',');
    if (entryTags.some((t) => tagSet.has(t))) {
      l1Responses.delete(key);
    }
  }
}

export function getL1BootstrapSnapshot(): { version: number; payload: string } | null {
  if (!l1BootstrapSnapshot) return null;
  if (l1BootstrapSnapshot.expiresAt <= Date.now()) {
    l1BootstrapSnapshot = null;
    return null;
  }
  return { version: l1BootstrapSnapshot.version, payload: l1BootstrapSnapshot.payload };
}

export function setL1BootstrapSnapshot(version: number, payload: string, ttlMs = 20_000): void {
  l1BootstrapSnapshot = {
    version,
    payload,
    expiresAt: Date.now() + ttlMs,
  };
}

export function clearL1BootstrapSnapshot(): void {
  l1BootstrapSnapshot = null;
}

export function getL1ResponseStats(): { entries: number; stateCached: boolean; stateAgeMs: number | null } {
  return {
    entries: l1Responses.size,
    stateCached: Boolean(l1StateSnapshot),
    stateAgeMs: l1StateSnapshot ? Math.max(0, Date.now() - l1StateSnapshot.loadedAt) : null,
  };
}

export function buildCacheControlHeader(
  browserMaxAgeSec: number,
  edgeMaxAgeSec: number,
  swrSec?: number,
): string {
  const bAge = Math.max(0, Math.round(browserMaxAgeSec));
  const eAge = Math.max(bAge, Math.round(edgeMaxAgeSec));
  const swr = Math.max(eAge, Math.round(swrSec ?? eAge * 2));
  return `public, max-age=${bAge}, s-maxage=${eAge}, stale-while-revalidate=${swr}`;
}

export function getDefaultEdgeCache(): Cache | null {
  try {
    const g = globalThis as unknown as { caches?: { default?: Cache } };
    return g.caches?.default ?? null;
  } catch {
    return null;
  }
}

export interface ThreeTierCacheOptions {
  cacheKey: string;
  tags: string[];
  tagVersion: string;
  browserMaxAgeSec: number;
  edgeMaxAgeSec: number;
  l1TtlMs?: number;
  kvKey?: string;
  kvTtlSec?: number;
  contentType: string;
  extraHeaders?: Record<string, string>;
}

/**
 * Tier 1 (L1 Isolate Memory) -> Tier 2 (Cloudflare Edge Cache API + optional KV) lookup,
 * with automatic L3 ETag 304 Not Modified response handling.
 */
export async function matchThreeTierCache(
  request: Request,
  env: WorkerEnv,
  opts: ThreeTierCacheOptions,
): Promise<Response | null> {
  const isHead = request.method.toUpperCase() === 'HEAD';
  const tagsJoined = opts.tags.join(',');
  const compositeKey = `${opts.cacheKey}::${opts.tagVersion}`;
  const cacheControl = buildCacheControlHeader(opts.browserMaxAgeSec, opts.edgeMaxAgeSec);

  // Tier 1: Isolate Memory Cache (0ms, 0 D1, 0 KV)
  const l1 = l1Responses.get(compositeKey);
  if (l1 && l1.expiresAt > Date.now() && l1.tagVersion === opts.tagVersion) {
    if (isEtagMatched(request, l1.etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: l1.etag,
          'Cache-Control': cacheControl,
          'Cache-Tag': tagsJoined,
          'X-Edge-Cache': 'HIT',
          'X-Cache-Tier': 'L1-MEMORY',
          Vary: 'Accept-Encoding',
          ...SECURITY_HEADERS,
        },
      });
    }
    return new Response(isHead ? null : l1.body, {
      status: l1.status,
      headers: {
        'Content-Type': l1.contentType,
        'Cache-Control': cacheControl,
        ETag: l1.etag,
        'Cache-Tag': tagsJoined,
        'X-Edge-Cache': 'HIT',
        'X-Cache-Tier': 'L1-MEMORY',
        Vary: 'Accept-Encoding',
        ...(l1.extraHeaders || {}),
        ...SECURITY_HEADERS,
      },
    });
  }

  // Tier 2A: Cloudflare Edge Cache API (`caches.default`)
  const edgeCache = getDefaultEdgeCache();
  if (edgeCache) {
    try {
      const edgeUrl = new URL(request.url);
      edgeUrl.searchParams.set('__v2tag', opts.tagVersion);
      const hit = await edgeCache.match(new Request(edgeUrl.toString(), { method: 'GET' }));
      if (hit) {
        const body = await hit.text();
        const etag = hit.headers.get('ETag') || buildWeakEtag(body);
        const l1Ttl = opts.l1TtlMs ?? Math.min(30_000, opts.edgeMaxAgeSec * 1000);
        pruneL1IfNeeded();
        l1Responses.set(compositeKey, {
          body,
          contentType: hit.headers.get('Content-Type') || opts.contentType,
          etag,
          status: hit.status,
          tagsKey: tagsJoined,
          tagVersion: opts.tagVersion,
          expiresAt: Date.now() + l1Ttl,
          extraHeaders: opts.extraHeaders,
        });
        if (isEtagMatched(request, etag)) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: etag,
              'Cache-Control': cacheControl,
              'Cache-Tag': tagsJoined,
              'X-Edge-Cache': 'HIT',
              'X-Cache-Tier': 'L2-EDGE',
              Vary: 'Accept-Encoding',
              ...SECURITY_HEADERS,
            },
          });
        }
        const headers = new Headers(hit.headers);
        headers.set('ETag', etag);
        headers.set('Cache-Control', cacheControl);
        headers.set('X-Edge-Cache', 'HIT');
        headers.set('X-Cache-Tier', 'L2-EDGE');
        headers.set('Vary', 'Accept-Encoding');
        return new Response(isHead ? null : body, { status: hit.status, headers });
      }
    } catch {
      // Non-blocking fallback
    }
  }

  // Tier 2B: Optional KV Cache (global cross-POP warm cache)
  const kv = env.KV_CACHE || env.NHANTRI_KV;
  if (kv && opts.kvKey) {
    try {
      const raw = await kv.get(`${opts.kvKey}:${opts.tagVersion}`);
      if (raw !== null) {
        const etag = buildWeakEtag(raw);
        const l1Ttl = opts.l1TtlMs ?? Math.min(30_000, opts.edgeMaxAgeSec * 1000);
        pruneL1IfNeeded();
        l1Responses.set(compositeKey, {
          body: raw,
          contentType: opts.contentType,
          etag,
          status: 200,
          tagsKey: tagsJoined,
          tagVersion: opts.tagVersion,
          expiresAt: Date.now() + l1Ttl,
          extraHeaders: opts.extraHeaders,
        });
        if (isEtagMatched(request, etag)) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: etag,
              'Cache-Control': cacheControl,
              'Cache-Tag': tagsJoined,
              'X-Edge-Cache': 'HIT',
              'X-Cache-Tier': 'L2-KV',
              Vary: 'Accept-Encoding',
              ...SECURITY_HEADERS,
            },
          });
        }
        return new Response(isHead ? null : raw, {
          status: 200,
          headers: {
            'Content-Type': opts.contentType,
            'Cache-Control': cacheControl,
            ETag: etag,
            'Cache-Tag': tagsJoined,
            'X-Edge-Cache': 'HIT',
            'X-Cache-Tier': 'L2-KV',
            Vary: 'Accept-Encoding',
            ...(opts.extraHeaders || {}),
            ...SECURITY_HEADERS,
          },
        });
      }
    } catch {
      // Non-blocking KV fallback
    }
  }

  return null;
}

/**
 * Stores a freshly computed response into L1 Memory + L2 Edge Cache + optional L2 KV
 * and returns an L3-compliant HTTP Response with ETag + SWR headers.
 */
export async function storeThreeTierCache(
  request: Request,
  env: WorkerEnv,
  opts: ThreeTierCacheOptions,
  body: string,
  ctx?: WorkerExecutionContext,
): Promise<Response> {
  const isHead = request.method.toUpperCase() === 'HEAD';
  const tagsJoined = opts.tags.join(',');
  const compositeKey = `${opts.cacheKey}::${opts.tagVersion}`;
  const etag = buildWeakEtag(body);
  const cacheControl = buildCacheControlHeader(opts.browserMaxAgeSec, opts.edgeMaxAgeSec);
  const l1Ttl = opts.l1TtlMs ?? Math.min(30_000, opts.edgeMaxAgeSec * 1000);

  pruneL1IfNeeded();
  l1Responses.set(compositeKey, {
    body,
    contentType: opts.contentType,
    etag,
    status: 200,
    tagsKey: tagsJoined,
    tagVersion: opts.tagVersion,
    expiresAt: Date.now() + l1Ttl,
    extraHeaders: opts.extraHeaders,
  });

  const headers: Record<string, string> = {
    'Content-Type': opts.contentType,
    'Cache-Control': cacheControl,
    ETag: etag,
    'Cache-Tag': tagsJoined,
    'X-Edge-Cache': 'MISS',
    'X-Cache-Tier': 'MISS',
    Vary: 'Accept-Encoding',
    ...(opts.extraHeaders || {}),
    ...SECURITY_HEADERS,
  };

  const fullResponse = new Response(body, { status: 200, headers });

  const bgWrites: Promise<unknown>[] = [];
  const edgeCache = getDefaultEdgeCache();
  if (edgeCache) {
    bgWrites.push(
      (async () => {
        try {
          const edgeUrl = new URL(request.url);
          edgeUrl.searchParams.set('__v2tag', opts.tagVersion);
          await edgeCache.put(
            new Request(edgeUrl.toString(), { method: 'GET' }),
            fullResponse.clone(),
          );
        } catch {
          // Non-blocking Edge cache put
        }
      })(),
    );
  }

  const kv = env.KV_CACHE || env.NHANTRI_KV;
  if (kv && opts.kvKey) {
    const kvTtl = Math.max(60, Math.round(opts.kvTtlSec ?? opts.edgeMaxAgeSec));
    bgWrites.push(
      kv.put(`${opts.kvKey}:${opts.tagVersion}`, body, { expirationTtl: kvTtl }).catch(() => null),
    );
  }

  if (bgWrites.length > 0) {
    const work = Promise.all(bgWrites);
    if (ctx?.waitUntil) ctx.waitUntil(work);
    else await work;
  }

  if (isEtagMatched(request, etag)) {
    return new Response(null, { status: 304, headers });
  }
  if (isHead) {
    return new Response(null, { status: 200, headers });
  }
  return fullResponse;
}

// ---- D1 State L1 Read-Through & Write-Throttle Guards ----

export function getL1CachedState(maxAgeMs: number): DatabaseState | null {
  if (!l1StateSnapshot) return null;
  if (Date.now() - l1StateSnapshot.loadedAt > maxAgeMs) return null;
  return l1StateSnapshot.state;
}

export function setL1CachedState(state: DatabaseState): void {
  l1StateSnapshot = {
    state,
    loadedAt: Date.now(),
    version: typeof state.stateVersion === 'number' ? state.stateVersion : 1,
  };
}

export function invalidateL1StateCache(): void {
  l1StateSnapshot = null;
}

export async function coalesceStateLoad(loader: () => Promise<DatabaseState>): Promise<DatabaseState> {
  if (inFlightStateLoad) return inFlightStateLoad;
  const task = loader().finally(() => {
    if (inFlightStateLoad === task) {
      inFlightStateLoad = null;
    }
  });
  inFlightStateLoad = task;
  return task;
}

/**
 * Computes a lightweight structural signature of the 11 relational collections so
 * `syncRelationalD1Tables()` is skipped when only CMS banners/articles/settings changed,
 * and throttled to at most once every `minIntervalMs` (default 3 minutes) per isolate.
 */
export function computeRelationalCollectionsSignature(state: DatabaseState): string {
  const parts = [
    `t:${state.teachers?.length || 0}:${state.teachers?.[0]?.id || ''}`,
    `s:${state.students?.length || 0}:${state.students?.[0]?.id || ''}`,
    `tt:${state.timetable?.length || 0}:${state.timetable?.[0]?.id || ''}`,
    `sc:${state.scores?.length || 0}:${state.scores?.[0]?.id || ''}`,
    `at:${state.attendance?.length || 0}:${state.attendance?.[0]?.id || ''}`,
    `tu:${state.tuition?.length || 0}:${state.tuition?.[0]?.paidAmount || 0}`,
    `tk:${state.tickets?.length || 0}:${state.tickets?.[0]?.id || ''}`,
    `as:${state.classExamAssignments?.length || 0}:${state.classExamAssignments?.[0]?.id || ''}`,
    `ss:${state.schoolSchedules?.length || 0}:${state.schoolSchedules?.[0]?.id || ''}`,
    `ak:${state.timetableChangeAcks?.length || 0}:${state.timetableChangeAcks?.[0]?.id || ''}`,
    `cc:${state.centerClasses?.length || 0}:${state.centerClasses?.[0]?.id || ''}`,
  ];
  return parts.join('|');
}

export function shouldRunThrottledRelationalSync(
  state: DatabaseState,
  minIntervalMs = 180_000,
): { shouldRun: boolean; signature: string; reason: 'CHANGED_READY' | 'UNCHANGED' | 'COOLDOWN' } {
  const signature = computeRelationalCollectionsSignature(state);
  const now = Date.now();
  if (lastRelationalSignature && signature === lastRelationalSignature) {
    return { shouldRun: false, signature, reason: 'UNCHANGED' };
  }
  if (lastRelationalSyncAt > 0 && now - lastRelationalSyncAt < minIntervalMs) {
    return { shouldRun: false, signature, reason: 'COOLDOWN' };
  }
  return { shouldRun: true, signature, reason: 'CHANGED_READY' };
}

export function markRelationalSyncCompleted(signature: string): void {
  lastRelationalSyncAt = Date.now();
  lastRelationalSignature = signature;
}

export function resetThreeTierCacheForTests(): void {
  l1Responses.clear();
  inFlightTasks.clear();
  l1StateSnapshot = null;
  l1BootstrapSnapshot = null;
  inFlightStateLoad = null;
  lastRelationalSyncAt = 0;
  lastRelationalSignature = '';
}
