import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  MessageSquareHeart,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { sanitizeSafeUrl } from '../lib/contentStudioEngine';

export interface ShowcaseGalleryItem {
  id: string;
  url: string;
  title: string;
  caption: string;
}

interface SoanTraBaiShowcaseProps {
  seasonTheme: SeasonVisualTheme;
  gallery: ShowcaseGalleryItem[];
  zaloUrl: string;
  onOpenTimetable: () => void;
  onOpenParentPortal: () => void;
}

interface ProcessStepSpec {
  step: string;
  shortLabel: string;
  title: string;
  desc: string;
  imageUrl: string;
  imageCaptionTitle: string;
  imageCaptionDetail: string;
  highlights: string[];
  ctaLabel: string;
  ctaAction: 'ZALO' | 'TIMETABLE' | 'PARENT_PORTAL' | 'COURSES';
  icon: React.FC<{ className?: string }>;
}

const PROCESS_STEPS: ProcessStepSpec[] = [
  {
    step: '01',
    shortLabel: 'Đầu vào & Xếp lớp',
    title: 'Đánh giá đầu vào & Xếp lớp đúng năng lực',
    desc: 'Phân nhóm theo lớp trường (THCS Lý Thường Kiệt, Nguyễn Trãi, Bình Khánh, THSP...) và trình độ thực tế.',
    imageUrl: '/assets/activities/classroom_review.jpg',
    imageCaptionTitle: 'Phân nhóm sát chương trình từng trường tại Long Xuyên',
    imageCaptionDetail:
      'Học sinh được kiểm tra kiến thức nền trước khi xếp nhóm để học đúng tốc độ, không bị ngợp và tiến bộ đều đặn.',
    highlights: [
      'Phân nhóm theo lớp trường: Lý Thường Kiệt, Nguyễn Trãi, Bình Khánh, THSP...',
      'Kiểm tra đánh giá năng lực đầu vào hoàn toàn miễn phí',
      'Sĩ số gọn giúp thầy cô quan sát và nhắc nhở từng em',
    ],
    ctaLabel: 'Đăng ký đánh giá đầu vào',
    ctaAction: 'ZALO',
    icon: ClipboardCheck,
  },
  {
    step: '02',
    shortLabel: 'TKB & Google Calendar',
    title: 'Lập Thời khóa biểu cá nhân & Đồng bộ Google Calendar',
    desc: 'Khớp lịch Sáng/Chiều/Tối tránh xung đột, tự động bố trí ca tối 17h30–19h00 học bù khi trùng lịch Thể dục.',
    imageUrl: '/assets/activities/math_geometry.jpg',
    imageCaptionTitle: 'Lịch học khoa học — Không lo trùng tiết hay hụt bài',
    imageCaptionDetail:
      'Hệ thống tự đối chiếu lịch chính khóa Sáng/Chiều tại trường, nhắc lịch qua Google Calendar và linh hoạt ca tối 17h30–19h00.',
    highlights: [
      'Khớp lịch Sáng / Chiều / Tối tránh xung đột với trường chính khóa',
      'Tự động xếp ca tối 17h30–19h00 học bù khi trùng lịch Thể dục',
      'Đồng bộ 1 chạm sang Google Calendar cho phụ huynh & học sinh',
    ],
    ctaLabel: 'Xem Thời khóa biểu mẫu',
    ctaAction: 'TIMETABLE',
    icon: CalendarCheck2,
  },
  {
    step: '03',
    shortLabel: 'Giảng dạy & Trả bài',
    title: 'Giảng dạy bộ môn + Ca Trả bài & Soạn bài hằng ngày',
    desc: 'Thầy cô chuyên môn đứng lớp giảng bài mới; giáo viên quản nhiệm kiểm tra bài cũ và hướng dẫn làm bài tập.',
    imageUrl: '/assets/activities/primary_tutoring.jpg',
    imageCaptionTitle: 'Mô hình 2 lớp thầy cô: Chuyên môn vững + Quản nhiệm sát sao',
    imageCaptionDetail:
      'Mỗi buổi học đều có ca soạn bài, kiểm tra bài cũ và hoàn thành bài tập tại trung tâm để các em nắm chắc bài ngay trong ngày.',
    highlights: [
      'Thầy cô chuyên môn đứng lớp giảng sâu trọng tâm kiến thức mới',
      'Giáo viên quản nhiệm kiểm tra bài cũ & dò bài từng nhóm nhỏ',
      'Hướng dẫn làm bài tập tại chỗ, không để tồn đọng bài về nhà',
    ],
    ctaLabel: 'Xem khóa học & học phí',
    ctaAction: 'COURSES',
    icon: BookOpenCheck,
  },
  {
    step: '04',
    shortLabel: 'Học bạ & Báo cáo Zalo',
    title: 'Chụp bài kiểm tra phân tích AI & Báo cáo Zalo định kỳ',
    desc: 'Tải bài kiểm tra lên Học bạ Online, hệ thống tự động đối chiếu lỗi sai và gửi báo cáo tiến bộ cho phụ huynh.',
    imageUrl: '/assets/activities/parent_connection.jpg',
    imageCaptionTitle: 'Phụ huynh nắm rõ từng điểm mạnh và lỗi cần khắc phục của con',
    imageCaptionDetail:
      'Lưu trữ trọn bộ bài kiểm tra trên Học bạ Online, phân tích điểm yếu theo chuyên đề và gửi báo cáo định kỳ qua Zalo.',
    highlights: [
      'Chụp bài kiểm tra trực tiếp lên Học bạ Online mọi lúc, mọi nơi',
      'Đối chiếu lỗi sai chi tiết để giáo viên kèm bù đúng chỗ hổng',
      'Báo cáo tiến bộ định kỳ gửi trực tiếp đến Zalo phụ huynh',
    ],
    ctaLabel: 'Mở Học bạ Online',
    ctaAction: 'PARENT_PORTAL',
    icon: MessageSquareHeart,
  },
];

export const SoanTraBaiShowcase: React.FC<SoanTraBaiShowcaseProps> = ({
  seasonTheme,
  gallery,
  zaloUrl,
  onOpenTimetable,
  onOpenParentPortal,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(false);

  useEffect(() => {
    if (!autoCycle) return;
    const t = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % PROCESS_STEPS.length);
    }, 5500);
    return () => window.clearInterval(t);
  }, [autoCycle]);

  const current = PROCESS_STEPS[activeIdx];
  const CurrentIcon = current.icon;

  const handleCta = (action: ProcessStepSpec['ctaAction']) => {
    if (action === 'TIMETABLE') {
      onOpenTimetable();
      return;
    }
    if (action === 'PARENT_PORTAL') {
      onOpenParentPortal();
      return;
    }
    if (action === 'COURSES') {
      document.getElementById('khoa-hoc')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (/^https?:\/\//i.test(zaloUrl)) {
      const link = document.createElement('a');
      link.href = zaloUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    }
  };

  return (
    <section
      id="quy-trinh"
      className={`scroll-mt-20 ${seasonTheme.surfaceTintClass} border-y ${seasonTheme.cardBorderClass} py-14 sm:py-20 relative overflow-hidden`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div className="max-w-2xl">
            <p
              className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider"
              style={{ color: seasonTheme.accentPrimaryHex }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Quy trình Soạn bài · Trả bài chuẩn mực tại Nhân Trí</span>
            </p>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-slate-950 mt-2 leading-tight">
              Soạn bài, trả bài và theo sát tiến bộ từng ngày
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-600 mt-2 leading-relaxed">
              Chọn từng bước bên dưới để xem cách thầy cô Nhân Trí đồng hành cùng học sinh và phụ huynh mỗi ngày.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setAutoCycle((prev) => !prev)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-xs font-bold text-slate-700 self-start md:self-auto cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            {autoCycle ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoCycle ? 'Đang trình chiếu tự động' : 'Trình chiếu tự động 4 bước'}</span>
          </button>
        </div>

        {/* Interactive 4-Step Connected Timeline Selector + Spotlight Stage */}
        <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Column: 4 Interactive Step Cards */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            {PROCESS_STEPS.map((item, idx) => {
              const isActive = idx === activeIdx;
              const StepIcon = item.icon;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    setAutoCycle(false);
                  }}
                  aria-pressed={isActive}
                  className={`group w-full text-left rounded-2xl p-4 sm:p-5 border transition-all duration-200 cursor-pointer ${
                    isActive
                      ? `${seasonTheme.stepActiveRingClass}`
                      : 'bg-white/90 border-slate-200/90 hover:bg-white hover:border-slate-300 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl font-mono-num text-sm font-extrabold flex items-center justify-center shrink-0 transition-transform duration-200 ${
                        isActive
                          ? `${seasonTheme.stepNumberBgClass} scale-105 shadow-sm`
                          : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200'
                      }`}
                    >
                      {item.step}.
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-950 leading-snug">
                          {item.title}
                        </h3>
                        <StepIcon
                          className={`w-4 h-4 shrink-0 transition-colors ${
                            isActive ? seasonTheme.accentTextClass : 'text-slate-400'
                          }`}
                        />
                      </div>
                      <p className="text-xs sm:text-[13px] text-slate-600 mt-1.5 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Rich Animated Visual Spotlight with Annotated Photo & Callouts */}
          <div className="lg:col-span-7 flex flex-col">
            <div
              key={current.step}
              className="nt-step-stage-enter flex-1 bg-white rounded-2xl border border-slate-200/90 shadow-lg shadow-slate-900/5 overflow-hidden flex flex-col"
            >
              {/* Photo Stage with Visual Caption Overlay */}
              <div className="relative aspect-[16/10] sm:aspect-[16/9] bg-slate-900 overflow-hidden">
                <img
                  src={sanitizeSafeUrl(current.imageUrl, true) || '/assets/activities/classroom_review.jpg'}
                  alt={current.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (target.dataset.fallbackApplied === '1') return;
                    target.dataset.fallbackApplied = '1';
                    target.src = '/assets/activities/classroom_review.jpg';
                  }}
                  className="w-full h-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                />
                {/* Top-left floating step numeral */}
                <div className="absolute top-4 left-4 flex items-center gap-2 bg-slate-950/80 backdrop-blur-sm text-white px-3.5 py-1.5 rounded-xl border border-white/15">
                  <CurrentIcon className="w-4 h-4 text-amber-300" />
                  <span className="font-mono-num text-xs font-extrabold">Bước {current.step}</span>
                  <span className="text-white/40">·</span>
                  <span className="text-xs font-semibold text-white/95">{current.shortLabel}</span>
                </div>

                {/* Bottom Caption Scrim */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-transparent pt-14 pb-5 px-5 sm:px-6 text-white">
                  <p className="text-base sm:text-lg font-extrabold leading-snug">
                    {current.imageCaptionTitle}
                  </p>
                  <p className="text-xs sm:text-[13px] text-slate-200 mt-1 leading-relaxed">
                    {current.imageCaptionDetail}
                  </p>
                </div>
              </div>

              {/* Structured Pedagogical Details & Direct Action */}
              <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                <ul className="space-y-2.5">
                  {current.highlights.map((hl, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <CheckCircle2
                        className="w-4 h-4 mt-0.5 shrink-0"
                        style={{ color: seasonTheme.accentPrimaryHex }}
                      />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    {PROCESS_STEPS.map((s, idx) => (
                      <button
                        key={s.step}
                        type="button"
                        onClick={() => setActiveIdx(idx)}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          idx === activeIdx ? 'w-7' : 'w-2 bg-slate-200 hover:bg-slate-300'
                        }`}
                        style={
                          idx === activeIdx
                            ? { backgroundColor: seasonTheme.accentPrimaryHex }
                            : undefined
                        }
                        aria-label={`Bước ${s.step}`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCta(current.ctaAction)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold rounded-xl shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${seasonTheme.buttonPrimaryClass}`}
                  >
                    <span>{current.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Authentic Center Photo Strip below the 4-step visual module */}
        {gallery.length > 1 && (
          <div className="mt-12 sm:mt-14 pt-10 border-t border-slate-200/80">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
              <p className="text-xs sm:text-sm font-extrabold tracking-wide text-slate-800">
                Khoảnh khắc thực tế tại lớp học Nhân Trí Long Xuyên
              </p>
              <span className="text-xs text-slate-500">
                Cơ sở 1 · Cơ sở 2 · Hình ảnh ghi nhận trực tiếp tại lớp
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
              {gallery.slice(1, 5).map((photo) => (
                <figure
                  key={photo.id}
                  className="group flex flex-col bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:border-slate-300"
                >
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img
                      src={sanitizeSafeUrl(photo.url, true) || '/assets/activities/classroom_review.jpg'}
                      alt={photo.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <figcaption className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-1.5">
                    <p className="text-sm font-bold text-slate-950 leading-snug line-clamp-1">
                      {photo.title}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                      {photo.caption}
                    </p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
