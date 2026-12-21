import React, { lazy, Suspense, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  GraduationCap,
  MessageCircle,
  PackageCheck,
  Printer,
  ShieldAlert,
  Sparkles,
  Smartphone,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  CoursePackage,
  EducationLevelVisibilityConfig,
  SiteConfig,
} from '../types';
import type { ActivityPresetImage } from '../lib/activityImageGallery';
import {
  parseArticleWithEmbeds,
  resolveEmbedCourse,
  resolveGalleryImagesForEmbed,
  sanitizeEmbedSlug,
  type ArticleEmbedSegment,
  type ArticleEmbedStatsContext,
} from '../lib/articleEmbedParser';
import { sanitizeRichHtml } from '../lib/contentStudioEngine';
import { isLevelPublished, sanitizeLevelVisibility } from '../lib/gradeLevelConfig';
import {
  getNhanTriInnovation,
  type NhanTriInnovationItem,
} from '../lib/nhantriInnovationsCatalog';
import {
  GalleryEmbedGrid,
  GalleryLightboxModal,
  LiteVideoEmbedCard,
} from './ArticleEmbedMediaCards';
import type { MiniExamRoadmapClaimPayload } from './MiniExamEmbedWidget';

const MiniExamEmbedWidget = lazy(() =>
  import('./MiniExamEmbedWidget').then((m) => ({ default: m.MiniExamEmbedWidget })),
);

export interface ArticleDynamicEmbedRendererProps {
  html: string;
  proseClassName?: string;
  slug?: string;
  courses?: CoursePackage[];
  levelVisibility?: EducationLevelVisibilityConfig;
  stats?: ArticleEmbedStatsContext;
  siteConfig?: Partial<SiteConfig>;
  onSelectCourse?: (courseId?: string, linkedModule?: string) => void;
  onOpenDiagnosticQuiz?: () => void;
  onClaimMiniExamRoadmap?: (payload: MiniExamRoadmapClaimPayload) => void;
}

const INNOVATION_ICON_MAP: Record<NhanTriInnovationItem['iconName'], React.FC<{ className?: string }>> = {
  Compass, ShieldAlert, Users, Smartphone, Printer, PackageCheck,
};

const INNOVATION_ACCENT_STYLES: Record<
  NhanTriInnovationItem['accent'],
  { shell: string; badge: string; iconBg: string; bullet: string; btn: string }
> = {
  navy: { shell: 'border-blue-200 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white', badge: 'bg-white/15 text-blue-100', iconBg: 'bg-blue-500/20 text-sky-200 border border-blue-400/30', bullet: 'text-sky-300', btn: 'bg-white text-blue-950 hover:bg-blue-50' },
  rose: { shell: 'border-rose-200 bg-gradient-to-br from-rose-50 via-white to-amber-50/70 text-slate-900', badge: 'bg-rose-100 text-rose-800', iconBg: 'bg-rose-600 text-white', bullet: 'text-rose-600', btn: 'bg-rose-700 text-white hover:bg-rose-800' },
  emerald: { shell: 'border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 text-slate-900', badge: 'bg-emerald-100 text-emerald-900', iconBg: 'bg-emerald-700 text-white', bullet: 'text-emerald-600', btn: 'bg-emerald-700 text-white hover:bg-emerald-800' },
  sky: { shell: 'border-sky-200 bg-gradient-to-br from-sky-50/90 via-white to-blue-50/70 text-slate-900', badge: 'bg-sky-100 text-sky-900', iconBg: 'bg-sky-700 text-white', bullet: 'text-sky-600', btn: 'bg-blue-900 text-white hover:bg-blue-800' },
  indigo: { shell: 'border-indigo-200 bg-gradient-to-br from-indigo-50/90 via-white to-slate-50 text-slate-900', badge: 'bg-indigo-100 text-indigo-900', iconBg: 'bg-indigo-700 text-white', bullet: 'text-indigo-600', btn: 'bg-indigo-800 text-white hover:bg-indigo-900' },
  amber: { shell: 'border-amber-200 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/60 text-slate-900', badge: 'bg-amber-100 text-amber-900', iconBg: 'bg-amber-600 text-white', bullet: 'text-amber-600', btn: 'bg-slate-900 text-white hover:bg-slate-800' },
};

const SOCIAL_PROOF_BADGE_COPY: Record<string, { title: string; subtitle: string }> = {
  MOST_IMPROVED: {
    title: 'Hệ thống 9 Huy hiệu Năng lực & Tiến bộ Nhân Trí',
    subtitle:
      'Ghi nhận ẩn danh nỗ lực vươn lên từ nền thấp, bứt phá chuyên cần, tự học chủ động và tư duy sáng tạo mỗi tháng.',
  },
  EXCELLENCE: {
    title: 'Bứt phá Điểm số Chuẩn GDPT 2018 & Tuyển sinh 10',
    subtitle:
      'Đồng hành sát sao theo từng trường tại Long Xuyên — bảo toàn nền tảng cho học sinh trung bình và nâng tầm học sinh khá giỏi.',
  },
  SELF_STUDY: {
    title: 'Rèn Nếp Tự Học & Cai Màn Hình Thụ Động',
    subtitle:
      'Hoàn thành bài tập và trả bài trực tiếp ngay tại trung tâm, trả lại buổi tối nhẹ nhàng và gắn kết cho gia đình.',
  },
};

function formatVnd(amount: number): string {
  return `${Math.max(0, Math.round(Number(amount) || 0)).toLocaleString('vi-VN')}đ`;
}

export const ArticleDynamicEmbedRenderer: React.FC<ArticleDynamicEmbedRendererProps> = ({
  html,
  proseClassName = 'text-[15px] leading-relaxed text-slate-800 [&_h1]:my-3 [&_h1]:text-2xl [&_h1]:font-extrabold [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#0F2942] [&_h3]:my-2 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2.5 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6',
  slug,
  courses,
  levelVisibility,
  stats,
  siteConfig,
  onSelectCourse,
  onOpenDiagnosticQuiz,
  onClaimMiniExamRoadmap,
}) => {
  const [lightbox, setLightbox] = useState<{
    images: ActivityPresetImage[];
    index: number;
  } | null>(null);

  const segments = useMemo(() => parseArticleWithEmbeds(html), [html]);
  const safeVis = useMemo(() => sanitizeLevelVisibility(levelVisibility), [levelVisibility]);
  const safeSlug = sanitizeEmbedSlug(slug);
  const hotline = siteConfig?.hotlineZalo || '0383.88.45.75';
  const hotlineDigits = hotline.replace(/[^0-9]/g, '') || '0383884575';
  const campus1 = siteConfig?.campus1 || '35 Lý Thường Kiệt, P. Long Xuyên, An Giang';
  const campus2 = siteConfig?.campus2 || '80B Lê Lợi, P. Long Xuyên, An Giang';
  const teachersCount = Math.max(1, Number(stats?.teachersCount || 19));
  const groupSizeMax = Math.max(4, Math.min(12, Number(stats?.groupSizeMax || 7)));
  const activeStudents = Math.max(0, Number(stats?.activeStudents || 0));
  const zaloHrefWithUtm = `https://zalo.me/${encodeURIComponent(hotlineDigits)}?utm_source=article_${encodeURIComponent(safeSlug)}`;

  const renderEmbedSegment = (seg: ArticleEmbedSegment, idx: number): React.ReactNode => {
    switch (seg.embedType) {
      case 'course': {
        const course = resolveEmbedCourse(seg.attrs.id || seg.attrs.course, courses);
        if (!course) return null;

        const isPublished =
          course.category === 'STEM_DOC_BAN' ? true : isLevelPublished(course.level, safeVis);

        if (!isPublished || course.isActive === false) {
          return (
            <aside
              key={`embed-course-${idx}`}
              className="my-5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-900">
                    <Clock className="h-3.5 w-3.5" />
                    Đang tạm đóng · Nhận đăng ký chờ mở lớp
                  </span>
                  <h4 className="text-base font-extrabold text-slate-900">{course.title}</h4>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Chương trình {course.grades} hiện đang tạm đóng tuyển sinh đại trà theo cấu hình học vụ. Phụ huynh có thể để lại thông tin chờ mở lớp mới hoặc nhắn trực tiếp Zalo Cô Mẫn.
                  </p>
                </div>
                <a
                  href={zaloHrefWithUtm}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Nhận thông báo mở lớp
                </a>
              </div>
            </aside>
          );
        }

        return (
          <aside
            key={`embed-course-${idx}`}
            className="my-5 overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm"
          >
            <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr]">
              <div className="relative aspect-[16/10] sm:aspect-auto bg-slate-100">
                <img
                  src={course.imageUrl || '/assets/activities/classroom_review.jpg'}
                  alt={course.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-3 top-3 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-bold text-white">
                  Tối đa {course.maxGroupSize || groupSizeMax} HS/nhóm
                </span>
              </div>
              <div className="flex flex-col justify-between gap-3 p-4 sm:p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-blue-800">
                      <GraduationCap className="h-3.5 w-3.5" />
                      {course.grades}
                    </span>
                    <span className="text-sm font-extrabold tabular-nums text-emerald-700">
                      {formatVnd(course.monthlyPrice)}{' '}
                      <span className="text-xs font-semibold text-slate-500">
                        {course.unitLabel || '/ tháng'}
                      </span>
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-base font-extrabold leading-snug text-slate-950">
                    {course.title}
                  </h4>
                  {Array.isArray(course.subjects) && course.subjects.length > 0 && (
                    <ul className="mt-2.5 grid grid-cols-1 gap-1 text-xs text-slate-700 sm:grid-cols-2">
                      {course.subjects.slice(0, 4).map((subj, sIdx) => (
                        <li key={sIdx} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{subj}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectCourse?.(course.id, course.title)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <span>Đăng ký học thử</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={zaloHrefWithUtm}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                  >
                    Hỏi Zalo Cô Mẫn
                  </a>
                </div>
              </div>
            </div>
          </aside>
        );
      }

      case 'video': {
        return (
          <LiteVideoEmbedCard
            key={`embed-video-${idx}`}
            url={seg.attrs.url || ''}
            title={seg.attrs.title}
          />
        );
      }

      case 'gallery': {
        const items = resolveGalleryImagesForEmbed(seg.attrs.topic, seg.attrs.count);
        return (
          <GalleryEmbedGrid
            key={`embed-gallery-${idx}`}
            items={items}
            caption={seg.attrs.caption}
            onOpenLightbox={(images, index) => setLightbox({ images, index })}
          />
        );
      }

      case 'innovation': {
        const item = getNhanTriInnovation(seg.attrs.code);
        if (!item) return null;
        const style = INNOVATION_ACCENT_STYLES[item.accent];
        const Icon = INNOVATION_ICON_MAP[item.iconName];
        const isDark = item.accent === 'navy';

        const handleInnovationAction = () => {
          if (item.actionTarget === 'DIAGNOSTIC_TEST') {
            if (onOpenDiagnosticQuiz) {
              onOpenDiagnosticQuiz();
            } else {
              onSelectCourse?.(undefined, 'Chẩn đoán năng lực 5 phút');
            }
            return;
          }
          if (item.actionTarget === 'PARENT_PORTAL' || item.actionTarget === 'SMART_LABELS_PORTAL') {
            onSelectCourse?.(undefined, 'Cổng Phụ huynh');
            return;
          }
          onSelectCourse?.(undefined, item.title);
        };

        return (
          <aside
            key={`embed-innovation-${idx}`}
            className={`my-5 rounded-2xl border p-5 shadow-sm ${style.shell}`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${style.badge}`}>
                    {item.badge}
                  </span>
                </div>
                <h4 className="mt-1.5 text-base font-extrabold leading-snug sm:text-lg">
                  {item.title}
                </h4>
                <p
                  className={`mt-1 text-xs leading-relaxed sm:text-sm ${
                    isDark ? 'text-blue-100/90' : 'text-slate-600'
                  }`}
                >
                  {item.tagline}
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-2 text-xs leading-relaxed sm:text-[13px]">
              {item.highlights.map((point, pIdx) => (
                <li key={pIdx} className="flex items-start gap-2">
                  <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${style.bullet}`} />
                  <span className={isDark ? 'text-slate-100' : 'text-slate-700'}>{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 pt-1">
              <button
                type="button"
                onClick={handleInnovationAction}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${style.btn}`}
              >
                <span>{item.actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </aside>
        );
      }

      case 'comparison': {
        const rows = [
          {
            label: 'Sĩ số lớp học',
            traditional: '20 – 45 học sinh/lớp, giáo viên khó theo sát từng em',
            nhantri: `Nhóm nhỏ tối đa ${groupSizeMax} học sinh/nhóm · ${teachersCount}+ giáo viên chuyên môn`,
          },
          {
            label: 'Theo sát & Trả bài',
            traditional: 'Giảng xong hết giờ là về, dễ tồn đọng lỗ hổng kiến thức',
            nhantri: 'Đội ngũ Kép (GV Bộ môn + GV Trả bài) kèm sát vở & sửa bài mỗi buổi',
          },
          {
            label: 'Phát hiện hổng sớm',
            traditional: 'Phụ huynh thường chỉ biết khi có điểm thi giữa kỳ / cuối kỳ',
            nhantri: 'Thước Đôi Nhân Trí (35/30/20/15) & Cảnh báo đỏ SLA 48 giờ khi điểm < 5.0',
          },
          {
            label: 'Báo cáo & Cơ sở',
            traditional: 'Trao đổi rời rạc, khó xem biểu đồ tiến bộ theo tuần',
            nhantri: `Thẻ ảnh báo cáo Zalo hằng tuần · 2 cơ sở (${campus1.split(',')[0]} & ${campus2.split(',')[0]})`,
          },
        ];

        return (
          <aside
            key={`embed-comparison-${idx}`}
            className="my-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-200 bg-slate-950 px-5 py-3.5 text-white">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                Đối chiếu minh bạch
              </p>
              <h4 className="mt-0.5 text-base font-extrabold">
                Lớp học thêm truyền thống vs. Trung Tâm Nhân Trí
              </h4>
            </div>
            <div className="divide-y divide-slate-200">
              {rows.map((row) => (
                <div key={row.label} className="grid grid-cols-1 sm:grid-cols-2">
                  <div className="bg-slate-50/80 p-3.5 sm:border-r sm:border-slate-200">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      {row.label} · Truyền thống
                    </p>
                    <p className="mt-1 flex items-start gap-2 text-xs leading-relaxed text-slate-600">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <span>{row.traditional}</span>
                    </p>
                  </div>
                  <div className="bg-emerald-50/40 p-3.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                      {row.label} · Tại Nhân Trí
                    </p>
                    <p className="mt-1 flex items-start gap-2 text-xs font-semibold leading-relaxed text-slate-900">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{row.nhantri}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        );
      }

      case 'social_proof': {
        const badgeKey = String(seg.attrs.badge || 'MOST_IMPROVED').toUpperCase();
        const badgeCopy =
          SOCIAL_PROOF_BADGE_COPY[badgeKey] || SOCIAL_PROOF_BADGE_COPY.MOST_IMPROVED;
        const metrics = [
          {
            label: 'Học sinh đồng hành',
            value: activeStudents > 0 ? `${activeStudents}+` : '100+',
            sub: 'Đang theo học thực tế',
          },
          {
            label: 'Đội ngũ giảng dạy',
            value: `${teachersCount}+`,
            sub: 'GV Bộ môn & Trả bài',
          },
          {
            label: 'Sĩ số chuẩn lớp',
            value: `≤ ${groupSizeMax}`,
            sub: 'Học sinh / nhóm nhỏ',
          },
        ];

        return (
          <aside
            key={`embed-social-proof-${idx}`}
            className="my-5 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-blue-50/70 p-5"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
                <Award className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                  Bằng chứng thực tế · Bảo mật thông tin học sinh
                </p>
                <h4 className="mt-0.5 text-base font-extrabold text-slate-950">
                  {badgeCopy.title}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{badgeCopy.subtitle}</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {metrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-emerald-100 bg-white p-3 text-center shadow-2xs"
                >
                  <p className="text-xl font-extrabold tabular-nums text-blue-950">{m.value}</p>
                  <p className="text-xs font-bold text-slate-800">{m.label}</p>
                  <p className="text-[11px] text-slate-500">{m.sub}</p>
                </div>
              ))}
            </div>
          </aside>
        );
      }

      case 'cta': {
        const target = String(seg.attrs.target || 'DIAGNOSTIC_TEST').toUpperCase();
        const heading =
          target === 'REGISTER_TRIAL'
            ? 'Trải nghiệm 1 tuần học thử & rà soát lỗ hổng miễn phí'
            : target === 'ZALO_CONSULT'
              ? `Cần Cô Mẫn tư vấn xếp lớp & lịch học phù hợp cho con?`
              : 'Kiểm tra nhanh lỗ hổng kiến thức của con chỉ trong 5 phút';
        const subtext =
          target === 'ZALO_CONSULT'
            ? `Nhắn trực tiếp Zalo Cô Mẫn (${hotline}) để nhận lịch học nhóm nhỏ 6–7 em tại CS1 & CS2 Long Xuyên.`
            : `Đánh giá khách quan năng lực hiện tại (không áp lực), kèm gợi ý lộ trình học nhóm nhỏ 6–7 em tại Trung Tâm Nhân Trí.`;

        return (
          <aside
            key={`embed-cta-${idx}`}
            className="my-6 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-950 via-blue-900 to-slate-900 p-5 text-white shadow-md"
          >
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <h4 className="text-base font-extrabold leading-snug sm:text-lg">{heading}</h4>
                <p className="mt-1 text-xs leading-relaxed text-blue-100 sm:text-sm">{subtext}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {target === 'REGISTER_TRIAL' ? (
                <button
                  type="button"
                  onClick={() => onSelectCourse?.(undefined, `Đăng ký học thử (${safeSlug})`)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  <span>Đăng ký học thử miễn phí</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenDiagnosticQuiz) {
                      onOpenDiagnosticQuiz();
                    } else {
                      onSelectCourse?.(undefined, `Chẩn đoán 5 phút (${safeSlug})`);
                    }
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  <span>Làm bài chẩn đoán 5 phút</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}

              <a
                href={zaloHrefWithUtm}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Nhắn Zalo Cô Mẫn ({hotline})</span>
                <ExternalLink className="h-3 w-3 opacity-80" />
              </a>
            </div>
          </aside>
        );
      }

      case 'mini_exam': {
        const examId = String(seg.attrs.exam || seg.attrs.id || '').trim();
        if (!examId) return null;
        const limitVal = parseInt(String(seg.attrs.limit || '5'), 10) || 5;
        return (
          <Suspense
            key={`embed-mini-exam-${idx}`}
            fallback={
              <div className="my-5 rounded-2xl border border-blue-200 bg-slate-50 p-4 text-xs text-slate-500">
                Đang tải bài chẩn đoán nhanh...
              </div>
            }
          >
            <MiniExamEmbedWidget
              examId={examId}
              limit={limitVal}
              label={seg.attrs.label}
              slug={safeSlug}
              onClaimRoadmap={(payload) => {
                if (onClaimMiniExamRoadmap) {
                  onClaimMiniExamRoadmap(payload);
                } else {
                  onSelectCourse?.(undefined, payload.summaryText);
                }
              }}
            />
          </Suspense>
        );
      }

      case 'diagram': {
        const rawSlug = String(seg.attrs.slug || seg.attrs.id || '').trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9_-]{1,79}$/.test(rawSlug)) return null;
        const caption =
          seg.attrs.title ||
          seg.attrs.caption ||
          `Sơ đồ tư duy trực quan · Trung Tâm Nhân Trí`;
        return (
          <figure
            key={`embed-diagram-${idx}`}
            className="my-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F2942]">
                Sơ đồ trực quan · Nhân Trí Edge SVG
              </span>
              <span className="text-[11px] font-mono text-slate-500">{rawSlug}</span>
            </div>
            <div className="p-3 sm:p-4 bg-white">
              <img
                src={`/api/v1/diagrams/${encodeURIComponent(rawSlug)}.svg`}
                alt={caption}
                loading="lazy"
                className="w-full h-auto rounded-xl border border-slate-100"
              />
            </div>
            <figcaption className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-xs font-medium text-slate-600">
              {caption}
            </figcaption>
          </figure>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="space-y-1">
      {segments.map((seg, idx) => {
        if (seg.kind === 'EMBED') {
          return <React.Fragment key={`seg-embed-${idx}`}>{renderEmbedSegment(seg, idx)}</React.Fragment>;
        }
        const cleanSegment = sanitizeRichHtml(seg.content);
        if (!cleanSegment.trim()) return null;
        return (
          <div
            key={`seg-text-${idx}`}
            className={proseClassName}
            dangerouslySetInnerHTML={{ __html: cleanSegment }}
          />
        );
      })}

      <GalleryLightboxModal
        lightbox={lightbox}
        onClose={() => setLightbox(null)}
        onStep={(delta) =>
          setLightbox((prev) =>
            prev
              ? {
                  ...prev,
                  index: (prev.index + delta + prev.images.length) % prev.images.length,
                }
              : null,
          )
        }
      />
    </div>
  );
};
