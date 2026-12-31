/**
 * Client-Side SPA SEO & GEO Metadata Manager (Zero-LLM, Safe DOM bindings only).
 * Synchronizes <title>, <meta name="description">, <link rel="canonical">,
 * hreflang, OpenGraph, Twitter Cards, robots directives, and Schema.org JSON-LD
 * whenever visitors navigate between Home, Courses, Exams, Knowledge Articles,
 * or Public Digital Portfolios.
 */

const SITE_ORIGIN = 'https://daythemnhantri.com';
const SITE_NAME = 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí';
const DEFAULT_TITLE = 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí — Long Xuyên, An Giang';
const DEFAULT_DESCRIPTION =
  'Trung Tâm Nhân Trí Long Xuyên (35 Lý Thường Kiệt & 80B Lê Lợi) — Dạy thêm văn hóa GDPT 2018 nhóm nhỏ 6–7 em, Trả bài miễn phí, 4 khóa STEM Độc bản & Kho đề.';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/activities/classroom_review.jpg`;
const DYNAMIC_JSONLD_ID = 'nhantri-dynamic-jsonld';

export interface PageSeoMetaOptions {
  title?: string;
  description?: string;
  canonicalPath?: string;
  ogImage?: string;
  ogImageAlt?: string;
  ogType?: 'website' | 'article' | 'profile';
  robots?: string;
  articlePublishedTime?: string;
  articleSection?: string;
  jsonLdGraph?: unknown[];
}

function toSafeAbsoluteUrl(raw?: string | null, fallback = DEFAULT_OG_IMAGE): string {
  const val = String(raw || '').trim();
  if (!val) return fallback;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('/')) return `${SITE_ORIGIN}${val}`;
  return fallback;
}

function normalizeCanonicalUrl(canonicalPath?: string): string {
  if (!canonicalPath) {
    if (typeof window !== 'undefined' && window.location) {
      const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
      return `${SITE_ORIGIN}${cleanPath}`;
    }
    return `${SITE_ORIGIN}/`;
  }
  if (/^https?:\/\//i.test(canonicalPath)) return canonicalPath;
  const normalized = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`;
  return `${SITE_ORIGIN}${normalized}`;
}

function upsertMeta(attrName: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attrName}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(attrName: 'name' | 'property', key: string): void {
  if (typeof document === 'undefined') return;
  const el = document.head.querySelector(`meta[${attrName}="${key}"]`);
  if (el) el.remove();
}

function upsertLink(rel: string, href: string, hreflang?: string): void {
  if (typeof document === 'undefined') return;
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector(selector) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (hreflang) el.setAttribute('hreflang', hreflang);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function updatePageSeoMeta(options: PageSeoMetaOptions): void {
  if (typeof document === 'undefined') return;

  const title = (options.title || DEFAULT_TITLE).replace(/\s+/g, ' ').trim().slice(0, 140);
  const description = (options.description || DEFAULT_DESCRIPTION)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
  const canonicalUrl = normalizeCanonicalUrl(options.canonicalPath);
  const ogImage = toSafeAbsoluteUrl(options.ogImage, DEFAULT_OG_IMAGE);
  const ogImageAlt = (options.ogImageAlt || title).slice(0, 160);
  const ogType = options.ogType || 'website';
  const robots =
    options.robots || 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  document.title = title;
  upsertMeta('name', 'description', description);
  upsertMeta('name', 'robots', robots);

  upsertLink('canonical', canonicalUrl);
  upsertLink('alternate', canonicalUrl, 'vi-VN');
  upsertLink('alternate', canonicalUrl, 'x-default');

  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:locale', 'vi_VN');
  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:image', ogImage);
  upsertMeta('property', 'og:image:width', '1200');
  upsertMeta('property', 'og:image:height', '675');
  upsertMeta('property', 'og:image:alt', ogImageAlt);

  if (ogType === 'article' && options.articlePublishedTime) {
    upsertMeta('property', 'article:published_time', options.articlePublishedTime);
  } else {
    removeMeta('property', 'article:published_time');
  }
  if (ogType === 'article' && options.articleSection) {
    upsertMeta('property', 'article:section', options.articleSection);
  } else {
    removeMeta('property', 'article:section');
  }

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:url', canonicalUrl);
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', ogImage);

  const existingScript = document.getElementById(DYNAMIC_JSONLD_ID);
  if (options.jsonLdGraph && options.jsonLdGraph.length > 0) {
    const scriptEl =
      existingScript ||
      (() => {
        const s = document.createElement('script');
        s.id = DYNAMIC_JSONLD_ID;
        s.type = 'application/ld+json';
        document.head.appendChild(s);
        return s;
      })();
    scriptEl.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': options.jsonLdGraph,
    });
  } else if (existingScript) {
    existingScript.remove();
  }
}

export function resetHomeSeoMeta(customTitle?: string, customDescription?: string): void {
  updatePageSeoMeta({
    title: customTitle || DEFAULT_TITLE,
    description: customDescription || DEFAULT_DESCRIPTION,
    canonicalPath: '/',
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  });
}

export function syncArticleSeoMeta(article: {
  slug?: string;
  title: string;
  excerpt?: string;
  coverImageUrl?: string;
  category?: string;
  authorName?: string;
  publishedAt?: string;
  updatedAt?: string;
}): void {
  const canonicalPath = article.slug ? `/bai-viet/${encodeURIComponent(article.slug)}` : '/';
  const canonicalUrl = normalizeCanonicalUrl(canonicalPath);
  const ogImage = toSafeAbsoluteUrl(article.coverImageUrl, DEFAULT_OG_IMAGE);
  const published = article.publishedAt || article.updatedAt || new Date().toISOString();
  const cleanCategory = String(article.category || 'Cẩm nang giáo dục')
    .replace(/^\d+\.\s*/, '')
    .trim();

  updatePageSeoMeta({
    title: `${article.title} | Nhân Trí Long Xuyên`,
    description:
      article.excerpt ||
      `${article.title} — Thư viện Kiến thức & Cẩm nang giáo dục Trung Tâm Nhân Trí Long Xuyên.`,
    canonicalPath,
    ogImage,
    ogImageAlt: article.title,
    ogType: 'article',
    articlePublishedTime: published,
    articleSection: cleanCategory,
    jsonLdGraph: [
      {
        '@type': 'Article',
        headline: article.title,
        description: article.excerpt || article.title,
        image: [ogImage],
        datePublished: published,
        dateModified: article.updatedAt || published,
        inLanguage: 'vi-VN',
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
        author: {
          '@type': 'Organization',
          name: article.authorName || SITE_NAME,
        },
        publisher: {
          '@type': 'EducationalOrganization',
          name: SITE_NAME,
          url: `${SITE_ORIGIN}/`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: cleanCategory, item: `${SITE_ORIGIN}/#kien-thuc` },
          { '@type': 'ListItem', position: 3, name: article.title, item: canonicalUrl },
        ],
      },
    ],
  });
}

export function syncPortfolioSeoMeta(portfolio: {
  code: string;
  displayName: string;
  grade: number;
  school?: string;
  latestAverageScore?: number | null;
  stemCount?: number;
  awardsCount?: number;
}): void {
  const canonicalPath = `/ho-so/${encodeURIComponent(portfolio.code)}`;
  const canonicalUrl = normalizeCanonicalUrl(canonicalPath);
  const title = `Hồ sơ Năng lực Số: ${portfolio.displayName} (${portfolio.code}) | Nhân Trí`;
  const description = `Hồ sơ học tập & STEM Digital Portfolio xác thực của học sinh ${portfolio.displayName} (Khối ${portfolio.grade}${portfolio.school ? ` · ${portfolio.school}` : ''}) tại Trung Tâm Nhân Trí Long Xuyên.`;

  updatePageSeoMeta({
    title,
    description,
    canonicalPath,
    ogImage: DEFAULT_OG_IMAGE,
    ogImageAlt: title,
    ogType: 'profile',
    jsonLdGraph: [
      {
        '@type': 'ProfilePage',
        url: canonicalUrl,
        name: title,
        description,
        inLanguage: 'vi-VN',
        mainEntity: {
          '@type': 'Person',
          name: portfolio.displayName,
          identifier: portfolio.code,
          affiliation: {
            '@type': 'EducationalOrganization',
            name: SITE_NAME,
            url: `${SITE_ORIGIN}/`,
          },
        },
      },
    ],
  });
}

