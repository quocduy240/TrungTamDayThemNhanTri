import type { DatabaseState, EditorialArticle } from '../../src/types.ts';
import {
  escapeHtml,
  parseArticleWithEmbeds,
  renderEmbedToSemanticHtml,
  stripRawEmbedShortcodes,
  type ArticleEmbedRenderContext,
} from '../../src/lib/articleEmbedParser.ts';
import { sanitizeRichHtml } from '../../src/lib/contentStudioEngine.ts';
import {
  buildDynamicTokensPayload,
  resolveDynamicTokens,
} from '../../src/lib/dynamicTokensEngine.ts';
import { mergeWithMaster60Articles } from '../../src/lib/masterArticlesCatalog.ts';
import { getArticleMediaSlot } from '../../src/lib/articleMediaRegistry.ts';
import {
  getArticlePhotoSet,
  splitHtmlByH2Sections,
} from '../../src/lib/articlePhotoSets.ts';
import {
  buildCoursesGeoGraph,
  buildCoursesGeoHtml,
  buildExamGeoGraph,
  buildExamGeoLandingHtml,
  buildGeoRobotsTxt,
  buildKhoDeDirectoryGraph,
  buildKhoDeDirectoryHtml,
  buildLlmsFullTxt,
  buildLlmsTxt,
  findPublishedPracticeExamByIdFromD1,
  isPublicGeoQualityExam,
  listPublishedPracticeExamsFromD1,
} from './geoSeoBuilder.ts';
import { getEdgeCachedTextOrHtml, putEdgeCachedTextOrHtml } from './edgeCache.ts';
import { SECURITY_HEADERS } from './security.ts';
import type { WorkerEnv, WorkerExecutionContext } from './types.ts';

const SITE_ORIGIN = 'https://daythemnhantri.com';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/activities/classroom_review.jpg`;
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,140}$/i;

interface SeoArticleRecord {
  id: string;
  slug: string;
  title: string;
  summary: string;
  rawBody: string;
  coverImageUrl: string;
  publishedAt: string;
  pillar: number;
}

function escapeXml(raw: string): string {
  return String(raw || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function escapeHtmlAttr(raw: string): string {
  return String(raw || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function toAbsoluteMediaUrl(raw?: string | null): string {
  const val = String(raw || '').trim();
  if (!val) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(val)) return val;
  return `${SITE_ORIGIN}${val.startsWith('/') ? '' : '/'}${val}`;
}

function toIsoDate(raw?: string | null): string {
  const str = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString().slice(0, 10) : parsed.toISOString().slice(0, 10);
}

function stripTemplateTokens(text: string): string {
  return stripRawEmbedShortcodes(String(text || ''))
    .replace(/\{\{[^}]{1,64}\}\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function renderDiagramShortcodesToSsrHtml(html: string): string {
  return html.replace(/\{\{\s*diagram:([a-z0-9-]{2,80})\s*\}\}/gi, (_m, rawSlug: string) => {
    const cleanSlug = rawSlug.toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!cleanSlug) return '';
    return `<figure data-diagram="${escapeHtmlAttr(cleanSlug)}" style="margin:20px 0;padding:12px;border:1px solid #cbd5e1;border-radius:12px;background:#f8fafc"><img src="/api/v1/diagrams/${escapeHtmlAttr(
      cleanSlug,
    )}.svg" alt="Sơ đồ minh họa ${escapeHtmlAttr(
      cleanSlug,
    )} — Trung Tâm Nhân Trí Long Xuyên" loading="lazy" style="max-width:100%;height:auto;display:block;margin:0 auto" /><figcaption style="margin-top:8px;font-size:12px;color:#475569;text-align:center">Sơ đồ minh họa chuẩn Trung Tâm Nhân Trí Long Xuyên</figcaption></figure>`;
  });
}

function interleaveSsrEditorialFigures(bodyHtml: string, article: SeoArticleRecord): string {
  const photoSet = getArticlePhotoSet({ articleId: article.id, slug: article.slug });
  if (!photoSet) return bodyHtml;
  const sections = splitHtmlByH2Sections(bodyHtml);
  const maxHeading = sections.reduce((m, s) => (s.headingIndex > m ? s.headingIndex : m), 0);
  const byHeading = new Map<number, string>();
  const trailingFigures: string[] = [];

  photoSet.inlinePhotos.forEach((photo, idx) => {
    const src = escapeHtmlAttr(toAbsoluteMediaUrl(photo.url));
    const figureHtml = `<figure style="margin:24px 0"><img src="${src}" alt="${escapeHtmlAttr(
      photo.alt,
    )}" width="1200" height="675" loading="lazy" style="width:100%;height:auto;border-radius:12px;border:1px solid #e2e8f0" /><figcaption style="margin-top:8px;font-size:13px;color:#475569;font-style:italic"><strong>Hình ${
      idx + 1
    }</strong> · ${escapeHtml(photo.caption)} — ${escapeHtml(photo.sourceLabel)}</figcaption></figure>`;
    if (photo.afterHeadingIndex <= maxHeading) {
      byHeading.set(photo.afterHeadingIndex, figureHtml);
    } else {
      trailingFigures.push(figureHtml);
    }
  });

  const interleaved = sections
    .map((sec) => `${sec.html}${byHeading.get(sec.headingIndex) || ''}`)
    .join('\n');
  return trailingFigures.length > 0 ? `${interleaved}\n${trailingFigures.join('\n')}` : interleaved;
}

function buildArticleSsrHtml(
  article: SeoArticleRecord,
  embedCtx: ArticleEmbedRenderContext,
): string {
  const segments = parseArticleWithEmbeds(article.rawBody);
  const rawBodyHtml = segments
    .map((seg) => {
      if (seg.kind === 'EMBED') {
        return renderEmbedToSemanticHtml(seg, embedCtx);
      }
      const trimmed = seg.content.trim();
      if (!trimmed) return '';
      const expanded = /<[a-z][\s\S]*>/i.test(trimmed)
        ? sanitizeRichHtml(trimmed)
        : trimmed
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p) => `<p>${escapeHtml(p)}</p>`)
            .join('\n');
      return renderDiagramShortcodesToSsrHtml(expanded);
    })
    .filter(Boolean)
    .join('\n');
  const bodyHtml = interleaveSsrEditorialFigures(rawBodyHtml, article);

  const pillarLetter = ['A', 'B', 'C', 'D', 'E', 'F'][Math.max(0, Math.min(5, (article.pillar || 1) - 1))] || 'A';
  const hotline = embedCtx.siteConfig?.hotlineZalo || '0383.88.45.75';
  const hotlineDigits = hotline.replace(/[^0-9]/g, '') || '0383884575';
  const zaloHref = `https://zalo.me/${encodeURIComponent(hotlineDigits)}?utm_source=knowledge_library&utm_campaign=pillar_${pillarLetter}&utm_content=${encodeURIComponent(article.slug)}`;

  return `<main data-edge-seo="article" style="max-width:768px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a"><article><header><h1>${escapeHtml(
    article.title,
  )}</h1><p>${escapeHtml(article.summary)}</p><figure style="margin:16px 0"><img src="${escapeHtmlAttr(
    article.coverImageUrl,
  )}" alt="${escapeHtmlAttr(article.title)}" width="1200" height="675" style="width:100%;height:auto;border-radius:12px" /></figure></header>${bodyHtml}<footer style="margin-top:28px;padding:16px;border-radius:12px;background:#eff6ff;border:1px solid #bfdbfe"><p><strong>Tư vấn trực tiếp theo nội dung bài viết · Trung Tâm Nhân Trí Long Xuyên</strong></p><p><a href="${escapeHtmlAttr(
    zaloHref,
  )}" rel="noopener noreferrer">Nhắn Zalo Cô Mẫn (${escapeHtml(
    hotline,
  )}) tư vấn xếp lịch học phù hợp cho con</a></p></footer></article></main>`;
}

async function listPublishedSlugs(
  env: WorkerEnv,
  loadState: (env: WorkerEnv) => Promise<DatabaseState>,
): Promise<Array<{ slug: string; title: string; summary?: string; pillar?: number; coverImageUrl?: string; publishedAt: string }>> {
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        `SELECT id, slug, title, summary, pillar, cover_r2_key, published_at FROM articles WHERE status = 'PUBLISHED' ORDER BY order_num ASC, published_at DESC`,
      ).all<{ id?: string; slug: string; title?: string; summary?: string; pillar?: number; cover_r2_key?: string; published_at?: string }>();
      const rows = (res.results || []).filter((r) => r.slug && SLUG_REGEX.test(r.slug));
      if (rows.length > 0) {
        return rows.map((r) => {
          const photoSet = getArticlePhotoSet({ articleId: r.id, slug: r.slug });
          return {
            slug: r.slug,
            title: stripTemplateTokens(r.title || r.slug),
            summary: r.summary ? stripTemplateTokens(r.summary) : undefined,
            pillar: Number(r.pillar || 1),
            coverImageUrl: toAbsoluteMediaUrl(photoSet?.cover.url || r.cover_r2_key),
            publishedAt: toIsoDate(r.published_at),
          };
        });
      }
    } catch {
      // Fallback to state / master catalog below
    }
  }
  try {
    const db = await loadState(env);
    const merged = mergeWithMaster60Articles(db.editorialArticles).filter(
      (a) => a.status === 'PUBLISHED' && a.slug && SLUG_REGEX.test(a.slug),
    );
    return merged.map((a) => {
      const photoSet = getArticlePhotoSet({ articleCode: a.brandCoverCode, articleId: a.id, slug: a.slug });
      return {
        slug: a.slug,
        title: stripTemplateTokens(a.title || a.slug),
        summary: a.excerpt ? stripTemplateTokens(a.excerpt) : undefined,
        pillar: Number(a.pillar || 1),
        coverImageUrl: toAbsoluteMediaUrl(photoSet?.cover.url || a.coverImageUrl),
        publishedAt: toIsoDate(a.updatedAt || a.publishedAt),
      };
    });
  } catch {
    return mergeWithMaster60Articles([])
      .filter((a) => a.status === 'PUBLISHED' && a.slug)
      .map((a) => {
        const photoSet = getArticlePhotoSet({ articleCode: a.brandCoverCode, articleId: a.id, slug: a.slug });
        return {
          slug: a.slug,
          title: stripTemplateTokens(a.title || a.slug),
          summary: a.excerpt ? stripTemplateTokens(a.excerpt) : undefined,
          pillar: Number(a.pillar || 1),
          coverImageUrl: toAbsoluteMediaUrl(photoSet?.cover.url || a.coverImageUrl),
          publishedAt: toIsoDate(a.publishedAt),
        };
      });
  }
}

async function findPublishedArticleBySlug(
  env: WorkerEnv,
  slug: string,
  dbState: DatabaseState | null,
): Promise<SeoArticleRecord | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!SLUG_REGEX.test(cleanSlug)) return null;

  const tokens = dbState ? buildDynamicTokensPayload(dbState) : null;
  const resolveText = (raw?: string | null, htmlSafe = false): string => {
    const str = String(raw || '');
    return tokens ? resolveDynamicTokens(str, tokens, htmlSafe) : str;
  };

  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT id, slug, title, summary, content_md, cover_r2_key, published_at, pillar FROM articles WHERE slug = ? AND status = 'PUBLISHED' LIMIT 1`,
      )
        .bind(cleanSlug)
        .first<{
          id: string;
          slug: string;
          title: string;
          summary?: string;
          content_md?: string;
          cover_r2_key?: string;
          published_at?: string;
          pillar?: number;
        }>();
      if (row) {
        const mediaSlot = getArticleMediaSlot({ articleId: row.id, slug: row.slug });
        const photoSet = getArticlePhotoSet({ articleId: row.id, slug: row.slug });
        const hasAdminUpload = Boolean(row.cover_r2_key && row.cover_r2_key.includes('?v='));
        const bestCover = hasAdminUpload
          ? row.cover_r2_key
          : photoSet?.cover.url ||
            (row.cover_r2_key && row.cover_r2_key.startsWith('/api/v1/media/articles/')
              ? row.cover_r2_key
              : mediaSlot?.publicUrl || row.cover_r2_key);
        return {
          id: row.id,
          slug: row.slug,
          title: stripTemplateTokens(resolveText(row.title, false)),
          summary: stripTemplateTokens(
            resolveText(
              row.summary ||
                'Cẩm nang giáo dục, lộ trình học tập GDPT 2018 & kinh nghiệm đồng hành cùng con tại Trung Tâm Nhân Trí Long Xuyên.',
              false,
            ),
          ),
          rawBody: resolveText(row.content_md || '', false),
          coverImageUrl: toAbsoluteMediaUrl(bestCover),
          publishedAt: toIsoDate(row.published_at),
          pillar: Number(row.pillar || 1),
        };
      }
    } catch {
      // Fallback to merged catalog
    }
  }

  const catalog: EditorialArticle[] = mergeWithMaster60Articles(dbState?.editorialArticles || []);
  const found = catalog.find(
    (a) => a.status === 'PUBLISHED' && String(a.slug || '').toLowerCase() === cleanSlug,
  );
  if (!found) return null;
  const mediaSlot = getArticleMediaSlot({ articleId: found.id, slug: found.slug, orderNum: found.orderNum });
  const photoSet = getArticlePhotoSet({
    articleCode: found.brandCoverCode,
    articleId: found.id,
    slug: found.slug,
  });
  const hasAdminUpload = Boolean(found.coverImageUrl && found.coverImageUrl.includes('?v='));
  return {
    id: found.id,
    slug: found.slug,
    title: stripTemplateTokens(resolveText(found.title, false)),
    summary: stripTemplateTokens(resolveText(found.excerpt || found.title, false)),
    rawBody: resolveText(found.contentHtml || found.contentMd || '', true),
    coverImageUrl: toAbsoluteMediaUrl(
      hasAdminUpload
        ? found.coverImageUrl
        : photoSet?.cover.url || mediaSlot?.publicUrl || found.coverImageUrl,
    ),
    publishedAt: toIsoDate(found.updatedAt || found.publishedAt),
    pillar: Number(found.pillar || 1),
  };
}

interface HtmlRewriterLike {
  on(selector: string, handler: { element?: (el: { getAttribute(name: string): string | null; setAttribute(name: string, value: string): void; setInnerContent(content: string, options?: { html?: boolean }): void; append(content: string, options?: { html?: boolean }): void; remove(): void }) => void }): HtmlRewriterLike;
  transform(response: Response): Response;
}

declare const HTMLRewriter: { new (): HtmlRewriterLike } | undefined;

function applySeoRewrite(
  shellRes: Response,
  meta: {
    title: string;
    description: string;
    canonicalUrl: string;
    ogImage: string;
    ogImageAlt?: string;
    ogType: 'article' | 'website' | 'profile';
    publishedTime?: string;
    articleSection?: string;
    jsonLdGraph?: unknown[];
    rootInnerHtml?: string;
  },
): Response {
  const safeTitle = meta.title.slice(0, 140);
  const safeDesc = meta.description.slice(0, 220);
  const safeCanonical = meta.canonicalUrl;
  const safeImage = meta.ogImage;
  const safeImageAlt = (meta.ogImageAlt || safeTitle).slice(0, 160);

  const extraHeadParts = [
    `<title>${escapeHtmlAttr(safeTitle)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(safeDesc)}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(safeCanonical)}" />`,
    `<link rel="alternate" hreflang="vi-VN" href="${escapeHtmlAttr(safeCanonical)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(safeCanonical)}" />`,
    `<meta property="og:site_name" content="Trung Tâm Dạy Thêm Học Thêm Nhân Trí" />`,
    `<meta property="og:locale" content="vi_VN" />`,
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(safeCanonical)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(safeTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(safeDesc)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(safeImage)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="675" />`,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(safeImageAlt)}" />`,
    ...(meta.ogType === 'article' && meta.publishedTime
      ? [`<meta property="article:published_time" content="${escapeHtmlAttr(meta.publishedTime)}" />`]
      : []),
    ...(meta.ogType === 'article' && meta.articleSection
      ? [`<meta property="article:section" content="${escapeHtmlAttr(meta.articleSection)}" />`]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:url" content="${escapeHtmlAttr(safeCanonical)}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(safeTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(safeDesc)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(safeImage)}" />`,
  ];
  if (meta.jsonLdGraph && meta.jsonLdGraph.length > 0) {
    extraHeadParts.push(
      `<script type="application/ld+json">${safeJsonLd({
        '@context': 'https://schema.org',
        '@graph': meta.jsonLdGraph,
      })}</script>`,
    );
  }
  const extraHeadHtml = extraHeadParts.join('\n    ');

  const headers = new Headers(shellRes.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600');

  const baseResponse = new Response(shellRes.body, {
    status: 200,
    headers,
  });

  if (typeof HTMLRewriter !== 'undefined') {
    const removeEl = { element(el: { remove(): void }) { el.remove(); } };
    const rewriter = new HTMLRewriter()
      .on(
        'title, meta[name="description"], meta[name="robots"], link[rel="canonical"], link[rel="alternate"][hreflang], meta[name^="twitter:"]',
        removeEl,
      )
      .on(
        'meta[property^="og:"], meta[property^="article:"]',
        removeEl,
      )
      .on('head', {
        element(el) {
          el.append(`\n    ${extraHeadHtml}\n  `, { html: true });
        },
      });

    if (meta.rootInnerHtml) {
      const ssrRootHtml = meta.rootInnerHtml;
      rewriter.on('#root', {
        element(el) {
          el.setInnerContent(ssrRootHtml, { html: true });
        },
      });
    }

    return rewriter.transform(baseResponse);
  }

  return baseResponse;
}

export async function handleSeoEdgeRoutes(
  request: Request,
  env: WorkerEnv,
  loadState: (env: WorkerEnv) => Promise<DatabaseState>,
  ctx?: WorkerExecutionContext,
): Promise<Response | null> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;

  const url = new URL(request.url);
  const pathname = url.pathname;

  // 1. Dynamic /robots.txt (GEO AI crawler allowlist — 3-tier cached)
  if (pathname === '/robots.txt') {
    const cached = await getEdgeCachedTextOrHtml(request, env, ['seo'], 'text/plain; charset=utf-8', {
      browserMaxAgeSec: 3600,
      edgeMaxAgeSec: 86400,
      l1TtlMs: 60_000,
    });
    if (cached) return cached;
    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['seo'],
      buildGeoRobotsTxt(),
      'text/plain; charset=utf-8',
      { browserMaxAgeSec: 3600, edgeMaxAgeSec: 86400, l1TtlMs: 60_000 },
      ctx,
    );
  }

  // 1b. Dynamic /llms.txt (GEO entity & published practice exam index — 3-tier cached)
  if (pathname === '/llms.txt') {
    const cached = await getEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'news', 'exams'],
      'text/plain; charset=utf-8',
      { browserMaxAgeSec: 600, edgeMaxAgeSec: 3600, kvKey: 'geo:llms:v2', l1TtlMs: 60_000 },
    );
    if (cached) return cached;
    const [rawExams, articles, dbState] = await Promise.all([
      listPublishedPracticeExamsFromD1(env, 150),
      listPublishedSlugs(env, loadState),
      loadState(env).catch(() => null),
    ]);
    const exams = rawExams.filter(isPublicGeoQualityExam).slice(0, 50);
    const body = buildLlmsTxt({
      exams,
      articleSlugs: articles.map((a) => ({ slug: a.slug, title: a.title, pillar: a.pillar })),
      hotline: dbState?.siteConfigOverrides?.hotlineZalo,
      campuses: dbState?.campuses?.filter((c) => c.active !== false).map((c) => `${c.name}: ${c.address}`),
    });
    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'news', 'exams'],
      body,
      'text/plain; charset=utf-8',
      { browserMaxAgeSec: 600, edgeMaxAgeSec: 3600, kvKey: 'geo:llms:v2', kvTtlSec: 3600, l1TtlMs: 60_000 },
      ctx,
    );
  }

  // 1c. Dynamic /llms-full.txt (Full GEO dossier: courses + 60 articles + practice exams — 3-tier cached)
  if (pathname === '/llms-full.txt') {
    const cached = await getEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'news', 'courses', 'exams'],
      'text/plain; charset=utf-8',
      { browserMaxAgeSec: 600, edgeMaxAgeSec: 3600, kvKey: 'geo:llms-full:v2', l1TtlMs: 60_000 },
    );
    if (cached) return cached;
    const [rawExams, articles, dbState] = await Promise.all([
      listPublishedPracticeExamsFromD1(env, 150),
      listPublishedSlugs(env, loadState),
      loadState(env).catch(() => null),
    ]);
    const body = buildLlmsFullTxt({
      exams: rawExams.filter(isPublicGeoQualityExam).slice(0, 50),
      articles,
      courses: (dbState?.courses || [])
        .filter((c) => c.isActive !== false)
        .map((c) => ({
          id: c.id,
          title: c.title,
          grades: c.grades,
          level: c.level,
          priceLabel:
            c.monthlyPrice > 0
              ? `${c.monthlyPrice.toLocaleString('vi-VN')}đ${c.unitLabel ? ` / ${c.unitLabel}` : '/tháng'}`
              : undefined,
          monthlyPrice: c.monthlyPrice,
          description: c.highlights?.slice(0, 2).join(' · ') || c.teacherSummary || undefined,
        })),
      hotline: dbState?.siteConfigOverrides?.hotlineZalo,
      campuses: dbState?.campuses?.filter((c) => c.active !== false).map((c) => `${c.name}: ${c.address}`),
    });
    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'news', 'courses', 'exams'],
      body,
      'text/plain; charset=utf-8',
      { browserMaxAgeSec: 600, edgeMaxAgeSec: 3600, kvKey: 'geo:llms-full:v2', kvTtlSec: 3600, l1TtlMs: 60_000 },
      ctx,
    );
  }

  // 2. Dynamic /sitemap.xml with Image Sitemap extensions (3-tier cached)
  if (pathname === '/sitemap.xml') {
    const cached = await getEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'news', 'exams'],
      'application/xml; charset=utf-8',
      { browserMaxAgeSec: 600, edgeMaxAgeSec: 3600, kvKey: 'geo:sitemap:v2', l1TtlMs: 60_000 },
    );
    if (cached) return cached;
    const [articles, rawExams] = await Promise.all([
      listPublishedSlugs(env, loadState),
      listPublishedPracticeExamsFromD1(env, 600),
    ]);
    const exams = rawExams.filter(isPublicGeoQualityExam);
    const today = new Date().toISOString().slice(0, 10);
    const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string; imageLoc?: string; imageTitle?: string }> = [
      { loc: `${SITE_ORIGIN}/`, lastmod: today, changefreq: 'daily', priority: '1.0', imageLoc: DEFAULT_OG_IMAGE, imageTitle: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí Long Xuyên' },
      { loc: `${SITE_ORIGIN}/khoa-hoc`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
      { loc: `${SITE_ORIGIN}/kho-de`, lastmod: today, changefreq: 'daily', priority: '0.9' },
      { loc: `${SITE_ORIGIN}/llms.txt`, lastmod: today, changefreq: 'weekly', priority: '0.5' },
      ...articles.map((a) => ({
        loc: `${SITE_ORIGIN}/bai-viet/${encodeURIComponent(a.slug)}`,
        lastmod: a.publishedAt,
        changefreq: 'weekly',
        priority: '0.8',
        imageLoc: a.coverImageUrl,
        imageTitle: a.title,
      })),
      ...exams.map((ex) => ({
        loc: `${SITE_ORIGIN}/kho-de/${encodeURIComponent(ex.id)}`,
        lastmod: toIsoDate(ex.updated_at || ex.synced_at),
        changefreq: 'weekly',
        priority: '0.7',
      })),
    ];

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      ...urls.map((u) => {
        const imgXml = u.imageLoc
          ? `<image:image><image:loc>${escapeXml(u.imageLoc)}</image:loc>${u.imageTitle ? `<image:title>${escapeXml(u.imageTitle)}</image:title>` : ''}</image:image>`
          : '';
        return `  <url><loc>${escapeXml(u.loc)}</loc><lastmod>${escapeXml(
          u.lastmod,
        )}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority>${imgXml}</url>`;
      }),
      '</urlset>',
    ].join('\n');

    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'news', 'exams'],
      xml,
      'application/xml; charset=utf-8',
      { browserMaxAgeSec: 600, edgeMaxAgeSec: 3600, kvKey: 'geo:sitemap:v2', kvTtlSec: 3600, l1TtlMs: 60_000 },
      ctx,
    );
  }

  // 3. Dynamic OG + JSON-LD + Decoded [[embed:...]] Semantic SSR for /bai-viet/:slug (3-tier cached)
  const articleMatch = pathname.match(/^\/bai-viet\/([a-z0-9-]{2,140})\/?$/i);
  if (articleMatch && env.ASSETS) {
    const cachedArticleHtml = await getEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'news'],
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 300, edgeMaxAgeSec: 1800, l1TtlMs: 30_000 },
    );
    if (cachedArticleHtml) return cachedArticleHtml;

    const slug = articleMatch[1].toLowerCase();
    let dbState: DatabaseState | null = null;
    try {
      dbState = await loadState(env);
    } catch {
      dbState = null;
    }
    const article = await findPublishedArticleBySlug(env, slug, dbState);
    const shellRes = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
    if (!article) {
      return shellRes;
    }
    const tokens = dbState ? buildDynamicTokensPayload(dbState) : null;
    const embedCtx: ArticleEmbedRenderContext = {
      courses: dbState?.courses,
      levelVisibility: dbState?.levelVisibility,
      siteConfig: dbState?.siteConfigOverrides,
      stats: tokens
        ? {
            activeStudents: tokens.stats.active_students,
            teachersCount: tokens.stats.teachers_count,
            groupSizeMax: tokens.stats.group_size_max,
            examSetsCount: tokens.stats.exam_sets_count,
            lessonPrepsCount: tokens.stats.lesson_preps_count,
          }
        : undefined,
      slug: article.slug,
    };
    const rootInnerHtml = buildArticleSsrHtml(article, embedCtx);
    const canonicalUrl = `${SITE_ORIGIN}/bai-viet/${encodeURIComponent(article.slug)}`;
    const fullTitle = `${article.title} | Trung Tâm Nhân Trí Long Xuyên`;
    const pillarLabel = ['Chiến lược GDPT 2018', 'Tiểu học', 'THCS & Lớp 10', 'THPT & ĐGNL', 'Đồng hành Phụ huynh', 'STEM Độc bản'][
      Math.max(0, Math.min(5, (article.pillar || 1) - 1))
    ];
    const rewritten = applySeoRewrite(shellRes, {
      title: fullTitle,
      description: article.summary,
      canonicalUrl,
      ogImage: article.coverImageUrl,
      ogImageAlt: article.title,
      ogType: 'article',
      publishedTime: article.publishedAt,
      articleSection: pillarLabel,
      rootInnerHtml,
      jsonLdGraph: [
        {
          '@type': 'Article',
          headline: article.title,
          description: article.summary,
          inLanguage: 'vi-VN',
          articleSection: pillarLabel,
          image: [{ '@type': 'ImageObject', url: article.coverImageUrl, width: 1200, height: 675 }],
          datePublished: article.publishedAt,
          dateModified: article.publishedAt,
          mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
          author: { '@type': 'Organization', name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí', url: SITE_ORIGIN },
          publisher: {
            '@type': 'Organization',
            '@id': `${SITE_ORIGIN}/#organization`,
            name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
            logo: { '@type': 'ImageObject', url: `${SITE_ORIGIN}/pwa-192x192.png` },
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Thư viện Kiến thức', item: `${SITE_ORIGIN}/#hoat-dong-nhantri` },
            { '@type': 'ListItem', position: 3, name: article.title, item: canonicalUrl },
          ],
        },
      ],
    });
    const html = await rewritten.text();
    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'news'],
      html,
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 300, edgeMaxAgeSec: 1800, l1TtlMs: 30_000 },
      ctx,
    );
  }

  // 4. SEO + Dynamic Course JSON-LD + Semantic SSR for /khoa-hoc and /khoa-hoc/* (3-tier cached)
  if ((pathname === '/khoa-hoc' || pathname.startsWith('/khoa-hoc/')) && env.ASSETS) {
    const cachedCoursesHtml = await getEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'courses'],
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 300, edgeMaxAgeSec: 1800, l1TtlMs: 30_000 },
    );
    if (cachedCoursesHtml) return cachedCoursesHtml;

    const [shellRes, dbState] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL('/', request.url))),
      loadState(env).catch(() => null),
    ]);
    const activeCourses = (dbState?.courses || [])
      .filter((c) => c.isActive !== false)
      .map((c) => ({
        id: c.id,
        title: c.title,
        grades: c.grades,
        level: c.level,
        priceLabel:
          c.monthlyPrice > 0
            ? `${c.monthlyPrice.toLocaleString('vi-VN')}đ${c.unitLabel ? ` / ${c.unitLabel}` : '/tháng'}`
            : undefined,
        monthlyPrice: c.monthlyPrice,
        description: c.highlights?.slice(0, 2).join(' · ') || c.teacherSummary || undefined,
      }));
    const canonicalUrl = `${SITE_ORIGIN}${pathname.replace(/\/+$/, '') || '/khoa-hoc'}`;
    const rewritten = applySeoRewrite(shellRes, {
      title: 'Khóa học & Biểu phí 3 Cấp Văn hóa · 4 Khóa STEM Độc bản | Trung Tâm Nhân Trí',
      description: 'Biểu phí minh bạch Tiểu học (Thông tư 29), THCS trọn gói, THPT luyện thi và 4 khóa Công nghệ STEM Độc bản nhóm nhỏ 6–7 học sinh tại Long Xuyên, An Giang.',
      canonicalUrl,
      ogImage: DEFAULT_OG_IMAGE,
      ogType: 'website',
      jsonLdGraph: buildCoursesGeoGraph(activeCourses),
      rootInnerHtml: buildCoursesGeoHtml(activeCourses),
    });
    const html = await rewritten.text();
    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'courses'],
      html,
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 300, edgeMaxAgeSec: 1800, l1TtlMs: 30_000 },
      ctx,
    );
  }

  // 4b. GEO Edge SSR Directory for /kho-de and /kho-de/ (3-tier cached)
  if ((pathname === '/kho-de' || pathname === '/kho-de/') && env.ASSETS) {
    const cachedKhoDe = await getEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'exams'],
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 300, edgeMaxAgeSec: 1800, l1TtlMs: 30_000 },
    );
    if (cachedKhoDe) return cachedKhoDe;

    const [shellRes, rawExams] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL('/', request.url))),
      listPublishedPracticeExamsFromD1(env, 120),
    ]);
    const qualityExams = rawExams.filter(isPublicGeoQualityExam).slice(0, 30);
    const rewritten = applySeoRewrite(shellRes, {
      title: 'Kho Đề Thi & Luyện Tập Chuẩn BGD 2025 (GDPT 2018) | Trung Tâm Nhân Trí',
      description:
        'Kho đề thi và luyện tập trực tuyến miễn phí chuẩn cấu trúc 3 phần BGD 2025 (Trắc nghiệm MCQ, Đúng/Sai lũy tiến, Trả lời ngắn) tại Long Xuyên, An Giang.',
      canonicalUrl: `${SITE_ORIGIN}/kho-de`,
      ogImage: DEFAULT_OG_IMAGE,
      ogType: 'website',
      jsonLdGraph: buildKhoDeDirectoryGraph(qualityExams),
      rootInnerHtml: buildKhoDeDirectoryHtml(qualityExams),
    });
    const html = await rewritten.text();
    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'exams'],
      html,
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 300, edgeMaxAgeSec: 1800, l1TtlMs: 30_000 },
      ctx,
    );
  }

  // 5. GEO Edge Landing Page for published practice exams: /kho-de/:id (3-tier cached)
  const examMatch = pathname.match(/^\/kho-de\/([a-z0-9_-]{2,100})\/?$/i);
  if (examMatch && env.ASSETS) {
    const cachedExamHtml = await getEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'exams'],
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 300, edgeMaxAgeSec: 1800, l1TtlMs: 30_000 },
    );
    if (cachedExamHtml) return cachedExamHtml;

    const exam = await findPublishedPracticeExamByIdFromD1(env, examMatch[1]);
    const shellRes = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
    if (!exam) return shellRes;
    const displayTitle = exam.custom_title || exam.title;
    const canonicalUrl = `${SITE_ORIGIN}/kho-de/${encodeURIComponent(exam.id)}`;
    const rewritten = applySeoRewrite(shellRes, {
      title: `${displayTitle} | Kho Đề Nhân Trí`,
      description: `Đề luyện tập ${displayTitle} (${exam.total_questions || 0} câu, ${exam.duration_minutes || 90} phút) chuẩn cấu trúc BGD 2025 tại Trung Tâm Nhân Trí Long Xuyên, An Giang.`,
      canonicalUrl,
      ogImage: DEFAULT_OG_IMAGE,
      ogType: 'article',
      jsonLdGraph: buildExamGeoGraph(exam),
      rootInnerHtml: buildExamGeoLandingHtml(exam),
    });
    const html = await rewritten.text();
    return putEdgeCachedTextOrHtml(
      request,
      env,
      ['seo', 'exams'],
      html,
      'text/html; charset=utf-8',
      { browserMaxAgeSec: 300, edgeMaxAgeSec: 1800, l1TtlMs: 30_000 },
      ctx,
    );
  }

  // 6. Edge SSR OpenGraph preview for Public Digital Portfolio: /ho-so/:studentCode (STRICT ZERO PII)
  const portfolioMatch = pathname.match(/^\/ho-so\/([A-Za-z0-9_-]{2,48})\/?$/i);
  if (portfolioMatch && env.ASSETS) {
    const code = decodeURIComponent(portfolioMatch[1]).trim().toUpperCase();
    const [shellRes, db] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL('/', request.url))),
      loadState(env).catch(() => null),
    ]);
    const st = db?.students?.find(
      (s) => s.code.trim().toUpperCase() === code || s.id.toUpperCase() === code,
    );
    const studentLabel = st ? `${st.fullName} (${st.centerClass || `Khối ${st.grade}`})` : `Mã hồ sơ ${code}`;
    const canonicalUrl = `${SITE_ORIGIN}/ho-so/${encodeURIComponent(code)}`;
    return applySeoRewrite(shellRes, {
      title: `Hồ sơ Năng lực Số & STEM — ${studentLabel} | Trung Tâm Nhân Trí`,
      description: `Hồ sơ Năng lực Số xác thực QR của ${studentLabel} tại Trung Tâm Nhân Trí Long Xuyên: biểu đồ tiến bộ TT22, chuyên cần, dự án STEM và huy hiệu khen thưởng.`,
      canonicalUrl,
      ogImage: DEFAULT_OG_IMAGE,
      ogType: 'profile',
      jsonLdGraph: [
        {
          '@type': 'ProfilePage',
          name: `Hồ sơ Năng lực Số — ${studentLabel}`,
          url: canonicalUrl,
          inLanguage: 'vi-VN',
          isPartOf: { '@type': 'WebSite', name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí', url: SITE_ORIGIN },
        },
      ],
    });
  }

  return null;
}
