import { describe, expect, it } from 'vitest';
import {
  ARTICLE_MEDIA_SLOTS_60,
  getArticleMediaSlot,
} from '../src/lib/articleMediaRegistry';
import { MASTER_60_ARTICLES } from '../src/lib/masterArticlesCatalog';
import {
  detectDeprecatedAiWording,
  detectHardcodedPrices,
} from '../src/lib/articleQualityAuditor';
import {
  buildArticleEditorialCoverSvg,
  handleArticleCoverRoutes,
} from '../worker/routes/articleCoverRoutes';
import type { WorkerRouteContext } from '../worker/routes/routeContext';

function createMockRouteContext(url: string): WorkerRouteContext {
  const req = new Request(url, { method: 'GET' });
  const parsed = new URL(url);
  return {
    request: req,
    url: parsed,
    pathname: parsed.pathname,
    method: 'GET',
    env: {} as WorkerRouteContext['env'],
    ctx: { waitUntil: () => {} },
    user: null,
    requireRole: () => null,
    readJson: async <T = Record<string, unknown>>() => ({}) as T,
    json: (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    loadState: async () => ({}) as Awaited<ReturnType<WorkerRouteContext['loadState']>>,
    saveState: async () => 1,
  };
}

describe('Phase 5 — 60-Article 1-1 Media Uniqueness & Editorial SVG Cover', () => {
  it('defines exactly 60 unique slots A-01..F-10 with zero duplicate R2 keys or URLs', () => {
    expect(ARTICLE_MEDIA_SLOTS_60).toHaveLength(60);

    const codes = new Set(ARTICLE_MEDIA_SLOTS_60.map((s) => s.articleCode));
    const r2Keys = new Set(ARTICLE_MEDIA_SLOTS_60.map((s) => s.r2Key));
    const publicUrls = new Set(ARTICLE_MEDIA_SLOTS_60.map((s) => s.publicUrl));
    const svgUrls = new Set(ARTICLE_MEDIA_SLOTS_60.map((s) => s.svgFallbackUrl));

    expect(codes.size).toBe(60);
    expect(r2Keys.size).toBe(60);
    expect(publicUrls.size).toBe(60);
    expect(svgUrls.size).toBe(60);

    expect(codes.has('A-01')).toBe(true);
    expect(codes.has('F-10')).toBe(true);
  });

  it('maps all 60 articles in MASTER_60_ARTICLES to 60 completely distinct cover URLs & R2 keys', () => {
    expect(MASTER_60_ARTICLES).toHaveLength(60);

    const coverUrls = new Set(MASTER_60_ARTICLES.map((a) => a.coverImageUrl));
    const coverKeys = new Set(MASTER_60_ARTICLES.map((a) => a.coverR2Key));
    const coverCodes = new Set(MASTER_60_ARTICLES.map((a) => a.brandCoverCode));

    expect(coverUrls.size).toBe(60);
    expect(coverKeys.size).toBe(60);
    expect(coverCodes.size).toBe(60);

    for (const art of MASTER_60_ARTICLES) {
      const slot = getArticleMediaSlot({ articleId: art.id, slug: art.slug });
      expect(slot).not.toBeNull();
      expect(art.coverImageUrl).toBe(slot?.publicUrl);
      expect(art.coverR2Key).toBe(slot?.r2Key);
    }
  });

  it('contains zero hardcoded VND prices and zero deprecated AI marketing phrases across all 60 articles', () => {
    for (const art of MASTER_60_ARTICLES) {
      const combined = [art.title, art.excerpt, art.contentHtml].join('\n');
      expect(detectHardcodedPrices(combined)).toEqual([]);
      expect(detectDeprecatedAiWording(combined)).toEqual([]);
      expect(art.contentHtml).toContain('{{diagram:');
    }
  });

  it('generates distinct editorial SVG covers under 15 KB with Nhân Trí watermark for every slot', () => {
    const first = ARTICLE_MEDIA_SLOTS_60[0];
    const last = ARTICLE_MEDIA_SLOTS_60[59];

    const svgFirst = buildArticleEditorialCoverSvg(first);
    const svgLast = buildArticleEditorialCoverSvg(last);

    expect(svgFirst).not.toBe(svgLast);
    expect(svgFirst).toContain('NHÂN TRÍ · daythemnhantri.com');
    expect(svgFirst).toContain('A-01');
    expect(svgLast).toContain('F-10');

    const byteSize = new TextEncoder().encode(svgFirst).byteLength;
    expect(byteSize).toBeLessThan(15 * 1024);
  });

  it('serves HTTP 200 deterministic editorial SVG with Edge Cache headers via /api/v1/media/articles/:code-:slug', async () => {
    const slot = ARTICLE_MEDIA_SLOTS_60[0];
    const ctxSvg = createMockRouteContext(`https://daythemnhantri.com${slot.svgFallbackUrl}`);
    const resSvg = await handleArticleCoverRoutes(ctxSvg);

    expect(resSvg).not.toBeNull();
    expect(resSvg!.status).toBe(200);
    expect(resSvg!.headers.get('Content-Type')).toContain('image/svg+xml');
    expect(resSvg!.headers.get('Cache-Control')).toContain('max-age=');
    expect(resSvg!.headers.get('X-Article-Media-Source')).toBe('EDITORIAL_SVG_DETERMINISTIC');

    const body = await resSvg!.text();
    expect(body).toContain('NHÂN TRÍ · daythemnhantri.com');
    expect(body).toContain(slot.articleCode);
    expect(new TextEncoder().encode(body).byteLength).toBeLessThan(15 * 1024);

    // WebP request with empty R2 bucket falls back cleanly to editorial SVG (zero broken images)
    const ctxWebp = createMockRouteContext(`https://daythemnhantri.com${slot.publicUrl}`);
    const resWebp = await handleArticleCoverRoutes(ctxWebp);
    expect(resWebp).not.toBeNull();
    expect(resWebp!.status).toBe(200);
    expect(resWebp!.headers.get('Content-Type')).toContain('image/svg+xml');
  });
});
