import type { DatabaseState, EditorialArticle } from '../../src/types.ts';
import { mergeWithMaster60Articles } from '../../src/lib/masterArticlesCatalog.ts';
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
  coverImageUrl: string;
  publishedAt: string;
  pillar: number;
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function toAbsoluteMediaUrl(raw?: string | null): string {
  const val = String(raw || '').trim();
  if (!val) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('/')) return `${SITE_ORIGIN}${val}`;
  return `${SITE_ORIGIN}/${val}`;
}

function toIsoDate(raw?: string | null): string {
  const str = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function stripTemplateTokens(text: string): string {
  return String(text || '')
    .replace(/\{\{[^}]{1,64}\}\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function listPublishedSlugs(
  env: WorkerEnv,
  loadState: (env: WorkerEnv) => Promise<DatabaseState>,
): Promise<Array<{ slug: string; publishedAt: string }>> {
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        `SELECT slug, published_at FROM articles WHERE status = 'PUBLISHED' ORDER BY order_num ASC, published_at DESC`,
      ).all<{ slug: string; published_at?: string }>();
      const rows = (res.results || []).filter((r) => r.slug && SLUG_REGEX.test(r.slug));
      if (rows.length > 0) {
        return rows.map((r) => ({
          slug: r.slug,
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
      publishedAt: toIsoDate(a.updatedAt || a.publishedAt),
    }));
  } catch {
    return mergeWithMaster60Articles([])
      .filter((a) => a.status === 'PUBLISHED' && a.slug)
      .map((a) => ({ slug: a.slug, publishedAt: toIsoDate(a.publishedAt) }));
  }
}

async function findPublishedArticleBySlug(
  env: WorkerEnv,
  slug: string,
  loadState: (env: WorkerEnv) => Promise<DatabaseState>,
): Promise<SeoArticleRecord | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!SLUG_REGEX.test(cleanSlug)) return null;

  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT id, slug, title, summary, cover_r2_key, published_at, pillar FROM articles WHERE slug = ? AND status = 'PUBLISHED' LIMIT 1`,
      )
        .bind(cleanSlug)
        .first<{
          id: string;
          slug: string;
          title: string;
          summary?: string;
          cover_r2_key?: string;
          published_at?: string;
          pillar?: number;
        }>();
      if (row) {
        return {
          id: row.id,
          slug: row.slug,
          title: stripTemplateTokens(row.title),
          summary: stripTemplateTokens(
            row.summary ||
              'Cẩm nang giáo dục, lộ trình học tập GDPT 2018 & kinh nghiệm đồng hành cùng con tại Trung Tâm Nhân Trí Long Xuyên.',
          ),
          coverImageUrl: toAbsoluteMediaUrl(row.cover_r2_key),
          publishedAt: toIsoDate(row.published_at),
          pillar: Number(row.pillar || 1),
        };
      }
    } catch {
      // Fallback to merged catalog
    }
  }

  let catalog: EditorialArticle[] = [];
  try {
    const db = await loadState(env);
    catalog = mergeWithMaster60Articles(db.editorialArticles);
  } catch {
    catalog = mergeWithMaster60Articles([]);
  }
  const found = catalog.find(
    (a) => a.status === 'PUBLISHED' && String(a.slug || '').toLowerCase() === cleanSlug,
  );
  if (!found) return null;
  return {
    id: found.id,
    slug: found.slug,
    title: stripTemplateTokens(found.title),
    summary: stripTemplateTokens(found.excerpt || found.title),
    coverImageUrl: toAbsoluteMediaUrl(found.coverImageUrl),
    publishedAt: toIsoDate(found.updatedAt || found.publishedAt),
    pillar: Number(found.pillar || 1),
  };
}

interface HtmlRewriterLike {
  on(
    selector: string,
    handler: {
      element?: (el: {
        getAttribute(name: string): string | null;
        setAttribute(name: string, value: string): void;
        setInnerContent(content: string, options?: { html?: boolean }): void;
        append(content: string, options?: { html?: boolean }): void;
      }) => void;
    },
  ): HtmlRewriterLike;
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
  },
): Response {
  const safeTitle = meta.title.slice(0, 140);
  const safeDesc = meta.description.slice(0, 260);
  const safeCanonical = meta.canonicalUrl;
  const safeImage = meta.ogImage;

  const extraHeadParts = [
    `<link rel="canonical" href="${escapeHtmlAttr(safeCanonical)}" />`,
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(safeCanonical)}" />`,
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
    let sawTitle = false;
    let sawDesc = false;
    let sawOgTitle = false;
    let sawOgDesc = false;

    const rewriter = new HTMLRewriter()
      .on('title', {
        element(el) {
          sawTitle = true;
          el.setInnerContent(safeTitle);
        },
      })
      .on('meta[name="description"]', {
        element(el) {
          sawDesc = true;
          el.setAttribute('content', safeDesc);
        },
      })
      .on('meta[property="og:title"]', {
        element(el) {
          sawOgTitle = true;
          el.setAttribute('content', safeTitle);
        },
      })
      .on('meta[property="og:description"]', {
        element(el) {
          sawOgDesc = true;
          el.setAttribute('content', safeDesc);
        },
      })
      .on('head', {
        element(el) {
          const fallbackTags: string[] = [];
          if (!sawTitle) {
            fallbackTags.push(`<title>${escapeHtmlAttr(safeTitle)}</title>`);
          }
          if (!sawDesc) {
            fallbackTags.push(
              `<meta name="description" content="${escapeHtmlAttr(safeDesc)}" />`,
            );
          }
          if (!sawOgTitle) {
            fallbackTags.push(
              `<meta property="og:title" content="${escapeHtmlAttr(safeTitle)}" />`,
            );
          }
          if (!sawOgDesc) {
            fallbackTags.push(
              `<meta property="og:description" content="${escapeHtmlAttr(safeDesc)}" />`,
            );
          }
          el.append(`\n    ${[...fallbackTags, extraHeadHtml].join('\n    ')}\n  `, {
            html: true,
          });
        },
      });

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

  // 1. Dynamic /robots.txt
  if (pathname === '/robots.txt') {
    const body = [
      'User-agent: *',
      'Allow: /',
      'Allow: /bai-viet/',
      'Allow: /khoa-hoc/',
      'Disallow: /api/',
      '',
      `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
      '',
    ].join('\n');
    return new Response(request.method === 'HEAD' ? null : body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
        ...SECURITY_HEADERS,
      },
    });
  }

  // 2. Dynamic /sitemap.xml from D1 `articles`
  if (pathname === '/sitemap.xml') {
    const articles = await listPublishedSlugs(env, loadState);
    const today = new Date().toISOString().slice(0, 10);
    const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
      { loc: `${SITE_ORIGIN}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
      { loc: `${SITE_ORIGIN}/khoa-hoc`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
      ...articles.map((a) => ({
        loc: `${SITE_ORIGIN}/bai-viet/${encodeURIComponent(a.slug)}`,
        lastmod: a.publishedAt,
        changefreq: 'weekly',
        priority: '0.8',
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

  // 3. Dynamic OG + JSON-LD HTMLRewriter for /bai-viet/:slug
  const articleMatch = pathname.match(/^\/bai-viet\/([a-z0-9-]{2,140})\/?$/i);
  if (articleMatch && env.ASSETS) {
    const slug = articleMatch[1].toLowerCase();
    const article = await findPublishedArticleBySlug(env, slug, loadState);
    const shellRes = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
    if (!article) {
      return shellRes;
    }
    const canonicalUrl = `${SITE_ORIGIN}/bai-viet/${encodeURIComponent(article.slug)}`;
    const fullTitle = `${article.title} | Trung Tâm Nhân Trí Long Xuyên`;
    return applySeoRewrite(shellRes, {
      title: fullTitle,
      description: article.summary,
      canonicalUrl,
      ogImage: article.coverImageUrl,
      ogType: 'article',
      jsonLdGraph: [
        {
          '@type': 'Article',
          headline: article.title,
          description: article.summary,
          image: [article.coverImageUrl],
          datePublished: article.publishedAt,
          dateModified: article.publishedAt,
          mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
          author: {
            '@type': 'Organization',
            name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
            url: SITE_ORIGIN,
          },
          publisher: {
            '@type': 'Organization',
            name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
            logo: {
              '@type': 'ImageObject',
              url: `${SITE_ORIGIN}/favicon.svg`,
            },
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_ORIGIN}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Cẩm nang & Bản tin',
              item: `${SITE_ORIGIN}/#hoat-dong-nhantri`,
            },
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
      description:
        'Biểu phí minh bạch Tiểu học (Thông tư 29), THCS trọn gói, THPT luyện thi và 4 khóa Công nghệ STEM Độc bản nhóm nhỏ 6–7 học sinh tại Long Xuyên, An Giang.',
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

  return null;
}
