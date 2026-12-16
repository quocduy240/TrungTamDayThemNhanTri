import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import type { CoursePackage, SiteConfig, Teacher } from '../types';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { sanitizeSafeUrl } from '../lib/bannerUrlUtils';
import { formatVnd } from '../lib/api';
import { InlineEditable } from './InlineEditable';

interface CoursePackagesShowcaseProps {
  courses: CoursePackage[];
  teachers?: Teacher[];
  siteConfig: SiteConfig;
  hotlineDigits: string;
  seasonTheme: SeasonVisualTheme;
  isEditingActive: boolean;
  onQuickSaveCourse: (course: CoursePackage) => void;
  onOpenCourseModal: (course: CoursePackage) => void;
}

function getMatchedTeachersForCourse(course: CoursePackage, teachers?: Teacher[]): string[] {
  if (!teachers || teachers.length === 0) return [];
  const matches = teachers.filter((t) => {
    const grades = t.teachableGrades || [];
    const subj = (t.subjects || []).join(' ').toLowerCase();
    if (course.level === 'CAP_1') {
      return (
        grades.some((g) => g >= 1 && g <= 5) ||
        subj.includes('tiểu học') ||
        subj.includes('rèn chữ')
      );
    }
    if (course.level === 'CAP_2') {
      return (
        t.teacherGroup === 'SUBJECT' &&
        (grades.length === 0 || grades.some((g) => g >= 6 && g <= 9))
      );
    }
    return (
      t.teacherGroup === 'SUBJECT' &&
      (grades.some((g) => g >= 10 && g <= 12) || subj.includes('thpt'))
    );
  });
  return matches.slice(0, 4).map((t) => `${t.shortName || t.name} (${t.subjects[0] || 'Bộ môn'})`);
}

/**
 * Full-width responsive Course Packages showcase.
 * - Stretches cleanly across the viewport (max-w-[1600px])
 * - When <= 3 courses: balanced full-width responsive grid (1 / 2 / 3 columns)
 * - When > 3 courses: smooth snap horizontal scrollable track with Left/Right controls & dot indicators
 */
export const CoursePackagesShowcase: React.FC<CoursePackagesShowcaseProps> = ({
  courses,
  teachers,
  siteConfig,
  hotlineDigits,
  seasonTheme,
  isEditingActive,
  onQuickSaveCourse,
  onOpenCourseModal,
}) => {
  const [categoryTab, setCategoryTab] = useState<'ALL' | 'VAN_HOA' | 'STEM_DOC_BAN'>('ALL');

  const sortedCourses = [...courses].sort(
    (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
  );
  const vanHoaCourses = sortedCourses.filter((c) => c.category !== 'STEM_DOC_BAN');
  const stemCourses = sortedCourses.filter((c) => c.category === 'STEM_DOC_BAN');
  const displayedCourses =
    categoryTab === 'VAN_HOA'
      ? vanHoaCourses
      : categoryTab === 'STEM_DOC_BAN'
        ? stemCourses
        : sortedCourses;

  const isScrollableRail = displayedCourses.length > 3;
  const railRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(isScrollableRail);
  const [activeCardIdx, setActiveCardIdx] = useState(0);

  const syncScrollState = () => {
    const el = railRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
    const cardWidth = el.firstElementChild?.getBoundingClientRect().width || 360;
    const approxIdx = Math.round(el.scrollLeft / Math.max(1, cardWidth + 24));
    setActiveCardIdx(Math.min(Math.max(0, approxIdx), Math.max(0, displayedCourses.length - 1)));
  };

  useEffect(() => {
    if (railRef.current) {
      railRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
    setActiveCardIdx(0);
    if (!isScrollableRail) return;
    syncScrollState();
    const el = railRef.current;
    if (!el) return;
    const onResize = () => syncScrollState();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isScrollableRail, displayedCourses.length, categoryTab]);

  const scrollByCards = (direction: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const step = (firstCard?.offsetWidth || 380) + 24;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const scrollToCard = (idx: number) => {
    const el = railRef.current;
    if (!el) return;
    const target = el.children[idx] as HTMLElement | undefined;
    if (target) {
      el.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-7">
      {/* Header Row with Category Segmented Tabs & Optional Horizontal Carousel Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p
            className="text-xs font-extrabold tracking-wide"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            {vanHoaCourses.length} Cấp học Văn hóa (Thông tư 29 &amp; GDPT 2018) · {stemCourses.length} Khóa Công nghệ STEM Độc bản
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-1">
            Các gói khóa học tại Trung Tâm Nhân Trí
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 justify-between lg:justify-end">
          <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setCategoryTab('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                categoryTab === 'ALL'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Tất cả ({sortedCourses.length})
            </button>
            <button
              type="button"
              onClick={() => setCategoryTab('VAN_HOA')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                categoryTab === 'VAN_HOA'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Văn hóa ({vanHoaCourses.length})
            </button>
            {stemCourses.length > 0 && (
              <button
                type="button"
                onClick={() => setCategoryTab('STEM_DOC_BAN')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  categoryTab === 'STEM_DOC_BAN'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'text-blue-900 hover:bg-white'
                }`}
              >
                Công nghệ STEM Độc bản ({stemCourses.length})
              </button>
            )}
          </div>

          {isScrollableRail && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono-num text-xs font-semibold text-slate-500 hidden sm:inline">
                Vuốt ngang · {displayedCourses.length} gói
              </span>
              <button
                type="button"
                onClick={() => scrollByCards(-1)}
                disabled={!canScrollLeft}
                aria-label="Cuộn sang trái"
                className="w-10 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 inline-flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollByCards(1)}
                disabled={!canScrollRight}
                aria-label="Cuộn sang phải"
                className="w-10 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 inline-flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {displayedCourses.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <p className="text-base font-bold text-slate-900">
            Trung tâm đang cập nhật lịch chiêu sinh các khối lớp mới
          </p>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Quý Phụ huynh và Học sinh vui lòng liên hệ trực tiếp Zalo {siteConfig.hotlineZalo} để được tư vấn lộ trình phù hợp.
          </p>
          <a
            href={sanitizeSafeUrl(siteConfig.zaloUrl, false) || `tel:${hotlineDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg"
          >
            <Phone className="w-4 h-4" />
            <span>Nhắn Zalo {siteConfig.hotlineZalo}</span>
          </a>
        </div>
      ) : (
        <>
          <div
            ref={railRef}
            onScroll={isScrollableRail ? syncScrollState : undefined}
            className={
              isScrollableRail
                ? 'flex gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-3 no-scrollbar'
                : `grid gap-6 xl:gap-7 ${
                    displayedCourses.length === 1
                      ? 'grid-cols-1 max-w-2xl mx-auto'
                      : displayedCourses.length === 2
                        ? 'grid-cols-1 md:grid-cols-2 max-w-5xl mx-auto'
                        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                  }`
            }
          >
            {displayedCourses.map((course) => {
              const matchedTeachers = getMatchedTeachersForCourse(course, teachers);
              const isStem = course.category === 'STEM_DOC_BAN';
              return (
                <article
                  key={course.id}
                  id={`course-card-${course.id}`}
                  className={`group flex flex-col justify-between bg-white border rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/8 ${
                    isStem
                      ? 'border-blue-200/90 hover:border-blue-400'
                      : 'border-slate-200/90 hover:border-slate-300'
                  } ${
                    isScrollableRail
                      ? 'w-[86vw] sm:w-[370px] lg:w-[calc((100%-3rem)/3)] xl:w-[calc((100%-3.5rem)/3.25)] shrink-0 snap-start'
                      : ''
                  }`}
                >
                  <div>
                    <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden border-b border-slate-100">
                      <img
                        src={sanitizeSafeUrl(course.imageUrl, true) || '/assets/activities/classroom_review.jpg'}
                        alt={course.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (target.dataset.fallbackApplied === '1') return;
                          target.dataset.fallbackApplied = '1';
                          target.src = '/assets/activities/classroom_review.jpg';
                        }}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>

                    <div className="p-6 space-y-4">
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span
                          className="font-bold"
                          style={{ color: isStem ? '#1E3A8A' : seasonTheme.accentPrimaryHex }}
                        >
                          {isStem ? 'Công nghệ STEM Độc bản' : course.grades}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{isStem ? course.grades : `Nhóm tối đa ${course.maxGroupSize || 7} HS`}</span>
                        {(course.annualDiscountPercent ?? siteConfig.annualDiscountPercent) > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Ưu đãi năm -{course.annualDiscountPercent ?? siteConfig.annualDiscountPercent}%
                            </span>
                          </>
                        )}
                      </div>

                      <InlineEditable
                        as="h3"
                        value={course.title}
                        editMode={isEditingActive}
                        onSave={(val) => onQuickSaveCourse({ ...course, title: val })}
                        className="text-lg sm:text-xl font-extrabold text-slate-950 block leading-snug"
                      />

                      <div className="pb-4 border-b border-slate-100">
                        <div className="flex items-baseline gap-1.5">
                          <InlineEditable
                            value={String(course.monthlyPrice)}
                            inputType="number"
                            editMode={isEditingActive}
                            displayFormatter={(v) => formatVnd(Number(v) || 0)}
                            onSave={(val) =>
                              onQuickSaveCourse({
                                ...course,
                                monthlyPrice: Math.max(0, Number(val) || course.monthlyPrice),
                              })
                            }
                            className="font-mono-num text-2xl sm:text-[26px] font-extrabold text-slate-950"
                          />
                          <span className="text-xs text-slate-500">
                            {course.unitLabel || (course.billingModel === 'PER_SUBJECT' ? '/ môn / tháng' : '/ tháng')}
                          </span>
                        </div>
                        {(course.boardingAddonPrice || course.shuttleAddonPrice) ? (
                          <p className="text-xs text-slate-600 mt-1 font-mono-num">
                            {course.boardingAddonPrice
                              ? `Bán trú cơm nước: +${formatVnd(course.boardingAddonPrice)}`
                              : ''}
                            {course.boardingAddonPrice && course.shuttleAddonPrice ? ' · ' : ''}
                            {course.shuttleAddonPrice
                              ? `Đưa rước: +${formatVnd(course.shuttleAddonPrice)}`
                              : ''}
                          </p>
                        ) : null}
                        {course.badgeNote ? (
                          <p className="text-xs text-blue-800 font-medium mt-1">{course.badgeNote}</p>
                        ) : isStem && !course.boardingAddonPrice && !course.shuttleAddonPrice ? (
                          <p className="text-xs text-blue-800 font-medium mt-1">
                            Nhóm tối đa {course.maxGroupSize || 7} HS · Có sản phẩm lưu Digital Portfolio
                          </p>
                        ) : null}
                      </div>

                      <ul className="space-y-2.5 text-sm text-slate-700">
                        {course.highlights.map((h, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <Check
                              className="w-4 h-4 shrink-0 mt-0.5"
                              style={{ color: seasonTheme.accentPrimaryHex }}
                            />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="pt-2 space-y-1 text-xs text-slate-500 border-t border-slate-100">
                        {course.subjects.length > 0 && (
                          <p>
                            <strong className="text-slate-700">Nội dung:</strong> {course.subjects.join(' · ')}
                          </p>
                        )}
                        {(course.teacherSummary?.trim() || matchedTeachers.length > 0) && (
                          <p>
                            <strong className="text-slate-700">Đội ngũ phụ trách:</strong>{' '}
                            {course.teacherSummary?.trim() || matchedTeachers.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-6 pb-6">
                    <button
                      type="button"
                      onClick={() => onOpenCourseModal(course)}
                      className={`w-full py-3 px-4 text-sm font-bold rounded-xl shadow-sm transition-all cursor-pointer inline-flex items-center justify-center gap-2 ${seasonTheme.buttonPrimaryClass}`}
                    >
                      <span>{course.ctaLabel?.trim() || 'Đăng ký học thử & Tính học phí'}</span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Horizontal Scroll Indicator Dots when > 3 courses */}
          {isScrollableRail && (
            <div className="flex items-center justify-center gap-2 pt-1">
              {displayedCourses.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => scrollToCard(idx)}
                  aria-label={`Xem gói ${c.title}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === activeCardIdx ? 'w-8' : 'w-2 bg-slate-300 hover:bg-slate-400'
                  }`}
                  style={
                    idx === activeCardIdx
                      ? { backgroundColor: seasonTheme.accentPrimaryHex }
                      : undefined
                  }
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
