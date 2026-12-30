import React, { Suspense, lazy, useEffect, useState } from 'react';
import { sanitizeSafeUrl } from '../lib/bannerUrlUtils';
import { sanitizeRichHtml } from '../lib/contentStudioEngine';
import { splitArticleHtmlForInlineImage } from '../lib/brandGalleryConfig';
import { getArticleMediaSlot } from '../lib/articleMediaRegistry';
import {
  getArticlePhotoSet,
  splitHtmlByH2Sections,
  type ArticleInlinePhoto,
} from '../lib/articlePhotoSets';
import type { ArticleEmbedStatsContext } from '../lib/articleEmbedParser';
import type {
  CoursePackage,
  DynamicTokensPayload,
  EditorialArticle,
  EducationLevelVisibilityConfig,
  SiteConfig,
} from '../types';
import { ArticleMidCroEmbed } from './ArticleMidCroEmbed';
import type { MiniExamRoadmapClaimPayload } from './MiniExamEmbedWidget';

const ArticleDynamicEmbedRenderer = lazy(() =>
  import('./ArticleDynamicEmbedRenderer').then((m) => ({
    default: m.ArticleDynamicEmbedRenderer,
  })),
);

const EDITORIAL_PROSE_CLASS =
  'text-[15px] leading-relaxed text-slate-800 [&_h1]:my-3 [&_h1]:text-2xl [&_h1]:font-extrabold [&_h2]:mt-6 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#0F2942] [&_h3]:my-2 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2.5 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6';

interface EditorialInlineFigureProps {
  figureNumber: 1 | 2 | 3;
  photo: ArticleInlinePhoto;
  svgFallbackUrl: string;
}

const EditorialInlineFigure: React.FC<EditorialInlineFigureProps> = ({
  figureNumber,
  photo,
  svgFallbackUrl,
}) => {
  const primarySafe = sanitizeSafeUrl(photo.url, true);
  const secondarySafe = sanitizeSafeUrl(photo.fallbackUrl, true);
  const svgSafe = sanitizeSafeUrl(svgFallbackUrl, true);

  const [src, setSrc] = useState(primarySafe || secondarySafe || svgSafe);
  const [step, setStep] = useState(0);

  useEffect(() => {
    setSrc(primarySafe || secondarySafe || svgSafe);
    setStep(0);
  }, [primarySafe, secondarySafe, svgSafe]);

  const handleError = () => {
    if (step === 0 && secondarySafe && src !== secondarySafe) {
      setStep(1);
      setSrc(secondarySafe);
      return;
    }
    if (step < 2 && svgSafe && src !== svgSafe) {
      setStep(2);
      setSrc(svgSafe);
    }
  };

  if (!src) return null;

  return (
    <figure className="my-6 space-y-2">
      <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-[#0F2942]">
        <img
          src={src}
          alt={photo.alt}
          width={1200}
          height={675}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleError}
          className="h-full w-full object-cover"
        />
      </div>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-0.5 text-xs leading-relaxed text-slate-600">
        <span className="italic">
          <strong className="not-italic font-bold text-[#0F2942]">Hình {figureNumber}</strong>
          {' · '}
          {photo.caption}
        </span>
        <span className="shrink-0 text-[11px] font-medium text-slate-400">
          {photo.sourceLabel}
        </span>
      </figcaption>
    </figure>
  );
};

export interface ArticleEditorialBodyProps {
  article: EditorialArticle;
  courses?: CoursePackage[];
  dynamicTokens?: DynamicTokensPayload;
  levelVisibility?: EducationLevelVisibilityConfig;
  stats?: ArticleEmbedStatsContext;
  siteConfig?: Partial<SiteConfig>;
  onSelectCourse: (courseId?: string, linkedModule?: string) => void;
  onOpenDiagnosticQuiz: () => void;
  onClaimMiniExamRoadmap: (payload: MiniExamRoadmapClaimPayload) => void;
}

/**
 * Renders the Knowledge Library article body with:
 * - Deterministic H2 section splitting
 * - 3 contextual 16:9 editorial `<figure>` photos interleaved after H2 #1, H2 #2, H2 #3
 *   when the article has a curated 4-photo set (Batches 1..12)
 * - Context-aware mid-article CRO embed cleanly positioned between section 2 and section 3
 * - Graceful legacy fallback (`beforeHtml` / `afterHtml`) for articles not yet migrated
 */
export const ArticleEditorialBody: React.FC<ArticleEditorialBodyProps> = ({
  article,
  courses,
  dynamicTokens,
  levelVisibility,
  stats,
  siteConfig,
  onSelectCourse,
  onOpenDiagnosticQuiz,
  onClaimMiniExamRoadmap,
}) => {
  const cleanHtml = sanitizeRichHtml(article.contentHtml || '');
  const photoSet = getArticlePhotoSet({
    articleCode: article.brandCoverCode,
    articleId: article.id,
    slug: article.slug,
    coverImageUrl: article.coverImageUrl,
    coverR2Key: article.coverR2Key,
  });
  const mediaSlot = getArticleMediaSlot({
    articleId: article.id,
    slug: article.slug,
    orderNum: article.orderNum,
  });
  const svgFallbackUrl =
    mediaSlot?.svgFallbackUrl || '/assets/activities/classroom_review.webp';

  const resolvedStats: ArticleEmbedStatsContext = {
    activeStudents: stats?.activeStudents ?? dynamicTokens?.stats?.active_students,
    teachersCount: stats?.teachersCount ?? dynamicTokens?.stats?.teachers_count,
    groupSizeMax: stats?.groupSizeMax ?? dynamicTokens?.stats?.group_size_max,
    examSetsCount: stats?.examSetsCount ?? dynamicTokens?.stats?.exam_sets_count,
    lessonPrepsCount: stats?.lessonPrepsCount ?? dynamicTokens?.stats?.lesson_preps_count,
  };

  const renderHtmlChunk = (htmlChunk: string, key: string) => {
    if (!htmlChunk.trim()) return null;
    return (
      <Suspense
        key={key}
        fallback={
          <div
            className={EDITORIAL_PROSE_CLASS}
            dangerouslySetInnerHTML={{ __html: htmlChunk }}
          />
        }
      >
        <ArticleDynamicEmbedRenderer
          html={htmlChunk}
          proseClassName={EDITORIAL_PROSE_CLASS}
          slug={article.slug}
          courses={courses}
          levelVisibility={levelVisibility}
          stats={resolvedStats}
          siteConfig={siteConfig}
          onSelectCourse={onSelectCourse}
          onOpenDiagnosticQuiz={onOpenDiagnosticQuiz}
          onClaimMiniExamRoadmap={onClaimMiniExamRoadmap}
        />
      </Suspense>
    );
  };

  // Curated 4-photo editorial layout (Cover + 3 inline H2 contextual figures)
  if (photoSet) {
    const sections = splitHtmlByH2Sections(cleanHtml);
    const maxHeading = sections.reduce(
      (max, sec) => (sec.headingIndex > max ? sec.headingIndex : max),
      0,
    );
    const midCroAfterHeading = maxHeading >= 2 ? 2 : maxHeading;
    const inlineByHeading = new Map<number, { photo: ArticleInlinePhoto; figNum: 1 | 2 | 3 }>();
    photoSet.inlinePhotos.forEach((photo, idx) => {
      const targetHeading = Math.min(photo.afterHeadingIndex, Math.max(1, maxHeading));
      inlineByHeading.set(targetHeading, {
        photo,
        figNum: (idx + 1) as 1 | 2 | 3,
      });
    });

    const renderedFigNums = new Set<number>();

    return (
      <div className="mt-6">
        {sections.map((section, idx) => {
          const matched = inlineByHeading.get(section.headingIndex);
          if (matched) renderedFigNums.add(matched.figNum);
          const showCroAfter = section.headingIndex === midCroAfterHeading;
          return (
            <React.Fragment key={`sec-${section.headingIndex}-${idx}`}>
              {renderHtmlChunk(section.html, `chunk-${section.headingIndex}-${idx}`)}
              {matched && (
                <EditorialInlineFigure
                  figureNumber={matched.figNum}
                  photo={matched.photo}
                  svgFallbackUrl={svgFallbackUrl}
                />
              )}
              {showCroAfter && (
                <ArticleMidCroEmbed
                  article={article}
                  courses={courses}
                  dynamicTokens={dynamicTokens}
                  siteConfig={siteConfig}
                  onJumpToTarget={onSelectCourse}
                  onClaimMiniExamRoadmap={onClaimMiniExamRoadmap}
                />
              )}
            </React.Fragment>
          );
        })}
        {photoSet.inlinePhotos.map((photo, idx) => {
          const figNum = (idx + 1) as 1 | 2 | 3;
          if (renderedFigNums.has(figNum)) return null;
          return (
            <EditorialInlineFigure
              key={`extra-fig-${figNum}`}
              figureNumber={figNum}
              photo={photo}
              svgFallbackUrl={svgFallbackUrl}
            />
          );
        })}
      </div>
    );
  }

  // Legacy layout for articles not yet migrated into a 4-photo batch
  const { beforeHtml, afterHtml } = splitArticleHtmlForInlineImage(cleanHtml);
  return (
    <div className="mt-6">
      {renderHtmlChunk(beforeHtml, 'legacy-before')}
      <ArticleMidCroEmbed
        article={article}
        courses={courses}
        dynamicTokens={dynamicTokens}
        siteConfig={siteConfig}
        onJumpToTarget={onSelectCourse}
        onClaimMiniExamRoadmap={onClaimMiniExamRoadmap}
      />
      {afterHtml && renderHtmlChunk(afterHtml, 'legacy-after')}
    </div>
  );
};
