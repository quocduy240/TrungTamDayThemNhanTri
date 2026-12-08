import { OFFICIAL_DOMAIN } from './firebase';
import { apiRequest } from './api';
import { DEFAULT_AUTH_POLICY } from './identityPolicy';
import { DEFAULT_LEVEL_VISIBILITY, sanitizeLevelVisibility } from './gradeLevelConfig';
import {
  DEFAULT_HERO_SLIDES,
  DEFAULT_SEASONAL_THEME_CONFIG,
  sanitizeHeroSlides,
  sanitizeSeasonalThemeConfig,
} from './seasonalThemeEngine';
import type {
  AuthPolicy,
  CoursePackage,
  RoleInviteDoc,
  SiteConfig,
  UserProfileDoc,
  UserRole,
} from '../types';

/**
 * Cloudflare-First SiteConfig, Course Catalog & Gmail RBAC API Store.
 * Zero Cloud Firestore SDK dependency — every read/write targets `/api/v1/*`
 * backed by Cloudflare D1 + KV (and local JSON store in Express dev mode).
 */

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  domain: OFFICIAL_DOMAIN,
  centerName: 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ',
  shortName: 'Nhân Trí',
  slogan: 'Trao tri thức – Gửi yêu thương',
  philosophy:
    'Soạn bài, trả bài, làm bài tập theo thời khóa biểu trong lớp · Tận tâm, tận lực, tận tình',
  seoTitle: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí — daythemnhantri.com',
  seoDescription:
    'Hệ quản trị học vụ CMS, khóa học Cấp 1-2-3, thời khóa biểu động, học bạ online AI, thư viện đề GDPT 2018 và thanh toán học phí trực tuyến tại Long Xuyên.',
  hotlineZalo: '0383 884 575 (Cô Mẫn)',
  zaloUrl: 'https://zalo.me/0383884575',
  contactEmail: 'trungtamnhantri.lxag@gmail.com',
  facebookUrl:
    'https://www.facebook.com/people/Trung-t%C3%A2m-d%E1%BA%A1y-th%C3%AAm-Nh%C3%A2n-Tr%C3%AD/61586568261774/',
  campus1: 'Cơ sở 1: TT Nhân Trí 1 — 35 Lý Thường Kiệt, P. Long Xuyên, Tỉnh An Giang',
  campus1MapUrl:
    'https://www.google.com/maps/search/?api=1&query=35+L%C3%BD+Th%C6%B0%E1%BB%9Dng+Ki%E1%BB%87t,+Long+Xuy%C3%AAn,+An+Giang',
  campus2: 'Cơ sở 2: TT Nhân Trí 2 — 80B Lê Lợi, P. Long Xuyên, Tỉnh An Giang',
  campus2MapUrl:
    'https://www.google.com/maps/search/?api=1&query=80B+L%C3%AA+L%E1%BB%A3i,+Long+Xuy%C3%AAn,+An+Giang',
  campus3: '',
  campus3MapUrl: '',
  announcementBanner:
    'Chiêu sinh thường xuyên năm học 2026–2027 (Tiểu học Lớp 1–5 · THCS Trọn gói Lớp 6–9 · Luyện thi vào Lớp 10 & THPT Toán - Văn - Anh - Lý - Hóa - Sinh) · Phụ đạo bù bài MIỄN PHÍ · Zalo / Hotline Cô Mẫn: 0383 884 575.',
  showAnnouncement: true,
  defaultFrontendMode: 'NEW_CUSTOMER',
  heroTitleTeacherStudent: 'Cổng Học Tập & Giảng Dạy Nhân Trí',
  heroSubtitleTeacherStudent:
    'Tra cứu thời khóa biểu Sáng · Chiều · Tối theo thời gian thực, luyện ngân hàng đề chuẩn GDPT 2018 và tải ảnh bài kiểm tra để phân tích điểm số ngay lập tức.',
  heroTitleParent: 'Cổng Theo Dõi Học Tập Phụ Huynh',
  heroSubtitleParent:
    'Tra cứu Học bạ Online của con, xem chuyên cần, TKB trung tâm & chính khóa ở trường, đồng bộ Google Calendar và thanh toán học phí qua mã VietQR/MoMo.',
  heroTitleCustomer: 'Trung Tâm Dạy Thêm Nhân Trí — Trao tri thức, Gửi yêu thương',
  heroSubtitleCustomer:
    'Hệ thống giáo dục chuẩn mực từ Lớp 1 đến Lớp 12 tại 35 Lý Thường Kiệt, TP. Long Xuyên: Dạy kèm Cấp 1 (phụ đạo bù bài miễn phí), Trọn gói Cấp 2 luyện thi Lớp 10 và Chuyên sâu 6 môn THPT & ĐGNL.',
  heroImageUrl: '/assets/aistudio/IMG_9559_62d21d91.webp',
  heroCaption:
    'Thầy cô và học sinh Trung Tâm Dạy Thêm Học Thêm Nhân Trí tại TP. Long Xuyên, An Giang.',
  annualDiscountPercent: 10,
  bankName: 'Vietcombank CN An Giang',
  bankAccount: '0151000889999',
  bankOwner: 'TRUNG TAM DAY THEM NHAN TRI',
  momoPhone: '0383 884 575',
  enableAiAdvisor: true,
  enableOnlineExams: true,
  enableOnlinePayment: true,
  authPolicy: { ...DEFAULT_AUTH_POLICY },
  levelVisibility: { ...DEFAULT_LEVEL_VISIBILITY },
  seasonalTheme: {
    ...DEFAULT_SEASONAL_THEME_CONFIG,
    schedule: { ...DEFAULT_SEASONAL_THEME_CONFIG.schedule },
  },
  heroSlides: DEFAULT_HERO_SLIDES.map((s) => ({ ...s })),
};

const ADMIN_ALLOWED_CONFIG_KEYS = new Set<keyof SiteConfig>([
  'centerName',
  'shortName',
  'slogan',
  'philosophy',
  'hotlineZalo',
  'zaloUrl',
  'contactEmail',
  'facebookUrl',
  'campus1',
  'campus1MapUrl',
  'campus2',
  'campus2MapUrl',
  'campus3',
  'campus3MapUrl',
  'announcementBanner',
  'showAnnouncement',
  'defaultFrontendMode',
  'heroTitleTeacherStudent',
  'heroSubtitleTeacherStudent',
  'heroTitleParent',
  'heroSubtitleParent',
  'heroTitleCustomer',
  'heroSubtitleCustomer',
  'heroImageUrl',
  'heroCaption',
  'annualDiscountPercent',
  'levelVisibility',
  'seasonalTheme',
  'heroSlides',
  'updatedBy',
  'updatedAt',
]);

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function sanitizeAuthPolicy(policy?: Partial<AuthPolicy>): AuthPolicy {
  const src = { ...DEFAULT_AUTH_POLICY, ...(policy || {}) };
  return {
    allowParentPhoneLogin: Boolean(src.allowParentPhoneLogin),
    requireParentPinOrCode: Boolean(src.requireParentPinOrCode),
    allowParentGmailLogin: Boolean(src.allowParentGmailLogin),
    allowStudentCodeLogin: Boolean(src.allowStudentCodeLogin),
    requirePhoneLast4ForStudentCode: Boolean(src.requirePhoneLast4ForStudentCode),
    allowStudentParentPhoneLogin: Boolean(src.allowStudentParentPhoneLogin),
    allowStudentParentGmailLogin: Boolean(src.allowStudentParentGmailLogin),
    allowStudentPersonalGmail: Boolean(src.allowStudentPersonalGmail),
    minGradeForPersonalGmail: Math.min(
      12,
      Math.max(6, Math.round(Number(src.minGradeForPersonalGmail) || 8)),
    ),
    requireAuthForClassroom: Boolean(src.requireAuthForClassroom),
    allowDemoPreview: Boolean(src.allowDemoPreview),
  };
}

export function sanitizeSiteConfig(cfg: SiteConfig): SiteConfig {
  return {
    domain: clampStr(cfg.domain, 120, OFFICIAL_DOMAIN) || OFFICIAL_DOMAIN,
    centerName:
      clampStr(cfg.centerName, 160, DEFAULT_SITE_CONFIG.centerName) ||
      DEFAULT_SITE_CONFIG.centerName,
    shortName:
      clampStr(cfg.shortName, 60, DEFAULT_SITE_CONFIG.shortName) || DEFAULT_SITE_CONFIG.shortName,
    slogan: clampStr(cfg.slogan, 200, DEFAULT_SITE_CONFIG.slogan) || DEFAULT_SITE_CONFIG.slogan,
    philosophy: clampStr(cfg.philosophy, 300, DEFAULT_SITE_CONFIG.philosophy),
    seoTitle: clampStr(cfg.seoTitle, 160, DEFAULT_SITE_CONFIG.seoTitle),
    seoDescription: clampStr(cfg.seoDescription, 320, DEFAULT_SITE_CONFIG.seoDescription),
    hotlineZalo:
      clampStr(cfg.hotlineZalo, 40, DEFAULT_SITE_CONFIG.hotlineZalo) ||
      DEFAULT_SITE_CONFIG.hotlineZalo,
    zaloUrl: clampStr(cfg.zaloUrl, 200, DEFAULT_SITE_CONFIG.zaloUrl),
    contactEmail: clampStr(cfg.contactEmail, 120, DEFAULT_SITE_CONFIG.contactEmail),
    facebookUrl: clampStr(cfg.facebookUrl, 240, DEFAULT_SITE_CONFIG.facebookUrl || ''),
    campus1: clampStr(cfg.campus1, 200, DEFAULT_SITE_CONFIG.campus1),
    campus1MapUrl: clampStr(cfg.campus1MapUrl, 500, DEFAULT_SITE_CONFIG.campus1MapUrl || ''),
    campus2: clampStr(cfg.campus2, 200, DEFAULT_SITE_CONFIG.campus2),
    campus2MapUrl: clampStr(cfg.campus2MapUrl, 500, DEFAULT_SITE_CONFIG.campus2MapUrl || ''),
    campus3: clampStr(cfg.campus3, 200, ''),
    campus3MapUrl: clampStr(cfg.campus3MapUrl, 500, ''),
    announcementBanner: clampStr(cfg.announcementBanner, 260, ''),
    showAnnouncement: Boolean(cfg.showAnnouncement),
    defaultFrontendMode: ['TEACHER_STUDENT', 'PARENT', 'NEW_CUSTOMER'].includes(
      cfg.defaultFrontendMode,
    )
      ? cfg.defaultFrontendMode
      : 'NEW_CUSTOMER',
    heroTitleTeacherStudent:
      clampStr(cfg.heroTitleTeacherStudent, 180, DEFAULT_SITE_CONFIG.heroTitleTeacherStudent) ||
      DEFAULT_SITE_CONFIG.heroTitleTeacherStudent,
    heroSubtitleTeacherStudent: clampStr(
      cfg.heroSubtitleTeacherStudent,
      400,
      DEFAULT_SITE_CONFIG.heroSubtitleTeacherStudent,
    ),
    heroTitleParent:
      clampStr(cfg.heroTitleParent, 180, DEFAULT_SITE_CONFIG.heroTitleParent) ||
      DEFAULT_SITE_CONFIG.heroTitleParent,
    heroSubtitleParent: clampStr(
      cfg.heroSubtitleParent,
      400,
      DEFAULT_SITE_CONFIG.heroSubtitleParent,
    ),
    heroTitleCustomer:
      clampStr(cfg.heroTitleCustomer, 180, DEFAULT_SITE_CONFIG.heroTitleCustomer) ||
      DEFAULT_SITE_CONFIG.heroTitleCustomer,
    heroSubtitleCustomer: clampStr(
      cfg.heroSubtitleCustomer,
      400,
      DEFAULT_SITE_CONFIG.heroSubtitleCustomer,
    ),
    heroImageUrl: clampStr(cfg.heroImageUrl, 300, DEFAULT_SITE_CONFIG.heroImageUrl),
    heroCaption: clampStr(cfg.heroCaption, 260, DEFAULT_SITE_CONFIG.heroCaption),
    annualDiscountPercent: Math.min(50, Math.max(0, Number(cfg.annualDiscountPercent) || 0)),
    bankName: clampStr(cfg.bankName, 100, DEFAULT_SITE_CONFIG.bankName),
    bankAccount: clampStr(cfg.bankAccount, 60, DEFAULT_SITE_CONFIG.bankAccount),
    bankOwner: clampStr(cfg.bankOwner, 120, DEFAULT_SITE_CONFIG.bankOwner),
    momoPhone: clampStr(cfg.momoPhone, 40, DEFAULT_SITE_CONFIG.momoPhone),
    enableAiAdvisor: Boolean(cfg.enableAiAdvisor),
    enableOnlineExams: Boolean(cfg.enableOnlineExams),
    enableOnlinePayment: Boolean(cfg.enableOnlinePayment),
    authPolicy: sanitizeAuthPolicy(cfg.authPolicy),
    levelVisibility: sanitizeLevelVisibility(cfg.levelVisibility),
    seasonalTheme: sanitizeSeasonalThemeConfig(cfg.seasonalTheme),
    heroSlides: sanitizeHeroSlides(cfg.heroSlides),
    updatedBy: clampStr(cfg.updatedBy, 128, 'system'),
    updatedAt: clampStr(cfg.updatedAt, 60, new Date().toISOString()),
  };
}

export async function saveSiteConfigPatch(
  currentConfig: SiteConfig,
  patch: Partial<SiteConfig>,
  userEmail: string,
  isSuperAdmin: boolean,
): Promise<SiteConfig> {
  const filteredPatch: Partial<SiteConfig> = {};

  for (const [k, v] of Object.entries(patch) as [keyof SiteConfig, unknown][]) {
    if (isSuperAdmin || ADMIN_ALLOWED_CONFIG_KEYS.has(k)) {
      (filteredPatch as Record<string, unknown>)[k] = v;
    }
  }

  const nextConfig = sanitizeSiteConfig({
    ...currentConfig,
    ...filteredPatch,
    updatedBy: userEmail,
    updatedAt: new Date().toISOString(),
  });

  await apiRequest('/api/v1/site-config', {
    method: 'PATCH',
    body: JSON.stringify(nextConfig),
  });

  return nextConfig;
}

export async function saveCourseToFirestore(course: CoursePackage): Promise<void> {
  const safeCourse: CoursePackage = {
    id: clampStr(course.id, 128),
    ...(course.courseKey ? { courseKey: course.courseKey } : {}),
    ...(course.category ? { category: course.category } : {}),
    level: course.level,
    title: clampStr(course.title, 180),
    titleEn: clampStr(course.titleEn || course.title, 180),
    grades: clampStr(course.grades, 100),
    billingModel: course.billingModel,
    monthlyPrice: Math.max(0, Math.min(50000000, Number(course.monthlyPrice) || 0)),
    ...(course.unitLabel ? { unitLabel: clampStr(course.unitLabel, 40) } : {}),
    ...(typeof course.maxGroupSize === 'number'
      ? { maxGroupSize: Math.max(1, Math.min(40, Math.round(course.maxGroupSize))) }
      : {}),
    annualDiscountPercent: Math.max(0, Math.min(60, Number(course.annualDiscountPercent) || 0)),
    boardingAddonPrice:
      typeof course.boardingAddonPrice === 'number' && course.boardingAddonPrice > 0
        ? Math.max(0, course.boardingAddonPrice)
        : undefined,
    shuttleAddonPrice:
      typeof course.shuttleAddonPrice === 'number' && course.shuttleAddonPrice > 0
        ? Math.max(0, course.shuttleAddonPrice)
        : undefined,
    subjects: (course.subjects || []).slice(0, 20).map((s) => clampStr(s, 220)),
    highlights: (course.highlights || []).slice(0, 15).map((s) => clampStr(s, 360)),
    highlightsEn: (course.highlightsEn || []).slice(0, 15).map((s) => clampStr(s, 360)),
    imageUrl: clampStr(course.imageUrl, 500),
    ...(course.badgeNote !== undefined ? { badgeNote: clampStr(course.badgeNote, 180) } : {}),
    ...(course.teacherSummary !== undefined ? { teacherSummary: clampStr(course.teacherSummary, 240) } : {}),
    ...(course.ctaLabel !== undefined ? { ctaLabel: clampStr(course.ctaLabel, 80) } : {}),
    ...(typeof course.sortOrder === 'number' ? { sortOrder: Math.round(course.sortOrder) } : {}),
    ...(typeof course.isActive === 'boolean' ? { isActive: course.isActive } : {}),
  };

  await apiRequest(`/api/v1/courses/${encodeURIComponent(safeCourse.id)}`, {
    method: 'PATCH',
    body: JSON.stringify(safeCourse),
  });
}

// ============================================================
// CLOUDFLARE D1-BACKED GMAIL RBAC DIRECTORY API
// ============================================================

export interface RbacDirectoryResponse {
  users: UserProfileDoc[];
  invites: RoleInviteDoc[];
}

export async function fetchRbacDirectory(): Promise<RbacDirectoryResponse> {
  return apiRequest<RbacDirectoryResponse>('/api/v1/rbac/directory');
}

export async function upsertRoleInvite(invite: RoleInviteDoc): Promise<RbacDirectoryResponse> {
  const email = invite.email.trim().toLowerCase();
  const payload = {
    email,
    role: invite.role,
    displayName: invite.displayName ? clampStr(invite.displayName, 120) : undefined,
    linkedStudentId: invite.linkedStudentId ? clampStr(invite.linkedStudentId, 128) : undefined,
    linkedTeacherId: invite.linkedTeacherId ? clampStr(invite.linkedTeacherId, 128) : undefined,
  };
  return apiRequest<RbacDirectoryResponse>('/api/v1/rbac/invites', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteRoleInvite(email: string): Promise<RbacDirectoryResponse> {
  const normalized = email.trim().toLowerCase();
  return apiRequest<RbacDirectoryResponse>(
    `/api/v1/rbac/invites/${encodeURIComponent(normalized)}`,
    { method: 'DELETE' },
  );
}

export async function updateUserProfileRole(
  uid: string,
  role: UserRole,
  linkedStudentId?: string,
): Promise<RbacDirectoryResponse> {
  const payload: Record<string, unknown> = { role };
  if (linkedStudentId !== undefined) {
    payload.linkedStudentId = clampStr(linkedStudentId, 128);
  }
  return apiRequest<RbacDirectoryResponse>(`/api/v1/rbac/users/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateUserActiveStatus(
  uid: string,
  active: boolean,
): Promise<RbacDirectoryResponse> {
  return apiRequest<RbacDirectoryResponse>(`/api/v1/rbac/users/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify({ active: Boolean(active) }),
  });
}
