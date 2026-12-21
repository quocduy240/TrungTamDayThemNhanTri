import type {
  AccessAuditLog,
  AppNotification,
  ArchivedStudentRecord,
  ArchivedTeacherRecord,
  AttendanceRecord,
  AuthPolicy,
  AuthUser,
  CampusInfo,
  CenterClassConfig,
  CenterPracticeScoreRecord,
  ClassCheckInRecord,
  CommunityModerationConfig,
  CommunityPost,
  CoursePackage,
  DailyStudyChecklistItem,
  DynamicTokensPayload,
  EditorialArticle,
  EducationLevel,
  EducationLevelVisibilityConfig,
  ExamArchiveItem,
  ExpenseRecord,
  FamilyProfile,
  FanpagePost,
  FeedbackTicket,
  GmailAccessBackupSnapshot,
  GradebookUploadSessionRecord,
  HomeworkAssignment,
  InterventionAlertRecord,
  InterventionAlertStatus,
  LessonPrepRecord,
  MakeupClassRequest,
  MakeupRequestStatus,
  MediaUploadResult,
  NationalExam,
  NotificationSystemConfig,
  PendingGradebookUploadRecord,
  PricingRulesConfig,
  PrintTemplate,
  ProgressReport,
  PromoBanner,
  QuickReviewMark,
  ReminderDispatchLog,
  ReusableContentBlock,
  ReviewGroup,
  Room,
  SchoolInfo,
  SchoolScoreAuditLog,
  SchoolScoreRecord,
  SchoolScoreSemester,
  SchoolSubjectCode,
  ScoreRecord,
  ScoreSubmissionAuditLog,
  SiteConfig,
  SocialActivityPost,
  SocialChannelConfig,
  Student,
  StudentPedagogicalNote,
  Teacher,
  TeacherLeave,
  TeacherResourceContribution,
  ClassExamAssignment,
  SchoolScheduleItem,
  Timeline360Item,
  TimetableChangeAck,
  TimetableChangeEvent,
  TimetableSlot,
  TimetableSpecialBlock,
  TrialLeadRecord,
  TrialLeadStatus,
  TuitionRecord,
  UserNotificationPreference,
  UserRole,
  VisionAnalysisMode,
} from '../types';
import type { ParsedExcelSheetInput } from './schoolGradebookEngine';

// Session token held strictly in memory (never localStorage/sessionStorage)
let memoryAuthToken: string | null = null;

// Single-flight silent session refresher (registered by App.tsx for Firebase Gmail auto-recovery)
type SilentRefresher = () => Promise<string | null>;
let silentRefresher: SilentRefresher | null = null;
let inFlightRefreshPromise: Promise<string | null> | null = null;

// Global session-expired event subscribers (for contextual "Đăng nhập lại" banner/modal)
type SessionExpiredListener = (reason: string) => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

export class SessionExpiredError extends Error {
  status = 401;
  isSessionExpired = true;
  constructor(message: string) {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

export class ApiConflictError extends Error {
  status = 409;
  conflict = true;
  currentVersion?: number;
  constructor(message: string, currentVersion?: number) {
    super(message);
    this.name = 'ApiConflictError';
    this.currentVersion = currentVersion;
  }
}

export function isApiConflictError(err: unknown): err is ApiConflictError {
  if (!err) return false;
  if (err instanceof ApiConflictError) return true;
  return (
    typeof err === 'object' &&
    (('status' in err && (err as { status?: number }).status === 409) ||
      ('conflict' in err && Boolean((err as { conflict?: boolean }).conflict)))
  );
}

let latestStateVersion: number | null = null;

export function getLatestStateVersion(): number | null {
  return latestStateVersion;
}

export function setLatestStateVersion(version?: number | null): void {
  if (typeof version === 'number' && Number.isFinite(version) && version >= 1) {
    latestStateVersion = version;
  }
}

export function isSessionExpiredError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof SessionExpiredError) return true;
  if (typeof err === 'object' && 'isSessionExpired' in err && (err as { isSessionExpired?: boolean }).isSessionExpired) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('Vui lòng đăng nhập phiên làm việc') ||
    msg.includes('Phiên làm việc hết hạn') ||
    msg.includes('(401)')
  );
}

export function registerSilentSessionRefresher(fn: SilentRefresher | null): void {
  silentRefresher = fn;
}

export function subscribeSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

export function notifySessionExpired(reason: string): void {
  for (const listener of sessionExpiredListeners) {
    try {
      listener(reason);
    } catch {
      // ignore listener errors
    }
  }
}

async function trySilentRefreshToken(): Promise<string | null> {
  if (!silentRefresher) return null;
  if (!inFlightRefreshPromise) {
    inFlightRefreshPromise = silentRefresher()
      .catch(() => null)
      .finally(() => {
        inFlightRefreshPromise = null;
      });
  }
  return inFlightRefreshPromise;
}

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  _retried = false,
): Promise<T> {
  const method = String(options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (
    latestStateVersion &&
    (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
    !path.startsWith('/api/v1/auth/') &&
    !path.startsWith('/api/v1/public/') &&
    !headers['X-Expected-Version'] &&
    !headers['x-expected-version']
  ) {
    headers['X-Expected-Version'] = String(latestStateVersion);
  }
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }

  const controller = !options.signal ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 20000) : null;
  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      signal: options.signal ?? controller?.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Kết nối máy chủ quá thời gian chờ. Vui lòng thử lại.');
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let errorMsg = `Lỗi máy chủ (${res.status})`;
    let currentVersion: number | undefined;
    if (contentType.includes('application/json')) {
      try {
        const errData = await res.json();
        errorMsg = errData.error || errorMsg;
        if (typeof errData.currentVersion === 'number') {
          currentVersion = errData.currentVersion;
        }
      } catch {
        // ignore JSON parse errors
      }
    }

    if (res.status === 409) {
      throw new ApiConflictError(errorMsg, currentVersion);
    }

    if (res.status === 401 && !path.startsWith('/api/v1/auth/')) {
      // Tier 1: Attempt single-flight silent Firebase token refresh and seamlessly retry once
      if (!_retried) {
        const freshToken = await trySilentRefreshToken();
        if (freshToken) {
          memoryAuthToken = freshToken;
          return apiRequest<T>(path, options, true);
        }
      }
      // Tier 2: Emit contextual session-expired signal (keeps open forms & drafts intact)
      notifySessionExpired(errorMsg);
      throw new SessionExpiredError(errorMsg);
    }

    throw new Error(errorMsg);
  }

  const headerStateVersion = Number(res.headers.get('x-state-version'));
  if (Number.isInteger(headerStateVersion) && headerStateVersion >= 1) {
    setLatestStateVersion(headerStateVersion);
  }

  if (contentType.includes('application/json')) {
    const parsed = (await res.json()) as T;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'stateVersion' in parsed &&
      typeof (parsed as { stateVersion?: unknown }).stateVersion === 'number'
    ) {
      setLatestStateVersion((parsed as { stateVersion: number }).stateVersion);
    }
    return parsed;
  }
  if (path.startsWith('/api/') && contentType.includes('text/html')) {
    throw new Error('Máy chủ API chưa sẵn sàng (nhận phản hồi HTML thay vì JSON).');
  }
  return (await res.text()) as unknown as T;
}

export async function logoutSession(): Promise<void> {
  const token = memoryAuthToken;
  memoryAuthToken = null;
  if (!token) return;
  try {
    await fetch('/api/v1/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Non-blocking logout revocation
  }
}

export interface MediaVaultItem {
  key: string;
  url: string;
  fileName: string;
  year: string;
  month: string;
  sizeBytes: number;
  mimeType: string;
  uploadedAt: string;
  storage: 'R2' | 'LOCAL';
  originalName?: string;
  uploadedBy?: string;
}

export async function uploadMediaImage(
  imageBase64: string,
  mimeType?: string,
  originalName?: string,
): Promise<MediaUploadResult> {
  return apiRequest<MediaUploadResult>('/api/v1/media/upload', {
    method: 'POST',
    body: JSON.stringify({ imageBase64, mimeType, originalName }),
  });
}

export async function listMediaVault(limit = 120): Promise<{
  storage: 'R2' | 'LOCAL' | 'NONE';
  items: MediaVaultItem[];
  totalCount: number;
  totalBytes: number;
}> {
  return apiRequest(`/api/v1/media/list?limit=${Math.min(250, Math.max(1, limit))}`);
}

export async function deleteMediaVaultFile(
  year: string,
  month: string,
  fileName: string,
): Promise<{ ok: boolean; deleted: boolean }> {
  return apiRequest(`/api/v1/media/${encodeURIComponent(year)}/${encodeURIComponent(month)}/${encodeURIComponent(fileName)}`, {
    method: 'DELETE',
  });
}

export interface D1RelationalSyncCounts {
  teachers: number;
  students: number;
  timetableSlots: number;
  scoreRecords: number;
  attendanceRecords: number;
  tuitionRecords: number;
  feedbackTickets: number;
  syncedAt: string;
}

export async function syncD1RelationalTables(): Promise<{
  ok: boolean;
  syncedToD1: boolean;
  message: string;
  counts: D1RelationalSyncCounts;
}> {
  return apiRequest('/api/v1/system/d1-sync-relational', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export interface BootstrapPayload {
  center: {
    name: string;
    shortName: string;
    slogan: string;
    philosophy: string;
    campuses: string[];
    campusDetails?: CampusInfo[];
    hotlineZalo: string;
    email: string;
    facebookUrl?: string;
    domain?: string;
  };
  courses: CoursePackage[];
  teachers: Teacher[];
  timetable?: TimetableSlot[];
  timetableSpecialBlocks?: TimetableSpecialBlock[];
  exams?: NationalExam[];
  gallery: { id: string; url: string; title: string; caption: string }[];
  fanpagePosts?: FanpagePost[];
  socialChannels?: SocialChannelConfig[];
  socialPosts?: SocialActivityPost[];
  editorialArticles?: EditorialArticle[];
  editorialArticlesTotal?: number;
  promoBanners?: PromoBanner[];
  notificationLeadMinutes?: number;
  examsSummary: {
    id: string;
    title: string;
    level: string;
    grade: number;
    subject: string;
    durationMinutes: number;
    curriculumStandard: string;
    difficulty: string;
    attemptsCount: number;
    questionCount: number;
  }[];
  stats: {
    activeStudents: number;
    teachersCount: number;
    examsCount: number;
    lessonPrepsCount?: number;
    editorialArticlesTotal?: number;
    campusesCount: number;
  };
  dynamicTokens?: DynamicTokensPayload;
  pricingRules?: PricingRulesConfig;
  lessonPreps?: LessonPrepRecord[];
  security: {
    adminPasscodeConfigured: boolean;
  };
  authPolicy?: AuthPolicy;
  levelVisibility?: EducationLevelVisibilityConfig;
  subjectCatalog?: string[];
  siteConfigOverrides?: Partial<SiteConfig>;
  campuses?: CampusInfo[];
  schools?: SchoolInfo[];
  centerClasses?: CenterClassConfig[];
  communityPosts?: CommunityPost[];
  teacherResources?: TeacherResourceContribution[];
  productionMode?: boolean;
  stateVersion?: number;
}

const BOOTSTRAP_LOCAL_CACHE_KEY = 'nhantri:bootstrap:fallback:v1';

export function persistBootstrapCache(payload: BootstrapPayload): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BOOTSTRAP_LOCAL_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Quota or private-browsing storage unavailable
  }
}

export function normalizeBootstrapPayload(raw: unknown): BootstrapPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<BootstrapPayload>;
  if (!candidate.center || typeof candidate.center !== 'object' || !Array.isArray(candidate.courses)) {
    return null;
  }
  return {
    ...candidate,
    center: candidate.center,
    courses: candidate.courses,
    teachers: Array.isArray(candidate.teachers) ? candidate.teachers : [],
    exams: Array.isArray(candidate.exams) ? candidate.exams : [],
    gallery: Array.isArray(candidate.gallery) ? candidate.gallery : [],
    fanpagePosts: Array.isArray(candidate.fanpagePosts) ? candidate.fanpagePosts : [],
    socialChannels: Array.isArray(candidate.socialChannels) ? candidate.socialChannels : [],
    socialPosts: Array.isArray(candidate.socialPosts) ? candidate.socialPosts : [],
    editorialArticles: Array.isArray(candidate.editorialArticles) ? candidate.editorialArticles : [],
    editorialArticlesTotal:
      typeof candidate.editorialArticlesTotal === 'number' ? candidate.editorialArticlesTotal : 0,
    promoBanners: Array.isArray(candidate.promoBanners) ? candidate.promoBanners : [],
    examsSummary: Array.isArray(candidate.examsSummary) ? candidate.examsSummary : [],
    stats: candidate.stats || {
      activeStudents: 0,
      teachersCount: Array.isArray(candidate.teachers) ? candidate.teachers.length : 0,
      examsCount: Array.isArray(candidate.exams) ? candidate.exams.length : 0,
      lessonPrepsCount: Array.isArray(candidate.lessonPreps) ? candidate.lessonPreps.length : 0,
      editorialArticlesTotal:
        typeof candidate.editorialArticlesTotal === 'number' ? candidate.editorialArticlesTotal : 0,
      campusesCount: 2,
    },
    lessonPreps: Array.isArray(candidate.lessonPreps) ? candidate.lessonPreps : [],
    security: {
      adminPasscodeConfigured: Boolean(candidate.security?.adminPasscodeConfigured ?? true),
    },
    productionMode: candidate.productionMode ?? true,
  };
}

export function readInitialBootstrapFromWindow(): BootstrapPayload | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { __INITIAL_BOOTSTRAP__?: unknown };
  const normalized = normalizeBootstrapPayload(win.__INITIAL_BOOTSTRAP__);
  if (normalized) {
    if (typeof normalized.stateVersion === 'number' && normalized.stateVersion >= 1) {
      setLatestStateVersion(normalized.stateVersion);
    }
    persistBootstrapCache(normalized);
    return normalized;
  }
  return null;
}

export function readCachedBootstrapFallback(): BootstrapPayload {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(BOOTSTRAP_LOCAL_CACHE_KEY);
      if (raw) {
        const normalized = normalizeBootstrapPayload(JSON.parse(raw));
        if (normalized) {
          return normalized;
        }
      }
    } catch {
      // Ignore malformed cache
    }
  }
  return {
    center: {
      name: 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ',
      shortName: 'Nhân Trí',
      slogan: 'Trao tri thức – Gửi yêu thương',
      philosophy:
        'Soạn bài, trả bài, làm bài tập theo thời khóa biểu trong lớp · Tận tâm, tận lực, tận tình',
      campuses: [
        'Cơ sở 1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang',
        'Cơ sở 2: 80B Lê Lợi, P. Long Xuyên, An Giang',
      ],
      hotlineZalo: '0383.88.45.75 (Cô Mẫn)',
      email: 'trungtamnhantri.lxag@gmail.com',
      domain: 'daythemnhantri.com',
    },
    courses: [],
    teachers: [],
    exams: [],
    gallery: [],
    fanpagePosts: [],
    socialChannels: [],
    socialPosts: [],
    editorialArticles: [],
    editorialArticlesTotal: 0,
    promoBanners: [],
    examsSummary: [],
    stats: {
      activeStudents: 0,
      teachersCount: 0,
      examsCount: 0,
      lessonPrepsCount: 0,
      editorialArticlesTotal: 0,
      campusesCount: 2,
    },
    lessonPreps: [],
    security: {
      adminPasscodeConfigured: true,
    },
    productionMode: true,
  };
}

export interface WorkspacePayload {
  user: AuthUser;
  campuses?: CampusInfo[];
  schools?: SchoolInfo[];
  centerClasses?: CenterClassConfig[];
  reviewGroups?: ReviewGroup[];
  rooms: Room[];
  teachers: Teacher[];
  teacherLeaves: TeacherLeave[];
  families: FamilyProfile[];
  students: Student[];
  examArchives?: ExamArchiveItem[];
  scoreAuditLogs?: ScoreSubmissionAuditLog[];
  archivedStudents?: ArchivedStudentRecord[];
  archivedTeachers?: ArchivedTeacherRecord[];
  timetable: TimetableSlot[];
  timetableSpecialBlocks?: TimetableSpecialBlock[];
  scores: ScoreRecord[];
  attendance: AttendanceRecord[];
  tuition: TuitionRecord[];
  expenses: ExpenseRecord[];
  exams: NationalExam[];
  tickets: FeedbackTicket[];
  notifications: AppNotification[];
  socialChannels: SocialChannelConfig[];
  socialPosts: SocialActivityPost[];
  editorialArticles?: EditorialArticle[];
  reusableBlocks?: ReusableContentBlock[];
  promoBanners?: PromoBanner[];
  notificationConfig?: NotificationSystemConfig;
  myNotificationPref?: UserNotificationPreference;
  classCheckins: ClassCheckInRecord[];
  reminderDispatchLogs: ReminderDispatchLog[];
  printTemplates?: PrintTemplate[];
  progressReports?: ProgressReport[];
  homeworkAssignments?: HomeworkAssignment[];
  pedagogicalNotes?: StudentPedagogicalNote[];
  teacherResources?: TeacherResourceContribution[];
  communityPosts?: CommunityPost[];
  communityModerationConfig?: CommunityModerationConfig;
  gmailAccessBackups?: GmailAccessBackupSnapshot[];
  timetableUpdatedAt?: string;
  timetableVersion?: number;
  timetableChanges?: TimetableChangeEvent[];
  timetableChangeAcks?: TimetableChangeAck[];
  schoolSchedules?: SchoolScheduleItem[];
  classExamAssignments?: ClassExamAssignment[];
  authPolicy?: AuthPolicy;
  levelVisibility?: EducationLevelVisibilityConfig;
  subjectCatalog?: string[];
  auditLogs?: AccessAuditLog[];
  trialLeads?: TrialLeadRecord[];
  makeupRequests?: MakeupClassRequest[];
  studyChecklists?: DailyStudyChecklistItem[];
  schoolScores?: SchoolScoreRecord[];
  centerPracticeScores?: CenterPracticeScoreRecord[];
  schoolScoreAuditLogs?: SchoolScoreAuditLog[];
  gradebookUploadSessions?: GradebookUploadSessionRecord[];
  interventionAlerts?: InterventionAlertRecord[];
  pendingGradebookUploads?: PendingGradebookUploadRecord[];
  courses?: CoursePackage[];
  pricingRules?: PricingRulesConfig;
  dynamicTokens?: DynamicTokensPayload;
  lessonPreps?: LessonPrepRecord[];
  stateVersion?: number;
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

export function roleLabel(role: UserRole, lang: 'vi' | 'en' = 'vi'): string {
  const map: Record<UserRole, { vi: string; en: string }> = {
    SUPER_ADMIN: { vi: 'SuperAdmin (Toàn quyền)', en: 'SuperAdmin' },
    ADMIN: { vi: 'Admin (Quản trị vận hành)', en: 'Operations Admin' },
    MANAGER: { vi: 'Người quản lý (Học vụ & TKB)', en: 'Academic Manager' },
    TEACHER: { vi: 'Giáo viên', en: 'Teacher' },
    PARENT: { vi: 'Phụ huynh', en: 'Parent' },
    STUDENT: { vi: 'Học sinh', en: 'Student' },
  };
  return map[role][lang];
}

export function isAdminOrSuper(role?: UserRole | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function isTimetableManager(role?: UserRole | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'MANAGER';
}

export function canManageFinance(role?: UserRole | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function isSuperAdminRole(role?: UserRole | null): boolean {
  return role === 'SUPER_ADMIN';
}

export function buildZaloReportText(
  student: Student,
  scores: ScoreRecord[],
  slots: TimetableSlot[],
  attendance: AttendanceRecord[],
): string {
  const studentScores = scores.filter((s) => s.studentId === student.id).slice(0, 5);
  const avg =
    studentScores.length > 0
      ? (studentScores.reduce((acc, s) => acc + s.score, 0) / studentScores.length).toFixed(2)
      : 'Chưa có';
  const studentAtt = attendance.filter((a) => a.studentId === student.id).slice(0, 3);
  const studentSlots = slots.filter((s) => s.centerClass === student.centerClass).slice(0, 6);

  const scoreLines =
    studentScores.length > 0
      ? studentScores
          .map((s) => `- ${s.subject} (${s.date}): ${s.score}/${s.maxScore}${s.aiSummary ? ` · ${s.aiSummary}` : ''}`)
          .join('\n')
      : '- Chưa ghi nhận cột điểm mới trong tuần.';

  const scheduleLines =
    studentSlots.length > 0
      ? studentSlots
          .map((sl) => `- ${sl.day} (${sl.timeRange}): ${sl.subject} · ${sl.teacherName} (${sl.room})`)
          .join('\n')
      : '- Theo thời khóa biểu chung của lớp.';

  const makeupLine = student.eveningMakeupSlot
    ? `\n[Lịch học bù Thể dục]: ${student.eveningMakeupSlot}`
    : '';

  const attSummary =
    studentAtt.length > 0
      ? studentAtt.map((a) => `${a.date}: ${a.status}`).join(', ')
      : 'Đi học chuyên cần đầy đủ';

  return [
    `TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ (daythemnhantri.com)`,
    `BÁO CÁO HỌC BẠ & LỊCH HỌC TUẦN`,
    `--------------------------------`,
    `Học sinh: ${student.fullName} (${student.centerClass} · ${student.school})`,
    `Giáo viên phụ trách: ${student.homeroomTeacher} (${student.room})`,
    `Điểm trung bình gần nhất: ${avg}/10`,
    ``,
    `1. KẾT QUẢ ĐIỂM SỐ GẦN ĐÂY:`,
    scoreLines,
    ``,
    `2. CHUYÊN CẦN: ${attSummary}`,
    ``,
    `3. THỜI KHÓA BIỂU CÁ NHÂN TUẦN NÀY:`,
    scheduleLines + makeupLine,
    ``,
    `Trân trọng kính gửi Quý Phụ huynh! (Trao tri thức – Gửi yêu thương)`,
  ].join('\n');
}

export async function downloadStudentIcs(studentId: string, filename: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  const res = await fetch(`/api/v1/timetable/student/${studentId}/ics`, { headers });
  if (!res.ok) throw new Error('Không thể xuất lịch Google Calendar (.ics).');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ============================================================
// CLOUDFLARE EDGE PLATFORM API CLIENTS (PHASES 1, 2 & 3)
// ============================================================

export interface EdgeTelemetryPayload {
  runtime: 'CLOUDFLARE_WORKERS' | 'NODE_EXPRESS';
  bindings: {
    d1: boolean;
    kv: boolean;
    r2: boolean;
    durableObjects: boolean;
    workersAi: boolean;
    nativeQueues: boolean;
    emailWorker: boolean;
    turnstile: boolean;
    signedR2: boolean;
    browserRendering: boolean;
  };
  d1Counts: D1RelationalSyncCounts | null;
  pendingJobsCount: number;
  totalJobsCount: number;
  realtime: {
    mode: string;
    activeConnections: number;
    activeInvoiceLocks: number;
    recentEvents?: Array<{
      id: string;
      channel: string;
      type: string;
      title: string;
      detail?: string;
      actor?: string;
      timestamp: string;
    }>;
  };
  timestamp: string;
}

export interface D1PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  source: 'D1_SQL' | 'STATE_FALLBACK';
  queryMs: number;
  summary?: Record<string, number>;
}

export interface EdgeJobItem {
  id: string;
  type: 'TUITION_REMINDER_BATCH' | 'EMAIL_REPORT_DISPATCH' | 'R2_SNAPSHOT_BACKUP' | 'D1_RELATIONAL_SYNC';
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  attempts: number;
  maxAttempts: number;
  resultSummary?: string;
  lastError?: string;
  createdBy: string;
  createdAt: string;
  completedAt?: string;
}

export interface EdgeSemanticSearchResult {
  query: string;
  hits: Array<{
    id: string;
    category: 'STUDENT' | 'TEACHER' | 'COURSE' | 'TIMETABLE' | 'ARTICLE' | 'NOTIFICATION' | 'POLICY';
    title: string;
    snippet: string;
    meta: string;
    score: number;
    targetTab?: string;
  }>;
  aiSummary: string | null;
  engine: 'WORKERS_AI_HYBRID' | 'EDGE_BM25_SEMANTIC';
  latencyMs: number;
}

export async function fetchEdgeTelemetry(): Promise<EdgeTelemetryPayload> {
  return apiRequest<EdgeTelemetryPayload>('/api/v1/edge/telemetry');
}

export async function purgeCloudflareEdgeCache(tags?: string[]): Promise<{
  ok: boolean;
  purgedTags: string[];
  message: string;
}> {
  return apiRequest('/api/v1/edge/cache/purge', {
    method: 'POST',
    body: JSON.stringify({ tags }),
  });
}

export async function queryD1StudentsPage(params: {
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<D1PaginatedResponse<Record<string, unknown>>> {
  const sp = new URLSearchParams();
  if (params.search) sp.set('search', params.search);
  sp.set('page', String(params.page || 1));
  sp.set('pageSize', String(params.pageSize || 12));
  return apiRequest(`/api/v1/d1/students?${sp.toString()}`);
}

export async function queryD1TuitionPage(params: {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<D1PaginatedResponse<Record<string, unknown>>> {
  const sp = new URLSearchParams();
  if (params.search) sp.set('search', params.search);
  if (params.status) sp.set('status', params.status);
  sp.set('page', String(params.page || 1));
  sp.set('pageSize', String(params.pageSize || 12));
  return apiRequest(`/api/v1/d1/tuition?${sp.toString()}`);
}

export async function queryD1AuditLogsPage(params: {
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<D1PaginatedResponse<Record<string, unknown>>> {
  const sp = new URLSearchParams();
  if (params.search) sp.set('search', params.search);
  sp.set('page', String(params.page || 1));
  sp.set('pageSize', String(params.pageSize || 12));
  return apiRequest(`/api/v1/d1/audit-logs?${sp.toString()}`);
}

export async function fetchEdgeJobs(): Promise<{ jobs: EdgeJobItem[] }> {
  return apiRequest('/api/v1/jobs');
}

export async function enqueueBackgroundJob(
  type: EdgeJobItem['type'],
  payload?: Record<string, unknown>,
): Promise<{ job: EdgeJobItem; message: string }> {
  return apiRequest('/api/v1/jobs/enqueue', {
    method: 'POST',
    body: JSON.stringify({ type, payload }),
  });
}

export async function runPendingBackgroundJobs(): Promise<{
  processed: number;
  completed: number;
  failed: number;
  message: string;
}> {
  return apiRequest('/api/v1/jobs/run', { method: 'POST', body: JSON.stringify({}) });
}

export async function sendTransactionalCenterEmail(input: {
  studentId: string;
  toEmail: string;
  kind: 'SCORE_REPORT' | 'TUITION_RECEIPT' | 'ATTENDANCE_ALERT';
  note?: string;
}): Promise<{
  sent: boolean;
  provider: string;
  to: string;
  subject: string;
  message: string;
  previewHtml: string;
}> {
  return apiRequest('/api/v1/email/send', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function openOfficialA4PdfReport(
  type: 'GRADE_REPORT' | 'TUITION_RECEIPT' | 'CERTIFICATE',
  studentId: string,
): Promise<string> {
  const headers: Record<string, string> = {};
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  const res = await fetch(`/api/v1/reports/pdf/${type}/${encodeURIComponent(studentId)}`, { headers });
  if (!res.ok) {
    throw new Error('Không thể kết xuất biểu mẫu A4 cho học viên này.');
  }
  return res.text();
}

export async function createSignedMediaLink(input: {
  year: string;
  month: string;
  fileName: string;
  ttlSeconds?: number;
}): Promise<{ signedUrl: string; expiresAt: string; ttlSeconds: number }> {
  return apiRequest('/api/v1/media/sign', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function broadcastRealtimeNotification(input: {
  channel: 'attendance' | 'tuition' | 'community' | 'notifications' | 'system';
  title: string;
  detail?: string;
}): Promise<{ ok: boolean; message: string }> {
  return apiRequest('/api/v1/realtime/broadcast', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function runEdgeAiSemanticSearch(
  query: string,
  includeAiSummary = true,
): Promise<EdgeSemanticSearchResult> {
  return apiRequest('/api/v1/ai/semantic-search', {
    method: 'POST',
    body: JSON.stringify({ query, includeAiSummary, limit: 12 }),
  });
}

export async function generateEdgeAiStudentEvaluation(studentId: string): Promise<{
  studentName: string;
  studentCode: string;
  avgScore: number | null;
  attendanceRate: number;
  evaluation: string;
  engine: string;
}> {
  return apiRequest('/api/v1/ai/student-evaluation', {
    method: 'POST',
    body: JSON.stringify({ studentId }),
  });
}

export async function submitClassClosingSession(input: {
  centerClass: string;
  shiftLabel: string;
  date: string;
  subject?: string;
  entries: {
    studentId: string;
    status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED' | 'MAKEUP_EVENING';
    tags?: string[];
    note?: string;
  }[];
}): Promise<{
  ok: boolean;
  result: {
    savedAttendanceCount: number;
    presentCount: number;
    lateCount: number;
    excusedCount: number;
    unexcusedAbsentCount: number;
    unexcusedStudents: { id: string; name: string; code: string; parentPhone: string }[];
    createdNotesCount: number;
    parentSummaryText: string;
  };
}> {
  return apiRequest('/api/v1/automation/close-session', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function logRetentionCareAction(input: {
  studentId: string;
  channel: 'ZALO' | 'PHONE' | 'MEETING';
  note?: string;
}): Promise<{ ok: boolean; message: string }> {
  return apiRequest('/api/v1/automation/care-log', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function createWeeklyDigestLink(input: {
  studentId: string;
  periodLabel?: string;
  customComment?: string;
}): Promise<{
  ok: boolean;
  report: { id: string; shareToken: string; studentName: string; periodLabel: string };
  shareUrl: string;
  zaloMessage: string;
}> {
  return apiRequest('/api/v1/automation/weekly-digest-link', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function analyzeVisionDocument<T = Record<string, unknown>>(input: {
  mode: VisionAnalysisMode;
  images?: { dataUrl: string; mimeType?: string }[];
  ocrText?: string;
  csvText?: string;
  rawText?: string;
  contextHint?: string;
  useOptionalAi?: boolean;
}): Promise<{
  ok: boolean;
  mode: VisionAnalysisMode;
  model: string;
  engine?: string;
  uploadedImageUrl?: string;
  result: T;
}> {
  return apiRequest('/api/v1/vision/analyze', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function saveSyncedSchoolSchedule(input: {
  studentId: string;
  sourcePhotoUrl?: string;
  entries: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    subject: string;
    kind: 'CLASS' | 'EXAM';
    examDate?: string;
    room?: string;
    note?: string;
  }[];
}): Promise<{
  ok: boolean;
  savedCount: number;
  conflictsCount: number;
  upcomingExamsCount: number;
  items: SchoolScheduleItem[];
}> {
  return apiRequest('/api/v1/sync/school-schedule', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function publishAndAssignExam(input: {
  examId?: string;
  title?: string;
  subject?: string;
  grade?: number;
  durationMinutes?: number;
  questions?: { prompt: string; options: string[]; correctIndex: number; explanation?: string }[];
  targetClass?: string;
  dueDate?: string;
  note?: string;
  sourceType?: 'LIBRARY' | 'CAMERA_AI_DIGITIZED';
}): Promise<{ ok: boolean; exam: NationalExam; assignment: ClassExamAssignment | null }> {
  return apiRequest('/api/v1/sync/exam-publish', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function submitSyncedClassExam(input: {
  assignmentId?: string;
  examId: string;
  studentId?: string;
  correctCount: number;
  totalQuestions: number;
  missedQuestionIds: string[];
}): Promise<{ ok: boolean; score: number; assignmentId: string | null }> {
  return apiRequest('/api/v1/sync/exam-submit', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function verifyStudentScore(input: {
  scoreId: string;
  status: 'VERIFIED' | 'FLAGGED' | 'REJECTED';
  adjustedScore?: number;
  teacherNote?: string;
}): Promise<{ ok: boolean; score: ScoreRecord }> {
  return apiRequest('/api/v1/sync/score-verify', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function acknowledgeTimetableChange(input: {
  eventId: string;
  studentId?: string;
}): Promise<{ ok: boolean; acked: boolean }> {
  return apiRequest('/api/v1/sync/timetable-ack', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchPersonalCalendarLinks(): Promise<{
  ok: boolean;
  icsUrl: string;
  webcalUrl: string;
}> {
  return apiRequest('/api/v1/sync/calendar-token');
}

export async function fetchStudent360Timeline(studentId: string): Promise<{
  ok: boolean;
  studentId: string;
  items: Timeline360Item[];
}> {
  return apiRequest(`/api/v1/sync/timeline/${encodeURIComponent(studentId)}`);
}

export interface InfraStatusResponse {
  ok: boolean;
  architecture: string;
  d1Attached: boolean;
  kvAttached: boolean;
  r2Attached: boolean;
  realtimeAttached: boolean;
  d1Counts: {
    students: number;
    teachers: number;
    timetableSlots: number;
    scoreRecords: number;
    attendanceRecords: number;
    tuitionPayments: number;
    enrollmentLeads: number;
    classExamAssignments?: number;
    schoolSchedules?: number;
    timetableChangeAcks?: number;
    mediaAssets?: number;
    auditLogs: number;
  } | null;
  kvTagEpochs: Record<string, number>;
  r2Stats: {
    objectCount: number;
    totalBytes: number;
  };
  inlineBase64: {
    count: number;
    estimatedKB: number;
  };
  enableOptionalAiBoost: boolean;
  optionalAiConfigured: boolean;
  stateVersion: number;
}

export async function fetchInfraStatus(): Promise<InfraStatusResponse> {
  return apiRequest('/api/v1/infra/status');
}

export async function triggerD1Sync(): Promise<{
  ok: boolean;
  counts: InfraStatusResponse['d1Counts'];
  elapsedMs: number;
}> {
  return apiRequest('/api/v1/infra/sync-d1', { method: 'POST' });
}

export async function purgeEdgeCache(tags?: string[]): Promise<{
  ok: boolean;
  purgedTags: string[];
  epochs: Record<string, number>;
}> {
  return apiRequest('/api/v1/infra/purge-cache', {
    method: 'POST',
    body: JSON.stringify(tags && tags.length > 0 ? { tags } : {}),
  });
}

export async function triggerR2Offload(): Promise<{
  ok: boolean;
  migratedCount: number;
  savedKB: number;
  skippedCount: number;
  reason?: string;
}> {
  return apiRequest('/api/v1/infra/offload-r2', { method: 'POST' });
}

export async function triggerCloudflareHydrateAll(): Promise<{
  ok: boolean;
  productionMode: boolean;
  allowDemoPreview: boolean;
  stateVersion: number;
  r2OffloadedCount: number;
  r2SavedKB: number;
  r2SnapshotKey: string;
  purgedTags: string[];
  d1Counts: InfraStatusResponse['d1Counts'];
  elapsedMs: number;
}> {
  return apiRequest('/api/v1/infra/hydrate-all', { method: 'POST' });
}

// ============================================================
// PUBLIC PROSPECT REGISTRATION & APPROVAL STATUS
// ============================================================

export interface PublicProspectRegisterPayload {
  applicantRole: 'PARENT' | 'STUDENT';
  studentName: string;
  parentName?: string;
  parentPhone: string;
  email?: string;
  grade: number;
  school?: string;
  courseId?: string;
  selectedSubjects?: string[];
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  note?: string;
}

export interface PublicProspectStatusResponse {
  ok: boolean;
  status: {
    trackingCode: string;
    applicantRole: 'PARENT' | 'STUDENT';
    studentName: string;
    parentName?: string;
    grade: number;
    school?: string;
    courseId?: string;
    courseTitle?: string;
    approvalStatus: 'PENDING' | 'APPROVED';
    createdAt: string;
    approvedAt?: string;
    convertedStudentCode?: string;
    convertedCenterClass?: string;
    provisionedEmail?: string;
    canLoginWithGmail: boolean;
    canLoginWithPhone: boolean;
  };
}

export async function registerPublicProspect(
  payload: PublicProspectRegisterPayload,
): Promise<{
  ok: boolean;
  ticketId: string;
  trackingCode: string;
  prospect: import('../types').ProspectRegistrationMeta;
}> {
  return apiRequest('/api/v1/public/prospect-register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function lookupPublicProspectStatus(
  trackingCode: string,
  phoneLast4: string,
): Promise<PublicProspectStatusResponse> {
  return apiRequest('/api/v1/public/prospect-status', {
    method: 'POST',
    body: JSON.stringify({ trackingCode, phoneLast4 }),
  });
}

export interface ReviewGroupSyncSummary {
  updatedSlotsCount: number;
  conflictSlots: {
    slotId: string;
    day: string;
    shift: string;
    timeRange: string;
    reason: string;
  }[];
}

export async function createReviewGroupApi(payload: {
  centerClass: string;
  name: string;
  tutorTeacherId?: string;
  room?: string;
  note?: string;
  studentIds?: string[];
  syncTimetable?: boolean;
}): Promise<{
  reviewGroup: ReviewGroup;
  reviewGroups: ReviewGroup[];
  sync?: ReviewGroupSyncSummary;
}> {
  return apiRequest('/api/v1/review-groups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateReviewGroupApi(
  id: string,
  payload: {
    name?: string;
    tutorTeacherId?: string | null;
    room?: string;
    note?: string;
    studentIds?: string[];
    active?: boolean;
    syncTimetable?: boolean;
  },
): Promise<{
  reviewGroup: ReviewGroup;
  reviewGroups: ReviewGroup[];
  sync?: ReviewGroupSyncSummary;
}> {
  return apiRequest(`/api/v1/review-groups/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteReviewGroupApi(
  id: string,
  options?: { removeLinkedTimetableSlots?: boolean },
): Promise<{
  deletedId: string;
  reviewGroups: ReviewGroup[];
  removedSlotsCount?: number;
}> {
  const qs = options?.removeLinkedTimetableSlots ? '?removeSlots=1' : '';
  return apiRequest(`/api/v1/review-groups/${encodeURIComponent(id)}${qs}`, {
    method: 'DELETE',
  });
}

export async function assignReviewGroupStudentsApi(payload: {
  centerClass: string;
  studentIds: string[];
  targetGroupId: string | null;
  syncTimetable?: boolean;
}): Promise<{
  reviewGroups: ReviewGroup[];
  updatedCount: number;
  sync?: ReviewGroupSyncSummary;
}> {
  return apiRequest('/api/v1/review-groups/assign', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function autoSplitReviewGroupsApi(payload: {
  centerClass: string;
  groupCount: number;
  mode: 'ONLY_UNASSIGNED' | 'REBALANCE_ALL';
  syncTimetable?: boolean;
}): Promise<{
  reviewGroups: ReviewGroup[];
  classGroups: ReviewGroup[];
  sync?: ReviewGroupSyncSummary;
}> {
  return apiRequest('/api/v1/review-groups/auto-split', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ============================================================
// PHASE 2-4 DETERMINISTIC WORKFLOW CLIENT HELPERS
// ============================================================

export async function submitTrialLead(payload: {
  source?: 'ESTIMATOR_30S' | 'AI_ADVISOR' | 'HERO_FORM' | 'MANUAL';
  parentOrStudentName: string;
  phone: string;
  school: string;
  level: 'CAP_1' | 'CAP_2' | 'CAP_3';
  levelLabel?: string;
  grade?: number;
  subjectCount?: number;
  selectedSubjects?: string[];
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  siblingCount?: number;
  estimatedMonthlyFee?: number;
  estimatedTotalFee?: number;
  note?: string;
}): Promise<{ lead: TrialLeadRecord }> {
  return apiRequest('/api/v1/leads', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function registerUnifiedLead(payload: {
  source?: string;
  applicantRole?: 'PARENT' | 'STUDENT';
  parentName?: string;
  studentName?: string;
  parentOrStudentName?: string;
  phone: string;
  grade: number;
  level?: EducationLevel;
  school?: string;
  campus?: 'CS1' | 'CS2';
  courseId?: string;
  selectedSubjects?: string[];
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  siblingCount?: number;
  estimatedMonthlyFee?: number;
  estimatedTotalFee?: number;
  preferredTestSlot?: string;
  peConflictNote?: string;
  note?: string;
  referralCode?: string;
  utmSource?: string;
  utmCampaign?: string;
  diagnosticSummary?: string;
  turnstileToken?: string;
}): Promise<{
  ok: boolean;
  lead: import('../types').UnifiedLeadRecord;
  trackingCode: string;
  deduplicated?: boolean;
}> {
  return apiRequest('/api/v1/public/register-unified', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateUnifiedLeadStep2(
  trackingCode: string,
  payload: {
    phoneLast4: string;
    school?: string;
    preferredTestSlot?: string;
    peConflictNote?: string;
    note?: string;
    studentName?: string;
  },
): Promise<{ ok: boolean; lead: import('../types').UnifiedLeadRecord }> {
  return apiRequest(`/api/v1/public/register-unified/${encodeURIComponent(trackingCode)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateTrialLeadStatus(
  leadId: string,
  patch: {
    status?: TrialLeadStatus | import('../types').UnifiedLeadStatus;
    staffNote?: string;
    convertToStudent?: boolean;
  },
): Promise<{ lead: TrialLeadRecord; student?: Student }> {
  return apiRequest(`/api/v1/leads/${encodeURIComponent(leadId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function createMakeupClassRequest(payload: {
  studentId: string;
  absenceDate: string;
  makeupDate: string;
  makeupShift?: string;
  reason: 'TRUNG_THE_DUC' | 'BAN_VIEC_GIA_DINH' | 'SUC_KHOE' | 'KHAC';
  note?: string;
}): Promise<{ request: MakeupClassRequest }> {
  return apiRequest('/api/v1/makeup-requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateMakeupClassRequest(
  requestId: string,
  patch: {
    status?: MakeupRequestStatus;
    assignedRoom?: string;
    assignedTeacherName?: string;
  },
): Promise<{ request: MakeupClassRequest }> {
  return apiRequest(`/api/v1/makeup-requests/${encodeURIComponent(requestId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function toggleDailyStudyChecklist(payload: {
  id?: string;
  studentId: string;
  date?: string;
  subject?: string;
  taskTitle?: string;
  studentDone?: boolean;
  teacherVerified?: boolean;
  teacherNote?: string;
}): Promise<{ item: DailyStudyChecklistItem }> {
  return apiRequest('/api/v1/study-checklists/toggle', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitTeacherQuickReviewBatch(payload: {
  date?: string;
  shiftLabel?: string;
  subject?: string;
  entries: Array<{ studentId: string; mark: QuickReviewMark; note?: string }>;
}): Promise<{ ok: boolean; savedCount: number; date: string }> {
  return apiRequest('/api/v1/teacher/quick-review-batch', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ============================================================
// CIRCULAR 22 SCHOOL GRADEBOOK SYNC, RECONCILIATION & EXCEL IMPORT
// ============================================================

export interface UploadSchoolReportResponse {
  status: 'SYNCED' | 'NAME_MISMATCH' | 'NEEDS_MANUAL_REVIEW';
  updatedCount?: number;
  conflictCount?: number;
  interventionsCreated?: InterventionAlertRecord[];
  conflicts?: Array<{ subjectCode: SchoolSubjectCode; summary: string }>;
  evidenceImageUrl?: string;
  evidenceR2Key?: string;
  pendingUpload?: PendingGradebookUploadRecord;
  message?: string;
}

export async function uploadSchoolReportImage(payload: {
  studentId: string;
  academicYear?: string;
  semester?: SchoolScoreSemester;
  imageBase64?: string;
  mimeType?: string;
  ocrText?: string;
  existingEvidenceUrl?: string;
  existingEvidenceKey?: string;
  confirmNameMismatch?: boolean;
}): Promise<UploadSchoolReportResponse> {
  return apiRequest('/api/scores/upload-school-report', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function saveSchoolGradebookBatch(payload: {
  entries: Array<{
    studentId: string;
    academicYear?: string;
    semester: SchoolScoreSemester;
    subjectCode: SchoolSubjectCode;
    dgtx: Array<string | number | null>;
    gkVal: string | number | null;
    ckVal: string | number | null;
  }>;
}): Promise<{
  savedCount: number;
  interventionsCreated: InterventionAlertRecord[];
  records: SchoolScoreRecord[];
}> {
  return apiRequest('/api/v1/scores/school-gradebook/batch', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function reconcileSchoolScoreRecord(
  scoreId: string,
  payload: {
    action: 'CONFIRM_SCHOOL_OCR' | 'MANUAL_OVERRIDE';
    dgtx?: Array<string | number | null>;
    gkVal?: string | number | null;
    ckVal?: string | number | null;
    assignToTraBai?: boolean;
  },
): Promise<{
  ok: boolean;
  record: SchoolScoreRecord;
  intervention?: InterventionAlertRecord | null;
}> {
  return apiRequest(`/api/v1/scores/school-gradebook/${encodeURIComponent(scoreId)}/reconcile`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function importExcelGradebookSheets(payload: {
  sheets: ParsedExcelSheetInput[];
  academicYear?: string;
  semester?: SchoolScoreSemester;
}): Promise<{
  importedRows: number;
  studentsMatched: number;
  studentsCreated: number;
  interventionsTriggered: number;
  sheetsProcessed: string[];
  summary: string;
}> {
  return apiRequest('/api/v1/scores/import-excel', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateInterventionAlertStatus(
  alertId: string,
  patch: {
    status?: InterventionAlertStatus;
    assignedTeacherId?: string;
    assignedTeacherName?: string;
    note?: string;
  },
): Promise<{ ok: boolean; alert: InterventionAlertRecord }> {
  return apiRequest(`/api/v1/scores/interventions/${encodeURIComponent(alertId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

// ============================================================
// MASTER CMS: DYNAMIC PRICING RULES, KV TOKENS & LESSON PREPS
// ============================================================

export async function fetchDynamicTokens(): Promise<{
  tokens: DynamicTokensPayload;
  pricingRules: PricingRulesConfig;
}> {
  return apiRequest('/api/v1/dynamic-tokens');
}

export async function savePricingRulesAndCourses(payload: {
  pricingRules: Partial<PricingRulesConfig>;
  courses?: Array<{
    id: string;
    monthlyPrice?: number;
    title?: string;
    maxGroupSize?: number;
    unitLabel?: string;
    isActive?: boolean;
  }>;
}): Promise<{
  ok: boolean;
  pricingRules: PricingRulesConfig;
  courses: CoursePackage[];
  dynamicTokens: DynamicTokensPayload;
  stateVersion?: number;
}> {
  return apiRequest('/api/v1/pricing-rules', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchCoursePackages(): Promise<{
  ok: boolean;
  courses: CoursePackage[];
  dynamicTokens: DynamicTokensPayload;
  stateVersion?: number;
}> {
  return apiRequest('/api/v1/courses');
}

export async function createCoursePackage(
  payload: Omit<CoursePackage, 'id'> & { id?: string },
): Promise<{
  ok: boolean;
  course: CoursePackage;
  courses: CoursePackage[];
  dynamicTokens: DynamicTokensPayload;
  stateVersion?: number;
}> {
  return apiRequest('/api/v1/courses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCoursePackage(
  id: string,
  patch: Omit<Partial<CoursePackage>, 'boardingAddonPrice' | 'shuttleAddonPrice' | 'courseKey'> & {
    boardingAddonPrice?: number | null;
    shuttleAddonPrice?: number | null;
    courseKey?: CoursePackage['courseKey'] | '' | null;
  },
): Promise<{
  ok: boolean;
  course: CoursePackage;
  courses: CoursePackage[];
  dynamicTokens: DynamicTokensPayload;
  stateVersion?: number;
}> {
  return apiRequest(`/api/v1/courses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function deleteCoursePackage(id: string): Promise<{
  ok: boolean;
  deleted: CoursePackage;
  courses: CoursePackage[];
  dynamicTokens: DynamicTokensPayload;
  stateVersion?: number;
}> {
  return apiRequest(`/api/v1/courses/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function restoreDefaultCoursePackages(): Promise<{
  ok: boolean;
  restoredCount: number;
  restored: CoursePackage[];
  courses: CoursePackage[];
  dynamicTokens: DynamicTokensPayload;
  stateVersion?: number;
}> {
  return apiRequest('/api/v1/courses/restore-defaults', {
    method: 'POST',
  });
}

export interface BrandGalleryInventoryItem {
  key: string;
  set: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  fileName: string;
  url: string;
  sizeBytes: number;
  uploadedAt: string;
}

export async function fetchBrandGalleryInventory(): Promise<{
  ok: boolean;
  storage: 'R2' | 'LOCAL' | 'NONE';
  items: BrandGalleryInventoryItem[];
  totalCount: number;
}> {
  return apiRequest('/api/admin/media/brand-gallery');
}

export async function uploadBrandGalleryImage(payload: {
  r2Key: string;
  imageBase64: string;
  mimeType?: string;
  articleId?: string;
}): Promise<{
  ok: boolean;
  url: string;
  versionedUrl: string;
  key: string;
  mimeType: string;
  sizeBytes: number;
  storage: 'R2' | 'LOCAL';
  updatedArticleId?: string;
}> {
  return apiRequest('/api/admin/media/upload', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createLessonPrep(payload: {
  title: string;
  grade: number;
  subject: string;
  schoolTag: string;
  weekNumber?: number;
  summary: string;
  keyTakeaways?: string[];
  isPublished?: boolean;
  r2FileKey?: string;
  fileUrl?: string;
}): Promise<{ ok: boolean; item: LessonPrepRecord; dynamicTokens: DynamicTokensPayload }> {
  return apiRequest('/api/v1/lesson-preps', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateLessonPrep(
  id: string,
  patch: Partial<LessonPrepRecord>,
): Promise<{ ok: boolean; item: LessonPrepRecord; dynamicTokens: DynamicTokensPayload }> {
  return apiRequest(`/api/v1/lesson-preps/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function deleteLessonPrep(
  id: string,
): Promise<{ ok: boolean; deleted: boolean; dynamicTokens: DynamicTokensPayload }> {
  return apiRequest(`/api/v1/lesson-preps/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function downloadProtectedLibraryItem(
  kind: 'lesson-preps' | 'exams',
  id: string,
  fallbackFileName: string,
): Promise<void> {
  const headers: Record<string, string> = {};
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  const res = await fetch(`/api/v1/library/${kind}/${encodeURIComponent(id)}/download`, { headers });
  if (res.status === 401) {
    notifySessionExpired('Vui lòng đăng nhập tài khoản Học viên/Phụ huynh để tải tài liệu chi tiết.');
    throw new SessionExpiredError('Vui lòng đăng nhập tài khoản Học viên/Phụ huynh để tải tài liệu chi tiết.');
  }
  if (!res.ok) {
    throw new Error('Không thể tải tài liệu học tập lúc này.');
  }
  const blob = await res.blob();
  const disp = res.headers.get('content-disposition') || '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || fallbackFileName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ============================================================
// CIRCULAR 22/2021 UPGRADE API HELPERS
// ============================================================

export interface OcrParsedSubjectPreview {
  subject_code: string;
  eval_type: 'SCORE' | 'COMMENT';
  tx_scores: number[];
  gk_score: number | null;
  ck_score: number | null;
  tbm_score: number | null;
  dgtx_marks?: string[];
  gk_mark?: string | null;
  ck_mark?: string | null;
  tbm_mark?: string | null;
  comment_rating: string | null;
  confidence: number;
}

export interface ScoreOcrParseResponse {
  ok: boolean;
  status?: string;
  error?: string;
  provider?: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'STRUCTURED_TEXT';
  student_name?: string;
  school_class?: string;
  school_year?: string;
  semester?: 'HK1' | 'HK2';
  confidence_overall?: number;
  subjects?: OcrParsedSubjectPreview[];
  evidenceImageUrl?: string;
  evidenceR2Key?: string;
}

export interface ExcelPreviewSheetItem {
  sheetName: string;
  inferredCenterClass: string;
  detectedSubjects: Array<{ code: string; name: string }>;
  totalRows: number;
  studentsMatched: number;
  studentsNew: number;
  scoreEntriesCount: number;
  warnings: string[];
  sampleRows: Array<{
    studentName: string;
    schoolClass: string;
    school: string;
    status: 'MATCHED' | 'NEW';
    subjectSummary: string;
  }>;
}

export interface ExcelTwoStepResponse {
  mode: 'preview' | 'commit';
  academicYear?: string;
  semester?: 'HK1' | 'HK2';
  totalSheets?: number;
  totalScoreEntries?: number;
  studentsMatched: number;
  studentsCreated: number;
  warnings?: string[];
  sheets?: ExcelPreviewSheetItem[];
  importedRows?: number;
  interventionsTriggered?: number;
  sheetsProcessed?: string[];
  summary?: string;
}

export async function saveAdminScoresGrid(payload: {
  entries: Array<{
    studentId: string;
    academicYear?: string;
    semester: 'HK1' | 'HK2';
    subjectCode: string;
    dgtx: Array<string | number | null>;
    gkVal: string | number | null;
    ckVal: string | number | null;
    teacherNote?: string;
  }>;
}): Promise<{
  savedCount: number;
  interventionsCreated: InterventionAlertRecord[];
  records: SchoolScoreRecord[];
}> {
  return apiRequest('/api/admin/scores/grid-save', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitManualScoreEntry(payload: {
  studentId: string;
  academicYear?: string;
  semester: 'HK1' | 'HK2';
  sourcePriority?: 'TEACHER_MANUAL' | 'SCHOOL_OCR';
  evidenceR2Key?: string;
  evidenceImageUrl?: string;
  entries: Array<{
    subjectCode: string;
    dgtx?: Array<string | number | null>;
    gkVal?: string | number | null;
    ckVal?: string | number | null;
    teacherNote?: string;
  }>;
}): Promise<{
  savedCount: number;
  verificationStatus: 'VERIFIED' | 'PENDING_VERIFY';
  interventionsCreated: InterventionAlertRecord[];
  records: SchoolScoreRecord[];
}> {
  return apiRequest('/api/scores/entry', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function verifyPendingScoreRecord(
  scoreId: string,
  teacherNote?: string,
): Promise<{ ok: boolean; record: SchoolScoreRecord }> {
  return apiRequest(`/api/admin/scores/${encodeURIComponent(scoreId)}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ teacherNote }),
  });
}

export async function importAdminExcelScoresTwoStep(payload: {
  mode: 'preview' | 'commit';
  sheets: Array<{
    sheetName: string;
    rows: Array<Array<string | number | null | undefined>>;
  }>;
  academicYear?: string;
  semester?: 'HK1' | 'HK2';
}): Promise<ExcelTwoStepResponse> {
  return apiRequest('/api/admin/scores/import-excel', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function parseSchoolScoreOcrPreview(payload: {
  studentId?: string;
  academicYear?: string;
  semester?: 'HK1' | 'HK2';
  imageBase64?: string;
  mimeType?: string;
  ocrText?: string;
}): Promise<ScoreOcrParseResponse> {
  return apiRequest('/api/scores/ocr-parse', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function commitGradebookUploadSession(payload: {
  studentId: string;
  academicYear?: string;
  semester: 'HK1' | 'HK2';
  ocrProvider: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'STRUCTURED_TEXT' | 'MANUAL_EDIT';
  confidenceOverall?: number;
  evidenceImageUrls?: string[];
  evidenceR2Keys?: string[];
  detectedStudentName?: string | null;
  detectedClass?: string | null;
  detectedAcademicYear?: string | null;
  applyDiscrepanciesImmediately?: boolean;
  entries: Array<{
    subjectCode: string;
    dgtx?: Array<string | number | null>;
    gkVal?: string | number | null;
    ckVal?: string | number | null;
    teacherNote?: string;
  }>;
}): Promise<{
  savedCount: number;
  verificationStatus: 'VERIFIED' | 'PENDING_VERIFY';
  session: GradebookUploadSessionRecord;
  heldDiscrepancySubjects: SchoolSubjectCode[];
  interventionsCreated: InterventionAlertRecord[];
  records: SchoolScoreRecord[];
  message: string;
}> {
  return apiRequest('/api/scores/upload-session', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function resolveGradebookUploadSession(
  sessionId: string,
  payload: {
    action: 'ACCEPT_NEW_SESSION' | 'KEEP_PREVIOUS_SESSION';
    resolutionNote?: string;
  },
): Promise<{
  ok: boolean;
  session: GradebookUploadSessionRecord;
  updatedScores: SchoolScoreRecord[];
}> {
  return apiRequest(`/api/admin/scores/upload-sessions/${encodeURIComponent(sessionId)}/resolve`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// ============================================================
// LAZY ARTICLE FETCHERS (IN-MEMORY CACHE FOR SLIM BOOTSTRAP)
// ============================================================

const articleDetailCache = new Map<string, EditorialArticle>();
let articleSummariesCache: { articles: EditorialArticle[]; total: number } | null = null;

export async function fetchArticleBySlug(slug: string): Promise<EditorialArticle> {
  const key = slug.trim();
  const cached = articleDetailCache.get(key);
  if (cached && cached.contentHtml && !cached.isSummaryOnly) {
    return cached;
  }
  const res = await apiRequest<{ article: EditorialArticle }>(
    `/api/articles/${encodeURIComponent(key)}`,
  );
  if (!res?.article) {
    throw new Error('Không tìm thấy nội dung bài viết.');
  }
  const fullArticle: EditorialArticle = { ...res.article, isSummaryOnly: false };
  articleDetailCache.set(key, fullArticle);
  if (fullArticle.slug && fullArticle.slug !== key) {
    articleDetailCache.set(fullArticle.slug, fullArticle);
  }
  return fullArticle;
}

export async function fetchArticleSummaries(): Promise<{
  articles: EditorialArticle[];
  total: number;
}> {
  if (articleSummariesCache) {
    return articleSummariesCache;
  }
  const res = await apiRequest<{ articles: EditorialArticle[]; total: number }>(
    '/api/articles?summary=1',
  );
  const result = {
    articles: Array.isArray(res?.articles) ? res.articles : [],
    total: typeof res?.total === 'number' ? res.total : 0,
  };
  if (result.articles.length > 0) {
    articleSummariesCache = result;
  }
  return result;
}





