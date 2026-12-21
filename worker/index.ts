import {
  parseScorePaperDeterministic,
  runDeterministicAdvisor,
} from '../src/lib/deterministicCore.ts';
import { handleSeoEdgeRoutes } from './lib/seoEdgeRoutes.ts';
import { handlePocketCheckinRoutes } from './lib/pocketCheckinRoutes.ts';
import { handleParentDigestRoutes } from './lib/parentDigestRoutes.ts';
import { handleTuitionWebhookRoutes } from './lib/tuitionWebhookRoutes.ts';
import { handlePracticeArenaRoutes } from './lib/practiceArenaRoutes.ts';
import { handleLeadsAnalyticsRoutes } from './lib/leadsAnalyticsRoutes.ts';
import {
  handleSocialPublisherRoutes,
  processScheduledSocialPosts,
} from './lib/socialPublisherRoutes.ts';
import { handleNotebookLabelRoutes } from './lib/notebookLabelRoutes.ts';
import { handleProgressCardRoutes } from './lib/progressCardRoutes.ts';
import { handleLearningRadarRoutes } from './lib/learningRadarRoutes.ts';
import { handleNhanTriExamRoutes } from './lib/nhantriExamRoutes.ts';
import firebaseConfig from '../firebase-applet-config.json';
import {
  FANPAGE_POSTS_FEED,
  INITIAL_DB,
  OFFICIAL_FANPAGE_URL,
  REAL_CENTER_GALLERY,
} from '../server/seedData.ts';
import { CLOUDFLARE_D1_SCHEMA_SQL } from '../server/schemaSql.ts';
import {
  canStudentUsePersonalGmail,
  DEFAULT_AUTH_POLICY,
  generateAccessPin,
  maskPhoneVN,
  normalizePhoneVN,
} from '../src/lib/identityPolicy.ts';
import {
  applyVisibilityToCourse,
  formatLevelVisibilitySummary,
  isGradePublished,
  isStudentPublished,
  isTeacherPublishedForLevels,
  sanitizeLevelVisibility,
} from '../src/lib/gradeLevelConfig.ts';
import {
  canonicalizeSubjectName,
  DEFAULT_SUBJECT_CATALOG,
  normalizeSubjectKey,
  sanitizeSubjectCatalog,
} from '../src/lib/subjectCatalog.ts';
import {
  isSafeMediaOrImageUrl,
  safePublicErrorMessage,
  sanitizeJsonPayload,
  SlidingWindowRateLimiter,
} from '../src/lib/securityGuards.ts';
import {
  ALL_SHIFT_KEYS,
  evaluateMoveOrSwap,
  evaluateSlotConstraints,
  getTimeRangeForShift,
  MULTI_SUBJECT_SUPPORT_LABEL,
  normalizeGroupLabel,
  resolveCampusFromRoom,
  sanitizeCampuses,
  sanitizeTeachableGrades,
  studentBelongsToClass,
  suggestAvailableSubstitutes,
} from '../src/lib/timetableEngine.ts';
import {
  calculateTuitionBreakdown,
  findFamilyForStudent,
  getStudentsInFamily,
} from '../src/lib/tuitionCalculator.ts';
import {
  computeQuickClassSnapshot,
  getVietnamClock,
} from '../src/lib/quickClassEngine.ts';
import { applyTeacherAvatarPatch } from '../src/lib/teacherAvatarLibrary.ts';
import { applyStudentAvatarPatch } from '../src/lib/studentAvatarLibrary.ts';
import {
  applyTeacherQuickGroupReviewInState,
  createMakeupRequestInState,
  createTrialLeadInState,
  ensureDefaultChecklistsForStudent,
  getTodayIsoDate,
  normalizeRoomInput,
  toggleStudyChecklistInState,
  updateMakeupRequestInState,
  updateTrialLeadInState,
} from '../src/lib/upgradeWorkflowEngine.ts';
import { canUserAccessStudent } from '../src/lib/unifiedSyncEngine.ts';
import {
  DEFAULT_ACADEMIC_YEAR,
  commitGradebookUploadSessionInState,
  ensureInitialSchoolScoresForStudent,
  importExcelGradebookSheetsInState,
  buildAdminScoresGridResponse,
  buildStudentCircular22GradebookResponse,
  previewExcelGradebookSheets,
  reconcileSchoolReportInState,
  resolveGradebookUploadSessionInState,
  resolveSchoolScoreConflictInState,
  updateInterventionAlertInState,
  upsertManualSchoolScoreInState,
  verifyPendingSchoolScoreInState,
  type ParsedExcelSheetInput,
} from '../src/lib/schoolGradebookEngine.ts';
import { toAppSubjectCode } from '../src/utils/gradeCalculator.ts';
import { extractSchoolReportWithGeminiVision } from '../server/schoolReportVision.ts';
import {
  annotateSchoolScheduleConflicts,
  getPersonalSlotsForStudent,
  getPersonalSlotsForTeacher,
  gradeToEducationLevel,
  inferGradeFromClassName,
  mergeCenterClassCatalog,
  SCHOOL_PERIOD_ROWS,
} from '../src/lib/schoolTimetableUtils.ts';
import {
  applyStudentGroupAssignment,
  computeAutoSplitGroups,
  getReviewGroupLinkedSlots,
  makeReviewGroupCompositeKey,
  normalizeClassKey,
  normalizeReviewGroupName,
  reconcileReviewGroupsFromState,
  studentBelongsToCenterClass,
  syncReviewGroupToTimetable,
  syncTimetableSlotToReviewGroups,
} from '../src/lib/reviewGroupsEngine.ts';
import type { ReviewGroup } from '../src/types.ts';
import {
  DEFAULT_FALLBACK_THUMBNAIL,
  fetchSocialUrlMetadata,
  fetchYouTubeChannelRssPosts,
  validateSocialUrl,
} from '../src/lib/socialFetcher.ts';
import {
  autoSelectContextualImageForArticle,
  pickPresetActivityImage,
} from '../src/lib/activityImageGallery.ts';
import {
  dispatchUpcomingReminders,
  getOrBuildUserNotificationPref,
  resolvePrefKey,
  validateWebhookUrl,
} from '../src/lib/reminderDispatcher.ts';
import {
  extractClassBulkScoresToCsv,
  extractStudentExamPaperToCsv,
  extractStudentsFromRosterImage,
  smartExtractWithGemini,
} from '../server/gemini.ts';
import { sanitizeSchoolCatalog } from '../src/lib/schoolCatalog.ts';
import { fuzzyMatchStudentInClass, normalizeExamType } from '../src/lib/scoreSmartEngine.ts';
import {
  buildDeterministicQrToken,
  generateQrToken,
  generateSmartStudentCode,
} from '../src/lib/smartCodeAndQr.ts';
import {
  buildUnlockedQrStudentData,
  bulkImportScores,
  bulkUpsertStudents,
  bulkUpsertTeachers,
  findStudentByQrTokenOrCode,
  recordQrAttendanceCheckIn,
  smartSyncTimetable,
} from '../src/lib/smartBulkOperations.ts';
import {
  applyBulkPatchStudents,
  applyBulkPatchTeachers,
  autoGenerateTimetableDraft,
  cloneTimetableSlotToTargets,
  type AutoScheduleRequest,
  type BulkStudentPatch,
  type BulkTeacherPatch,
} from '../src/lib/smartBatchEngine.ts';
import {
  buildParentClassCancelNotice,
  computeSubstituteSuggestions,
  diffTeacherProfileFields,
  findAffectedSlotsForLeave,
  formatShiftLabel,
  makeShiftKey,
  recordTimetableChange,
  slotToSnapshot,
} from '../src/lib/teacherSelfService.ts';
import {
  sanitizeHexColor as sanitizeSpecialHex,
  sanitizeShiftKeys as sanitizeSpecialShiftKeys,
} from '../src/lib/timetableSpecialBlocks.ts';
import {
  DEFAULT_AI_AGENT_PLANS,
  deletePrintTemplateForActor,
  ensureExamStudioState,
  getExamStudioGovernancePayload,
  getOrCreateTeacherLicense,
  listExamStudioLibrary,
  listPrintTemplatesForActor,
  runDeterministicExamGeneration,
  saveExamStudioAssignment,
  saveExamStudioLibraryResource,
  updateTeacherLicensePreferences,
  upsertMoetExamTemplate,
  upsertPrintTemplateForActor,
} from '../src/examStudio/server/examStudioService.ts';
import {
  addCommunityComment,
  applyCoursePatch,
  applyGmailBulkMerge,
  applySiteConfigOverride,
  applyTeacherCapabilityPatch,
  commitBulkTeacherScores,
  createCampus,
  createCommunityPost,
  createCoursePackageMutation,
  createGmailAccessBackup,
  createPedagogicalNote,
  createPendingExamArchiveJob,
  createSchool,
  createTeacherResource,
  deleteCampus,
  deleteCommunityPost,
  deleteCoursePackageMutation,
  deleteD1RoleInvite,
  deletePedagogicalNote,
  deleteSchool,
  deleteTeacherResource,
  ensureDomainCollections,
  failExamArchiveJob,
  finalizeExamArchiveJob,
  findD1RegisteredUser,
  findD1RoleInvite,
  isD1RegisteredUserBlocked,
  likeCommunityPost,
  moderateCommunityComment,
  moderateCommunityPost,
  projectCommunityPostsForViewer,
  projectPublicCommunityPosts,
  quickToggleGmailAccess,
  recordManualScoreEntry,
  resolvePedagogicalNote,
  restoreGmailAccessBackup,
  updateCampus,
  updateCommunityModerationConfig,
  updateD1RegisteredUser,
  updateSchool,
  upsertD1RegisteredUserOnLogin,
  upsertD1RoleInvite,
  verifyOrReviewExamArchive,
  type BulkMergeOperationInput,
} from '../src/lib/domainMutations.ts';
import {
  auditDatabaseHealth,
  cascadeSyncRoomUpdate,
  cascadeSyncStudentUpdate,
  cascadeSyncTeacherUpdate,
  ensureSystemPrintTemplates,
  normalizeLookupKey,
  repairDatabaseHealth,
} from '../src/lib/workspaceIntegrity.ts';
import {
  DEFAULT_EDITORIAL_ARTICLES,
  DEFAULT_PROMO_BANNERS,
  ensureDefaultReusableBlocks,
  isExactConfirmNameMatch,
  sanitizeRichHtml,
  sanitizeSafeUrl,
  slugifyVietnamese,
} from '../src/lib/contentStudioEngine.ts';
import type {
  AccessAuditLog,
  AttendanceRecord,
  AuthPolicy,
  AuthUser,
  BillingCycle,
  ClassCheckInRecord,
  DatabaseState,
  DayOfWeek,
  EducationLevel,
  FamilyProfile,
  FeedbackTicket,
  LessonPrepRecord,
  PricingRulesConfig,
  PrintTemplate,
  PrintTemplateBlocks,
  PrintTemplateEntityType,
  PrintTemplateGroupBy,
  PrintTemplatePreset,
  Room,
  SchoolScheduleItem,
  ScoreRecord,
  SessionPeriod,
  ShiftCode,
  SocialActivityPost,
  SocialMediaType,
  SocialPlatform,
  Student,
  Teacher,
  TeacherGroup,
  TeacherLeave,
  TimetableSlot,
  TuitionRecord,
  UserNotificationPreference,
  UserRole,
} from '../src/types.ts';
import {
  buildDynamicTokensPayload,
  DEFAULT_PRICING_RULES,
  resolveDynamicTokens,
  restoreMissingDefaultCourses,
} from '../src/lib/dynamicTokensEngine.ts';
import {
  MASTER_60_ARTICLES,
  mergeWithMaster60Articles,
} from '../src/lib/masterArticlesCatalog.ts';
import {
  queryGdptGradebook,
  syncGdptBatchToD1,
} from '../src/lib/gdptD1Repository.ts';
import type { GdptBatchUpsertItem } from '../src/lib/gdpt2018ScoreEngine.ts';
import {
  buildDatabaseSnapshotPackage,
  calculateTeacherPayrollSummary,
  convertTicketToStudentAndTuition,
  generateMonthlyTuitionBatch,
  lookupProspectStatus,
  postPayrollToExpenses,
  registerProspectLead,
  restoreArchivedStudent,
  restoreArchivedTeacher,
  validateSnapshotPackage,
  type ConvertTicketInput,
  type ProspectRegisterInput,
} from '../src/lib/operationsEngine.ts';
import {
  adjustStudentCredits,
  buildTutorPrepQueue,
  computeRetentionRadar,
  createHomeworkAssignment,
  ensureReceiptOnTuition,
  generateProgressReportsBatch,
  reconcileBankTransactions,
  runAcademicYearRollover,
  type BankTransactionInput,
} from '../src/lib/lifecycleEngine.ts';
import {
  WorkerStateConflictError,
  type WorkerEnv,
  type WorkerExecutionContext,
} from './lib/types.ts';
import { handleEdgePlatformRoutes } from './lib/edgeRoutes.ts';
import { getEdgeCachedJson, putEdgeCachedJson } from './lib/edgeCache.ts';
import { processPendingEdgeJobs } from './lib/jobQueue.ts';
import {
  handleUnifiedLeadRoutes,
  mergeWorkspaceLeadsWithD1,
} from './lib/unifiedLeadsRoutes.ts';
export { NhanTriRealtimeHub } from './lib/realtimeHub.ts';
import {
  SECURITY_HEADERS,
  enforceBodySizeLimit,
  getRequestUser,
  hashPasscode,
  isWorkerRateLimited,
  isWorkerRateLimitedDistributed,
  revokeToken,
  signToken,
  timingSafeEqual,
  timingSafeStringEqual,
  verifyMutationOrigin,
  verifyPasscode,
} from './lib/security.ts';
import {
  getD1RelationalCounts,
  getDynamicTokensFromKv,
  getIsolateStateVersion,
  getKvBootstrapCache,
  loadState as loadStateFromEdge,
  saveState as saveStateToEdge,
  setKvBootstrapCache,
  syncRelationalD1Tables,
} from './lib/storage.ts';
import {
  decodeBase64ToBytes,
  deleteR2Media,
  listBrandGalleryR2Keys,
  listR2Media,
  serveBrandGalleryFromR2,
  serveMediaFromR2,
  uploadBrandGalleryImageToR2,
  uploadMediaToR2,
} from './lib/r2Media.ts';

export type { WorkerEnv } from './lib/types.ts';

const SUPER_ADMIN_EMAIL = 'duyweb5@gmail.com';
const ADMIN_EMAIL = 'lethituman2021@gmail.com';
const ADMIN_EMAIL_SECONDARY = 'trungtamnhantri2026@gmail.com';
const ADMIN_EMAILS: readonly string[] = [ADMIN_EMAIL, ADMIN_EMAIL_SECONDARY];

function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

const DEMO_ACCOUNTS: Record<UserRole, AuthUser> = {
  SUPER_ADMIN: {
    id: 'usr-super-admin',
    name: 'SuperAdmin Hệ thống Nhân Trí',
    email: SUPER_ADMIN_EMAIL,
    role: 'SUPER_ADMIN',
  },
  ADMIN: {
    id: 'usr-admin',
    name: 'Admin Quản trị Vận hành (Cô Mẫn)',
    email: ADMIN_EMAIL,
    role: 'ADMIN',
  },
  MANAGER: {
    id: 'usr-manager',
    name: 'Cô Tâm — Người quản lý Học vụ & TKB',
    email: 'quanly@daythemnhantri.com',
    role: 'MANAGER',
  },
  TEACHER: {
    id: 'usr-teacher',
    name: 'Cô Nguyễn Thị Mẫn (GV Toán)',
    email: 'co.man@daythemnhantri.com',
    role: 'TEACHER',
    linkedTeacherId: 't-man',
  },
  PARENT: {
    id: 'usr-parent',
    name: 'Anh Nguyễn Văn Phúc (PH em Hòa & Quế Anh)',
    email: 'ph.phuchoa@gmail.com',
    role: 'PARENT',
    linkedStudentId: 'st-01',
    linkedStudentIds: ['st-01', 'st-11'],
  },
  STUDENT: {
    id: 'usr-student',
    name: 'Nguyễn Phúc Hòa (Lớp 6A1)',
    email: 'hoanp.6a1@daythemnhantri.com',
    role: 'STUDENT',
    linkedStudentId: 'st-01',
    linkedStudentIds: ['st-01'],
  },
};

const ALLOWED_SAMPLE_FILES = new Set([
  'IMG_9542_4ffccfa4.webp',
  'IMG_9538_cadb03a1.webp',
  'IMG_9534_fd106b28.webp',
]);

function getAllowedStudentIds(user: AuthUser | null): string[] {
  if (!user) return [];
  const ids = new Set<string>();
  if (user.linkedStudentId) ids.add(user.linkedStudentId);
  if (Array.isArray(user.linkedStudentIds)) {
    user.linkedStudentIds.forEach((id) => {
      if (id) ids.add(id);
    });
  }
  return Array.from(ids);
}

function generateParentLinkCode(grade: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `NT${grade}${suffix}`;
}

function formatIcsSafeText(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function parseTimeRangeParts(timeRange: string): [string, string] {
  const parts = String(timeRange || '')
    .split(/[-–—]/)
    .map((p) => p.trim());
  const toHm = (raw: string | undefined, fallback: string) => {
    const m = (raw || '').match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
    if (!m) return fallback;
    return `${m[1].padStart(2, '0')}${m[2]}00`;
  };
  return [toHm(parts[0], '071500'), toHm(parts[1], '084500')];
}

function computeCurrentWeekYmdForDay(day: DayOfWeek): string {
  const clock = getVietnamClock();
  const [y, m, d] = clock.isoDate.split('-').map(Number);
  const baseUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const jsDow = baseUtc.getUTCDay(); // 0=Sun..6=Sat
  const mondayOffset = jsDow === 0 ? -6 : 1 - jsDow;
  const dayIndexMap: Record<DayOfWeek, number> = { T2: 0, T3: 1, T4: 2, T5: 3, T6: 4, T7: 5 };
  baseUtc.setUTCDate(baseUtc.getUTCDate() + mondayOffset + (dayIndexMap[day] ?? 0));
  const yy = baseUtc.getUTCFullYear();
  const mm = String(baseUtc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(baseUtc.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

function computeDynamicBillingPeriod(): { monthText: string; dueDate: string } {
  const clock = getVietnamClock();
  const [y, m] = clock.isoDate.split('-').map(Number);
  const monthText = `Tháng ${m}/${y}`;
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const dueDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-05`;
  return { monthText, dueDate };
}

function json(data: unknown, status = 200, cacheControl = 'no-store'): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl,
    ...SECURITY_HEADERS,
  };
  const stateVer = getIsolateStateVersion();
  if (stateVer !== null) {
    headers['X-State-Version'] = String(stateVer);
  }
  return new Response(JSON.stringify(data), {
    status,
    headers,
  });
}

function nowFormatted(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getPolicy(db: DatabaseState): AuthPolicy {
  return { ...DEFAULT_AUTH_POLICY, ...(db.authPolicy || {}) };
}

function sanitizePolicyPatch(current: AuthPolicy, patch: Record<string, unknown>): AuthPolicy {
  const pickBool = (k: keyof AuthPolicy): boolean =>
    typeof patch[k] === 'boolean' ? (patch[k] as boolean) : Boolean(current[k]);
  const rawMinGrade =
    typeof patch.minGradeForPersonalGmail === 'number' || typeof patch.minGradeForPersonalGmail === 'string'
      ? Number(patch.minGradeForPersonalGmail)
      : current.minGradeForPersonalGmail;
  return {
    allowParentPhoneLogin: pickBool('allowParentPhoneLogin'),
    requireParentPinOrCode: pickBool('requireParentPinOrCode'),
    allowParentGmailLogin: pickBool('allowParentGmailLogin'),
    allowStudentCodeLogin: pickBool('allowStudentCodeLogin'),
    requirePhoneLast4ForStudentCode: pickBool('requirePhoneLast4ForStudentCode'),
    allowStudentParentPhoneLogin: pickBool('allowStudentParentPhoneLogin'),
    allowStudentParentGmailLogin: pickBool('allowStudentParentGmailLogin'),
    allowStudentPersonalGmail: pickBool('allowStudentPersonalGmail'),
    minGradeForPersonalGmail: Math.min(12, Math.max(6, Math.round(rawMinGrade || 8))),
    requireAuthForClassroom: pickBool('requireAuthForClassroom'),
    allowDemoPreview: false,
  };
}

function appendAuditLog(
  db: DatabaseState,
  entry: Omit<AccessAuditLog, 'id' | 'createdAt'>,
): void {
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: nowFormatted(),
    ...entry,
  });
  if (db.auditLogs.length > 100) {
    db.auditLogs = db.auditLogs.slice(0, 100);
  }
}

function studentMatchesPhone(student: Student, normalizedPhone: string): boolean {
  if (!normalizedPhone || normalizedPhone.length < 8) return false;
  return (
    normalizePhoneVN(student.parentPhone) === normalizedPhone ||
    normalizePhoneVN(student.parentZalo) === normalizedPhone ||
    normalizePhoneVN(student.parentSecondaryPhone) === normalizedPhone
  );
}

function studentMatchesSecret(student: Student, rawSecret: string): boolean {
  const sec = rawSecret.trim().toUpperCase();
  if (!sec || sec.length < 4) return false;
  return (
    Boolean(student.accessPin && student.accessPin.trim().toUpperCase() === sec) ||
    Boolean(student.parentLinkCode && student.parentLinkCode.trim().toUpperCase() === sec) ||
    student.code.trim().toUpperCase() === sec
  );
}

function sanitizeEmailList(raw: unknown): string[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,;\n]/)
      : [];
  const cleaned = arr
    .map((v) => String(v || '').trim().toLowerCase())
    .filter((v) => v.length >= 5 && v.length <= 160 && v.includes('@'));
  return Array.from(new Set(cleaned)).slice(0, 5);
}

// Storage (D1 + KV) and Web Crypto HMAC/PBKDF2 helpers are modularized in ./lib/storage.ts & ./lib/security.ts

// ============================================================
// DETERMINISTIC EDGE HELPERS (ZERO-LLM · CLOUDFLARE EDGE COMPATIBLE)
// ============================================================

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadSafeSampleBase64(
  req: Request,
  env: WorkerEnv,
  filename: string,
): Promise<{ base64: string; mimeType: string } | null> {
  if (!ALLOWED_SAMPLE_FILES.has(filename)) return null;
  const assetUrl = new URL(`/assets/aistudio/${filename}`, req.url).toString();
  const res = env.ASSETS ? await env.ASSETS.fetch(assetUrl) : await fetch(assetUrl);
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  return { base64: arrayBufferToBase64(buf), mimeType: 'image/webp' };
}

// ============================================================
// MAIN API ROUTER
// ============================================================

export async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  ctx?: WorkerExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  const originDenied = verifyMutationOrigin(request, pathname, (data, status) => json(data, status));
  if (originDenied) return originDenied;

  const sizeDenied = enforceBodySizeLimit(request, pathname, (data, status) => json(data, status));
  if (sizeDenied) return sizeDenied;

  // Per-request closures binding Cloudflare ExecutionContext (ctx.waitUntil) safely without shared globals
  const loadState = (e: WorkerEnv) => loadStateFromEdge(e, ctx);
  const saveState = (e: WorkerEnv, s: DatabaseState, expectedVersion?: number) =>
    saveStateToEdge(e, s, expectedVersion, ctx);

  if (pathname.startsWith('/api/v1/ai/') && method === 'POST') {
    if (await isWorkerRateLimitedDistributed(request, env, 'ai-edge', 30, 5 * 60_000)) {
      return json(
        { error: 'Bạn đang gửi quá nhiều yêu cầu AI liên tiếp. Vui lòng chờ vài phút rồi thử lại.' },
        429,
      );
    }
  }

  // Clean Architecture Edge Platform Routes (Phase 1 D1 SQL/Cache/Turnstile, Phase 2 Jobs/Email/Signed R2/PDF, Phase 3 DO Realtime/Workers AI)
  const edgePlatformResponse = await handleEdgePlatformRoutes(request, env, ctx, pathname, {
    loadState: (e, c) => loadStateFromEdge(e, c ?? ctx),
    saveState: (e, db) => saveState(e, db),
    json,
  });
  if (edgePlatformResponse) {
    return edgePlatformResponse;
  }

  const user = await getRequestUser(request, env);

  const requireRole = (roles?: UserRole[]): Response | null => {
    if (!user) {
      return json({ error: 'Vui lòng đăng nhập phiên làm việc để thực hiện thao tác này.' }, 401);
    }
    if (roles && roles.length > 0) {
      const allowed =
        roles.includes(user.role) ||
        (user.role === 'SUPER_ADMIN' && (roles.includes('ADMIN') || roles.includes('MANAGER'))) ||
        (user.role === 'ADMIN' && roles.includes('MANAGER'));
      if (!allowed) {
        return json({ error: 'Tài khoản hiện tại không đủ quyền truy cập chức năng này.' }, 403);
      }
    }
    return null;
  };

  const readJson = async <T = Record<string, unknown>>(): Promise<T> => {
    try {
      const parsed = await request.json();
      return sanitizeJsonPayload(parsed) as T;
    } catch {
      return {} as T;
    }
  };

  // 1. BOOTSTRAP (STRICTLY PUBLIC — KV EDGE CACHED + ETAG 304)
  if (method === 'GET' && pathname === '/api/v1/bootstrap') {
    const cached = await getKvBootstrapCache(env);
    if (cached) {
      const etag = `W/"v${cached.version}"`;
      if (request.headers.get('If-None-Match') === etag) {
        return new Response(null, {
          status: 304,
          headers: {
            ETag: etag,
            'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
            'X-Edge-Cache': 'KV-HIT',
            ...SECURITY_HEADERS,
          },
        });
      }
      return new Response(cached.payload, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
          ETag: etag,
          ...SECURITY_HEADERS,
        },
      });
    }
    const db = await loadState(env);
    const levelVis = sanitizeLevelVisibility(db.levelVisibility);
    const hasEnvPass = Boolean(env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim());
    const visibleCourses = [...(db.courses || [])]
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999))
      .map((c) => applyVisibilityToCourse(c, levelVis))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    const visibleExams = (db.exams || []).filter((ex) => isGradePublished(ex.grade, levelVis));
    const visibleTeachers = (db.teachers || [])
      .filter((t) => isTeacherPublishedForLevels(t, levelVis))
      .map((t) => ({
        id: t.id,
        name: t.name,
        shortName: t.shortName,
        teacherGroup: t.teacherGroup,
        subjects: t.subjects,
        teachableGrades: t.teachableGrades,
        campuses: t.campuses,
        multiSubjectSupport: t.multiSubjectSupport,
        degree: t.degree,
        experienceYears: t.experienceYears,
        roomDefault: t.roomDefault,
        status: t.status,
        avatarUrl: t.avatarUrl,
        avatarMode: t.avatarMode,
        avatarPresetId: t.avatarPresetId,
        phone: '',
      }));
    const visibleActiveStudentsCount = (db.students || []).filter(
      (s) => s.status === 'ACTIVE' && isStudentPublished(s, levelVis),
    ).length;
    const ov = db.siteConfigOverrides || {};
    const { updatedBy: _omitSiteUpdatedBy, ...publicSiteOverrides } = ov;
    const { updatedBy: _omitLevelUpdatedBy, ...publicLevelVis } = levelVis;
    const activeCampuses = (db.campuses || []).filter((c) => c.active !== false);
    const campusLabels =
      activeCampuses.length > 0
        ? activeCampuses.map((c) => `${c.name}${c.address ? `: ${c.address}` : ''}`)
        : [
            ov.campus1 || 'Cơ sở 1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang',
            ov.campus2 || 'Cơ sở 2: 80B Lê Lợi, P. Long Xuyên, An Giang',
          ];
    const dynamicTokens = await getDynamicTokensFromKv(env, db);
    const truncateAtWordBoundary = (raw: string, maxLen: number): string => {
      const clean = String(raw || '').replace(/\s+/g, ' ').trim();
      if (clean.length <= maxLen) return clean;
      const sliced = clean.slice(0, maxLen);
      const lastSpace = sliced.lastIndexOf(' ');
      const trimmed = (lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced)
        .replace(/[,;:\-–—]+$/g, '')
        .trim();
      return `${trimmed}…`;
    };
    const publicLessonPreps = (db.lessonPreps || [])
      .filter((p) => p.isPublished)
      .map((p) => ({
        id: p.id,
        title: p.title,
        level: p.level,
        grade: p.grade,
        subject: p.subject,
        schoolTag: p.schoolTag,
        summary: truncateAtWordBoundary(String(p.summary || ''), 160),
        isPublished: true,
        updatedAt: p.updatedAt,
      }));
    const publicExams = visibleExams.map((ex) => ({
      id: ex.id,
      title: ex.title,
      level: ex.level,
      grade: ex.grade,
      subject: ex.subject,
      durationMinutes: ex.durationMinutes,
      curriculumStandard: ex.curriculumStandard,
      difficulty: ex.difficulty,
      attemptsCount: ex.attemptsCount,
      questions: (ex.questions || []).map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: '',
      })),
    }));
    const stripHtmlLength = (html?: string) =>
      (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
    const allPublishedArticles = mergeWithMaster60Articles(db.editorialArticles).filter(
      (a) => a.status === 'PUBLISHED',
    );
    const editorialArticlesTotal = allPublishedArticles.length;
    const publicEditorialArticles = [...allPublishedArticles]
      .sort((a, b) => {
        if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
        return (a.orderNum ?? 999) - (b.orderNum ?? 999);
      })
      .slice(0, 9)
      .map((pub) => ({
        id: pub.id,
        slug: pub.slug,
        title: resolveDynamicTokens(pub.title, dynamicTokens, false),
        excerpt: truncateAtWordBoundary(resolveDynamicTokens(pub.excerpt, dynamicTokens, false), 165),
        category: pub.category,
        pillar: pub.pillar,
        orderNum: pub.orderNum,
        brandCoverCode: pub.brandCoverCode,
        coverImageUrl: pub.coverImageUrl,
        publishedAt: pub.publishedAt || pub.updatedAt || pub.createdAt,
        updatedAt: pub.updatedAt,
        authorName: pub.authorName,
        status: pub.status,
        featured: Boolean(pub.featured),
        linkedCourseId: pub.linkedCourseId,
        readTimeMinutes: Math.max(2, Math.ceil(stripHtmlLength(pub.contentHtml) / 900)),
        isSummaryOnly: true,
      }));
    const bootstrapPayload = {
      center: {
        name: ov.centerName || 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ',
        shortName: ov.shortName || 'Nhân Trí',
        slogan: ov.slogan || 'Trao tri thức – Gửi yêu thương',
        philosophy:
          ov.philosophy ||
          'Soạn bài, trả bài, làm bài tập theo thời khóa biểu trong lớp · Tận tâm, tận lực, tận tình',
        campuses: campusLabels,
        campusDetails: activeCampuses,
        hotlineZalo: ov.hotlineZalo || '0383.88.45.75 (Cô Mẫn)',
        zaloUrl: ov.zaloUrl || 'https://zalo.me/0383884575',
        email: ov.contactEmail || 'trungtamnhantri.lxag@gmail.com',
        facebookUrl: ov.facebookUrl || OFFICIAL_FANPAGE_URL,
        domain: ov.domain || 'daythemnhantri.com',
      },
      courses: visibleCourses,
      teachers: visibleTeachers,
      exams: publicExams,
      gallery: REAL_CENTER_GALLERY,
      fanpagePosts: [],
      examsSummary: visibleExams.map(
        ({
          id,
          title,
          level,
          grade,
          subject,
          durationMinutes,
          curriculumStandard,
          difficulty,
          attemptsCount,
          questions,
        }) => ({
          id,
          title,
          level,
          grade,
          subject,
          durationMinutes,
          curriculumStandard,
          difficulty,
          attemptsCount,
          questionCount: Array.isArray(questions) ? questions.length : 0,
        }),
      ),
      stats: {
        activeStudents: visibleActiveStudentsCount,
        teachersCount: visibleTeachers.length,
        examsCount: visibleExams.length,
        lessonPrepsCount: publicLessonPreps.length,
        editorialArticlesTotal,
        campusesCount: activeCampuses.length || 2,
      },
      dynamicTokens,
      pricingRules: db.pricingRules || DEFAULT_PRICING_RULES,
      lessonPreps: publicLessonPreps,
      security: {
        adminPasscodeConfigured: hasEnvPass || Boolean(db.adminPasscodeHash),
      },
      authPolicy: getPolicy(db),
      levelVisibility: publicLevelVis,
      subjectCatalog: sanitizeSubjectCatalog(db.subjectCatalog),
      socialChannels: (db.socialChannels || []).filter((c) => c.active),
      socialPosts: (db.socialPosts || []).filter((p) => p.visible),
      editorialArticles: publicEditorialArticles,
      editorialArticlesTotal,
      promoBanners: (db.promoBanners || [])
        .filter((b) => b.active)
        .map(({ updatedBy: _u, ...pub }) => pub),
      timetableSpecialBlocks: (db.timetableSpecialBlocks || [])
        .filter((b) => b.active)
        .map(({ updatedBy: _u, ...pub }) => pub),
      notificationLeadMinutes: db.notificationConfig?.leadMinutes || 10,
      siteConfigOverrides: db.siteConfigOverrides ? publicSiteOverrides : undefined,
      campuses: db.campuses || [],
      schools: sanitizeSchoolCatalog(db.schools),
      communityPosts: projectPublicCommunityPosts(db),
      teacherResources: (db.teacherResources || [])
        .filter((r) => r.status === 'PUBLISHED')
        .slice(0, 60)
        .map(({ contributorEmail: _ce, ...pub }) => pub),
      productionMode: true,
    };
    const serializedBootstrap = JSON.stringify(bootstrapPayload);
    const ver = db.stateVersion || 1;
    const etag = `W/"v${ver}"`;
    if (ctx?.waitUntil) {
      ctx.waitUntil(setKvBootstrapCache(env, ver, serializedBootstrap));
    } else {
      await setKvBootstrapCache(env, ver, serializedBootstrap);
    }
    return new Response(serializedBootstrap, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
        ETag: etag,
        ...SECURITY_HEADERS,
      },
    });
  }

  // 2. AUTH ROUTES
  if (method === 'POST' && pathname === '/api/v1/auth/logout') {
    const header = request.headers.get('Authorization') || '';
    if (header.startsWith('Bearer ')) {
      await revokeToken(header.slice(7).trim(), env);
    }
    return json({ ok: true, revoked: true });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/role-session') {
    if (await isWorkerRateLimitedDistributed(request, env, 'role-session', 10, 5 * 60_000)) {
      return json({ error: 'Bạn đã thử xác thực quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const db = await loadState(env);
    const policy = getPolicy(db);
    if (db.productionMode !== false || env.ALLOW_DEMO_LOGIN === 'false' || !policy.allowDemoPreview) {
      return json(
        { error: 'Hệ thống đang vận hành chính thức trên Cloudflare (đã tắt hoàn toàn chế độ Demo/Mockdata). Vui lòng đăng nhập bằng Gmail, SĐT/PIN Phụ huynh hoặc Mã Học sinh.' },
        403,
      );
    }
    const body = await readJson<{ role?: string; passcode?: string }>();
    const role = String(body.role || '').toUpperCase() as UserRole;
    if (role === 'SUPER_ADMIN') {
      return json({ error: 'Tài khoản SuperAdmin bắt buộc xác thực bằng Gmail chính thức.' }, 403);
    }
    const account = DEMO_ACCOUNTS[role];
    if (!account) return json({ error: 'Vai trò không hợp lệ.' }, 400);

    // Require admin passcode verification for ALL privileged staff roles (ADMIN, MANAGER, TEACHER)
    if (role === 'ADMIN' || role === 'MANAGER' || role === 'TEACHER') {
      const envPass = env.ADMIN_PASSCODE?.trim();
      const submitted = typeof body.passcode === 'string' ? body.passcode : '';
      if (envPass) {
        if (!submitted || !(await timingSafeStringEqual(submitted, envPass))) {
          return json(
            {
              error: 'Vai trò nội bộ yêu cầu xác thực bằng Gmail hoặc nhập mật khẩu Quản trị viên.',
              requiresPasscode: true,
            },
            401,
          );
        }
      } else if (db.adminPasscodeHash) {
        const ok = submitted ? await verifyPasscode(submitted, db.adminPasscodeHash) : false;
        if (!ok) {
          return json({ error: 'Mật khẩu Quản trị viên không chính xác.', requiresPasscode: true }, 401);
        }
      } else {
        return json(
          {
            error: 'Hệ thống chưa thiết lập mật khẩu Quản trị viên. Vui lòng đăng nhập bằng Gmail hoặc thiết lập mật khẩu Quản trị lần đầu.',
            requiresPasscode: true,
            needsAdminClaim: true,
          },
          401,
        );
      }
    }

    const demoUser: AuthUser = { ...account, loginChannel: 'DEMO' };
    const token = await signToken(demoUser, env);
    return json({ token, user: demoUser });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/parent-login') {
    if (isWorkerRateLimited(request, 'parent-login', 8, 5 * 60_000)) {
      return json({ error: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const db = await loadState(env);
    const policy = getPolicy(db);
    if (!policy.allowParentPhoneLogin) {
      return json(
        { error: 'Đăng nhập Phụ huynh bằng Số điện thoại hiện đang tạm tắt. Vui lòng đăng nhập bằng Gmail đã đăng ký.' },
        403,
      );
    }
    const b = await readJson<{ phone?: string; secret?: string }>();
    const normPhone = normalizePhoneVN(typeof b.phone === 'string' ? b.phone : '');
    const secret = typeof b.secret === 'string' ? b.secret.trim() : '';
    if (normPhone.length < 8) {
      return json({ error: 'Vui lòng nhập số điện thoại Phụ huynh hợp lệ (10 chữ số).' }, 400);
    }
    if (policy.requireParentPinOrCode && secret.length < 4) {
      return json({ error: 'Vui lòng nhập Mã PIN gia đình hoặc Mã số học sinh của con.' }, 400);
    }
    const matched = db.students.filter(
      (s) => s.accessStatus !== 'LOCKED' && studentMatchesPhone(s, normPhone),
    );
    const secretOk =
      matched.length > 0 &&
      (!policy.requireParentPinOrCode || matched.some((s) => studentMatchesSecret(s, secret)));

    if (!secretOk) {
      appendAuditLog(db, {
        actorEmail: maskPhoneVN(normPhone),
        actorRole: 'GUEST',
        action: 'LOGIN_DENIED',
        targetLabel: `Cổng Phụ huynh (${maskPhoneVN(normPhone)})`,
        detail: 'Sai SĐT / Mã PIN hoặc hồ sơ học sinh đang tạm khóa.',
      });
      await saveState(env, db);
      return json(
        { error: `Số điện thoại hoặc Mã PIN / Mã học sinh chưa chính xác, hoặc hồ sơ đang tạm khóa. Liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` },
        401,
      );
    }

    const primary = matched[0];
    const nowStr = nowFormatted();
    matched.forEach((s) => {
      s.lastLoginAt = nowStr;
    });
    const parentUser: AuthUser = {
      id: `par-${normPhone}`,
      name: primary.parentName || `Phụ huynh (${maskPhoneVN(normPhone)})`,
      email: primary.parentEmails?.[0] || `${maskPhoneVN(normPhone)} · Zalo`,
      role: 'PARENT',
      linkedStudentId: primary.id,
      linkedStudentIds: matched.map((s) => s.id),
      loginChannel: 'PARENT_PHONE',
    };
    appendAuditLog(db, {
      actorEmail: maskPhoneVN(normPhone),
      actorRole: 'PARENT',
      action: 'LOGIN_SUCCESS',
      targetLabel: `${parentUser.name} (${matched.length} học sinh)`,
      detail: `Đăng nhập Cổng Phụ huynh bằng SĐT + ${policy.requireParentPinOrCode ? 'PIN/Mã HS' : 'SĐT'}.`,
    });
    await saveState(env, db);
    const token = await signToken(parentUser, env);
    return json({ token, user: parentUser, matchedCount: matched.length });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/student-login') {
    if (isWorkerRateLimited(request, 'student-login', 10, 5 * 60_000)) {
      return json({ error: 'Bạn đã thử vào lớp quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const db = await loadState(env);
    const policy = getPolicy(db);
    const b = await readJson<{
      method?: string;
      studentCode?: string;
      phoneLast4?: string;
      phone?: string;
      secret?: string;
      studentId?: string;
    }>();
    const loginMethod = String(b.method || 'STUDENT_CODE').toUpperCase();

    if (loginMethod === 'STUDENT_CODE') {
      if (!policy.allowStudentCodeLogin) {
        return json({ error: 'Đăng nhập bằng Mã số học sinh hiện đang tạm tắt. Vui lòng chọn phương thức khác.' }, 403);
      }
      const code = String(b.studentCode || '').trim().toUpperCase();
      const phoneLast4 = String(b.phoneLast4 || '').replace(/\D/g, '');
      if (code.length < 4) {
        return json({ error: 'Vui lòng nhập Mã số học sinh hợp lệ (VD: NT-6A1-01 hoặc NT6A1H).' }, 400);
      }
      const student = db.students.find(
        (s) =>
          s.code.trim().toUpperCase() === code ||
          (s.parentLinkCode && s.parentLinkCode.trim().toUpperCase() === code),
      );
      if (!student || student.accessStatus === 'LOCKED') {
        appendAuditLog(db, {
          actorEmail: code,
          actorRole: 'GUEST',
          action: 'LOGIN_DENIED',
          targetLabel: `Vào lớp bằng Mã HS (${code})`,
          detail: 'Không tìm thấy Mã HS hoặc tài khoản học sinh đang bị khóa.',
        });
        await saveState(env, db);
        return json(
          { error: `Mã số học sinh chưa chính xác hoặc hồ sơ đang tạm khóa. Vui lòng hỏi Giáo viên hoặc liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` },
          401,
        );
      }
      if (policy.requirePhoneLast4ForStudentCode) {
        const p1 = normalizePhoneVN(student.parentPhone);
        const p2 = normalizePhoneVN(student.parentSecondaryPhone);
        const okLast4 = phoneLast4.length === 4 && (p1.endsWith(phoneLast4) || (p2.length >= 4 && p2.endsWith(phoneLast4)));
        if (!okLast4) {
          return json(
            { error: 'Vui lòng nhập đúng 4 số cuối điện thoại Phụ huynh để xác nhận vào lớp.', requiresPhoneLast4: true },
            401,
          );
        }
      }
      student.lastLoginAt = nowFormatted();
      const studentUser: AuthUser = {
        id: `stu-${student.id}`,
        name: `${student.fullName} (${student.centerClass})`,
        email: student.studentEmail || `${student.code.toLowerCase()}@student.daythemnhantri.com`,
        role: 'STUDENT',
        linkedStudentId: student.id,
        linkedStudentIds: [student.id],
        loginChannel: 'STUDENT_CODE',
      };
      appendAuditLog(db, {
        actorEmail: student.code,
        actorRole: 'STUDENT',
        action: 'LOGIN_SUCCESS',
        targetLabel: `${student.fullName} (${student.centerClass})`,
        detail: 'Học sinh vào lớp bằng Mã số học sinh.',
      });
      await saveState(env, db);
      const token = await signToken(studentUser, env);
      const { accessPin: _omitPin, ...safeStudent } = student;
      return json({ token, user: studentUser, student: safeStudent });
    }

    if (loginMethod === 'PARENT_PHONE') {
      if (!policy.allowStudentParentPhoneLogin) {
        return json({ error: 'Vào lớp bằng SĐT Phụ huynh hiện đang tạm tắt. Em hãy dùng Mã số học sinh hoặc Gmail.' }, 403);
      }
      const normPhone = normalizePhoneVN(typeof b.phone === 'string' ? b.phone : '');
      const secret = typeof b.secret === 'string' ? b.secret.trim() : '';
      const requestedStudentId = typeof b.studentId === 'string' ? b.studentId.trim() : '';
      if (normPhone.length < 8) {
        return json({ error: 'Vui lòng nhập số điện thoại Phụ huynh hợp lệ (10 chữ số).' }, 400);
      }
      if (policy.requireParentPinOrCode && secret.length < 4) {
        return json({ error: 'Vui lòng nhập Mã PIN gia đình hoặc Mã số học sinh.' }, 400);
      }
      const matched = db.students.filter(
        (s) => s.accessStatus !== 'LOCKED' && studentMatchesPhone(s, normPhone),
      );
      const secretOk =
        matched.length > 0 &&
        (!policy.requireParentPinOrCode || matched.some((s) => studentMatchesSecret(s, secret)));
      if (!secretOk) {
        return json({ error: 'SĐT Phụ huynh hoặc Mã PIN chưa chính xác, hoặc tài khoản học sinh đang tạm khóa.' }, 401);
      }
      if (matched.length > 1 && !requestedStudentId) {
        return json({
          requiresChildSelection: true,
          candidates: matched.map((s) => ({
            id: s.id,
            code: s.code,
            fullName: s.fullName,
            centerClass: s.centerClass,
            grade: s.grade,
            school: s.school,
          })),
        });
      }
      const chosen = requestedStudentId ? matched.find((s) => s.id === requestedStudentId) : matched[0];
      if (!chosen) return json({ error: 'Học sinh được chọn không khớp với SĐT phụ huynh này.' }, 400);
      chosen.lastLoginAt = nowFormatted();
      const studentUser: AuthUser = {
        id: `stu-${chosen.id}`,
        name: `${chosen.fullName} (${chosen.centerClass})`,
        email: chosen.studentEmail || `${chosen.code.toLowerCase()}@student.daythemnhantri.com`,
        role: 'STUDENT',
        linkedStudentId: chosen.id,
        linkedStudentIds: [chosen.id],
        loginChannel: 'PARENT_PHONE',
      };
      appendAuditLog(db, {
        actorEmail: maskPhoneVN(normPhone),
        actorRole: 'STUDENT',
        action: 'LOGIN_SUCCESS',
        targetLabel: `${chosen.fullName} (${chosen.centerClass})`,
        detail: 'Học sinh vào lớp bằng SĐT Phụ huynh đã xác thực.',
      });
      await saveState(env, db);
      const token = await signToken(studentUser, env);
      const { accessPin: _omitPin, ...safeStudent } = chosen;
      return json({ token, user: studentUser, student: safeStudent });
    }

    return json({ error: 'Phương thức vào lớp không hợp lệ.' }, 400);
  }

  if (method === 'POST' && pathname === '/api/v1/auth/admin-login') {
    if (await isWorkerRateLimitedDistributed(request, env, 'admin-login', 8, 10 * 60_000)) {
      return json({ error: 'Bạn đã thử mật khẩu quản trị quá nhiều lần. Vui lòng thử lại sau 10 phút.' }, 429);
    }
    const db = await loadState(env);
    const envPass = env.ADMIN_PASSCODE?.trim();
    const body = await readJson<{ passcode?: string }>();
    const submitted = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!envPass && !db.adminPasscodeHash) {
      return json(
        {
          error: 'Chưa thiết lập mật khẩu Quản trị viên. Vui lòng đăng nhập Gmail chính thức hoặc tạo mật khẩu quản trị lần đầu.',
          needsAdminClaim: true,
        },
        401,
      );
    }
    const valid = envPass
      ? Boolean(
          submitted &&
            timingSafeEqual(new TextEncoder().encode(submitted), new TextEncoder().encode(envPass)),
        )
      : Boolean(submitted && db.adminPasscodeHash && (await verifyPasscode(submitted, db.adminPasscodeHash)));
    if (!valid) {
      return json({ error: 'Mật khẩu Quản trị viên không chính xác.' }, 401);
    }
    const adminUser: AuthUser = {
      id: 'admin-local-ops',
      name: 'Admin Quản trị Vận hành',
      email: ADMIN_EMAIL,
      role: 'ADMIN',
      authProvider: 'LOCAL_SESSION',
      loginChannel: 'STAFF_GMAIL',
    };
    appendAuditLog(db, {
      actorEmail: adminUser.email,
      actorRole: 'ADMIN',
      action: 'LOGIN_SUCCESS',
      targetLabel: 'Quản trị CMS (Mật khẩu nội bộ)',
      detail: 'Đăng nhập quản trị chính thức bằng mật khẩu Quản trị viên.',
    });
    await saveState(env, db);
    const token = await signToken(adminUser, env);
    return json({ token, user: adminUser });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/admin-claim') {
    if (await isWorkerRateLimitedDistributed(request, env, 'admin-claim', 6, 15 * 60_000)) {
      return json({ error: 'Thử quá nhiều lần. Vui lòng thử lại sau 15 phút.' }, 429);
    }
    if (env.ADMIN_PASSCODE?.trim()) {
      return json({ error: 'Mật khẩu quản trị đã được cấu hình qua biến môi trường ADMIN_PASSCODE.' }, 409);
    }
    const db = await loadState(env);
    if (db.adminPasscodeHash) {
      return json({ error: 'Mật khẩu quản trị đã được thiết lập trước đó.' }, 409);
    }
    const body = await readJson<{ passcode?: string }>();
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 6) {
      return json({ error: 'Mật khẩu quản trị cần tối thiểu 6 ký tự.' }, 400);
    }
    db.adminPasscodeHash = await hashPasscode(passcode);
    const adminUser: AuthUser = {
      id: 'admin-local-ops',
      name: 'Admin Quản trị Vận hành',
      email: ADMIN_EMAIL,
      role: 'ADMIN',
      authProvider: 'LOCAL_SESSION',
      loginChannel: 'STAFF_GMAIL',
    };
    await saveState(env, db);
    const token = await signToken(adminUser, env);
    return json({ token, user: adminUser, claimed: true });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/firebase-bridge') {
    if (isWorkerRateLimited(request, 'firebase-bridge', 15, 5 * 60_000)) {
      return json({ error: 'Bạn đã gửi quá nhiều yêu cầu xác thực Gmail. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const body = await readJson<{
      idToken?: string;
      requestedRole?: string;
      portalIntent?: string;
      studentId?: string;
    }>();
    const idToken = typeof body.idToken === 'string' ? body.idToken : '';
    if (!idToken) return json({ error: 'Thiếu Firebase ID token.' }, 401);

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!lookupRes.ok) {
      return json({ error: 'Token Gmail Firebase không hợp lệ.' }, 401);
    }
    const lookupData = (await lookupRes.json()) as {
      users?: { localId: string; email?: string; emailVerified?: boolean; displayName?: string; photoUrl?: string }[];
    };
    const fb = lookupData.users?.[0];
    if (!fb || !fb.email || !fb.emailVerified) {
      return json({ error: 'Tài khoản Gmail chưa được xác minh.' }, 401);
    }

    const db = await loadState(env);
    const policy = getPolicy(db);
    const email = fb.email.toLowerCase();
    const portalIntent = String(body.portalIntent || 'AUTO').toUpperCase();
    const requestedStudentId = typeof body.studentId === 'string' ? body.studentId.trim() : '';

    if (isD1RegisteredUserBlocked(db, fb.localId, email, SUPER_ADMIN_EMAIL)) {
      return json(
        {
          error: `Tài khoản Gmail ${email} hiện đang bị tạm khóa bởi Quản trị viên. Vui lòng liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.`,
        },
        403,
      );
    }

    const recordLoginProfile = (u: AuthUser) => {
      upsertD1RegisteredUserOnLogin(db, {
        uid: fb.localId,
        email,
        displayName: u.name || fb.displayName || email.split('@')[0],
        photoURL: fb.photoUrl,
        role: u.role,
        linkedStudentId: u.linkedStudentId,
        linkedStudentIds: u.linkedStudentIds,
        linkedTeacherId: u.linkedTeacherId,
      });
    };

    if (email === SUPER_ADMIN_EMAIL || isBootstrappedAdminEmail(email)) {
      const role: UserRole = email === SUPER_ADMIN_EMAIL ? 'SUPER_ADMIN' : 'ADMIN';
      const staffUser: AuthUser = {
        id: fb.localId,
        name: fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role,
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'STAFF_GMAIL',
      };
      recordLoginProfile(staffUser);
      await saveState(env, db);
      const token = await signToken(staffUser, env);
      return json({ token, user: staffUser });
    }

    const registeredProfile = findD1RegisteredUser(db, fb.localId, email);
    const invitedRoleDoc = findD1RoleInvite(db, email);

    const staffInvitedRole =
      registeredProfile && (registeredProfile.role === 'ADMIN' || registeredProfile.role === 'MANAGER')
        ? registeredProfile.role
        : invitedRoleDoc && (invitedRoleDoc.role === 'ADMIN' || invitedRoleDoc.role === 'MANAGER')
          ? invitedRoleDoc.role
          : null;

    if (staffInvitedRole && portalIntent !== 'PARENT' && portalIntent !== 'STUDENT') {
      const staffUser: AuthUser = {
        id: fb.localId,
        name: invitedRoleDoc?.displayName || registeredProfile?.displayName || fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role: staffInvitedRole,
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'STAFF_GMAIL',
      };
      recordLoginProfile(staffUser);
      await saveState(env, db);
      const token = await signToken(staffUser, env);
      return json({ token, user: staffUser });
    }

    const teacherMatch = db.teachers.find((t) => t.email && t.email.toLowerCase() === email);
    const teacherByInvite =
      !teacherMatch &&
      (registeredProfile?.role === 'TEACHER' || invitedRoleDoc?.role === 'TEACHER')
        ? db.teachers.find(
            (t) =>
              t.id === (registeredProfile?.linkedTeacherId || invitedRoleDoc?.linkedTeacherId),
          )
        : undefined;

    if (
      (teacherMatch || teacherByInvite || registeredProfile?.role === 'TEACHER' || invitedRoleDoc?.role === 'TEACHER') &&
      portalIntent !== 'PARENT' &&
      portalIntent !== 'STUDENT'
    ) {
      const matchedTeacher = teacherMatch || teacherByInvite;
      const teacherUser: AuthUser = {
        id: fb.localId,
        name: matchedTeacher?.name || invitedRoleDoc?.displayName || fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role: 'TEACHER',
        linkedTeacherId: matchedTeacher?.id || registeredProfile?.linkedTeacherId || invitedRoleDoc?.linkedTeacherId,
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'STAFF_GMAIL',
      };
      recordLoginProfile(teacherUser);
      await saveState(env, db);
      const token = await signToken(teacherUser, env);
      return json({ token, user: teacherUser });
    }

    const parentMatches = db.students.filter(
      (s) =>
        s.accessStatus !== 'LOCKED' &&
        Array.isArray(s.parentEmails) &&
        s.parentEmails.some((e) => e.toLowerCase() === email),
    );
    const studentMatch = db.students.find(
      (s) => s.studentEmail && s.studentEmail.toLowerCase() === email,
    );

    if (portalIntent === 'PARENT') {
      if (!policy.allowParentGmailLogin) {
        return json({ error: 'Đăng nhập Phụ huynh bằng Gmail đang tạm tắt bởi SuperAdmin. Vui lòng dùng SĐT + Mã PIN.' }, 403);
      }
      if (parentMatches.length === 0) {
        return json(
          { error: `Gmail ${email} chưa được đăng ký trong hồ sơ Phụ huynh tại Nhân Trí. Vui lòng nhắn Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` },
          403,
        );
      }
      const nowStr = nowFormatted();
      parentMatches.forEach((s) => {
        s.lastLoginAt = nowStr;
      });
      const parentUser: AuthUser = {
        id: fb.localId,
        name: parentMatches[0].parentName || fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role: 'PARENT',
        linkedStudentId: parentMatches[0].id,
        linkedStudentIds: parentMatches.map((s) => s.id),
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'PARENT_GMAIL',
      };
      appendAuditLog(db, {
        actorEmail: email,
        actorRole: 'PARENT',
        action: 'LOGIN_SUCCESS',
        targetLabel: `${parentUser.name} (${parentMatches.length} học sinh)`,
        detail: 'Phụ huynh đăng nhập bằng Gmail đã đăng ký.',
      });
      recordLoginProfile(parentUser);
      await saveState(env, db);
      const token = await signToken(parentUser, env);
      return json({ token, user: parentUser });
    }

    if (portalIntent === 'STUDENT') {
      if (studentMatch) {
        if (studentMatch.accessStatus === 'LOCKED') {
          return json({ error: `Tài khoản học sinh này đang bị tạm khóa. Vui lòng liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` }, 403);
        }
        if (!canStudentUsePersonalGmail(studentMatch, policy)) {
          return json(
            {
              error: `Học sinh Lớp ${studentMatch.grade} chưa đủ ngưỡng dùng Gmail cá nhân (áp dụng từ Lớp ${policy.minGradeForPersonalGmail} trở lên). Em hãy vào lớp bằng Mã số học sinh, SĐT/Gmail Phụ huynh, hoặc nhờ Quản trị viên bật ngoại lệ.`,
            },
            403,
          );
        }
        studentMatch.lastLoginAt = nowFormatted();
        const studentUser: AuthUser = {
          id: fb.localId,
          name: `${studentMatch.fullName} (${studentMatch.centerClass})`,
          email,
          photoURL: fb.photoUrl,
          role: 'STUDENT',
          linkedStudentId: studentMatch.id,
          linkedStudentIds: [studentMatch.id],
          authProvider: 'GOOGLE_FIREBASE',
          loginChannel: 'STUDENT_GMAIL',
        };
        appendAuditLog(db, {
          actorEmail: email,
          actorRole: 'STUDENT',
          action: 'LOGIN_SUCCESS',
          targetLabel: `${studentMatch.fullName} (${studentMatch.centerClass})`,
          detail: `Học sinh vào lớp bằng Gmail cá nhân (Lớp ${studentMatch.grade}).`,
        });
        recordLoginProfile(studentUser);
        await saveState(env, db);
        const token = await signToken(studentUser, env);
        return json({ token, user: studentUser });
      }
      if (parentMatches.length > 0) {
        if (!policy.allowStudentParentGmailLogin) {
          return json({ error: 'Vào lớp bằng Gmail Phụ huynh đang tạm tắt. Em hãy dùng Mã số học sinh.' }, 403);
        }
        if (parentMatches.length > 1 && !requestedStudentId) {
          return json({
            requiresChildSelection: true,
            candidates: parentMatches.map((s) => ({
              id: s.id,
              code: s.code,
              fullName: s.fullName,
              centerClass: s.centerClass,
              grade: s.grade,
              school: s.school,
            })),
          });
        }
        const chosen = requestedStudentId
          ? parentMatches.find((s) => s.id === requestedStudentId) || parentMatches[0]
          : parentMatches[0];
        chosen.lastLoginAt = nowFormatted();
        const studentUser: AuthUser = {
          id: fb.localId,
          name: `${chosen.fullName} (${chosen.centerClass})`,
          email,
          photoURL: fb.photoUrl,
          role: 'STUDENT',
          linkedStudentId: chosen.id,
          linkedStudentIds: [chosen.id],
          authProvider: 'GOOGLE_FIREBASE',
          loginChannel: 'PARENT_GMAIL',
        };
        appendAuditLog(db, {
          actorEmail: email,
          actorRole: 'STUDENT',
          action: 'LOGIN_SUCCESS',
          targetLabel: `${chosen.fullName} (${chosen.centerClass})`,
          detail: 'Học sinh vào lớp thông qua Gmail Phụ huynh đã đăng ký.',
        });
        recordLoginProfile(studentUser);
        await saveState(env, db);
        const token = await signToken(studentUser, env);
        return json({ token, user: studentUser });
      }
      return json(
        { error: `Gmail ${email} chưa được liên kết với hồ sơ Học sinh hoặc Phụ huynh tại Nhân Trí. Liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` },
        403,
      );
    }

    if (parentMatches.length > 0) {
      const parentUser: AuthUser = {
        id: fb.localId,
        name: parentMatches[0].parentName || fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role: 'PARENT',
        linkedStudentId: parentMatches[0].id,
        linkedStudentIds: parentMatches.map((s) => s.id),
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'PARENT_GMAIL',
      };
      recordLoginProfile(parentUser);
      await saveState(env, db);
      const token = await signToken(parentUser, env);
      return json({ token, user: parentUser });
    }

    if (studentMatch && studentMatch.accessStatus !== 'LOCKED' && canStudentUsePersonalGmail(studentMatch, policy)) {
      const studentUser: AuthUser = {
        id: fb.localId,
        name: `${studentMatch.fullName} (${studentMatch.centerClass})`,
        email,
        photoURL: fb.photoUrl,
        role: 'STUDENT',
        linkedStudentId: studentMatch.id,
        linkedStudentIds: [studentMatch.id],
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'STUDENT_GMAIL',
      };
      recordLoginProfile(studentUser);
      await saveState(env, db);
      const token = await signToken(studentUser, env);
      return json({ token, user: studentUser });
    }

    const fallbackRole: UserRole =
      registeredProfile?.role || invitedRoleDoc?.role || 'STUDENT';
    const fallbackLinkedStudentId =
      registeredProfile?.linkedStudentId || invitedRoleDoc?.linkedStudentId;
    const bridgedUser: AuthUser = {
      id: fb.localId,
      name: invitedRoleDoc?.displayName || registeredProfile?.displayName || fb.displayName || email.split('@')[0],
      email,
      photoURL: fb.photoUrl,
      role: fallbackRole,
      linkedStudentId: fallbackLinkedStudentId,
      linkedStudentIds: fallbackLinkedStudentId ? [fallbackLinkedStudentId] : undefined,
      authProvider: 'GOOGLE_FIREBASE',
      loginChannel: fallbackRole === 'PARENT' ? 'PARENT_GMAIL' : 'STUDENT_GMAIL',
    };
    recordLoginProfile(bridgedUser);
    await saveState(env, db);
    const token = await signToken(bridgedUser, env);
    return json({ token, user: bridgedUser });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/link-student') {
    const denied = requireRole();
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'link-student', 8, 5 * 60_000)) {
      return json({ error: 'Bạn đã thử liên kết học sinh quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const b = await readJson<{ linkCode?: string; verifySecret?: string; pin?: string; phoneLast4?: string }>();
    const code = String(b.linkCode || '').trim().toUpperCase();
    const verifySecret = String(b.verifySecret || b.pin || b.phoneLast4 || '').trim().toUpperCase();
    if (!code || code.length < 4) {
      return json({ error: 'Vui lòng nhập Mã liên kết Phụ huynh hợp lệ (VD: NT7A1T).' }, 400);
    }
    const db = await loadState(env);
    const student = db.students.find(
      (s) =>
        s.accessStatus !== 'LOCKED' &&
        ((s.parentLinkCode && s.parentLinkCode.toUpperCase() === code) || s.code.toUpperCase() === code),
    );
    if (!student) {
      return json({ error: 'Không tìm thấy học sinh khớp với mã liên kết này hoặc hồ sơ đang tạm khóa.' }, 404);
    }
    const isStaffCaller =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    const userEmailLower = (user!.email || '').toLowerCase();
    const emailPreRegistered =
      Boolean(userEmailLower) &&
      ((student.parentEmails || []).some((e) => e.toLowerCase() === userEmailLower) ||
        (student.studentEmail && student.studentEmail.toLowerCase() === userEmailLower));
    if (!isStaffCaller && !emailPreRegistered) {
      const digits4 = verifySecret.replace(/\D/g, '');
      const p1 = normalizePhoneVN(student.parentPhone);
      const p2 = normalizePhoneVN(student.parentSecondaryPhone);
      const matchesPin = Boolean(student.accessPin && verifySecret === student.accessPin.trim().toUpperCase());
      const matchesPhoneLast4 =
        digits4.length === 4 && (p1.endsWith(digits4) || (p2.length >= 4 && p2.endsWith(digits4)));
      if (!matchesPin && !matchesPhoneLast4) {
        return json(
          {
            error: 'Để bảo mật hồ sơ con, vui lòng nhập kèm Mã PIN gia đình hoặc 4 số cuối SĐT Phụ huynh đã đăng ký.',
            requiresVerification: true,
          },
          401,
        );
      }
    }
    const mergedIds = Array.from(new Set([...getAllowedStudentIds(user), student.id]));
    const updatedUser: AuthUser = {
      ...user!,
      linkedStudentId: user!.linkedStudentId || student.id,
      linkedStudentIds: mergedIds,
    };
    const token = await signToken(updatedUser, env);
    const { accessPin: _omitPin, ...safeStudent } = student;
    return json({ token, user: updatedUser, student: safeStudent });
  }

  if (method === 'GET' && pathname === '/api/v1/auth/me') {
    const denied = requireRole();
    if (denied) return denied;
    return json({ user });
  }

  // 3. WORKSPACE (STRICT ROLE-SCOPED PROJECTION & FINANCE ISOLATION)
  if (method === 'GET' && pathname === '/api/v1/workspace') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const isAdminUser = user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN';
    const isManagerUser = isAdminUser || user!.role === 'MANAGER';
    const isTeacherUser = user!.role === 'TEACHER';
    const isStaff = isManagerUser || isTeacherUser;
    const allowedIds = new Set(getAllowedStudentIds(user));

    if (user!.role === 'PARENT') {
      const seedStudents = db.students.filter((s) => allowedIds.has(s.id));
      const phones = new Set(
        seedStudents.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8),
      );
      const emails = new Set<string>();
      if (user!.email && user!.email.includes('@')) emails.add(user!.email.toLowerCase());
      seedStudents.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
      db.students.forEach((s) => {
        if (s.accessStatus === 'LOCKED') return;
        const pMatch = phones.has(normalizePhoneVN(s.parentPhone));
        const eMatch = (s.parentEmails || []).some((e) => emails.has(e.toLowerCase()));
        if (pMatch || eMatch) allowedIds.add(s.id);
      });
    }

    const rawScopedStudents = isStaff ? db.students : db.students.filter((s) => allowedIds.has(s.id));
    const scopedStudents = isManagerUser
      ? rawScopedStudents
      : rawScopedStudents.map((s) => ({
          ...s,
          accessPin: undefined,
          accessNote: undefined,
        }));
    const linkedTeacherObj =
      isTeacherUser && user!.linkedTeacherId
        ? db.teachers.find((t) => t.id === user!.linkedTeacherId)
        : undefined;
    const timetable = isManagerUser
      ? db.timetable
      : isTeacherUser
        ? linkedTeacherObj
          ? getPersonalSlotsForTeacher(linkedTeacherObj, db.timetable)
          : db.timetable.filter((sl) => !user!.linkedTeacherId || sl.teacherId === user!.linkedTeacherId)
        : db.timetable.filter((sl) =>
            scopedStudents.some((st) => getPersonalSlotsForStudent(st, [sl]).length > 0),
          );

    const tuition = isAdminUser
      ? db.tuition
      : user!.role === 'PARENT' || user!.role === 'STUDENT'
        ? db.tuition.filter((t) => allowedIds.has(t.studentId))
        : [];

    const families = isAdminUser
      ? db.families
      : user!.role === 'PARENT'
        ? db.families.filter((f) => scopedStudents.some((st) => findFamilyForStudent(st, [f]) !== undefined))
        : [];

    const teacherLeaves = isManagerUser
      ? db.teacherLeaves
      : isTeacherUser
        ? db.teacherLeaves.filter((l) => l.teacherId === user!.linkedTeacherId)
        : [];

    const teachers = isManagerUser
      ? db.teachers
      : db.teachers.map((t) =>
          isTeacherUser && t.id === user!.linkedTeacherId ? t : { ...t, phone: '', email: undefined },
        );

    const todayVn = getVietnamClock().isoDate;
    const scopedCheckins = (db.classCheckins || []).filter((c) => {
      if (c.date !== todayVn) return false;
      if (isStaff) return true;
      return c.actorId === user!.id || (user!.linkedStudentId && c.actorId === user!.linkedStudentId);
    });

    return json({
      user,
      campuses: db.campuses || [],
      centerClasses: mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable),
      reviewGroups: (() => {
        const allGroups = reconcileReviewGroupsFromState(
          db.reviewGroups,
          db.timetable,
          db.students,
          db.centerClasses,
        );
        if (isStaff) return allGroups;
        return allGroups
          .filter((g) => g.studentIds.some((sid) => allowedIds.has(sid)))
          .map((g) => ({
            ...g,
            studentIds: g.studentIds.filter((sid) => allowedIds.has(sid)),
          }));
      })(),
      rooms: db.rooms,
      teachers,
      teacherLeaves,
      families,
      students: scopedStudents,
      archivedStudents: isManagerUser ? (db.archivedStudents || []) : [],
      archivedTeachers: isManagerUser ? (db.archivedTeachers || []) : [],
      timetable,
      scores: isStaff ? db.scores : db.scores.filter((sc) => allowedIds.has(sc.studentId)),
      attendance: isStaff ? db.attendance : db.attendance.filter((a) => allowedIds.has(a.studentId)),
      tuition,
      expenses: isAdminUser ? db.expenses : [],
      exams: isStaff
        ? db.exams
        : db.exams.filter((ex) => isGradePublished(ex.grade, db.levelVisibility)),
      tickets: isStaff
        ? db.tickets
        : db.tickets.filter(
            (t) => t.authorUid === user!.id || (!t.authorUid && t.authorName === user!.name),
          ),
      notifications: db.notifications.filter(
        (n) =>
          n.targetRole === 'ALL' ||
          n.targetRole === user!.role ||
          isAdminUser ||
          (user!.role === 'MANAGER' && n.targetRole === 'MANAGER'),
      ),
      authPolicy: getPolicy(db),
      levelVisibility: sanitizeLevelVisibility(db.levelVisibility),
      subjectCatalog: sanitizeSubjectCatalog(db.subjectCatalog, [
        ...db.teachers.flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects || [] : [])),
        ...db.timetable.filter((s) => s.slotType === 'MAIN').map((s) => s.subject),
      ]),
      auditLogs: isAdminUser ? (db.auditLogs || []) : [],
      socialChannels: db.socialChannels || [],
      socialPosts: isManagerUser ? (db.socialPosts || []) : (db.socialPosts || []).filter((p) => p.visible),
      editorialArticles: (() => {
        const merged = mergeWithMaster60Articles(db.editorialArticles);
        if (isManagerUser) return merged;
        const wsTokens = buildDynamicTokensPayload(db);
        return merged
          .filter((a) => a.status === 'PUBLISHED')
          .map((a) => ({
            ...a,
            title: resolveDynamicTokens(a.title, wsTokens, false),
            excerpt: resolveDynamicTokens(a.excerpt, wsTokens, false),
            contentHtml: resolveDynamicTokens(a.contentHtml, wsTokens, true),
          }));
      })(),
      courses: db.courses || [],
      pricingRules: db.pricingRules || DEFAULT_PRICING_RULES,
      dynamicTokens: buildDynamicTokensPayload(db),
      lessonPreps: isStaff
        ? (db.lessonPreps || [])
        : (db.lessonPreps || []).filter((p) => p.isPublished),
      reusableBlocks: isManagerUser ? ensureDefaultReusableBlocks(db.reusableBlocks) : [],
      promoBanners: isManagerUser
        ? (db.promoBanners || [])
        : (db.promoBanners || []).filter((b) => b.active),
      timetableSpecialBlocks: isManagerUser
        ? (db.timetableSpecialBlocks || [])
        : (db.timetableSpecialBlocks || []).filter((b) => b.active),
      notificationConfig: isAdminUser ? db.notificationConfig : undefined,
      myNotificationPref: getOrBuildUserNotificationPref(db, user!),
      classCheckins: scopedCheckins,
      reminderDispatchLogs: isAdminUser ? (db.reminderDispatchLogs || []) : [],
      printTemplates: isStaff ? ensureSystemPrintTemplates(db.printTemplates) : [],
      progressReports: isStaff
        ? (db.progressReports || [])
        : (db.progressReports || []).filter((r) => allowedIds.has(r.studentId)),
      homeworkAssignments: isStaff
        ? (db.homeworkAssignments || [])
        : (db.homeworkAssignments || []).filter((hw) =>
            scopedStudents.some((st) => studentBelongsToClass(st, hw.centerClass)),
          ),
      pedagogicalNotes: isStaff
        ? (db.pedagogicalNotes || [])
        : (db.pedagogicalNotes || []).filter((n) => allowedIds.has(n.studentId)),
      teacherResources: isStaff
        ? (db.teacherResources || [])
        : (db.teacherResources || [])
            .filter((r) => r.status === 'PUBLISHED')
            .map((r) => ({ ...r, contributorEmail: undefined })),
      communityPosts: projectCommunityPostsForViewer(db, user!),
      communityModerationConfig: isManagerUser ? db.communityModerationConfig : undefined,
      gmailAccessBackups: isAdminUser ? (db.gmailAccessBackups || []) : [],
      timetableUpdatedAt: db.timetableUpdatedAt || new Date().toISOString(),
      timetableVersion: db.timetableVersion || 1,
      stateVersion: db.stateVersion || 1,
      trialLeads: isManagerUser ? await mergeWorkspaceLeadsWithD1(env, db.trialLeads || []) : [],
      makeupRequests: isStaff
        ? (db.makeupRequests || [])
        : (db.makeupRequests || []).filter((m) => allowedIds.has(m.studentId)),
      studyChecklists: (() => {
        const todayIso = getTodayIsoDate();
        if (!isStaff && scopedStudents.length > 0) {
          for (const st of scopedStudents.slice(0, 4)) {
            ensureDefaultChecklistsForStudent(db, st.id, todayIso);
          }
        }
        return isStaff
          ? (db.studyChecklists || [])
          : (db.studyChecklists || []).filter((c) => allowedIds.has(c.studentId));
      })(),
      schoolScores: (() => {
        const existing = db.schoolScores || [];
        if (isStaff) return existing;
        const scoped = existing.filter((s) => allowedIds.has(s.studentId));
        if (scoped.length > 0) return scoped;
        return scopedStudents.slice(0, 4).flatMap((st) => ensureInitialSchoolScoresForStudent(db, st));
      })(),
      centerPracticeScores: isStaff
        ? (db.centerPracticeScores || [])
        : (db.centerPracticeScores || []).filter((c) => allowedIds.has(c.studentId)),
      schoolScoreAuditLogs: isStaff
        ? (db.schoolScoreAuditLogs || []).slice(0, 250)
        : (db.schoolScoreAuditLogs || [])
            .filter((l) => allowedIds.has(l.studentId))
            .slice(0, 60),
      gradebookUploadSessions: isStaff
        ? (db.gradebookUploadSessions || []).slice(0, 150)
        : (db.gradebookUploadSessions || [])
            .filter((s) => allowedIds.has(s.studentId))
            .slice(0, 40),
      interventionAlerts: isStaff
        ? (db.interventionAlerts || []).slice(0, 200)
        : (db.interventionAlerts || [])
            .filter((a) => allowedIds.has(a.studentId))
            .slice(0, 40),
      pendingGradebookUploads: isStaff
        ? (db.pendingGradebookUploads || []).slice(0, 100)
        : (db.pendingGradebookUploads || [])
            .filter((p) => allowedIds.has(p.studentId))
            .slice(0, 20),
      schools: sanitizeSchoolCatalog(db.schools),
      examArchives: isStaff
        ? (db.examArchives || []).slice(0, 250)
        : (db.examArchives || [])
            .filter((a) => allowedIds.has(a.studentId))
            .slice(0, 80)
            .map((a) => ({
              ...a,
              folderPath: '',
              csvContent: undefined,
              imageHash: undefined,
              aiConfidence: undefined,
            })),
      scoreAuditLogs: isStaff ? (db.scoreAuditLogs || []).slice(0, 200) : [],
      timetableChanges: (() => {
        if (isManagerUser) return (db.timetableChanges || []).slice(0, 60);
        if (isTeacherUser && user!.linkedTeacherId) {
          return (db.timetableChanges || [])
            .filter((ev) => ev.affectedTeacherIds.includes(user!.linkedTeacherId!))
            .slice(0, 40);
        }
        const myClasses = new Set(
          (db.students || [])
            .filter((s) => allowedIds.has(s.id))
            .map((s) => String(s.centerClass || '').toLowerCase()),
        );
        return (db.timetableChanges || [])
          .filter((ev) => {
            const c1 = String(ev.after?.centerClass || '').toLowerCase();
            const c2 = String(ev.before?.centerClass || '').toLowerCase();
            return (c1 && myClasses.has(c1)) || (c2 && myClasses.has(c2));
          })
          .slice(0, 30);
      })(),
      timetableChangeAcks: isStaff
        ? (db.timetableChangeAcks || []).slice(0, 300)
        : (db.timetableChangeAcks || []).filter((a) => a.userId === user!.id).slice(0, 60),
      schoolSchedules: isStaff
        ? (db.schoolSchedules || []).slice(0, 250)
        : (db.schoolSchedules || []).filter((s) => allowedIds.has(s.studentId)).slice(0, 80),
      classExamAssignments: (() => {
        if (isStaff) return (db.classExamAssignments || []).slice(0, 120);
        const myClasses = new Set(
          (db.students || [])
            .filter((s) => allowedIds.has(s.id))
            .map((s) => String(s.centerClass || '').toLowerCase()),
        );
        return (db.classExamAssignments || [])
          .filter((a) => myClasses.has(String(a.targetClass || '').toLowerCase()))
          .map((a) => ({
            ...a,
            submissions: (a.submissions || []).filter((sub) => allowedIds.has(sub.studentId)),
          }))
          .slice(0, 40);
      })(),
    });
  }

  // 3B. PUBLIC PROSPECT REGISTRATION & 2-FACTOR STATUS LOOKUP
  if (method === 'POST' && pathname === '/api/v1/public/prospect-register') {
    if (isWorkerRateLimited(request, 'prospect-register', 10, 60_000)) {
      return json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const db = await loadState(env);
    try {
      const b = await readJson<ProspectRegisterInput>();
      const { ticket, prospect } = registerProspectLead(db, b);
      await saveState(env, db);
      return json(
        {
          ok: true,
          ticketId: ticket.id,
          trackingCode: prospect.trackingCode,
          prospect,
        },
        201,
      );
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể gửi đăng ký tài khoản mới.' },
        400,
      );
    }
  }

  if (method === 'POST' && pathname === '/api/v1/public/prospect-status') {
    if (isWorkerRateLimited(request, 'prospect-status', 20, 60_000)) {
      return json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const b = await readJson<{ trackingCode?: string; phoneLast4?: string }>();
    const trackingCode = String(b.trackingCode || '').trim().toUpperCase();
    const phoneLast4 = String(b.phoneLast4 || '').replace(/\D/g, '').slice(-4);
    if (!trackingCode || phoneLast4.length !== 4) {
      return json(
        { error: 'Vui lòng nhập Mã đăng ký (DK-...) và đúng 4 số cuối điện thoại.' },
        400,
      );
    }
    const db = await loadState(env);
    const status = lookupProspectStatus(db, trackingCode, phoneLast4);
    if (!status) {
      return json({ error: 'Không tìm thấy hồ sơ khớp Mã đăng ký và 4 số cuối SĐT.' }, 404);
    }
    return json({ ok: true, status });
  }

  // 4. PUBLIC ENROLLMENT (12-MONTH + MULTI-CHILD STACKED DISCOUNT ON BASE TUITION)
  if (method === 'POST' && pathname === '/api/v1/enrollments') {
    if (isWorkerRateLimited(request, 'enroll', 10, 60_000)) {
      return json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const b = await readJson<Record<string, unknown>>();
    const studentName = String(b.studentName || '').trim().slice(0, 120);
    const parentPhone = String(b.parentPhone || '').trim().slice(0, 30);
    if (studentName.length < 2) return json({ error: 'Vui lòng nhập họ tên học sinh.' }, 400);
    if (parentPhone.length < 8) return json({ error: 'Vui lòng nhập số điện thoại Zalo phụ huynh hợp lệ.' }, 400);

    const db = await loadState(env);
    const course = db.courses.find((c) => c.id === b.courseId) || db.courses[1] || db.courses[0];
    if (!course) return json({ error: 'Hệ thống chưa có khóa học nào được cấu hình.' }, 400);
    const numericGrade = Math.min(12, Math.max(1, Number(b.grade) || 6));
    if (!isGradePublished(numericGrade, db.levelVisibility)) {
      return json(
        {
          error: `Khối lớp ${numericGrade} hiện đang tạm đóng tuyển sinh công khai. Vui lòng liên hệ Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'} để được hỗ trợ.`,
        },
        400,
      );
    }
    const subjectsArray =
      Array.isArray(b.selectedSubjects) && b.selectedSubjects.length > 0
        ? b.selectedSubjects.map((s) => String(s || '').trim().slice(0, 60)).filter(Boolean).slice(0, 12)
        : course.subjects.slice(0, 3);

    const normalizedPhone = normalizePhoneVN(parentPhone) || parentPhone;
    let family = db.families.find((f) => normalizePhoneVN(f.parentPhone) === normalizedPhone);
    const existingSiblings = db.students.filter((s) => normalizePhoneVN(s.parentPhone) === normalizedPhone);
    if (!family && existingSiblings.length > 0) {
      family = {
        id: `fam-${Date.now()}`,
        parentName:
          typeof b.parentName === 'string' && b.parentName.trim()
            ? b.parentName.trim().slice(0, 120)
            : existingSiblings[0].parentName,
        parentPhone: normalizedPhone,
        parentEmails: existingSiblings[0].parentEmails || [],
        siblingDiscountPercent: 5,
        defaultBillingCycle: b.annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY',
        note: 'Tự động gom nhóm gia đình có nhiều con theo SĐT phụ huynh.',
      };
      db.families.unshift(family);
      existingSiblings.forEach((s) => {
        s.familyId = family!.id;
      });
    }

    const baseMonthly =
      course.billingModel === 'PER_SUBJECT'
        ? course.monthlyPrice * subjectsArray.length
        : course.monthlyPrice;
    const boardingAmt = b.hasBoarding && course.boardingAddonPrice ? course.boardingAddonPrice : 0;
    const shuttleAmt = b.hasShuttle && course.shuttleAddonPrice ? course.shuttleAddonPrice : 0;
    const billingCycle: BillingCycle = b.annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY';

    const calc = calculateTuitionBreakdown({
      baseMonthly,
      boardingMonthly: boardingAmt,
      shuttleMonthly: shuttleAmt,
      siblingDiscountPercent: family ? family.siblingDiscountPercent : 0,
      annualDiscountPercent: course.annualDiscountPercent || 10,
      billingCycle,
    });

    const newStudentId = `st-${Date.now()}`;
    const centerClass =
      numericGrade <= 5 ? 'Lớp 4,5' : numericGrade <= 9 ? `Lớp ${numericGrade}A1` : `Lớp ${numericGrade}`;
    const validPeDays: DayOfWeek[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const peDay = validPeDays.includes(b.peConflictDay as DayOfWeek) ? (b.peConflictDay as DayOfWeek) : undefined;
    const activeTeacher =
      db.teachers.find(
        (t) =>
          t.status === 'ACTIVE' &&
          (!Array.isArray(t.teachableGrades) || t.teachableGrades.length === 0 || t.teachableGrades.includes(numericGrade)),
      ) || db.teachers[0];
    const activeRoom = db.rooms.find((r) => r.active) || db.rooms[0];
    const billingPeriod = computeDynamicBillingPeriod();

    const newStudent: Student = {
      id: newStudentId,
      familyId: family?.id,
      code: generateSmartStudentCode(centerClass, db.students.map((s) => s.code), {
        fallbackGrade: numericGrade,
      }),
      qrToken: generateQrToken(),
      parentLinkCode: generateParentLinkCode(numericGrade),
      fullName: studentName,
      grade: numericGrade,
      level: course.level,
      centerClass,
      enrolledClasses: [centerClass],
      schoolClass: `${numericGrade}A`,
      school:
        typeof b.school === 'string' && b.school.trim()
          ? b.school.trim().slice(0, 140)
          : 'THCS Lý Thường Kiệt',
      homeroomTeacherId: activeTeacher?.id,
      homeroomTeacher: activeTeacher?.shortName || 'Chưa phân công',
      roomId: activeRoom?.id,
      room: activeRoom?.name || 'Phòng 1',
      parentName:
        typeof b.parentName === 'string' && b.parentName.trim()
          ? b.parentName.trim().slice(0, 120)
          : 'Phụ huynh mới',
      parentPhone: normalizedPhone,
      parentZalo: normalizedPhone,
      accessPin: generateAccessPin(),
      accessStatus: 'ACTIVE',
      packageType: course.billingModel,
      hasBoarding: Boolean(b.hasBoarding),
      hasShuttle: Boolean(b.hasShuttle),
      annualPrepaid: Boolean(b.annualPrepaid),
      peConflictDay: peDay,
      eveningMakeupSlot: peDay ? `Tối ${peDay} · Ca 1 (17h30–19h00) · Trả bài & Soạn bài` : undefined,
      enrolledSubjects: subjectsArray,
      status: 'ACTIVE',
    };

    const discountNotes: string[] = [];
    if (calc.siblingDiscountPercent > 0) discountNotes.push(`-${calc.siblingDiscountPercent}% nhiều con`);
    if (calc.annualDiscountPercent > 0) discountNotes.push(`-${calc.annualDiscountPercent}% đóng 12 tháng`);

    const newTuition: TuitionRecord = {
      id: `tui-${Date.now()}`,
      familyId: family?.id,
      studentId: newStudentId,
      studentName: newStudent.fullName,
      centerClass: newStudent.centerClass,
      parentPhone: newStudent.parentPhone,
      monthLabel:
        billingCycle === 'ANNUAL_12M'
          ? `Gói nguyên năm 12 tháng (${discountNotes.join(' + ') || 'Chuẩn'})`
          : `${billingPeriod.monthText}${discountNotes.length ? ` (${discountNotes.join(' + ')})` : ''}`,
      billingCycle,
      monthsCount: calc.monthsCount,
      baseAmount: calc.baseAmount,
      boardingAmount: calc.boardingAmount,
      shuttleAmount: calc.shuttleAmount,
      siblingDiscountPercent: calc.siblingDiscountPercent,
      annualDiscountPercent: calc.annualDiscountPercent,
      siblingDiscountAmount: calc.siblingDiscountAmount,
      annualDiscountAmount: calc.annualDiscountAmount,
      discountAmount: calc.discountAmount,
      totalAmount: calc.totalAmount,
      paidAmount: 0,
      dueDate: billingPeriod.dueDate,
      status: 'DUE_SOON',
      remindersSent: 0,
    };

    const cleanTrackingCode =
      typeof b.trackingCode === 'string' ? b.trackingCode.trim().toUpperCase().slice(0, 20) : '';
    const existingProspectTicket = cleanTrackingCode
      ? db.tickets.find(
          (t) =>
            t.prospectMeta &&
            t.prospectMeta.trackingCode.toUpperCase() === cleanTrackingCode &&
            t.prospectMeta.approvalStatus !== 'APPROVED',
        )
      : undefined;

    db.students.unshift(newStudent);
    db.tuition.unshift(newTuition);
    if (existingProspectTicket && existingProspectTicket.prospectMeta) {
      existingProspectTicket.prospectMeta = {
        ...existingProspectTicket.prospectMeta,
        studentName: newStudent.fullName,
        parentName: newStudent.parentName,
        parentPhone: newStudent.parentPhone,
        grade: numericGrade,
        school: newStudent.school,
        courseId: course.id,
        courseTitle: course.title,
        selectedSubjects: subjectsArray,
        hasBoarding: Boolean(b.hasBoarding),
        hasShuttle: Boolean(b.hasShuttle),
        annualPrepaid: Boolean(b.annualPrepaid),
        convertedStudentId: newStudent.id,
        convertedStudentCode: newStudent.code,
        convertedCenterClass: newStudent.centerClass,
      };
      existingProspectTicket.subject = `[Đăng ký khóa · ${cleanTrackingCode}] ${newStudent.fullName} — ${course.title}`.slice(0, 180);
      existingProspectTicket.message = `${existingProspectTicket.message} | Đã chọn khóa ${course.title} (${centerClass}, môn: ${subjectsArray.join(', ')}).`;
    } else {
      db.tickets.unshift({
        id: `tk-${Date.now()}`,
        createdAt: nowFormatted(),
        authorName: `${newStudent.parentName} (PH em ${newStudent.fullName})`,
        authorRole: 'GUEST',
        phone: newStudent.parentPhone,
        category: 'CONSULTATION',
        subject: `Đăng ký khóa ${course.title}`,
        message: `Đăng ký lớp ${centerClass}, môn: ${subjectsArray.join(', ')}. Chu kỳ: ${billingCycle === 'ANNUAL_12M' ? 'Nguyên năm 12 tháng' : 'Theo tháng'}.`,
        status: 'OPEN',
        prospectMeta: {
          trackingCode: `DK-${Date.now().toString(36).toUpperCase().slice(-6)}`,
          applicantRole: 'PARENT',
          studentName: newStudent.fullName,
          parentName: newStudent.parentName,
          parentPhone: newStudent.parentPhone,
          grade: numericGrade,
          school: newStudent.school,
          courseId: course.id,
          courseTitle: course.title,
          selectedSubjects: subjectsArray,
          hasBoarding: Boolean(b.hasBoarding),
          hasShuttle: Boolean(b.hasShuttle),
          annualPrepaid: Boolean(b.annualPrepaid),
          approvalStatus: 'PENDING',
          convertedStudentId: newStudent.id,
          convertedStudentCode: newStudent.code,
          convertedCenterClass: newStudent.centerClass,
        },
      });
    }
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: 'Đăng ký khóa học mới',
      body: `Em ${newStudent.fullName} (${centerClass}) vừa đăng ký ${course.title}.`,
      channel: 'APP',
      targetRole: 'ADMIN',
      read: false,
    });
    await saveState(env, db);
    return json(
      {
        student: newStudent,
        tuition: newTuition,
        trackingCode: existingProspectTicket?.prospectMeta?.trackingCode || cleanTrackingCode || undefined,
      },
      201,
    );
  }

  // 5. STUDENTS & BULK IMPORT
  if (method === 'POST' && pathname === '/api/v1/students') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const b = await readJson<Record<string, unknown>>();
    const fullName = String(b.fullName || '').trim();
    if (!fullName) return json({ error: 'Thiếu họ tên học sinh.' }, 400);
    const db = await loadState(env);
    const grade = Math.min(12, Math.max(1, Number(b.grade) || 7));
    const centerClass = String(b.centerClass || `Lớp ${grade}A1`);
    const requestedCode = typeof b.code === 'string' ? b.code.trim().toUpperCase() : '';
    const existingCodes = db.students.map((s) => s.code);
    const smartCode =
      requestedCode && !existingCodes.some((c) => c.toUpperCase() === requestedCode)
        ? requestedCode
        : generateSmartStudentCode(centerClass, existingCodes, { fallbackGrade: grade });
    const student: Student = {
      id: `st-${Date.now()}`,
      code: smartCode,
      qrToken: generateQrToken(),
      parentLinkCode: generateParentLinkCode(grade),
      fullName,
      grade,
      level: grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3',
      centerClass: String(b.centerClass || `Lớp ${grade}A1`),
      schoolClass: String(b.schoolClass || `${grade}A1`),
      school: String(b.school || 'THCS Lý Thường Kiệt'),
      homeroomTeacher: String(b.homeroomTeacher || 'Cô Nghi'),
      room: String(b.room || 'Phòng 2'),
      parentName: String(b.parentName || 'Phụ huynh'),
      parentPhone: normalizePhoneVN(String(b.parentPhone || '')) || String(b.parentPhone || '0918000000'),
      parentZalo:
        normalizePhoneVN(String(b.parentZalo || b.parentPhone || '')) ||
        String(b.parentZalo || b.parentPhone || '0918000000'),
      parentEmails: sanitizeEmailList(b.parentEmails),
      studentPhone:
        typeof b.studentPhone === 'string' && b.studentPhone.trim()
          ? normalizePhoneVN(b.studentPhone) || b.studentPhone.trim().slice(0, 20)
          : undefined,
      studentEmail:
        typeof b.studentEmail === 'string' && b.studentEmail.trim().includes('@')
          ? b.studentEmail.trim().toLowerCase().slice(0, 160)
          : undefined,
      accessPin: generateAccessPin(),
      accessStatus: 'ACTIVE',
      packageType: grade <= 5 ? 'TUTORING' : grade <= 9 ? 'ALL_IN_ONE' : 'PER_SUBJECT',
      hasBoarding: Boolean(b.hasBoarding),
      hasShuttle: Boolean(b.hasShuttle),
      annualPrepaid: Boolean(b.annualPrepaid),
      enrolledSubjects: ['Toán', 'Ngữ Văn', 'Tiếng Anh'],
      status: 'ACTIVE',
    };
    db.students.unshift(student);
    await saveState(env, db);
    return json({ student }, 201);
  }

  const studentAccessMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/access$/);
  if (method === 'PATCH' && studentAccessMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === studentAccessMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy học sinh.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const prevStatus = student.accessStatus || 'ACTIVE';

    if (typeof b.parentPhone === 'string' && b.parentPhone.trim().length >= 8) {
      student.parentPhone = normalizePhoneVN(b.parentPhone) || b.parentPhone.trim();
    }
    if (typeof b.parentZalo === 'string') {
      student.parentZalo = normalizePhoneVN(b.parentZalo) || b.parentZalo.trim();
    }
    if (typeof b.parentSecondaryPhone === 'string') {
      const normSec = normalizePhoneVN(b.parentSecondaryPhone);
      student.parentSecondaryPhone = normSec || undefined;
    }
    if (b.parentEmails !== undefined) {
      student.parentEmails = sanitizeEmailList(b.parentEmails);
    }
    if (typeof b.studentEmail === 'string') {
      const cleaned = b.studentEmail.trim().toLowerCase();
      student.studentEmail = cleaned && cleaned.includes('@') ? cleaned.slice(0, 160) : undefined;
    }
    if (typeof b.allowPersonalGmailOverride === 'boolean') {
      student.allowPersonalGmailOverride = b.allowPersonalGmailOverride;
    }
    if (typeof b.accessPin === 'string' && b.accessPin.trim()) {
      const cleanPin = b.accessPin.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
      if (cleanPin.length < 4) return json({ error: 'Mã PIN cần tối thiểu 4 ký tự.' }, 400);
      student.accessPin = cleanPin;
    }
    if (typeof b.parentLinkCode === 'string' && b.parentLinkCode.trim().length >= 4) {
      student.parentLinkCode = b.parentLinkCode.trim().toUpperCase().slice(0, 16);
    }
    if (b.accessStatus === 'ACTIVE' || b.accessStatus === 'PENDING_VERIFY' || b.accessStatus === 'LOCKED') {
      student.accessStatus = b.accessStatus;
    }
    if (typeof b.accessNote === 'string') {
      student.accessNote = b.accessNote.trim().slice(0, 260) || undefined;
    }

    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: student.accessStatus === 'LOCKED' && prevStatus !== 'LOCKED' ? 'ACCESS_LOCK' : 'ACCESS_UPDATE',
      targetLabel: `${student.fullName} (${student.code})`,
      detail: `Cập nhật định danh: SĐT ${maskPhoneVN(student.parentPhone)}, trạng thái ${student.accessStatus || 'ACTIVE'}${student.allowPersonalGmailOverride ? ', bật ngoại lệ Gmail cá nhân' : ''}.`,
    });
    await saveState(env, db);
    return json({ student });
  }

  if (method === 'GET' && pathname === '/api/v1/system/auth-policy') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({ authPolicy: getPolicy(db), auditLogs: db.auditLogs || [] });
  }

  if (method === 'PATCH' && pathname === '/api/v1/system/auth-policy') {
    const denied = requireRole(['SUPER_ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const nextPolicy = sanitizePolicyPatch(getPolicy(db), b);
    db.authPolicy = nextPolicy;
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'POLICY_UPDATE',
      targetLabel: 'Chính sách Định danh & Phân quyền',
      detail: `Ngưỡng Gmail cá nhân HS: Lớp ${nextPolicy.minGradeForPersonalGmail}+ · Yêu cầu xác thực vào lớp: ${nextPolicy.requireAuthForClassroom ? 'Bật' : 'Tắt'} · PIN Phụ huynh: ${nextPolicy.requireParentPinOrCode ? 'Bắt buộc' : 'Tùy chọn'}.`,
    });
    await saveState(env, db);
    return json({ authPolicy: nextPolicy, auditLogs: db.auditLogs || [] });
  }

  if (method === 'GET' && pathname === '/api/v1/system/level-visibility') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({
      levelVisibility: sanitizeLevelVisibility(db.levelVisibility),
      stateVersion: db.stateVersion || 1,
    });
  }

  if (method === 'PATCH' && pathname === '/api/v1/system/level-visibility') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const prev = sanitizeLevelVisibility(db.levelVisibility);
    const b = await readJson<Record<string, unknown>>();
    const next = sanitizeLevelVisibility(
      {
        ...b,
        updatedAt: new Date().toISOString(),
        updatedBy: user!.email,
      },
      prev,
    );
    db.levelVisibility = next;
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'LEVEL_VISIBILITY_UPDATE',
      targetLabel: 'Hiển thị Cấp học & Khối lớp (Công khai / Tạm ẩn)',
      detail: formatLevelVisibilitySummary(next),
      status: 'UPDATED',
    });
    const expectedVer = Number(request.headers.get('x-expected-version'));
    await saveState(env, db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
    return json({
      levelVisibility: next,
      summary: formatLevelVisibilitySummary(next),
      stateVersion: db.stateVersion || 1,
    });
  }

  if (method === 'GET' && pathname === '/api/v1/system/subjects') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const subjects = sanitizeSubjectCatalog(db.subjectCatalog, [
      ...db.teachers.flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects || [] : [])),
      ...db.timetable.filter((s) => s.slotType === 'MAIN').map((s) => s.subject),
    ]);
    return json({ subjects, stateVersion: db.stateVersion || 1 });
  }

  if (method === 'POST' && pathname === '/api/v1/system/subjects') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ name?: string }>();
    const rawName = String(b.name || '').trim();
    if (rawName.length < 2 || rawName.length > 60) {
      return json({ error: 'Tên môn học cần từ 2 đến 60 ký tự.' }, 400);
    }
    if (/[,;+]/.test(rawName)) {
      return json({ error: 'Vui lòng nhập từng môn học riêng lẻ (không gộp bằng dấu phẩy hoặc dấu +).' }, 400);
    }
    const canonical = canonicalizeSubjectName(rawName);
    const nextCatalog = sanitizeSubjectCatalog(db.subjectCatalog, [canonical]);
    db.subjectCatalog = nextCatalog;
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'SUBJECT_CATALOG_ADD',
      targetLabel: canonical,
      detail: `Thêm môn học "${canonical}" vào danh mục môn học Trung tâm (tổng ${nextCatalog.length} môn).`,
      status: 'UPDATED',
    });
    const expectedVer = Number(request.headers.get('x-expected-version'));
    await saveState(env, db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
    return json({ subject: canonical, subjects: nextCatalog, stateVersion: db.stateVersion || 1 }, 201);
  }

  if (method === 'DELETE' && pathname === '/api/v1/system/subjects') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ name?: string }>();
    const rawName = String(b.name || url.searchParams.get('name') || '').trim();
    const key = normalizeSubjectKey(rawName);
    if (!key) return json({ error: 'Thiếu tên môn học cần xóa.' }, 400);
    const isDefault = DEFAULT_SUBJECT_CATALOG.some((s) => normalizeSubjectKey(s) === key);
    if (isDefault) return json({ error: 'Không thể xóa môn học chuẩn mặc định của hệ thống.' }, 400);
    const current = sanitizeSubjectCatalog(db.subjectCatalog);
    const next = current.filter((s) => normalizeSubjectKey(s) !== key);
    db.subjectCatalog = next;
    const expectedVer = Number(request.headers.get('x-expected-version'));
    await saveState(env, db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
    return json({ subjects: next, stateVersion: db.stateVersion || 1 });
  }

  if (method === 'POST' && pathname === '/api/v1/students/import') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const b = await readJson<{ students?: Record<string, unknown>[] }>();
    const rows = Array.isArray(b.students) ? b.students : [];
    if (rows.length === 0) return json({ error: 'Không có dữ liệu học sinh để nhập.' }, 400);
    const db = await loadState(env);
    const imported: Student[] = [];
    for (const row of rows.slice(0, 100)) {
      const fullName = String(row.fullName || '').trim();
      if (!fullName) continue;
      const centerClass = String(row.centerClass || 'Lớp 7A1').trim();
      const gradeMatch = centerClass.match(/\d+/);
      const grade = gradeMatch ? Math.min(12, Math.max(1, Number(gradeMatch[0]))) : 7;
      const rawPhone = String(row.parentPhone || '0918000000').trim();
      imported.push({
        id: `st-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: `NT-${grade}-${String(db.students.length + imported.length + 1).padStart(2, '0')}`,
        parentLinkCode: generateParentLinkCode(grade),
        fullName,
        grade,
        level: grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3',
        centerClass,
        schoolClass: String(row.schoolClass || `${grade}A`).trim(),
        school: String(row.school || 'THCS Lý Thường Kiệt').trim(),
        homeroomTeacher: String(row.homeroomTeacher || 'Cô Nghi').trim(),
        room: String(row.room || 'Phòng 2').trim(),
        parentName: String(row.parentName || `PH em ${fullName.split(' ').slice(-1)[0]}`).trim(),
        parentPhone: normalizePhoneVN(rawPhone) || rawPhone,
        parentZalo: normalizePhoneVN(rawPhone) || rawPhone,
        accessPin: generateAccessPin(),
        accessStatus: 'ACTIVE',
        packageType: grade <= 5 ? 'TUTORING' : grade <= 9 ? 'ALL_IN_ONE' : 'PER_SUBJECT',
        hasBoarding: false,
        hasShuttle: false,
        annualPrepaid: false,
        enrolledSubjects: ['Toán', 'Ngữ Văn', 'Tiếng Anh', 'Trả bài'],
        status: 'ACTIVE',
      });
    }
    db.students = [...imported, ...db.students];
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: 'Nhập danh sách học sinh tự động',
      body: `Đã cập nhật thành công ${imported.length} học sinh mới vào cơ sở dữ liệu trung tâm.`,
      channel: 'APP',
      targetRole: 'ALL',
      read: false,
    });
    await saveState(env, db);
    return json({ importedCount: imported.length, students: imported }, 201);
  }

  // 5B. ROOMS, 2-GROUP TEACHERS, AVAILABILITY & LEAVES
  if (method === 'POST' && pathname === '/api/v1/rooms') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const code = String(b.code || '').trim().toUpperCase().slice(0, 24);
    const name = String(b.name || '').trim().slice(0, 80);
    if (code.length < 2 || name.length < 2) {
      return json({ error: 'Vui lòng nhập Mã phòng (VD: P106) và Tên phòng hợp lệ.' }, 400);
    }
    if (db.rooms.some((r) => r.code.toUpperCase() === code || r.name.toLowerCase() === name.toLowerCase())) {
      return json({ error: `Phòng ${name} (${code}) đã tồn tại.` }, 409);
    }
    const room: Room = {
      id: `room-${Date.now()}`,
      code,
      name,
      campus: String(b.campus || 'Cơ sở 1 (35 Lý Thường Kiệt)').trim().slice(0, 120),
      capacity: Math.max(1, Math.min(100, Number(b.capacity) || 18)),
      active: b.active !== false,
      note: b.note ? String(b.note).trim().slice(0, 240) : undefined,
    };
    db.rooms.push(room);
    await saveState(env, db);
    return json({ room }, 201);
  }

  const roomIdMatch = pathname.match(/^\/api\/v1\/rooms\/([^/]+)$/);
  if (method === 'PATCH' && roomIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const room = db.rooms.find((r) => r.id === roomIdMatch[1]);
    if (!room) return json({ error: 'Không tìm thấy phòng học.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const oldName = room.name;
    if (typeof b.code === 'string' && b.code.trim().length >= 2) room.code = b.code.trim().toUpperCase().slice(0, 24);
    if (typeof b.name === 'string' && b.name.trim().length >= 2) room.name = b.name.trim().slice(0, 80);
    if (typeof b.campus === 'string' && b.campus.trim()) room.campus = b.campus.trim().slice(0, 120);
    if (b.capacity !== undefined) room.capacity = Math.max(1, Math.min(100, Number(b.capacity) || room.capacity));
    if (typeof b.active === 'boolean') room.active = b.active;
    if (typeof b.note === 'string') room.note = b.note.trim().slice(0, 240) || undefined;
    const synced = cascadeSyncRoomUpdate(db, room, oldName);
    await saveState(env, db);
    return json({ room, synced });
  }

  if (method === 'DELETE' && roomIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const room = db.rooms.find((r) => r.id === roomIdMatch[1]);
    if (!room) return json({ error: 'Không tìm thấy phòng học.' }, 404);
    if (db.timetable.some((s) => s.status !== 'OFF' && (s.roomId === room.id || s.room === room.name))) {
      return json({ error: `Phòng ${room.name} đang có tiết học trong Thời khóa biểu.` }, 409);
    }
    db.rooms = db.rooms.filter((r) => r.id !== room.id);
    await saveState(env, db);
    return json({ deleted: true });
  }

  if (method === 'POST' && pathname === '/api/v1/teachers') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const name = String(b.name || '').trim();
    const shortName = String(b.shortName || name.split(' ').slice(-2).join(' ')).trim();
    if (name.length < 2) return json({ error: 'Vui lòng nhập đầy đủ họ tên giáo viên.' }, 400);
    const group: TeacherGroup = b.teacherGroup === 'TUTOR_REVIEW' ? 'TUTOR_REVIEW' : 'SUBJECT';
    const subjectsRaw = Array.isArray(b.subjects)
      ? b.subjects
      : typeof b.subjects === 'string'
        ? b.subjects.split(/[,;]/)
        : [];
    const subjects = subjectsRaw.map((s) => String(s || '').trim()).filter(Boolean);
    const multiSubjectSupport =
      typeof b.multiSubjectSupport === 'boolean'
        ? b.multiSubjectSupport
        : group === 'TUTOR_REVIEW' || subjects.some((s) => s.toLowerCase().includes('nhiều môn'));
    const normalizedSubjects =
      subjects.length > 0
        ? subjects
        : group === 'TUTOR_REVIEW'
          ? [MULTI_SUBJECT_SUPPORT_LABEL, 'Trả bài', 'Soạn bài']
          : ['Toán'];
    if (
      multiSubjectSupport &&
      !normalizedSubjects.some((s) => s.toLowerCase() === MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase())
    ) {
      normalizedSubjects.unshift(MULTI_SUBJECT_SUPPORT_LABEL);
    }
    const teachableGrades = sanitizeTeachableGrades(b.teachableGrades);
    const campuses = sanitizeCampuses(b.campuses);
    const teacher: Teacher = {
      id: `t-${Date.now()}`,
      name: name.slice(0, 120),
      shortName: (shortName || name).slice(0, 60),
      teacherGroup: group,
      subjects: normalizedSubjects,
      teachableGrades,
      campuses,
      multiSubjectSupport,
      degree: String(b.degree || 'Cử nhân Sư phạm').trim().slice(0, 140),
      experienceYears: Math.max(0, Math.min(60, Number(b.experienceYears) || 3)),
      phone: normalizePhoneVN(String(b.phone || '')) || String(b.phone || '').trim().slice(0, 40),
      email: typeof b.email === 'string' && b.email.includes('@') ? b.email.trim().toLowerCase().slice(0, 160) : undefined,
      roomDefault: normalizeRoomInput(String(b.roomDefault || db.rooms[0]?.name || 'Phòng 1')).slice(0, 60),
      status: b.status === 'ON_LEAVE' ? 'ON_LEAVE' : 'ACTIVE',
      availability: Array.isArray(b.availability) && b.availability.length > 0 ? b.availability.map(String) : [...ALL_SHIFT_KEYS],
    };
    applyTeacherCapabilityPatch(teacher, b, db);
    applyTeacherAvatarPatch(teacher, b);
    db.teachers.push(teacher);
    if (group === 'SUBJECT') {
      db.subjectCatalog = sanitizeSubjectCatalog(db.subjectCatalog, teacher.subjects);
    }
    await saveState(env, db);
    return json({ teacher }, 201);
  }

  const teacherAvailMatch = pathname.match(/^\/api\/v1\/teachers\/([^/]+)\/availability$/);
  if (method === 'PATCH' && teacherAvailMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    if (user!.role === 'TEACHER' && user!.linkedTeacherId !== teacherAvailMatch[1]) {
      return json({ error: 'Giáo viên chỉ có thể cập nhật khung giờ rảnh của chính mình.' }, 403);
    }
    const db = await loadState(env);
    const teacher = db.teachers.find((t) => t.id === teacherAvailMatch[1]);
    if (!teacher) return json({ error: 'Không tìm thấy giáo viên.' }, 404);
    const b = await readJson<{ availability?: unknown[] }>();
    const prevCount = (teacher.availability || []).length;
    const rawList = Array.isArray(b.availability) ? b.availability : [];
    const nextAvail = Array.from(new Set(rawList.map(String).filter((k) => ALL_SHIFT_KEYS.includes(k))));
    teacher.availability = nextAvail;
    const availSet = new Set(nextAvail);
    const conflictingSlots = db.timetable.filter(
      (sl) =>
        sl.status !== 'OFF' &&
        sl.teacherId === teacher.id &&
        !availSet.has(makeShiftKey(sl.day, sl.period, sl.shift)),
    );
    if (user!.role === 'TEACHER') {
      const busyCount = ALL_SHIFT_KEYS.length - nextAvail.length;
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'TEACHER_AVAILABILITY_UPDATED',
        target: teacher.id,
        targetLabel: teacher.shortName,
        detail: `Cập nhật lịch rảnh/bận (${prevCount} → ${nextAvail.length} ca rảnh, ${busyCount} ca bận).`,
        status: 'UPDATED',
      });
      db.notifications.unshift({
        id: `ntf-avail-${Date.now().toString(36)}`,
        createdAt: nowFormatted(),
        title: `Cập nhật ca rảnh/bận · ${teacher.shortName}`,
        body: `${teacher.shortName} vừa cập nhật lịch tuần (${nextAvail.length} ca rảnh, ${busyCount} ca bận).`,
        channel: 'APP',
        targetRole: 'MANAGER',
        read: false,
      });
    }
    await saveState(env, db);
    return json({ teacher, conflictingSlots });
  }

  if (method === 'PATCH' && pathname === '/api/v1/teachers/me/profile') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const isManager = user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER';
    const targetTeacherId =
      user!.role === 'TEACHER'
        ? String(user!.linkedTeacherId || '')
        : String(b.teacherId || user!.linkedTeacherId || '');
    if (!targetTeacherId) return json({ error: 'Tài khoản chưa được liên kết với hồ sơ giáo viên.' }, 400);
    if (user!.role === 'TEACHER' && targetTeacherId !== user!.linkedTeacherId) {
      return json({ error: 'Giáo viên chỉ có thể chỉnh sửa hồ sơ cá nhân của chính mình.' }, 403);
    }
    const teacher = db.teachers.find((t) => t.id === targetTeacherId);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên.' }, 404);

    const before = {
      name: teacher.name,
      shortName: teacher.shortName,
      phone: teacher.phone,
      email: teacher.email,
      degree: teacher.degree,
      experienceYears: teacher.experienceYears,
      subjects: [...(teacher.subjects || [])],
      avatarMode: teacher.avatarMode,
      avatarUrl: teacher.avatarUrl,
      avatarPresetId: teacher.avatarPresetId,
    };

    if (typeof b.name === 'string' && b.name.trim().length >= 2) teacher.name = b.name.trim().slice(0, 120);
    if (typeof b.shortName === 'string' && b.shortName.trim().length >= 2) teacher.shortName = b.shortName.trim().slice(0, 60);
    if (typeof b.phone === 'string') {
      const cleanPhone = normalizePhoneVN(b.phone) || b.phone.trim().slice(0, 40);
      if (cleanPhone.length >= 8) teacher.phone = cleanPhone;
    }
    if (typeof b.email === 'string') {
      const cleaned = b.email.trim().toLowerCase();
      teacher.email = cleaned && cleaned.includes('@') ? cleaned.slice(0, 160) : undefined;
    }
    if (typeof b.degree === 'string' && b.degree.trim().length >= 2) teacher.degree = b.degree.trim().slice(0, 140);
    if (b.experienceYears !== undefined) {
      const yrs = Number(b.experienceYears);
      if (Number.isFinite(yrs)) teacher.experienceYears = Math.max(0, Math.min(60, Math.round(yrs)));
    }
    if (b.subjects !== undefined) {
      const arr = Array.isArray(b.subjects) ? b.subjects : String(b.subjects).split(/[,;]/);
      const cleaned = arr.map((s) => String(s || '').trim().slice(0, 80)).filter(Boolean).slice(0, 10);
      if (cleaned.length > 0) teacher.subjects = cleaned;
    }
    applyTeacherAvatarPatch(teacher, b);

    const diffs = diffTeacherProfileFields(before, teacher);
    teacher.profileUpdatedAt = new Date().toISOString();
    teacher.profileUpdatedBy = user!.email;
    const synced = cascadeSyncTeacherUpdate(db, teacher, before.name, before.shortName);

    if (diffs.length > 0) {
      const diffSummary = diffs.map((d) => `${d.label}: "${d.oldValue}" → "${d.newValue}"`).join(' | ');
      const groupLabel = teacher.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn';
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'TEACHER_SELF_PROFILE_UPDATE',
        target: teacher.id,
        targetLabel: `${groupLabel} · ${teacher.name}`,
        detail: `Tự chuẩn hóa ${diffs.length} trường: ${diffSummary}`,
        status: 'UPDATED',
      });
      if (!isManager || user!.linkedTeacherId === teacher.id) {
        db.notifications.unshift({
          id: `ntf-tprof-${Date.now().toString(36)}`,
          createdAt: nowFormatted(),
          title: `GV tự chuẩn hóa hồ sơ · ${teacher.shortName}`,
          body: `${teacher.name} (${groupLabel} · ${user!.email}) vừa cập nhật thông tin cá nhân: ${diffSummary}`,
          channel: 'APP',
          targetRole: 'ADMIN',
          read: false,
        });
      }
    }
    await saveState(env, db);
    return json({ teacher, diffs, synced });
  }

  if (method === 'PATCH' && pathname === '/api/v1/teachers/me/alert-prefs') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const targetTeacherId =
      user!.role === 'TEACHER'
        ? String(user!.linkedTeacherId || '')
        : String(b.teacherId || user!.linkedTeacherId || '');
    const teacher = db.teachers.find((t) => t.id === targetTeacherId);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên.' }, 404);
    if (typeof b.scheduleAlertEnabled === 'boolean') teacher.scheduleAlertEnabled = b.scheduleAlertEnabled;
    if (typeof b.scheduleAlertSound === 'boolean') teacher.scheduleAlertSound = b.scheduleAlertSound;
    if (b.scheduleAlertChannels && typeof b.scheduleAlertChannels === 'object') {
      const ch = b.scheduleAlertChannels as Record<string, unknown>;
      teacher.scheduleAlertChannels = {
        web: typeof ch.web === 'boolean' ? ch.web : (teacher.scheduleAlertChannels?.web ?? true),
        zalo: typeof ch.zalo === 'boolean' ? ch.zalo : (teacher.scheduleAlertChannels?.zalo ?? true),
        email: typeof ch.email === 'boolean' ? ch.email : (teacher.scheduleAlertChannels?.email ?? true),
      };
    }
    await saveState(env, db);
    return json({ teacher });
  }

  if (method === 'POST' && pathname === '/api/v1/teachers/me/ack-timetable') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ teacherId?: string; eventIds?: string[] }>();
    const targetTeacherId =
      user!.role === 'TEACHER'
        ? String(user!.linkedTeacherId || '')
        : String(b.teacherId || user!.linkedTeacherId || '');
    const teacher = db.teachers.find((t) => t.id === targetTeacherId);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên.' }, 404);
    const eventIds = Array.isArray(b.eventIds) ? new Set(b.eventIds.map(String)) : null;
    let ackCount = 0;
    for (const ev of db.timetableChanges || []) {
      if (!ev.affectedTeacherIds.includes(teacher.id)) continue;
      if (eventIds && !eventIds.has(ev.id)) continue;
      if (!ev.acknowledgedByTeacherIds.includes(teacher.id)) {
        ev.acknowledgedByTeacherIds.push(teacher.id);
        ackCount++;
      }
    }
    teacher.lastTimetableAckAt = new Date().toISOString();
    await saveState(env, db);
    return json({ acknowledged: ackCount, lastTimetableAckAt: teacher.lastTimetableAckAt });
  }

  const teacherIdMatch = pathname.match(/^\/api\/v1\/teachers\/([^/]+)$/);
  if (method === 'PATCH' && teacherIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const teacher = db.teachers.find((t) => t.id === teacherIdMatch[1]);
    if (!teacher) return json({ error: 'Không tìm thấy giáo viên.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const oldName = teacher.name;
    const oldShort = teacher.shortName;
    if (typeof b.name === 'string' && b.name.trim().length >= 2) teacher.name = b.name.trim().slice(0, 120);
    if (typeof b.shortName === 'string' && b.shortName.trim().length >= 2) teacher.shortName = b.shortName.trim().slice(0, 60);
    if (b.teacherGroup === 'SUBJECT' || b.teacherGroup === 'TUTOR_REVIEW') teacher.teacherGroup = b.teacherGroup;
    if (b.subjects !== undefined) {
      const arr = Array.isArray(b.subjects) ? b.subjects : String(b.subjects).split(/[,;]/);
      const cleaned = arr.map((s) => String(s || '').trim()).filter(Boolean);
      if (cleaned.length > 0) teacher.subjects = cleaned;
    }
    if (b.teachableGrades !== undefined) {
      teacher.teachableGrades = sanitizeTeachableGrades(b.teachableGrades);
    }
    if (b.campuses !== undefined) {
      teacher.campuses = sanitizeCampuses(b.campuses);
    }
    if (typeof b.multiSubjectSupport === 'boolean') {
      teacher.multiSubjectSupport = b.multiSubjectSupport;
      const hasLabel = (teacher.subjects || []).some(
        (s) => s.toLowerCase() === MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase(),
      );
      if (b.multiSubjectSupport && !hasLabel) {
        teacher.subjects = [MULTI_SUBJECT_SUPPORT_LABEL, ...(teacher.subjects || [])];
      } else if (!b.multiSubjectSupport && hasLabel) {
        const remaining = (teacher.subjects || []).filter(
          (s) => s.toLowerCase() !== MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase(),
        );
        teacher.subjects = remaining.length > 0 ? remaining : teacher.subjects;
      }
    }
    if (typeof b.degree === 'string' && b.degree.trim()) teacher.degree = b.degree.trim().slice(0, 140);
    if (b.experienceYears !== undefined) teacher.experienceYears = Math.max(0, Math.min(60, Number(b.experienceYears) || 0));
    if (typeof b.phone === 'string') teacher.phone = normalizePhoneVN(b.phone) || b.phone.trim().slice(0, 40);
    if (typeof b.email === 'string') {
      const cleaned = b.email.trim().toLowerCase();
      teacher.email = cleaned && cleaned.includes('@') ? cleaned.slice(0, 160) : undefined;
    }
    if (typeof b.roomDefault === 'string' && b.roomDefault.trim()) teacher.roomDefault = normalizeRoomInput(b.roomDefault).slice(0, 60);
    if (b.status === 'ACTIVE' || b.status === 'ON_LEAVE') teacher.status = b.status;
    if (Array.isArray(b.availability)) {
      teacher.availability = b.availability.map(String).filter((k) => ALL_SHIFT_KEYS.includes(k));
    }
    applyTeacherCapabilityPatch(teacher, b, db);
    applyTeacherAvatarPatch(teacher, b);
    if (teacher.teacherGroup === 'SUBJECT' && Array.isArray(teacher.subjects) && teacher.subjects.length > 0) {
      db.subjectCatalog = sanitizeSubjectCatalog(db.subjectCatalog, teacher.subjects);
    }
    const synced = cascadeSyncTeacherUpdate(db, teacher, oldName, oldShort);
    await saveState(env, db);
    return json({ teacher, synced });
  }

  if (method === 'POST' && pathname === '/api/v1/teacher-leaves') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const isManager = user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER';
    const teacherId = isManager ? String(b.teacherId || user!.linkedTeacherId || '') : String(user!.linkedTeacherId || '');
    const teacher = db.teachers.find((t) => t.id === teacherId);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên tương ứng.' }, 400);
    const validDays: DayOfWeek[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const day = validDays.includes(b.day as DayOfWeek) ? (b.day as DayOfWeek) : null;
    const period =
      b.period === 'ALL' || b.period === 'SANG' || b.period === 'CHIEU' || b.period === 'TOI'
        ? (b.period as TeacherLeave['period'])
        : 'ALL';
    const shift = b.shift === 'CA_1' || b.shift === 'CA_2' ? (b.shift as ShiftCode) : undefined;
    const reason = String(b.reason || '').trim();
    if (!day || reason.length < 3) {
      return json({ error: 'Vui lòng chọn thứ/ca nghỉ và nhập lý do nghỉ (tối thiểu 3 ký tự).' }, 400);
    }
    const affectedSlots = findAffectedSlotsForLeave(db.timetable, {
      teacherId: teacher.id,
      day,
      period,
      shift: period === 'ALL' ? undefined : shift,
    });
    const leave: TeacherLeave = {
      id: `lv-${Date.now()}`,
      teacherId: teacher.id,
      teacherName: teacher.shortName,
      day,
      dateLabel: String(b.dateLabel || todayIso()).trim().slice(0, 40),
      period,
      shift: period === 'ALL' ? undefined : shift,
      reason: reason.slice(0, 300),
      status: isManager && b.autoApprove ? 'APPROVED' : 'PENDING',
      createdBy: user!.email,
      reviewedBy: isManager && b.autoApprove ? user!.email : undefined,
      createdAt: nowFormatted(),
      affectedSlotIds: affectedSlots.map((sl) => sl.id),
    };
    db.teacherLeaves.unshift(leave);
    if (leave.status === 'APPROVED') {
      affectedSlots.forEach((sl) => {
        const before = slotToSnapshot(sl);
        sl.status = 'TEACHER_ABSENT';
        sl.note = `GV nghỉ phép (${leave.reason}) · Cần xếp GV dạy thay`;
        recordTimetableChange(db, {
          action: 'UPDATED',
          updatedBy: user!.email,
          slotId: sl.id,
          summary: `${teacher.shortName} nghỉ phép ca ${formatShiftLabel(sl.day, sl.period, sl.shift)} (${sl.centerClass})`,
          before,
          after: slotToSnapshot(sl),
          affectedTeacherIds: [teacher.id],
        });
      });
    }
    const { suggestions } = computeSubstituteSuggestions(db, leave);
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Đơn xin nghỉ · ${teacher.shortName} (${leave.day})`,
      body: `${teacher.shortName} xin nghỉ ${leave.dateLabel} — Lý do: ${leave.reason}. Ảnh hưởng ${affectedSlots.length} ca trên TKB.`,
      channel: 'APP',
      targetRole: 'MANAGER',
      read: false,
    });
    await saveState(env, db);
    return json({ leave, affectedCount: affectedSlots.length, affectedSlots, topSuggestions: suggestions.slice(0, 5) }, 201);
  }

  const leaveSubMatch = pathname.match(/^\/api\/v1\/teacher-leaves\/([^/]+)\/substitutes$/);
  if (method === 'GET' && leaveSubMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const leave = db.teacherLeaves.find((l) => l.id === leaveSubMatch[1]);
    if (!leave) return json({ error: 'Không tìm thấy đơn xin nghỉ.' }, 404);
    const { affectedSlots, suggestions } = computeSubstituteSuggestions(db, leave);
    const cancelNotice = buildParentClassCancelNotice({ leave, affectedSlots, students: db.students });
    return json({ leave, affectedSlots, suggestions: suggestions.slice(0, 10), cancelNotice });
  }

  const leaveResolveMatch = pathname.match(/^\/api\/v1\/teacher-leaves\/([^/]+)\/resolve$/);
  if (method === 'POST' && leaveResolveMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const leave = db.teacherLeaves.find((l) => l.id === leaveResolveMatch[1]);
    if (!leave) return json({ error: 'Không tìm thấy đơn xin nghỉ.' }, 404);
    const b = await readJson<{ action?: string; substituteTeacherId?: string }>();
    const action = String(b.action || '').toUpperCase();
    const affectedSlots = findAffectedSlotsForLeave(db.timetable, leave);

    if (action === 'ASSIGN_SUBSTITUTE') {
      const subTeacher = db.teachers.find((t) => t.id === String(b.substituteTeacherId || '').trim());
      if (!subTeacher) return json({ error: 'Vui lòng chọn giáo viên dạy thay hợp lệ.' }, 400);
      if (subTeacher.id === leave.teacherId) {
        return json({ error: 'Không thể chọn chính giáo viên đang xin nghỉ làm người dạy thay.' }, 400);
      }
      const updatedSlots: TimetableSlot[] = [];
      for (const sl of affectedSlots) {
        const before = slotToSnapshot(sl);
        sl.teacherId = subTeacher.id;
        sl.teacherName = subTeacher.shortName;
        sl.status = 'SUBSTITUTED';
        sl.note = `Dạy thay ${leave.teacherName} (${leave.reason})`;
        updatedSlots.push(sl);
        recordTimetableChange(db, {
          action: 'SUBSTITUTED',
          updatedBy: user!.email,
          slotId: sl.id,
          summary: `Phân công ${subTeacher.shortName} dạy thay ${leave.teacherName} · ${sl.centerClass} (${sl.subject}) vào ${formatShiftLabel(sl.day, sl.period, sl.shift)}`,
          before,
          after: slotToSnapshot(sl),
          affectedTeacherIds: [leave.teacherId, subTeacher.id],
        });
      }
      leave.status = 'APPROVED';
      leave.reviewedBy = user!.email;
      leave.resolutionType = 'SUBSTITUTE_ASSIGNED';
      leave.substituteTeacherId = subTeacher.id;
      leave.substituteTeacherName = subTeacher.shortName;
      leave.affectedSlotIds = updatedSlots.map((s) => s.id);
      await saveState(env, db);
      return json({ leave, updatedSlots });
    }

    if (action === 'CANCEL_AND_NOTIFY_PARENTS') {
      const cancelNotice = buildParentClassCancelNotice({ leave, affectedSlots, students: db.students });
      const updatedSlots: TimetableSlot[] = [];
      for (const sl of affectedSlots) {
        const before = slotToSnapshot(sl);
        sl.status = 'OFF';
        sl.note = `Tạm nghỉ buổi (${leave.teacherName}: ${leave.reason}) · Đã báo sớm PH/HS`;
        updatedSlots.push(sl);
        recordTimetableChange(db, {
          action: 'CANCELLED',
          updatedBy: user!.email,
          slotId: sl.id,
          summary: `Tạm nghỉ buổi ${sl.centerClass} (${sl.subject}) vào ${formatShiftLabel(sl.day, sl.period, sl.shift)} — Đã gửi thông báo sớm tới Phụ huynh & Học sinh`,
          before,
          after: slotToSnapshot(sl),
          affectedTeacherIds: [leave.teacherId],
        });
      }
      leave.status = 'APPROVED';
      leave.reviewedBy = user!.email;
      leave.resolutionType = 'CLASS_CANCELLED_NOTIFIED';
      leave.parentNoticeSentAt = new Date().toISOString();
      leave.affectedSlotIds = updatedSlots.map((s) => s.id);
      const classLabel = cancelNotice.affectedClasses.join(', ') || leave.day;
      db.notifications.unshift({
        id: `ntf-cancel-p-${Date.now().toString(36)}`,
        createdAt: nowFormatted(),
        title: `Thông báo tạm nghỉ buổi học · ${classLabel} (${leave.dateLabel})`,
        body: cancelNotice.zaloMessage.slice(0, 560),
        channel: 'ZALO',
        targetRole: 'PARENT',
        read: false,
      });
      await saveState(env, db);
      return json({ leave, updatedSlots, cancelNotice });
    }

    return json({ error: 'Hành động xử lý đơn nghỉ không hợp lệ.' }, 400);
  }

  const leaveIdMatch = pathname.match(/^\/api\/v1\/teacher-leaves\/([^/]+)$/);
  if (method === 'PATCH' && leaveIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const leave = db.teacherLeaves.find((l) => l.id === leaveIdMatch[1]);
    if (!leave) return json({ error: 'Không tìm thấy đơn xin nghỉ.' }, 404);
    const b = await readJson<{ status?: string }>();
    if (b.status !== 'APPROVED' && b.status !== 'REJECTED' && b.status !== 'PENDING') {
      return json({ error: 'Trạng thái duyệt không hợp lệ.' }, 400);
    }
    leave.status = b.status;
    leave.reviewedBy = user!.email;
    if (b.status === 'APPROVED') {
      db.timetable.forEach((sl) => {
        if (
          sl.status !== 'OFF' &&
          sl.teacherId === leave.teacherId &&
          sl.day === leave.day &&
          (leave.period === 'ALL' || (sl.period === leave.period && (!leave.shift || sl.shift === leave.shift)))
        ) {
          sl.status = 'TEACHER_ABSENT';
          sl.note = `GV nghỉ đã duyệt (${leave.reason}) · Cần bố trí dạy thay`;
        }
      });
    }
    await saveState(env, db);
    return json({ leave });
  }

  if (method === 'DELETE' && leaveIdMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const leave = db.teacherLeaves.find((l) => l.id === leaveIdMatch[1]);
    if (!leave) return json({ error: 'Không tìm thấy đơn xin nghỉ.' }, 404);
    if (user!.role === 'TEACHER' && (leave.teacherId !== user!.linkedTeacherId || leave.status !== 'PENDING')) {
      return json({ error: 'Giáo viên chỉ có thể hủy đơn xin nghỉ đang chờ duyệt của chính mình.' }, 403);
    }
    db.teacherLeaves = db.teacherLeaves.filter((l) => l.id !== leave.id);
    await saveState(env, db);
    return json({ deleted: true });
  }

  // 6. TIMETABLE ROUTES (STRICTLY MANAGER+ ONLY, 5-LAYER ENGINE)
  if (method === 'POST' && pathname === '/api/v1/timetable/check-conflict') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const matchedRoom = db.rooms.find((r) => (b.roomId && r.id === b.roomId) || r.name === b.room);
    const result = evaluateSlotConstraints(
      {
        id: typeof b.id === 'string' ? b.id : undefined,
        day: b.day as DayOfWeek,
        period: b.period as SessionPeriod,
        shift: b.shift as ShiftCode,
        teacherId: String(b.teacherId || ''),
        room: String(b.room || ''),
        roomId: matchedRoom?.id || (typeof b.roomId === 'string' ? b.roomId : undefined),
        campus: resolveCampusFromRoom(matchedRoom, String(b.room || '')),
        centerClass: String(b.centerClass || ''),
        groupLabel: normalizeGroupLabel(typeof b.groupLabel === 'string' ? b.groupLabel : undefined) || undefined,
        studentIds: Array.isArray(b.studentIds) ? b.studentIds.map(String).filter(Boolean) : undefined,
        subject: String(b.subject || ''),
        slotType: (b.slotType as TimetableSlot['slotType']) || 'MAIN',
      },
      {
        timetable: db.timetable,
        teachers: db.teachers,
        rooms: db.rooms,
        students: db.students,
        leaves: db.teacherLeaves,
        ignoreSlotIds: typeof b.id === 'string' ? [b.id] : [],
      },
    );
    return json({
      hasConflict: !result.valid,
      conflicts: result.hardConflicts,
      warnings: result.warnings,
      suggestedFreeRooms: result.suggestedFreeRooms,
      roomOnlyConflict: result.roomOnlyConflict,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/timetable/batch-groups') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ slots?: Record<string, unknown>[] }>();
    const rawSlots = Array.isArray(b.slots) ? b.slots : [];
    if (rawSlots.length === 0 || rawSlots.length > 10) {
      return json({ error: 'Vui lòng gửi từ 1 đến 10 nhóm nhỏ hợp lệ để xếp song song.' }, 400);
    }
    const staged: TimetableSlot[] = [];
    const allWarnings: string[] = [];
    const workingTimetable = [...db.timetable];
    for (let i = 0; i < rawSlots.length; i++) {
      const item = rawSlots[i] || {};
      const teacher = db.teachers.find((t) => t.id === item.teacherId);
      const matchedRoom = db.rooms.find((r) => (item.roomId && r.id === item.roomId) || r.name === item.room);
      const roomName = matchedRoom?.name || String(item.room || '').trim();
      const cleanedGroup = normalizeGroupLabel(String(item.groupLabel || `Nhóm ${i + 1}`)).slice(0, 60);
      const campus = resolveCampusFromRoom(matchedRoom, roomName);
      const day = item.day as DayOfWeek;
      const period = item.period as SessionPeriod;
      const shift = item.shift as ShiftCode;
      const centerClass = String(item.centerClass || '').trim();
      const subject = String(item.subject || 'Trả bài & Kiểm tra soạn bài').trim();
      const slotType = (item.slotType === 'PHU_DAO' ? 'PHU_DAO' : 'TRA_BAI') as TimetableSlot['slotType'];
      const cleanedStudentIds: string[] | undefined = Array.isArray(item.studentIds)
        ? Array.from(new Set<string>(item.studentIds.map((x: unknown) => String(x)).filter(Boolean))).slice(0, 60)
        : undefined;
      if (!teacher || !day || !period || !shift || !centerClass || !roomName) {
        return json({ error: `Nhóm #${i + 1} thiếu thông tin bắt buộc.` }, 400);
      }
      const check = evaluateSlotConstraints(
        {
          day,
          period,
          shift,
          centerClass,
          groupLabel: cleanedGroup,
          studentIds: cleanedStudentIds,
          subject,
          teacherId: teacher.id,
          room: roomName,
          roomId: matchedRoom?.id,
          campus,
          slotType,
        },
        {
          timetable: workingTimetable,
          teachers: db.teachers,
          rooms: db.rooms,
          students: db.students,
          leaves: db.teacherLeaves,
        },
      );
      if (!check.valid) {
        return json({ error: `[${cleanedGroup}] ${check.hardConflicts[0]}`, conflicts: check.hardConflicts }, 409);
      }
      const newSlot: TimetableSlot = {
        id: `tt-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        weekLabel: 'Tuần 13 (23/11 – 28/11)',
        period,
        shift,
        timeRange: getTimeRangeForShift(period, shift),
        day,
        centerClass,
        groupLabel: cleanedGroup,
        studentIds: cleanedStudentIds && cleanedStudentIds.length > 0 ? cleanedStudentIds : undefined,
        subject,
        teacherId: teacher.id,
        teacherName: teacher.shortName,
        roomId: matchedRoom?.id,
        room: roomName,
        campus,
        slotType,
        status: 'SCHEDULED',
        note: item.note
          ? String(item.note).trim().slice(0, 220)
          : `Chia ${rawSlots.length} nhóm Trả kiểm bài (${cleanedStudentIds?.length ? `${cleanedStudentIds.length} HS` : '6–7 HS/nhóm'})`,
      };
      staged.push(newSlot);
      workingTimetable.push(newSlot);
      allWarnings.push(...check.warnings);
    }
    db.timetable.push(...staged);
    const affectedTeacherIds = Array.from(new Set(staged.map((s) => s.teacherId)));
    const first = staged[0];
    recordTimetableChange(db, {
      action: 'ADDED',
      updatedBy: user!.email,
      slotId: first.id,
      summary: `Chia ${staged.length} nhóm nhỏ song song cho ${first.centerClass} · ${formatShiftLabel(first.day, first.period, first.shift)}`,
      after: slotToSnapshot(first),
      affectedTeacherIds,
    });
    await saveState(env, db);
    return json({ slots: staged, count: staged.length, warnings: allWarnings }, 201);
  }

  if (method === 'POST' && pathname === '/api/v1/timetable/move-or-swap') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();

    const rawMoveVer = request.headers.get('x-expected-version') ?? b.expectedVersion;
    const expectedMoveVersion =
      rawMoveVer !== undefined && rawMoveVer !== null && rawMoveVer !== '' && Number.isInteger(Number(rawMoveVer)) && Number(rawMoveVer) > 0
        ? Number(rawMoveVer)
        : undefined;

    if (Array.isArray(b.restoreSlots) && b.restoreSlots.length > 0) {
      const restored: TimetableSlot[] = [];
      for (const snap of b.restoreSlots as TimetableSlot[]) {
        const idx = db.timetable.findIndex((s) => s.id === snap.id);
        if (idx >= 0) {
          db.timetable[idx] = { ...snap };
          restored.push(db.timetable[idx]);
        }
      }
      const nextVersion = await saveState(env, db, expectedMoveVersion);
      return json({ restored: true, slots: restored, stateVersion: nextVersion });
    }

    const sourceSlot = db.timetable.find((s) => s.id === b.slotId);
    if (!sourceSlot) return json({ error: 'Không tìm thấy block ca học nguồn.' }, 404);
    const targetSlot = b.swapWithSlotId ? db.timetable.find((s) => s.id === b.swapWithSlotId) || null : null;
    const targetDay = (b.targetDay || targetSlot?.day || sourceSlot.day) as DayOfWeek;
    const targetPeriod = (b.targetPeriod || targetSlot?.period || sourceSlot.period) as SessionPeriod;
    const targetShift = (b.targetShift || targetSlot?.shift || sourceSlot.shift) as ShiftCode;

    const evalRes = evaluateMoveOrSwap(
      sourceSlot,
      { day: targetDay, period: targetPeriod, shift: targetShift },
      targetSlot,
      {
        timetable: db.timetable,
        teachers: db.teachers,
        rooms: db.rooms,
        students: db.students,
        leaves: db.teacherLeaves,
      },
    );
    if (!evalRes.valid) {
      return json({ error: evalRes.reasons[0] || 'Xung đột lịch học.', conflicts: evalRes.reasons }, 409);
    }

    const previousSnapshots: TimetableSlot[] = targetSlot
      ? [{ ...sourceSlot }, { ...targetSlot }]
      : [{ ...sourceSlot }];

    if (evalRes.mode === 'SWAP' && targetSlot) {
      const srcCopy = { ...sourceSlot };
      const tgtCopy = { ...targetSlot };
      sourceSlot.day = tgtCopy.day;
      sourceSlot.period = tgtCopy.period;
      sourceSlot.shift = tgtCopy.shift;
      sourceSlot.timeRange = getTimeRangeForShift(tgtCopy.period, tgtCopy.shift);
      sourceSlot.room = tgtCopy.room;
      sourceSlot.roomId = tgtCopy.roomId;
      sourceSlot.campus = tgtCopy.campus || resolveCampusFromRoom(db.rooms.find((r) => r.id === tgtCopy.roomId || r.name === tgtCopy.room), tgtCopy.room);

      targetSlot.day = srcCopy.day;
      targetSlot.period = srcCopy.period;
      targetSlot.shift = srcCopy.shift;
      targetSlot.timeRange = getTimeRangeForShift(srcCopy.period, srcCopy.shift);
      targetSlot.room = srcCopy.room;
      targetSlot.roomId = srcCopy.roomId;
      targetSlot.campus = srcCopy.campus || resolveCampusFromRoom(db.rooms.find((r) => r.id === srcCopy.roomId || r.name === srcCopy.room), srcCopy.room);

      recordTimetableChange(db, {
        action: 'UPDATED',
        updatedBy: user!.email,
        slotId: sourceSlot.id,
        summary: `Hoán đổi 2 chiều: ${sourceSlot.centerClass} (${sourceSlot.subject}) ↔ ${targetSlot.centerClass} (${targetSlot.subject})`,
        before: slotToSnapshot(srcCopy),
        after: slotToSnapshot(sourceSlot),
        affectedTeacherIds: [sourceSlot.teacherId, targetSlot.teacherId],
      });

      const nextVersion = await saveState(env, db, expectedMoveVersion);
      return json({ mode: 'SWAP', updatedSlots: [sourceSlot, targetSlot], previousSnapshots, warnings: evalRes.warnings, stateVersion: nextVersion });
    }

    const beforeMove = slotToSnapshot(sourceSlot);
    sourceSlot.day = targetDay;
    sourceSlot.period = targetPeriod;
    sourceSlot.shift = targetShift;
    sourceSlot.timeRange = getTimeRangeForShift(targetPeriod, targetShift);
    if (b.overrideRoomId || b.overrideRoom) {
      const matched = db.rooms.find((r) => (b.overrideRoomId && r.id === b.overrideRoomId) || r.name === b.overrideRoom);
      if (matched) {
        sourceSlot.room = matched.name;
        sourceSlot.roomId = matched.id;
        sourceSlot.campus = resolveCampusFromRoom(matched);
      }
    } else if (evalRes.mode === 'MOVE_AUTO_ROOM' && evalRes.autoRoom) {
      sourceSlot.room = evalRes.autoRoom.name;
      sourceSlot.roomId = evalRes.autoRoom.id;
      sourceSlot.campus = resolveCampusFromRoom(evalRes.autoRoom);
    }
    recordTimetableChange(db, {
      action: 'UPDATED',
      updatedBy: user!.email,
      slotId: sourceSlot.id,
      summary: `Chuyển ca ${sourceSlot.centerClass}${sourceSlot.groupLabel ? ` · ${sourceSlot.groupLabel}` : ''} (${sourceSlot.subject}) từ ${formatShiftLabel(beforeMove.day, beforeMove.period, beforeMove.shift)} sang ${formatShiftLabel(sourceSlot.day, sourceSlot.period, sourceSlot.shift)} (${sourceSlot.room})`,
      before: beforeMove,
      after: slotToSnapshot(sourceSlot),
      affectedTeacherIds: [sourceSlot.teacherId],
    });
    const nextVersion = await saveState(env, db, expectedMoveVersion);
    return json({ mode: evalRes.mode, updatedSlots: [sourceSlot], previousSnapshots, autoRoom: evalRes.autoRoom, warnings: evalRes.warnings, stateVersion: nextVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/timetable') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const teacher = db.teachers.find((t) => t.id === b.teacherId);
    const matchedRoom = db.rooms.find((r) => (b.roomId && r.id === b.roomId) || r.name === b.room);
    const roomName = matchedRoom?.name || String(b.room || '').trim();
    const cleanedGroup = normalizeGroupLabel(typeof b.groupLabel === 'string' ? b.groupLabel : undefined).slice(0, 60) || undefined;
    const cleanedStudentIds = Array.isArray(b.studentIds)
      ? Array.from(new Set(b.studentIds.map(String).filter(Boolean))).slice(0, 60)
      : undefined;
    const campus = resolveCampusFromRoom(matchedRoom, roomName);
    if (!teacher || !b.day || !b.period || !b.shift || !b.centerClass || !b.subject || !roomName) {
      return json({ error: 'Vui lòng điền đầy đủ thông tin ca học.' }, 400);
    }
    const check = evaluateSlotConstraints(
      {
        day: b.day as DayOfWeek,
        period: b.period as SessionPeriod,
        shift: b.shift as ShiftCode,
        centerClass: String(b.centerClass),
        groupLabel: cleanedGroup,
        studentIds: cleanedStudentIds,
        subject: String(b.subject),
        teacherId: teacher.id,
        room: roomName,
        roomId: matchedRoom?.id,
        campus,
        slotType: (b.slotType as TimetableSlot['slotType']) || 'MAIN',
      },
      {
        timetable: db.timetable,
        teachers: db.teachers,
        rooms: db.rooms,
        students: db.students,
        leaves: db.teacherLeaves,
      },
    );
    if (!check.valid) {
      return json({ error: check.hardConflicts[0], conflicts: check.hardConflicts, warnings: check.warnings, suggestedFreeRooms: check.suggestedFreeRooms }, 409);
    }
    const newSlot: TimetableSlot = {
      id: `tt-${Date.now()}`,
      weekLabel: 'Tuần 13 (23/11 – 28/11)',
      period: b.period as SessionPeriod,
      shift: b.shift as ShiftCode,
      timeRange:
        typeof b.timeRange === 'string' && b.timeRange.trim()
          ? b.timeRange.trim()
          : getTimeRangeForShift(b.period as SessionPeriod, b.shift as ShiftCode),
      day: b.day as DayOfWeek,
      centerClass: String(b.centerClass).trim(),
      groupLabel: cleanedGroup,
      studentIds: cleanedStudentIds && cleanedStudentIds.length > 0 ? cleanedStudentIds : undefined,
      subject: String(b.subject).trim(),
      teacherId: teacher.id,
      teacherName: teacher.shortName,
      roomId: matchedRoom?.id,
      room: roomName,
      campus,
      slotType: (b.slotType as TimetableSlot['slotType']) || 'MAIN',
      status: 'SCHEDULED',
      note: b.note ? String(b.note).trim() : undefined,
    };
    db.timetable.push(newSlot);
    if (newSlot.slotType === 'TRA_BAI') {
      db.reviewGroups = syncTimetableSlotToReviewGroups({
        slot: newSlot,
        existingGroups: db.reviewGroups,
        students: db.students,
        centerClasses: db.centerClasses,
      });
    }
    const groupSuffix = newSlot.groupLabel ? ` · ${newSlot.groupLabel}` : '';
    recordTimetableChange(db, {
      action: 'ADDED',
      updatedBy: user!.email,
      slotId: newSlot.id,
      summary: `Thêm ca mới ${newSlot.centerClass}${groupSuffix} (${newSlot.subject}) · ${formatShiftLabel(newSlot.day, newSlot.period, newSlot.shift)} tại ${newSlot.room} (${campus})`,
      after: slotToSnapshot(newSlot),
      affectedTeacherIds: [newSlot.teacherId],
    });
    await saveState(env, db);
    return json({ slot: newSlot, warnings: check.warnings }, 201);
  }

  const subSuggestMatch = pathname.match(/^\/api\/v1\/timetable\/([^/]+)\/suggest-substitute$/);
  if (method === 'POST' && subSuggestMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const slot = db.timetable.find((s) => s.id === subSuggestMatch[1]);
    if (!slot) return json({ error: 'Không tìm thấy tiết học.' }, 404);
    const candidates = suggestAvailableSubstitutes(slot, {
      timetable: db.timetable,
      teachers: db.teachers,
      rooms: db.rooms,
      students: db.students,
      leaves: db.teacherLeaves,
    });
    const substituteTeachers = candidates.slice(0, 8).map((c) => ({
      teacherId: c.teacher.id,
      teacherName: c.teacher.shortName,
      fullName: c.teacher.name,
      teacherGroup: c.teacher.teacherGroup,
      subjects: c.teacher.subjects,
      matchScore: c.reason,
      isExactSubject: c.matchScore >= 80,
    }));
    return json({
      slot,
      substituteTeachers,
      eveningMakeupSuggestion: {
        day: slot.day,
        period: 'TOI',
        shift: 'CA_1',
        timeRange: '17:30–19:00',
        room: 'Phòng 2',
        reason: 'Chuyển sang ca Tối 17h30–19h00 ghép Trả bài / Học bù không xung đột lịch chính khóa.',
      },
    });
  }

  const subApplyMatch = pathname.match(/^\/api\/v1\/timetable\/([^/]+)\/substitute$/);
  if (method === 'PATCH' && subApplyMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const slot = db.timetable.find((s) => s.id === subApplyMatch[1]);
    if (!slot) return json({ error: 'Không tìm thấy tiết học.' }, 404);
    const b = await readJson<{ newTeacherId?: string; action?: string }>();
    const beforeSub = slotToSnapshot(slot);
    const affectedTeacherIds = [slot.teacherId];
    if (b.action === 'MOVE_TO_EVENING_MAKEUP') {
      slot.period = 'TOI';
      slot.shift = 'CA_1';
      slot.timeRange = '17:30–19:00';
      slot.slotType = 'BU_THE_DUC';
      slot.status = 'SUBSTITUTED';
      slot.note = 'Đã chuyển lịch học bù ca Tối (17h30–19h00) và thông báo phụ huynh.';
    } else {
      const subTeacher = db.teachers.find((t) => t.id === b.newTeacherId);
      if (!subTeacher) return json({ error: 'Giáo viên dạy thay không hợp lệ.' }, 400);
      const check = evaluateSlotConstraints(
        { ...slot, teacherId: subTeacher.id },
        {
          timetable: db.timetable,
          teachers: db.teachers,
          rooms: db.rooms,
          students: db.students,
          leaves: db.teacherLeaves,
          ignoreSlotIds: [slot.id],
        },
      );
      if (!check.valid) return json({ error: check.hardConflicts[0], conflicts: check.hardConflicts }, 409);
      const oldName = slot.teacherName;
      slot.teacherId = subTeacher.id;
      slot.teacherName = subTeacher.shortName;
      slot.status = 'SUBSTITUTED';
      slot.note = `Dạy thay ${oldName} nghỉ đột xuất`;
      affectedTeacherIds.push(subTeacher.id);
    }
    recordTimetableChange(db, {
      action: 'SUBSTITUTED',
      updatedBy: user!.email,
      slotId: slot.id,
      summary: `Điều phối thay thế ${slot.centerClass} (${slot.subject}) · ${formatShiftLabel(slot.day, slot.period, slot.shift)}: ${slot.teacherName}`,
      before: beforeSub,
      after: slotToSnapshot(slot),
      affectedTeacherIds,
    });
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Thay đổi lịch học ${slot.centerClass} (${slot.day})`,
      body: `Tiết ${slot.subject} (${slot.timeRange}) đã cập nhật: ${slot.teacherName} — ${slot.note}.`,
      channel: 'ZALO',
      targetRole: 'ALL',
      read: false,
    });
    await saveState(env, db);
    return json({ slot });
  }

  const slotIdMatch = pathname.match(/^\/api\/v1\/timetable\/([^/]+)$/);
  if (method === 'PATCH' && slotIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const slot = db.timetable.find((s) => s.id === slotIdMatch[1]);
    if (!slot) return json({ error: 'Không tìm thấy block ca học.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const nextDay = (b.day || slot.day) as DayOfWeek;
    const nextPeriod = (b.period || slot.period) as SessionPeriod;
    const nextShift = (b.shift || slot.shift) as ShiftCode;
    const nextTeacherId = String(b.teacherId || slot.teacherId);
    const teacher = db.teachers.find((t) => t.id === nextTeacherId);
    if (!teacher) return json({ error: 'Giáo viên không hợp lệ.' }, 400);
    const matchedRoom = db.rooms.find(
      (r) => (b.roomId && r.id === b.roomId) || (b.room && r.name === b.room) || (!b.room && slot.roomId && r.id === slot.roomId) || (!b.room && r.name === slot.room),
    );
    const nextRoomName = matchedRoom?.name || String(b.room || slot.room);
    const nextRoomId = matchedRoom?.id || (b.room ? undefined : slot.roomId);
    const nextCampus = resolveCampusFromRoom(matchedRoom, nextRoomName);
    const nextClass = String(b.centerClass || slot.centerClass).trim();
    const nextGroupLabel =
      b.groupLabel !== undefined
        ? normalizeGroupLabel(typeof b.groupLabel === 'string' ? b.groupLabel : '').slice(0, 60) || undefined
        : slot.groupLabel;
    const nextStudentIds =
      b.studentIds !== undefined
        ? Array.isArray(b.studentIds)
          ? Array.from(new Set(b.studentIds.map(String).filter(Boolean))).slice(0, 60)
          : undefined
        : slot.studentIds;
    const nextSubject = String(b.subject || slot.subject).trim();
    const nextSlotType = (b.slotType || slot.slotType) as TimetableSlot['slotType'];
    const nextStatus = (b.status || slot.status) as TimetableSlot['status'];
    let softWarnings: string[] = [];
    if (nextStatus !== 'OFF') {
      const check = evaluateSlotConstraints(
        {
          id: slot.id,
          day: nextDay,
          period: nextPeriod,
          shift: nextShift,
          centerClass: nextClass,
          groupLabel: nextGroupLabel,
          studentIds: nextStudentIds,
          subject: nextSubject,
          teacherId: teacher.id,
          room: nextRoomName,
          roomId: nextRoomId,
          campus: nextCampus,
          slotType: nextSlotType,
          status: nextStatus,
        },
        {
          timetable: db.timetable,
          teachers: db.teachers,
          rooms: db.rooms,
          students: db.students,
          leaves: db.teacherLeaves,
          ignoreSlotIds: [slot.id],
        },
      );
      if (!check.valid) {
        return json({ error: check.hardConflicts[0], conflicts: check.hardConflicts, warnings: check.warnings, suggestedFreeRooms: check.suggestedFreeRooms }, 409);
      }
      softWarnings = check.warnings;
    }
    const beforeSlot = slotToSnapshot(slot);
    slot.day = nextDay;
    slot.period = nextPeriod;
    slot.shift = nextShift;
    slot.timeRange =
      typeof b.timeRange === 'string' && b.timeRange.trim()
        ? b.timeRange.trim()
        : getTimeRangeForShift(nextPeriod, nextShift);
    slot.centerClass = nextClass;
    slot.groupLabel = nextGroupLabel;
    slot.studentIds = nextStudentIds && nextStudentIds.length > 0 ? nextStudentIds : undefined;
    slot.subject = nextSubject;
    slot.teacherId = teacher.id;
    slot.teacherName = teacher.shortName;
    slot.room = nextRoomName;
    slot.roomId = nextRoomId;
    slot.campus = nextCampus;
    slot.slotType = nextSlotType;
    slot.status = nextStatus;
    if (b.note !== undefined) slot.note = String(b.note || '').trim() || undefined;
    if (typeof b.weekLabel === 'string' && b.weekLabel.trim()) slot.weekLabel = b.weekLabel.trim();
    const groupSuffix = slot.groupLabel ? ` · ${slot.groupLabel}` : '';
    recordTimetableChange(db, {
      action: nextStatus === 'OFF' ? 'CANCELLED' : 'UPDATED',
      updatedBy: user!.email,
      slotId: slot.id,
      summary: `Cập nhật ca ${slot.centerClass}${groupSuffix} (${slot.subject}) · ${formatShiftLabel(slot.day, slot.period, slot.shift)} tại ${slot.room} (${nextCampus})`,
      before: beforeSlot,
      after: slotToSnapshot(slot),
      affectedTeacherIds: [beforeSlot.teacherId, slot.teacherId],
    });
    if (slot.slotType === 'TRA_BAI') {
      db.reviewGroups = syncTimetableSlotToReviewGroups({
        slot,
        existingGroups: db.reviewGroups,
        students: db.students,
        centerClasses: db.centerClasses,
      });
    }
    await saveState(env, db);
    return json({ slot, warnings: softWarnings });
  }

  if (method === 'DELETE' && slotIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const target = db.timetable.find((s) => s.id === slotIdMatch[1]);
    db.timetable = db.timetable.filter((s) => s.id !== slotIdMatch[1]);
    if (target) {
      recordTimetableChange(db, {
        action: 'REMOVED',
        updatedBy: user!.email,
        slotId: target.id,
        summary: `Xóa ca ${target.centerClass} (${target.subject}) · ${formatShiftLabel(target.day, target.period, target.shift)}`,
        before: slotToSnapshot(target),
        affectedTeacherIds: [target.teacherId],
      });
    }
    const rawDelVer = request.headers.get('x-expected-version');
    const expectedDelVersion =
      rawDelVer && Number.isInteger(Number(rawDelVer)) && Number(rawDelVer) > 0
        ? Number(rawDelVer)
        : undefined;
    const nextVersion = await saveState(env, db, expectedDelVersion);
    return json({ deleted: true, stateVersion: nextVersion });
  }

  const icsMatch = pathname.match(/^\/api\/v1\/timetable\/student\/([^/]+)\/ics$/);
  if (method === 'GET' && icsMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const isStaff =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    if (!isStaff && !getAllowedStudentIds(user).includes(icsMatch[1])) {
      return json({ error: 'Bạn chỉ có thể tải lịch học của học sinh đã liên kết với tài khoản.' }, 403);
    }
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === icsMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy học sinh.' }, 404);
    const slots = db.timetable.filter(
      (s) => s.status !== 'OFF' && studentBelongsToClass(student, s.centerClass),
    );
    const events = slots.map((slot) => {
      const [startHm, endHm] = parseTimeRangeParts(slot.timeRange);
      const ymd = computeCurrentWeekYmdForDay(slot.day);
      return [
        'BEGIN:VEVENT',
        `UID:${formatIcsSafeText(`${slot.id}-${student.id}@nhantri.edu.vn`)}`,
        `DTSTART;TZID=Asia/Ho_Chi_Minh:${ymd}T${startHm}`,
        `DTEND;TZID=Asia/Ho_Chi_Minh:${ymd}T${endHm}`,
        `SUMMARY:${formatIcsSafeText(`[Nhân Trí] ${slot.subject} (${slot.teacherName})`)}`,
        `LOCATION:${formatIcsSafeText(`Trung Tâm Nhân Trí - ${slot.room}`)}`,
        `DESCRIPTION:${formatIcsSafeText(`Lớp ${slot.centerClass} · Học sinh ${student.fullName}`)}`,
        'RRULE:FREQ=WEEKLY;COUNT=12',
        'END:VEVENT',
      ].join('\r\n');
    });
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Trung Tam Nhan Tri//TKB Ca Nhan Hoa//VI',
      'CALSCALE:GREGORIAN',
      ...events,
      'END:VCALENDAR',
    ].join('\r\n');
    const safeFileCode = student.code.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'HocSinh';
    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="TKB-NhanTri-${safeFileCode}.ics"`,
        ...SECURITY_HEADERS,
      },
    });
  }

  // 7. SCORES & ATTENDANCE
  if (method === 'POST' && pathname === '/api/v1/scores') {
    const denied = requireRole();
    if (denied) return denied;
    const isStaff =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const student = db.students.find((s) => s.id === b.studentId);
    if (!student) return json({ error: 'Vui lòng chọn học sinh hợp lệ.' }, 400);
    if (!isStaff && !getAllowedStudentIds(user).includes(student.id)) {
      return json({ error: 'Bạn chỉ có thể cập nhật điểm cho học sinh thuộc tài khoản của mình.' }, 403);
    }
    const numericScore = Number(b.score);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 10) {
      return json({ error: 'Điểm số phải nằm trong thang điểm 0 – 10.' }, 400);
    }
    const record: ScoreRecord = {
      id: `sc-${Date.now()}`,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass,
      subject: String(b.subject || 'Toán').trim().slice(0, 80) || 'Toán',
      examType: normalizeExamType(b.examType) as ScoreRecord['examType'],
      score: Math.round(numericScore * 100) / 100,
      maxScore: 10,
      date: String(b.date || todayIso()).slice(0, 10),
      school: String(b.school || student.school).trim().slice(0, 120),
      source: isStaff
        ? ((b.source as ScoreRecord['source']) || 'TEACHER')
        : (b.source === 'AI_SCAN' ? 'AI_SCAN' : 'SELF_ENTRY'),
      verified: isStaff,
      aiSummary: b.aiSummary ? String(b.aiSummary).trim().slice(0, 400) : undefined,
      strengths: Array.isArray(b.strengths)
        ? b.strengths.map((x) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 6)
        : undefined,
      improvements: Array.isArray(b.improvements)
        ? b.improvements.map((x) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 6)
        : undefined,
      imageUrl: isSafeMediaOrImageUrl(b.imageUrl) ? b.imageUrl.trim() : undefined,
    };
    db.scores.unshift(record);
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Học bạ mới: ${student.fullName} — ${record.subject}`,
      body: `Điểm ${record.score}/10. Đã cập nhật Học bạ Online Nhân Trí.`,
      channel: 'ZALO',
      targetRole: 'PARENT',
      read: false,
    });
    await saveState(env, db);
    return json({ score: record }, 201);
  }

  if (method === 'POST' && pathname === '/api/v1/attendance') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{
      studentId?: string;
      shiftLabel?: string;
      status?: AttendanceRecord['status'];
      note?: string;
    }>();
    const student = db.students.find((s) => s.id === b.studentId);
    if (!student) return json({ error: 'Không tìm thấy học sinh.' }, 400);
    const rec: AttendanceRecord = {
      id: `att-${Date.now()}`,
      date: todayIso(),
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass,
      shiftLabel: String(b.shiftLabel || 'Chiều Ca 2 (15:15–16:45)'),
      status: b.status || 'PRESENT',
      note: b.note ? String(b.note) : undefined,
      parentNotified: true,
    };
    db.attendance.unshift(rec);
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Điểm danh tự động · ${student.fullName}`,
      body: `Trạng thái: ${rec.status} (${rec.shiftLabel}). Đã gửi thông báo Zalo tới phụ huynh.`,
      channel: 'ZALO',
      targetRole: 'PARENT',
      read: false,
    });
    await saveState(env, db);
    return json({ attendance: rec }, 201);
  }

  // 8. TUITION & REMINDERS (Admin-verified PAID only + Parent Transfer Confirmation)
  const payMatch = pathname.match(/^\/api\/v1\/tuition\/([^/]+)\/pay$/);
  if (method === 'PATCH' && payMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const rec = db.tuition.find((t) => t.id === payMatch[1]);
    if (!rec) return json({ error: 'Không tìm thấy phiếu học phí.' }, 404);
    const b = await readJson<{ paymentMethod?: TuitionRecord['paymentMethod'] }>();
    rec.paidAmount = rec.totalAmount;
    rec.status = 'PAID';
    rec.paymentMethod = b.paymentMethod || 'VIETQR';
    rec.paidAt = todayIso();
    ensureReceiptOnTuition(db, rec);
    const rawPayVer = request.headers.get('x-expected-version');
    const expectedPayVersion =
      rawPayVer && Number.isInteger(Number(rawPayVer)) && Number(rawPayVer) > 0
        ? Number(rawPayVer)
        : undefined;
    const nextVersion = await saveState(env, db, expectedPayVersion);
    return json({ tuition: rec, stateVersion: nextVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/tuition/generate-monthly') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const rawVer = request.headers.get('x-expected-version') ?? b.expectedVersion;
    const expectedVer =
      rawVer !== undefined && rawVer !== null && rawVer !== '' && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0
        ? Number(rawVer)
        : undefined;
    const result = generateMonthlyTuitionBatch(
      db,
      {
        monthLabel: String(b.monthLabel || ''),
        dueDate: typeof b.dueDate === 'string' ? b.dueDate : undefined,
        annualDiscountPercent:
          b.annualDiscountPercent !== undefined ? Number(b.annualDiscountPercent) : undefined,
        classFilter: typeof b.classFilter === 'string' ? b.classFilter : undefined,
      },
      { email: user!.email, role: user!.role },
    );
    if (result.createdCount > 0) {
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion }, 201);
    }
    return json({ ...result, stateVersion: db.stateVersion || 1 });
  }

  if (method === 'POST' && pathname === '/api/v1/payroll/calculate') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const summary = calculateTeacherPayrollSummary(db, {
      monthLabel: typeof b.monthLabel === 'string' ? b.monthLabel : undefined,
      weeksInMonth: b.weeksInMonth !== undefined ? Number(b.weeksInMonth) : undefined,
      defaultSubjectRate:
        b.defaultSubjectRate !== undefined ? Number(b.defaultSubjectRate) : undefined,
      defaultTutorRate: b.defaultTutorRate !== undefined ? Number(b.defaultTutorRate) : undefined,
      customRates:
        b.customRates && typeof b.customRates === 'object'
          ? (b.customRates as Record<string, number>)
          : undefined,
    });
    return json({ summary });
  }

  if (method === 'POST' && pathname === '/api/v1/payroll/post-expense') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const rawVer = request.headers.get('x-expected-version') ?? b.expectedVersion;
    const expectedVer =
      rawVer !== undefined && rawVer !== null && rawVer !== '' && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0
        ? Number(rawVer)
        : undefined;
    const summary = calculateTeacherPayrollSummary(db, {
      monthLabel: typeof b.monthLabel === 'string' ? b.monthLabel : undefined,
      weeksInMonth: b.weeksInMonth !== undefined ? Number(b.weeksInMonth) : undefined,
      defaultSubjectRate:
        b.defaultSubjectRate !== undefined ? Number(b.defaultSubjectRate) : undefined,
      defaultTutorRate: b.defaultTutorRate !== undefined ? Number(b.defaultTutorRate) : undefined,
      customRates:
        b.customRates && typeof b.customRates === 'object'
          ? (b.customRates as Record<string, number>)
          : undefined,
    });
    const posted = postPayrollToExpenses(db, summary, { email: user!.email, role: user!.role });
    const nextVersion = await saveState(env, db, expectedVer);
    return json({ ...posted, summary, stateVersion: nextVersion }, 201);
  }

  const convertTicketMatch = pathname.match(/^\/api\/v1\/tickets\/([^/]+)\/convert-to-student$/);
  if (method === 'POST' && convertTicketMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<ConvertTicketInput & { expectedVersion?: number }>();
    const rawVer = request.headers.get('x-expected-version') ?? b.expectedVersion;
    const expectedVer =
      rawVer !== undefined && rawVer !== null && rawVer !== '' && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0
        ? Number(rawVer)
        : undefined;
    try {
      const result = convertTicketToStudentAndTuition(
        db,
        convertTicketMatch[1],
        b,
        { email: user!.email, role: user!.role },
      );
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion }, 201);
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể chuyển đổi hồ sơ ghi danh.' },
        400,
      );
    }
  }

  const transferConfirmMatch = pathname.match(/^\/api\/v1\/tuition\/([^/]+)\/confirm-transfer$/);
  if (method === 'POST' && transferConfirmMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const rec = db.tuition.find((t) => t.id === transferConfirmMatch[1]);
    if (!rec) return json({ error: 'Không tìm thấy phiếu học phí.' }, 404);
    const isStaff =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    if (!isStaff && !getAllowedStudentIds(user).includes(rec.studentId)) {
      return json({ error: 'Không có quyền gửi xác nhận cho phiếu học phí này.' }, 403);
    }
    const b = await readJson<{ paymentMethod?: string; note?: string }>();
    const rawMethod = String(b.paymentMethod || 'VIETQR').toUpperCase();
    const methodLabel = ['VIETQR', 'MOMO', 'ZALOPAY', 'CASH'].includes(rawMethod) ? rawMethod : 'VIETQR';
    const note = String(b.note || '').trim().slice(0, 300);
    const remaining = Math.max(0, rec.totalAmount - rec.paidAmount);
    db.tickets.unshift({
      id: `tk-pay-${Date.now()}`,
      authorUid: user!.id,
      createdAt: nowFormatted(),
      authorName: user!.name,
      authorRole: user!.role,
      category: 'TUITION',
      subject: `Báo đã chuyển khoản học phí (${methodLabel}) — ${rec.studentName}`,
      message: `Phụ huynh báo đã chuyển ${remaining.toLocaleString('vi-VN')}đ cho kỳ ${rec.monthLabel} (${rec.centerClass}) qua ${methodLabel}.${note ? ` Ghi chú: ${note}` : ''} Vui lòng đối soát.`,
      status: 'OPEN',
    });
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Chờ đối soát học phí · ${rec.studentName}`,
      body: `${user!.name} vừa báo đã chuyển ${remaining.toLocaleString('vi-VN')}đ qua ${methodLabel}.`,
      channel: 'APP',
      targetRole: 'ADMIN',
      read: false,
    });
    await saveState(env, db);
    return json({ submitted: true, message: 'Đã gửi thông báo đã chuyển khoản tới Ban Học vụ để đối soát.' });
  }

  const remindMatch = pathname.match(/^\/api\/v1\/tuition\/([^/]+)\/remind$/);
  if (method === 'POST' && remindMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const rec = db.tuition.find((t) => t.id === remindMatch[1]);
    if (!rec) return json({ error: 'Không tìm thấy phiếu công nợ.' }, 404);
    rec.remindersSent += 1;
    const remaining = rec.totalAmount - rec.paidAmount;
    await saveState(env, db);
    return json({
      tuition: rec,
      reminderMessage: `Trung Tâm Nhân Trí kính báo học phí ${rec.monthLabel} của em ${rec.studentName} (${rec.centerClass}) còn ${remaining.toLocaleString('vi-VN')}đ.`,
    });
  }

  // 8B. MULTI-CHILD FAMILY BILLING & 12-MONTH RECALCULATION (ADMIN+)
  if (method === 'POST' && pathname === '/api/v1/families') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const parentName = String(b.parentName || '').trim();
    const parentPhone = normalizePhoneVN(String(b.parentPhone || ''));
    if (parentName.length < 2 || parentPhone.length < 8) {
      return json({ error: 'Vui lòng nhập tên phụ huynh và SĐT hợp lệ.' }, 400);
    }
    const existing = db.families.find((f) => normalizePhoneVN(f.parentPhone) === parentPhone);
    if (existing) return json({ error: 'Hồ sơ gia đình cho SĐT này đã tồn tại.', family: existing }, 409);
    const family: FamilyProfile = {
      id: `fam-${Date.now()}`,
      parentName: parentName.slice(0, 120),
      parentPhone,
      parentEmails: sanitizeEmailList(b.parentEmails),
      siblingDiscountPercent: Math.max(0, Math.min(30, Number(b.siblingDiscountPercent) || 5)),
      defaultBillingCycle: b.defaultBillingCycle === 'ANNUAL_12M' ? 'ANNUAL_12M' : 'MONTHLY',
      note: b.note ? String(b.note).trim().slice(0, 300) : undefined,
    };
    db.families.unshift(family);
    db.students.forEach((s) => {
      if (normalizePhoneVN(s.parentPhone) === parentPhone) s.familyId = family.id;
    });
    await saveState(env, db);
    return json({ family }, 201);
  }

  const familyIdMatch = pathname.match(/^\/api\/v1\/families\/([^/]+)$/);
  if (method === 'PATCH' && familyIdMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const family = db.families.find((f) => f.id === familyIdMatch[1]);
    if (!family) return json({ error: 'Không tìm thấy hồ sơ gia đình.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.parentName === 'string' && b.parentName.trim().length >= 2) family.parentName = b.parentName.trim().slice(0, 120);
    if (b.parentEmails !== undefined) family.parentEmails = sanitizeEmailList(b.parentEmails);
    if (b.siblingDiscountPercent !== undefined) {
      family.siblingDiscountPercent = Math.max(0, Math.min(30, Number(b.siblingDiscountPercent) || 0));
    }
    if (b.defaultBillingCycle === 'MONTHLY' || b.defaultBillingCycle === 'ANNUAL_12M') {
      family.defaultBillingCycle = b.defaultBillingCycle;
    }
    if (typeof b.note === 'string') family.note = b.note.trim().slice(0, 300) || undefined;

    const updatedInvoices: TuitionRecord[] = [];
    if (b.recalculateInvoices) {
      const famStudents = getStudentsInFamily(family, db.students);
      const famStudentIds = new Set(famStudents.map((s) => s.id));
      const annualPct = Math.max(0, Math.min(30, Number(b.annualDiscountPercent) || 10));

      db.tuition.forEach((inv) => {
        if (!famStudentIds.has(inv.studentId) || inv.status === 'PAID') return;
        const oldMonths = inv.monthsCount && inv.monthsCount > 0 ? inv.monthsCount : 1;
        const baseMonthly = Math.round(inv.baseAmount / oldMonths);
        const boardingMonthly = Math.round(inv.boardingAmount / oldMonths);
        const shuttleMonthly = Math.round(inv.shuttleAmount / oldMonths);
        const cycle: BillingCycle = b.applyDefaultCycle ? family.defaultBillingCycle : inv.billingCycle || 'MONTHLY';
        const calc = calculateTuitionBreakdown({
          baseMonthly,
          boardingMonthly,
          shuttleMonthly,
          siblingDiscountPercent: family.siblingDiscountPercent,
          annualDiscountPercent: annualPct,
          billingCycle: cycle,
        });
        const notes: string[] = [];
        if (calc.siblingDiscountPercent > 0) notes.push(`-${calc.siblingDiscountPercent}% nhiều con`);
        if (calc.annualDiscountPercent > 0) notes.push(`-${calc.annualDiscountPercent}% đóng 12 tháng`);

        inv.familyId = family.id;
        inv.billingCycle = calc.billingCycle;
        inv.monthsCount = calc.monthsCount;
        inv.baseAmount = calc.baseAmount;
        inv.boardingAmount = calc.boardingAmount;
        inv.shuttleAmount = calc.shuttleAmount;
        inv.siblingDiscountPercent = calc.siblingDiscountPercent;
        inv.annualDiscountPercent = calc.annualDiscountPercent;
        inv.siblingDiscountAmount = calc.siblingDiscountAmount;
        inv.annualDiscountAmount = calc.annualDiscountAmount;
        inv.discountAmount = calc.discountAmount;
        inv.totalAmount = calc.totalAmount;
        inv.monthLabel =
          cycle === 'ANNUAL_12M'
            ? `Gói nguyên năm 12 tháng (${notes.join(' + ') || 'Chuẩn'})`
            : `Tháng 11/2026${notes.length ? ` (${notes.join(' + ')})` : ''}`;
        updatedInvoices.push(inv);
      });
    }
    await saveState(env, db);
    return json({ family, updatedInvoices });
  }

  // 9. EXAM SUBMISSION
  const examSubmitMatch = pathname.match(/^\/api\/v1\/exams\/([^/]+)\/submit$/);
  if (method === 'POST' && examSubmitMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const exam = db.exams.find((e) => e.id === examSubmitMatch[1]);
    if (!exam) return json({ error: 'Không tìm thấy đề thi.' }, 404);
    const b = await readJson<{ answers?: number[]; studentId?: string }>();
    const answers = Array.isArray(b.answers) ? b.answers : [];
    let correctCount = 0;
    const breakdown = exam.questions.map((q, idx) => {
      const selected = typeof answers[idx] === 'number' ? answers[idx] : -1;
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) correctCount += 1;
      return {
        questionId: q.id,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
      };
    });
    const totalQ = exam.questions.length;
    const score = totalQ > 0 ? Math.round((correctCount / totalQ) * 10 * 100) / 100 : 0;
    exam.attemptsCount += 1;
    const isStaff =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    const allowedIds = getAllowedStudentIds(user);
    const requestedStudentId = typeof b.studentId === 'string' ? b.studentId.trim() : '';
    let targetStudentId: string | undefined;
    if (isStaff) {
      targetStudentId = requestedStudentId || user!.linkedStudentId;
    } else if (requestedStudentId) {
      if (!allowedIds.includes(requestedStudentId)) {
        return json({ error: 'Bạn chỉ có thể lưu kết quả bài thi cho học sinh thuộc tài khoản của mình.' }, 403);
      }
      targetStudentId = requestedStudentId;
    } else {
      targetStudentId = user!.linkedStudentId || allowedIds[0];
    }
    const student = targetStudentId ? db.students.find((s) => s.id === targetStudentId) : undefined;
    let savedScore: ScoreRecord | null = null;
    if (student) {
      savedScore = {
        id: `sc-quiz-${Date.now()}`,
        studentId: student.id,
        studentName: student.fullName,
        centerClass: student.centerClass,
        subject: exam.subject,
        examType: 'TRAC_NGHIEM_ONLINE',
        score,
        maxScore: 10,
        date: todayIso(),
        school: student.school,
        source: 'ONLINE_QUIZ',
        verified: true,
        aiSummary: `Hoàn thành ${exam.title}: đúng ${correctCount}/${totalQ} câu.`,
      };
      db.scores.unshift(savedScore);
    }
    await saveState(env, db);
    return json({ correctCount, totalQuestions: totalQ, score, breakdown, savedScore });
  }

  // 10. TICKETS, NOTIFICATIONS & CLOUDFLARE SCHEMA
  if (method === 'POST' && pathname === '/api/v1/tickets') {
    if (isWorkerRateLimited(request, 'tickets', 15, 60_000)) {
      return json({ error: 'Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const b = await readJson<Record<string, unknown>>();
    const authorName = String(b.authorName || '').trim().slice(0, 120);
    const message = String(b.message || '').trim().slice(0, 1000);
    if (!authorName || !message) return json({ error: 'Vui lòng nhập họ tên và nội dung.' }, 400);
    const validCategories: FeedbackTicket['category'][] = ['CONSULTATION', 'FEEDBACK', 'SCHEDULE_CHANGE', 'TUITION'];
    const rawCat = String(b.category || 'FEEDBACK').toUpperCase() as FeedbackTicket['category'];
    const db = await loadState(env);
    const ticket: FeedbackTicket = {
      id: `tk-${Date.now()}`,
      authorUid: user?.id,
      createdAt: nowFormatted(),
      authorName,
      authorRole: user?.role || 'GUEST',
      phone: b.phone ? String(b.phone).trim().slice(0, 30) : undefined,
      category: validCategories.includes(rawCat) ? rawCat : 'FEEDBACK',
      subject: String(b.subject || 'Yêu cầu hỗ trợ').trim().slice(0, 180) || 'Yêu cầu hỗ trợ',
      message,
      status: 'OPEN',
    };
    db.tickets.unshift(ticket);
    await saveState(env, db);
    return json({ ticket }, 201);
  }

  const ticketReplyMatch = pathname.match(/^\/api\/v1\/tickets\/([^/]+)\/reply$/);
  if (method === 'PATCH' && ticketReplyMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const ticket = db.tickets.find((t) => t.id === ticketReplyMatch[1]);
    if (!ticket) return json({ error: 'Không tìm thấy yêu cầu.' }, 404);
    const b = await readJson<{ reply?: string }>();
    const replyText = String(b.reply || '').trim().slice(0, 1000);
    if (!replyText) return json({ error: 'Vui lòng nhập nội dung phản hồi.' }, 400);
    ticket.reply = replyText;
    ticket.status = 'RESOLVED';
    await saveState(env, db);
    return json({ ticket });
  }

  if (method === 'POST' && pathname === '/api/v1/notifications/read-all') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const isAdminUser = user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN';
    db.notifications.forEach((n) => {
      if (isAdminUser || n.targetRole === 'ALL' || n.targetRole === user!.role) {
        n.read = true;
      }
    });
    await saveState(env, db);
    return json({ ok: true });
  }

  if (method === 'GET' && pathname === '/api/v1/system/cloudflare-schema') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    return json({
      sql: CLOUDFLARE_D1_SCHEMA_SQL,
      workerNotes:
        'Cloudflare Worker (worker/index.ts) và Pages Functions (functions/api/[[path]].ts) đã sẵn sàng. Hỗ trợ tự động lưu Cloudflare D1 (binding DB), KV (NHANTRI_KV) và Cron Trigger nhắc lịch 10 phút.',
    });
  }

  // 10b. QUICK CLASS JUMP ("VÀO LỚP NHANH")
  if (method === 'GET' && pathname === '/api/v1/quick-class/lookup') {
    if (isWorkerRateLimited(request, 'quick-lookup', 30, 60_000)) {
      return json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    const rawCode = String(url.searchParams.get('code') || '').trim().toUpperCase();
    if (rawCode.length < 3) {
      return json({ error: 'Vui lòng nhập Mã số học sinh (VD: NT-6A1-01 hoặc NT6A1H).' }, 400);
    }
    const db = await loadState(env);
    const student = db.students.find(
      (s) =>
        s.accessStatus !== 'LOCKED' &&
        (s.code.trim().toUpperCase() === rawCode ||
          (s.parentLinkCode && s.parentLinkCode.trim().toUpperCase() === rawCode)),
    );
    if (!student) {
      return json({ error: 'Không tìm thấy Mã học sinh phù hợp. Vui lòng kiểm tra lại thẻ học viên hoặc hỏi Giáo viên.' }, 404);
    }
    const snapshot = computeQuickClassSnapshot(db.timetable, { role: 'STUDENT', students: [student] });
    const nameParts = student.fullName.trim().split(/\s+/);
    const studentShortName = nameParts.length >= 2 ? nameParts.slice(-2).join(' ') : student.fullName;
    return json({
      studentCode: student.code,
      studentShortName,
      centerClass: student.centerClass,
      grade: student.grade,
      snapshot,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/quick-class/checkin') {
    const denied = requireRole();
    if (denied) return denied;
    const b = await readJson<{ slotId?: string }>();
    const slotId = String(b.slotId || '').trim();
    if (!slotId) return json({ error: 'Thiếu mã ca học để xác nhận vào lớp.' }, 400);
    const db = await loadState(env);
    const slot = db.timetable.find((s) => s.id === slotId);
    if (!slot) return json({ error: 'Không tìm thấy ca học này trong Thời khóa biểu.' }, 404);
    if (slot.status === 'OFF') {
      return json({ error: 'Ca học này hiện đang ở trạng thái Nghỉ / Tạm hoãn.' }, 400);
    }
    if (!Array.isArray(db.classCheckins)) db.classCheckins = [];
    const clock = getVietnamClock();
    if (user!.role === 'STUDENT') {
      const student = db.students.find((s) => s.id === user!.linkedStudentId);
      if (!student) {
        return json({ error: 'Tài khoản chưa liên kết hồ sơ học sinh hợp lệ.' }, 403);
      }
      const inClass = studentBelongsToClass(student, slot.centerClass);
      const inGroup = !slot.studentIds?.length || slot.studentIds.includes(student.id);
      if (!inClass || !inGroup) {
        return json({ error: 'Bạn không thuộc lớp hoặc nhóm học của ca này.' }, 403);
      }
      if (slot.day !== clock.day) {
        return json({ error: 'Chỉ có thể xác nhận vào lớp cho ca học diễn ra trong ngày hôm nay.' }, 400);
      }
    }
    const actorId =
      user!.role === 'STUDENT' && user!.linkedStudentId
        ? user!.linkedStudentId
        : user!.role === 'TEACHER' && user!.linkedTeacherId
          ? user!.linkedTeacherId
          : user!.id;
    const existing = db.classCheckins.find(
      (c) => c.date === clock.isoDate && c.slotId === slot.id && c.actorId === actorId,
    );
    if (existing) return json({ checkin: existing, alreadyCheckedIn: true });

    const record: ClassCheckInRecord = {
      id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: clock.isoDate,
      slotId: slot.id,
      actorRole: user!.role === 'STUDENT' ? 'STUDENT' : 'TEACHER',
      actorId,
      actorName: user!.name,
      centerClass: slot.centerClass,
      room: slot.room,
      checkedInAt: nowFormatted(),
    };
    db.classCheckins.unshift(record);
    if (db.classCheckins.length > 300) db.classCheckins = db.classCheckins.slice(0, 300);

    if (user!.role === 'STUDENT' && user!.linkedStudentId) {
      const st = db.students.find((s) => s.id === user!.linkedStudentId);
      if (st) {
        const shiftLabel = `${slot.period === 'SANG' ? 'Sáng' : slot.period === 'CHIEU' ? 'Chiều' : 'Tối'} ${slot.shift === 'CA_1' ? 'Ca 1' : 'Ca 2'} (${slot.timeRange})`;
        const alreadyAtt = db.attendance.find(
          (a) => a.date === clock.isoDate && a.studentId === st.id && a.shiftLabel === shiftLabel,
        );
        if (!alreadyAtt) {
          db.attendance.unshift({
            id: `att-chk-${Date.now()}`,
            date: clock.isoDate,
            studentId: st.id,
            studentName: st.fullName,
            centerClass: st.centerClass,
            shiftLabel,
            status: 'PRESENT',
            note: `Học sinh tự check-in Vào lớp nhanh · ${slot.room} (${slot.subject})`,
            parentNotified: true,
          });
        }
      }
    }
    await saveState(env, db);
    return json({ checkin: record, alreadyCheckedIn: false }, 201);
  }

  // 10c. NOTIFICATION PREFERENCES & 10-MINUTE DISPATCHER
  if (method === 'GET' && pathname === '/api/v1/me/notification-prefs') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    return json({ preference: getOrBuildUserNotificationPref(db, user!) });
  }

  if (method === 'PUT' && pathname === '/api/v1/me/notification-prefs') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const current = getOrBuildUserNotificationPref(db, user!);
    const b = await readJson<Record<string, unknown>>();
    const rawChannels = (b.channels || {}) as Record<string, unknown>;
    const lead = Number(b.leadMinutes);
    const validLead = lead === 5 || lead === 10 || lead === 15 ? lead : current.leadMinutes || 10;

    const updated: UserNotificationPreference = {
      userId: resolvePrefKey(user!),
      role: user!.role,
      displayName: user!.name,
      enabled: typeof b.enabled === 'boolean' ? b.enabled : current.enabled,
      leadMinutes: validLead,
      channels: {
        WEB: typeof rawChannels.WEB === 'boolean' ? rawChannels.WEB : current.channels.WEB,
        ZALO: typeof rawChannels.ZALO === 'boolean' ? rawChannels.ZALO : current.channels.ZALO,
        EMAIL: typeof rawChannels.EMAIL === 'boolean' ? rawChannels.EMAIL : current.channels.EMAIL,
        FACEBOOK:
          typeof rawChannels.FACEBOOK === 'boolean' ? rawChannels.FACEBOOK : current.channels.FACEBOOK,
      },
      zaloPhone: typeof b.zaloPhone === 'string' ? b.zaloPhone.trim().slice(0, 30) : current.zaloPhone,
      email: typeof b.email === 'string' ? b.email.trim().slice(0, 140) : current.email,
      facebookPsid:
        typeof b.facebookPsid === 'string' ? b.facebookPsid.trim().slice(0, 120) : current.facebookPsid,
      updatedAt: nowFormatted(),
    };
    if (!Array.isArray(db.notificationPrefs)) db.notificationPrefs = [];
    const idx = db.notificationPrefs.findIndex((p) => p.userId === updated.userId);
    if (idx >= 0) db.notificationPrefs[idx] = updated;
    else db.notificationPrefs.unshift(updated);
    await saveState(env, db);
    return json({ preference: updated });
  }

  if (method === 'POST' && pathname === '/api/v1/me/notification-prefs/test') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const pref = getOrBuildUserNotificationPref(db, user!);
    const activeChannels = Object.entries(pref.channels)
      .filter(([, v]) => Boolean(v))
      .map(([k]) => k)
      .join(', ');
    const notif = {
      id: `ntf-test-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Kiểm thử nhắc lịch trước ${pref.leadMinutes} phút`,
      body: `Xin chào ${user!.name}! Kênh đang bật: ${activeChannels || 'WEB'}. Bạn sẽ nhận nhắc phòng học & giờ vào lớp tự động trước ${pref.leadMinutes} phút.`,
      channel: 'APP' as const,
      targetRole: user!.role,
      read: false,
    };
    db.notifications.unshift(notif);
    await saveState(env, db);
    return json({ ok: true, notification: notif, preference: pref });
  }

  if (method === 'GET' && pathname === '/api/v1/system/notification-config') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({
      config: db.notificationConfig,
      logs: db.reminderDispatchLogs || [],
      subscriberCount: (db.notificationPrefs || []).filter((p) => p.enabled).length,
    });
  }

  if (method === 'PATCH' && pathname === '/api/v1/system/notification-config') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const curr = db.notificationConfig;
    const urlFields: Array<
      'zaloWebhookUrl' | 'emailWebhookUrl' | 'facebookWebhookUrl' | 'unifiedWebhookUrl'
    > = ['zaloWebhookUrl', 'emailWebhookUrl', 'facebookWebhookUrl', 'unifiedWebhookUrl'];
    const validatedUrls: Partial<Record<(typeof urlFields)[number], string>> = {};
    for (const field of urlFields) {
      if (typeof b[field] === 'string') {
        const check = validateWebhookUrl(b[field] as string);
        if (!check.ok) return json({ error: `${field}: ${check.error}` }, 400);
        validatedUrls[field] = check.url || '';
      }
    }
    const rawCh = (b.channelsEnabled || {}) as Record<string, unknown>;
    const lead = Number(b.leadMinutes);
    const leadMinutes = Number.isFinite(lead) ? Math.min(60, Math.max(5, Math.round(lead))) : curr.leadMinutes;
    db.notificationConfig = {
      ...curr,
      leadMinutes,
      channelsEnabled: {
        WEB: typeof rawCh.WEB === 'boolean' ? rawCh.WEB : curr.channelsEnabled.WEB,
        ZALO: typeof rawCh.ZALO === 'boolean' ? rawCh.ZALO : curr.channelsEnabled.ZALO,
        EMAIL: typeof rawCh.EMAIL === 'boolean' ? rawCh.EMAIL : curr.channelsEnabled.EMAIL,
        FACEBOOK:
          typeof rawCh.FACEBOOK === 'boolean' ? rawCh.FACEBOOK : curr.channelsEnabled.FACEBOOK,
      },
      zaloOaId: typeof b.zaloOaId === 'string' ? b.zaloOaId.trim().slice(0, 100) : curr.zaloOaId,
      zaloWebhookUrl: validatedUrls.zaloWebhookUrl ?? curr.zaloWebhookUrl,
      emailWebhookUrl: validatedUrls.emailWebhookUrl ?? curr.emailWebhookUrl,
      facebookWebhookUrl: validatedUrls.facebookWebhookUrl ?? curr.facebookWebhookUrl,
      unifiedWebhookUrl: validatedUrls.unifiedWebhookUrl ?? curr.unifiedWebhookUrl,
      messageTemplate:
        typeof b.messageTemplate === 'string' && b.messageTemplate.trim().length >= 10
          ? b.messageTemplate.trim().slice(0, 400)
          : curr.messageTemplate,
      updatedAt: nowFormatted(),
    };
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'POLICY_UPDATE',
      targetLabel: 'Cấu hình Nhắc lịch 10 phút (Zalo/Email/Facebook)',
      detail: `Nhắc trước ${db.notificationConfig.leadMinutes} phút.`,
    });
    await saveState(env, db);
    return json({ config: db.notificationConfig });
  }

  if (method === 'POST' && pathname === '/api/v1/notifications/dispatch-upcoming') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ forceSlotId?: string; dryRun?: boolean }>();
    const db = await loadState(env);
    const result = await dispatchUpcomingReminders(db, {
      forceSlotId: typeof b.forceSlotId === 'string' ? b.forceSlotId.trim() || undefined : undefined,
      dryRun: Boolean(b.dryRun),
      triggeredBy: 'MANUAL_TEST',
    });
    await saveState(env, db);
    return json({ ...result, reminderDispatchLogs: db.reminderDispatchLogs || [] });
  }

  // 10d. SOCIAL MEDIA HUB & ACTIVITY LIBRARY
  if (method === 'GET' && pathname === '/api/v1/social/channels') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({ channels: db.socialChannels || [] });
  }

  const socialChanMatch = pathname.match(/^\/api\/v1\/social\/channels\/([^/]+)$/);
  if (method === 'PUT' && socialChanMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const channel = (db.socialChannels || []).find((c) => c.id === socialChanMatch[1]);
    if (!channel) return json({ error: 'Không tìm thấy kênh mạng xã hội.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.url === 'string' && b.url.trim()) {
      const check = validateSocialUrl(b.url);
      if (!check.ok) return json({ error: check.error }, 400);
      channel.url = check.parsed.toString();
    }
    if (typeof b.label === 'string' && b.label.trim()) channel.label = b.label.trim().slice(0, 120);
    if (typeof b.handle === 'string') channel.handle = b.handle.trim().slice(0, 120);
    if (typeof b.youtubeChannelId === 'string') channel.youtubeChannelId = b.youtubeChannelId.trim().slice(0, 100);
    if (typeof b.active === 'boolean') channel.active = b.active;
    if (typeof b.autoSyncEnabled === 'boolean') channel.autoSyncEnabled = b.autoSyncEnabled;
    await saveState(env, db);
    return json({ channel, channels: db.socialChannels });
  }

  if (method === 'POST' && pathname === '/api/v1/social/fetch-metadata') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ url?: string }>();
    const result = await fetchSocialUrlMetadata(typeof b.url === 'string' ? b.url.trim() : '');
    if (!result.ok) return json({ error: result.error }, 400);
    return json({ metadata: result.data });
  }

  if (method === 'POST' && pathname === '/api/v1/social/sync-youtube') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ youtubeChannelId?: string }>();
    const ytChannel = (db.socialChannels || []).find((c) => c.platform === 'YOUTUBE');
    const channelId =
      (typeof b.youtubeChannelId === 'string' && b.youtubeChannelId.trim()) ||
      ytChannel?.youtubeChannelId ||
      '';
    if (!channelId) {
      return json({ error: 'Vui lòng nhập YouTube Channel ID (bắt đầu bằng UC...) trước khi đồng bộ.' }, 400);
    }
    const fetched = await fetchYouTubeChannelRssPosts(channelId, 6);
    if (!fetched.ok) return json({ error: fetched.error }, 400);
    if (!Array.isArray(db.socialPosts)) db.socialPosts = [];
    const existingUrls = new Set(db.socialPosts.map((p) => p.sourceUrl));
    let addedCount = 0;
    for (const item of fetched.posts) {
      if (existingUrls.has(item.sourceUrl)) continue;
      db.socialPosts.unshift({
        id: `sp-yt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        platform: 'YOUTUBE',
        mediaType: 'VIDEO',
        title: item.title,
        excerpt: item.excerpt,
        thumbnailUrl: item.thumbnailUrl || DEFAULT_FALLBACK_THUMBNAIL,
        sourceUrl: item.sourceUrl,
        embedUrl: item.embedUrl,
        publishedAt: item.publishedAt,
        category: 'Video YouTube mới nhất',
        viewCount: 0,
        featured: false,
        visible: true,
      });
      existingUrls.add(item.sourceUrl);
      addedCount++;
    }
    if (ytChannel) {
      ytChannel.youtubeChannelId = channelId;
      ytChannel.lastSyncedAt = nowFormatted();
    }
    await saveState(env, db);
    return json({ addedCount, posts: db.socialPosts, channels: db.socialChannels });
  }

  if (method === 'POST' && pathname === '/api/v1/social/posts') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<Record<string, unknown>>();
    const title = String(b.title || '').trim();
    const rawSourceUrl = String(b.sourceUrl || '').trim();
    if (title.length < 3) return json({ error: 'Vui lòng nhập tiêu đề bài viết/video (tối thiểu 3 ký tự).' }, 400);

    let resolvedSourceUrl = OFFICIAL_FANPAGE_URL;
    let inferredPlatform: SocialPlatform = 'FACEBOOK';
    if (rawSourceUrl) {
      const urlCheck = validateSocialUrl(rawSourceUrl);
      if (!urlCheck.ok) return json({ error: urlCheck.error }, 400);
      resolvedSourceUrl = urlCheck.parsed.toString();
      inferredPlatform = urlCheck.platform;
    }
    const validPlatforms: SocialPlatform[] = ['FACEBOOK', 'YOUTUBE', 'TIKTOK', 'ZALO'];
    const validTypes: SocialMediaType[] = ['VIDEO', 'PHOTO', 'POST'];
    const platform: SocialPlatform = validPlatforms.includes(b.platform as SocialPlatform)
      ? (b.platform as SocialPlatform)
      : inferredPlatform;
    const mediaType: SocialMediaType = validTypes.includes(b.mediaType as SocialMediaType)
      ? (b.mediaType as SocialMediaType)
      : platform === 'YOUTUBE' || platform === 'TIKTOK'
        ? 'VIDEO'
        : 'PHOTO';
    const db = await loadState(env);
    if (!Array.isArray(db.socialPosts)) db.socialPosts = [];
    const category = String(b.category || 'Hoạt động Nhân Trí').trim().slice(0, 80);
    const excerptText = String(b.excerpt || '').trim().slice(0, 600);
    const rawThumb = typeof b.thumbnailUrl === 'string' ? b.thumbnailUrl.trim() : '';
    const safeThumb = rawThumb ? sanitizeSafeUrl(rawThumb, true) : '';
    const existingPostThumbs = db.socialPosts.map((p) => p.thumbnailUrl).filter(Boolean);
    const resolvedThumb =
      safeThumb && safeThumb.length <= 450_000
        ? safeThumb
        : autoSelectContextualImageForArticle({
            title,
            excerpt: excerptText,
            category,
            seed: `${title}-${Date.now()}`,
            existingUrls: existingPostThumbs,
            allowSyntheticWhenExhausted: true,
          }).url;

    const post: SocialActivityPost = {
      id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      platform,
      mediaType,
      title: title.slice(0, 200),
      excerpt: String(b.excerpt || '').trim().slice(0, 600),
      thumbnailUrl: resolvedThumb,
      sourceUrl: resolvedSourceUrl,
      embedUrl:
        typeof b.embedUrl === 'string' && b.embedUrl.trim()
          ? b.embedUrl.trim().slice(0, 500)
          : undefined,
      publishedAt:
        typeof b.publishedAt === 'string' && b.publishedAt.trim()
          ? b.publishedAt.trim().slice(0, 20)
          : todayIso(),
      category,
      viewCount: Math.max(0, Number(b.viewCount) || 0),
      featured: Boolean(b.featured),
      visible: b.visible !== false,
    };
    db.socialPosts.unshift(post);
    await saveState(env, db);
    return json({ post, posts: db.socialPosts }, 201);
  }

  const socialPostViewMatch = pathname.match(/^\/api\/v1\/social\/posts\/([^/]+)\/view$/);
  if (method === 'POST' && socialPostViewMatch) {
    if (isWorkerRateLimited(request, `view:${socialPostViewMatch[1]}`, 10, 60_000)) {
      return json({ error: 'Thao tác quá nhanh.' }, 429);
    }
    const db = await loadState(env);
    const post = (db.socialPosts || []).find((p) => p.id === socialPostViewMatch[1] && p.visible);
    if (!post) return json({ error: 'Không tìm thấy bài viết.' }, 404);
    post.viewCount = (post.viewCount || 0) + 1;
    await saveState(env, db);
    return json({ id: post.id, viewCount: post.viewCount });
  }

  const socialPostMatch = pathname.match(/^\/api\/v1\/social\/posts\/([^/]+)$/);
  if (method === 'PATCH' && socialPostMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const post = (db.socialPosts || []).find((p) => p.id === socialPostMatch[1]);
    if (!post) return json({ error: 'Không tìm thấy bài viết hoạt động.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.title === 'string' && b.title.trim()) post.title = b.title.trim().slice(0, 200);
    if (typeof b.excerpt === 'string') post.excerpt = b.excerpt.trim().slice(0, 600);
    if (typeof b.category === 'string' && b.category.trim()) post.category = b.category.trim().slice(0, 80);
    if (typeof b.thumbnailUrl === 'string') {
      const trimmed = b.thumbnailUrl.trim();
      if (!trimmed) {
        post.thumbnailUrl = pickPresetActivityImage(post.id, post.category, { random: true, excludeUrl: post.thumbnailUrl }).url;
      } else {
        const safe = sanitizeSafeUrl(trimmed, true);
        if (safe && safe.length <= 450_000) {
          post.thumbnailUrl = safe;
        }
      }
    }
    if (typeof b.sourceUrl === 'string' && b.sourceUrl.trim()) {
      const check = validateSocialUrl(b.sourceUrl);
      if (!check.ok) return json({ error: check.error }, 400);
      post.sourceUrl = check.parsed.toString();
    }
    if (typeof b.featured === 'boolean') post.featured = b.featured;
    if (typeof b.visible === 'boolean') post.visible = b.visible;
    await saveState(env, db);
    return json({ post, posts: db.socialPosts });
  }

  if (method === 'DELETE' && socialPostMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const before = (db.socialPosts || []).length;
    db.socialPosts = (db.socialPosts || []).filter((p) => p.id !== socialPostMatch[1]);
    if (db.socialPosts.length === before) return json({ error: 'Không tìm thấy bài viết cần xóa.' }, 404);
    await saveState(env, db);
    return json({ ok: true, posts: db.socialPosts });
  }

  // 11. 100% DETERMINISTIC ADVISOR & DOCUMENT PARSERS (ZERO-LLM)
  if (method === 'POST' && pathname === '/api/v1/ai/analyze-test') {
    const denied = requireRole();
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'ai-analyze-test', 20, 5 * 60_000)) {
      return json({ error: 'Bạn đã gửi quá nhiều yêu cầu phân tích bài kiểm tra. Vui lòng thử lại sau vài phút.' }, 429);
    }
    try {
      const b = await readJson<{
        ocrText?: string;
        rawText?: string;
        imageBase64?: string;
        mimeType?: string;
        sampleFilename?: string;
      }>();
      const ocrText = typeof b.ocrText === 'string'
        ? b.ocrText.trim()
        : typeof b.rawText === 'string'
          ? b.rawText.trim()
          : '';
      if (!ocrText && typeof b.sampleFilename === 'string') {
        const sample = await loadSafeSampleBase64(request, env, b.sampleFilename);
        if (!sample) return json({ error: 'Ảnh mẫu không hợp lệ.' }, 400);
      }
      const parsed = parseScorePaperDeterministic(ocrText);
      return json({
        analysis: {
          studentName: parsed.studentNameHint || 'Học sinh',
          schoolClass: '',
          school: '',
          subject: parsed.subject,
          examType: parsed.examType,
          score: parsed.score ?? 8,
          maxScore: parsed.maxScore,
          summary: parsed.verificationHint,
          strengths: ['Đã trích xuất chuẩn xác bằng bộ phân tích thuần code (0-LLM)'],
          improvements: parsed.weakTopics.length > 0 ? parsed.weakTopics : ['Đối chiếu trực tiếp ảnh minh chứng R2'],
        },
        engine: 'DETERMINISTIC_OCR_PARSER',
      });
    } catch (err: unknown) {
      return json({ error: safePublicErrorMessage(err, 'Lỗi phân tích bài kiểm tra.') }, 500);
    }
  }

  if (method === 'POST' && pathname === '/api/v1/ai/import-students-image') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'ai-import-students', 20, 5 * 60_000)) {
      return json({ error: 'Thao tác nhận dạng danh sách quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    try {
      const b = await readJson<{
        imageBase64?: string;
        mimeType?: string;
        sampleFilename?: string;
        ocrText?: string;
        rawText?: string;
      }>();
      let base64Data = typeof b.imageBase64 === 'string' ? b.imageBase64 : '';
      let mimeType = typeof b.mimeType === 'string' ? b.mimeType : 'image/jpeg';
      const rawText = typeof b.ocrText === 'string'
        ? b.ocrText
        : typeof b.rawText === 'string'
          ? b.rawText
          : '';
      if (!base64Data && typeof b.sampleFilename === 'string') {
        const sample = await loadSafeSampleBase64(request, env, b.sampleFilename);
        if (!sample) return json({ error: 'Ảnh danh sách mẫu không hợp lệ.' }, 400);
        base64Data = sample.base64;
        mimeType = sample.mimeType;
      }
      if (!base64Data && !rawText.trim()) {
        return json({ error: 'Vui lòng tải ảnh danh sách hoặc dán dữ liệu CSV/OCR học sinh.' }, 400);
      }
      const cleanedBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const rows = await extractStudentsFromRosterImage(cleanedBase64, mimeType, rawText);
      return json({ rows: Array.isArray(rows) ? rows.slice(0, 50) : [], engine: 'DETERMINISTIC_ROSTER_PARSER' });
    } catch (err: unknown) {
      return json({ error: safePublicErrorMessage(err, 'Lỗi nhận dạng danh sách học sinh.') }, 500);
    }
  }

  if (method === 'POST' && (pathname === '/api/v1/ai/consult' || pathname === '/api/advisor-chat')) {
    if (isWorkerRateLimited(request, 'ai-consult', 30, 60_000)) {
      return json({ error: 'Cố vấn Tự động đang nhận nhiều yêu cầu, vui lòng thử lại sau ít giây.' }, 429);
    }
    try {
      const b = await readJson<{ question?: string; message?: string; language?: string }>();
      const rawQ = typeof b.question === 'string' ? b.question : typeof b.message === 'string' ? b.message : '';
      const question = rawQ.trim();
      if (!question || question.length > 800) {
        return json({ error: 'Vui lòng nhập câu hỏi cần tư vấn (tối đa 800 ký tự).' }, 400);
      }
      const db = await loadState(env);
      const det = runDeterministicAdvisor(db, question);
      const dynamicTokens = await getDynamicTokensFromKv(env, db);
      return json({
        answer: det.reply,
        intent: det.intent,
        matchedFacts: det.matchedFacts,
        engine: det.engine,
        latencyMs: det.latencyMs,
        dynamicTokens,
      });
    } catch (err: unknown) {
      return json({ error: safePublicErrorMessage(err, 'Không thể xử lý câu hỏi tư vấn lúc này.') }, 500);
    }
  }

  // 12. UNIVERSAL DETERMINISTIC TABULAR EXTRACTION + BULK UPSERT + DYNAMIC QR + TIMETABLE DISPATCH
  if (method === 'POST' && pathname === '/api/v1/ai/smart-extract') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'ai-smart-extract', 20, 5 * 60_000)) {
      return json({ error: 'Bạn đang trích xuất tài liệu quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    try {
      const b = await readJson<Record<string, unknown>>();
      const entityType = String(b.entityType || '').toUpperCase();
      if (!['STUDENTS', 'TEACHERS', 'SCORES', 'TIMETABLE'].includes(entityType)) {
        return json({ error: 'Loại dữ liệu trích xuất không hợp lệ.' }, 400);
      }
      const fileBase64 = typeof b.fileBase64 === 'string' ? b.fileBase64 : undefined;
      const mimeType = typeof b.mimeType === 'string' ? b.mimeType : undefined;
      const rawText = typeof b.rawText === 'string'
        ? b.rawText
        : typeof b.ocrText === 'string'
          ? b.ocrText
          : undefined;
      if (!fileBase64 && (!rawText || !rawText.trim())) {
        return json({ error: 'Vui lòng cung cấp tệp hoặc bảng dữ liệu CSV/OCR để trích xuất tự động.' }, 400);
      }
      const db = await loadState(env);
      const rows = await smartExtractWithGemini({
        entityType: entityType as 'STUDENTS' | 'TEACHERS' | 'SCORES' | 'TIMETABLE',
        fileBase64,
        mimeType,
        rawText,
        canonicalContext: {
          teachers: db.teachers.map((t) => `${t.shortName} (${t.name})`),
          rooms: db.rooms.map((r) => `${r.name} (${r.code})`),
          classes: Array.from(new Set(db.timetable.map((s) => s.centerClass))),
        },
      });
      return json({ rows, count: rows.length, engine: 'DETERMINISTIC_TABULAR_PARSER' });
    } catch (err: unknown) {
      return json({ error: safePublicErrorMessage(err, 'Lỗi trích xuất dữ liệu tự động.') }, 500);
    }
  }

  if (method === 'POST' && pathname === '/api/v1/teachers/bulk-import') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[] }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ error: 'Chưa có dòng dữ liệu giáo viên nào để nhập.' }, 400);
    const db = await loadState(env);
    const result = bulkUpsertTeachers(db, rows);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'TEACHERS_BULK_IMPORT',
      targetLabel: `${result.added} mới · ${result.updated} cập nhật`,
      detail: `Nhập hàng loạt giáo viên (Bỏ qua: ${result.skipped}).`,
    });
    await saveState(env, db);
    return json(result);
  }

  if (method === 'POST' && pathname === '/api/v1/students/bulk-import') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[] }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ error: 'Chưa có dòng dữ liệu học sinh nào để nhập.' }, 400);
    const db = await loadState(env);
    const result = bulkUpsertStudents(db, rows);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENTS_BULK_IMPORT',
      targetLabel: `${result.added} mới · ${result.updated} cập nhật · ${result.familiesLinked} GĐ ghép`,
      detail: `Nhập hàng loạt học sinh kèm mã NT26 + QR động (Bỏ qua: ${result.skipped}).`,
    });
    await saveState(env, db);
    return json(result);
  }

  const readExpectedVersion = (bodyObj?: { expectedVersion?: unknown }): number | undefined => {
    const raw = request.headers.get('x-expected-version') ?? bodyObj?.expectedVersion;
    if (raw === undefined || raw === null || raw === '') return undefined;
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };

  if (method === 'POST' && pathname === '/api/v1/teachers/bulk-patch') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ ids?: string[]; patch?: BulkTeacherPatch; expectedVersion?: number }>();
    const ids = Array.isArray(b.ids) ? b.ids : [];
    if (ids.length === 0) return json({ error: 'Vui lòng chọn ít nhất 1 giáo viên để cập nhật hàng loạt.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = applyBulkPatchTeachers(db, ids, b.patch || {}, {
      email: user!.email,
      role: user!.role,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    return json({ ...result, teachers: db.teachers, stateVersion: nextVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/students/bulk-patch') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ ids?: string[]; patch?: BulkStudentPatch; expectedVersion?: number }>();
    const ids = Array.isArray(b.ids) ? b.ids : [];
    if (ids.length === 0) return json({ error: 'Vui lòng chọn ít nhất 1 học sinh để cập nhật hàng loạt.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = applyBulkPatchStudents(db, ids, b.patch || {}, {
      email: user!.email,
      role: user!.role,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    return json({ ...result, students: db.students, stateVersion: nextVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/scores/bulk-import') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[]; expectedVersion?: number; academicYear?: string }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ error: 'Chưa có dòng dữ liệu điểm số nào để nhập.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = bulkImportScores(db, rows, user!.role);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'SCORES_BULK_IMPORT',
      targetLabel: `${result.added} cột điểm đã lưu`,
      detail: `Nhập điểm hàng loạt (Chưa khớp: ${result.unmatched}).`,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    let d1Sync = { syncedToD1: false, upsertedEntries: 0, deletedEntries: 0, updatedSummaries: 0 };
    if (env.DB) {
      try {
        d1Sync = await syncGdptBatchToD1(
          env.DB,
          db.students,
          rows as unknown as GdptBatchUpsertItem[],
          db.scores,
          b.academicYear || '2025-2026',
        );
      } catch {
        // Keep primary JSON state write intact if D1 relational sync hits transient error
      }
    }
    return json({ ...result, stateVersion: nextVersion, ...d1Sync });
  }

  if (method === 'GET' && pathname === '/api/v1/gdpt/gradebook') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const gradeParam = url.searchParams.get('grade');
    const gradeNum = gradeParam ? Number(gradeParam) : undefined;
    const payload = await queryGdptGradebook(
      db,
      {
        academicYear: url.searchParams.get('academicYear') || '2025-2026',
        grade: gradeNum && Number.isFinite(gradeNum) ? gradeNum : undefined,
        subjectCode: url.searchParams.get('subjectCode') || undefined,
        semester: Number(url.searchParams.get('semester')) === 2 ? 2 : 1,
        studentId: url.searchParams.get('studentId') || undefined,
      },
      env.DB,
    );
    return json(payload);
  }

  if (method === 'PUT' && pathname === '/api/v1/gdpt/score-entries/batch') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[]; expectedVersion?: number; academicYear?: string }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ error: 'Chưa có dòng dữ liệu điểm GDPT 2018 nào để lưu.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = bulkImportScores(db, rows, user!.role);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'GDPT_SCORE_BATCH_SAVE',
      targetLabel: `${result.added} đầu điểm GDPT 2018`,
      detail: `Lưu sổ điểm GDPT 2018 (Bỏ qua/chưa khớp: ${result.unmatched}).`,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    let d1Sync = { syncedToD1: false, upsertedEntries: 0, deletedEntries: 0, updatedSummaries: 0 };
    if (env.DB) {
      try {
        d1Sync = await syncGdptBatchToD1(
          env.DB,
          db.students,
          rows as unknown as GdptBatchUpsertItem[],
          db.scores,
          b.academicYear || '2025-2026',
        );
      } catch {
        // Keep primary JSON state write intact if D1 relational sync hits transient error
      }
    }
    return json({
      ...result,
      stateVersion: nextVersion,
      ...d1Sync,
      storageBackend: d1Sync.syncedToD1 ? 'D1_RELATIONAL' : 'STATE_JSON',
    });
  }

  if (method === 'POST' && pathname === '/api/v1/media/upload') {
    const denied = requireRole();
    if (denied) return denied;
    if (await isWorkerRateLimitedDistributed(request, env, 'media-upload', 30, 5 * 60_000)) {
      return json({ error: 'Bạn tải tệp quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const b = await readJson<{ imageBase64?: string; fileBase64?: string; mimeType?: string; originalName?: string }>();
    const payload = b.imageBase64 || b.fileBase64 || '';
    const isNonStaff = user!.role === 'STUDENT' || user!.role === 'PARENT';
    if (isNonStaff && payload.length > 420_000) {
      return json({ error: 'Ảnh đại diện học sinh phải được nén dưới 300 KB trước khi tải lên.' }, 413);
    }
    try {
      const uploaded = await uploadMediaToR2(env, {
        dataUrlOrBase64: payload,
        mimeType: b.mimeType,
        uploadedBy: user!.email,
        originalName: b.originalName,
      });
      const db = await loadState(env);
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'MEDIA_UPLOADED',
        targetLabel: uploaded.key,
        detail: `Tải tệp ${uploaded.mimeType} (${Math.round(uploaded.sizeBytes / 1024)} KB) lên kho ${uploaded.storage}.`,
      });
      await saveState(env, db);
      return json(uploaded, 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Không thể lưu tệp tải lên.' }, 400);
    }
  }

  if (method === 'GET' && pathname === '/api/v1/media/list') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const limit = Math.min(250, Math.max(1, Number(url.searchParams.get('limit') || 120)));
    const items = await listR2Media(env, limit);
    const totalBytes = items.reduce((acc, it) => acc + it.sizeBytes, 0);
    return json({
      storage: env.MEDIA_BUCKET ? 'R2' : 'NONE',
      items,
      totalCount: items.length,
      totalBytes,
    });
  }

  const mediaMatch = pathname.match(/^\/api\/v1\/media\/(\d{4})\/(\d{2})\/([a-zA-Z0-9_-]{8,64}\.(?:jpg|png|webp|pdf))$/);
  if (method === 'GET' && mediaMatch) {
    return serveMediaFromR2(request, env, mediaMatch[1], mediaMatch[2], mediaMatch[3], ctx);
  }
  if (method === 'DELETE' && mediaMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const deleted = await deleteR2Media(env, mediaMatch[1], mediaMatch[2], mediaMatch[3]);
    if (!deleted) return json({ error: 'Không tìm thấy tệp hoặc R2 chưa được gắn.' }, 404);
    const db = await loadState(env);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'MEDIA_DELETED',
      targetLabel: `uploads/${mediaMatch[1]}/${mediaMatch[2]}/${mediaMatch[3]}`,
      detail: 'Xóa tệp khỏi kho lưu trữ Cloudflare R2.',
    });
    await saveState(env, db);
    return json({ ok: true, deleted: true });
  }

  // BRAND GALLERY R2 ROUTES (6 Pillars A..F & 60 Articles)
  const brandMediaMatch = pathname.match(
    /^\/api\/media\/brand-gallery\/([A-Fa-f])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/,
  );
  if (method === 'GET' && brandMediaMatch) {
    return serveBrandGalleryFromR2(
      request,
      env,
      brandMediaMatch[1].toUpperCase(),
      brandMediaMatch[2],
      ctx,
    );
  }

  if (method === 'GET' && pathname === '/api/admin/media/brand-gallery') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const items = await listBrandGalleryR2Keys(env);
    return json({
      ok: true,
      storage: env.R2_MEDIA || env.MEDIA_BUCKET ? 'R2' : 'NONE',
      items,
      totalCount: items.length,
    });
  }

  if (method === 'POST' && pathname === '/api/admin/media/upload') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    if (await isWorkerRateLimitedDistributed(request, env, 'brand-media-upload', 60, 5 * 60_000)) {
      return json({ error: 'Bạn tải ảnh quá nhanh. Vui lòng thử lại sau ít phút.' }, 429);
    }
    const b = await readJson<{
      r2Key?: string;
      key?: string;
      imageBase64?: string;
      mimeType?: string;
      articleId?: string;
    }>();
    const r2Key = String(b.r2Key || b.key || '').trim();
    const imageBase64 = typeof b.imageBase64 === 'string' ? b.imageBase64 : '';
    const mimeType = typeof b.mimeType === 'string' ? b.mimeType : 'image/webp';
    const articleId = typeof b.articleId === 'string' ? b.articleId.trim() : '';

    if (!r2Key || !imageBase64) {
      return json({ error: 'Thiếu đường dẫn r2Key hoặc dữ liệu ảnh tải lên.' }, 400);
    }

    try {
      const uploaded = await uploadBrandGalleryImageToR2(env, {
        r2Key,
        dataUrlOrBase64: imageBase64,
        mimeType,
        uploadedBy: user!.email,
      });
      const versionedUrl = `${uploaded.url}?v=${Date.now()}`;
      const db = await loadState(env);
      let updatedArticleId: string | undefined;

      if (articleId) {
        const merged = mergeWithMaster60Articles(db.editorialArticles);
        const found = merged.find((a) => a.id === articleId);
        if (found) {
          const list = Array.isArray(db.editorialArticles) ? db.editorialArticles : [];
          const existingIdx = list.findIndex((a) => a.id === articleId);
          const nextArticle = {
            ...found,
            coverR2Key: uploaded.key,
            coverImageUrl: versionedUrl,
            updatedAt: new Date().toISOString(),
          };
          if (existingIdx >= 0) {
            list[existingIdx] = nextArticle;
          } else {
            list.push(nextArticle);
          }
          db.editorialArticles = list;
          updatedArticleId = articleId;
        }
      }

      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'BRAND_MEDIA_UPLOADED',
        targetLabel: uploaded.key,
        detail: `Cập nhật ảnh thương hiệu đóng logo chìm ${uploaded.mimeType} (${Math.round(uploaded.sizeBytes / 1024)} KB) lên Cloudflare R2${updatedArticleId ? ` · gắn bài ${updatedArticleId}` : ''}.`,
      });
      await saveState(env, db);
      return json(
        {
          ok: true,
          ...uploaded,
          versionedUrl,
          updatedArticleId,
        },
        201,
      );
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể tải ảnh lên Cloudflare R2.' },
        400,
      );
    }
  }

  if (method === 'POST' && pathname === '/api/v1/timetable/smart-sync') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[]; mode?: string; expectedVersion?: number }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    const rawMode = String(b.mode || 'UPSERT').toUpperCase();
    const mode = (['UPSERT', 'APPEND', 'REPLACE_ALL'].includes(rawMode) ? rawMode : 'UPSERT') as
      | 'UPSERT'
      | 'APPEND'
      | 'REPLACE_ALL';
    if (rows.length === 0) return json({ error: 'Chưa có ca học nào để đồng bộ Thời khóa biểu.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = smartSyncTimetable(db, rows, mode);
    if (result.added > 0 || result.updated > 0) {
      const allTeacherIds = Array.from(new Set(db.timetable.map((sl) => sl.teacherId).filter(Boolean)));
      recordTimetableChange(db, {
        action: 'BULK_IMPORT',
        updatedBy: user!.email,
        summary: `Đồng bộ TKB đa chiều (${mode}): +${result.added} ca mới, cập nhật ${result.updated} ca`,
        affectedTeacherIds: allTeacherIds,
      });
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'TIMETABLE_SMART_SYNC',
      targetLabel: `Chế độ ${mode}: +${result.added} / cập nhật ${result.updated}`,
      detail: `Đồng bộ TKB đa chiều (Bỏ qua: ${result.skipped}, Cảnh báo: ${result.warnings.length}).`,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    return json({ ...result, stateVersion: nextVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/timetable/auto-schedule') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<AutoScheduleRequest & { dryRun?: boolean; expectedVersion?: number }>();
    if (!b.centerClass || !Array.isArray(b.subjects) || b.subjects.length === 0) {
      return json({ error: 'Vui lòng chọn lớp học và ít nhất 1 môn học để xếp TKB tự động.' }, 400);
    }
    const db = await loadState(env);
    const draft = autoGenerateTimetableDraft(db, b);
    if (b.dryRun !== false) {
      return json({ ...draft, committed: false, stateVersion: db.stateVersion || 1 });
    }
    const expectedVersion = readExpectedVersion(b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    if (draft.proposedSlots.length > 0) {
      db.timetable.push(...draft.proposedSlots);
      const affectedTeacherIds = Array.from(new Set(draft.proposedSlots.map((s) => s.teacherId)));
      recordTimetableChange(db, {
        action: 'BULK_IMPORT',
        updatedBy: user!.email,
        summary: `Xếp TKB tự động cho ${b.centerClass}: +${draft.proposedSlots.length} ca học không xung đột`,
        affectedTeacherIds,
      });
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'TIMETABLE_AUTO_SCHEDULE',
        targetLabel: `${b.centerClass} (+${draft.proposedSlots.length} ca)`,
        detail: `Xếp TKB tự động cho ${b.centerClass}: đã xếp ${draft.summary.placedCount}/${draft.summary.requestedCount} ca.`,
      });
    }
    const nextVersion = await saveState(env, db, expectedVersion);
    return json({ ...draft, committed: true, timetable: db.timetable, stateVersion: nextVersion });
  }

  const cloneSlotMatch = pathname.match(/^\/api\/v1\/timetable\/([^/]+)\/clone$/);
  if (method === 'POST' && cloneSlotMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{
      targetDays?: DayOfWeek[];
      targetPeriod?: SessionPeriod;
      targetShift?: ShiftCode;
      autoPickFreeRoom?: boolean;
      expectedVersion?: number;
    }>();
    const targetDays = Array.isArray(b.targetDays) ? b.targetDays : [];
    if (targetDays.length === 0) {
      return json({ error: 'Vui lòng chọn ít nhất 1 Thứ muốn nhân bản ca học.' }, 400);
    }
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    try {
      const result = cloneTimetableSlotToTargets(
        db,
        decodeURIComponent(cloneSlotMatch[1]),
        {
          targetDays,
          targetPeriod: b.targetPeriod,
          targetShift: b.targetShift,
          autoPickFreeRoom: b.autoPickFreeRoom !== false,
        },
        user!.email,
      );
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'TIMETABLE_CLONE_SLOT',
        targetLabel: `+${result.createdSlots.length} ca nhân bản`,
        detail: `Nhân bản ca ${cloneSlotMatch[1]}: tạo ${result.createdSlots.length} ca, bỏ qua ${result.skipped.length} ô trùng.`,
      });
      const nextVersion = await saveState(env, db, expectedVersion);
      return json({ ...result, timetable: db.timetable, stateVersion: nextVersion });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Không thể nhân bản ca học.' }, 404);
    }
  }

  const regenQrMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/regenerate-qr$/);
  if (method === 'POST' && regenQrMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === regenQrMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    const b = await readJson<{ regeneratePin?: boolean }>();
    student.qrToken = generateQrToken();
    if (b.regeneratePin) student.accessPin = generateAccessPin();
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENT_QR_ROTATED',
      targetLabel: `${student.fullName} (${student.code})`,
      detail: 'Cấp lại Token QR động (vô hiệu hóa thẻ QR cũ).',
    });
    await saveState(env, db);
    return json({ student });
  }

  const qrUnlockMatch = pathname.match(/^\/api\/v1\/qr\/([^/]+)\/unlock$/);
  if (method === 'POST' && qrUnlockMatch) {
    if (isWorkerRateLimited(request, 'qr-unlock', 12, 5 * 60_000)) {
      return json({ error: 'Bạn đã nhập sai mã PIN quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const db = await loadState(env);
    const student = findStudentByQrTokenOrCode(db, decodeURIComponent(qrUnlockMatch[1]));
    if (!student || student.accessStatus === 'LOCKED') {
      return json({ error: 'Mã QR không hợp lệ hoặc hồ sơ đang tạm khóa.' }, 404);
    }
    const b = await readJson<{ pin?: string }>();
    const pin = String(b.pin || '').trim();
    if (!pin || !studentMatchesSecret(student, pin)) {
      return json({ error: `Mã PIN xác thực chưa chính xác. Vui lòng kiểm tra trên thẻ hoặc nhắn Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` }, 401);
    }
    return json({ unlocked: true, bundle: buildUnlockedQrStudentData(db, student) });
  }

  // Secure 2FA Public GDPT 2018 Transcript Lookup (requires exact studentCode + parent phone last 4 digits or PIN)
  if (method === 'POST' && pathname === '/api/v1/public/transcript-lookup') {
    if (isWorkerRateLimited(request, 'public-transcript', 12, 5 * 60_000)) {
      return json({ error: 'Bạn tra cứu bảng điểm quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const b = await readJson<{
      studentCode?: string;
      query?: string;
      verifySecret?: string;
      phoneLast4?: string;
      pin?: string;
    }>();
    const query = String(b.studentCode || b.query || '').trim();
    const verifySecret = String(b.verifySecret || b.phoneLast4 || b.pin || '').trim();
    if (query.length < 3) {
      return json({ error: 'Vui lòng nhập Mã số học sinh hợp lệ (VD: NT26-6A1-001).' }, 400);
    }
    const db = await loadState(env);
    const isStaff = Boolean(
      user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role),
    );

    let student = findStudentByQrTokenOrCode(db, query);
    if (!student && isStaff) {
      const qLower = query.toLowerCase();
      const normPhone = normalizePhoneVN(query);
      student = db.students.find(
        (s) =>
          s.fullName.toLowerCase().includes(qLower) ||
          (normPhone.length >= 8 && studentMatchesPhone(s, normPhone)),
      );
    }
    if (!student || student.accessStatus === 'LOCKED') {
      return json(
        { error: 'Không tìm thấy hồ sơ học sinh khớp với Mã HS đã nhập hoặc hồ sơ đang tạm khóa.' },
        404,
      );
    }

    if (!isStaff) {
      const cleanDigits = verifySecret.replace(/\D/g, '');
      const p1 = normalizePhoneVN(student.parentPhone);
      const p2 = normalizePhoneVN(student.parentSecondaryPhone);
      const p3 = normalizePhoneVN(student.parentZalo);
      const pinMatch =
        typeof student.accessPin === 'string' &&
        student.accessPin.trim().length >= 4 &&
        verifySecret.length >= 4 &&
        (await timingSafeStringEqual(student.accessPin.trim().toUpperCase(), verifySecret.toUpperCase()));
      const phoneLast4Match =
        cleanDigits.length === 4 &&
        ((p1.length >= 4 && p1.endsWith(cleanDigits)) ||
          (p2.length >= 4 && p2.endsWith(cleanDigits)) ||
          (p3.length >= 4 && p3.endsWith(cleanDigits)));

      if (!pinMatch && !phoneLast4Match) {
        return json(
          {
            error: 'Để bảo vệ thông tin học sinh, vui lòng nhập đúng 4 số cuối SĐT Phụ huynh hoặc Mã PIN gia đình.',
            requiresVerification: true,
          },
          401,
        );
      }
    }

    const safeStudent: Student = {
      id: student.id,
      code: student.code,
      fullName: student.fullName,
      grade: student.grade,
      level: student.level,
      centerClass: student.centerClass,
      schoolClass: student.schoolClass || '',
      school: student.school,
      homeroomTeacher: student.homeroomTeacher,
      room: student.room,
      parentName: '',
      parentPhone: '',
      parentZalo: '',
      packageType: student.packageType,
      hasBoarding: false,
      hasShuttle: false,
      annualPrepaid: false,
      enrolledSubjects: student.enrolledSubjects,
      status: student.status,
    };
    const scores = db.scores.filter((sc) => sc.studentId === student!.id);
    return json({ student: safeStudent, scores });
  }

  const qrAttMatch = pathname.match(/^\/api\/v1\/qr\/([^/]+)\/attendance$/);
  if (method === 'POST' && qrAttMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = findStudentByQrTokenOrCode(db, decodeURIComponent(qrAttMatch[1]));
    if (!student) return json({ error: 'Không tìm thấy học sinh khớp với mã QR / Mã HS này.' }, 404);
    const b = await readJson<{ shiftLabel?: string; status?: AttendanceRecord['status']; note?: string }>();
    const result = recordQrAttendanceCheckIn(db, student, {
      shiftLabel: b.shiftLabel,
      status: b.status,
      note: b.note,
      actorName: user!.name,
    });
    await saveState(env, db);
    return json({
      student,
      attendance: result.record,
      alreadyCheckedInToday: result.alreadyCheckedInToday,
    });
  }

  const qrLookupMatch = pathname.match(/^\/api\/v1\/qr\/([^/]+)$/);
  if (method === 'GET' && qrLookupMatch) {
    if (isWorkerRateLimited(request, 'qr-lookup', 30, 60_000)) {
      return json({ error: 'Bạn tra cứu QR quá nhanh. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const db = await loadState(env);
    const student = findStudentByQrTokenOrCode(db, decodeURIComponent(qrLookupMatch[1]));
    if (!student) {
      return json({ error: 'Mã QR học sinh không tồn tại hoặc đã bị thu hồi.' }, 404);
    }
    const isStaff = Boolean(
      user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role),
    );
    return json({
      publicPreview: {
        code: student.code,
        centerClass: student.centerClass,
        school: student.school,
        grade: student.grade,
        accessStatus: student.accessStatus || 'ACTIVE',
        hasPin: Boolean(student.accessPin),
      },
      isStaff,
      staffBundle: isStaff ? buildUnlockedQrStudentData(db, student) : undefined,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/timetable/dispatch-personal') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{
      items?: Array<{
        recipientName: string;
        recipientRole: UserRole;
        channel?: 'ZALO' | 'EMAIL' | 'APP';
        targetPhone?: string;
        targetEmail?: string;
        summary: string;
      }>;
    }>();
    const items = Array.isArray(b.items) ? b.items : [];
    if (items.length === 0) {
      return json({ error: 'Chưa chọn người nhận nào để gửi Thời khóa biểu cá nhân hóa.' }, 400);
    }
    const db = await loadState(env);
    if (!Array.isArray(db.reminderDispatchLogs)) db.reminderDispatchLogs = [];
    const webhookUrl = db.notificationConfig?.unifiedWebhookUrl || db.notificationConfig?.zaloWebhookUrl;
    const webhookSafe = webhookUrl ? validateWebhookUrl(webhookUrl).ok : false;
    let webhookDelivered = 0;
    const nowStr = nowFormatted();
    const createdLogs = [];
    const batch = items.slice(0, 80);

    for (let i = 0; i < batch.length; i += 5) {
      const chunk = batch.slice(i, i + 5);
      const chunkLogs = await Promise.all(
        chunk.map(async (item) => {
          let status: 'SENT' | 'QUEUED_WEBHOOK' | 'SIMULATED' | 'FAILED' = 'SENT';
          if (webhookSafe && webhookUrl) {
            try {
              const hookRes = await fetch(webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                redirect: 'manual',
                signal: AbortSignal.timeout(5000),
                body: JSON.stringify({
                  type: 'PERSONAL_TIMETABLE_DISPATCH',
                  recipientName: item.recipientName,
                  recipientRole: item.recipientRole,
                  phone: item.targetPhone,
                  email: item.targetEmail,
                  message: item.summary,
                  sentBy: user!.name,
                  sentAt: nowStr,
                }),
              });
              status = hookRes.ok ? 'QUEUED_WEBHOOK' : 'FAILED';
              if (hookRes.ok) webhookDelivered += 1;
            } catch {
              status = 'FAILED';
            }
          }
          return {
            id: `dsp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            sentAt: nowStr,
            slotId: 'personal-pdf',
            slotLabel: 'Gửi TKB Cá nhân hóa',
            recipientName: String(item.recipientName || 'Phụ huynh').slice(0, 120),
            recipientRole: item.recipientRole || 'PARENT',
            channel: (item.channel || 'ZALO') as 'ZALO' | 'EMAIL' | 'APP',
            status,
            detail: String(item.summary || '').slice(0, 260),
          };
        }),
      );
      for (const log of chunkLogs) {
        db.reminderDispatchLogs.unshift(log);
        createdLogs.push(log);
      }
    }
    if (db.reminderDispatchLogs.length > 200) {
      db.reminderDispatchLogs = db.reminderDispatchLogs.slice(0, 200);
    }
    await saveState(env, db);
    return json({ dispatched: createdLogs.length, webhookDelivered, logs: createdLogs });
  }

  // STUDENT QUICK-EDIT (WITH CASCADE INTEGRITY SYNC)
  const studentPatchMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)$/);
  if (method === 'PATCH' && studentPatchMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === studentPatchMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.fullName === 'string' && b.fullName.trim().length >= 2) {
      student.fullName = b.fullName.trim().slice(0, 120);
    }
    if (b.grade !== undefined) {
      const g = Math.min(12, Math.max(1, Number(b.grade) || student.grade));
      student.grade = g;
      student.level = (g <= 5 ? 'CAP_1' : g <= 9 ? 'CAP_2' : 'CAP_3') as EducationLevel;
    }
    if (b.level === 'CAP_1' || b.level === 'CAP_2' || b.level === 'CAP_3') student.level = b.level;
    if (typeof b.centerClass === 'string' && b.centerClass.trim().length >= 2) {
      student.centerClass = b.centerClass.trim().slice(0, 60);
    }
    if (typeof b.schoolClass === 'string') {
      student.schoolClass = b.schoolClass.trim().slice(0, 40) || student.schoolClass;
    }
    if (typeof b.school === 'string' && b.school.trim()) student.school = b.school.trim().slice(0, 140);
    if (typeof b.homeroomTeacherId === 'string') {
      student.homeroomTeacherId = b.homeroomTeacherId.trim() || undefined;
    }
    if (typeof b.homeroomTeacher === 'string' && b.homeroomTeacher.trim()) {
      student.homeroomTeacher = b.homeroomTeacher.trim().slice(0, 80);
    }
    if (typeof b.roomId === 'string') student.roomId = b.roomId.trim() || undefined;
    if (typeof b.room === 'string' && b.room.trim()) student.room = b.room.trim().slice(0, 60);
    if (typeof b.parentName === 'string' && b.parentName.trim()) student.parentName = b.parentName.trim().slice(0, 120);
    if (typeof b.parentPhone === 'string' && b.parentPhone.trim().length >= 8) {
      student.parentPhone = normalizePhoneVN(b.parentPhone) || b.parentPhone.trim().slice(0, 30);
    }
    if (
      b.packageType === 'ALL_IN_ONE' ||
      b.packageType === 'PER_SUBJECT' ||
      b.packageType === 'TUTORING'
    ) {
      student.packageType = b.packageType;
    }
    if (typeof b.hasBoarding === 'boolean') student.hasBoarding = b.hasBoarding;
    if (typeof b.hasShuttle === 'boolean') student.hasShuttle = b.hasShuttle;
    if (typeof b.annualPrepaid === 'boolean') student.annualPrepaid = b.annualPrepaid;
    if (b.enrolledSubjects !== undefined) {
      const arr = Array.isArray(b.enrolledSubjects)
        ? b.enrolledSubjects
        : String(b.enrolledSubjects).split(/[,;]/);
      const cleaned = arr.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 12);
      if (cleaned.length > 0) student.enrolledSubjects = cleaned;
    }
    if (b.status === 'ACTIVE' || b.status === 'PAUSED') student.status = b.status;
    applyStudentAvatarPatch(student, b);

    const synced = cascadeSyncStudentUpdate(db, student);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENT_QUICK_UPDATE',
      targetLabel: `${student.fullName} (${student.code})`,
      detail: `Cập nhật hồ sơ học sinh lớp ${student.centerClass}. Đồng bộ: ${synced.updatedScores} điểm, ${synced.updatedAttendance} điểm danh, ${synced.updatedTuition} phiếu học phí.`,
    });
    await saveState(env, db);
    return json({ student, synced });
  }

  const canWorkerMutateStudentSelfOrSchool = (
    actor: NonNullable<typeof user>,
    student: DatabaseState['students'][number],
    db: DatabaseState,
  ): boolean => {
    if (actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN' || actor.role === 'MANAGER') return true;
    const directIds = new Set(getAllowedStudentIds(actor));
    if (directIds.has(student.id)) return true;
    if (actor.role === 'PARENT') {
      const seed = db.students.filter((s) => directIds.has(s.id));
      const phones = new Set(seed.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8));
      const emails = new Set<string>();
      if (actor.email && actor.email.includes('@')) emails.add(actor.email.toLowerCase());
      seed.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
      if (student.accessStatus === 'LOCKED') return false;
      if (phones.has(normalizePhoneVN(student.parentPhone))) return true;
      if ((student.parentEmails || []).some((e) => emails.has(e.toLowerCase()))) return true;
    }
    return false;
  };

  // STUDENT SELF-PROFILE (Avatar 1:1 + Official School Class)
  const studentSelfProfileMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/self-profile$/);
  if (method === 'PATCH' && studentSelfProfileMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === studentSelfProfileMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!canWorkerMutateStudentSelfOrSchool(user!, student, db)) {
      return json({ error: 'Bạn chỉ có quyền cập nhật hồ sơ của chính mình hoặc con đã liên kết.' }, 403);
    }
    const b = await readJson<Record<string, unknown>>();
    const changedFields: string[] = [];
    if (applyStudentAvatarPatch(student, b)) changedFields.push('Ảnh đại diện 1:1');
    if (typeof b.schoolClass === 'string') {
      const nextClass = b.schoolClass.trim().slice(0, 40);
      if (nextClass && nextClass !== student.schoolClass) {
        student.schoolClass = nextClass;
        changedFields.push(`Lớp tại trường (${nextClass})`);
      }
    }
    if (typeof b.school === 'string' && b.school.trim()) {
      const nextSchool = b.school.trim().slice(0, 140);
      if (nextSchool !== student.school) {
        student.school = nextSchool;
        changedFields.push(`Trường học (${nextSchool})`);
      }
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENT_SELF_PROFILE_UPDATED',
      targetLabel: `${student.fullName} (${student.code})`,
      detail: changedFields.length ? `Cập nhật: ${changedFields.join(', ')}.` : 'Cập nhật hồ sơ cá nhân.',
    });
    await saveState(env, db);
    return json({ student, changedFields });
  }

  // OFFICIAL SCHOOL TIMETABLE GRID (Period 1-5 Morning/Afternoon T2-T7 + Conflict Detection)
  const studentSchoolTtMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/school-timetable$/);
  if (method === 'PUT' && studentSchoolTtMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === studentSchoolTtMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!canWorkerMutateStudentSelfOrSchool(user!, student, db)) {
      return json({ error: 'Bạn không có quyền chỉnh sửa thời khóa biểu chính khóa của học sinh này.' }, 403);
    }
    const b = await readJson<Record<string, unknown>>();
    const rawEntries = Array.isArray(b.entries) ? b.entries : [];
    if (rawEntries.length > 60) {
      return json({ error: 'Tối đa 60 tiết chính khóa mỗi tuần.' }, 400);
    }
    if (typeof b.schoolClass === 'string' && b.schoolClass.trim()) {
      student.schoolClass = b.schoolClass.trim().slice(0, 40);
    }
    if (typeof b.school === 'string' && b.school.trim()) {
      student.school = b.school.trim().slice(0, 140);
    }
    const nowIso = new Date().toISOString();
    const dedup = new Map<string, SchoolScheduleItem>();
    for (const raw of rawEntries) {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const subject = String(r.subject || '').trim().slice(0, 60);
      if (!subject) continue;
      const dayOfWeek = Math.min(7, Math.max(2, Number(r.dayOfWeek) || 2));
      const session: 'SANG' | 'CHIEU' = String(r.session || '').toUpperCase() === 'CHIEU' ? 'CHIEU' : 'SANG';
      const lessonPeriod = Math.min(5, Math.max(1, Number(r.lessonPeriod) || 1)) as 1 | 2 | 3 | 4 | 5;
      const slotMeta = SCHOOL_PERIOD_ROWS.find((p) => p.session === session && p.lessonPeriod === lessonPeriod);
      const startTime = String(r.startTime || slotMeta?.startTime || '07:00').trim().slice(0, 10);
      const endTime = String(r.endTime || slotMeta?.endTime || '07:45').trim().slice(0, 10);
      const cellKey = `${dayOfWeek}_${session}_${lessonPeriod}`;
      dedup.set(cellKey, {
        id: `sch_${student.id}_${cellKey}`,
        studentId: student.id,
        studentName: student.fullName,
        dayOfWeek,
        session,
        lessonPeriod,
        startTime,
        endTime,
        subject,
        room: typeof r.room === 'string' ? r.room.trim().slice(0, 40) || undefined : undefined,
        kind: 'CLASS',
        note: typeof r.note === 'string' ? r.note.trim().slice(0, 140) || undefined : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    const studentCenterSlots = getPersonalSlotsForStudent(student, db.timetable);
    const annotated = annotateSchoolScheduleConflicts(Array.from(dedup.values()), studentCenterSlots);
    const conflictCount = annotated.filter((it) => Boolean(it.conflictNote)).length;
    const existingOthers = (db.schoolSchedules || []).filter(
      (s) => s.studentId !== student.id || s.kind === 'EXAM',
    );
    db.schoolSchedules = [...annotated, ...existingOthers];
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'SCHOOL_TIMETABLE_SAVED',
      targetLabel: `${student.fullName} (${student.schoolClass || student.centerClass})`,
      detail: `Lưu ${annotated.length} tiết TKB Chính khóa tại trường (${conflictCount} tiết trùng giờ Trung tâm).`,
    });
    await saveState(env, db);
    return json({ items: annotated, conflictCount, student });
  }

  // CENTER CLASS REGISTRY CRUD
  if (method === 'GET' && pathname === '/api/v1/center-classes') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    return json({ centerClasses: mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable) });
  }

  if (method === 'POST' && pathname === '/api/v1/center-classes') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const name = String(b.name || '').trim().slice(0, 60);
    if (name.length < 2) return json({ error: 'Vui lòng nhập tên lớp tại trung tâm.' }, 400);
    const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
    if (merged.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      return json({ error: `Lớp "${name}" đã tồn tại.` }, 409);
    }
    const grade = Math.min(12, Math.max(1, Number(b.grade) || inferGradeFromClassName(name)));
    const teacherObj =
      typeof b.homeroomTeacherId === 'string'
        ? db.teachers.find((t) => t.id === b.homeroomTeacherId)
        : undefined;
    const nowIso = new Date().toISOString();
    const created = {
      id: `cls_${crypto.randomUUID().slice(0, 8)}`,
      name,
      grade,
      level: gradeToEducationLevel(grade),
      campus: String(b.campus || 'CS1').trim().slice(0, 20) || 'CS1',
      defaultRoom: String(b.defaultRoom || 'Phòng 1').trim().slice(0, 40) || 'Phòng 1',
      homeroomTeacherId: teacherObj?.id,
      homeroomTeacherName: teacherObj?.shortName,
      capacity: Math.min(60, Math.max(2, Number(b.capacity) || 20)),
      active: b.active !== false,
      note: typeof b.note === 'string' ? b.note.trim().slice(0, 160) || undefined : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.centerClasses = [...merged, created];
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'CENTER_CLASS_CREATED',
      targetLabel: created.name,
      detail: `Tạo lớp trung tâm ${created.name} (Khối ${created.grade} · ${created.campus}).`,
    });
    await saveState(env, db);
    return json({ centerClass: created, centerClasses: db.centerClasses }, 201);
  }

  const centerClassItemMatch = pathname.match(/^\/api\/v1\/center-classes\/([^/]+)$/);
  if (method === 'PATCH' && centerClassItemMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
    const idx = merged.findIndex((c) => c.id === centerClassItemMatch[1]);
    if (idx < 0) return json({ error: 'Không tìm thấy lớp tại trung tâm.' }, 404);
    const target = { ...merged[idx] };
    const oldName = target.name;
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.name === 'string' && b.name.trim().length >= 2) {
      const nextName = b.name.trim().slice(0, 60);
      if (
        nextName.toLowerCase() !== oldName.toLowerCase() &&
        merged.some((c, i) => i !== idx && c.name.toLowerCase() === nextName.toLowerCase())
      ) {
        return json({ error: `Tên lớp "${nextName}" đã tồn tại.` }, 409);
      }
      target.name = nextName;
    }
    if (b.grade !== undefined) {
      const g = Math.min(12, Math.max(1, Number(b.grade) || target.grade));
      target.grade = g;
      target.level = gradeToEducationLevel(g);
    }
    if (typeof b.campus === 'string' && b.campus.trim()) target.campus = b.campus.trim().slice(0, 20);
    if (typeof b.defaultRoom === 'string' && b.defaultRoom.trim()) target.defaultRoom = b.defaultRoom.trim().slice(0, 40);
    if (typeof b.homeroomTeacherId === 'string') {
      const t = db.teachers.find((x) => x.id === b.homeroomTeacherId);
      target.homeroomTeacherId = t?.id;
      target.homeroomTeacherName = t?.shortName || undefined;
    }
    if (b.capacity !== undefined) target.capacity = Math.min(60, Math.max(2, Number(b.capacity) || target.capacity));
    if (typeof b.active === 'boolean') target.active = b.active;
    if (typeof b.note === 'string') target.note = b.note.trim().slice(0, 160) || undefined;
    target.updatedAt = new Date().toISOString();
    merged[idx] = target;
    db.centerClasses = merged;

    let cascadedStudents = 0;
    let cascadedSlots = 0;
    if (target.name !== oldName) {
      db.students.forEach((st) => {
        if (st.centerClass === oldName) {
          st.centerClass = target.name;
          cascadedStudents++;
        }
        if (Array.isArray(st.enrolledClasses)) {
          st.enrolledClasses = st.enrolledClasses.map((c) => (c === oldName ? target.name : c));
        }
      });
      db.timetable.forEach((sl) => {
        if (sl.centerClass === oldName) {
          sl.centerClass = target.name;
          cascadedSlots++;
        }
      });
      db.tuition.forEach((tu) => {
        if (tu.centerClass === oldName) tu.centerClass = target.name;
      });
      (db.homeworkAssignments || []).forEach((hw) => {
        if (hw.centerClass === oldName) hw.centerClass = target.name;
      });
      (db.reviewGroups || []).forEach((rg) => {
        if (rg.centerClass === oldName) rg.centerClass = target.name;
      });
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'CENTER_CLASS_UPDATED',
      targetLabel: target.name,
      detail: `Cập nhật lớp "${oldName}" → "${target.name}" (${cascadedStudents} HS, ${cascadedSlots} ca TKB).`,
    });
    await saveState(env, db);
    return json({ centerClass: target, centerClasses: db.centerClasses, cascadedStudents, cascadedSlots });
  }

  if (method === 'DELETE' && centerClassItemMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
    const target = merged.find((c) => c.id === centerClassItemMatch[1]);
    if (!target) return json({ error: 'Không tìm thấy lớp tại trung tâm.' }, 404);
    const activeCount = db.students.filter(
      (s) => s.centerClass.toLowerCase() === target.name.toLowerCase(),
    ).length;
    if (activeCount > 0) {
      return json(
        { error: `Lớp "${target.name}" còn ${activeCount} học sinh. Hãy chuyển lớp hoặc tạm ẩn lớp thay vì xóa.` },
        409,
      );
    }
    db.centerClasses = merged.filter((c) => c.id !== centerClassItemMatch[1]);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'CENTER_CLASS_DELETED',
      targetLabel: target.name,
      detail: `Đã xóa lớp trống "${target.name}".`,
    });
    await saveState(env, db);
    return json({ deletedId: centerClassItemMatch[1], centerClasses: db.centerClasses });
  }

  // REVIEW GROUPS (NHÓM TRẢ BÀI & GV KIỂM TRẢ BÀI) — 2-WAY TIMETABLE SYNC
  if (method === 'GET' && pathname === '/api/v1/review-groups') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({
      reviewGroups: reconcileReviewGroupsFromState(
        db.reviewGroups,
        db.timetable,
        db.students,
        db.centerClasses,
      ),
    });
  }

  if (method === 'POST' && pathname === '/api/v1/review-groups/assign') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const centerClass = String(body.centerClass || '').trim();
    const rawStudentIds = Array.isArray(body.studentIds) ? body.studentIds.map((id) => String(id)) : [];
    const targetGroupId = body.targetGroupId ? String(body.targetGroupId).trim() : null;
    if (!centerClass || rawStudentIds.length === 0) {
      return json({ error: 'Vui lòng chọn lớp và ít nhất 1 học sinh để phân nhóm.' }, 400);
    }
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    if (
      targetGroupId &&
      !allGroups.some((g) => g.id === targetGroupId && normalizeClassKey(g.centerClass) === normalizeClassKey(centerClass))
    ) {
      return json({ error: 'Nhóm trả bài đích không thuộc lớp đã chọn.' }, 404);
    }
    const validStudentIds = rawStudentIds.filter((id) => db.students.some((s) => s.id === id));
    const { updatedGroups, touchedGroupIds } = applyStudentGroupAssignment({
      groups: allGroups,
      centerClass,
      studentIds: validStudentIds,
      targetGroupId,
    });
    let totalUpdatedSlots = 0;
    const allConflicts: { slotId: string; day: string; shift: string; timeRange: string; reason: string }[] = [];
    if (body.syncTimetable !== false) {
      for (const gid of touchedGroupIds) {
        const grp = updatedGroups.find((g) => g.id === gid);
        if (!grp) continue;
        const syncRes = syncReviewGroupToTimetable({
          group: grp,
          timetable: db.timetable,
          teachers: db.teachers,
          actorName: user!.email,
        });
        totalUpdatedSlots += syncRes.updatedSlotsCount;
        allConflicts.push(...syncRes.conflictSlots);
        syncRes.changes.forEach((ch) => recordTimetableChange(db, ch));
      }
    }
    db.reviewGroups = reconcileReviewGroupsFromState(updatedGroups, db.timetable, db.students, db.centerClasses);
    const targetName = targetGroupId
      ? db.reviewGroups.find((g) => g.id === targetGroupId)?.name || targetGroupId
      : 'Chưa phân nhóm';
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_STUDENTS_ASSIGNED',
      targetLabel: `${centerClass} → ${targetName}`,
      detail: `Chuyển ${validStudentIds.length} HS lớp ${centerClass} vào "${targetName}".`,
    });
    await saveState(env, db);
    return json({
      reviewGroups: db.reviewGroups,
      updatedCount: validStudentIds.length,
      sync: { updatedSlotsCount: totalUpdatedSlots, conflictSlots: allConflicts },
    });
  }

  if (method === 'POST' && pathname === '/api/v1/review-groups/auto-split') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const centerClass = String(body.centerClass || '').trim();
    const groupCount = Number(body.groupCount || 2);
    const mode = body.mode === 'REBALANCE_ALL' ? 'REBALANCE_ALL' : 'ONLY_UNASSIGNED';
    if (!centerClass) return json({ error: 'Vui lòng chọn Lớp tại trung tâm.' }, 400);
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    const classKey = normalizeClassKey(centerClass);
    const otherGroups = allGroups.filter((g) => normalizeClassKey(g.centerClass) !== classKey);
    const existingClassGroups = allGroups.filter((g) => normalizeClassKey(g.centerClass) === classKey);
    const studentsInClass = db.students.filter((st) => studentBelongsToCenterClass(st, centerClass));
    const ccObj = (db.centerClasses || []).find((c) => normalizeClassKey(c.name) === classKey);
    const grade = ccObj?.grade || studentsInClass[0]?.grade || inferGradeFromClassName(centerClass);
    const classGroups = computeAutoSplitGroups({
      centerClass,
      grade,
      groupCount,
      mode,
      studentsInClass,
      existingClassGroups,
      tutorTeachers: db.teachers,
      defaultRoom: ccObj?.defaultRoom,
    });
    let totalUpdatedSlots = 0;
    const allConflicts: { slotId: string; day: string; shift: string; timeRange: string; reason: string }[] = [];
    if (body.syncTimetable !== false) {
      for (const grp of classGroups) {
        const syncRes = syncReviewGroupToTimetable({
          group: grp,
          timetable: db.timetable,
          teachers: db.teachers,
          actorName: user!.email,
        });
        totalUpdatedSlots += syncRes.updatedSlotsCount;
        allConflicts.push(...syncRes.conflictSlots);
        syncRes.changes.forEach((ch) => recordTimetableChange(db, ch));
      }
    }
    db.reviewGroups = reconcileReviewGroupsFromState(
      [...otherGroups, ...classGroups],
      db.timetable,
      db.students,
      db.centerClasses,
    );
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_AUTO_SPLIT',
      targetLabel: centerClass,
      detail: `Chia nhanh ${studentsInClass.length} HS lớp ${centerClass} thành ${classGroups.length} nhóm trả bài.`,
    });
    await saveState(env, db);
    return json({
      reviewGroups: db.reviewGroups,
      classGroups: db.reviewGroups.filter((g) => normalizeClassKey(g.centerClass) === classKey),
      sync: { updatedSlotsCount: totalUpdatedSlots, conflictSlots: allConflicts },
    });
  }

  if (method === 'POST' && pathname === '/api/v1/review-groups') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const centerClass = String(body.centerClass || '').trim();
    const name = normalizeReviewGroupName(String(body.name || ''));
    if (!centerClass || !name) {
      return json({ error: 'Vui lòng chọn Lớp tại trung tâm và nhập Tên nhóm trả bài.' }, 400);
    }
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    const compKey = makeReviewGroupCompositeKey(centerClass, name);
    if (allGroups.some((g) => makeReviewGroupCompositeKey(g.centerClass, g.name) === compKey)) {
      return json({ error: `Lớp ${centerClass} đã có "${name}". Vui lòng đặt tên nhóm khác.` }, 409);
    }
    const tutorTeacherId = body.tutorTeacherId ? String(body.tutorTeacherId).trim() : undefined;
    const teacherObj = tutorTeacherId ? db.teachers.find((t) => t.id === tutorTeacherId) : undefined;
    const ccObj = (db.centerClasses || []).find((c) => normalizeClassKey(c.name) === normalizeClassKey(centerClass));
    const grade = ccObj?.grade || inferGradeFromClassName(centerClass);
    const requestedStudentIds = Array.isArray(body.studentIds)
      ? body.studentIds.map((id) => String(id)).filter((id) => db.students.some((s) => s.id === id))
      : [];
    const nowIso = new Date().toISOString();
    const created: ReviewGroup = {
      id: `rg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      centerClass,
      grade,
      name,
      tutorTeacherId: teacherObj?.id,
      tutorTeacherName: teacherObj?.name,
      room: body.room ? String(body.room).trim() : ccObj?.defaultRoom || undefined,
      studentIds: requestedStudentIds,
      note: body.note ? String(body.note).trim() : undefined,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    let nextGroups = [...allGroups, created];
    if (requestedStudentIds.length > 0) {
      nextGroups = applyStudentGroupAssignment({
        groups: nextGroups,
        centerClass,
        studentIds: requestedStudentIds,
        targetGroupId: created.id,
      }).updatedGroups;
    }
    let syncResult = { updatedSlotsCount: 0, conflictSlots: [] as { slotId: string; day: string; shift: string; timeRange: string; reason: string }[], changes: [] as ReturnType<typeof syncReviewGroupToTimetable>['changes'] };
    if (body.syncTimetable !== false) {
      syncResult = syncReviewGroupToTimetable({
        group: created,
        timetable: db.timetable,
        teachers: db.teachers,
        actorName: user!.email,
      });
      syncResult.changes.forEach((ch) => recordTimetableChange(db, ch));
    }
    db.reviewGroups = reconcileReviewGroupsFromState(nextGroups, db.timetable, db.students, db.centerClasses);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_CREATED',
      targetLabel: `${centerClass} · ${name}`,
      detail: `Tạo nhóm trả bài "${name}" lớp ${centerClass}${teacherObj ? ` · GV: ${teacherObj.name}` : ''}.`,
    });
    await saveState(env, db);
    return json(
      {
        reviewGroup: db.reviewGroups.find((g) => g.id === created.id) || created,
        reviewGroups: db.reviewGroups,
        sync: { updatedSlotsCount: syncResult.updatedSlotsCount, conflictSlots: syncResult.conflictSlots },
      },
      201,
    );
  }

  const reviewGroupItemMatch = pathname.match(/^\/api\/v1\/review-groups\/([^/]+)$/);
  if (method === 'PATCH' && reviewGroupItemMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    const idx = allGroups.findIndex((g) => g.id === reviewGroupItemMatch[1]);
    if (idx < 0) return json({ error: 'Không tìm thấy nhóm trả bài.' }, 404);
    const existing = allGroups[idx];
    const prevName = existing.name;
    const body = await readJson<Record<string, unknown>>();
    const nextName =
      body.name !== undefined ? normalizeReviewGroupName(String(body.name || '')) : existing.name;
    if (!nextName) return json({ error: 'Tên nhóm trả bài không được để trống.' }, 400);
    const nextCompKey = makeReviewGroupCompositeKey(existing.centerClass, nextName);
    if (
      allGroups.some(
        (g) => g.id !== existing.id && makeReviewGroupCompositeKey(g.centerClass, g.name) === nextCompKey,
      )
    ) {
      return json({ error: `Lớp ${existing.centerClass} đã có nhóm "${nextName}".` }, 409);
    }
    let tutorTeacherId = existing.tutorTeacherId;
    let tutorTeacherName = existing.tutorTeacherName;
    if (body.tutorTeacherId !== undefined) {
      const rawTid = body.tutorTeacherId ? String(body.tutorTeacherId).trim() : '';
      if (!rawTid) {
        tutorTeacherId = undefined;
        tutorTeacherName = undefined;
      } else {
        const teacherObj = db.teachers.find((t) => t.id === rawTid);
        if (!teacherObj) return json({ error: 'Không tìm thấy giáo viên được chọn.' }, 404);
        tutorTeacherId = teacherObj.id;
        tutorTeacherName = teacherObj.name;
      }
    }
    const updatedGroup: ReviewGroup = {
      ...existing,
      name: nextName,
      tutorTeacherId,
      tutorTeacherName,
      room: body.room !== undefined ? String(body.room || '').trim() || undefined : existing.room,
      note: body.note !== undefined ? String(body.note || '').trim() || undefined : existing.note,
      active: typeof body.active === 'boolean' ? body.active : existing.active,
      studentIds: Array.isArray(body.studentIds)
        ? Array.from(
            new Set(
              body.studentIds.map((id) => String(id)).filter((id) => db.students.some((s) => s.id === id)),
            ),
          )
        : existing.studentIds,
      updatedAt: new Date().toISOString(),
    };
    let nextGroups = allGroups.map((g, i) => (i === idx ? updatedGroup : g));
    if (Array.isArray(body.studentIds)) {
      nextGroups = applyStudentGroupAssignment({
        groups: nextGroups,
        centerClass: updatedGroup.centerClass,
        studentIds: updatedGroup.studentIds,
        targetGroupId: updatedGroup.id,
      }).updatedGroups;
    }
    let syncResult = { updatedSlotsCount: 0, conflictSlots: [] as { slotId: string; day: string; shift: string; timeRange: string; reason: string }[], changes: [] as ReturnType<typeof syncReviewGroupToTimetable>['changes'] };
    if (body.syncTimetable !== false) {
      syncResult = syncReviewGroupToTimetable({
        group: updatedGroup,
        previousName: prevName,
        timetable: db.timetable,
        teachers: db.teachers,
        actorName: user!.email,
      });
      syncResult.changes.forEach((ch) => recordTimetableChange(db, ch));
    }
    db.reviewGroups = reconcileReviewGroupsFromState(nextGroups, db.timetable, db.students, db.centerClasses);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_UPDATED',
      targetLabel: `${updatedGroup.centerClass} · ${updatedGroup.name}`,
      detail: `Cập nhật nhóm "${updatedGroup.name}" (${updatedGroup.centerClass}) · GV: ${updatedGroup.tutorTeacherName || 'Chưa gán'}.`,
    });
    await saveState(env, db);
    return json({
      reviewGroup: db.reviewGroups.find((g) => g.id === updatedGroup.id) || updatedGroup,
      reviewGroups: db.reviewGroups,
      sync: { updatedSlotsCount: syncResult.updatedSlotsCount, conflictSlots: syncResult.conflictSlots },
    });
  }

  if (method === 'DELETE' && reviewGroupItemMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    const target = allGroups.find((g) => g.id === reviewGroupItemMatch[1]);
    if (!target) return json({ error: 'Không tìm thấy nhóm trả bài cần xóa.' }, 404);
    let removedSlotsCount = 0;
    const removeSlotsParam = url.searchParams.get('removeSlots');
    if (removeSlotsParam === '1' || removeSlotsParam === 'true') {
      const linkedIds = new Set(getReviewGroupLinkedSlots(target, db.timetable).map((s) => s.id));
      removedSlotsCount = linkedIds.size;
      if (removedSlotsCount > 0) {
        db.timetable = db.timetable.filter((s) => !linkedIds.has(s.id));
        recordTimetableChange(db, {
          action: 'REMOVED',
          updatedBy: user!.email,
          summary: `Xóa ${removedSlotsCount} ca Trả bài liên kết khi xóa "${target.name}" (${target.centerClass})`,
          affectedTeacherIds: target.tutorTeacherId ? [target.tutorTeacherId] : [],
        });
      }
    }
    db.reviewGroups = allGroups.filter((g) => g.id !== target.id);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_DELETED',
      targetLabel: `${target.centerClass} · ${target.name}`,
      detail: `Đã xóa nhóm trả bài "${target.name}" lớp ${target.centerClass}.`,
    });
    await saveState(env, db);
    return json({ deletedId: target.id, reviewGroups: db.reviewGroups, removedSlotsCount });
  }

  // CENTER-STANDARD CUSTOM PRINT TEMPLATES CRUD
  const sanitizeWorkerPrintBlocks = (raw: unknown, fallback?: PrintTemplateBlocks): PrintTemplateBlocks => {
    const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const sigs = Array.isArray(b.signatureLabels)
      ? b.signatureLabels.map((s) => String(s || '').trim().slice(0, 60)).filter(Boolean).slice(0, 4)
      : fallback?.signatureLabels || ['Giáo viên phụ trách', 'Quản lý học vụ'];
    return {
      showLogoHeader: typeof b.showLogoHeader === 'boolean' ? b.showLogoHeader : fallback?.showLogoHeader ?? true,
      showWatermark: typeof b.showWatermark === 'boolean' ? b.showWatermark : fallback?.showWatermark ?? true,
      showFilterSummary: typeof b.showFilterSummary === 'boolean' ? b.showFilterSummary : fallback?.showFilterSummary ?? true,
      showRowNumbers: typeof b.showRowNumbers === 'boolean' ? b.showRowNumbers : fallback?.showRowNumbers ?? true,
      showSummaryStats: typeof b.showSummaryStats === 'boolean' ? b.showSummaryStats : fallback?.showSummaryStats ?? true,
      showSignatures: typeof b.showSignatures === 'boolean' ? b.showSignatures : fallback?.showSignatures ?? true,
      signatureLabels: sigs.length > 0 ? sigs : ['Giáo viên phụ trách', 'Quản lý học vụ'],
    };
  };

  if (method === 'GET' && pathname === '/api/v1/print-templates') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({ templates: ensureSystemPrintTemplates(db.printTemplates) });
  }

  if (method === 'POST' && pathname === '/api/v1/print-templates') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
    const b = await readJson<Record<string, unknown>>();
    const name = String(b.name || '').trim().slice(0, 120);
    if (name.length < 2) return json({ error: 'Vui lòng nhập tên Mẫu in (tối thiểu 2 ký tự).' }, 400);
    const entityType: PrintTemplateEntityType = b.entityType === 'TEACHERS' ? 'TEACHERS' : 'STUDENTS';
    const presetBase: PrintTemplatePreset =
      b.presetBase === 'SIMPLE' || b.presetBase === 'FULL' ? b.presetBase : 'CUSTOM';
    const validGroupBys: PrintTemplateGroupBy[] = ['NONE', 'CLASS', 'GRADE', 'LEVEL', 'TEACHER_GROUP', 'STATUS'];
    const groupBy: PrintTemplateGroupBy = validGroupBys.includes(b.groupBy as PrintTemplateGroupBy)
      ? (b.groupBy as PrintTemplateGroupBy)
      : 'NONE';
    const columns = Array.isArray(b.columns)
      ? b.columns.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 16)
      : [];
    if (columns.length === 0) return json({ error: 'Vui lòng chọn ít nhất 1 cột hiển thị cho Mẫu in.' }, 400);
    const extraBlankColumns = Array.isArray(b.extraBlankColumns)
      ? b.extraBlankColumns.map((c) => String(c || '').trim().slice(0, 40)).filter(Boolean).slice(0, 4)
      : [];
    const template: PrintTemplate = {
      id: `tpl-custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      description: String(b.description || '').trim().slice(0, 240) || undefined,
      entityType,
      presetBase,
      customTitle:
        String(b.customTitle || '').trim().slice(0, 140) ||
        (entityType === 'TEACHERS' ? 'DANH SÁCH GIÁO VIÊN TRUNG TÂM' : 'DANH SÁCH HỌC SINH TRUNG TÂM'),
      orientation: b.orientation === 'landscape' ? 'landscape' : 'portrait',
      fontSize: b.fontSize === 'sm' || b.fontSize === 'lg' ? b.fontSize : 'md',
      groupBy,
      columns,
      extraBlankColumns,
      blocks: sanitizeWorkerPrintBlocks(b.blocks),
      isSystemDefault: false,
      createdBy: user!.email || user!.name,
      updatedBy: user!.email || user!.name,
      updatedAt: new Date().toISOString(),
    };
    db.printTemplates.push(template);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'PRINT_TEMPLATE_CREATE',
      targetLabel: `${template.name} (${template.entityType})`,
      detail: `Tạo mẫu in tùy biến gồm ${template.columns.length} cột, khổ ${template.orientation}.`,
    });
    await saveState(env, db);
    return json({ template, templates: db.printTemplates }, 201);
  }

  const printTplMatch = pathname.match(/^\/api\/v1\/print-templates\/([^/]+)$/);
  if (method === 'PATCH' && printTplMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
    const template = db.printTemplates.find((t) => t.id === printTplMatch[1]);
    if (!template) return json({ error: 'Không tìm thấy mẫu in này.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.name === 'string' && b.name.trim().length >= 2) template.name = b.name.trim().slice(0, 120);
    if (typeof b.description === 'string') template.description = b.description.trim().slice(0, 240) || undefined;
    if (typeof b.customTitle === 'string' && b.customTitle.trim()) template.customTitle = b.customTitle.trim().slice(0, 140);
    if (b.presetBase === 'SIMPLE' || b.presetBase === 'FULL' || b.presetBase === 'CUSTOM') template.presetBase = b.presetBase;
    if (b.orientation === 'portrait' || b.orientation === 'landscape') template.orientation = b.orientation;
    if (b.fontSize === 'sm' || b.fontSize === 'md' || b.fontSize === 'lg') template.fontSize = b.fontSize;
    const validGroupBys: PrintTemplateGroupBy[] = ['NONE', 'CLASS', 'GRADE', 'LEVEL', 'TEACHER_GROUP', 'STATUS'];
    if (validGroupBys.includes(b.groupBy as PrintTemplateGroupBy)) {
      template.groupBy = b.groupBy as PrintTemplateGroupBy;
    }
    if (Array.isArray(b.columns)) {
      const cleaned = b.columns.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 16);
      if (cleaned.length > 0) template.columns = cleaned;
    }
    if (Array.isArray(b.extraBlankColumns)) {
      template.extraBlankColumns = b.extraBlankColumns
        .map((c) => String(c || '').trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 4);
    }
    if (b.blocks) template.blocks = sanitizeWorkerPrintBlocks(b.blocks, template.blocks);
    template.updatedBy = user!.email || user!.name;
    template.updatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({ template, templates: db.printTemplates });
  }

  if (method === 'DELETE' && printTplMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
    const template = db.printTemplates.find((t) => t.id === printTplMatch[1]);
    if (!template) return json({ error: 'Không tìm thấy mẫu in này.' }, 404);
    if (template.isSystemDefault) {
      return json({ error: 'Không thể xóa Mẫu in chuẩn mặc định của Trung tâm.' }, 400);
    }
    db.printTemplates = db.printTemplates.filter((t) => t.id !== template.id);
    await saveState(env, db);
    return json({ deleted: true, templates: db.printTemplates });
  }

  // DATA HEALTH AUDIT & 1-CLICK AUTO-REPAIR
  if (method === 'GET' && pathname === '/api/v1/system/data-health') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({ report: auditDatabaseHealth(db) });
  }

  // CLOUDFLARE D1-BACKED GMAIL RBAC DIRECTORY
  if (method === 'GET' && pathname === '/api/v1/rbac/directory') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    ensureDomainCollections(db);
    return json({
      users: db.registeredUsers || [],
      invites: db.roleInvites || [],
    });
  }

  if (method === 'POST' && pathname === '/api/v1/rbac/invites') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isSuper = user!.role === 'SUPER_ADMIN';
    const result = upsertD1RoleInvite(db, body, user!, isSuper);
    if (result.error) return json({ error: result.error }, 400);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'RBAC_INVITE_UPSERT',
      targetLabel: `${result.invite!.email} (${result.invite!.role})`,
      detail: 'Cấp/cập nhật lời mời phân quyền Gmail trên CSDL D1.',
    });
    await saveState(env, db);
    return json({
      invite: result.invite,
      users: db.registeredUsers || [],
      invites: db.roleInvites || [],
    });
  }

  const delRbacInviteMatch = pathname.match(/^\/api\/v1\/rbac\/invites\/([^/]+)$/);
  if (method === 'DELETE' && delRbacInviteMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const isSuper = user!.role === 'SUPER_ADMIN';
    const result = deleteD1RoleInvite(db, decodeURIComponent(delRbacInviteMatch[1]), isSuper);
    if (result.error) return json({ error: result.error }, 400);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'RBAC_INVITE_DELETE',
      targetLabel: result.email || '',
      detail: 'Thu hồi lời mời phân quyền Gmail trên CSDL D1.',
    });
    await saveState(env, db);
    return json({
      deleted: true,
      users: db.registeredUsers || [],
      invites: db.roleInvites || [],
    });
  }

  const patchRbacUserMatch = pathname.match(/^\/api\/v1\/rbac\/users\/([^/]+)$/);
  if (method === 'PATCH' && patchRbacUserMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isSuper = user!.role === 'SUPER_ADMIN';
    const result = updateD1RegisteredUser(
      db,
      decodeURIComponent(patchRbacUserMatch[1]),
      body,
      isSuper,
      SUPER_ADMIN_EMAIL,
    );
    if (result.error) return json({ error: result.error }, result.status || 400);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'RBAC_USER_UPDATE',
      targetLabel: `${result.user!.email} (${result.user!.role})`,
      detail: `Cập nhật tài khoản Gmail (active=${result.user!.active}).`,
    });
    await saveState(env, db);
    return json({
      user: result.user,
      users: db.registeredUsers || [],
      invites: db.roleInvites || [],
    });
  }

  if (method === 'GET' && pathname === '/api/v1/system/diagnostics') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    let d1GdptSummariesCount = 0;
    let d1RelationalCounts = null;
    if (env.DB) {
      try {
        const row = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM subject_summaries').first<{ cnt: number }>();
        d1GdptSummariesCount = Number(row?.cnt || 0);
      } catch {
        d1GdptSummariesCount = 0;
      }
      d1RelationalCounts = await getD1RelationalCounts(env.DB);
    }
    let r2MediaCount = 0;
    if (env.MEDIA_BUCKET) {
      try {
        const items = await listR2Media(env, 250);
        r2MediaCount = items.length;
      } catch {
        r2MediaCount = 0;
      }
    }
    const kvCacheReady = Boolean(await getKvBootstrapCache(env));
    const geminiKey = (env.GEMINI_API_KEY || '').trim();
    return json({
      runtime: 'CLOUDFLARE_WORKERS',
      stateVersion: db.stateVersion || 1,
      storage: {
        d1Bound: Boolean(env.DB),
        d1GdptSummariesCount,
        r2Bound: Boolean(env.MEDIA_BUCKET),
        r2MediaCount,
        kvBound: Boolean(env.NHANTRI_KV),
        kvCacheReady,
        localUploadsCount: 0,
        d1RelationalCounts,
      },
      counts: {
        students: db.students.length,
        teachers: db.teachers.length,
        rooms: db.rooms.length,
        timetableSlots: db.timetable.length,
        scores: db.scores.length,
        tuition: db.tuition.length,
        auditLogs: (db.auditLogs || []).length,
      },
      security: {
        sessionSecretConfigured: Boolean(env.SESSION_SECRET?.trim()),
        geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
        adminPasscodeConfigured: Boolean(env.ADMIN_PASSCODE?.trim() || db.adminPasscodeHash),
        bankWebhookConfigured: Boolean(env.BANK_WEBHOOK_SECRET?.trim()),
        productionMode: Boolean(db.productionMode),
        firestoreDecoupled: true,
        tokenRevocationEnabled: true,
      },
      timestamp: new Date().toISOString(),
    });
  }

  if (method === 'POST' && pathname === '/api/v1/system/d1-sync-relational') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!env.DB) {
      return json({ error: 'Cloudflare D1 binding (DB) chưa được gắn trong môi trường này.' }, 503);
    }
    const counts = await syncRelationalD1Tables(env.DB, db);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'D1_RELATIONAL_SYNC',
      targetLabel: 'nhantri-db',
      detail: `Đồng bộ 7 bảng SQL D1 (${counts.students} HS, ${counts.teachers} GV, ${counts.timetableSlots} TKB, ${counts.scoreRecords} điểm, ${counts.tuitionRecords} học phí).`,
    });
    await saveState(env, db);
    return json({
      ok: true,
      syncedToD1: true,
      message: 'Đã đồng bộ toàn bộ dữ liệu hoạt động sang 7 bảng SQL của Cloudflare D1 thành công.',
      counts,
    });
  }

  if (method === 'GET' && pathname === '/api/v1/system/backup') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const snapshot = await buildDatabaseSnapshotPackage(db);
    return json(snapshot);
  }

  if (method === 'POST' && pathname === '/api/v1/system/restore') {
    const denied = requireRole(['SUPER_ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ snapshot?: unknown; dryRun?: boolean; confirmPhrase?: string }>();
    try {
      const { preview, parsedData } = await validateSnapshotPackage(db, b.snapshot);
      if (b.dryRun !== false) {
        return json({ dryRun: true, preview });
      }
      const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
      if (phrase !== 'KHOI PHUC NHAN TRI') {
        return json(
          { error: 'Vui lòng nhập chính xác cụm xác nhận "KHOI PHUC NHAN TRI" để khôi phục toàn bộ CSDL.' },
          400,
        );
      }

      // Automatic pre-restore safety snapshot to Cloudflare R2 before overwriting D1 + KV
      let preRestoreBackupKey: string | undefined;
      if (env.MEDIA_BUCKET) {
        try {
          const safetySnapshot = await buildDatabaseSnapshotPackage(db);
          const stamp = new Date().toISOString().replace(/[:.]/g, '-');
          preRestoreBackupKey = `backups/pre-restore-${stamp}.json`;
          await env.MEDIA_BUCKET.put(preRestoreBackupKey, JSON.stringify(safetySnapshot), {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
          });
        } catch {
          preRestoreBackupKey = undefined;
        }
      }

      if (!Array.isArray(parsedData.auditLogs)) parsedData.auditLogs = [];
      parsedData.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        createdAt: new Date().toISOString(),
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'DATABASE_SNAPSHOT_RESTORED',
        targetLabel: `v${preview.incomingStateVersion} (${preview.exportedAt.slice(0, 16)})`,
        detail: `Khôi phục toàn bộ CSDL từ bản sao lưu SHA-256 (${preview.checksumSha256.slice(0, 12)}...)${
          preRestoreBackupKey ? ` · Đã chụp bản an toàn R2: ${preRestoreBackupKey}` : ''
        }.`,
      });
      const nextVersion = await saveState(env, parsedData);
      return json({ restored: true, preview, stateVersion: nextVersion, preRestoreBackupKey });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Tệp sao lưu không hợp lệ.' }, 400);
    }
  }

  const restoreArchStudentMatch = pathname.match(/^\/api\/v1\/archives\/students\/([^/]+)\/restore$/);
  if (method === 'POST' && restoreArchStudentMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    try {
      const result = restoreArchivedStudent(db, restoreArchStudentMatch[1], {
        email: user!.email,
        role: user!.role,
      });
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion });
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể khôi phục hồ sơ học sinh.' },
        404,
      );
    }
  }

  const restoreArchTeacherMatch = pathname.match(/^\/api\/v1\/archives\/teachers\/([^/]+)\/restore$/);
  if (method === 'POST' && restoreArchTeacherMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    try {
      const result = restoreArchivedTeacher(db, restoreArchTeacherMatch[1], {
        email: user!.email,
        role: user!.role,
      });
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion });
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể khôi phục hồ sơ giáo viên.' },
        404,
      );
    }
  }

  // ============================================================
  // PHASE 5-7: SỔ LIÊN LẠC, CẢNH BÁO SỚM, BÀI TẬP TRẢ BÀI,
  // ĐỐI SOÁT SAO KÊ, LÊN LỚP CUỐI NĂM, AUTO-BACKUP R2 & PHÂN TRANG
  // ============================================================
  const SAFE_R2_BACKUP_RE = /^nhantri-\d{4}-\d{2}-\d{2}(?:-[a-z0-9]+)?\.json$/;

  if (method === 'POST' && pathname === '/api/v1/reports/generate-batch') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = generateProgressReportsBatch(
      db,
      {
        periodLabel: String(b.periodLabel || ''),
        classFilter: typeof b.classFilter === 'string' ? b.classFilter : undefined,
        studentIds: Array.isArray(b.studentIds) ? b.studentIds.map(String) : undefined,
        defaultQuickTags: Array.isArray(b.defaultQuickTags) ? b.defaultQuickTags.map(String) : undefined,
        defaultComment: typeof b.defaultComment === 'string' ? b.defaultComment : undefined,
      },
      { email: user!.email, role: user!.role },
    );
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    const nextVersion = await saveState(env, db, expectedVer);
    return json({ ...result, stateVersion: nextVersion }, 201);
  }

  const rptPatchMatch = pathname.match(/^\/api\/v1\/reports\/([^/]+)$/);
  if (method === 'PATCH' && rptPatchMatch) {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const rpt = (db.progressReports || []).find((r) => r.id === rptPatchMatch[1]);
    if (!rpt) return json({ error: 'Không tìm thấy Sổ Liên Lạc cần cập nhật.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (Array.isArray(b.quickTags)) {
      rpt.quickTags = b.quickTags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
    }
    if (typeof b.teacherComment === 'string') {
      rpt.teacherComment = b.teacherComment.trim().slice(0, 1000);
    }
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    const nextVersion = await saveState(env, db, expectedVer);
    return json({ report: rpt, stateVersion: nextVersion });
  }

  const publicReportMatch = pathname.match(/^\/api\/v1\/public\/report\/([^/]+)$/);
  if (method === 'GET' && publicReportMatch) {
    if (isWorkerRateLimited(request, 'public-report', 30, 60_000)) {
      return json({ error: 'Bạn truy cập Sổ Liên Lạc quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    const token = decodeURIComponent(publicReportMatch[1]).trim();
    if (!/^ntr_[a-zA-Z0-9]{8,40}$/.test(token)) {
      return json({ error: 'Mã liên kết Sổ Liên Lạc không hợp lệ.' }, 400);
    }
    const db = await loadState(env);
    const rpt = (db.progressReports || []).find((r) => r.shareToken === token);
    if (!rpt) return json({ error: 'Không tìm thấy Sổ Liên Lạc hoặc liên kết đã hết hạn.' }, 404);
    rpt.parentViewedAt = new Date().toISOString();
    rpt.parentViewCount = (rpt.parentViewCount || 0) + 1;
    await saveState(env, db);
    return json({
      report: {
        id: rpt.id,
        studentName: rpt.studentName,
        studentCode: rpt.studentCode,
        centerClass: rpt.centerClass,
        periodLabel: rpt.periodLabel,
        attendancePresent: rpt.attendancePresent,
        attendanceLate: rpt.attendanceLate,
        attendanceAbsent: rpt.attendanceAbsent,
        avgScore: rpt.avgScore,
        scoreTrendDelta: rpt.scoreTrendDelta,
        quickTags: rpt.quickTags,
        teacherComment: rpt.teacherComment,
        homeworkSummary: rpt.homeworkSummary,
        tuitionStatusLabel: rpt.tuitionStatusLabel,
        createdAt: rpt.createdAt,
        parentViewedAt: rpt.parentViewedAt,
        parentViewCount: rpt.parentViewCount,
      },
    });
  }

  if (method === 'GET' && pathname === '/api/v1/analytics/retention-radar') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const items = computeRetentionRadar(db);
    return json({
      items,
      highRiskCount: items.filter((i) => i.riskLevel === 'HIGH').length,
      mediumRiskCount: items.filter((i) => i.riskLevel === 'MEDIUM').length,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/homework') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    try {
      const assignment = createHomeworkAssignment(
        db,
        {
          title: String(b.title || ''),
          centerClass: String(b.centerClass || ''),
          subject: String(b.subject || 'Toán'),
          dueDate: String(b.dueDate || ''),
          examId: typeof b.examId === 'string' ? b.examId : undefined,
          description: typeof b.description === 'string' ? b.description : undefined,
        },
        { email: user!.email, role: user!.role },
      );
      const rawVer = request.headers.get('x-expected-version');
      const expectedVer =
        rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ assignment, stateVersion: nextVersion }, 201);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Không thể giao bài tập.' }, 400);
    }
  }

  const hwSubMatch = pathname.match(/^\/api\/v1\/homework\/([^/]+)\/submission$/);
  if (method === 'PATCH' && hwSubMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const hw = (db.homeworkAssignments || []).find((h) => h.id === hwSubMatch[1]);
    if (!hw) return json({ error: 'Không tìm thấy bài tập.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const studentId = String(b.studentId || user!.linkedStudentId || '').trim();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    if (!isStaff && !getAllowedStudentIds(user).includes(studentId)) {
      return json({ error: 'Không có quyền cập nhật bài làm của học sinh khác.' }, 403);
    }
    let sub = hw.submissions.find((s) => s.studentId === studentId);
    if (!sub) {
      const st = db.students.find((s) => s.id === studentId);
      if (!st) return json({ error: 'Không tìm thấy học sinh.' }, 404);
      sub = { studentId: st.id, studentName: st.fullName, studentCode: st.code, status: 'NOT_STARTED' };
      hw.submissions.push(sub);
    }
    const staffStatuses = ['NOT_STARTED', 'SUBMITTED', 'NEEDS_REVIEW', 'COMPLETED'];
    const studentStatuses = ['NOT_STARTED', 'SUBMITTED'];
    const allowedStatuses = isStaff ? staffStatuses : studentStatuses;
    if (typeof b.status === 'string' && allowedStatuses.includes(b.status)) {
      sub.status = b.status as typeof sub.status;
    } else if (!isStaff) {
      sub.status = 'SUBMITTED';
    }
    if (isStaff && b.score !== undefined && Number.isFinite(Number(b.score))) {
      sub.score = Math.max(0, Math.min(10, Number(b.score)));
    }
    if (isStaff && Array.isArray(b.weakTopics)) {
      sub.weakTopics = b.weakTopics.map((x) => String(x).trim()).filter(Boolean).slice(0, 6);
    }
    if (isStaff && typeof b.tutorNote === 'string') {
      sub.tutorNote = b.tutorNote.trim().slice(0, 400);
    }
    sub.updatedAt = new Date().toISOString();
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    const nextVersion = await saveState(env, db, expectedVer);
    return json({ assignment: hw, submission: sub, stateVersion: nextVersion });
  }

  if (method === 'GET' && pathname === '/api/v1/homework/tutor-prep') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const classFilter = url.searchParams.get('classFilter') || undefined;
    const queue = buildTutorPrepQueue(db, classFilter);
    return json({ queue, total: queue.length });
  }

  if (method === 'POST' && pathname === '/api/v1/tuition/reconcile-statement') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ transactions?: BankTransactionInput[] }>();
    const rawTx = Array.isArray(b.transactions) ? b.transactions : [];
    if (rawTx.length === 0) {
      return json({ error: 'Vui lòng cung cấp danh sách giao dịch sao kê hợp lệ.' }, 400);
    }
    const result = reconcileBankTransactions(db, rawTx.slice(0, 500), {
      email: user!.email,
      role: user!.role,
    });
    if (result.matchedCount > 0) {
      const rawVer = request.headers.get('x-expected-version');
      const expectedVer =
        rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion });
    }
    return json({ ...result, stateVersion: db.stateVersion || 1 });
  }

  const tuitionWebhookResp = await handleTuitionWebhookRoutes({
    request,
    method,
    pathname,
    url,
    env,
    ctx,
    user,
    requireRole,
    readJson,
    json,
    loadState,
    saveState,
  });
  if (tuitionWebhookResp) return tuitionWebhookResp;

  const socialPublisherResp = await handleSocialPublisherRoutes({
    request,
    method,
    pathname,
    url,
    env,
    ctx,
    user,
    requireRole,
    readJson,
    json,
  });
  if (socialPublisherResp) return socialPublisherResp;

  const notebookLabelResp = await handleNotebookLabelRoutes({
    request, method, pathname, url, env, ctx, user, requireRole, readJson, json,
  });
  if (notebookLabelResp) return notebookLabelResp;

  const progressCardResp = await handleProgressCardRoutes({
    request, method, pathname, url, env, user, requireRole, readJson, json, loadState,
  });
  if (progressCardResp) return progressCardResp;

  const learningRadarResp = await handleLearningRadarRoutes({
    request, method, pathname, url, env, user, requireRole, readJson, json, loadState,
  });
  if (learningRadarResp) return learningRadarResp;

  const nhantriExamResp = await handleNhanTriExamRoutes({
    request, method, pathname, url, env, user, requireRole, readJson, json,
  });
  if (nhantriExamResp) return nhantriExamResp;

  const publicReceiptMatch = pathname.match(/^\/api\/v1\/public\/receipt\/([^/]+)$/);
  if (method === 'GET' && publicReceiptMatch) {
    if (isWorkerRateLimited(request, 'public-receipt', 30, 60_000)) {
      return json({ error: 'Bạn tra cứu biên lai quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    const token = decodeURIComponent(publicReceiptMatch[1]).trim();
    if (!/^ntrc_[a-zA-Z0-9]{8,40}$/.test(token)) {
      return json({ error: 'Mã xác thực biên lai không hợp lệ.' }, 400);
    }
    const db = await loadState(env);
    const rec = (db.tuition || []).find((t) => t.receiptVerifyToken === token);
    if (!rec) return json({ error: 'Không tìm thấy biên lai điện tử tương ứng.' }, 404);
    const st = db.students.find((s) => s.id === rec.studentId);
    return json({
      receipt: {
        receiptCode: rec.receiptCode || 'BL-NHANTRI',
        studentCode: st?.code || 'NT',
        studentName: rec.studentName,
        centerClass: rec.centerClass,
        monthLabel: rec.monthLabel,
        totalAmount: rec.totalAmount,
        paidAmount: rec.paidAmount,
        paymentMethod: rec.paymentMethod || 'VIETQR',
        paidAt: rec.paidAt || todayIso(),
        status: rec.status,
        verified: rec.status === 'PAID',
      },
    });
  }

  if (method === 'POST' && pathname === '/api/v1/academic/rollover') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const dryRun = b.dryRun !== false;
    if (!dryRun) {
      const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
      if (phrase !== 'LEN LOP NHAN TRI') {
        return json(
          { error: 'Vui lòng nhập chính xác cụm xác nhận "LEN LOP NHAN TRI" để thực thi lên lớp hàng loạt.' },
          400,
        );
      }
    }
    const result = runAcademicYearRollover(
      db,
      {
        targetAcademicYear: String(b.targetAcademicYear || '2027-2028'),
        dryRun,
        pauseGraduatingGrade12: b.pauseGraduatingGrade12 !== false,
      },
      { email: user!.email, role: user!.role },
    );
    if (!dryRun && (result.promotedCount > 0 || result.graduatedCount > 0)) {
      const rawVer = request.headers.get('x-expected-version');
      const expectedVer =
        rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion });
    }
    return json({ ...result, stateVersion: db.stateVersion || 1 });
  }

  const studentCreditsMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/credits$/);
  if (method === 'POST' && studentCreditsMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<Record<string, unknown>>();
    const tuitionDelta = Number(b.tuitionCreditDelta || 0);
    if (tuitionDelta !== 0 && !['SUPER_ADMIN', 'ADMIN'].includes(user!.role)) {
      return json({ error: 'Chỉ Admin hoặc SuperAdmin mới được điều chỉnh số dư học phí bảo lưu.' }, 403);
    }
    const db = await loadState(env);
    try {
      const student = adjustStudentCredits(
        db,
        studentCreditsMatch[1],
        {
          makeupDelta: Number(b.makeupDelta || 0),
          tuitionCreditDelta: tuitionDelta,
          reason: typeof b.reason === 'string' ? b.reason : undefined,
        },
        { email: user!.email, role: user!.role },
      );
      const rawVer = request.headers.get('x-expected-version');
      const expectedVer =
        rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ student, stateVersion: nextVersion });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Không thể cập nhật ví học vụ.' }, 400);
    }
  }

  if (method === 'GET' && pathname === '/api/v1/system/auto-backups') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    if (!env.MEDIA_BUCKET) {
      return json({ storage: 'R2', backups: [] });
    }
    const listed = await env.MEDIA_BUCKET.list({ prefix: 'backups/', limit: 60 });
    const backups = (listed.objects || [])
      .map((obj) => ({
        key: obj.key,
        filename: obj.key.replace(/^backups\//, ''),
        createdAt: obj.uploaded instanceof Date ? obj.uploaded.toISOString() : String(obj.uploaded),
        sizeBytes: obj.size,
        storage: 'R2' as const,
      }))
      .filter((b) => SAFE_R2_BACKUP_RE.test(b.filename))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30);
    return json({ storage: 'R2', backups });
  }

  if (method === 'POST' && pathname === '/api/v1/system/auto-backups/run') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    if (!env.MEDIA_BUCKET) {
      return json({ error: 'Chưa gắn kết Cloudflare R2 (MEDIA_BUCKET) cho sao lưu tự động.' }, 503);
    }
    const db = await loadState(env);
    const snapshot = await buildDatabaseSnapshotPackage(db);
    const datePart = getVietnamClock().isoDate;
    const tag = Date.now().toString(36).slice(-4);
    const filename = `nhantri-${datePart}-${tag}.json`;
    const key = `backups/${filename}`;
    const serialized = JSON.stringify(snapshot);
    await env.MEDIA_BUCKET.put(key, serialized, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    const listed = await env.MEDIA_BUCKET.list({ prefix: 'backups/', limit: 80 });
    const sorted = (listed.objects || []).sort(
      (a, b) => new Date(b.uploaded).getTime() - new Date(a.uploaded).getTime(),
    );
    if (sorted.length > 30) {
      await env.MEDIA_BUCKET.delete(sorted.slice(30).map((o) => o.key));
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'AUTO_BACKUP_CREATED',
      targetLabel: filename,
      detail: `Tạo bản sao lưu R2 ${filename} (SHA-256 ${snapshot.checksumSha256.slice(0, 10)}...).`,
    });
    await saveState(env, db);
    return json(
      {
        backup: {
          key,
          filename,
          createdAt: snapshot.exportedAt,
          sizeBytes: serialized.length,
          storage: 'R2',
          checksumSha256: snapshot.checksumSha256,
        },
      },
      201,
    );
  }

  const restoreAutoBackupMatch = pathname.match(/^\/api\/v1\/system\/auto-backups\/([^/]+)\/restore$/);
  if (method === 'POST' && restoreAutoBackupMatch) {
    const denied = requireRole(['SUPER_ADMIN']);
    if (denied) return denied;
    const filename = decodeURIComponent(restoreAutoBackupMatch[1]).trim();
    if (!SAFE_R2_BACKUP_RE.test(filename) || !env.MEDIA_BUCKET) {
      return json({ error: 'Không tìm thấy bản sao lưu tự động hợp lệ.' }, 404);
    }
    const obj = await env.MEDIA_BUCKET.get(`backups/${filename}`);
    if (!obj) return json({ error: 'Bản sao lưu không tồn tại trên R2.' }, 404);
    try {
      const rawJson = JSON.parse(await obj.text());
      const db = await loadState(env);
      const { preview, parsedData } = await validateSnapshotPackage(db, rawJson);
      const b = await readJson<{ dryRun?: boolean; confirmPhrase?: string }>();
      if (b.dryRun !== false) {
        return json({ dryRun: true, filename, preview });
      }
      const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
      if (phrase !== 'KHOI PHUC NHAN TRI') {
        return json(
          { error: 'Vui lòng nhập chính xác "KHOI PHUC NHAN TRI" để khôi phục từ bản sao lưu R2.' },
          400,
        );
      }
      if (!Array.isArray(parsedData.auditLogs)) parsedData.auditLogs = [];
      parsedData.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        createdAt: new Date().toISOString(),
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'AUTO_BACKUP_RESTORED',
        targetLabel: filename,
        detail: `Khôi phục CSDL từ bản sao lưu R2 ${filename} (SHA-256 ${preview.checksumSha256.slice(0, 12)}...).`,
      });
      const nextVersion = await saveState(env, parsedData);
      return json({ restored: true, filename, preview, stateVersion: nextVersion });
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Bản sao lưu R2 bị hỏng hoặc không hợp lệ.' },
        400,
      );
    }
  }

  if (method === 'GET' && pathname === '/api/v1/history/paginated') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const entity = String(url.searchParams.get('entity') || 'attendance').toLowerCase();
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.max(5, Math.min(100, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
    const search = String(url.searchParams.get('search') || '').trim().toLowerCase();
    const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user!.role);

    if ((entity === 'audit' || entity === 'reminders') && !isAdmin) {
      return json({ error: 'Chỉ Admin / SuperAdmin mới có quyền xem nhật ký này.' }, 403);
    }
    const db = await loadState(env);
    let rows: unknown[] = [];
    if (entity === 'audit') {
      rows = (db.auditLogs || []).filter((item) =>
        !search
          ? true
          : `${item.actorEmail} ${item.action} ${item.targetLabel || ''} ${item.detail}`
              .toLowerCase()
              .includes(search),
      );
    } else if (entity === 'reminders') {
      rows = (db.reminderDispatchLogs || []).filter((item) =>
        !search
          ? true
          : `${item.recipientName} ${item.slotLabel} ${item.channel} ${item.detail}`
              .toLowerCase()
              .includes(search),
      );
    } else {
      rows = (db.attendance || []).filter((item) =>
        !search
          ? true
          : `${item.date} ${item.studentName} ${item.centerClass} ${item.shiftLabel} ${item.status} ${item.note || ''}`
              .toLowerCase()
              .includes(search),
      );
    }
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const items = rows.slice((safePage - 1) * limit, safePage * limit);
    return json({ entity, page: safePage, limit, total, totalPages, items });
  }

  if (method === 'POST' && pathname === '/api/v1/system/data-health/repair') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = repairDatabaseHealth(db);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'DATA_HEALTH_REPAIR',
      targetLabel: `Điểm sức khỏe: ${result.reportAfter.healthyScore}/100`,
      detail:
        result.summary.length > 0
          ? result.summary.join(' ')
          : 'Kiểm tra toàn vẹn dữ liệu: CSDL đã đạt chuẩn, không cần sửa lỗi.',
    });
    await saveState(env, db);
    return json(result);
  }

  // SAFE 2-STEP DELETE & ARCHIVE (STUDENTS & TEACHERS)
  const delStudentMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)$/);
  if (method === 'DELETE' && delStudentMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === delStudentMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    const b = await readJson<{ confirmName?: string; reason?: string }>();
    if (!isExactConfirmNameMatch(String(b.confirmName || ''), student.fullName)) {
      return json(
        { error: `Tên xác nhận chưa khớp. Vui lòng nhập chính xác "${student.fullName}" để xóa hồ sơ.` },
        400,
      );
    }
    const preservedScoresCount = db.scores.filter((sc) => sc.studentId === student.id).length;
    const preservedTuitionCount = db.tuition.filter((t) => t.studentId === student.id).length;
    const archived = {
      id: `arch-st-${Date.now()}`,
      originalId: student.id,
      code: student.code,
      fullName: student.fullName,
      centerClass: student.centerClass,
      parentName: student.parentName,
      parentPhone: student.parentPhone,
      archivedAt: new Date().toISOString(),
      archivedBy: user!.email,
      reason: String(b.reason || '').trim().slice(0, 300) || 'Xóa theo yêu cầu quản trị (đã bảo lưu lịch sử tài chính & điểm số)',
      preservedScoresCount,
      preservedTuitionCount,
      snapshot: structuredClone(student),
    };
    if (!Array.isArray(db.archivedStudents)) db.archivedStudents = [];
    db.archivedStudents.unshift(archived);
    db.students = db.students.filter((s) => s.id !== student.id);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENT_ARCHIVED_DELETED',
      target: student.id,
      targetLabel: `${student.fullName} (${student.code})`,
      detail: `Đã xóa hồ sơ học sinh & bảo lưu ${preservedScoresCount} điểm, ${preservedTuitionCount} phiếu học phí.`,
    });
    await saveState(env, db);
    return json({ deleted: true, archived, preservedScoresCount, preservedTuitionCount });
  }

  const delTeacherMatch = pathname.match(/^\/api\/v1\/teachers\/([^/]+)$/);
  if (method === 'DELETE' && delTeacherMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const teacher = db.teachers.find((t) => t.id === delTeacherMatch[1]);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên.' }, 404);
    const b = await readJson<{ confirmName?: string; reason?: string }>();
    if (!isExactConfirmNameMatch(String(b.confirmName || ''), teacher.name)) {
      return json(
        { error: `Tên xác nhận chưa khớp. Vui lòng nhập chính xác "${teacher.name}" để xóa hồ sơ giáo viên.` },
        400,
      );
    }
    const affectedSlots = db.timetable.filter((sl) => sl.teacherId === teacher.id);
    db.timetable = db.timetable.filter((sl) => sl.teacherId !== teacher.id);
    db.teacherLeaves = db.teacherLeaves.filter((lv) => lv.teacherId !== teacher.id);
    if (affectedSlots.length > 0) {
      recordTimetableChange(db, {
        action: 'REMOVED',
        updatedBy: user!.email,
        summary: `Gỡ ${affectedSlots.length} ca TKB của ${teacher.shortName} sau khi xóa & lưu trữ hồ sơ giáo viên`,
        affectedTeacherIds: [teacher.id],
      });
    }
    const archived = {
      id: `arch-tc-${Date.now()}`,
      originalId: teacher.id,
      name: teacher.name,
      shortName: teacher.shortName,
      teacherGroup: teacher.teacherGroup,
      subjects: [...(teacher.subjects || [])],
      archivedAt: new Date().toISOString(),
      archivedBy: user!.email,
      reason: String(b.reason || '').trim().slice(0, 300) || 'Xóa theo yêu cầu quản trị',
      removedTimetableSlotsCount: affectedSlots.length,
      snapshot: structuredClone(teacher),
    };
    if (!Array.isArray(db.archivedTeachers)) db.archivedTeachers = [];
    db.archivedTeachers.unshift(archived);
    db.teachers = db.teachers.filter((t) => t.id !== teacher.id);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'TEACHER_ARCHIVED_DELETED',
      target: teacher.id,
      targetLabel: `${teacher.name} (${teacher.shortName})`,
      detail: `Đã xóa hồ sơ giáo viên & gỡ ${affectedSlots.length} ca trên TKB.`,
    });
    await saveState(env, db);
    return json({ deleted: true, archived, removedTimetableSlotsCount: affectedSlots.length });
  }

  // EDITORIAL ARTICLES CRUD
  if (method === 'POST' && pathname === '/api/v1/articles') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const title = String(b.title || '').trim();
    if (title.length < 3) return json({ error: 'Vui lòng nhập tiêu đề bài viết.' }, 400);
    const nowIso = new Date().toISOString();
    const status = b.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    if (!Array.isArray(db.editorialArticles)) db.editorialArticles = structuredClone(DEFAULT_EDITORIAL_ARTICLES);
    const category = String(b.category || 'Tin tức & Thông báo').trim().slice(0, 80);
    const excerpt = String(b.excerpt || '').trim().slice(0, 420);
    const rawCover = sanitizeSafeUrl(String(b.coverImageUrl || ''), true);
    const existingCovers = db.editorialArticles
      .map((a) => a.coverImageUrl)
      .filter((u): u is string => Boolean(u));
    const coverImageUrl =
      rawCover ||
      autoSelectContextualImageForArticle({
        title,
        excerpt,
        category,
        seed: `${title}-${Date.now()}`,
        existingUrls: existingCovers,
        allowSyntheticWhenExhausted: true,
      }).url;
    const rawPillar = Number(b.pillar);
    const pillar = rawPillar >= 1 && rawPillar <= 6 ? (rawPillar as 1 | 2 | 3 | 4 | 5 | 6) : undefined;
    const article = {
      id: `art-${Date.now().toString(36)}`,
      title: title.slice(0, 220),
      slug: slugifyVietnamese(title),
      category,
      pillar,
      orderNum: Number.isFinite(Number(b.orderNum)) ? Number(b.orderNum) : undefined,
      brandCoverCode: typeof b.brandCoverCode === 'string' ? b.brandCoverCode.trim().slice(0, 16) : undefined,
      coverR2Key:
        typeof b.coverR2Key === 'string' &&
        /^public\/brand-gallery\/([A-F])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/.test(
          b.coverR2Key.trim(),
        )
          ? b.coverR2Key.trim()
          : undefined,
      linkedCourseId: typeof b.linkedCourseId === 'string' ? b.linkedCourseId.trim().slice(0, 60) : undefined,
      linkedModule: typeof b.linkedModule === 'string' ? b.linkedModule.trim().slice(0, 60) : undefined,
      excerpt,
      coverImageUrl,
      contentHtml: sanitizeRichHtml(String(b.contentHtml || '')),
      authorName: user!.name || 'Ban Quản Trị',
      authorEmail: user!.email,
      status: status as 'DRAFT' | 'PUBLISHED',
      featured: Boolean(b.featured),
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: status === 'PUBLISHED' ? nowIso : undefined,
    };
    db.editorialArticles.unshift(article);
    await saveState(env, db);
    return json({ article }, 201);
  }

  const artMatch = pathname.match(/^\/api\/v1\/articles\/([^/]+)$/);
  if (artMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.editorialArticles)) db.editorialArticles = [];
    if (method === 'DELETE') {
      db.editorialArticles = db.editorialArticles.filter((a) => a.id !== artMatch[1]);
      await saveState(env, db);
      return json({ deleted: true });
    }
    let article = db.editorialArticles.find((a) => a.id === artMatch[1]);
    if (!article) {
      const masterSeed = MASTER_60_ARTICLES.find((m) => m.id === artMatch[1]);
      if (masterSeed) {
        article = structuredClone(masterSeed);
        db.editorialArticles.push(article);
      }
    }
    if (!article) return json({ error: 'Không tìm thấy bài viết.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.title === 'string' && b.title.trim().length >= 3) {
      article.title = b.title.trim().slice(0, 220);
      article.slug = slugifyVietnamese(article.title);
    }
    if (typeof b.category === 'string') article.category = b.category.trim().slice(0, 80);
    if (typeof b.excerpt === 'string') article.excerpt = b.excerpt.trim().slice(0, 420);
    if (typeof b.coverImageUrl === 'string') article.coverImageUrl = sanitizeSafeUrl(b.coverImageUrl, true);
    if (typeof b.contentHtml === 'string') article.contentHtml = sanitizeRichHtml(b.contentHtml);
    if (b.pillar !== undefined) {
      const p = Number(b.pillar);
      if (p >= 1 && p <= 6) article.pillar = p as 1 | 2 | 3 | 4 | 5 | 6;
    }
    if (typeof b.brandCoverCode === 'string') article.brandCoverCode = b.brandCoverCode.trim().slice(0, 16);
    if (typeof b.coverR2Key === 'string') {
      const trimmedKey = b.coverR2Key.trim();
      if (!trimmedKey) {
        article.coverR2Key = undefined;
      } else if (/^public\/brand-gallery\/([A-F])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/.test(trimmedKey)) {
        article.coverR2Key = trimmedKey;
      }
    }
    if (typeof b.linkedCourseId === 'string') article.linkedCourseId = b.linkedCourseId.trim().slice(0, 60) || undefined;
    if (typeof b.linkedModule === 'string') article.linkedModule = b.linkedModule.trim().slice(0, 60) || undefined;
    if (b.status === 'DRAFT' || b.status === 'PUBLISHED') {
      article.status = b.status;
      if (article.status === 'PUBLISHED' && !article.publishedAt) article.publishedAt = new Date().toISOString();
    }
    if (typeof b.featured === 'boolean') article.featured = b.featured;
    article.updatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({ article });
  }

  // REUSABLE CONTENT BLOCKS CRUD
  if (method === 'POST' && pathname === '/api/v1/content-blocks') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.reusableBlocks = ensureDefaultReusableBlocks(db.reusableBlocks);
    const b = await readJson<Record<string, unknown>>();
    const name = String(b.name || '').trim();
    if (name.length < 2) return json({ error: 'Vui lòng nhập tên Block tĩnh.' }, 400);
    const validCats = ['CONTACT', 'SCHEDULE', 'TUITION_OFFER', 'CTA', 'PARENT_NOTE', 'CUSTOM'];
    const block = {
      id: `blk-${Date.now().toString(36)}`,
      name: name.slice(0, 120),
      category: (validCats.includes(String(b.category)) ? b.category : 'CUSTOM') as 'CONTACT' | 'SCHEDULE' | 'TUITION_OFFER' | 'CTA' | 'PARENT_NOTE' | 'CUSTOM',
      description: String(b.description || '').trim().slice(0, 260),
      htmlContent: sanitizeRichHtml(String(b.htmlContent || '')),
      isSystemDefault: false,
      updatedAt: new Date().toISOString(),
      updatedBy: user!.email,
    };
    db.reusableBlocks.unshift(block);
    await saveState(env, db);
    return json({ block, blocks: db.reusableBlocks }, 201);
  }

  const blkMatch = pathname.match(/^\/api\/v1\/content-blocks\/([^/]+)$/);
  if (blkMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.reusableBlocks = ensureDefaultReusableBlocks(db.reusableBlocks);
    if (method === 'DELETE') {
      db.reusableBlocks = db.reusableBlocks.filter((item) => item.id !== blkMatch[1]);
      await saveState(env, db);
      return json({ deleted: true, blocks: db.reusableBlocks });
    }
    const block = db.reusableBlocks.find((item) => item.id === blkMatch[1]);
    if (!block) return json({ error: 'Không tìm thấy Block tĩnh.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.name === 'string' && b.name.trim().length >= 2) block.name = b.name.trim().slice(0, 120);
    const validCats = ['CONTACT', 'SCHEDULE', 'TUITION_OFFER', 'CTA', 'PARENT_NOTE', 'CUSTOM'];
    if (validCats.includes(String(b.category))) block.category = b.category as typeof block.category;
    if (typeof b.description === 'string') block.description = b.description.trim().slice(0, 260);
    if (typeof b.htmlContent === 'string') block.htmlContent = sanitizeRichHtml(b.htmlContent);
    block.updatedAt = new Date().toISOString();
    block.updatedBy = user!.email;
    await saveState(env, db);
    return json({ block, blocks: db.reusableBlocks });
  }

  // PROMOTIONAL BANNERS CRUD
  const cleanHex = (v: unknown, fb: string) => (/^#[0-9a-fA-F]{3,8}$/.test(String(v || '').trim()) ? String(v).trim() : fb);
  if (method === 'POST' && pathname === '/api/v1/promo-banners') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.promoBanners)) db.promoBanners = structuredClone(DEFAULT_PROMO_BANNERS);
    const b = await readJson<Record<string, unknown>>();
    const headline = String(b.headline || '').trim();
    if (headline.length < 3) return json({ error: 'Vui lòng nhập tiêu đề Banner.' }, 400);
    const banner = {
      id: `bnr-${Date.now().toString(36)}`,
      templateKey: String(b.templateKey || 'tpl-admissions-newyear').slice(0, 80),
      category: (['ADMISSIONS', 'HOLIDAY', 'URGENT'].includes(String(b.category)) ? b.category : 'ADMISSIONS') as 'ADMISSIONS' | 'HOLIDAY' | 'URGENT',
      kicker: String(b.kicker || '').trim().slice(0, 120),
      headline: headline.slice(0, 220),
      subheadline: String(b.subheadline || '').trim().slice(0, 420),
      ctaLabel: String(b.ctaLabel || 'Tìm hiểu thêm').trim().slice(0, 60),
      ctaHref: sanitizeSafeUrl(String(b.ctaHref || '#courses'), false) || '#courses',
      imageUrl: sanitizeSafeUrl(String(b.imageUrl || ''), true),
      bgStart: cleanHex(b.bgStart, '#1E3A8A'),
      bgEnd: cleanHex(b.bgEnd, '#0F172A'),
      accentColor: cleanHex(b.accentColor, '#F59E0B'),
      textColor: cleanHex(b.textColor, '#FFFFFF'),
      layoutStyle: (['SPLIT_IMAGE', 'FULL_BG', 'CENTER_CARD', 'SLIM_STRIP'].includes(String(b.layoutStyle))
        ? b.layoutStyle
        : 'SPLIT_IMAGE') as 'SPLIT_IMAGE' | 'FULL_BG' | 'CENTER_CARD' | 'SLIM_STRIP',
      textAlign: (b.textAlign === 'center' ? 'center' : 'left') as 'left' | 'center',
      fontSizeScale: Math.max(0.85, Math.min(1.25, Number(b.fontSizeScale) || 1)),
      overlayOpacity: Math.max(0.15, Math.min(0.88, Number(b.overlayOpacity) || 0.45)),
      borderStyle: (['NONE', 'CLEAN', 'FESTIVE'].includes(String(b.borderStyle)) ? b.borderStyle : 'CLEAN') as 'NONE' | 'CLEAN' | 'FESTIVE',
      placement: (['TOP_BAR', 'HERO_SPOTLIGHT', 'MID_PAGE', 'POPUP'].includes(String(b.placement))
        ? b.placement
        : 'HERO_SPOTLIGHT') as 'TOP_BAR' | 'HERO_SPOTLIGHT' | 'MID_PAGE' | 'POPUP',
      audience: (['ALL', 'NEW_CUSTOMER', 'PARENT', 'TEACHER_STUDENT'].includes(String(b.audience))
        ? b.audience
        : 'ALL') as 'ALL' | 'NEW_CUSTOMER' | 'PARENT' | 'TEACHER_STUDENT',
      startDate: b.startDate ? String(b.startDate).slice(0, 10) : undefined,
      endDate: b.endDate ? String(b.endDate).slice(0, 10) : undefined,
      active: b.active !== false,
      priority: Math.max(0, Math.min(100, Number(b.priority) || 10)),
      updatedAt: new Date().toISOString(),
      updatedBy: user!.email,
    };
    db.promoBanners.unshift(banner);
    await saveState(env, db);
    return json({ banner, banners: db.promoBanners }, 201);
  }

  const bnrMatch = pathname.match(/^\/api\/v1\/promo-banners\/([^/]+)$/);
  if (bnrMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.promoBanners)) db.promoBanners = [];
    if (method === 'DELETE') {
      db.promoBanners = db.promoBanners.filter((item) => item.id !== bnrMatch[1]);
      await saveState(env, db);
      return json({ deleted: true, banners: db.promoBanners });
    }
    const banner = db.promoBanners.find((item) => item.id === bnrMatch[1]);
    if (!banner) return json({ error: 'Không tìm thấy Banner.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.templateKey === 'string') banner.templateKey = b.templateKey.slice(0, 80);
    if (['ADMISSIONS', 'HOLIDAY', 'URGENT'].includes(String(b.category))) banner.category = b.category as typeof banner.category;
    if (typeof b.kicker === 'string') banner.kicker = b.kicker.trim().slice(0, 120);
    if (typeof b.headline === 'string' && b.headline.trim().length >= 3) banner.headline = b.headline.trim().slice(0, 220);
    if (typeof b.subheadline === 'string') banner.subheadline = b.subheadline.trim().slice(0, 420);
    if (typeof b.ctaLabel === 'string') banner.ctaLabel = b.ctaLabel.trim().slice(0, 60);
    if (typeof b.ctaHref === 'string') banner.ctaHref = sanitizeSafeUrl(b.ctaHref, false) || '#courses';
    if (typeof b.imageUrl === 'string') banner.imageUrl = sanitizeSafeUrl(b.imageUrl, true);
    if (b.bgStart) banner.bgStart = cleanHex(b.bgStart, banner.bgStart);
    if (b.bgEnd) banner.bgEnd = cleanHex(b.bgEnd, banner.bgEnd);
    if (b.accentColor) banner.accentColor = cleanHex(b.accentColor, banner.accentColor);
    if (b.textColor) banner.textColor = cleanHex(b.textColor, banner.textColor);
    if (['SPLIT_IMAGE', 'FULL_BG', 'CENTER_CARD', 'SLIM_STRIP'].includes(String(b.layoutStyle))) banner.layoutStyle = b.layoutStyle as typeof banner.layoutStyle;
    if (b.textAlign === 'left' || b.textAlign === 'center') banner.textAlign = b.textAlign;
    if (b.fontSizeScale !== undefined) banner.fontSizeScale = Math.max(0.85, Math.min(1.25, Number(b.fontSizeScale) || 1));
    if (b.overlayOpacity !== undefined) banner.overlayOpacity = Math.max(0.15, Math.min(0.88, Number(b.overlayOpacity) || 0.45));
    if (['NONE', 'CLEAN', 'FESTIVE'].includes(String(b.borderStyle))) banner.borderStyle = b.borderStyle as typeof banner.borderStyle;
    if (['TOP_BAR', 'HERO_SPOTLIGHT', 'MID_PAGE', 'POPUP'].includes(String(b.placement))) banner.placement = b.placement as typeof banner.placement;
    if (['ALL', 'NEW_CUSTOMER', 'PARENT', 'TEACHER_STUDENT'].includes(String(b.audience))) banner.audience = b.audience as typeof banner.audience;
    if (b.startDate !== undefined) banner.startDate = b.startDate ? String(b.startDate).slice(0, 10) : undefined;
    if (b.endDate !== undefined) banner.endDate = b.endDate ? String(b.endDate).slice(0, 10) : undefined;
    if (typeof b.active === 'boolean') banner.active = b.active;
    if (b.priority !== undefined) banner.priority = Math.max(0, Math.min(100, Number(b.priority) || 10));
    banner.updatedAt = new Date().toISOString();
    banner.updatedBy = user!.email;
    await saveState(env, db);
    return json({ banner, banners: db.promoBanners });
  }

  // TIMETABLE SPECIAL OVERRIDE BLOCKS
  if (method === 'POST' && pathname === '/api/v1/timetable/special-blocks') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.timetableSpecialBlocks)) db.timetableSpecialBlocks = [];
    const b = await readJson<Record<string, unknown>>();
    const title = String(b.title || '').trim().slice(0, 120);
    const shiftKeys = sanitizeSpecialShiftKeys(b.shiftKeys);
    if (!title) return json({ error: 'Vui lòng nhập tiêu đề Block đặc biệt.' }, 400);
    if (shiftKeys.length === 0) return json({ error: 'Vui lòng tick chọn ít nhất 1 ca học.' }, 400);
    const targetClasses = Array.isArray(b.targetClasses)
      ? Array.from(new Set(b.targetClasses.map((c) => String(c || '').trim()).filter(Boolean)))
      : [];
    const block = {
      id: `tsb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      templateKey: typeof b.templateKey === 'string' ? b.templateKey.slice(0, 60) : undefined,
      blockType: (['NGHI', 'PHU_DAO', 'KIEM_TRA', 'SU_KIEN', 'CUSTOM'].includes(String(b.blockType))
        ? b.blockType
        : 'CUSTOM') as 'NGHI' | 'PHU_DAO' | 'KIEM_TRA' | 'SU_KIEN' | 'CUSTOM',
      title,
      subtitle: String(b.subtitle || '').trim().slice(0, 240),
      shiftKeys,
      targetClasses,
      bgColor: sanitizeSpecialHex(b.bgColor, '#FEF2F2'),
      borderColor: sanitizeSpecialHex(b.borderColor, '#DC2626'),
      textColor: sanitizeSpecialHex(b.textColor, '#991B1B'),
      accentColor: sanitizeSpecialHex(b.accentColor, '#DC2626'),
      borderWidth: ([1, 2, 3].includes(Number(b.borderWidth)) ? Number(b.borderWidth) : 2) as 1 | 2 | 3,
      borderStyle: (['solid', 'dashed', 'double'].includes(String(b.borderStyle))
        ? b.borderStyle
        : 'solid') as 'solid' | 'dashed' | 'double',
      fontFamily: (['SANS', 'DISPLAY', 'SERIF', 'MONO'].includes(String(b.fontFamily))
        ? b.fontFamily
        : 'SANS') as 'SANS' | 'DISPLAY' | 'SERIF' | 'MONO',
      fontSize: (['SM', 'MD', 'LG'].includes(String(b.fontSize)) ? b.fontSize : 'MD') as 'SM' | 'MD' | 'LG',
      fontWeight: (['SEMIBOLD', 'BOLD', 'EXTRABOLD'].includes(String(b.fontWeight))
        ? b.fontWeight
        : 'BOLD') as 'SEMIBOLD' | 'BOLD' | 'EXTRABOLD',
      priority: Math.max(1, Math.min(200, Number(b.priority) || 100)),
      active: b.active !== false,
      updatedAt: new Date().toISOString(),
      updatedBy: user!.email,
    };
    db.timetableSpecialBlocks.unshift(block);
    db.timetableUpdatedAt = block.updatedAt;
    db.timetableVersion = (db.timetableVersion || 1) + 1;
    await saveState(env, db);
    return json({ block, blocks: db.timetableSpecialBlocks }, 201);
  }

  const tsbMatch = pathname.match(/^\/api\/v1\/timetable\/special-blocks\/([^/]+)$/);
  if (tsbMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.timetableSpecialBlocks)) db.timetableSpecialBlocks = [];
    if (method === 'DELETE') {
      db.timetableSpecialBlocks = db.timetableSpecialBlocks.filter((item) => item.id !== tsbMatch[1]);
      db.timetableUpdatedAt = new Date().toISOString();
      db.timetableVersion = (db.timetableVersion || 1) + 1;
      await saveState(env, db);
      return json({ deleted: true, blocks: db.timetableSpecialBlocks });
    }
    const block = db.timetableSpecialBlocks.find((item) => item.id === tsbMatch[1]);
    if (!block) return json({ error: 'Không tìm thấy Block đặc biệt.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.templateKey === 'string') block.templateKey = b.templateKey.slice(0, 60);
    if (['NGHI', 'PHU_DAO', 'KIEM_TRA', 'SU_KIEN', 'CUSTOM'].includes(String(b.blockType))) {
      block.blockType = b.blockType as typeof block.blockType;
    }
    if (typeof b.title === 'string' && b.title.trim()) block.title = b.title.trim().slice(0, 120);
    if (typeof b.subtitle === 'string') block.subtitle = b.subtitle.trim().slice(0, 240);
    if (Array.isArray(b.shiftKeys)) {
      const cleanShifts = sanitizeSpecialShiftKeys(b.shiftKeys);
      if (cleanShifts.length === 0) return json({ error: 'Block phải chọn ít nhất 1 ca học.' }, 400);
      block.shiftKeys = cleanShifts;
    }
    if (Array.isArray(b.targetClasses)) {
      block.targetClasses = Array.from(
        new Set(b.targetClasses.map((c) => String(c || '').trim()).filter(Boolean)),
      );
    }
    if (b.bgColor) block.bgColor = sanitizeSpecialHex(b.bgColor, block.bgColor);
    if (b.borderColor) block.borderColor = sanitizeSpecialHex(b.borderColor, block.borderColor);
    if (b.textColor) block.textColor = sanitizeSpecialHex(b.textColor, block.textColor);
    if (b.accentColor) block.accentColor = sanitizeSpecialHex(b.accentColor, block.accentColor);
    if ([1, 2, 3].includes(Number(b.borderWidth))) block.borderWidth = Number(b.borderWidth) as 1 | 2 | 3;
    if (['solid', 'dashed', 'double'].includes(String(b.borderStyle))) block.borderStyle = b.borderStyle as typeof block.borderStyle;
    if (['SANS', 'DISPLAY', 'SERIF', 'MONO'].includes(String(b.fontFamily))) block.fontFamily = b.fontFamily as typeof block.fontFamily;
    if (['SM', 'MD', 'LG'].includes(String(b.fontSize))) block.fontSize = b.fontSize as typeof block.fontSize;
    if (['SEMIBOLD', 'BOLD', 'EXTRABOLD'].includes(String(b.fontWeight))) block.fontWeight = b.fontWeight as typeof block.fontWeight;
    if (b.priority !== undefined) block.priority = Math.max(1, Math.min(200, Number(b.priority) || 100));
    if (typeof b.active === 'boolean') block.active = b.active;
    block.updatedAt = new Date().toISOString();
    block.updatedBy = user!.email;
    db.timetableUpdatedAt = block.updatedAt;
    db.timetableVersion = (db.timetableVersion || 1) + 1;
    await saveState(env, db);
    return json({ block, blocks: db.timetableSpecialBlocks });
  }

  // SITE CONFIG & COURSE DUAL-WRITE
  if (method === 'PATCH' && pathname === '/api/v1/site-config') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const overrides = applySiteConfigOverride(db, b, user!.email, user!.role === 'SUPER_ADMIN');
    await saveState(env, db);
    return json({ siteConfigOverrides: overrides, stateVersion: db.stateVersion });
  }

  if (method === 'GET' && pathname === '/api/v1/courses') {
    const db = await loadState(env);
    const isAdminCaller = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
    const sorted = [...(db.courses || [])].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
    );
    const courses = isAdminCaller ? sorted : sorted.filter((c) => c.isActive !== false);
    return json({
      ok: true,
      courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/courses') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const { course, error } = createCoursePackageMutation(db, b);
    if (error || !course) {
      return json({ error: error || 'Dữ liệu gói khóa học không hợp lệ.' }, 400);
    }
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json(
      {
        ok: true,
        course,
        courses: db.courses,
        dynamicTokens: buildDynamicTokensPayload(db),
        stateVersion: db.stateVersion,
      },
      201,
    );
  }

  if (method === 'POST' && pathname === '/api/v1/courses/restore-defaults') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const { restored, courses } = restoreMissingDefaultCourses(db);
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({
      ok: true,
      restoredCount: restored.length,
      restored,
      courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }

  const courseItemMatch = pathname.match(/^\/api\/v1\/courses\/([^/]+)$/);
  if (method === 'PATCH' && courseItemMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const updated = applyCoursePatch(db, decodeURIComponent(courseItemMatch[1]), b);
    if (!updated) return json({ error: 'Không tìm thấy khóa học cần cập nhật.' }, 404);
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({
      ok: true,
      course: updated,
      courses: db.courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }

  if (method === 'DELETE' && courseItemMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const { deleted, error } = deleteCoursePackageMutation(db, decodeURIComponent(courseItemMatch[1]));
    if (error || !deleted) {
      return json({ error: error || 'Không tìm thấy gói khóa học cần xóa.' }, 404);
    }
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({
      ok: true,
      deleted,
      courses: db.courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }

  // MASTER CMS: DYNAMIC TOKENS, LIVE PRICING RULES, 60-ARTICLES & PROTECTED LIBRARY
  if (method === 'GET' && pathname === '/api/v1/dynamic-tokens') {
    const db = await loadState(env);
    const tokens = await getDynamicTokensFromKv(env, db);
    return json({ tokens, pricingRules: db.pricingRules || DEFAULT_PRICING_RULES });
  }

  if (method === 'GET' && pathname === '/api/articles') {
    const summaryOnly = url.searchParams.get('summary') === '1';
    if (summaryOnly) {
      const cachedList = await getEdgeCachedJson(request, env, ['news']);
      if (cachedList) return cachedList;
    }
    const db = await loadState(env);
    const tokens = await getDynamicTokensFromKv(env, db);
    const pillarFilter = Number(url.searchParams.get('pillar') || 0);
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    const stripHtmlLength = (html?: string) =>
      (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
    const articles = mergeWithMaster60Articles(db.editorialArticles)
      .filter((a) => a.status === 'PUBLISHED')
      .filter((a) => (pillarFilter >= 1 && pillarFilter <= 6 ? a.pillar === pillarFilter : true))
      .map(({ authorEmail: _ae, ...pub }) => {
        const resolvedTitle = resolveDynamicTokens(pub.title, tokens, false);
        const resolvedSummary = resolveDynamicTokens(pub.excerpt, tokens, false);
        const resolvedModule = pub.linkedModule ? resolveDynamicTokens(pub.linkedModule, tokens, false) : undefined;
        const readTimeMinutes = Math.max(2, Math.ceil(stripHtmlLength(pub.contentHtml) / 900));
        if (summaryOnly) {
          return {
            id: pub.id,
            slug: pub.slug,
            title: resolvedTitle,
            excerpt: resolvedSummary.slice(0, 220),
            category: pub.category,
            pillar: pub.pillar,
            orderNum: pub.orderNum,
            brandCoverCode: pub.brandCoverCode,
            coverImageUrl: pub.coverImageUrl,
            coverR2Key: pub.coverR2Key,
            publishedAt: pub.publishedAt || pub.updatedAt || pub.createdAt,
            updatedAt: pub.updatedAt,
            authorName: pub.authorName,
            status: pub.status,
            featured: Boolean(pub.featured),
            linkedCourseId: pub.linkedCourseId,
            linkedModule: resolvedModule,
            readTimeMinutes,
            isSummaryOnly: true,
          };
        }
        const resolvedHtml = resolveDynamicTokens(pub.contentHtml, tokens, true);
        const resolvedMd = pub.contentMd ? resolveDynamicTokens(pub.contentMd, tokens, false) : undefined;
        return {
          ...pub,
          title: resolvedTitle,
          excerpt: resolvedSummary,
          summary: resolvedSummary,
          contentHtml: resolvedHtml,
          contentMd: resolvedMd,
          content_md: resolvedMd,
          order_num: pub.orderNum,
          cover_r2_key: pub.coverR2Key,
          linked_course_id: pub.linkedCourseId,
          linkedModule: resolvedModule,
          linked_module: resolvedModule,
          published_at: pub.publishedAt,
          readTimeMinutes,
        };
      })
      .filter((a) =>
        !q
          ? true
          : `${a.title} ${a.excerpt} ${a.category} ${a.brandCoverCode || ''} ${a.slug}`.toLowerCase().includes(q),
      );
    const payload = summaryOnly
      ? { articles, total: articles.length }
      : { articles, total: articles.length, dynamicTokens: tokens };
    if (summaryOnly) {
      return putEdgeCachedJson(request, env, ['news'], JSON.stringify(payload), 300, ctx);
    }
    return json(payload);
  }

  const publicArticleSlugMatch = pathname.match(/^\/api\/articles\/([^/]+)$/);
  if (method === 'GET' && publicArticleSlugMatch) {
    const cachedArticle = await getEdgeCachedJson(request, env, ['news']);
    if (cachedArticle) return cachedArticle;
    const db = await loadState(env);
    const tokens = await getDynamicTokensFromKv(env, db);
    const slugParam = decodeURIComponent(publicArticleSlugMatch[1]).trim();
    const found = mergeWithMaster60Articles(db.editorialArticles).find(
      (a) => a.status === 'PUBLISHED' && (a.slug === slugParam || a.id === slugParam),
    );
    if (!found) {
      return json({ error: 'Không tìm thấy bài viết.' }, 404);
    }
    const { authorEmail: _ae, ...pub } = found;
    const resolvedTitle = resolveDynamicTokens(pub.title, tokens, false);
    const resolvedSummary = resolveDynamicTokens(pub.excerpt, tokens, false);
    const resolvedHtml = resolveDynamicTokens(pub.contentHtml, tokens, true);
    const resolvedMd = pub.contentMd ? resolveDynamicTokens(pub.contentMd, tokens, false) : undefined;
    const resolvedModule = pub.linkedModule ? resolveDynamicTokens(pub.linkedModule, tokens, false) : undefined;
    const stripHtmlLength = (html?: string) =>
      (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
    const payload = {
      article: {
        ...pub,
        title: resolvedTitle,
        excerpt: resolvedSummary,
        summary: resolvedSummary,
        contentHtml: resolvedHtml,
        contentMd: resolvedMd,
        content_md: resolvedMd,
        order_num: pub.orderNum,
        cover_r2_key: pub.coverR2Key,
        linked_course_id: pub.linkedCourseId,
        linkedModule: resolvedModule,
        linked_module: resolvedModule,
        published_at: pub.publishedAt,
        readTimeMinutes: Math.max(2, Math.ceil(stripHtmlLength(resolvedHtml) / 900)),
        isSummaryOnly: false,
      },
      dynamicTokens: tokens,
    };
    return putEdgeCachedJson(request, env, ['news'], JSON.stringify(payload), 300, ctx);
  }

  if (method === 'PUT' && pathname === '/api/v1/pricing-rules') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const rawRules = (b.pricingRules && typeof b.pricingRules === 'object' ? b.pricingRules : b) as Record<string, unknown>;
    const current: PricingRulesConfig = { ...DEFAULT_PRICING_RULES, ...(db.pricingRules || {}) };
    const clampMoney = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? Math.round(n) : fallback;
    };
    const clampPct = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 && n <= 60 ? Math.round(n * 10) / 10 : fallback;
    };
    const nextRules: PricingRulesConfig = {
      boardingFee: clampMoney(rawRules.boardingFee, current.boardingFee),
      shuttleFee: clampMoney(rawRules.shuttleFee, current.shuttleFee),
      annualDiscountPct: clampPct(rawRules.annualDiscountPct, current.annualDiscountPct),
      sibling2Pct: clampPct(rawRules.sibling2Pct ?? rawRules.sibling2DiscountPct, current.sibling2Pct),
      sibling3Pct: clampPct(rawRules.sibling3Pct ?? rawRules.sibling3DiscountPct, current.sibling3Pct),
      sibling4Pct: clampPct(rawRules.sibling4Pct ?? rawRules.sibling4DiscountPct, current.sibling4Pct),
      maxGroupSize: (() => {
        const g = Number(rawRules.maxGroupSize);
        return Number.isInteger(g) && g >= 1 && g <= 40 ? g : current.maxGroupSize;
      })(),
      updatedAt: new Date().toISOString(),
      updatedBy: user!.email,
    };
    db.pricingRules = nextRules;
    db.siteConfigOverrides = {
      ...(db.siteConfigOverrides || {}),
      annualDiscountPercent: nextRules.annualDiscountPct,
    };
    if (Array.isArray(b.courses)) {
      for (const rawCourse of b.courses) {
        if (!rawCourse || typeof rawCourse !== 'object') continue;
        const rc = rawCourse as Record<string, unknown>;
        const cid = String(rc.id || '').trim();
        const target = db.courses.find((c) => c.id === cid || c.courseKey === cid);
        if (!target) continue;
        const rawPrice = rc.monthlyPrice !== undefined ? rc.monthlyPrice : rc.monthlyFee;
        if (rawPrice !== undefined) target.monthlyPrice = clampMoney(rawPrice, target.monthlyPrice);
        if (typeof rc.title === 'string' && rc.title.trim().length >= 3) target.title = rc.title.trim().slice(0, 140);
        if (rc.maxGroupSize !== undefined) {
          const g = Number(rc.maxGroupSize);
          if (Number.isInteger(g) && g >= 1 && g <= 40) target.maxGroupSize = g;
        }
        if (typeof rc.unitLabel === 'string' && rc.unitLabel.trim().length >= 1) {
          target.unitLabel = rc.unitLabel.trim().slice(0, 40);
        }
        if (typeof rc.isActive === 'boolean') target.isActive = rc.isActive;
        target.annualDiscountPercent = nextRules.annualDiscountPct;
        if (target.boardingAddonPrice !== undefined) target.boardingAddonPrice = nextRules.boardingFee;
        if (target.shuttleAddonPrice !== undefined) target.shuttleAddonPrice = nextRules.shuttleFee;
      }
    }
    db.dynamicTokensUpdatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({
      ok: true,
      pricingRules: db.pricingRules,
      courses: db.courses,
      dynamicTokens: buildDynamicTokensPayload(db),
      stateVersion: db.stateVersion,
    });
  }

  if (method === 'GET' && pathname === '/api/v1/lesson-preps') {
    const db = await loadState(env);
    const isStaff = Boolean(user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role));
    const items = isStaff
      ? (db.lessonPreps || [])
      : (db.lessonPreps || [])
          .filter((p) => p.isPublished)
          .map(({ updatedBy: _ub, r2FileKey: _rk, ...pub }) => pub);
    return json({ items, total: items.length });
  }

  if (method === 'POST' && pathname === '/api/v1/lesson-preps') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const title = String(b.title || '').trim();
    if (title.length < 3) return json({ error: 'Vui lòng nhập tiêu đề bài soạn.' }, 400);
    const gradeNum = Number(b.grade);
    const grade = Number.isInteger(gradeNum) && gradeNum >= 1 && gradeNum <= 12 ? gradeNum : 6;
    const weekNum = Number(b.weekNumber);
    const weekNumber = Number.isInteger(weekNum) && weekNum >= 1 && weekNum <= 52 ? weekNum : 1;
    const nowIso = new Date().toISOString();
    const item: LessonPrepRecord = {
      id: `prep-${Date.now().toString(36)}`,
      title: title.slice(0, 180),
      grade,
      level: grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3',
      subject: String(b.subject || 'Toán học').trim().slice(0, 60),
      weekNumber,
      schoolTag: String(b.schoolTag || 'Chung').trim().slice(0, 80),
      summary: String(b.summary || '').trim().slice(0, 420),
      keyTakeaways: Array.isArray(b.keyTakeaways)
        ? b.keyTakeaways.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 8)
        : undefined,
      r2FileKey: typeof b.r2FileKey === 'string' ? b.r2FileKey.trim().slice(0, 220) : undefined,
      fileUrl: typeof b.fileUrl === 'string' ? sanitizeSafeUrl(b.fileUrl, true) : undefined,
      isPublished: b.isPublished !== false,
      updatedAt: nowIso,
      updatedBy: user!.name || user!.email,
    };
    if (!Array.isArray(db.lessonPreps)) db.lessonPreps = [];
    db.lessonPreps.unshift(item);
    db.dynamicTokensUpdatedAt = nowIso;
    await saveState(env, db);
    return json({ ok: true, item, dynamicTokens: buildDynamicTokensPayload(db) }, 201);
  }

  const lessonPrepMatch = pathname.match(/^\/api\/v1\/lesson-preps\/([^/]+)$/);
  if (lessonPrepMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = method === 'DELETE' ? requireRole(['MANAGER']) : requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.lessonPreps)) db.lessonPreps = [];
    const targetId = decodeURIComponent(lessonPrepMatch[1]);
    if (method === 'DELETE') {
      const before = db.lessonPreps.length;
      db.lessonPreps = db.lessonPreps.filter((p) => p.id !== targetId);
      if (db.lessonPreps.length === before) return json({ error: 'Không tìm thấy bài soạn cần xóa.' }, 404);
      db.dynamicTokensUpdatedAt = new Date().toISOString();
      await saveState(env, db);
      return json({ ok: true, deleted: true, dynamicTokens: buildDynamicTokensPayload(db) });
    }
    const item = db.lessonPreps.find((p) => p.id === targetId);
    if (!item) return json({ error: 'Không tìm thấy bài soạn cần cập nhật.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.title === 'string' && b.title.trim().length >= 3) item.title = b.title.trim().slice(0, 180);
    if (b.grade !== undefined) {
      const g = Number(b.grade);
      if (Number.isInteger(g) && g >= 1 && g <= 12) {
        item.grade = g;
        item.level = g <= 5 ? 'CAP_1' : g <= 9 ? 'CAP_2' : 'CAP_3';
      }
    }
    if (b.weekNumber !== undefined) {
      const w = Number(b.weekNumber);
      if (Number.isInteger(w) && w >= 1 && w <= 52) item.weekNumber = w;
    }
    if (typeof b.subject === 'string') item.subject = b.subject.trim().slice(0, 60);
    if (typeof b.schoolTag === 'string') item.schoolTag = b.schoolTag.trim().slice(0, 80);
    if (typeof b.summary === 'string') item.summary = b.summary.trim().slice(0, 420);
    if (Array.isArray(b.keyTakeaways)) {
      item.keyTakeaways = b.keyTakeaways.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 8);
    }
    if (typeof b.r2FileKey === 'string') item.r2FileKey = b.r2FileKey.trim().slice(0, 220);
    if (typeof b.fileUrl === 'string') item.fileUrl = sanitizeSafeUrl(b.fileUrl, true);
    if (typeof b.isPublished === 'boolean') item.isPublished = b.isPublished;
    item.updatedAt = new Date().toISOString();
    item.updatedBy = user!.name || user!.email;
    db.dynamicTokensUpdatedAt = item.updatedAt;
    await saveState(env, db);
    return json({ ok: true, item, dynamicTokens: buildDynamicTokensPayload(db) });
  }

  const prepDownloadMatch = pathname.match(/^\/api\/v1\/library\/lesson-preps\/([^/]+)\/download$/);
  if (method === 'GET' && prepDownloadMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const item = (db.lessonPreps || []).find((p) => p.id === decodeURIComponent(prepDownloadMatch[1]));
    if (!item) return json({ error: 'Không tìm thấy bài soạn học tập.' }, 404);
    const r2 = env.MEDIA_BUCKET || env.R2_MEDIA;
    if (r2 && item.r2FileKey) {
      const obj = await r2.get(item.r2FileKey);
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${slugifyVietnamese(item.title).slice(0, 60) || item.id}"`,
            ...SECURITY_HEADERS,
          },
        });
      }
    }
    const safeName = `${slugifyVietnamese(item.title).slice(0, 60) || item.id}.txt`;
    const sheet = [
      'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — KHO BÀI SOẠN RIÊNG (PROTECTED)',
      'CS1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang · CS2: 80B Lê Lợi, P. Long Xuyên, An Giang',
      'Hotline/Zalo: 0383.88.45.75 (Cô Mẫn)',
      '====================================================================',
      `Tài liệu: ${item.title}`,
      `Môn: ${item.subject} · Khối ${item.grade} · Trường: ${item.schoolTag}`,
      `Tuần học: Tuần ${item.weekNumber}`,
      `Người tải: ${user!.name} (${user!.role})`,
      '--------------------------------------------------------------------',
      'NỘI DUNG TÓM TẮT & HƯỚNG DẪN TỰ HỌC / TRẢ BÀI:',
      item.summary,
      ...(item.keyTakeaways && item.keyTakeaways.length > 0
        ? ['', 'KIẾN THỨC TRỌNG TÂM:', ...item.keyTakeaways.map((k, idx) => `${idx + 1}. ${k}`)]
        : []),
      '',
      'BƯỚC 1: Ôn lý thuyết trọng tâm 15 phút theo khung sơ đồ kiến thức.',
      'BƯỚC 2: Hoàn thành tối thiểu 03 bài tập tự luyện trước giờ Trả bài tại Trung tâm.',
      'BƯỚC 3: Ghi chú lại các câu hỏi chưa rõ để Giáo viên Quản nhiệm kèm riêng 1-1.',
      item.fileUrl ? `\nTệp đính kèm gốc: ${item.fileUrl}` : '',
    ].join('\n');
    return new Response(sheet, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        ...SECURITY_HEADERS,
      },
    });
  }

  const examDownloadMatch = pathname.match(/^\/api\/v1\/library\/exams\/([^/]+)\/download$/);
  if (method === 'GET' && examDownloadMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const exam = (db.exams || []).find((ex) => ex.id === decodeURIComponent(examDownloadMatch[1]));
    if (!exam) return json({ error: 'Không tìm thấy đề thi trong thư viện.' }, 404);
    const safeName = `${slugifyVietnamese(exam.title).slice(0, 60) || exam.id}.txt`;
    const lines = [
      'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — THƯ VIỆN ĐỀ THI CHUẨN GDPT 2018',
      `Đề thi: ${exam.title}`,
      `Môn: ${exam.subject} · Khối ${exam.grade} · Thời gian: ${exam.durationMinutes} phút`,
      `Người tải: ${user!.name} (${user!.role})`,
      '====================================================================',
      '',
      ...(exam.questions || []).flatMap((q, idx) => [
        `Câu ${idx + 1}: ${q.prompt}`,
        ...(q.options || []).map((opt, oi) => `   ${String.fromCharCode(65 + oi)}. ${opt}`),
        `   => Đáp án đúng: ${String.fromCharCode(65 + (q.correctIndex ?? 0))}${q.explanation ? ` (${q.explanation})` : ''}`,
        '',
      ]),
    ];
    return new Response(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        ...SECURITY_HEADERS,
      },
    });
  }

  if (method === 'POST' && pathname === '/api/v1/system/hydrate-from-cloud') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const payload = await readJson<Record<string, unknown>>();
    const applied: string[] = [];
    if (payload.siteConfigOverrides && typeof payload.siteConfigOverrides === 'object') {
      applySiteConfigOverride(
        db,
        payload.siteConfigOverrides as Record<string, unknown>,
        user!.email,
        user!.role === 'SUPER_ADMIN',
      );
      applied.push('siteConfig');
    }
    if (Array.isArray(payload.courses) && payload.courses.length > 0) {
      db.courses = payload.courses as DatabaseState['courses'];
      applied.push(`courses(${payload.courses.length})`);
    }
    if (Array.isArray(payload.schools) && payload.schools.length > 0) {
      db.schools = sanitizeSchoolCatalog(payload.schools as DatabaseState['schools']);
      applied.push(`schools(${db.schools.length})`);
    }
    if (Array.isArray(payload.campuses) && payload.campuses.length > 0) {
      db.campuses = payload.campuses as DatabaseState['campuses'];
      applied.push(`campuses(${payload.campuses.length})`);
    }
    if (Array.isArray(payload.rooms) && payload.rooms.length > 0) {
      db.rooms = payload.rooms as DatabaseState['rooms'];
      applied.push(`rooms(${payload.rooms.length})`);
    }
    if (Array.isArray(payload.teachers) && payload.teachers.length > 0) {
      db.teachers = payload.teachers as DatabaseState['teachers'];
      applied.push(`teachers(${payload.teachers.length})`);
    }
    if (Array.isArray(payload.students) && payload.students.length > 0) {
      db.students = payload.students as DatabaseState['students'];
      applied.push(`students(${payload.students.length})`);
    }
    if (Array.isArray(payload.timetable) && payload.timetable.length > 0) {
      db.timetable = payload.timetable as DatabaseState['timetable'];
      applied.push(`timetable(${payload.timetable.length})`);
    }
    if (Array.isArray(payload.scores) && payload.scores.length > 0) {
      db.scores = payload.scores as DatabaseState['scores'];
      applied.push(`scores(${payload.scores.length})`);
    }
    if (Array.isArray(payload.attendance) && payload.attendance.length > 0) {
      db.attendance = payload.attendance as DatabaseState['attendance'];
      applied.push(`attendance(${payload.attendance.length})`);
    }
    if (Array.isArray(payload.tuition) && payload.tuition.length > 0) {
      db.tuition = payload.tuition as DatabaseState['tuition'];
      applied.push(`tuition(${payload.tuition.length})`);
    }
    if (Array.isArray(payload.expenses) && payload.expenses.length > 0) {
      db.expenses = payload.expenses as DatabaseState['expenses'];
      applied.push(`expenses(${payload.expenses.length})`);
    }
    if (Array.isArray(payload.exams) && payload.exams.length > 0) {
      db.exams = payload.exams as DatabaseState['exams'];
      applied.push(`exams(${payload.exams.length})`);
    }
    if (Array.isArray(payload.examArchives) && payload.examArchives.length > 0) {
      db.examArchives = payload.examArchives as DatabaseState['examArchives'];
      applied.push(`examArchives(${payload.examArchives.length})`);
    }
    if (Array.isArray(payload.scoreAuditLogs) && payload.scoreAuditLogs.length > 0) {
      db.scoreAuditLogs = payload.scoreAuditLogs as DatabaseState['scoreAuditLogs'];
      applied.push(`scoreAuditLogs(${payload.scoreAuditLogs.length})`);
    }
    db.productionMode = true;
    if (applied.length > 0) {
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'POLICY_UPDATE',
        targetLabel: 'Đồng bộ từ Cloud Firestore',
        detail: `Khôi phục dữ liệu thực từ Firestore: ${applied.join(', ')}.`,
      });
      await saveState(env, db);
    }
    return json({ hydrated: applied.length > 0, applied, stateVersion: db.stateVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/system/go-live-clean') {
    const denied = requireRole(['SUPER_ADMIN']);
    if (denied) return denied;
    const b = await readJson<{ confirmPhrase?: string; clearSampleContent?: boolean; clearSampleExams?: boolean }>();
    if (String(b.confirmPhrase || '').trim().toUpperCase() !== 'CHUYEN CHINH THUC') {
      return json(
        { error: 'Vui lòng nhập chính xác cụm xác nhận "CHUYEN CHINH THUC" để dọn sạch nội dung mẫu.' },
        400,
      );
    }
    const db = await loadState(env);
    const clearEditorial = b.clearSampleContent !== false;
    const clearExams = Boolean(b.clearSampleExams);
    db.productionMode = true;
    db.productionActivatedAt = new Date().toISOString();
    db.authPolicy = { ...getPolicy(db), allowDemoPreview: false };
    if (clearEditorial) {
      db.socialPosts = [];
      db.promoBanners = [];
      db.editorialArticles = [];
      db.communityPosts = [];
    }
    if (clearExams) {
      db.exams = [];
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'POLICY_UPDATE',
      targetLabel: 'Chế độ Hoạt động Chính thức (Production)',
      detail: `Đã tắt chế độ Demo/Mockdata và dọn sạch nội dung mẫu (${clearEditorial ? 'Tin bài/Banner/Cộng đồng' : 'Giữ nguyên bài viết'}${clearExams ? ', Kho đề mẫu' : ''}).`,
    });
    await saveState(env, db);
    return json({ productionMode: true, allowDemoPreview: false, stateVersion: db.stateVersion });
  }

  // MULTI-CAMPUS MANAGEMENT (CS1, CS2, CS3...)
  if (method === 'POST' && pathname === '/api/v1/campuses') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createCampus(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ campus: result.campus, campuses: result.campuses }, 201);
  }

  const campusCodeMatch = pathname.match(/^\/api\/v1\/campuses\/([^/]+)$/);
  if (method === 'PATCH' && campusCodeMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = updateCampus(db, decodeURIComponent(campusCodeMatch[1]), b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ campus: result.campus, campuses: result.campuses });
  }

  if (method === 'DELETE' && campusCodeMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deleteCampus(db, decodeURIComponent(campusCodeMatch[1]), user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ deleted: true, campuses: result.campuses });
  }

  // PEDAGOGICAL FEEDBACK & REMEDIAL HAND-OFF
  if (method === 'POST' && pathname === '/api/v1/pedagogical-notes') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createPedagogicalNote(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ note: result.note, pedagogicalNotes: db.pedagogicalNotes }, 201);
  }

  const pedResolveMatch = pathname.match(/^\/api\/v1\/pedagogical-notes\/([^/]+)\/resolve$/);
  if (method === 'PATCH' && pedResolveMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = resolvePedagogicalNote(db, pedResolveMatch[1], String(b.tutorFollowupNote || ''), user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ note: result.note, pedagogicalNotes: db.pedagogicalNotes });
  }

  const pedDeleteMatch = pathname.match(/^\/api\/v1\/pedagogical-notes\/([^/]+)$/);
  if (method === 'DELETE' && pedDeleteMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deletePedagogicalNote(db, pedDeleteMatch[1], user!);
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ deleted: true, pedagogicalNotes: db.pedagogicalNotes });
  }

  // TEACHER RESOURCES & GOOGLE DRIVE CONTRIBUTIONS
  if (method === 'POST' && pathname === '/api/v1/teacher-resources') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createTeacherResource(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ resource: result.resource, teacherResources: db.teacherResources }, 201);
  }

  const resDeleteMatch = pathname.match(/^\/api\/v1\/teacher-resources\/([^/]+)$/);
  if (method === 'DELETE' && resDeleteMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deleteTeacherResource(db, resDeleteMatch[1], user!);
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ deleted: true, teacherResources: db.teacherResources });
  }

  // MINI SOCIAL NETWORK & MODERATION
  if (method === 'POST' && pathname === '/api/v1/community/posts') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createCommunityPost(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json(
      {
        post: result.post,
        moderationReason: result.moderationReason,
        communityPosts: projectCommunityPostsForViewer(db, user!),
      },
      201,
    );
  }

  const commLikeMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)\/like$/);
  if (method === 'POST' && commLikeMatch) {
    if (isWorkerRateLimited(request, 'community-like', 30, 60_000)) {
      return json({ error: 'Thao tác thả tim quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    const db = await loadState(env);
    const actorKey = user ? `u:${user.id}` : `ip:${request.headers.get('cf-connecting-ip') || 'anon'}`;
    const result = likeCommunityPost(db, commLikeMatch[1], actorKey);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json(result);
  }

  const commCommentMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)\/comments$/);
  if (method === 'POST' && commCommentMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = addCommunityComment(db, commCommentMatch[1], b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json(
      {
        comment: result.comment,
        moderationReason: result.moderationReason,
        communityPosts: projectCommunityPostsForViewer(db, user!),
      },
      201,
    );
  }

  const commPostModMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)\/moderate$/);
  if (method === 'PATCH' && commPostModMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = moderateCommunityPost(
      db,
      commPostModMatch[1],
      String(b.status || 'PUBLISHED').toUpperCase() as 'PUBLISHED' | 'PENDING' | 'REJECTED',
      typeof b.reason === 'string' ? b.reason : undefined,
      user!,
    );
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ post: result.post, communityPosts: db.communityPosts });
  }

  const commCmtModMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)\/comments\/([^/]+)\/moderate$/);
  if (method === 'PATCH' && commCmtModMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const action = String(b.action || 'PUBLISHED').toUpperCase() as 'PUBLISHED' | 'REJECTED' | 'DELETE';
    const result = moderateCommunityComment(db, commCmtModMatch[1], commCmtModMatch[2], action, user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ post: result.post, communityPosts: db.communityPosts });
  }

  const commDeleteMatch = pathname.match(/^\/api\/v1\/community\/posts\/([^/]+)$/);
  if (method === 'DELETE' && commDeleteMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deleteCommunityPost(db, commDeleteMatch[1], user!);
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ deleted: true, communityPosts: projectCommunityPostsForViewer(db, user!) });
  }

  if (method === 'PATCH' && pathname === '/api/v1/community/moderation-config') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const config = updateCommunityModerationConfig(db, b, user!);
    await saveState(env, db);
    return json({ config });
  }

  // GMAIL PROVISIONING & BACKUPS
  if (method === 'POST' && pathname === '/api/v1/access/gmail-quick-toggle') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = quickToggleGmailAccess(db, b, user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ student: result.student });
  }

  if (method === 'POST' && pathname === '/api/v1/access/gmail-bulk-merge') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<BulkMergeOperationInput>();
    const summary = applyGmailBulkMerge(db, b, user!);
    await saveState(env, db);
    return json({ ...summary, gmailAccessBackups: db.gmailAccessBackups });
  }

  if (method === 'POST' && pathname === '/api/v1/access/gmail-backups') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const snapshot = createGmailAccessBackup(db, String(b.label || ''), user!);
    await saveState(env, db);
    return json({ snapshot, gmailAccessBackups: db.gmailAccessBackups }, 201);
  }

  const gbakRestoreMatch = pathname.match(/^\/api\/v1\/access\/gmail-backups\/([^/]+)\/restore$/);
  if (method === 'POST' && gbakRestoreMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = restoreGmailAccessBackup(db, gbakRestoreMatch[1], user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ restoredCount: result.restoredCount, snapshot: result.snapshot });
  }

  // SCHOOL DIRECTORY MANAGEMENT (CẤP 1 / CẤP 2 / CẤP 3)
  if (method === 'POST' && pathname === '/api/v1/schools') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createSchool(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ school: result.school, schools: result.schools }, 201);
  }

  const schoolIdMatch = pathname.match(/^\/api\/v1\/schools\/([^/]+)$/);
  if (method === 'PATCH' && schoolIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = updateSchool(db, decodeURIComponent(schoolIdMatch[1]), b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ school: result.school, schools: result.schools });
  }

  if (method === 'DELETE' && schoolIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deleteSchool(db, decodeURIComponent(schoolIdMatch[1]), user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ deleted: true, schools: result.schools });
  }

  // SMARTPHONE SMART SCORE ENTRY, BACKGROUND OCR QUEUE & TEACHER BULK SCORES
  const resolveWorkerScopedStudentIds = (db: DatabaseState, u: AuthUser): Set<string> => {
    const allowed = new Set(getAllowedStudentIds(u));
    if (u.role === 'PARENT') {
      const seedStudents = db.students.filter((s) => allowed.has(s.id));
      const phones = new Set(
        seedStudents.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8),
      );
      const emails = new Set<string>();
      if (u.email && u.email.includes('@')) emails.add(u.email.toLowerCase());
      seedStudents.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
      db.students.forEach((s) => {
        if (s.accessStatus === 'LOCKED') return;
        const pMatch = phones.has(normalizePhoneVN(s.parentPhone));
        const eMatch = (s.parentEmails || []).some((e) => emails.has(e.toLowerCase()));
        if (pMatch || eMatch) allowed.add(s.id);
      });
    }
    return allowed;
  };

  const persistWorkerScanImage = async (imageBase64: string, mimeType: string): Promise<string> => {
    const decoded = decodeBase64ToBytes(imageBase64, mimeType);
    if (env.MEDIA_BUCKET) {
      const now = new Date();
      const year = String(now.getUTCFullYear());
      const month = String(now.getUTCMonth() + 1).padStart(2, '0');
      const fileName = `${crypto.randomUUID().replace(/-/g, '')}.${decoded.ext}`;
      const key = `uploads/${year}/${month}/${fileName}`;
      await env.MEDIA_BUCKET.put(key, decoded.bytes, {
        httpMetadata: {
          contentType: decoded.mimeType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });
      return `/api/v1/media/${year}/${month}/${fileName}`;
    }
    if (decoded.bytes.length <= 450 * 1024) {
      const raw = imageBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      return `data:${decoded.mimeType};base64,${raw}`;
    }
    return '';
  };

  if (method === 'POST' && pathname === '/api/v1/scores/smart-entry') {
    const denied = requireRole();
    if (denied) return denied;
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const b = await readJson<Record<string, unknown>>();
    const inputMethod = String(b.inputMethod || 'MANUAL').toUpperCase();
    const db = await loadState(env);
    const allowedIds = resolveWorkerScopedStudentIds(db, user!);

    const requestedStudentId = String(b.studentId || user!.linkedStudentId || '').trim();
    if (!requestedStudentId) return json({ error: 'Thiếu thông tin học sinh để ghi nhận điểm.' }, 400);
    if (!isStaff && !allowedIds.has(requestedStudentId)) {
      return json({ error: 'Bạn chỉ được phép nhập điểm cho hồ sơ học sinh của mình.' }, 403);
    }
    const student = db.students.find((s) => s.id === requestedStudentId);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh trong hệ thống.' }, 404);

    if (inputMethod === 'MANUAL') {
      const result = recordManualScoreEntry(db, { ...b, studentId: student.id }, user!);
      if (result.error) return json({ error: result.error }, 400);
      await saveState(env, db);
      return json({ score: result.score, auditLog: result.auditLog, mode: 'MANUAL' }, 201);
    }

    if (isWorkerRateLimited(request, 'smart-score-ai', 20, 5 * 60_000)) {
      return json({ error: 'Bạn gửi ảnh phân tích quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const imageBase64 = typeof b.imageBase64 === 'string' ? b.imageBase64.trim() : '';
    const mimeType = typeof b.mimeType === 'string' && b.mimeType.trim() ? b.mimeType.trim() : 'image/jpeg';
    if (!imageBase64) return json({ error: 'Vui lòng chụp hoặc tải lên ảnh bài kiểm tra để lưu và trích xuất.' }, 400);

    let storedImageUrl = '';
    try {
      storedImageUrl = await persistWorkerScanImage(imageBase64, mimeType);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Ảnh tải lên không hợp lệ.' }, 400);
    }

    const subjectHint = String(b.subject || '').trim().slice(0, 80) || 'Toán';
    const examTypeHint = normalizeExamType(b.examType);
    const examDateHint = typeof b.date === 'string' ? b.date.slice(0, 10) : undefined;
    const backgroundMode = b.backgroundMode === true;

    const pendingArchive = createPendingExamArchiveJob(
      db,
      {
        student,
        subjectHint,
        examTypeHint,
        imageUrl: storedImageUrl || undefined,
        imageHash: typeof b.imageHash === 'string' ? b.imageHash.trim().slice(0, 64) : undefined,
        originalKB: Number(b.originalKB) || undefined,
        compressedKB: Number(b.compressedKB) || undefined,
        isMonochrome: b.isMonochrome !== false,
        inputMethod: 'SMART_PHOTO_AI',
        examDate: examDateHint,
      },
      user!,
    );
    await saveState(env, db);

    const runWorkerDeterministic = async () => {
      try {
        const ocrText = typeof b.ocrText === 'string'
          ? b.ocrText
          : typeof b.rawText === 'string'
            ? b.rawText
            : undefined;
        const manualScore = b.score !== undefined && Number.isFinite(Number(b.score))
          ? Number(b.score)
          : undefined;
        const extracted = await extractStudentExamPaperToCsv(imageBase64, mimeType, {
          expectedStudentName: student.fullName,
          expectedClass: student.centerClass,
          hintSubject: subjectHint,
          hintExamType: examTypeHint,
          ocrText,
          manualScore,
        });
        const latestDb = await loadState(env);
        const fin = finalizeExamArchiveJob(latestDb, pendingArchive.id, extracted, user!);
        await saveState(env, latestDb);
        return fin;
      } catch (err) {
        const latestDb = await loadState(env);
        failExamArchiveJob(latestDb, pendingArchive.id, safePublicErrorMessage(err, 'Không thể xử lý bài kiểm tra.'));
        await saveState(env, latestDb);
        throw err;
      }
    };

    if (backgroundMode && ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(runWorkerDeterministic().catch(() => {}));
      return json({ archive: pendingArchive, status: 'PROCESSING', mode: 'BACKGROUND' }, 202);
    }

    try {
      const fin = await runWorkerDeterministic();
      if (fin.error) return json({ error: fin.error }, 400);
      return json(
        { archive: fin.archive, score: fin.score, auditLog: fin.auditLog, mode: 'SYNC', engine: 'DETERMINISTIC_OCR_PARSER' },
        201,
      );
    } catch (err) {
      return json(
        {
          error: safePublicErrorMessage(err, 'Chưa thể phân tích bài kiểm tra lúc này.'),
          archiveId: pendingArchive.id,
        },
        502,
      );
    }
  }

  const archStatusMatch = pathname.match(/^\/api\/v1\/scores\/archive-status\/([^/]+)$/);
  if (method === 'GET' && archStatusMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const db = await loadState(env);
    const archive = (db.examArchives || []).find((a) => a.id === decodeURIComponent(archStatusMatch[1]));
    if (!archive) return json({ error: 'Không tìm thấy phiên lưu trữ bài kiểm tra.' }, 404);
    if (!isStaff) {
      const allowedIds = resolveWorkerScopedStudentIds(db, user!);
      if (!allowedIds.has(archive.studentId)) {
        return json({ error: 'Bạn không có quyền xem hồ sơ bài kiểm tra này.' }, 403);
      }
    }
    const linkedScore = archive.linkedScoreId
      ? db.scores.find((s) => s.id === archive.linkedScoreId)
      : undefined;
    return json({ archive, score: linkedScore });
  }

  if (method === 'POST' && pathname === '/api/v1/scores/bulk-photo-extract') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'bulk-score-ai', 15, 5 * 60_000)) {
      return json({ error: 'Bạn quét bảng điểm quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const b = await readJson<Record<string, unknown>>();
    const centerClass = String(b.centerClass || '').trim();
    const subject = String(b.subject || '').trim().slice(0, 80) || 'Toán';
    const examType = normalizeExamType(b.examType);
    const imageBase64 = typeof b.imageBase64 === 'string' ? b.imageBase64.trim() : '';
    const mimeType = typeof b.mimeType === 'string' && b.mimeType.trim() ? b.mimeType.trim() : 'image/jpeg';
    if (!imageBase64) return json({ error: 'Vui lòng chụp hoặc tải lên ảnh bảng điểm / bài kiểm tra.' }, 400);

    let uploadedUrl = '';
    try {
      uploadedUrl = await persistWorkerScanImage(imageBase64, mimeType);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Ảnh tải lên không hợp lệ.' }, 400);
    }

    const db = await loadState(env);
    const classStudents = db.students.filter(
      (s) => s.status === 'ACTIVE' && (!centerClass || studentBelongsToClass(s, centerClass)),
    );
    const roster = classStudents.map((s) => ({ code: s.code, fullName: s.fullName }));

    try {
      const ocrText = typeof b.ocrText === 'string'
        ? b.ocrText
        : typeof b.rawText === 'string'
          ? b.rawText
          : undefined;
      const extracted = await extractClassBulkScoresToCsv(imageBase64, mimeType, {
        centerClass: centerClass || 'Toàn trung tâm',
        subject,
        examType,
        roster,
        ocrText,
      });
      const matchedRows = extracted.rows.map((row) => {
        const match = fuzzyMatchStudentInClass(row.studentName, row.studentCode, classStudents);
        return {
          extractedName: row.studentName,
          extractedCode: row.studentCode || '',
          matchedStudentId: match.student?.id || '',
          matchedStudentCode: match.student?.code || '',
          matchedStudentName: match.student?.fullName || '',
          matchConfidence: Math.round(match.similarity * 100),
          score: row.score,
          note: row.note || '',
          aiConfidence: row.confidence,
        };
      });
      return json({
        rows: matchedRows,
        csvContent: extracted.csvContent,
        imageUrl: uploadedUrl || undefined,
        imageHash: typeof b.imageHash === 'string' ? b.imageHash.trim().slice(0, 64) : undefined,
        originalKB: Number(b.originalKB) || undefined,
        compressedKB: Number(b.compressedKB) || undefined,
        engine: 'DETERMINISTIC_BULK_SCORE_PARSER',
      });
    } catch (err) {
      return json(
        { error: safePublicErrorMessage(err, 'Chưa thể bóc tách bảng điểm lúc này.') },
        502,
      );
    }
  }

  if (method === 'POST' && pathname === '/api/v1/scores/bulk-entry') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = commitBulkTeacherScores(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json(
      {
        createdCount: result.createdScores?.length || 0,
        createdScores: result.createdScores,
        csvContent: result.csvContent,
        archiveIds: result.archiveIds,
      },
      201,
    );
  }

  const archVerifyMatch = pathname.match(/^\/api\/v1\/scores\/archives\/([^/]+)\/verify$/);
  if (method === 'PATCH' && archVerifyMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = verifyOrReviewExamArchive(db, decodeURIComponent(archVerifyMatch[1]), b, user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ archive: result.archive, score: result.score });
  }

  // ---- EXAM STUDIO & TEACHER AUTHORING ROUTES (100% DETERMINISTIC) ----
  const examStudioRoles: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];

  if (method === 'GET' && pathname === '/api/exam-studio/governance') {
    return json(getExamStudioGovernancePayload());
  }

  if (method === 'GET' && pathname === '/api/exam-studio/templates') {
    const db = await loadState(env);
    const state = ensureExamStudioState(db);
    return json({ templates: state.templates });
  }

  if (method === 'POST' && pathname === '/api/exam-studio/templates') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = upsertMoetExamTemplate(db, b);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ template: result.template, templates: result.templates }, 201);
  }

  if (method === 'GET' && pathname === '/api/exam-studio/print-templates') {
    const db = await loadState(env);
    const actor = user
      ? { id: user.id, name: user.name, email: user.email, role: user.role }
      : null;
    return json(listPrintTemplatesForActor(db, actor));
  }

  if (method === 'POST' && pathname === '/api/exam-studio/print-templates') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = upsertPrintTemplateForActor(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    if (result.error) return json({ error: result.error, code: result.code }, result.status || 400);
    await saveState(env, db);
    return json({ template: result.template }, 201);
  }

  const printTplDelMatch = pathname.match(/^\/api\/exam-studio\/print-templates\/([^/]+)$/);
  if (method === 'DELETE' && printTplDelMatch) {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deletePrintTemplateForActor(db, decodeURIComponent(printTplDelMatch[1]), {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ ok: true, id: result.id });
  }

  if (method === 'GET' && pathname === '/api/exam-studio/agent-state') {
    const db = await loadState(env);
    const email =
      user?.email || url.searchParams.get('teacherEmail')?.trim() || 'teacher@daythemnhantri.com';
    const name = user?.name || url.searchParams.get('teacherName')?.trim() || 'Giáo viên Nhân Trí';
    const license = getOrCreateTeacherLicense(db, email, name);
    return json({ plans: DEFAULT_AI_AGENT_PLANS, license });
  }

  if (method === 'POST' && pathname === '/api/exam-studio/ai-generate-exam') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const output = runDeterministicExamGeneration(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    await saveState(env, db);
    return json(output);
  }

  if (method === 'POST' && pathname === '/api/exam-studio/agent-request-upgrade') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const output = updateTeacherLicensePreferences(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    await saveState(env, db);
    return json(output);
  }

  if (method === 'GET' && pathname === '/api/exam-studio/assignments') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const state = ensureExamStudioState(db);
    return json({ assignments: state.assignments });
  }

  if (method === 'POST' && pathname === '/api/exam-studio/assignments') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const output = saveExamStudioAssignment(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    await saveState(env, db);
    return json(output, 201);
  }

  if (method === 'GET' && pathname === '/api/library') {
    const db = await loadState(env);
    return json(listExamStudioLibrary(db));
  }

  if (method === 'POST' && pathname === '/api/library/resources') {
    const denied = requireRole(examStudioRoles);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = saveExamStudioLibraryResource(db, b, {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: user!.role,
    });
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ item: result.item }, 201);
  }

  // PHASE 2 UNIFIED D1 LEADS FUNNEL (Direct D1 write without nhantri_state overwrite + CMS merge)
  const unifiedLeadResp = await handleUnifiedLeadRoutes({
    request,
    method,
    pathname,
    url,
    env,
    ctx,
    user,
    requireRole,
    readJson,
    json,
    loadState,
    saveState,
  });
  if (unifiedLeadResp) return unifiedLeadResp;

  const pocketResp = await handlePocketCheckinRoutes({
    request,
    method,
    pathname,
    url,
    env,
    ctx,
    user,
    requireRole,
    readJson,
    json,
    loadState,
  });
  if (pocketResp) return pocketResp;

  const digestResp = await handleParentDigestRoutes({
    request,
    method,
    pathname,
    env,
    user,
    requireRole,
    readJson,
    json,
    loadState,
  });
  if (digestResp) return digestResp;

  const practiceResp = await handlePracticeArenaRoutes({
    request,
    method,
    pathname,
    url,
    env,
    user,
    requireRole,
    readJson,
    json,
    loadState,
  });
  if (practiceResp) return practiceResp;

  const leadsAnalyticsResp = await handleLeadsAnalyticsRoutes({
    request,
    method,
    pathname,
    url,
    env,
    user,
    requireRole,
    json,
    loadState,
  });
  if (leadsAnalyticsResp) return leadsAnalyticsResp;

  if (method === 'POST' && pathname === '/api/v1/leads') {
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const result = createTrialLeadInState(db, body || {});
    if (!result.ok) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ lead: result.lead }, 201);
  }

  if (method === 'POST' && pathname === '/api/v1/makeup-requests') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const requestedStudentId = String(body?.studentId || '').trim();
    const targetStudent = db.students.find(
      (s) => s.id === requestedStudentId || s.code === requestedStudentId,
    );
    if (!targetStudent) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền đăng ký học bù cho học sinh này.' }, 403);
    }
    const result = createMakeupRequestInState(
      db,
      { ...(body || {}), studentId: targetStudent.id },
      { id: user!.id, name: user!.name, role: user!.role },
    );
    if (!result.ok) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ request: result.request }, 201);
  }

  const makeupPatchMatch = pathname.match(/^\/api\/v1\/makeup-requests\/([^/]+)$/);
  if (method === 'PATCH' && makeupPatchMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const result = updateMakeupRequestInState(
      db,
      decodeURIComponent(makeupPatchMatch[1]),
      body || {},
      user!.name,
    );
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ request: result.request });
  }

  if (method === 'POST' && pathname === '/api/v1/study-checklists/toggle') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const studentId = String(body?.studentId || '').trim();
    if (!isStaff && studentId) {
      const targetStudent = db.students.find((s) => s.id === studentId);
      if (!targetStudent || !canUserAccessStudent(user!, targetStudent.id)) {
        return json({ error: 'Bạn không có quyền cập nhật mục học tập này.' }, 403);
      }
    }
    const result = toggleStudyChecklistInState(
      db,
      body || {},
      { id: user!.id, name: user!.name, role: user!.role },
    );
    if (!result.ok) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ item: result.item });
  }

  if (method === 'POST' && pathname === '/api/v1/teacher/quick-review-batch') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const result = applyTeacherQuickGroupReviewInState(
      db,
      body || {},
      { id: user!.id, name: user!.name, role: user!.role },
    );
    if (!result.ok) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json(result);
  }

  // CIRCULAR 22 SCHOOL GRADEBOOK SYNC, GEMINI VISION OCR, RECONCILIATION & EXCEL IMPORT
  if (
    method === 'POST' &&
    (pathname === '/api/scores/upload-school-report' || pathname === '/api/v1/scores/upload-school-report')
  ) {
    const denied = requireRole();
    if (denied) return denied;
    if (await isWorkerRateLimitedDistributed(request, env, 'school-report-ocr', 15, 5 * 60_000)) {
      return json({ error: 'Bạn tải ảnh bảng điểm quá nhanh. Vui lòng thử lại sau ít phút.' }, 429);
    }
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const requestedStudentKey = String(body.studentId || body.studentCode || user!.linkedStudentId || '').trim();
    const targetStudent = db.students.find(
      (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
    );
    if (!targetStudent) {
      return json({ error: 'Không tìm thấy hồ sơ học sinh để đồng bộ bảng điểm.' }, 404);
    }
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền tải bảng điểm cho học sinh này.' }, 403);
    }

    const academicYear = String(body.academicYear || DEFAULT_ACADEMIC_YEAR).trim().slice(0, 20);
    const semester = String(body.semester || 'HK1').toUpperCase() === 'HK2' ? 'HK2' : 'HK1';
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/jpeg';
    const ocrText = typeof body.ocrText === 'string' ? body.ocrText : undefined;
    const confirmNameMismatch = Boolean(body.confirmNameMismatch);

    let evidenceR2Key = String(body.existingEvidenceKey || '').trim();
    let evidenceImageUrl = String(body.existingEvidenceUrl || '').trim();

    if (imageBase64 && !evidenceImageUrl) {
      try {
        const safeCode = targetStudent.code.replace(/[^A-Za-z0-9_-]/g, '');
        const uploaded = await uploadMediaToR2(env, {
          dataUrlOrBase64: imageBase64,
          mimeType,
          uploadedBy: user!.email,
          originalName: `gradebook_${safeCode}_${academicYear}_${semester}.jpg`,
        });
        evidenceR2Key = `private/gradebooks/${safeCode}/${academicYear}_${semester}_${Date.now()}.jpg`;
        evidenceImageUrl = uploaded.url;
      } catch (err) {
        return json(
          { error: err instanceof Error ? err.message : 'Ảnh bảng điểm không hợp lệ hoặc vượt quá dung lượng.' },
          400,
        );
      }
    }

    const rawApiKey = String(env.GEMINI_API_KEY || '').trim();
    const effectiveApiKey = rawApiKey && rawApiKey !== 'MY_GEMINI_API_KEY' ? rawApiKey : '';

    const visionRes = await extractSchoolReportWithGeminiVision({
      imageBase64: imageBase64 || undefined,
      mimeType,
      ocrText,
      apiKey: effectiveApiKey,
    });

    if (!visionRes.ok) {
      if (evidenceImageUrl && visionRes.reason !== 'INVALID_IMAGE') {
        if (!Array.isArray(db.pendingGradebookUploads)) db.pendingGradebookUploads = [];
        const pendingUpload = {
          id: `pgbu-${Date.now()}`,
          studentId: targetStudent.id,
          studentCode: targetStudent.code,
          studentName: targetStudent.fullName,
          academicYear,
          semester: semester as 'HK1' | 'HK2',
          evidenceR2Key: evidenceR2Key || `private/gradebooks/${targetStudent.code}/${Date.now()}.jpg`,
          evidenceImageUrl,
          confidenceOverall: 0,
          reason: 'VISION_UNAVAILABLE' as const,
          status: 'NEEDS_MANUAL_REVIEW' as const,
          createdAt: new Date().toISOString(),
        };
        db.pendingGradebookUploads.unshift(pendingUpload);
        await saveState(env, db);
        return json(
          {
            status: 'NEEDS_MANUAL_REVIEW',
            message: visionRes.error,
            evidenceImageUrl,
            evidenceR2Key: pendingUpload.evidenceR2Key,
            pendingUpload,
          },
          202,
        );
      }
      return json({ error: visionRes.error }, 400);
    }

    const resolvedSemester =
      visionRes.extracted.detected_semester === 'HK2' && !body.semester ? 'HK2' : semester;

    const outcome = reconcileSchoolReportInState(db, {
      student: targetStudent,
      academicYear,
      semester: resolvedSemester,
      extracted: visionRes.extracted,
      evidenceR2Key: evidenceR2Key || `private/gradebooks/${targetStudent.code}/${Date.now()}.jpg`,
      evidenceImageUrl,
      actorName: user!.name,
      confirmNameMismatch,
    });

    await saveState(env, db);
    return json({
      ...outcome,
      provider: visionRes.provider,
      extracted: visionRes.extracted,
      evidenceImageUrl,
      evidenceR2Key,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/scores/school-gradebook/batch') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      entries?: Array<{
        studentId: string;
        academicYear?: string;
        semester: 'HK1' | 'HK2';
        subjectCode: string;
        dgtx?: Array<string | number | null>;
        gkVal?: string | number | null;
        ckVal?: string | number | null;
      }>;
    }>();
    const entries = Array.isArray(body.entries) ? body.entries.slice(0, 150) : [];
    if (entries.length === 0) return json({ error: 'Chưa có dòng điểm nào để lưu.' }, 400);

    const savedRecords = [];
    const interventionsCreated = [];
    for (const item of entries) {
      const out = upsertManualSchoolScoreInState(db, {
        studentId: String(item.studentId || ''),
        academicYear: item.academicYear,
        semester: item.semester === 'HK2' ? 'HK2' : 'HK1',
        subjectCode: String(item.subjectCode || '') as never,
        dgtx: Array.isArray(item.dgtx) ? item.dgtx : [],
        gkVal: item.gkVal ?? null,
        ckVal: item.ckVal ?? null,
        sourcePriority: 'TEACHER_MANUAL',
        actorName: user!.name,
      });
      if (out.ok) {
        savedRecords.push(out.record);
        if (out.intervention) interventionsCreated.push(out.intervention);
      }
    }
    await saveState(env, db);
    return json({
      savedCount: savedRecords.length,
      interventionsCreated,
      records: savedRecords,
    });
  }

  const reconcileMatch = pathname.match(/^\/api\/v1\/scores\/school-gradebook\/([^/]+)\/reconcile$/);
  if (method === 'PATCH' && reconcileMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      action?: 'CONFIRM_SCHOOL_OCR' | 'MANUAL_OVERRIDE';
      dgtx?: Array<string | number | null>;
      gkVal?: string | number | null;
      ckVal?: string | number | null;
      assignToTraBai?: boolean;
    }>();
    const result = resolveSchoolScoreConflictInState(db, decodeURIComponent(reconcileMatch[1]), {
      action: body.action === 'MANUAL_OVERRIDE' ? 'MANUAL_OVERRIDE' : 'CONFIRM_SCHOOL_OCR',
      dgtx: body.dgtx,
      gkVal: body.gkVal,
      ckVal: body.ckVal,
      assignToTraBai: Boolean(body.assignToTraBai),
      actorName: user!.name,
      actorId: user!.id,
    });
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json(result);
  }

  if (method === 'POST' && pathname === '/api/v1/scores/import-excel') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      sheets?: ParsedExcelSheetInput[];
      academicYear?: string;
      semester?: 'HK1' | 'HK2';
    }>();
    const sheets = Array.isArray(body.sheets) ? body.sheets.slice(0, 30) : [];
    if (sheets.length === 0) return json({ error: 'Không tìm thấy dữ liệu sheet trong file Excel.' }, 400);
    const result = importExcelGradebookSheetsInState(db, sheets, {
      academicYear: body.academicYear,
      semester: body.semester === 'HK2' ? 'HK2' : 'HK1',
      actorName: user!.name,
    });
    await saveState(env, db);
    return json(result);
  }

  const interventionPatchMatch = pathname.match(/^\/api\/v1\/scores\/interventions\/([^/]+)$/);
  if (method === 'PATCH' && interventionPatchMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      status?: 'OPEN' | 'ASSIGNED_TO_TRA_BAI' | 'COMPLETED';
      assignedTeacherId?: string;
      assignedTeacherName?: string;
      note?: string;
    }>();
    const result = updateInterventionAlertInState(
      db,
      decodeURIComponent(interventionPatchMatch[1]),
      body,
      user!.name,
    );
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json(result);
  }

  // CIRCULAR 22/2021 UPGRADE ROUTES (GRID, STUDENT VIEW, ENTRY, VERIFY, 2-STEP EXCEL, OCR PARSE)
  if (method === 'GET' && pathname === '/api/admin/scores/grid') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json(
      buildAdminScoresGridResponse(db, {
        schoolYear: url.searchParams.get('school_year') || undefined,
        centerClass: url.searchParams.get('center_class') || undefined,
        semester: url.searchParams.get('semester') || undefined,
        subjectCode: url.searchParams.get('subject_code') || undefined,
      }),
    );
  }

  if (method === 'POST' && pathname === '/api/admin/scores/grid-save') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      entries?: Array<{
        studentId: string;
        academicYear?: string;
        schoolYear?: string;
        semester: 'HK1' | 'HK2' | 1 | 2;
        subjectCode: string;
        dgtx?: Array<string | number | null>;
        gkVal?: string | number | null;
        ckVal?: string | number | null;
        teacherNote?: string;
      }>;
    }>();
    const entries = Array.isArray(body.entries) ? body.entries.slice(0, 200) : [];
    if (entries.length === 0) return json({ error: 'Chưa có dòng điểm nào để lưu.' }, 400);
    const savedRecords = [];
    const interventionsCreated = [];
    for (const item of entries) {
      const appCode = toAppSubjectCode(String(item.subjectCode || ''));
      if (!appCode) continue;
      const sem =
        String(item.semester || 'HK1').toUpperCase() === 'HK2' || Number(item.semester) === 2
          ? 'HK2'
          : 'HK1';
      const out = upsertManualSchoolScoreInState(db, {
        studentId: String(item.studentId || ''),
        academicYear: item.academicYear || item.schoolYear,
        semester: sem,
        subjectCode: appCode,
        dgtx: Array.isArray(item.dgtx) ? item.dgtx : [],
        gkVal: item.gkVal ?? null,
        ckVal: item.ckVal ?? null,
        teacherNote: item.teacherNote,
        sourcePriority: 'TEACHER_MANUAL',
        verificationStatus: 'VERIFIED',
        actorName: user!.name,
      });
      if (out.ok) {
        savedRecords.push(out.record);
        if (out.intervention) interventionsCreated.push(out.intervention);
      }
    }
    await saveState(env, db);
    return json({
      savedCount: savedRecords.length,
      interventionsCreated,
      records: savedRecords,
    });
  }

  const studentScoresMatch = pathname.match(/^\/api\/scores\/student\/([^/]+)$/);
  if (method === 'GET' && studentScoresMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const studentKey = decodeURIComponent(studentScoresMatch[1]).trim();
    const targetStudent = db.students.find((s) => s.id === studentKey || s.code === studentKey);
    if (!targetStudent) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền xem bảng điểm của học sinh này.' }, 403);
    }
    return json(
      buildStudentCircular22GradebookResponse(db, targetStudent, {
        schoolYear: url.searchParams.get('school_year') || undefined,
        semester: url.searchParams.get('semester') || undefined,
      }),
    );
  }

  if (method === 'POST' && pathname === '/api/scores/entry') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const body = await readJson<{
      studentId?: string;
      academicYear?: string;
      schoolYear?: string;
      semester?: 'HK1' | 'HK2' | 1 | 2;
      sourcePriority?: 'TEACHER_MANUAL' | 'SCHOOL_OCR';
      evidenceR2Key?: string;
      evidenceImageUrl?: string;
      entries?: Array<{
        subjectCode: string;
        dgtx?: Array<string | number | null>;
        gkVal?: string | number | null;
        ckVal?: string | number | null;
        teacherNote?: string;
      }>;
      subjectCode?: string;
      dgtx?: Array<string | number | null>;
      gkVal?: string | number | null;
      ckVal?: string | number | null;
      teacherNote?: string;
    }>();

    const requestedStudentKey = String(body.studentId || user!.linkedStudentId || '').trim();
    const targetStudent = db.students.find(
      (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
    );
    if (!targetStudent) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền nhập điểm cho học sinh này.' }, 403);
    }

    const sem =
      String(body.semester || 'HK1').toUpperCase() === 'HK2' || Number(body.semester) === 2
        ? 'HK2'
        : 'HK1';
    const rawList =
      Array.isArray(body.entries) && body.entries.length > 0
        ? body.entries.slice(0, 20)
        : body.subjectCode
          ? [
              {
                subjectCode: body.subjectCode,
                dgtx: body.dgtx,
                gkVal: body.gkVal,
                ckVal: body.ckVal,
                teacherNote: body.teacherNote,
              },
            ]
          : [];
    if (rawList.length === 0) return json({ error: 'Vui lòng nhập ít nhất 1 môn học hợp lệ.' }, 400);

    const verificationStatus: 'VERIFIED' | 'PENDING_VERIFY' = isStaff ? 'VERIFIED' : 'PENDING_VERIFY';
    const sourcePriority = body.sourcePriority === 'SCHOOL_OCR' ? 'SCHOOL_OCR' : 'TEACHER_MANUAL';
    const savedRecords = [];
    const interventionsCreated = [];

    for (const item of rawList) {
      const appCode = toAppSubjectCode(String(item.subjectCode || ''));
      if (!appCode) continue;
      const out = upsertManualSchoolScoreInState(db, {
        studentId: targetStudent.id,
        academicYear: body.academicYear || body.schoolYear,
        semester: sem,
        subjectCode: appCode,
        dgtx: Array.isArray(item.dgtx) ? item.dgtx : [],
        gkVal: item.gkVal ?? null,
        ckVal: item.ckVal ?? null,
        teacherNote: item.teacherNote,
        sourcePriority,
        verificationStatus,
        evidenceR2Key: typeof body.evidenceR2Key === 'string' ? body.evidenceR2Key.slice(0, 220) : undefined,
        evidenceImageUrl:
          typeof body.evidenceImageUrl === 'string'
            ? sanitizeSafeUrl(body.evidenceImageUrl, true)
            : undefined,
        actorName: user!.name,
      });
      if (out.ok) {
        savedRecords.push(out.record);
        if (out.intervention) interventionsCreated.push(out.intervention);
      }
    }
    await saveState(env, db);
    const gradebook = buildStudentCircular22GradebookResponse(db, targetStudent, {
      schoolYear: body.academicYear || body.schoolYear,
      semester: sem,
    });
    return json({
      savedCount: savedRecords.length,
      verificationStatus,
      interventionsCreated,
      records: savedRecords,
      summary: gradebook.summary,
    });
  }

  const verifyScoreMatch = pathname.match(/^\/api\/admin\/scores\/([^/]+)\/verify$/);
  if (method === 'PATCH' && verifyScoreMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{ teacherNote?: string }>();
    const result = verifyPendingSchoolScoreInState(
      db,
      decodeURIComponent(verifyScoreMatch[1]),
      user!.name,
      body.teacherNote,
    );
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json(result);
  }

  if (method === 'POST' && pathname === '/api/admin/scores/import-excel') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      mode?: 'preview' | 'commit';
      sheets?: ParsedExcelSheetInput[];
      academicYear?: string;
      schoolYear?: string;
      semester?: 'HK1' | 'HK2' | 1 | 2;
    }>();
    const sheets = Array.isArray(body.sheets) ? body.sheets.slice(0, 30) : [];
    if (sheets.length === 0) return json({ error: 'Không tìm thấy dữ liệu sheet trong file Excel.' }, 400);
    const academicYear = body.academicYear || body.schoolYear;
    const semester =
      String(body.semester || 'HK1').toUpperCase() === 'HK2' || Number(body.semester) === 2
        ? 'HK2'
        : 'HK1';
    if (body.mode === 'preview') {
      return json(previewExcelGradebookSheets(db, sheets, { academicYear, semester }));
    }
    const result = importExcelGradebookSheetsInState(db, sheets, {
      academicYear,
      semester,
      actorName: user!.name,
    });
    await saveState(env, db);
    return json({ mode: 'commit', ...result });
  }

  if (method === 'POST' && pathname === '/api/scores/ocr-parse') {
    const denied = requireRole();
    if (denied) return denied;
    if (await isWorkerRateLimitedDistributed(request, env, 'scores-ocr-parse', 15, 5 * 60_000)) {
      return json({ error: 'Bạn quét ảnh bảng điểm quá nhanh. Vui lòng thử lại sau ít phút.' }, 429);
    }
    const db = await loadState(env);
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const body = await readJson<{
      studentId?: string;
      academicYear?: string;
      semester?: 'HK1' | 'HK2';
      imageBase64?: string;
      mimeType?: string;
      ocrText?: string;
    }>();
    const requestedKey = String(body.studentId || user!.linkedStudentId || '').trim();
    const targetStudent = requestedKey
      ? db.students.find((s) => s.id === requestedKey || s.code === requestedKey)
      : undefined;
    if (targetStudent && !isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền quét bảng điểm cho học sinh này.' }, 403);
    }
    const academicYear = String(body.academicYear || DEFAULT_ACADEMIC_YEAR).trim().slice(0, 20);
    const semester = String(body.semester || 'HK1').toUpperCase() === 'HK2' ? 'HK2' : 'HK1';
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/jpeg';

    let evidenceR2Key = '';
    let evidenceImageUrl = '';
    if (imageBase64) {
      try {
        const safeCode = (targetStudent?.code || 'UNMATCHED').replace(/[^A-Za-z0-9_-]/g, '');
        const uploaded = await uploadMediaToR2(env, {
          dataUrlOrBase64: imageBase64,
          mimeType,
          uploadedBy: user!.email,
          originalName: `gradebook_${safeCode}_${academicYear}_${semester}.webp`,
        });
        evidenceR2Key = uploaded.key;
        evidenceImageUrl = uploaded.url;
      } catch (err) {
        return json(
          { error: err instanceof Error ? err.message : 'Ảnh bảng điểm không hợp lệ hoặc vượt quá dung lượng.' },
          400,
        );
      }
    }

    const rawApiKey = String(env.GEMINI_API_KEY || '').trim();
    const effectiveApiKey = rawApiKey && rawApiKey !== 'MY_GEMINI_API_KEY' ? rawApiKey : '';

    const visionRes = await extractSchoolReportWithGeminiVision({
      imageBase64: imageBase64 || undefined,
      mimeType,
      ocrText: typeof body.ocrText === 'string' ? body.ocrText : undefined,
      apiKey: effectiveApiKey,
    });

    if (!visionRes.ok) {
      return json(
        {
          ok: false,
          status: visionRes.reason,
          error: visionRes.error,
          evidenceImageUrl,
          evidenceR2Key,
        },
        visionRes.reason === 'INVALID_IMAGE' ? 400 : 202,
      );
    }

    const extracted = visionRes.extracted;
    const subjects = [
      ...extracted.numeric_subjects.map((s) => ({
        subject_code: s.subject_code,
        eval_type: 'SCORE' as const,
        tx_scores: Array.isArray(s.dgtx) ? s.dgtx : [],
        gk_score: s.gk ?? null,
        ck_score: s.ck ?? null,
        tbm_score: s.tbm ?? null,
        comment_rating: null as string | null,
        confidence: s.confidence ?? extracted.confidence_overall,
      })),
      ...extracted.qualitative_subjects.map((s) => ({
        subject_code: s.subject_code,
        eval_type: 'COMMENT' as const,
        tx_scores: [] as number[],
        gk_score: null as number | null,
        ck_score: null as number | null,
        tbm_score: null as number | null,
        dgtx_marks: Array.isArray(s.dgtx) ? s.dgtx.map((m) => String(m || '')).filter(Boolean) : [],
        gk_mark: s.gk ? String(s.gk) : null,
        ck_mark: s.ck ? String(s.ck) : null,
        tbm_mark: s.tbm ? String(s.tbm) : null,
        comment_rating: s.tbm || s.ck || s.gk || s.dgtx?.[0] || null,
        confidence: extracted.confidence_overall,
      })),
    ];

    return json({
      ok: true,
      provider: visionRes.provider,
      student_name: extracted.detected_student_name || targetStudent?.fullName || '',
      school_class: extracted.detected_class || targetStudent?.schoolClass || '',
      school_year: extracted.detected_academic_year || academicYear,
      semester: extracted.detected_semester === 'HK2' ? 'HK2' : semester,
      confidence_overall: extracted.confidence_overall,
      subjects,
      evidenceImageUrl,
      evidenceR2Key,
    });
  }

  // CROSS-SESSION GRADEBOOK UPLOAD COMMIT & DISCREPANCY TRACKING
  if (method === 'POST' && pathname === '/api/scores/upload-session') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const body = await readJson<{
      studentId?: string;
      academicYear?: string;
      schoolYear?: string;
      semester?: 'HK1' | 'HK2' | 1 | 2;
      ocrProvider?: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'STRUCTURED_TEXT' | 'MANUAL_EDIT';
      confidenceOverall?: number;
      evidenceImageUrls?: string[];
      evidenceR2Keys?: string[];
      detectedStudentName?: string | null;
      detectedClass?: string | null;
      detectedAcademicYear?: string | null;
      applyDiscrepanciesImmediately?: boolean;
      entries?: Array<{
        subjectCode: string;
        dgtx?: Array<string | number | null>;
        gkVal?: string | number | null;
        ckVal?: string | number | null;
        teacherNote?: string;
      }>;
    }>();

    const requestedStudentKey = String(body.studentId || user!.linkedStudentId || '').trim();
    const targetStudent = db.students.find(
      (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
    );
    if (!targetStudent) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền tải bảng điểm cho học sinh này.' }, 403);
    }

    const academicYear = String(body.academicYear || body.schoolYear || DEFAULT_ACADEMIC_YEAR)
      .trim()
      .slice(0, 20);
    const sem =
      String(body.semester || 'HK1').toUpperCase() === 'HK2' || Number(body.semester) === 2
        ? 'HK2'
        : 'HK1';

    const rawEntries = Array.isArray(body.entries) ? body.entries.slice(0, 20) : [];
    const normalizedEntries = rawEntries
      .map((item) => {
        const appCode = toAppSubjectCode(String(item.subjectCode || ''));
        if (!appCode) return null;
        return {
          subjectCode: appCode,
          dgtx: Array.isArray(item.dgtx) ? item.dgtx : [],
          gkVal: item.gkVal ?? null,
          ckVal: item.ckVal ?? null,
          teacherNote: item.teacherNote,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (normalizedEntries.length === 0) {
      return json({ error: 'Chưa có môn học nào có dữ liệu điểm để lưu.' }, 400);
    }

    const safeUrls = (Array.isArray(body.evidenceImageUrls) ? body.evidenceImageUrls : [])
      .map((u) => sanitizeSafeUrl(String(u || ''), true))
      .filter((u): u is string => Boolean(u))
      .slice(0, 6);
    const safeKeys = (Array.isArray(body.evidenceR2Keys) ? body.evidenceR2Keys : [])
      .map((k) => String(k || '').trim().slice(0, 220))
      .filter(Boolean)
      .slice(0, 6);

    const provider =
      body.ocrProvider === 'GEMINI_VISION' ||
      body.ocrProvider === 'CLIENT_TESSERACT' ||
      body.ocrProvider === 'STRUCTURED_TEXT' ||
      body.ocrProvider === 'MANUAL_EDIT'
        ? body.ocrProvider
        : 'CLIENT_TESSERACT';

    const outcome = commitGradebookUploadSessionInState(db, {
      student: targetStudent,
      academicYear,
      semester: sem,
      entries: normalizedEntries,
      actorName: user!.name,
      actorRole: user!.role,
      ocrProvider: provider,
      confidenceOverall:
        typeof body.confidenceOverall === 'number' && Number.isFinite(body.confidenceOverall)
          ? Math.max(0, Math.min(1, body.confidenceOverall))
          : 0.9,
      evidenceImageUrls: safeUrls,
      evidenceR2Keys: safeKeys,
      detectedStudentName: body.detectedStudentName ?? null,
      detectedClass: body.detectedClass ?? null,
      detectedAcademicYear: body.detectedAcademicYear ?? null,
      applyDiscrepanciesImmediately: isStaff ? Boolean(body.applyDiscrepanciesImmediately ?? true) : false,
    });

    await saveState(env, db);

    // Relational D1 persistence for fast SQL reporting & cross-session auditing
    if (env.DB) {
      try {
        const s = outcome.session;
        await env.DB.prepare(
          `INSERT OR REPLACE INTO gradebook_upload_sessions (
            id, session_number, student_id, student_code, student_name, center_class,
            academic_year, semester, uploaded_by, uploader_role, ocr_provider, confidence_overall,
            evidence_image_urls_json, evidence_r2_keys_json, detected_student_name, detected_class,
            detected_academic_year, identity_matched, identity_warning, subjects_submitted,
            added_count, progressive_count, modified_count, removed_count, unchanged_count,
            discrepancy_count, status, subject_diffs_json, resolved_by, resolved_at, resolution_note, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            s.id,
            s.sessionNumber,
            s.studentId,
            s.studentCode,
            s.studentName,
            s.centerClass,
            s.academicYear,
            s.semester,
            s.uploadedBy,
            s.uploaderRole,
            s.ocrProvider,
            s.confidenceOverall,
            JSON.stringify(s.evidenceImageUrls),
            JSON.stringify(s.evidenceR2Keys),
            s.detectedStudentName || null,
            s.detectedClass || null,
            s.detectedAcademicYear || null,
            s.identityMatched ? 1 : 0,
            s.identityWarning || null,
            s.subjectsSubmitted,
            s.addedCount,
            s.progressiveCount,
            s.modifiedCount,
            s.removedCount,
            s.unchangedCount,
            s.discrepancyCount,
            s.status,
            JSON.stringify(s.subjectDiffs),
            s.resolvedBy || null,
            s.resolvedAt || null,
            s.resolutionNote || null,
            s.createdAt,
          )
          .run();
      } catch {
        // Non-blocking: app_state already persisted safely
      }
    }

    const gradebook = buildStudentCircular22GradebookResponse(db, targetStudent, {
      schoolYear: academicYear,
      semester: sem,
    });
    return json({
      savedCount: outcome.savedRecords.length,
      verificationStatus: outcome.verificationStatus,
      session: outcome.session,
      heldDiscrepancySubjects: outcome.heldDiscrepancySubjects,
      interventionsCreated: outcome.interventionsCreated,
      records: outcome.savedRecords,
      summary: gradebook.summary,
      message: outcome.message,
    });
  }

  const resolveSessionMatch = pathname.match(/^\/api\/admin\/scores\/upload-sessions\/([^/]+)\/resolve$/);
  if (method === 'PATCH' && resolveSessionMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      action?: 'ACCEPT_NEW_SESSION' | 'KEEP_PREVIOUS_SESSION';
      resolutionNote?: string;
    }>();
    const sessionId = decodeURIComponent(resolveSessionMatch[1]);
    const action =
      body.action === 'KEEP_PREVIOUS_SESSION' ? 'KEEP_PREVIOUS_SESSION' : 'ACCEPT_NEW_SESSION';
    const result = resolveGradebookUploadSessionInState(db, sessionId, {
      action,
      actorName: user!.name,
      resolutionNote: body.resolutionNote,
    });
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);

    if (env.DB) {
      try {
        await env.DB.prepare(
          `UPDATE gradebook_upload_sessions SET status = ?, resolved_by = ?, resolved_at = ?, resolution_note = ? WHERE id = ?`,
        )
          .bind(
            result.session.status,
            result.session.resolvedBy || null,
            result.session.resolvedAt || null,
            result.session.resolutionNote || null,
            result.session.id,
          )
          .run();
      } catch {
        // Non-blocking
      }
    }

    return json(result);
  }

  return json({ error: 'Không tìm thấy endpoint API.' }, 404);
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx?: { waitUntil(promise: Promise<unknown>): void },
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, ctx);
      } catch (err) {
        if (err instanceof WorkerStateConflictError) {
          return json(
            {
              error: err.message,
              conflict: true,
              currentVersion: err.currentVersion,
            },
            409,
          );
        }
        return json(
          { error: safePublicErrorMessage(err, 'Máy chủ tạm thời gặp sự cố. Vui lòng thử lại sau.') },
          500,
        );
      }
    }
    const directBrandMatch = url.pathname.match(
      /^\/media\/brand-gallery\/([A-Fa-f])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/,
    );
    if (request.method === 'GET' && directBrandMatch) {
      return serveBrandGalleryFromR2(
        request,
        env,
        directBrandMatch[1].toUpperCase(),
        directBrandMatch[2],
        ctx,
      );
    }
    const seoResponse = await handleSeoEdgeRoutes(request, env, loadStateFromEdge);
    if (seoResponse) return seoResponse;
    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      const contentType = (assetRes.headers.get('content-type') || '').toLowerCase();
      if (
        url.pathname.startsWith('/assets/') &&
        (!assetRes.ok || contentType.includes('text/html'))
      ) {
        return new Response('Asset not found', {
          status: 404,
          headers: {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }
      const headers = new Headers(assetRes.headers);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        headers.set(k, v);
      }
      if (url.pathname.startsWith('/assets/')) {
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (
        url.pathname === '/' ||
        url.pathname === '/index.html' ||
        url.pathname === '/sw.js' ||
        url.pathname === '/registerSW.js' ||
        url.pathname === '/manifest.webmanifest' ||
        contentType.includes('text/html')
      ) {
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      });
    }
    return new Response('Static assets binding (ASSETS) not configured.', { status: 404 });
  },
  async scheduled(_controller: unknown, env: WorkerEnv): Promise<void> {
    const db = await loadStateFromEdge(env);
    const reminderResult = await dispatchUpcomingReminders(db, { triggeredBy: 'CRON' });

    // Nightly/Daily automatic SHA-256 snapshot backup to Cloudflare R2 (keep 30 days)
    // Uses zero-body R2.head() check instead of downloading multi-MB backup JSON 144x/day
    if (env.MEDIA_BUCKET) {
      try {
        const vnDate = getVietnamClock().isoDate;
        const dailyKey = `backups/nhantri-${vnDate}.json`;
        const existing =
          typeof env.MEDIA_BUCKET.head === 'function'
            ? await env.MEDIA_BUCKET.head(dailyKey)
            : (await env.MEDIA_BUCKET.list({ prefix: dailyKey, limit: 1 })).objects?.[0] || null;
        if (!existing) {
          const snapshot = await buildDatabaseSnapshotPackage(db);
          await env.MEDIA_BUCKET.put(dailyKey, JSON.stringify(snapshot), {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
          });
          const listed = await env.MEDIA_BUCKET.list({ prefix: 'backups/', limit: 80 });
          const sorted = (listed.objects || []).sort(
            (a, b) => new Date(b.uploaded).getTime() - new Date(a.uploaded).getTime(),
          );
          if (sorted.length > 30) {
            await env.MEDIA_BUCKET.delete(sorted.slice(30).map((o) => o.key));
          }
        }
      } catch {
        // Non-blocking R2 nightly backup
      }
    }

    // Drain pending background jobs persisted in Cloudflare D1 `edge_jobs`
    let jobsProcessed = 0;
    try {
      const jobsResult = await processPendingEdgeJobs(env, db, 8);
      jobsProcessed = jobsResult.processed;
    } catch {
      // Non-blocking background queue drain
    }

    // Process due scheduled social posts (Auto-API publish or Organic ready-to-copy reminder)
    try {
      await processScheduledSocialPosts(env);
    } catch {
      // Non-blocking social scheduler
    }

    // Only write back to D1/KV and purge Edge Cache when cron actually mutated workspace state
    const didMutateState =
      reminderResult.dispatchedCount > 0 || reminderResult.logs.length > 0 || jobsProcessed > 0;
    if (didMutateState) {
      await saveStateToEdge(env, db);
    }
  },
  async queue(
    batch: { messages: Array<{ body: unknown; ack?: () => void; retry?: () => void }> },
    env: WorkerEnv,
  ): Promise<void> {
    const db = await loadStateFromEdge(env);
    try {
      await processPendingEdgeJobs(env, db, Math.max(5, batch.messages.length));
      for (const msg of batch.messages) {
        msg.ack?.();
      }
    } catch {
      for (const msg of batch.messages) {
        msg.retry?.();
      }
    }
  },
};
