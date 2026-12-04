import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  Flower2,
  Image as ImageIcon,
  Leaf,
  Plus,
  RotateCcw,
  Save,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_HERO_SLIDES,
  DEFAULT_SEASONAL_SCHEDULE,
  resolveActiveSeason,
  sanitizeHeroSlides,
  sanitizeSeasonalThemeConfig,
  SEASON_ORDER,
  SEASON_THEMES,
  type HeroSlideActionTarget,
  type HeroSlideItem,
  type SeasonalThemeConfig,
  type SeasonKey,
} from '../lib/seasonalThemeEngine';
import {
  ACTIVITY_PRESET_GALLERY,
  ACTIVITY_TOPIC_FILTERS,
  type ActivityImageTopic,
} from '../lib/activityImageGallery';
import { optimizeActivityImageFile } from '../lib/imageOptimizer';
import { sanitizeSafeUrl } from '../lib/contentStudioEngine';

interface SeasonalAndSlidesCmsPanelProps {
  seasonalTheme?: SeasonalThemeConfig;
  heroSlides?: HeroSlideItem[];
  saving: boolean;
  onChangeSeasonalTheme: (next: SeasonalThemeConfig) => void;
  onChangeHeroSlides: (next: HeroSlideItem[]) => void;
  onSaveNow: () => void;
}

const SEASON_ICONS: Record<SeasonKey, React.FC<{ className?: string }>> = {
  SPRING: Flower2,
  SUMMER: Sun,
  AUTUMN: Leaf,
  WINTER: Snowflake,
};

const ACTION_TARGET_OPTIONS: Array<{ value: HeroSlideActionTarget; label: string }> = [
  { value: 'COURSES', label: 'Cuộn tới Khóa học & Học phí' },
  { value: 'PARENT_PORTAL', label: 'Mở Cổng Phụ huynh / Học bạ' },
  { value: 'TIMETABLE', label: 'Mở Thời khóa biểu & Đề thi' },
  { value: 'ZALO', label: 'Mở Zalo tư vấn Cô Mẫn' },
];

export const SeasonalAndSlidesCmsPanel: React.FC<SeasonalAndSlidesCmsPanelProps> = ({
  seasonalTheme,
  heroSlides,
  saving,
  onChangeSeasonalTheme,
  onChangeHeroSlides,
  onSaveNow,
}) => {
  const cfg = sanitizeSeasonalThemeConfig(seasonalTheme);
  const slides = sanitizeHeroSlides(heroSlides);
  const resolvedNowSeason = resolveActiveSeason(cfg);

  const [galleryOpenSlideId, setGalleryOpenSlideId] = useState<string | null>(null);
  const [galleryTopic, setGalleryTopic] = useState<ActivityImageTopic>('ALL');
  const [uploadingSlideId, setUploadingSlideId] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetSlideRef = useRef<string | null>(null);

  const assignMonthToSeason = (month: number, targetSeason: SeasonKey) => {
    const nextSchedule: Record<SeasonKey, number[]> = {
      SPRING: cfg.schedule.SPRING.filter((m) => m !== month),
      SUMMER: cfg.schedule.SUMMER.filter((m) => m !== month),
      AUTUMN: cfg.schedule.AUTUMN.filter((m) => m !== month),
      WINTER: cfg.schedule.WINTER.filter((m) => m !== month),
    };
    nextSchedule[targetSeason] = [...nextSchedule[targetSeason], month].sort((a, b) => a - b);
    onChangeSeasonalTheme({
      ...cfg,
      schedule: nextSchedule,
    });
  };

  const getMonthOwner = (month: number): SeasonKey => {
    for (const s of SEASON_ORDER) {
      if (cfg.schedule[s].includes(month)) return s;
    }
    return 'AUTUMN';
  };

  const updateSlide = (idx: number, patch: Partial<HeroSlideItem>) => {
    const next = slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChangeHeroSlides(next);
  };

  const moveSlide = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    onChangeHeroSlides(next);
  };

  const removeSlide = (idx: number) => {
    if (slides.length <= 1) return;
    onChangeHeroSlides(slides.filter((_, i) => i !== idx));
  };

  const addSlide = () => {
    if (slides.length >= 8) return;
    const newSlide: HeroSlideItem = {
      id: `slide-${Date.now().toString(36)}`,
      eyebrow: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
      title: 'Tiêu đề slide giới thiệu mới (nhấn để chỉnh sửa)',
      subtitle:
        'Mô tả ngắn gọn về chương trình học, đội ngũ giáo viên hoặc hoạt động nổi bật tại Nhân Trí.',
      highlightNote: 'Hotline / Zalo Cô Mẫn: 0383 884 575',
      imageUrl: '/assets/activities/award_ceremony.jpg',
      ctaPrimaryLabel: 'Xem khóa học',
      ctaPrimaryTarget: 'COURSES',
      ctaSecondaryLabel: 'Tư vấn Zalo',
      ctaSecondaryTarget: 'ZALO',
      seasonTag: 'ALL',
    };
    onChangeHeroSlides([...slides, newSlide]);
  };

  const handleUploadSlidePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const slideId = uploadTargetSlideRef.current;
    if (!file || !slideId) return;
    setUploadingSlideId(slideId);
    setUploadNotice('');
    try {
      const optimized = await optimizeActivityImageFile(file, {
        maxWidth: 1440,
        maxHeight: 810,
        cropMode: '16:9',
        maxKB: 260,
      });
      const idx = slides.findIndex((s) => s.id === slideId);
      if (idx >= 0) {
        updateSlide(idx, { imageUrl: optimized.dataUrl });
        setUploadNotice(
          `Đã tối ưu ảnh slide (${optimized.width}×${optimized.height}px · ${optimized.compressedKB}KB · giảm ${optimized.savedPercent}%).`,
        );
      }
    } catch (err) {
      setUploadNotice(err instanceof Error ? err.message : 'Không thể xử lý ảnh tải lên.');
    } finally {
      setUploadingSlideId(null);
    }
  };

  const filteredGallery =
    galleryTopic === 'ALL'
      ? ACTIVITY_PRESET_GALLERY
      : ACTIVITY_PRESET_GALLERY.filter((item) => item.topic === galleryTopic);

  return (
    <div className="space-y-6">
      {/* Hidden file input for pure-code 16:9 slide photo optimizer */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadSlidePhoto}
      />

      {/* PANEL 1: 4-SEASON FRONTEND TEMPLATE & AUTOMATIC SCHEDULER */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>Giao diện 4 Mùa (Xuân · Hạ · Thu · Đông) &amp; Lịch trình tự chuyển đổi</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Frontend tự động đổi bộ màu sắc, biểu tượng và thanh Chiêu sinh theo lịch tháng hoặc theo mùa bạn chọn cố định.
              Đang hiển thị hiện tại:{' '}
              <strong className="text-slate-900">{SEASON_THEMES[resolvedNowSeason].nameVi}</strong>.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onSaveNow}
            className="inline-flex items-center gap-1.5 px-4 h-9 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Đang lưu...' : 'Lưu 4 Mùa & Slide'}</span>
          </button>
        </div>

        {/* Mode Selector */}
        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onChangeSeasonalTheme({ ...cfg, mode: 'AUTO_BY_CALENDAR' })}
            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
              cfg.mode === 'AUTO_BY_CALENDAR'
                ? 'border-blue-800 bg-blue-50/70 ring-1 ring-blue-800/30'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-950 inline-flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-blue-800" />
                Tự động chuyển mùa theo lịch tháng
              </span>
              {cfg.mode === 'AUTO_BY_CALENDAR' && <Check className="w-4 h-4 text-blue-800" />}
            </div>
            <p className="text-[11px] text-slate-600 mt-1">
              Hệ thống tự đối chiếu tháng hiện tại (giờ Việt Nam) và bật đúng giao diện mùa đã lên lịch bên dưới.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onChangeSeasonalTheme({ ...cfg, mode: 'MANUAL' })}
            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
              cfg.mode === 'MANUAL'
                ? 'border-blue-800 bg-blue-50/70 ring-1 ring-blue-800/30'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-950 inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600" />
                Chọn cố định một mùa thủ công
              </span>
              {cfg.mode === 'MANUAL' && <Check className="w-4 h-4 text-blue-800" />}
            </div>
            <p className="text-[11px] text-slate-600 mt-1">
              Khóa toàn bộ Frontend ở đúng 1 template mùa bất kỳ (phù hợp sự kiện khai giảng, hè, Tết...).
            </p>
          </button>
        </div>

        {/* 4 Season Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SEASON_ORDER.map((sKey) => {
            const theme = SEASON_THEMES[sKey];
            const Icon = SEASON_ICONS[sKey];
            const isSelectedManual = cfg.mode === 'MANUAL' && cfg.manualSeason === sKey;
            const isCurrentlyLive = resolvedNowSeason === sKey;
            return (
              <button
                key={sKey}
                type="button"
                onClick={() =>
                  onChangeSeasonalTheme({
                    ...cfg,
                    mode: 'MANUAL',
                    manualSeason: sKey,
                  })
                }
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelectedManual
                    ? 'border-slate-900 ring-2 ring-slate-900/20 bg-white shadow-sm'
                    : isCurrentlyLive
                      ? 'border-blue-300 bg-blue-50/30'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-white"
                    style={{ backgroundColor: theme.accentPrimaryHex }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="flex items-center gap-1">
                    {theme.swatchColors.map((hex) => (
                      <span
                        key={hex}
                        className="w-3.5 h-3.5 rounded-full border border-white shadow-xs"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs font-extrabold text-slate-950 mt-2.5">{theme.nameVi}</p>
                <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{theme.motto}</p>
                <p className="text-[10px] font-semibold text-slate-500 mt-2">
                  Lịch: Tháng {cfg.schedule[sKey].join(', ') || '—'}
                </p>
              </button>
            );
          })}
        </div>

        {/* 12-Month Interactive Schedule Matrix */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-800">
              Lịch trình tự chuyển mùa theo từng tháng trong năm (Tháng 1 – 12)
            </p>
            <button
              type="button"
              onClick={() =>
                onChangeSeasonalTheme({
                  ...cfg,
                  schedule: {
                    SPRING: [...DEFAULT_SEASONAL_SCHEDULE.SPRING],
                    SUMMER: [...DEFAULT_SEASONAL_SCHEDULE.SUMMER],
                    AUTUMN: [...DEFAULT_SEASONAL_SCHEDULE.AUTUMN],
                    WINTER: [...DEFAULT_SEASONAL_SCHEDULE.WINTER],
                  },
                })
              }
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Khôi phục mặc định 4 quý</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((month) => {
              const owner = getMonthOwner(month);
              const ownerTheme = SEASON_THEMES[owner];
              return (
                <div
                  key={month}
                  className="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-xs font-bold text-slate-800">
                      Tháng {month}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: ownerTheme.accentPrimaryHex }}
                    />
                  </div>
                  <select
                    aria-label={`Chọn mùa cho Tháng ${month}`}
                    value={owner}
                    onChange={(e) => assignMonthToSeason(month, e.target.value as SeasonKey)}
                    className="w-full h-7 px-1.5 text-[11px] font-semibold border border-slate-200 rounded bg-slate-50 text-slate-800"
                  >
                    {SEASON_ORDER.map((sk) => (
                      <option key={sk} value={sk}>
                        {SEASON_THEMES[sk].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.allowVisitorPreview}
              onChange={(e) =>
                onChangeSeasonalTheme({ ...cfg, allowVisitorPreview: e.target.checked })
              }
            />
            <span>
              Cho phép phụ huynh &amp; khách bấm xem thử nhanh 4 giao diện Xuân · Hạ · Thu · Đông trên đầu trang chủ
            </span>
          </label>
        </div>
      </div>

      {/* PANEL 2: HERO INTRO CAROUSEL SLIDES MANAGER */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              Quản lý Slide chuyển động giới thiệu Trung tâm (Đầu trang Frontend)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chỉnh sửa tiêu đề, nội dung, nút hành động và ảnh bìa cho từng slide ({slides.length}/8 slide). Ảnh tải lên được tối ưu 16:9 bằng code thuần 100%.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => onChangeHeroSlides(DEFAULT_HERO_SLIDES.map((s) => ({ ...s })))}
              className="inline-flex items-center gap-1.5 px-3 h-9 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Khôi phục 4 slide mẫu</span>
            </button>
            <button
              type="button"
              onClick={addSlide}
              disabled={slides.length >= 8}
              className="inline-flex items-center gap-1.5 px-3 h-9 text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm Slide</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSaveNow}
              className="inline-flex items-center gap-1.5 px-4 h-9 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Đang lưu...' : 'Lưu Slide'}</span>
            </button>
          </div>
        </div>

        {uploadNotice && (
          <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
            {uploadNotice}
          </div>
        )}

        <div className="space-y-4">
          {slides.map((slide, idx) => {
            const isGalleryOpen = galleryOpenSlideId === slide.id;
            return (
              <div
                key={slide.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-extrabold text-blue-950">
                    SLIDE 0{idx + 1} · {slide.title.slice(0, 52)}
                    {slide.title.length > 52 ? '...' : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSlide(idx, -1)}
                      title="Đưa lên trên"
                      className="w-7 h-7 rounded border border-slate-200 bg-white hover:bg-slate-100 inline-flex items-center justify-center text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => moveSlide(idx, 1)}
                      title="Đưa xuống dưới"
                      className="w-7 h-7 rounded border border-slate-200 bg-white hover:bg-slate-100 inline-flex items-center justify-center text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={slides.length <= 1}
                      onClick={() => removeSlide(idx)}
                      title="Xóa slide"
                      className="w-7 h-7 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 inline-flex items-center justify-center text-rose-700 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid lg:grid-cols-12 gap-4">
                  {/* Left: Preview & Image Picker */}
                  <div className="lg:col-span-4 space-y-2">
                    <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 bg-slate-200">
                      <img
                        src={sanitizeSafeUrl(slide.imageUrl, true) || '/assets/activities/classroom_review.jpg'}
                        alt={slide.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={uploadingSlideId === slide.id}
                        onClick={() => {
                          uploadTargetSlideRef.current = slide.id;
                          fileInputRef.current?.click();
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingSlideId === slide.id ? 'Đang nén...' : 'Tải ảnh lên'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setGalleryOpenSlideId(isGalleryOpen ? null : slide.id)
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-blue-50 border border-blue-200 hover:bg-blue-100 text-[11px] font-bold text-blue-900 cursor-pointer whitespace-nowrap"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Thư viện ({ACTIVITY_PRESET_GALLERY.length})</span>
                      </button>
                    </div>
                  </div>

                  {/* Right: Text & CTA fields */}
                  <div className="lg:col-span-8 grid sm:grid-cols-2 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Dòng nhãn trên tiêu đề (Eyebrow)
                      </label>
                      <input
                        type="text"
                        value={slide.eyebrow}
                        onChange={(e) => updateSlide(idx, { eyebrow: e.target.value })}
                        className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Tiêu đề chính của Slide
                      </label>
                      <input
                        type="text"
                        value={slide.title}
                        onChange={(e) => updateSlide(idx, { title: e.target.value })}
                        className="w-full h-9 px-2.5 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Nội dung mô tả
                      </label>
                      <textarea
                        rows={2}
                        value={slide.subtitle}
                        onChange={(e) => updateSlide(idx, { subtitle: e.target.value })}
                        className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Dòng điểm nhấn (Highlight)
                      </label>
                      <input
                        type="text"
                        value={slide.highlightNote}
                        onChange={(e) => updateSlide(idx, { highlightNote: e.target.value })}
                        className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Nút chính (Tên &amp; Đích đến)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={slide.ctaPrimaryLabel}
                          onChange={(e) => updateSlide(idx, { ctaPrimaryLabel: e.target.value })}
                          className="w-1/2 h-8 px-2 text-xs bg-white border border-slate-300 rounded-lg"
                        />
                        <select
                          value={slide.ctaPrimaryTarget}
                          onChange={(e) =>
                            updateSlide(idx, {
                              ctaPrimaryTarget: e.target.value as HeroSlideActionTarget,
                            })
                          }
                          className="w-1/2 h-8 px-1.5 text-[11px] bg-white border border-slate-300 rounded-lg"
                        >
                          {ACTION_TARGET_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Nút phụ (Tên &amp; Đích đến)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={slide.ctaSecondaryLabel}
                          onChange={(e) => updateSlide(idx, { ctaSecondaryLabel: e.target.value })}
                          className="w-1/2 h-8 px-2 text-xs bg-white border border-slate-300 rounded-lg"
                        />
                        <select
                          value={slide.ctaSecondaryTarget}
                          onChange={(e) =>
                            updateSlide(idx, {
                              ctaSecondaryTarget: e.target.value as HeroSlideActionTarget,
                            })
                          }
                          className="w-1/2 h-8 px-1.5 text-[11px] bg-white border border-slate-300 rounded-lg"
                        >
                          {ACTION_TARGET_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Inline 20-image Contextual Library Picker */}
                {isGalleryOpen && (
                  <div className="pt-3 border-t border-slate-200 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {ACTIVITY_TOPIC_FILTERS.map((tf) => (
                        <button
                          key={tf.id}
                          type="button"
                          onClick={() => setGalleryTopic(tf.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                            galleryTopic === tf.id
                              ? 'bg-blue-900 text-white'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tf.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                      {filteredGallery.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            updateSlide(idx, { imageUrl: preset.url });
                            setGalleryOpenSlideId(null);
                          }}
                          className={`rounded-lg overflow-hidden border text-left transition-all cursor-pointer ${
                            slide.imageUrl === preset.url
                              ? 'border-blue-900 ring-2 ring-blue-900/30'
                              : 'border-slate-200 hover:border-blue-400'
                          }`}
                        >
                          <div className="aspect-video bg-slate-200 overflow-hidden">
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <p className="p-1.5 text-[10px] font-medium text-slate-700 truncate bg-white">
                            {preset.label}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
