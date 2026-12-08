import type {
  AuthUser,
  CampusInfo,
  CommunityComment,
  CommunityModerationConfig,
  CommunityModerationStatus,
  CommunityPost,
  CoursePackage,
  DatabaseState,
  EducationLevel,
  ExamArchiveItem,
  GmailAccessBackupEntry,
  GmailAccessBackupSnapshot,
  PedagogicalNoteType,
  RoleInviteDoc,
  SchoolInfo,
  SchoolLevel,
  ScoreExamType,
  ScoreInputMethod,
  ScoreRecord,
  ScoreSubmissionAuditLog,
  ScoreVerificationStatus,
  SiteConfig,
  Student,
  StudentPedagogicalNote,
  Teacher,
  TeacherResourceCategory,
  TeacherResourceContribution,
  UserProfileDoc,
  UserRole,
} from '../types.ts';
import {
  DEFAULT_COMMUNITY_MODERATION_CONFIG,
  evaluateCommunityModeration,
  sanitizeCommunityModerationConfig,
} from './communityModeration.ts';
import { sanitizeSafeUrl } from './contentStudioEngine.ts';
import { sanitizeHeroSlides, sanitizeSeasonalThemeConfig } from './seasonalThemeEngine.ts';
import { generateSmartStudentCode, buildDeterministicQrToken } from './smartCodeAndQr.ts';
import {
  DEFAULT_CAMPUSES,
  getCampusCatalog,
  normalizeCampusCode,
  resolveCampusFromRoom,
  sanitizeCampuses,
  sanitizeTeachableGrades,
  sanitizeTeacherRoomIds,
  sanitizeTeachingMatrix,
  syncTeacherDerivedCapabilities,
} from './timetableEngine.ts';
import { DEFAULT_SCHOOLS, sanitizeSchoolCatalog } from './schoolCatalog.ts';
import {
  buildArchiveFolderPath,
  buildStructuredScoreCsv,
  evaluateScoreAntiTamper,
  formatExamTypeLabel,
  normalizeExamType,
} from './scoreSmartEngine.ts';

export const SEED_COMMUNITY_POSTS: CommunityPost[] = [
  {
    id: 'cpost-welcome-1',
    authorName: 'Ban Học Vụ & Thầy Cô Nhân Trí',
    authorRole: 'ADMIN',
    authorGroupLabel: 'Quản trị & Ban Chuyên môn',
    centerClass: 'Toàn Trung Tâm',
    subject: 'Hoạt động lớp học',
    title: 'Chào mừng Góc Lớp Học Nhân Trí — Nơi thầy cô & học sinh lan tỏa năng lượng học tập mỗi ngày!',
    content:
      'Thầy cô Bộ môn và Giáo viên Trả kiểm bài sẽ thường xuyên cập nhật hình ảnh buổi học tích cực, tuyên dương các nhóm tiến bộ vượt bậc và gửi lời động viên tới các em học sinh. Các em và Quý phụ huynh hãy bình luận gửi lời chúc và đặt mục tiêu tuần mới cùng lớp nhé!',
    moodTag: 'PROUD',
    imageUrls: ['/assets/activities/award_ceremony.jpg', '/assets/aistudio/IMG_9559_62d21d91.webp'],
    likesCount: 28,
    likedByKeys: [],
    sharesCount: 9,
    status: 'PUBLISHED',
    comments: [
      {
        id: 'ccmt-welcome-1',
        postId: 'cpost-welcome-1',
        authorName: 'Phụ huynh lớp 7A1',
        authorRole: 'PARENT',
        authorClassLabel: 'Lớp 7A1',
        content: 'Cảm ơn quý thầy cô Trung tâm Nhân Trí luôn tận tâm kèm sát các con từng bài tập!',
        status: 'PUBLISHED',
        createdAt: '2026-11-28T08:30:00.000Z',
      },
      {
        id: 'ccmt-welcome-2',
        postId: 'cpost-welcome-1',
        authorName: 'Học sinh khối 9',
        authorRole: 'STUDENT',
        authorClassLabel: 'Lớp 9A1',
        content: 'Tuần này em hứa hoàn thành 100% bài tập Toán & Anh văn trước giờ trả bài ạ!',
        status: 'PUBLISHED',
        createdAt: '2026-11-28T10:15:00.000Z',
      },
    ],
    createdAt: '2026-11-28T07:00:00.000Z',
  },
  {
    id: 'cpost-welcome-2',
    authorName: 'Tổ Giáo viên Trả kiểm bài Nhân Trí',
    authorRole: 'TEACHER',
    authorGroupLabel: 'GV Trả kiểm bài',
    centerClass: 'Khối THCS & THPT',
    groupLabel: 'Nhóm Tự học & Phụ đạo',
    subject: 'Trả bài & Soạn bài',
    title: 'Không khí giờ tự học & trả bài sôi nổi tại Cơ sở 1 — Mỗi nhóm 6–7 em được kèm sát từng dạng bài',
    content:
      'Các nhóm trả bài tuần này đều giữ kỷ luật rất tốt, chủ động hỏi ngay các phần còn vướng môn Toán, Lý, Hóa và Tiếng Anh. Thầy cô rất tự hào về tinh thần vượt khó của các em trước kỳ kiểm tra giữa kỳ!',
    moodTag: 'ENCOURAGE',
    imageUrls: ['/assets/activities/classroom_review.jpg', '/assets/activities/primary_tutoring.jpg'],
    likesCount: 19,
    likedByKeys: [],
    sharesCount: 5,
    status: 'PUBLISHED',
    comments: [],
    createdAt: '2026-11-29T11:20:00.000Z',
  },
];

export function ensureDomainCollections(db: DatabaseState): void {
  if (!Array.isArray(db.campuses) || (!db.productionMode && db.campuses.length === 0)) {
    db.campuses = structuredClone(DEFAULT_CAMPUSES);
  }
  if (!Array.isArray(db.schools) || (!db.productionMode && db.schools.length === 0)) {
    db.schools = structuredClone(DEFAULT_SCHOOLS);
  }
  if (!Array.isArray(db.examArchives)) db.examArchives = [];
  if (!Array.isArray(db.scoreAuditLogs)) db.scoreAuditLogs = [];
  if (!Array.isArray(db.pedagogicalNotes)) db.pedagogicalNotes = [];
  if (!Array.isArray(db.teacherResources)) db.teacherResources = [];
  if (!Array.isArray(db.communityPosts)) {
    db.communityPosts = db.productionMode ? [] : structuredClone(SEED_COMMUNITY_POSTS);
  } else {
    // Self-heal legacy broken seed image filenames if persisted in older local/D1 snapshots
    for (const post of db.communityPosts) {
      if (Array.isArray(post.imageUrls)) {
        post.imageUrls = post.imageUrls.map((url) => {
          if (url.includes('IMG_9562_82e248a8')) return '/assets/activities/award_ceremony.jpg';
          if (url.includes('IMG_9565_0c342f59')) return '/assets/activities/classroom_review.jpg';
          return url;
        });
      }
    }
  }
  if (!db.communityModerationConfig) {
    db.communityModerationConfig = { ...DEFAULT_COMMUNITY_MODERATION_CONFIG };
  } else {
    db.communityModerationConfig = sanitizeCommunityModerationConfig(db.communityModerationConfig);
  }
  if (!Array.isArray(db.gmailAccessBackups)) db.gmailAccessBackups = [];
  if (!Array.isArray(db.roleInvites)) db.roleInvites = [];
  if (!Array.isArray(db.registeredUsers)) db.registeredUsers = [];
}

function cleanEmail(input: unknown): string {
  const s = String(input || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s.slice(0, 160) : '';
}

function cleanEmailList(input: unknown): string[] {
  const arr = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(/[\s,;|]+/)
      : [];
  return Array.from(new Set(arr.map((e) => cleanEmail(e)).filter(Boolean))).slice(0, 10);
}

function cleanPhone(input: unknown): string {
  const digits = String(input || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+84')) return `0${digits.slice(3)}`.slice(0, 12);
  if (digits.startsWith('84') && digits.length >= 10) return `0${digits.slice(2)}`.slice(0, 12);
  return digits.slice(0, 12);
}

export function applySiteConfigOverride(
  db: DatabaseState,
  patch: Record<string, unknown>,
  actorEmail: string,
  isSuperAdmin = false,
): Partial<SiteConfig> {
  const adminKeys: (keyof SiteConfig)[] = [
    'centerName', 'shortName', 'slogan', 'philosophy',
    'hotlineZalo', 'zaloUrl', 'facebookUrl', 'contactEmail',
    'campus1', 'campus1MapUrl', 'campus2', 'campus2MapUrl', 'campus3', 'campus3MapUrl',
    'announcementBanner', 'showAnnouncement',
    'defaultFrontendMode',
    'heroTitleTeacherStudent', 'heroSubtitleTeacherStudent',
    'heroTitleParent', 'heroSubtitleParent',
    'heroTitleCustomer', 'heroSubtitleCustomer',
    'heroImageUrl', 'heroCaption',
    'annualDiscountPercent', 'levelVisibility', 'seasonalTheme', 'heroSlides',
  ];
  const superAdminOnlyKeys: (keyof SiteConfig)[] = [
    'domain', 'seoTitle', 'seoDescription',
    'bankName', 'bankAccount', 'bankOwner', 'momoPhone',
    'enableAiAdvisor', 'enableOnlineExams', 'enableOnlinePayment', 'authPolicy',
  ];
  const allowedKeys = isSuperAdmin ? [...adminKeys, ...superAdminOnlyKeys] : adminKeys;

  const nextOverrides: Record<string, unknown> = { ...(db.siteConfigOverrides || {}) };
  for (const k of allowedKeys) {
    if (patch[k] !== undefined) {
      if (k === 'seasonalTheme') {
        nextOverrides[k] = sanitizeSeasonalThemeConfig(patch[k]);
      } else if (k === 'heroSlides') {
        nextOverrides[k] = sanitizeHeroSlides(patch[k]);
      } else if (
        k === 'zaloUrl' ||
        k === 'facebookUrl' ||
        k === 'heroImageUrl' ||
        k === 'campus1MapUrl' ||
        k === 'campus2MapUrl' ||
        k === 'campus3MapUrl'
      ) {
        const rawUrl = String(patch[k] || '').trim();
        if (!rawUrl) {
          nextOverrides[k] = '';
        } else {
          const safe = sanitizeSafeUrl(rawUrl, k === 'heroImageUrl');
          if (safe !== null) nextOverrides[k] = safe;
        }
      } else {
        nextOverrides[k] = patch[k];
      }
    }
  }
  nextOverrides.updatedBy = actorEmail;
  nextOverrides.updatedAt = new Date().toISOString();
  db.siteConfigOverrides = nextOverrides as Partial<SiteConfig>;
  return db.siteConfigOverrides;
}

const VALID_CANONICAL_COURSE_KEYS = new Set([
  'primary_skills',
  'thcs_full',
  'thpt_subject',
  'software_coding',
  'arduino_robotics',
  'video_creator',
  'advanced_it',
]);

function sanitizeCourseStringList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => String(s || '').trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeOptionalAddonPrice(raw: unknown): number | undefined {
  if (raw === null || raw === '' || raw === false) return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(Math.min(50_000_000, n));
}

export function applyCoursePatch(
  db: DatabaseState,
  courseId: string,
  body: Record<string, unknown>,
): CoursePackage | null {
  const idx = db.courses.findIndex((c) => c.id === courseId || c.courseKey === courseId);
  if (idx < 0) return null;
  const cur = db.courses[idx];

  const nextCategory: CoursePackage['category'] =
    body.category === 'STEM_DOC_BAN' || body.category === 'VAN_HOA'
      ? body.category
      : cur.category;

  const nextLevel: CoursePackage['level'] =
    body.level === 'CAP_1' || body.level === 'CAP_2' || body.level === 'CAP_3'
      ? body.level
      : cur.level;

  const nextBillingModel: CoursePackage['billingModel'] =
    body.billingModel === 'TUTORING' ||
    body.billingModel === 'ALL_IN_ONE' ||
    body.billingModel === 'PER_SUBJECT'
      ? body.billingModel
      : cur.billingModel;

  let nextCourseKey = cur.courseKey;
  if ('courseKey' in body) {
    const rawKey = String(body.courseKey || '').trim();
    if (!rawKey) {
      nextCourseKey = undefined;
    } else if (VALID_CANONICAL_COURSE_KEYS.has(rawKey)) {
      nextCourseKey = rawKey as CoursePackage['courseKey'];
    }
  }

  const nextMonthlyPrice =
    body.monthlyPrice !== undefined && Number.isFinite(Number(body.monthlyPrice))
      ? Math.round(Math.max(0, Math.min(50_000_000, Number(body.monthlyPrice))))
      : cur.monthlyPrice;

  const nextAnnualDiscount =
    body.annualDiscountPercent !== undefined && Number.isFinite(Number(body.annualDiscountPercent))
      ? Math.round(Math.max(0, Math.min(60, Number(body.annualDiscountPercent))) * 10) / 10
      : cur.annualDiscountPercent;

  const nextMaxGroup =
    body.maxGroupSize !== undefined && Number.isFinite(Number(body.maxGroupSize))
      ? Math.round(Math.max(1, Math.min(40, Number(body.maxGroupSize))))
      : cur.maxGroupSize;

  const nextSortOrder =
    body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
      ? Math.round(Math.max(-1000, Math.min(10000, Number(body.sortOrder))))
      : cur.sortOrder;

  const nextBoarding =
    'boardingAddonPrice' in body
      ? sanitizeOptionalAddonPrice(body.boardingAddonPrice)
      : cur.boardingAddonPrice;

  const nextShuttle =
    'shuttleAddonPrice' in body
      ? sanitizeOptionalAddonPrice(body.shuttleAddonPrice)
      : cur.shuttleAddonPrice;

  const updated: CoursePackage = {
    ...cur,
    courseKey: nextCourseKey,
    category: nextCategory,
    level: nextLevel,
    billingModel: nextBillingModel,
    title:
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 180)
        : cur.title,
    titleEn:
      typeof body.titleEn === 'string'
        ? body.titleEn.trim().slice(0, 180)
        : cur.titleEn,
    grades:
      typeof body.grades === 'string' && body.grades.trim()
        ? body.grades.trim().slice(0, 100)
        : cur.grades,
    monthlyPrice: nextMonthlyPrice,
    unitLabel:
      typeof body.unitLabel === 'string' && body.unitLabel.trim()
        ? body.unitLabel.trim().slice(0, 40)
        : cur.unitLabel,
    maxGroupSize: nextMaxGroup,
    annualDiscountPercent: nextAnnualDiscount,
    boardingAddonPrice: nextBoarding,
    shuttleAddonPrice: nextShuttle,
    subjects: Array.isArray(body.subjects)
      ? sanitizeCourseStringList(body.subjects, 20, 220)
      : cur.subjects,
    highlights: Array.isArray(body.highlights)
      ? sanitizeCourseStringList(body.highlights, 15, 360)
      : cur.highlights,
    highlightsEn: Array.isArray(body.highlightsEn)
      ? sanitizeCourseStringList(body.highlightsEn, 15, 360)
      : cur.highlightsEn,
    imageUrl:
      typeof body.imageUrl === 'string' && body.imageUrl.trim()
        ? sanitizeSafeUrl(body.imageUrl, true) || cur.imageUrl
        : cur.imageUrl,
    badgeNote:
      typeof body.badgeNote === 'string'
        ? body.badgeNote.trim().slice(0, 180) || undefined
        : cur.badgeNote,
    teacherSummary:
      typeof body.teacherSummary === 'string'
        ? body.teacherSummary.trim().slice(0, 240) || undefined
        : cur.teacherSummary,
    ctaLabel:
      typeof body.ctaLabel === 'string'
        ? body.ctaLabel.trim().slice(0, 80) || undefined
        : cur.ctaLabel,
    sortOrder: nextSortOrder,
    isActive: typeof body.isActive === 'boolean' ? body.isActive : cur.isActive,
    updatedAt: new Date().toISOString(),
  };

  db.courses[idx] = updated;
  db.masterCatalogSeeded = true;
  return updated;
}

export function createCoursePackageMutation(
  db: DatabaseState,
  body: Record<string, unknown>,
): { course?: CoursePackage; error?: string } {
  if (!Array.isArray(db.courses)) db.courses = [];

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : '';
  if (title.length < 3) {
    return { error: 'Vui lòng nhập tên gói khóa học (tối thiểu 3 ký tự).' };
  }

  const grades =
    typeof body.grades === 'string' && body.grades.trim()
      ? body.grades.trim().slice(0, 100)
      : 'Lớp 1 – Lớp 12';

  const category: CoursePackage['category'] =
    body.category === 'STEM_DOC_BAN' ? 'STEM_DOC_BAN' : 'VAN_HOA';

  const level: CoursePackage['level'] =
    body.level === 'CAP_1' || body.level === 'CAP_2' || body.level === 'CAP_3'
      ? body.level
      : 'CAP_2';

  const billingModel: CoursePackage['billingModel'] =
    body.billingModel === 'TUTORING' ||
    body.billingModel === 'ALL_IN_ONE' ||
    body.billingModel === 'PER_SUBJECT'
      ? body.billingModel
      : category === 'STEM_DOC_BAN'
        ? 'TUTORING'
        : level === 'CAP_3'
          ? 'PER_SUBJECT'
          : level === 'CAP_1'
            ? 'TUTORING'
            : 'ALL_IN_ONE';

  const rawKey = typeof body.courseKey === 'string' ? body.courseKey.trim() : '';
  const courseKey = VALID_CANONICAL_COURSE_KEYS.has(rawKey)
    ? (rawKey as CoursePackage['courseKey'])
    : undefined;

  const rawSlug =
    typeof body.id === 'string' && body.id.trim()
      ? body.id
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 56)
      : '';

  const baseId = rawSlug || `course-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let finalId = baseId;
  let suffix = 2;
  while (db.courses.some((c) => c.id === finalId)) {
    finalId = `${baseId.slice(0, 50)}-${suffix++}`;
  }

  const monthlyPrice = Number.isFinite(Number(body.monthlyPrice))
    ? Math.round(Math.max(0, Math.min(50_000_000, Number(body.monthlyPrice))))
    : 0;

  const annualDiscountPercent = Number.isFinite(Number(body.annualDiscountPercent))
    ? Math.round(Math.max(0, Math.min(60, Number(body.annualDiscountPercent))) * 10) / 10
    : 10;

  const maxGroupSize = Number.isFinite(Number(body.maxGroupSize))
    ? Math.round(Math.max(1, Math.min(40, Number(body.maxGroupSize))))
    : 7;

  const defaultImage =
    category === 'STEM_DOC_BAN'
      ? '/assets/stem/software_coding.jpg'
      : level === 'CAP_1'
        ? '/assets/activities/primary_tutoring.jpg'
        : level === 'CAP_3'
          ? '/assets/aistudio/IMG_9567_b3861143.webp'
          : '/assets/aistudio/IMG_9559_62d21d91.webp';

  const safeImageUrl =
    typeof body.imageUrl === 'string' && body.imageUrl.trim()
      ? sanitizeSafeUrl(body.imageUrl, true) || defaultImage
      : defaultImage;

  const maxOrder = db.courses.reduce((m, c, i) => Math.max(m, typeof c.sortOrder === 'number' ? c.sortOrder : i + 1), 0);
  const sortOrder =
    body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
      ? Math.round(Math.max(-1000, Math.min(10000, Number(body.sortOrder))))
      : maxOrder + 1;

  const course: CoursePackage = {
    id: finalId,
    courseKey,
    category,
    level,
    title,
    titleEn:
      typeof body.titleEn === 'string' && body.titleEn.trim()
        ? body.titleEn.trim().slice(0, 180)
        : title,
    grades,
    billingModel,
    monthlyPrice,
    unitLabel:
      typeof body.unitLabel === 'string' && body.unitLabel.trim()
        ? body.unitLabel.trim().slice(0, 40)
        : billingModel === 'PER_SUBJECT'
          ? '/ môn / tháng'
          : '/ tháng',
    maxGroupSize,
    annualDiscountPercent,
    boardingAddonPrice: sanitizeOptionalAddonPrice(body.boardingAddonPrice),
    shuttleAddonPrice: sanitizeOptionalAddonPrice(body.shuttleAddonPrice),
    subjects: sanitizeCourseStringList(body.subjects, 20, 220),
    highlights: sanitizeCourseStringList(body.highlights, 15, 360),
    highlightsEn: sanitizeCourseStringList(body.highlightsEn, 15, 360),
    imageUrl: safeImageUrl,
    badgeNote:
      typeof body.badgeNote === 'string' && body.badgeNote.trim()
        ? body.badgeNote.trim().slice(0, 180)
        : undefined,
    teacherSummary:
      typeof body.teacherSummary === 'string' && body.teacherSummary.trim()
        ? body.teacherSummary.trim().slice(0, 240)
        : undefined,
    ctaLabel:
      typeof body.ctaLabel === 'string' && body.ctaLabel.trim()
        ? body.ctaLabel.trim().slice(0, 80)
        : undefined,
    sortOrder,
    isActive: typeof body.isActive === 'boolean' ? body.isActive : true,
    updatedAt: new Date().toISOString(),
  };

  db.courses.push(course);
  db.masterCatalogSeeded = true;
  return { course };
}

export function deleteCoursePackageMutation(
  db: DatabaseState,
  courseId: string,
): { deleted?: CoursePackage; error?: string } {
  if (!Array.isArray(db.courses)) return { error: 'Không tìm thấy gói khóa học cần xóa.' };
  const idx = db.courses.findIndex((c) => c.id === courseId);
  if (idx < 0) return { error: 'Không tìm thấy gói khóa học cần xóa.' };
  const [deleted] = db.courses.splice(idx, 1);
  db.masterCatalogSeeded = true;
  return { deleted };
}

// =========================================================================
// PEDAGOGICAL FEEDBACK & REMEDIAL HAND-OFF (Subject Teacher -> Tutor Review -> Admin)
// =========================================================================
export function createPedagogicalNote(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): { note?: StudentPedagogicalNote; error?: string } {
  ensureDomainCollections(db);
  const studentId = String(body.studentId || '').trim();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return { error: 'Không tìm thấy học sinh để ghi nhận xét.' };

  const type = String(body.type || 'REMEDIAL').toUpperCase() as PedagogicalNoteType;
  if (!['PRAISE', 'CRITIQUE', 'REMEDIAL'].includes(type)) {
    return { error: 'Loại nhận xét không hợp lệ (PRAISE / CRITIQUE / REMEDIAL).' };
  }

  const content = String(body.content || '').trim().slice(0, 1200);
  if (content.length < 4) {
    return { error: 'Vui lòng nhập nội dung nhận xét tối thiểu 4 ký tự.' };
  }

  const subject = String(body.subject || 'Chung').trim().slice(0, 80);
  const weakTopic = typeof body.weakTopic === 'string' ? body.weakTopic.trim().slice(0, 240) : undefined;
  const remedialPlan = typeof body.remedialPlan === 'string' ? body.remedialPlan.trim().slice(0, 500) : undefined;
  const priority = body.priority === 'HIGH' ? 'HIGH' : 'NORMAL';

  const note: StudentPedagogicalNote = {
    id: `ped-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    studentId: student.id,
    studentCode: student.code,
    studentName: student.fullName,
    centerClass: student.centerClass,
    grade: student.grade,
    subject,
    type,
    priority,
    content,
    weakTopic: weakTopic || undefined,
    remedialPlan: remedialPlan || undefined,
    authorTeacherId: user.linkedTeacherId,
    authorName: user.name,
    authorRole: user.role,
    createdAt: new Date().toISOString(),
    resolvedByTutor: type === 'REMEDIAL' ? false : undefined,
  };

  db.pedagogicalNotes!.unshift(note);
  if (db.pedagogicalNotes!.length > 500) {
    db.pedagogicalNotes = db.pedagogicalNotes!.slice(0, 500);
  }

  // Auto-notify Tutor Review teachers & Manager/Admin when a REMEDIAL or HIGH-priority critique is logged!
  if (type === 'REMEDIAL' || (type === 'CRITIQUE' && priority === 'HIGH')) {
    const titlePrefix = type === 'REMEDIAL' ? 'Đề xuất bổ túc kiến thức' : 'Cần quan tâm học sinh';
    const detail = `${user.name} (${subject}) → ${student.fullName} (${student.centerClass}): ${
      weakTopic ? `[Lỗ hổng: ${weakTopic}] ` : ''
    }${content.slice(0, 140)}`;

    db.notifications.unshift(
      {
        id: `notif-ped-t-${Date.now()}`,
        title: `${titlePrefix} · ${student.centerClass}`,
        body: `${detail}${remedialPlan ? ` · Hướng kèm: ${remedialPlan.slice(0, 120)}` : ''}`,
        channel: 'APP',
        targetRole: 'TEACHER',
        createdAt: new Date().toISOString(),
        read: false,
      },
      {
        id: `notif-ped-a-${Date.now() + 1}`,
        title: `${titlePrefix} · ${student.fullName}`,
        body: detail,
        channel: 'APP',
        targetRole: 'ADMIN',
        createdAt: new Date().toISOString(),
        read: false,
      },
    );
  }

  return { note };
}

export function resolvePedagogicalNote(
  db: DatabaseState,
  noteId: string,
  tutorFollowupNote: string,
  user: AuthUser,
): { note?: StudentPedagogicalNote; error?: string } {
  ensureDomainCollections(db);
  const note = db.pedagogicalNotes!.find((n) => n.id === noteId);
  if (!note) return { error: 'Không tìm thấy phiếu nhận xét / đề xuất bổ túc.' };

  note.resolvedByTutor = true;
  note.resolvedByName = user.name;
  note.resolvedAt = new Date().toISOString();
  note.tutorFollowupNote = String(tutorFollowupNote || '').trim().slice(0, 500) || 'Đã hỗ trợ ôn tập & kiểm bài xong.';
  return { note };
}

export function deletePedagogicalNote(
  db: DatabaseState,
  noteId: string,
  user: AuthUser,
): { deleted?: boolean; error?: string; status?: number } {
  ensureDomainCollections(db);
  const idx = db.pedagogicalNotes!.findIndex((n) => n.id === noteId);
  if (idx < 0) return { error: 'Không tìm thấy ghi nhận cần xóa.', status: 404 };
  const target = db.pedagogicalNotes![idx];
  const isMgr = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER';
  if (!isMgr && target.authorTeacherId !== user.linkedTeacherId && target.authorName !== user.name) {
    return { error: 'Bạn chỉ có thể xóa nhận xét do chính mình tạo.', status: 403 };
  }
  db.pedagogicalNotes!.splice(idx, 1);
  return { deleted: true };
}

// =========================================================================
// TEACHER LIBRARY & GOOGLE DRIVE RESOURCE CONTRIBUTIONS
// =========================================================================
export function createTeacherResource(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): { resource?: TeacherResourceContribution; error?: string } {
  ensureDomainCollections(db);
  const title = String(body.title || '').trim().slice(0, 180);
  if (title.length < 3) return { error: 'Vui lòng nhập tiêu đề tài liệu tối thiểu 3 ký tự.' };

  const rawUrl = String(body.fileUrl || '').trim();
  const safeUrl = sanitizeSafeUrl(rawUrl, true);
  if (!safeUrl) {
    return { error: 'Đường dẫn tài liệu / Google Drive không hợp lệ (chỉ chấp nhận https:// hoặc file tải lên hợp lệ).' };
  }

  const categoryRaw = String(body.category || 'WORKSHEET').toUpperCase() as TeacherResourceCategory;
  const category: TeacherResourceCategory = [
    'EXAM_PAPER',
    'WORKSHEET',
    'LECTURE_SLIDE',
    'REMEDIAL_GUIDE',
    'OTHER',
  ].includes(categoryRaw)
    ? categoryRaw
    : 'WORKSHEET';

  const sourceTypeRaw = String(body.sourceType || 'LINK').toUpperCase();
  const sourceType: TeacherResourceContribution['sourceType'] =
    sourceTypeRaw === 'GOOGLE_DRIVE' || sourceTypeRaw === 'UPLOAD' ? sourceTypeRaw : 'LINK';

  const gradeNum = Number(body.grade);
  const resource: TeacherResourceContribution = {
    id: `tres-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    category,
    subject: String(body.subject || 'Toán').trim().slice(0, 80),
    grade: Number.isFinite(gradeNum) && gradeNum >= 1 && gradeNum <= 12 ? gradeNum : undefined,
    centerClass: typeof body.centerClass === 'string' && body.centerClass.trim() ? body.centerClass.trim().slice(0, 50) : undefined,
    description: typeof body.description === 'string' ? body.description.trim().slice(0, 500) : undefined,
    sourceType,
    fileUrl: safeUrl,
    driveFileId: typeof body.driveFileId === 'string' ? body.driveFileId.trim().slice(0, 120) : undefined,
    mimeType: typeof body.mimeType === 'string' ? body.mimeType.trim().slice(0, 120) : undefined,
    contributorTeacherId: user.linkedTeacherId,
    contributorName: user.name,
    contributorEmail: user.email,
    status: 'PUBLISHED',
    createdAt: new Date().toISOString(),
  };

  db.teacherResources!.unshift(resource);
  if (db.teacherResources!.length > 300) {
    db.teacherResources = db.teacherResources!.slice(0, 300);
  }

  db.notifications.unshift({
    id: `notif-res-${Date.now()}`,
    title: `Tài liệu mới vào Thư viện (${resource.subject})`,
    body: `${user.name} vừa đóng góp "${resource.title}" (${sourceType === 'GOOGLE_DRIVE' ? 'Google Drive' : 'Tài liệu trung tâm'}).`,
    channel: 'APP',
    targetRole: 'ADMIN',
    createdAt: new Date().toISOString(),
    read: false,
  });

  return { resource };
}

export function deleteTeacherResource(
  db: DatabaseState,
  resourceId: string,
  user: AuthUser,
): { deleted?: boolean; error?: string; status?: number } {
  ensureDomainCollections(db);
  const idx = db.teacherResources!.findIndex((r) => r.id === resourceId);
  if (idx < 0) return { error: 'Không tìm thấy tài liệu cần xóa.', status: 404 };
  const target = db.teacherResources![idx];
  const isMgr = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER';
  if (!isMgr && target.contributorTeacherId !== user.linkedTeacherId && target.contributorEmail !== user.email) {
    return { error: 'Bạn chỉ có thể gỡ tài liệu do chính mình đóng góp.', status: 403 };
  }
  db.teacherResources!.splice(idx, 1);
  return { deleted: true };
}

// =========================================================================
// MINI SOCIAL NETWORK ("Góc Lớp Học Nhân Trí") + SMART MODERATION
// =========================================================================
export function projectPublicCommunityPosts(db: DatabaseState): CommunityPost[] {
  ensureDomainCollections(db);
  return db.communityPosts!
    .filter((p) => p.status === 'PUBLISHED')
    .slice(0, 40)
    .map((p) => ({
      ...p,
      likedByKeys: undefined,
      comments: (p.comments || [])
        .filter((c) => c.status === 'PUBLISHED')
        .map((c) => ({ ...c, authorEmail: undefined })),
    }));
}

export function projectCommunityPostsForViewer(db: DatabaseState, user: AuthUser): CommunityPost[] {
  ensureDomainCollections(db);
  const isMod = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER';
  if (isMod) {
    return db.communityPosts!.slice(0, 80);
  }
  return db.communityPosts!
    .filter(
      (p) =>
        p.status === 'PUBLISHED' ||
        (user.linkedTeacherId && p.authorTeacherId === user.linkedTeacherId) ||
        p.authorName === user.name,
    )
    .slice(0, 50)
    .map((p) => ({
      ...p,
      comments: (p.comments || []).filter(
        (c) =>
          c.status === 'PUBLISHED' ||
          (user.email && c.authorEmail === user.email) ||
          c.authorName === user.name,
      ),
    }));
}

export function createCommunityPost(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): { post?: CommunityPost; moderationReason?: string; error?: string } {
  ensureDomainCollections(db);
  const title = String(body.title || '').trim().slice(0, 180);
  const content = String(body.content || '').trim().slice(0, 2500);
  const cfg = sanitizeCommunityModerationConfig(db.communityModerationConfig);

  if (content.length < cfg.minPostLength) {
    return { error: `Nội dung bài viết cần tối thiểu ${cfg.minPostLength} ký tự.` };
  }

  const rawImages = Array.isArray(body.imageUrls) ? body.imageUrls : [];
  const imageUrls = rawImages
    .map((u) => sanitizeSafeUrl(String(u || ''), true))
    .filter((u): u is string => Boolean(u))
    .slice(0, 6);

  const evalResult = evaluateCommunityModeration({
    text: `${title} ${content}`,
    authorRole: user.role,
    targetType: 'POST',
    config: cfg,
  });

  const teacher = user.linkedTeacherId
    ? db.teachers.find((t) => t.id === user.linkedTeacherId)
    : undefined;
  const authorGroupLabel =
    user.role === 'TEACHER'
      ? teacher?.teacherGroup === 'TUTOR_REVIEW'
        ? 'GV Trả kiểm bài'
        : 'GV Bộ môn'
      : user.role === 'MANAGER'
        ? 'Ban Học vụ'
        : 'Quản trị Trung tâm';

  const moodRaw = String(body.moodTag || 'ENCOURAGE').toUpperCase();
  const moodTag: CommunityPost['moodTag'] =
    moodRaw === 'PROUD' || moodRaw === 'ACTIVITY' || moodRaw === 'MILESTONE' ? moodRaw : 'ENCOURAGE';

  const post: CommunityPost = {
    id: `cpost-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    authorTeacherId: user.linkedTeacherId,
    authorName: user.name,
    authorRole: user.role,
    authorGroupLabel,
    centerClass: String(body.centerClass || 'Toàn Trung Tâm').trim().slice(0, 60),
    groupLabel: typeof body.groupLabel === 'string' && body.groupLabel.trim() ? body.groupLabel.trim().slice(0, 60) : undefined,
    subject: typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim().slice(0, 80) : undefined,
    title: title || `Cập nhật lớp ${String(body.centerClass || 'Nhân Trí')}`,
    content,
    moodTag,
    imageUrls,
    likesCount: 0,
    likedByKeys: [],
    sharesCount: 0,
    status: evalResult.decision,
    flaggedTerms: evalResult.flaggedTerms.length > 0 ? evalResult.flaggedTerms : undefined,
    moderationReason: evalResult.reason,
    comments: [],
    createdAt: new Date().toISOString(),
  };

  db.communityPosts!.unshift(post);
  if (db.communityPosts!.length > 200) {
    db.communityPosts = db.communityPosts!.slice(0, 200);
  }

  if (evalResult.decision === 'PENDING') {
    db.notifications.unshift({
      id: `notif-cmod-${Date.now()}`,
      title: 'Bài viết Góc Lớp Học cần duyệt',
      body: `${user.name} (${post.centerClass}): ${evalResult.reason}`,
      channel: 'APP',
      targetRole: 'ADMIN',
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  return { post, moderationReason: evalResult.reason };
}

export function likeCommunityPost(
  db: DatabaseState,
  postId: string,
  actorKey: string,
): { likesCount?: number; liked?: boolean; error?: string } {
  ensureDomainCollections(db);
  const post = db.communityPosts!.find((p) => p.id === postId);
  if (!post) return { error: 'Không tìm thấy bài viết.' };
  if (!Array.isArray(post.likedByKeys)) post.likedByKeys = [];
  const exists = post.likedByKeys.includes(actorKey);
  if (exists) {
    post.likedByKeys = post.likedByKeys.filter((k) => k !== actorKey);
    post.likesCount = Math.max(0, (post.likesCount || 0) - 1);
  } else {
    post.likedByKeys.push(actorKey);
    post.likesCount = (post.likesCount || 0) + 1;
  }
  return { likesCount: post.likesCount, liked: !exists };
}

export function addCommunityComment(
  db: DatabaseState,
  postId: string,
  body: Record<string, unknown>,
  user: AuthUser,
): { comment?: CommunityComment; moderationReason?: string; error?: string } {
  ensureDomainCollections(db);
  const post = db.communityPosts!.find((p) => p.id === postId);
  if (!post) return { error: 'Không tìm thấy bài viết để bình luận.' };

  const content = String(body.content || '').trim().slice(0, 800);
  if (content.length < 2) return { error: 'Vui lòng nhập nội dung bình luận.' };

  const cfg = sanitizeCommunityModerationConfig(db.communityModerationConfig);
  const evalResult = evaluateCommunityModeration({
    text: content,
    authorRole: user.role,
    targetType: 'COMMENT',
    config: cfg,
  });

  const linkedStudent = user.linkedStudentId
    ? db.students.find((s) => s.id === user.linkedStudentId)
    : undefined;

  const comment: CommunityComment = {
    id: `ccmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    postId,
    authorName: user.name,
    authorRole: user.role,
    authorEmail: user.email,
    authorClassLabel: linkedStudent?.centerClass || (typeof body.authorClassLabel === 'string' ? body.authorClassLabel.slice(0, 40) : undefined),
    content,
    status: evalResult.decision,
    flaggedTerms: evalResult.flaggedTerms.length > 0 ? evalResult.flaggedTerms : undefined,
    moderationReason: evalResult.reason,
    createdAt: new Date().toISOString(),
  };

  if (!Array.isArray(post.comments)) post.comments = [];
  post.comments.push(comment);

  if (evalResult.decision === 'PENDING') {
    db.notifications.unshift({
      id: `notif-ccmt-${Date.now()}`,
      title: 'Bình luận Góc Lớp Học cần duyệt',
      body: `${user.name} bình luận trong "${post.title.slice(0, 50)}": ${evalResult.reason}`,
      channel: 'APP',
      targetRole: 'ADMIN',
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  return { comment, moderationReason: evalResult.reason };
}

export function moderateCommunityPost(
  db: DatabaseState,
  postId: string,
  status: CommunityModerationStatus,
  reason: string | undefined,
  user: AuthUser,
): { post?: CommunityPost; error?: string } {
  ensureDomainCollections(db);
  const post = db.communityPosts!.find((p) => p.id === postId);
  if (!post) return { error: 'Không tìm thấy bài viết.' };
  if (!['PUBLISHED', 'PENDING', 'REJECTED'].includes(status)) {
    return { error: 'Trạng thái duyệt không hợp lệ.' };
  }
  post.status = status;
  post.moderatedBy = user.email;
  post.moderatedAt = new Date().toISOString();
  if (reason) post.moderationReason = reason.slice(0, 240);
  return { post };
}

export function moderateCommunityComment(
  db: DatabaseState,
  postId: string,
  commentId: string,
  action: 'PUBLISHED' | 'REJECTED' | 'DELETE',
  user: AuthUser,
): { post?: CommunityPost; error?: string } {
  ensureDomainCollections(db);
  const post = db.communityPosts!.find((p) => p.id === postId);
  if (!post) return { error: 'Không tìm thấy bài viết.' };
  const idx = (post.comments || []).findIndex((c) => c.id === commentId);
  if (idx < 0) return { error: 'Không tìm thấy bình luận.' };

  if (action === 'DELETE') {
    post.comments.splice(idx, 1);
  } else {
    post.comments[idx].status = action;
    post.comments[idx].moderatedBy = user.email;
    post.comments[idx].moderatedAt = new Date().toISOString();
  }
  return { post };
}

export function deleteCommunityPost(
  db: DatabaseState,
  postId: string,
  user: AuthUser,
): { deleted?: boolean; error?: string; status?: number } {
  ensureDomainCollections(db);
  const idx = db.communityPosts!.findIndex((p) => p.id === postId);
  if (idx < 0) return { error: 'Không tìm thấy bài viết.', status: 404 };
  const post = db.communityPosts![idx];
  const isMod = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER';
  if (!isMod && post.authorTeacherId !== user.linkedTeacherId && post.authorName !== user.name) {
    return { error: 'Bạn không có quyền xóa bài viết này.', status: 403 };
  }
  db.communityPosts!.splice(idx, 1);
  return { deleted: true };
}

export function updateCommunityModerationConfig(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): CommunityModerationConfig {
  ensureDomainCollections(db);
  const merged = sanitizeCommunityModerationConfig({
    ...db.communityModerationConfig,
    ...(body as Partial<CommunityModerationConfig>),
    updatedBy: user.email,
    updatedAt: new Date().toISOString(),
  });
  db.communityModerationConfig = merged;
  return merged;
}

// =========================================================================
// GMAIL BULK PROVISIONING, GRADE-GROUPED QUICK TOGGLE & PERIODIC BACKUPS
// =========================================================================
export function quickToggleGmailAccess(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): { student?: Student; error?: string } {
  ensureDomainCollections(db);
  const studentId = String(body.studentId || '').trim();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return { error: 'Không tìm thấy học sinh.' };

  if (typeof body.studentEmail === 'string') {
    student.studentEmail = cleanEmail(body.studentEmail) || undefined;
  }
  if (typeof body.studentPhone === 'string') {
    student.studentPhone = cleanPhone(body.studentPhone) || undefined;
  }
  if (body.parentEmails !== undefined) {
    student.parentEmails = cleanEmailList(body.parentEmails);
  }
  if (typeof body.parentZalo === 'string' && body.parentZalo.trim()) {
    student.parentZalo = cleanPhone(body.parentZalo) || student.parentZalo;
  }
  if (typeof body.allowPersonalGmailOverride === 'boolean') {
    student.allowPersonalGmailOverride = body.allowPersonalGmailOverride;
  }
  if (body.accessStatus === 'ACTIVE' || body.accessStatus === 'PENDING_VERIFY' || body.accessStatus === 'LOCKED') {
    student.accessStatus = body.accessStatus;
  }

  // Sync family record if linked
  if (student.familyId) {
    const fam = db.families.find((f) => f.id === student.familyId);
    if (fam && student.parentEmails && student.parentEmails.length > 0) {
      fam.parentEmails = Array.from(new Set([...(fam.parentEmails || []), ...student.parentEmails]));
    }
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'ACCESS_UPDATE',
    targetLabel: `${student.fullName} (${student.centerClass})`,
    detail: `Cấp quyền nhanh Gmail: HS=${student.studentEmail || '—'}, PH=${(student.parentEmails || []).join(', ') || '—'}, Trạng thái=${student.accessStatus || 'ACTIVE'}.`,
  });

  return { student };
}

export interface BulkMergeOperationInput {
  updates: {
    studentId: string;
    patch: Partial<{
      centerClass: string;
      studentPhone: string;
      studentEmail: string;
      parentName: string;
      parentPhone: string;
      parentZalo: string;
      parentEmails: string[];
    }>;
  }[];
  creates: {
    fullName: string;
    centerClass?: string;
    grade?: number;
    studentPhone?: string;
    studentEmail?: string;
    parentName?: string;
    parentPhone?: string;
    parentZalo?: string;
    parentEmails?: string[];
    familyId?: string;
  }[];
}

export function applyGmailBulkMerge(
  db: DatabaseState,
  input: BulkMergeOperationInput,
  user: AuthUser,
): { updatedCount: number; createdCount: number; autoBackupId: string } {
  ensureDomainCollections(db);

  // Automatic safety backup before bulk merge!
  const safetySnap = createGmailAccessBackup(
    db,
    `Auto-Backup trước đồng bộ Gmail (${new Date().toLocaleDateString('vi-VN')})`,
    user,
  );

  let updatedCount = 0;
  let createdCount = 0;

  for (const op of (input.updates || []).slice(0, 400)) {
    const st = db.students.find((s) => s.id === op.studentId);
    if (!st || !op.patch) continue;
    let touched = false;

    if (typeof op.patch.centerClass === 'string' && op.patch.centerClass.trim()) {
      st.centerClass = op.patch.centerClass.trim().slice(0, 50);
      touched = true;
    }
    if (typeof op.patch.studentPhone === 'string' && op.patch.studentPhone.trim()) {
      st.studentPhone = cleanPhone(op.patch.studentPhone) || st.studentPhone;
      touched = true;
    }
    if (typeof op.patch.studentEmail === 'string') {
      const em = cleanEmail(op.patch.studentEmail);
      if (em) {
        st.studentEmail = em;
        st.allowPersonalGmailOverride = true;
        touched = true;
      }
    }
    if (typeof op.patch.parentName === 'string' && op.patch.parentName.trim()) {
      st.parentName = op.patch.parentName.trim().slice(0, 120);
      touched = true;
    }
    if (typeof op.patch.parentPhone === 'string' && op.patch.parentPhone.trim()) {
      const ph = cleanPhone(op.patch.parentPhone);
      if (ph) {
        st.parentPhone = ph;
        if (!st.parentZalo) st.parentZalo = ph;
        touched = true;
      }
    }
    if (typeof op.patch.parentZalo === 'string' && op.patch.parentZalo.trim()) {
      const zl = cleanPhone(op.patch.parentZalo);
      if (zl) {
        st.parentZalo = zl;
        touched = true;
      }
    }
    if (Array.isArray(op.patch.parentEmails)) {
      const mergedEmails = Array.from(
        new Set([...(st.parentEmails || []), ...cleanEmailList(op.patch.parentEmails)]),
      );
      if (mergedEmails.length > 0) {
        st.parentEmails = mergedEmails;
        touched = true;
      }
    }

    if (touched) {
      if (!st.accessStatus) st.accessStatus = 'ACTIVE';
      updatedCount += 1;
    }
  }

  for (const row of (input.creates || []).slice(0, 200)) {
    const fullName = String(row.fullName || '').trim();
    if (fullName.length < 2) continue;
    const centerClass = String(row.centerClass || `Lớp ${row.grade || 7}A1`).trim();
    const matchG = Number((centerClass.match(/(\d{1,2})/) || [])[1]);
    const grade = Math.min(12, Math.max(1, Number(row.grade) || (Number.isFinite(matchG) ? matchG : 7)));
    const existingCodes = db.students.map((s) => s.code);
    const code = generateSmartStudentCode(centerClass, existingCodes, { fallbackGrade: grade });
    const id = `st-${Date.now()}-${createdCount}-${Math.random().toString(36).slice(2, 5)}`;
    const parentPhone = cleanPhone(row.parentPhone) || '';
    const parentZalo = cleanPhone(row.parentZalo) || parentPhone;
    const studentEmail = cleanEmail(row.studentEmail) || undefined;
    const parentEmails = cleanEmailList(row.parentEmails);

    const student: Student = {
      id,
      code,
      qrToken: buildDeterministicQrToken(id, code),
      familyId: row.familyId,
      fullName,
      grade,
      level: grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3',
      centerClass,
      schoolClass: `${grade}A1`,
      school: 'Trung Tâm Nhân Trí',
      homeroomTeacher: 'Cô Nghi',
      room: 'Phòng 2',
      parentName: String(row.parentName || 'Phụ huynh').trim(),
      parentPhone,
      parentZalo,
      parentEmails,
      studentPhone: cleanPhone(row.studentPhone) || undefined,
      studentEmail,
      allowPersonalGmailOverride: Boolean(studentEmail),
      accessStatus: 'ACTIVE',
      packageType: grade <= 5 ? 'TUTORING' : grade <= 9 ? 'ALL_IN_ONE' : 'PER_SUBJECT',
      hasBoarding: false,
      hasShuttle: false,
      annualPrepaid: false,
      enrolledSubjects: ['Toán', 'Ngữ Văn', 'Tiếng Anh'],
      status: 'ACTIVE',
    };
    db.students.unshift(student);
    createdCount += 1;
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-gmail-bulk-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'ACCESS_UPDATE',
    targetLabel: 'Đồng bộ cấp quyền Gmail hàng loạt',
    detail: `Cập nhật ${updatedCount} hồ sơ cũ (giữ nguyên dữ liệu gốc chưa chọn ghi đè), tạo mới ${createdCount} hồ sơ. Đã tự tạo bản sao lưu ${safetySnap.id}.`,
  });

  return { updatedCount, createdCount, autoBackupId: safetySnap.id };
}

export function createGmailAccessBackup(
  db: DatabaseState,
  label: string,
  user: AuthUser,
): GmailAccessBackupSnapshot {
  ensureDomainCollections(db);
  const entries: GmailAccessBackupEntry[] = db.students.map((s) => ({
    studentId: s.id,
    studentCode: s.code,
    fullName: s.fullName,
    grade: s.grade,
    centerClass: s.centerClass,
    studentPhone: s.studentPhone,
    studentEmail: s.studentEmail,
    parentName: s.parentName,
    parentPhone: s.parentPhone,
    parentZalo: s.parentZalo,
    parentEmails: [...(s.parentEmails || [])],
    accessStatus: s.accessStatus,
    allowPersonalGmailOverride: s.allowPersonalGmailOverride,
  }));

  const totalLinkedGmails = entries.reduce(
    (sum, e) => sum + (e.studentEmail ? 1 : 0) + (e.parentEmails?.length || 0),
    0,
  );

  const snapshot: GmailAccessBackupSnapshot = {
    id: `gbak-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    label: String(label || '').trim().slice(0, 140) || `Sao lưu phân quyền Gmail (${new Date().toLocaleString('vi-VN')})`,
    createdAt: new Date().toISOString(),
    createdBy: user.email,
    totalStudents: entries.length,
    totalLinkedGmails,
    entries,
  };

  db.gmailAccessBackups!.unshift(snapshot);
  if (db.gmailAccessBackups!.length > 25) {
    db.gmailAccessBackups = db.gmailAccessBackups!.slice(0, 25);
  }
  return snapshot;
}

export function restoreGmailAccessBackup(
  db: DatabaseState,
  backupId: string,
  user: AuthUser,
): { restoredCount?: number; snapshot?: GmailAccessBackupSnapshot; error?: string } {
  ensureDomainCollections(db);
  const snapshot = db.gmailAccessBackups!.find((b) => b.id === backupId);
  if (!snapshot) return { error: 'Không tìm thấy bản sao lưu phân quyền cần khôi phục.' };

  let restoredCount = 0;
  for (const entry of snapshot.entries) {
    const st = db.students.find((s) => s.id === entry.studentId || s.code === entry.studentCode);
    if (!st) continue;
    st.studentPhone = entry.studentPhone;
    st.studentEmail = entry.studentEmail;
    st.parentName = entry.parentName;
    st.parentPhone = entry.parentPhone;
    st.parentZalo = entry.parentZalo;
    st.parentEmails = [...(entry.parentEmails || [])];
    st.accessStatus = entry.accessStatus || 'ACTIVE';
    st.allowPersonalGmailOverride = entry.allowPersonalGmailOverride;
    restoredCount += 1;
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-gbak-restore-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'ACCESS_UPDATE',
    targetLabel: `Khôi phục Backup ${snapshot.label}`,
    detail: `Đã khôi phục thông tin Gmail & phân quyền cho ${restoredCount} học sinh từ bản sao lưu ${snapshot.id}.`,
  });

  return { restoredCount, snapshot };
}

// ============================================================
// 5. MULTI-CAMPUS MANAGEMENT (CS1, CS2, CS3...) & 4D TEACHER MATRIX SYNC
// ============================================================

export function createCampus(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): { campus?: CampusInfo; campuses?: CampusInfo[]; error?: string } {
  ensureDomainCollections(db);
  const existing = getCampusCatalog(db.campuses, true);
  let code = normalizeCampusCode(body.code);
  if (!code) {
    let nextNum = existing.length + 1;
    while (existing.some((c) => c.code === `CS${nextNum}`)) nextNum++;
    code = `CS${nextNum}`;
  }
  if (existing.some((c) => c.code === code)) {
    return { error: `Mã cơ sở ${code} đã tồn tại trong hệ thống.` };
  }
  const name = String(body.name || '').trim().slice(0, 80) || `Cơ sở ${code.replace(/^CS/i, '')}`;
  const address = String(body.address || '').trim().slice(0, 160) || undefined;
  const rawMapUrl = String(body.mapUrl || '').trim();
  const safeMapUrl = rawMapUrl ? sanitizeSafeUrl(rawMapUrl, false) || undefined : undefined;
  const campus: CampusInfo = {
    code,
    shortLabel: String(body.shortLabel || code).trim().slice(0, 16) || code,
    name,
    address,
    mapUrl: safeMapUrl,
    active: body.active !== false,
  };
  db.campuses = [...existing, campus];
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-campus-add-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'CAMPUS_CREATE',
    targetLabel: `${campus.name} (${campus.code})`,
    detail: `Thêm cơ sở mới ${campus.name} (${campus.code})${campus.address ? ` · ${campus.address}` : ''}.`,
  });
  return { campus, campuses: db.campuses };
}

export function updateCampus(
  db: DatabaseState,
  codeParam: string,
  body: Record<string, unknown>,
  user: AuthUser,
): { campus?: CampusInfo; campuses?: CampusInfo[]; error?: string } {
  ensureDomainCollections(db);
  const targetCode = normalizeCampusCode(codeParam);
  const list = getCampusCatalog(db.campuses, true);
  const idx = list.findIndex((c) => c.code === targetCode);
  if (idx < 0) {
    return { error: `Không tìm thấy cơ sở ${codeParam}.` };
  }
  const prev = list[idx];
  const updated: CampusInfo = {
    ...prev,
    name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : prev.name,
    shortLabel:
      typeof body.shortLabel === 'string' && body.shortLabel.trim()
        ? body.shortLabel.trim().slice(0, 16)
        : prev.shortLabel,
    address:
      typeof body.address === 'string' ? body.address.trim().slice(0, 160) || undefined : prev.address,
    mapUrl:
      typeof body.mapUrl === 'string'
        ? body.mapUrl.trim()
          ? sanitizeSafeUrl(body.mapUrl.trim(), false) || prev.mapUrl
          : undefined
        : prev.mapUrl,
    active: typeof body.active === 'boolean' ? body.active : prev.active,
  };
  if (updated.active === false && list.filter((c) => c.active && c.code !== targetCode).length === 0) {
    return { error: 'Hệ thống cần giữ ít nhất 1 cơ sở đang hoạt động.' };
  }
  list[idx] = updated;
  db.campuses = list;

  // Update room campus labels if renamed
  if (prev.name !== updated.name || prev.address !== updated.address) {
    const formatted = updated.address ? `${updated.name} (${updated.address})` : updated.name;
    for (const r of db.rooms) {
      if (resolveCampusFromRoom(r, undefined, list) === updated.code) {
        r.campus = formatted;
      }
    }
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-campus-upd-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'CAMPUS_UPDATE',
    targetLabel: `${updated.name} (${updated.code})`,
    detail: `Cập nhật cơ sở ${updated.code}: ${updated.name} (${updated.active ? 'Đang mở' : 'Tạm ngưng'}).`,
  });
  return { campus: updated, campuses: db.campuses };
}

export function deleteCampus(
  db: DatabaseState,
  codeParam: string,
  user: AuthUser,
): { deleted?: boolean; campuses?: CampusInfo[]; error?: string } {
  ensureDomainCollections(db);
  const targetCode = normalizeCampusCode(codeParam);
  const list = getCampusCatalog(db.campuses, true);
  if (targetCode === 'CS1') {
    return { error: 'Không thể xóa Cơ sở 1 (cơ sở gốc của hệ thống).' };
  }
  const existing = list.find((c) => c.code === targetCode);
  if (!existing) {
    return { error: `Không tìm thấy cơ sở ${codeParam}.` };
  }
  const roomsInCampus = db.rooms.filter((r) => resolveCampusFromRoom(r, undefined, list) === targetCode);
  if (roomsInCampus.length > 0) {
    return {
      error: `Cơ sở ${existing.name} (${targetCode}) vẫn còn ${roomsInCampus.length} phòng học. Vui lòng chuyển hoặc xóa các phòng đó trước.`,
    };
  }
  db.campuses = list.filter((c) => c.code !== targetCode);
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-campus-del-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'CAMPUS_DELETE',
    targetLabel: `${existing.name} (${targetCode})`,
    detail: `Đã xóa cơ sở ${existing.name} (${targetCode}).`,
  });
  return { deleted: true, campuses: db.campuses };
}

export function applyTeacherCapabilityPatch(
  teacher: Teacher,
  body: Record<string, unknown>,
  db: DatabaseState,
): void {
  ensureDomainCollections(db);
  if (body.teachableGrades !== undefined) {
    teacher.teachableGrades = sanitizeTeachableGrades(body.teachableGrades);
  }
  if (body.campuses !== undefined) {
    teacher.campuses = sanitizeCampuses(body.campuses, db.campuses);
  }
  if (body.allowedRoomIds !== undefined) {
    teacher.allowedRoomIds = sanitizeTeacherRoomIds(body.allowedRoomIds, db.rooms);
  }
  if (body.teachingMatrix !== undefined) {
    teacher.teachingMatrix = sanitizeTeachingMatrix(body.teachingMatrix, db.rooms, db.campuses);
  }
  const synced = syncTeacherDerivedCapabilities(teacher, db.rooms, db.campuses);
  teacher.subjects = synced.subjects;
  teacher.campuses = synced.campuses;
  teacher.teachableGrades = synced.teachableGrades;
  teacher.allowedRoomIds = synced.allowedRoomIds;
  teacher.teachingMatrix = synced.teachingMatrix;
}

// =========================================================================
// SCHOOL DIRECTORY MANAGEMENT (CẤP 1 / CẤP 2 / CẤP 3)
// =========================================================================

export function createSchool(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): { school?: SchoolInfo; schools?: SchoolInfo[]; error?: string } {
  ensureDomainCollections(db);
  const name = String(body.name || '').trim().slice(0, 120);
  if (name.length < 2) return { error: 'Vui lòng nhập tên trường học hợp lệ (tối thiểu 2 ký tự).' };
  const rawLevel = String(body.level || 'THCS').toUpperCase();
  const level: SchoolLevel =
    rawLevel === 'TIEU_HOC' || rawLevel === 'THPT' ? rawLevel : 'THCS';

  const list = sanitizeSchoolCatalog(db.schools);
  const exists = list.some(
    (s) => s.level === level && s.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (exists) {
    return { error: `Trường "${name}" đã tồn tại trong cấp học này.` };
  }

  const school: SchoolInfo = {
    id: `sch-${level.toLowerCase()}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name,
    level,
    district: typeof body.district === 'string' && body.district.trim() ? body.district.trim().slice(0, 80) : 'TP. Long Xuyên',
    address: typeof body.address === 'string' && body.address.trim() ? body.address.trim().slice(0, 160) : undefined,
    active: body.active !== false,
    createdAt: new Date().toISOString(),
  };

  db.schools = [...list, school];
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-sch-add-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'SCHOOL_CREATE',
    targetLabel: `${school.name} (${school.level})`,
    detail: `Thêm trường học ${school.name} vào cấp ${school.level}.`,
  });
  return { school, schools: db.schools };
}

export function updateSchool(
  db: DatabaseState,
  schoolId: string,
  body: Record<string, unknown>,
  user: AuthUser,
): { school?: SchoolInfo; schools?: SchoolInfo[]; error?: string } {
  ensureDomainCollections(db);
  const list = sanitizeSchoolCatalog(db.schools);
  const idx = list.findIndex((s) => s.id === schoolId);
  if (idx < 0) return { error: 'Không tìm thấy trường học cần cập nhật.' };
  const prev = list[idx];

  const nextName =
    body.name !== undefined ? String(body.name || '').trim().slice(0, 120) : prev.name;
  if (nextName.length < 2) return { error: 'Tên trường học không hợp lệ.' };
  const rawLevel = body.level !== undefined ? String(body.level).toUpperCase() : prev.level;
  const nextLevel: SchoolLevel =
    rawLevel === 'TIEU_HOC' || rawLevel === 'THPT' ? rawLevel : 'THCS';

  const duplicate = list.some(
    (s) => s.id !== schoolId && s.level === nextLevel && s.name.trim().toLowerCase() === nextName.toLowerCase(),
  );
  if (duplicate) return { error: `Trường "${nextName}" đã tồn tại ở cấp học này.` };

  const updated: SchoolInfo = {
    ...prev,
    name: nextName,
    level: nextLevel,
    district:
      body.district !== undefined
        ? String(body.district || '').trim().slice(0, 80) || undefined
        : prev.district,
    address:
      body.address !== undefined
        ? String(body.address || '').trim().slice(0, 160) || undefined
        : prev.address,
    active: body.active !== undefined ? Boolean(body.active) : prev.active,
  };

  list[idx] = updated;
  db.schools = list;

  // Cascade school rename to student profiles referencing the previous name
  if (prev.name !== updated.name) {
    for (const st of db.students) {
      if (st.school && st.school.trim().toLowerCase() === prev.name.trim().toLowerCase()) {
        st.school = updated.name;
      }
    }
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-sch-upd-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'SCHOOL_UPDATE',
    targetLabel: updated.name,
    detail: `Cập nhật trường ${updated.name} (${updated.level} · ${updated.active ? 'Hoạt động' : 'Tạm ẩn'}).`,
  });

  return { school: updated, schools: db.schools };
}

export function deleteSchool(
  db: DatabaseState,
  schoolId: string,
  user: AuthUser,
): { deleted?: boolean; schools?: SchoolInfo[]; error?: string } {
  ensureDomainCollections(db);
  const list = sanitizeSchoolCatalog(db.schools);
  const existing = list.find((s) => s.id === schoolId);
  if (!existing) return { error: 'Không tìm thấy trường học cần xóa.' };
  const linkedCount = db.students.filter(
    (st) => st.school && st.school.trim().toLowerCase() === existing.name.trim().toLowerCase(),
  ).length;
  if (linkedCount > 0) {
    return {
      error: `Trường "${existing.name}" đang có ${linkedCount} học sinh theo học. Vui lòng chuyển trường cho học sinh hoặc chọn Tạm ẩn thay vì xóa.`,
    };
  }
  db.schools = list.filter((s) => s.id !== schoolId);
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-sch-del-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'SCHOOL_DELETE',
    targetLabel: existing.name,
    detail: `Đã xóa trường ${existing.name} (${existing.level}).`,
  });
  return { deleted: true, schools: db.schools };
}

// =========================================================================
// SMART SCORE ENTRY, STRUCTURED EXAM ARCHIVE TREE & AUDIT LOGS
// =========================================================================

function appendScoreAuditLog(
  db: DatabaseState,
  entry: Omit<ScoreSubmissionAuditLog, 'id' | 'timestamp'>,
): ScoreSubmissionAuditLog {
  ensureDomainCollections(db);
  const log: ScoreSubmissionAuditLog = {
    id: `saud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  db.scoreAuditLogs!.unshift(log);
  if (db.scoreAuditLogs!.length > 600) {
    db.scoreAuditLogs = db.scoreAuditLogs!.slice(0, 600);
  }
  return log;
}

export function recordManualScoreEntry(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): { score?: ScoreRecord; auditLog?: ScoreSubmissionAuditLog; error?: string; status?: number } {
  ensureDomainCollections(db);
  const targetStudentId = String(body.studentId || user.linkedStudentId || '').trim();
  const student = db.students.find((s) => s.id === targetStudentId);
  if (!student) return { error: 'Không tìm thấy hồ sơ học sinh.', status: 404 };

  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  if (!isStaff) {
    const allowedIds = new Set<string>(user.linkedStudentIds || []);
    if (user.linkedStudentId) allowedIds.add(user.linkedStudentId);
    if (!allowedIds.has(student.id)) {
      return { error: 'Bạn chỉ được phép nhập điểm cho hồ sơ của chính mình.', status: 403 };
    }
  }

  const subject = String(body.subject || '').trim().slice(0, 80);
  if (!subject) return { error: 'Vui lòng chọn môn học.', status: 400 };

  const examType = normalizeExamType(body.examType);
  const scoreVal = Number(body.score);
  if (!Number.isFinite(scoreVal) || scoreVal < 0 || scoreVal > 10) {
    return { error: 'Điểm số phải nằm trong khoảng từ 0 đến 10.', status: 400 };
  }
  const cleanScore = Math.round(scoreVal * 100) / 100;
  const dateStr = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const note = String(body.note || body.aiSummary || '').trim().slice(0, 400);

  const antiTamper = evaluateScoreAntiTamper({
    student,
    actorRole: user.role,
    inputMethod: 'MANUAL',
    examType,
    score: cleanScore,
    subject,
    existingScores: db.scores,
    existingArchives: db.examArchives || [],
  });

  const csvRow = buildStructuredScoreCsv([
    {
      studentCode: student.code,
      studentName: student.fullName,
      centerClass: student.centerClass,
      subject,
      examType,
      score: cleanScore,
      maxScore: 10,
      examDate: dateStr,
      confidence: 100,
      weakTopics: '',
      summary: note || 'Nhập điểm thủ công',
    },
  ]);

  const record: ScoreRecord = {
    id: `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ownerUid: student.ownerUid || user.id,
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    subject,
    examType,
    score: cleanScore,
    maxScore: 10,
    date: dateStr,
    school: student.school,
    source: isStaff ? 'TEACHER' : 'SELF_ENTRY',
    verified: antiTamper.verified,
    aiSummary: note || undefined,
    inputMethod: 'MANUAL',
    submittedByName: user.name,
    submittedByRole: user.role,
    submittedByEmail: user.email,
    verificationStatus: antiTamper.verificationStatus,
    verifiedBy: antiTamper.verified ? user.name : undefined,
    verifiedAt: antiTamper.verified ? new Date().toISOString() : undefined,
    csvRow,
    anomalyFlags: antiTamper.anomalyFlags.length > 0 ? antiTamper.anomalyFlags : undefined,
  };

  db.scores.unshift(record);
  const auditLog = appendScoreAuditLog(db, {
    actorName: user.name,
    actorRole: user.role,
    actorEmail: user.email,
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    subject,
    examType,
    score: cleanScore,
    inputMethod: 'MANUAL',
    verificationStatus: antiTamper.verificationStatus,
    csvSnippet: csvRow.split('\n')[1] || '',
    anomalyFlags: antiTamper.anomalyFlags.length > 0 ? antiTamper.anomalyFlags : undefined,
    note: note || undefined,
  });

  if (!isStaff) {
    db.notifications.unshift({
      id: `notif-sc-${Date.now()}`,
      title: `Học sinh tự nhập điểm (${formatExamTypeLabel(examType)} · ${subject})`,
      body: `${student.fullName} (${student.centerClass}) vừa nhập ${cleanScore}đ môn ${subject} (Thủ công)${
        antiTamper.anomalyFlags.length > 0 ? ` · CẢNH BÁO: ${antiTamper.anomalyFlags[0]}` : ' · Chờ GV đối chiếu.'
      }`,
      channel: 'APP',
      targetRole: 'TEACHER',
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  return { score: record, auditLog };
}

export function createPendingExamArchiveJob(
  db: DatabaseState,
  params: {
    student: Student;
    subjectHint: string;
    examTypeHint: ScoreExamType;
    imageUrl?: string;
    imageHash?: string;
    originalKB?: number;
    compressedKB?: number;
    isMonochrome?: boolean;
    inputMethod: ScoreInputMethod;
    examDate?: string;
  },
  user: AuthUser,
): ExamArchiveItem {
  ensureDomainCollections(db);
  const id = `arch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const folderPath = buildArchiveFolderPath({
    studentCode: params.student.code,
    studentName: params.student.fullName,
    subject: params.subjectHint || 'Chung',
    examType: params.examTypeHint,
    date: params.examDate,
    archiveId: id,
  });

  const item: ExamArchiveItem = {
    id,
    studentId: params.student.id,
    studentCode: params.student.code,
    studentName: params.student.fullName,
    centerClass: params.student.centerClass,
    subject: params.subjectHint || 'Toán',
    examType: params.examTypeHint,
    folderPath,
    imageUrl: params.imageUrl,
    imageHash: params.imageHash,
    originalKB: params.originalKB,
    compressedKB: params.compressedKB,
    isMonochrome: params.isMonochrome !== false,
    status: 'PROCESSING',
    verificationStatus: 'PENDING_VERIFY',
    anomalyFlags: [],
    inputMethod: params.inputMethod,
    submittedByName: user.name,
    submittedByRole: user.role,
    submittedByEmail: user.email,
    createdAt: new Date().toISOString(),
  };

  db.examArchives!.unshift(item);
  if (db.examArchives!.length > 500) {
    db.examArchives = db.examArchives!.slice(0, 500);
  }
  return item;
}

export function finalizeExamArchiveJob(
  db: DatabaseState,
  archiveId: string,
  extracted: {
    studentName?: string;
    subject: string;
    examType: ScoreExamType;
    score: number;
    maxScore?: number;
    examDate?: string;
    confidence: number;
    summary: string;
    weakTopics?: string[];
    strengths?: string[];
    improvements?: string[];
    csvContent?: string;
  },
  user: AuthUser,
): { archive?: ExamArchiveItem; score?: ScoreRecord; auditLog?: ScoreSubmissionAuditLog; error?: string } {
  ensureDomainCollections(db);
  const archive = db.examArchives!.find((a) => a.id === archiveId);
  if (!archive) return { error: 'Không tìm thấy phiên phân tích bài kiểm tra.' };
  const student = db.students.find((s) => s.id === archive.studentId);
  if (!student) return { error: 'Không tìm thấy hồ sơ học sinh tương ứng.' };

  const finalSubject = extracted.subject.trim() || archive.subject || 'Toán';
  const finalExamType = normalizeExamType(extracted.examType || archive.examType);
  const finalScore = Math.max(0, Math.min(10, Math.round(Number(extracted.score) * 100) / 100));
  const finalDate =
    extracted.examDate && /^\d{4}-\d{2}-\d{2}$/.test(extracted.examDate)
      ? extracted.examDate
      : new Date().toISOString().slice(0, 10);

  // Re-evaluate anti-tamper against other archives (excluding self)
  const otherArchives = (db.examArchives || []).filter((a) => a.id !== archive.id);
  const antiTamper = evaluateScoreAntiTamper({
    student,
    actorRole: user.role,
    inputMethod: archive.inputMethod,
    examType: finalExamType,
    score: finalScore,
    subject: finalSubject,
    ocrStudentName: extracted.studentName,
    aiConfidence: extracted.confidence,
    imageHash: archive.imageHash,
    existingScores: db.scores,
    existingArchives: otherArchives,
  });

  // Update structured folder path to match final AI-detected subject & exam type
  const finalFolderPath = buildArchiveFolderPath({
    studentCode: student.code,
    studentName: student.fullName,
    subject: finalSubject,
    examType: finalExamType,
    date: finalDate,
    archiveId: archive.id,
  });

  const structuredCsv = buildStructuredScoreCsv([
    {
      studentCode: student.code,
      studentName: student.fullName,
      centerClass: student.centerClass,
      subject: finalSubject,
      examType: finalExamType,
      score: finalScore,
      maxScore: extracted.maxScore || 10,
      examDate: finalDate,
      confidence: extracted.confidence,
      weakTopics: (extracted.weakTopics || []).join('; '),
      summary: extracted.summary,
    },
  ]);

  const scoreRecord: ScoreRecord = {
    id: `sc-ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ownerUid: student.ownerUid || user.id,
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    subject: finalSubject,
    examType: finalExamType,
    score: finalScore,
    maxScore: extracted.maxScore || 10,
    date: finalDate,
    school: student.school,
    source: 'AI_SCAN',
    verified: antiTamper.verified,
    aiSummary: extracted.summary,
    strengths: extracted.strengths,
    improvements: extracted.improvements,
    imageUrl: archive.imageUrl,
    inputMethod: archive.inputMethod,
    submittedByName: user.name,
    submittedByRole: user.role,
    submittedByEmail: user.email,
    verificationStatus: antiTamper.verificationStatus,
    verifiedBy: antiTamper.verified ? user.name : undefined,
    verifiedAt: antiTamper.verified ? new Date().toISOString() : undefined,
    archiveId: archive.id,
    archiveFolderPath: finalFolderPath,
    archiveImageHash: archive.imageHash,
    csvRow: structuredCsv,
    aiConfidence: extracted.confidence,
    anomalyFlags: antiTamper.anomalyFlags.length > 0 ? antiTamper.anomalyFlags : undefined,
  };

  db.scores.unshift(scoreRecord);

  archive.subject = finalSubject;
  archive.examType = finalExamType;
  archive.folderPath = finalFolderPath;
  archive.csvContent = structuredCsv;
  archive.extractedScore = finalScore;
  archive.maxScore = extracted.maxScore || 10;
  archive.examDate = finalDate;
  archive.aiConfidence = extracted.confidence;
  archive.aiSummary = extracted.summary;
  archive.weakTopics = extracted.weakTopics;
  archive.strengths = extracted.strengths;
  archive.improvements = extracted.improvements;
  archive.status = 'DONE';
  archive.verificationStatus = antiTamper.verificationStatus;
  archive.anomalyFlags = antiTamper.anomalyFlags;
  archive.linkedScoreId = scoreRecord.id;
  archive.completedAt = new Date().toISOString();

  const auditLog = appendScoreAuditLog(db, {
    actorName: user.name,
    actorRole: user.role,
    actorEmail: user.email,
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    subject: finalSubject,
    examType: finalExamType,
    score: finalScore,
    inputMethod: archive.inputMethod,
    verificationStatus: antiTamper.verificationStatus,
    folderPath: finalFolderPath,
    csvSnippet: structuredCsv.split('\n')[1] || '',
    anomalyFlags: antiTamper.anomalyFlags.length > 0 ? antiTamper.anomalyFlags : undefined,
    note: `AI OCR (${extracted.confidence}%) · ${archive.originalKB || 0}KB → ${archive.compressedKB || 0}KB trắng đen`,
  });

  if (antiTamper.verificationStatus === 'FLAGGED' || !antiTamper.verified) {
    db.notifications.unshift({
      id: `notif-arch-${Date.now()}`,
      title:
        antiTamper.verificationStatus === 'FLAGGED'
          ? `Cảnh báo đối chiếu bài chụp · ${student.fullName}`
          : `Bài kiểm tra ảnh chụp mới chờ duyệt · ${student.centerClass}`,
      body: `${student.fullName} nộp ảnh ${formatExamTypeLabel(finalExamType)} môn ${finalSubject}: AI đọc ${finalScore}đ (${extracted.confidence}%)${
        antiTamper.anomalyFlags.length > 0 ? ` · ${antiTamper.anomalyFlags[0]}` : ''
      }.`,
      channel: 'APP',
      targetRole: 'TEACHER',
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  return { archive, score: scoreRecord, auditLog };
}

export function failExamArchiveJob(db: DatabaseState, archiveId: string, errorMessage: string): void {
  ensureDomainCollections(db);
  const archive = db.examArchives!.find((a) => a.id === archiveId);
  if (!archive) return;
  archive.status = 'FAILED';
  archive.errorMessage = errorMessage.slice(0, 300);
  archive.completedAt = new Date().toISOString();
}

export function commitBulkTeacherScores(
  db: DatabaseState,
  body: Record<string, unknown>,
  user: AuthUser,
): {
  createdScores?: ScoreRecord[];
  csvContent?: string;
  archiveIds?: string[];
  error?: string;
} {
  ensureDomainCollections(db);
  const centerClass = String(body.centerClass || '').trim();
  const subject = String(body.subject || '').trim().slice(0, 80);
  if (!subject) return { error: 'Vui lòng chọn môn học.' };
  const examType = normalizeExamType(body.examType);
  const dateStr = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const inputMethod: ScoreInputMethod =
    body.inputMethod === 'BULK_PHOTO_AI' ? 'BULK_PHOTO_AI' : 'BULK_MANUAL';
  const imageUrl =
    typeof body.imageUrl === 'string' && body.imageUrl.trim()
      ? sanitizeSafeUrl(body.imageUrl, true) || undefined
      : undefined;
  const imageHash = typeof body.imageHash === 'string' ? body.imageHash.trim().slice(0, 64) : undefined;
  const originalKB = Number(body.originalKB) || undefined;
  const compressedKB = Number(body.compressedKB) || undefined;

  const rawEntries = Array.isArray(body.entries) ? body.entries : [];
  if (rawEntries.length === 0) {
    return { error: 'Danh sách điểm nhập hàng loạt đang trống.' };
  }

  const createdScores: ScoreRecord[] = [];
  const archiveIds: string[] = [];
  const csvRows: Parameters<typeof buildStructuredScoreCsv>[0] = [];

  for (const item of rawEntries.slice(0, 120)) {
    const rec = item as Record<string, unknown>;
    const stId = String(rec.studentId || '').trim();
    const student = db.students.find((s) => s.id === stId);
    if (!student) continue;
    const rawScore = Number(rec.score);
    if (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > 10) continue;
    const cleanScore = Math.round(rawScore * 100) / 100;
    const note = String(rec.note || '').trim().slice(0, 300);
    const confidence = Number.isFinite(Number(rec.confidence)) ? Number(rec.confidence) : 100;

    let folderPath: string | undefined;
    let archiveId: string | undefined;
    if (inputMethod === 'BULK_PHOTO_AI' && imageUrl) {
      const archId = `arch-bulk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      folderPath = buildArchiveFolderPath({
        studentCode: student.code,
        studentName: student.fullName,
        subject,
        examType,
        date: dateStr,
        archiveId: archId,
      });
      archiveId = archId;
    }

    const rowObj = {
      studentCode: student.code,
      studentName: student.fullName,
      centerClass: student.centerClass || centerClass,
      subject,
      examType,
      score: cleanScore,
      maxScore: 10,
      examDate: dateStr,
      confidence,
      weakTopics: '',
      summary: note || `GV ${user.name} nhập hàng loạt`,
    };
    csvRows.push(rowObj);
    const singleCsv = buildStructuredScoreCsv([rowObj]);

    const scoreRecord: ScoreRecord = {
      id: `sc-blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ownerUid: student.ownerUid || user.id,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass || centerClass,
      subject,
      examType,
      score: cleanScore,
      maxScore: 10,
      date: dateStr,
      school: student.school,
      source: inputMethod === 'BULK_PHOTO_AI' ? 'AI_SCAN' : 'TEACHER',
      verified: true,
      aiSummary: note || undefined,
      imageUrl,
      inputMethod,
      submittedByName: user.name,
      submittedByRole: user.role,
      submittedByEmail: user.email,
      verificationStatus: 'VERIFIED',
      verifiedBy: user.name,
      verifiedAt: new Date().toISOString(),
      archiveId,
      archiveFolderPath: folderPath,
      archiveImageHash: imageHash,
      csvRow: singleCsv,
      aiConfidence: confidence,
    };

    db.scores.unshift(scoreRecord);
    createdScores.push(scoreRecord);

    if (archiveId && folderPath && imageUrl) {
      db.examArchives!.unshift({
        id: archiveId,
        studentId: student.id,
        studentCode: student.code,
        studentName: student.fullName,
        centerClass: student.centerClass || centerClass,
        subject,
        examType,
        folderPath,
        imageUrl,
        imageHash,
        originalKB,
        compressedKB,
        isMonochrome: true,
        csvContent: singleCsv,
        extractedScore: cleanScore,
        maxScore: 10,
        examDate: dateStr,
        aiConfidence: confidence,
        aiSummary: note || `GV ${user.name} quét bảng điểm hàng loạt`,
        status: 'DONE',
        verificationStatus: 'VERIFIED',
        anomalyFlags: [],
        linkedScoreId: scoreRecord.id,
        inputMethod,
        submittedByName: user.name,
        submittedByRole: user.role,
        submittedByEmail: user.email,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        reviewedBy: user.name,
        reviewedAt: new Date().toISOString(),
      });
      archiveIds.push(archiveId);
    }

    appendScoreAuditLog(db, {
      actorName: user.name,
      actorRole: user.role,
      actorEmail: user.email,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass || centerClass,
      subject,
      examType,
      score: cleanScore,
      inputMethod,
      verificationStatus: 'VERIFIED',
      folderPath,
      csvSnippet: singleCsv.split('\n')[1] || '',
      note: note || `Nhập hàng loạt lớp ${centerClass || student.centerClass}`,
    });
  }

  if (createdScores.length === 0) {
    return { error: 'Không có dòng điểm hợp lệ (0–10) nào được lưu.' };
  }

  const fullCsv = buildStructuredScoreCsv(csvRows);
  return { createdScores, csvContent: fullCsv, archiveIds };
}

export function verifyOrReviewExamArchive(
  db: DatabaseState,
  archiveId: string,
  body: Record<string, unknown>,
  user: AuthUser,
): { archive?: ExamArchiveItem; score?: ScoreRecord; error?: string } {
  ensureDomainCollections(db);
  const archive = db.examArchives!.find((a) => a.id === archiveId);
  if (!archive) return { error: 'Không tìm thấy hồ sơ ảnh bài kiểm tra.' };

  const decisionRaw = String(body.decision || 'VERIFIED').toUpperCase();
  const decision: ScoreVerificationStatus =
    decisionRaw === 'REJECTED' ? 'REJECTED' : decisionRaw === 'FLAGGED' ? 'FLAGGED' : 'VERIFIED';

  archive.verificationStatus = decision;
  archive.reviewedBy = user.name;
  archive.reviewedAt = new Date().toISOString();

  const adjustedScoreRaw = body.adjustedScore !== undefined ? Number(body.adjustedScore) : NaN;
  const hasAdjustedScore = Number.isFinite(adjustedScoreRaw) && adjustedScoreRaw >= 0 && adjustedScoreRaw <= 10;
  if (hasAdjustedScore) {
    archive.extractedScore = Math.round(adjustedScoreRaw * 100) / 100;
  }

  let linkedScore: ScoreRecord | undefined;
  if (archive.linkedScoreId) {
    linkedScore = db.scores.find((s) => s.id === archive.linkedScoreId);
    if (linkedScore) {
      if (hasAdjustedScore) linkedScore.score = archive.extractedScore!;
      linkedScore.verificationStatus = decision;
      linkedScore.verified = decision === 'VERIFIED';
      linkedScore.verifiedBy = user.name;
      linkedScore.verifiedAt = archive.reviewedAt;
      if (decision === 'REJECTED') {
        linkedScore.aiSummary = `[ĐÃ TỪ CHỐI BỞI ${user.name}] ${String(body.reviewNote || '').trim() || linkedScore.aiSummary || ''}`.trim();
      }
    }
  }

  if (body.promoteToLibrary === true && archive.imageUrl && !archive.promotedToLibrary) {
    archive.promotedToLibrary = true;
    db.teacherResources!.unshift({
      id: `tres-arch-${Date.now().toString(36)}`,
      title: `Đề/Bài kiểm tra ${formatExamTypeLabel(archive.examType)} ${archive.subject} (${archive.centerClass})`,
      category: 'EXAM_PAPER',
      subject: archive.subject,
      centerClass: archive.centerClass,
      description: `Lưu từ kho bài chụp của ${archive.studentName} (${archive.folderPath}).`,
      sourceType: 'UPLOAD',
      fileUrl: archive.imageUrl,
      contributorTeacherId: user.linkedTeacherId,
      contributorName: user.name,
      contributorEmail: user.email,
      status: 'PUBLISHED',
      createdAt: new Date().toISOString(),
    });
  }

  appendScoreAuditLog(db, {
    actorName: user.name,
    actorRole: user.role,
    actorEmail: user.email,
    studentId: archive.studentId,
    studentName: archive.studentName,
    centerClass: archive.centerClass,
    subject: archive.subject,
    examType: archive.examType,
    score: archive.extractedScore ?? 0,
    inputMethod: archive.inputMethod,
    verificationStatus: decision,
    folderPath: archive.folderPath,
    note: `Đối chiếu bài kiểm tra: ${decision}${hasAdjustedScore ? ` (điều chỉnh thành ${archive.extractedScore}đ)` : ''}${
      body.reviewNote ? ` · ${String(body.reviewNote).slice(0, 120)}` : ''
    }`,
  });

  return { archive, score: linkedScore };
}

// ============================================================
// CLOUDFLARE D1-BACKED GMAIL RBAC DIRECTORY (ZERO FIRESTORE)
// ============================================================

const VALID_ASSIGNABLE_ROLES: readonly UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'MANAGER',
  'TEACHER',
  'PARENT',
  'STUDENT',
];

export function findD1RegisteredUser(
  db: DatabaseState,
  uid: string,
  email: string,
): UserProfileDoc | undefined {
  ensureDomainCollections(db);
  const normEmail = cleanEmail(email);
  return (db.registeredUsers || []).find(
    (u) => (uid && u.uid === uid) || (normEmail && u.email.toLowerCase() === normEmail),
  );
}

export function findD1RoleInvite(
  db: DatabaseState,
  email: string,
): RoleInviteDoc | undefined {
  ensureDomainCollections(db);
  const normEmail = cleanEmail(email);
  if (!normEmail) return undefined;
  return (db.roleInvites || []).find((inv) => inv.email.toLowerCase() === normEmail);
}

export function isD1RegisteredUserBlocked(
  db: DatabaseState,
  uid: string,
  email: string,
  superAdminEmail: string,
): boolean {
  const normEmail = cleanEmail(email);
  if (normEmail && normEmail === superAdminEmail.toLowerCase()) return false;
  const existing = findD1RegisteredUser(db, uid, normEmail);
  return Boolean(existing && existing.active === false);
}

export function upsertD1RegisteredUserOnLogin(
  db: DatabaseState,
  input: {
    uid: string;
    email: string;
    displayName: string;
    photoURL?: string;
    role: UserRole;
    linkedStudentId?: string;
    linkedStudentIds?: string[];
    linkedTeacherId?: string;
  },
): UserProfileDoc {
  ensureDomainCollections(db);
  const normEmail = cleanEmail(input.email);
  const nowIso = new Date().toISOString();
  const list = db.registeredUsers!;
  const idx = list.findIndex(
    (u) => (input.uid && u.uid === input.uid) || (normEmail && u.email.toLowerCase() === normEmail),
  );

  if (idx >= 0) {
    const prev = list[idx];
    const next: UserProfileDoc = {
      ...prev,
      uid: input.uid || prev.uid,
      email: normEmail || prev.email,
      displayName: String(input.displayName || prev.displayName || normEmail.split('@')[0]).slice(0, 120),
      photoURL: input.photoURL ? String(input.photoURL).slice(0, 500) : prev.photoURL,
      role: input.role,
      linkedStudentId: input.linkedStudentId ?? prev.linkedStudentId,
      linkedStudentIds:
        input.linkedStudentIds && input.linkedStudentIds.length > 0
          ? input.linkedStudentIds
          : prev.linkedStudentIds,
      linkedTeacherId: input.linkedTeacherId ?? prev.linkedTeacherId,
      updatedAt: nowIso,
    };
    list[idx] = next;
    return next;
  }

  const created: UserProfileDoc = {
    uid: input.uid || `usr-${Date.now().toString(36)}`,
    email: normEmail,
    displayName: String(input.displayName || normEmail.split('@')[0] || 'Người dùng Nhân Trí').slice(0, 120),
    photoURL: input.photoURL ? String(input.photoURL).slice(0, 500) : undefined,
    role: input.role,
    active: true,
    linkedStudentId: input.linkedStudentId,
    linkedStudentIds: input.linkedStudentIds,
    linkedTeacherId: input.linkedTeacherId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  list.unshift(created);
  return created;
}

export function upsertD1RoleInvite(
  db: DatabaseState,
  payload: Record<string, unknown>,
  actor: AuthUser,
  isSuperAdmin: boolean,
): { invite?: RoleInviteDoc; error?: string } {
  ensureDomainCollections(db);
  const email = cleanEmail(payload.email);
  if (!email) {
    return { error: 'Địa chỉ Gmail không hợp lệ.' };
  }
  const role = String(payload.role || '').toUpperCase() as UserRole;
  if (!VALID_ASSIGNABLE_ROLES.includes(role) || role === 'SUPER_ADMIN') {
    return { error: 'Vai trò phân quyền không hợp lệ.' };
  }
  if (!isSuperAdmin && role === 'ADMIN') {
    return { error: 'Chỉ SuperAdmin mới được cấp quyền Admin Vận hành.' };
  }

  const nowIso = new Date().toISOString();
  const nextInvite: RoleInviteDoc = {
    email,
    role,
    displayName:
      typeof payload.displayName === 'string' && payload.displayName.trim()
        ? payload.displayName.trim().slice(0, 120)
        : undefined,
    linkedStudentId:
      typeof payload.linkedStudentId === 'string' && payload.linkedStudentId.trim()
        ? payload.linkedStudentId.trim().slice(0, 128)
        : undefined,
    linkedTeacherId:
      typeof payload.linkedTeacherId === 'string' && payload.linkedTeacherId.trim()
        ? payload.linkedTeacherId.trim().slice(0, 128)
        : undefined,
    createdBy: actor.email || actor.name,
    createdAt: nowIso,
  };

  const list = db.roleInvites!;
  const idx = list.findIndex((i) => i.email.toLowerCase() === email);
  if (idx >= 0) {
    list[idx] = nextInvite;
  } else {
    list.unshift(nextInvite);
  }

  // Also sync role immediately if this Gmail already logged in previously
  const existingUser = (db.registeredUsers || []).find((u) => u.email.toLowerCase() === email);
  if (existingUser && existingUser.role !== 'SUPER_ADMIN') {
    if (isSuperAdmin || existingUser.role !== 'ADMIN') {
      existingUser.role = role;
      if (nextInvite.linkedStudentId) existingUser.linkedStudentId = nextInvite.linkedStudentId;
      if (nextInvite.linkedTeacherId) existingUser.linkedTeacherId = nextInvite.linkedTeacherId;
      existingUser.updatedAt = nowIso;
    }
  }

  return { invite: nextInvite };
}

export function deleteD1RoleInvite(
  db: DatabaseState,
  rawEmail: string,
  isSuperAdmin: boolean,
): { deleted?: boolean; email?: string; error?: string } {
  ensureDomainCollections(db);
  const email = cleanEmail(rawEmail);
  if (!email) return { error: 'Email không hợp lệ.' };
  const existing = (db.roleInvites || []).find((i) => i.email.toLowerCase() === email);
  if (!existing) return { error: 'Không tìm thấy lời mời phân quyền cho Gmail này.' };
  if (!isSuperAdmin && existing.role === 'ADMIN') {
    return { error: 'Chỉ SuperAdmin mới được thu hồi quyền Admin Vận hành.' };
  }
  db.roleInvites = (db.roleInvites || []).filter((i) => i.email.toLowerCase() !== email);
  return { deleted: true, email };
}

export function updateD1RegisteredUser(
  db: DatabaseState,
  uid: string,
  patch: Record<string, unknown>,
  isSuperAdmin: boolean,
  superAdminEmail: string,
): { user?: UserProfileDoc; error?: string; status?: number } {
  ensureDomainCollections(db);
  const target = (db.registeredUsers || []).find((u) => u.uid === uid);
  if (!target) {
    return { error: 'Không tìm thấy tài khoản Gmail này trong hệ thống.', status: 404 };
  }
  if (target.email.toLowerCase() === superAdminEmail.toLowerCase()) {
    return { error: 'Không thể chỉnh sửa hoặc khóa tài khoản SuperAdmin gốc.', status: 403 };
  }
  if (!isSuperAdmin && (target.role === 'SUPER_ADMIN' || target.role === 'ADMIN')) {
    return { error: 'Chỉ SuperAdmin mới có quyền điều chỉnh tài khoản cấp Quản trị.', status: 403 };
  }

  if (patch.role !== undefined) {
    const nextRole = String(patch.role || '').toUpperCase() as UserRole;
    if (!VALID_ASSIGNABLE_ROLES.includes(nextRole)) {
      return { error: 'Vai trò không hợp lệ.', status: 400 };
    }
    if (!isSuperAdmin && (nextRole === 'SUPER_ADMIN' || nextRole === 'ADMIN')) {
      return { error: 'Chỉ SuperAdmin mới được nâng cấp lên vai trò Admin/SuperAdmin.', status: 403 };
    }
    target.role = nextRole;
  }

  if (typeof patch.active === 'boolean') {
    target.active = patch.active;
  }
  if (typeof patch.linkedStudentId === 'string') {
    target.linkedStudentId = patch.linkedStudentId.trim().slice(0, 128) || undefined;
  }
  if (typeof patch.linkedTeacherId === 'string') {
    target.linkedTeacherId = patch.linkedTeacherId.trim().slice(0, 128) || undefined;
  }
  target.updatedAt = new Date().toISOString();
  return { user: target };
}



