// 3-Tier Edge Cache API + KV Tag-Epoch Instant Invalidation (v2 with L1 Tag-Epoch Cache & ETag 304)
import {
  clearL1ResponsesByTags,
  matchThreeTierCache,
  storeThreeTierCache,
} from './threeTierCache.ts';
import type { WorkerEnv, WorkerExecutionContext } from './types.ts';

export type EdgeCacheTag =
  | 'public'
  | 'bootstrap'
  | 'timetable'
  | 'courses'
  | 'news'
  | 'community'
  | 'search'
  | 'scores'
  | 'exams'
  | 'seo';

export const ALL_EDGE_CACHE_TAGS: EdgeCacheTag[] = [
  'public',
  'bootstrap',
  'timetable',
  'courses',
  'news',
  'community',
  'search',
  'scores',
  'exams',
  'seo',
];

const TAG_KEY_PREFIX = 'nhantri:cache_tag_ver:v2:';
const TAG_EPOCH_L1_TTL_MS = 15_000;

interface CachedTagEpoch {
  value: string;
  fetchedAt: number;
}

const isolateTagVersions = new Map<string, CachedTagEpoch>();

function resolveKv(env: WorkerEnv) {
  return env.KV_CACHE || env.NHANTRI_KV || null;
}

async function getTagEpoch(env: WorkerEnv, tag: EdgeCacheTag): Promise<string> {
  const cached = isolateTagVersions.get(tag);
  if (cached && Date.now() - cached.fetchedAt < TAG_EPOCH_L1_TTL_MS) {
    return cached.value;
  }
  const kv = resolveKv(env);
  if (kv) {
    try {
      const stored = await kv.get(`${TAG_KEY_PREFIX}${tag}`);
      if (stored) {
        isolateTagVersions.set(tag, { value: stored, fetchedAt: Date.now() });
        return stored;
      }
    } catch {
      // Non-blocking fallback
    }
  }
  const fallback = cached?.value || 'v2';
  isolateTagVersions.set(tag, { value: fallback, fetchedAt: Date.now() });
  return fallback;
}

export async function getEdgeCacheTagEpochs(env: WorkerEnv): Promise<Record<EdgeCacheTag, string>> {
  const entries = await Promise.all(
    ALL_EDGE_CACHE_TAGS.map(async (tag) => [tag, await getTagEpoch(env, tag)] as const),
  );
  return Object.fromEntries(entries) as Record<EdgeCacheTag, string>;
}

export async function buildTaggedCacheVersion(env: WorkerEnv, tags: EdgeCacheTag[]): Promise<string> {
  const epochs = await Promise.all(tags.map((t) => getTagEpoch(env, t)));
  return epochs.join('-');
}

export async function purgeEdgeCacheTags(
  env: WorkerEnv,
  tags: EdgeCacheTag[],
  ctx?: WorkerExecutionContext,
): Promise<{ purgedTags: EdgeCacheTag[]; epoch: string }> {
  const nextEpoch = `v2_${Date.now().toString(36)}`;
  const now = Date.now();
  for (const tag of tags) {
    isolateTagVersions.set(tag, { value: nextEpoch, fetchedAt: now });
  }
  clearL1ResponsesByTags(tags);

  const kvTargets = [env.KV_CACHE, env.NHANTRI_KV].filter(Boolean);
  if (kvTargets.length > 0) {
    const work = Promise.all(
      kvTargets.flatMap((kv) =>
        tags.map((tag) =>
          kv!
            .put(`${TAG_KEY_PREFIX}${tag}`, nextEpoch, { expirationTtl: 60 * 60 * 24 * 30 })
            .catch(() => null),
        ),
      ),
    ).catch(() => null);
    if (ctx?.waitUntil) ctx.waitUntil(work);
    else await work;
  }
  return { purgedTags: tags, epoch: nextEpoch };
}

export async function getEdgeCachedJson(
  request: Request,
  env: WorkerEnv,
  tags: EdgeCacheTag[],
  options?: { browserMaxAgeSec?: number; edgeMaxAgeSec?: number; kvKey?: string },
): Promise<Response | null> {
  try {
    const tagVersion = await buildTaggedCacheVersion(env, tags);
    const cacheUrl = new URL(request.url);
    return await matchThreeTierCache(request, env, {
      cacheKey: `json:${cacheUrl.pathname}${cacheUrl.search}`,
      tags,
      tagVersion,
      browserMaxAgeSec: options?.browserMaxAgeSec ?? 30,
      edgeMaxAgeSec: options?.edgeMaxAgeSec ?? 300,
      kvKey: options?.kvKey,
      contentType: 'application/json; charset=utf-8',
    });
  } catch {
    return null;
  }
}

export async function putEdgeCachedJson(
  request: Request,
  env: WorkerEnv,
  tags: EdgeCacheTag[],
  jsonText: string,
  ttlSeconds: number,
  ctx?: WorkerExecutionContext,
  options?: { browserMaxAgeSec?: number; kvKey?: string },
): Promise<Response> {
  const tagVersion = await buildTaggedCacheVersion(env, tags);
  const cacheUrl = new URL(request.url);
  return storeThreeTierCache(
    request,
    env,
    {
      cacheKey: `json:${cacheUrl.pathname}${cacheUrl.search}`,
      tags,
      tagVersion,
      browserMaxAgeSec: options?.browserMaxAgeSec ?? Math.min(60, ttlSeconds),
      edgeMaxAgeSec: ttlSeconds,
      kvKey: options?.kvKey,
      kvTtlSec: Math.max(120, ttlSeconds),
      contentType: 'application/json; charset=utf-8',
    },
    jsonText,
    ctx,
  );
}

export async function getEdgeCachedTextOrHtml(
  request: Request,
  env: WorkerEnv,
  tags: EdgeCacheTag[],
  contentType: string,
  options: { browserMaxAgeSec: number; edgeMaxAgeSec: number; kvKey?: string; l1TtlMs?: number },
): Promise<Response | null> {
  try {
    const tagVersion = await buildTaggedCacheVersion(env, tags);
    const cacheUrl = new URL(request.url);
    return await matchThreeTierCache(request, env, {
      cacheKey: `doc:${cacheUrl.pathname}${cacheUrl.search}`,
      tags,
      tagVersion,
      browserMaxAgeSec: options.browserMaxAgeSec,
      edgeMaxAgeSec: options.edgeMaxAgeSec,
      l1TtlMs: options.l1TtlMs,
      kvKey: options.kvKey,
      contentType,
    });
  } catch {
    return null;
  }
}

export async function putEdgeCachedTextOrHtml(
  request: Request,
  env: WorkerEnv,
  tags: EdgeCacheTag[],
  body: string,
  contentType: string,
  options: {
    browserMaxAgeSec: number;
    edgeMaxAgeSec: number;
    kvKey?: string;
    kvTtlSec?: number;
    l1TtlMs?: number;
    extraHeaders?: Record<string, string>;
  },
  ctx?: WorkerExecutionContext,
): Promise<Response> {
  const tagVersion = await buildTaggedCacheVersion(env, tags);
  const cacheUrl = new URL(request.url);
  return storeThreeTierCache(
    request,
    env,
    {
      cacheKey: `doc:${cacheUrl.pathname}${cacheUrl.search}`,
      tags,
      tagVersion,
      browserMaxAgeSec: options.browserMaxAgeSec,
      edgeMaxAgeSec: options.edgeMaxAgeSec,
      l1TtlMs: options.l1TtlMs,
      kvKey: options.kvKey,
      kvTtlSec: options.kvTtlSec,
      contentType,
      extraHeaders: options.extraHeaders,
    },
    body,
    ctx,
  );
}
