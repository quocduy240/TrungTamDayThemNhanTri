import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALL_ARTICLE_PHOTO_SETS,
  getArticlePhotoRolloutStats,
  getArticlePhotoSet,
  splitHtmlByH2Sections,
} from '../src/lib/articlePhotoSets';
import { MASTER_60_ARTICLES } from '../src/lib/masterArticlesCatalog';
import { resolveArticleCoverDisplayUrl } from '../src/lib/brandGalleryConfig';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

describe('4-Photo Editorial Rollout Registry (Batches 1–4: A-01..B-10)', () => {
  it('completes Batches 1–4 (A-01..B-10) with 20 articles and 80 unique photos', () => {
    const stats = getArticlePhotoRolloutStats();
    expect(stats.completedArticles).toBeGreaterThanOrEqual(20);
    expect(stats.completedPhotos).toBe(stats.completedArticles * 4);
    expect(stats.totalArticles).toBe(60);
    expect(stats.targetPhotos).toBe(240);
    expect(stats.completedBatches).toBeGreaterThanOrEqual(4);
    expect(stats.totalBatches).toBe(12);

    const expectedBatches: Array<[number, string[]]> = [
      [1, ['A-01', 'A-02', 'A-03', 'A-04', 'A-05']],
      [2, ['A-06', 'A-07', 'A-08', 'A-09', 'A-10']],
      [3, ['B-01', 'B-02', 'B-03', 'B-04', 'B-05']],
      [4, ['B-06', 'B-07', 'B-08', 'B-09', 'B-10']],
    ];
    for (const [batchNum, codes] of expectedBatches) {
      for (const code of codes) {
        const set = getArticlePhotoSet({ articleCode: code });
        expect(set).not.toBeNull();
        expect(set?.batchNumber).toBe(batchNum);
        expect(set?.inlinePhotos).toHaveLength(3);
      }
    }
  });

  it('enforces zero duplicate photo URLs across all curated articles and within each article', () => {
    const globalUrls = new Set<string>();
    let totalPhotos = 0;

    for (const set of ALL_ARTICLE_PHOTO_SETS) {
      const articleUrls = [set.cover.url, ...set.inlinePhotos.map((p) => p.url)];
      expect(articleUrls).toHaveLength(4);

      const perArticleSet = new Set(articleUrls);
      expect(perArticleSet.size).toBe(4);

      for (const u of articleUrls) {
        expect(globalUrls.has(u)).toBe(false);
        globalUrls.add(u);
        totalPhotos += 1;
      }
    }

    expect(globalUrls.size).toBe(totalPhotos);
  });

  it('validates Vietnamese alt text, captions, WebP CDN optimization, existing local files, and real Nhân Trí photos', () => {
    for (const set of ALL_ARTICLE_PHOTO_SETS) {
      const allFour = [set.cover, ...set.inlinePhotos];
      const hasCenterPhoto = allFour.some(
        (p) =>
          p.isCenterRealPhoto &&
          (p.url.startsWith('/assets/aistudio/') ||
            p.url.startsWith('/assets/stem/') ||
            p.url.startsWith('/assets/activities/')),
      );
      expect(hasCenterPhoto).toBe(true);

      for (const photo of allFour) {
        expect(photo.alt.trim().length).toBeGreaterThanOrEqual(15);
        expect(photo.caption.trim().length).toBeGreaterThanOrEqual(20);
        expect(photo.sourceLabel.trim().length).toBeGreaterThanOrEqual(8);
        expect(photo.fallbackUrl.startsWith('/assets/')).toBe(true);

        const fallbackDiskPath = path.join(PUBLIC_DIR, photo.fallbackUrl.replace(/^\//, ''));
        expect(fs.existsSync(fallbackDiskPath)).toBe(true);

        if (photo.url.startsWith('/assets/')) {
          const localDiskPath = path.join(PUBLIC_DIR, photo.url.replace(/^\//, ''));
          expect(fs.existsSync(localDiskPath)).toBe(true);
        } else if (photo.url.startsWith('https://')) {
          expect(photo.url).toContain('fm=webp');
          expect(photo.url).toContain('w=1200');
        }
      }

      const headingTargets = set.inlinePhotos.map((p) => p.afterHeadingIndex);
      expect(headingTargets).toEqual([1, 2, 3]);
    }
  });

  it('splits every curated article HTML cleanly into >= 3 H2 sections for 3 inline figures', () => {
    for (const set of ALL_ARTICLE_PHOTO_SETS) {
      const article = MASTER_60_ARTICLES.find((a) => a.slug === set.slug);
      expect(article).toBeDefined();
      expect(article?.brandCoverCode).toBe(set.articleCode);

      const chunks = splitHtmlByH2Sections(article?.contentHtml || '');
      const maxHeading = chunks.reduce((m, c) => Math.max(m, c.headingIndex), 0);
      expect(maxHeading).toBeGreaterThanOrEqual(3);
    }
  });

  it('resolves curated 16:9 covers for Batches 1–4 while preserving explicit Admin R2 overrides and SVG fallback', () => {
    const artB06 = MASTER_60_ARTICLES.find((a) => a.brandCoverCode === 'B-06')!;
    const resolvedCurated = resolveArticleCoverDisplayUrl({
      coverImageUrl: artB06.coverImageUrl,
      coverR2Key: artB06.coverR2Key,
      coverCode: artB06.brandCoverCode,
      slug: artB06.slug,
      pillar: artB06.pillar,
    });
    expect(resolvedCurated.primaryUrl).toContain('https://images.unsplash.com/photo-');
    expect(resolvedCurated.secondaryFallbackUrl).toMatch(/^\/assets\//);
    expect(resolvedCurated.fallbackUrl).toMatch(/^\/api\/v1\/media\/articles\/B-06-.*\.svg$/);

    // Explicit Admin upload (?v=timestamp) must override curated stock cover
    const resolvedAdminOverride = resolveArticleCoverDisplayUrl({
      coverImageUrl: `${artB06.coverImageUrl}?v=1735555555`,
      coverR2Key: artB06.coverR2Key,
      coverCode: artB06.brandCoverCode,
      slug: artB06.slug,
      pillar: artB06.pillar,
    });
    expect(resolvedAdminOverride.primaryUrl).toBe(`${artB06.coverImageUrl}?v=1735555555`);

    // Unmigrated Batch 5+ article continues using Phase 5 R2/SVG path untouched
    const artC01 = MASTER_60_ARTICLES.find((a) => a.brandCoverCode === 'C-01')!;
    const resolvedC01 = resolveArticleCoverDisplayUrl({
      coverImageUrl: artC01.coverImageUrl,
      coverR2Key: artC01.coverR2Key,
      coverCode: artC01.brandCoverCode,
      slug: artC01.slug,
      pillar: artC01.pillar,
    });
    expect(resolvedC01.primaryUrl).toBe(artC01.coverImageUrl);
    expect(resolvedC01.fallbackUrl).toMatch(/^\/api\/v1\/media\/articles\/C-01-.*\.svg$/);
  });
});
