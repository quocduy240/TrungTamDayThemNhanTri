import type { Express } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseState } from '../src/types.ts';
import { mergeWithMaster60Articles } from '../src/lib/masterArticlesCatalog.ts';

const SITE_ORIGIN = 'https://daythemnhantri.com';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/activities/classroom_review.jpg`;
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,140}$/i;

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

function toIsoDate(raw?: string | null): string {
  const str = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString().slice(0, 10)
    : parsed.toISOString().slice(0, 10);
}

function toAbsoluteMediaUrl(raw?: string | null): string {
  const val = String(raw || '').trim();
  if (!val) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(val)) return val;
  return `${SITE_ORIGIN}${val.startsWith('/') ? '' : '/'}${val}`;
}

function stripTemplateTokens(text: string): string {
  return String(text || '')
    .replace(/\{\{[^}]{1,64}\}\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function readSpaHtml(): string {
  const isProd = process.env.NODE_ENV === 'production';
  const htmlPath = path.resolve(
    process.cwd(),
    isProd ? 'dist/index.html' : 'index.html',
  );
  return fs.readFileSync(htmlPath, 'utf8');
}

function injectMetaIntoHtml(
  html: string,
  meta: {
    title: string;
    description: string;
    canonicalUrl: string;
    ogImage: string;
    ogType: 'article' | 'website';
    jsonLdGraph?: unknown[];
  },
): string {
  const safeTitle = escapeHtmlAttr(meta.title.slice(0, 140));
  const safeDesc = escapeHtmlAttr(meta.description.slice(0, 260));
  const safeCanonical = escapeHtmlAttr(meta.canonicalUrl);
  const safeImage = escapeHtmlAttr(meta.ogImage);

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\b[^>]*\bname=["']description["'][^>]*\/?>/gi, '')
    .replace(/<link\b[^>]*\brel=["']canonical["'][^>]*\/?>/gi, '')
    .replace(
      /<meta\b[^>]*\bproperty=["']og:(?:type|url|image|title|description)["'][^>]*\/?>/gi,
      '',
    )
    .replace(/<meta\b[^>]*\bname=["']twitter:[^"']*["'][^>]*\/?>/gi, '');

  const extraTags = [
    `<meta name="description" content="${safeDesc}" />`,
    `<link rel="canonical" href="${safeCanonical}" />`,
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:url" content="${safeCanonical}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeImage}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImage}" />`,
    meta.jsonLdGraph && meta.jsonLdGraph.length > 0
      ? `<script type="application/ld+json">${safeJsonLd({
          '@context': 'https://schema.org',
          '@graph': meta.jsonLdGraph,
        })}</script>`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  out = out.replace(/<\/head>/i, `    ${extraTags}\n  </head>`);
  return out;
}

export function registerSeoExpressRoutes(app: Express, loadDb: () => DatabaseState): void {
  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /bai-viet/',
        'Allow: /khoa-hoc/',
        'Disallow: /api/',
        '',
        `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
        '',
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const db = loadDb();
    const published = mergeWithMaster60Articles(db.editorialArticles).filter(
      (a) => a.status === 'PUBLISHED' && a.slug && SLUG_REGEX.test(a.slug),
    );
    const today = new Date().toISOString().slice(0, 10);
    const urls = [
      { loc: `${SITE_ORIGIN}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
      { loc: `${SITE_ORIGIN}/khoa-hoc`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
      ...published.map((a) => ({
        loc: `${SITE_ORIGIN}/bai-viet/${encodeURIComponent(a.slug)}`,
        lastmod: toIsoDate(a.updatedAt || a.publishedAt),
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
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600');
    res.send(xml);
  });

  app.get('/bai-viet/:slug', (req, res, next) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      next();
      return;
    }
    try {
      const db = loadDb();
      const article = mergeWithMaster60Articles(db.editorialArticles).find(
        (a) => a.status === 'PUBLISHED' && String(a.slug || '').toLowerCase() === slug,
      );
      if (!article) {
        next();
        return;
      }
      const title = stripTemplateTokens(article.title);
      const summary = stripTemplateTokens(article.excerpt || article.title);
      const canonicalUrl = `${SITE_ORIGIN}/bai-viet/${encodeURIComponent(article.slug)}`;
      const ogImage = toAbsoluteMediaUrl(article.coverImageUrl);
      const publishedAt = toIsoDate(article.updatedAt || article.publishedAt);
      const html = injectMetaIntoHtml(readSpaHtml(), {
        title: `${title} | Trung Tâm Nhân Trí Long Xuyên`,
        description: summary,
        canonicalUrl,
        ogImage,
        ogType: 'article',
        jsonLdGraph: [
          {
            '@type': 'Article',
            headline: title,
            description: summary,
            image: [ogImage],
            datePublished: publishedAt,
            dateModified: publishedAt,
            mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
            author: {
              '@type': 'Organization',
              name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
              url: SITE_ORIGIN,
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
              { '@type': 'ListItem', position: 3, name: title, item: canonicalUrl },
            ],
          },
        ],
      });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(html);
    } catch {
      next();
    }
  });
}
