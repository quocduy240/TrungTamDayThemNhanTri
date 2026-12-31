import type { DatabaseState } from '../../src/types.ts';
import { INITIAL_DB } from './seedData.ts';
import {
  ALL_SHIFT_KEYS,
  resolveCampusFromRoom,
  sanitizeCampuses,
  sanitizeTeachableGrades,
} from '../../src/lib/timetableEngine.ts';
import { buildDeterministicQrToken } from '../../src/lib/smartCodeAndQr.ts';
import { ensureSystemPrintTemplates, normalizeLookupKey } from '../../src/lib/workspaceIntegrity.ts';
import {
  DEFAULT_EDITORIAL_ARTICLES,
  DEFAULT_PROMO_BANNERS,
  ensureDefaultReusableBlocks,
} from '../../src/lib/contentStudioEngine.ts';
import { sanitizeLevelVisibility } from '../../src/lib/gradeLevelConfig.ts';
import { sanitizeSubjectCatalog } from '../../src/lib/subjectCatalog.ts';
import { ensureDomainCollections } from '../../src/lib/domainMutations.ts';
import { DEFAULT_AUTH_POLICY } from '../../src/lib/identityPolicy.ts';
import {
  isLegacyDefaultContact,
  OFFICIAL_ZALO_URL,
  upgradeLegacyContactText,
} from '../../src/lib/brandWatermark.ts';
import { mergeCenterClassCatalog } from '../../src/lib/schoolTimetableUtils.ts';
import {
  WorkerStateConflictError,
  type D1Database,
  type D1PreparedStatement,
  type D1RelationalSyncCounts,
  type WorkerEnv,
  type WorkerExecutionContext,
} from './types.ts';
import { purgeEdgeCacheTags, type EdgeCacheTag } from './edgeCache.ts';
import { publishRealtimeEvent } from './realtimeHub.ts';
import {
  buildDynamicTokensPayload,
  ensureMasterCatalogDefaults,
} from '../../src/lib/dynamicTokensEngine.ts';
import type { DynamicTokensPayload } from '../../src/types.ts';
import { overlayNormalizedD1IntoState } from './d1NormalizedWrites.ts';
import {
  coalesceStateLoad,
  getL1CachedState,
  markRelationalSyncCompleted,
  setL1CachedState,
  shouldRunThrottledRelationalSync,
} from './threeTierCache.ts';

const KV_STATE_KEY = 'nhantri:state';
const KV_BOOTSTRAP_CACHE_KEY = 'bootstrap:public:v2';
export const KV_DYNAMIC_TOKENS_KEY = 'config:dynamic_tokens:v2';

export async function rebuildDynamicTokensKV(
  env: WorkerEnv,
  state: DatabaseState,
): Promise<DynamicTokensPayload> {
  const payload = buildDynamicTokensPayload(state);
  const serialized = JSON.stringify(payload);
  const kvTargets = [env.KV_CACHE, env.NHANTRI_KV].filter(Boolean);
  await Promise.all(
    kvTargets.map((kv) => kv!.put(KV_DYNAMIC_TOKENS_KEY, serialized).catch(() => null)),
  );
  return payload;
}

export async function getDynamicTokensFromKv(
  env: WorkerEnv,
  state: DatabaseState,
): Promise<DynamicTokensPayload> {
  const kv = env.KV_CACHE || env.NHANTRI_KV;
  if (kv) {
    try {
      const raw = await kv.get(KV_DYNAMIC_TOKENS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DynamicTokensPayload;
        if (parsed && parsed.flatTokens && parsed.version === (state.stateVersion || 1)) {
          return parsed;
        }
      }
    } catch {
      // Fall through to deterministic rebuild
    }
  }
  return buildDynamicTokensPayload(state);
}

let isolateMemoryDb: DatabaseState | null = null;
let d1StateTableReady = false;
let d1RelationalTablesReady = false;

export function getIsolateStateVersion(): number | null {
  return isolateMemoryDb && typeof isolateMemoryDb.stateVersion === 'number'
    ? isolateMemoryDb.stateVersion
    : null;
}

/**
 * Ensures the primary `nhantri_state` table exists using Cloudflare D1 `prepare().run()`
 * (NEVER `db.exec()` with multi-line SQL, which throws D1_ERROR in Cloudflare Workers runtime).
 */
export async function ensureD1StateTable(db: D1Database): Promise<void> {
  if (d1StateTableReady) return;
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS nhantri_state (key TEXT PRIMARY KEY, value TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1)',
    )
    .run();
  try {
    await db.prepare('ALTER TABLE nhantri_state ADD COLUMN version INTEGER NOT NULL DEFAULT 1').run();
  } catch {
    // Column `version` already exists
  }
  d1StateTableReady = true;
}

/**
 * Ensures the 7 operational relational SQL tables exist using single-line `prepare().run()`.
 * Called lazily during background relational sync or admin diagnostics (never blocks public bootstrap).
 */
export async function ensureD1RelationalSchema(db: D1Database): Promise<void> {
  if (d1RelationalTablesReady) return;
  const ddlStatements = [
    'CREATE TABLE IF NOT EXISTS teachers (id TEXT PRIMARY KEY, name TEXT NOT NULL, short_name TEXT NOT NULL, subjects_json TEXT NOT NULL, degree TEXT NOT NULL, experience_years INTEGER DEFAULT 5, phone TEXT, room_default TEXT, status TEXT DEFAULT \'ACTIVE\')',
    'CREATE TABLE IF NOT EXISTS students (id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, student_code TEXT, full_name TEXT NOT NULL, date_of_birth TEXT, current_class_id INTEGER, grade INTEGER NOT NULL, level TEXT NOT NULL, center_class TEXT NOT NULL, school_class TEXT, school TEXT, homeroom_teacher TEXT, room TEXT, parent_name TEXT, parent_phone TEXT, parent_zalo TEXT, package_type TEXT NOT NULL, has_boarding INTEGER DEFAULT 0, has_shuttle INTEGER DEFAULT 0, annual_prepaid INTEGER DEFAULT 0, pe_conflict_day TEXT, pe_conflict_shift TEXT, evening_makeup_slot TEXT, enrolled_subjects_json TEXT NOT NULL, status TEXT DEFAULT \'ACTIVE\', created_at DATETIME DEFAULT CURRENT_TIMESTAMP)',
    'CREATE TABLE IF NOT EXISTS timetable_slots (id TEXT PRIMARY KEY, week_label TEXT NOT NULL, period TEXT NOT NULL, shift TEXT NOT NULL, time_range TEXT NOT NULL, day TEXT NOT NULL, center_class TEXT NOT NULL, subject TEXT NOT NULL, teacher_id TEXT, teacher_name TEXT NOT NULL, room TEXT NOT NULL, slot_type TEXT NOT NULL, status TEXT DEFAULT \'SCHEDULED\', note TEXT)',
    'CREATE TABLE IF NOT EXISTS score_records (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, subject TEXT NOT NULL, exam_type TEXT NOT NULL, score REAL NOT NULL, max_score REAL DEFAULT 10.0, exam_date TEXT NOT NULL, school TEXT, source TEXT NOT NULL, verified INTEGER DEFAULT 0, ai_summary TEXT, strengths_json TEXT, improvements_json TEXT, image_url TEXT)',
    'CREATE TABLE IF NOT EXISTS attendance_records (id TEXT PRIMARY KEY, attendance_date TEXT NOT NULL, student_id TEXT NOT NULL, center_class TEXT NOT NULL, shift_label TEXT NOT NULL, status TEXT NOT NULL, note TEXT, parent_notified INTEGER DEFAULT 1)',
    'CREATE TABLE IF NOT EXISTS tuition_records (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, month_label TEXT NOT NULL, base_amount INTEGER NOT NULL, boarding_amount INTEGER DEFAULT 0, shuttle_amount INTEGER DEFAULT 0, discount_amount INTEGER DEFAULT 0, total_amount INTEGER NOT NULL, paid_amount INTEGER DEFAULT 0, due_date TEXT NOT NULL, status TEXT NOT NULL, payment_method TEXT, paid_at TEXT, reminders_sent INTEGER DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS feedback_tickets (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, author_name TEXT NOT NULL, author_role TEXT NOT NULL, phone TEXT, category TEXT NOT NULL, subject TEXT NOT NULL, message TEXT NOT NULL, status TEXT DEFAULT \'OPEN\', reply TEXT)',
    'CREATE TABLE IF NOT EXISTS class_exam_assignments (id TEXT PRIMARY KEY, exam_id TEXT NOT NULL, exam_title TEXT NOT NULL, subject TEXT NOT NULL, grade INTEGER NOT NULL, target_class TEXT NOT NULL, due_date TEXT NOT NULL, assigned_by TEXT NOT NULL, assigned_at TEXT NOT NULL, source_type TEXT DEFAULT \'LIBRARY\', submissions_json TEXT NOT NULL DEFAULT \'[]\')',
    'CREATE TABLE IF NOT EXISTS school_schedules (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, student_name TEXT NOT NULL, center_class TEXT NOT NULL, kind TEXT NOT NULL, subject TEXT NOT NULL, day_of_week INTEGER NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, exam_date TEXT, conflict_note TEXT, source_photo_url TEXT, created_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS timetable_change_acks (id TEXT PRIMARY KEY, event_id TEXT NOT NULL, user_id TEXT NOT NULL, user_name TEXT NOT NULL, user_role TEXT NOT NULL, student_id TEXT, acked_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS media_assets (id TEXT PRIMARY KEY, r2_key TEXT UNIQUE NOT NULL, url TEXT NOT NULL, category TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL DEFAULT 0, uploaded_by TEXT, student_id TEXT, created_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS center_classes (id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, grade INTEGER NOT NULL, level TEXT NOT NULL, campus TEXT, default_room TEXT, homeroom_teacher TEXT, capacity INTEGER DEFAULT 18, active INTEGER DEFAULT 1, note TEXT, created_at TEXT, updated_at TEXT)',
    'CREATE INDEX IF NOT EXISTS idx_tt_lookup ON timetable_slots(day, period, shift, teacher_id, room)',
    'CREATE INDEX IF NOT EXISTS idx_scores_verify ON score_records(verified, exam_date DESC)',
    'CREATE INDEX IF NOT EXISTS idx_tt_teacher_day ON timetable_slots(teacher_id, day, period, shift)',
    'CREATE INDEX IF NOT EXISTS idx_assignments_class ON class_exam_assignments(target_class, due_date DESC)',
    'CREATE INDEX IF NOT EXISTS idx_school_sched_student ON school_schedules(student_id, kind, day_of_week)',
    'CREATE INDEX IF NOT EXISTS idx_tt_acks_event ON timetable_change_acks(event_id, user_id)',
    'CREATE INDEX IF NOT EXISTS idx_media_assets_cat ON media_assets(category, created_at DESC)',
    'CREATE TABLE IF NOT EXISTS score_subjects (code TEXT PRIMARY KEY, name TEXT NOT NULL, short_name TEXT NOT NULL, eval_type TEXT NOT NULL DEFAULT \'SCORE\', grade_levels_json TEXT NOT NULL DEFAULT \'[6,7,8,9]\', default_tx_slots INTEGER NOT NULL DEFAULT 4, display_order INTEGER NOT NULL DEFAULT 1, is_active INTEGER NOT NULL DEFAULT 1)',
    'CREATE TABLE IF NOT EXISTS student_enrollments (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, student_name TEXT NOT NULL, student_code TEXT NOT NULL DEFAULT \'\', school_year TEXT NOT NULL DEFAULT \'2026-2027\', center_class TEXT NOT NULL, grade_level INTEGER NOT NULL DEFAULT 6, school_class TEXT NOT NULL DEFAULT \'\', school_code TEXT NOT NULL DEFAULT \'LTK\', enrollment_timing TEXT NOT NULL DEFAULT \'Đầu năm\', parent_phone TEXT NOT NULL DEFAULT \'\', is_active INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')))',
    'CREATE TABLE IF NOT EXISTS student_subject_scores (id TEXT PRIMARY KEY, enrollment_id TEXT NOT NULL, student_id TEXT NOT NULL, school_year TEXT NOT NULL DEFAULT \'2026-2027\', semester INTEGER NOT NULL, subject_code TEXT NOT NULL, tx_scores_json TEXT NOT NULL DEFAULT \'[]\', gk_score REAL, ck_score REAL, tbm_score REAL, comment_rating TEXT, teacher_note TEXT NOT NULL DEFAULT \'\', source_type TEXT NOT NULL DEFAULT \'TEACHER_MANUAL\', verification_status TEXT NOT NULL DEFAULT \'VERIFIED\', evidence_r2_key TEXT NOT NULL DEFAULT \'\', updated_by TEXT NOT NULL DEFAULT \'\', updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')), UNIQUE(enrollment_id, school_year, semester, subject_code))',
    'CREATE TABLE IF NOT EXISTS student_term_summaries (id TEXT PRIMARY KEY, enrollment_id TEXT NOT NULL, school_year TEXT NOT NULL DEFAULT \'2026-2027\', term_code TEXT NOT NULL, gpa_score REAL, academic_rank TEXT NOT NULL DEFAULT \'\', counted_subjects INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')), UNIQUE(enrollment_id, school_year, term_code))',
    'CREATE TABLE IF NOT EXISTS score_import_batches (id TEXT PRIMARY KEY, import_type TEXT NOT NULL, school_year TEXT NOT NULL DEFAULT \'2026-2027\', semester INTEGER, center_class TEXT NOT NULL DEFAULT \'\', file_name TEXT NOT NULL DEFAULT \'\', r2_source_key TEXT NOT NULL DEFAULT \'\', total_rows INTEGER NOT NULL DEFAULT 0, imported_rows INTEGER NOT NULL DEFAULT 0, actor_email TEXT NOT NULL DEFAULT \'\', created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))',
    'CREATE INDEX IF NOT EXISTS idx_enroll_class_year ON student_enrollments(school_year, center_class)',
    'CREATE INDEX IF NOT EXISTS idx_enroll_student ON student_enrollments(student_id)',
    'CREATE INDEX IF NOT EXISTS idx_scores_enroll_sem ON student_subject_scores(enrollment_id, school_year, semester)',
    'CREATE INDEX IF NOT EXISTS idx_scores_status ON student_subject_scores(verification_status)',
    "CREATE TABLE IF NOT EXISTS unified_leads (id TEXT PRIMARY KEY, tracking_code TEXT UNIQUE NOT NULL, source TEXT NOT NULL DEFAULT 'LANDING_CTA', applicant_role TEXT NOT NULL DEFAULT 'PARENT', parent_name TEXT NOT NULL DEFAULT '', student_name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL, phone_digits TEXT NOT NULL, grade INTEGER NOT NULL DEFAULT 6, level TEXT NOT NULL DEFAULT 'CAP_2', school TEXT NOT NULL DEFAULT '', campus TEXT NOT NULL DEFAULT 'CS1', course_id TEXT NOT NULL DEFAULT '', selected_subjects_json TEXT NOT NULL DEFAULT '[]', has_boarding INTEGER NOT NULL DEFAULT 0, has_shuttle INTEGER NOT NULL DEFAULT 0, annual_prepaid INTEGER NOT NULL DEFAULT 0, sibling_count INTEGER NOT NULL DEFAULT 1, estimated_monthly_fee INTEGER NOT NULL DEFAULT 0, estimated_total_fee INTEGER NOT NULL DEFAULT 0, preferred_test_slot TEXT NOT NULL DEFAULT '', pe_conflict_note TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'NEW', converted_student_id TEXT NOT NULL DEFAULT '', ip_hash TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_unified_leads_status_created ON unified_leads (status, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_unified_leads_phone_digits ON unified_leads (phone_digits, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_unified_leads_tracking ON unified_leads (tracking_code)',
    "CREATE TABLE IF NOT EXISTS daily_recitation_logs (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, student_code TEXT NOT NULL DEFAULT '', center_class TEXT NOT NULL DEFAULT '', session_date TEXT NOT NULL, teacher_id TEXT NOT NULL DEFAULT '', teacher_name TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'GOOD', tags_json TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_recitation_student_date ON daily_recitation_logs (student_id, session_date DESC)',
    'CREATE INDEX IF NOT EXISTS idx_recitation_class_date ON daily_recitation_logs (center_class, session_date DESC)',
    "CREATE TABLE IF NOT EXISTS lead_attributions (lead_id TEXT PRIMARY KEY, tracking_code TEXT NOT NULL DEFAULT '', referral_code TEXT NOT NULL DEFAULT '', utm_source TEXT NOT NULL DEFAULT '', utm_campaign TEXT NOT NULL DEFAULT '', diagnostic_summary TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_lead_attr_referral ON lead_attributions (referral_code, created_at DESC)',
    "CREATE TABLE IF NOT EXISTS gradebook_upload_sessions (id TEXT PRIMARY KEY, session_number INTEGER NOT NULL DEFAULT 1, student_id TEXT NOT NULL, student_code TEXT NOT NULL DEFAULT '', student_name TEXT NOT NULL DEFAULT '', center_class TEXT NOT NULL DEFAULT '', academic_year TEXT NOT NULL DEFAULT '2026-2027', semester TEXT NOT NULL DEFAULT 'HK1', uploaded_by TEXT NOT NULL DEFAULT '', uploader_role TEXT NOT NULL DEFAULT 'STUDENT', ocr_provider TEXT NOT NULL DEFAULT 'CLIENT_TESSERACT', confidence_overall REAL NOT NULL DEFAULT 0, evidence_image_urls_json TEXT NOT NULL DEFAULT '[]', evidence_r2_keys_json TEXT NOT NULL DEFAULT '[]', detected_student_name TEXT, detected_class TEXT, detected_academic_year TEXT, identity_matched INTEGER NOT NULL DEFAULT 1, identity_warning TEXT, subjects_submitted INTEGER NOT NULL DEFAULT 0, added_count INTEGER NOT NULL DEFAULT 0, progressive_count INTEGER NOT NULL DEFAULT 0, modified_count INTEGER NOT NULL DEFAULT 0, removed_count INTEGER NOT NULL DEFAULT 0, unchanged_count INTEGER NOT NULL DEFAULT 0, discrepancy_count INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'CLEAN', subject_diffs_json TEXT NOT NULL DEFAULT '[]', resolved_by TEXT, resolved_at TEXT, resolution_note TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_gbu_sessions_student_term ON gradebook_upload_sessions (student_id, academic_year, semester, session_number DESC)',
    'CREATE INDEX IF NOT EXISTS idx_gbu_sessions_status ON gradebook_upload_sessions (status, created_at DESC)',
  ];

  for (const sql of ddlStatements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Table or index already exists with compatible schema
    }
  }
  d1RelationalTablesReady = true;
}

export function normalizeWorkerState(parsed: DatabaseState): DatabaseState {
  // Always lock production mode ON and disable mock/demo quick-preview in Cloudflare production
  parsed.productionMode = true;
  parsed.productionActivatedAt = parsed.productionActivatedAt || new Date().toISOString();
  parsed.authPolicy = {
    ...DEFAULT_AUTH_POLICY,
    ...(parsed.authPolicy || {}),
    allowDemoPreview: false,
  };

  if (!Array.isArray(parsed.rooms)) {
    parsed.rooms = structuredClone(INITIAL_DB.rooms);
  }
  if (!Array.isArray(parsed.courses)) {
    parsed.courses = structuredClone(INITIAL_DB.courses);
  }
  if (!Array.isArray(parsed.teacherLeaves)) {
    parsed.teacherLeaves = [];
  }
  if (!Array.isArray(parsed.families)) {
    parsed.families = [];
  }
  if (!Array.isArray(parsed.scores)) {
    parsed.scores = [];
  }
  if (!Array.isArray(parsed.attendance)) {
    parsed.attendance = [];
  }
  if (!Array.isArray(parsed.tuition)) {
    parsed.tuition = [];
  }
  if (!Array.isArray(parsed.tickets)) {
    parsed.tickets = [];
  }
  if (!Array.isArray(parsed.schoolScores)) {
    parsed.schoolScores = [];
  }
  if (!Array.isArray(parsed.centerPracticeScores)) {
    parsed.centerPracticeScores = [];
  }
  if (!Array.isArray(parsed.schoolScoreAuditLogs)) {
    parsed.schoolScoreAuditLogs = [];
  }
  if (!Array.isArray(parsed.gradebookUploadSessions)) {
    parsed.gradebookUploadSessions = [];
  }
  if (!Array.isArray(parsed.interventionAlerts)) {
    parsed.interventionAlerts = [];
  }
  if (!Array.isArray(parsed.pendingGradebookUploads)) {
    parsed.pendingGradebookUploads = [];
  }

  parsed.teachers = (parsed.teachers || []).map((t) => {
    const subjects = Array.isArray(t.subjects) ? t.subjects : [];
    const teacherGroup =
      t.teacherGroup ||
      (subjects.some((s) => String(s).toLowerCase().includes('trả bài')) ? 'TUTOR_REVIEW' : 'SUBJECT');
    const multiSubjectSupport =
      typeof t.multiSubjectSupport === 'boolean'
        ? t.multiSubjectSupport
        : teacherGroup === 'TUTOR_REVIEW' ||
          subjects.some((s) => String(s).toLowerCase().includes('nhiều môn'));
    return {
      ...t,
      subjects,
      teacherGroup,
      teachableGrades: sanitizeTeachableGrades(t.teachableGrades),
      campuses: sanitizeCampuses(t.campuses),
      multiSubjectSupport,
      availability:
        Array.isArray(t.availability) && t.availability.length > 0 ? t.availability : [...ALL_SHIFT_KEYS],
      scheduleAlertEnabled: typeof t.scheduleAlertEnabled === 'boolean' ? t.scheduleAlertEnabled : true,
      scheduleAlertSound: typeof t.scheduleAlertSound === 'boolean' ? t.scheduleAlertSound : true,
    };
  });

  const roomById = new Map(parsed.rooms.map((r) => [r.id, r]));
  const roomByName = new Map(parsed.rooms.map((r) => [normalizeLookupKey(r.name), r]));
  parsed.timetable = (parsed.timetable || []).map((sl) => {
    const matchedRoom = (sl.roomId && roomById.get(sl.roomId)) || roomByName.get(normalizeLookupKey(sl.room));
    return {
      ...sl,
      campus: sl.campus || resolveCampusFromRoom(matchedRoom, sl.room),
      groupLabel: sl.groupLabel ? sl.groupLabel.trim() : undefined,
    };
  });

  if (!Array.isArray(parsed.socialChannels)) {
    parsed.socialChannels = structuredClone(INITIAL_DB.socialChannels);
  }
  if (!Array.isArray(parsed.socialPosts)) {
    parsed.socialPosts = [];
  }
  if (!parsed.notificationConfig) {
    parsed.notificationConfig = structuredClone(INITIAL_DB.notificationConfig);
  }
  if (!Array.isArray(parsed.notificationPrefs)) {
    parsed.notificationPrefs = [];
  }
  if (!Array.isArray(parsed.classCheckins)) {
    parsed.classCheckins = [];
  }
  if (!Array.isArray(parsed.reminderDispatchLogs)) {
    parsed.reminderDispatchLogs = [];
  }

  parsed.printTemplates = ensureSystemPrintTemplates(parsed.printTemplates);
  if (!Array.isArray(parsed.archivedStudents)) parsed.archivedStudents = [];
  if (!Array.isArray(parsed.archivedTeachers)) parsed.archivedTeachers = [];

  // Only seed default articles/banners when field is truly missing (never overwrite if admin intentionally cleared them!)
  if (typeof parsed.editorialArticles === 'undefined' || !Array.isArray(parsed.editorialArticles)) {
    parsed.editorialArticles = structuredClone(DEFAULT_EDITORIAL_ARTICLES);
  }
  parsed.reusableBlocks = ensureDefaultReusableBlocks(parsed.reusableBlocks);
  if (typeof parsed.promoBanners === 'undefined' || !Array.isArray(parsed.promoBanners)) {
    parsed.promoBanners = structuredClone(DEFAULT_PROMO_BANNERS);
  }

  parsed.levelVisibility = sanitizeLevelVisibility(parsed.levelVisibility);
  ensureDomainCollections(parsed);

  parsed.subjectCatalog = sanitizeSubjectCatalog(parsed.subjectCatalog, [
    ...(parsed.teachers || []).flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects || [] : [])),
    ...(parsed.timetable || []).filter((s) => s.slotType === 'MAIN').map((s) => s.subject),
  ]);

  if (Array.isArray(parsed.courses)) {
    parsed.courses = parsed.courses.map((c) => {
      if (c.level === 'CAP_1' && typeof c.grades === 'string' && !c.grades.includes('Lớp 1')) {
        const seedCap1 = INITIAL_DB.courses.find((sc) => sc.level === 'CAP_1');
        return {
          ...c,
          title: c.title.includes('Khối 3, 4, 5')
            ? c.title.replace('Khối 3, 4, 5', 'Khối 1, 2, 3, 4, 5')
            : c.title,
          titleEn: c.titleEn.includes('3, 4, 5')
            ? c.titleEn.replace('3, 4, 5', '1–5')
            : c.titleEn,
          grades: seedCap1?.grades || 'Lớp 1 · Lớp 2 · Lớp 3 · Lớp 4 · Lớp 5',
        };
      }
      return c;
    });
  }

  if (!Array.isArray(parsed.exams)) {
    parsed.exams = [];
  }

  parsed.students = (parsed.students || []).map((st) => {
    let homeroomTeacherId = st.homeroomTeacherId;
    if (!homeroomTeacherId && st.homeroomTeacher) {
      const key = normalizeLookupKey(st.homeroomTeacher);
      const matchedT = (parsed.teachers || []).find(
        (t) => normalizeLookupKey(t.shortName) === key || normalizeLookupKey(t.name) === key,
      );
      if (matchedT) homeroomTeacherId = matchedT.id;
    }
    let roomId = st.roomId;
    if (!roomId && st.room) {
      const key = normalizeLookupKey(st.room);
      const matchedR = (parsed.rooms || []).find(
        (r) => normalizeLookupKey(r.name) === key || normalizeLookupKey(r.code) === key,
      );
      if (matchedR) roomId = matchedR.id;
    }
    return {
      ...st,
      qrToken: st.qrToken || buildDeterministicQrToken(st.id, st.code),
      homeroomTeacherId,
      roomId,
    };
  });

  parsed.centerClasses = mergeCenterClassCatalog(
    parsed.centerClasses,
    parsed.students,
    parsed.timetable,
  );

  // Migrate legacy contact numbers (0947 376 444 / 0987 405 186 / 0918 656 265) to Cô Mẫn 0383 884 575
  // without overriding any custom number configured later by Admin in Backend CMS.
  if (parsed.siteConfigOverrides) {
    if (isLegacyDefaultContact(parsed.siteConfigOverrides.hotlineZalo)) {
      parsed.siteConfigOverrides.hotlineZalo = upgradeLegacyContactText(parsed.siteConfigOverrides.hotlineZalo);
    }
    if (isLegacyDefaultContact(parsed.siteConfigOverrides.zaloUrl)) {
      parsed.siteConfigOverrides.zaloUrl = OFFICIAL_ZALO_URL;
    }
    if (isLegacyDefaultContact(parsed.siteConfigOverrides.momoPhone)) {
      parsed.siteConfigOverrides.momoPhone = upgradeLegacyContactText(parsed.siteConfigOverrides.momoPhone);
    }
    if (isLegacyDefaultContact(parsed.siteConfigOverrides.announcementBanner)) {
      parsed.siteConfigOverrides.announcementBanner = upgradeLegacyContactText(
        parsed.siteConfigOverrides.announcementBanner,
      );
    }
  }
  if (Array.isArray(parsed.socialChannels)) {
    parsed.socialChannels = parsed.socialChannels.map((ch) => ({
      ...ch,
      handle: isLegacyDefaultContact(ch.handle) ? upgradeLegacyContactText(ch.handle) : ch.handle,
      url: isLegacyDefaultContact(ch.url) ? OFFICIAL_ZALO_URL : ch.url,
    }));
  }
  if (Array.isArray(parsed.socialPosts)) {
    parsed.socialPosts = parsed.socialPosts.map((p) => ({
      ...p,
      sourceUrl: isLegacyDefaultContact(p.sourceUrl) ? OFFICIAL_ZALO_URL : p.sourceUrl,
      excerpt: isLegacyDefaultContact(p.excerpt) ? upgradeLegacyContactText(p.excerpt) : p.excerpt,
    }));
  }
  if (Array.isArray(parsed.courses)) {
    parsed.courses = parsed.courses.map((c) => ({
      ...c,
      highlights: (c.highlights || []).map((h) =>
        isLegacyDefaultContact(h) ? upgradeLegacyContactText(h) : h,
      ),
    }));
  }
  if (Array.isArray(parsed.promoBanners)) {
    parsed.promoBanners = parsed.promoBanners.map((b) => ({
      ...b,
      headline: isLegacyDefaultContact(b.headline) ? upgradeLegacyContactText(b.headline) : b.headline,
      subheadline: isLegacyDefaultContact(b.subheadline)
        ? upgradeLegacyContactText(b.subheadline)
        : b.subheadline,
    }));
  }
  if (Array.isArray(parsed.reusableBlocks)) {
    parsed.reusableBlocks = parsed.reusableBlocks.map((b) => ({
      ...b,
      description: isLegacyDefaultContact(b.description)
        ? upgradeLegacyContactText(b.description)
        : b.description,
      htmlContent: isLegacyDefaultContact(b.htmlContent)
        ? upgradeLegacyContactText(b.htmlContent)
        : b.htmlContent,
    }));
  }
  if (Array.isArray(parsed.editorialArticles)) {
    parsed.editorialArticles = parsed.editorialArticles.map((a) => ({
      ...a,
      contentHtml: isLegacyDefaultContact(a.contentHtml)
        ? upgradeLegacyContactText(a.contentHtml)
        : a.contentHtml,
    }));
  }
  if (Array.isArray(parsed.socialPosts)) {
    const legacyThumbMap: Record<string, string> = {
      '/assets/aistudio/IMG_9561_6a02658d.webp': '/assets/aistudio/IMG_9561_5011e394.webp',
      '/assets/aistudio/IMG_9560_263b060d.webp': '/assets/aistudio/IMG_9538_cadb03a1.webp',
      '/assets/aistudio/IMG_9562_7b00729f.webp': '/assets/aistudio/IMG_9551_61755866.webp',
      '/assets/aistudio/IMG_9563_947260de.webp': '/assets/aistudio/IMG_9542_4ffccfa4.webp',
      '/assets/aistudio/IMG_9565_0c342f59.webp': '/assets/aistudio/IMG_9568_3d65bd83.webp',
    };
    parsed.socialPosts = parsed.socialPosts.map((p) => {
      const mapped = legacyThumbMap[String(p.thumbnailUrl || '').trim()];
      return mapped ? { ...p, thumbnailUrl: mapped } : p;
    });
  }

  ensureMasterCatalogDefaults(parsed);
  return parsed;
}

/**
 * Projects operational entities into Cloudflare D1 relational SQL tables
 * using FK-safe upsert order (no PRAGMA or destructive DELETE that could violate existing FKs).
 */
export async function syncRelationalD1Tables(
  db: D1Database,
  state: DatabaseState,
): Promise<D1RelationalSyncCounts> {
  await ensureD1RelationalSchema(db);

  const runBatchedSafe = async (stmts: D1PreparedStatement[], chunkSize = 35): Promise<number> => {
    let synced = 0;
    for (let i = 0; i < stmts.length; i += chunkSize) {
      const chunk = stmts.slice(i, i + chunkSize);
      try {
        await db.batch(chunk);
        synced += chunk.length;
      } catch {
        for (const stmt of chunk) {
          try {
            await stmt.run();
            synced += 1;
          } catch {
            // Skip individual row constraint mismatch without aborting entire sync
          }
        }
      }
    }
    return synced;
  };

  // 1. Teachers (parent table)
  const teacherStmts = (state.teachers || []).map((t) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO teachers (id, name, short_name, subjects_json, degree, experience_years, phone, room_default, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        t.id,
        t.name,
        t.shortName || t.name,
        JSON.stringify(t.subjects || []),
        t.degree || '',
        Number(t.experienceYears || 5),
        t.phone || '',
        t.roomDefault || '',
        t.status || 'ACTIVE',
      ),
  );
  const teachersSynced = await runBatchedSafe(teacherStmts);

  // 2. Students (parent table)
  const studentStmts = (state.students || []).map((st) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO students (id, code, student_code, full_name, grade, level, center_class, school_class, school, homeroom_teacher, room, parent_name, parent_phone, parent_zalo, package_type, has_boarding, has_shuttle, annual_prepaid, pe_conflict_day, pe_conflict_shift, evening_makeup_slot, enrolled_subjects_json, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        st.id,
        st.code,
        st.code,
        st.fullName,
        Number(st.grade || 6),
        ['CAP_1', 'CAP_2', 'CAP_3'].includes(st.level) ? st.level : 'CAP_2',
        st.centerClass || '',
        st.schoolClass || '',
        st.school || '',
        st.homeroomTeacher || '',
        st.room || '',
        st.parentName || '',
        st.parentPhone || '',
        st.parentZalo || '',
        ['TUTORING', 'ALL_IN_ONE', 'PER_SUBJECT'].includes(st.packageType)
          ? st.packageType
          : 'ALL_IN_ONE',
        st.hasBoarding ? 1 : 0,
        st.hasShuttle ? 1 : 0,
        st.annualPrepaid ? 1 : 0,
        st.peConflictDay || null,
        st.peConflictShift || null,
        st.eveningMakeupSlot || null,
        JSON.stringify(st.enrolledSubjects || []),
        st.status || 'ACTIVE',
      ),
  );
  const studentsSynced = await runBatchedSafe(studentStmts);

  // 3. Timetable slots
  const ttStmts = (state.timetable || []).map((sl) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO timetable_slots (id, week_label, period, shift, time_range, day, center_class, subject, teacher_id, teacher_name, room, slot_type, status, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        sl.id,
        sl.weekLabel || 'Tuần hiện tại',
        ['SANG', 'CHIEU', 'TOI'].includes(sl.period) ? sl.period : 'CHIEU',
        ['CA_1', 'CA_2'].includes(sl.shift) ? sl.shift : 'CA_1',
        sl.timeRange || '',
        ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'].includes(sl.day) ? sl.day : 'T2',
        sl.centerClass || '',
        sl.subject || '',
        sl.teacherId || null,
        sl.teacherName || '',
        sl.room || '',
        ['MAIN', 'TRA_BAI', 'PHU_DAO', 'BU_THE_DUC'].includes(sl.slotType) ? sl.slotType : 'MAIN',
        sl.status || 'SCHEDULED',
        sl.note || null,
      ),
  );
  const timetableSynced = await runBatchedSafe(ttStmts);

  // 4. Score records
  const scoreStmts = (state.scores || []).map((sc) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO score_records (id, student_id, subject, exam_type, score, max_score, exam_date, school, source, verified, ai_summary, strengths_json, improvements_json, image_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        sc.id,
        sc.studentId,
        sc.subject,
        sc.examType || 'KIEM_TRA_15P',
        Number(sc.score || 0),
        Number(sc.maxScore || 10),
        sc.date || '',
        sc.school || '',
        sc.source || 'TEACHER',
        sc.verified ? 1 : 0,
        sc.aiSummary || null,
        JSON.stringify(sc.strengths || []),
        JSON.stringify(sc.improvements || []),
        sc.imageUrl || null,
      ),
  );
  const scoresSynced = await runBatchedSafe(scoreStmts);

  // 5. Attendance records
  const attStmts = (state.attendance || []).map((a) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO attendance_records (id, attendance_date, student_id, center_class, shift_label, status, note, parent_notified) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        a.id,
        a.date,
        a.studentId,
        a.centerClass || '',
        a.shiftLabel || '',
        a.status || 'PRESENT',
        a.note || null,
        a.parentNotified ? 1 : 0,
      ),
  );
  const attSynced = await runBatchedSafe(attStmts);

  // 6. Tuition records
  const tuitionStmts = (state.tuition || []).map((tu) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO tuition_records (id, student_id, month_label, base_amount, boarding_amount, shuttle_amount, discount_amount, total_amount, paid_amount, due_date, status, payment_method, paid_at, reminders_sent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        tu.id,
        tu.studentId,
        tu.monthLabel,
        Math.round(Number(tu.baseAmount || 0)),
        Math.round(Number(tu.boardingAmount || 0)),
        Math.round(Number(tu.shuttleAmount || 0)),
        Math.round(Number(tu.discountAmount || 0)),
        Math.round(Number(tu.totalAmount || 0)),
        Math.round(Number(tu.paidAmount || 0)),
        tu.dueDate || '',
        ['PAID', 'DUE_SOON', 'OVERDUE'].includes(tu.status) ? tu.status : 'DUE_SOON',
        tu.paymentMethod || null,
        tu.paidAt || null,
        Number(tu.remindersSent || 0),
      ),
  );
  const tuitionSynced = await runBatchedSafe(tuitionStmts);

  // 7. Feedback tickets
  const fbStmts = (state.tickets || []).map((fb) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO feedback_tickets (id, created_at, author_name, author_role, phone, category, subject, message, status, reply) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        fb.id,
        fb.createdAt || '',
        fb.authorName || '',
        fb.authorRole || 'PARENT',
        fb.phone || null,
        fb.category || 'GENERAL',
        fb.subject || '',
        fb.message || '',
        fb.status || 'OPEN',
        fb.reply || null,
      ),
  );
  const fbSynced = await runBatchedSafe(fbStmts);

  // 8. Class exam assignments
  const asgStmts = (state.classExamAssignments || []).map((a) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO class_exam_assignments (id, exam_id, exam_title, subject, grade, target_class, due_date, assigned_by, assigned_at, source_type, submissions_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        a.id,
        a.examId,
        a.examTitle,
        a.subject,
        Number(a.grade || 9),
        a.targetClass,
        a.dueDate,
        a.assignedBy,
        a.assignedAt,
        a.sourceType || 'LIBRARY',
        JSON.stringify(a.submissions || []),
      ),
  );
  const assignmentsSynced = await runBatchedSafe(asgStmts);

  // 9. School schedules & exam alerts
  const studentClassMap = new Map((state.students || []).map((st) => [st.id, st.centerClass || '']));
  const schStmts = (state.schoolSchedules || []).map((s) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO school_schedules (id, student_id, student_name, center_class, kind, subject, day_of_week, start_time, end_time, exam_date, conflict_note, source_photo_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        s.id,
        s.studentId,
        s.studentName,
        studentClassMap.get(s.studentId) || '',
        s.kind === 'EXAM' ? 'EXAM' : 'CLASS',
        s.subject,
        Number(s.dayOfWeek || 2),
        s.startTime || '07:00',
        s.endTime || '11:30',
        s.examDate || null,
        s.conflictNote || null,
        s.sourcePhotoUrl || null,
        s.createdAt || new Date().toISOString(),
      ),
  );
  const schedulesSynced = await runBatchedSafe(schStmts);

  // 10. Timetable change acknowledgements
  const ackStmts = (state.timetableChangeAcks || []).map((ak) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO timetable_change_acks (id, event_id, user_id, user_name, user_role, student_id, acked_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        ak.id,
        ak.eventId,
        ak.userId,
        ak.userName,
        ak.userRole,
        ak.studentId || null,
        ak.ackedAt,
      ),
  );
  const acksSynced = await runBatchedSafe(ackStmts);

  // 11. Center classes catalog
  const classCatalog = mergeCenterClassCatalog(state.centerClasses, state.students, state.timetable);
  const classStmts = classCatalog.map((cc) =>
    db
      .prepare(
        'INSERT OR REPLACE INTO center_classes (id, name, grade, level, campus, default_room, homeroom_teacher, capacity, active, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        cc.id,
        cc.name,
        Number(cc.grade || 6),
        ['CAP_1', 'CAP_2', 'CAP_3'].includes(cc.level) ? cc.level : 'CAP_2',
        cc.campus || '',
        cc.defaultRoom || '',
        cc.homeroomTeacherName || cc.homeroomTeacherId || '',
        Number(cc.capacity || 18),
        cc.active === false ? 0 : 1,
        cc.note || null,
        cc.createdAt || new Date().toISOString(),
        cc.updatedAt || new Date().toISOString(),
      ),
  );
  await runBatchedSafe(classStmts);

  return {
    teachers: teachersSynced,
    students: studentsSynced,
    timetableSlots: timetableSynced,
    scoreRecords: scoresSynced,
    attendanceRecords: attSynced,
    tuitionRecords: tuitionSynced,
    feedbackTickets: fbSynced,
    classExamAssignments: assignmentsSynced,
    schoolSchedules: schedulesSynced,
    timetableChangeAcks: acksSynced,
    syncedAt: new Date().toISOString(),
  };
}

export async function getD1RelationalCounts(db: D1Database): Promise<D1RelationalSyncCounts | null> {
  try {
    await ensureD1RelationalSchema(db);
    const countOf = async (table: string): Promise<number> => {
      try {
        const r = await db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).first<{ cnt: number }>();
        return Number(r?.cnt || 0);
      } catch {
        return 0;
      }
    };
    const [
      teachers,
      students,
      timetableSlots,
      scoreRecords,
      attendanceRecords,
      tuitionRecords,
      feedbackTickets,
      classExamAssignments,
      schoolSchedules,
      timetableChangeAcks,
      mediaAssets,
    ] = await Promise.all([
      countOf('teachers'),
      countOf('students'),
      countOf('timetable_slots'),
      countOf('score_records'),
      countOf('attendance_records'),
      countOf('tuition_records'),
      countOf('feedback_tickets'),
      countOf('class_exam_assignments'),
      countOf('school_schedules'),
      countOf('timetable_change_acks'),
      countOf('media_assets'),
    ]);
    return {
      teachers,
      students,
      timetableSlots,
      scoreRecords,
      attendanceRecords,
      tuitionRecords,
      feedbackTickets,
      classExamAssignments,
      schoolSchedules,
      timetableChangeAcks,
      mediaAssets,
      syncedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getKvBootstrapCache(
  env: WorkerEnv,
): Promise<{ version: number; payload: string } | null> {
  const kv = env.KV_CACHE || env.NHANTRI_KV;
  if (!kv) return null;
  try {
    const raw = await kv.get(KV_BOOTSTRAP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { version?: number; payload?: string };
    if (typeof parsed.version === 'number' && typeof parsed.payload === 'string') {
      return { version: parsed.version, payload: parsed.payload };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setKvBootstrapCache(
  env: WorkerEnv,
  version: number,
  payload: string,
): Promise<void> {
  const kv = env.KV_CACHE || env.NHANTRI_KV;
  if (!kv) return;
  try {
    await kv.put(
      KV_BOOTSTRAP_CACHE_KEY,
      JSON.stringify({ version, payload }),
      { expirationTtl: 600 },
    );
  } catch {
    // Non-blocking KV cache write
  }
}

export async function invalidateKvBootstrapCache(env: WorkerEnv): Promise<void> {
  const targets = [env.KV_CACHE, env.NHANTRI_KV].filter(Boolean);
  if (targets.length === 0) return;
  await Promise.all(
    targets.map(async (kv) => {
      try {
        if (typeof kv!.delete === 'function') {
          await kv!.delete(KV_BOOTSTRAP_CACHE_KEY);
        } else {
          await kv!.put(KV_BOOTSTRAP_CACHE_KEY, '', { expirationTtl: 60 });
        }
      } catch {
        // Non-blocking
      }
    }),
  );
}

/**
 * Read-only L1-cached state loader for public SSR, SEO/GEO, and catalog GET routes.
 * Reuses isolate memory for `maxAgeMs` (default 15s) and coalesces concurrent D1 loads.
 */
export async function loadStateReadOnly(
  env: WorkerEnv,
  ctx?: WorkerExecutionContext,
  maxAgeMs = 15_000,
): Promise<DatabaseState> {
  const cached = getL1CachedState(maxAgeMs);
  if (cached) return cached;
  return loadState(env, ctx);
}

/**
 * Loads authoritative database state with zero-downtime resilience and single-flight coalescing:
 * 1) Cloudflare D1 (`nhantri_state`) — primary truth
 * 2) If D1 is empty, migrates automatically from `NHANTRI_KV` if present (prevents data loss!)
 * 3) If both D1 and KV are empty, performs ONE-TIME migration of `INITIAL_DB` into D1 + KV
 * 4) If D1 encounters a transient read error, gracefully falls back to KV / memory so the site never 500s.
 */
export async function loadState(
  env: WorkerEnv,
  ctx?: WorkerExecutionContext,
): Promise<DatabaseState> {
  return coalesceStateLoad(() => loadStateUncoalesced(env, ctx));
}

async function loadStateUncoalesced(
  env: WorkerEnv,
  ctx?: WorkerExecutionContext,
): Promise<DatabaseState> {
  if (env.DB) {
    try {
      await ensureD1StateTable(env.DB);
      let row: { value: string; version?: number } | null = null;
      try {
        row = await env.DB.prepare('SELECT value, version FROM nhantri_state WHERE key = ?')
          .bind('main')
          .first<{ value: string; version?: number }>();
      } catch {
        row = await env.DB.prepare('SELECT value FROM nhantri_state WHERE key = ?')
          .bind('main')
          .first<{ value: string }>();
      }

      if (row?.value) {
        const rawParsed = JSON.parse(row.value) as DatabaseState;
        const needsProductionLock =
          rawParsed.productionMode !== true || rawParsed.authPolicy?.allowDemoPreview === true;
        const parsed = normalizeWorkerState(rawParsed);
        parsed.stateVersion =
          typeof row.version === 'number' && row.version >= 1
            ? row.version
            : typeof parsed.stateVersion === 'number' && parsed.stateVersion >= 1
              ? parsed.stateVersion
              : 1;
        await overlayNormalizedD1IntoState(env.DB, parsed);
        isolateMemoryDb = parsed;
        setL1CachedState(parsed);
        if (needsProductionLock) {
          const lockTask = saveState(env, parsed, undefined, ctx).catch(() => null);
          if (ctx?.waitUntil) ctx.waitUntil(lockTask);
          else await lockTask;
        }
        return parsed;
      }

      // D1 is empty -> Check if NHANTRI_KV already has live data to migrate without losing anything!
      if (env.NHANTRI_KV) {
        try {
          const kvRaw = await env.NHANTRI_KV.get(KV_STATE_KEY);
          if (kvRaw) {
            const kvParsed = normalizeWorkerState(JSON.parse(kvRaw) as DatabaseState);
            kvParsed.stateVersion = Math.max(1, Number(kvParsed.stateVersion || 1));
            await saveState(env, kvParsed, undefined, ctx).catch(() => null);
            return kvParsed;
          }
        } catch {
          // Proceed to initial one-time seed migration
        }
      }

      // One-time migration of existing center data into Cloudflare D1
      const fresh = normalizeWorkerState(structuredClone(INITIAL_DB));
      fresh.stateVersion = 1;
      await saveState(env, fresh, undefined, ctx).catch(() => null);
      return fresh;
    } catch {
      // Resilient fallback to KV / memory if D1 is temporarily unreachable during read
    }
  }

  if (env.NHANTRI_KV) {
    try {
      const raw = await env.NHANTRI_KV.get(KV_STATE_KEY);
      if (raw) {
        const parsed = normalizeWorkerState(JSON.parse(raw) as DatabaseState);
        if (typeof parsed.stateVersion !== 'number' || parsed.stateVersion < 1) parsed.stateVersion = 1;
        isolateMemoryDb = parsed;
        return parsed;
      }
      const fresh = normalizeWorkerState(structuredClone(INITIAL_DB));
      fresh.stateVersion = 1;
      await saveState(env, fresh, undefined, ctx).catch(() => null);
      return fresh;
    } catch {
      // Fallback to memory
    }
  }

  if (!isolateMemoryDb) {
    isolateMemoryDb = normalizeWorkerState(structuredClone(INITIAL_DB));
    isolateMemoryDb.stateVersion = 1;
  }
  return isolateMemoryDb;
}

/**
 * Atomically persists database state to Cloudflare D1, mirrors to Cloudflare KV,
 * invalidates public bootstrap edge cache, and schedules non-blocking D1 relational SQL sync.
 */
export async function saveState(
  env: WorkerEnv,
  state: DatabaseState,
  expectedVersion?: number,
  ctx?: WorkerExecutionContext,
  invalidateTags?: EdgeCacheTag[],
): Promise<number> {
  const currentVersion =
    typeof state.stateVersion === 'number' && state.stateVersion >= 1 ? state.stateVersion : 1;

  if (typeof expectedVersion === 'number' && Number.isFinite(expectedVersion) && expectedVersion > 0) {
    if (expectedVersion !== currentVersion) {
      throw new WorkerStateConflictError(currentVersion);
    }
  }

  // Enforce production lock invariant before every write
  state.productionMode = true;
  if (state.authPolicy) {
    state.authPolicy.allowDemoPreview = false;
  }

  const nextVersion = currentVersion + 1;
  state.stateVersion = nextVersion;
  const serialized = JSON.stringify(state);

  if (env.DB) {
    await ensureD1StateTable(env.DB);
    if (typeof expectedVersion === 'number' && Number.isFinite(expectedVersion) && expectedVersion > 0) {
      const upd = await env.DB.prepare(
        'UPDATE nhantri_state SET value = ?, version = ? WHERE key = ? AND version = ?',
      )
        .bind(serialized, nextVersion, 'main', expectedVersion)
        .run();
      if (upd?.meta && upd.meta.changes === 0) {
        const latest = await env.DB.prepare('SELECT version FROM nhantri_state WHERE key = ?')
          .bind('main')
          .first<{ version?: number }>();
        if (latest) {
          state.stateVersion = latest.version || currentVersion;
          throw new WorkerStateConflictError(latest.version || currentVersion);
        }
        // Row didn't exist yet -> insert it cleanly
        await env.DB.prepare(
          'INSERT INTO nhantri_state (key, value, version) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, version = excluded.version',
        )
          .bind('main', serialized, nextVersion)
          .run();
      }
    } else {
      await env.DB.prepare(
        'INSERT INTO nhantri_state (key, value, version) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, version = excluded.version',
      )
        .bind('main', serialized, nextVersion)
        .run();
    }

    // Throttled async relational D1 mirror: only syncs 11 SQL tables when relational
    // collections actually changed AND outside the 3-minute cooldown window (cuts D1 writes >90%).
    const syncDecision = shouldRunThrottledRelationalSync(state, 180_000);
    if (syncDecision.shouldRun) {
      const dbRef = env.DB;
      const stateSnapshot = state;
      const relationalSyncTask = syncRelationalD1Tables(dbRef, stateSnapshot)
        .then(() => {
          markRelationalSyncCompleted(syncDecision.signature);
        })
        .catch(() => null);
      if (ctx?.waitUntil) {
        ctx.waitUntil(relationalSyncTask);
      }
    }
  }

  isolateMemoryDb = state;
  setL1CachedState(state);

  const tagsToPurge: EdgeCacheTag[] =
    Array.isArray(invalidateTags) && invalidateTags.length > 0
      ? invalidateTags
      : ['public', 'bootstrap', 'timetable', 'courses', 'news', 'community', 'search', 'seo'];
  const shouldInvalidateBootstrapKv =
    tagsToPurge.includes('bootstrap') || tagsToPurge.includes('public') || tagsToPurge.includes('courses');

  if (env.NHANTRI_KV || env.KV_CACHE) {
    const kvTasks = Promise.all([
      env.NHANTRI_KV ? env.NHANTRI_KV.put(KV_STATE_KEY, serialized) : Promise.resolve(),
      rebuildDynamicTokensKV(env, state),
      shouldInvalidateBootstrapKv ? invalidateKvBootstrapCache(env) : Promise.resolve(),
      purgeEdgeCacheTags(env, tagsToPurge, ctx),
    ]).catch(() => null);
    if (ctx?.waitUntil) {
      ctx.waitUntil(kvTasks);
    } else {
      await kvTasks;
    }
  } else {
    void purgeEdgeCacheTags(env, tagsToPurge, ctx);
  }

  publishRealtimeEvent(
    env,
    {
      channel: 'system',
      type: 'STATE_SYNCED',
      title: 'Dữ liệu trung tâm vừa được đồng bộ',
      stateVersion: nextVersion,
    },
    ctx,
  );

  return nextVersion;
}
