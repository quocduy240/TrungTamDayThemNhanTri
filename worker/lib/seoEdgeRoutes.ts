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
  buildExamGeoGraph,
  buildExamGeoLandingHtml,
  buildGeoRobotsTxt,
  buildKhoDeDirectoryGraph,
  buildKhoDeDirectoryHtml,
  buildLlmsTxt,
  findPublishedPracticeExamByIdFromD1,
  isPublicGeoQualityExam,
  listPublishedPracticeExamsFromD1,
} from './geoSeoBuilder.ts';
import { SECURITY_HEADERS } from './security.ts';
import type { WorkerEnv } from './types.ts';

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
): Promise<Array<{ slug: string; title: string; publishedAt: string }>> {
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        `SELECT slug, title, published_at FROM articles WHERE status = 'PUBLISHED' ORDER BY order_num ASC, published_at DESC`,
      ).all<{ slug: string; title?: string; published_at?: string }>();
      const rows = (res.results || []).filter((r) => r.slug && SLUG_REGEX.test(r.slug));
      if (rows.length > 0) {
        return rows.map((r) => ({
          slug: r.slug,
          title: stripTemplateTokens(r.title || r.slug),
          publishedAt: toIsoDate(r.published_at),
        }));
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
    return merged.map((a) => ({
      slug: a.slug,
      title: stripTemplateTokens(a.title || a.slug),
      publishedAt: toIsoDate(a.updatedAt || a.publishedAt),
    }));
  } catch {
    return mergeWithMaster60Articles([])
      .filter((a) => a.status === 'PUBLISHED' && a.slug)
      .map((a) => ({ slug: a.slug, title: stripTemplateTokens(a.title || a.slug), publishedAt: toIsoDate(a.publishedAt) }));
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
    ogType: 'article' | 'website';
    jsonLdGraph?: unknown[];
    rootInnerHtml?: string;
  },
): Response {
  const safeTitle = meta.title.slice(0, 140);
  const safeDesc = meta.description.slice(0, 260);
  const safeCanonical = meta.canonicalUrl;
  const safeImage = meta.ogImage;

  const extraHeadParts = [
    `<title>${escapeHtmlAttr(safeTitle)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(safeDesc)}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(safeCanonical)}" />`,
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(safeCanonical)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(safeTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(safeDesc)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(safeImage)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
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
  headers.set('Cache-Control', 'public, max-age=300, s-maxage=1800');

  const baseResponse = new Response(shellRes.body, {
    status: 200,
    headers,
  });

  if (typeof HTMLRewriter !== 'undefined') {
    const removeEl = { element(el: { remove(): void }) { el.remove(); } };
    const rewriter = new HTMLRewriter()
      .on('title, meta[name="description"], link[rel="canonical"], meta[name^="twitter:"]', removeEl)
      .on(
        'meta[property="og:type"], meta[property="og:url"], meta[property="og:image"], meta[property="og:title"], meta[property="og:description"]',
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
): Promise<Response | null> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;

  const url = new URL(request.url);
  const pathname = url.pathname;

  // 1. Dynamic /robots.txt (GEO AI crawler allowlist)
  if (pathname === '/robots.txt') {
    const body = buildGeoRobotsTxt();
    return new Response(request.method === 'HEAD' ? null : body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
        ...SECURITY_HEADERS,
      },
    });
  }

  // 1b. Dynamic /llms.txt (GEO entity & published practice exam index from D1)
  if (pathname === '/llms.txt') {
    const [rawExams, articles] = await Promise.all([
      listPublishedPracticeExamsFromD1(env, 150),
      listPublishedSlugs(env, loadState),
    ]);
    const exams = rawExams.filter(isPublicGeoQualityExam).slice(0, 50);
    const body = buildLlmsTxt({
      exams,
      articleSlugs: articles.map((a) => ({ slug: a.slug, title: a.title })),
    });
    return new Response(request.method === 'HEAD' ? null : body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
        ...SECURITY_HEADERS,
      },
    });
  }

  // 2. Dynamic /sitemap.xml from D1 `articles` + quality-gated published `practice` exams
  if (pathname === '/sitemap.xml') {
    const [articles, rawExams] = await Promise.all([
      listPublishedSlugs(env, loadState),
      listPublishedPracticeExamsFromD1(env, 600),
    ]);
    const exams = rawExams.filter(isPublicGeoQualityExam);
    const today = new Date().toISOString().slice(0, 10);
    const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
      { loc: `${SITE_ORIGIN}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
      { loc: `${SITE_ORIGIN}/khoa-hoc`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
      { loc: `${SITE_ORIGIN}/kho-de`, lastmod: today, changefreq: 'daily', priority: '0.9' },
      ...articles.map((a) => ({
        loc: `${SITE_ORIGIN}/bai-viet/${encodeURIComponent(a.slug)}`,
        lastmod: a.publishedAt,
        changefreq: 'weekly',
        priority: '0.8',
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
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url><loc>${escapeXml(u.loc)}</loc><lastmod>${escapeXml(
            u.lastmod,
          )}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
      ),
      '</urlset>',
    ].join('\n');

    return new Response(request.method === 'HEAD' ? null : xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=600, s-maxage=3600',
        ...SECURITY_HEADERS,
      },
    });
  }

  // 3. Dynamic OG + JSON-LD + Decoded [[embed:...]] Semantic SSR for /bai-viet/:slug
  const articleMatch = pathname.match(/^\/bai-viet\/([a-z0-9-]{2,140})\/?$/i);
  if (articleMatch && env.ASSETS) {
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
    return applySeoRewrite(shellRes, {
      title: fullTitle,
      description: article.summary,
      canonicalUrl,
      ogImage: article.coverImageUrl,
      ogType: 'article',
      rootInnerHtml,
      jsonLdGraph: [
        {
          '@type': 'Article',
          headline: article.title,
          description: article.summary,
          image: [article.coverImageUrl],
          datePublished: article.publishedAt,
          dateModified: article.publishedAt,
          mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
          author: { '@type': 'Organization', name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí', url: SITE_ORIGIN },
          publisher: { '@type': 'Organization', name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí', logo: { '@type': 'ImageObject', url: `${SITE_ORIGIN}/favicon.svg` } },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Cẩm nang & Bản tin', item: `${SITE_ORIGIN}/#hoat-dong-nhantri` },
            { '@type': 'ListItem', position: 3, name: article.title, item: canonicalUrl },
          ],
        },
      ],
    });
  }

  // 4. SEO Metadata for /khoa-hoc and /khoa-hoc/*
  if ((pathname === '/khoa-hoc' || pathname.startsWith('/khoa-hoc/')) && env.ASSETS) {
    const shellRes = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
    const canonicalUrl = `${SITE_ORIGIN}${pathname.replace(/\/+$/, '') || '/khoa-hoc'}`;
    return applySeoRewrite(shellRes, {
      title: 'Khóa học & Biểu phí 3 Cấp Văn hóa · 4 Khóa STEM Độc bản | Trung Tâm Nhân Trí',
      description: 'Biểu phí minh bạch Tiểu học (Thông tư 29), THCS trọn gói, THPT luyện thi và 4 khóa Công nghệ STEM Độc bản nhóm nhỏ 6–7 học sinh tại Long Xuyên, An Giang.',
      canonicalUrl,
      ogImage: DEFAULT_OG_IMAGE,
      ogType: 'website',
      jsonLdGraph: [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Khóa học & Biểu phí', item: canonicalUrl },
          ],
        },
      ],
    });
  }

  // 4b. GEO Edge SSR Directory for /kho-de and /kho-de/
  if ((pathname === '/kho-de' || pathname === '/kho-de/') && env.ASSETS) {
    const [shellRes, rawExams] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL('/', request.url))),
      listPublishedPracticeExamsFromD1(env, 120),
    ]);
    const qualityExams = rawExams.filter(isPublicGeoQualityExam).slice(0, 30);
    return applySeoRewrite(shellRes, {
      title: 'Kho Đề Thi & Luyện Tập Chuẩn BGD 2025 (GDPT 2018) | Trung Tâm Nhân Trí',
      description:
        'Kho đề thi và luyện tập trực tuyến miễn phí chuẩn cấu trúc 3 phần BGD 2025 (Trắc nghiệm MCQ, Đúng/Sai lũy tiến, Trả lời ngắn) tại Long Xuyên, An Giang.',
      canonicalUrl: `${SITE_ORIGIN}/kho-de`,
      ogImage: DEFAULT_OG_IMAGE,
      ogType: 'website',
      jsonLdGraph: buildKhoDeDirectoryGraph(qualityExams),
      rootInnerHtml: buildKhoDeDirectoryHtml(qualityExams),
    });
  }

  // 5. GEO Edge Landing Page for published practice exams: /kho-de/:id
  const examMatch = pathname.match(/^\/kho-de\/([a-z0-9_-]{2,100})\/?$/i);
  if (examMatch && env.ASSETS) {
    const exam = await findPublishedPracticeExamByIdFromD1(env, examMatch[1]);
    const shellRes = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
    if (!exam) return shellRes;
    const displayTitle = exam.custom_title || exam.title;
    const canonicalUrl = `${SITE_ORIGIN}/kho-de/${encodeURIComponent(exam.id)}`;
    return applySeoRewrite(shellRes, {
      title: `${displayTitle} | Kho Đề Nhân Trí`,
      description: `Đề luyện tập ${displayTitle} (${exam.total_questions || 0} câu, ${exam.duration_minutes || 90} phút) chuẩn cấu trúc BGD 2025 tại Trung Tâm Nhân Trí Long Xuyên, An Giang.`,
      canonicalUrl,
      ogImage: DEFAULT_OG_IMAGE,
      ogType: 'article',
      jsonLdGraph: buildExamGeoGraph(exam),
      rootInnerHtml: buildExamGeoLandingHtml(exam),
    });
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
      ogType: 'website',
      jsonLdGraph: [
        {
          '@type': 'ProfilePage',
          name: `Hồ sơ Năng lực Số — ${studentLabel}`,
          url: canonicalUrl,
          isPartOf: { '@type': 'WebSite', name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí', url: SITE_ORIGIN },
        },
      ],
    });
  }

  return null;
}
