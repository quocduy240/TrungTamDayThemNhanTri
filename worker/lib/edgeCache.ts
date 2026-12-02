// Phase 1: Cloudflare Edge Cache API + KV Tag-Epoch Instant Invalidation
import { SECURITY_HEADERS } from './security.ts';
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
  | 'exams';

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
];

const TAG_KEY_PREFIX = 'nhantri:cache_tag_ver:';
const isolateTagVersions = new Map<string, string>();

async function getTagEpoch(env: WorkerEnv, tag: EdgeCacheTag): Promise<string> {
  if (env.NHANTRI_KV) {
    try {
      const stored = await env.NHANTRI_KV.get(`${TAG_KEY_PREFIX}${tag}`);
      if (stored) {
        isolateTagVersions.set(tag, stored);
        return stored;
      }
    } catch {
      // Non-blocking fallback
    }
  }
  return isolateTagVersions.get(tag) || 'v1';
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
  const nextEpoch = String(Date.now());
  for (const tag of tags) {
    isolateTagVersions.set(tag, nextEpoch);
  }
  if (env.NHANTRI_KV) {
    const work = Promise.all(
      tags.map((tag) =>
        env.NHANTRI_KV!.put(`${TAG_KEY_PREFIX}${tag}`, nextEpoch, { expirationTtl: 60 * 60 * 24 * 30 }),
      ),
    ).catch(() => null);
    if (ctx?.waitUntil) ctx.waitUntil(work);
    else await work;
  }
  return { purgedTags: tags, epoch: nextEpoch };
}

function getDefaultEdgeCache(): Cache | null {
  try {
    const g = globalThis as unknown as { caches?: { default?: Cache } };
    return g.caches?.default ?? null;
  } catch {
    return null;
  }
}

export async function getEdgeCachedJson(
  request: Request,
  env: WorkerEnv,
  tags: EdgeCacheTag[],
): Promise<Response | null> {
  const edgeCache = getDefaultEdgeCache();
  if (!edgeCache) return null;
  try {
    const version = await buildTaggedCacheVersion(env, tags);
    const cacheUrl = new URL(request.url);
    cacheUrl.searchParams.set('__tagv', version);
    const hit = await edgeCache.match(new Request(cacheUrl.toString(), { method: 'GET' }));
    if (!hit) return null;
    const headers = new Headers(hit.headers);
    headers.set('X-Edge-Cache', 'HIT');
    headers.set('X-Edge-Cache-Tags', tags.join(','));
    return new Response(hit.body, { status: hit.status, headers });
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
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': `public, max-age=${Math.min(30, ttlSeconds)}, s-maxage=${ttlSeconds}, stale-while-revalidate=${ttlSeconds * 2}`,
    'Cache-Tag': tags.join(','),
    'X-Edge-Cache': 'MISS',
    'X-Edge-Cache-Tags': tags.join(','),
    ...SECURITY_HEADERS,
  };
  const response = new Response(jsonText, { status: 200, headers });

  const edgeCache = getDefaultEdgeCache();
  if (edgeCache) {
    const cacheTask = (async () => {
      try {
        const version = await buildTaggedCacheVersion(env, tags);
        const cacheUrl = new URL(request.url);
        cacheUrl.searchParams.set('__tagv', version);
        await edgeCache.put(
          new Request(cacheUrl.toString(), { method: 'GET' }),
          response.clone(),
        );
      } catch {
        // Non-blocking cache write
      }
    })();
    if (ctx?.waitUntil) ctx.waitUntil(cacheTask);
    else await cacheTask;
  }

  return response;
}
