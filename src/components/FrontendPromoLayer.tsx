import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Calendar, Search, X } from 'lucide-react';
import {
  DEFAULT_EDITORIAL_ARTICLES,
  sanitizeRichHtml,
} from '../lib/contentStudioEngine';
import { sanitizeSafeUrl } from '../lib/bannerUrlUtils';
import { autoSelectContextualImageForArticle } from '../lib/activityImageGallery';
import { resolveDynamicTokens } from '../lib/dynamicTokensEngine';
import { fetchArticleBySlug, fetchArticleSummaries } from '../lib/api';
import {
  getCrossInsertConfigForArticle,
  splitArticleHtmlForInlineImage,
} from '../lib/brandGalleryConfig';
import { BrandedArticleImage } from './BrandedArticleImage';
import {
  stripRawEmbedShortcodes,
  type ArticleEmbedStatsContext,
} from '../lib/articleEmbedParser';
import type {
  CoursePackage,
  DynamicTokensPayload,
  EditorialArticle,
  EducationLevelVisibilityConfig,
  SiteConfig,
} from '../types';
import type { MiniExamRoadmapClaimPayload } from './MiniExamEmbedWidget';
export { FrontendBannerSlot, type FrontendBannerSlotProps } from './FrontendBannerSlot';

const Gdpt2018FrontendTranscriptLookup = lazy(() =>
  import('./Gdpt2018ScorebookPanel').then((m) => ({
    default: m.Gdpt2018FrontendTranscriptLookup,
  })),
);
const ArticleDynamicEmbedRenderer = lazy(() =>
  import('./ArticleDynamicEmbedRenderer').then((m) => ({
    default: m.ArticleDynamicEmbedRenderer,
  })),
);

const ARTICLE_PILLARS: Array<{ id: 1 | 2 | 3 | 4 | 5 | 6; code: string; label: string }> = [
  { id: 1, code: 'A', label: 'Triết lý & Cai màn hình' },
  { id: 2, code: 'B', label: 'Nền tảng & Bán trú' },
  { id: 3, code: 'C', label: 'Bộ môn & Luyện thi' },
  { id: 4, code: 'D', label: 'Chuyển đổi số & AI' },
  { id: 5, code: 'E', label: 'Văn hóa & Gia đình' },
  { id: 6, code: 'F', label: 'Học liệu & Công nghệ Độc bản' },
];

function formatArticleCategoryLabel(category: string): string {
  return String(category || '')
    .replace(/^\d+\.\s*/, '')
    .trim();
}


export interface FrontendEditorialFeedProps {
  articles: EditorialArticle[];
  totalArticlesCount?: number;
  dynamicTokens?: DynamicTokensPayload;
  courses?: CoursePackage[];
  levelVisibility?: EducationLevelVisibilityConfig;
  stats?: ArticleEmbedStatsContext;
  siteConfig?: Partial<SiteConfig>;
  initialArticleSlug?: string | null;
  onJumpToTarget?: (courseId?: string, linkedModule?: string) => void;
  onOpenDiagnosticQuiz?: () => void;
  onClaimMiniExamRoadmap?: (payload: MiniExamRoadmapClaimPayload) => void;
}

export const FrontendEditorialFeed: React.FC<FrontendEditorialFeedProps> = ({
  articles,
  totalArticlesCount,
  dynamicTokens,
  courses,
  levelVisibility,
  stats,
  siteConfig,
  initialArticleSlug,
  onJumpToTarget,
  onOpenDiagnosticQuiz,
  onClaimMiniExamRoadmap,
}) => {
  const [activeArticle, setActiveArticle] = useState<EditorialArticle | null>(null);
  const [loadingArticleDetail, setLoadingArticleDetail] = useState(false);
  const [articleDetailError, setArticleDetailError] = useState<string | null>(null);
  const [catalogArticles, setCatalogArticles] = useState<EditorialArticle[] | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [selectedPillar, setSelectedPillar] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(9);
  const deepLinkConsumedRef = React.useRef<string | null>(null);

  const closeArticleModal = useCallback(() => {
    setActiveArticle(null);
    setArticleDetailError(null);
    setLoadingArticleDetail(false);
    if (
      typeof window !== 'undefined' &&
      /^\/bai-viet\/[^/]+/i.test(window.location.pathname)
    ) {
      window.history.pushState(null, '', '/');
    }
  }, []);

  const ensureFullCatalogLoaded = useCallback(async () => {
    if (catalogArticles || loadingCatalog) return;
    setLoadingCatalog(true);
    try {
      const res = await fetchArticleSummaries();
      if (res.articles.length > 0) {
        setCatalogArticles(res.articles);
      }
    } catch {
      // Keep bootstrap summaries if network fetch fails
    } finally {
      setLoadingCatalog(false);
    }
  }, [catalogArticles, loadingCatalog]);

  const handleOpenArticle = useCallback(
    async (art: EditorialArticle, syncUrl = true) => {
      setArticleDetailError(null);
      setActiveArticle(art);
      if (
        syncUrl &&
        art.slug &&
        typeof window !== 'undefined' &&
        window.location.pathname !== `/bai-viet/${encodeURIComponent(art.slug)}`
      ) {
        window.history.pushState(null, '', `/bai-viet/${encodeURIComponent(art.slug)}`);
      }
      if (art.contentHtml && !art.isSummaryOnly) {
        setLoadingArticleDetail(false);
        return;
      }
      setLoadingArticleDetail(true);
      try {
        const full = await fetchArticleBySlug(art.slug || art.id);
        setActiveArticle((prev) => {
          if (!prev || (prev.slug !== art.slug && prev.id !== art.id)) return prev;
          return {
            ...prev,
            ...full,
            coverImageUrl: prev.coverImageUrl || full.coverImageUrl,
            title: stripRawEmbedShortcodes(
              dynamicTokens ? resolveDynamicTokens(full.title, dynamicTokens, false) : full.title,
            ),
            excerpt: stripRawEmbedShortcodes(
              dynamicTokens ? resolveDynamicTokens(full.excerpt, dynamicTokens, false) : full.excerpt,
            ),
            contentHtml:
              dynamicTokens && full.contentHtml
                ? resolveDynamicTokens(full.contentHtml, dynamicTokens, true)
                : full.contentHtml || '',
            linkedModule:
              full.linkedModule && dynamicTokens
                ? resolveDynamicTokens(full.linkedModule, dynamicTokens, false)
                : full.linkedModule,
            isSummaryOnly: false,
          };
        });
      } catch (err) {
        setArticleDetailError(
          err instanceof Error
            ? err.message
            : 'Không thể tải nội dung đầy đủ bài viết. Vui lòng thử lại.',
        );
      } finally {
        setLoadingArticleDetail(false);
      }
    },
    [dynamicTokens],
  );

  useEffect(() => {
    const slug = (initialArticleSlug || '').trim();
    if (!slug || deepLinkConsumedRef.current === slug) return;
    deepLinkConsumedRef.current = slug;
    const match = (articles || []).find((a) => a.slug === slug);
    const placeholder: EditorialArticle = match || {
      id: slug,
      slug,
      title: 'Đang tải bài viết...',
      excerpt: '',
      contentHtml: '',
      category: 'Cẩm nang Nhân Trí',
      authorName: 'Trung Tâm Nhân Trí',
      featured: false,
      status: 'PUBLISHED',
      updatedAt: new Date().toISOString(),
      isSummaryOnly: true,
    };
    void handleOpenArticle(placeholder, false);
  }, [initialArticleSlug, articles, handleOpenArticle]);

  const published = useMemo(() => {
    const baseSource =
      catalogArticles && catalogArticles.length > 0
        ? catalogArticles
        : articles && articles.length > 0
          ? articles
          : DEFAULT_EDITORIAL_ARTICLES;
    const onlyPublished = baseSource.filter((a) => a.status === 'PUBLISHED');

    const usedCovers: string[] = [];
    return onlyPublished.map((art) => {
      const explicitCover = sanitizeSafeUrl(art.coverImageUrl || '', true);
      const coverUrl =
        explicitCover ||
        autoSelectContextualImageForArticle({
          title: art.title,
          excerpt: art.excerpt,
          category: art.category,
          seed: art.id,
          existingUrls: usedCovers,
        }).url;
      usedCovers.push(coverUrl);
      return {
        ...art,
        coverImageUrl: coverUrl,
        title: stripRawEmbedShortcodes(
          dynamicTokens ? resolveDynamicTokens(art.title, dynamicTokens, false) : art.title,
        ),
        excerpt: stripRawEmbedShortcodes(
          dynamicTokens ? resolveDynamicTokens(art.excerpt, dynamicTokens, false) : art.excerpt,
        ),
        contentHtml:
          art.contentHtml && dynamicTokens
            ? resolveDynamicTokens(art.contentHtml, dynamicTokens, true)
            : art.contentHtml,
        linkedModule:
          art.linkedModule && dynamicTokens
            ? resolveDynamicTokens(art.linkedModule, dynamicTokens, false)
            : art.linkedModule,
      };
    });
  }, [articles, catalogArticles, dynamicTokens]);

  const effectiveTotalCount = Math.max(totalArticlesCount || 0, published.length);

  const pillarCounts = useMemo(() => {
    const counts: Record<number, number> = { 0: effectiveTotalCount };
    for (const p of ARTICLE_PILLARS) {
      counts[p.id] = published.filter((a) => a.pillar === p.id).length;
    }
    return counts;
  }, [published, effectiveTotalCount]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return published.filter((a) => {
      if (selectedPillar > 0 && a.pillar !== selectedPillar) return false;
      if (!q) return true;
      return `${a.title} ${a.excerpt} ${a.category} ${a.brandCoverCode || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [published, selectedPillar, searchQuery]);

  const shownArticles = filteredArticles.slice(0, visibleCount);
  const hasMoreToShow =
    filteredArticles.length > shownArticles.length ||
    (!catalogArticles && effectiveTotalCount > published.length);
  const isWaitingForCatalogFilter =
    loadingCatalog && shownArticles.length === 0;
  const activePillarMeta = ARTICLE_PILLARS.find((p) => p.id === selectedPillar);

  return (
    <div className="space-y-8">
      {published.length > 0 && (
        <section className="space-y-5">
          {/* Compact Editorial Toolbar: Summary + Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
                Thư viện Kiến thức &amp; Bản tin Trung tâm Nhân Trí
              </h3>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
                {effectiveTotalCount} bài viết cẩm nang chuẩn thương hiệu · Tự động đồng bộ học phí &amp; lịch học
              </p>
            </div>

            <div className="relative w-full lg:w-80 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => {
                  void ensureFullCatalogLoaded();
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(9);
                  void ensureFullCatalogLoaded();
                }}
                placeholder="Tìm bài viết (Thông tư 29, Arduino, lớp 10...)"
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-700 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* 6-Pillar Segmented Navigation */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setSelectedPillar(0);
                setVisibleCount(9);
              }}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                selectedPillar === 0
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Tất cả ({pillarCounts[0] || 0})
            </button>
            {ARTICLE_PILLARS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedPillar(p.id);
                  setVisibleCount(12);
                  void ensureFullCatalogLoaded();
                }}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  selectedPillar === p.id
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {p.id}. {p.label}
                {catalogArticles ? ` (${pillarCounts[p.id] || 0})` : ''}
              </button>
            ))}
          </div>

          {isWaitingForCatalogFilter ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-80 rounded-2xl border border-slate-200 bg-slate-100/80 animate-pulse"
                />
              ))}
            </div>
          ) : shownArticles.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                {searchQuery.trim()
                  ? `Không tìm thấy bài viết nào khớp với từ khóa "${searchQuery.trim()}".`
                  : `Chưa có bài viết nào trong chuyên mục "${activePillarMeta?.label || 'đã chọn'}".`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedPillar(0);
                  setSearchQuery('');
                  setVisibleCount(9);
                }}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                Xem tất cả bài viết
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6">
                {shownArticles.map((art) => {
                  const cleanCategory = formatArticleCategoryLabel(art.category);
                  return (
                    <article
                      key={art.id}
                      onClick={() => {
                        void handleOpenArticle(art);
                      }}
                      className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg"
                    >
                      <BrandedArticleImage
                        imageUrl={art.coverImageUrl}
                        coverR2Key={art.coverR2Key}
                        title={art.title}
                        pillar={art.pillar}
                        coverCode={art.brandCoverCode}
                        categoryLabel={cleanCategory}
                        variant="card"
                        compact
                        className="aspect-[16/10]"
                      />
                      <div className="flex flex-1 flex-col justify-between p-5">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="truncate font-bold text-blue-800">{cleanCategory}</span>
                            <span className="inline-flex items-center gap-1 tabular-nums shrink-0 text-[11px]">
                              <Calendar className="h-3.5 w-3.5 shrink-0" />
                              {new Date(art.publishedAt || art.updatedAt).toLocaleDateString('vi-VN')}
                              {art.readTimeMinutes ? ` · ${art.readTimeMinutes} phút` : ''}
                            </span>
                          </div>
                          <h4 className="mt-2.5 line-clamp-2 text-base font-extrabold text-slate-950 leading-snug group-hover:text-blue-900 transition-colors">
                            {art.title}
                          </h4>
                          {art.excerpt && (
                            <p className="mt-2 line-clamp-3 text-sm text-slate-600 leading-relaxed">
                              {art.excerpt}
                            </p>
                          )}
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold text-blue-800">
                          <span>Đọc bài viết đầy đủ</span>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {hasMoreToShow && (
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={loadingCatalog}
                    onClick={() => {
                      void ensureFullCatalogLoaded();
                      setVisibleCount((c) => c + 12);
                    }}
                    className="min-h-[42px] px-6 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-900 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                  >
                    {loadingCatalog
                      ? 'Đang tải danh mục bài viết...'
                      : `Xem thêm bài viết (${shownArticles.length} / ${selectedPillar === 0 && !searchQuery.trim() ? effectiveTotalCount : filteredArticles.length})`}
                  </button>
                </div>
              )}
            </>
          )}

          {/* Article Reader Modal */}
          {activeArticle && (
            <div
              className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reader-article-title"
            >
              <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-blue-800">
                      {activeArticle.brandCoverCode ? `${activeArticle.brandCoverCode} · ` : ''}
                      {formatArticleCategoryLabel(activeArticle.category)}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Đăng bởi {activeArticle.authorName} ·{' '}
                      {new Date(
                        activeArticle.publishedAt || activeArticle.updatedAt,
                      ).toLocaleDateString('vi-VN')}
                      {activeArticle.readTimeMinutes
                        ? ` · ${activeArticle.readTimeMinutes} phút đọc`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeArticleModal}
                    aria-label="Đóng bài viết"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-10">
                  <h2
                    id="reader-article-title"
                    className="text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl"
                  >
                    {activeArticle.title}
                  </h2>
                  {activeArticle.excerpt && (
                    <p className="mt-3 text-base font-medium text-slate-600">
                      {activeArticle.excerpt}
                    </p>
                  )}
                  <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
                    <BrandedArticleImage
                      imageUrl={activeArticle.coverImageUrl}
                      coverR2Key={activeArticle.coverR2Key}
                      title={activeArticle.title}
                      pillar={activeArticle.pillar}
                      coverCode={activeArticle.brandCoverCode}
                      categoryLabel={activeArticle.category}
                      variant="hero"
                      className="aspect-video"
                    />
                  </div>
                  {loadingArticleDetail ? (
                    <div className="mt-6 space-y-3.5" aria-busy="true" aria-label="Đang tải nội dung bài viết">
                      <div className="h-4 w-3/4 rounded bg-slate-200 animate-pulse" />
                      <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
                      <div className="h-4 w-11/12 rounded bg-slate-100 animate-pulse" />
                      <div className="h-4 w-5/6 rounded bg-slate-100 animate-pulse" />
                      <div className="h-24 w-full rounded-xl bg-slate-100 animate-pulse mt-4" />
                      <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
                      <div className="h-4 w-2/3 rounded bg-slate-100 animate-pulse" />
                    </div>
                  ) : articleDetailError ? (
                    <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex flex-wrap items-center justify-between gap-3">
                      <span>{articleDetailError}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void handleOpenArticle(activeArticle);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold cursor-pointer"
                      >
                        Thử tải lại
                      </button>
                    </div>
                  ) : (() => {
                    const cleanHtml = sanitizeRichHtml(activeArticle.contentHtml || '');
                    const { beforeHtml, afterHtml } = splitArticleHtmlForInlineImage(cleanHtml);
                    const crossSpec = getCrossInsertConfigForArticle(activeArticle);
                    const proseClass =
                      'text-[15px] leading-relaxed text-slate-800 [&_h1]:my-3 [&_h1]:text-2xl [&_h1]:font-extrabold [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#0F2942] [&_h3]:my-2 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2.5 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6';
                    const resolvedStats: ArticleEmbedStatsContext = {
                      activeStudents: stats?.activeStudents ?? dynamicTokens?.stats?.active_students,
                      teachersCount: stats?.teachersCount ?? dynamicTokens?.stats?.teachers_count,
                      groupSizeMax: stats?.groupSizeMax ?? dynamicTokens?.stats?.group_size_max,
                      examSetsCount: stats?.examSetsCount ?? dynamicTokens?.stats?.exam_sets_count,
                      lessonPrepsCount: stats?.lessonPrepsCount ?? dynamicTokens?.stats?.lesson_preps_count,
                    };
                    const handleEmbedCourseSelect = (courseId?: string, linkedModule?: string) => {
                      closeArticleModal();
                      onJumpToTarget?.(courseId || activeArticle.linkedCourseId, linkedModule || activeArticle.linkedModule);
                    };
                    const handleEmbedDiagnosticOpen = () => {
                      closeArticleModal();
                      if (onOpenDiagnosticQuiz) {
                        onOpenDiagnosticQuiz();
                      } else {
                        onJumpToTarget?.(activeArticle.linkedCourseId, 'Chẩn đoán năng lực 5 phút');
                      }
                    };
                    const handleEmbedMiniExamClaim = (payload: MiniExamRoadmapClaimPayload) => {
                      closeArticleModal();
                      if (onClaimMiniExamRoadmap) {
                        onClaimMiniExamRoadmap(payload);
                      } else {
                        onJumpToTarget?.(activeArticle.linkedCourseId, payload.summaryText);
                      }
                    };
                    return (
                      <div className="mt-6">
                        <Suspense
                          fallback={
                            <div
                              className={proseClass}
                              dangerouslySetInnerHTML={{ __html: beforeHtml }}
                            />
                          }
                        >
                          <ArticleDynamicEmbedRenderer
                            html={beforeHtml}
                            proseClassName={proseClass}
                            slug={activeArticle.slug}
                            courses={courses}
                            levelVisibility={levelVisibility}
                            stats={resolvedStats}
                            siteConfig={siteConfig}
                            onSelectCourse={handleEmbedCourseSelect}
                            onOpenDiagnosticQuiz={handleEmbedDiagnosticOpen}
                            onClaimMiniExamRoadmap={handleEmbedMiniExamClaim}
                          />
                        </Suspense>
                        <BrandedArticleImage
                          imageUrl={crossSpec.imageUrl}
                          fallbackUrl={crossSpec.fallbackUrl}
                          title={`${activeArticle.title} — ${crossSpec.label}`}
                          pillar={crossSpec.pillar}
                          categoryLabel={crossSpec.label}
                          variant="inline"
                          caption={crossSpec.caption}
                          microCtaLabel={crossSpec.ctaLabel}
                          onMicroCtaClick={() => {
                            const cid = activeArticle.linkedCourseId;
                            const linkedMod = activeArticle.linkedModule;
                            closeArticleModal();
                            onJumpToTarget?.(cid, linkedMod);
                          }}
                        />
                        {afterHtml && (
                          <Suspense
                            fallback={
                              <div
                                className={proseClass}
                                dangerouslySetInnerHTML={{ __html: afterHtml }}
                              />
                            }
                          >
                            <ArticleDynamicEmbedRenderer
                              html={afterHtml}
                              proseClassName={proseClass}
                              slug={activeArticle.slug}
                              courses={courses}
                              levelVisibility={levelVisibility}
                              stats={resolvedStats}
                              siteConfig={siteConfig}
                              onSelectCourse={handleEmbedCourseSelect}
                              onOpenDiagnosticQuiz={handleEmbedDiagnosticOpen}
                              onClaimMiniExamRoadmap={handleEmbedMiniExamClaim}
                            />
                          </Suspense>
                        )}
                      </div>
                    );
                  })()}

                  {/* Contextual Conversion Footer inside Reader */}
                  {(() => {
                    const mod = activeArticle.linkedModule || '';
                    const modLower = mod.toLowerCase();
                    const isLibrary =
                      modLower.includes('đề thi') ||
                      modLower.includes('bài soạn') ||
                      modLower.includes('kho đề') ||
                      modLower.includes('r2') ||
                      modLower.includes('library');
                    const isTeacher =
                      !isLibrary &&
                      (modLower.includes('đội ngũ') ||
                        modLower.includes('bộ lọc gv') ||
                        modLower.includes('lớp ngữ văn') ||
                        modLower.includes('lớp anh') ||
                        modLower.includes('lớp toán'));
                    const isPortal =
                      !isLibrary &&
                      (modLower.includes('cổng phụ huynh') ||
                        modLower.includes('cổng học sinh') ||
                        modLower.includes('học bạ'));
                    const primaryCtaLabel = isLibrary
                      ? 'Mở Kho Đề thi & Bài soạn'
                      : isTeacher
                        ? 'Xem Đội ngũ Giáo viên'
                        : isPortal
                          ? 'Mở Cổng Phụ huynh / Học bạ'
                          : 'Dự toán 30s & Học thử miễn phí';
                    return (
                      <div className="mt-8 rounded-2xl border border-blue-200 bg-blue-50/75 p-4 sm:p-5 space-y-3">
                        <div className="space-y-1">
                          <p className="text-xs font-extrabold text-blue-900 uppercase tracking-wide">
                            {mod
                              ? `Liên kết trực tiếp · ${mod}`
                              : 'Trải nghiệm thực tế tại Trung Tâm Nhân Trí'}
                          </p>
                          <p className="text-xs text-slate-700">
                            CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, P. Long Xuyên, An Giang · Hotline/Zalo Cô Mẫn: 0383.88.45.75
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              const cid = activeArticle.linkedCourseId;
                              const linkedMod = activeArticle.linkedModule;
                              closeArticleModal();
                              onJumpToTarget?.(cid, linkedMod);
                            }}
                            className="px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <span>{primaryCtaLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <a
                            href="https://zalo.me/0383884575"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2.5 rounded-xl border border-blue-300 bg-white hover:bg-blue-50 text-blue-950 text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5"
                          >
                            <span>Nhắn Zalo Cô Mẫn (0383.88.45.75)</span>
                          </a>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Cổng Tra cứu Điểm số & Học bạ Chuẩn GDPT 2018 (Lớp 6–12) */}
      <Suspense fallback={null}>
        <Gdpt2018FrontendTranscriptLookup layoutVariant="HORIZONTAL_BAR" />
      </Suspense>
    </div>
  );
};

