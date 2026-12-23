/**
 * PHASE 5 — Deterministic Zero-LLM Article Quality Auditor (0–100 score).
 * Evaluates every Knowledge Library article across 5 objective rules:
 *  1) Media Uniqueness & R2 Budget (+25đ)
 *  2) Dynamic Tokens & Zero Hardcoded Prices (+20đ)
 *  3) CRO Embed or Mermaid Diagram Shortcode (+25đ)
 *  4) SEO Metadata Hygiene (+15đ)
 *  5) TT29/2024 & Zero-LLM Compliance (+15đ)
 */

import type { EditorialArticle } from '../types';
import { getArticleMediaSlot, type ArticlePillarCode } from './articleMediaRegistry';
import { pillarIdToSet } from './brandGalleryConfig';
import { PHASE5_TARGET_MAX_BYTES } from './brandWatermarkCanvas';

export interface ArticleAuditBreakdown {
  mediaScore: number; // max 25
  tokenScore: number; // max 20
  croScore: number; // max 25
  seoScore: number; // max 15
  complianceScore: number; // max 15
}

export interface ArticleAuditResult {
  articleId: string;
  articleCode: string;
  pillarCode: ArticlePillarCode;
  slug: string;
  title: string;
  score: number;
  grade: 'EXCELLENT' | 'GOOD' | 'NEEDS_WORK';
  breakdown: ArticleAuditBreakdown;
  hasUniqueCoverUrl: boolean;
  hasRealR2Photo: boolean;
  r2SizeBytes?: number;
  r2WithinBudget: boolean;
  hardcodedPrices: string[];
  dynamicTokenCount: number;
  hasCroOrDiagram: boolean;
  deprecatedAiMatches: string[];
  issues: string[];
}

export interface CatalogAuditSummary {
  totalArticles: number;
  avgScore: number;
  passing80Count: number;
  realR2PhotoCount: number;
  uniqueCoverCount: number;
  articlesWithHardcodedPrices: number;
  articlesWithDeprecatedAi: number;
  articlesUnder80: number;
  results: ArticleAuditResult[];
}

export interface R2MediaInventoryEntry {
  key: string;
  size?: number;
}

const HARDCODED_PRICE_REGEX = /\b\d{1,3}(?:\.\d{3})+\s*(?:vnđ|vnd|đồng|đ)(?![a-zA-ZÀ-ỹ])/gi;
const DYNAMIC_TOKEN_REGEX = /\{\{\s*(?!diagram:)[a-zA-Z0-9_.]+\s*\}\}/g;
const CRO_OR_DIAGRAM_REGEX = /(\[\[embed:[a-z0-9_-]+[^\]]*\]\]|\{\{\s*diagram:[a-z0-9-]+\s*\}\})/gi;
const KEBAB_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DEPRECATED_AI_PHRASES: readonly RegExp[] = [
  /Học bạ Online AI/gi,
  /Chuyển đổi số\s*&\s*AI/gi,
  /AI trong giáo dục/gi,
  /lộ trình học tập AI/gi,
  /kèm 1-1 cùng AI/gi,
  /công nghệ AI chấm điểm/gi,
  /trợ lý AI/gi,
];

function stripHtmlTags(input: string): string {
  return String(input || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectHardcodedPrices(text: string): string[] {
  const matches = String(text || '').match(HARDCODED_PRICE_REGEX) || [];
  return Array.from(new Set(matches.map((m) => m.trim())));
}

export function detectDeprecatedAiWording(text: string): string[] {
  const found: string[] = [];
  for (const rx of DEPRECATED_AI_PHRASES) {
    const matches = String(text || '').match(rx) || [];
    for (const m of matches) {
      if (!found.includes(m)) found.push(m);
    }
  }
  return found;
}

export function countDynamicTokens(text: string): number {
  const matches = String(text || '').match(DYNAMIC_TOKEN_REGEX) || [];
  return matches.length;
}

/**
 * Audit a single article against all 5 Phase 5 deterministic rules.
 */
export function auditArticleQuality(
  article: EditorialArticle,
  options?: {
    coverUrlCounts?: Map<string, number>;
    r2InventoryByKey?: Map<string, R2MediaInventoryEntry>;
  },
): ArticleAuditResult {
  const slot = getArticleMediaSlot({
    articleId: article.id,
    articleCode: article.brandCoverCode,
    slug: article.slug,
    orderNum: article.orderNum,
  });
  const articleCode = slot?.articleCode || article.brandCoverCode || `${pillarIdToSet(article.pillar)}-00`;
  const pillarCode: ArticlePillarCode = slot?.pillarCode || pillarIdToSet(article.pillar);
  const coverUrl = String(article.coverImageUrl || slot?.publicUrl || '').trim();
  const r2Key = String(article.coverR2Key || slot?.r2Key || '').trim();

  const coverDupCount = coverUrl && options?.coverUrlCounts ? options.coverUrlCounts.get(coverUrl) || 1 : 1;
  const hasUniqueCoverUrl = Boolean(coverUrl) && coverDupCount === 1;

  const r2Entry = r2Key && options?.r2InventoryByKey ? options.r2InventoryByKey.get(r2Key) : undefined;
  const hasRealR2Photo = Boolean(r2Entry);
  const r2SizeBytes = r2Entry?.size;
  const r2WithinBudget =
    !hasRealR2Photo || r2SizeBytes === undefined || r2SizeBytes <= PHASE5_TARGET_MAX_BYTES;

  const issues: string[] = [];

  // 1) Media Uniqueness & R2 Budget (+25)
  let mediaScore = 0;
  if (!hasUniqueCoverUrl) {
    issues.push('Ảnh bìa đang bị trùng URL hoặc chưa gán ảnh riêng 1-1.');
  } else if (hasRealR2Photo) {
    mediaScore = r2WithinBudget ? 25 : 20;
    if (!r2WithinBudget) {
      issues.push(
        `Ảnh R2 vượt ngưỡng 85 KB (${Math.round((r2SizeBytes || 0) / 1024)} KB) — nên nén lại WebP.`,
      );
    }
  } else {
    // Unique 1-1 editorial SVG fallback is active (no duplicate across 60 articles)
    mediaScore = 15;
    issues.push(`Chưa tải ảnh thật R2 cho mã ${articleCode} (đang dùng bìa tạp chí SVG độc bản).`);
  }

  // Combine searchable text for tokens, prices, and AI wording
  const combinedSource = [
    article.title || '',
    article.excerpt || '',
    article.contentHtml || '',
  ].join('\n');

  const hardcodedPrices = detectHardcodedPrices(combinedSource);
  const dynamicTokenCount = countDynamicTokens(combinedSource);

  // 2) Dynamic Tokens & Zero Hardcoded Prices (+20)
  let tokenScore = 0;
  if (hardcodedPrices.length === 0) {
    tokenScore += 10;
  } else {
    issues.push(`Phát hiện giá tiền hardcode: ${hardcodedPrices.slice(0, 3).join(', ')}.`);
  }
  if (dynamicTokenCount >= 2) {
    tokenScore += 10;
  } else if (dynamicTokenCount === 1) {
    tokenScore += 5;
    issues.push('Mới dùng 1 Dynamic Token — khuyến nghị dùng >= 2 token (học phí, Zalo, sĩ số).');
  } else {
    issues.push('Chưa dùng Dynamic Token ({{fee_...}}, {{zalo_phone}}, {{advisor_name}}).');
  }

  // 3) Interactive CRO Embed or Mermaid Diagram (+25)
  const hasCroOrDiagram =
    CRO_OR_DIAGRAM_REGEX.test(article.contentHtml || '') || Boolean(slot?.diagramSlug);
  CRO_OR_DIAGRAM_REGEX.lastIndex = 0;
  const hasExplicitShortcode = CRO_OR_DIAGRAM_REGEX.test(article.contentHtml || '');
  CRO_OR_DIAGRAM_REGEX.lastIndex = 0;

  let croScore = 0;
  if (hasExplicitShortcode) {
    croScore = 25;
  } else if (hasCroOrDiagram) {
    croScore = 15;
    issues.push('Chưa chèn trực tiếp [[embed:...]] hoặc {{diagram:...}} vào nội dung bài.');
  } else {
    issues.push('Thiếu Widget CRO giữa bài hoặc sơ đồ trực quan {{diagram:...}}.');
  }

  // 4) SEO Metadata Hygiene (+15)
  let seoScore = 0;
  const summaryText = stripHtmlTags(article.excerpt || '');
  if (summaryText.length >= 90 && summaryText.length <= 240) {
    seoScore += 5;
  } else if (summaryText.length >= 60) {
    seoScore += 3;
    issues.push(`Mô tả tóm tắt dài ${summaryText.length} ký tự (tối ưu 110–180 ký tự).`);
  } else {
    issues.push('Mô tả tóm tắt SEO quá ngắn (< 60 ký tự).');
  }

  const altText = String(slot?.altText || article.title || '').trim();
  if (altText.length >= 15) {
    seoScore += 5;
  } else {
    issues.push('Thiếu thẻ Alt mô tả chi tiết cho ảnh bìa.');
  }

  const slugValid = Boolean(article.slug) && KEBAB_SLUG_REGEX.test(article.slug);
  if (slugValid) {
    seoScore += 5;
  } else {
    issues.push('Slug URL chưa chuẩn kebab-case tiếng Việt không dấu.');
  }

  // 5) TT29/2024 & Zero-LLM Compliance (+15)
  const deprecatedAiMatches = detectDeprecatedAiWording(combinedSource);
  let complianceScore = 15;
  if (deprecatedAiMatches.length > 0) {
    complianceScore = 0;
    issues.push(`Còn cụm từ AI lỗi thời cần chuyển sang Zero-LLM: ${deprecatedAiMatches.join(', ')}.`);
  }

  const score = mediaScore + tokenScore + croScore + seoScore + complianceScore;
  const grade: ArticleAuditResult['grade'] =
    score >= 85 ? 'EXCELLENT' : score >= 70 ? 'GOOD' : 'NEEDS_WORK';

  return {
    articleId: article.id,
    articleCode,
    pillarCode,
    slug: article.slug || '',
    title: article.title || '',
    score,
    grade,
    breakdown: {
      mediaScore,
      tokenScore,
      croScore,
      seoScore,
      complianceScore,
    },
    hasUniqueCoverUrl,
    hasRealR2Photo,
    r2SizeBytes,
    r2WithinBudget,
    hardcodedPrices,
    dynamicTokenCount,
    hasCroOrDiagram: hasExplicitShortcode,
    deprecatedAiMatches,
    issues,
  };
}

/**
 * Audit the full article catalog (typically 60 articles) in a single deterministic pass.
 */
export function auditArticleCatalog(
  articles: EditorialArticle[],
  r2Inventory: R2MediaInventoryEntry[] = [],
): CatalogAuditSummary {
  const coverUrlCounts = new Map<string, number>();
  for (const art of articles) {
    const slot = getArticleMediaSlot({
      articleId: art.id,
      articleCode: art.brandCoverCode,
      slug: art.slug,
      orderNum: art.orderNum,
    });
    const url = String(art.coverImageUrl || slot?.publicUrl || '').trim();
    if (url) {
      coverUrlCounts.set(url, (coverUrlCounts.get(url) || 0) + 1);
    }
  }

  const r2InventoryByKey = new Map<string, R2MediaInventoryEntry>();
  for (const item of r2Inventory) {
    if (item.key) r2InventoryByKey.set(item.key, item);
  }

  const results = articles.map((art) =>
    auditArticleQuality(art, { coverUrlCounts, r2InventoryByKey }),
  );

  const totalArticles = results.length;
  const totalScore = results.reduce((sum, r) => sum + r.score, 0);

  return {
    totalArticles,
    avgScore: totalArticles > 0 ? Math.round(totalScore / totalArticles) : 0,
    passing80Count: results.filter((r) => r.score >= 80).length,
    realR2PhotoCount: results.filter((r) => r.hasRealR2Photo).length,
    uniqueCoverCount: results.filter((r) => r.hasUniqueCoverUrl).length,
    articlesWithHardcodedPrices: results.filter((r) => r.hardcodedPrices.length > 0).length,
    articlesWithDeprecatedAi: results.filter((r) => r.deprecatedAiMatches.length > 0).length,
    articlesUnder80: results.filter((r) => r.score < 80).length,
    results,
  };
}
