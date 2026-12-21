import type { SocialActivityPost } from '../types';

export type ActivityImageTopic =
  | 'ALL'
  | 'MATH_SCIENCE'
  | 'ENGLISH'
  | 'LITERATURE'
  | 'PRIMARY'
  | 'EXAM_PREP'
  | 'REVIEW_GROUP'
  | 'AWARDS'
  | 'PARENT_COMMUNITY';

export interface ActivityPresetImage {
  id: string;
  url: string;
  label: string;
  category: string;
  topic: Exclude<ActivityImageTopic, 'ALL'>;
  keywords: string[];
}

export const ACTIVITY_TOPIC_FILTERS: Array<{ id: ActivityImageTopic; label: string }> = [
  { id: 'ALL', label: 'Tất cả (20)' },
  { id: 'REVIEW_GROUP', label: 'Trả bài & Kèm sát' },
  { id: 'MATH_SCIENCE', label: 'Toán & KHTN' },
  { id: 'ENGLISH', label: 'Tiếng Anh' },
  { id: 'LITERATURE', label: 'Ngữ Văn' },
  { id: 'PRIMARY', label: 'Tiểu học' },
  { id: 'EXAM_PREP', label: 'Luyện thi' },
  { id: 'AWARDS', label: 'Tuyên dương' },
  { id: 'PARENT_COMMUNITY', label: 'Phụ huynh & Ngoại khóa' },
];

/**
 * Curated 20-image multi-topic educational library tailored to Trung Tâm Nhân Trí.
 * Combines 10 bespoke thematic scenes + 10 authentic Nhân Trí classroom photographs.
 * Zero external fragile URLs — served reliably from /assets/... in dev, Express, and Cloudflare Worker.
 */
export const ACTIVITY_PRESET_GALLERY: ActivityPresetImage[] = [
  {
    id: 'preset-classroom-review',
    url: '/assets/activities/classroom_review.webp',
    label: 'Giờ kèm sát & trả bài nhóm nhỏ',
    category: 'Trả bài & Phụ đạo',
    topic: 'REVIEW_GROUP',
    keywords: ['tra bai', 'soan bai', 'kem sat', 'nhom nho', 'phu dao', 'bai tap', 'quan nhiem'],
  },
  {
    id: 'preset-math-geometry',
    url: '/assets/activities/math_geometry.webp',
    label: 'Chuyên đề Toán học & Tư duy hình học',
    category: 'Chuyên đề bộ môn',
    topic: 'MATH_SCIENCE',
    keywords: ['toan', 'hinh hoc', 'dai so', 'tu duy', 'giai toan', 'chuyen de', 'so hoc', 'phuong trinh'],
  },
  {
    id: 'preset-english-speaking',
    url: '/assets/activities/english_speaking.webp',
    label: 'Lớp Tiếng Anh giao tiếp & Từ vựng thực hành',
    category: 'Chuyên đề bộ môn',
    topic: 'ENGLISH',
    keywords: ['tieng anh', 'anh van', 'english', 'giao tiep', 'ngu phap', 'tu vung', 'nghe noi', 'ielts', 'starters', 'movers'],
  },
  {
    id: 'preset-literature-reading',
    url: '/assets/activities/literature_reading.webp',
    label: 'Bồi dưỡng Ngữ Văn, đọc hiểu & nghị luận',
    category: 'Chuyên đề bộ môn',
    topic: 'LITERATURE',
    keywords: ['ngu van', 'van hoc', 'tap lam van', 'doc hieu', 'nghi luan', 'viet van', 'cam thu', 'doc sach'],
  },
  {
    id: 'preset-primary-tutoring',
    url: '/assets/activities/primary_tutoring.webp',
    label: 'Kèm sát Tiểu học — Rèn chữ & Soạn bài hằng ngày',
    category: 'Tiểu học & Rèn nền tảng',
    topic: 'PRIMARY',
    keywords: ['tieu hoc', 'lop 1', 'lop 2', 'lop 3', 'lop 4', 'lop 5', 'ren chu', 'ban tru', 'soan bai', 'cham ngoan'],
  },
  {
    id: 'preset-exam-prep',
    url: '/assets/activities/exam_prep.webp',
    label: 'Luyện đề Tuyển sinh 10 & Kiểm tra định kỳ',
    category: 'Luyện thi & Kiểm tra',
    topic: 'EXAM_PREP',
    keywords: ['luyen thi', 'tuyen sinh', 'lop 9', 'lop 10', 'thi thu', 'de thi', 'kiem tra', 'hoc ky', 'on thi', 'giua ky', 'cuoi ky'],
  },
  {
    id: 'preset-award-ceremony',
    url: '/assets/activities/award_ceremony.webp',
    label: 'Tuyên dương học sinh xuất sắc & tiến bộ vượt bậc',
    category: 'Tuyên dương',
    topic: 'AWARDS',
    keywords: ['tuyen duong', 'khen thuong', 'hoc sinh gioi', 'diem 10', 'thu khoa', 'thanh tich', 'vinh danh', 'phan thuong', 'xuat sac'],
  },
  {
    id: 'preset-science-workshop',
    url: '/assets/activities/science_workshop.webp',
    label: 'Chuyên đề Khoa học Tự nhiên — Lý, Hóa, Sinh trực quan',
    category: 'Chuyên đề bộ môn',
    topic: 'MATH_SCIENCE',
    keywords: ['khoa hoc', 'khtn', 'vat ly', 'hoa hoc', 'sinh hoc', 'thi nghiem', 'tu nhien', 'thuc hanh'],
  },
  {
    id: 'preset-parent-connection',
    url: '/assets/activities/parent_connection.webp',
    label: 'Kết nối phụ huynh — Trao đổi lộ trình học tập',
    category: 'Phụ huynh & Tư vấn',
    topic: 'PARENT_COMMUNITY',
    keywords: ['phu huynh', 'tu van', 'hoc ba', 'zalo', 'bao cao', 'dong hanh', 'hop phu huynh', 'chieu sinh', 'khai giang'],
  },
  {
    id: 'preset-summer-camp-joy',
    url: '/assets/activities/summer_camp_joy.webp',
    label: 'Khóa học Hè vui vẻ & Hoạt động gắn kết thầy trò',
    category: 'Hoạt động ngoại khóa',
    topic: 'PARENT_COMMUNITY',
    keywords: ['mua he', 'khoa he', 'ngoai khoa', 'trai he', 'vui hoc', 'giao luu', 'tro choi', 'ky nang', 'gan ket'],
  },
  {
    id: 'real-nt-9559',
    url: '/assets/aistudio/IMG_9559_62d21d91.webp',
    label: 'Toàn cảnh lớp học thực tế Trung Tâm Nhân Trí',
    category: 'Hoạt động lớp học',
    topic: 'REVIEW_GROUP',
    keywords: ['lop hoc', 'co so', 'nhan tri', 'long xuyen', 'thuc te', 'khai giang', 'chieu sinh'],
  },
  {
    id: 'real-nt-9534',
    url: '/assets/aistudio/IMG_9534_fd106b28.webp',
    label: 'Học sinh trao đổi bài sôi nổi tại Cơ sở 1',
    category: 'Hoạt động lớp học',
    topic: 'REVIEW_GROUP',
    keywords: ['co so 1', 'ly thuong kiet', 'thao luan', 'nhom', 'hoc sinh', 'lop thcs'],
  },
  {
    id: 'real-nt-9538',
    url: '/assets/aistudio/IMG_9538_cadb03a1.webp',
    label: 'Tiết học bồi dưỡng kiến thức nền tảng THCS',
    category: 'Hoạt động lớp học',
    topic: 'MATH_SCIENCE',
    keywords: ['boi duong', 'nen tang', 'thcs', 'lop 6', 'lop 7', 'lop 8', 'kien thuc'],
  },
  {
    id: 'real-nt-9542',
    url: '/assets/aistudio/IMG_9542_4ffccfa4.webp',
    label: 'Không gian học tập sáng sủa, sạch đẹp, chuẩn mực',
    category: 'Cơ sở vật chất',
    topic: 'PARENT_COMMUNITY',
    keywords: ['co so vat chat', 'phong hoc', 'co so 2', 'le loi', 'moi truong', 'an toan'],
  },
  {
    id: 'real-nt-9551',
    url: '/assets/aistudio/IMG_9551_61755866.webp',
    label: 'Giáo viên trực tiếp hướng dẫn từng học sinh',
    category: 'Trả bài & Phụ đạo',
    topic: 'REVIEW_GROUP',
    keywords: ['giao vien', 'huong dan', 'kem rieng', 'sua bai', 'cham bai', 'tan tam'],
  },
  {
    id: 'real-nt-9561',
    url: '/assets/aistudio/IMG_9561_5011e394.webp',
    label: 'Giờ tự học & hoàn thành bài tập trước khi về nhà',
    category: 'Trả bài & Phụ đạo',
    topic: 'PRIMARY',
    keywords: ['tu hoc', 'hoan thanh', 'bai tap', 'ca toi', 'thoi khoa bieu', 'buoi hoc'],
  },
  {
    id: 'real-nt-9566',
    url: '/assets/aistudio/IMG_9566_d1cc9d74.webp',
    label: 'Hoạt động nhóm cuối tuần & giao lưu học tập',
    category: 'Hoạt động ngoại khóa',
    topic: 'PARENT_COMMUNITY',
    keywords: ['cuoi tuan', 'nhom', 'giao luu', 'thi dua', 'nang dong', 'tu tin'],
  },
  {
    id: 'real-nt-9567',
    url: '/assets/aistudio/IMG_9567_b3861143.webp',
    label: 'Khoảnh khắc gắn kết và tôn vinh nỗ lực thầy trò',
    category: 'Tuyên dương',
    topic: 'AWARDS',
    keywords: ['thay tro', 'yeu thuong', 'chia se', 'ky niem', 'tien bo', 'dong vien'],
  },
  {
    id: 'real-nt-9568',
    url: '/assets/aistudio/IMG_9568_3d65bd83.webp',
    label: 'Tập trung luyện tập nâng cao chuẩn bị kiểm tra',
    category: 'Luyện thi & Kiểm tra',
    topic: 'EXAM_PREP',
    keywords: ['tap trung', 'luyen tap', 'nang cao', 'de cuong', 'kiem tra', 'on tap'],
  },
  {
    id: 'real-nt-og-brand',
    url: '/assets/aistudio/og-share.jpg',
    label: 'Thông báo chính thức Trung Tâm Dạy Thêm Nhân Trí',
    category: 'Thông báo trung tâm',
    topic: 'PARENT_COMMUNITY',
    keywords: ['thong bao', 'lich nghi', 'lich hoc', 'hoc phi', 'chinh thuc', 'trung tam'],
  },
];

export const LEGACY_DEFAULT_ACTIVITY_THUMB = '/assets/aistudio/IMG_9559_62d21d91.webp';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Pure deterministic Vietnamese diacritic stripper for contextual matching.
 */
export function normalizeVietnameseText(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scorePresetForContext(item: ActivityPresetImage, normText: string, normCat: string): number {
  let score = 0;
  for (const kw of item.keywords) {
    if (normText.includes(kw)) {
      score += kw.includes(' ') ? 8 : 5;
    }
    if (normCat && normCat.includes(kw)) {
      score += 4;
    }
  }
  const itemCatNorm = normalizeVietnameseText(item.category);
  if (normCat && itemCatNorm && (normCat.includes(itemCatNorm) || itemCatNorm.includes(normCat))) {
    score += 7;
  }
  // Prefer high-resolution bespoke editorial scenes slightly over legacy classroom captures when tied.
  if (item.url.startsWith('/assets/activities/')) {
    score += 1;
  }
  return score;
}

/**
 * Returns true if the post has no explicit custom image yet.
 */
export function isMissingActivityThumb(url?: string | null): boolean {
  const s = String(url || '').trim();
  if (!s) return true;
  if (s === 'undefined' || s === 'null') return true;
  return false;
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapCoverTitleLines(title: string, maxCharsPerLine = 26, maxLines = 3): string[] {
  const words = String(title || 'Hoạt động Trung Tâm Nhân Trí').trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === 0) return ['Trung Tâm Nhân Trí'];
  return lines;
}

/**
 * 100% pure-code deterministic SVG cover generator (Zero LLM, zero external dependencies).
 * Produces a crisp 1200x675 editorial card Data URL whenever an instant custom-titled cover is requested
 * or when all 20 library photos are already in use across existing posts.
 */
export function composeDeterministicEditorialCoverSvgDataUrl(input: {
  title: string;
  category?: string;
  seed?: string;
}): string {
  const palettes: Array<[string, string, string, string]> = [
    ['#1E3A8A', '#1D4ED8', '#F59E0B', '#EFF6FF'],
    ['#9F1239', '#BE123C', '#F59E0B', '#FFF1F2'],
    ['#0F766E', '#0D9488', '#FBBF24', '#F0FDFA'],
    ['#312E81', '#4338CA', '#38BDF8', '#EEF2FF'],
    ['#92400E', '#D97706', '#FDE68A', '#FFFBEB'],
    ['#0369A1', '#0284C7', '#FB923C', '#F0F9FF'],
  ];
  const h = hashString(`${input.seed || ''}::${input.title}::${input.category || ''}`);
  const [c1, c2, accent, light] = palettes[h % palettes.length];
  const categoryLabel = escapeXml((input.category || 'Hoạt động Trung Tâm Nhân Trí').toUpperCase().slice(0, 36));
  const lines = wrapCoverTitleLines(input.title || 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí');
  const tspanMarkup = lines
    .map(
      (line, idx) =>
        `<tspan x="88" dy="${idx === 0 ? 0 : 62}">${escapeXml(line)}</tspan>`,
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#bg)"/>
  <circle cx="1060" cy="110" r="240" fill="${accent}" opacity="0.16"/>
  <circle cx="1120" cy="590" r="190" fill="${light}" opacity="0.1"/>
  <rect x="88" y="88" width="460" height="44" rx="8" fill="${accent}" opacity="0.22"/>
  <text x="108" y="117" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="20" font-weight="700" fill="${light}" letter-spacing="1.6">${categoryLabel}</text>
  <text x="88" y="255" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="52" font-weight="800" fill="#FFFFFF">${tspanMarkup}</text>
  <rect x="88" y="510" width="96" height="6" rx="3" fill="${accent}"/>
  <text x="88" y="562" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="24" font-weight="700" fill="${light}">TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ · SINCE 2023</text>
  <text x="88" y="598" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="19" font-weight="500" fill="${light}" opacity="0.85">Long Xuyên, An Giang · Kèm sát từng ngày — Vững nền tảng tri thức</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Picks a curated preset image from the 20-image ACTIVITY_PRESET_GALLERY.
 * Supports:
 * - `random: true` for instant shuffle
 * - `contextText` / `category` semantic scoring (100% deterministic Vietnamese keyword engine)
 * - `usedUrls` deduplication so each new article silently gets an unused contextual match
 */
export function pickPresetActivityImage(
  seed: string,
  category?: string,
  options?: {
    random?: boolean;
    excludeUrl?: string;
    contextText?: string;
    usedUrls?: string[];
    topic?: ActivityImageTopic;
  },
): ActivityPresetImage {
  const exclude = String(options?.excludeUrl || '').trim();
  const usedSet = new Set((options?.usedUrls || []).map((u) => String(u || '').trim()).filter(Boolean));
  if (exclude) usedSet.add(exclude);

  let basePool = ACTIVITY_PRESET_GALLERY.filter((item) =>
    options?.topic && options.topic !== 'ALL' ? item.topic === options.topic : true,
  );
  if (basePool.length === 0) basePool = ACTIVITY_PRESET_GALLERY;

  const unusedPool = basePool.filter((item) => !usedSet.has(item.url));
  const candidatePool = unusedPool.length > 0 ? unusedPool : basePool.filter((item) => item.url !== exclude);
  const pool = candidatePool.length > 0 ? candidatePool : basePool;

  if (options?.random) {
    const idx = Math.floor(Math.random() * pool.length);
    return pool[idx];
  }

  const normText = normalizeVietnameseText(`${options?.contextText || ''} ${seed || ''}`);
  const normCat = normalizeVietnameseText(category || '');

  if (normText || normCat) {
    const scored = pool.map((item) => ({
      item,
      score: scorePresetForContext(item, normText, normCat),
    }));
    const bestScore = Math.max(...scored.map((s) => s.score));
    if (bestScore > 1) {
      const topMatches = scored.filter((s) => s.score >= bestScore - 2).map((s) => s.item);
      const idx = hashString(`${seed}::${normCat}::${normText.slice(0, 64)}`) % topMatches.length;
      return topMatches[idx];
    }
  }

  const idx = hashString(`${seed || 'nhan-tri'}::${normCat}`) % pool.length;
  return pool[idx];
}

/**
 * Silently assigns the best contextual cover image whenever a new post/article is created.
 * - Prefers the best context-matched unused photo from the 20-image Nhân Trí gallery.
 * - If all 20 library photos are already assigned across existing articles, synthesizes a
 *   fresh deterministic SVG editorial cover card in pure code (zero AI API calls).
 */
export function autoSelectContextualImageForArticle(input: {
  title: string;
  excerpt?: string;
  category?: string;
  seed?: string;
  existingUrls?: string[];
  allowSyntheticWhenExhausted?: boolean;
}): { url: string; label: string; source: 'GALLERY_20' | 'SYNTHETIC_EDITORIAL' } {
  const usedSet = new Set((input.existingUrls || []).map((u) => String(u || '').trim()).filter(Boolean));
  const unusedCount = ACTIVITY_PRESET_GALLERY.filter((item) => !usedSet.has(item.url)).length;

  if (unusedCount === 0 && input.allowSyntheticWhenExhausted) {
    return {
      url: composeDeterministicEditorialCoverSvgDataUrl({
        title: input.title,
        category: input.category,
        seed: input.seed || input.title,
      }),
      label: `Ảnh bìa tự tạo theo chủ đề: ${input.title.slice(0, 48)}`,
      source: 'SYNTHETIC_EDITORIAL',
    };
  }

  const picked = pickPresetActivityImage(input.seed || input.title || 'nhan-tri', input.category, {
    contextText: `${input.title || ''} ${input.excerpt || ''}`,
    usedUrls: input.existingUrls,
  });
  return {
    url: picked.url,
    label: picked.label,
    source: 'GALLERY_20',
  };
}

const BROKEN_LEGACY_ACTIVITY_THUMB_MAP: Record<string, string> = {
  '/assets/aistudio/IMG_9561_6a02658d.webp': '/assets/aistudio/IMG_9561_5011e394.webp',
  '/assets/aistudio/IMG_9560_263b060d.webp': '/assets/aistudio/IMG_9538_cadb03a1.webp',
  '/assets/aistudio/IMG_9562_7b00729f.webp': '/assets/aistudio/IMG_9551_61755866.webp',
  '/assets/aistudio/IMG_9563_947260de.webp': '/assets/aistudio/IMG_9542_4ffccfa4.webp',
  '/assets/aistudio/IMG_9565_0c342f59.webp': '/assets/aistudio/IMG_9568_3d65bd83.webp',
  '/assets/aistudio/IMG_9562_82e248a8.webp': '/assets/activities/award_ceremony.webp',
};

export function normalizeActivityThumbUrl(url?: string | null): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  return BROKEN_LEGACY_ACTIVITY_THUMB_MAP[raw] || raw;
}

/**
 * Resolves the display image URL for any SocialActivityPost.
 * If the post has an uploaded/custom image, preserves it (remapping known dead legacy hashes).
 * If missing (or still using the single legacy placeholder), picks a contextual cover from the 20-image library.
 */
export function resolveActivityPostImage(
  post: Pick<SocialActivityPost, 'id' | 'title' | 'category' | 'thumbnailUrl'> & { excerpt?: string },
  fallbackIndex = 0,
): string {
  const raw = normalizeActivityThumbUrl(post.thumbnailUrl);
  const isSafe =
    raw.startsWith('/assets/') ||
    raw.startsWith('/api/v1/media/') ||
    raw.startsWith('https://') ||
    raw.startsWith('http://') ||
    raw.startsWith('data:image/');

  if (isSafe && raw !== LEGACY_DEFAULT_ACTIVITY_THUMB) {
    return raw;
  }

  const preset = pickPresetActivityImage(
    `${post.id || post.title}-${fallbackIndex}`,
    post.category,
    { contextText: `${post.title || ''} ${post.excerpt || ''}` },
  );
  return preset.url;
}
