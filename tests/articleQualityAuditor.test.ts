import { describe, expect, it } from 'vitest';
import type { EditorialArticle } from '../src/types';
import {
  auditArticleCatalog,
  auditArticleQuality,
} from '../src/lib/articleQualityAuditor';
import { ARTICLE_MEDIA_SLOTS_60 } from '../src/lib/articleMediaRegistry';
import { MASTER_60_ARTICLES } from '../src/lib/masterArticlesCatalog';

function makeSampleArticle(overrides: Partial<EditorialArticle> = {}): EditorialArticle {
  const slot = ARTICLE_MEDIA_SLOTS_60[0];
  return {
    id: 'art-01',
    pillar: 1,
    orderNum: 1,
    slug: slot.slug,
    title: slot.title,
    excerpt:
      'Giải pháp sư phạm thực tế giúp phụ huynh Long Xuyên đồng hành cùng con cai điện thoại, khôi phục sự tập trung sâu trong học tập theo đúng tinh thần Thông tư 29.',
    contentHtml:
      '<h2>Lộ trình sư phạm khép kín</h2><p>Liên hệ {{advisor_name}} qua Zalo {{zalo_phone}}, sĩ số chuẩn {{golden_class_size}}.</p><p>{{diagram:cai-man-hinh-hoc-sau}}</p>',
    category: 'Tâm lý & Kỹ năng',
    coverImageUrl: slot.publicUrl,
    coverR2Key: slot.r2Key,
    brandCoverCode: slot.articleCode,
    authorName: 'Trung Tâm Nhân Trí',
    status: 'PUBLISHED',
    featured: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...overrides,
  };
}

describe('Phase 5 — Deterministic ArticleQualityAuditor (0-100 Rubric)', () => {
  it('awards 100/100 when an article meets all 5 criteria including real R2 photo <= 85 KB', () => {
    const sample = makeSampleArticle();
    const r2Map = new Map([[sample.coverR2Key!, { key: sample.coverR2Key!, size: 68 * 1024 }]]);
    const urlCounts = new Map([[sample.coverImageUrl!, 1]]);

    const res = auditArticleQuality(sample, {
      coverUrlCounts: urlCounts,
      r2InventoryByKey: r2Map,
    });

    expect(res.score).toBe(100);
    expect(res.grade).toBe('EXCELLENT');
    expect(res.hasRealR2Photo).toBe(true);
    expect(res.r2WithinBudget).toBe(true);
    expect(res.issues).toEqual([]);
  });

  it('penalizes hardcoded VND tuition prices and missing dynamic tokens', () => {
    const sample = makeSampleArticle({
      contentHtml: '<p>Học phí tháng này là 1.850.000đ và 650.000 vnđ.</p><p>{{diagram:cai-man-hinh-hoc-sau}}</p>',
    });

    const res = auditArticleQuality(sample);
    expect(res.hardcodedPrices.length).toBeGreaterThanOrEqual(2);
    expect(res.breakdown.tokenScore).toBe(0);
    expect(res.issues.some((i) => i.includes('hardcode'))).toBe(true);
  });

  it('penalizes duplicate cover URLs across the catalog', () => {
    const dupA = makeSampleArticle({ id: 'art-01' });
    const dupB = makeSampleArticle({ id: 'art-02', slug: 'bai-thu-hai' });

    const summary = auditArticleCatalog([dupA, dupB]);
    expect(summary.uniqueCoverCount).toBe(0);
    expect(summary.results[0].breakdown.mediaScore).toBe(0);
    expect(summary.results[1].breakdown.mediaScore).toBe(0);
  });

  it('penalizes deprecated AI hype terminology in compliance check', () => {
    const sample = makeSampleArticle({
      title: 'Học bạ Online AI và Chuyển đổi số & AI tại trung tâm',
    });

    const res = auditArticleQuality(sample);
    expect(res.deprecatedAiMatches.length).toBeGreaterThanOrEqual(2);
    expect(res.breakdown.complianceScore).toBe(0);
  });

  it('audits all 60 MASTER_60_ARTICLES cleanly: 60/60 unique covers, 0 hardcoded prices, 60/60 >= 80 baseline', () => {
    const baseline = auditArticleCatalog(MASTER_60_ARTICLES, []);
    expect(baseline.totalArticles).toBe(60);
    expect(baseline.uniqueCoverCount).toBe(60);
    expect(baseline.articlesWithHardcodedPrices).toBe(0);
    expect(baseline.articlesWithDeprecatedAi).toBe(0);
    expect(baseline.passing80Count).toBe(60);

    // When all 60 real R2 WebP photos are uploaded (<= 85 KB), all 60 reach >= 90
    const mockR2 = ARTICLE_MEDIA_SLOTS_60.map((s) => ({ key: s.r2Key, size: 72 * 1024 }));
    const withR2 = auditArticleCatalog(MASTER_60_ARTICLES, mockR2);
    expect(withR2.realR2PhotoCount).toBe(60);
    expect(withR2.avgScore).toBeGreaterThanOrEqual(95);
  });
});
