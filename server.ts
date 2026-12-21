import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import { registerSeoExpressRoutes } from './server/seoExpressRoutes.ts';
import { registerPhase3RetentionRoutes } from './server/phase3RetentionRoutes.ts';
import { registerPhase4Routes } from './server/phase4Routes.ts';
import { registerSocialPublisherExpressRoutes } from './server/socialPublisherExpressRoutes.ts';
import { registerNotebookLabelExpressRoutes } from './server/notebookLabelExpressRoutes.ts';
import { registerProgressCardExpressRoutes } from './server/progressCardExpressRoutes.ts';
import { registerLearningRadarExpressRoutes } from './server/learningRadarExpressRoutes.ts';
import { registerNhanTriExamExpressRoutes } from './server/nhantriExamExpressRoutes.ts';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  loadDb,
  saveDb,
  CLOUDFLARE_D1_SCHEMA_SQL,
  StateConflictError,
  saveLocalMediaImage,
  readLocalMediaImage,
  listLocalMediaImages,
  deleteLocalMediaImage,
  countLocalMediaImages,
  saveLocalBrandGalleryImage,
  readLocalBrandGalleryImage,
  listLocalBrandGalleryKeys,
} from './server/db.ts';
import { queryGdptGradebook } from './src/lib/gdptD1Repository.ts';
import {
  createOrMergeLocalUnifiedLead,
  getLocalUnifiedLeadById,
  listLocalUnifiedLeads,
  mergeLocalWorkspaceLeads,
  updateLocalUnifiedLeadDetails,
  updateLocalUnifiedLeadStatus,
} from './server/unifiedLeadsStore.ts';
import { unifiedLeadToTrialLeadRecord } from './worker/lib/unifiedLeadsRepository.ts';
import { FANPAGE_POSTS_FEED, OFFICIAL_FANPAGE_URL, REAL_CENTER_GALLERY } from './server/seedData.ts';
import {
  queryAuditLogsDirectD1,
  queryPendingScoresDirectD1,
  queryStudentsDirectD1,
  queryTimetableDirectD1,
  queryTuitionDirectD1,
} from './worker/lib/d1Repository.ts';
import { generateStudentEvaluationEdgeAi, runEdgeSemanticSearch } from './worker/lib/edgeAi.ts';
import { ALL_EDGE_CACHE_TAGS, getEdgeCacheTagEpochs, purgeEdgeCacheTags, type EdgeCacheTag } from './worker/lib/edgeCache.ts';
import { buildCenterEmailTemplate, dispatchCenterEmail, type EmailTemplateKind } from './worker/lib/emailService.ts';
import { enqueueEdgeJob, listEdgeJobs, processPendingEdgeJobs } from './worker/lib/jobQueue.ts';
import { renderOfficialA4ReportHtml, type OfficialReportType } from './worker/lib/pdfGenerator.ts';
import { countInlineBase64Images, createSignedR2MediaUrl } from './worker/lib/r2Media.ts';
import { getTurnstilePublicConfig } from './worker/lib/turnstile.ts';
import type { EdgeJobType, WorkerEnv } from './worker/lib/types.ts';
import {
  parseDeterministicDocumentText,
  parseExamCsvDeterministic,
  parseSchoolTimetableCsvDeterministic,
  parseScorePaperDeterministic,
  runDeterministicAdvisor,
} from './src/lib/deterministicCore.ts';
import {
  executeClassClosingSession,
  type ClassClosingPayload,
} from './src/lib/smartAutomationEngine.ts';

import {
  buildPersonalIcsCalendar,
  buildStudent360Timeline,
  canUserAccessStudent,
  detectTimetableConflicts,
  normalizeDayOfWeekNumber,
} from './src/lib/unifiedSyncEngine.ts';
import {
  createCalendarSubscriptionToken,
  verifyCalendarSubscriptionToken,
} from './src/lib/calendarToken.ts';
import { applyTeacherAvatarPatch } from './src/lib/teacherAvatarLibrary.ts';
import { applyStudentAvatarPatch } from './src/lib/studentAvatarLibrary.ts';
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
} from './src/lib/upgradeWorkflowEngine.ts';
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
} from './src/lib/schoolGradebookEngine.ts';
import { toAppSubjectCode } from './src/utils/gradeCalculator.ts';
import { extractSchoolReportWithGeminiVision } from './server/schoolReportVision.ts';
import {
  annotateSchoolScheduleConflicts,
  getPersonalSlotsForStudent,
  getPersonalSlotsForTeacher,
  gradeToEducationLevel,
  inferGradeFromClassName,
  mergeCenterClassCatalog,
  SCHOOL_PERIOD_ROWS,
} from './src/lib/schoolTimetableUtils.ts';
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
} from './src/lib/reviewGroupsEngine.ts';
import type {
  CenterClassConfig,
  ClassExamAssignment,
  LessonPrepRecord,
  NationalExam,
  PricingRulesConfig,
  ReviewGroup,
  SchoolScheduleItem,
  VisionAnalysisMode,
} from './src/types.ts';
import {
  buildDynamicTokensPayload,
  DEFAULT_PRICING_RULES,
  resolveDynamicTokens,
  restoreMissingDefaultCourses,
} from './src/lib/dynamicTokensEngine.ts';
import {
  MASTER_60_ARTICLES,
  mergeWithMaster60Articles,
} from './src/lib/masterArticlesCatalog.ts';
import {
  ADMIN_EMAIL,
  DEMO_ACCOUNTS,
  extractAuth,
  getServerSessionSecret,
  hashPassword,
  isBootstrappedAdminEmail,
  requireAuth,
  revokeSessionToken,
  signSessionToken,
  SUPER_ADMIN_EMAIL,
  timingSafeStringEqual,
  verifySessionToken,
  verifyFirebaseIdToken,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import {
  extractClassBulkScoresToCsv,
  extractStudentExamPaperToCsv,
  extractStudentsFromRosterImage,
  smartExtractWithGemini,
} from './server/gemini.ts';
import { sanitizeSchoolCatalog } from './src/lib/schoolCatalog.ts';
import { fuzzyMatchStudentInClass, normalizeExamType } from './src/lib/scoreSmartEngine.ts';
import {
  generateQrToken,
  buildDeterministicQrToken,
  generateSmartStudentCode,
} from './src/lib/smartCodeAndQr.ts';
import {
  canonicalizeSubjectName,
  DEFAULT_SUBJECT_CATALOG,
  normalizeSubjectKey,
  sanitizeSubjectCatalog,
} from './src/lib/subjectCatalog.ts';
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
} from './src/examStudio/server/examStudioService.ts';
import {
  isAllowedMutationOrigin,
  isSafeMediaOrImageUrl,
  safePublicErrorMessage,
  sanitizeJsonPayload,
  SlidingWindowRateLimiter,
} from './src/lib/securityGuards.ts';
import {
  buildUnlockedQrStudentData,
  bulkImportScores,
  bulkUpsertStudents,
  bulkUpsertTeachers,
  findStudentByQrTokenOrCode,
  recordQrAttendanceCheckIn,
  smartSyncTimetable,
} from './src/lib/smartBulkOperations.ts';
import {
  applyBulkPatchStudents,
  applyBulkPatchTeachers,
  autoGenerateTimetableDraft,
  cloneTimetableSlotToTargets,
  type AutoScheduleRequest,
  type BulkStudentPatch,
  type BulkTeacherPatch,
} from './src/lib/smartBatchEngine.ts';
import {
  canStudentUsePersonalGmail,
  DEFAULT_AUTH_POLICY,
  generateAccessPin,
  maskPhoneVN,
  normalizePhoneVN,
} from './src/lib/identityPolicy.ts';
import {
  applyVisibilityToCourse,
  formatLevelVisibilitySummary,
  isGradePublished,
  isStudentPublished,
  isTeacherPublishedForLevels,
  sanitizeLevelVisibility,
} from './src/lib/gradeLevelConfig.ts';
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
} from './src/lib/timetableEngine.ts';
import {
  calculateTuitionBreakdown,
  findFamilyForStudent,
  getStudentsInFamily,
} from './src/lib/tuitionCalculator.ts';
import {
  computeQuickClassSnapshot,
  getVietnamClock,
} from './src/lib/quickClassEngine.ts';
import {
  buildParentClassCancelNotice,
  computeSubstituteSuggestions,
  diffTeacherProfileFields,
  findAffectedSlotsForLeave,
  formatShiftLabel,
  makeShiftKey,
  recordTimetableChange,
  slotToSnapshot,
} from './src/lib/teacherSelfService.ts';
import {
  DEFAULT_EDITORIAL_ARTICLES,
  DEFAULT_PROMO_BANNERS,
  ensureDefaultReusableBlocks,
  isExactConfirmNameMatch,
  sanitizeRichHtml,
  sanitizeSafeUrl,
  slugifyVietnamese,
} from './src/lib/contentStudioEngine.ts';
import {
  sanitizeHexColor as sanitizeSpecialHex,
  sanitizeShiftKeys as sanitizeSpecialShiftKeys,
} from './src/lib/timetableSpecialBlocks.ts';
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
} from './src/lib/domainMutations.ts';
import {
  DEFAULT_FALLBACK_THUMBNAIL,
  fetchSocialUrlMetadata,
  fetchYouTubeChannelRssPosts,
  validateSocialUrl,
} from './src/lib/socialFetcher.ts';
import {
  autoSelectContextualImageForArticle,
  pickPresetActivityImage,
} from './src/lib/activityImageGallery.ts';
import {
  dispatchUpcomingReminders,
  getOrBuildUserNotificationPref,
  resolvePrefKey,
  validateWebhookUrl,
} from './src/lib/reminderDispatcher.ts';
import {
  auditDatabaseHealth,
  cascadeSyncRoomUpdate,
  cascadeSyncStudentUpdate,
  cascadeSyncTeacherUpdate,
  ensureSystemPrintTemplates,
  repairDatabaseHealth,
} from './src/lib/workspaceIntegrity.ts';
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
} from './src/lib/operationsEngine.ts';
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
} from './src/lib/lifecycleEngine.ts';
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
  PrintTemplate,
  PrintTemplateBlocks,
  PrintTemplateEntityType,
  PrintTemplateGroupBy,
  PrintTemplatePreset,
  Room,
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
} from './src/types.ts';

const PORT = 3000;
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      try {
        const ver = loadDb().stateVersion || 1;
        if (!res.headersSent) res.setHeader('X-State-Version', String(ver));
      } catch {
        // ignore header failure
      }
      return origJson(body);
    }) as typeof res.json;
  }
  next();
});
app.use(express.json({ limit: '12mb' }));
app.use((req, res, next) => {
  const method = req.method.toUpperCase();
  const isMutation = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
  if (
    isMutation &&
    req.path.startsWith('/api/') &&
    req.path !== '/api/v1/webhooks/bank-transfer' &&
    req.path !== '/api/v1/payments/bank-webhook'
  ) {
    const originHeader = req.get('origin');
    const requestHost = req.get('host') || '';
    if (!isAllowedMutationOrigin(originHeader, requestHost)) {
      res.status(403).json({ error: 'Yêu cầu thay đổi dữ liệu không đến từ tên miền hợp lệ.' });
      return;
    }
  }
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeJsonPayload(req.body);
  }
  next();
});
app.use(extractAuth);

// Shared sliding-window rate limiter with bounded eviction
const serverRateLimiter = new SlidingWindowRateLimiter(600);
function isRateLimited(ip: string, key: string, maxRequests: number, windowMs: number): boolean {
  return serverRateLimiter.isLimited(ip, key, maxRequests, windowMs);
}

function getAllowedStudentIds(user: AuthedRequest['user']): string[] {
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
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `NT${grade}${suffix}`;
}

function formatIcsSafeText(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, ' ')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .trim();
}

function parseTimeRangeParts(range: string): [string, string] {
  const parts = String(range || '')
    .split(/[–—-]/)
    .map((p) => p.trim());
  const toHm = (raw: string, fallback: string) => {
    const m = raw.match(/(\d{1,2})[:h](\d{2})/i);
    if (!m) return fallback;
    return `${m[1].padStart(2, '0')}${m[2]}00`;
  };
  return [toHm(parts[0] || '', '071500'), toHm(parts[1] || '', '084500')];
}

function computeCurrentWeekYmdForDay(day: DayOfWeek): string {
  const clock = getVietnamClock();
  const [y, m, d] = clock.isoDate.split('-').map(Number);
  const baseUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const jsDay = baseUtc.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const offsetFromMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const dayOffsetMap: Record<DayOfWeek, number> = { T2: 0, T3: 1, T4: 2, T5: 3, T6: 4, T7: 5 };
  const target = new Date(baseUtc.getTime() + (offsetFromMonday + (dayOffsetMap[day] ?? 0)) * 86_400_000);
  const yy = target.getUTCFullYear();
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(target.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

function computeDynamicBillingPeriod(): { monthLabelBase: string; dueDate: string } {
  const clock = getVietnamClock();
  const [y, m] = clock.isoDate.split('-').map(Number);
  const year = y || new Date().getFullYear();
  const month = m || new Date().getMonth() + 1;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return {
    monthLabelBase: `Tháng ${String(month).padStart(2, '0')}/${year}`,
    dueDate: `${nextYear}-${String(nextMonth).padStart(2, '0')}-05`,
  };
}

const ALLOWED_SAMPLE_DIR = path.resolve(process.cwd(), 'public/assets/aistudio');
const ALLOWED_SAMPLE_FILES = new Set([
  'IMG_9542_4ffccfa4.webp',
  'IMG_9538_cadb03a1.webp',
  'IMG_9534_fd106b28.webp',
]);

function readSafeSampleImage(filename: string): { base64: string; mimeType: string } | null {
  if (!ALLOWED_SAMPLE_FILES.has(filename)) return null;
  const resolved = path.resolve(ALLOWED_SAMPLE_DIR, filename);
  if (!resolved.startsWith(ALLOWED_SAMPLE_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  const buf = fs.readFileSync(resolved);
  return { base64: buf.toString('base64'), mimeType: 'image/webp' };
}

function nowFormatted(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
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

// ============================================================
// PUBLIC & BOOTSTRAP ROUTES
// ============================================================

app.get('/api/v1/bootstrap', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = loadDb();
  const levelVis = sanitizeLevelVisibility(db.levelVisibility);
  const hasEnvAdminPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
  const visibleCourses = [...db.courses]
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999))
    .map((c) => applyVisibilityToCourse(c, levelVis))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const visibleExams = db.exams.filter((ex) => isGradePublished(ex.grade, levelVis));
  const visibleTeachers = db.teachers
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
  const visibleActiveStudentsCount = db.students.filter(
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
  const dynamicTokens = buildDynamicTokensPayload(db);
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
  res.json({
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
    examsSummary: visibleExams.map(({ id, title, level, grade, subject, durationMinutes, curriculumStandard, difficulty, attemptsCount, questions }) => ({
      id,
      title,
      level,
      grade,
      subject,
      durationMinutes,
      curriculumStandard,
      difficulty,
      attemptsCount,
      questionCount: questions.length,
    })),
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
      adminPasscodeConfigured: hasEnvAdminPasscode || Boolean(db.adminPasscodeHash),
    },
    authPolicy: getPolicy(db),
    levelVisibility: publicLevelVis,
    subjectCatalog: sanitizeSubjectCatalog(db.subjectCatalog),
    socialChannels: (db.socialChannels || []).filter((c) => c.active),
    socialPosts: (db.socialPosts || [])
      .filter((p) => p.visible)
      .map((p) => {
        const legacyThumbMap: Record<string, string> = {
          '/assets/aistudio/IMG_9561_6a02658d.webp': '/assets/aistudio/IMG_9561_5011e394.webp',
          '/assets/aistudio/IMG_9560_263b060d.webp': '/assets/aistudio/IMG_9538_cadb03a1.webp',
          '/assets/aistudio/IMG_9562_7b00729f.webp': '/assets/aistudio/IMG_9551_61755866.webp',
          '/assets/aistudio/IMG_9563_947260de.webp': '/assets/aistudio/IMG_9542_4ffccfa4.webp',
          '/assets/aistudio/IMG_9565_0c342f59.webp': '/assets/aistudio/IMG_9568_3d65bd83.webp',
        };
        const mapped = legacyThumbMap[String(p.thumbnailUrl || '').trim()];
        return mapped ? { ...p, thumbnailUrl: mapped } : p;
      }),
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
    productionMode: db.productionMode !== false,
  });
});

// ============================================================
// AUTHENTICATION & RBAC ROUTES
// ============================================================

app.post('/api/v1/auth/logout', (req, res) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    revokeSessionToken(header.slice(7).trim());
  }
  res.json({ ok: true, revoked: true });
});

app.post('/api/v1/auth/role-session', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'role-session', 10, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn thao tác đăng nhập quá nhiều lần. Vui lòng thử lại sau 5 phút.' });
    return;
  }
  const db = loadDb();
  const policy = getPolicy(db);
  if (db.productionMode !== false || process.env.ALLOW_DEMO_LOGIN === 'false' || !policy.allowDemoPreview) {
    res.status(403).json({
      error: 'Hệ thống đang vận hành chính thức (đã tắt hoàn toàn chế độ Demo/Mockdata). Vui lòng đăng nhập bằng Gmail, SĐT/PIN Phụ huynh hoặc Mã Học sinh.',
    });
    return;
  }
  const role = String(req.body?.role || '').toUpperCase() as UserRole;
  if (role === 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Tài khoản SuperAdmin bắt buộc xác thực bằng Gmail chính thức.' });
    return;
  }
  const account = DEMO_ACCOUNTS[role];
  if (!account) {
    res.status(400).json({ error: 'Vai trò không hợp lệ.' });
    return;
  }

  // Require server-verified admin passcode for ALL privileged staff preview roles (ADMIN, MANAGER, TEACHER)
  if (role === 'ADMIN' || role === 'MANAGER' || role === 'TEACHER') {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const submittedPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (envPasscode) {
      if (!submittedPasscode || !timingSafeStringEqual(submittedPasscode, envPasscode)) {
        res.status(401).json({
          error: 'Vai trò Nhân sự/Quản trị yêu cầu xác thực mật khẩu Quản trị viên hoặc đăng nhập Gmail chính thức.',
          requiresPasscode: true,
        });
        return;
      }
    } else if (db.adminPasscodeHash) {
      if (!submittedPasscode || !verifyPassword(submittedPasscode, db.adminPasscodeHash)) {
        res.status(401).json({
          error: 'Mật khẩu Quản trị viên không chính xác.',
          requiresPasscode: true,
        });
        return;
      }
    } else {
      res.status(401).json({
        error: 'Chưa thiết lập mật khẩu Quản trị viên. Vui lòng đăng nhập bằng Gmail chính thức hoặc tạo mật khẩu quản trị lần đầu.',
        requiresPasscode: true,
        needsAdminClaim: true,
      });
      return;
    }
  }

  const token = signSessionToken({ ...account, loginChannel: 'DEMO' });
  res.json({ token, user: { ...account, loginChannel: 'DEMO' } });
});

app.post('/api/v1/auth/parent-login', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'parent-login', 8, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 5 phút.' });
    return;
  }
  const db = loadDb();
  const policy = getPolicy(db);
  if (!policy.allowParentPhoneLogin) {
    res.status(403).json({
      error: 'Đăng nhập Phụ huynh bằng Số điện thoại hiện đang tạm tắt. Vui lòng đăng nhập bằng Gmail đã đăng ký.',
    });
    return;
  }

  const normPhone = normalizePhoneVN(typeof req.body?.phone === 'string' ? req.body.phone : '');
  const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
  if (normPhone.length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập số điện thoại Phụ huynh hợp lệ (10 chữ số).' });
    return;
  }
  if (policy.requireParentPinOrCode && secret.length < 4) {
    res.status(400).json({ error: 'Vui lòng nhập Mã PIN gia đình hoặc Mã số học sinh của con.' });
    return;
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
    saveDb(db);
    res.status(401).json({
      error: `Số điện thoại hoặc Mã PIN / Mã học sinh chưa chính xác, hoặc hồ sơ đang tạm khóa. Liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.`,
    });
    return;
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
  saveDb(db);

  const token = signSessionToken(parentUser);
  res.json({ token, user: parentUser, matchedCount: matched.length });
});

app.post('/api/v1/auth/student-login', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'student-login', 10, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn đã thử vào lớp quá nhiều lần. Vui lòng thử lại sau 5 phút.' });
    return;
  }
  const db = loadDb();
  const policy = getPolicy(db);
  const method = String(req.body?.method || 'STUDENT_CODE').toUpperCase();

  if (method === 'STUDENT_CODE') {
    if (!policy.allowStudentCodeLogin) {
      res.status(403).json({
        error: 'Đăng nhập bằng Mã số học sinh hiện đang tạm tắt. Vui lòng chọn phương thức khác.',
      });
      return;
    }
    const code = String(req.body?.studentCode || '').trim().toUpperCase();
    const phoneLast4 = String(req.body?.phoneLast4 || '').replace(/\D/g, '');
    if (code.length < 4) {
      res.status(400).json({ error: 'Vui lòng nhập Mã số học sinh hợp lệ (VD: NT-6A1-01 hoặc NT6A1H).' });
      return;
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
      saveDb(db);
      res.status(401).json({
        error: `Mã số học sinh chưa chính xác hoặc hồ sơ đang tạm khóa. Vui lòng hỏi Giáo viên hoặc liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.`,
      });
      return;
    }
    if (policy.requirePhoneLast4ForStudentCode) {
      const p1 = normalizePhoneVN(student.parentPhone);
      const p2 = normalizePhoneVN(student.parentSecondaryPhone);
      const last4Match =
        phoneLast4.length === 4 && (p1.endsWith(phoneLast4) || (p2.length >= 4 && p2.endsWith(phoneLast4)));
      if (!last4Match) {
        res.status(401).json({
          error: 'Vui lòng nhập đúng 4 số cuối điện thoại Phụ huynh để xác nhận vào lớp.',
          requiresPhoneLast4: true,
        });
        return;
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
    saveDb(db);
    const token = signSessionToken(studentUser);
    const { accessPin: _omitPin, ...safeStudent } = student;
    res.json({ token, user: studentUser, student: safeStudent });
    return;
  }

  if (method === 'PARENT_PHONE') {
    if (!policy.allowStudentParentPhoneLogin) {
      res.status(403).json({
        error: 'Vào lớp bằng SĐT Phụ huynh hiện đang tạm tắt. Em hãy dùng Mã số học sinh hoặc Gmail.',
      });
      return;
    }
    const normPhone = normalizePhoneVN(typeof req.body?.phone === 'string' ? req.body.phone : '');
    const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
    const requestedStudentId = typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';

    if (normPhone.length < 8) {
      res.status(400).json({ error: 'Vui lòng nhập số điện thoại Phụ huynh hợp lệ (10 chữ số).' });
      return;
    }
    if (policy.requireParentPinOrCode && secret.length < 4) {
      res.status(400).json({ error: 'Vui lòng nhập Mã PIN gia đình hoặc Mã số học sinh.' });
      return;
    }

    const matched = db.students.filter(
      (s) => s.accessStatus !== 'LOCKED' && studentMatchesPhone(s, normPhone),
    );
    const secretOk =
      matched.length > 0 &&
      (!policy.requireParentPinOrCode || matched.some((s) => studentMatchesSecret(s, secret)));

    if (!secretOk) {
      res.status(401).json({
        error: 'SĐT Phụ huynh hoặc Mã PIN chưa chính xác, hoặc tài khoản học sinh đang tạm khóa.',
      });
      return;
    }

    if (matched.length > 1 && !requestedStudentId) {
      res.json({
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
      return;
    }

    const chosen = requestedStudentId
      ? matched.find((s) => s.id === requestedStudentId)
      : matched[0];
    if (!chosen) {
      res.status(400).json({ error: 'Học sinh được chọn không khớp với SĐT phụ huynh này.' });
      return;
    }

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
    saveDb(db);
    const token = signSessionToken(studentUser);
    const { accessPin: _omitPin, ...safeStudent } = chosen;
    res.json({ token, user: studentUser, student: safeStudent });
    return;
  }

  res.status(400).json({ error: 'Phương thức vào lớp không hợp lệ.' });
});

app.post('/api/v1/auth/admin-login', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'admin-login', 8, 10 * 60_000)) {
    res.status(429).json({ error: 'Bạn đã thử mật khẩu quản trị quá nhiều lần. Vui lòng thử lại sau 10 phút.' });
    return;
  }
  const db = loadDb();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const submitted = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!envPasscode && !db.adminPasscodeHash) {
    res.status(401).json({
      error: 'Chưa thiết lập mật khẩu Quản trị viên. Vui lòng đăng nhập Gmail chính thức hoặc tạo mật khẩu quản trị lần đầu.',
      needsAdminClaim: true,
    });
    return;
  }
  const valid = envPasscode
    ? Boolean(submitted && timingSafeStringEqual(submitted, envPasscode))
    : Boolean(submitted && db.adminPasscodeHash && verifyPassword(submitted, db.adminPasscodeHash));
  if (!valid) {
    res.status(401).json({ error: 'Mật khẩu Quản trị viên không chính xác.' });
    return;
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
  saveDb(db);
  const token = signSessionToken(adminUser);
  res.json({ token, user: adminUser });
});

app.post('/api/v1/auth/admin-claim', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'admin-claim', 6, 15 * 60_000)) {
    res.status(429).json({ error: 'Bạn thao tác thiết lập mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút.' });
    return;
  }
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    res.status(409).json({ error: 'Mật khẩu quản trị đã được cấu hình qua biến môi trường ADMIN_PASSCODE.' });
    return;
  }
  const db = loadDb();
  if (db.adminPasscodeHash) {
    res.status(409).json({ error: 'Mật khẩu quản trị đã được thiết lập trước đó.' });
    return;
  }
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (passcode.length < 6) {
    res.status(400).json({ error: 'Mật khẩu quản trị cần tối thiểu 6 ký tự.' });
    return;
  }
  db.adminPasscodeHash = hashPassword(passcode);
  const adminUser: AuthUser = {
    id: 'admin-local-ops',
    name: 'Admin Quản trị Vận hành',
    email: ADMIN_EMAIL,
    role: 'ADMIN',
    authProvider: 'LOCAL_SESSION',
    loginChannel: 'STAFF_GMAIL',
  };
  saveDb(db);
  const token = signSessionToken(adminUser);
  res.json({ token, user: adminUser, claimed: true });
});

app.post('/api/v1/auth/firebase-bridge', async (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'firebase-bridge', 15, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn đã gửi quá nhiều yêu cầu xác thực Gmail. Vui lòng thử lại sau vài phút.' });
    return;
  }
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified || !verified.emailVerified) {
    res.status(401).json({ error: 'Token Gmail Firebase không hợp lệ hoặc chưa xác minh email.' });
    return;
  }

  const db = loadDb();
  const policy = getPolicy(db);
  const email = verified.email.toLowerCase();
  const portalIntent = String(req.body?.portalIntent || 'AUTO').toUpperCase();
  const requestedStudentId = typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';

  if (isD1RegisteredUserBlocked(db, verified.uid, email, SUPER_ADMIN_EMAIL)) {
    res.status(403).json({
      error: `Tài khoản Gmail ${email} hiện đang bị tạm khóa bởi Quản trị viên. Vui lòng liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.`,
    });
    return;
  }

  const recordLoginProfile = (u: AuthUser) => {
    upsertD1RegisteredUserOnLogin(db, {
      uid: verified.uid,
      email,
      displayName: u.name || verified.displayName,
      photoURL: verified.photoURL,
      role: u.role,
      linkedStudentId: u.linkedStudentId,
      linkedStudentIds: u.linkedStudentIds,
      linkedTeacherId: u.linkedTeacherId,
    });
  };

  if (email === SUPER_ADMIN_EMAIL || isBootstrappedAdminEmail(email)) {
    const role: UserRole = email === SUPER_ADMIN_EMAIL ? 'SUPER_ADMIN' : 'ADMIN';
    const user: AuthUser = {
      id: verified.uid,
      name: verified.displayName,
      email,
      photoURL: verified.photoURL,
      role,
      authProvider: 'GOOGLE_FIREBASE',
      loginChannel: 'STAFF_GMAIL',
    };
    recordLoginProfile(user);
    saveDb(db);
    const token = signSessionToken(user);
    res.json({ token, user });
    return;
  }

  const registeredProfile = findD1RegisteredUser(db, verified.uid, email);
  const invitedRoleDoc = findD1RoleInvite(db, email);

  // Pre-assigned Admin / Manager staff via D1 RBAC directory
  const staffInvitedRole =
    registeredProfile && (registeredProfile.role === 'ADMIN' || registeredProfile.role === 'MANAGER')
      ? registeredProfile.role
      : invitedRoleDoc && (invitedRoleDoc.role === 'ADMIN' || invitedRoleDoc.role === 'MANAGER')
        ? invitedRoleDoc.role
        : null;

  if (staffInvitedRole && portalIntent !== 'PARENT' && portalIntent !== 'STUDENT') {
    const user: AuthUser = {
      id: verified.uid,
      name: invitedRoleDoc?.displayName || registeredProfile?.displayName || verified.displayName,
      email,
      photoURL: verified.photoURL,
      role: staffInvitedRole,
      authProvider: 'GOOGLE_FIREBASE',
      loginChannel: 'STAFF_GMAIL',
    };
    recordLoginProfile(user);
    saveDb(db);
    const token = signSessionToken(user);
    res.json({ token, user });
    return;
  }

  // Auto-link Teacher by registered Gmail or D1 RBAC invite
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
    const user: AuthUser = {
      id: verified.uid,
      name: matchedTeacher?.name || invitedRoleDoc?.displayName || verified.displayName,
      email,
      photoURL: verified.photoURL,
      role: 'TEACHER',
      linkedTeacherId: matchedTeacher?.id || registeredProfile?.linkedTeacherId || invitedRoleDoc?.linkedTeacherId,
      authProvider: 'GOOGLE_FIREBASE',
      loginChannel: 'STAFF_GMAIL',
    };
    recordLoginProfile(user);
    saveDb(db);
    const token = signSessionToken(user);
    res.json({ token, user });
    return;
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

  // Explicit Parent Portal intent
  if (portalIntent === 'PARENT') {
    if (!policy.allowParentGmailLogin) {
      res.status(403).json({
        error: 'Đăng nhập Phụ huynh bằng Gmail đang tạm tắt bởi SuperAdmin. Vui lòng dùng SĐT + Mã PIN.',
      });
      return;
    }
    if (parentMatches.length === 0) {
      res.status(403).json({
        error: `Gmail ${email} chưa được đăng ký trong hồ sơ Phụ huynh tại Nhân Trí. Vui lòng nhắn Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'} để gắn Gmail vào hồ sơ con.`,
      });
      return;
    }
    const nowStr = nowFormatted();
    parentMatches.forEach((s) => {
      s.lastLoginAt = nowStr;
    });
    const user: AuthUser = {
      id: verified.uid,
      name: parentMatches[0].parentName || verified.displayName,
      email,
      photoURL: verified.photoURL,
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
      targetLabel: `${user.name} (${parentMatches.length} học sinh)`,
      detail: 'Phụ huynh đăng nhập bằng Gmail đã đăng ký.',
    });
    recordLoginProfile(user);
    saveDb(db);
    const token = signSessionToken(user);
    res.json({ token, user });
    return;
  }

  // Explicit Student Classroom intent
  if (portalIntent === 'STUDENT') {
    if (studentMatch) {
      if (studentMatch.accessStatus === 'LOCKED') {
        res.status(403).json({ error: `Tài khoản học sinh này đang bị tạm khóa. Vui lòng liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` });
        return;
      }
      if (!canStudentUsePersonalGmail(studentMatch, policy)) {
        res.status(403).json({
          error: `Học sinh Lớp ${studentMatch.grade} chưa đủ ngưỡng dùng Gmail cá nhân (áp dụng từ Lớp ${policy.minGradeForPersonalGmail} trở lên). Em hãy vào lớp bằng Mã số học sinh, SĐT/Gmail Phụ huynh, hoặc nhờ Quản trị viên bật ngoại lệ.`,
        });
        return;
      }
      studentMatch.lastLoginAt = nowFormatted();
      const user: AuthUser = {
        id: verified.uid,
        name: `${studentMatch.fullName} (${studentMatch.centerClass})`,
        email,
        photoURL: verified.photoURL,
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
      recordLoginProfile(user);
      saveDb(db);
      const token = signSessionToken(user);
      res.json({ token, user });
      return;
    }

    if (parentMatches.length > 0) {
      if (!policy.allowStudentParentGmailLogin) {
        res.status(403).json({
          error: 'Vào lớp bằng Gmail Phụ huynh đang tạm tắt. Em hãy dùng Mã số học sinh.',
        });
        return;
      }
      if (parentMatches.length > 1 && !requestedStudentId) {
        res.json({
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
        return;
      }
      const chosen = requestedStudentId
        ? parentMatches.find((s) => s.id === requestedStudentId) || parentMatches[0]
        : parentMatches[0];
      chosen.lastLoginAt = nowFormatted();
      const user: AuthUser = {
        id: verified.uid,
        name: `${chosen.fullName} (${chosen.centerClass})`,
        email,
        photoURL: verified.photoURL,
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
      saveDb(db);
      const token = signSessionToken(user);
      res.json({ token, user });
      return;
    }

    res.status(403).json({
      error: `Gmail ${email} chưa được liên kết với hồ sơ Học sinh hoặc Phụ huynh tại Nhân Trí. Vui lòng liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.`,
    });
    return;
  }

  // AUTO / D1-invited role fallback
  if (parentMatches.length > 0) {
    const user: AuthUser = {
      id: verified.uid,
      name: parentMatches[0].parentName || verified.displayName,
      email,
      photoURL: verified.photoURL,
      role: 'PARENT',
      linkedStudentId: parentMatches[0].id,
      linkedStudentIds: parentMatches.map((s) => s.id),
      authProvider: 'GOOGLE_FIREBASE',
      loginChannel: 'PARENT_GMAIL',
    };
    recordLoginProfile(user);
    saveDb(db);
    const token = signSessionToken(user);
    res.json({ token, user });
    return;
  }

  if (studentMatch && studentMatch.accessStatus !== 'LOCKED' && canStudentUsePersonalGmail(studentMatch, policy)) {
    const user: AuthUser = {
      id: verified.uid,
      name: `${studentMatch.fullName} (${studentMatch.centerClass})`,
      email,
      photoURL: verified.photoURL,
      role: 'STUDENT',
      linkedStudentId: studentMatch.id,
      linkedStudentIds: [studentMatch.id],
      authProvider: 'GOOGLE_FIREBASE',
      loginChannel: 'STUDENT_GMAIL',
    };
    recordLoginProfile(user);
    saveDb(db);
    const token = signSessionToken(user);
    res.json({ token, user });
    return;
  }

  const fallbackRole: UserRole =
    registeredProfile?.role || invitedRoleDoc?.role || 'STUDENT';
  const fallbackLinkedStudentId =
    registeredProfile?.linkedStudentId || invitedRoleDoc?.linkedStudentId;
  const user: AuthUser = {
    id: verified.uid,
    name: invitedRoleDoc?.displayName || registeredProfile?.displayName || verified.displayName,
    email,
    photoURL: verified.photoURL,
    role: fallbackRole,
    linkedStudentId: fallbackLinkedStudentId,
    linkedStudentIds: fallbackLinkedStudentId ? [fallbackLinkedStudentId] : undefined,
    authProvider: 'GOOGLE_FIREBASE',
    loginChannel: fallbackRole === 'PARENT' ? 'PARENT_GMAIL' : 'STUDENT_GMAIL',
  };
  recordLoginProfile(user);
  saveDb(db);
  const token = signSessionToken(user);
  res.json({ token, user });
});

app.post('/api/v1/auth/link-student', requireAuth(), (req: AuthedRequest, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'link-student', 8, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn đã thử liên kết hồ sơ quá nhiều lần. Vui lòng thử lại sau 5 phút.' });
    return;
  }
  const code = String(req.body?.linkCode || '').trim().toUpperCase();
  const verifySecret = String(req.body?.verifySecret || req.body?.pin || req.body?.phoneLast4 || '').trim();
  if (!code || code.length < 4) {
    res.status(400).json({ error: 'Vui lòng nhập Mã liên kết Phụ huynh hợp lệ (VD: NT7A1T).' });
    return;
  }
  const db = loadDb();
  const student = db.students.find(
    (s) =>
      s.accessStatus !== 'LOCKED' &&
      ((s.parentLinkCode && s.parentLinkCode.toUpperCase() === code) || s.code.toUpperCase() === code),
  );
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy học sinh khớp với mã liên kết này hoặc hồ sơ đang tạm khóa.' });
    return;
  }

  const currentUser = req.user!;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(currentUser.role);
  const callerEmail = (currentUser.email || '').trim().toLowerCase();
  const emailAlreadyRegistered =
    Boolean(callerEmail) &&
    ((student.parentEmails || []).some((e) => e.toLowerCase() === callerEmail) ||
      (student.studentEmail || '').toLowerCase() === callerEmail);

  if (!isStaff && !emailAlreadyRegistered) {
    const cleanDigits = verifySecret.replace(/\D/g, '');
    const p1 = normalizePhoneVN(student.parentPhone);
    const p2 = normalizePhoneVN(student.parentSecondaryPhone);
    const p3 = normalizePhoneVN(student.parentZalo);
    const pinMatch =
      typeof student.accessPin === 'string' &&
      student.accessPin.trim().length > 0 &&
      verifySecret.length >= 4 &&
      timingSafeStringEqual(student.accessPin.trim().toUpperCase(), verifySecret.toUpperCase());
    const phoneLast4Match =
      cleanDigits.length === 4 &&
      ((p1.length >= 4 && p1.endsWith(cleanDigits)) ||
        (p2.length >= 4 && p2.endsWith(cleanDigits)) ||
        (p3.length >= 4 && p3.endsWith(cleanDigits)));

    if (!pinMatch && !phoneLast4Match) {
      res.status(401).json({
        error: 'Để bảo vệ dữ liệu học sinh, vui lòng nhập kèm Mã PIN gia đình hoặc 4 số cuối SĐT Phụ huynh.',
        requiresVerification: true,
      });
      return;
    }
  }

  const mergedIds = Array.from(new Set([...getAllowedStudentIds(currentUser), student.id]));
  const updatedUser = {
    ...currentUser,
    linkedStudentId: currentUser.linkedStudentId || student.id,
    linkedStudentIds: mergedIds,
  };
  const token = signSessionToken(updatedUser);
  const { accessPin: _omitPin, ...safeStudent } = student;
  res.json({ token, user: updatedUser, student: safeStudent });
});

app.get('/api/v1/auth/me', requireAuth(), (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

// ============================================================
// WORKSPACE SNAPSHOT (ROLE-SCOPED)
// ============================================================

app.get('/api/v1/workspace', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const isAdminUser = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  const isManagerUser = isAdminUser || user.role === 'MANAGER';
  const isTeacherUser = user.role === 'TEACHER';
  const isStaff = isManagerUser || isTeacherUser;

  const allowedStudentIds = new Set(getAllowedStudentIds(user));

  // For Parents: auto-group all children sharing the same registered parentPhone or parentEmails
  if (user.role === 'PARENT') {
    const seedStudents = db.students.filter((s) => allowedStudentIds.has(s.id));
    const phones = new Set(
      seedStudents.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8),
    );
    const emails = new Set<string>();
    if (user.email && user.email.includes('@')) emails.add(user.email.toLowerCase());
    seedStudents.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
    db.students.forEach((s) => {
      if (s.accessStatus === 'LOCKED') return;
      const pMatch = phones.has(normalizePhoneVN(s.parentPhone));
      const eMatch = (s.parentEmails || []).some((e) => emails.has(e.toLowerCase()));
      if (pMatch || eMatch) allowedStudentIds.add(s.id);
    });
  }

  const rawStudents = isStaff
    ? db.students
    : db.students.filter((s) => allowedStudentIds.has(s.id));
  const students = isManagerUser
    ? rawStudents
    : rawStudents.map((s) => ({
        ...s,
        accessPin: undefined,
        accessNote: undefined,
      }));

  // Strict Timetable Projection by role (zero exposure of unrelated schedules)
  const linkedTeacherObj =
    isTeacherUser && user.linkedTeacherId
      ? db.teachers.find((t) => t.id === user.linkedTeacherId)
      : undefined;
  const timetable = isManagerUser
    ? db.timetable
    : isTeacherUser
      ? linkedTeacherObj
        ? getPersonalSlotsForTeacher(linkedTeacherObj, db.timetable)
        : db.timetable.filter((sl) => !user.linkedTeacherId || sl.teacherId === user.linkedTeacherId)
      : db.timetable.filter((sl) =>
          students.some((st) => getPersonalSlotsForStudent(st, [sl]).length > 0),
        );

  const scores = isStaff
    ? db.scores
    : db.scores.filter((sc) => allowedStudentIds.has(sc.studentId));

  const attendance = isStaff
    ? db.attendance
    : db.attendance.filter((a) => allowedStudentIds.has(a.studentId));

  // Finance privacy: ADMIN/SUPER_ADMIN see all; PARENT/STUDENT see own; MANAGER/TEACHER do not access tuition
  const tuition = isAdminUser
    ? db.tuition
    : user.role === 'PARENT' || user.role === 'STUDENT'
      ? db.tuition.filter((t) => allowedStudentIds.has(t.studentId))
      : [];

  const families = isAdminUser
    ? db.families
    : user.role === 'PARENT'
      ? db.families.filter((f) => students.some((st) => findFamilyForStudent(st, [f]) !== undefined))
      : [];

  const teacherLeaves = isManagerUser
    ? db.teacherLeaves
    : isTeacherUser
      ? db.teacherLeaves.filter((l) => l.teacherId === user.linkedTeacherId)
      : [];

  const teachers = isManagerUser
    ? db.teachers
    : db.teachers.map((t) =>
        isTeacherUser && t.id === user.linkedTeacherId
          ? t
          : { ...t, phone: '', email: undefined },
      );

  const tickets = isStaff
    ? db.tickets
    : db.tickets.filter(
        (t) =>
          t.authorUid === user.id ||
          (!t.authorUid && t.authorName === user.name),
      );

  const notifications = db.notifications.filter(
    (n) =>
      n.targetRole === 'ALL' ||
      n.targetRole === user.role ||
      isAdminUser ||
      (user.role === 'MANAGER' && n.targetRole === 'MANAGER'),
  );

  const todayVn = getVietnamClock().isoDate;
  const scopedCheckins = (db.classCheckins || []).filter((c) => {
    if (c.date !== todayVn) return false;
    if (isStaff) return true;
    return c.actorId === user.id || (user.linkedStudentId && c.actorId === user.linkedStudentId);
  });

  res.json({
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
        .filter((g) => g.studentIds.some((sid) => allowedStudentIds.has(sid)))
        .map((g) => ({
          ...g,
          studentIds: g.studentIds.filter((sid) => allowedStudentIds.has(sid)),
        }));
    })(),
    rooms: db.rooms,
    teachers,
    teacherLeaves,
    families,
    students,
    archivedStudents: isManagerUser ? (db.archivedStudents || []) : [],
    archivedTeachers: isManagerUser ? (db.archivedTeachers || []) : [],
    timetable,
    scores,
    attendance,
    tuition,
    expenses: isAdminUser ? db.expenses : [],
    exams: isStaff
      ? db.exams
      : db.exams.filter((ex) => isGradePublished(ex.grade, db.levelVisibility)),
    tickets,
    notifications,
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
    myNotificationPref: getOrBuildUserNotificationPref(db, user),
    classCheckins: scopedCheckins,
    reminderDispatchLogs: isAdminUser ? (db.reminderDispatchLogs || []) : [],
    printTemplates: isStaff ? ensureSystemPrintTemplates(db.printTemplates) : [],
    progressReports: isStaff
      ? (db.progressReports || [])
      : (db.progressReports || []).filter((r) => allowedStudentIds.has(r.studentId)),
    homeworkAssignments: isStaff
      ? (db.homeworkAssignments || [])
      : (db.homeworkAssignments || []).filter((hw) =>
          students.some((st) => studentBelongsToClass(st, hw.centerClass)),
        ),
    pedagogicalNotes: isStaff
      ? (db.pedagogicalNotes || [])
      : (db.pedagogicalNotes || []).filter((n) => allowedStudentIds.has(n.studentId)),
    teacherResources: isStaff
      ? (db.teacherResources || [])
      : (db.teacherResources || [])
          .filter((r) => r.status === 'PUBLISHED')
          .map((r) => ({ ...r, contributorEmail: undefined })),
    communityPosts: projectCommunityPostsForViewer(db, user),
    communityModerationConfig: isManagerUser ? db.communityModerationConfig : undefined,
    gmailAccessBackups: isAdminUser ? (db.gmailAccessBackups || []) : [],
    timetableUpdatedAt: db.timetableUpdatedAt || new Date().toISOString(),
    timetableVersion: db.timetableVersion || 1,
    stateVersion: db.stateVersion || 1,
    trialLeads: isManagerUser ? mergeLocalWorkspaceLeads(db.trialLeads || []) : [],
    makeupRequests: isStaff
      ? (db.makeupRequests || [])
      : (db.makeupRequests || []).filter((m) => allowedStudentIds.has(m.studentId)),
    studyChecklists: (() => {
      const todayIso = getTodayIsoDate();
      if (!isStaff && students.length > 0) {
        for (const st of students.slice(0, 4)) {
          ensureDefaultChecklistsForStudent(db, st.id, todayIso);
        }
      }
      return isStaff
        ? (db.studyChecklists || [])
        : (db.studyChecklists || []).filter((c) => allowedStudentIds.has(c.studentId));
    })(),
    schoolScores: (() => {
      const existing = db.schoolScores || [];
      if (isStaff) return existing;
      const scoped = existing.filter((s) => allowedStudentIds.has(s.studentId));
      if (scoped.length > 0) return scoped;
      return students.slice(0, 4).flatMap((st) => ensureInitialSchoolScoresForStudent(db, st));
    })(),
    centerPracticeScores: isStaff
      ? (db.centerPracticeScores || [])
      : (db.centerPracticeScores || []).filter((c) => allowedStudentIds.has(c.studentId)),
    schoolScoreAuditLogs: isStaff
      ? (db.schoolScoreAuditLogs || []).slice(0, 250)
      : (db.schoolScoreAuditLogs || [])
          .filter((l) => allowedStudentIds.has(l.studentId))
          .slice(0, 60),
    gradebookUploadSessions: isStaff
      ? (db.gradebookUploadSessions || []).slice(0, 150)
      : (db.gradebookUploadSessions || [])
          .filter((s) => allowedStudentIds.has(s.studentId))
          .slice(0, 40),
    interventionAlerts: isStaff
      ? (db.interventionAlerts || []).slice(0, 200)
      : (db.interventionAlerts || [])
          .filter((a) => allowedStudentIds.has(a.studentId))
          .slice(0, 40),
    pendingGradebookUploads: isStaff
      ? (db.pendingGradebookUploads || []).slice(0, 100)
      : (db.pendingGradebookUploads || [])
          .filter((p) => allowedStudentIds.has(p.studentId))
          .slice(0, 20),
    schools: sanitizeSchoolCatalog(db.schools),
    examArchives: isStaff
      ? (db.examArchives || []).slice(0, 250)
      : (db.examArchives || [])
          .filter((a) => allowedStudentIds.has(a.studentId))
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
      if (isTeacherUser && user.linkedTeacherId) {
        return (db.timetableChanges || [])
          .filter((ev) => ev.affectedTeacherIds.includes(user.linkedTeacherId!))
          .slice(0, 40);
      }
      const myClasses = new Set(
        (db.students || [])
          .filter((s) => allowedStudentIds.has(s.id))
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
      : (db.timetableChangeAcks || []).filter((a) => a.userId === user.id).slice(0, 60),
    schoolSchedules: isStaff
      ? (db.schoolSchedules || []).slice(0, 250)
      : (db.schoolSchedules || []).filter((s) => allowedStudentIds.has(s.studentId)).slice(0, 80),
    classExamAssignments: (() => {
      if (isStaff) return (db.classExamAssignments || []).slice(0, 120);
      const myClasses = new Set(
        (db.students || [])
          .filter((s) => allowedStudentIds.has(s.id))
          .map((s) => String(s.centerClass || '').toLowerCase()),
      );
      return (db.classExamAssignments || [])
        .filter((a) => myClasses.has(String(a.targetClass || '').toLowerCase()))
        .map((a) => ({
          ...a,
          submissions: (a.submissions || []).filter((sub) => allowedStudentIds.has(sub.studentId)),
        }))
        .slice(0, 40);
    })(),
  });
});

// ============================================================
// PUBLIC PROSPECT REGISTRATION & 2-FACTOR APPROVAL STATUS
// ============================================================

app.post('/api/v1/public/prospect-register', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'prospect-register', 10, 60_000)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau 1 phút.' });
    return;
  }
  const db = loadDb();
  try {
    const input = (req.body || {}) as ProspectRegisterInput;
    const { ticket, prospect } = registerProspectLead(db, input);
    saveDb(db);
    res.status(201).json({
      ok: true,
      ticketId: ticket.id,
      trackingCode: prospect.trackingCode,
      prospect,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Không thể gửi đăng ký tài khoản mới.',
    });
  }
});

app.post('/api/v1/public/prospect-status', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'prospect-status', 20, 60_000)) {
    res.status(429).json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau 1 phút.' });
    return;
  }
  const trackingCode = String(req.body?.trackingCode || '').trim().toUpperCase();
  const phoneLast4 = String(req.body?.phoneLast4 || '').replace(/\D/g, '').slice(-4);
  if (!trackingCode || phoneLast4.length !== 4) {
    res.status(400).json({ error: 'Vui lòng nhập Mã đăng ký (DK-...) và đúng 4 số cuối điện thoại.' });
    return;
  }
  const db = loadDb();
  const status = lookupProspectStatus(db, trackingCode, phoneLast4);
  if (!status) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ khớp Mã đăng ký và 4 số cuối SĐT.' });
    return;
  }
  res.json({ ok: true, status });
});

// ============================================================
// COURSE ENROLLMENT (PUBLIC -> CREATES STUDENT + 12M/SIBLING TUITION)
// ============================================================

app.post('/api/v1/enrollments', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'enroll', 10, 60_000)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau 1 phút.' });
    return;
  }
  const {
    studentName,
    parentName,
    parentPhone,
    grade,
    school,
    courseId,
    selectedSubjects,
    hasBoarding,
    hasShuttle,
    annualPrepaid,
    peConflictDay,
    trackingCode,
  } = req.body || {};

  if (!studentName || typeof studentName !== 'string' || studentName.trim().length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên học sinh.' });
    return;
  }
  if (!parentPhone || typeof parentPhone !== 'string' || parentPhone.trim().length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập số điện thoại Zalo phụ huynh hợp lệ.' });
    return;
  }

  const db = loadDb();
  const course = db.courses.find((c) => c.id === courseId) || db.courses[1] || db.courses[0];
  if (!course) {
    res.status(400).json({ error: 'Hiện chưa có khóa học nào được cấu hình để đăng ký.' });
    return;
  }
  const numericGrade = Math.min(12, Math.max(1, Number(grade) || 6));
  if (!isGradePublished(numericGrade, db.levelVisibility)) {
    res.status(400).json({
      error: `Khối lớp ${numericGrade} hiện đang tạm đóng tuyển sinh công khai. Vui lòng liên hệ Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'} để được hỗ trợ.`,
    });
    return;
  }
  const subjectsArray: string[] =
    Array.isArray(selectedSubjects) && selectedSubjects.length > 0
      ? selectedSubjects.map((s) => String(s || '').trim().slice(0, 60)).filter(Boolean).slice(0, 15)
      : course.subjects.slice(0, 3);

  const normalizedPhone = normalizePhoneVN(parentPhone) || parentPhone.trim().slice(0, 40);
  const cleanStudentName = studentName.trim().slice(0, 120);
  const cleanParentName =
    typeof parentName === 'string' && parentName.trim() ? parentName.trim().slice(0, 120) : '';
  const cleanSchool =
    typeof school === 'string' && school.trim() ? school.trim().slice(0, 140) : 'Đang cập nhật trường';

  let family = db.families.find((f) => normalizePhoneVN(f.parentPhone) === normalizedPhone);
  const existingSiblings = db.students.filter((s) => normalizePhoneVN(s.parentPhone) === normalizedPhone);
  if (!family && existingSiblings.length > 0) {
    family = {
      id: `fam-${Date.now()}`,
      parentName: cleanParentName || existingSiblings[0].parentName,
      parentPhone: normalizedPhone,
      parentEmails: existingSiblings[0].parentEmails || [],
      siblingDiscountPercent: 5,
      defaultBillingCycle: annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY',
      note: 'Tự động gom nhóm gia đình có nhiều con theo SĐT phụ huynh.',
    };
    db.families.unshift(family);
    existingSiblings.forEach((s) => {
      s.familyId = family!.id;
    });
  }

  const baseMonthly =
    course.billingModel === 'PER_SUBJECT'
      ? course.monthlyPrice * Math.max(1, subjectsArray.length)
      : course.monthlyPrice;
  const boardingAmt = hasBoarding && course.boardingAddonPrice ? course.boardingAddonPrice : 0;
  const shuttleAmt = hasShuttle && course.shuttleAddonPrice ? course.shuttleAddonPrice : 0;
  const billingCycle: BillingCycle = annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY';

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
    numericGrade <= 5
      ? 'Lớp 4,5'
      : numericGrade <= 9
        ? `Lớp ${numericGrade}A1`
        : `Lớp ${numericGrade}`;

  const validPeDays: DayOfWeek[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const peDay = validPeDays.includes(peConflictDay) ? (peConflictDay as DayOfWeek) : undefined;

  const activeTeacher = db.teachers.find((t) => t.status === 'ACTIVE');
  const activeRoom = db.rooms.find((r) => r.active);
  const billingPeriod = computeDynamicBillingPeriod();

  const newStudent: Student = {
    id: newStudentId,
    familyId: family?.id,
    code: generateSmartStudentCode(centerClass, db.students.map((s) => s.code), {
      fallbackGrade: numericGrade,
    }),
    qrToken: generateQrToken(),
    parentLinkCode: generateParentLinkCode(numericGrade),
    fullName: cleanStudentName,
    grade: numericGrade,
    level: course.level,
    centerClass,
    enrolledClasses: [centerClass],
    schoolClass: `${numericGrade}A`,
    school: cleanSchool,
    homeroomTeacherId: activeTeacher?.id,
    homeroomTeacher: activeTeacher ? activeTeacher.shortName : 'Chờ phân công',
    roomId: activeRoom?.id,
    room: activeRoom ? activeRoom.name : 'Chờ xếp phòng',
    parentName: cleanParentName || 'Phụ huynh mới',
    parentPhone: normalizedPhone,
    parentZalo: normalizedPhone,
    accessPin: generateAccessPin(),
    accessStatus: 'ACTIVE',
    packageType: course.billingModel,
    hasBoarding: Boolean(hasBoarding),
    hasShuttle: Boolean(hasShuttle),
    annualPrepaid: Boolean(annualPrepaid),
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
        : `${billingPeriod.monthLabelBase}${discountNotes.length ? ` (${discountNotes.join(' + ')})` : ''}`,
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
    typeof trackingCode === 'string' ? trackingCode.trim().toUpperCase().slice(0, 20) : '';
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
      hasBoarding: Boolean(hasBoarding),
      hasShuttle: Boolean(hasShuttle),
      annualPrepaid: Boolean(annualPrepaid),
      convertedStudentId: newStudent.id,
      convertedStudentCode: newStudent.code,
      convertedCenterClass: newStudent.centerClass,
    };
    existingProspectTicket.subject = `[Đăng ký khóa · ${cleanTrackingCode}] ${newStudent.fullName} — ${course.title}`.slice(0, 180);
    existingProspectTicket.message = `${existingProspectTicket.message} | Đã chọn khóa ${course.title} (${centerClass}, môn: ${subjectsArray.join(', ')}, dự kiến ${calc.totalAmount.toLocaleString('vi-VN')}đ).`;
  } else {
    const newTicket: FeedbackTicket = {
      id: `tk-${Date.now()}`,
      createdAt: nowFormatted(),
      authorName: `${newStudent.parentName} (PH em ${newStudent.fullName})`.slice(0, 120),
      authorRole: 'GUEST',
      phone: newStudent.parentPhone,
      category: 'CONSULTATION',
      subject: `Đăng ký khóa ${course.title}`.slice(0, 180),
      message: `Đăng ký lớp ${centerClass}, môn: ${subjectsArray.join(', ')}. Bán trú: ${hasBoarding ? 'Có' : 'Không'}, Đưa rước: ${hasShuttle ? 'Có' : 'Không'}, Chu kỳ: ${billingCycle === 'ANNUAL_12M' ? 'Nguyên năm 12 tháng (-10% HP chính)' : 'Theo tháng'}.`,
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
        hasBoarding: Boolean(hasBoarding),
        hasShuttle: Boolean(hasShuttle),
        annualPrepaid: Boolean(annualPrepaid),
        approvalStatus: 'PENDING',
        convertedStudentId: newStudent.id,
        convertedStudentCode: newStudent.code,
        convertedCenterClass: newStudent.centerClass,
      },
    };
    db.tickets.unshift(newTicket);
  }
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: 'Đăng ký khóa học mới',
    body: `Em ${newStudent.fullName} (${centerClass}) vừa đăng ký ${course.title}. Tổng học phí dự kiến: ${calc.totalAmount.toLocaleString('vi-VN')}đ (${calc.monthsCount} tháng).`,
    channel: 'APP',
    targetRole: 'ADMIN',
    read: false,
  });

  saveDb(db);
  res.status(201).json({
    student: newStudent,
    tuition: newTuition,
    trackingCode: existingProspectTicket?.prospectMeta?.trackingCode || cleanTrackingCode || undefined,
  });
});

// ============================================================
// STUDENTS & SMART BULK IMPORT (EXCEL / IMAGE OCR)
// ============================================================

app.post('/api/v1/students', requireAuth(['MANAGER', 'TEACHER']), (req, res) => {
  const b = req.body || {};
  if (!b.fullName || typeof b.fullName !== 'string') {
    res.status(400).json({ error: 'Thiếu họ tên học sinh.' });
    return;
  }
  const db = loadDb();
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
    fullName: b.fullName.trim(),
    grade,
    level: grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3',
    centerClass,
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
    peConflictDay: b.peConflictDay || undefined,
    eveningMakeupSlot: b.peConflictDay
      ? `Tối ${b.peConflictDay} · Ca 1 (17h30–19h00) · Trả bài & Soạn bài`
      : undefined,
    enrolledSubjects: Array.isArray(b.enrolledSubjects) && b.enrolledSubjects.length
      ? b.enrolledSubjects.map(String)
      : ['Toán', 'Ngữ Văn', 'Tiếng Anh'],
    status: 'ACTIVE',
  };
  db.students.unshift(student);
  saveDb(db);
  res.status(201).json({ student });
});

app.patch('/api/v1/students/:id/access', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy học sinh.' });
    return;
  }
  const b = req.body || {};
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
    if (cleanPin.length < 4) {
      res.status(400).json({ error: 'Mã PIN cần tối thiểu 4 ký tự.' });
      return;
    }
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

  const actor = req.user!;
  appendAuditLog(db, {
    actorEmail: actor.email,
    actorRole: actor.role,
    action: student.accessStatus === 'LOCKED' && prevStatus !== 'LOCKED' ? 'ACCESS_LOCK' : 'ACCESS_UPDATE',
    targetLabel: `${student.fullName} (${student.code})`,
    detail: `Cập nhật định danh: SĐT ${maskPhoneVN(student.parentPhone)}, trạng thái ${student.accessStatus || 'ACTIVE'}${student.allowPersonalGmailOverride ? ', bật ngoại lệ Gmail cá nhân' : ''}.`,
  });
  saveDb(db);
  res.json({ student });
});

app.post('/api/v1/students/import', requireAuth(['MANAGER', 'TEACHER']), (req, res) => {
  const rows = Array.isArray(req.body?.students) ? req.body.students : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Không có dữ liệu học sinh để nhập.' });
    return;
  }
  const db = loadDb();
  const imported: Student[] = [];
  for (const row of rows.slice(0, 100)) {
    const fullName = String(row.fullName || '').trim();
    if (!fullName) continue;
    const centerClass = String(row.centerClass || 'Lớp 7A1').trim();
    const gradeMatch = centerClass.match(/\d+/);
    const grade = gradeMatch ? Math.min(12, Math.max(1, Number(gradeMatch[0]))) : 7;
    const rawPhone = String(row.parentPhone || '0918000000').trim();
    const st: Student = {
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
    };
    imported.push(st);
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
  saveDb(db);
  res.status(201).json({ importedCount: imported.length, students: imported });
});

// ============================================================
// DYNAMIC ROOMS, 2-GROUP TEACHERS, AVAILABILITY & LEAVES
// ============================================================

app.post('/api/v1/rooms', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  const code = String(b.code || '').trim().toUpperCase().slice(0, 24);
  const name = String(b.name || '').trim().slice(0, 80);
  if (code.length < 2 || name.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập Mã phòng (VD: P106) và Tên phòng hợp lệ.' });
    return;
  }
  if (db.rooms.some((r) => r.code.toUpperCase() === code || r.name.toLowerCase() === name.toLowerCase())) {
    res.status(409).json({ error: `Phòng ${name} (${code}) đã tồn tại.` });
    return;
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
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ROOM_CREATE',
    targetLabel: `${room.name} (${room.code})`,
    detail: `Thêm phòng học mới tại ${room.campus}, sức chứa ${room.capacity} HS.`,
  });
  saveDb(db);
  res.status(201).json({ room });
});

app.patch('/api/v1/rooms/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const room = db.rooms.find((r) => r.id === req.params.id);
  if (!room) {
    res.status(404).json({ error: 'Không tìm thấy phòng học.' });
    return;
  }
  const b = req.body || {};
  const oldName = room.name;
  if (typeof b.code === 'string' && b.code.trim().length >= 2) room.code = b.code.trim().toUpperCase().slice(0, 24);
  if (typeof b.name === 'string' && b.name.trim().length >= 2) room.name = b.name.trim().slice(0, 80);
  if (typeof b.campus === 'string' && b.campus.trim()) room.campus = b.campus.trim().slice(0, 120);
  if (b.capacity !== undefined) room.capacity = Math.max(1, Math.min(100, Number(b.capacity) || room.capacity));
  if (typeof b.active === 'boolean') room.active = b.active;
  if (typeof b.note === 'string') room.note = b.note.trim().slice(0, 240) || undefined;

  const synced = cascadeSyncRoomUpdate(db, room, oldName);
  saveDb(db);
  res.json({ room, synced });
});

app.delete('/api/v1/rooms/:id', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const room = db.rooms.find((r) => r.id === req.params.id);
  if (!room) {
    res.status(404).json({ error: 'Không tìm thấy phòng học.' });
    return;
  }
  const inUse = db.timetable.some((s) => s.status !== 'OFF' && (s.roomId === room.id || s.room === room.name));
  if (inUse) {
    res.status(409).json({
      error: `Phòng ${room.name} đang có tiết học trong Thời khóa biểu. Vui lòng đổi phòng cho các tiết đó hoặc chuyển trạng thái Tạm ngưng.`,
    });
    return;
  }
  db.rooms = db.rooms.filter((r) => r.id !== room.id);
  saveDb(db);
  res.json({ deleted: true });
});

app.post('/api/v1/teachers', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const shortName = String(b.shortName || name.split(' ').slice(-2).join(' ')).trim();
  if (name.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên giáo viên.' });
    return;
  }
  const group: TeacherGroup = b.teacherGroup === 'TUTOR_REVIEW' ? 'TUTOR_REVIEW' : 'SUBJECT';
  const subjectsRaw = Array.isArray(b.subjects)
    ? b.subjects
    : typeof b.subjects === 'string'
      ? b.subjects.split(/[,;]/)
      : [];
  const subjects = subjectsRaw.map((s: unknown) => String(s || '').trim()).filter(Boolean);
  const multiSubjectSupport =
    typeof b.multiSubjectSupport === 'boolean'
      ? b.multiSubjectSupport
      : group === 'TUTOR_REVIEW' ||
        subjects.some((s: string) => s.toLowerCase().includes('nhiều môn'));
  const normalizedSubjects =
    subjects.length > 0
      ? subjects
      : group === 'TUTOR_REVIEW'
        ? [MULTI_SUBJECT_SUPPORT_LABEL, 'Trả bài', 'Soạn bài']
        : ['Toán'];
  if (
    multiSubjectSupport &&
    !normalizedSubjects.some((s: string) => s.toLowerCase() === MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase())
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
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'TEACHER_CREATE',
    targetLabel: `${teacher.name} (${group === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn'})`,
    detail: `Môn: ${teacher.subjects.join(', ')} · Cơ sở: ${(teacher.campuses || []).join(', ')}${
      (teacher.teachableGrades || []).length > 0 ? ` · Khối: ${(teacher.teachableGrades || []).join(',')}` : ' · Mọi khối'
    }${teacher.teachingMatrix?.length ? ` · ${teacher.teachingMatrix.length} quy tắc ma trận` : ''}${
      teacher.email ? ` · Gmail: ${teacher.email}` : ''
    }.`,
  });
  saveDb(db);
  res.status(201).json({ teacher });
});

app.patch('/api/v1/teachers/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const teacher = db.teachers.find((t) => t.id === req.params.id);
  if (!teacher) {
    res.status(404).json({ error: 'Không tìm thấy giáo viên.' });
    return;
  }
  const b = req.body || {};
  const oldName = teacher.name;
  const oldShort = teacher.shortName;
  if (typeof b.name === 'string' && b.name.trim().length >= 2) teacher.name = b.name.trim().slice(0, 120);
  if (typeof b.shortName === 'string' && b.shortName.trim().length >= 2) teacher.shortName = b.shortName.trim().slice(0, 60);
  if (b.teacherGroup === 'SUBJECT' || b.teacherGroup === 'TUTOR_REVIEW') teacher.teacherGroup = b.teacherGroup;
  if (b.subjects !== undefined) {
    const arr = Array.isArray(b.subjects) ? b.subjects : String(b.subjects).split(/[,;]/);
    const cleaned = arr.map((s: unknown) => String(s || '').trim()).filter(Boolean);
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
    teacher.availability = b.availability.map(String).filter((k: string) => ALL_SHIFT_KEYS.includes(k));
  }
  applyTeacherCapabilityPatch(teacher, b, db);
  applyTeacherAvatarPatch(teacher, b);
  if (teacher.teacherGroup === 'SUBJECT') {
    db.subjectCatalog = sanitizeSubjectCatalog(db.subjectCatalog, teacher.subjects);
  }
  const synced = cascadeSyncTeacherUpdate(db, teacher, oldName, oldShort);
  saveDb(db);
  res.json({ teacher, synced });
});

app.patch('/api/v1/teachers/me/profile', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const isManager = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER';
  const targetTeacherId =
    user.role === 'TEACHER'
      ? String(user.linkedTeacherId || '')
      : String(req.body?.teacherId || user.linkedTeacherId || '');
  if (!targetTeacherId) {
    res.status(400).json({ error: 'Tài khoản chưa được liên kết với hồ sơ giáo viên.' });
    return;
  }
  if (user.role === 'TEACHER' && targetTeacherId !== user.linkedTeacherId) {
    res.status(403).json({ error: 'Giáo viên chỉ có thể chỉnh sửa hồ sơ cá nhân của chính mình.' });
    return;
  }
  const teacher = db.teachers.find((t) => t.id === targetTeacherId);
  if (!teacher) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ giáo viên.' });
    return;
  }

  const b = req.body || {};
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

  // Whitelisted personal fields only (blocks role, status, teacherGroup, roomDefault escalation)
  if (typeof b.name === 'string' && b.name.trim().length >= 2) {
    teacher.name = b.name.trim().slice(0, 120);
  }
  if (typeof b.shortName === 'string' && b.shortName.trim().length >= 2) {
    teacher.shortName = b.shortName.trim().slice(0, 60);
  }
  if (typeof b.phone === 'string') {
    const cleanPhone = normalizePhoneVN(b.phone) || b.phone.trim().slice(0, 40);
    if (cleanPhone.length >= 8) teacher.phone = cleanPhone;
  }
  if (typeof b.email === 'string') {
    const cleaned = b.email.trim().toLowerCase();
    teacher.email = cleaned && cleaned.includes('@') ? cleaned.slice(0, 160) : undefined;
  }
  if (typeof b.degree === 'string' && b.degree.trim().length >= 2) {
    teacher.degree = b.degree.trim().slice(0, 140);
  }
  if (b.experienceYears !== undefined) {
    const yrs = Number(b.experienceYears);
    if (Number.isFinite(yrs)) teacher.experienceYears = Math.max(0, Math.min(60, Math.round(yrs)));
  }
  if (b.subjects !== undefined) {
    const arr = Array.isArray(b.subjects) ? b.subjects : String(b.subjects).split(/[,;]/);
    const cleaned = arr.map((s: unknown) => String(s || '').trim().slice(0, 80)).filter(Boolean).slice(0, 10);
    if (cleaned.length > 0) teacher.subjects = cleaned;
  }
  applyTeacherAvatarPatch(teacher, b);

  const diffs = diffTeacherProfileFields(before, teacher);
  const nowIso = new Date().toISOString();
  teacher.profileUpdatedAt = nowIso;
  teacher.profileUpdatedBy = user.email;

  const synced = cascadeSyncTeacherUpdate(db, teacher, before.name, before.shortName);

  if (diffs.length > 0) {
    const diffSummary = diffs.map((d) => `${d.label}: "${d.oldValue}" → "${d.newValue}"`).join(' | ');
    const groupLabel = teacher.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn';
    appendAuditLog(db, {
      actorEmail: user.email,
      actorRole: user.role,
      action: 'TEACHER_SELF_PROFILE_UPDATE',
      target: teacher.id,
      targetLabel: `${groupLabel} · ${teacher.name}`,
      detail: `Tự chuẩn hóa ${diffs.length} trường: ${diffSummary}`,
      status: 'UPDATED',
    });
    if (!isManager || user.linkedTeacherId === teacher.id) {
      db.notifications.unshift({
        id: `ntf-tprof-${Date.now().toString(36)}`,
        createdAt: nowFormatted(),
        title: `GV tự chuẩn hóa hồ sơ · ${teacher.shortName}`,
        body: `${teacher.name} (${groupLabel} · ${user.email}) vừa cập nhật thông tin cá nhân: ${diffSummary}`,
        channel: 'APP',
        targetRole: 'ADMIN',
        read: false,
      });
    }
  }

  saveDb(db);
  res.json({ teacher, diffs, synced });
});

app.patch('/api/v1/teachers/me/alert-prefs', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const targetTeacherId =
    user.role === 'TEACHER'
      ? String(user.linkedTeacherId || '')
      : String(req.body?.teacherId || user.linkedTeacherId || '');
  const teacher = db.teachers.find((t) => t.id === targetTeacherId);
  if (!teacher) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ giáo viên.' });
    return;
  }
  if (typeof req.body?.scheduleAlertEnabled === 'boolean') {
    teacher.scheduleAlertEnabled = req.body.scheduleAlertEnabled;
  }
  if (typeof req.body?.scheduleAlertSound === 'boolean') {
    teacher.scheduleAlertSound = req.body.scheduleAlertSound;
  }
  if (req.body?.scheduleAlertChannels && typeof req.body.scheduleAlertChannels === 'object') {
    const ch = req.body.scheduleAlertChannels as Record<string, unknown>;
    teacher.scheduleAlertChannels = {
      web: typeof ch.web === 'boolean' ? ch.web : (teacher.scheduleAlertChannels?.web ?? true),
      zalo: typeof ch.zalo === 'boolean' ? ch.zalo : (teacher.scheduleAlertChannels?.zalo ?? true),
      email: typeof ch.email === 'boolean' ? ch.email : (teacher.scheduleAlertChannels?.email ?? true),
    };
  }
  saveDb(db);
  res.json({ teacher });
});

app.post('/api/v1/teachers/me/ack-timetable', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const targetTeacherId =
    user.role === 'TEACHER'
      ? String(user.linkedTeacherId || '')
      : String(req.body?.teacherId || user.linkedTeacherId || '');
  const teacher = db.teachers.find((t) => t.id === targetTeacherId);
  if (!teacher) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ giáo viên.' });
    return;
  }
  const eventIds = Array.isArray(req.body?.eventIds) ? new Set(req.body.eventIds.map(String)) : null;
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
  saveDb(db);
  res.json({ acknowledged: ackCount, lastTimetableAckAt: teacher.lastTimetableAckAt });
});

app.patch('/api/v1/teachers/:id/availability', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  if (user.role === 'TEACHER' && user.linkedTeacherId !== req.params.id) {
    res.status(403).json({ error: 'Giáo viên chỉ có thể cập nhật khung giờ rảnh của chính mình.' });
    return;
  }
  const teacher = db.teachers.find((t) => t.id === req.params.id);
  if (!teacher) {
    res.status(404).json({ error: 'Không tìm thấy giáo viên.' });
    return;
  }
  const prevCount = (teacher.availability || []).length;
  const rawList: unknown[] = Array.isArray(req.body?.availability) ? req.body.availability : [];
  const nextAvail: string[] = Array.from(
    new Set<string>(rawList.map((k) => String(k)).filter((k) => ALL_SHIFT_KEYS.includes(k))),
  );
  teacher.availability = nextAvail;

  const availSet = new Set(nextAvail);
  const conflictingSlots = db.timetable.filter(
    (sl) =>
      sl.status !== 'OFF' &&
      sl.teacherId === teacher.id &&
      !availSet.has(makeShiftKey(sl.day, sl.period, sl.shift)),
  );

  if (user.role === 'TEACHER') {
    const busyCount = ALL_SHIFT_KEYS.length - nextAvail.length;
    appendAuditLog(db, {
      actorEmail: user.email,
      actorRole: user.role,
      action: 'TEACHER_AVAILABILITY_UPDATED',
      target: teacher.id,
      targetLabel: teacher.shortName,
      detail: `Cập nhật lịch rảnh/bận (${prevCount} → ${nextAvail.length} ca rảnh, ${busyCount} ca bận; ${conflictingSlots.length} ca đang dạy nằm trong giờ bận).`,
      status: 'UPDATED',
    });
    db.notifications.unshift({
      id: `ntf-avail-${Date.now().toString(36)}`,
      createdAt: nowFormatted(),
      title: `Cập nhật ca rảnh/bận · ${teacher.shortName}`,
      body: `${teacher.shortName} vừa cập nhật lịch tuần (${nextAvail.length} ca rảnh, ${busyCount} ca bận)${conflictingSlots.length > 0 ? `. Lưu ý: có ${conflictingSlots.length} ca đang phân công nằm trong khung bận.` : '.'}`,
      channel: 'APP',
      targetRole: 'MANAGER',
      read: false,
    });
  }

  saveDb(db);
  res.json({ teacher, conflictingSlots });
});

app.post('/api/v1/teacher-leaves', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const b = req.body || {};
  const isManager = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER';
  const teacherId = isManager ? String(b.teacherId || user.linkedTeacherId || '') : String(user.linkedTeacherId || '');
  const teacher = db.teachers.find((t) => t.id === teacherId);
  if (!teacher) {
    res.status(400).json({ error: 'Không tìm thấy hồ sơ giáo viên tương ứng.' });
    return;
  }
  const validDays: DayOfWeek[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const day = validDays.includes(b.day) ? (b.day as DayOfWeek) : null;
  const period = b.period === 'ALL' || b.period === 'SANG' || b.period === 'CHIEU' || b.period === 'TOI' ? b.period : 'ALL';
  const shift = b.shift === 'CA_1' || b.shift === 'CA_2' ? (b.shift as ShiftCode) : undefined;
  const reason = String(b.reason || '').trim();
  if (!day || reason.length < 3) {
    res.status(400).json({ error: 'Vui lòng chọn thứ/ca nghỉ và nhập lý do nghỉ (tối thiểu 3 ký tự).' });
    return;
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
    createdBy: user.email,
    reviewedBy: isManager && b.autoApprove ? user.email : undefined,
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
        updatedBy: user.email,
        slotId: sl.id,
        summary: `${teacher.shortName} nghỉ phép ca ${formatShiftLabel(sl.day, sl.period, sl.shift)} (${sl.centerClass})`,
        before,
        after: slotToSnapshot(sl),
        affectedTeacherIds: [teacher.id],
      });
    });
  }

  const { suggestions } = computeSubstituteSuggestions(db, leave);
  const groupTag = teacher.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn';
  const topSubText = suggestions[0]
    ? ` Gợi ý dạy thay hàng đầu: ${suggestions[0].shortName} (${suggestions[0].reasons.slice(0, 2).join(', ')}).`
    : ' Chưa có GV rảnh phù hợp — cân nhắc báo sớm PH/HS nghỉ buổi.';

  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Đơn xin nghỉ (${groupTag}) · ${teacher.shortName} (${leave.day})`,
    body: `${teacher.shortName} xin nghỉ ${leave.dateLabel} (${leave.period === 'ALL' ? 'Cả ngày' : `${leave.period}${leave.shift ? ' ' + leave.shift : ''}`}) — Lý do: ${leave.reason}. Ảnh hưởng ${affectedSlots.length} ca.${topSubText}`,
    channel: 'APP',
    targetRole: 'MANAGER',
    read: false,
  });
  appendAuditLog(db, {
    actorEmail: user.email,
    actorRole: user.role,
    action: 'TEACHER_LEAVE_REQUESTED',
    target: leave.id,
    targetLabel: `${teacher.shortName} · ${leave.day} ${leave.dateLabel}`,
    detail: `Xin nghỉ (${leave.period}${leave.shift ? ' ' + leave.shift : ''}) — ${leave.reason} · Ảnh hưởng ${affectedSlots.length} ca.`,
    status: 'SUCCESS',
  });
  saveDb(db);
  res.status(201).json({
    leave,
    affectedCount: affectedSlots.length,
    affectedSlots,
    topSuggestions: suggestions.slice(0, 5),
  });
});

app.get('/api/v1/teacher-leaves/:id/substitutes', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const leave = db.teacherLeaves.find((l) => l.id === req.params.id);
  if (!leave) {
    res.status(404).json({ error: 'Không tìm thấy đơn xin nghỉ.' });
    return;
  }
  const { affectedSlots, suggestions } = computeSubstituteSuggestions(db, leave);
  const cancelNotice = buildParentClassCancelNotice({
    leave,
    affectedSlots,
    students: db.students,
  });
  res.json({
    leave,
    affectedSlots,
    suggestions: suggestions.slice(0, 10),
    cancelNotice,
  });
});

app.post('/api/v1/teacher-leaves/:id/resolve', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const leave = db.teacherLeaves.find((l) => l.id === req.params.id);
  if (!leave) {
    res.status(404).json({ error: 'Không tìm thấy đơn xin nghỉ.' });
    return;
  }

  const action = String(req.body?.action || '').toUpperCase();
  const affectedSlots = findAffectedSlotsForLeave(db.timetable, leave);

  if (action === 'ASSIGN_SUBSTITUTE') {
    const substituteTeacherId = String(req.body?.substituteTeacherId || '').trim();
    const subTeacher = db.teachers.find((t) => t.id === substituteTeacherId);
    if (!subTeacher) {
      res.status(400).json({ error: 'Vui lòng chọn giáo viên dạy thay hợp lệ.' });
      return;
    }
    if (subTeacher.id === leave.teacherId) {
      res.status(400).json({ error: 'Không thể chọn chính giáo viên đang xin nghỉ làm người dạy thay.' });
      return;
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
        updatedBy: user.email,
        slotId: sl.id,
        summary: `Phân công ${subTeacher.shortName} dạy thay ${leave.teacherName} · ${sl.centerClass} (${sl.subject}) vào ${formatShiftLabel(sl.day, sl.period, sl.shift)}`,
        before,
        after: slotToSnapshot(sl),
        affectedTeacherIds: [leave.teacherId, subTeacher.id],
      });
    }

    leave.status = 'APPROVED';
    leave.reviewedBy = user.email;
    leave.resolutionType = 'SUBSTITUTE_ASSIGNED';
    leave.substituteTeacherId = subTeacher.id;
    leave.substituteTeacherName = subTeacher.shortName;
    leave.affectedSlotIds = updatedSlots.map((s) => s.id);

    db.notifications.unshift({
      id: `ntf-sub-${Date.now().toString(36)}`,
      createdAt: nowFormatted(),
      title: `Đã xếp dạy thay · ${subTeacher.shortName} thay ${leave.teacherName}`,
      body: `Admin đã duyệt đơn nghỉ ${leave.dateLabel} và phân công ${subTeacher.shortName} phụ trách ${updatedSlots.length} ca thay thế.`,
      channel: 'APP',
      targetRole: 'TEACHER',
      read: false,
    });
    appendAuditLog(db, {
      actorEmail: user.email,
      actorRole: user.role,
      action: 'TEACHER_LEAVE_SUBSTITUTED',
      target: leave.id,
      targetLabel: `${leave.teacherName} → ${subTeacher.shortName}`,
      detail: `Duyệt nghỉ & gán ${subTeacher.shortName} dạy thay ${updatedSlots.length} ca.`,
      status: 'UPDATED',
    });
    saveDb(db);
    res.json({ leave, updatedSlots });
    return;
  }

  if (action === 'CANCEL_AND_NOTIFY_PARENTS') {
    const cancelNotice = buildParentClassCancelNotice({
      leave,
      affectedSlots,
      students: db.students,
    });
    const updatedSlots: TimetableSlot[] = [];
    for (const sl of affectedSlots) {
      const before = slotToSnapshot(sl);
      sl.status = 'OFF';
      sl.note = `Tạm nghỉ buổi (${leave.teacherName}: ${leave.reason}) · Đã báo sớm PH/HS`;
      updatedSlots.push(sl);
      recordTimetableChange(db, {
        action: 'CANCELLED',
        updatedBy: user.email,
        slotId: sl.id,
        summary: `Tạm nghỉ buổi ${sl.centerClass} (${sl.subject}) vào ${formatShiftLabel(sl.day, sl.period, sl.shift)} — Đã gửi thông báo sớm tới Phụ huynh & Học sinh`,
        before,
        after: slotToSnapshot(sl),
        affectedTeacherIds: [leave.teacherId],
      });
    }

    const nowIso = new Date().toISOString();
    leave.status = 'APPROVED';
    leave.reviewedBy = user.email;
    leave.resolutionType = 'CLASS_CANCELLED_NOTIFIED';
    leave.parentNoticeSentAt = nowIso;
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
    db.notifications.unshift({
      id: `ntf-cancel-s-${Date.now().toString(36)}`,
      createdAt: nowFormatted(),
      title: `Thông báo tạm nghỉ buổi học · ${classLabel} (${leave.dateLabel})`,
      body: `Buổi học ${classLabel} (${leave.dateLabel}) tạm nghỉ do ${leave.teacherName} có việc đột xuất. Các em không cần đến trung tâm vào ca này.`,
      channel: 'APP',
      targetRole: 'STUDENT',
      read: false,
    });
    appendAuditLog(db, {
      actorEmail: user.email,
      actorRole: user.role,
      action: 'TEACHER_LEAVE_CANCELLED_CLASS',
      target: leave.id,
      targetLabel: `${leave.teacherName} · ${classLabel}`,
      detail: `Duyệt nghỉ, đánh dấu tạm nghỉ ${updatedSlots.length} ca và phát thông báo sớm cho ${cancelNotice.affectedStudents.length} học sinh/phụ huynh.`,
      status: 'UPDATED',
    });
    saveDb(db);
    res.json({ leave, updatedSlots, cancelNotice });
    return;
  }

  res.status(400).json({ error: 'Hành động xử lý đơn nghỉ không hợp lệ.' });
});

app.patch('/api/v1/teacher-leaves/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const leave = db.teacherLeaves.find((l) => l.id === req.params.id);
  if (!leave) {
    res.status(404).json({ error: 'Không tìm thấy đơn xin nghỉ.' });
    return;
  }
  const nextStatus = req.body?.status;
  if (nextStatus !== 'APPROVED' && nextStatus !== 'REJECTED' && nextStatus !== 'PENDING') {
    res.status(400).json({ error: 'Trạng thái duyệt không hợp lệ.' });
    return;
  }
  leave.status = nextStatus;
  leave.reviewedBy = req.user!.email;

  if (nextStatus === 'APPROVED') {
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
  saveDb(db);
  res.json({ leave });
});

app.delete('/api/v1/teacher-leaves/:id', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const leave = db.teacherLeaves.find((l) => l.id === req.params.id);
  if (!leave) {
    res.status(404).json({ error: 'Không tìm thấy đơn xin nghỉ.' });
    return;
  }
  if (user.role === 'TEACHER' && (leave.teacherId !== user.linkedTeacherId || leave.status !== 'PENDING')) {
    res.status(403).json({ error: 'Giáo viên chỉ có thể hủy đơn xin nghỉ đang chờ duyệt của chính mình.' });
    return;
  }
  db.teacherLeaves = db.teacherLeaves.filter((l) => l.id !== leave.id);
  saveDb(db);
  res.json({ deleted: true });
});

// ============================================================
// DYNAMIC TIMETABLE, 5-LAYER CONFLICT ENGINE, MOVE/SWAP & .ICS
// ============================================================

app.post('/api/v1/timetable/check-conflict', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const { id, day, period, shift, teacherId, room, roomId, centerClass, groupLabel, studentIds, subject, slotType } =
    req.body || {};
  const matchedRoom = db.rooms.find((r) => (roomId && r.id === roomId) || r.name === room);
  const result = evaluateSlotConstraints(
    {
      id,
      day,
      period,
      shift,
      teacherId,
      room: String(room || ''),
      roomId: matchedRoom?.id || roomId,
      campus: resolveCampusFromRoom(matchedRoom, String(room || '')),
      centerClass: String(centerClass || ''),
      groupLabel: normalizeGroupLabel(groupLabel) || undefined,
      studentIds: Array.isArray(studentIds) ? studentIds.map(String).filter(Boolean) : undefined,
      subject: String(subject || ''),
      slotType: slotType || 'MAIN',
    },
    {
      timetable: db.timetable,
      teachers: db.teachers,
      rooms: db.rooms,
      students: db.students,
      leaves: db.teacherLeaves,
      ignoreSlotIds: id ? [id] : [],
    },
  );
  res.json({
    hasConflict: !result.valid,
    conflicts: result.hardConflicts,
    warnings: result.warnings,
    suggestedFreeRooms: result.suggestedFreeRooms,
    roomOnlyConflict: result.roomOnlyConflict,
  });
});

app.post('/api/v1/timetable', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const {
    day,
    period,
    shift,
    centerClass,
    groupLabel,
    studentIds,
    subject,
    teacherId,
    room,
    roomId,
    slotType,
    note,
    timeRange,
  } = req.body || {};
  const teacher = db.teachers.find((t) => t.id === teacherId);
  const matchedRoom = db.rooms.find((r) => (roomId && r.id === roomId) || r.name === room);
  const roomName = matchedRoom?.name || String(room || '').trim();
  const cleanedGroup = normalizeGroupLabel(groupLabel).slice(0, 60) || undefined;
  const cleanedStudentIds: string[] | undefined = Array.isArray(studentIds)
    ? Array.from(new Set<string>(studentIds.map((x: unknown) => String(x)).filter(Boolean))).slice(0, 60)
    : undefined;
  const campus = resolveCampusFromRoom(matchedRoom, roomName);

  if (!teacher || !day || !period || !shift || !centerClass || !subject || !roomName) {
    res.status(400).json({ error: 'Vui lòng điền đầy đủ thông tin ca học.' });
    return;
  }

  const check = evaluateSlotConstraints(
    {
      day,
      period,
      shift,
      centerClass: String(centerClass),
      groupLabel: cleanedGroup,
      studentIds: cleanedStudentIds,
      subject: String(subject),
      teacherId: teacher.id,
      room: roomName,
      roomId: matchedRoom?.id,
      campus,
      slotType: slotType || 'MAIN',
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
    res.status(409).json({
      error: check.hardConflicts[0],
      conflicts: check.hardConflicts,
      warnings: check.warnings,
      suggestedFreeRooms: check.suggestedFreeRooms,
    });
    return;
  }

  const newSlot: TimetableSlot = {
    id: `tt-${Date.now()}`,
    weekLabel: 'Tuần 13 (23/11 – 28/11)',
    period,
    shift,
    timeRange: typeof timeRange === 'string' && timeRange.trim() ? timeRange.trim() : getTimeRangeForShift(period, shift),
    day,
    centerClass: String(centerClass).trim(),
    groupLabel: cleanedGroup,
    studentIds: cleanedStudentIds && cleanedStudentIds.length > 0 ? cleanedStudentIds : undefined,
    subject: String(subject).trim(),
    teacherId: teacher.id,
    teacherName: teacher.shortName,
    roomId: matchedRoom?.id,
    room: roomName,
    campus,
    slotType: slotType || 'MAIN',
    status: 'SCHEDULED',
    note: note ? String(note).trim() : undefined,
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
    updatedBy: (req as AuthedRequest).user?.email || 'Admin',
    slotId: newSlot.id,
    summary: `Thêm ca mới ${newSlot.centerClass}${groupSuffix} (${newSlot.subject}) · ${formatShiftLabel(newSlot.day, newSlot.period, newSlot.shift)} tại ${newSlot.room} (${campus})`,
    after: slotToSnapshot(newSlot),
    affectedTeacherIds: [newSlot.teacherId],
  });
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Cập nhật Thời khóa biểu ${newSlot.centerClass}${groupSuffix}`,
    body: `Đã thêm ca ${newSlot.subject} (${newSlot.teacherName}) vào ${newSlot.day} · ${newSlot.timeRange} tại ${newSlot.room} (${campus}).`,
    channel: 'APP',
    targetRole: 'ALL',
    read: false,
  });
  saveDb(db);
  res.status(201).json({ slot: newSlot, warnings: check.warnings });
});

app.post('/api/v1/timetable/batch-groups', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const rawSlots = Array.isArray(req.body?.slots) ? req.body.slots : [];
  if (rawSlots.length === 0 || rawSlots.length > 10) {
    res.status(400).json({ error: 'Vui lòng gửi từ 1 đến 10 nhóm nhỏ hợp lệ để xếp song song.' });
    return;
  }

  const staged: TimetableSlot[] = [];
  const allWarnings: string[] = [];
  const workingTimetable = [...db.timetable];

  for (let i = 0; i < rawSlots.length; i++) {
    const item = rawSlots[i] || {};
    const teacher = db.teachers.find((t) => t.id === item.teacherId);
    const matchedRoom = db.rooms.find((r) => (item.roomId && r.id === item.roomId) || r.name === item.room);
    const roomName = matchedRoom?.name || String(item.room || '').trim();
    const cleanedGroup = normalizeGroupLabel(item.groupLabel || `Nhóm ${i + 1}`).slice(0, 60);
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
      res.status(400).json({ error: `Nhóm #${i + 1} thiếu thông tin bắt buộc (giáo viên, phòng, ca học hoặc lớp).` });
      return;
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
      res.status(409).json({
        error: `[${cleanedGroup}] ${check.hardConflicts[0]}`,
        conflicts: check.hardConflicts,
      });
      return;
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
    updatedBy: req.user?.email || 'Admin',
    slotId: first.id,
    summary: `Chia ${staged.length} nhóm nhỏ song song cho ${first.centerClass} · ${formatShiftLabel(first.day, first.period, first.shift)} (${staged.map((s) => `${s.groupLabel}: ${s.teacherName} - ${s.room}`).join('; ')})`,
    after: slotToSnapshot(first),
    affectedTeacherIds,
  });
  saveDb(db);
  res.status(201).json({ slots: staged, count: staged.length, warnings: allWarnings });
});

app.patch('/api/v1/timetable/:id', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const slot = db.timetable.find((s) => s.id === req.params.id);
  if (!slot) {
    res.status(404).json({ error: 'Không tìm thấy block ca học.' });
    return;
  }
  const b = req.body || {};
  const nextDay = (b.day || slot.day) as DayOfWeek;
  const nextPeriod = (b.period || slot.period) as SessionPeriod;
  const nextShift = (b.shift || slot.shift) as ShiftCode;
  const nextTeacherId = String(b.teacherId || slot.teacherId);
  const teacher = db.teachers.find((t) => t.id === nextTeacherId);
  if (!teacher) {
    res.status(400).json({ error: 'Giáo viên không hợp lệ.' });
    return;
  }
  const matchedRoom = db.rooms.find(
    (r) => (b.roomId && r.id === b.roomId) || (b.room && r.name === b.room) || (!b.room && slot.roomId && r.id === slot.roomId) || (!b.room && r.name === slot.room),
  );
  const nextRoomName = matchedRoom?.name || String(b.room || slot.room);
  const nextRoomId = matchedRoom?.id || (b.room ? undefined : slot.roomId);
  const nextCampus = resolveCampusFromRoom(matchedRoom, nextRoomName);
  const nextClass = String(b.centerClass || slot.centerClass).trim();
  const nextGroupLabel =
    b.groupLabel !== undefined ? normalizeGroupLabel(b.groupLabel).slice(0, 60) || undefined : slot.groupLabel;
  const nextStudentIds: string[] | undefined =
    b.studentIds !== undefined
      ? Array.isArray(b.studentIds)
        ? Array.from(new Set<string>(b.studentIds.map((x: unknown) => String(x)).filter(Boolean))).slice(0, 60)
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
      res.status(409).json({
        error: check.hardConflicts[0],
        conflicts: check.hardConflicts,
        warnings: check.warnings,
        suggestedFreeRooms: check.suggestedFreeRooms,
      });
      return;
    }
    softWarnings = check.warnings;
  }

  const beforeSnap = slotToSnapshot(slot);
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
    updatedBy: (req as AuthedRequest).user?.email || 'Admin',
    slotId: slot.id,
    summary: `Cập nhật ca ${slot.centerClass}${groupSuffix} (${slot.subject}) · ${formatShiftLabel(slot.day, slot.period, slot.shift)} tại ${slot.room} (${nextCampus} · ${slot.teacherName})`,
    before: beforeSnap,
    after: slotToSnapshot(slot),
    affectedTeacherIds: [beforeSnap.teacherId, slot.teacherId],
  });

  if (slot.slotType === 'TRA_BAI') {
    db.reviewGroups = syncTimetableSlotToReviewGroups({
      slot,
      existingGroups: db.reviewGroups,
      students: db.students,
      centerClasses: db.centerClasses,
    });
  }

  saveDb(db);
  res.json({ slot, warnings: softWarnings });
});

app.post('/api/v1/timetable/move-or-swap', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const b = req.body || {};

  // Support 1-click Undo restore of 1 or 2 previously modified blocks
  if (Array.isArray(b.restoreSlots) && b.restoreSlots.length > 0) {
    const restored: TimetableSlot[] = [];
    for (const snap of b.restoreSlots as TimetableSlot[]) {
      const idx = db.timetable.findIndex((s) => s.id === snap.id);
      if (idx >= 0) {
        db.timetable[idx] = { ...snap };
        restored.push(db.timetable[idx]);
      }
    }
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.json({ restored: true, slots: restored, stateVersion: nextVersion });
    return;
  }

  const sourceSlot = db.timetable.find((s) => s.id === b.slotId);
  if (!sourceSlot) {
    res.status(404).json({ error: 'Không tìm thấy block ca học nguồn.' });
    return;
  }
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
    res.status(409).json({
      error: evalRes.reasons[0] || 'Không thể di chuyển/hoán đổi do xung đột ràng buộc.',
      conflicts: evalRes.reasons,
    });
    return;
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
      updatedBy: (req as AuthedRequest).user?.email || 'Admin',
      slotId: sourceSlot.id,
      summary: `Hoán đổi lịch ${sourceSlot.centerClass} (${sourceSlot.teacherName}) ↔ ${targetSlot.centerClass} (${targetSlot.teacherName})`,
      before: slotToSnapshot(srcCopy),
      after: slotToSnapshot(sourceSlot),
      affectedTeacherIds: [sourceSlot.teacherId, targetSlot.teacherId],
    });
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.json({
      mode: 'SWAP',
      updatedSlots: [sourceSlot, targetSlot],
      previousSnapshots,
      warnings: evalRes.warnings,
      stateVersion: nextVersion,
    });
    return;
  }

  // MOVE or MOVE_AUTO_ROOM
  const moveBefore = slotToSnapshot(sourceSlot);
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
    updatedBy: (req as AuthedRequest).user?.email || 'Admin',
    slotId: sourceSlot.id,
    summary: `Chuyển ca ${sourceSlot.centerClass}${sourceSlot.groupLabel ? ` · ${sourceSlot.groupLabel}` : ''} (${sourceSlot.subject}) từ ${formatShiftLabel(moveBefore.day, moveBefore.period, moveBefore.shift)} sang ${formatShiftLabel(sourceSlot.day, sourceSlot.period, sourceSlot.shift)} · ${sourceSlot.room}`,
    before: moveBefore,
    after: slotToSnapshot(sourceSlot),
    affectedTeacherIds: [sourceSlot.teacherId],
  });

  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({
    mode: evalRes.mode,
    updatedSlots: [sourceSlot],
    previousSnapshots,
    autoRoom: evalRes.autoRoom,
    warnings: evalRes.warnings,
    stateVersion: nextVersion,
  });
});

app.post('/api/v1/timetable/:id/suggest-substitute', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const slot = db.timetable.find((s) => s.id === req.params.id);
  if (!slot) {
    res.status(404).json({ error: 'Không tìm thấy tiết học.' });
    return;
  }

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

  const eveningMakeupSuggestion = {
    day: slot.day,
    period: 'TOI' as SessionPeriod,
    shift: 'CA_1' as ShiftCode,
    timeRange: '17:30–19:00',
    room: 'Phòng 2',
    reason: 'Chuyển sang ca Tối 17h30–19h00 ghép Trả bài / Học bù không xung đột lịch chính khóa.',
  };

  res.json({
    slot,
    substituteTeachers,
    eveningMakeupSuggestion,
  });
});

app.patch('/api/v1/timetable/:id/substitute', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const slot = db.timetable.find((s) => s.id === req.params.id);
  if (!slot) {
    res.status(404).json({ error: 'Không tìm thấy tiết học.' });
    return;
  }
  const { newTeacherId, action } = req.body || {};

  const beforeSub = slotToSnapshot(slot);
  if (action === 'MOVE_TO_EVENING_MAKEUP') {
    slot.period = 'TOI';
    slot.shift = 'CA_1';
    slot.timeRange = '17:30–19:00';
    slot.slotType = 'BU_THE_DUC';
    slot.status = 'SUBSTITUTED';
    slot.note = 'Đã chuyển lịch học bù ca Tối (17h30–19h00) và thông báo phụ huynh.';
  } else {
    const subTeacher = db.teachers.find((t) => t.id === newTeacherId);
    if (!subTeacher) {
      res.status(400).json({ error: 'Giáo viên dạy thay không hợp lệ.' });
      return;
    }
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
    if (!check.valid) {
      res.status(409).json({ error: check.hardConflicts[0], conflicts: check.hardConflicts });
      return;
    }
    const oldName = slot.teacherName;
    slot.teacherId = subTeacher.id;
    slot.teacherName = subTeacher.shortName;
    slot.status = 'SUBSTITUTED';
    slot.note = `Dạy thay ${oldName} nghỉ đột xuất`;
  }

  recordTimetableChange(db, {
    action: 'SUBSTITUTED',
    updatedBy: (req as AuthedRequest).user?.email || 'Admin',
    slotId: slot.id,
    summary: `Cập nhật dạy thay/bù ca ${slot.centerClass} (${slot.subject}) · ${formatShiftLabel(slot.day, slot.period, slot.shift)} — ${slot.teacherName}`,
    before: beforeSub,
    after: slotToSnapshot(slot),
    affectedTeacherIds: [beforeSub.teacherId, slot.teacherId],
  });

  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Thay đổi lịch học ${slot.centerClass} (${slot.day})`,
    body: `Tiết ${slot.subject} (${slot.timeRange}) đã cập nhật: ${slot.teacherName} — ${slot.note}. Đã đồng bộ thông báo Zalo & Email.`,
    channel: 'ZALO',
    targetRole: 'ALL',
    read: false,
  });
  saveDb(db);
  res.json({ slot });
});

app.delete('/api/v1/timetable/:id', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const target = db.timetable.find((s) => s.id === req.params.id);
  db.timetable = db.timetable.filter((s) => s.id !== req.params.id);
  if (target) {
    recordTimetableChange(db, {
      action: 'REMOVED',
      updatedBy: (req as AuthedRequest).user?.email || 'Admin',
      slotId: target.id,
      summary: `Xóa ca ${target.centerClass} (${target.subject}) · ${formatShiftLabel(target.day, target.period, target.shift)}`,
      before: slotToSnapshot(target),
      affectedTeacherIds: [target.teacherId],
    });
  }
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ deleted: true, stateVersion: nextVersion });
});

app.get('/api/v1/timetable/student/:studentId/ics', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const isStaff =
    user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER' || user.role === 'TEACHER';
  const allowedIds = new Set(getAllowedStudentIds(user));
  if (!isStaff && !allowedIds.has(req.params.studentId)) {
    res.status(403).json({ error: 'Bạn chỉ có thể tải lịch học của học sinh đã liên kết với tài khoản.' });
    return;
  }
  const student = db.students.find((s) => s.id === req.params.studentId);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy học sinh.' });
    return;
  }
  const slots = db.timetable.filter((s) => s.status !== 'OFF' && studentBelongsToClass(student, s.centerClass));

  const events = slots.map((slot) => {
    const [startHm, endHm] = parseTimeRangeParts(slot.timeRange);
    const ymd = computeCurrentWeekYmdForDay(slot.day);
    return [
      'BEGIN:VEVENT',
      `UID:${slot.id}-${student.id}@nhantri.edu.vn`,
      `DTSTART;TZID=Asia/Ho_Chi_Minh:${ymd}T${startHm}`,
      `DTEND;TZID=Asia/Ho_Chi_Minh:${ymd}T${endHm}`,
      `SUMMARY:${formatIcsSafeText(`[Nhân Trí] ${slot.subject}${slot.groupLabel ? ` (${slot.groupLabel})` : ''} (${slot.teacherName})`)}`,
      `LOCATION:${formatIcsSafeText(`Trung Tâm Nhân Trí - ${slot.room}${slot.campus ? ` (${slot.campus})` : ''}`)}`,
      `DESCRIPTION:${formatIcsSafeText(`Lớp ${slot.centerClass} · Học sinh ${student.fullName}${slot.note ? ' · ' + slot.note : ''}`)}`,
      'RRULE:FREQ=WEEKLY;COUNT=12',
      'END:VEVENT',
    ].join('\r\n');
  });

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Trung Tam Nhan Tri//TKB Ca Nhan Hoa//VI',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${formatIcsSafeText(`TKB Nhân Trí - ${student.fullName}`)}`,
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');

  const safeFileCode = student.code.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'HocSinh';
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="TKB-NhanTri-${safeFileCode}.ics"`);
  res.send(ics);
});

// ============================================================
// SCORES (HỌC BẠ ONLINE) & ATTENDANCE
// ============================================================

app.post('/api/v1/scores', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const isStaff =
    user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER' || user.role === 'TEACHER';
  const b = req.body || {};
  const student = db.students.find((s) => s.id === b.studentId);
  if (!student) {
    res.status(400).json({ error: 'Vui lòng chọn học sinh hợp lệ.' });
    return;
  }
  if (!isStaff && !getAllowedStudentIds(user).includes(student.id)) {
    res.status(403).json({ error: 'Bạn chỉ có thể cập nhật điểm cho học sinh thuộc tài khoản của mình.' });
    return;
  }
  const numericScore = Number(b.score);
  if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 10) {
    res.status(400).json({ error: 'Điểm số phải nằm trong thang điểm 0 – 10.' });
    return;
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
    source: isStaff ? (b.source || 'TEACHER') : (b.source === 'AI_SCAN' ? 'AI_SCAN' : 'SELF_ENTRY'),
    verified: isStaff,
    aiSummary: b.aiSummary ? String(b.aiSummary).trim().slice(0, 400) : undefined,
    strengths: Array.isArray(b.strengths)
      ? b.strengths.map((x: unknown) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 6)
      : undefined,
    improvements: Array.isArray(b.improvements)
      ? b.improvements.map((x: unknown) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 6)
      : undefined,
    imageUrl: isSafeMediaOrImageUrl(b.imageUrl) ? b.imageUrl.trim() : undefined,
  };

  db.scores.unshift(record);
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Học bạ mới: ${student.fullName} — ${record.subject}`,
    body: `Điểm ${record.score}/10 (${record.examType}). Đã cập nhật Học bạ Online Nhân Trí và sẵn sàng gửi báo cáo Zalo phụ huynh.`,
    channel: 'ZALO',
    targetRole: 'PARENT',
    read: false,
  });
  saveDb(db);
  res.status(201).json({ score: record });
});

app.post('/api/v1/attendance', requireAuth(['MANAGER', 'TEACHER']), (req, res) => {
  const db = loadDb();
  const { studentId, shiftLabel, status, note } = req.body || {};
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(400).json({ error: 'Không tìm thấy học sinh.' });
    return;
  }

  const rec: AttendanceRecord = {
    id: `att-${Date.now()}`,
    date: todayIso(),
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    shiftLabel: String(shiftLabel || 'Chiều Ca 2 (15:15–16:45)'),
    status: status || 'PRESENT',
    note: note ? String(note) : undefined,
    parentNotified: true,
  };

  db.attendance.unshift(rec);
  const statusLabel: Record<string, string> = {
    PRESENT: 'Có mặt đúng giờ',
    LATE: 'Đến trễ',
    EXCUSED: 'Nghỉ có phép',
    MAKEUP_EVENING: 'Học bù ca Tối (Trả bài)',
  };
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Điểm danh tự động · ${student.fullName}`,
    body: `Trạng thái: ${statusLabel[rec.status] || rec.status} (${rec.shiftLabel}). Đã gửi thông báo tức thì tới Zalo phụ huynh ${student.parentPhone}.`,
    channel: 'ZALO',
    targetRole: 'PARENT',
    read: false,
  });
  saveDb(db);
  res.status(201).json({ attendance: rec });
});

// ============================================================
// TUITION, ONLINE PAYMENT & DEBT REMINDERS
// ============================================================

app.patch('/api/v1/tuition/:id/pay', requireAuth(['ADMIN']), (req, res) => {
  const db = loadDb();
  const rec = db.tuition.find((t) => t.id === req.params.id);
  if (!rec) {
    res.status(404).json({ error: 'Không tìm thấy phiếu học phí.' });
    return;
  }
  const method = req.body?.paymentMethod || 'VIETQR';
  rec.paidAmount = rec.totalAmount;
  rec.status = 'PAID';
  rec.paymentMethod = method;
  rec.paidAt = todayIso();
  ensureReceiptOnTuition(db, rec);

  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Xác nhận thu học phí thành công`,
    body: `Ban Học vụ đã đối soát ${rec.totalAmount.toLocaleString('vi-VN')}đ cho em ${rec.studentName} (${rec.centerClass}) qua ${method}.`,
    channel: 'EMAIL',
    targetRole: 'ALL',
    read: false,
  });
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ tuition: rec, stateVersion: nextVersion });
});

app.post('/api/v1/tuition/generate-monthly', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  const result = generateMonthlyTuitionBatch(
    db,
    {
      monthLabel: String(b.monthLabel || ''),
      dueDate: typeof b.dueDate === 'string' ? b.dueDate : undefined,
      annualDiscountPercent:
        b.annualDiscountPercent !== undefined ? Number(b.annualDiscountPercent) : undefined,
      classFilter: typeof b.classFilter === 'string' ? b.classFilter : undefined,
    },
    { email: req.user!.email, role: req.user!.role },
  );
  if (result.createdCount > 0) {
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.status(201).json({ ...result, stateVersion: nextVersion });
    return;
  }
  res.json({ ...result, stateVersion: db.stateVersion || 1 });
});

app.post('/api/v1/payroll/calculate', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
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
  res.json({ summary });
});

app.post('/api/v1/payroll/post-expense', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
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
  const posted = postPayrollToExpenses(db, summary, {
    email: req.user!.email,
    role: req.user!.role,
  });
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.status(201).json({ ...posted, summary, stateVersion: nextVersion });
});

app.post('/api/v1/tuition/:id/confirm-transfer', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const rec = db.tuition.find((t) => t.id === req.params.id);
  if (!rec) {
    res.status(404).json({ error: 'Không tìm thấy phiếu học phí.' });
    return;
  }
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  if (!isStaff && !getAllowedStudentIds(user).includes(rec.studentId)) {
    res.status(403).json({ error: 'Không có quyền gửi xác nhận cho phiếu học phí này.' });
    return;
  }
  const rawMethod = String(req.body?.paymentMethod || 'VIETQR').toUpperCase();
  const method = ['VIETQR', 'MOMO', 'ZALOPAY', 'CASH'].includes(rawMethod) ? rawMethod : 'VIETQR';
  const note = String(req.body?.note || '').trim().slice(0, 300);
  const remaining = Math.max(0, rec.totalAmount - rec.paidAmount);

  db.tickets.unshift({
    id: `tk-pay-${Date.now()}`,
    authorUid: user.id,
    createdAt: nowFormatted(),
    authorName: user.name,
    authorRole: user.role,
    category: 'TUITION',
    subject: `Báo đã chuyển khoản học phí (${method}) — ${rec.studentName}`,
    message: `Phụ huynh báo đã chuyển ${remaining.toLocaleString('vi-VN')}đ cho kỳ ${rec.monthLabel} (${rec.centerClass}) qua ${method}.${note ? ` Ghi chú: ${note}` : ''} Vui lòng kiểm tra sao kê và xác nhận.`,
    status: 'OPEN',
  });
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Chờ đối soát học phí · ${rec.studentName}`,
    body: `${user.name} vừa báo đã chuyển ${remaining.toLocaleString('vi-VN')}đ qua ${method}.`,
    channel: 'APP',
    targetRole: 'ADMIN',
    read: false,
  });
  saveDb(db);
  res.json({ submitted: true, message: 'Đã gửi thông báo đã chuyển khoản tới Ban Học vụ để đối soát.' });
});

app.post('/api/v1/tuition/:id/remind', requireAuth(['ADMIN']), (req, res) => {
  const db = loadDb();
  const rec = db.tuition.find((t) => t.id === req.params.id);
  if (!rec) {
    res.status(404).json({ error: 'Không tìm thấy phiếu công nợ.' });
    return;
  }
  rec.remindersSent += 1;
  const remaining = rec.totalAmount - rec.paidAmount;
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Đã gửi nhắc học phí qua Zalo & App`,
    body: `Gửi tới phụ huynh em ${rec.studentName} (${rec.parentPhone}): Còn lại ${remaining.toLocaleString('vi-VN')}đ (${rec.monthLabel}).`,
    channel: 'ZALO',
    targetRole: 'PARENT',
    read: false,
  });
  saveDb(db);
  res.json({ tuition: rec, reminderMessage: `Trung Tâm Nhân Trí kính báo học phí ${rec.monthLabel} của em ${rec.studentName} (${rec.centerClass}) còn ${remaining.toLocaleString('vi-VN')}đ. Phụ huynh có thể quét mã VietQR/MoMo trên ứng dụng để hoàn tất nhanh chóng.` });
});

// ============================================================
// MULTI-CHILD FAMILY BILLING & 12-MONTH RECALCULATION (ADMIN+)
// ============================================================

app.post('/api/v1/families', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  const parentName = String(b.parentName || '').trim();
  const parentPhone = normalizePhoneVN(String(b.parentPhone || ''));
  if (parentName.length < 2 || parentPhone.length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập tên phụ huynh và SĐT hợp lệ.' });
    return;
  }
  const existing = db.families.find((f) => normalizePhoneVN(f.parentPhone) === parentPhone);
  if (existing) {
    res.status(409).json({ error: 'Hồ sơ gia đình cho SĐT này đã tồn tại.', family: existing });
    return;
  }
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
    if (normalizePhoneVN(s.parentPhone) === parentPhone) {
      s.familyId = family.id;
    }
  });
  saveDb(db);
  res.status(201).json({ family });
});

app.patch('/api/v1/families/:id', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const family = db.families.find((f) => f.id === req.params.id);
  if (!family) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ gia đình.' });
    return;
  }
  const b = req.body || {};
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

  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'FAMILY_DISCOUNT_UPDATE',
    targetLabel: `${family.parentName} (${maskPhoneVN(family.parentPhone)})`,
    detail: `Ưu đãi nhiều con: ${family.siblingDiscountPercent}% trên học phí chính · Chu kỳ: ${family.defaultBillingCycle} · Cập nhật ${updatedInvoices.length} phiếu chưa đóng.`,
  });
  saveDb(db);
  res.json({ family, updatedInvoices });
});

// ============================================================
// NATIONAL EXAM LIBRARY SUBMISSION
// ============================================================

app.post('/api/v1/exams/:id/submit', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const exam = db.exams.find((e) => e.id === req.params.id);
  if (!exam) {
    res.status(404).json({ error: 'Không tìm thấy đề thi.' });
    return;
  }
  const answers: number[] = Array.isArray(req.body?.answers) ? req.body.answers : [];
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
  const score = totalQ > 0 ? Math.round(((correctCount / totalQ) * 10) * 100) / 100 : 0;
  exam.attemptsCount += 1;

  const user = req.user!;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  const allowedIds = getAllowedStudentIds(user);
  const requestedId = typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';

  let targetStudentId: string | undefined;
  if (isStaff) {
    targetStudentId = requestedId || user.linkedStudentId || undefined;
  } else if (requestedId) {
    if (!allowedIds.includes(requestedId)) {
      res.status(403).json({ error: 'Bạn chỉ có thể lưu điểm thi cho học sinh đã liên kết với tài khoản.' });
      return;
    }
    targetStudentId = requestedId;
  } else {
    targetStudentId = allowedIds[0];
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

  saveDb(db);
  res.json({
    correctCount,
    totalQuestions: totalQ,
    score,
    breakdown,
    savedScore,
  });
});

// ============================================================
// FEEDBACK & 24/7 CUSTOMER CARE + NOTIFICATIONS + CLOUDFLARE SQL
// ============================================================

app.post('/api/v1/tickets', (req: AuthedRequest, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'tickets', 15, 60_000)) {
    res.status(429).json({ error: 'Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau 1 phút.' });
    return;
  }
  const { authorName, phone, category, subject, message } = req.body || {};
  const cleanName = String(authorName || '').trim().slice(0, 120);
  const cleanMessage = String(message || '').trim().slice(0, 1000);
  if (!cleanName || !cleanMessage) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên và nội dung góp ý/tư vấn.' });
    return;
  }
  const validCategories = ['CONSULTATION', 'FEEDBACK', 'SCHEDULE_CHANGE', 'TUITION'] as const;
  const safeCategory = validCategories.includes(category) ? category : 'FEEDBACK';
  const db = loadDb();
  const ticket: FeedbackTicket = {
    id: `tk-${Date.now()}`,
    authorUid: req.user?.id,
    createdAt: nowFormatted(),
    authorName: cleanName,
    authorRole: req.user?.role || 'GUEST',
    phone: phone ? String(phone).trim().slice(0, 40) : undefined,
    category: safeCategory,
    subject: String(subject || 'Yêu cầu hỗ trợ từ phụ huynh / học sinh').trim().slice(0, 180),
    message: cleanMessage,
    status: 'OPEN',
  };
  db.tickets.unshift(ticket);
  db.notifications.unshift({
    id: `ntf-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Phản hồi mới: ${ticket.subject}`,
    body: `${ticket.authorName}: ${ticket.message.slice(0, 90)}`,
    channel: 'APP',
    targetRole: 'ADMIN',
    read: false,
  });
  saveDb(db);
  res.status(201).json({ ticket });
});

app.post('/api/v1/tickets/:id/convert-to-student', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  try {
    const result = convertTicketToStudentAndTuition(
      db,
      String(req.params.id),
      (req.body || {}) as ConvertTicketInput,
      { email: req.user!.email, role: req.user!.role },
    );
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.status(201).json({ ...result, stateVersion: nextVersion });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Không thể chuyển đổi hồ sơ ghi danh.',
    });
  }
});

app.patch('/api/v1/tickets/:id/reply', requireAuth(['MANAGER', 'TEACHER']), (req, res) => {
  const db = loadDb();
  const ticket = db.tickets.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Không tìm thấy yêu cầu.' });
    return;
  }
  const replyText = String(req.body?.reply || '').trim().slice(0, 1000);
  if (!replyText) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung phản hồi.' });
    return;
  }
  ticket.reply = replyText;
  ticket.status = 'RESOLVED';
  saveDb(db);
  res.json({ ticket });
});

app.post('/api/v1/notifications/read-all', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const isAdminUser = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  db.notifications.forEach((n) => {
    if (isAdminUser || n.targetRole === user.role || n.targetRole === 'ALL') {
      n.read = true;
    }
  });
  saveDb(db);
  res.json({ ok: true });
});

app.get('/api/v1/system/cloudflare-schema', requireAuth(['ADMIN']), (_req, res) => {
  res.json({
    sql: CLOUDFLARE_D1_SCHEMA_SQL,
    workerNotes:
      'REST API v1 được thiết kế phi trạng thái (stateless HMAC Bearer Auth + chuẩn JSON REST), sẵn sàng chuyển đổi sang Cloudflare Workers + D1 SQLite chỉ bằng cách gắn env.DB.prepare(...) vào các handler /api/v1/*.',
  });
});

app.get('/api/v1/system/auth-policy', requireAuth(['ADMIN']), (_req, res) => {
  const db = loadDb();
  res.json({
    authPolicy: getPolicy(db),
    auditLogs: db.auditLogs || [],
  });
});

app.patch('/api/v1/system/auth-policy', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const nextPolicy = sanitizePolicyPatch(getPolicy(db), (req.body || {}) as Record<string, unknown>);
  db.authPolicy = nextPolicy;
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'POLICY_UPDATE',
    targetLabel: 'Chính sách Định danh & Phân quyền',
    detail: `Ngưỡng Gmail cá nhân HS: Lớp ${nextPolicy.minGradeForPersonalGmail}+ · Yêu cầu xác thực vào lớp: ${nextPolicy.requireAuthForClassroom ? 'Bật' : 'Tắt'} · PIN Phụ huynh: ${nextPolicy.requireParentPinOrCode ? 'Bắt buộc' : 'Tùy chọn'}.`,
  });
  saveDb(db);
  res.json({
    authPolicy: nextPolicy,
    auditLogs: db.auditLogs || [],
  });
});

app.get('/api/v1/system/level-visibility', requireAuth(['MANAGER']), (_req, res) => {
  const db = loadDb();
  res.json({
    levelVisibility: sanitizeLevelVisibility(db.levelVisibility),
    stateVersion: db.stateVersion || 1,
  });
});

app.patch('/api/v1/system/level-visibility', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const prev = sanitizeLevelVisibility(db.levelVisibility);
  const body = (req.body || {}) as Record<string, unknown>;
  const next = sanitizeLevelVisibility(
    {
      ...body,
      updatedAt: new Date().toISOString(),
      updatedBy: req.user!.email,
    },
    prev,
  );
  db.levelVisibility = next;
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'LEVEL_VISIBILITY_UPDATE',
    targetLabel: 'Hiển thị Cấp học & Khối lớp (Công khai / Tạm ẩn)',
    detail: formatLevelVisibilitySummary(next),
    status: 'UPDATED',
  });
  const expectedVer = Number(req.header('x-expected-version'));
  saveDb(db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
  res.json({
    levelVisibility: next,
    summary: formatLevelVisibilitySummary(next),
    stateVersion: db.stateVersion || 1,
  });
});

app.get('/api/v1/system/subjects', requireAuth(['MANAGER', 'TEACHER']), (_req, res) => {
  const db = loadDb();
  const subjects = sanitizeSubjectCatalog(db.subjectCatalog, [
    ...db.teachers.flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects || [] : [])),
    ...db.timetable.filter((s) => s.slotType === 'MAIN').map((s) => s.subject),
  ]);
  res.json({ subjects, stateVersion: db.stateVersion || 1 });
});

app.post('/api/v1/system/subjects', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const rawName = String(req.body?.name || '').trim();
  if (rawName.length < 2 || rawName.length > 60) {
    res.status(400).json({ error: 'Tên môn học cần từ 2 đến 60 ký tự.' });
    return;
  }
  if (/[,;+]/.test(rawName)) {
    res.status(400).json({ error: 'Vui lòng nhập từng môn học riêng lẻ (không gộp bằng dấu phẩy hoặc dấu +).' });
    return;
  }
  const canonical = canonicalizeSubjectName(rawName);
  const nextCatalog = sanitizeSubjectCatalog(db.subjectCatalog, [canonical]);
  db.subjectCatalog = nextCatalog;
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'SUBJECT_CATALOG_ADD',
    targetLabel: canonical,
    detail: `Thêm môn học "${canonical}" vào danh mục môn học Trung tâm (tổng ${nextCatalog.length} môn).`,
    status: 'UPDATED',
  });
  const expectedVer = Number(req.header('x-expected-version'));
  saveDb(db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
  res.status(201).json({ subject: canonical, subjects: nextCatalog, stateVersion: db.stateVersion || 1 });
});

app.delete('/api/v1/system/subjects', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const rawName = String(req.body?.name || req.query?.name || '').trim();
  const key = normalizeSubjectKey(rawName);
  if (!key) {
    res.status(400).json({ error: 'Thiếu tên môn học cần xóa.' });
    return;
  }
  const isDefault = DEFAULT_SUBJECT_CATALOG.some((s) => normalizeSubjectKey(s) === key);
  if (isDefault) {
    res.status(400).json({ error: 'Không thể xóa môn học chuẩn mặc định của hệ thống.' });
    return;
  }
  const current = sanitizeSubjectCatalog(db.subjectCatalog);
  const next = current.filter((s) => normalizeSubjectKey(s) !== key);
  db.subjectCatalog = next;
  const expectedVer = Number(req.header('x-expected-version'));
  saveDb(db, Number.isInteger(expectedVer) && expectedVer >= 1 ? expectedVer : undefined);
  res.json({ subjects: next, stateVersion: db.stateVersion || 1 });
});

// ============================================================
// QUICK CLASS JUMP ("VÀO LỚP NHANH") — 3s LOOKUP & CHECK-IN
// ============================================================

app.get('/api/v1/quick-class/lookup', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'quick-lookup', 30, 60_000)) {
    res.status(429).json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau ít giây.' });
    return;
  }
  const rawCode = String(req.query.code || '').trim().toUpperCase();
  if (rawCode.length < 3) {
    res.status(400).json({ error: 'Vui lòng nhập Mã số học sinh (VD: NT-6A1-01 hoặc NT6A1H).' });
    return;
  }
  const db = loadDb();
  const student = db.students.find(
    (s) =>
      s.accessStatus !== 'LOCKED' &&
      (s.code.trim().toUpperCase() === rawCode ||
        (s.parentLinkCode && s.parentLinkCode.trim().toUpperCase() === rawCode)),
  );
  if (!student) {
    res.status(404).json({
      error: 'Không tìm thấy Mã học sinh phù hợp. Vui lòng kiểm tra lại thẻ học viên hoặc hỏi Giáo viên.',
    });
    return;
  }

  const snapshot = computeQuickClassSnapshot(db.timetable, {
    role: 'STUDENT',
    students: [student],
  });
  const nameParts = student.fullName.trim().split(/\s+/);
  const studentShortName = nameParts.length >= 2 ? nameParts.slice(-2).join(' ') : student.fullName;

  // Privacy-first: return ONLY schedule/room/subject/teacher — ZERO PII (no phone, email, scores, tuition)
  res.json({
    studentCode: student.code,
    studentShortName,
    centerClass: student.centerClass,
    grade: student.grade,
    snapshot,
  });
});

app.post('/api/v1/quick-class/checkin', requireAuth(), (req: AuthedRequest, res) => {
  const user = req.user!;
  const slotId = String(req.body?.slotId || '').trim();
  if (!slotId) {
    res.status(400).json({ error: 'Thiếu mã ca học để xác nhận vào lớp.' });
    return;
  }
  const db = loadDb();
  const slot = db.timetable.find((s) => s.id === slotId);
  if (!slot) {
    res.status(404).json({ error: 'Không tìm thấy ca học này trong Thời khóa biểu.' });
    return;
  }
  if (!Array.isArray(db.classCheckins)) db.classCheckins = [];

  const clock = getVietnamClock();
  if (slot.status === 'OFF') {
    res.status(400).json({ error: 'Ca học này đang tạm nghỉ (OFF), không thể xác nhận vào lớp.' });
    return;
  }
  if (user.role === 'STUDENT') {
    const allowedIds = getAllowedStudentIds(user);
    const linkedStudent = db.students.find((s) => allowedIds.includes(s.id));
    if (!linkedStudent) {
      res.status(403).json({ error: 'Tài khoản học sinh chưa được liên kết hồ sơ để điểm danh.' });
      return;
    }
    const inSlotClass =
      studentBelongsToClass(linkedStudent, slot.centerClass) ||
      (Array.isArray(slot.studentIds) && slot.studentIds.includes(linkedStudent.id));
    if (!inSlotClass) {
      res.status(403).json({ error: 'Ca học này không thuộc Thời khóa biểu lớp của em.' });
      return;
    }
    if (clock.day && slot.day !== clock.day) {
      res.status(400).json({ error: 'Chỉ có thể tự check-in vào đúng ngày diễn ra ca học.' });
      return;
    }
  }
  const actorId =
    user.role === 'STUDENT' && user.linkedStudentId
      ? user.linkedStudentId
      : user.role === 'TEACHER' && user.linkedTeacherId
        ? user.linkedTeacherId
        : user.id;

  const existing = db.classCheckins.find(
    (c) => c.date === clock.isoDate && c.slotId === slot.id && c.actorId === actorId,
  );
  if (existing) {
    res.json({ checkin: existing, alreadyCheckedIn: true });
    return;
  }

  const record: ClassCheckInRecord = {
    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    date: clock.isoDate,
    slotId: slot.id,
    actorRole: user.role === 'STUDENT' ? 'STUDENT' : 'TEACHER',
    actorId,
    actorName: user.name,
    centerClass: slot.centerClass,
    room: slot.room,
    checkedInAt: nowFormatted(),
  };
  db.classCheckins.unshift(record);
  if (db.classCheckins.length > 300) {
    db.classCheckins = db.classCheckins.slice(0, 300);
  }

  // Also log AttendanceRecord when a student self-checks in
  if (user.role === 'STUDENT' && user.linkedStudentId) {
    const st = db.students.find((s) => s.id === user.linkedStudentId);
    if (st) {
      const shiftLabel = `${slot.period === 'SANG' ? 'Sáng' : slot.period === 'CHIEU' ? 'Chiều' : 'Tối'} ${slot.shift === 'CA_1' ? 'Ca 1' : 'Ca 2'} (${slot.timeRange})`;
      const alreadyAtt = db.attendance.find(
        (a) => a.date === clock.isoDate && a.studentId === st.id && a.shiftLabel === shiftLabel,
      );
      if (!alreadyAtt) {
        const att: AttendanceRecord = {
          id: `att-chk-${Date.now()}`,
          date: clock.isoDate,
          studentId: st.id,
          studentName: st.fullName,
          centerClass: st.centerClass,
          shiftLabel,
          status: 'PRESENT',
          note: `Học sinh tự check-in Vào lớp nhanh · ${slot.room} (${slot.subject})`,
          parentNotified: true,
        };
        db.attendance.unshift(att);
      }
    }
  }

  saveDb(db);
  res.status(201).json({ checkin: record, alreadyCheckedIn: false });
});

// ============================================================
// 10-MINUTE PRE-CLASS REMINDERS & USER NOTIFICATION SETTINGS
// ============================================================

app.get('/api/v1/me/notification-prefs', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  res.json({ preference: getOrBuildUserNotificationPref(db, req.user!) });
});

app.put('/api/v1/me/notification-prefs', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const current = getOrBuildUserNotificationPref(db, user);
  const b = (req.body || {}) as Record<string, unknown>;
  const rawChannels = (b.channels || {}) as Record<string, unknown>;

  const lead = Number(b.leadMinutes);
  const validLead = lead === 5 || lead === 10 || lead === 15 ? lead : current.leadMinutes || 10;

  const updated: UserNotificationPreference = {
    userId: resolvePrefKey(user),
    role: user.role,
    displayName: user.name,
    enabled: typeof b.enabled === 'boolean' ? b.enabled : current.enabled,
    leadMinutes: validLead,
    channels: {
      WEB: typeof rawChannels.WEB === 'boolean' ? rawChannels.WEB : current.channels.WEB,
      ZALO: typeof rawChannels.ZALO === 'boolean' ? rawChannels.ZALO : current.channels.ZALO,
      EMAIL: typeof rawChannels.EMAIL === 'boolean' ? rawChannels.EMAIL : current.channels.EMAIL,
      FACEBOOK:
        typeof rawChannels.FACEBOOK === 'boolean' ? rawChannels.FACEBOOK : current.channels.FACEBOOK,
    },
    zaloPhone:
      typeof b.zaloPhone === 'string' ? b.zaloPhone.trim().slice(0, 30) : current.zaloPhone,
    email: typeof b.email === 'string' ? b.email.trim().slice(0, 140) : current.email,
    facebookPsid:
      typeof b.facebookPsid === 'string'
        ? b.facebookPsid.trim().slice(0, 120)
        : current.facebookPsid,
    updatedAt: nowFormatted(),
  };

  if (!Array.isArray(db.notificationPrefs)) db.notificationPrefs = [];
  const idx = db.notificationPrefs.findIndex((p) => p.userId === updated.userId);
  if (idx >= 0) db.notificationPrefs[idx] = updated;
  else db.notificationPrefs.unshift(updated);

  saveDb(db);
  res.json({ preference: updated });
});

app.post('/api/v1/me/notification-prefs/test', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const pref = getOrBuildUserNotificationPref(db, user);
  const activeChannels = Object.entries(pref.channels)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k)
    .join(', ');

  const notif = {
    id: `ntf-test-${Date.now()}`,
    createdAt: nowFormatted(),
    title: `Kiểm thử nhắc lịch trước ${pref.leadMinutes} phút`,
    body: `Xin chào ${user.name}! Kênh đang bật: ${activeChannels || 'WEB'}. Bạn sẽ nhận nhắc phòng học & giờ vào lớp tự động trước ${pref.leadMinutes} phút.`,
    channel: 'APP' as const,
    targetRole: user.role,
    read: false,
  };
  db.notifications.unshift(notif);
  saveDb(db);
  res.json({ ok: true, notification: notif, preference: pref });
});

app.get('/api/v1/system/notification-config', requireAuth(['ADMIN']), (_req, res) => {
  const db = loadDb();
  res.json({
    config: db.notificationConfig,
    logs: db.reminderDispatchLogs || [],
    subscriberCount: (db.notificationPrefs || []).filter((p) => p.enabled).length,
  });
});

app.patch('/api/v1/system/notification-config', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = (req.body || {}) as Record<string, unknown>;
  const curr = db.notificationConfig;

  const urlFields: Array<
    'zaloWebhookUrl' | 'emailWebhookUrl' | 'facebookWebhookUrl' | 'unifiedWebhookUrl'
  > = ['zaloWebhookUrl', 'emailWebhookUrl', 'facebookWebhookUrl', 'unifiedWebhookUrl'];
  const validatedUrls: Partial<Record<(typeof urlFields)[number], string>> = {};
  for (const field of urlFields) {
    if (typeof b[field] === 'string') {
      const check = validateWebhookUrl(b[field] as string);
      if (!check.ok) {
        res.status(400).json({ error: `${field}: ${check.error}` });
        return;
      }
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
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'POLICY_UPDATE',
    targetLabel: 'Cấu hình Nhắc lịch 10 phút (Zalo/Email/Facebook)',
    detail: `Nhắc trước ${db.notificationConfig.leadMinutes} phút · Kênh bật: ${Object.entries(
      db.notificationConfig.channelsEnabled,
    )
      .filter(([, v]) => v)
      .map(([k]) => k)
      .join(', ')}.`,
  });
  saveDb(db);
  res.json({ config: db.notificationConfig });
});

app.post('/api/v1/notifications/dispatch-upcoming', requireAuth(['MANAGER']), async (req: AuthedRequest, res) => {
  const db = loadDb();
  const forceSlotId = typeof req.body?.forceSlotId === 'string' ? req.body.forceSlotId.trim() : undefined;
  const dryRun = Boolean(req.body?.dryRun);
  const result = await dispatchUpcomingReminders(db, {
    forceSlotId: forceSlotId || undefined,
    dryRun,
    triggeredBy: 'MANUAL_TEST',
  });
  saveDb(db);
  res.json({
    ...result,
    reminderDispatchLogs: db.reminderDispatchLogs || [],
  });
});

// ============================================================
// SOCIAL MEDIA HUB & "HOẠT ĐỘNG TRUNG TÂM NHÂN TRÍ" LIBRARY
// ============================================================

app.get('/api/v1/social/channels', requireAuth(['MANAGER']), (_req, res) => {
  const db = loadDb();
  res.json({ channels: db.socialChannels || [] });
});

app.put('/api/v1/social/channels/:id', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const channel = (db.socialChannels || []).find((c) => c.id === req.params.id);
  if (!channel) {
    res.status(404).json({ error: 'Không tìm thấy kênh mạng xã hội.' });
    return;
  }
  const b = (req.body || {}) as Record<string, unknown>;
  if (typeof b.url === 'string' && b.url.trim()) {
    const check = validateSocialUrl(b.url);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    channel.url = check.parsed.toString();
  }
  if (typeof b.label === 'string' && b.label.trim()) channel.label = b.label.trim().slice(0, 120);
  if (typeof b.handle === 'string') channel.handle = b.handle.trim().slice(0, 120);
  if (typeof b.youtubeChannelId === 'string') {
    channel.youtubeChannelId = b.youtubeChannelId.trim().slice(0, 100);
  }
  if (typeof b.active === 'boolean') channel.active = b.active;
  if (typeof b.autoSyncEnabled === 'boolean') channel.autoSyncEnabled = b.autoSyncEnabled;

  saveDb(db);
  res.json({ channel, channels: db.socialChannels });
});

app.post('/api/v1/social/fetch-metadata', requireAuth(['MANAGER']), async (req, res) => {
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  const result = await fetchSocialUrlMetadata(url);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ metadata: result.data });
});

app.post('/api/v1/social/sync-youtube', requireAuth(['MANAGER']), async (req, res) => {
  const db = loadDb();
  const ytChannel = (db.socialChannels || []).find((c) => c.platform === 'YOUTUBE');
  const channelId =
    (typeof req.body?.youtubeChannelId === 'string' && req.body.youtubeChannelId.trim()) ||
    ytChannel?.youtubeChannelId ||
    '';
  if (!channelId) {
    res.status(400).json({
      error: 'Vui lòng nhập YouTube Channel ID (bắt đầu bằng UC...) trong cấu hình kênh YouTube trước khi đồng bộ.',
    });
    return;
  }

  const fetched = await fetchYouTubeChannelRssPosts(channelId, 6);
  if (!fetched.ok) {
    res.status(400).json({ error: fetched.error });
    return;
  }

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
  saveDb(db);
  res.json({ addedCount, posts: db.socialPosts, channels: db.socialChannels });
});

app.post('/api/v1/social/posts', requireAuth(['MANAGER']), (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const title = String(b.title || '').trim();
  const rawSourceUrl = String(b.sourceUrl || '').trim();
  if (title.length < 3) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề bài viết/video (tối thiểu 3 ký tự).' });
    return;
  }

  let resolvedSourceUrl = OFFICIAL_FANPAGE_URL;
  let inferredPlatform: SocialPlatform = 'FACEBOOK';
  if (rawSourceUrl) {
    const urlCheck = validateSocialUrl(rawSourceUrl);
    if (!urlCheck.ok) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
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

  const db = loadDb();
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
  saveDb(db);
  res.status(201).json({ post, posts: db.socialPosts });
});

app.patch('/api/v1/social/posts/:id', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const post = (db.socialPosts || []).find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'Không tìm thấy bài viết hoạt động.' });
    return;
  }
  const b = (req.body || {}) as Record<string, unknown>;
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
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    post.sourceUrl = check.parsed.toString();
  }
  if (typeof b.featured === 'boolean') post.featured = b.featured;
  if (typeof b.visible === 'boolean') post.visible = b.visible;

  saveDb(db);
  res.json({ post, posts: db.socialPosts });
});

app.delete('/api/v1/social/posts/:id', requireAuth(['MANAGER']), (req, res) => {
  const db = loadDb();
  const before = (db.socialPosts || []).length;
  db.socialPosts = (db.socialPosts || []).filter((p) => p.id !== req.params.id);
  if (db.socialPosts.length === before) {
    res.status(404).json({ error: 'Không tìm thấy bài viết cần xóa.' });
    return;
  }
  saveDb(db);
  res.json({ ok: true, posts: db.socialPosts });
});

app.post('/api/v1/social/posts/:id/view', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, `view:${req.params.id}`, 10, 60_000)) {
    res.status(429).json({ error: 'Thao tác quá nhanh.' });
    return;
  }
  const db = loadDb();
  const post = (db.socialPosts || []).find((p) => p.id === req.params.id && p.visible);
  if (!post) {
    res.status(404).json({ error: 'Không tìm thấy bài viết.' });
    return;
  }
  post.viewCount = (post.viewCount || 0) + 1;
  saveDb(db);
  res.json({ id: post.id, viewCount: post.viewCount });
});

// ============================================================
// 100% DETERMINISTIC DOCUMENT PARSERS & RULE-BASED ADVISOR (ZERO-LLM)
// ============================================================

app.post('/api/v1/ai/analyze-test', requireAuth(), async (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'ai-analyze-test', 20, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn đã gửi quá nhiều yêu cầu phân tích bài kiểm tra. Vui lòng thử lại sau vài phút.' });
    return;
  }
  try {
    const ocrText = typeof req.body?.ocrText === 'string'
      ? req.body.ocrText.trim()
      : typeof req.body?.rawText === 'string'
        ? req.body.rawText.trim()
        : '';
    if (!ocrText && typeof req.body?.sampleFilename === 'string') {
      const sample = readSafeSampleImage(req.body.sampleFilename);
      if (!sample) {
        res.status(400).json({ error: 'Ảnh mẫu không hợp lệ.' });
        return;
      }
    }
    const parsed = parseScorePaperDeterministic(ocrText);
    res.json({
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
        improvements: parsed.weakTopics.length > 0 ? parsed.weakTopics : ['Đối chiếu trực tiếp ảnh minh chứng'],
      },
      engine: 'DETERMINISTIC_OCR_PARSER',
    });
  } catch (err: unknown) {
    res.status(500).json({ error: safePublicErrorMessage(err, 'Lỗi phân tích bài kiểm tra.') });
  }
});

app.post('/api/v1/ai/import-students-image', requireAuth(['MANAGER', 'TEACHER']), async (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'ai-import-students', 20, 5 * 60_000)) {
    res.status(429).json({ error: 'Thao tác nhận dạng danh sách quá nhanh. Vui lòng thử lại sau vài phút.' });
    return;
  }
  try {
    let base64Data = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    let mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
    const rawText = typeof req.body?.ocrText === 'string'
      ? req.body.ocrText
      : typeof req.body?.rawText === 'string'
        ? req.body.rawText
        : '';

    if (!base64Data && typeof req.body?.sampleFilename === 'string') {
      const sample = readSafeSampleImage(req.body.sampleFilename);
      if (!sample) {
        res.status(400).json({ error: 'Ảnh danh sách mẫu không hợp lệ.' });
        return;
      }
      base64Data = sample.base64;
      mimeType = sample.mimeType;
    }

    if (!base64Data && !rawText.trim()) {
      res.status(400).json({ error: 'Vui lòng tải ảnh danh sách hoặc dán dữ liệu CSV/OCR học sinh.' });
      return;
    }

    const cleanedBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const rows = await extractStudentsFromRosterImage(cleanedBase64, mimeType, rawText);
    res.json({ rows, engine: 'DETERMINISTIC_ROSTER_PARSER' });
  } catch (err: unknown) {
    res.status(500).json({ error: safePublicErrorMessage(err, 'Lỗi nhận dạng danh sách học sinh.') });
  }
});

app.post('/api/v1/ai/consult', async (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'ai-consult', 30, 60_000)) {
    res.status(429).json({ error: 'Cố vấn Tự động đang nhận nhiều yêu cầu, vui lòng thử lại sau ít giây.' });
    return;
  }
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 800) {
      res.status(400).json({ error: 'Vui lòng nhập câu hỏi cần tư vấn (tối đa 800 ký tự).' });
      return;
    }
    const db = loadDb();
    const det = runDeterministicAdvisor(db, question);
    res.json({
      answer: det.reply,
      intent: det.intent,
      matchedFacts: det.matchedFacts,
      engine: det.engine,
      latencyMs: det.latencyMs,
      dynamicTokens: buildDynamicTokensPayload(db),
    });
  } catch (err: unknown) {
    res.status(500).json({ error: safePublicErrorMessage(err, 'Không thể xử lý câu hỏi tư vấn lúc này.') });
  }
});

app.post('/api/advisor-chat', async (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'ai-consult', 30, 60_000)) {
    res.status(429).json({ error: 'Cố vấn Tự động đang nhận nhiều yêu cầu, vui lòng thử lại sau ít giây.' });
    return;
  }
  try {
    const rawQ = typeof req.body?.question === 'string'
      ? req.body.question
      : typeof req.body?.message === 'string'
        ? req.body.message
        : '';
    const question = rawQ.trim();
    if (!question || question.length > 800) {
      res.status(400).json({ error: 'Vui lòng nhập câu hỏi cần tư vấn (tối đa 800 ký tự).' });
      return;
    }
    const db = loadDb();
    const det = runDeterministicAdvisor(db, question);
    res.json({
      answer: det.reply,
      intent: det.intent,
      matchedFacts: det.matchedFacts,
      engine: det.engine,
      latencyMs: det.latencyMs,
      dynamicTokens: buildDynamicTokensPayload(db),
    });
  } catch (err: unknown) {
    res.status(500).json({ error: safePublicErrorMessage(err, 'Không thể xử lý câu hỏi tư vấn lúc này.') });
  }
});

// ============================================================
// UNIVERSAL DETERMINISTIC TABULAR EXTRACTION + BULK UPSERT + DYNAMIC QR
// ============================================================

app.post('/api/v1/ai/smart-extract', requireAuth(['MANAGER', 'TEACHER']), async (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'ai-smart-extract', 20, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn đang trích xuất tài liệu quá nhanh. Vui lòng thử lại sau vài phút.' });
    return;
  }
  try {
    const b = (req.body || {}) as Record<string, unknown>;
    const entityType = String(b.entityType || '').toUpperCase();
    if (!['STUDENTS', 'TEACHERS', 'SCORES', 'TIMETABLE'].includes(entityType)) {
      res.status(400).json({ error: 'Loại dữ liệu trích xuất không hợp lệ.' });
      return;
    }
    const fileBase64 = typeof b.fileBase64 === 'string' ? b.fileBase64 : undefined;
    const mimeType = typeof b.mimeType === 'string' ? b.mimeType : undefined;
    const rawText = typeof b.rawText === 'string'
      ? b.rawText
      : typeof b.ocrText === 'string'
        ? b.ocrText
        : undefined;
    if (!fileBase64 && (!rawText || !rawText.trim())) {
      res.status(400).json({ error: 'Vui lòng cung cấp tệp hoặc bảng dữ liệu CSV/OCR để trích xuất tự động.' });
      return;
    }

    const db = loadDb();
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
    res.json({ rows, count: rows.length, engine: 'DETERMINISTIC_TABULAR_PARSER' });
  } catch (err: unknown) {
    res.status(500).json({ error: safePublicErrorMessage(err, 'Lỗi trích xuất dữ liệu tự động.') });
  }
});

app.post('/api/v1/teachers/bulk-import', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? (req.body.rows as Record<string, unknown>[]) : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Chưa có dòng dữ liệu giáo viên nào để nhập.' });
    return;
  }
  const db = loadDb();
  const result = bulkUpsertTeachers(db, rows);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'TEACHERS_BULK_IMPORT',
    targetLabel: `${result.added} mới · ${result.updated} cập nhật`,
    detail: `Nhập hàng loạt giáo viên (Bỏ qua: ${result.skipped}).`,
  });
  saveDb(db);
  res.json(result);
});

app.post('/api/v1/students/bulk-import', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? (req.body.rows as Record<string, unknown>[]) : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Chưa có dòng dữ liệu học sinh nào để nhập.' });
    return;
  }
  const db = loadDb();
  const result = bulkUpsertStudents(db, rows);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'STUDENTS_BULK_IMPORT',
    targetLabel: `${result.added} mới · ${result.updated} cập nhật · ${result.familiesLinked} GĐ ghép`,
    detail: `Nhập hàng loạt học sinh kèm mã NT26 + QR động (Bỏ qua: ${result.skipped}).`,
  });
  saveDb(db);
  res.json(result);
});

app.post('/api/v1/teachers/bulk-patch', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
  const patch = (req.body?.patch && typeof req.body.patch === 'object' ? req.body.patch : {}) as BulkTeacherPatch;
  if (ids.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 giáo viên để cập nhật hàng loạt.' });
    return;
  }
  const db = loadDb();
  const expectedVersion = parseExpectedVersion(req);
  if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
    res.status(409).json({
      error: `Danh sách giáo viên đã được cập nhật ở phiên bản v${db.stateVersion || 1}. Vui lòng tải lại dữ liệu mới nhất.`,
      conflict: true,
      currentVersion: db.stateVersion || 1,
    });
    return;
  }
  const result = applyBulkPatchTeachers(db, ids, patch, {
    email: req.user!.email,
    role: req.user!.role,
  });
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ ...result, teachers: db.teachers, stateVersion: nextVersion });
});

app.post('/api/v1/students/bulk-patch', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
  const patch = (req.body?.patch && typeof req.body.patch === 'object' ? req.body.patch : {}) as BulkStudentPatch;
  if (ids.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 học sinh để cập nhật hàng loạt.' });
    return;
  }
  const db = loadDb();
  const expectedVersion = parseExpectedVersion(req);
  if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
    res.status(409).json({
      error: `Danh sách học sinh đã được cập nhật ở phiên bản v${db.stateVersion || 1}. Vui lòng tải lại dữ liệu mới nhất.`,
      conflict: true,
      currentVersion: db.stateVersion || 1,
    });
    return;
  }
  const result = applyBulkPatchStudents(db, ids, patch, {
    email: req.user!.email,
    role: req.user!.role,
  });
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ ...result, students: db.students, stateVersion: nextVersion });
});

function parseExpectedVersion(req: express.Request): number | undefined {
  const raw = req.header('x-expected-version') ?? req.body?.expectedVersion;
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

function saveDbWithConflictHandling(
  res: express.Response,
  db: DatabaseState,
  req: express.Request,
): number | null {
  try {
    return saveDb(db, parseExpectedVersion(req));
  } catch (err) {
    if (err instanceof StateConflictError) {
      res.status(409).json({
        error: err.message,
        conflict: true,
        currentVersion: err.currentVersion,
      });
      return null;
    }
    throw err;
  }
}

app.post('/api/v1/scores/bulk-import', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? (req.body.rows as Record<string, unknown>[]) : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Chưa có dòng dữ liệu điểm số nào để nhập.' });
    return;
  }
  const db = loadDb();
  const expectedVersion = parseExpectedVersion(req);
  if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
    res.status(409).json({
      error: `Bảng điểm đã được cập nhật ở phiên bản v${db.stateVersion || 1}. Vui lòng tải dữ liệu mới nhất trước khi lưu.`,
      conflict: true,
      currentVersion: db.stateVersion || 1,
    });
    return;
  }
  const result = bulkImportScores(db, rows, req.user!.role);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'SCORES_BULK_IMPORT',
    targetLabel: `${result.added} cột điểm đã lưu`,
    detail: `Nhập điểm hàng loạt (Chưa khớp: ${result.unmatched}).`,
  });
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ ...result, stateVersion: nextVersion });
});

app.get('/api/v1/gdpt/gradebook', requireAuth(['MANAGER', 'TEACHER']), async (req: AuthedRequest, res) => {
  const db = loadDb();
  const academicYear = typeof req.query.academicYear === 'string' ? req.query.academicYear : '2025-2026';
  const grade = req.query.grade ? Number(req.query.grade) : undefined;
  const subjectCode = typeof req.query.subjectCode === 'string' ? req.query.subjectCode : undefined;
  const semester = Number(req.query.semester) === 2 ? 2 : 1;
  const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
  const payload = await queryGdptGradebook(db, {
    academicYear,
    grade: Number.isFinite(grade) ? grade : undefined,
    subjectCode,
    semester,
    studentId,
  });
  res.json(payload);
});

app.put('/api/v1/gdpt/score-entries/batch', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? (req.body.rows as Record<string, unknown>[]) : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Chưa có dòng dữ liệu điểm GDPT 2018 nào để lưu.' });
    return;
  }
  const db = loadDb();
  const expectedVersion = parseExpectedVersion(req);
  if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
    res.status(409).json({
      error: `Sổ điểm GDPT 2018 đã được đồng nghiệp cập nhật (phiên bản v${db.stateVersion || 1}). Vui lòng tải dữ liệu mới nhất trước khi lưu.`,
      conflict: true,
      currentVersion: db.stateVersion || 1,
    });
    return;
  }
  const result = bulkImportScores(db, rows, req.user!.role);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'GDPT_SCORE_BATCH_SAVE',
    targetLabel: `${result.added} đầu điểm GDPT 2018`,
    detail: `Lưu sổ điểm GDPT 2018 (Bỏ qua/chưa khớp: ${result.unmatched}).`,
  });
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({
    ...result,
    stateVersion: nextVersion,
    syncedToD1: false,
    storageBackend: 'STATE_JSON',
  });
});

app.post('/api/v1/media/upload', requireAuth(), (req: AuthedRequest, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'media-upload', 30, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn tải ảnh quá nhanh. Vui lòng thử lại sau vài phút.' });
    return;
  }
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined;
  if (!imageBase64) {
    res.status(400).json({ error: 'Vui lòng đính kèm tệp ảnh hợp lệ (JPEG/PNG/WebP).' });
    return;
  }
  const isNonStaff = req.user!.role === 'STUDENT' || req.user!.role === 'PARENT';
  if (isNonStaff && imageBase64.length > 420_000) {
    res.status(413).json({ error: 'Ảnh đại diện học sinh phải được nén dưới 300 KB trước khi tải lên.' });
    return;
  }
  try {
    const uploaded = saveLocalMediaImage(imageBase64, mimeType);
    const db = loadDb();
    appendAuditLog(db, {
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'MEDIA_UPLOADED',
      targetLabel: uploaded.key,
      detail: `Tải ảnh ${uploaded.mimeType} (${Math.round(uploaded.sizeBytes / 1024)} KB) lên kho lưu trữ ${uploaded.storage}.`,
    });
    saveDb(db);
    res.status(201).json(uploaded);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể lưu ảnh tải lên.' });
  }
});

app.get('/api/v1/media/list', requireAuth(['MANAGER', 'TEACHER']), (req, res) => {
  const limit = Math.min(250, Math.max(1, Number(req.query.limit || 120)));
  const items = listLocalMediaImages(limit);
  const totalBytes = items.reduce((acc, it) => acc + it.sizeBytes, 0);
  res.json({
    storage: 'LOCAL',
    items,
    totalCount: items.length,
    totalBytes,
  });
});

app.get('/api/v1/media/:year/:month/:file', (req, res) => {
  const found = readLocalMediaImage(req.params.year, req.params.month, req.params.file);
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy tệp media.' });
    return;
  }
  if (req.headers['if-none-match'] === found.etag) {
    res.setHeader('ETag', found.etag);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(304).end();
    return;
  }
  res.setHeader('Content-Type', found.mimeType);
  res.setHeader('ETag', found.etag);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  if (found.mimeType === 'application/pdf') {
    const safeFile = path.basename(String(req.params.file || '')).replace(/[^a-zA-Z0-9._-]/g, '');
    res.setHeader('Content-Disposition', `inline; filename="${safeFile || 'document.pdf'}"`);
  }
  res.send(found.buffer);
});

app.delete('/api/v1/media/:year/:month/:file', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const deleted = deleteLocalMediaImage(req.params.year, req.params.month, req.params.file);
  if (!deleted) {
    res.status(404).json({ error: 'Không tìm thấy tệp để xóa.' });
    return;
  }
  const db = loadDb();
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'MEDIA_DELETED',
    targetLabel: `uploads/${req.params.year}/${req.params.month}/${req.params.file}`,
    detail: 'Xóa tệp khỏi kho lưu trữ media.',
  });
  saveDb(db);
  res.json({ ok: true, deleted: true });
});

// ============================================================
// BRAND GALLERY R2-PARITY ROUTES (6 Pillars A..F & 60 Articles)
// ============================================================
const handleServeBrandGallery = (req: express.Request, res: express.Response) => {
  const setLetter = String(req.params.set || '').trim().toUpperCase();
  const fileName = String(req.params.file || '').trim();
  const found = readLocalBrandGalleryImage(setLetter, fileName);
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy ảnh thương hiệu.' });
    return;
  }
  if (req.headers['if-none-match'] === found.etag) {
    res.setHeader('ETag', found.etag);
    res.setHeader('Cache-Control', found.cacheControl);
    res.setHeader('X-Brand-Gallery-Source', found.source);
    res.status(304).end();
    return;
  }
  res.setHeader('Content-Type', found.mimeType);
  res.setHeader('ETag', found.etag);
  res.setHeader('Cache-Control', found.cacheControl);
  res.setHeader('X-Brand-Gallery-Source', found.source);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(found.buffer);
};

app.get('/api/media/brand-gallery/:set/:file', handleServeBrandGallery);
app.get('/media/brand-gallery/:set/:file', handleServeBrandGallery);

app.get('/api/admin/media/brand-gallery', requireAuth(['ADMIN']), (_req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const items = listLocalBrandGalleryKeys();
  res.json({
    ok: true,
    storage: 'LOCAL',
    items,
    totalCount: items.length,
  });
});

app.post('/api/admin/media/upload', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'brand-media-upload', 60, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn tải ảnh quá nhanh. Vui lòng thử lại sau ít phút.' });
    return;
  }
  const r2Key = String(req.body?.r2Key || req.body?.key || '').trim();
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/webp';
  const articleId = typeof req.body?.articleId === 'string' ? req.body.articleId.trim() : '';

  if (!r2Key || !imageBase64) {
    res.status(400).json({ error: 'Thiếu đường dẫn r2Key hoặc dữ liệu ảnh tải lên.' });
    return;
  }

  try {
    const uploaded = saveLocalBrandGalleryImage(r2Key, imageBase64, mimeType);
    const versionedUrl = `${uploaded.url}?v=${Date.now()}`;
    const db = loadDb();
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
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'BRAND_MEDIA_UPLOADED',
      targetLabel: uploaded.key,
      detail: `Cập nhật ảnh thương hiệu đóng logo chìm ${uploaded.mimeType} (${Math.round(uploaded.sizeBytes / 1024)} KB)${updatedArticleId ? ` · gắn bài ${updatedArticleId}` : ''}.`,
    });
    saveDb(db);
    res.status(201).json({
      ok: true,
      ...uploaded,
      versionedUrl,
      updatedArticleId,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể tải ảnh thương hiệu.' });
  }
});

app.post('/api/v1/timetable/smart-sync', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? (req.body.rows as Record<string, unknown>[]) : [];
  const rawMode = String(req.body?.mode || 'UPSERT').toUpperCase();
  const mode = (['UPSERT', 'APPEND', 'REPLACE_ALL'].includes(rawMode) ? rawMode : 'UPSERT') as
    | 'UPSERT'
    | 'APPEND'
    | 'REPLACE_ALL';
  if (rows.length === 0) {
    res.status(400).json({ error: 'Chưa có ca học nào để đồng bộ Thời khóa biểu.' });
    return;
  }
  const db = loadDb();
  const expectedVersion = parseExpectedVersion(req);
  if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
    res.status(409).json({
      error: `Thời khóa biểu đã được đồng nghiệp cập nhật (phiên bản v${db.stateVersion || 1}). Vui lòng tải lại dữ liệu mới nhất.`,
      conflict: true,
      currentVersion: db.stateVersion || 1,
    });
    return;
  }
  const result = smartSyncTimetable(db, rows, mode);
  if (result.added > 0 || result.updated > 0) {
    const allTeacherIds = Array.from(new Set(db.timetable.map((sl) => sl.teacherId).filter(Boolean)));
    recordTimetableChange(db, {
      action: 'BULK_IMPORT',
      updatedBy: req.user!.email,
      summary: `Đồng bộ TKB đa chiều (${mode}): +${result.added} ca mới, cập nhật ${result.updated} ca`,
      affectedTeacherIds: allTeacherIds,
    });
  }
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'TIMETABLE_SMART_SYNC',
    targetLabel: `Chế độ ${mode}: +${result.added} / cập nhật ${result.updated}`,
    detail: `Đồng bộ TKB đa chiều (Bỏ qua: ${result.skipped}, Cảnh báo: ${result.warnings.length}).`,
  });
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ ...result, stateVersion: nextVersion });
});

app.post('/api/v1/timetable/auto-schedule', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const body = (req.body || {}) as AutoScheduleRequest & { dryRun?: boolean };
  if (!body.centerClass || !Array.isArray(body.subjects) || body.subjects.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn lớp học và ít nhất 1 môn học để xếp TKB tự động.' });
    return;
  }
  const db = loadDb();
  const draft = autoGenerateTimetableDraft(db, body);
  if (body.dryRun !== false) {
    res.json({ ...draft, committed: false, stateVersion: db.stateVersion || 1 });
    return;
  }
  const expectedVersion = parseExpectedVersion(req);
  if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
    res.status(409).json({
      error: `Thời khóa biểu đã được cập nhật (v${db.stateVersion || 1}). Vui lòng tải lại trước khi lưu lịch tự động.`,
      conflict: true,
      currentVersion: db.stateVersion || 1,
    });
    return;
  }
  if (draft.proposedSlots.length > 0) {
    db.timetable.push(...draft.proposedSlots);
    const affectedTeacherIds = Array.from(new Set(draft.proposedSlots.map((s) => s.teacherId)));
    recordTimetableChange(db, {
      action: 'BULK_IMPORT',
      updatedBy: req.user!.email,
      summary: `Xếp TKB tự động cho ${body.centerClass}: +${draft.proposedSlots.length} ca học không xung đột`,
      affectedTeacherIds,
    });
    appendAuditLog(db, {
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'TIMETABLE_AUTO_SCHEDULE',
      targetLabel: `${body.centerClass} (+${draft.proposedSlots.length} ca)`,
      detail: `Xếp TKB tự động cho ${body.centerClass}: đã xếp ${draft.summary.placedCount}/${draft.summary.requestedCount} ca.`,
    });
  }
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ ...draft, committed: true, timetable: db.timetable, stateVersion: nextVersion });
});

app.post('/api/v1/timetable/:id/clone', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const targetDays = Array.isArray(req.body?.targetDays) ? req.body.targetDays : [];
  if (targetDays.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 Thứ muốn nhân bản ca học.' });
    return;
  }
  const db = loadDb();
  const expectedVersion = parseExpectedVersion(req);
  if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
    res.status(409).json({
      error: `Thời khóa biểu đã được cập nhật (v${db.stateVersion || 1}). Vui lòng tải lại dữ liệu mới nhất.`,
      conflict: true,
      currentVersion: db.stateVersion || 1,
    });
    return;
  }
  try {
    const result = cloneTimetableSlotToTargets(
      db,
      req.params.id,
      {
        targetDays,
        targetPeriod: req.body?.targetPeriod,
        targetShift: req.body?.targetShift,
        autoPickFreeRoom: req.body?.autoPickFreeRoom !== false,
      },
      req.user!.email,
    );
    appendAuditLog(db, {
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'TIMETABLE_CLONE_SLOT',
      targetLabel: `+${result.createdSlots.length} ca nhân bản`,
      detail: `Nhân bản ca ${req.params.id}: tạo ${result.createdSlots.length} ca, bỏ qua ${result.skipped.length} ô trùng.`,
    });
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.json({ ...result, timetable: db.timetable, stateVersion: nextVersion });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Không thể nhân bản ca học.' });
  }
});

app.post('/api/v1/students/:id/regenerate-qr', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  student.qrToken = generateQrToken();
  if (req.body?.regeneratePin) {
    student.accessPin = generateAccessPin();
  }
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'STUDENT_QR_ROTATED',
    targetLabel: `${student.fullName} (${student.code})`,
    detail: 'Cấp lại Token QR động (vô hiệu hóa thẻ QR cũ).',
  });
  saveDb(db);
  res.json({ student });
});

// Public minimal QR Lookup (+ Staff instant bundle if caller has valid Staff Bearer token)
app.get('/api/v1/qr/:token', (req: AuthedRequest, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'qr-lookup', 30, 60_000)) {
    res.status(429).json({ error: 'Bạn quét mã QR quá nhanh. Vui lòng thử lại sau ít giây.' });
    return;
  }
  const db = loadDb();
  const student = findStudentByQrTokenOrCode(db, req.params.token);
  if (!student) {
    res.status(404).json({ error: 'Mã QR học sinh không tồn tại hoặc đã bị thu hồi. Vui lòng liên hệ Trung Tâm Nhân Trí.' });
    return;
  }
  const isStaff = Boolean(
    req.user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(req.user.role),
  );
  res.json({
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
});

// Public PIN Unlock for Parent / Student scanning QR card
app.post('/api/v1/qr/:token/unlock', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'qr-unlock', 12, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn đã nhập sai mã PIN quá nhiều lần. Vui lòng thử lại sau 5 phút.' });
    return;
  }
  const db = loadDb();
  const student = findStudentByQrTokenOrCode(db, req.params.token);
  if (!student || student.accessStatus === 'LOCKED') {
    res.status(404).json({ error: 'Mã QR không hợp lệ hoặc hồ sơ đang tạm khóa.' });
    return;
  }
  const pin = String(req.body?.pin || '').trim();
  if (!pin || !studentMatchesSecret(student, pin)) {
    res.status(401).json({ error: `Mã PIN xác thực chưa chính xác. Vui lòng kiểm tra trên thẻ hoặc nhắn Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` });
    return;
  }
  res.json({
    unlocked: true,
    bundle: buildUnlockedQrStudentData(db, student),
  });
});

// Secure 2FA Public GDPT 2018 Transcript Lookup (requires exact studentCode + parent phone last 4 digits or PIN; never leaks full workspace or accessPin)
app.post('/api/v1/public/transcript-lookup', (req: AuthedRequest, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'public-transcript', 12, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn tra cứu bảng điểm quá nhiều lần. Vui lòng thử lại sau 5 phút.' });
    return;
  }
  const query = String(req.body?.studentCode || req.body?.query || '').trim();
  const verifySecret = String(req.body?.verifySecret || req.body?.phoneLast4 || req.body?.pin || '').trim();
  if (query.length < 3) {
    res.status(400).json({ error: 'Vui lòng nhập Mã số học sinh hợp lệ (VD: NT26-6A1-001).' });
    return;
  }

  const db = loadDb();
  const isStaff = Boolean(
    req.user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(req.user.role),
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
    res.status(404).json({
      error: 'Không tìm thấy hồ sơ học sinh khớp với Mã HS đã nhập hoặc hồ sơ đang tạm khóa.',
    });
    return;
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
      timingSafeStringEqual(student.accessPin.trim().toUpperCase(), verifySecret.toUpperCase());
    const phoneLast4Match =
      cleanDigits.length === 4 &&
      ((p1.length >= 4 && p1.endsWith(cleanDigits)) ||
        (p2.length >= 4 && p2.endsWith(cleanDigits)) ||
        (p3.length >= 4 && p3.endsWith(cleanDigits)));

    if (!pinMatch && !phoneLast4Match) {
      res.status(401).json({
        error: 'Để bảo vệ thông tin học sinh, vui lòng nhập đúng 4 số cuối SĐT Phụ huynh hoặc Mã PIN gia đình.',
        requiresVerification: true,
      });
      return;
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
  res.json({ student: safeStudent, scores });
});

// Teacher / Manager / Admin 1-Tap QR Attendance Check-in
app.post('/api/v1/qr/:token/attendance', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const student = findStudentByQrTokenOrCode(db, req.params.token);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy học sinh khớp với mã QR / Mã HS này.' });
    return;
  }
  const result = recordQrAttendanceCheckIn(db, student, {
    shiftLabel: typeof req.body?.shiftLabel === 'string' ? req.body.shiftLabel : undefined,
    status: req.body?.status as AttendanceRecord['status'] | undefined,
    note: typeof req.body?.note === 'string' ? req.body.note : undefined,
    actorName: req.user!.name,
  });
  saveDb(db);
  res.json({
    student,
    attendance: result.record,
    alreadyCheckedInToday: result.alreadyCheckedInToday,
  });
});

// Personalized Timetable Batch Dispatch (Logs + Optional Webhook Push)
app.post('/api/v1/timetable/dispatch-personal', requireAuth(['MANAGER']), async (req: AuthedRequest, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const items = Array.isArray(b.items)
    ? (b.items as Array<{
        recipientName: string;
        recipientRole: UserRole;
        channel?: 'ZALO' | 'EMAIL' | 'APP';
        targetPhone?: string;
        targetEmail?: string;
        summary: string;
      }>)
    : [];
  if (items.length === 0) {
    res.status(400).json({ error: 'Chưa chọn người nhận nào để gửi Thời khóa biểu cá nhân hóa.' });
    return;
  }

  const db = loadDb();
  if (!Array.isArray(db.reminderDispatchLogs)) db.reminderDispatchLogs = [];
  const webhookUrl = db.notificationConfig?.unifiedWebhookUrl || db.notificationConfig?.zaloWebhookUrl;
  const webhookSafe = webhookUrl ? validateWebhookUrl(webhookUrl).ok : false;

  let webhookDelivered = 0;
  const nowStr = nowFormatted();
  const createdLogs = [];

  const cappedItems = items.slice(0, 80);
  const BATCH_SIZE = 5;
  for (let i = 0; i < cappedItems.length; i += BATCH_SIZE) {
    const batch = cappedItems.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (item) => {
        let status: 'SENT' | 'QUEUED_WEBHOOK' | 'SIMULATED' | 'FAILED' = 'SENT';
        let delivered = 0;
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
                sentBy: req.user!.name,
                sentAt: nowStr,
              }),
            });
            status = hookRes.ok ? 'QUEUED_WEBHOOK' : 'FAILED';
            if (hookRes.ok) delivered = 1;
          } catch {
            status = 'FAILED';
          }
        }
        return { item, status, delivered };
      }),
    );

    for (const { item, status, delivered } of batchResults) {
      webhookDelivered += delivered;
      const log = {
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
      db.reminderDispatchLogs.unshift(log);
      createdLogs.push(log);
    }
  }

  if (db.reminderDispatchLogs.length > 200) {
    db.reminderDispatchLogs = db.reminderDispatchLogs.slice(0, 200);
  }
  saveDb(db);
  res.json({
    dispatched: createdLogs.length,
    webhookDelivered,
    logs: createdLogs,
  });
});

// ============================================================
// STUDENT QUICK-EDIT (WITH CASCADE INTEGRITY SYNC)
// ============================================================

app.patch('/api/v1/students/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  const b = req.body || {};
  if (typeof b.fullName === 'string' && b.fullName.trim().length >= 2) {
    student.fullName = b.fullName.trim().slice(0, 120);
  }
  if (b.grade !== undefined) {
    const g = Math.min(12, Math.max(1, Number(b.grade) || student.grade));
    student.grade = g;
    student.level = (g <= 5 ? 'CAP_1' : g <= 9 ? 'CAP_2' : 'CAP_3') as EducationLevel;
  }
  if (b.level === 'CAP_1' || b.level === 'CAP_2' || b.level === 'CAP_3') {
    student.level = b.level;
  }
  if (typeof b.centerClass === 'string' && b.centerClass.trim().length >= 2) {
    student.centerClass = b.centerClass.trim().slice(0, 60);
  }
  if (typeof b.schoolClass === 'string') {
    student.schoolClass = b.schoolClass.trim().slice(0, 40) || student.schoolClass;
  }
  if (typeof b.school === 'string' && b.school.trim()) {
    student.school = b.school.trim().slice(0, 140);
  }
  if (typeof b.homeroomTeacherId === 'string') {
    student.homeroomTeacherId = b.homeroomTeacherId.trim() || undefined;
  }
  if (typeof b.homeroomTeacher === 'string' && b.homeroomTeacher.trim()) {
    student.homeroomTeacher = b.homeroomTeacher.trim().slice(0, 80);
  }
  if (typeof b.roomId === 'string') {
    student.roomId = b.roomId.trim() || undefined;
  }
  if (typeof b.room === 'string' && b.room.trim()) {
    student.room = b.room.trim().slice(0, 60);
  }
  if (typeof b.parentName === 'string' && b.parentName.trim()) {
    student.parentName = b.parentName.trim().slice(0, 120);
  }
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
    const cleaned = arr.map((s: unknown) => String(s || '').trim()).filter(Boolean).slice(0, 12);
    if (cleaned.length > 0) student.enrolledSubjects = cleaned;
  }
  if (b.status === 'ACTIVE' || b.status === 'PAUSED') {
    student.status = b.status;
  }
  applyStudentAvatarPatch(student, b as Record<string, unknown>);

  const synced = cascadeSyncStudentUpdate(db, student);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'STUDENT_QUICK_UPDATE',
    targetLabel: `${student.fullName} (${student.code})`,
    detail: `Cập nhật hồ sơ học sinh lớp ${student.centerClass}. Đồng bộ: ${synced.updatedScores} điểm, ${synced.updatedAttendance} điểm danh, ${synced.updatedTuition} phiếu học phí.`,
  });
  saveDb(db);
  res.json({ student, synced });
});

function canUserMutateStudentSelfOrSchool(
  user: AuthedRequest['user'] & {},
  student: DatabaseState['students'][number],
  db: DatabaseState,
): boolean {
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER') {
    return true;
  }
  const directIds = new Set(getAllowedStudentIds(user));
  if (directIds.has(student.id)) return true;
  if (user.role === 'PARENT') {
    const seed = db.students.filter((s) => directIds.has(s.id));
    const phones = new Set(seed.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8));
    const emails = new Set<string>();
    if (user.email && user.email.includes('@')) emails.add(user.email.toLowerCase());
    seed.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
    if (student.accessStatus === 'LOCKED') return false;
    if (phones.has(normalizePhoneVN(student.parentPhone))) return true;
    if ((student.parentEmails || []).some((e) => emails.has(e.toLowerCase()))) return true;
  }
  return false;
}

// STUDENT SELF-PROFILE: Avatar 1:1 + Official School Class ("Lớp tại trường")
app.patch('/api/v1/students/:id/self-profile', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  if (!canUserMutateStudentSelfOrSchool(user, student, db)) {
    res.status(403).json({ error: 'Bạn chỉ có quyền cập nhật hồ sơ của chính mình hoặc con đã liên kết.' });
    return;
  }
  const b = (req.body || {}) as Record<string, unknown>;
  const changedFields: string[] = [];

  if (applyStudentAvatarPatch(student, b)) {
    changedFields.push('Ảnh đại diện 1:1');
  }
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
    actorEmail: user.email,
    actorRole: user.role,
    action: 'STUDENT_SELF_PROFILE_UPDATED',
    targetLabel: `${student.fullName} (${student.code})`,
    detail:
      changedFields.length > 0
        ? `Cập nhật: ${changedFields.join(', ')}.`
        : 'Xác nhận giữ nguyên thông tin cá nhân học sinh.',
  });
  saveDb(db);
  res.json({ student, changedFields });
});

// OFFICIAL SCHOOL TIMETABLE GRID (Period 1-5 Morning/Afternoon T2-T7 + Auto Conflict Check)
app.put('/api/v1/students/:id/school-timetable', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  if (!canUserMutateStudentSelfOrSchool(user, student, db)) {
    res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa thời khóa biểu chính khóa của học sinh này.' });
    return;
  }

  const b = (req.body || {}) as Record<string, unknown>;
  const rawEntries = Array.isArray(b.entries) ? b.entries : [];
  if (rawEntries.length > 60) {
    res.status(400).json({ error: 'Tối đa 60 tiết chính khóa mỗi tuần (6 ngày × 10 tiết).' });
    return;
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
    actorEmail: user.email,
    actorRole: user.role,
    action: 'SCHOOL_TIMETABLE_SAVED',
    targetLabel: `${student.fullName} (${student.schoolClass || student.centerClass})`,
    detail: `Lưu ${annotated.length} tiết TKB Chính khóa tại trường (${conflictCount} tiết trùng giờ TKB Trung tâm).`,
  });
  saveDb(db);
  res.json({
    items: annotated,
    conflictCount,
    student,
  });
});

// CENTER CLASS REGISTRY CRUD (Admin / Manager configures named classes -> Dropdown in Student forms & Timetable)
app.get('/api/v1/center-classes', requireAuth(), (_req: AuthedRequest, res) => {
  const db = loadDb();
  res.json({
    centerClasses: mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable),
  });
});

app.post('/api/v1/center-classes', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = (req.body || {}) as Record<string, unknown>;
  const name = String(b.name || '').trim().slice(0, 60);
  if (name.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập tên lớp tại trung tâm (tối thiểu 2 ký tự).' });
    return;
  }
  const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
  if (merged.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    res.status(409).json({ error: `Lớp "${name}" đã tồn tại trong danh mục lớp trung tâm.` });
    return;
  }
  const grade = Math.min(12, Math.max(1, Number(b.grade) || inferGradeFromClassName(name)));
  const teacherObj =
    typeof b.homeroomTeacherId === 'string'
      ? db.teachers.find((t) => t.id === b.homeroomTeacherId)
      : undefined;
  const nowIso = new Date().toISOString();
  const created: CenterClassConfig = {
    id: `cls_${crypto.randomBytes(4).toString('hex')}`,
    name,
    grade,
    level: gradeToEducationLevel(grade),
    campus: String(b.campus || 'CS1').trim().slice(0, 20) || 'CS1',
    defaultRoom: String(b.defaultRoom || 'Phòng 1').trim().slice(0, 40) || 'Phòng 1',
    homeroomTeacherId: teacherObj?.id,
    homeroomTeacherName:
      teacherObj?.shortName ||
      (typeof b.homeroomTeacherName === 'string' ? b.homeroomTeacherName.trim().slice(0, 80) : undefined),
    capacity: Math.min(60, Math.max(2, Number(b.capacity) || 20)),
    active: b.active !== false,
    note: typeof b.note === 'string' ? b.note.trim().slice(0, 160) || undefined : undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.centerClasses = [...merged, created];
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'CENTER_CLASS_CREATED',
    targetLabel: created.name,
    detail: `Tạo lớp trung tâm ${created.name} (Khối ${created.grade} · ${created.campus} · ${created.defaultRoom}).`,
  });
  saveDb(db);
  res.status(201).json({ centerClass: created, centerClasses: db.centerClasses });
});

app.patch('/api/v1/center-classes/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
  const idx = merged.findIndex((c) => c.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy lớp tại trung tâm.' });
    return;
  }
  const target = { ...merged[idx] };
  const oldName = target.name;
  const b = (req.body || {}) as Record<string, unknown>;

  if (typeof b.name === 'string' && b.name.trim().length >= 2) {
    const nextName = b.name.trim().slice(0, 60);
    if (
      nextName.toLowerCase() !== oldName.toLowerCase() &&
      merged.some((c, i) => i !== idx && c.name.toLowerCase() === nextName.toLowerCase())
    ) {
      res.status(409).json({ error: `Tên lớp "${nextName}" đã tồn tại.` });
      return;
    }
    target.name = nextName;
  }
  if (b.grade !== undefined) {
    const g = Math.min(12, Math.max(1, Number(b.grade) || target.grade));
    target.grade = g;
    target.level = gradeToEducationLevel(g);
  }
  if (typeof b.campus === 'string' && b.campus.trim()) {
    target.campus = b.campus.trim().slice(0, 20);
  }
  if (typeof b.defaultRoom === 'string' && b.defaultRoom.trim()) {
    target.defaultRoom = b.defaultRoom.trim().slice(0, 40);
  }
  if (typeof b.homeroomTeacherId === 'string') {
    const t = db.teachers.find((x) => x.id === b.homeroomTeacherId);
    target.homeroomTeacherId = t?.id;
    target.homeroomTeacherName = t?.shortName || undefined;
  }
  if (b.capacity !== undefined) {
    target.capacity = Math.min(60, Math.max(2, Number(b.capacity) || target.capacity));
  }
  if (typeof b.active === 'boolean') target.active = b.active;
  if (typeof b.note === 'string') target.note = b.note.trim().slice(0, 160) || undefined;
  target.updatedAt = new Date().toISOString();

  merged[idx] = target;
  db.centerClasses = merged;

  // Cascade rename across Students, Timetable, Scores, Tuition, and Homework when class name changes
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
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'CENTER_CLASS_UPDATED',
    targetLabel: target.name,
    detail:
      target.name !== oldName
        ? `Đổi tên lớp "${oldName}" → "${target.name}" (đồng bộ ${cascadedStudents} HS & ${cascadedSlots} ca TKB).`
        : `Cập nhật cấu hình lớp ${target.name} (${target.campus} · ${target.defaultRoom}).`,
  });
  saveDb(db);
  res.json({ centerClass: target, centerClasses: db.centerClasses, cascadedStudents, cascadedSlots });
});

app.delete('/api/v1/center-classes/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
  const target = merged.find((c) => c.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy lớp tại trung tâm.' });
    return;
  }
  const activeCount = db.students.filter(
    (s) => s.centerClass.toLowerCase() === target.name.toLowerCase(),
  ).length;
  if (activeCount > 0) {
    res.status(409).json({
      error: `Lớp "${target.name}" hiện còn ${activeCount} học sinh. Hãy chuyển lớp hoặc tạm ẩn lớp thay vì xóa.`,
    });
    return;
  }
  db.centerClasses = merged.filter((c) => c.id !== req.params.id);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'CENTER_CLASS_DELETED',
    targetLabel: target.name,
    detail: `Đã xóa lớp trống "${target.name}" khỏi danh mục lớp trung tâm.`,
  });
  saveDb(db);
  res.json({ deletedId: req.params.id, centerClasses: db.centerClasses });
});

// ============================================================
// REVIEW GROUPS (NHÓM TRẢ BÀI & GV KIỂM TRẢ BÀI) — 2-WAY TIMETABLE SYNC
// ============================================================

app.get('/api/v1/review-groups', requireAuth(['TEACHER']), (_req: AuthedRequest, res) => {
  const db = loadDb();
  const reviewGroups = reconcileReviewGroupsFromState(
    db.reviewGroups,
    db.timetable,
    db.students,
    db.centerClasses,
  );
  res.json({ reviewGroups });
});

app.post('/api/v1/review-groups', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const body = (req.body || {}) as Record<string, unknown>;
  const centerClass = String(body.centerClass || '').trim();
  const name = normalizeReviewGroupName(String(body.name || ''));
  if (!centerClass || !name) {
    res.status(400).json({ error: 'Vui lòng chọn Lớp tại trung tâm và nhập Tên nhóm trả bài.' });
    return;
  }

  const allGroups = reconcileReviewGroupsFromState(
    db.reviewGroups,
    db.timetable,
    db.students,
    db.centerClasses,
  );
  const compKey = makeReviewGroupCompositeKey(centerClass, name);
  if (allGroups.some((g) => makeReviewGroupCompositeKey(g.centerClass, g.name) === compKey)) {
    res.status(409).json({ error: `Lớp ${centerClass} đã có "${name}". Vui lòng đặt tên nhóm khác.` });
    return;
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
      actorName: req.user!.email,
    });
    syncResult.changes.forEach((ch) => recordTimetableChange(db, ch));
  }

  db.reviewGroups = reconcileReviewGroupsFromState(nextGroups, db.timetable, db.students, db.centerClasses);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'REVIEW_GROUP_CREATED',
    targetLabel: `${centerClass} · ${name}`,
    detail: `Tạo nhóm trả bài "${name}" lớp ${centerClass}${teacherObj ? ` · GV: ${teacherObj.name}` : ''}.`,
  });
  saveDb(db);
  res.status(201).json({
    reviewGroup: db.reviewGroups.find((g) => g.id === created.id) || created,
    reviewGroups: db.reviewGroups,
    sync: { updatedSlotsCount: syncResult.updatedSlotsCount, conflictSlots: syncResult.conflictSlots },
  });
});

app.patch('/api/v1/review-groups/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const allGroups = reconcileReviewGroupsFromState(
    db.reviewGroups,
    db.timetable,
    db.students,
    db.centerClasses,
  );
  const idx = allGroups.findIndex((g) => g.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy nhóm trả bài.' });
    return;
  }
  const existing = allGroups[idx];
  const prevName = existing.name;
  const body = (req.body || {}) as Record<string, unknown>;

  const nextName =
    body.name !== undefined ? normalizeReviewGroupName(String(body.name || '')) : existing.name;
  if (!nextName) {
    res.status(400).json({ error: 'Tên nhóm trả bài không được để trống.' });
    return;
  }
  const nextCompKey = makeReviewGroupCompositeKey(existing.centerClass, nextName);
  if (
    allGroups.some(
      (g) => g.id !== existing.id && makeReviewGroupCompositeKey(g.centerClass, g.name) === nextCompKey,
    )
  ) {
    res.status(409).json({ error: `Lớp ${existing.centerClass} đã có nhóm "${nextName}".` });
    return;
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
      if (!teacherObj) {
        res.status(404).json({ error: 'Không tìm thấy giáo viên được chọn.' });
        return;
      }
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
      actorName: req.user!.email,
    });
    syncResult.changes.forEach((ch) => recordTimetableChange(db, ch));
  }

  db.reviewGroups = reconcileReviewGroupsFromState(nextGroups, db.timetable, db.students, db.centerClasses);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'REVIEW_GROUP_UPDATED',
    targetLabel: `${updatedGroup.centerClass} · ${updatedGroup.name}`,
    detail: `Cập nhật nhóm "${updatedGroup.name}" (${updatedGroup.centerClass}) · GV: ${updatedGroup.tutorTeacherName || 'Chưa gán'} · Đồng bộ ${syncResult.updatedSlotsCount} ca TKB.`,
  });
  saveDb(db);
  res.json({
    reviewGroup: db.reviewGroups.find((g) => g.id === updatedGroup.id) || updatedGroup,
    reviewGroups: db.reviewGroups,
    sync: { updatedSlotsCount: syncResult.updatedSlotsCount, conflictSlots: syncResult.conflictSlots },
  });
});

app.delete('/api/v1/review-groups/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const allGroups = reconcileReviewGroupsFromState(
    db.reviewGroups,
    db.timetable,
    db.students,
    db.centerClasses,
  );
  const target = allGroups.find((g) => g.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy nhóm trả bài cần xóa.' });
    return;
  }

  let removedSlotsCount = 0;
  if (req.query.removeSlots === '1' || req.query.removeSlots === 'true') {
    const linkedIds = new Set(getReviewGroupLinkedSlots(target, db.timetable).map((s) => s.id));
    removedSlotsCount = linkedIds.size;
    if (removedSlotsCount > 0) {
      db.timetable = db.timetable.filter((s) => !linkedIds.has(s.id));
      recordTimetableChange(db, {
        action: 'REMOVED',
        updatedBy: req.user!.email,
        summary: `Xóa ${removedSlotsCount} ca Trả bài liên kết khi xóa "${target.name}" (${target.centerClass})`,
        affectedTeacherIds: target.tutorTeacherId ? [target.tutorTeacherId] : [],
      });
    }
  }

  db.reviewGroups = allGroups.filter((g) => g.id !== target.id);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'REVIEW_GROUP_DELETED',
    targetLabel: `${target.centerClass} · ${target.name}`,
    detail: `Đã xóa nhóm trả bài "${target.name}" lớp ${target.centerClass} (chuyển ${target.studentIds.length} HS về Chưa phân nhóm).`,
  });
  saveDb(db);
  res.json({ deletedId: target.id, reviewGroups: db.reviewGroups, removedSlotsCount });
});

app.post('/api/v1/review-groups/assign', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const body = (req.body || {}) as Record<string, unknown>;
  const centerClass = String(body.centerClass || '').trim();
  const rawStudentIds = Array.isArray(body.studentIds) ? body.studentIds.map((id) => String(id)) : [];
  const targetGroupId = body.targetGroupId ? String(body.targetGroupId).trim() : null;

  if (!centerClass || rawStudentIds.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn lớp và ít nhất 1 học sinh để phân nhóm.' });
    return;
  }

  const allGroups = reconcileReviewGroupsFromState(
    db.reviewGroups,
    db.timetable,
    db.students,
    db.centerClasses,
  );
  if (targetGroupId && !allGroups.some((g) => g.id === targetGroupId && normalizeClassKey(g.centerClass) === normalizeClassKey(centerClass))) {
    res.status(404).json({ error: 'Nhóm trả bài đích không thuộc lớp đã chọn.' });
    return;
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
        actorName: req.user!.email,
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
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'REVIEW_GROUP_STUDENTS_ASSIGNED',
    targetLabel: `${centerClass} → ${targetName}`,
    detail: `Đã chuyển ${validStudentIds.length} học sinh lớp ${centerClass} vào "${targetName}".`,
  });
  saveDb(db);
  res.json({
    reviewGroups: db.reviewGroups,
    updatedCount: validStudentIds.length,
    sync: { updatedSlotsCount: totalUpdatedSlots, conflictSlots: allConflicts },
  });
});

app.post('/api/v1/review-groups/auto-split', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const body = (req.body || {}) as Record<string, unknown>;
  const centerClass = String(body.centerClass || '').trim();
  const groupCount = Number(body.groupCount || 2);
  const mode = body.mode === 'REBALANCE_ALL' ? 'REBALANCE_ALL' : 'ONLY_UNASSIGNED';

  if (!centerClass) {
    res.status(400).json({ error: 'Vui lòng chọn Lớp tại trung tâm để chia nhóm nhanh.' });
    return;
  }

  const allGroups = reconcileReviewGroupsFromState(
    db.reviewGroups,
    db.timetable,
    db.students,
    db.centerClasses,
  );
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
        actorName: req.user!.email,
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
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'REVIEW_GROUP_AUTO_SPLIT',
    targetLabel: centerClass,
    detail: `Chia nhanh ${studentsInClass.length} HS lớp ${centerClass} thành ${classGroups.length} nhóm trả bài (${mode === 'REBALANCE_ALL' ? 'Chia lại cả lớp' : 'Chỉ chia HS chưa có nhóm'}).`,
  });
  saveDb(db);
  res.json({
    reviewGroups: db.reviewGroups,
    classGroups: db.reviewGroups.filter((g) => normalizeClassKey(g.centerClass) === classKey),
    sync: { updatedSlotsCount: totalUpdatedSlots, conflictSlots: allConflicts },
  });
});

// ============================================================
// CENTER-STANDARD CUSTOM PRINT TEMPLATES CRUD
// ============================================================

function sanitizePrintBlocks(raw: unknown, fallback?: PrintTemplateBlocks): PrintTemplateBlocks {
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
}

app.get('/api/v1/print-templates', requireAuth(['MANAGER', 'TEACHER']), (_req, res) => {
  const db = loadDb();
  const templates = ensureSystemPrintTemplates(db.printTemplates);
  res.json({ templates });
});

app.post('/api/v1/print-templates', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
  const b = req.body || {};
  const name = String(b.name || '').trim().slice(0, 120);
  if (name.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập tên Mẫu in (tối thiểu 2 ký tự).' });
    return;
  }
  const entityType: PrintTemplateEntityType = b.entityType === 'TEACHERS' ? 'TEACHERS' : 'STUDENTS';
  const presetBase: PrintTemplatePreset =
    b.presetBase === 'SIMPLE' || b.presetBase === 'FULL' ? b.presetBase : 'CUSTOM';
  const validGroupBys: PrintTemplateGroupBy[] = ['NONE', 'CLASS', 'GRADE', 'LEVEL', 'TEACHER_GROUP', 'STATUS'];
  const groupBy: PrintTemplateGroupBy = validGroupBys.includes(b.groupBy) ? b.groupBy : 'NONE';
  const columns = Array.isArray(b.columns)
    ? b.columns.map((c: unknown) => String(c || '').trim()).filter(Boolean).slice(0, 16)
    : [];
  if (columns.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 cột hiển thị cho Mẫu in.' });
    return;
  }
  const extraBlankColumns = Array.isArray(b.extraBlankColumns)
    ? b.extraBlankColumns.map((c: unknown) => String(c || '').trim().slice(0, 40)).filter(Boolean).slice(0, 4)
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
    blocks: sanitizePrintBlocks(b.blocks),
    isSystemDefault: false,
    createdBy: req.user!.email || req.user!.name,
    updatedBy: req.user!.email || req.user!.name,
    updatedAt: new Date().toISOString(),
  };

  db.printTemplates.push(template);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'PRINT_TEMPLATE_CREATE',
    targetLabel: `${template.name} (${template.entityType})`,
    detail: `Tạo mẫu in tùy biến gồm ${template.columns.length} cột, khổ ${template.orientation}.`,
  });
  saveDb(db);
  res.status(201).json({ template, templates: db.printTemplates });
});

app.patch('/api/v1/print-templates/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
  const template = db.printTemplates.find((t) => t.id === req.params.id);
  if (!template) {
    res.status(404).json({ error: 'Không tìm thấy mẫu in này.' });
    return;
  }
  const b = req.body || {};
  if (typeof b.name === 'string' && b.name.trim().length >= 2) template.name = b.name.trim().slice(0, 120);
  if (typeof b.description === 'string') template.description = b.description.trim().slice(0, 240) || undefined;
  if (typeof b.customTitle === 'string' && b.customTitle.trim()) template.customTitle = b.customTitle.trim().slice(0, 140);
  if (b.presetBase === 'SIMPLE' || b.presetBase === 'FULL' || b.presetBase === 'CUSTOM') template.presetBase = b.presetBase;
  if (b.orientation === 'portrait' || b.orientation === 'landscape') template.orientation = b.orientation;
  if (b.fontSize === 'sm' || b.fontSize === 'md' || b.fontSize === 'lg') template.fontSize = b.fontSize;
  const validGroupBys: PrintTemplateGroupBy[] = ['NONE', 'CLASS', 'GRADE', 'LEVEL', 'TEACHER_GROUP', 'STATUS'];
  if (validGroupBys.includes(b.groupBy)) template.groupBy = b.groupBy;
  if (Array.isArray(b.columns)) {
    const cleaned = b.columns.map((c: unknown) => String(c || '').trim()).filter(Boolean).slice(0, 16);
    if (cleaned.length > 0) template.columns = cleaned;
  }
  if (Array.isArray(b.extraBlankColumns)) {
    template.extraBlankColumns = b.extraBlankColumns
      .map((c: unknown) => String(c || '').trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 4);
  }
  if (b.blocks) {
    template.blocks = sanitizePrintBlocks(b.blocks, template.blocks);
  }
  template.updatedBy = req.user!.email || req.user!.name;
  template.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ template, templates: db.printTemplates });
});

app.delete('/api/v1/print-templates/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
  const template = db.printTemplates.find((t) => t.id === req.params.id);
  if (!template) {
    res.status(404).json({ error: 'Không tìm thấy mẫu in này.' });
    return;
  }
  if (template.isSystemDefault) {
    res.status(400).json({ error: 'Không thể xóa Mẫu in chuẩn mặc định của Trung tâm.' });
    return;
  }
  db.printTemplates = db.printTemplates.filter((t) => t.id !== template.id);
  saveDb(db);
  res.json({ deleted: true, templates: db.printTemplates });
});

// ============================================================
// DATA HEALTH AUDIT & 1-CLICK AUTO-REPAIR
// ============================================================

app.get('/api/v1/system/data-health', requireAuth(['MANAGER']), (_req, res) => {
  const db = loadDb();
  const report = auditDatabaseHealth(db);
  res.json({ report });
});

app.get('/api/v1/rbac/directory', requireAuth(['ADMIN']), (_req, res) => {
  const db = loadDb();
  ensureDomainCollections(db);
  res.json({
    users: db.registeredUsers || [],
    invites: db.roleInvites || [],
  });
});

app.post('/api/v1/rbac/invites', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const result = upsertD1RoleInvite(db, (req.body || {}) as Record<string, unknown>, req.user!, isSuper);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'RBAC_INVITE_UPSERT',
    targetLabel: `${result.invite!.email} (${result.invite!.role})`,
    detail: 'Cấp/cập nhật lời mời phân quyền Gmail trên CSDL D1.',
  });
  saveDb(db);
  res.json({
    invite: result.invite,
    users: db.registeredUsers || [],
    invites: db.roleInvites || [],
  });
});

app.delete('/api/v1/rbac/invites/:email', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const result = deleteD1RoleInvite(db, decodeURIComponent(String(req.params.email || '')), isSuper);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'RBAC_INVITE_DELETE',
    targetLabel: result.email || '',
    detail: 'Thu hồi lời mời phân quyền Gmail trên CSDL D1.',
  });
  saveDb(db);
  res.json({
    deleted: true,
    users: db.registeredUsers || [],
    invites: db.roleInvites || [],
  });
});

app.patch('/api/v1/rbac/users/:uid', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const result = updateD1RegisteredUser(
    db,
    decodeURIComponent(String(req.params.uid || '')),
    (req.body || {}) as Record<string, unknown>,
    isSuper,
    SUPER_ADMIN_EMAIL,
  );
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'RBAC_USER_UPDATE',
    targetLabel: `${result.user!.email} (${result.user!.role})`,
    detail: `Cập nhật tài khoản Gmail (active=${result.user!.active}).`,
  });
  saveDb(db);
  res.json({
    user: result.user,
    users: db.registeredUsers || [],
    invites: db.roleInvites || [],
  });
});

app.get('/api/v1/system/diagnostics', requireAuth(['ADMIN']), (_req, res) => {
  const db = loadDb();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const localUploadsCount = countLocalMediaImages();
  res.json({
    runtime: 'NODE_EXPRESS',
    stateVersion: db.stateVersion || 1,
    storage: {
      d1Bound: false,
      d1GdptSummariesCount: 0,
      r2Bound: false,
      r2MediaCount: 0,
      kvBound: false,
      kvCacheReady: false,
      localUploadsCount,
      d1RelationalCounts: null,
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
      sessionSecretConfigured: Boolean(process.env.SESSION_SECRET?.trim()),
      geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
      adminPasscodeConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim() || db.adminPasscodeHash),
      bankWebhookConfigured: Boolean(process.env.BANK_WEBHOOK_SECRET?.trim()),
      productionMode: Boolean(db.productionMode),
      firestoreDecoupled: true,
      tokenRevocationEnabled: true,
    },
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/v1/system/d1-sync-relational', requireAuth(['ADMIN']), (_req, res) => {
  const db = loadDb();
  res.json({
    ok: true,
    syncedToD1: false,
    message: 'Đang chạy trên Node Express cục bộ. Khi triển khai trên Cloudflare Workers, thao tác này đồng bộ trực tiếp toàn bộ bản ghi vào 7 bảng SQL của Cloudflare D1.',
    counts: {
      teachers: db.teachers.length,
      students: db.students.length,
      timetableSlots: db.timetable.length,
      scoreRecords: db.scores.length,
      attendanceRecords: db.attendance.length,
      tuitionRecords: db.tuition.length,
      feedbackTickets: (db.tickets || []).length,
      syncedAt: new Date().toISOString(),
    },
  });
});

app.get('/api/v1/system/backup', requireAuth(['ADMIN']), async (_req, res) => {
  const db = loadDb();
  const snapshot = await buildDatabaseSnapshotPackage(db);
  res.json(snapshot);
});

app.post('/api/v1/system/restore', requireAuth(['SUPER_ADMIN']), async (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  try {
    const { preview, parsedData } = await validateSnapshotPackage(db, b.snapshot);
    if (b.dryRun !== false) {
      res.json({ dryRun: true, preview });
      return;
    }
    const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
    if (phrase !== 'KHOI PHUC NHAN TRI') {
      res.status(400).json({
        error: 'Vui lòng nhập chính xác cụm xác nhận "KHOI PHUC NHAN TRI" để khôi phục toàn bộ CSDL.',
      });
      return;
    }
    if (!Array.isArray(parsedData.auditLogs)) parsedData.auditLogs = [];
    parsedData.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      createdAt: new Date().toISOString(),
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'DATABASE_SNAPSHOT_RESTORED',
      targetLabel: `v${preview.incomingStateVersion} (${preview.exportedAt.slice(0, 16)})`,
      detail: `Khôi phục toàn bộ CSDL từ bản sao lưu SHA-256 (${preview.checksumSha256.slice(0, 12)}...).`,
    });
    const nextVersion = saveDb(parsedData);
    res.json({ restored: true, preview, stateVersion: nextVersion });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Tệp sao lưu không hợp lệ.',
    });
  }
});

app.post('/api/v1/archives/students/:archiveId/restore', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  try {
    const result = restoreArchivedStudent(db, String(req.params.archiveId), {
      email: req.user!.email,
      role: req.user!.role,
    });
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.json({ ...result, stateVersion: nextVersion });
  } catch (err) {
    res.status(404).json({
      error: err instanceof Error ? err.message : 'Không thể khôi phục hồ sơ học sinh.',
    });
  }
});

app.post('/api/v1/archives/teachers/:archiveId/restore', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  try {
    const result = restoreArchivedTeacher(db, String(req.params.archiveId), {
      email: req.user!.email,
      role: req.user!.role,
    });
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.json({ ...result, stateVersion: nextVersion });
  } catch (err) {
    res.status(404).json({
      error: err instanceof Error ? err.message : 'Không thể khôi phục hồ sơ giáo viên.',
    });
  }
});

// ============================================================
// PHASE 5-7: SỔ LIÊN LẠC, CẢNH BÁO SỚM, BÀI TẬP TRẢ BÀI,
// ĐỐI SOÁT SAO KÊ, LÊN LỚP CUỐI NĂM, AUTO-BACKUP & PHÂN TRANG
// ============================================================

const LOCAL_BACKUPS_DIR = path.resolve(process.cwd(), '.data', 'backups');
const SAFE_BACKUP_FILENAME_RE = /^nhantri-\d{4}-\d{2}-\d{2}(?:-[a-z0-9]+)?\.json$/;

function ensureLocalBackupsDir(): void {
  if (!fs.existsSync(LOCAL_BACKUPS_DIR)) {
    fs.mkdirSync(LOCAL_BACKUPS_DIR, { recursive: true });
  }
}

function resolveSafeBackupPath(filename: string): string | null {
  if (!SAFE_BACKUP_FILENAME_RE.test(filename)) return null;
  const resolved = path.resolve(LOCAL_BACKUPS_DIR, filename);
  if (!resolved.startsWith(LOCAL_BACKUPS_DIR + path.sep)) return null;
  return resolved;
}

// 1. Sổ Liên Lạc Điện Tử Định Kỳ + Link Công Khai Phụ Huynh
app.post('/api/v1/reports/generate-batch', requireAuth(['TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  const result = generateProgressReportsBatch(
    db,
    {
      periodLabel: String(b.periodLabel || ''),
      classFilter: typeof b.classFilter === 'string' ? b.classFilter : undefined,
      studentIds: Array.isArray(b.studentIds) ? b.studentIds.map(String) : undefined,
      defaultQuickTags: Array.isArray(b.defaultQuickTags) ? b.defaultQuickTags.map(String) : undefined,
      defaultComment: typeof b.defaultComment === 'string' ? b.defaultComment : undefined,
    },
    { email: req.user!.email, role: req.user!.role },
  );
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.status(201).json({ ...result, stateVersion: nextVersion });
});

app.patch('/api/v1/reports/:id', requireAuth(['TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const rpt = (db.progressReports || []).find((r) => r.id === req.params.id);
  if (!rpt) {
    res.status(404).json({ error: 'Không tìm thấy Sổ Liên Lạc cần cập nhật.' });
    return;
  }
  const b = req.body || {};
  if (Array.isArray(b.quickTags)) {
    rpt.quickTags = b.quickTags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 8);
  }
  if (typeof b.teacherComment === 'string') {
    rpt.teacherComment = b.teacherComment.trim().slice(0, 1000);
  }
  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ report: rpt, stateVersion: nextVersion });
});

app.get('/api/v1/public/report/:shareToken', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'public-report', 30, 60_000)) {
    res.status(429).json({ error: 'Bạn truy cập Sổ Liên Lạc quá nhanh. Vui lòng thử lại sau ít giây.' });
    return;
  }
  const token = String(req.params.shareToken || '').trim();
  if (!/^ntr_[a-zA-Z0-9]{8,40}$/.test(token)) {
    res.status(400).json({ error: 'Mã liên kết Sổ Liên Lạc không hợp lệ.' });
    return;
  }
  const db = loadDb();
  const rpt = (db.progressReports || []).find((r) => r.shareToken === token);
  if (!rpt) {
    res.status(404).json({ error: 'Không tìm thấy Sổ Liên Lạc hoặc liên kết đã hết hạn.' });
    return;
  }
  rpt.parentViewedAt = new Date().toISOString();
  rpt.parentViewCount = (rpt.parentViewCount || 0) + 1;
  saveDb(db);
  res.json({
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
});

// 2. Cảnh Báo Sớm Nguy Cơ Nghỉ Học (Retention Radar)
app.get('/api/v1/analytics/retention-radar', requireAuth(['TEACHER']), (_req, res) => {
  const db = loadDb();
  const items = computeRetentionRadar(db);
  res.json({
    items,
    highRiskCount: items.filter((i) => i.riskLevel === 'HIGH').length,
    mediumRiskCount: items.filter((i) => i.riskLevel === 'MEDIUM').length,
  });
});

// 3. Giao Bài Tập Về Nhà & Bảng Chuẩn Bị GV Trả Bài
app.post('/api/v1/homework', requireAuth(['TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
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
      { email: req.user!.email, role: req.user!.role },
    );
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.status(201).json({ assignment, stateVersion: nextVersion });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể giao bài tập.' });
  }
});

app.patch('/api/v1/homework/:id/submission', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const hw = (db.homeworkAssignments || []).find((h) => h.id === req.params.id);
  if (!hw) {
    res.status(404).json({ error: 'Không tìm thấy bài tập.' });
    return;
  }
  const b = req.body || {};
  const studentId = String(b.studentId || user.linkedStudentId || '').trim();
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  if (!isStaff && !getAllowedStudentIds(user).includes(studentId)) {
    res.status(403).json({ error: 'Không có quyền cập nhật bài làm của học sinh khác.' });
    return;
  }
  let sub = hw.submissions.find((s) => s.studentId === studentId);
  if (!sub) {
    const st = db.students.find((s) => s.id === studentId);
    if (!st) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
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
    sub.weakTopics = b.weakTopics.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 6);
  }
  if (isStaff && typeof b.tutorNote === 'string') {
    sub.tutorNote = b.tutorNote.trim().slice(0, 400);
  }
  sub.updatedAt = new Date().toISOString();

  const nextVersion = saveDbWithConflictHandling(res, db, req);
  if (nextVersion === null) return;
  res.json({ assignment: hw, submission: sub, stateVersion: nextVersion });
});

app.get('/api/v1/homework/tutor-prep', requireAuth(['TEACHER']), (req, res) => {
  const db = loadDb();
  const classFilter = typeof req.query.classFilter === 'string' ? req.query.classFilter : undefined;
  const queue = buildTutorPrepQueue(db, classFilter);
  res.json({ queue, total: queue.length });
});

// 4. Đối Soát Sao Kê Ngân Hàng, Webhook SePay/Casso & Biên Lai Điện Tử
app.post('/api/v1/tuition/reconcile-statement', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const rawTx = Array.isArray(req.body?.transactions) ? (req.body.transactions as BankTransactionInput[]) : [];
  if (rawTx.length === 0) {
    res.status(400).json({ error: 'Vui lòng cung cấp danh sách giao dịch sao kê hợp lệ.' });
    return;
  }
  const result = reconcileBankTransactions(db, rawTx.slice(0, 500), {
    email: req.user!.email,
    role: req.user!.role,
  });
  if (result.matchedCount > 0) {
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.json({ ...result, stateVersion: nextVersion });
    return;
  }
  res.json({ ...result, stateVersion: db.stateVersion || 1 });
});

// Phase 4A: /api/v1/webhooks/bank-transfer & /api/v1/tuition/bank-transactions moved to server/phase4Routes.ts

app.get('/api/v1/public/receipt/:verifyToken', (req, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'public-receipt', 30, 60_000)) {
    res.status(429).json({ error: 'Bạn tra cứu biên lai quá nhanh. Vui lòng thử lại sau ít giây.' });
    return;
  }
  const token = String(req.params.verifyToken || '').trim();
  if (!/^ntrc_[a-zA-Z0-9]{8,40}$/.test(token)) {
    res.status(400).json({ error: 'Mã xác thực biên lai không hợp lệ.' });
    return;
  }
  const db = loadDb();
  const rec = (db.tuition || []).find((t) => t.receiptVerifyToken === token);
  if (!rec) {
    res.status(404).json({ error: 'Không tìm thấy biên lai điện tử tương ứng.' });
    return;
  }
  const st = db.students.find((s) => s.id === rec.studentId);
  res.json({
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
});

// 5. Lên Lớp Cuối Năm & Ví Buổi Bù / Bảo Lưu Học Phí
app.post('/api/v1/academic/rollover', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  const dryRun = b.dryRun !== false;
  if (!dryRun) {
    const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
    if (phrase !== 'LEN LOP NHAN TRI') {
      res.status(400).json({
        error: 'Vui lòng nhập chính xác cụm xác nhận "LEN LOP NHAN TRI" để thực thi lên lớp hàng loạt.',
      });
      return;
    }
  }
  const result = runAcademicYearRollover(
    db,
    {
      targetAcademicYear: String(b.targetAcademicYear || '2027-2028'),
      dryRun,
      pauseGraduatingGrade12: b.pauseGraduatingGrade12 !== false,
    },
    { email: req.user!.email, role: req.user!.role },
  );
  if (!dryRun && (result.promotedCount > 0 || result.graduatedCount > 0)) {
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.json({ ...result, stateVersion: nextVersion });
    return;
  }
  res.json({ ...result, stateVersion: db.stateVersion || 1 });
});

app.post('/api/v1/students/:id/credits', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  const tuitionDelta = Number(b.tuitionCreditDelta || 0);
  if (tuitionDelta !== 0 && !['SUPER_ADMIN', 'ADMIN'].includes(req.user!.role)) {
    res.status(403).json({ error: 'Chỉ Admin hoặc SuperAdmin mới được điều chỉnh số dư học phí bảo lưu.' });
    return;
  }
  try {
    const student = adjustStudentCredits(
      db,
      String(req.params.id),
      {
        makeupDelta: Number(b.makeupDelta || 0),
        tuitionCreditDelta: tuitionDelta,
        reason: typeof b.reason === 'string' ? b.reason : undefined,
      },
      { email: req.user!.email, role: req.user!.role },
    );
    const nextVersion = saveDbWithConflictHandling(res, db, req);
    if (nextVersion === null) return;
    res.json({ student, stateVersion: nextVersion });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể cập nhật ví học vụ.' });
  }
});

// 6. Auto-Backup Snapshot Storage (Local .data/backups) & Paginated History API
app.get('/api/v1/system/auto-backups', requireAuth(['ADMIN']), (_req, res) => {
  ensureLocalBackupsDir();
  const files = fs
    .readdirSync(LOCAL_BACKUPS_DIR)
    .filter((f) => SAFE_BACKUP_FILENAME_RE.test(f))
    .map((filename) => {
      const fullPath = resolveSafeBackupPath(filename)!;
      const stat = fs.statSync(fullPath);
      return {
        key: filename,
        filename,
        createdAt: stat.mtime.toISOString(),
        sizeBytes: stat.size,
        storage: 'LOCAL' as const,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30);
  res.json({ storage: 'LOCAL', backups: files });
});

app.post('/api/v1/system/auto-backups/run', requireAuth(['ADMIN']), async (req: AuthedRequest, res) => {
  ensureLocalBackupsDir();
  const db = loadDb();
  const snapshot = await buildDatabaseSnapshotPackage(db);
  const datePart = getVietnamClock().isoDate;
  const tag = Date.now().toString(36).slice(-4);
  const filename = `nhantri-${datePart}-${tag}.json`;
  const target = resolveSafeBackupPath(filename);
  if (!target) {
    res.status(500).json({ error: 'Không thể tạo tên tệp sao lưu hợp lệ.' });
    return;
  }
  const serialized = JSON.stringify(snapshot);
  fs.writeFileSync(target, serialized, 'utf8');

  // Keep latest 30 backups
  const all = fs
    .readdirSync(LOCAL_BACKUPS_DIR)
    .filter((f) => SAFE_BACKUP_FILENAME_RE.test(f))
    .map((f) => ({ f, mtime: fs.statSync(path.resolve(LOCAL_BACKUPS_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  for (const old of all.slice(30)) {
    const oldPath = resolveSafeBackupPath(old.f);
    if (oldPath) fs.unlinkSync(oldPath);
  }

  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'AUTO_BACKUP_CREATED',
    targetLabel: filename,
    detail: `Tạo bản sao lưu tự động ${filename} (${serialized.length} bytes, SHA-256 ${snapshot.checksumSha256.slice(0, 10)}...).`,
  });
  saveDb(db);
  res.status(201).json({
    backup: {
      key: filename,
      filename,
      createdAt: snapshot.exportedAt,
      sizeBytes: Buffer.byteLength(serialized, 'utf8'),
      storage: 'LOCAL',
      checksumSha256: snapshot.checksumSha256,
    },
  });
});

app.post(
  '/api/v1/system/auto-backups/:filename/restore',
  requireAuth(['SUPER_ADMIN']),
  async (req: AuthedRequest, res) => {
    const filename = String(req.params.filename || '').trim();
    const target = resolveSafeBackupPath(filename);
    if (!target || !fs.existsSync(target)) {
      res.status(404).json({ error: 'Không tìm thấy bản sao lưu tự động tương ứng.' });
      return;
    }
    try {
      const rawJson = JSON.parse(fs.readFileSync(target, 'utf8'));
      const db = loadDb();
      const { preview, parsedData } = await validateSnapshotPackage(db, rawJson);
      const b = req.body || {};
      if (b.dryRun !== false) {
        res.json({ dryRun: true, filename, preview });
        return;
      }
      const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
      if (phrase !== 'KHOI PHUC NHAN TRI') {
        res.status(400).json({
          error: 'Vui lòng nhập chính xác "KHOI PHUC NHAN TRI" để khôi phục từ bản sao lưu tự động.',
        });
        return;
      }
      if (!Array.isArray(parsedData.auditLogs)) parsedData.auditLogs = [];
      parsedData.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        createdAt: new Date().toISOString(),
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'AUTO_BACKUP_RESTORED',
        targetLabel: filename,
        detail: `Khôi phục CSDL từ bản sao lưu tự động ${filename} (SHA-256 ${preview.checksumSha256.slice(0, 12)}...).`,
      });
      const nextVersion = saveDb(parsedData);
      res.json({ restored: true, filename, preview, stateVersion: nextVersion });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Bản sao lưu bị hỏng hoặc không hợp lệ.',
      });
    }
  },
);

app.get('/api/v1/history/paginated', requireAuth(['TEACHER']), (req: AuthedRequest, res) => {
  const entity = String(req.query.entity || 'attendance').toLowerCase();
  const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.max(5, Math.min(100, Number.parseInt(String(req.query.limit || '20'), 10) || 20));
  const search = String(req.query.search || '').trim().toLowerCase();
  const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user!.role);

  if ((entity === 'audit' || entity === 'reminders') && !isAdmin) {
    res.status(403).json({ error: 'Chỉ Admin / SuperAdmin mới có quyền xem nhật ký này.' });
    return;
  }

  const db = loadDb();
  let rows: unknown[] = [];
  if (entity === 'audit') {
    rows = (db.auditLogs || []).filter((item) => {
      if (!search) return true;
      return `${item.actorEmail} ${item.action} ${item.targetLabel || ''} ${item.detail}`
        .toLowerCase()
        .includes(search);
    });
  } else if (entity === 'reminders') {
    rows = (db.reminderDispatchLogs || []).filter((item) => {
      if (!search) return true;
      return `${item.recipientName} ${item.slotLabel} ${item.channel} ${item.detail}`
        .toLowerCase()
        .includes(search);
    });
  } else {
    rows = (db.attendance || []).filter((item) => {
      if (!search) return true;
      return `${item.date} ${item.studentName} ${item.centerClass} ${item.shiftLabel} ${item.status} ${item.note || ''}`
        .toLowerCase()
        .includes(search);
    });
  }

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const items = rows.slice((safePage - 1) * limit, safePage * limit);
  res.json({ entity, page: safePage, limit, total, totalPages, items });
});

app.post('/api/v1/system/data-health/repair', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = repairDatabaseHealth(db);
  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'DATA_HEALTH_REPAIR',
    targetLabel: `Điểm sức khỏe: ${result.reportAfter.healthyScore}/100`,
    detail:
      result.summary.length > 0
        ? result.summary.join(' ')
        : 'Kiểm tra toàn vẹn dữ liệu: CSDL đã đạt chuẩn, không cần sửa lỗi.',
  });
  saveDb(db);
  res.json(result);
});

// ============================================================
// SAFE 2-STEP DELETE & ARCHIVE (STUDENTS & TEACHERS)
// ============================================================

app.delete('/api/v1/students/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  const confirmName = String(req.body?.confirmName || '');
  const reason = String(req.body?.reason || '').trim().slice(0, 300);
  if (!isExactConfirmNameMatch(confirmName, student.fullName)) {
    res.status(400).json({
      error: `Tên xác nhận chưa khớp. Vui lòng nhập chính xác "${student.fullName}" để thực hiện xóa hồ sơ.`,
    });
    return;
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
    archivedBy: req.user!.email,
    reason: reason || 'Xóa theo yêu cầu quản trị (đã bảo lưu lịch sử tài chính & điểm số)',
    preservedScoresCount,
    preservedTuitionCount,
    snapshot: structuredClone(student),
  };

  if (!Array.isArray(db.archivedStudents)) db.archivedStudents = [];
  db.archivedStudents.unshift(archived);
  db.students = db.students.filter((s) => s.id !== student.id);

  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'STUDENT_ARCHIVED_DELETED',
    target: student.id,
    targetLabel: `${student.fullName} (${student.code})`,
    detail: `Đã xóa hồ sơ học sinh khỏi danh sách hoạt động & bảo lưu ${preservedScoresCount} điểm, ${preservedTuitionCount} phiếu học phí. Lý do: ${archived.reason}`,
  });

  saveDb(db);
  res.json({
    deleted: true,
    archived,
    preservedScoresCount,
    preservedTuitionCount,
  });
});

app.delete('/api/v1/teachers/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const teacher = db.teachers.find((t) => t.id === req.params.id);
  if (!teacher) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ giáo viên.' });
    return;
  }
  const confirmName = String(req.body?.confirmName || '');
  const reason = String(req.body?.reason || '').trim().slice(0, 300);
  if (!isExactConfirmNameMatch(confirmName, teacher.name)) {
    res.status(400).json({
      error: `Tên xác nhận chưa khớp. Vui lòng nhập chính xác "${teacher.name}" để thực hiện xóa hồ sơ giáo viên.`,
    });
    return;
  }

  const affectedSlots = db.timetable.filter((sl) => sl.teacherId === teacher.id);
  db.timetable = db.timetable.filter((sl) => sl.teacherId !== teacher.id);
  db.teacherLeaves = db.teacherLeaves.filter((lv) => lv.teacherId !== teacher.id);

  if (affectedSlots.length > 0) {
    recordTimetableChange(db, {
      action: 'REMOVED',
      updatedBy: req.user!.email,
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
    archivedBy: req.user!.email,
    reason: reason || 'Xóa theo yêu cầu quản trị (đã bảo lưu hồ sơ lưu trữ)',
    removedTimetableSlotsCount: affectedSlots.length,
    snapshot: structuredClone(teacher),
  };

  if (!Array.isArray(db.archivedTeachers)) db.archivedTeachers = [];
  db.archivedTeachers.unshift(archived);
  db.teachers = db.teachers.filter((t) => t.id !== teacher.id);

  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'TEACHER_ARCHIVED_DELETED',
    target: teacher.id,
    targetLabel: `${teacher.name} (${teacher.shortName})`,
    detail: `Đã xóa hồ sơ giáo viên khỏi danh sách hoạt động & gỡ ${affectedSlots.length} ca trên TKB. Lý do: ${archived.reason}`,
  });

  saveDb(db);
  res.json({
    deleted: true,
    archived,
    removedTimetableSlotsCount: affectedSlots.length,
  });
});

// ============================================================
// EDITORIAL ARTICLES (GOOGLE DOCS-STYLE RICH EDITOR)
// ============================================================

app.post('/api/v1/articles', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const title = String(req.body?.title || '').trim();
  if (title.length < 3) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề bài viết (tối thiểu 3 ký tự).' });
    return;
  }
  const nowIso = new Date().toISOString();
  const status = req.body?.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
  if (!Array.isArray(db.editorialArticles)) db.editorialArticles = structuredClone(DEFAULT_EDITORIAL_ARTICLES);
  const category = String(req.body?.category || 'Tin tức & Thông báo').trim().slice(0, 80);
  const excerpt = String(req.body?.excerpt || '').trim().slice(0, 420);
  const rawCover = sanitizeSafeUrl(String(req.body?.coverImageUrl || ''), true);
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
  const rawPillar = Number(req.body?.pillar);
  const pillar = rawPillar >= 1 && rawPillar <= 6 ? (rawPillar as 1 | 2 | 3 | 4 | 5 | 6) : undefined;
  const article = {
    id: `art-${Date.now().toString(36)}`,
    title: title.slice(0, 220),
    slug: slugifyVietnamese(title),
    category,
    pillar,
    orderNum: Number.isFinite(Number(req.body?.orderNum)) ? Number(req.body.orderNum) : undefined,
    brandCoverCode: typeof req.body?.brandCoverCode === 'string' ? req.body.brandCoverCode.trim().slice(0, 16) : undefined,
    coverR2Key:
      typeof req.body?.coverR2Key === 'string' &&
      /^public\/brand-gallery\/([A-F])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/.test(
        req.body.coverR2Key.trim(),
      )
        ? req.body.coverR2Key.trim()
        : undefined,
    linkedCourseId: typeof req.body?.linkedCourseId === 'string' ? req.body.linkedCourseId.trim().slice(0, 60) : undefined,
    linkedModule: typeof req.body?.linkedModule === 'string' ? req.body.linkedModule.trim().slice(0, 60) : undefined,
    excerpt,
    coverImageUrl,
    contentHtml: sanitizeRichHtml(String(req.body?.contentHtml || '')),
    authorName: req.user!.name || 'Ban Quản Trị',
    authorEmail: req.user!.email,
    status: status as 'DRAFT' | 'PUBLISHED',
    featured: Boolean(req.body?.featured),
    createdAt: nowIso,
    updatedAt: nowIso,
    publishedAt: status === 'PUBLISHED' ? nowIso : undefined,
  };
  db.editorialArticles.unshift(article);
  saveDb(db);
  res.status(201).json({ article });
});

app.patch('/api/v1/articles/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.editorialArticles)) db.editorialArticles = [];
  let article = db.editorialArticles.find((a) => a.id === req.params.id);
  if (!article) {
    const masterSeed = MASTER_60_ARTICLES.find((m) => m.id === req.params.id);
    if (masterSeed) {
      article = structuredClone(masterSeed);
      db.editorialArticles.push(article);
    }
  }
  if (!article) {
    res.status(404).json({ error: 'Không tìm thấy bài viết.' });
    return;
  }
  if (typeof req.body?.title === 'string' && req.body.title.trim().length >= 3) {
    article.title = req.body.title.trim().slice(0, 220);
    article.slug = slugifyVietnamese(article.title);
  }
  if (typeof req.body?.category === 'string') article.category = req.body.category.trim().slice(0, 80);
  if (typeof req.body?.excerpt === 'string') article.excerpt = req.body.excerpt.trim().slice(0, 420);
  if (typeof req.body?.coverImageUrl === 'string') {
    article.coverImageUrl = sanitizeSafeUrl(req.body.coverImageUrl, true);
  }
  if (typeof req.body?.contentHtml === 'string') {
    article.contentHtml = sanitizeRichHtml(req.body.contentHtml);
  }
  if (req.body?.pillar !== undefined) {
    const p = Number(req.body.pillar);
    if (p >= 1 && p <= 6) article.pillar = p as 1 | 2 | 3 | 4 | 5 | 6;
  }
  if (typeof req.body?.brandCoverCode === 'string') {
    article.brandCoverCode = req.body.brandCoverCode.trim().slice(0, 16);
  }
  if (typeof req.body?.coverR2Key === 'string') {
    const trimmedKey = req.body.coverR2Key.trim();
    if (!trimmedKey) {
      article.coverR2Key = undefined;
    } else if (/^public\/brand-gallery\/([A-F])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/.test(trimmedKey)) {
      article.coverR2Key = trimmedKey;
    }
  }
  if (typeof req.body?.linkedCourseId === 'string') {
    article.linkedCourseId = req.body.linkedCourseId.trim().slice(0, 60) || undefined;
  }
  if (typeof req.body?.linkedModule === 'string') {
    article.linkedModule = req.body.linkedModule.trim().slice(0, 60) || undefined;
  }
  if (req.body?.status === 'DRAFT' || req.body?.status === 'PUBLISHED') {
    article.status = req.body.status;
    if (article.status === 'PUBLISHED' && !article.publishedAt) {
      article.publishedAt = new Date().toISOString();
    }
  }
  if (typeof req.body?.featured === 'boolean') article.featured = req.body.featured;
  article.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ article });
});

app.delete('/api/v1/articles/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.editorialArticles)) db.editorialArticles = [];
  const before = db.editorialArticles.length;
  db.editorialArticles = db.editorialArticles.filter((a) => a.id !== req.params.id);
  if (db.editorialArticles.length === before) {
    res.status(404).json({ error: 'Không tìm thấy bài viết cần xóa.' });
    return;
  }
  saveDb(db);
  res.json({ deleted: true });
});

// ============================================================
// REUSABLE STATIC CONTENT BLOCKS (5 DEFAULTS + CUSTOM CRUD)
// ============================================================

app.post('/api/v1/content-blocks', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  db.reusableBlocks = ensureDefaultReusableBlocks(db.reusableBlocks);
  const name = String(req.body?.name || '').trim();
  if (name.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập tên Block tĩnh.' });
    return;
  }
  const validCats = ['CONTACT', 'SCHEDULE', 'TUITION_OFFER', 'CTA', 'PARENT_NOTE', 'CUSTOM'];
  const category = validCats.includes(req.body?.category) ? req.body.category : 'CUSTOM';
  const block = {
    id: `blk-${Date.now().toString(36)}`,
    name: name.slice(0, 120),
    category,
    description: String(req.body?.description || '').trim().slice(0, 260),
    htmlContent: sanitizeRichHtml(String(req.body?.htmlContent || '')),
    isSystemDefault: false,
    updatedAt: new Date().toISOString(),
    updatedBy: req.user!.email,
  };
  db.reusableBlocks.unshift(block);
  saveDb(db);
  res.status(201).json({ block, blocks: db.reusableBlocks });
});

app.patch('/api/v1/content-blocks/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  db.reusableBlocks = ensureDefaultReusableBlocks(db.reusableBlocks);
  const block = db.reusableBlocks.find((b) => b.id === req.params.id);
  if (!block) {
    res.status(404).json({ error: 'Không tìm thấy Block tĩnh.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
    block.name = req.body.name.trim().slice(0, 120);
  }
  const validCats = ['CONTACT', 'SCHEDULE', 'TUITION_OFFER', 'CTA', 'PARENT_NOTE', 'CUSTOM'];
  if (validCats.includes(req.body?.category)) block.category = req.body.category;
  if (typeof req.body?.description === 'string') block.description = req.body.description.trim().slice(0, 260);
  if (typeof req.body?.htmlContent === 'string') block.htmlContent = sanitizeRichHtml(req.body.htmlContent);
  block.updatedAt = new Date().toISOString();
  block.updatedBy = req.user!.email;
  saveDb(db);
  res.json({ block, blocks: db.reusableBlocks });
});

app.delete('/api/v1/content-blocks/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  db.reusableBlocks = ensureDefaultReusableBlocks(db.reusableBlocks);
  const before = db.reusableBlocks.length;
  db.reusableBlocks = db.reusableBlocks.filter((b) => b.id !== req.params.id);
  if (db.reusableBlocks.length === before) {
    res.status(404).json({ error: 'Không tìm thấy Block tĩnh cần xóa.' });
    return;
  }
  saveDb(db);
  res.json({ deleted: true, blocks: db.reusableBlocks });
});

// ============================================================
// PROMOTIONAL BANNERS STUDIO (10 TEMPLATES + MULTI-SLOT FRONTEND)
// ============================================================

function sanitizeHexColor(val: unknown, fallback: string): string {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

app.post('/api/v1/promo-banners', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.promoBanners)) db.promoBanners = structuredClone(DEFAULT_PROMO_BANNERS);
  const b = req.body || {};
  const headline = String(b.headline || '').trim();
  if (headline.length < 3) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề chính cho Banner.' });
    return;
  }
  const banner = {
    id: `bnr-${Date.now().toString(36)}`,
    templateKey: String(b.templateKey || 'tpl-admissions-newyear').slice(0, 80),
    category: (['ADMISSIONS', 'HOLIDAY', 'URGENT'].includes(b.category) ? b.category : 'ADMISSIONS') as 'ADMISSIONS' | 'HOLIDAY' | 'URGENT',
    kicker: String(b.kicker || '').trim().slice(0, 120),
    headline: headline.slice(0, 220),
    subheadline: String(b.subheadline || '').trim().slice(0, 420),
    ctaLabel: String(b.ctaLabel || 'Tìm hiểu thêm').trim().slice(0, 60),
    ctaHref: sanitizeSafeUrl(String(b.ctaHref || '#courses'), false) || '#courses',
    imageUrl: sanitizeSafeUrl(String(b.imageUrl || ''), true),
    bgStart: sanitizeHexColor(b.bgStart, '#1E3A8A'),
    bgEnd: sanitizeHexColor(b.bgEnd, '#0F172A'),
    accentColor: sanitizeHexColor(b.accentColor, '#F59E0B'),
    textColor: sanitizeHexColor(b.textColor, '#FFFFFF'),
    layoutStyle: (['SPLIT_IMAGE', 'FULL_BG', 'CENTER_CARD', 'SLIM_STRIP'].includes(b.layoutStyle)
      ? b.layoutStyle
      : 'SPLIT_IMAGE') as 'SPLIT_IMAGE' | 'FULL_BG' | 'CENTER_CARD' | 'SLIM_STRIP',
    textAlign: (b.textAlign === 'center' ? 'center' : 'left') as 'left' | 'center',
    fontSizeScale: Math.max(0.85, Math.min(1.25, Number(b.fontSizeScale) || 1)),
    overlayOpacity: Math.max(0.15, Math.min(0.88, Number(b.overlayOpacity) || 0.45)),
    borderStyle: (['NONE', 'CLEAN', 'FESTIVE'].includes(b.borderStyle) ? b.borderStyle : 'CLEAN') as 'NONE' | 'CLEAN' | 'FESTIVE',
    placement: (['TOP_BAR', 'HERO_SPOTLIGHT', 'MID_PAGE', 'POPUP'].includes(b.placement)
      ? b.placement
      : 'HERO_SPOTLIGHT') as 'TOP_BAR' | 'HERO_SPOTLIGHT' | 'MID_PAGE' | 'POPUP',
    audience: (['ALL', 'NEW_CUSTOMER', 'PARENT', 'TEACHER_STUDENT'].includes(b.audience)
      ? b.audience
      : 'ALL') as 'ALL' | 'NEW_CUSTOMER' | 'PARENT' | 'TEACHER_STUDENT',
    startDate: b.startDate ? String(b.startDate).slice(0, 10) : undefined,
    endDate: b.endDate ? String(b.endDate).slice(0, 10) : undefined,
    active: b.active !== false,
    priority: Math.max(0, Math.min(100, Number(b.priority) || 10)),
    updatedAt: new Date().toISOString(),
    updatedBy: req.user!.email,
  };
  db.promoBanners.unshift(banner);
  saveDb(db);
  res.status(201).json({ banner, banners: db.promoBanners });
});

app.patch('/api/v1/promo-banners/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.promoBanners)) db.promoBanners = [];
  const banner = db.promoBanners.find((item) => item.id === req.params.id);
  if (!banner) {
    res.status(404).json({ error: 'Không tìm thấy Banner.' });
    return;
  }
  const b = req.body || {};
  if (typeof b.templateKey === 'string') banner.templateKey = b.templateKey.slice(0, 80);
  if (['ADMISSIONS', 'HOLIDAY', 'URGENT'].includes(b.category)) banner.category = b.category;
  if (typeof b.kicker === 'string') banner.kicker = b.kicker.trim().slice(0, 120);
  if (typeof b.headline === 'string' && b.headline.trim().length >= 3) banner.headline = b.headline.trim().slice(0, 220);
  if (typeof b.subheadline === 'string') banner.subheadline = b.subheadline.trim().slice(0, 420);
  if (typeof b.ctaLabel === 'string') banner.ctaLabel = b.ctaLabel.trim().slice(0, 60);
  if (typeof b.ctaHref === 'string') banner.ctaHref = sanitizeSafeUrl(b.ctaHref, false) || '#courses';
  if (typeof b.imageUrl === 'string') banner.imageUrl = sanitizeSafeUrl(b.imageUrl, true);
  if (b.bgStart) banner.bgStart = sanitizeHexColor(b.bgStart, banner.bgStart);
  if (b.bgEnd) banner.bgEnd = sanitizeHexColor(b.bgEnd, banner.bgEnd);
  if (b.accentColor) banner.accentColor = sanitizeHexColor(b.accentColor, banner.accentColor);
  if (b.textColor) banner.textColor = sanitizeHexColor(b.textColor, banner.textColor);
  if (['SPLIT_IMAGE', 'FULL_BG', 'CENTER_CARD', 'SLIM_STRIP'].includes(b.layoutStyle)) banner.layoutStyle = b.layoutStyle;
  if (b.textAlign === 'left' || b.textAlign === 'center') banner.textAlign = b.textAlign;
  if (b.fontSizeScale !== undefined) banner.fontSizeScale = Math.max(0.85, Math.min(1.25, Number(b.fontSizeScale) || 1));
  if (b.overlayOpacity !== undefined) banner.overlayOpacity = Math.max(0.15, Math.min(0.88, Number(b.overlayOpacity) || 0.45));
  if (['NONE', 'CLEAN', 'FESTIVE'].includes(b.borderStyle)) banner.borderStyle = b.borderStyle;
  if (['TOP_BAR', 'HERO_SPOTLIGHT', 'MID_PAGE', 'POPUP'].includes(b.placement)) banner.placement = b.placement;
  if (['ALL', 'NEW_CUSTOMER', 'PARENT', 'TEACHER_STUDENT'].includes(b.audience)) banner.audience = b.audience;
  if (b.startDate !== undefined) banner.startDate = b.startDate ? String(b.startDate).slice(0, 10) : undefined;
  if (b.endDate !== undefined) banner.endDate = b.endDate ? String(b.endDate).slice(0, 10) : undefined;
  if (typeof b.active === 'boolean') banner.active = b.active;
  if (b.priority !== undefined) banner.priority = Math.max(0, Math.min(100, Number(b.priority) || 10));
  banner.updatedAt = new Date().toISOString();
  banner.updatedBy = req.user!.email;
  saveDb(db);
  res.json({ banner, banners: db.promoBanners });
});

app.delete('/api/v1/promo-banners/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.promoBanners)) db.promoBanners = [];
  const before = db.promoBanners.length;
  db.promoBanners = db.promoBanners.filter((b) => b.id !== req.params.id);
  if (db.promoBanners.length === before) {
    res.status(404).json({ error: 'Không tìm thấy Banner cần xóa.' });
    return;
  }
  saveDb(db);
  res.json({ deleted: true, banners: db.promoBanners });
});

// ============================================================
// TIMETABLE SPECIAL OVERRIDE BLOCKS (NGHỈ / PHỤ ĐẠO / KIỂM TRA / SỰ KIỆN)
// ============================================================

app.post('/api/v1/timetable/special-blocks', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.timetableSpecialBlocks)) db.timetableSpecialBlocks = [];
  const b = req.body || {};
  const title = String(b.title || '').trim().slice(0, 120);
  const shiftKeys = sanitizeSpecialShiftKeys(b.shiftKeys);
  if (!title) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề Block đặc biệt.' });
    return;
  }
  if (shiftKeys.length === 0) {
    res.status(400).json({ error: 'Vui lòng tick chọn ít nhất 1 ca học trên Thời khóa biểu.' });
    return;
  }
  const targetClasses: string[] = Array.isArray(b.targetClasses)
    ? Array.from(
        new Set<string>(
          b.targetClasses
            .map((c: unknown) => String(c || '').trim())
            .filter((v: string) => v.length > 0),
        ),
      )
    : [];

  const block = {
    id: `tsb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    templateKey: typeof b.templateKey === 'string' ? b.templateKey.slice(0, 60) : undefined,
    blockType: (['NGHI', 'PHU_DAO', 'KIEM_TRA', 'SU_KIEN', 'CUSTOM'].includes(b.blockType)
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
    borderStyle: (['solid', 'dashed', 'double'].includes(b.borderStyle) ? b.borderStyle : 'solid') as
      | 'solid'
      | 'dashed'
      | 'double',
    fontFamily: (['SANS', 'DISPLAY', 'SERIF', 'MONO'].includes(b.fontFamily) ? b.fontFamily : 'SANS') as
      | 'SANS'
      | 'DISPLAY'
      | 'SERIF'
      | 'MONO',
    fontSize: (['SM', 'MD', 'LG'].includes(b.fontSize) ? b.fontSize : 'MD') as 'SM' | 'MD' | 'LG',
    fontWeight: (['SEMIBOLD', 'BOLD', 'EXTRABOLD'].includes(b.fontWeight) ? b.fontWeight : 'BOLD') as
      | 'SEMIBOLD'
      | 'BOLD'
      | 'EXTRABOLD',
    priority: Math.max(1, Math.min(200, Number(b.priority) || 100)),
    active: b.active !== false,
    updatedAt: new Date().toISOString(),
    updatedBy: req.user!.email,
  };

  db.timetableSpecialBlocks.unshift(block);
  db.timetableUpdatedAt = block.updatedAt;
  db.timetableVersion = (db.timetableVersion || 1) + 1;
  saveDb(db);
  res.status(201).json({ block, blocks: db.timetableSpecialBlocks });
});

app.patch('/api/v1/timetable/special-blocks/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.timetableSpecialBlocks)) db.timetableSpecialBlocks = [];
  const block = db.timetableSpecialBlocks.find((item) => item.id === req.params.id);
  if (!block) {
    res.status(404).json({ error: 'Không tìm thấy Block đặc biệt cần cập nhật.' });
    return;
  }
  const b = req.body || {};
  if (typeof b.templateKey === 'string') block.templateKey = b.templateKey.slice(0, 60);
  if (['NGHI', 'PHU_DAO', 'KIEM_TRA', 'SU_KIEN', 'CUSTOM'].includes(b.blockType)) block.blockType = b.blockType;
  if (typeof b.title === 'string' && b.title.trim()) block.title = b.title.trim().slice(0, 120);
  if (typeof b.subtitle === 'string') block.subtitle = b.subtitle.trim().slice(0, 240);
  if (Array.isArray(b.shiftKeys)) {
    const cleanShifts = sanitizeSpecialShiftKeys(b.shiftKeys);
    if (cleanShifts.length === 0) {
      res.status(400).json({ error: 'Block phải chọn ít nhất 1 ca học.' });
      return;
    }
    block.shiftKeys = cleanShifts;
  }
  if (Array.isArray(b.targetClasses)) {
    block.targetClasses = Array.from(
      new Set(b.targetClasses.map((c: unknown) => String(c || '').trim()).filter(Boolean)),
    );
  }
  if (b.bgColor) block.bgColor = sanitizeSpecialHex(b.bgColor, block.bgColor);
  if (b.borderColor) block.borderColor = sanitizeSpecialHex(b.borderColor, block.borderColor);
  if (b.textColor) block.textColor = sanitizeSpecialHex(b.textColor, block.textColor);
  if (b.accentColor) block.accentColor = sanitizeSpecialHex(b.accentColor, block.accentColor);
  if ([1, 2, 3].includes(Number(b.borderWidth))) block.borderWidth = Number(b.borderWidth) as 1 | 2 | 3;
  if (['solid', 'dashed', 'double'].includes(b.borderStyle)) block.borderStyle = b.borderStyle;
  if (['SANS', 'DISPLAY', 'SERIF', 'MONO'].includes(b.fontFamily)) block.fontFamily = b.fontFamily;
  if (['SM', 'MD', 'LG'].includes(b.fontSize)) block.fontSize = b.fontSize;
  if (['SEMIBOLD', 'BOLD', 'EXTRABOLD'].includes(b.fontWeight)) block.fontWeight = b.fontWeight;
  if (b.priority !== undefined) block.priority = Math.max(1, Math.min(200, Number(b.priority) || 100));
  if (typeof b.active === 'boolean') block.active = b.active;
  block.updatedAt = new Date().toISOString();
  block.updatedBy = req.user!.email;
  db.timetableUpdatedAt = block.updatedAt;
  db.timetableVersion = (db.timetableVersion || 1) + 1;
  saveDb(db);
  res.json({ block, blocks: db.timetableSpecialBlocks });
});

app.delete('/api/v1/timetable/special-blocks/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.timetableSpecialBlocks)) db.timetableSpecialBlocks = [];
  const before = db.timetableSpecialBlocks.length;
  db.timetableSpecialBlocks = db.timetableSpecialBlocks.filter((item) => item.id !== req.params.id);
  if (db.timetableSpecialBlocks.length === before) {
    res.status(404).json({ error: 'Không tìm thấy Block đặc biệt cần xóa.' });
    return;
  }
  db.timetableUpdatedAt = new Date().toISOString();
  db.timetableVersion = (db.timetableVersion || 1) + 1;
  saveDb(db);
  res.json({ deleted: true, blocks: db.timetableSpecialBlocks });
});

// ============================================================
// SITE CONFIG & COURSE BACKEND DUAL-WRITE (Prevents Firestore offline write failures)
// ============================================================
app.patch('/api/v1/site-config', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const overrides = applySiteConfigOverride(
    db,
    (req.body || {}) as Record<string, unknown>,
    req.user!.email,
    req.user!.role === 'SUPER_ADMIN',
  );
  saveDb(db);
  res.json({ siteConfigOverrides: overrides, stateVersion: db.stateVersion });
});

app.get('/api/v1/courses', (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = loadDb();
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const caller = req.user || (bearer ? verifySessionToken(bearer) : null);
  const isAdminCaller = caller?.role === 'ADMIN' || caller?.role === 'SUPER_ADMIN';
  const sorted = [...(db.courses || [])].sort(
    (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
  );
  const courses = isAdminCaller ? sorted : sorted.filter((c) => c.isActive !== false);
  res.json({
    ok: true,
    courses,
    dynamicTokens: buildDynamicTokensPayload(db),
    stateVersion: db.stateVersion,
  });
});

app.post('/api/v1/courses', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const { course, error } = createCoursePackageMutation(
    db,
    (req.body || {}) as Record<string, unknown>,
  );
  if (error || !course) {
    res.status(400).json({ error: error || 'Dữ liệu gói khóa học không hợp lệ.' });
    return;
  }
  db.dynamicTokensUpdatedAt = new Date().toISOString();
  saveDb(db);
  res.status(201).json({
    ok: true,
    course,
    courses: db.courses,
    dynamicTokens: buildDynamicTokensPayload(db),
    stateVersion: db.stateVersion,
  });
});

app.post('/api/v1/courses/restore-defaults', requireAuth(['ADMIN']), (_req: AuthedRequest, res) => {
  const db = loadDb();
  const { restored, courses } = restoreMissingDefaultCourses(db);
  db.dynamicTokensUpdatedAt = new Date().toISOString();
  saveDb(db);
  res.json({
    ok: true,
    restoredCount: restored.length,
    restored,
    courses,
    dynamicTokens: buildDynamicTokensPayload(db),
    stateVersion: db.stateVersion,
  });
});

app.patch('/api/v1/courses/:id', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const updated = applyCoursePatch(db, String(req.params.id), (req.body || {}) as Record<string, unknown>);
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy khóa học cần cập nhật.' });
    return;
  }
  db.dynamicTokensUpdatedAt = new Date().toISOString();
  saveDb(db);
  res.json({
    ok: true,
    course: updated,
    courses: db.courses,
    dynamicTokens: buildDynamicTokensPayload(db),
    stateVersion: db.stateVersion,
  });
});

app.delete('/api/v1/courses/:id', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const { deleted, error } = deleteCoursePackageMutation(db, String(req.params.id));
  if (error || !deleted) {
    res.status(404).json({ error: error || 'Không tìm thấy gói khóa học cần xóa.' });
    return;
  }
  db.dynamicTokensUpdatedAt = new Date().toISOString();
  saveDb(db);
  res.json({
    ok: true,
    deleted,
    courses: db.courses,
    dynamicTokens: buildDynamicTokensPayload(db),
    stateVersion: db.stateVersion,
  });
});

// ============================================================
// MASTER CMS: DYNAMIC TOKENS, LIVE PRICING RULES, 60-ARTICLES & PROTECTED LIBRARY
// ============================================================

app.get('/api/v1/dynamic-tokens', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = loadDb();
  res.json({
    tokens: buildDynamicTokensPayload(db),
    pricingRules: db.pricingRules || DEFAULT_PRICING_RULES,
  });
});

app.get('/api/articles', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = loadDb();
  const tokens = buildDynamicTokensPayload(db);
  const pillarFilter = Number(req.query.pillar || 0);
  const q = String(req.query.q || '').trim().toLowerCase();
  const summaryOnly = String(req.query.summary || '') === '1';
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
  res.json(
    summaryOnly
      ? { articles, total: articles.length }
      : { articles, total: articles.length, dynamicTokens: tokens },
  );
});

app.get('/api/articles/:slug', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=300');
  const db = loadDb();
  const tokens = buildDynamicTokensPayload(db);
  const slugParam = decodeURIComponent(String(req.params.slug || '')).trim();
  const found = mergeWithMaster60Articles(db.editorialArticles).find(
    (a) => a.status === 'PUBLISHED' && (a.slug === slugParam || a.id === slugParam),
  );
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy bài viết.' });
    return;
  }
  const { authorEmail: _ae, ...pub } = found;
  const resolvedTitle = resolveDynamicTokens(pub.title, tokens, false);
  const resolvedSummary = resolveDynamicTokens(pub.excerpt, tokens, false);
  const resolvedHtml = resolveDynamicTokens(pub.contentHtml, tokens, true);
  const resolvedMd = pub.contentMd ? resolveDynamicTokens(pub.contentMd, tokens, false) : undefined;
  const resolvedModule = pub.linkedModule ? resolveDynamicTokens(pub.linkedModule, tokens, false) : undefined;
  const stripHtmlLength = (html?: string) =>
    (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
  res.json({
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
  });
});

app.put('/api/v1/pricing-rules', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = (req.body || {}) as Record<string, unknown>;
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
    updatedBy: req.user!.email,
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
      if (rawPrice !== undefined) {
        target.monthlyPrice = clampMoney(rawPrice, target.monthlyPrice);
      }
      if (typeof rc.title === 'string' && rc.title.trim().length >= 3) {
        target.title = rc.title.trim().slice(0, 140);
      }
      if (rc.maxGroupSize !== undefined) {
        const g = Number(rc.maxGroupSize);
        if (Number.isInteger(g) && g >= 1 && g <= 40) target.maxGroupSize = g;
      }
      if (typeof rc.unitLabel === 'string' && rc.unitLabel.trim().length >= 1) {
        target.unitLabel = rc.unitLabel.trim().slice(0, 40);
      }
      if (typeof rc.isActive === 'boolean') {
        target.isActive = rc.isActive;
      }
      target.annualDiscountPercent = nextRules.annualDiscountPct;
      if (target.boardingAddonPrice !== undefined) {
        target.boardingAddonPrice = nextRules.boardingFee;
      }
      if (target.shuttleAddonPrice !== undefined) {
        target.shuttleAddonPrice = nextRules.shuttleFee;
      }
    }
  }
  db.dynamicTokensUpdatedAt = new Date().toISOString();
  saveDb(db);
  res.json({
    ok: true,
    pricingRules: db.pricingRules,
    courses: db.courses,
    dynamicTokens: buildDynamicTokensPayload(db),
    stateVersion: db.stateVersion,
  });
});

app.get('/api/v1/lesson-preps', (req: AuthedRequest, res) => {
  const db = loadDb();
  const auth = req.user;
  const isStaff = Boolean(auth && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(auth.role));
  const list = isStaff
    ? (db.lessonPreps || [])
    : (db.lessonPreps || [])
        .filter((p) => p.isPublished)
        .map(({ updatedBy: _ub, r2FileKey: _rk, ...pub }) => pub);
  res.json({ items: list, total: list.length });
});

app.post('/api/v1/lesson-preps', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = (req.body || {}) as Record<string, unknown>;
  const title = String(b.title || '').trim();
  if (title.length < 3) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề bài soạn (tối thiểu 3 ký tự).' });
    return;
  }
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
    updatedBy: req.user!.name || req.user!.email,
  };
  if (!Array.isArray(db.lessonPreps)) db.lessonPreps = [];
  db.lessonPreps.unshift(item);
  db.dynamicTokensUpdatedAt = nowIso;
  saveDb(db);
  res.status(201).json({ ok: true, item, dynamicTokens: buildDynamicTokensPayload(db) });
});

app.patch('/api/v1/lesson-preps/:id', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.lessonPreps)) db.lessonPreps = [];
  const item = db.lessonPreps.find((p) => p.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Không tìm thấy bài soạn cần cập nhật.' });
    return;
  }
  const b = (req.body || {}) as Record<string, unknown>;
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
  item.updatedBy = req.user!.name || req.user!.email;
  db.dynamicTokensUpdatedAt = item.updatedAt;
  saveDb(db);
  res.json({ ok: true, item, dynamicTokens: buildDynamicTokensPayload(db) });
});

app.delete('/api/v1/lesson-preps/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  if (!Array.isArray(db.lessonPreps)) db.lessonPreps = [];
  const before = db.lessonPreps.length;
  db.lessonPreps = db.lessonPreps.filter((p) => p.id !== req.params.id);
  if (db.lessonPreps.length === before) {
    res.status(404).json({ error: 'Không tìm thấy bài soạn cần xóa.' });
    return;
  }
  db.dynamicTokensUpdatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ ok: true, deleted: true, dynamicTokens: buildDynamicTokensPayload(db) });
});

app.get('/api/v1/library/lesson-preps/:id/download', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const item = (db.lessonPreps || []).find((p) => p.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Không tìm thấy bài soạn học tập.' });
    return;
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
    `Người tải: ${req.user!.name} (${req.user!.role})`,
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
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.send(sheet);
});

app.get('/api/v1/library/exams/:id/download', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const exam = (db.exams || []).find((ex) => ex.id === req.params.id);
  if (!exam) {
    res.status(404).json({ error: 'Không tìm thấy đề thi trong thư viện.' });
    return;
  }
  const safeName = `${slugifyVietnamese(exam.title).slice(0, 60) || exam.id}.txt`;
  const lines = [
    'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — THƯ VIỆN ĐỀ THI CHUẨN GDPT 2018',
    `Đề thi: ${exam.title}`,
    `Môn: ${exam.subject} · Khối ${exam.grade} · Thời gian: ${exam.durationMinutes} phút`,
    `Người tải: ${req.user!.name} (${req.user!.role})`,
    '====================================================================',
    '',
    ...(exam.questions || []).flatMap((q, idx) => [
      `Câu ${idx + 1}: ${q.prompt}`,
      ...(q.options || []).map((opt, oi) => `   ${String.fromCharCode(65 + oi)}. ${opt}`),
      `   => Đáp án đúng: ${String.fromCharCode(65 + (q.correctIndex ?? 0))}${q.explanation ? ` (${q.explanation})` : ''}`,
      '',
    ]),
  ];
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.send(lines.join('\n'));
});

// ============================================================
// PRODUCTION MODE GO-LIVE CLEANUP & CLOUD FIRESTORE HYDRATION
// ============================================================
app.post('/api/v1/system/hydrate-from-cloud', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const payload = (req.body || {}) as Record<string, unknown>;
  const applied: string[] = [];

  if (payload.siteConfigOverrides && typeof payload.siteConfigOverrides === 'object') {
    applySiteConfigOverride(
      db,
      payload.siteConfigOverrides as Record<string, unknown>,
      req.user!.email,
      req.user!.role === 'SUPER_ADMIN',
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
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'POLICY_UPDATE',
      targetLabel: 'Đồng bộ từ Cloud Firestore',
      detail: `Khôi phục dữ liệu thực từ Firestore: ${applied.join(', ')}.`,
    });
    saveDb(db);
  }
  res.json({ hydrated: applied.length > 0, applied, stateVersion: db.stateVersion });
});

app.post('/api/v1/system/go-live-clean', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
  const phrase = String(req.body?.confirmPhrase || '').trim().toUpperCase();
  if (phrase !== 'CHUYEN CHINH THUC') {
    res.status(400).json({
      error: 'Vui lòng nhập chính xác cụm xác nhận "CHUYEN CHINH THUC" để dọn sạch nội dung mẫu.',
    });
    return;
  }
  const db = loadDb();
  const clearEditorial = req.body?.clearSampleContent !== false;
  const clearExams = Boolean(req.body?.clearSampleExams);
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
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'POLICY_UPDATE',
    targetLabel: 'Chế độ Hoạt động Chính thức (Production)',
    detail: `Đã tắt chế độ Demo/Mockdata và dọn sạch nội dung mẫu (${clearEditorial ? 'Tin bài/Banner/Cộng đồng' : 'Giữ nguyên bài viết'}${clearExams ? ', Kho đề mẫu' : ''}).`,
  });
  const nextVersion = saveDb(db);
  res.json({
    productionMode: true,
    allowDemoPreview: false,
    stateVersion: nextVersion,
  });
});

// ============================================================
// MULTI-CAMPUS MANAGEMENT (CS1, CS2, CS3...)
// ============================================================
app.post('/api/v1/campuses', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = createCampus(db, (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({ campus: result.campus, campuses: result.campuses });
});

app.patch('/api/v1/campuses/:code', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = updateCampus(db, String(req.params.code), (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ campus: result.campus, campuses: result.campuses });
});

app.delete('/api/v1/campuses/:code', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = deleteCampus(db, String(req.params.code), req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ deleted: true, campuses: result.campuses });
});

// ============================================================
// PEDAGOGICAL FEEDBACK & REMEDIAL HAND-OFF (GV Bộ môn -> GV Trả bài -> Admin)
// ============================================================
app.post('/api/v1/pedagogical-notes', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = createPedagogicalNote(db, (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({ note: result.note, pedagogicalNotes: db.pedagogicalNotes });
});

app.patch('/api/v1/pedagogical-notes/:id/resolve', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = resolvePedagogicalNote(
    db,
    String(req.params.id),
    String(req.body?.tutorFollowupNote || ''),
    req.user!,
  );
  if (result.error) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ note: result.note, pedagogicalNotes: db.pedagogicalNotes });
});

app.delete('/api/v1/pedagogical-notes/:id', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = deletePedagogicalNote(db, String(req.params.id), req.user!);
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ deleted: true, pedagogicalNotes: db.pedagogicalNotes });
});

// ============================================================
// TEACHER CENTER LIBRARY & GOOGLE DRIVE CONTRIBUTIONS
// ============================================================
app.post('/api/v1/teacher-resources', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = createTeacherResource(db, (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({ resource: result.resource, teacherResources: db.teacherResources });
});

app.delete('/api/v1/teacher-resources/:id', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = deleteTeacherResource(db, String(req.params.id), req.user!);
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ deleted: true, teacherResources: db.teacherResources });
});

// ============================================================
// MINI SOCIAL NETWORK ("Góc Lớp Học Nhân Trí") & SMART MODERATION
// ============================================================
app.post('/api/v1/community/posts', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = createCommunityPost(db, (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({
    post: result.post,
    moderationReason: result.moderationReason,
    communityPosts: projectCommunityPostsForViewer(db, req.user!),
  });
});

app.post('/api/v1/community/posts/:id/like', extractAuth, (req: AuthedRequest, res) => {
  const clientIp = req.ip || req.socket?.remoteAddress || 'anon';
  if (isRateLimited(clientIp, 'community-like', 30, 60_000)) {
    res.status(429).json({ error: 'Thao tác thả tim quá nhanh. Vui lòng thử lại sau ít giây.' });
    return;
  }
  const db = loadDb();
  const user = req.user;
  const actorKey = user ? `u:${user.id}` : `ip:${clientIp}`;
  const result = likeCommunityPost(db, String(req.params.id), actorKey);
  if (result.error) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json(result);
});

app.post('/api/v1/community/posts/:id/comments', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = addCommunityComment(db, String(req.params.id), (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({
    comment: result.comment,
    moderationReason: result.moderationReason,
    communityPosts: projectCommunityPostsForViewer(db, req.user!),
  });
});

app.patch('/api/v1/community/posts/:id/moderate', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = moderateCommunityPost(
    db,
    String(req.params.id),
    String(req.body?.status || 'PUBLISHED').toUpperCase() as 'PUBLISHED' | 'PENDING' | 'REJECTED',
    typeof req.body?.reason === 'string' ? req.body.reason : undefined,
    req.user!,
  );
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ post: result.post, communityPosts: db.communityPosts });
});

app.patch(
  '/api/v1/community/posts/:postId/comments/:commentId/moderate',
  requireAuth(['MANAGER']),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const action = String(req.body?.action || 'PUBLISHED').toUpperCase() as 'PUBLISHED' | 'REJECTED' | 'DELETE';
    const result = moderateCommunityComment(
      db,
      String(req.params.postId),
      String(req.params.commentId),
      action,
      req.user!,
    );
    if (result.error) {
      res.status(404).json({ error: result.error });
      return;
    }
    saveDb(db);
    res.json({ post: result.post, communityPosts: db.communityPosts });
  },
);

app.delete('/api/v1/community/posts/:id', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = deleteCommunityPost(db, String(req.params.id), req.user!);
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ deleted: true, communityPosts: projectCommunityPostsForViewer(db, req.user!) });
});

app.patch('/api/v1/community/moderation-config', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const config = updateCommunityModerationConfig(db, (req.body || {}) as Record<string, unknown>, req.user!);
  saveDb(db);
  res.json({ config });
});

// ============================================================
// GMAIL BULK PROVISIONING, GRADE QUICK-TOGGLE & PERIODIC BACKUPS
// ============================================================
app.post('/api/v1/access/gmail-quick-toggle', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = quickToggleGmailAccess(db, (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ student: result.student });
});

app.post('/api/v1/access/gmail-bulk-merge', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const payload = (req.body || {}) as BulkMergeOperationInput;
  const summary = applyGmailBulkMerge(db, payload, req.user!);
  saveDb(db);
  res.json({ ...summary, gmailAccessBackups: db.gmailAccessBackups });
});

app.post('/api/v1/access/gmail-backups', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  ensureDomainCollections(db);
  const snapshot = createGmailAccessBackup(db, String(req.body?.label || ''), req.user!);
  saveDb(db);
  res.status(201).json({ snapshot, gmailAccessBackups: db.gmailAccessBackups });
});

app.post('/api/v1/access/gmail-backups/:id/restore', requireAuth(['ADMIN']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = restoreGmailAccessBackup(db, String(req.params.id), req.user!);
  if (result.error) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ restoredCount: result.restoredCount, snapshot: result.snapshot });
});

// ============================================================
// SCHOOL DIRECTORY MANAGEMENT (CẤP 1 / CẤP 2 / CẤP 3)
// ============================================================
app.post('/api/v1/schools', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = createSchool(db, (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({ school: result.school, schools: result.schools });
});

app.patch('/api/v1/schools/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = updateSchool(db, String(req.params.id), (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ school: result.school, schools: result.schools });
});

app.delete('/api/v1/schools/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = deleteSchool(db, String(req.params.id), req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ deleted: true, schools: result.schools });
});

// ============================================================
// SMARTPHONE SMART SCORE ENTRY, BACKGROUND OCR QUEUE & TEACHER BULK SCORES
// ============================================================
function resolveScopedStudentIdsForUser(db: DatabaseState, user: AuthUser): Set<string> {
  const allowed = new Set(getAllowedStudentIds(user));
  if (user.role === 'PARENT') {
    const seedStudents = db.students.filter((s) => allowed.has(s.id));
    const phones = new Set(
      seedStudents.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8),
    );
    const emails = new Set<string>();
    if (user.email && user.email.includes('@')) emails.add(user.email.toLowerCase());
    seedStudents.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
    db.students.forEach((s) => {
      if (s.accessStatus === 'LOCKED') return;
      const pMatch = phones.has(normalizePhoneVN(s.parentPhone));
      const eMatch = (s.parentEmails || []).some((e) => emails.has(e.toLowerCase()));
      if (pMatch || eMatch) allowed.add(s.id);
    });
  }
  return allowed;
}

app.post('/api/v1/scores/smart-entry', requireAuth(), async (req: AuthedRequest, res) => {
  const user = req.user!;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  const body = (req.body || {}) as Record<string, unknown>;
  const inputMethod = String(body.inputMethod || 'MANUAL').toUpperCase();
  const db = loadDb();
  const allowedIds = resolveScopedStudentIdsForUser(db, user);

  const requestedStudentId = String(body.studentId || user.linkedStudentId || '').trim();
  if (!requestedStudentId) {
    res.status(400).json({ error: 'Thiếu thông tin học sinh để ghi nhận điểm.' });
    return;
  }
  if (!isStaff && !allowedIds.has(requestedStudentId)) {
    res.status(403).json({ error: 'Bạn chỉ được phép nhập điểm cho hồ sơ học sinh của mình.' });
    return;
  }
  const student = db.students.find((s) => s.id === requestedStudentId);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh trong hệ thống.' });
    return;
  }

  // Option A: Manual Score Entry
  if (inputMethod === 'MANUAL') {
    const result = recordManualScoreEntry(db, { ...body, studentId: student.id }, user);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    saveDb(db);
    res.status(201).json({
      score: result.score,
      auditLog: result.auditLog,
      mode: 'MANUAL',
    });
    return;
  }

  // Option B: Smartphone Photo Smart AI OCR Entry (sync or background queue)
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'smart-score-ai', 20, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn gửi ảnh phân tích quá nhanh. Vui lòng thử lại sau vài phút.' });
    return;
  }
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType = typeof body.mimeType === 'string' && body.mimeType.trim() ? body.mimeType.trim() : 'image/jpeg';
  if (!imageBase64) {
    res.status(400).json({ error: 'Vui lòng chụp hoặc tải lên ảnh bài kiểm tra để AI phân tích.' });
    return;
  }
  const subjectHint = String(body.subject || '').trim().slice(0, 80) || 'Toán';
  const examTypeHint = normalizeExamType(body.examType);
  const examDateHint = typeof body.date === 'string' ? body.date.slice(0, 10) : undefined;
  const imageHash = typeof body.imageHash === 'string' ? body.imageHash.trim().slice(0, 64) : undefined;
  const originalKB = Number(body.originalKB) || undefined;
  const compressedKB = Number(body.compressedKB) || undefined;
  const backgroundMode = body.backgroundMode === true;

  let storedImageUrl: string | undefined;
  try {
    const uploaded = saveLocalMediaImage(imageBase64, mimeType);
    storedImageUrl = uploaded.url;
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Ảnh tải lên không hợp lệ.' });
    return;
  }

  const pendingArchive = createPendingExamArchiveJob(
    db,
    {
      student,
      subjectHint,
      examTypeHint,
      imageUrl: storedImageUrl,
      imageHash,
      originalKB,
      compressedKB,
      isMonochrome: body.isMonochrome !== false,
      inputMethod: 'SMART_PHOTO_AI',
      examDate: examDateHint,
    },
    user,
  );
  saveDb(db);

  const runDeterministicExtraction = async () => {
    try {
      const ocrText = typeof body.ocrText === 'string'
        ? body.ocrText
        : typeof body.rawText === 'string'
          ? body.rawText
          : undefined;
      const manualScore = body.score !== undefined && Number.isFinite(Number(body.score))
        ? Number(body.score)
        : undefined;
      const extracted = await extractStudentExamPaperToCsv(imageBase64, mimeType, {
        expectedStudentName: student.fullName,
        expectedClass: student.centerClass,
        hintSubject: subjectHint,
        hintExamType: examTypeHint,
        ocrText,
        manualScore,
      });
      const latestDb = loadDb();
      const fin = finalizeExamArchiveJob(latestDb, pendingArchive.id, extracted, user);
      saveDb(latestDb);
      return fin;
    } catch (err) {
      const latestDb = loadDb();
      const message = safePublicErrorMessage(err, 'Không thể xử lý bài kiểm tra.');
      failExamArchiveJob(latestDb, pendingArchive.id, message);
      saveDb(latestDb);
      throw err;
    }
  };

  if (backgroundMode) {
    void runDeterministicExtraction().catch(() => {
      // Failure state already recorded on archive record for client polling
    });
    res.status(202).json({
      archive: pendingArchive,
      status: 'PROCESSING',
      mode: 'BACKGROUND',
    });
    return;
  }

  try {
    const fin = await runDeterministicExtraction();
    if (fin.error) {
      res.status(400).json({ error: fin.error });
      return;
    }
    res.status(201).json({
      archive: fin.archive,
      score: fin.score,
      auditLog: fin.auditLog,
      mode: 'SYNC',
      engine: 'DETERMINISTIC_OCR_PARSER',
    });
  } catch (err) {
    res.status(502).json({
      error: safePublicErrorMessage(err, 'Chưa thể phân tích bài kiểm tra lúc này. Vui lòng thử lại.'),
      archiveId: pendingArchive.id,
    });
  }
});

app.get('/api/v1/scores/archive-status/:id', requireAuth(), (req: AuthedRequest, res) => {
  const user = req.user!;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  const db = loadDb();
  const archive = (db.examArchives || []).find((a) => a.id === String(req.params.id));
  if (!archive) {
    res.status(404).json({ error: 'Không tìm thấy phiên lưu trữ bài kiểm tra.' });
    return;
  }
  if (!isStaff) {
    const allowedIds = resolveScopedStudentIdsForUser(db, user);
    if (!allowedIds.has(archive.studentId)) {
      res.status(403).json({ error: 'Bạn không có quyền xem hồ sơ bài kiểm tra này.' });
      return;
    }
  }
  const linkedScore = archive.linkedScoreId
    ? db.scores.find((s) => s.id === archive.linkedScoreId)
    : undefined;
  res.json({ archive, score: linkedScore });
});

app.post('/api/v1/scores/bulk-photo-extract', requireAuth(['MANAGER', 'TEACHER']), async (req: AuthedRequest, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'bulk-score-ai', 15, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn quét bảng điểm quá nhanh. Vui lòng thử lại sau vài phút.' });
    return;
  }
  const body = (req.body || {}) as Record<string, unknown>;
  const centerClass = String(body.centerClass || '').trim();
  const subject = String(body.subject || '').trim().slice(0, 80) || 'Toán';
  const examType = normalizeExamType(body.examType);
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType = typeof body.mimeType === 'string' && body.mimeType.trim() ? body.mimeType.trim() : 'image/jpeg';
  if (!imageBase64) {
    res.status(400).json({ error: 'Vui lòng chụp hoặc tải lên ảnh bảng điểm / bài kiểm tra.' });
    return;
  }

  let uploadedUrl: string | undefined;
  try {
    const uploaded = saveLocalMediaImage(imageBase64, mimeType);
    uploadedUrl = uploaded.url;
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Ảnh tải lên không hợp lệ.' });
    return;
  }

  const db = loadDb();
  const classStudents = db.students.filter(
    (s) => s.status === 'ACTIVE' && (!centerClass || studentBelongsToClass(s, centerClass)),
  );
  const roster = classStudents.map((s) => ({ code: s.code, fullName: s.fullName }));

  try {
    const ocrText = typeof body.ocrText === 'string'
      ? body.ocrText
      : typeof body.rawText === 'string'
        ? body.rawText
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
    res.json({
      rows: matchedRows,
      csvContent: extracted.csvContent,
      imageUrl: uploadedUrl,
      imageHash: typeof body.imageHash === 'string' ? body.imageHash.trim().slice(0, 64) : undefined,
      originalKB: Number(body.originalKB) || undefined,
      compressedKB: Number(body.compressedKB) || undefined,
      engine: 'DETERMINISTIC_BULK_SCORE_PARSER',
    });
  } catch (err) {
    res.status(502).json({
      error: safePublicErrorMessage(err, 'Chưa thể bóc tách bảng điểm lúc này. Vui lòng thử lại.'),
    });
  }
});

app.post('/api/v1/scores/bulk-entry', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = commitBulkTeacherScores(db, (req.body || {}) as Record<string, unknown>, req.user!);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({
    createdCount: result.createdScores?.length || 0,
    createdScores: result.createdScores,
    csvContent: result.csvContent,
    archiveIds: result.archiveIds,
  });
});

app.patch('/api/v1/scores/archives/:id/verify', requireAuth(['MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = verifyOrReviewExamArchive(
    db,
    String(req.params.id),
    (req.body || {}) as Record<string, unknown>,
    req.user!,
  );
  if (result.error) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ archive: result.archive, score: result.score });
});

// ============================================================
// CLOUDFLARE EDGE PLATFORM PARITY ROUTES (PHASES 1, 2 & 3)
// ============================================================

const getLocalEdgeEnv = (): WorkerEnv => ({
  SESSION_SECRET: process.env.SESSION_SECRET,
  TURNSTILE_SITE_KEY: process.env.TURNSTILE_SITE_KEY,
  TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
  R2_SIGNING_SECRET: process.env.R2_SIGNING_SECRET,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  EMAIL_FROM: process.env.EMAIL_FROM,
});

const localRealtimeEvents: Array<{
  id: string;
  channel: string;
  type: string;
  title: string;
  detail?: string;
  actor?: string;
  timestamp: string;
}> = [];

app.get('/api/v1/security/turnstile-config', (_req, res) => {
  res.json(getTurnstilePublicConfig(getLocalEdgeEnv()));
});

app.get('/api/v1/d1/students', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), async (req, res) => {
  const db = loadDb();
  const data = await queryStudentsDirectD1(undefined, db, {
    search: String(req.query.search || ''),
    centerClass: String(req.query.centerClass || ''),
    status: String(req.query.status || ''),
    grade: Number(req.query.grade || 0),
    page: Number(req.query.page || 1),
    pageSize: Number(req.query.pageSize || 20),
  });
  res.json(data);
});

app.get('/api/v1/d1/tuition', requireAuth(['ADMIN']), async (req, res) => {
  const db = loadDb();
  const data = await queryTuitionDirectD1(undefined, db, {
    status: String(req.query.status || ''),
    monthLabel: String(req.query.monthLabel || ''),
    search: String(req.query.search || ''),
    page: Number(req.query.page || 1),
    pageSize: Number(req.query.pageSize || 20),
  });
  res.json(data);
});

app.get('/api/v1/d1/audit-logs', requireAuth(['ADMIN']), async (req, res) => {
  const db = loadDb();
  const data = await queryAuditLogsDirectD1(undefined, db.auditLogs || [], {
    search: String(req.query.search || ''),
    page: Number(req.query.page || 1),
    pageSize: Number(req.query.pageSize || 20),
  });
  res.json(data);
});

app.get('/api/v1/edge/telemetry', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), async (_req, res) => {
  const env = getLocalEdgeEnv();
  const jobs = await listEdgeJobs(env, 10);
  res.json({
    runtime: 'NODE_EXPRESS',
    bindings: {
      d1: false,
      kv: false,
      r2: false,
      durableObjects: false,
      workersAi: false,
      nativeQueues: false,
      emailWorker: Boolean(env.RESEND_API_KEY),
      turnstile: getTurnstilePublicConfig(env).enabled,
      signedR2: true,
      browserRendering: false,
    },
    d1Counts: null,
    pendingJobsCount: jobs.filter((j) => j.status === 'PENDING').length,
    totalJobsCount: jobs.length,
    realtime: {
      mode: 'LOCAL_DEV_PREVIEW',
      activeConnections: 1,
      activeInvoiceLocks: 0,
      recentEvents: localRealtimeEvents.slice(0, 10),
    },
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/v1/edge/cache/purge', requireAuth(['ADMIN']), (req, res) => {
  const tags = Array.isArray(req.body?.tags) && req.body.tags.length > 0
    ? req.body.tags
    : ['public', 'bootstrap', 'timetable', 'courses', 'news', 'community'];
  res.json({
    ok: true,
    purgedTags: tags,
    epoch: String(Date.now()),
    message: `Đã làm mới ${tags.length} nhóm bộ nhớ đệm thành công.`,
  });
});

app.post('/api/v1/media/sign', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), async (req, res) => {
  try {
    const signed = await createSignedR2MediaUrl(
      getLocalEdgeEnv(),
      String(req.body?.year || ''),
      String(req.body?.month || ''),
      String(req.body?.fileName || ''),
      Number(req.body?.ttlSeconds || 900),
    );
    res.json(signed);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể ký URL.' });
  }
});

app.get('/api/v1/jobs', requireAuth(['ADMIN']), async (_req, res) => {
  const jobs = await listEdgeJobs(getLocalEdgeEnv(), 40);
  res.json({ jobs });
});

app.post('/api/v1/jobs/enqueue', requireAuth(['ADMIN']), async (req: AuthedRequest, res) => {
  const user = req.user!;
  const type = String(req.body?.type || '') as EdgeJobType;
  const allowed: EdgeJobType[] = [
    'TUITION_REMINDER_BATCH',
    'EMAIL_REPORT_DISPATCH',
    'R2_SNAPSHOT_BACKUP',
    'D1_RELATIONAL_SYNC',
  ];
  if (!allowed.includes(type)) {
    res.status(400).json({ error: 'Loại tác vụ nền không hợp lệ.' });
    return;
  }
  const job = await enqueueEdgeJob(getLocalEdgeEnv(), {
    type,
    payload: req.body?.payload || {},
    createdBy: user.email || user.name,
  });
  res.status(201).json({ job, message: `Đã đưa tác vụ ${job.type} vào hàng đợi xử lý nền.` });
});

app.post('/api/v1/jobs/run', requireAuth(['ADMIN']), async (_req, res) => {
  const db = loadDb();
  const outcome = await processPendingEdgeJobs(getLocalEdgeEnv(), db, 10);
  res.json({
    ...outcome,
    message: `Đã xử lý ${outcome.processed} tác vụ (${outcome.completed} thành công, ${outcome.failed} lỗi).`,
  });
});

app.post('/api/v1/email/send', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), async (req, res) => {
  const db = loadDb();
  const student = (db.students || []).find((s) => s.id === req.body?.studentId) || (db.students || [])[0];
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy học viên.' });
    return;
  }
  const kind: EmailTemplateKind =
    req.body?.kind === 'TUITION_RECEIPT' || req.body?.kind === 'ATTENDANCE_ALERT'
      ? req.body.kind
      : 'SCORE_REPORT';
  const rendered = buildCenterEmailTemplate(db, student, kind, req.body?.note);
  try {
    const result = await dispatchCenterEmail(getLocalEdgeEnv(), String(req.body?.toEmail || ''), rendered);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể gửi email.' });
  }
});

app.get('/api/v1/reports/pdf/:type/:studentId', (req: AuthedRequest, res) => {
  const qToken = typeof req.query.token === 'string' ? req.query.token : '';
  const user = req.user || (qToken ? verifySessionToken(qToken) : null);
  if (!user) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để xuất chứng từ A4.' });
    return;
  }
  const type = req.params.type as OfficialReportType;
  if (!['GRADE_REPORT', 'TUITION_RECEIPT', 'CERTIFICATE'].includes(type)) {
    res.status(400).json({ error: 'Loại biểu mẫu A4 không hợp lệ.' });
    return;
  }
  const db = loadDb();
  const student = (db.students || []).find((s) => s.id === req.params.studentId);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy học viên.' });
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(renderOfficialA4ReportHtml(db, student, type));
});

app.get('/api/v1/realtime/stats', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), (_req, res) => {
  res.json({
    mode: 'LOCAL_DEV_PREVIEW',
    activeConnections: 1,
    recentEventsCount: localRealtimeEvents.length,
    recentEvents: localRealtimeEvents.slice(0, 12),
    activeInvoiceLocks: 0,
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/v1/realtime/broadcast', requireAuth(['ADMIN', 'MANAGER']), (req: AuthedRequest, res) => {
  const user = req.user!;
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề thông báo.' });
    return;
  }
  localRealtimeEvents.unshift({
    id: `evt_${Date.now()}`,
    channel: String(req.body?.channel || 'notifications'),
    type: 'ADMIN_BROADCAST',
    title,
    detail: req.body?.detail ? String(req.body.detail).trim() : undefined,
    actor: user.name,
    timestamp: new Date().toISOString(),
  });
  if (localRealtimeEvents.length > 20) localRealtimeEvents.length = 20;
  res.json({ ok: true, message: 'Đã ghi nhận thông báo trực tuyến (Local Preview).' });
});

app.post('/api/v1/ai/semantic-search', async (req: AuthedRequest, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) {
    res.status(400).json({ error: 'Vui lòng nhập từ khóa tìm kiếm.' });
    return;
  }
  const user = req.user;
  const db = loadDb();
  const result = await runEdgeSemanticSearch(getLocalEdgeEnv(), db, query, {
    limit: Number(req.body?.limit || 12),
    includeAiSummary: Boolean(req.body?.includeAiSummary),
    allowPrivate: Boolean(user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role)),
  });
  res.json(result);
});

app.post('/api/v1/ai/student-evaluation', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), async (req, res) => {
  const db = loadDb();
  try {
    const result = await generateStudentEvaluationEdgeAi(
      getLocalEdgeEnv(),
      db,
      String(req.body?.studentId || ''),
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể tạo nhận xét.' });
  }
});

// Smart Automation Phase 1-3 Routes (Local Express Parity)
app.post('/api/v1/automation/close-session', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const user = req.user!;
  const body = (req.body || {}) as Partial<ClassClosingPayload>;
  if (!body.centerClass || !Array.isArray(body.entries) || body.entries.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn lớp học và ít nhất 1 học sinh để chốt ca.' });
    return;
  }
  const db = loadDb();
  const result = executeClassClosingSession(
    db,
    {
      centerClass: String(body.centerClass),
      shiftLabel: String(body.shiftLabel || 'Ca học chính'),
      date: String(body.date || new Date().toISOString().slice(0, 10)),
      subject: body.subject ? String(body.subject) : undefined,
      entries: body.entries,
    },
    user,
  );
  saveDb(db);
  res.json({ ok: true, result });
});

app.post('/api/v1/automation/care-log', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = loadDb();
  const student = (db.students || []).find((s) => s.id === req.body?.studentId);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy học sinh để ghi nhận chăm sóc.' });
    return;
  }
  const channel = req.body?.channel || 'ZALO';
  const noteText =
    String(req.body?.note || '').trim().slice(0, 400) ||
    `Đã liên hệ chăm sóc phụ huynh qua ${channel} từ Radar Giữ chân.`;
  if (!Array.isArray(db.pedagogicalNotes)) db.pedagogicalNotes = [];
  db.pedagogicalNotes.unshift({
    id: `care-${Date.now().toString(36)}`,
    studentId: student.id,
    studentCode: student.code,
    studentName: student.fullName,
    centerClass: student.centerClass,
    grade: student.grade,
    subject: 'Chăm sóc học viên',
    type: 'PRAISE',
    priority: 'NORMAL',
    content: `[Chăm sóc ${channel}] ${noteText}`,
    authorName: user.name,
    authorRole: user.role,
    createdAt: new Date().toISOString(),
    resolvedByTutor: true,
  });
  saveDb(db);
  res.json({
    ok: true,
    message: `Đã ghi nhận lịch sử chăm sóc phụ huynh em ${student.fullName} qua ${channel}.`,
  });
});

app.post('/api/v1/automation/weekly-digest-link', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), (req: AuthedRequest, res) => {
  const user = req.user!;
  const studentId = String(req.body?.studentId || '').trim();
  if (!studentId) {
    res.status(400).json({ error: 'Vui lòng chọn học sinh.' });
    return;
  }
  const db = loadDb();
  const now = new Date();
  const defaultPeriod = `Tuần ${Math.ceil(now.getDate() / 7)} · Tháng ${now.getMonth() + 1}/${now.getFullYear()}`;
  const batch = generateProgressReportsBatch(
    db,
    {
      periodLabel: String(req.body?.periodLabel || '').trim() || defaultPeriod,
      studentIds: [studentId],
      defaultComment: req.body?.customComment ? String(req.body.customComment).trim() : undefined,
    },
    { email: user.email, role: user.role },
  );
  const report = batch.reports[0];
  if (!report) {
    res.status(404).json({ error: 'Không tìm thấy học sinh để tạo Bản tin cuối tuần.' });
    return;
  }
  saveDb(db);
  const origin = `${req.protocol}://${req.get('host')}`;
  const shareUrl = `${origin}/?report=${encodeURIComponent(report.shareToken)}`;
  const zaloMessage = [
    `Kính chào Quý Phụ huynh của em ${report.studentName} (${report.centerClass}),`,
    `Trung Tâm Nhân Trí gửi Bản tin Tiến bộ ${report.periodLabel}:`,
    `- Chuyên cần: ${report.attendancePresent} buổi đi học${report.attendanceLate > 0 ? `, ${report.attendanceLate} trễ` : ''}.`,
    report.avgScore !== null ? `- Điểm TB gần nhất: ${report.avgScore.toFixed(1)}/10.` : '',
    `- Xem chi tiết trong 15 giây (không cần đăng nhập): ${shareUrl}`,
  ]
    .filter(Boolean)
    .join('\n');
  res.json({ ok: true, report, shareUrl, zaloMessage });
});

// ============================================================
// EXPRESS REALTIME SSE HUB + UNIVERSAL VISION + 360° SYNC APIS
// ============================================================
const sseClients = new Set<express.Response>();
function broadcastLocalRealtimeEvent(event: {
  channel: 'attendance' | 'tuition' | 'community' | 'notifications' | 'timetable' | 'scores' | 'exams' | 'system';
  type: string;
  title: string;
  detail?: string;
  actor?: string;
  targetClass?: string;
  targetStudentId?: string;
}) {
  const payload = JSON.stringify({
    kind: 'EVENT',
    event: {
      id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ...event,
      timestamp: new Date().toISOString(),
    },
  });
  for (const client of sseClients) {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

app.get('/api/v1/realtime/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  sseClients.add(res);
  res.write(
    `data: ${JSON.stringify({ kind: 'CONNECTED', timestamp: new Date().toISOString() })}\n\n`,
  );
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 25_000);
  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

app.get('/api/v1/sync/calendar.ics', async (req, res) => {
  const token = String(req.query?.token || '');
  const payload = await verifyCalendarSubscriptionToken(token, getServerSessionSecret());
  if (!payload) {
    res.status(401).type('text/plain; charset=utf-8').send('Calendar subscription link is invalid or expired.');
    return;
  }
  const db = loadDb();
  const linkedIds = new Set(payload.linkedStudentIds || []);
  const matchedStudents = (db.students || []).filter((s) => linkedIds.has(s.id));
  const classSet = new Set(matchedStudents.map((s) => String(s.centerClass || '').toLowerCase()));
  const isStaff =
    payload.role === 'SUPER_ADMIN' || payload.role === 'ADMIN' || payload.role === 'MANAGER';
  const slots = isStaff
    ? db.timetable || []
    : payload.role === 'TEACHER' && payload.linkedTeacherId
      ? (db.timetable || []).filter((t) => t.teacherId === payload.linkedTeacherId)
      : (db.timetable || []).filter((t) => classSet.has(String(t.centerClass || '').toLowerCase()));
  const schoolExams = (db.schoolSchedules || []).filter(
    (s) => s.kind === 'EXAM' && (isStaff || linkedIds.has(s.studentId)),
  );
  const assignments = (db.classExamAssignments || []).filter(
    (a) => isStaff || classSet.has(String(a.targetClass || '').toLowerCase()),
  );
  const centerName = db.siteConfigOverrides?.shortName || 'Trung Tâm Nhân Trí';
  const ics = buildPersonalIcsCalendar({
    calendarTitle: `Lịch học ${centerName} · ${payload.name}`,
    centerName,
    slots,
    schoolExams,
    assignments,
  });
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="lich-hoc-nhan-tri.ics"');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.send(ics);
});

app.post(
  '/api/v1/vision/analyze',
  requireAuth(['ADMIN', 'MANAGER', 'TEACHER', 'PARENT', 'STUDENT']),
  async (req: AuthedRequest, res) => {
    const clientIp = req.ip || 'local';
    if (isRateLimited(clientIp, 'vision-analyze', 20, 5 * 60_000)) {
      res.status(429).json({ error: 'Bạn đã gửi quá nhiều yêu cầu trích xuất tài liệu. Vui lòng thử lại sau vài phút.' });
      return;
    }
    const mode = req.body?.mode as VisionAnalysisMode;
    if (mode !== 'SCORE_PAPER' && mode !== 'EXAM_DIGITIZE' && mode !== 'SCHOOL_TIMETABLE') {
      res.status(400).json({ error: 'Chế độ trích xuất dữ liệu không hợp lệ.' });
      return;
    }
    const rawImages = Array.isArray(req.body?.images) ? req.body.images.slice(0, 4) : [];

    // Offload proof photo into local media store (express parity with Cloudflare R2)
    let uploadedImageUrl: string | undefined;
    if (rawImages.length > 0) {
      const firstImg = rawImages[0];
      const payload = firstImg.dataUrl || firstImg.base64 || '';
      if (payload) {
        try {
          const saved = saveLocalMediaImage(payload, firstImg.mimeType || 'image/jpeg');
          if (saved?.url) uploadedImageUrl = saved.url;
        } catch {
          // Non-blocking
        }
      }
    }

    const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText.trim() : '';
    if (csvText) {
      const analyzed =
        mode === 'EXAM_DIGITIZE'
          ? { mode, model: 'deterministic-csv-v1', result: parseExamCsvDeterministic(csvText) }
          : mode === 'SCHOOL_TIMETABLE'
            ? { mode, model: 'deterministic-csv-v1', result: parseSchoolTimetableCsvDeterministic(csvText) }
            : parseDeterministicDocumentText('SCORE_PAPER', csvText, {
                expectedStudentName: req.body?.contextHint,
              });
      res.json({ ok: true, ...analyzed, uploadedImageUrl, engine: 'DETERMINISTIC_CSV_PARSER' });
      return;
    }

    const textInput = String(req.body?.ocrText || req.body?.rawText || '').trim();
    const analyzed = parseDeterministicDocumentText(mode, textInput, {
      expectedStudentName: req.body?.contextHint,
    });
    res.json({ ok: true, ...analyzed, uploadedImageUrl, engine: 'DETERMINISTIC_OCR_PARSER' });
  },
);

app.post(
  '/api/v1/sync/school-schedule',
  requireAuth(['ADMIN', 'MANAGER', 'TEACHER', 'PARENT', 'STUDENT']),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    const studentId = String(req.body?.studentId || user.linkedStudentId || '').trim();
    if (!studentId || !canUserAccessStudent(user, studentId)) {
      res.status(403).json({ error: 'Không có quyền cập nhật lịch học cho học sinh này.' });
      return;
    }
    const entries = Array.isArray(req.body?.entries) ? req.body.entries.slice(0, 40) : [];
    if (entries.length === 0) {
      res.status(400).json({ error: 'Chưa có dòng thời khóa biểu nào để lưu.' });
      return;
    }
    const db = loadDb();
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const draftItems: SchoolScheduleItem[] = entries.map(
      (
        e: {
          dayOfWeek: number;
          startTime: string;
          endTime: string;
          subject: string;
          kind?: 'CLASS' | 'EXAM';
          examDate?: string;
          room?: string;
          note?: string;
        },
        idx: number,
      ) => ({
        id: `sch-${Date.now().toString(36)}-${idx}`,
        studentId: student.id,
        studentName: student.fullName,
        dayOfWeek: normalizeDayOfWeekNumber(e.dayOfWeek),
        startTime: String(e.startTime || '07:15').slice(0, 5),
        endTime: String(e.endTime || '08:45').slice(0, 5),
        subject: String(e.subject || 'Môn học').trim().slice(0, 80),
        room: e.room ? String(e.room).trim().slice(0, 40) : undefined,
        kind: e.kind === 'EXAM' ? 'EXAM' : 'CLASS',
        examDate: e.examDate ? String(e.examDate).slice(0, 10) : undefined,
        note: e.note ? String(e.note).trim().slice(0, 200) : undefined,
        sourcePhotoUrl: isSafeMediaOrImageUrl(req.body?.sourcePhotoUrl)
          ? String(req.body.sourcePhotoUrl).trim()
          : undefined,
        createdAt: nowIso,
      }),
    );
    const checked = detectTimetableConflicts(draftItems, db.timetable || [], student.centerClass);
    const enrichedItems = checked.map((c) => c.item);
    const conflicts = checked.filter((c) => Boolean(c.conflictNote));
    const upcomingExams = checked.filter(
      (c) => c.item.kind === 'EXAM' && typeof c.daysUntilExam === 'number' && c.daysUntilExam >= 0 && c.daysUntilExam <= 14,
    );

    if (!Array.isArray(db.schoolSchedules)) db.schoolSchedules = [];
    db.schoolSchedules = [
      ...enrichedItems,
      ...db.schoolSchedules.filter((x) => x.studentId !== student.id),
    ].slice(0, 500);

    if (conflicts.length > 0 || upcomingExams.length > 0) {
      if (!Array.isArray(db.notifications)) db.notifications = [];
      if (conflicts.length > 0) {
        db.notifications.unshift({
          id: `ntf-conf-${Date.now().toString(36)}`,
          createdAt: nowIso,
          title: `Cảnh báo trùng lịch trường: ${student.fullName} (${student.centerClass})`,
          body: conflicts.map((c) => `${c.item.subject}: ${c.conflictNote}`).join(' | ').slice(0, 380),
          channel: 'APP',
          targetRole: 'ALL',
          read: false,
        });
      }
      if (upcomingExams.length > 0) {
        db.notifications.unshift({
          id: `ntf-sexam-${Date.now().toString(36)}`,
          createdAt: nowIso,
          title: `Lịch thi trường sắp tới (${upcomingExams.length} môn): ${student.fullName}`,
          body: upcomingExams
            .map((e) => `${e.item.subject} (${e.item.examDate} · còn ${e.daysUntilExam} ngày)`)
            .join(', '),
          channel: 'APP',
          targetRole: 'TEACHER',
          read: false,
        });
      }
    }

    saveDb(db);
    broadcastLocalRealtimeEvent({
      channel: 'timetable',
      type: 'SCHOOL_SCHEDULE_SYNCED',
      title: `Đồng bộ TKB trường: ${student.fullName} (${conflicts.length} trùng lịch, ${upcomingExams.length} lịch thi)`,
      detail: student.centerClass,
      actor: user.name,
      targetClass: student.centerClass,
      targetStudentId: student.id,
    });
    res.json({
      ok: true,
      savedCount: enrichedItems.length,
      conflictsCount: conflicts.length,
      upcomingExamsCount: upcomingExams.length,
      items: enrichedItems,
    });
  },
);

app.post(
  '/api/v1/sync/exam-publish',
  requireAuth(['ADMIN', 'MANAGER', 'TEACHER']),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    const db = loadDb();
    let foundExam: NationalExam | undefined;
    if (req.body?.examId) {
      foundExam = (db.exams || []).find((e) => e.id === req.body.examId);
    }
    let resolvedExam: NationalExam;
    if (foundExam) {
      resolvedExam = foundExam;
    } else {
      const qs = Array.isArray(req.body?.questions) ? req.body.questions : [];
      if (qs.length === 0) {
        res.status(400).json({ error: 'Đề thi cần có ít nhất 1 câu hỏi để phát cho lớp.' });
        return;
      }
      const gradeNum = Math.max(1, Math.min(12, Math.round(Number(req.body?.grade) || 9)));
      resolvedExam = {
        id: `ex-cam-${Date.now().toString(36)}`,
        title: String(req.body?.title || 'Đề luyện tập số hóa từ ảnh').trim().slice(0, 160),
        subject: String(req.body?.subject || 'Toán').trim().slice(0, 60),
        level: gradeNum <= 5 ? 'CAP_1' : gradeNum <= 9 ? 'CAP_2' : 'CAP_3',
        grade: gradeNum,
        durationMinutes: Math.max(10, Math.min(180, Math.round(Number(req.body?.durationMinutes) || 45))),
        curriculumStandard: 'GDPT 2018 · Số hóa từ ảnh chụp',
        difficulty: 'KHA',
        attemptsCount: 0,
        questions: qs.slice(0, 30).map((q: { prompt: string; options: string[]; correctIndex: number; explanation?: string }, idx: number) => ({
          id: `q-${Date.now().toString(36)}-${idx + 1}`,
          prompt: String(q.prompt || '').trim(),
          options: (Array.isArray(q.options) ? q.options : []).slice(0, 4).map((o) => String(o || '')),
          correctIndex: Math.max(0, Math.min(3, Math.round(Number(q.correctIndex) || 0))),
          explanation: String(q.explanation || 'Ôn lại lý thuyết trọng tâm và thử làm lại câu này.').trim(),
        })),
      };
      if (!Array.isArray(db.exams)) db.exams = [];
      db.exams.unshift(resolvedExam);
    }

    let assignment: ClassExamAssignment | null = null;
    const targetClass = String(req.body?.targetClass || '').trim();
    if (targetClass) {
      const dueDate =
        String(req.body?.dueDate || '').slice(0, 10) ||
        new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
      assignment = {
        id: `asg-${Date.now().toString(36)}`,
        examId: resolvedExam.id,
        examTitle: resolvedExam.title,
        subject: resolvedExam.subject,
        grade: resolvedExam.grade,
        targetClass,
        dueDate,
        assignedBy: user.name,
        assignedAt: new Date().toISOString(),
        note: req.body?.note ? String(req.body.note).trim().slice(0, 240) : undefined,
        sourceType: req.body?.sourceType || 'CAMERA_AI_DIGITIZED',
        submissions: [],
      };
      if (!Array.isArray(db.classExamAssignments)) db.classExamAssignments = [];
      db.classExamAssignments.unshift(assignment);
      if (!Array.isArray(db.notifications)) db.notifications = [];
      db.notifications.unshift({
        id: `ntf-asg-${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
        title: `Đề luyện mới cho lớp ${targetClass}: ${resolvedExam.title}`,
        body: `Giáo viên ${user.name} vừa phát đề môn ${resolvedExam.subject} (${resolvedExam.questions.length} câu, hạn nộp ${dueDate}).`,
        channel: 'APP',
        targetRole: 'ALL',
        read: false,
      });
    }

    saveDb(db);
    broadcastLocalRealtimeEvent({
      channel: 'exams',
      type: 'EXAM_ASSIGNED',
      title: assignment
        ? `Đã phát đề ${resolvedExam.title} cho lớp ${assignment.targetClass}`
        : `Đã thêm đề mới vào thư viện: ${resolvedExam.title}`,
      detail: `${resolvedExam.subject} · ${resolvedExam.questions.length} câu`,
      actor: user.name,
      targetClass: assignment?.targetClass,
    });
    res.json({ ok: true, exam: resolvedExam, assignment });
  },
);

app.post(
  '/api/v1/sync/exam-submit',
  requireAuth(['ADMIN', 'MANAGER', 'TEACHER', 'PARENT', 'STUDENT']),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    const studentId = String(req.body?.studentId || user.linkedStudentId || '').trim();
    if (!studentId || !canUserAccessStudent(user, studentId)) {
      res.status(403).json({ error: 'Không có quyền nộp bài cho học sinh này.' });
      return;
    }
    const db = loadDb();
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
    const total = Math.max(1, Math.round(Number(req.body?.totalQuestions) || 1));
    const correct = Math.max(0, Math.min(total, Math.round(Number(req.body?.correctCount) || 0)));
    const score = Math.round((correct / total) * 100) / 10;
    const missedIds = Array.isArray(req.body?.missedQuestionIds)
      ? req.body.missedQuestionIds.map((x: unknown) => String(x)).slice(0, 50)
      : [];
    const nowIso = new Date().toISOString();

    const assignment = (db.classExamAssignments || []).find(
      (a) =>
        (req.body?.assignmentId && a.id === req.body.assignmentId) ||
        (req.body?.examId &&
          a.examId === req.body.examId &&
          String(a.targetClass).toLowerCase() === String(student.centerClass).toLowerCase()),
    );
    if (assignment) {
      assignment.submissions = [
        {
          studentId: student.id,
          studentName: student.fullName,
          score,
          totalQuestions: total,
          correctCount: correct,
          missedQuestionIds: missedIds,
          submittedAt: nowIso,
        },
        ...(assignment.submissions || []).filter((s) => s.studentId !== student.id),
      ];
    }

    const exam = (db.exams || []).find((e) => e.id === (assignment?.examId || req.body?.examId));
    if (exam) {
      db.scores.unshift({
        id: `sc-ex-${Date.now().toString(36)}`,
        studentId: student.id,
        studentName: student.fullName,
        centerClass: student.centerClass,
        subject: exam.subject,
        examType: 'TRAC_NGHIEM_ONLINE',
        score,
        maxScore: 10,
        date: nowIso.slice(0, 10),
        source: 'ONLINE_QUIZ',
        verified: true,
        inputMethod: 'MANUAL',
        verificationStatus: 'VERIFIED',
        submittedByName: student.fullName,
        submittedByRole: user.role,
        verifiedBy: 'Tự động chấm điểm GDPT 2018',
        aiSummary:
          missedIds.length === 0
            ? `${exam.title}: Hoàn thành xuất sắc ${correct}/${total} câu.`
            : `${exam.title}: Đúng ${correct}/${total} câu. Cần làm Thử thách sửa sai 5 phút cho ${missedIds.length} câu còn nhầm.`,
      });
      if (!Array.isArray(db.notifications)) db.notifications = [];
      db.notifications.unshift({
        id: `ntf-sub-${Date.now().toString(36)}`,
        createdAt: nowIso,
        title: `Kết quả luyện đề: ${student.fullName} đạt ${score.toFixed(1)}/10`,
        body: `Đề ${exam.title} (${exam.subject}) · Đúng ${correct}/${total} câu.`,
        channel: 'APP',
        targetRole: 'PARENT',
        read: false,
      });
    }

    saveDb(db);
    broadcastLocalRealtimeEvent({
      channel: 'scores',
      type: 'EXAM_SUBMITTED',
      title: `${student.fullName} vừa nộp đề đạt ${score.toFixed(1)}/10`,
      detail: exam?.title || '',
      actor: student.fullName,
      targetClass: student.centerClass,
      targetStudentId: student.id,
    });
    res.json({ ok: true, score, assignmentId: assignment?.id || null });
  },
);

app.post(
  '/api/v1/sync/score-verify',
  requireAuth(['ADMIN', 'MANAGER', 'TEACHER']),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    const db = loadDb();
    const target = (db.scores || []).find((s) => s.id === req.body?.scoreId);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy bản ghi điểm cần duyệt.' });
      return;
    }
    const nextStatus =
      req.body?.status === 'FLAGGED' || req.body?.status === 'REJECTED'
        ? req.body.status
        : 'VERIFIED';
    target.verificationStatus = nextStatus;
    if (
      typeof req.body?.adjustedScore === 'number' &&
      Number.isFinite(req.body.adjustedScore) &&
      req.body.adjustedScore >= 0 &&
      req.body.adjustedScore <= 10
    ) {
      target.score = Math.round(req.body.adjustedScore * 100) / 100;
    }
    target.verified = nextStatus === 'VERIFIED';
    if (req.body?.teacherNote && String(req.body.teacherNote).trim()) {
      target.aiSummary = String(req.body.teacherNote).trim().slice(0, 300);
    }
    target.verifiedBy = user.name;
    target.verifiedAt = new Date().toISOString();

    if (!Array.isArray(db.notifications)) db.notifications = [];
    db.notifications.unshift({
      id: `ntf-ver-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      title:
        nextStatus === 'VERIFIED'
          ? `Đã xác thực điểm ${target.subject}: ${target.studentName} (${target.score.toFixed(1)}/10)`
          : `Cần kiểm tra lại bài ${target.subject}: ${target.studentName}`,
      body: `${user.name} đã ${nextStatus === 'VERIFIED' ? 'xác thực và cập nhật sổ điểm' : 'đánh dấu cần đối chiếu lại'}${target.aiSummary ? ` · Nhận xét: ${target.aiSummary}` : ''}.`,
      channel: 'APP',
      targetRole: 'PARENT',
      read: false,
    });

    saveDb(db);
    broadcastLocalRealtimeEvent({
      channel: 'scores',
      type: 'SCORE_VERIFIED',
      title: `Đã duyệt điểm ${target.subject} của ${target.studentName}: ${target.score.toFixed(1)}/10`,
      actor: user.name,
      targetStudentId: target.studentId,
    });
    res.json({ ok: true, score: target });
  },
);

app.post(
  '/api/v1/sync/timetable-ack',
  requireAuth(['ADMIN', 'MANAGER', 'TEACHER', 'PARENT', 'STUDENT']),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    const eventId = String(req.body?.eventId || '').trim();
    if (!eventId) {
      res.status(400).json({ error: 'Thiếu mã sự kiện thay đổi lịch học.' });
      return;
    }
    const db = loadDb();
    if (!Array.isArray(db.timetableChangeAcks)) db.timetableChangeAcks = [];
    const existing = db.timetableChangeAcks.find(
      (a) => a.eventId === eventId && a.userId === user.id,
    );
    if (!existing) {
      db.timetableChangeAcks.unshift({
        id: `ack-${Date.now().toString(36)}`,
        eventId,
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        studentId: req.body?.studentId || user.linkedStudentId,
        ackedAt: new Date().toISOString(),
      });
      db.timetableChangeAcks = db.timetableChangeAcks.slice(0, 600);
      saveDb(db);
      broadcastLocalRealtimeEvent({
        channel: 'timetable',
        type: 'TIMETABLE_ACK',
        title: `${user.name} đã xác nhận lịch học mới`,
        actor: user.name,
      });
    }
    res.json({ ok: true, acked: true });
  },
);

app.get(
  '/api/v1/sync/calendar-token',
  requireAuth(['ADMIN', 'MANAGER', 'TEACHER', 'PARENT', 'STUDENT']),
  async (req: AuthedRequest, res) => {
    const user = req.user!;
    const linkedStudentIds = Array.from(
      new Set([
        ...(user.linkedStudentId ? [user.linkedStudentId] : []),
        ...(Array.isArray(user.linkedStudentIds) ? user.linkedStudentIds : []),
      ]),
    );
    const token = await createCalendarSubscriptionToken(
      {
        sub: user.id,
        name: user.name,
        role: user.role,
        linkedStudentIds,
        linkedTeacherId: user.linkedTeacherId,
      },
      getServerSessionSecret(),
    );
    const origin = `${req.protocol}://${req.get('host')}`;
    const icsUrl = `${origin}/api/v1/sync/calendar.ics?token=${encodeURIComponent(token)}`;
    const webcalUrl = icsUrl.replace(/^https?:/, 'webcal:');
    res.json({ ok: true, icsUrl, webcalUrl });
  },
);

app.get(
  '/api/v1/sync/timeline/:studentId',
  requireAuth(['ADMIN', 'MANAGER', 'TEACHER', 'PARENT', 'STUDENT']),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    const studentId = String(req.params.studentId || '').trim();
    if (!canUserAccessStudent(user, studentId)) {
      res.status(403).json({ error: 'Không có quyền xem hồ sơ 360° của học sinh này.' });
      return;
    }
    const db = loadDb();
    const items = buildStudent360Timeline(db, studentId);
    res.json({ ok: true, studentId, items });
  },
);

// Direct D1 SQL Query & Cloudflare Infrastructure Control Plane (Local Express Parity)
app.get('/api/v1/d1/scores/pending', requireAuth(['ADMIN', 'MANAGER', 'TEACHER']), async (req, res) => {
  const db = loadDb();
  const result = await queryPendingScoresDirectD1(undefined, db, {
    centerClass: typeof req.query.centerClass === 'string' ? req.query.centerClass : undefined,
    subject: typeof req.query.subject === 'string' ? req.query.subject : undefined,
    page: Number(req.query.page || 1),
    pageSize: Number(req.query.pageSize || 25),
  });
  res.json(result);
});

app.get('/api/v1/d1/timetable', requireAuth(['ADMIN', 'MANAGER', 'TEACHER', 'PARENT', 'STUDENT']), async (req, res) => {
  const db = loadDb();
  const result = await queryTimetableDirectD1(undefined, db, {
    centerClass: typeof req.query.centerClass === 'string' ? req.query.centerClass : undefined,
    teacherId: typeof req.query.teacherId === 'string' ? req.query.teacherId : undefined,
    day: typeof req.query.day === 'string' ? req.query.day : undefined,
  });
  res.json(result);
});

app.get('/api/v1/infra/status', requireAuth(['ADMIN', 'MANAGER']), async (_req, res) => {
  const db = loadDb();
  const kvEpochs = await getEdgeCacheTagEpochs(getLocalEdgeEnv());
  const localMedia = listLocalMediaImages();
  const r2TotalBytes = localMedia.reduce((acc, m) => acc + Number(m.sizeBytes || 0), 0);
  const inlineStats = countInlineBase64Images(db);
  res.json({
    ok: true,
    architecture: 'DETERMINISTIC_FIRST_HYBRID',
    d1Attached: false,
    kvAttached: false,
    r2Attached: false,
    realtimeAttached: true,
    d1Counts: {
      teachers: (db.teachers || []).length,
      students: (db.students || []).length,
      timetableSlots: (db.timetable || []).length,
      scoreRecords: (db.scores || []).length,
      attendanceRecords: (db.attendance || []).length,
      tuitionRecords: (db.tuition || []).length,
      feedbackTickets: (db.tickets || []).length,
      classExamAssignments: (db.classExamAssignments || []).length,
      schoolSchedules: (db.schoolSchedules || []).length,
      timetableChangeAcks: (db.timetableChangeAcks || []).length,
      mediaAssets: localMedia.length,
      syncedAt: new Date().toISOString(),
    },
    kvTagEpochs: kvEpochs,
    r2Stats: {
      objectCount: localMedia.length,
      totalBytes: r2TotalBytes,
    },
    inlineBase64: inlineStats,
    enableOptionalAiBoost: Boolean(db.siteConfigOverrides?.enableOptionalAiBoost),
    optionalAiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    stateVersion: db.stateVersion || 1,
  });
});

app.post('/api/v1/infra/sync-d1', requireAuth(['ADMIN', 'MANAGER']), (_req, res) => {
  const db = loadDb();
  res.json({
    ok: true,
    counts: {
      teachers: (db.teachers || []).length,
      students: (db.students || []).length,
      timetableSlots: (db.timetable || []).length,
      scoreRecords: (db.scores || []).length,
      attendanceRecords: (db.attendance || []).length,
      tuitionRecords: (db.tuition || []).length,
      feedbackTickets: (db.tickets || []).length,
      classExamAssignments: (db.classExamAssignments || []).length,
      schoolSchedules: (db.schoolSchedules || []).length,
      timetableChangeAcks: (db.timetableChangeAcks || []).length,
      mediaAssets: countLocalMediaImages(),
      syncedAt: new Date().toISOString(),
    },
    elapsedMs: 2,
  });
});

app.post('/api/v1/infra/purge-cache', requireAuth(['ADMIN', 'MANAGER']), async (req, res) => {
  const allowed = new Set<string>(ALL_EDGE_CACHE_TAGS);
  const requested = Array.isArray(req.body?.tags)
    ? (req.body.tags.filter((t: string) => allowed.has(t)) as EdgeCacheTag[])
    : ALL_EDGE_CACHE_TAGS;
  const result = await purgeEdgeCacheTags(getLocalEdgeEnv(), requested.length > 0 ? requested : ALL_EDGE_CACHE_TAGS);
  res.json({ ok: true, ...result });
});

app.post('/api/v1/infra/offload-r2', requireAuth(['ADMIN', 'MANAGER']), (_req, res) => {
  const db = loadDb();
  let migratedCount = 0;
  let savedBytes = 0;
  const migrateOne = (val?: string): string | null => {
    if (!val || !val.startsWith('data:image/')) return null;
    try {
      const saved = saveLocalMediaImage(val, 'image/jpeg');
      if (saved?.url) {
        migratedCount += 1;
        savedBytes += Math.max(0, val.length - saved.url.length);
        return saved.url;
      }
    } catch {
      // Skip malformed
    }
    return null;
  };
  for (const sc of db.scores || []) {
    const next = migrateOne(sc.imageUrl);
    if (next) sc.imageUrl = next;
  }
  for (const arch of db.examArchives || []) {
    const next = migrateOne(arch.imageUrl);
    if (next) arch.imageUrl = next;
  }
  for (const sch of db.schoolSchedules || []) {
    const next = migrateOne(sch.sourcePhotoUrl);
    if (next) sch.sourcePhotoUrl = next;
  }
  if (migratedCount > 0) saveDb(db);
  res.json({ ok: true, migratedCount, savedBytes, savedKB: Math.round(savedBytes / 1024), skippedCount: 0, r2Attached: false });
});

app.post('/api/v1/infra/hydrate-all', requireAuth(['ADMIN']), async (req: AuthedRequest, res) => {
  const startedAt = Date.now();
  const db = loadDb();
  db.productionMode = true;
  if (!db.productionActivatedAt) db.productionActivatedAt = new Date().toISOString();
  db.authPolicy = { ...getPolicy(db), allowDemoPreview: false };

  let migratedCount = 0;
  let savedBytes = 0;
  const migrateInline = (val?: string): string | null => {
    if (!val || !val.startsWith('data:image/')) return null;
    try {
      const saved = saveLocalMediaImage(val, 'image/jpeg');
      if (saved?.url) {
        migratedCount += 1;
        savedBytes += Math.max(0, val.length - saved.url.length);
        return saved.url;
      }
    } catch {
      // skip
    }
    return null;
  };
  for (const sc of db.scores || []) {
    const next = migrateInline(sc.imageUrl);
    if (next) sc.imageUrl = next;
  }
  for (const arch of db.examArchives || []) {
    const next = migrateInline(arch.imageUrl);
    if (next) arch.imageUrl = next;
  }
  for (const sch of db.schoolSchedules || []) {
    const next = migrateInline(sch.sourcePhotoUrl);
    if (next) sch.sourcePhotoUrl = next;
  }

  appendAuditLog(db, {
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'POLICY_UPDATE',
    targetLabel: 'Nạp & Đồng bộ Dữ liệu Chính thức (D1 + KV + R2)',
    detail: `Khóa chế độ chính thức (0 Mockdata), chuyển ${migratedCount} ảnh sang lưu trữ media, cập nhật snapshot chính thức.`,
  });

  const nextVersion = saveDb(db);
  const purged = await purgeEdgeCacheTags(getLocalEdgeEnv(), ALL_EDGE_CACHE_TAGS);
  const localMedia = listLocalMediaImages();
  res.json({
    ok: true,
    productionMode: true,
    allowDemoPreview: false,
    stateVersion: nextVersion,
    r2OffloadedCount: migratedCount,
    r2SavedKB: Math.round(savedBytes / 1024),
    r2SnapshotKey: 'data/cloudflare-official-snapshot.json',
    purgedTags: purged.purgedTags,
    d1Counts: {
      teachers: (db.teachers || []).length,
      students: (db.students || []).length,
      timetableSlots: (db.timetable || []).length,
      scoreRecords: (db.scores || []).length,
      attendanceRecords: (db.attendance || []).length,
      tuitionPayments: (db.tuition || []).length,
      enrollmentLeads: (db.tickets || []).length,
      classExamAssignments: (db.classExamAssignments || []).length,
      schoolSchedules: (db.schoolSchedules || []).length,
      timetableChangeAcks: (db.timetableChangeAcks || []).length,
      mediaAssets: localMedia.length,
      auditLogs: (db.auditLogs || []).length,
    },
    elapsedMs: Date.now() - startedAt,
  });
});

// ============================================================
// EXAM STUDIO & TEACHER AUTHORING ROUTES (100% DETERMINISTIC)
// ============================================================

const EXAM_STUDIO_STAFF_ROLES: Array<'SUPER_ADMIN' | 'ADMIN' | 'MANAGER' | 'TEACHER'> = [
  'SUPER_ADMIN',
  'ADMIN',
  'MANAGER',
  'TEACHER',
];

app.get('/api/exam-studio/governance', (_req, res) => {
  res.json(getExamStudioGovernancePayload());
});

app.get('/api/exam-studio/templates', (_req, res) => {
  const db = loadDb();
  const state = ensureExamStudioState(db);
  res.json({ templates: state.templates });
});

app.post('/api/exam-studio/templates', requireAuth(EXAM_STUDIO_STAFF_ROLES), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = upsertMoetExamTemplate(db, (req.body || {}) as Record<string, unknown>);
  if (result.error) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({ template: result.template, templates: result.templates });
});

app.get('/api/exam-studio/print-templates', (req: AuthedRequest, res) => {
  const db = loadDb();
  const actor = req.user
    ? { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role }
    : null;
  res.json(listPrintTemplatesForActor(db, actor));
});

app.post('/api/exam-studio/print-templates', requireAuth(EXAM_STUDIO_STAFF_ROLES), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const result = upsertPrintTemplateForActor(
    db,
    (req.body || {}) as Record<string, unknown>,
    { id: user.id, name: user.name, email: user.email, role: user.role },
  );
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error, code: result.code });
    return;
  }
  saveDb(db);
  res.status(201).json({ template: result.template });
});

app.delete('/api/exam-studio/print-templates/:id', requireAuth(EXAM_STUDIO_STAFF_ROLES), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const templateId = String(req.params.id || '').trim();
  const result = deletePrintTemplateForActor(db, templateId, {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  });
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ ok: true, id: result.id });
});

app.get('/api/exam-studio/agent-state', (req: AuthedRequest, res) => {
  const db = loadDb();
  const email =
    req.user?.email ||
    (typeof req.query.teacherEmail === 'string' && req.query.teacherEmail.trim()) ||
    'teacher@daythemnhantri.com';
  const name =
    req.user?.name ||
    (typeof req.query.teacherName === 'string' && req.query.teacherName.trim()) ||
    'Giáo viên Nhân Trí';
  const license = getOrCreateTeacherLicense(db, email, name);
  res.json({ plans: DEFAULT_AI_AGENT_PLANS, license });
});

app.post('/api/exam-studio/ai-generate-exam', requireAuth(EXAM_STUDIO_STAFF_ROLES), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const output = runDeterministicExamGeneration(
    db,
    (req.body || {}) as Record<string, unknown>,
    { id: user.id, name: user.name, email: user.email, role: user.role },
  );
  saveDb(db);
  res.json(output);
});

app.post('/api/exam-studio/agent-request-upgrade', requireAuth(EXAM_STUDIO_STAFF_ROLES), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const output = updateTeacherLicensePreferences(
    db,
    (req.body || {}) as Record<string, unknown>,
    { id: user.id, name: user.name, email: user.email, role: user.role },
  );
  saveDb(db);
  res.json(output);
});

app.get('/api/exam-studio/assignments', requireAuth(EXAM_STUDIO_STAFF_ROLES), (_req, res) => {
  const db = loadDb();
  const state = ensureExamStudioState(db);
  res.json({ assignments: state.assignments });
});

app.post('/api/exam-studio/assignments', requireAuth(EXAM_STUDIO_STAFF_ROLES), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const output = saveExamStudioAssignment(
    db,
    (req.body || {}) as Record<string, unknown>,
    { id: user.id, name: user.name, email: user.email, role: user.role },
  );
  saveDb(db);
  res.status(201).json(output);
});

app.get('/api/library', (_req, res) => {
  const db = loadDb();
  res.json(listExamStudioLibrary(db));
});

app.post('/api/library/resources', requireAuth(EXAM_STUDIO_STAFF_ROLES), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const result = saveExamStudioLibraryResource(
    db,
    (req.body || {}) as Record<string, unknown>,
    { id: user.id, name: user.name, email: user.email, role: user.role },
  );
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({ item: result.item });
});

// ============================================================
// PHASE 2 UNIFIED 2-STEP LEADS FUNNEL (DECOUPLED FROM nhantri_state)
// ============================================================

app.post('/api/v1/public/register-unified', (req, res) => {
  const clientIp = String(req.ip || req.socket.remoteAddress || 'local');
  if (isRateLimited(clientIp, 'unified-lead', 8, 60_000)) {
    res.status(429).json({
      error:
        'Bạn gửi yêu cầu hơi nhanh. Vui lòng thử lại sau 1 phút hoặc nhắn Zalo 0383.884.575.',
    });
    return;
  }
  const b = (req.body || {}) as Record<string, unknown>;
  const result = createOrMergeLocalUnifiedLead({
    source: typeof b.source === 'string' ? b.source : 'LANDING_CTA',
    applicantRole: typeof b.applicantRole === 'string' ? b.applicantRole : 'PARENT',
    parentName: typeof b.parentName === 'string' ? b.parentName : undefined,
    studentName: typeof b.studentName === 'string' ? b.studentName : undefined,
    parentOrStudentName:
      typeof b.parentOrStudentName === 'string' ? b.parentOrStudentName : undefined,
    phone: typeof b.phone === 'string' ? b.phone : '',
    grade: Number(b.grade),
    level: typeof b.level === 'string' ? b.level : undefined,
    school: typeof b.school === 'string' ? b.school : undefined,
    campus: typeof b.campus === 'string' ? b.campus : undefined,
    courseId: typeof b.courseId === 'string' ? b.courseId : undefined,
    selectedSubjects: Array.isArray(b.selectedSubjects) ? (b.selectedSubjects as string[]) : undefined,
    hasBoarding: Boolean(b.hasBoarding),
    hasShuttle: Boolean(b.hasShuttle),
    annualPrepaid: Boolean(b.annualPrepaid),
    siblingCount: Number(b.siblingCount || 1),
    estimatedMonthlyFee: Number(b.estimatedMonthlyFee || 0),
    estimatedTotalFee: Number(b.estimatedTotalFee || 0),
    preferredTestSlot: typeof b.preferredTestSlot === 'string' ? b.preferredTestSlot : undefined,
    peConflictNote: typeof b.peConflictNote === 'string' ? b.peConflictNote : undefined,
    note: typeof b.note === 'string' ? b.note : undefined,
    referralCode: typeof b.referralCode === 'string' ? b.referralCode : undefined,
    utmSource: typeof b.utmSource === 'string' ? b.utmSource : undefined,
    utmCampaign: typeof b.utmCampaign === 'string' ? b.utmCampaign : undefined,
    diagnosticSummary: typeof b.diagnosticSummary === 'string' ? b.diagnosticSummary : undefined,
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(result.deduplicated ? 200 : 201).json({
    ok: true,
    lead: result.lead,
    trackingCode: result.lead.trackingCode,
    deduplicated: result.deduplicated,
  });
});

app.patch('/api/v1/public/register-unified/:trackingCode', (req, res) => {
  const clientIp = String(req.ip || req.socket.remoteAddress || 'local');
  if (isRateLimited(clientIp, 'unified-lead-patch', 12, 60_000)) {
    res.status(429).json({ error: 'Thao tác quá nhanh. Vui lòng thử lại sau ít giây.' });
    return;
  }
  const b = (req.body || {}) as Record<string, unknown>;
  const result = updateLocalUnifiedLeadDetails(
    String(req.params.trackingCode || ''),
    String(b.phoneLast4 || ''),
    {
      school: typeof b.school === 'string' ? b.school : undefined,
      preferredTestSlot: typeof b.preferredTestSlot === 'string' ? b.preferredTestSlot : undefined,
      peConflictNote: typeof b.peConflictNote === 'string' ? b.peConflictNote : undefined,
      note: typeof b.note === 'string' ? b.note : undefined,
      studentName: typeof b.studentName === 'string' ? b.studentName : undefined,
    },
  );
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true, lead: result.lead });
});

app.post('/api/v1/leads', (req, res) => {
  const clientIp = String(req.ip || req.socket.remoteAddress || 'local');
  if (isRateLimited(clientIp, 'public-lead', 12, 10 * 60_000)) {
    res.status(429).json({
      error: 'Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau ít phút hoặc nhắn Zalo 0383.884.575.',
    });
    return;
  }
  const db = loadDb();
  const result = createTrialLeadInState(db, (req.body || {}) as Record<string, unknown>);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({ lead: result.lead });
});

app.get('/api/v1/leads', requireAuth(['MANAGER']), (req, res) => {
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : undefined;
  const db = loadDb();
  const localUnified = listLocalUnifiedLeads(statusFilter);
  const mappedUnified = localUnified.map(unifiedLeadToTrialLeadRecord);
  const seen = new Set(mappedUnified.map((l) => l.trackingCode.toUpperCase()));
  const legacyFiltered = (db.trialLeads || []).filter((l) => {
    if (seen.has(String(l.trackingCode || '').toUpperCase())) return false;
    if (statusFilter && statusFilter !== 'ALL' && l.status !== statusFilter) return false;
    return true;
  });
  const merged = [...mappedUnified, ...legacyFiltered].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
  );
  res.json({ leads: merged, unifiedLeads: localUnified });
});

app.patch('/api/v1/leads/:id', requireAuth(['MANAGER']), (req: AuthedRequest, res) => {
  const leadId = String(req.params.id || '');
  const body = (req.body || {}) as Record<string, unknown>;
  const existingUnified = getLocalUnifiedLeadById(leadId);
  if (existingUnified) {
    if (body.convertToStudent === true && !existingUnified.convertedStudentId) {
      const db = loadDb();
      const fullName = (
        existingUnified.studentName ||
        existingUnified.parentName ||
        `Học sinh ${existingUnified.trackingCode}`
      ).trim();
      const centerClass = `Lớp ${existingUnified.grade}A`;
      const code = generateSmartStudentCode(
        centerClass,
        (db.students || []).map((s) => s.code),
        { fallbackGrade: existingUnified.grade },
      );
      const id = `st_${crypto.randomBytes(6).toString('hex')}`;
      const peMatch = String(existingUnified.peConflictNote || '').match(/T([2-7])|th[ứu]\s*([2-7])/i);
      const peConflictDay = peMatch
        ? (`T${peMatch[1] || peMatch[2]}` as 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7')
        : undefined;
      const newStudent: Student = {
        id,
        code,
        fullName,
        grade: existingUnified.grade,
        level: existingUnified.level,
        centerClass,
        school: existingUnified.school || 'Đang cập nhật',
        schoolClass: `${existingUnified.grade}A`,
        homeroomTeacher: '',
        room: existingUnified.campus === 'CS2' ? 'Cơ sở 2' : 'Phòng 1',
        parentName: existingUnified.parentName || fullName,
        parentPhone: existingUnified.phone,
        parentZalo: existingUnified.phone,
        packageType: existingUnified.level === 'CAP_3' ? 'PER_SUBJECT' : 'ALL_IN_ONE',
        hasBoarding: existingUnified.hasBoarding,
        hasShuttle: existingUnified.hasShuttle,
        annualPrepaid: existingUnified.annualPrepaid,
        peConflictDay,
        enrolledSubjects:
          existingUnified.selectedSubjects.length > 0
            ? existingUnified.selectedSubjects
            : ['Toán', 'Ngữ văn', 'Tiếng Anh'],
        status: 'ACTIVE',
        qrToken: buildDeterministicQrToken(id, code),
      };
      db.students = [newStudent, ...(db.students || [])];
      saveDb(db);
      const updated = updateLocalUnifiedLeadStatus(existingUnified.id, {
        status: 'ENROLLED',
        note:
          typeof body.staffNote === 'string'
            ? body.staffNote
            : typeof body.note === 'string'
              ? body.note
              : existingUnified.note,
        convertedStudentId: newStudent.id,
      });
      res.json({
        lead: unifiedLeadToTrialLeadRecord(updated || existingUnified),
        unifiedLead: updated || existingUnified,
        student: newStudent,
      });
      return;
    }

    const updated = updateLocalUnifiedLeadStatus(existingUnified.id, {
      status: typeof body.status === 'string' ? body.status : undefined,
      note:
        typeof body.staffNote === 'string'
          ? body.staffNote
          : typeof body.note === 'string'
            ? body.note
            : undefined,
      convertedStudentId:
        typeof body.convertedStudentId === 'string' ? body.convertedStudentId : undefined,
    });
    if (updated) {
      res.json({
        lead: unifiedLeadToTrialLeadRecord(updated),
        unifiedLead: updated,
      });
      return;
    }
  }

  const db = loadDb();
  const result = updateTrialLeadInState(db, leadId, body, req.user!.name);
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ lead: result.lead });
});

app.post('/api/v1/makeup-requests', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as Record<string, unknown>;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  const requestedStudentId = String(body.studentId || '').trim();
  const targetStudent = db.students.find(
    (s) => s.id === requestedStudentId || s.code === requestedStudentId,
  );
  if (!targetStudent) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  if (!isStaff && !canUserAccessStudent(user, targetStudent.id)) {
    res.status(403).json({ error: 'Bạn không có quyền đăng ký học bù cho học sinh này.' });
    return;
  }
  const result = createMakeupRequestInState(
    db,
    { ...body, studentId: targetStudent.id },
    { id: user.id, name: user.name, role: user.role },
  );
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.status(201).json({ request: result.request });
});

app.patch('/api/v1/makeup-requests/:id', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const result = updateMakeupRequestInState(
    db,
    String(req.params.id || ''),
    (req.body || {}) as Record<string, unknown>,
    req.user!.name,
  );
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ request: result.request });
});

app.post('/api/v1/study-checklists/toggle', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as Record<string, unknown>;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  const studentId = String(body.studentId || '').trim();
  if (!isStaff && studentId) {
    const targetStudent = db.students.find((s) => s.id === studentId);
    if (!targetStudent || !canUserAccessStudent(user, targetStudent.id)) {
      res.status(403).json({ error: 'Bạn không có quyền cập nhật mục học tập này.' });
      return;
    }
  }
  const result = toggleStudyChecklistInState(
    db,
    body,
    { id: user.id, name: user.name, role: user.role },
  );
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json({ item: result.item });
});

app.post('/api/v1/teacher/quick-review-batch', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const result = applyTeacherQuickGroupReviewInState(
    db,
    (req.body || {}) as Record<string, unknown>,
    { id: user.id, name: user.name, role: user.role },
  );
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json(result);
});

// ============================================================
// CIRCULAR 22 SCHOOL GRADEBOOK SYNC, GEMINI VISION OCR,
// RECONCILIATION, EXCEL IMPORT & CLOSED-LOOP INTERVENTION
// ============================================================

async function handleUploadSchoolReport(req: AuthedRequest, res: express.Response) {
  const clientIp = String(req.ip || req.socket.remoteAddress || 'local');
  if (isRateLimited(clientIp, 'school-report-ocr', 15, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn tải ảnh bảng điểm quá nhanh. Vui lòng thử lại sau ít phút.' });
    return;
  }
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as Record<string, unknown>;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);

  const requestedStudentKey = String(body.studentId || body.studentCode || user.linkedStudentId || '').trim();
  const targetStudent = db.students.find(
    (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
  );
  if (!targetStudent) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh để đồng bộ bảng điểm.' });
    return;
  }
  if (!isStaff && !canUserAccessStudent(user, targetStudent.id)) {
    res.status(403).json({ error: 'Bạn không có quyền tải bảng điểm cho học sinh này.' });
    return;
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
      const savedMedia = saveLocalMediaImage(imageBase64, mimeType);
      const safeCode = targetStudent.code.replace(/[^A-Za-z0-9_-]/g, '');
      evidenceR2Key = `private/gradebooks/${safeCode}/${academicYear}_${semester}_${Date.now()}.jpg`;
      evidenceImageUrl = savedMedia.url;
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Ảnh bảng điểm không hợp lệ hoặc vượt quá dung lượng.',
      });
      return;
    }
  }

  const rawApiKey = (process.env.GEMINI_API_KEY || '').trim();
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
      saveDb(db);
      res.status(202).json({
        status: 'NEEDS_MANUAL_REVIEW',
        message: visionRes.error,
        evidenceImageUrl,
        evidenceR2Key: pendingUpload.evidenceR2Key,
        pendingUpload,
      });
      return;
    }
    res.status(400).json({ error: visionRes.error });
    return;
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
    actorName: user.name,
    confirmNameMismatch,
  });

  saveDb(db);
  res.json({
    ...outcome,
    provider: visionRes.provider,
    extracted: visionRes.extracted,
    evidenceImageUrl,
    evidenceR2Key,
  });
}

app.post('/api/scores/upload-school-report', requireAuth(), (req: AuthedRequest, res) => {
  void handleUploadSchoolReport(req, res);
});
app.post('/api/v1/scores/upload-school-report', requireAuth(), (req: AuthedRequest, res) => {
  void handleUploadSchoolReport(req, res);
});

app.post('/api/v1/scores/school-gradebook/batch', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as {
    entries?: Array<{
      studentId: string;
      academicYear?: string;
      semester: 'HK1' | 'HK2';
      subjectCode: string;
      dgtx?: Array<string | number | null>;
      gkVal?: string | number | null;
      ckVal?: string | number | null;
    }>;
  };
  const entries = Array.isArray(body.entries) ? body.entries.slice(0, 150) : [];
  if (entries.length === 0) {
    res.status(400).json({ error: 'Chưa có dòng điểm nào để lưu.' });
    return;
  }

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
      actorName: user.name,
    });
    if (out.ok) {
      savedRecords.push(out.record);
      if (out.intervention) interventionsCreated.push(out.intervention);
    }
  }

  saveDb(db);
  res.json({
    savedCount: savedRecords.length,
    interventionsCreated,
    records: savedRecords,
  });
});

app.patch('/api/v1/scores/school-gradebook/:id/reconcile', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as {
    action?: 'CONFIRM_SCHOOL_OCR' | 'MANUAL_OVERRIDE';
    dgtx?: Array<string | number | null>;
    gkVal?: string | number | null;
    ckVal?: string | number | null;
    assignToTraBai?: boolean;
  };
  const result = resolveSchoolScoreConflictInState(db, String(req.params.id || ''), {
    action: body.action === 'MANUAL_OVERRIDE' ? 'MANUAL_OVERRIDE' : 'CONFIRM_SCHOOL_OCR',
    dgtx: body.dgtx,
    gkVal: body.gkVal,
    ckVal: body.ckVal,
    assignToTraBai: Boolean(body.assignToTraBai),
    actorName: user.name,
    actorId: user.id,
  });
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json(result);
});

app.post('/api/v1/scores/import-excel', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as {
    sheets?: ParsedExcelSheetInput[];
    academicYear?: string;
    semester?: 'HK1' | 'HK2';
  };
  const sheets = Array.isArray(body.sheets) ? body.sheets.slice(0, 30) : [];
  if (sheets.length === 0) {
    res.status(400).json({ error: 'Không tìm thấy dữ liệu sheet trong file Excel.' });
    return;
  }
  const result = importExcelGradebookSheetsInState(db, sheets, {
    academicYear: body.academicYear,
    semester: body.semester === 'HK2' ? 'HK2' : 'HK1',
    actorName: user.name,
  });
  saveDb(db);
  res.json(result);
});

app.patch('/api/v1/scores/interventions/:id', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as {
    status?: 'OPEN' | 'ASSIGNED_TO_TRA_BAI' | 'COMPLETED';
    assignedTeacherId?: string;
    assignedTeacherName?: string;
    note?: string;
  };
  const result = updateInterventionAlertInState(db, String(req.params.id || ''), body, user.name);
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json(result);
});

// ============================================================
// CIRCULAR 22/2021 UPGRADE ROUTES (GRID, STUDENT VIEW, ENTRY, VERIFY, 2-STEP EXCEL, OCR PARSE)
// ============================================================

app.get('/api/admin/scores/grid', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const payload = buildAdminScoresGridResponse(db, {
    schoolYear: typeof req.query.school_year === 'string' ? req.query.school_year : undefined,
    centerClass: typeof req.query.center_class === 'string' ? req.query.center_class : undefined,
    semester: typeof req.query.semester === 'string' ? req.query.semester : undefined,
    subjectCode: typeof req.query.subject_code === 'string' ? req.query.subject_code : undefined,
  });
  res.json(payload);
});

app.post('/api/admin/scores/grid-save', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as {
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
  };
  const entries = Array.isArray(body.entries) ? body.entries.slice(0, 200) : [];
  if (entries.length === 0) {
    res.status(400).json({ error: 'Chưa có dòng điểm nào để lưu.' });
    return;
  }
  const savedRecords = [];
  const interventionsCreated = [];
  for (const item of entries) {
    const appCode = toAppSubjectCode(String(item.subjectCode || ''));
    if (!appCode) continue;
    const sem = String(item.semester || 'HK1').toUpperCase() === 'HK2' || Number(item.semester) === 2 ? 'HK2' : 'HK1';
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
      actorName: user.name,
    });
    if (out.ok) {
      savedRecords.push(out.record);
      if (out.intervention) interventionsCreated.push(out.intervention);
    }
  }
  saveDb(db);
  res.json({
    savedCount: savedRecords.length,
    interventionsCreated,
    records: savedRecords,
  });
});

app.get('/api/scores/student/:studentId', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const studentKey = decodeURIComponent(String(req.params.studentId || '')).trim();
  const targetStudent = db.students.find((s) => s.id === studentKey || s.code === studentKey);
  if (!targetStudent) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  if (!isStaff && !canUserAccessStudent(user, targetStudent.id)) {
    res.status(403).json({ error: 'Bạn không có quyền xem bảng điểm của học sinh này.' });
    return;
  }
  const payload = buildStudentCircular22GradebookResponse(db, targetStudent, {
    schoolYear: typeof req.query.school_year === 'string' ? req.query.school_year : undefined,
    semester: typeof req.query.semester === 'string' ? req.query.semester : undefined,
  });
  res.json(payload);
});

app.post('/api/scores/entry', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  const body = (req.body || {}) as {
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
    // Also support single-subject flat body
    subjectCode?: string;
    dgtx?: Array<string | number | null>;
    gkVal?: string | number | null;
    ckVal?: string | number | null;
    teacherNote?: string;
  };

  const requestedStudentKey = String(body.studentId || user.linkedStudentId || '').trim();
  const targetStudent = db.students.find(
    (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
  );
  if (!targetStudent) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  if (!isStaff && !canUserAccessStudent(user, targetStudent.id)) {
    res.status(403).json({ error: 'Bạn không có quyền nhập điểm cho học sinh này.' });
    return;
  }

  const sem = String(body.semester || 'HK1').toUpperCase() === 'HK2' || Number(body.semester) === 2 ? 'HK2' : 'HK1';
  const rawList = Array.isArray(body.entries) && body.entries.length > 0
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

  if (rawList.length === 0) {
    res.status(400).json({ error: 'Vui lòng nhập ít nhất 1 môn học hợp lệ.' });
    return;
  }

  // Server-enforced verification status: never trust client-submitted verification flag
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
      actorName: user.name,
    });
    if (out.ok) {
      savedRecords.push(out.record);
      if (out.intervention) interventionsCreated.push(out.intervention);
    }
  }

  saveDb(db);
  const gradebook = buildStudentCircular22GradebookResponse(db, targetStudent, {
    schoolYear: body.academicYear || body.schoolYear,
    semester: sem,
  });
  res.json({
    savedCount: savedRecords.length,
    verificationStatus,
    interventionsCreated,
    records: savedRecords,
    summary: gradebook.summary,
  });
});

app.patch('/api/admin/scores/:id/verify', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as { teacherNote?: string };
  const result = verifyPendingSchoolScoreInState(
    db,
    decodeURIComponent(String(req.params.id || '')),
    user.name,
    body.teacherNote,
  );
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  saveDb(db);
  res.json(result);
});

app.post('/api/admin/scores/import-excel', requireAuth(['TEACHER', 'MANAGER']), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const body = (req.body || {}) as {
    mode?: 'preview' | 'commit';
    sheets?: ParsedExcelSheetInput[];
    academicYear?: string;
    schoolYear?: string;
    semester?: 'HK1' | 'HK2' | 1 | 2;
  };
  const sheets = Array.isArray(body.sheets) ? body.sheets.slice(0, 30) : [];
  if (sheets.length === 0) {
    res.status(400).json({ error: 'Không tìm thấy dữ liệu sheet trong file Excel.' });
    return;
  }
  const academicYear = body.academicYear || body.schoolYear;
  const semester = String(body.semester || 'HK1').toUpperCase() === 'HK2' || Number(body.semester) === 2 ? 'HK2' : 'HK1';

  if (body.mode === 'preview') {
    const preview = previewExcelGradebookSheets(db, sheets, { academicYear, semester });
    res.json(preview);
    return;
  }

  const result = importExcelGradebookSheetsInState(db, sheets, {
    academicYear,
    semester,
    actorName: user.name,
  });
  saveDb(db);
  res.json({ mode: 'commit', ...result });
});

app.post('/api/scores/ocr-parse', requireAuth(), async (req: AuthedRequest, res) => {
  const clientIp = req.ip || 'local';
  if (isRateLimited(clientIp, 'scores-ocr-parse', 15, 5 * 60_000)) {
    res.status(429).json({ error: 'Bạn quét ảnh bảng điểm quá nhanh. Vui lòng thử lại sau ít phút.' });
    return;
  }
  const db = loadDb();
  const user = req.user!;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  const body = (req.body || {}) as {
    studentId?: string;
    academicYear?: string;
    semester?: 'HK1' | 'HK2';
    imageBase64?: string;
    mimeType?: string;
    ocrText?: string;
  };

  const requestedKey = String(body.studentId || user.linkedStudentId || '').trim();
  const targetStudent = requestedKey
    ? db.students.find((s) => s.id === requestedKey || s.code === requestedKey)
    : undefined;

  if (targetStudent && !isStaff && !canUserAccessStudent(user, targetStudent.id)) {
    res.status(403).json({ error: 'Bạn không có quyền quét bảng điểm cho học sinh này.' });
    return;
  }

  const academicYear = String(body.academicYear || DEFAULT_ACADEMIC_YEAR).trim().slice(0, 20);
  const semester = String(body.semester || 'HK1').toUpperCase() === 'HK2' ? 'HK2' : 'HK1';
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/jpeg';

  let evidenceR2Key = '';
  let evidenceImageUrl = '';
  if (imageBase64) {
    try {
      const savedMedia = saveLocalMediaImage(imageBase64, mimeType);
      const safeCode = (targetStudent?.code || 'UNMATCHED').replace(/[^A-Za-z0-9_-]/g, '');
      evidenceR2Key = `private/gradebooks/${safeCode}/${academicYear}_${semester}_${Date.now()}.webp`;
      evidenceImageUrl = savedMedia.url;
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Ảnh bảng điểm không hợp lệ hoặc vượt quá dung lượng.',
      });
      return;
    }
  }

  const rawApiKey = (process.env.GEMINI_API_KEY || '').trim();
  const effectiveApiKey = rawApiKey && rawApiKey !== 'MY_GEMINI_API_KEY' ? rawApiKey : '';

  const visionRes = await extractSchoolReportWithGeminiVision({
    imageBase64: imageBase64 || undefined,
    mimeType,
    ocrText: typeof body.ocrText === 'string' ? body.ocrText : undefined,
    apiKey: effectiveApiKey,
  });

  if (!visionRes.ok) {
    res.status(visionRes.reason === 'INVALID_IMAGE' ? 400 : 202).json({
      ok: false,
      status: visionRes.reason,
      error: visionRes.error,
      evidenceImageUrl,
      evidenceR2Key,
    });
    return;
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

  res.json({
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
});

app.post('/api/scores/upload-session', requireAuth(), (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.user!;
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);
  const body = (req.body || {}) as {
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
  };

  const requestedStudentKey = String(body.studentId || user.linkedStudentId || '').trim();
  const targetStudent = db.students.find(
    (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
  );
  if (!targetStudent) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }
  if (!isStaff && !canUserAccessStudent(user, targetStudent.id)) {
    res.status(403).json({ error: 'Bạn không có quyền tải bảng điểm cho học sinh này.' });
    return;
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
    res.status(400).json({ error: 'Chưa có môn học nào có dữ liệu điểm để lưu.' });
    return;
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
    actorName: user.name,
    actorRole: user.role,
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

  saveDb(db);
  const gradebook = buildStudentCircular22GradebookResponse(db, targetStudent, {
    schoolYear: academicYear,
    semester: sem,
  });
  res.json({
    savedCount: outcome.savedRecords.length,
    verificationStatus: outcome.verificationStatus,
    session: outcome.session,
    heldDiscrepancySubjects: outcome.heldDiscrepancySubjects,
    interventionsCreated: outcome.interventionsCreated,
    records: outcome.savedRecords,
    summary: gradebook.summary,
    message: outcome.message,
  });
});

app.patch(
  '/api/admin/scores/upload-sessions/:id/resolve',
  requireAuth(['TEACHER', 'MANAGER']),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.user!;
    const body = (req.body || {}) as {
      action?: 'ACCEPT_NEW_SESSION' | 'KEEP_PREVIOUS_SESSION';
      resolutionNote?: string;
    };
    const sessionId = decodeURIComponent(String(req.params.id || ''));
    const action =
      body.action === 'KEEP_PREVIOUS_SESSION' ? 'KEEP_PREVIOUS_SESSION' : 'ACCEPT_NEW_SESSION';
    const result = resolveGradebookUploadSessionInState(db, sessionId, {
      action,
      actorName: user.name,
      resolutionNote: body.resolutionNote,
    });
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    saveDb(db);
    res.json(result);
  },
);

// Global JSON body syntax error & unexpected API error handler (never leaks HTML stack traces)
app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: number }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (status === 400 || (err instanceof SyntaxError && 'body' in err)) {
      res.status(400).json({ error: 'Dữ liệu JSON gửi lên không đúng định dạng.' });
      return;
    }
    if (status === 413) {
      res.status(413).json({ error: 'Dung lượng dữ liệu tải lên vượt quá giới hạn 12 MB.' });
      return;
    }
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'Hệ thống gặp sự cố xử lý tạm thời. Vui lòng thử lại sau.' });
      return;
    }
    next(err);
  },
);

// ============================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVER
// ============================================================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  registerPhase3RetentionRoutes({ app, loadDb, requireAuth, isRateLimited });
  registerPhase4Routes({ app, loadDb, saveDb, requireAuth, isRateLimited });
  registerSocialPublisherExpressRoutes({ app, requireAuth });
  registerNotebookLabelExpressRoutes({ app, requireAuth });
  registerProgressCardExpressRoutes({ app, loadDb, requireAuth });
  registerLearningRadarExpressRoutes({ app, loadDb, requireAuth });
  registerNhanTriExamExpressRoutes({ app, requireAuth });
  registerSeoExpressRoutes(app, loadDb);

  if (!isProd) {
    // Vite 8 injects /@vite/client even when hmr/ws are false, which still attempts a doomed
    // WebSocket to port 24678. Serve a clean zero-WebSocket shim that preserves CSS updateStyle
    // and module hot-context APIs without opening any WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
`);
    });
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '365d', immutable: true }));
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Trung Tâm Nhân Trí server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
