import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  CreditCard,
  DoorOpen,
  Flower2,
  GraduationCap,
  HeartHandshake,
  Leaf,
  MessageCircleHeart,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  SEASON_ORDER,
  SEASON_THEMES,
  type SeasonKey,
  type SeasonVisualTheme,
} from '../lib/seasonalThemeEngine';
import { ShareMenu } from './ShareMenu';

const SEASON_ICONS: Record<SeasonKey, React.FC<{ className?: string }>> = {
  SPRING: Flower2,
  SUMMER: Sun,
  AUTUMN: Leaf,
  WINTER: Snowflake,
};

const FALLBACK_ACTIVITY_IMAGE = '/assets/activities/classroom_review.jpg';

/**
 * Pure decorative seasonal vector motif matching HeroIntroCarousel so all 3
 * frontend modes share the exact same 4-season visual DNA.
 */
export const PortalSeasonalBackdropMotif: React.FC<{ theme: SeasonVisualTheme }> = ({ theme }) => {
  const [c1, c2] = theme.swatchColors;
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none select-none absolute -top-10 -right-10 w-64 h-64 sm:w-88 sm:h-88 opacity-[0.11]"
      viewBox="0 0 240 240"
      fill="none"
    >
      {theme.motifType === 'BLOSSOM' && (
        <g>
          <circle cx="120" cy="60" r="34" fill={c1} />
          <circle cx="176" cy="102" r="34" fill={c2} />
          <circle cx="154" cy="168" r="34" fill={c1} />
          <circle cx="86" cy="168" r="34" fill={c2} />
          <circle cx="64" cy="102" r="34" fill={c1} />
          <circle cx="120" cy="120" r="22" fill="#FDE047" />
        </g>
      )}
      {theme.motifType === 'SUNRAY' && (
        <g>
          <circle cx="120" cy="120" r="54" fill={c2} />
          <circle cx="120" cy="120" r="88" stroke={c1} strokeWidth="10" strokeDasharray="16 14" />
          <circle cx="120" cy="120" r="112" stroke={c2} strokeWidth="4" strokeDasharray="8 16" />
        </g>
      )}
      {theme.motifType === 'MAPLE' && (
        <g>
          <path
            d="M120 26L142 84L198 76L158 122L186 176L128 158L120 214L112 158L54 176L82 122L42 76L98 84L120 26Z"
            fill={c2}
          />
          <circle cx="120" cy="120" r="96" stroke={c1} strokeWidth="4" strokeDasharray="10 12" />
        </g>
      )}
      {theme.motifType === 'SNOWSTAR' && (
        <g stroke={c1} strokeWidth="8" strokeLinecap="round">
          <line x1="120" y1="24" x2="120" y2="216" />
          <line x1="24" y1="120" x2="216" y2="120" />
          <line x1="52" y1="52" x2="188" y2="188" />
          <line x1="188" y1="52" x2="52" y2="188" />
          <circle cx="120" cy="120" r="36" fill={c2} stroke="none" opacity="0.6" />
        </g>
      )}
    </svg>
  );
};

interface PortalSeasonalTopBarProps {
  seasonTheme: SeasonVisualTheme;
  activeSeason: SeasonKey;
  allowVisitorPreview: boolean;
  onPreviewSeason: (season: SeasonKey) => void;
  shareTitle: string;
  shareText: string;
  zaloUrl?: string;
}

export const PortalSeasonalTopBar: React.FC<PortalSeasonalTopBarProps> = ({
  seasonTheme,
  activeSeason,
  allowVisitorPreview,
  onPreviewSeason,
  shareTitle,
  shareText,
  zaloUrl,
}) => {
  const SeasonIcon = SEASON_ICONS[activeSeason];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <SeasonIcon className={`w-4 h-4 shrink-0 ${seasonTheme.accentTextClass}`} />
        <p className={`text-xs sm:text-[13px] font-bold ${seasonTheme.accentTextClass} truncate`}>
          {seasonTheme.nameVi} · <span className="font-medium text-slate-700">{seasonTheme.motto}</span>
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {allowVisitorPreview && (
          <div
            role="group"
            aria-label="Xem trước giao diện 4 mùa"
            className="inline-flex items-center bg-white/90 border border-slate-200/90 rounded-lg p-0.5 shadow-xs"
          >
            {SEASON_ORDER.map((sKey) => {
              const SIcon = SEASON_ICONS[sKey];
              const t = SEASON_THEMES[sKey];
              const isActive = sKey === activeSeason;
              return (
                <button
                  key={sKey}
                  type="button"
                  onClick={() => onPreviewSeason(sKey)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                  style={isActive ? { backgroundColor: t.accentPrimaryHex } : undefined}
                  title={`${t.nameVi} (${t.monthsHint})`}
                >
                  <SIcon className="w-3 h-3" />
                  <span>{t.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        <ShareMenu
          title={shareTitle}
          text={shareText}
          zaloUrl={zaloUrl}
          label="Chia sẻ"
          size="sm"
          align="right"
        />
      </div>
    </div>
  );
};

export interface PortalStageSlide {
  id: string;
  eyebrow: string;
  title: string;
  caption: string;
  imageUrl: string;
}

interface PortalVisualPhotoStageProps {
  slides: PortalStageSlide[];
  seasonTheme: SeasonVisualTheme;
  minHeightClass?: string;
}

/**
 * Animated auto-advancing editorial photo stage used inside Auth Gates and
 * Portal Hero banners with measured contrast scrim and dot indicators.
 */
export const PortalVisualPhotoStage: React.FC<PortalVisualPhotoStageProps> = ({
  slides,
  seasonTheme,
  minHeightClass = 'min-h-[260px] sm:min-h-[320px] lg:min-h-full',
}) => {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setIdx((prev) => (prev + 1) % slides.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [slides.length, paused]);

  const current = slides[idx % slides.length];
  if (!current) return null;

  return (
    <div
      className={`relative w-full h-full ${minHeightClass} bg-slate-900 overflow-hidden group`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <img
        key={current.imageUrl}
        src={current.imageUrl}
        alt={current.title}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={(e) => {
          const target = e.currentTarget;
          if (target.dataset.fallbackApplied === '1') return;
          target.dataset.fallbackApplied = '1';
          target.src = FALLBACK_ACTIVITY_IMAGE;
        }}
        className="nt-hero-slide-enter w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
      />

      {/* Measured contrast bottom scrim */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t ${seasonTheme.heroScrimClass} pt-20 pb-5 px-5 sm:px-6 text-white`}
      >
        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
          {current.eyebrow}
        </p>
        <p className="text-sm sm:text-base font-extrabold text-white mt-1 leading-snug">
          {current.title}
        </p>
        <p className="text-xs text-white/90 mt-1 leading-relaxed line-clamp-2">
          {current.caption}
        </p>

        {slides.length > 1 && (
          <div className="flex items-center gap-1.5 mt-3.5">
            {slides.map((s, i) => {
              const isActive = i === idx % slides.length;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setIdx(i)}
                  aria-label={`Xem hình ${i + 1}: ${s.title}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    isActive ? 'w-7 bg-amber-300' : 'w-2 bg-white/45 hover:bg-white/80'
                  }`}
                />
              );
            })}
            <span className="ml-auto font-mono-num text-[11px] font-semibold text-white/80">
              0{(idx % slides.length) + 1} / 0{slides.length}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

interface ParentPortalFeatureShowcaseProps {
  seasonTheme: SeasonVisualTheme;
  stats: {
    teachersCount: number;
    studentsCount: number;
    examsCount: number;
  };
  onJumpToAuth?: () => void;
  onQuickPreviewParent?: () => void;
  allowDemoPreview?: boolean;
}

/**
 * Photo-rich asymmetric Bento visual guide for the Parent Portal (?mode=PARENT),
 * matching the visual craft and warmth of the main landing page.
 */
export const ParentPortalFeatureShowcase: React.FC<ParentPortalFeatureShowcaseProps> = ({
  seasonTheme,
  stats,
  onJumpToAuth,
  onQuickPreviewParent,
  allowDemoPreview,
}) => {
  const journeySteps = [
    {
      num: '01',
      title: 'Đăng nhập 1 chạm',
      desc: 'Dùng SĐT Zalo + Mã PIN gia đình hoặc Gmail đã đăng ký với Trung tâm.',
      icon: ShieldCheck,
    },
    {
      num: '02',
      title: 'Xem Học bạ & Lịch học',
      desc: 'Chuyển nhanh giữa các con trong nhà, xem điểm số, ảnh bài thi và lịch chính khóa.',
      icon: Calendar,
    },
    {
      num: '03',
      title: 'VietQR & Đồng hành',
      desc: 'Quét mã học phí minh bạch, lưu lịch Google Calendar và nhắn trực tiếp Ban Học vụ.',
      icon: CreditCard,
    },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p
            className="text-xs font-extrabold tracking-wide uppercase flex items-center gap-1.5"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            <HeartHandshake className="w-4 h-4 shrink-0" />
            <span>Trải nghiệm Cổng Phụ huynh Nhân Trí</span>
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-1">
            Mọi thông tin học tập của con — minh bạch, kịp thời và giàu cảm xúc
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            Phụ huynh nắm trọn tiến độ học tập hằng ngày mà không cần gọi hỏi từng buổi: từ bảng điểm chuẩn GDPT 2018, lịch trả bài đến phiếu học phí VietQR rõ ràng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {allowDemoPreview && onQuickPreviewParent && (
            <button
              type="button"
              onClick={onQuickPreviewParent}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl shadow-sm transition-all cursor-pointer whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Xem thử Học bạ Phụ huynh</span>
            </button>
          )}
          {onJumpToAuth && (
            <button
              type="button"
              onClick={onJumpToAuth}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-white border border-slate-300 text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Đăng nhập ngay</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Asymmetric Photo-Driven Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Featured Large 7-col */}
        <article className="lg:col-span-7 group relative rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-900 min-h-[300px] sm:min-h-[340px] flex flex-col justify-end shadow-sm hover:shadow-xl transition-all duration-300">
          <img
            src="/assets/activities/parent_connection.jpg"
            alt="Phụ huynh theo dõi Học bạ Online cùng giáo viên Nhân Trí"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = FALLBACK_ACTIVITY_IMAGE;
            }}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/10" />
          <div className="relative z-10 p-5 sm:p-7 text-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <Award className="w-4 h-4 shrink-0" />
              <span>Học bạ Online Chuẩn GDPT 2018 · Cập nhật từng bài kiểm tra</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold leading-snug">
              Xem điểm chi tiết, ảnh bài thi và lời nhận xét tận tâm của thầy cô
            </h3>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-xl">
              Mỗi cột điểm thường xuyên, giữa kỳ, cuối kỳ đều có nhận xét cụ thể điểm mạnh — điểm cần rèn để cha mẹ cùng con ôn đúng trọng tâm, in hoặc lưu file Học bạ có logo Trung tâm bất cứ lúc nào.
            </p>
          </div>
        </article>

        {/* Card 2: 5-col */}
        <article className="lg:col-span-5 group bg-white rounded-2xl overflow-hidden border border-slate-200/90 flex flex-col shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
          <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 relative">
            <img
              src="/assets/activities/classroom_review.jpg"
              alt="Đồng bộ thời khóa biểu chính khóa và ca trả bài Nhân Trí"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = FALLBACK_ACTIVITY_IMAGE;
              }}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          </div>
          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-bold" style={{ color: seasonTheme.accentPrimaryHex }}>
                Thời khóa biểu 2 chiều · Google Calendar (.ics)
              </p>
              <h3 className="text-lg font-extrabold text-slate-950 leading-snug">
                Cảnh báo trùng lịch Thể dục &amp; tự động xếp ca tối bù
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Đối chiếu lịch chính khóa tại trường với lịch học tại Nhân Trí, bật nhắc lịch trước 10 phút để gia đình chủ động đưa đón con.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Đồng bộ Sáng · Chiều · Tối</span>
              <span className="font-mono-num font-bold text-slate-800">17h30 – 19h00</span>
            </div>
          </div>
        </article>

        {/* Card 3: 5-col */}
        <article className="lg:col-span-5 group bg-white rounded-2xl overflow-hidden border border-slate-200/90 flex flex-col shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
          <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
            <img
              src="/assets/activities/award_ceremony.jpg"
              alt="Biên nhận học phí VietQR minh bạch và ưu đãi nhiều con"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = FALLBACK_ACTIVITY_IMAGE;
              }}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          </div>
          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-emerald-800">
                Học phí VietQR · Gộp nhiều con trong 1 lần chuyển
              </p>
              <h3 className="text-lg font-extrabold text-slate-950 leading-snug">
                Đóng học phí rõ ràng, lưu biên nhận có dấu xác nhận
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Tự động tính ưu đãi gia đình nhiều con, tạo sẵn mã QR kèm nội dung chuyển khoản chuẩn xác và báo Ban Học vụ đối soát trong 1 nút bấm.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Ưu đãi anh chị em</span>
              <span className="font-mono-num font-bold text-emerald-700">Tự động áp dụng</span>
            </div>
          </div>
        </article>

        {/* Card 4: Featured 7-col */}
        <article className="lg:col-span-7 group relative rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-900 min-h-[280px] sm:min-h-[320px] flex flex-col justify-end shadow-sm hover:shadow-xl transition-all duration-300">
          <img
            src="/assets/activities/primary_tutoring.jpg"
            alt="Tổ Giáo viên Trả kiểm bài Nhân Trí kèm sát học sinh mỗi ngày"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = FALLBACK_ACTIVITY_IMAGE;
            }}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-blue-950/92 via-blue-950/50 to-slate-950/10" />
          <div className="relative z-10 p-5 sm:p-7 text-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-teal-200">
              <MessageCircleHeart className="w-4 h-4 shrink-0" />
              <span>Kết nối 2 chiều · {stats.teachersCount} Giáo viên &amp; {stats.studentsCount}+ Học sinh</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold leading-snug">
              Gửi lời nhắn xin phép nghỉ, đổi ca học &amp; sao chép báo cáo Zalo tức thì
            </h3>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-xl">
              Nhật ký điểm danh cập nhật sát sao từng ca học; gia đình gửi góp ý hoặc xin sắp xếp lịch bù trực tiếp tới Cô Mẫn và Giáo viên quản nhiệm chỉ trong 15 giây.
            </p>
          </div>
        </article>
      </div>

      {/* 3-Step Visual Onboarding Strip */}
      <div
        className={`rounded-2xl border ${seasonTheme.cardBorderClass} ${seasonTheme.surfaceTintClass} p-5 sm:p-7`}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {journeySteps.map((step) => {
            const StepIcon = step.icon;
            return (
              <div
                key={step.num}
                className="bg-white/95 rounded-xl border border-slate-200/80 p-4 sm:p-5 flex items-start gap-3.5 hover:-translate-y-0.5 hover:shadow-md transition-all"
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
                  style={{ backgroundColor: seasonTheme.accentPrimaryHex }}
                >
                  <StepIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-mono-num font-bold text-slate-400">
                    Bước {step.num}
                  </p>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-950 leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

interface ClassroomPortalFeatureShowcaseProps {
  seasonTheme: SeasonVisualTheme;
  stats: {
    timetableCount: number;
    teachersCount: number;
    examsCount: number;
    editorialArticlesTotal?: number;
    studentsCount: number;
  };
  onOpenQuickLookup?: () => void;
  onQuickPreviewStudent?: () => void;
  onQuickPreviewTeacher?: () => void;
  allowDemoPreview?: boolean;
}

/**
 * Photo-rich asymmetric Bento visual showcase for the Teacher & Student
 * Classroom Portal (?mode=TEACHER_STUDENT).
 */
export const ClassroomPortalFeatureShowcase: React.FC<ClassroomPortalFeatureShowcaseProps> = ({
  seasonTheme,
  stats,
  onOpenQuickLookup,
  onQuickPreviewStudent,
  onQuickPreviewTeacher,
  allowDemoPreview,
}) => {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
      {/* Header + Quick Entry Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p
            className="text-xs font-extrabold tracking-wide uppercase flex items-center gap-1.5"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>Không gian Học tập &amp; Giảng dạy Số Nhân Trí</span>
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-1">
            Vào lớp đúng giờ, luyện đề chuẩn GDPT 2018 &amp; tương tác 2 chiều mỗi ngày
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            Thiết kế riêng cho Học sinh và Giáo viên Trung tâm Nhân Trí — tra nhanh phòng học trong 3 giây, đồng bộ lịch học cá nhân và làm đề trực tuyến chấm điểm tức thì.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenQuickLookup && (
            <button
              type="button"
              onClick={onOpenQuickLookup}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <DoorOpen className="w-4 h-4 shrink-0" />
              <span>Vào lớp nhanh (3 giây)</span>
            </button>
          )}
          {allowDemoPreview && onQuickPreviewStudent && (
            <button
              type="button"
              onClick={onQuickPreviewStudent}
              className={`min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
            >
              <span>Xem thử Học sinh</span>
            </button>
          )}
          {allowDemoPreview && onQuickPreviewTeacher && (
            <button
              type="button"
              onClick={onQuickPreviewTeacher}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-white border border-slate-300 text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Xem thử Giáo viên</span>
            </button>
          )}
        </div>
      </div>

      {/* Live 4-Metric Trust Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
        <div>
          <p
            className="font-mono-num text-xl sm:text-2xl font-extrabold"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            {stats.timetableCount} Ca học
          </p>
          <p className="text-xs text-slate-600 mt-0.5">Sáng · Chiều · Tối đồng bộ tuần</p>
        </div>
        <div>
          <p
            className="font-mono-num text-xl sm:text-2xl font-extrabold"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            {Math.max(stats.editorialArticlesTotal ?? 0, 60)}+ Chuyên đề
          </p>
          <p className="text-xs text-slate-600 mt-0.5">Chuyên đề GDPT 2018 &amp; ngân hàng đề chuẩn</p>
        </div>
        <div>
          <p
            className="font-mono-num text-xl sm:text-2xl font-extrabold"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            {stats.teachersCount} Giáo viên
          </p>
          <p className="text-xs text-slate-600 mt-0.5">Bộ môn &amp; Tổ Trả kiểm bài sát sao</p>
        </div>
        <div>
          <p
            className="font-mono-num text-xl sm:text-2xl font-extrabold"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            {stats.studentsCount}+ Học sinh
          </p>
          <p className="text-xs text-slate-600 mt-0.5">Học tập sôi nổi tại 2 cơ sở Long Xuyên</p>
        </div>
      </div>

      {/* Asymmetric Photo-Rich Classroom Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Featured Large 7-col */}
        <article className="lg:col-span-7 group relative rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-900 min-h-[300px] sm:min-h-[340px] flex flex-col justify-end shadow-sm hover:shadow-xl transition-all duration-300">
          <img
            src="/assets/activities/math_geometry.jpg"
            alt="Thời khóa biểu động và phòng học thông minh tại Nhân Trí"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = FALLBACK_ACTIVITY_IMAGE;
            }}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-slate-950/10" />
          <div className="relative z-10 p-5 sm:p-7 text-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <Calendar className="w-4 h-4 shrink-0" />
              <span>Thời khóa biểu động · Đồng bộ TKB Chính khóa tại trường</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold leading-snug">
              Biết ngay phòng học, thầy cô đứng lớp &amp; ca học bù trong tích tắc
            </h3>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-xl">
              Lọc lịch theo từng lớp, buổi Sáng/Chiều/Tối hoặc chỉ xem lịch Hôm nay; tự động cảnh báo khi trùng giờ Thể dục ở trường và gửi nhắc nhở trước giờ học 10 phút.
            </p>
          </div>
        </article>

        {/* Card 2: 5-col */}
        <article className="lg:col-span-5 group bg-white rounded-2xl overflow-hidden border border-slate-200/90 flex flex-col shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
          <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
            <img
              src="/assets/activities/exam_prep.jpg"
              alt="Luyện đề thi trực tuyến chuẩn GDPT 2018"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = FALLBACK_ACTIVITY_IMAGE;
              }}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          </div>
          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-bold" style={{ color: seasonTheme.accentPrimaryHex }}>
                Kho đề GDPT 2018 · Chấm điểm &amp; Giải thích tức thì
              </p>
              <h3 className="text-lg font-extrabold text-slate-950 leading-snug">
                Làm bài trực tiếp, có bảng nháp toán học &amp; in đề logo Nhân Trí
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Học sinh làm bài ngay trên điện thoại hoặc máy tính, xem lời giải chi tiết từng câu sai và lưu điểm tự động vào Học bạ Online.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Toán · Anh · Văn · KHTN</span>
              <span className="font-mono-num font-bold text-slate-800">
                {Math.max(stats.editorialArticlesTotal ?? 0, 60)}+ chuyên đề GDPT 2018
              </span>
            </div>
          </div>
        </article>

        {/* Card 3: 5-col */}
        <article className="lg:col-span-5 group bg-white rounded-2xl overflow-hidden border border-slate-200/90 flex flex-col shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
          <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
            <img
              src="/assets/activities/english_speaking.jpg"
              alt="Giáo viên đứng lớp và Tổ Trả kiểm bài Nhân Trí"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = FALLBACK_ACTIVITY_IMAGE;
              }}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          </div>
          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-teal-800">
                Công cụ chuyên biệt cho Giáo viên đứng lớp &amp; Trả bài
              </p>
              <h3 className="text-lg font-extrabold text-slate-950 leading-snug">
                Điểm danh nhanh, nhập điểm kèm ảnh bài thi &amp; gửi bài Google Drive
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Thầy cô quản lý lịch dạy, giao bài tập về nhà và đăng ảnh khoảnh khắc lớp học lên Góc Lớp Học để động viên tinh thần các em.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Đồng bộ 2 chiều với hệ thống học vụ trung tâm</span>
            </div>
          </div>
        </article>

        {/* Card 4: Featured 7-col */}
        <article className="lg:col-span-7 group relative rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-900 min-h-[280px] sm:min-h-[320px] flex flex-col justify-end shadow-sm hover:shadow-xl transition-all duration-300">
          <img
            src="/assets/activities/summer_camp_joy.jpg"
            alt="Góc Lớp Học Nhân Trí và Tổ Giáo viên Trả kiểm bài"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = FALLBACK_ACTIVITY_IMAGE;
            }}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-blue-950/92 via-blue-950/50 to-slate-950/10" />
          <div className="relative z-10 p-5 sm:p-7 text-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <BookOpenCheck className="w-4 h-4 shrink-0" />
              <span>Chuỗi chuyên cần · Tuyên dương tiến bộ · Góc Lớp Học</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold leading-snug">
              Ghi nhận từng nỗ lực nhỏ để mỗi buổi đến lớp là một niềm vui
            </h3>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-xl">
              Theo dõi chuỗi ngày đi học đều, nhận lời khen trực tiếp từ Tổ Giáo viên Trả kiểm bài và lưu giữ kỷ niệm đáng nhớ cùng bạn bè tại Nhân Trí Long Xuyên.
            </p>
          </div>
        </article>
      </div>
    </section>
  );
};

/**
 * Deterministic helper mapping an exam subject to a fitting local high-res photo.
 */
export function resolveExamSubjectCoverImage(subject: string): string {
  const s = (subject || '').toLowerCase();
  if (/toán|math|hình|đại/.test(s)) return '/assets/activities/math_geometry.jpg';
  if (/anh|english|ielts|ngữ âm/.test(s)) return '/assets/activities/english_speaking.jpg';
  if (/văn|ngữ văn|tiếng việt|đọc/.test(s)) return '/assets/activities/literature_reading.jpg';
  if (/khtn|lý|vật lí|hóa|sinh|khoa học/.test(s)) return '/assets/activities/science_workshop.jpg';
  return '/assets/activities/exam_prep.jpg';
}
