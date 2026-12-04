import type { SocialActivityPost } from '../types';

export interface ActivityPresetImage {
  id: string;
  url: string;
  label: string;
  category: string;
}

/**
 * Curated built-in gallery for "Hoạt động Trung Tâm Nhân Trí".
 * Combines 4 bespoke editorial classroom scenes + 8 real Nhân Trí center photographs.
 * Zero external fragile URLs — served reliably from /assets/... in both dev & production.
 */
export const ACTIVITY_PRESET_GALLERY: ActivityPresetImage[] = [
  {
    id: 'preset-classroom-review',
    url: '/assets/activities/classroom_review.jpg',
    label: 'Giờ kèm sát & trả bài nhóm nhỏ',
    category: 'Hoạt động lớp học',
  },
  {
    id: 'preset-exam-prep',
    url: '/assets/activities/exam_prep.jpg',
    label: 'Không khí luyện đề & kiểm tra tập trung',
    category: 'Luyện thi & Kiểm tra',
  },
  {
    id: 'preset-award-ceremony',
    url: '/assets/activities/award_ceremony.jpg',
    label: 'Tuyên dương học sinh đạt thành tích cao',
    category: 'Tuyên dương',
  },
  {
    id: 'preset-science-workshop',
    url: '/assets/activities/science_workshop.jpg',
    label: 'Giờ giảng chuyên đề Toán – Khoa học tự nhiên',
    category: 'Chuyên đề bộ môn',
  },
  {
    id: 'real-nt-9559',
    url: '/assets/aistudio/IMG_9559_62d21d91.webp',
    label: 'Toàn cảnh lớp học thực tế Nhân Trí',
    category: 'Hoạt động lớp học',
  },
  {
    id: 'real-nt-9534',
    url: '/assets/aistudio/IMG_9534_fd106b28.webp',
    label: 'Học sinh trao đổi bài tại Cơ sở 1',
    category: 'Hoạt động lớp học',
  },
  {
    id: 'real-nt-9538',
    url: '/assets/aistudio/IMG_9538_cadb03a1.webp',
    label: 'Tiết học bồi dưỡng kiến thức nền tảng',
    category: 'Hoạt động lớp học',
  },
  {
    id: 'real-nt-9542',
    url: '/assets/aistudio/IMG_9542_4ffccfa4.webp',
    label: 'Không gian học tập sạch đẹp, sáng sủa',
    category: 'Cơ sở vật chất',
  },
  {
    id: 'real-nt-9551',
    url: '/assets/aistudio/IMG_9551_61755866.webp',
    label: 'Giáo viên hướng dẫn trực tiếp từng học sinh',
    category: 'Trả bài & Phụ đạo',
  },
  {
    id: 'real-nt-9561',
    url: '/assets/aistudio/IMG_9561_5011e394.webp',
    label: 'Giờ tự học & hoàn thành bài tập tại lớp',
    category: 'Trả bài & Phụ đạo',
  },
  {
    id: 'real-nt-9566',
    url: '/assets/aistudio/IMG_9566_d1cc9d74.webp',
    label: 'Hoạt động nhóm sôi nổi cuối tuần',
    category: 'Hoạt động ngoại khóa',
  },
  {
    id: 'real-nt-9567',
    url: '/assets/aistudio/IMG_9567_b3861143.webp',
    label: 'Khoảnh khắc gắn kết thầy trò Nhân Trí',
    category: 'Tuyên dương',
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
 * Returns true if the post has no explicit custom image yet.
 */
export function isMissingActivityThumb(url?: string | null): boolean {
  const s = String(url || '').trim();
  if (!s) return true;
  if (s === 'undefined' || s === 'null') return true;
  return false;
}

/**
 * Picks a curated preset image from ACTIVITY_PRESET_GALLERY.
 * - When `random: true`, chooses a random preset (excluding `excludeUrl` if possible).
 * - Otherwise picks deterministically from `seed` + `category` so cards stay consistent and diverse.
 */
export function pickPresetActivityImage(
  seed: string,
  category?: string,
  options?: { random?: boolean; excludeUrl?: string },
): ActivityPresetImage {
  const exclude = String(options?.excludeUrl || '').trim();
  let pool = ACTIVITY_PRESET_GALLERY.filter((item) => item.url !== exclude);
  if (pool.length === 0) pool = ACTIVITY_PRESET_GALLERY;

  if (options?.random) {
    const idx = Math.floor(Math.random() * pool.length);
    return pool[idx];
  }

  const catNorm = String(category || '').toLowerCase();
  if (catNorm) {
    const catPool = pool.filter((item) => {
      const c = item.category.toLowerCase();
      if (catNorm.includes('tuyên dương') || catNorm.includes('khen') || catNorm.includes('giỏi')) {
        return c.includes('tuyên dương');
      }
      if (catNorm.includes('đề') || catNorm.includes('thi') || catNorm.includes('kiểm tra')) {
        return c.includes('luyện thi') || c.includes('chuyên đề');
      }
      if (catNorm.includes('trả bài') || catNorm.includes('phụ đạo')) {
        return c.includes('trả bài') || c.includes('lớp học');
      }
      return false;
    });
    if (catPool.length > 0) {
      const idx = hashString(`${seed}::${catNorm}`) % catPool.length;
      return catPool[idx];
    }
  }

  const idx = hashString(seed || 'nhan-tri') % pool.length;
  return pool[idx];
}

/**
 * Resolves the display image URL for any SocialActivityPost.
 * If the post has an uploaded/custom image, preserves it.
 * If missing (or when multiple seeded posts share the legacy default placeholder),
 * assigns a varied preset cover so every card has a clean, unique image.
 */
export function resolveActivityPostImage(
  post: Pick<SocialActivityPost, 'id' | 'title' | 'category' | 'thumbnailUrl'>,
  fallbackIndex = 0,
): string {
  const raw = String(post.thumbnailUrl || '').trim();
  const isSafe =
    raw.startsWith('/assets/') ||
    raw.startsWith('/api/v1/media/') ||
    raw.startsWith('https://') ||
    raw.startsWith('http://') ||
    raw.startsWith('data:image/');

  if (isSafe && raw !== LEGACY_DEFAULT_ACTIVITY_THUMB) {
    return raw;
  }

  // If the post literally still uses the legacy single fallback or is empty,
  // pick a distinct curated cover from the gallery (index 0 can keep its curated pick too).
  const preset = pickPresetActivityImage(
    `${post.id || post.title}-${fallbackIndex}`,
    post.category,
  );
  return preset.url;
}
