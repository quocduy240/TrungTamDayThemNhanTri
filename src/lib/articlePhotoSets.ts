/**
 * Modular 4-Photo Editorial Registry for the 60-Article Knowledge Library
 * (12 batches × 5 articles × 4 photos = 240 curated contextual photos).
 *
 * Each completed article defines:
 * - 1 Hero 16:9 Cover photo (`cover`)
 * - 3 Inline 16:9 Contextual photos (`inlinePhotos`), interleaved cleanly after H2 #1, H2 #2, H2 #3
 *
 * Zero-LLM deterministic lookup shared by both React SPA (`ArticleEditorialBody`, `BrandedArticleImage`)
 * and Cloudflare Worker Edge SSR (`worker/lib/seoEdgeRoutes.ts`).
 */

import { BATCH_01_PILLAR_A1_PHOTO_SETS } from './photoBatches/batch01PillarA1.ts';
import { BATCH_02_PILLAR_A2_PHOTO_SETS } from './photoBatches/batch02PillarA2.ts';
import { BATCH_03_PILLAR_B1_PHOTO_SETS } from './photoBatches/batch03PillarB1.ts';
import { BATCH_04_PILLAR_B2_PHOTO_SETS } from './photoBatches/batch04PillarB2.ts';
import { BATCH_05_PILLAR_C1_PHOTO_SETS } from './photoBatches/batch05PillarC1.ts';
import { BATCH_06_PILLAR_C2_PHOTO_SETS } from './photoBatches/batch06PillarC2.ts';
import { BATCH_07_PILLAR_D1_PHOTO_SETS } from './photoBatches/batch07PillarD1.ts';
import { BATCH_08_PILLAR_D2_PHOTO_SETS } from './photoBatches/batch08PillarD2.ts';
import { BATCH_09_PILLAR_E1_PHOTO_SETS } from './photoBatches/batch09PillarE1.ts';
import { BATCH_10_PILLAR_E2_PHOTO_SETS } from './photoBatches/batch10PillarE2.ts';
import { BATCH_11_PILLAR_F1_PHOTO_SETS } from './photoBatches/batch11PillarF1.ts';
import { BATCH_12_PILLAR_F2_PHOTO_SETS } from './photoBatches/batch12PillarF2.ts';

export interface ArticleRealPhoto {
  /** Optimized WebP CDN URL (`w=1200`) or authentic local Nhân Trí `/assets/...` path */
  url: string;
  /** Local static WebP fallback before falling back to deterministic SVG cover */
  fallbackUrl: string;
  /** Descriptive Vietnamese accessibility alt text (>= 15 chars) */
  alt: string;
  /** Pedagogical italic caption matching the exact H2 section */
  caption: string;
  /** Quiet source attribution shown beside the caption */
  sourceLabel: string;
  /** True when photographed directly at Trung Tâm Nhân Trí Long Xuyên */
  isCenterRealPhoto?: boolean;
}

export interface ArticleInlinePhoto extends ArticleRealPhoto {
  /** 1-based H2 section index after which this figure renders (1, 2, or 3) */
  afterHeadingIndex: 1 | 2 | 3;
}

export interface ArticlePhotoSet {
  /** Rollout batch number (1..12, 5 articles per batch) */
  batchNumber: number;
  articleCode: string;
  articleId: string;
  slug: string;
  cover: ArticleRealPhoto;
  inlinePhotos: readonly [ArticleInlinePhoto, ArticleInlinePhoto, ArticleInlinePhoto];
}

export interface ArticlePhotoRolloutStats {
  completedArticles: number;
  totalArticles: number;
  completedPhotos: number;
  targetPhotos: number;
  completedBatches: number;
  totalBatches: number;
  centerRealPhotosCount: number;
  percentComplete: number;
}

export interface HtmlH2SectionChunk {
  /** 0 = intro content before first <h2>; 1 = 1st <h2> section; 2 = 2nd <h2> section; ... */
  headingIndex: number;
  html: string;
}

export const ALL_ARTICLE_PHOTO_SETS: readonly ArticlePhotoSet[] = [
  ...BATCH_01_PILLAR_A1_PHOTO_SETS,
  ...BATCH_02_PILLAR_A2_PHOTO_SETS,
  ...BATCH_03_PILLAR_B1_PHOTO_SETS,
  ...BATCH_04_PILLAR_B2_PHOTO_SETS,
  ...BATCH_05_PILLAR_C1_PHOTO_SETS,
  ...BATCH_06_PILLAR_C2_PHOTO_SETS,
  ...BATCH_07_PILLAR_D1_PHOTO_SETS,
  ...BATCH_08_PILLAR_D2_PHOTO_SETS,
  ...BATCH_09_PILLAR_E1_PHOTO_SETS,
  ...BATCH_10_PILLAR_E2_PHOTO_SETS,
  ...BATCH_11_PILLAR_F1_PHOTO_SETS,
  ...BATCH_12_PILLAR_F2_PHOTO_SETS,
];

const BY_CODE = new Map<string, ArticlePhotoSet>();
const BY_SLUG = new Map<string, ArticlePhotoSet>();
const BY_ID = new Map<string, ArticlePhotoSet>();

for (const item of ALL_ARTICLE_PHOTO_SETS) {
  BY_CODE.set(item.articleCode.toUpperCase(), item);
  BY_SLUG.set(item.slug.toLowerCase(), item);
  BY_ID.set(item.articleId.toLowerCase(), item);
}

/**
 * Extracts article code (`A-01..F-10`) from `/api/v1/media/articles/A-01-slug.webp` or similar strings.
 */
function extractCodeFromPath(raw?: string | null): string | null {
  if (!raw) return null;
  const match = String(raw).match(/\b([A-F]-(?:0[1-9]|10))\b/i);
  return match ? match[1].toUpperCase() : null;
}

export function getArticlePhotoSet(lookup: {
  articleCode?: string | null;
  articleId?: string | null;
  slug?: string | null;
  coverImageUrl?: string | null;
  coverR2Key?: string | null;
}): ArticlePhotoSet | null {
  const code = (
    lookup.articleCode ||
    extractCodeFromPath(lookup.coverImageUrl) ||
    extractCodeFromPath(lookup.coverR2Key) ||
    ''
  )
    .trim()
    .toUpperCase();
  if (code && BY_CODE.has(code)) return BY_CODE.get(code)!;

  const slug = String(lookup.slug || '').trim().toLowerCase();
  if (slug && BY_SLUG.has(slug)) return BY_SLUG.get(slug)!;

  const id = String(lookup.articleId || '').trim().toLowerCase();
  if (id && BY_ID.has(id)) return BY_ID.get(id)!;

  return null;
}

export function getArticlePhotoRolloutStats(): ArticlePhotoRolloutStats {
  const totalArticles = 60;
  const targetPhotos = 240;
  const totalBatches = 12;
  const completedArticles = ALL_ARTICLE_PHOTO_SETS.length;
  const completedPhotos = completedArticles * 4;
  const batches = new Set(ALL_ARTICLE_PHOTO_SETS.map((s) => s.batchNumber));
  let centerRealPhotosCount = 0;
  for (const s of ALL_ARTICLE_PHOTO_SETS) {
    if (s.cover.isCenterRealPhoto) centerRealPhotosCount += 1;
    for (const inline of s.inlinePhotos) {
      if (inline.isCenterRealPhoto) centerRealPhotosCount += 1;
    }
  }
  return {
    completedArticles,
    totalArticles,
    completedPhotos,
    targetPhotos,
    completedBatches: batches.size,
    totalBatches,
    centerRealPhotosCount,
    percentComplete: Math.round((completedArticles / totalArticles) * 100),
  };
}

/**
 * Deterministically splits sanitized article HTML into H2-delimited sections so inline
 * contextual figures (`Hình 1`, `Hình 2`, `Hình 3`) and the mid-article CRO widget render
 * right at the end of their matching H2 section (never mid-paragraph or mid-list).
 */
export function splitHtmlByH2Sections(sanitizedHtml: string): HtmlH2SectionChunk[] {
  const html = String(sanitizedHtml || '');
  if (!html.trim()) return [];

  const h2Starts: number[] = [];
  const regex = /<h2\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    h2Starts.push(match.index);
  }

  if (h2Starts.length === 0) {
    return [{ headingIndex: 1, html }];
  }

  const chunks: HtmlH2SectionChunk[] = [];
  if (h2Starts[0] > 0) {
    const intro = html.slice(0, h2Starts[0]).trim();
    if (intro) {
      chunks.push({ headingIndex: 0, html: intro });
    }
  }

  for (let i = 0; i < h2Starts.length; i += 1) {
    const start = h2Starts[i];
    const end = i + 1 < h2Starts.length ? h2Starts[i + 1] : html.length;
    const slice = html.slice(start, end).trim();
    if (slice) {
      chunks.push({ headingIndex: i + 1, html: slice });
    }
  }

  return chunks;
}
