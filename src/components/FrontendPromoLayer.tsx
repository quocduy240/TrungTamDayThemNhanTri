import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Calendar, Megaphone, Search, X } from 'lucide-react';
import {
  DEFAULT_EDITORIAL_ARTICLES,
  isBannerVisibleNow,
  sanitizeRichHtml,
  sanitizeSafeUrl,
} from '../lib/contentStudioEngine';
import { autoSelectContextualImageForArticle } from '../lib/activityImageGallery';
import { resolveDynamicTokens } from '../lib/dynamicTokensEngine';
import { fetchArticleBySlug, fetchArticleSummaries } from '../lib/api';
import {
  getCrossInsertConfigForArticle,
  splitArticleHtmlForInlineImage,
} from '../lib/brandGalleryConfig';
import { BrandedArticleImage } from './BrandedArticleImage';
import type {
  BannerPlacement,
  DynamicTokensPayload,
  EditorialArticle,
  FrontendMode,
  PromoBanner,
} from '../types';
import { Gdpt2018FrontendTranscriptLookup } from './Gdpt2018ScorebookPanel';

const ARTICLE_PILLARS: Array<{ id: 1 | 2 | 3 | 4 | 5 | 6; code: string; shortName: string }> = [
  { id: 1, code: 'A', shortName: '1. Triết lý & Cai màn hình' },
  { id: 2, code: 'B', shortName: '2. Nền tảng & Bán trú' },
  { id: 3, code: 'C', shortName: '3. Bộ môn & Luyện thi' },
  { id: 4, code: 'D', shortName: '4. Chuyển đổi số & AI' },
  { id: 5, code: 'E', shortName: '5. Văn hóa & Gia đình' },
  { id: 6, code: 'F', shortName: '6. Học liệu & Công nghệ Độc bản' },
];

export interface FrontendBannerSlotProps {
  banners: PromoBanner[];
  placement: BannerPlacement;
  mode: FrontendMode;
  onNavigateAnchor?: (href: string) => void;
}

const POPUP_DISMISS_PREFIX = 'nhantri_popup_dismissed_v1_';

export const FrontendBannerSlot: React.FC<FrontendBannerSlotProps> = ({
  banners,
  placement,
  mode,
  onNavigateAnchor,
}) => {
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const matchingBanners = useMemo(() => {
    return (banners || [])
      .filter((b) => b.placement === placement && isBannerVisibleNow(b, mode))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }, [banners, placement, mode]);

  useEffect(() => {
    if (placement !== 'POPUP') return;
    try {
      const hidden: string[] = [];
      for (const b of matchingBanners) {
        if (window.sessionStorage.getItem(`${POPUP_DISMISS_PREFIX}${b.id}`) === '1') {
          hidden.push(b.id);
        }
      }
      setDismissedIds(hidden);
    } catch {
      // Ignore storage access errors in restricted frames
    }
  }, [matchingBanners, placement]);

  const visibleBanners = matchingBanners.filter((b) => !dismissedIds.includes(b.id));
  if (visibleBanners.length === 0) return null;

  const dismissBanner = (id: string) => {
    setDismissedIds((prev) => [...prev, id]);
    if (placement === 'POPUP') {
      try {
        window.sessionStorage.setItem(`${POPUP_DISMISS_PREFIX}${id}`, '1');
      } catch {
        // Ignore storage errors
      }
    }
  };

  const handleCtaClick = (banner: PromoBanner) => {
    const safeHref = sanitizeSafeUrl(banner.ctaHref, false);
    if (!safeHref) return;
    if (placement === 'POPUP') dismissBanner(banner.id);
    if (safeHref.startsWith('#')) {
      if (onNavigateAnchor) {
        onNavigateAnchor(safeHref);
      } else {
        const target = document.getElementById(safeHref.slice(1));
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (safeHref.startsWith('/')) {
      if (onNavigateAnchor) {
        onNavigateAnchor(safeHref);
        return;
      }
      window.history.pushState({}, '', safeHref);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = safeHref;
    if (/^https?:\/\//i.test(safeHref)) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  // 1. TOP_BAR placement
  if (placement === 'TOP_BAR') {
    const top = visibleBanners[0];
    return (
      <div
        className="relative w-full px-4 py-2.5 text-xs shadow-sm sm:px-6"
        style={{
          background: `linear-gradient(90deg, ${top.bgStart}, ${top.bgEnd})`,
          color: top.textColor,
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Megaphone className="h-4 w-4 shrink-0" style={{ color: top.accentColor }} />
            <span
              className="font-extrabold uppercase tracking-wider"
              style={{ color: top.accentColor }}
            >
              {top.kicker}
            </span>
            <span className="hidden opacity-40 sm:inline">|</span>
            <span className="font-semibold">{top.headline}</span>
          </div>
          <div className="flex items-center gap-2">
            {top.ctaLabel && (
              <button
                type="button"
                onClick={() => handleCtaClick(top)}
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:opacity-95"
                style={{ backgroundColor: top.accentColor }}
              >
                {top.ctaLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissBanner(top.id)}
              aria-label="Ẩn thông báo"
              className="flex h-7 w-7 items-center justify-center rounded-md opacity-75 hover:bg-white/15 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. POPUP placement
  if (placement === 'POPUP') {
    const pop = visibleBanners[0];
    const safeImg = sanitizeSafeUrl(pop.imageUrl || '', true);
    return (
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label={pop.headline}
      >
        <div
          className={`relative w-full max-w-2xl overflow-hidden rounded-2xl p-6 shadow-2xl sm:p-8 ${
            pop.borderStyle === 'FESTIVE' ? 'ring-2 ring-amber-300' : 'border border-white/20'
          }`}
          style={{
            background: `linear-gradient(135deg, ${pop.bgStart}, ${pop.bgEnd})`,
            color: pop.textColor,
          }}
        >
          {safeImg && pop.layoutStyle === 'FULL_BG' && (
            <>
              <img src={safeImg} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div
                className="absolute inset-0 bg-slate-950"
                style={{ opacity: pop.overlayOpacity }}
              />
            </>
          )}
          <button
            type="button"
            onClick={() => dismissBanner(pop.id)}
            aria-label="Đóng thông báo nổi"
            className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-xl bg-black/25 text-white transition hover:bg-black/45"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="relative z-10 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
            <div className={safeImg && pop.layoutStyle === 'SPLIT_IMAGE' ? 'md:col-span-7' : 'md:col-span-12 text-center'}>
              <p
                className="text-xs font-extrabold uppercase tracking-widest"
                style={{ color: pop.accentColor }}
              >
                {pop.kicker}
              </p>
              <h3 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">
                {pop.headline}
              </h3>
              <p className="mt-3 text-sm leading-relaxed opacity-90">{pop.subheadline}</p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                {pop.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => handleCtaClick(pop)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-md transition hover:opacity-95"
                    style={{ backgroundColor: pop.accentColor }}
                  >
                    {pop.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissBanner(pop.id)}
                  className="min-h-[44px] rounded-xl border border-white/30 px-4 py-2.5 text-xs font-bold text-white/90 hover:bg-white/10"
                >
                  Để sau
                </button>
              </div>
            </div>
            {safeImg && pop.layoutStyle === 'SPLIT_IMAGE' && (
              <div className="md:col-span-5">
                <img
                  src={safeImg}
                  alt={pop.headline}
                  className="h-52 w-full rounded-xl border border-white/25 object-cover shadow-lg"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. HERO_SPOTLIGHT & MID_PAGE cards
  return (
    <div className="space-y-4">
      {visibleBanners.slice(0, 2).map((b) => {
        const safeImg = sanitizeSafeUrl(b.imageUrl || '', true);
        const isSplit = Boolean(safeImg && b.layoutStyle === 'SPLIT_IMAGE');
        const isCentered = b.textAlign === 'center' && !isSplit;
        return (
          <section
            key={b.id}
            className={`relative overflow-hidden rounded-2xl p-6 shadow-lg sm:p-8 ${
              b.borderStyle === 'FESTIVE'
                ? 'ring-2 ring-amber-300/80'
                : b.borderStyle === 'CLEAN'
                ? 'border border-white/20'
                : ''
            }`}
            style={{
              background: `linear-gradient(135deg, ${b.bgStart}, ${b.bgEnd})`,
              color: b.textColor,
            }}
          >
            {safeImg && b.layoutStyle === 'FULL_BG' && (
              <>
                <img src={safeImg} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <div
                  className="absolute inset-0 bg-slate-950"
                  style={{ opacity: b.overlayOpacity }}
                />
              </>
            )}

            <div
              className={`relative z-10 grid grid-cols-1 items-center gap-6 ${
                isSplit ? 'md:grid-cols-12' : ''
              }`}
            >
              <div
                className={`${isSplit ? 'md:col-span-7' : ''} ${
                  isCentered ? 'mx-auto max-w-3xl text-center' : 'text-left'
                }`}
              >
                <p
                  className="text-xs font-extrabold uppercase tracking-widest"
                  style={{ color: b.accentColor }}
                >
                  {b.kicker}
                </p>
                <h3
                  className="mt-2 font-extrabold leading-tight"
                  style={{ fontSize: `${Math.round(24 * (b.fontSizeScale || 1))}px` }}
                >
                  {b.headline}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed opacity-90 sm:text-base">
                  {b.subheadline}
                </p>
                {b.ctaLabel && (
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => handleCtaClick(b)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-sm transition hover:opacity-95"
                      style={{ backgroundColor: b.accentColor }}
                    >
                      {b.ctaLabel}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
              {isSplit && safeImg && (
                <div className="md:col-span-5">
                  <img
                    src={safeImg}
                    alt={b.headline}
                    className="h-52 w-full rounded-xl border border-white/25 object-cover shadow-md sm:h-60"
                  />
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export interface FrontendEditorialFeedProps {
  articles: EditorialArticle[];
  totalArticlesCount?: number;
  dynamicTokens?: DynamicTokensPayload;
  onJumpToTarget?: (courseId?: string, linkedModule?: string) => void;
}

export const FrontendEditorialFeed: React.FC<FrontendEditorialFeedProps> = ({
  articles,
  totalArticlesCount,
  dynamicTokens,
  onJumpToTarget,
}) => {
  const [activeArticle, setActiveArticle] = useState<EditorialArticle | null>(null);
  const [loadingArticleDetail, setLoadingArticleDetail] = useState(false);
  const [articleDetailError, setArticleDetailError] = useState<string | null>(null);
  const [catalogArticles, setCatalogArticles] = useState<EditorialArticle[] | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [selectedPillar, setSelectedPillar] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(9);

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
    async (art: EditorialArticle) => {
      setArticleDetailError(null);
      setActiveArticle(art);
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
            title: dynamicTokens ? resolveDynamicTokens(full.title, dynamicTokens, false) : full.title,
            excerpt: dynamicTokens
              ? resolveDynamicTokens(full.excerpt, dynamicTokens, false)
              : full.excerpt,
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
        title: dynamicTokens ? resolveDynamicTokens(art.title, dynamicTokens, false) : art.title,
        excerpt: dynamicTokens ? resolveDynamicTokens(art.excerpt, dynamicTokens, false) : art.excerpt,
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

  return (
    <div className="space-y-8">
      {/* Cổng Tra cứu Điểm số & Học bạ Chuẩn GDPT 2018 (Lớp 6–12) */}
      <Gdpt2018FrontendTranscriptLookup layoutVariant="HORIZONTAL_BAR" />

      {published.length > 0 && (
        <section className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold tracking-wide text-blue-800">
                Hệ sinh thái {effectiveTotalCount} bài viết chuẩn thương hiệu · Tự động đồng bộ học phí &amp; lịch học
              </p>
              <h3 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
                Thư viện Kiến thức &amp; Bản tin Trung tâm Nhân Trí
              </h3>
            </div>

            <div className="relative w-full lg:w-80 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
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
                className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-700"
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
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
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
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  selectedPillar === p.id
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {p.code} · {p.shortName}
                {catalogArticles ? ` (${pillarCounts[p.id] || 0})` : ''}
              </button>
            ))}
          </div>

          {loadingCatalog && shownArticles.length === 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-72 rounded-2xl border border-slate-200 bg-slate-100/80 animate-pulse"
                />
              ))}
            </div>
          ) : shownArticles.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Không tìm thấy bài viết nào khớp với từ khóa &quot;{searchQuery}&quot;.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6">
                {shownArticles.map((art) => (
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
                      categoryLabel={art.category}
                      variant="card"
                      compact
                      className="aspect-[16/10]"
                    />
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-bold text-blue-800">{art.category}</span>
                          <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                            <Calendar className="h-3.5 w-3.5" />
                            {new Date(art.publishedAt || art.updatedAt).toLocaleDateString('vi-VN')}
                            {art.readTimeMinutes ? ` · ${art.readTimeMinutes} phút` : ''}
                          </span>
                        </div>
                        <h4 className="mt-2 line-clamp-2 text-base font-extrabold text-slate-950 leading-snug group-hover:text-blue-900 transition-colors">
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
                ))}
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
                    className="px-6 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-900 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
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
                      {activeArticle.category}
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
                    onClick={() => {
                      setActiveArticle(null);
                      setArticleDetailError(null);
                      setLoadingArticleDetail(false);
                    }}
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
                    return (
                      <div className="mt-6">
                        <div
                          className={proseClass}
                          dangerouslySetInnerHTML={{ __html: beforeHtml }}
                        />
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
                            setActiveArticle(null);
                            onJumpToTarget?.(cid, linkedMod);
                          }}
                        />
                        {afterHtml && (
                          <div
                            className={proseClass}
                            dangerouslySetInnerHTML={{ __html: afterHtml }}
                          />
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
                              setActiveArticle(null);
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
    </div>
  );
};

