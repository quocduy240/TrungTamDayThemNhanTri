import type { CoursePackage, EducationLevelVisibilityConfig, SiteConfig } from '../types.ts';
import { ACTIVITY_PRESET_GALLERY, type ActivityImageTopic } from './activityImageGallery.ts';
import { DEFAULT_STEM_COURSES, DEFAULT_VAN_HOA_COURSES, inferCanonicalCourseKey } from './dynamicTokensEngine.ts';
import { isLevelPublished, sanitizeLevelVisibility } from './gradeLevelConfig.ts';
import { getNhanTriInnovation } from './nhantriInnovationsCatalog.ts';

export const ARTICLE_EMBED_TYPES = [
  'course', 'video', 'gallery', 'innovation', 'comparison', 'social_proof', 'cta', 'mini_exam', 'diagram',
] as const;

export type ArticleEmbedType = (typeof ARTICLE_EMBED_TYPES)[number];

const EMBED_TYPE_SET = new Set<string>(ARTICLE_EMBED_TYPES);

export interface ArticleTextSegment {
  kind: 'TEXT';
  content: string;
}

export interface ArticleEmbedSegment {
  kind: 'EMBED';
  embedType: ArticleEmbedType;
  attrs: Record<string, string>;
  raw: string;
}

export type ArticleContentSegment = ArticleTextSegment | ArticleEmbedSegment;

export interface ArticleEmbedStatsContext {
  activeStudents?: number;
  teachersCount?: number;
  groupSizeMax?: number;
  awardsCount?: number;
  examSetsCount?: number;
  lessonPrepsCount?: number;
}

export interface ArticleEmbedRenderContext {
  courses?: CoursePackage[];
  levelVisibility?: EducationLevelVisibilityConfig;
  stats?: ArticleEmbedStatsContext;
  siteConfig?: Partial<SiteConfig>;
  slug?: string;
}

/** Bounded non-backtracking regex supporting `[[embed:...]]` and `{{diagram:slug}}` shortcodes. */
const STANDALONE_EMBED_RE =
  /(?:<p\b[^>]*>\s*)?(?:\[\[embed:([a-z_]{2,24})(?::([a-zA-Z0-9_-]{3,80})((?:\|[a-z_]{1,24}=[^|\]\n<>]{1,120})*)|((?:\s+[a-z_]{1,24}=(?:&quot;|")[^"\n<>]{0,220}(?:&quot;|"))*))\s*\]\]|\{\{diagram:([a-z0-9][a-z0-9_-]{1,79})((?:\|[a-z_]{1,24}=[^|}\n<>]{1,120})*)\}\})(?:\s*<\/p>)?/gi;

const ANY_EMBED_CANDIDATE_RE =
  /(?:<p\b[^>]*>\s*)?(?:\[\[embed:[^\n\]]{0,600}\]\]|\{\{diagram:[^\n}]{0,220}\}\})(?:\s*<\/p>)?/gi;

const ATTR_PAIR_RE = /\s+([a-z_]{1,24})=(?:&quot;|")([^"\n<>]{0,220})(?:&quot;|")/gi;

const YOUTUBE_ALLOWED_HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com',
]);

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const INTERNAL_R2_VIDEO_RE = /^\/media\/[a-zA-Z0-9/_\-.]{1,200}$/;

export function escapeHtml(raw: string | number | null | undefined): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function sanitizeEmbedSlug(slug?: string | null): string {
  const cleaned = String(slug || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 80);
  return cleaned || 'nhantri';
}

export function extractYouTubeVideoId(rawUrl?: string | null): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_ALLOWED_HOSTS.has(host)) return null;

  let candidate = '';
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
  } else {
    const pathParts = parsed.pathname.split('/').filter(Boolean);
    if (pathParts[0] === 'watch' || parsed.searchParams.has('v')) {
      candidate = parsed.searchParams.get('v') || '';
    } else if (
      (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live') &&
      pathParts[1]
    ) {
      candidate = pathParts[1];
    }
  }

  return YOUTUBE_ID_RE.test(candidate) ? candidate : null;
}

export function isInternalR2MediaVideoUrl(rawUrl?: string | null): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!INTERNAL_R2_VIDEO_RE.test(trimmed)) return false;
  if (trimmed.includes('..') || trimmed.includes('//')) return false;
  return true;
}

export function isSafeEmbedVideoUrl(rawUrl?: string | null): boolean {
  return extractYouTubeVideoId(rawUrl) !== null || isInternalR2MediaVideoUrl(rawUrl);
}

export function stripRawEmbedShortcodes(text?: string | null): string {
  return String(text || '')
    .replace(ANY_EMBED_CANDIDATE_RE, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildEmbedShortcode(
  type: ArticleEmbedType,
  attrs: Record<string, string>,
): string {
  const parts: string[] = [];
  for (const [rawKey, rawVal] of Object.entries(attrs)) {
    const key = rawKey.toLowerCase().replace(/[^a-z_]/g, '').slice(0, 24);
    const val = String(rawVal ?? '')
      .replace(/["\r\n<>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220);
    if (key && val) {
      parts.push(`${key}="${val}"`);
    }
  }
  return `[[embed:${type}${parts.length > 0 ? ` ${parts.join(' ')}` : ''}]]`;
}

function parseAttributes(rawAttrChunk: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  ATTR_PAIR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_PAIR_RE.exec(rawAttrChunk)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2].replace(/&amp;/g, '&').trim();
    if (key && val.length <= 220) attrs[key] = val;
  }
  return attrs;
}

function parsePipeShorthand(primaryId: string, rawPipeChunk: string): Record<string, string> {
  const attrs: Record<string, string> = { exam: primaryId.trim() };
  for (const token of rawPipeChunk.split('|')) {
    const eq = token.indexOf('=');
    if (eq <= 0) continue;
    const key = token.slice(0, eq).trim().toLowerCase().replace(/[^a-z_]/g, '').slice(0, 24);
    const val = token.slice(eq + 1).replace(/&amp;/g, '&').trim().slice(0, 120);
    if (key && val) attrs[key] = val;
  }
  return attrs;
}

export function parseArticleWithEmbeds(rawContent?: string | null): ArticleContentSegment[] {
  const source = String(rawContent || '');
  if (!source) return [];
  const segments: ArticleContentSegment[] = [];
  STANDALONE_EMBED_RE.lastIndex = 0;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = STANDALONE_EMBED_RE.exec(source)) !== null) {
    const start = match.index;
    const fullMatch = match[0];
    if (start > cursor) {
      const cleanedBefore = source.slice(cursor, start).replace(ANY_EMBED_CANDIDATE_RE, '');
      if (cleanedBefore) segments.push({ kind: 'TEXT', content: cleanedBefore });
    }
    if (match[5]) {
      const attrs = parsePipeShorthand(match[5], match[6] || '');
      attrs.slug = match[5].trim().toLowerCase();
      delete attrs.exam;
      segments.push({ kind: 'EMBED', embedType: 'diagram', attrs, raw: fullMatch });
    } else {
      const embedType = (match[1] || '').toLowerCase();
      if (EMBED_TYPE_SET.has(embedType)) {
        const attrs = match[2] ? parsePipeShorthand(match[2], match[3] || '') : parseAttributes(match[4] || '');
        if (embedType === 'diagram' && match[2]) {
          attrs.slug = match[2].trim().toLowerCase();
          delete attrs.exam;
        }
        segments.push({ kind: 'EMBED', embedType: embedType as ArticleEmbedType, attrs, raw: fullMatch });
      }
    }
    cursor = start + fullMatch.length;
  }

  if (cursor < source.length) {
    const cleanedTail = source.slice(cursor).replace(ANY_EMBED_CANDIDATE_RE, '');
    if (cleanedTail) segments.push({ kind: 'TEXT', content: cleanedTail });
  }
  return segments;
}

export function resolveEmbedCourse(
  courseIdOrKey: string | undefined,
  courses?: CoursePackage[],
): CoursePackage | null {
  const lookup = String(courseIdOrKey || '').trim().toLowerCase();
  if (!lookup) return null;
  const pool =
    Array.isArray(courses) && courses.length > 0
      ? courses
      : [...DEFAULT_VAN_HOA_COURSES, ...DEFAULT_STEM_COURSES];

  return (
    pool.find((c) => {
      const idNorm = String(c.id || '').toLowerCase();
      const keyNorm = String(c.courseKey || inferCanonicalCourseKey(c)).toLowerCase();
      return (
        idNorm === lookup ||
        keyNorm === lookup ||
        (lookup === 'cap1' && keyNorm === 'primary_skills') ||
        (lookup === 'cap2' && keyNorm === 'thcs_full') ||
        (lookup === 'cap3' && keyNorm === 'thpt_subject')
      );
    }) || null
  );
}

export function resolveGalleryImagesForEmbed(
  topicRaw?: string,
  countRaw?: string,
): typeof ACTIVITY_PRESET_GALLERY {
  const topic = String(topicRaw || 'ALL').trim().toUpperCase() as ActivityImageTopic;
  const requested = Math.min(6, Math.max(1, parseInt(String(countRaw || '3'), 10) || 3));
  const pool =
    topic === 'ALL'
      ? ACTIVITY_PRESET_GALLERY
      : ACTIVITY_PRESET_GALLERY.filter((item) => item.topic === topic);
  const effectivePool = pool.length > 0 ? pool : ACTIVITY_PRESET_GALLERY;
  return effectivePool.slice(0, Math.min(requested, effectivePool.length));
}

function formatVnd(amount: number): string {
  return `${Math.max(0, Math.round(Number(amount) || 0)).toLocaleString('vi-VN')}đ`;
}

/**
 * Shared semantic HTML renderer for Cloudflare Worker Edge SEO (`/bai-viet/:slug`).
 * Escapes every dynamic value via `escapeHtml` so SSR output is 100% XSS-safe and bot-indexable.
 */
export function renderEmbedToSemanticHtml(
  segment: ArticleEmbedSegment,
  ctx: ArticleEmbedRenderContext,
): string {
  const slug = sanitizeEmbedSlug(ctx.slug);
  const hotline = ctx.siteConfig?.hotlineZalo || '0383.88.45.75';
  const hotlineDigits = hotline.replace(/[^0-9]/g, '') || '0383884575';
  const campus1 = ctx.siteConfig?.campus1 || '35 Lý Thường Kiệt, P. Long Xuyên, An Giang';
  const campus2 = ctx.siteConfig?.campus2 || '80B Lê Lợi, P. Long Xuyên, An Giang';
  const teachersCount = Math.max(1, Number(ctx.stats?.teachersCount || 19));
  const groupSizeMax = Math.max(4, Math.min(12, Number(ctx.stats?.groupSizeMax || 7)));
  const activeStudents = Math.max(0, Number(ctx.stats?.activeStudents || 0));

  switch (segment.embedType) {
    case 'course': {
      const course = resolveEmbedCourse(segment.attrs.id || segment.attrs.course, ctx.courses);
      if (!course) return '';
      const vis = sanitizeLevelVisibility(ctx.levelVisibility);
      const isPublished =
        course.category === 'STEM_DOC_BAN' ? true : isLevelPublished(course.level, vis);

      if (!isPublished || course.isActive === false) {
        return `<aside data-embed="course-waitlist"><h3>${escapeHtml(
          course.title,
        )}</h3><p>Đang tạm đóng / Nhận đăng ký chờ mở lớp mới tại Trung Tâm Nhân Trí. Liên hệ Zalo Cô Mẫn (${escapeHtml(
          hotline,
        )}) để giữ suất ưu tiên.</p></aside>`;
      }

      const subjectsHtml = (course.subjects || [])
        .slice(0, 6)
        .map((s) => `<li>${escapeHtml(s)}</li>`)
        .join('');
      const ctaHref = `/khoa-hoc?utm_source=article_${escapeHtml(slug)}&course=${escapeHtml(
        course.id,
      )}`;
      return `<aside data-embed="course"><h3>${escapeHtml(course.title)}</h3><p>Khối lớp: ${escapeHtml(
        course.grades,
      )} · Học phí hiện hành: <strong>${escapeHtml(formatVnd(course.monthlyPrice))} ${escapeHtml(
        course.unitLabel || '/ tháng',
      )}</strong> · Sĩ số tối đa ${escapeHtml(
        course.maxGroupSize || groupSizeMax,
      )} học sinh/nhóm.</p>${subjectsHtml ? `<ul>${subjectsHtml}</ul>` : ''}<p><a href="${ctaHref}">Đăng ký học thử khóa học này</a></p></aside>`;
    }

    case 'video': {
      const rawUrl = segment.attrs.url || '';
      if (!isSafeEmbedVideoUrl(rawUrl)) return '';
      const title = segment.attrs.title || 'Video giới thiệu lớp học Trung Tâm Nhân Trí';
      const ytId = extractYouTubeVideoId(rawUrl);
      const safeHref = ytId
        ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`
        : rawUrl;
      return `<aside data-embed="video"><h3>${escapeHtml(
        title,
      )}</h3><p><a href="${escapeHtml(
        safeHref,
      )}" rel="noopener noreferrer">Xem video thực tế tại Trung Tâm Nhân Trí</a></p></aside>`;
    }

    case 'gallery': {
      const items = resolveGalleryImagesForEmbed(segment.attrs.topic, segment.attrs.count);
      if (items.length === 0) return '';
      const listHtml = items
        .map((img) => `<li>${escapeHtml(img.label)} (${escapeHtml(img.category)})</li>`)
        .join('');
      return `<aside data-embed="gallery"><h3>Hình ảnh thực tế tại Trung Tâm Nhân Trí</h3><ul>${listHtml}</ul></aside>`;
    }

    case 'innovation': {
      const item = getNhanTriInnovation(segment.attrs.code);
      if (!item) return '';
      const bullets = item.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('');
      return `<aside data-embed="innovation"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(
        item.tagline,
      )}</p><ul>${bullets}</ul></aside>`;
    }

    case 'comparison': {
      return `<aside data-embed="comparison"><h3>So sánh: Lớp học thêm truyền thống vs. Trung Tâm Nhân Trí</h3><ul><li><strong>Sĩ số lớp:</strong> Truyền thống 20–40 em khó theo sát — Nhân Trí nhóm nhỏ tối đa ${escapeHtml(
        groupSizeMax,
      )} học sinh/nhóm với ${escapeHtml(
        teachersCount,
      )}+ giáo viên chuyên môn.</li><li><strong>Cơ chế trả bài &amp; theo sát:</strong> Truyền thống giảng xong là hết giờ — Nhân Trí có Đội ngũ Kép GV Bộ môn + GV Trả bài và cảnh báo SLA 48 giờ.</li><li><strong>Kết nối phụ huynh &amp; Cơ sở:</strong> Thẻ ảnh báo cáo Zalo hằng tuần tại CS1 (${escapeHtml(
        campus1,
      )}) &amp; CS2 (${escapeHtml(campus2)}).</li></ul></aside>`;
    }

    case 'social_proof': {
      const studentLabel =
        activeStudents > 0 ? `${activeStudents}+ học sinh đang theo học` : 'Hàng trăm học sinh Long Xuyên đang theo học';
      return `<aside data-embed="social_proof"><h3>Niềm tin phụ huynh Long Xuyên tại Trung Tâm Nhân Trí</h3><ul><li>Quy mô: ${escapeHtml(
        studentLabel,
      )} cùng ${escapeHtml(
        teachersCount,
      )}+ giáo viên bộ môn &amp; giáo viên trả bài tận tâm.</li><li>Sĩ số chuẩn nhóm nhỏ tối đa ${escapeHtml(
        groupSizeMax,
      )} học sinh/nhóm, đảm bảo 100% học sinh được chấm chữa bài mỗi buổi.</li><li>Hệ thống 9 Huy hiệu Năng lực &amp; Tiến bộ (Thước Đôi Nhân Trí 35/30/20/15) ghi nhận nỗ lực thực chất của từng em.</li></ul></aside>`;
    }

    case 'cta': {
      const target = String(segment.attrs.target || 'DIAGNOSTIC_TEST').toUpperCase();
      const title =
        target === 'REGISTER_TRIAL'
          ? 'Đăng ký 1 tuần học thử & rà soát kiến thức miễn phí'
          : target === 'ZALO_CONSULT'
            ? `Tư vấn lộ trình 1:1 cùng Cô Mẫn (${hotline})`
            : 'Làm bài kiểm tra chẩn đoán năng lực 5 phút miễn phí';
      const utmQuery = `utm_source=article_${encodeURIComponent(slug)}`;
      const zaloHref = `https://zalo.me/${encodeURIComponent(hotlineDigits)}?${utmQuery}`;
      return `<aside data-embed="cta"><h3>${escapeHtml(
        title,
      )}</h3><p>Liên hệ ngay Trung Tâm Nhân Trí (CS1: ${escapeHtml(campus1)} · CS2: ${escapeHtml(
        campus2,
      )}) để nhận lộ trình phù hợp từng học sinh.</p><p><a href="/?${escapeHtml(
        utmQuery,
      )}#khoa-hoc">Đăng ký học thử &amp; kiểm tra đầu vào</a> · <a href="${escapeHtml(
        zaloHref,
      )}" rel="noopener noreferrer">Nhắn Zalo Cô Mẫn (${escapeHtml(hotline)})</a></p></aside>`;
    }

    case 'mini_exam': {
      const examId = String(segment.attrs.exam || segment.attrs.id || '').trim();
      if (!examId) return '';
      const limit = Math.min(10, Math.max(1, parseInt(String(segment.attrs.limit || '5'), 10) || 5));
      const label = segment.attrs.label || `Chẩn đoán nhanh ${limit} câu tại Trung Tâm Nhân Trí`;
      const utmQuery = `utm_source=article_${encodeURIComponent(slug)}`;
      return `<aside data-embed="mini_exam" data-exam-id="${escapeHtml(examId)}"><h3>${escapeHtml(
        label,
      )}</h3><p>Làm nhanh ${escapeHtml(limit)} câu trắc nghiệm chẩn đoán lỗ hổng kiến thức miễn phí và nhận lộ trình học nhóm nhỏ tối đa ${escapeHtml(
        groupSizeMax,
      )} học sinh tại Trung Tâm Nhân Trí.</p><p><a href="/?${escapeHtml(utmQuery)}#thu-vien-de">Bắt đầu bài chẩn đoán nhanh</a></p></aside>`;
    }

    case 'diagram': {
      const rawDiagramSlug = String(segment.attrs.slug || segment.attrs.id || '').trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]{1,79}$/.test(rawDiagramSlug)) return '';
      const caption = segment.attrs.title || segment.attrs.caption || `Sơ đồ trực quan · ${rawDiagramSlug.replace(/[-_]+/g, ' ')}`;
      return `<figure data-embed="diagram" data-diagram-slug="${escapeHtml(rawDiagramSlug)}"><img src="/api/v1/diagrams/${escapeHtml(rawDiagramSlug)}.svg" alt="${escapeHtml(caption)}" loading="lazy" /><figcaption>${escapeHtml(caption)}</figcaption></figure>`;
    }

    default:
      return '';
  }
}

export function renderArticleBodyToSemanticHtml(
  rawContent: string,
  ctx: ArticleEmbedRenderContext,
): string {
  return parseArticleWithEmbeds(rawContent)
    .map((seg) => (seg.kind === 'EMBED' ? renderEmbedToSemanticHtml(seg, ctx) : seg.content))
    .join('\n');
}
