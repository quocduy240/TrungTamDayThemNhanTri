import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import type { CoursePackage, SiteConfig, Teacher } from '../types';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { sanitizeSafeUrl } from '../lib/contentStudioEngine';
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
  const isScrollableRail = courses.length > 3;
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
    setActiveCardIdx(Math.min(Math.max(0, approxIdx), Math.max(0, courses.length - 1)));
  };

  useEffect(() => {
    if (!isScrollableRail) return;
    syncScrollState();
    const el = railRef.current;
    if (!el) return;
    const onResize = () => syncScrollState();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isScrollableRail, courses.length]);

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
    <div className="space-y-8">
      {/* Header Row with Optional Horizontal Carousel Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p
            className="text-xs font-extrabold tracking-wide"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            3 Cấp học chuẩn GDPT 2018 · Tiểu học (1–5) · THCS (6–9) · THPT (10–12)
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-1">
            Các gói khóa học tại Trung Tâm Nhân Trí
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-4 justify-between md:justify-end">
          <p className="text-sm text-slate-600 max-w-md">
            Chọn đúng lộ trình theo cấp học. Dự toán học phí minh bạch trong 30 giây và đặt lịch học thử miễn phí.
          </p>

          {isScrollableRail && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono-num text-xs font-semibold text-slate-500 hidden sm:inline">
                Vuốt ngang · {courses.length} gói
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

      {courses.length === 0 ? (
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
                    courses.length === 1
                      ? 'grid-cols-1 max-w-2xl mx-auto'
                      : courses.length === 2
                        ? 'grid-cols-1 md:grid-cols-2'
                        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                  }`
            }
          >
            {courses.map((course) => {
              const matchedTeachers = getMatchedTeachersForCourse(course, teachers);
              return (
                <article
                  key={course.id}
                  className={`group flex flex-col justify-between bg-white border border-slate-200/90 rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/8 hover:border-slate-300 ${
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
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span
                          className="font-bold"
                          style={{ color: seasonTheme.accentPrimaryHex }}
                        >
                          {course.grades}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Ưu đãi năm -{siteConfig.annualDiscountPercent}%</span>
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
                            {course.billingModel === 'PER_SUBJECT' ? '/ môn / tháng' : '/ tháng'}
                          </span>
                        </div>
                        {course.boardingAddonPrice && (
                          <p className="text-xs text-slate-600 mt-1 font-mono-num">
                            Bán trú cơm nước: +{formatVnd(course.boardingAddonPrice)} · Đưa rước: +
                            {formatVnd(course.shuttleAddonPrice || 0)}
                          </p>
                        )}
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
                        <p>
                          <strong className="text-slate-700">Nội dung:</strong> {course.subjects.join(' · ')}
                        </p>
                        {matchedTeachers.length > 0 && (
                          <p>
                            <strong className="text-slate-700">Đội ngũ phụ trách:</strong>{' '}
                            {matchedTeachers.join(' · ')}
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
                      <span>Đăng ký học thử &amp; Tính học phí</span>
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
              {courses.map((c, idx) => (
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
