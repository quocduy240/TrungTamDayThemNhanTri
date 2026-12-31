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

describe('4-Photo Editorial Rollout Registry (Complete 12/12 Batches: A-01..F-10)', () => {
  it('completes all 12 batches (A-01..F-10) with 60/60 articles and 240/240 unique photos (100%)', () => {
    const stats = getArticlePhotoRolloutStats();
    expect(stats.completedArticles).toBe(60);
    expect(stats.completedPhotos).toBe(240);
    expect(stats.totalArticles).toBe(60);
    expect(stats.targetPhotos).toBe(240);
    expect(stats.completedBatches).toBe(12);
    expect(stats.totalBatches).toBe(12);
    expect(stats.percentComplete).toBe(100);
    expect(stats.centerRealPhotosCount).toBeGreaterThanOrEqual(22);

    const expectedBatches: Array<[number, string[]]> = [
      [1, ['A-01', 'A-02', 'A-03', 'A-04', 'A-05']],
      [2, ['A-06', 'A-07', 'A-08', 'A-09', 'A-10']],
      [3, ['B-01', 'B-02', 'B-03', 'B-04', 'B-05']],
      [4, ['B-06', 'B-07', 'B-08', 'B-09', 'B-10']],
      [5, ['C-01', 'C-02', 'C-03', 'C-04', 'C-05']],
      [6, ['C-06', 'C-07', 'C-08', 'C-09', 'C-10']],
      [7, ['D-01', 'D-02', 'D-03', 'D-04', 'D-05']],
      [8, ['D-06', 'D-07', 'D-08', 'D-09', 'D-10']],
      [9, ['E-01', 'E-02', 'E-03', 'E-04', 'E-05']],
      [10, ['E-06', 'E-07', 'E-08', 'E-09', 'E-10']],
      [11, ['F-01', 'F-02', 'F-03', 'F-04', 'F-05']],
      [12, ['F-06', 'F-07', 'F-08', 'F-09', 'F-10']],
    ];
    for (const [batchNum, codes] of expectedBatches) {
      for (const code of codes) {
        const set = getArticlePhotoSet({ articleCode: code });
        expect(set).not.toBeNull();
        expect(set?.batchNumber).toBe(batchNum);
        expect(set?.inlinePhotos).toHaveLength(3);
      }
    }

    // Every single article in MASTER_60_ARTICLES must have a curated 4-photo set
    for (const article of MASTER_60_ARTICLES) {
      const set = getArticlePhotoSet({
        articleCode: article.brandCoverCode,
        articleId: article.id,
        slug: article.slug,
      });
      expect(set).not.toBeNull();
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
      if (set.batchNumber <= 4) {
        const hasCenterPhoto = allFour.some(
          (p) =>
            p.isCenterRealPhoto &&
            (p.url.startsWith('/assets/aistudio/') ||
              p.url.startsWith('/assets/stem/') ||
              p.url.startsWith('/assets/activities/')),
        );
        expect(hasCenterPhoto).toBe(true);
      }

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

  it('splits every curated article HTML cleanly into >= 2 H2 sections for sequential inline figures', () => {
    for (const set of ALL_ARTICLE_PHOTO_SETS) {
      const article = MASTER_60_ARTICLES.find((a) => a.slug === set.slug);
      expect(article).toBeDefined();
      expect(article?.brandCoverCode).toBe(set.articleCode);

      const chunks = splitHtmlByH2Sections(article?.contentHtml || '');
      const maxHeading = chunks.reduce((m, c) => Math.max(m, c.headingIndex), 0);
      expect(maxHeading).toBeGreaterThanOrEqual(2);
    }
  });

  it('resolves curated 16:9 covers across all 12 batches (including F-06..F-10) while preserving explicit Admin R2 overrides and SVG fallback', () => {
    const artF06 = MASTER_60_ARTICLES.find((a) => a.brandCoverCode === 'F-06')!;
    const resolvedF06 = resolveArticleCoverDisplayUrl({
      coverImageUrl: artF06.coverImageUrl,
      coverR2Key: artF06.coverR2Key,
      coverCode: artF06.brandCoverCode,
      slug: artF06.slug,
      pillar: artF06.pillar,
    });
    expect(resolvedF06.primaryUrl).toContain('https://images.unsplash.com/photo-');
    expect(resolvedF06.secondaryFallbackUrl).toMatch(/^\/assets\//);
    expect(resolvedF06.fallbackUrl).toMatch(/^\/api\/v1\/media\/articles\/F-06-.*\.svg$/);

    const artF10 = MASTER_60_ARTICLES.find((a) => a.brandCoverCode === 'F-10')!;
    const resolvedF10 = resolveArticleCoverDisplayUrl({
      coverImageUrl: artF10.coverImageUrl,
      coverR2Key: artF10.coverR2Key,
      coverCode: artF10.brandCoverCode,
      slug: artF10.slug,
      pillar: artF10.pillar,
    });
    expect(resolvedF10.primaryUrl).toContain('https://images.unsplash.com/photo-');
    expect(resolvedF10.secondaryFallbackUrl).toMatch(/^\/assets\//);
    expect(resolvedF10.fallbackUrl).toMatch(/^\/api\/v1\/media\/articles\/F-10-.*\.svg$/);

    // Explicit Admin upload (?v=timestamp) must override curated stock cover
    const resolvedAdminOverride = resolveArticleCoverDisplayUrl({
      coverImageUrl: `${artF10.coverImageUrl}?v=1735555555`,
      coverR2Key: artF10.coverR2Key,
      coverCode: artF10.brandCoverCode,
      slug: artF10.slug,
      pillar: artF10.pillar,
    });
    expect(resolvedAdminOverride.primaryUrl).toBe(`${artF10.coverImageUrl}?v=1735555555`);
  });
});
