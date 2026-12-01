import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  ADMIN_EMAIL_SECONDARY,
  auth,
  db,
  handleFirestoreError,
  isBootstrappedAdminEmail,
  OFFICIAL_DOMAIN,
  OperationType,
  SUPER_ADMIN_EMAIL,
} from './firebase';
import { apiRequest, type BootstrapPayload, type WorkspacePayload } from './api';
import { DEFAULT_AUTH_POLICY } from './identityPolicy';
import { DEFAULT_LEVEL_VISIBILITY, sanitizeLevelVisibility } from './gradeLevelConfig';
import type {
  AttendanceRecord,
  AuthPolicy,
  AuthUser,
  CampusInfo,
  CoursePackage,
  ExamArchiveItem,
  ExpenseRecord,
  NationalExam,
  RoleInviteDoc,
  Room,
  SchoolInfo,
  ScoreRecord,
  ScoreSubmissionAuditLog,
  SiteConfig,
  Student,
  Teacher,
  TimetableSlot,
  TuitionRecord,
  UserProfileDoc,
  UserRole,
} from '../types';

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  domain: OFFICIAL_DOMAIN,
  centerName: 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ',
  shortName: 'Nhân Trí',
  slogan: 'Trao tri thức – Gửi yêu thương',
  philosophy: 'Soạn bài, trả bài, làm bài tập theo thời khóa biểu trong lớp · Tận tâm, tận lực, tận tình',
  seoTitle: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí — daythemnhantri.com',
  seoDescription:
    'Hệ quản trị học vụ CMS, khóa học Cấp 1-2-3, thời khóa biểu động, học bạ online AI, thư viện đề GDPT 2018 và thanh toán học phí trực tuyến tại Long Xuyên.',
  hotlineZalo: '0947 376 444 (Cô Tâm)',
  zaloUrl: 'https://zalo.me/0947376444',
  contactEmail: 'trungtamnhantri.lxag@gmail.com',
  facebookUrl:
    'https://www.facebook.com/people/Trung-t%C3%A2m-d%E1%BA%A1y-th%C3%AAm-Nh%C3%A2n-Tr%C3%AD/61586568261774/',
  campus1: 'Cơ sở 1: 35 Lý Thường Kiệt, TP. Long Xuyên, Tỉnh An Giang',
  campus2: 'Cơ sở 2: Trung Tâm Nhân Trí 2 — TP. Long Xuyên, Tỉnh An Giang',
  announcementBanner:
    '🎉 Chiêu sinh thường xuyên năm học 2026–2027 (Tiểu học Lớp 1–5 · THCS Trọn gói Lớp 6–9 · Luyện thi vào Lớp 10 & THPT Toán - Văn - Anh - Lý - Hóa - Sinh) · Phụ đạo bù bài MIỄN PHÍ · Liên hệ Cô Tâm: 0947 376 444.',
  showAnnouncement: true,
  defaultFrontendMode: 'NEW_CUSTOMER',
  heroTitleTeacherStudent: 'Cổng Học Tập & Giảng Dạy Nhân Trí',
  heroSubtitleTeacherStudent:
    'Tra cứu thời khóa biểu Sáng · Chiều · Tối theo thời gian thực, luyện ngân hàng đề chuẩn GDPT 2018 và tải ảnh bài kiểm tra để AI phân tích điểm số ngay lập tức.',
  heroTitleParent: 'Cổng Theo Dõi Học Tập Phụ Huynh',
  heroSubtitleParent:
    'Tra cứu Học bạ Online của con, xem chuyên cần & lịch học bù Thể dục, đồng bộ Google Calendar, xuất báo cáo Zalo và thanh toán học phí qua mã VietQR/MoMo.',
  heroTitleCustomer: 'Trung Tâm Dạy Thêm Nhân Trí — Trao tri thức, Gửi yêu thương',
  heroSubtitleCustomer:
    'Hệ thống giáo dục chuẩn mực từ Lớp 1 đến Lớp 12 tại 35 Lý Thường Kiệt, TP. Long Xuyên: Dạy kèm Cấp 1 (phụ đạo bù bài miễn phí), Trọn gói Cấp 2 luyện thi Lớp 10 và Chuyên sâu 6 môn THPT & ĐGNL.',
  heroImageUrl: '/assets/aistudio/IMG_9559_62d21d91.webp',
  heroCaption: 'Thầy cô và học sinh Trung Tâm Dạy Thêm Học Thêm Nhân Trí tại TP. Long Xuyên, An Giang.',
  annualDiscountPercent: 10,
  bankName: 'Vietcombank CN An Giang',
  bankAccount: '0151000889999',
  bankOwner: 'TRUNG TAM DAY THEM NHAN TRI',
  momoPhone: '0947 376 444',
  enableAiAdvisor: true,
  enableOnlineExams: true,
  enableOnlinePayment: true,
  authPolicy: { ...DEFAULT_AUTH_POLICY },
  levelVisibility: { ...DEFAULT_LEVEL_VISIBILITY },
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
  'campus2',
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
    minGradeForPersonalGmail: Math.min(12, Math.max(6, Math.round(Number(src.minGradeForPersonalGmail) || 8))),
    requireAuthForClassroom: Boolean(src.requireAuthForClassroom),
    allowDemoPreview: Boolean(src.allowDemoPreview),
  };
}

function sanitizeSiteConfig(cfg: SiteConfig): SiteConfig {
  return {
    domain: clampStr(cfg.domain, 120, OFFICIAL_DOMAIN) || OFFICIAL_DOMAIN,
    centerName: clampStr(cfg.centerName, 160, DEFAULT_SITE_CONFIG.centerName) || DEFAULT_SITE_CONFIG.centerName,
    shortName: clampStr(cfg.shortName, 60, DEFAULT_SITE_CONFIG.shortName) || DEFAULT_SITE_CONFIG.shortName,
    slogan: clampStr(cfg.slogan, 200, DEFAULT_SITE_CONFIG.slogan) || DEFAULT_SITE_CONFIG.slogan,
    philosophy: clampStr(cfg.philosophy, 300, DEFAULT_SITE_CONFIG.philosophy),
    seoTitle: clampStr(cfg.seoTitle, 160, DEFAULT_SITE_CONFIG.seoTitle),
    seoDescription: clampStr(cfg.seoDescription, 320, DEFAULT_SITE_CONFIG.seoDescription),
    hotlineZalo: clampStr(cfg.hotlineZalo, 40, DEFAULT_SITE_CONFIG.hotlineZalo) || DEFAULT_SITE_CONFIG.hotlineZalo,
    zaloUrl: clampStr(cfg.zaloUrl, 200, DEFAULT_SITE_CONFIG.zaloUrl),
    contactEmail: clampStr(cfg.contactEmail, 120, DEFAULT_SITE_CONFIG.contactEmail),
    facebookUrl: clampStr(cfg.facebookUrl, 240, DEFAULT_SITE_CONFIG.facebookUrl || ''),
    campus1: clampStr(cfg.campus1, 200, DEFAULT_SITE_CONFIG.campus1),
    campus2: clampStr(cfg.campus2, 200, DEFAULT_SITE_CONFIG.campus2),
    announcementBanner: clampStr(cfg.announcementBanner, 260, ''),
    showAnnouncement: Boolean(cfg.showAnnouncement),
    defaultFrontendMode: ['TEACHER_STUDENT', 'PARENT', 'NEW_CUSTOMER'].includes(cfg.defaultFrontendMode)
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
    heroSubtitleParent: clampStr(cfg.heroSubtitleParent, 400, DEFAULT_SITE_CONFIG.heroSubtitleParent),
    heroTitleCustomer:
      clampStr(cfg.heroTitleCustomer, 180, DEFAULT_SITE_CONFIG.heroTitleCustomer) ||
      DEFAULT_SITE_CONFIG.heroTitleCustomer,
    heroSubtitleCustomer: clampStr(cfg.heroSubtitleCustomer, 400, DEFAULT_SITE_CONFIG.heroSubtitleCustomer),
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
    updatedBy: clampStr(cfg.updatedBy, 128, 'system'),
    updatedAt: clampStr(cfg.updatedAt, 60, new Date().toISOString()),
  };
}

async function withShortTimeout<T>(promise: Promise<T>, ms = 2500): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('firestore-timeout')), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export async function ensureUserProfileFromGmail(fbUser: FirebaseUser): Promise<AuthUser> {
  const email = (fbUser.email || '').toLowerCase();
  const userRef = doc(db, 'users', fbUser.uid);

  let resolvedRole: UserRole = 'STUDENT';
  let linkedStudentId: string | undefined;
  let linkedTeacherId: string | undefined;

  if (email === SUPER_ADMIN_EMAIL) {
    resolvedRole = 'SUPER_ADMIN';
    linkedStudentId = undefined;
  } else if (isBootstrappedAdminEmail(email)) {
    resolvedRole = 'ADMIN';
    linkedStudentId = undefined;
  } else if (email) {
    // Check if SuperAdmin pre-assigned a role invite for this Gmail address (bounded timeout)
    try {
      const inviteSnap = await withShortTimeout(getDoc(doc(db, 'role_invites', email)), 2000);
      if (inviteSnap.exists()) {
        const invite = inviteSnap.data() as RoleInviteDoc;
        resolvedRole = invite.role;
        linkedStudentId = invite.linkedStudentId;
        linkedTeacherId = invite.linkedTeacherId;
      }
    } catch {
      // No invite, timeout, or permission denied -> default cleanly to STUDENT
    }
  }

  const fallbackProfile: AuthUser = {
    id: fbUser.uid,
    name: clampStr(fbUser.displayName || email.split('@')[0], 120, 'Người dùng Nhân Trí'),
    email,
    photoURL: fbUser.photoURL || undefined,
    role: resolvedRole,
    linkedStudentId,
    linkedStudentIds: linkedStudentId ? [linkedStudentId] : undefined,
    linkedTeacherId,
    authProvider: 'GOOGLE_FIREBASE',
  };

  try {
    const existingSnap = await withShortTimeout(getDoc(userRef), 2500);
    const nowIso = new Date().toISOString();

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as UserProfileDoc;
      // Enforce bootstrapped privileges if email matches
      const effectiveRole: UserRole =
        email === SUPER_ADMIN_EMAIL
          ? 'SUPER_ADMIN'
          : isBootstrappedAdminEmail(email)
            ? 'ADMIN'
            : existingData.role;

      return {
        id: fbUser.uid,
        name: existingData.displayName || fbUser.displayName || email.split('@')[0],
        email,
        photoURL: fbUser.photoURL || existingData.photoURL,
        role: effectiveRole,
        linkedStudentId: existingData.linkedStudentId || linkedStudentId,
        linkedStudentIds:
          existingData.linkedStudentIds && existingData.linkedStudentIds.length > 0
            ? existingData.linkedStudentIds
            : existingData.linkedStudentId || linkedStudentId
              ? [existingData.linkedStudentId || linkedStudentId!]
              : undefined,
        linkedTeacherId: existingData.linkedTeacherId || linkedTeacherId,
        authProvider: 'GOOGLE_FIREBASE',
      };
    }

    const profilePayload: UserProfileDoc = {
      uid: fbUser.uid,
      email,
      displayName: clampStr(fbUser.displayName || email.split('@')[0], 120, 'Người dùng Nhân Trí'),
      role: resolvedRole,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      ...(fbUser.photoURL ? { photoURL: clampStr(fbUser.photoURL, 500) } : {}),
      ...(linkedStudentId ? { linkedStudentId } : {}),
      ...(linkedTeacherId ? { linkedTeacherId } : {}),
    };

    await withShortTimeout(setDoc(userRef, profilePayload), 2500);

    return {
      id: fbUser.uid,
      name: profilePayload.displayName,
      email,
      photoURL: profilePayload.photoURL,
      role: resolvedRole,
      linkedStudentId,
      linkedTeacherId,
      authProvider: 'GOOGLE_FIREBASE',
    };
  } catch (error) {
    // Non-fatal: never block or crash Firebase Auth login when Firestore is offline/slow/restricted
    console.warn('Firestore user profile sync skipped (non-blocking fallback):', error);
    return fallbackProfile;
  }
}

export function subscribeSiteConfig(onChange: (config: SiteConfig) => void): () => void {
  const ref = doc(db, 'site_config', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<SiteConfig>;
        onChange({
          ...DEFAULT_SITE_CONFIG,
          ...data,
          authPolicy: sanitizeAuthPolicy(data.authPolicy),
        });
      } else {
        onChange(DEFAULT_SITE_CONFIG);
      }
    },
    (error) => {
      console.warn('SiteConfig listener fallback to defaults:', error.message);
      onChange(DEFAULT_SITE_CONFIG);
    },
  );
}

export function subscribeCourses(
  fallbackCourses: CoursePackage[],
  onChange: (courses: CoursePackage[]) => void,
): () => void {
  const colRef = collection(db, 'courses');
  return onSnapshot(
    colRef,
    (snap) => {
      if (snap.empty) {
        onChange(fallbackCourses);
        return;
      }
      const list = snap.docs
        .map((d) => d.data() as CoursePackage)
        .sort((a, b) => a.level.localeCompare(b.level));
      onChange(list);
    },
    (error) => {
      console.warn('Courses listener fallback to defaults:', error.message);
      onChange(fallbackCourses);
    },
  );
}

export function subscribePublicTimetable(
  fallbackSlots: TimetableSlot[],
  onChange: (slots: TimetableSlot[]) => void,
  enabled = false,
): () => void {
  if (!enabled) {
    return () => {};
  }
  const colRef = collection(db, 'public_timetable');
  return onSnapshot(
    colRef,
    (snap) => {
      if (snap.empty) {
        onChange(fallbackSlots);
        return;
      }
      onChange(snap.docs.map((d) => d.data() as TimetableSlot));
    },
    (error) => {
      console.warn('Timetable listener fallback to defaults:', error.message);
      onChange(fallbackSlots);
    },
  );
}

export function subscribePublicExams(
  fallbackExams: NationalExam[],
  onChange: (exams: NationalExam[]) => void,
): () => void {
  const colRef = collection(db, 'exams');
  return onSnapshot(
    colRef,
    (snap) => {
      if (snap.empty) {
        onChange(fallbackExams);
        return;
      }
      onChange(snap.docs.map((d) => d.data() as NationalExam));
    },
    (error) => {
      console.warn('Exams listener fallback to defaults:', error.message);
      onChange(fallbackExams);
    },
  );
}

export function subscribeUsersList(
  enabled: boolean,
  onChange: (users: UserProfileDoc[]) => void,
): () => void {
  if (!enabled) return () => {};
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      onChange(snap.docs.map((d) => d.data() as UserProfileDoc));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    },
  );
}

export function subscribeRoleInvites(
  enabled: boolean,
  onChange: (invites: RoleInviteDoc[]) => void,
): () => void {
  if (!enabled) return () => {};
  return onSnapshot(
    collection(db, 'role_invites'),
    (snap) => {
      onChange(snap.docs.map((d) => d.data() as RoleInviteDoc));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'role_invites');
    },
  );
}

export async function saveSiteConfigPatch(
  currentConfig: SiteConfig,
  patch: Partial<SiteConfig>,
  userEmail: string,
  isSuperAdmin: boolean,
  options?: { syncFirestore?: boolean },
): Promise<SiteConfig> {
  const ref = doc(db, 'site_config', 'main');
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

  let backendSaved = false;
  let backendError: unknown = null;
  try {
    await apiRequest('/api/v1/site-config', {
      method: 'PATCH',
      body: JSON.stringify(nextConfig),
    });
    backendSaved = true;
  } catch (err) {
    backendError = err;
  }

  const shouldSyncFirestore =
    options?.syncFirestore !== false && Boolean(auth.currentUser?.emailVerified);

  if (!shouldSyncFirestore) {
    if (backendSaved) return nextConfig;
    throw backendError instanceof Error ? backendError : new Error('Không thể lưu cấu hình vào cơ sở dữ liệu.');
  }

  try {
    const firestoreWrite = async () => {
      if (isSuperAdmin) {
        await setDoc(ref, nextConfig, { merge: true });
      } else {
        try {
          const updatePayload: Record<string, unknown> = {
            updatedBy: nextConfig.updatedBy,
            updatedAt: nextConfig.updatedAt,
          };
          for (const k of Object.keys(filteredPatch) as (keyof SiteConfig)[]) {
            updatePayload[k] = nextConfig[k];
          }
          await updateDoc(ref, updatePayload);
        } catch {
          await setDoc(ref, nextConfig, { merge: true });
        }
      }
    };

    await Promise.race([
      firestoreWrite(),
      new Promise<void>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore sync timeout')), 6500),
      ),
    ]);
    return nextConfig;
  } catch (error) {
    if (backendSaved) {
      console.warn('Site config saved to backend; Firestore sync deferred:', error);
      return nextConfig;
    }
    handleFirestoreError(error, OperationType.WRITE, 'site_config/main');
  }
}

export async function saveCourseToFirestore(
  course: CoursePackage,
  options?: { syncFirestore?: boolean },
): Promise<void> {
  const safeCourse: CoursePackage = {
    id: clampStr(course.id, 128),
    level: course.level,
    title: clampStr(course.title, 180),
    titleEn: clampStr(course.titleEn || course.title, 180),
    grades: clampStr(course.grades, 80),
    billingModel: course.billingModel,
    monthlyPrice: Math.max(0, Math.min(50000000, Number(course.monthlyPrice) || 0)),
    annualDiscountPercent: Math.max(0, Math.min(50, Number(course.annualDiscountPercent) || 0)),
    ...(typeof course.boardingAddonPrice === 'number'
      ? { boardingAddonPrice: Math.max(0, course.boardingAddonPrice) }
      : {}),
    ...(typeof course.shuttleAddonPrice === 'number'
      ? { shuttleAddonPrice: Math.max(0, course.shuttleAddonPrice) }
      : {}),
    subjects: (course.subjects || []).slice(0, 15).map((s) => clampStr(s, 200)),
    highlights: (course.highlights || []).slice(0, 10).map((s) => clampStr(s, 200)),
    highlightsEn: (course.highlightsEn || []).slice(0, 10).map((s) => clampStr(s, 200)),
    imageUrl: clampStr(course.imageUrl, 300),
  };

  let backendSaved = false;
  let backendError: unknown = null;
  try {
    await apiRequest(`/api/v1/courses/${encodeURIComponent(safeCourse.id)}`, {
      method: 'PATCH',
      body: JSON.stringify(safeCourse),
    });
    backendSaved = true;
  } catch (err) {
    backendError = err;
  }

  const shouldSyncFirestore =
    options?.syncFirestore !== false && Boolean(auth.currentUser?.emailVerified);

  if (!shouldSyncFirestore) {
    if (backendSaved) return;
    throw backendError instanceof Error ? backendError : new Error('Không thể lưu khóa học vào cơ sở dữ liệu.');
  }

  try {
    await Promise.race([
      setDoc(doc(db, 'courses', safeCourse.id), safeCourse, { merge: true }),
      new Promise<void>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore course sync timeout')), 6500),
      ),
    ]);
  } catch (error) {
    if (backendSaved) {
      console.warn('Course saved to backend; Firestore sync deferred:', error);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, `courses/${safeCourse.id}`);
  }
}

export async function upsertRoleInvite(invite: RoleInviteDoc): Promise<void> {
  const email = invite.email.trim().toLowerCase();
  const payload: RoleInviteDoc = {
    email,
    role: invite.role,
    createdBy: clampStr(invite.createdBy, 128),
    createdAt: new Date().toISOString(),
    ...(invite.displayName ? { displayName: clampStr(invite.displayName, 120) } : {}),
    ...(invite.linkedStudentId ? { linkedStudentId: clampStr(invite.linkedStudentId, 128) } : {}),
    ...(invite.linkedTeacherId ? { linkedTeacherId: clampStr(invite.linkedTeacherId, 128) } : {}),
  };

  try {
    await setDoc(doc(db, 'role_invites', email), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `role_invites/${email}`);
  }
}

export async function deleteRoleInvite(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  try {
    await deleteDoc(doc(db, 'role_invites', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `role_invites/${normalized}`);
  }
}

export async function updateUserProfileRole(
  uid: string,
  role: UserRole,
  linkedStudentId?: string,
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      role,
      updatedAt: new Date().toISOString(),
    };
    if (linkedStudentId !== undefined) {
      payload.linkedStudentId = clampStr(linkedStudentId, 128);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserActiveStatus(uid: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      active: Boolean(active),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function isValidFirestoreDocId(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

async function batchUpsertCollection(
  colName: string,
  items: Array<{ id: string; data: Record<string, unknown> }>,
): Promise<number> {
  const validItems = items.filter((item) => isValidFirestoreDocId(item.id));
  if (validItems.length === 0) return 0;
  const CHUNK_SIZE = 350;
  for (let i = 0; i < validItems.length; i += CHUNK_SIZE) {
    const chunk = validItems.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(db, colName, item.id), stripUndefinedDeep(item.data), { merge: true });
    }
    await batch.commit();
  }
  return validItems.length;
}

export interface CloudSyncSummary {
  coursesSynced: number;
  schoolsSynced: number;
  campusesSynced: number;
  roomsSynced: number;
  teachersSynced: number;
  studentsSynced: number;
  timetableSynced: number;
  scoresSynced: number;
  attendanceSynced: number;
  tuitionSynced: number;
  expensesSynced: number;
  examsSynced: number;
  examArchivesSynced: number;
  scoreAuditLogsSynced: number;
  syncedAt: string;
}

export interface CloudLiveMeta {
  productionMode: boolean;
  stateVersion: number;
  syncedAt: string;
  syncedBy: string;
  counts: {
    courses: number;
    schools: number;
    campuses: number;
    rooms: number;
    teachers: number;
    students: number;
    timetable: number;
    scores: number;
    attendance: number;
    tuition: number;
    expenses: number;
    exams: number;
  };
}

export async function readCloudLiveMeta(): Promise<CloudLiveMeta | null> {
  if (!auth.currentUser?.emailVerified) return null;
  try {
    const snap = await withShortTimeout(getDoc(doc(db, 'system_meta', 'live_status')), 4000);
    if (!snap.exists()) return null;
    return snap.data() as CloudLiveMeta;
  } catch {
    return null;
  }
}

export async function syncLiveWorkspaceToFirestore(
  workspace: WorkspacePayload | null,
  bootstrap: BootstrapPayload,
  currentConfig: SiteConfig,
  userEmail: string,
): Promise<CloudSyncSummary> {
  const nowIso = new Date().toISOString();

  // 1. Live SiteConfig
  const safeCfg = sanitizeSiteConfig({
    ...currentConfig,
    updatedBy: userEmail,
    updatedAt: nowIso,
  });
  try {
    await setDoc(doc(db, 'site_config', 'main'), stripUndefinedDeep(safeCfg as unknown as Record<string, unknown>), { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'site_config/main');
  }

  // 2. Courses
  const courses = bootstrap.courses || [];
  for (const course of courses) {
    await saveCourseToFirestore(course, { syncFirestore: true });
  }

  // 3. Schools & Campuses
  const schools = workspace?.schools || bootstrap.schools || [];
  const schoolsSynced = await batchUpsertCollection(
    'schools',
    schools.map((sc) => ({
      id: sc.id,
      data: {
        id: sc.id,
        name: clampStr(sc.name, 140),
        level: sc.level,
        district: sc.district ? clampStr(sc.district, 80) : undefined,
        address: sc.address ? clampStr(sc.address, 220) : undefined,
        active: sc.active !== false,
        createdAt: sc.createdAt ? clampStr(sc.createdAt, 40) : undefined,
      },
    })),
  );

  const campuses = workspace?.campuses || bootstrap.campuses || [];
  const campusesSynced = await batchUpsertCollection(
    'campuses',
    campuses.map((cp) => ({
      id: cp.code,
      data: {
        code: clampStr(cp.code, 24),
        shortLabel: clampStr(cp.shortLabel || cp.code, 40),
        name: clampStr(cp.name, 120),
        address: cp.address ? clampStr(cp.address, 220) : undefined,
        active: cp.active !== false,
      },
    })),
  );

  // 4. Rooms
  const rooms = workspace?.rooms || [];
  const roomsSynced = await batchUpsertCollection(
    'rooms',
    rooms.map((rm) => ({
      id: rm.id,
      data: {
        id: rm.id,
        code: clampStr(rm.code, 30),
        name: clampStr(rm.name, 80),
        campus: clampStr(rm.campus, 120),
        capacity: Math.max(1, Math.min(200, Number(rm.capacity) || 20)),
        active: rm.active !== false,
        note: rm.note ? clampStr(rm.note, 240) : undefined,
      },
    })),
  );

  // 5. Public Teachers
  const teachers = workspace?.teachers || bootstrap.teachers || [];
  const teachersSynced = await batchUpsertCollection(
    'public_teachers',
    teachers.map((teacher) => ({
      id: teacher.id,
      data: {
        id: teacher.id,
        name: clampStr(teacher.name, 120),
        shortName: clampStr(teacher.shortName, 60),
        teacherGroup: teacher.teacherGroup,
        subjects: (teacher.subjects || []).slice(0, 12).map((s) => clampStr(s, 200)),
        teachableGrades: Array.isArray(teacher.teachableGrades)
          ? teacher.teachableGrades.slice(0, 12)
          : undefined,
        campuses: Array.isArray(teacher.campuses) ? teacher.campuses.slice(0, 6) : undefined,
        multiSubjectSupport:
          typeof teacher.multiSubjectSupport === 'boolean' ? teacher.multiSubjectSupport : undefined,
        degree: clampStr(teacher.degree, 140),
        experienceYears: Number(teacher.experienceYears) || 1,
        roomDefault: clampStr(teacher.roomDefault, 60),
        status: teacher.status,
      },
    })),
  );

  // 6. Timetable
  const slots = workspace?.timetable || bootstrap.timetable || [];
  const timetableSynced = await batchUpsertCollection(
    'public_timetable',
    slots.map((slot) => ({
      id: slot.id,
      data: {
        id: slot.id,
        weekLabel: clampStr(slot.weekLabel, 80),
        period: slot.period,
        shift: slot.shift,
        timeRange: clampStr(slot.timeRange, 40),
        day: slot.day,
        centerClass: clampStr(slot.centerClass, 60),
        groupLabel: slot.groupLabel ? clampStr(slot.groupLabel, 60) : undefined,
        studentIds:
          Array.isArray(slot.studentIds) && slot.studentIds.length > 0
            ? slot.studentIds.slice(0, 40)
            : undefined,
        campus: slot.campus ? clampStr(slot.campus, 24) : undefined,
        subject: clampStr(slot.subject, 100),
        teacherId: clampStr(slot.teacherId, 128),
        teacherName: clampStr(slot.teacherName, 80),
        room: clampStr(slot.room, 60),
        slotType: slot.slotType,
        status: slot.status,
        note: slot.note ? clampStr(slot.note, 300) : undefined,
      },
    })),
  );

  // 7. Operational Protected Collections (Admin/SuperAdmin only)
  const students = workspace?.students || [];
  const studentsSynced = await batchUpsertCollection(
    'students',
    students.map((st) => ({
      id: st.id,
      data: {
        id: st.id,
        code: clampStr(st.code, 40),
        fullName: clampStr(st.fullName, 120),
        grade: Math.max(1, Math.min(12, Number(st.grade) || 6)),
        level: st.level,
        centerClass: clampStr(st.centerClass, 60),
        schoolClass: clampStr(st.schoolClass || '', 40),
        school: clampStr(st.school || 'Chưa cập nhật', 140),
        homeroomTeacher: clampStr(st.homeroomTeacher || '', 80),
        room: clampStr(st.room || '', 60),
        parentName: clampStr(st.parentName || 'Phụ huynh', 120),
        parentPhone: clampStr(st.parentPhone || '', 40),
        parentZalo: clampStr(st.parentZalo || st.parentPhone || '', 40),
        parentEmails: Array.isArray(st.parentEmails) ? st.parentEmails.slice(0, 5) : undefined,
        studentEmail: st.studentEmail ? clampStr(st.studentEmail, 160) : undefined,
        packageType: st.packageType,
        hasBoarding: Boolean(st.hasBoarding),
        hasShuttle: Boolean(st.hasShuttle),
        annualPrepaid: Boolean(st.annualPrepaid),
        enrolledSubjects: Array.isArray(st.enrolledSubjects) ? st.enrolledSubjects.slice(0, 15) : [],
        status: st.status,
        accessStatus: st.accessStatus || 'ACTIVE',
      },
    })),
  );

  const scores = workspace?.scores || [];
  const scoresSynced = await batchUpsertCollection(
    'scores',
    scores.map((sc) => ({
      id: sc.id,
      data: {
        id: sc.id,
        studentId: clampStr(sc.studentId, 128),
        studentName: clampStr(sc.studentName, 120),
        centerClass: clampStr(sc.centerClass, 60),
        subject: clampStr(sc.subject, 80),
        examType: sc.examType,
        score: Number(sc.score) || 0,
        maxScore: Number(sc.maxScore) || 10,
        date: clampStr(sc.date, 30),
        school: sc.school ? clampStr(sc.school, 140) : undefined,
        source: sc.source,
        verified: Boolean(sc.verified),
        aiSummary: sc.aiSummary ? clampStr(sc.aiSummary, 600) : undefined,
        imageUrl: sc.imageUrl ? clampStr(sc.imageUrl, 300) : undefined,
        inputMethod: sc.inputMethod,
        verificationStatus: sc.verificationStatus,
      },
    })),
  );

  const attendance = workspace?.attendance || [];
  const attendanceSynced = await batchUpsertCollection(
    'attendance',
    attendance.map((att) => ({
      id: att.id,
      data: {
        id: att.id,
        date: clampStr(att.date, 30),
        studentId: clampStr(att.studentId, 128),
        studentName: clampStr(att.studentName, 120),
        centerClass: clampStr(att.centerClass, 60),
        shiftLabel: clampStr(att.shiftLabel, 100),
        status: att.status,
        note: att.note ? clampStr(att.note, 300) : undefined,
        parentNotified: Boolean(att.parentNotified),
      },
    })),
  );

  const tuition = workspace?.tuition || [];
  const tuitionSynced = await batchUpsertCollection(
    'tuition',
    tuition.map((tu) => ({
      id: tu.id,
      data: {
        id: tu.id,
        studentId: clampStr(tu.studentId, 128),
        studentName: clampStr(tu.studentName, 120),
        centerClass: clampStr(tu.centerClass, 60),
        parentPhone: tu.parentPhone ? clampStr(tu.parentPhone, 40) : undefined,
        monthLabel: clampStr(tu.monthLabel, 120),
        totalAmount: Math.max(0, Number(tu.totalAmount) || 0),
        paidAmount: Math.max(0, Number(tu.paidAmount) || 0),
        dueDate: clampStr(tu.dueDate, 30),
        status: tu.status,
        paymentMethod: tu.paymentMethod,
        paidAt: tu.paidAt ? clampStr(tu.paidAt, 30) : undefined,
        remindersSent: Math.max(0, Number(tu.remindersSent) || 0),
      },
    })),
  );

  const expenses = workspace?.expenses || [];
  const expensesSynced = await batchUpsertCollection(
    'expenses',
    expenses.map((ex) => ({
      id: ex.id,
      data: {
        id: ex.id,
        date: clampStr(ex.date, 30),
        category: ex.category,
        description: clampStr(ex.description, 260),
        amount: Math.max(0, Number(ex.amount) || 0),
      },
    })),
  );

  const exams = workspace?.exams || bootstrap.exams || [];
  const examsSynced = await batchUpsertCollection(
    'exams',
    exams.map((exam) => ({
      id: exam.id,
      data: {
        id: exam.id,
        title: clampStr(exam.title, 200),
        level: exam.level,
        grade: exam.grade,
        subject: clampStr(exam.subject, 80),
        durationMinutes: exam.durationMinutes,
        curriculumStandard: clampStr(exam.curriculumStandard, 160),
        difficulty: exam.difficulty,
        attemptsCount: exam.attemptsCount,
        questions: (exam.questions || []).slice(0, 50),
      },
    })),
  );

  const examArchives = workspace?.examArchives || [];
  const examArchivesSynced = await batchUpsertCollection(
    'exam_archives',
    examArchives.map((ar) => ({
      id: ar.id,
      data: {
        id: ar.id,
        studentId: clampStr(ar.studentId, 128),
        studentCode: clampStr(ar.studentCode, 40),
        studentName: clampStr(ar.studentName, 120),
        centerClass: clampStr(ar.centerClass, 60),
        subject: clampStr(ar.subject, 80),
        examType: ar.examType,
        folderPath: clampStr(ar.folderPath, 240),
        imageUrl: ar.imageUrl ? clampStr(ar.imageUrl, 300) : undefined,
        imageHash: ar.imageHash ? clampStr(ar.imageHash, 128) : undefined,
        csvContent: ar.csvContent ? clampStr(ar.csvContent, 1200) : undefined,
        extractedScore: typeof ar.extractedScore === 'number' ? ar.extractedScore : undefined,
        maxScore: typeof ar.maxScore === 'number' ? ar.maxScore : undefined,
        status: ar.status,
        verificationStatus: ar.verificationStatus,
        anomalyFlags: Array.isArray(ar.anomalyFlags) ? ar.anomalyFlags.slice(0, 10) : [],
        linkedScoreId: ar.linkedScoreId ? clampStr(ar.linkedScoreId, 128) : undefined,
        inputMethod: ar.inputMethod,
        submittedByName: clampStr(ar.submittedByName, 120),
        submittedByRole: ar.submittedByRole,
        submittedByEmail: ar.submittedByEmail ? clampStr(ar.submittedByEmail, 160) : undefined,
        createdAt: clampStr(ar.createdAt, 40),
      },
    })),
  );

  const scoreAuditLogs = workspace?.scoreAuditLogs || [];
  const scoreAuditLogsSynced = await batchUpsertCollection(
    'score_audit_logs',
    scoreAuditLogs.slice(0, 200).map((lg) => ({
      id: lg.id,
      data: {
        id: lg.id,
        timestamp: clampStr(lg.timestamp, 40),
        studentId: clampStr(lg.studentId, 128),
        studentName: clampStr(lg.studentName, 120),
        centerClass: clampStr(lg.centerClass, 60),
        subject: clampStr(lg.subject, 80),
        examType: lg.examType,
        score: Number(lg.score) || 0,
        inputMethod: lg.inputMethod,
        verificationStatus: lg.verificationStatus,
        actorName: clampStr(lg.actorName, 120),
        actorRole: lg.actorRole,
        actorEmail: lg.actorEmail ? clampStr(lg.actorEmail, 160) : undefined,
        folderPath: lg.folderPath ? clampStr(lg.folderPath, 240) : undefined,
        csvSnippet: lg.csvSnippet ? clampStr(lg.csvSnippet, 600) : undefined,
        anomalyFlags: Array.isArray(lg.anomalyFlags) ? lg.anomalyFlags.slice(0, 10) : undefined,
        note: lg.note ? clampStr(lg.note, 300) : undefined,
      },
    })),
  );

  // 8. System live status metadata
  const liveMeta: CloudLiveMeta = {
    productionMode: true,
    stateVersion: workspace?.stateVersion || 1,
    syncedAt: nowIso,
    syncedBy: clampStr(userEmail, 160),
    counts: {
      courses: courses.length,
      schools: schoolsSynced,
      campuses: campusesSynced,
      rooms: roomsSynced,
      teachers: teachersSynced,
      students: studentsSynced,
      timetable: timetableSynced,
      scores: scoresSynced,
      attendance: attendanceSynced,
      tuition: tuitionSynced,
      expenses: expensesSynced,
      exams: examsSynced,
    },
  };
  try {
    await setDoc(doc(db, 'system_meta', 'live_status'), liveMeta, { merge: true });
  } catch (error) {
    console.warn('Could not update system_meta/live_status:', error);
  }

  // 9. Ensure bootstrapped Admin invites exist if SuperAdmin triggered sync
  if (userEmail.toLowerCase() === SUPER_ADMIN_EMAIL) {
    try {
      await upsertRoleInvite({
        email: ADMIN_EMAIL,
        role: 'ADMIN',
        displayName: 'Admin Quản trị Vận hành (Lê Thị Tú Mẫn)',
        createdBy: userEmail,
      });
      await upsertRoleInvite({
        email: ADMIN_EMAIL_SECONDARY,
        role: 'ADMIN',
        displayName: 'Admin Quản trị Vận hành (Trung Tâm Nhân Trí 2026)',
        createdBy: userEmail,
      });
    } catch {
      // Ignore if not SuperAdmin
    }
  }

  return {
    coursesSynced: courses.length,
    schoolsSynced,
    campusesSynced,
    roomsSynced,
    teachersSynced,
    studentsSynced,
    timetableSynced,
    scoresSynced,
    attendanceSynced,
    tuitionSynced,
    expensesSynced,
    examsSynced,
    examArchivesSynced,
    scoreAuditLogsSynced,
    syncedAt: nowIso,
  };
}

export async function readLiveDatabaseFromFirestore(): Promise<{
  siteConfigOverrides?: Partial<SiteConfig>;
  courses: CoursePackage[];
  schools: SchoolInfo[];
  campuses: CampusInfo[];
  rooms: Room[];
  teachers: Teacher[];
  students: Student[];
  timetable: TimetableSlot[];
  scores: ScoreRecord[];
  attendance: AttendanceRecord[];
  tuition: TuitionRecord[];
  expenses: ExpenseRecord[];
  exams: NationalExam[];
  examArchives: ExamArchiveItem[];
  scoreAuditLogs: ScoreSubmissionAuditLog[];
}> {
  const safeGetCol = async <T,>(name: string): Promise<T[]> => {
    try {
      const snap = await withShortTimeout(getDocs(collection(db, name)), 6000);
      return snap.docs.map((d) => d.data() as T);
    } catch {
      return [];
    }
  };

  let siteConfigOverrides: Partial<SiteConfig> | undefined;
  try {
    const cfgSnap = await withShortTimeout(getDoc(doc(db, 'site_config', 'main')), 4000);
    if (cfgSnap.exists()) {
      siteConfigOverrides = cfgSnap.data() as Partial<SiteConfig>;
    }
  } catch {
    // ignore
  }

  const [
    courses,
    schools,
    campuses,
    rooms,
    teachers,
    students,
    timetable,
    scores,
    attendance,
    tuition,
    expenses,
    exams,
    examArchives,
    scoreAuditLogs,
  ] = await Promise.all([
    safeGetCol<CoursePackage>('courses'),
    safeGetCol<SchoolInfo>('schools'),
    safeGetCol<CampusInfo>('campuses'),
    safeGetCol<Room>('rooms'),
    safeGetCol<Teacher>('public_teachers'),
    safeGetCol<Student>('students'),
    safeGetCol<TimetableSlot>('public_timetable'),
    safeGetCol<ScoreRecord>('scores'),
    safeGetCol<AttendanceRecord>('attendance'),
    safeGetCol<TuitionRecord>('tuition'),
    safeGetCol<ExpenseRecord>('expenses'),
    safeGetCol<NationalExam>('exams'),
    safeGetCol<ExamArchiveItem>('exam_archives'),
    safeGetCol<ScoreSubmissionAuditLog>('score_audit_logs'),
  ]);

  return {
    siteConfigOverrides,
    courses,
    schools,
    campuses,
    rooms,
    teachers,
    students,
    timetable,
    scores,
    attendance,
    tuition,
    expenses,
    exams,
    examArchives,
    scoreAuditLogs,
  };
}

export async function syncInitialSeedToFirestore(
  bootstrap: BootstrapPayload,
  currentConfig: SiteConfig,
  userEmail: string,
  workspace: WorkspacePayload | null = null,
): Promise<CloudSyncSummary> {
  return syncLiveWorkspaceToFirestore(workspace, bootstrap, currentConfig, userEmail);
}
