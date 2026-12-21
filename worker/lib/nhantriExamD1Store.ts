import {
  buildStarterCuratedExams,
  rewriteLegacyTksOrigin,
  sanitizeAssignedClasses,
  sanitizeUsageMode,
  sanitizeVisibility,
  type NhanTriCuratedExam,
  type NhanTriExamAttemptRecord,
  type NhanTriExamSections,
} from './nhantriExamCore.ts';
import { ensureLearningRadarSchema } from './learningRadarStore.ts';
import {
  sanitizePositiveInt,
  sanitizeWeakTopics,
  type GradebookSyncArtifacts,
} from './nhantriExamOperationsCore.ts';
import type { WorkerEnv } from './types.ts';

const EMPTY_SECTIONS: NhanTriExamSections = {
  part1_mcq: [],
  part2_true_false: [],
  part3_short_answer: [],
  other: [],
};

const PHASE13_ALTER_STATEMENTS: string[] = [
  'ALTER TABLE nhantri_exams ADD COLUMN open_at TEXT',
  'ALTER TABLE nhantri_exams ADD COLUMN close_at TEXT',
  'ALTER TABLE nhantri_exams ADD COLUMN max_attempts INTEGER DEFAULT 1',
  'ALTER TABLE nhantri_exams ADD COLUMN tab_switch_limit INTEGER DEFAULT 3',
  'ALTER TABLE nhantri_exams ADD COLUMN synced_to_gradebook_at TEXT',
  'ALTER TABLE nhantri_exam_attempts ADD COLUMN tab_switch_count INTEGER DEFAULT 0',
  "ALTER TABLE nhantri_exam_attempts ADD COLUMN weak_topics_json TEXT DEFAULT '[]'",
  'ALTER TABLE nhantri_exam_attempts ADD COLUMN gradebook_synced INTEGER DEFAULT 0',
  'ALTER TABLE nhantri_exam_attempts ADD COLUMN gradebook_synced_at TEXT',
];

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw === 'string' && raw.trim()) return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
  return fallback;
}

export function mapExamRow(r: Record<string, unknown>, unsyncedAttemptsCount?: number): NhanTriCuratedExam {
  const sections = parseJsonSafe<NhanTriExamSections>(r.sections_json, EMPTY_SECTIONS);
  return {
    id: String(r.id || ''),
    sourceSystem: String(r.source_system || 'thuvientks'),
    sourceExamId: String(r.source_exam_id || ''),
    contentHash: String(r.content_hash || ''),
    accessCode: String(r.access_code || ''),
    title: String(r.title || ''),
    customTitle: String(r.custom_title || ''),
    subject: String(r.subject || 'toan'),
    grade: Number(r.grade || 12),
    durationMinutes: Number(r.duration_minutes || 90),
    totalQuestions: Number(r.total_questions || 0),
    usageMode: sanitizeUsageMode(r.usage_mode),
    visibility: sanitizeVisibility(r.visibility),
    assignedClasses: sanitizeAssignedClasses(r.assigned_classes_json),
    teacherNote: String(r.teacher_note || ''),
    showAiSolution: Number(r.show_ai_solution ?? 1) !== 0,
    openAt: String(r.open_at || ''),
    closeAt: String(r.close_at || ''),
    maxAttempts: sanitizePositiveInt(r.max_attempts, 1, 1, 20),
    tabSwitchLimit: sanitizePositiveInt(r.tab_switch_limit, 3, 0, 20),
    syncedToGradebookAt: String(r.synced_to_gradebook_at || ''),
    ...(unsyncedAttemptsCount !== undefined ? { unsyncedAttemptsCount } : {}),
    sections: {
      part1_mcq: Array.isArray(sections.part1_mcq) ? sections.part1_mcq : [],
      part2_true_false: Array.isArray(sections.part2_true_false) ? sections.part2_true_false : [],
      part3_short_answer: Array.isArray(sections.part3_short_answer) ? sections.part3_short_answer : [],
      other: Array.isArray(sections.other) ? sections.other : [],
    },
    embedRoomUrl: rewriteLegacyTksOrigin(r.embed_room_url || ''),
    syncedAt: String(r.synced_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

export function mapAttemptRow(r: Record<string, unknown>): NhanTriExamAttemptRecord {
  return {
    id: String(r.id || ''),
    examId: String(r.exam_id || ''),
    studentId: String(r.student_id || ''),
    studentName: String(r.student_name || ''),
    className: String(r.class_name || ''),
    mode: sanitizeUsageMode(r.mode),
    answers: parseJsonSafe<Record<string, unknown>>(r.answers_json, {}),
    autoScore: Number(r.auto_score || 0),
    tabSwitchCount: Math.max(0, Math.round(Number(r.tab_switch_count || 0))),
    weakTopics: sanitizeWeakTopics(r.weak_topics_json),
    gradebookSynced: Number(r.gradebook_synced || 0) !== 0,
    gradebookSyncedAt: String(r.gradebook_synced_at || ''),
    submittedAt: String(r.submitted_at || ''),
  };
}

export async function insertExamIgnore(env: WorkerEnv, exam: NhanTriCuratedExam): Promise<boolean> {
  if (!env.DB) return false;
  const res = await env.DB.prepare(
    'INSERT OR IGNORE INTO nhantri_exams (id, source_system, source_exam_id, content_hash, access_code, title, custom_title, subject, grade, duration_minutes, total_questions, usage_mode, visibility, assigned_classes_json, teacher_note, show_ai_solution, open_at, close_at, max_attempts, tab_switch_limit, synced_to_gradebook_at, sections_json, embed_room_url, synced_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(
      exam.id,
      exam.sourceSystem,
      exam.sourceExamId,
      exam.contentHash,
      exam.accessCode,
      exam.title,
      exam.customTitle || null,
      exam.subject,
      exam.grade,
      exam.durationMinutes,
      exam.totalQuestions,
      exam.usageMode,
      exam.visibility,
      JSON.stringify(exam.assignedClasses),
      exam.teacherNote || null,
      exam.showAiSolution ? 1 : 0,
      exam.openAt || null,
      exam.closeAt || null,
      exam.maxAttempts,
      exam.tabSwitchLimit,
      exam.syncedToGradebookAt || null,
      JSON.stringify(exam.sections),
      exam.embedRoomUrl,
      exam.syncedAt,
      exam.updatedAt,
    )
    .run();
  return Boolean((res.meta as { changes?: number } | undefined)?.changes);
}

let schemaInitialized = false;

export async function ensureNhanTriExamsSchema(env: WorkerEnv): Promise<boolean> {
  if (!env.DB) return false;
  if (!schemaInitialized) {
    try {
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS nhantri_exams (id TEXT PRIMARY KEY, source_system TEXT NOT NULL DEFAULT 'thuvientks', source_exam_id TEXT, content_hash TEXT UNIQUE, access_code TEXT, title TEXT NOT NULL, custom_title TEXT, subject TEXT NOT NULL DEFAULT 'toan', grade INTEGER, duration_minutes INTEGER NOT NULL DEFAULT 90, total_questions INTEGER NOT NULL DEFAULT 0, usage_mode TEXT NOT NULL DEFAULT 'practice', visibility TEXT NOT NULL DEFAULT 'draft', assigned_classes_json TEXT NOT NULL DEFAULT '[]', teacher_note TEXT, show_ai_solution INTEGER NOT NULL DEFAULT 1, open_at TEXT, close_at TEXT, max_attempts INTEGER DEFAULT 1, tab_switch_limit INTEGER DEFAULT 3, synced_to_gradebook_at TEXT, sections_json TEXT NOT NULL DEFAULT '{}', embed_room_url TEXT, synced_at TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
      ).run();
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS nhantri_exam_attempts (id TEXT PRIMARY KEY, exam_id TEXT NOT NULL, student_id TEXT NOT NULL, student_name TEXT, class_name TEXT, mode TEXT NOT NULL, answers_json TEXT NOT NULL DEFAULT '{}', auto_score REAL, tab_switch_count INTEGER DEFAULT 0, weak_topics_json TEXT DEFAULT '[]', gradebook_synced INTEGER DEFAULT 0, gradebook_synced_at TEXT, submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (exam_id) REFERENCES nhantri_exams(id))",
      ).run();
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS center_practice_scores (id TEXT PRIMARY KEY, student_code TEXT NOT NULL, subject_code TEXT NOT NULL, exam_library_id TEXT, score REAL NOT NULL, ai_mistake_tags_json TEXT NOT NULL DEFAULT '[]', teacher_note TEXT, tested_at TEXT NOT NULL)",
      ).run();
      for (const alterSql of PHASE13_ALTER_STATEMENTS) {
        try {
          await env.DB.prepare(alterSql).run();
        } catch {
          // column already exists
        }
      }
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_exams_mode ON nhantri_exams(usage_mode, visibility)',
      ).run();
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_exams_grade ON nhantri_exams(subject, grade)',
      ).run();
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_exam_attempts_exam ON nhantri_exam_attempts(exam_id, submitted_at DESC)',
      ).run();
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_attempts_sync ON nhantri_exam_attempts(exam_id, gradebook_synced)',
      ).run();
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS nhantri_srs_mistakes (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, question_id TEXT NOT NULL, exam_id TEXT NOT NULL, topic TEXT NOT NULL DEFAULT 'Tổng hợp', question_snapshot_json TEXT NOT NULL, box_level INTEGER NOT NULL DEFAULT 1, wrong_count INTEGER NOT NULL DEFAULT 1, correct_streak INTEGER NOT NULL DEFAULT 0, next_review_at TEXT NOT NULL, mastered INTEGER NOT NULL DEFAULT 0, last_reviewed_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
      ).run();
      await env.DB.prepare(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_nhantri_srs_student_q ON nhantri_srs_mistakes (student_id, question_id)',
      ).run();
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_srs_due ON nhantri_srs_mistakes (student_id, mastered, next_review_at)',
      ).run();
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_srs_topic ON nhantri_srs_mistakes (topic, mastered)',
      ).run();
      schemaInitialized = true;
    } catch {
      return false;
    }
  }
  try {
    const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM nhantri_exams').first<{ cnt: number }>();
    if (!countRow || Number(countRow.cnt || 0) === 0) {
      for (const starter of buildStarterCuratedExams()) {
        await insertExamIgnore(env, starter);
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function persistGradebookSyncToD1(
  env: WorkerEnv,
  examId: string,
  artifacts: GradebookSyncArtifacts,
  nowIso: string,
): Promise<void> {
  if (!env.DB) return;
  await ensureLearningRadarSchema(env.DB);
  for (const row of artifacts.practiceScoreRows) {
    await env.DB.prepare(
      'INSERT OR REPLACE INTO center_practice_scores (id, student_code, subject_code, exam_library_id, score, ai_mistake_tags_json, teacher_note, tested_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        row.id,
        row.studentCode,
        row.subjectCode,
        row.examLibraryId,
        row.score,
        row.aiMistakeTagsJson,
        row.teacherNote,
        row.testedAt,
      )
      .run();
  }

  for (const item of artifacts.interventionRows) {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO learning_interventions (id, student_id, student_name, center_class, subject, trigger_type, latest_score, weak_topic, action_plan, status, sla_due_at, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        item.id,
        item.studentId,
        item.studentName,
        item.centerClass,
        item.subject,
        item.triggerType,
        item.latestScore,
        item.weakTopic,
        item.actionPlan,
        item.status,
        item.slaDueAt,
        item.createdBy,
        item.createdAt,
        item.updatedAt,
      )
      .run();
  }

  await env.DB.prepare(
    'UPDATE nhantri_exam_attempts SET gradebook_synced = 1, gradebook_synced_at = ? WHERE exam_id = ? AND COALESCE(gradebook_synced, 0) = 0',
  )
    .bind(nowIso, examId)
    .run();
  await env.DB.prepare('UPDATE nhantri_exams SET synced_to_gradebook_at = ?, updated_at = ? WHERE id = ?')
    .bind(nowIso, nowIso, examId)
    .run();
}
