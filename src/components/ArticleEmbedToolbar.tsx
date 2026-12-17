import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Images,
  Layers,
  Megaphone,
  PlaySquare,
  Scale,
  Sparkles,
  Target,
  Wand2,
  X,
} from 'lucide-react';
import type { CoursePackage } from '../types';
import {
  ACTIVITY_PRESET_GALLERY,
  ACTIVITY_TOPIC_FILTERS,
  type ActivityImageTopic,
} from '../lib/activityImageGallery';
import {
  buildEmbedShortcode,
  isSafeEmbedVideoUrl,
} from '../lib/articleEmbedParser';
import {
  DEFAULT_STEM_COURSES,
  DEFAULT_VAN_HOA_COURSES,
} from '../lib/dynamicTokensEngine';
import {
  getRecommendedEmbedsForPillar,
  NHANTRI_INNOVATIONS_CATALOG,
} from '../lib/nhantriInnovationsCatalog';

export interface ArticleEmbedToolbarProps {
  open: boolean;
  onClose: () => void;
  courses?: CoursePackage[];
  pillar?: number | '';
  onInsertShortcode: (shortcode: string, label: string) => void;
}

type EmbedTabId =
  | 'course'
  | 'video'
  | 'gallery'
  | 'innovation'
  | 'comparison'
  | 'social_proof'
  | 'cta'
  | 'mini_exam';

const EMBED_TABS: Array<{
  id: EmbedTabId;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'course', label: 'Khóa học live', icon: BookOpen },
  { id: 'mini_exam', label: 'Mini-Exam SEO', icon: Target },
  { id: 'innovation', label: '6 Phát minh', icon: Compass },
  { id: 'video', label: 'Video', icon: PlaySquare },
  { id: 'gallery', label: 'Thư viện ảnh', icon: Images },
  { id: 'comparison', label: 'So sánh', icon: Scale },
  { id: 'social_proof', label: 'Bằng chứng', icon: Award },
  { id: 'cta', label: 'Hộp CTA', icon: Megaphone },
];

export const ArticleEmbedToolbar: React.FC<ArticleEmbedToolbarProps> = ({
  open,
  onClose,
  courses = [],
  pillar,
  onInsertShortcode,
}) => {
  const [activeTab, setActiveTab] = useState<EmbedTabId>('course');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [videoError, setVideoError] = useState('');
  const [galleryTopic, setGalleryTopic] = useState<ActivityImageTopic>('REVIEW_GROUP');
  const [galleryCount, setGalleryCount] = useState<number>(3);
  const [socialBadge, setSocialBadge] = useState<'MOST_IMPROVED' | 'EXCELLENCE' | 'SELF_STUDY'>(
    'MOST_IMPROVED',
  );
  const [ctaTarget, setCtaTarget] = useState<'DIAGNOSTIC_TEST' | 'REGISTER_TRIAL' | 'ZALO_CONSULT'>(
    'DIAGNOSTIC_TEST',
  );
  const [miniExamId, setMiniExamId] = useState('nt_starter_toan12_practice');
  const [miniExamLimit, setMiniExamLimit] = useState(5);
  const [miniExamLabel, setMiniExamLabel] = useState('Chẩn đoán nhanh 5 phút');

  const courseOptions = useMemo(
    () =>
      courses.length > 0 ? courses : [...DEFAULT_VAN_HOA_COURSES, ...DEFAULT_STEM_COURSES],
    [courses],
  );

  const galleryPreview = useMemo(() => {
    const pool =
      galleryTopic === 'ALL'
        ? ACTIVITY_PRESET_GALLERY
        : ACTIVITY_PRESET_GALLERY.filter((img) => img.topic === galleryTopic);
    return (pool.length > 0 ? pool : ACTIVITY_PRESET_GALLERY).slice(0, galleryCount);
  }, [galleryTopic, galleryCount]);

  const suggestion = useMemo(() => getRecommendedEmbedsForPillar(pillar), [pillar]);

  if (!open) return null;

  const handleInsertVideo = () => {
    const trimmed = videoUrl.trim();
    if (!isSafeEmbedVideoUrl(trimmed)) {
      setVideoError(
        'Chỉ chấp nhận link YouTube (youtube.com, youtu.be) hoặc đường dẫn video nội bộ /media/*.mp4.',
      );
      return;
    }
    setVideoError('');
    const code = buildEmbedShortcode('video', {
      url: trimmed,
      title: videoTitle.trim() || 'Video thực tế Trung Tâm Nhân Trí',
    });
    onInsertShortcode(code, 'Đã chèn thẻ Video (Lite Facade) tại vị trí con trỏ.');
    setVideoUrl('');
    setVideoTitle('');
  };

  return (
    <div className="space-y-3 border-b border-emerald-200 bg-emerald-50/75 px-4 py-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-700 text-white">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <p className="font-extrabold text-emerald-950">
              Chèn Thẻ Dữ Liệu Sống (<span className="font-mono">[[embed:...]]</span>)
            </p>
            <p className="text-[11px] text-emerald-800">
              Đồng bộ 1 nguồn cho cả React Frontend và Googlebot Edge SEO — không cần gõ tay mã.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const bundle = suggestion.shortcodes.join('\n');
              onInsertShortcode(bundle, `Đã chèn bộ ${suggestion.label}.`);
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            title={suggestion.description}
          >
            <Wand2 className="h-3.5 w-3.5 text-amber-300" />
            <span>Gợi ý tự động theo Trụ cột {pillar || 1}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thanh chèn thẻ sống"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 7 Embed Type Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {EMBED_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'border border-emerald-200 bg-white text-slate-700 hover:bg-emerald-100/70'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Panel Content */}
      <div className="rounded-xl border border-emerald-200/80 bg-white p-3">
        {activeTab === 'course' && (
          <div className="space-y-2">
            <p className="font-bold text-slate-700">
              Chọn khóa học cần nhúng (tự cập nhật học phí, sĩ số và trạng thái đóng/mở cấp học):
            </p>
            <div className="grid max-h-52 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {courseOptions.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onInsertShortcode(
                      buildEmbedShortcode('course', { id: c.id }),
                      `Đã chèn thẻ khóa học "${c.title}".`,
                    )
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/60 cursor-pointer"
                >
                  <p className="line-clamp-2 font-bold text-slate-900">{c.title}</p>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-blue-800">{c.grades}</span>
                    <span className="font-bold tabular-nums text-emerald-700">
                      {Math.round(c.monthlyPrice || 0).toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'innovation' && (
          <div className="space-y-2">
            <p className="font-bold text-slate-700">
              Chọn 1 trong 6 Phát minh &amp; Điểm khác biệt Độc bản của Nhân Trí:
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {NHANTRI_INNOVATIONS_CATALOG.map((inv) => (
                <button
                  key={inv.code}
                  type="button"
                  onClick={() =>
                    onInsertShortcode(
                      buildEmbedShortcode('innovation', { code: inv.code }),
                      `Đã chèn thẻ Phát minh "${inv.title}".`,
                    )
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50/60 cursor-pointer"
                >
                  <span className="inline-block rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-900">
                    {inv.code} · {inv.phaseOrigin}
                  </span>
                  <p className="mt-1 font-bold text-slate-900">{inv.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{inv.tagline}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'video' && (
          <div className="space-y-2.5">
            <p className="font-bold text-slate-700">
              Chèn Video YouTube (Lite Facade siêu nhẹ) hoặc đường dẫn R2 nội bộ (<span className="font-mono">/media/...</span>):
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={videoUrl}
                onChange={(e) => {
                  setVideoUrl(e.target.value);
                  setVideoError('');
                }}
                placeholder="https://www.youtube.com/watch?v=... hoặc /media/gioi-thieu.mp4"
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={videoTitle}
                onChange={(e) => setVideoTitle(e.target.value)}
                placeholder="Tiêu đề ngắn hiển thị trên ảnh bìa video"
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            {videoError && <p className="font-semibold text-rose-600">{videoError}</p>}
            <button
              type="button"
              onClick={handleInsertVideo}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-1.5 font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              <PlaySquare className="h-3.5 w-3.5" />
              Chèn thẻ Video vào con trỏ
            </button>
          </div>
        )}

        {activeTab === 'gallery' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 font-bold text-slate-700">
                Chủ đề:
                <select
                  value={galleryTopic}
                  onChange={(e) => setGalleryTopic(e.target.value as ActivityImageTopic)}
                  className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold"
                >
                  {ACTIVITY_TOPIC_FILTERS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-1">
                <span className="font-bold text-slate-700">Số ảnh:</span>
                {[2, 3, 4, 6].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setGalleryCount(cnt)}
                    className={`min-h-[32px] rounded-md px-2.5 font-bold cursor-pointer ${
                      galleryCount === cnt
                        ? 'bg-emerald-700 text-white'
                        : 'border border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  onInsertShortcode(
                    buildEmbedShortcode('gallery', {
                      topic: galleryTopic,
                      count: String(galleryCount),
                    }),
                    `Đã chèn lưới ${galleryCount} ảnh chủ đề ${galleryTopic}.`,
                  )
                }
                className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Images className="h-3.5 w-3.5" />
                Chèn lưới ảnh này
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {galleryPreview.map((img) => (
                <div
                  key={img.id}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                >
                  <img
                    src={img.url}
                    alt={img.label}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'comparison' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-bold text-slate-900">
                Bảng so sánh: Lớp học thêm truyền thống vs. Trung Tâm Nhân Trí
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Tự kéo sĩ số nhóm nhỏ, số lượng giáo viên và địa chỉ CS1/CS2 từ cấu hình hiện hành.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onInsertShortcode(
                  buildEmbedShortcode('comparison', { mode: 'TRADITIONAL_VS_NHANTRI' }),
                  'Đã chèn Bảng so sánh mô hình học tại vị trí con trỏ.',
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-1.5 font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Scale className="h-3.5 w-3.5" />
              Chèn Bảng So Sánh
            </button>
          </div>
        )}

        {activeTab === 'social_proof' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700">Thông điệp nổi bật:</span>
              {(
                [
                  { id: 'MOST_IMPROVED', label: '9 Huy hiệu & Tiến bộ' },
                  { id: 'EXCELLENCE', label: 'Bứt phá Điểm số' },
                  { id: 'SELF_STUDY', label: 'Nếp tự học & Cai màn hình' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSocialBadge(opt.id)}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                    socialBadge === opt.id
                      ? 'bg-emerald-700 text-white'
                      : 'border border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                onInsertShortcode(
                  buildEmbedShortcode('social_proof', { badge: socialBadge }),
                  'Đã chèn Dải bằng chứng tin cậy (ẩn danh 100%).',
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-1.5 font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <Award className="h-3.5 w-3.5" />
              Chèn Bằng Chứng Tin Cậy
            </button>
          </div>
        )}

        {activeTab === 'cta' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700">Hành động chính:</span>
              {(
                [
                  { id: 'DIAGNOSTIC_TEST', label: 'Làm bài chẩn đoán 5 phút' },
                  { id: 'REGISTER_TRIAL', label: 'Đăng ký 1 tuần học thử' },
                  { id: 'ZALO_CONSULT', label: 'Tư vấn Zalo Cô Mẫn 1:1' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCtaTarget(opt.id)}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                    ctaTarget === opt.id
                      ? 'bg-blue-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                onInsertShortcode(
                  buildEmbedShortcode('cta', { target: ctaTarget }),
                  'Đã chèn Hộp CTA đo chuyển đổi (gắn utm_source tự động).',
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Chèn Hộp CTA
            </button>
          </div>
        )}

        {activeTab === 'mini_exam' && (
          <div className="space-y-2.5">
            <p className="font-bold text-slate-700">
              Chèn bài Chẩn đoán nhanh Mini-Exam ngay giữa bài viết SEO (chấm Zero-LLM + tự điền form đăng ký):
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={miniExamId}
                onChange={(e) => setMiniExamId(e.target.value)}
                placeholder="Mã đề (vd: nt_starter_toan12_practice)"
                className="sm:col-span-5 min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
              />
              <input
                type="text"
                value={miniExamLabel}
                onChange={(e) => setMiniExamLabel(e.target.value)}
                placeholder="Nhãn hiển thị (vd: Chẩn đoán nhanh 5 phút)"
                className="sm:col-span-5 min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <select
                value={miniExamLimit}
                onChange={(e) => setMiniExamLimit(Number(e.target.value) || 5)}
                className="sm:col-span-2 min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold"
              >
                {[3, 5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} câu
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                const safeId = miniExamId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
                if (!safeId) return;
                const safeLabel = miniExamLabel.trim().replace(/[|\]\n<>]/g, ' ').slice(0, 100);
                const shortcode = safeLabel
                  ? `[[embed:mini_exam:${safeId}|limit=${miniExamLimit}|label=${safeLabel}]]`
                  : `[[embed:mini_exam:${safeId}|limit=${miniExamLimit}]]`;
                onInsertShortcode(shortcode, `Đã chèn Mini-Exam "${safeId}" (${miniExamLimit} câu).`);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-1.5 font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Target className="h-3.5 w-3.5" />
              Chèn Mini-Exam vào bài viết
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
