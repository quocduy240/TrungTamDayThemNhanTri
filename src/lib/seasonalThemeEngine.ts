export type SeasonKey = 'SPRING' | 'SUMMER' | 'AUTUMN' | 'WINTER';

export type SeasonalScheduleMap = Record<SeasonKey, number[]>;

export interface SeasonalThemeConfig {
  mode: 'AUTO_BY_CALENDAR' | 'MANUAL';
  manualSeason: SeasonKey;
  allowVisitorPreview: boolean;
  schedule: SeasonalScheduleMap;
}

export type HeroSlideActionTarget = 'COURSES' | 'PARENT_PORTAL' | 'TIMETABLE' | 'ZALO';

export interface HeroSlideItem {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  highlightNote: string;
  imageUrl: string;
  ctaPrimaryLabel: string;
  ctaPrimaryTarget: HeroSlideActionTarget;
  ctaSecondaryLabel: string;
  ctaSecondaryTarget: HeroSlideActionTarget;
  seasonTag?: SeasonKey | 'ALL';
}

export interface SeasonVisualTheme {
  key: SeasonKey;
  nameVi: string;
  shortLabel: string;
  motto: string;
  greetingLine: string;
  monthsHint: string;
  pageBgClass: string;
  surfaceTintClass: string;
  cardBorderClass: string;
  accentPrimaryHex: string;
  accentSecondaryHex: string;
  accentSoftBgClass: string;
  accentBorderClass: string;
  accentTextClass: string;
  marqueeBgClass: string;
  marqueeAccentClass: string;
  heroFrameBorderClass: string;
  heroScrimClass: string;
  buttonPrimaryClass: string;
  buttonSecondaryClass: string;
  stepActiveRingClass: string;
  stepNumberBgClass: string;
  motifType: 'BLOSSOM' | 'SUNRAY' | 'MAPLE' | 'SNOWSTAR';
  swatchColors: [string, string, string];
}

export const SEASON_ORDER: SeasonKey[] = ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'];

export const DEFAULT_SEASONAL_SCHEDULE: SeasonalScheduleMap = {
  SPRING: [1, 2, 3],
  SUMMER: [4, 5, 6],
  AUTUMN: [7, 8, 9],
  WINTER: [10, 11, 12],
};

export const DEFAULT_SEASONAL_THEME_CONFIG: SeasonalThemeConfig = {
  mode: 'AUTO_BY_CALENDAR',
  manualSeason: 'SPRING',
  allowVisitorPreview: true,
  schedule: {
    SPRING: [1, 2, 3],
    SUMMER: [4, 5, 6],
    AUTUMN: [7, 8, 9],
    WINTER: [10, 11, 12],
  },
};

export const SEASON_THEMES: Record<SeasonKey, SeasonVisualTheme> = {
  SPRING: {
    key: 'SPRING',
    nameVi: 'Mùa Xuân · Khởi Sắc',
    shortLabel: 'Xuân',
    motto: 'Gieo mầm tri thức — Vui học mỗi ngày',
    greetingLine: 'Xuân Khởi Sắc · Đồng hành cùng con vững nền tảng từ đầu năm',
    monthsHint: 'Tháng 1 – 3',
    pageBgClass: 'bg-[#FFFBF7]',
    surfaceTintClass: 'bg-[#FFF5F5]',
    cardBorderClass: 'border-[#F8D7DA]',
    accentPrimaryHex: '#BE123C',
    accentSecondaryHex: '#D97706',
    accentSoftBgClass: 'bg-rose-50',
    accentBorderClass: 'border-rose-200',
    accentTextClass: 'text-rose-800',
    marqueeBgClass: 'bg-gradient-to-r from-[#881337] via-[#BE123C] to-[#B45309]',
    marqueeAccentClass: 'text-amber-200',
    heroFrameBorderClass: 'border-rose-200/80',
    heroScrimClass: 'from-[#3B0A1A]/90 via-[#3B0A1A]/55 to-transparent',
    buttonPrimaryClass: 'bg-[#BE123C] hover:bg-[#9F1239] text-white shadow-rose-900/20',
    buttonSecondaryClass: 'bg-white/95 hover:bg-rose-50 text-[#881337] border border-rose-200',
    stepActiveRingClass: 'border-[#BE123C] bg-rose-50/75 shadow-md shadow-rose-900/10',
    stepNumberBgClass: 'bg-[#BE123C] text-white',
    motifType: 'BLOSSOM',
    swatchColors: ['#BE123C', '#F59E0B', '#059669'],
  },
  SUMMER: {
    key: 'SUMMER',
    nameVi: 'Mùa Hạ · Rực Rỡ',
    shortLabel: 'Hạ',
    motto: 'Học hè hào hứng — Bứt phá tư duy',
    greetingLine: 'Hạ Rực Rỡ · Bồi dưỡng kiến thức, khơi nguồn sáng tạo mùa hè',
    monthsHint: 'Tháng 4 – 6',
    pageBgClass: 'bg-[#F7FCFF]',
    surfaceTintClass: 'bg-[#EEF8FF]',
    cardBorderClass: 'border-sky-200/90',
    accentPrimaryHex: '#0369A1',
    accentSecondaryHex: '#EA580C',
    accentSoftBgClass: 'bg-sky-50',
    accentBorderClass: 'border-sky-200',
    accentTextClass: 'text-sky-900',
    marqueeBgClass: 'bg-gradient-to-r from-[#0C4A6E] via-[#0369A1] to-[#C2410C]',
    marqueeAccentClass: 'text-amber-200',
    heroFrameBorderClass: 'border-sky-200/80',
    heroScrimClass: 'from-[#082F49]/90 via-[#0C4A6E]/55 to-transparent',
    buttonPrimaryClass: 'bg-[#0369A1] hover:bg-[#075985] text-white shadow-sky-900/20',
    buttonSecondaryClass: 'bg-white/95 hover:bg-sky-50 text-[#0C4A6E] border border-sky-200',
    stepActiveRingClass: 'border-[#0369A1] bg-sky-50/80 shadow-md shadow-sky-900/10',
    stepNumberBgClass: 'bg-[#0369A1] text-white',
    motifType: 'SUNRAY',
    swatchColors: ['#0369A1', '#F97316', '#0EA5E9'],
  },
  AUTUMN: {
    key: 'AUTUMN',
    nameVi: 'Mùa Thu · Tựu Trường',
    shortLabel: 'Thu',
    motto: 'Kèm sát từng ngày — Tự tin tỏa sáng',
    greetingLine: 'Thu Tựu Trường · Xếp lớp đúng năng lực, soạn trả bài chu đáo',
    monthsHint: 'Tháng 7 – 9',
    pageBgClass: 'bg-[#FDFBF7]',
    surfaceTintClass: 'bg-[#FEF6EB]',
    cardBorderClass: 'border-amber-200/90',
    accentPrimaryHex: '#1E3A8A',
    accentSecondaryHex: '#C2410C',
    accentSoftBgClass: 'bg-amber-50',
    accentBorderClass: 'border-amber-200',
    accentTextClass: 'text-amber-900',
    marqueeBgClass: 'bg-gradient-to-r from-[#1E3A8A] via-[#92400E] to-[#B45309]',
    marqueeAccentClass: 'text-amber-200',
    heroFrameBorderClass: 'border-amber-200/80',
    heroScrimClass: 'from-[#172554]/92 via-[#1E3A8A]/55 to-transparent',
    buttonPrimaryClass: 'bg-[#1E3A8A] hover:bg-[#172554] text-white shadow-blue-950/20',
    buttonSecondaryClass: 'bg-white/95 hover:bg-amber-50 text-[#1E3A8A] border border-amber-200',
    stepActiveRingClass: 'border-[#B45309] bg-amber-50/80 shadow-md shadow-amber-900/10',
    stepNumberBgClass: 'bg-[#1E3A8A] text-white',
    motifType: 'MAPLE',
    swatchColors: ['#1E3A8A', '#D97706', '#0F766E'],
  },
  WINTER: {
    key: 'WINTER',
    nameVi: 'Mùa Đông · Ấm Áp',
    shortLabel: 'Đông',
    motto: 'Đồng hành ôn thi — Về đích rực rỡ',
    greetingLine: 'Đông Ấm Áp · Tăng tốc học kỳ, thầy cô và phụ huynh cùng sát cánh',
    monthsHint: 'Tháng 10 – 12',
    pageBgClass: 'bg-[#F8FAFC]',
    surfaceTintClass: 'bg-[#EEF2FF]',
    cardBorderClass: 'border-indigo-200/90',
    accentPrimaryHex: '#312E81',
    accentSecondaryHex: '#0F766E',
    accentSoftBgClass: 'bg-indigo-50',
    accentBorderClass: 'border-indigo-200',
    accentTextClass: 'text-indigo-900',
    marqueeBgClass: 'bg-gradient-to-r from-[#1E1B4B] via-[#312E81] to-[#0F766E]',
    marqueeAccentClass: 'text-teal-200',
    heroFrameBorderClass: 'border-indigo-200/80',
    heroScrimClass: 'from-[#1E1B4B]/92 via-[#312E81]/55 to-transparent',
    buttonPrimaryClass: 'bg-[#312E81] hover:bg-[#1E1B4B] text-white shadow-indigo-950/20',
    buttonSecondaryClass: 'bg-white/95 hover:bg-indigo-50 text-[#312E81] border border-indigo-200',
    stepActiveRingClass: 'border-[#312E81] bg-indigo-50/80 shadow-md shadow-indigo-900/10',
    stepNumberBgClass: 'bg-[#312E81] text-white',
    motifType: 'SNOWSTAR',
    swatchColors: ['#312E81', '#0F766E', '#D97706'],
  },
};

export const DEFAULT_HERO_SLIDES: HeroSlideItem[] = [
  {
    id: 'slide-nhantri-welcome',
    eyebrow: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí · Since 2023',
    title: 'Nơi mỗi học sinh được thấu hiểu, kèm sát và tiến bộ từng ngày',
    subtitle:
      'Sĩ số tinh gọn, phân nhóm theo đúng lớp trường tại Long Xuyên (Lý Thường Kiệt, Nguyễn Trãi, Bình Khánh, THSP...) giúp các em hiểu sâu bài ngay tại lớp và thêm yêu việc học.',
    highlightNote: 'Cơ sở 1: 35 Lý Thường Kiệt · Cơ sở 2: 80B Lê Lợi, P. Long Xuyên',
    imageUrl: '/assets/activities/classroom_review.jpg',
    ctaPrimaryLabel: 'Xem khóa học & Học phí',
    ctaPrimaryTarget: 'COURSES',
    ctaSecondaryLabel: 'Mở Học bạ Online',
    ctaSecondaryTarget: 'PARENT_PORTAL',
    seasonTag: 'ALL',
  },
  {
    id: 'slide-soan-tra-bai',
    eyebrow: 'Quy trình độc quyền · Kèm sát 4 bước mỗi ngày',
    title: 'Giảng dạy bộ môn song hành cùng Ca Trả bài & Soạn bài hằng ngày',
    subtitle:
      'Thầy cô chuyên môn giảng kiến thức mới dễ hiểu; giáo viên quản nhiệm trực tiếp kiểm tra bài cũ, hướng dẫn hoàn thành bài tập trước khi về nhà để phụ huynh hoàn toàn an tâm.',
    highlightNote: 'Tự động bố trí ca tối 17h30–19h00 khi trùng lịch Thể dục tại trường',
    imageUrl: '/assets/activities/primary_tutoring.jpg',
    ctaPrimaryLabel: 'Xem Thời khóa biểu',
    ctaPrimaryTarget: 'TIMETABLE',
    ctaSecondaryLabel: 'Tư vấn Zalo Cô Mẫn',
    ctaSecondaryTarget: 'ZALO',
    seasonTag: 'ALL',
  },
  {
    id: 'slide-tu-duy-chuyen-de',
    eyebrow: 'Tiểu học · THCS · Luyện thi Tuyển sinh 10',
    title: 'Vững kiến thức Toán – Văn – Anh – KHTN, tự tin chinh phục kỳ thi',
    subtitle:
      'Lộ trình cá nhân hóa từ lấy lại căn bản đến bồi dưỡng nâng cao, luyện đề sát cấu trúc Sở GD&ĐT An Giang, rèn tư duy mạch lạc và kỹ năng trình bày khoa học.',
    highlightNote: 'Đánh giá đầu vào miễn phí · Xếp lớp đúng năng lực thực tế',
    imageUrl: '/assets/activities/science_workshop.jpg',
    ctaPrimaryLabel: 'Đăng ký kiểm tra đầu vào',
    ctaPrimaryTarget: 'ZALO',
    ctaSecondaryLabel: 'Khám phá lớp học',
    ctaSecondaryTarget: 'COURSES',
    seasonTag: 'ALL',
  },
  {
    id: 'slide-ket-noi-phu-huynh',
    eyebrow: 'Kết nối yêu thương · Minh bạch tiến bộ',
    title: 'Phụ huynh đồng hành sát sao qua Học bạ Online & Báo cáo Zalo',
    subtitle:
      'Cập nhật điểm danh từng buổi, bài kiểm tra, nhận xét chi tiết của giáo viên và lịch học đồng bộ Google Calendar giúp gia đình và trung tâm chung nhịp bước vì tương lai con.',
    highlightNote: 'Hơn 95% phụ huynh hài lòng với sự tiến bộ rõ rệt sau 1 học kỳ',
    imageUrl: '/assets/activities/parent_connection.jpg',
    ctaPrimaryLabel: 'Tra cứu Học bạ Online',
    ctaPrimaryTarget: 'PARENT_PORTAL',
    ctaSecondaryLabel: 'Liên hệ Cô Mẫn',
    ctaSecondaryTarget: 'ZALO',
    seasonTag: 'ALL',
  },
];

export function isSeasonKey(value: unknown): value is SeasonKey {
  return value === 'SPRING' || value === 'SUMMER' || value === 'AUTUMN' || value === 'WINTER';
}

export function sanitizeSeasonalThemeConfig(raw: unknown): SeasonalThemeConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SEASONAL_THEME_CONFIG,
      schedule: { ...DEFAULT_SEASONAL_SCHEDULE },
    };
  }
  const src = raw as Partial<SeasonalThemeConfig>;
  const mode = src.mode === 'MANUAL' ? 'MANUAL' : 'AUTO_BY_CALENDAR';
  const manualSeason = isSeasonKey(src.manualSeason) ? src.manualSeason : 'SPRING';
  const allowVisitorPreview = typeof src.allowVisitorPreview === 'boolean' ? src.allowVisitorPreview : true;

  const schedule: SeasonalScheduleMap = {
    SPRING: [],
    SUMMER: [],
    AUTUMN: [],
    WINTER: [],
  };

  const rawSchedule = src.schedule && typeof src.schedule === 'object' ? src.schedule : DEFAULT_SEASONAL_SCHEDULE;
  const assigned = new Set<number>();

  for (const season of SEASON_ORDER) {
    const arr = Array.isArray((rawSchedule as Record<string, unknown>)[season])
      ? ((rawSchedule as Record<string, unknown>)[season] as unknown[])
      : DEFAULT_SEASONAL_SCHEDULE[season];
    const cleanMonths: number[] = [];
    for (const m of arr) {
      const n = Number(m);
      if (Number.isInteger(n) && n >= 1 && n <= 12 && !assigned.has(n)) {
        assigned.add(n);
        cleanMonths.push(n);
      }
    }
    schedule[season] = cleanMonths.sort((a, b) => a - b);
  }

  // Ensure every month 1..12 belongs to at least one season deterministically.
  for (let m = 1; m <= 12; m++) {
    if (!assigned.has(m)) {
      const fallbackSeason: SeasonKey =
        m <= 3 ? 'SPRING' : m <= 6 ? 'SUMMER' : m <= 9 ? 'AUTUMN' : 'WINTER';
      schedule[fallbackSeason].push(m);
      schedule[fallbackSeason].sort((a, b) => a - b);
    }
  }

  return { mode, manualSeason, allowVisitorPreview, schedule };
}

function isSafeSlideImageUrl(url: unknown): string {
  const s = String(url || '').trim();
  if (!s) return '/assets/activities/classroom_review.jpg';
  if (
    s.startsWith('/assets/') ||
    s.startsWith('/api/v1/media/') ||
    s.startsWith('https://') ||
    s.startsWith('http://') ||
    s.startsWith('data:image/')
  ) {
    return s;
  }
  return '/assets/activities/classroom_review.jpg';
}

function normalizeSlideActionTarget(val: unknown, fallback: HeroSlideActionTarget): HeroSlideActionTarget {
  if (val === 'COURSES' || val === 'PARENT_PORTAL' || val === 'TIMETABLE' || val === 'ZALO') {
    return val;
  }
  return fallback;
}

export function sanitizeHeroSlides(raw: unknown): HeroSlideItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_HERO_SLIDES.map((s) => ({ ...s }));
  }
  const cleaned: HeroSlideItem[] = [];
  for (let i = 0; i < Math.min(raw.length, 8); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<HeroSlideItem>;
    const title = String(obj.title || '').trim();
    if (!title) continue;
    cleaned.push({
      id: String(obj.id || `slide-${i + 1}`).trim().slice(0, 64),
      eyebrow: String(obj.eyebrow || 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí').trim().slice(0, 120),
      title: title.slice(0, 180),
      subtitle: String(obj.subtitle || '').trim().slice(0, 420),
      highlightNote: String(obj.highlightNote || '').trim().slice(0, 160),
      imageUrl: isSafeSlideImageUrl(obj.imageUrl),
      ctaPrimaryLabel: String(obj.ctaPrimaryLabel || 'Xem khóa học').trim().slice(0, 48),
      ctaPrimaryTarget: normalizeSlideActionTarget(obj.ctaPrimaryTarget, 'COURSES'),
      ctaSecondaryLabel: String(obj.ctaSecondaryLabel || 'Mở Học bạ Online').trim().slice(0, 48),
      ctaSecondaryTarget: normalizeSlideActionTarget(obj.ctaSecondaryTarget, 'PARENT_PORTAL'),
      seasonTag: obj.seasonTag && isSeasonKey(obj.seasonTag) ? obj.seasonTag : 'ALL',
    });
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_HERO_SLIDES.map((s) => ({ ...s }));
}

/**
 * Deterministically resolves the active seasonal template from backend config and calendar month (Asia/Ho_Chi_Minh).
 */
export function resolveActiveSeason(config?: SeasonalThemeConfig | null, now = new Date()): SeasonKey {
  const safe = sanitizeSeasonalThemeConfig(config);
  if (safe.mode === 'MANUAL') {
    return safe.manualSeason;
  }
  // Compute month in Vietnam UTC+7 cleanly without relying on host TZ.
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const currentMonth = vnTime.getUTCMonth() + 1;
  for (const season of SEASON_ORDER) {
    if (safe.schedule[season].includes(currentMonth)) {
      return season;
    }
  }
  return currentMonth <= 3 ? 'SPRING' : currentMonth <= 6 ? 'SUMMER' : currentMonth <= 9 ? 'AUTUMN' : 'WINTER';
}

export function getSeasonTheme(season: SeasonKey): SeasonVisualTheme {
  return SEASON_THEMES[season] || SEASON_THEMES.AUTUMN;
}
