import type { D1Database } from './types.ts';
import { ensureDailyRecitationTable } from './pocketCheckinRoutes.ts';
import { ensurePracticeAttemptsTable } from './practiceArenaRoutes.ts';
import {
  AWARD_CATALOG,
  DEFAULT_REMEDIAL_PACKS,
  type AwardType,
  type CertificateTemplateId,
  type InterventionStatus,
  type InterventionTriggerType,
  type LearningInterventionRecord,
  type PracticeAttemptLite,
  type RecitationLogLite,
  type RemedialKnowledgePack,
  type StudentAwardRecord,
} from '../../src/lib/learningRadarEngine.ts';

export const ALLOWED_TRIGGERS: readonly InterventionTriggerType[] = [
  'UNDER_5',
  'SCORE_DROP',
  'MISSING_RECITATION',
  'MANUAL',
];
export const ALLOWED_STATUSES: readonly InterventionStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];
export const ALLOWED_TEMPLATES: readonly CertificateTemplateId[] = [
  'GOLD_ROYAL_A4',
  'COMEBACK_STAR_A4',
  'MINI_A5_DUAL',
  'CONGRATS_BADGE_SHEET',
];
export const ALLOWED_DIFFICULTIES = ['FOUNDATION', 'BRIDGE', 'EXAM_CORE'] as const;
export const ALLOWED_AWARD_TYPES = new Set<string>(AWARD_CATALOG.map((a) => a.type));

let radarSchemaEnsured = false;

export function randomHex(byteLen = 5): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function sanitizeSafeHttpUrl(raw: unknown): string {
  const s = String(raw || '').trim().slice(0, 500);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return '';
  }
  return '';
}

export function safeParseStringArray(raw: unknown, maxItems = 8): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v || '').trim().slice(0, 220)).filter(Boolean).slice(0, maxItems);
  }
  try {
    const parsed = JSON.parse(String(raw || '[]'));
    if (Array.isArray(parsed)) {
      return parsed.map((v) => String(v || '').trim().slice(0, 220)).filter(Boolean).slice(0, maxItems);
    }
  } catch {
    return [];
  }
  return [];
}

export function toNullableNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export async function ensureLearningRadarSchema(db: D1Database | undefined): Promise<boolean> {
  if (!db) return false;
  if (radarSchemaEnsured) return true;
  const ddlStatements = [
    "CREATE TABLE IF NOT EXISTS learning_interventions (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, student_name TEXT NOT NULL DEFAULT '', center_class TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', trigger_type TEXT NOT NULL DEFAULT 'UNDER_5', baseline_score REAL, latest_score REAL, delta_score REAL, weak_topic TEXT NOT NULL DEFAULT '', action_plan TEXT NOT NULL DEFAULT '', remedial_pack_id TEXT NOT NULL DEFAULT '', assigned_tutor_id TEXT NOT NULL DEFAULT '', assigned_tutor_name TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'OPEN', sla_due_at TEXT NOT NULL DEFAULT '', parent_contacted_at TEXT NOT NULL DEFAULT '', resolution_note TEXT NOT NULL DEFAULT '', resolved_score REAL, created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    "CREATE TABLE IF NOT EXISTS student_awards (id TEXT PRIMARY KEY, award_code TEXT UNIQUE NOT NULL, student_id TEXT NOT NULL, student_name TEXT NOT NULL DEFAULT '', center_class TEXT NOT NULL DEFAULT '', school TEXT NOT NULL DEFAULT '', award_type TEXT NOT NULL DEFAULT 'MOST_IMPROVED', title TEXT NOT NULL DEFAULT '', reason_text TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', period_label TEXT NOT NULL DEFAULT '', holistic_index INTEGER DEFAULT 0, mastery_score INTEGER DEFAULT 0, growth_score INTEGER DEFAULT 0, self_learning_score INTEGER DEFAULT 0, smart_thinking_score INTEGER DEFAULT 0, issued_by_name TEXT NOT NULL DEFAULT '', issued_date TEXT NOT NULL DEFAULT '', template_id TEXT NOT NULL DEFAULT 'GOLD_ROYAL_A4', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    "CREATE TABLE IF NOT EXISTS remedial_knowledge_packs (id TEXT PRIMARY KEY, grade_min INTEGER NOT NULL DEFAULT 6, grade_max INTEGER NOT NULL DEFAULT 9, subject TEXT NOT NULL DEFAULT '', topic_title TEXT NOT NULL DEFAULT '', difficulty TEXT NOT NULL DEFAULT 'FOUNDATION', duration_minutes INTEGER NOT NULL DEFAULT 25, summary_points_json TEXT NOT NULL DEFAULT '[]', resource_url TEXT NOT NULL DEFAULT '', practice_slug TEXT NOT NULL DEFAULT '', is_system INTEGER NOT NULL DEFAULT 0, updated_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_interventions_status_sla ON learning_interventions (status, sla_due_at ASC)',
    'CREATE INDEX IF NOT EXISTS idx_interventions_student ON learning_interventions (student_id, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_awards_student ON student_awards (student_id, issued_date DESC)',
    'CREATE INDEX IF NOT EXISTS idx_remedial_subject_grade ON remedial_knowledge_packs (subject, grade_min, grade_max)',
  ];
  try {
    for (const sql of ddlStatements) {
      await db.prepare(sql).run();
    }
    const countRow = await db
      .prepare('SELECT COUNT(*) AS cnt FROM remedial_knowledge_packs')
      .first<{ cnt: number }>();
    if (!countRow || Number(countRow.cnt || 0) === 0) {
      const nowIso = new Date().toISOString();
      for (const p of DEFAULT_REMEDIAL_PACKS) {
        await db
          .prepare(
            'INSERT OR IGNORE INTO remedial_knowledge_packs (id, grade_min, grade_max, subject, topic_title, difficulty, duration_minutes, summary_points_json, resource_url, practice_slug, is_system, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(
            p.id,
            p.gradeMin,
            p.gradeMax,
            p.subject,
            p.topicTitle,
            p.difficulty,
            p.durationMinutes,
            JSON.stringify(p.summaryPoints),
            p.resourceUrl,
            p.practiceSlug,
            1,
            'SYSTEM',
            nowIso,
            nowIso,
          )
          .run();
      }
    }
    radarSchemaEnsured = true;
    return true;
  } catch {
    return false;
  }
}

export function mapInterventionRow(r: Record<string, unknown>): LearningInterventionRecord {
  const rawTrigger = String(r.trigger_type || 'UNDER_5') as InterventionTriggerType;
  const rawStatus = String(r.status || 'OPEN') as InterventionStatus;
  return {
    id: String(r.id || ''),
    studentId: String(r.student_id || ''),
    studentName: String(r.student_name || ''),
    centerClass: String(r.center_class || ''),
    subject: String(r.subject || ''),
    triggerType: ALLOWED_TRIGGERS.includes(rawTrigger) ? rawTrigger : 'UNDER_5',
    baselineScore: toNullableNum(r.baseline_score),
    latestScore: toNullableNum(r.latest_score),
    deltaScore: toNullableNum(r.delta_score),
    weakTopic: String(r.weak_topic || ''),
    actionPlan: String(r.action_plan || ''),
    remedialPackId: String(r.remedial_pack_id || ''),
    assignedTutorId: String(r.assigned_tutor_id || ''),
    assignedTutorName: String(r.assigned_tutor_name || ''),
    status: ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : 'OPEN',
    slaDueAt: String(r.sla_due_at || ''),
    parentContactedAt: String(r.parent_contacted_at || ''),
    resolutionNote: String(r.resolution_note || ''),
    resolvedScore: toNullableNum(r.resolved_score),
    createdBy: String(r.created_by || ''),
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

export function mapAwardRow(r: Record<string, unknown>): StudentAwardRecord {
  const rawType = String(r.award_type || 'MOST_IMPROVED');
  const rawTpl = String(r.template_id || 'GOLD_ROYAL_A4') as CertificateTemplateId;
  return {
    id: String(r.id || ''),
    awardCode: String(r.award_code || ''),
    studentId: String(r.student_id || ''),
    studentName: String(r.student_name || ''),
    centerClass: String(r.center_class || ''),
    school: String(r.school || ''),
    awardType: (ALLOWED_AWARD_TYPES.has(rawType) ? rawType : 'MOST_IMPROVED') as AwardType,
    title: String(r.title || ''),
    reasonText: String(r.reason_text || ''),
    subject: String(r.subject || ''),
    periodLabel: String(r.period_label || ''),
    holisticIndex: Number(r.holistic_index || 0),
    masteryScore: Number(r.mastery_score || 0),
    growthScore: Number(r.growth_score || 0),
    selfLearningScore: Number(r.self_learning_score || 0),
    smartThinkingScore: Number(r.smart_thinking_score || 0),
    issuedByName: String(r.issued_by_name || ''),
    issuedDate: String(r.issued_date || ''),
    templateId: ALLOWED_TEMPLATES.includes(rawTpl) ? rawTpl : 'GOLD_ROYAL_A4',
    createdAt: String(r.created_at || ''),
  };
}

export function mapRemedialRow(r: Record<string, unknown>): RemedialKnowledgePack {
  const rawDiff = String(r.difficulty || 'FOUNDATION');
  const difficulty = (
    ALLOWED_DIFFICULTIES.includes(rawDiff as (typeof ALLOWED_DIFFICULTIES)[number]) ? rawDiff : 'FOUNDATION'
  ) as RemedialKnowledgePack['difficulty'];
  return {
    id: String(r.id || ''),
    gradeMin: Math.min(12, Math.max(6, Number(r.grade_min || 6))),
    gradeMax: Math.min(12, Math.max(6, Number(r.grade_max || 9))),
    subject: String(r.subject || ''),
    topicTitle: String(r.topic_title || ''),
    difficulty,
    durationMinutes: Math.min(90, Math.max(10, Number(r.duration_minutes || 25))),
    summaryPoints: safeParseStringArray(r.summary_points_json, 8),
    resourceUrl: sanitizeSafeHttpUrl(r.resource_url),
    practiceSlug: String(r.practice_slug || ''),
    isSystem: Number(r.is_system || 0) === 1,
    updatedBy: String(r.updated_by || ''),
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

export async function loadLearningRadarD1Inputs(db: D1Database | undefined): Promise<{
  recitations: RecitationLogLite[];
  practiceAttempts: PracticeAttemptLite[];
  interventions: LearningInterventionRecord[];
  awards: StudentAwardRecord[];
  remedialPacks: RemedialKnowledgePack[];
}> {
  if (!db) {
    const nowIso = new Date().toISOString();
    return {
      recitations: [],
      practiceAttempts: [],
      interventions: [],
      awards: [],
      remedialPacks: DEFAULT_REMEDIAL_PACKS.map((p) => ({ ...p, createdAt: nowIso, updatedAt: nowIso })),
    };
  }
  await ensureLearningRadarSchema(db);
  await ensureDailyRecitationTable(db);
  await ensurePracticeAttemptsTable(db);
  const cutoffDate = new Date(Date.now() - 32 * 86_400_000).toISOString().slice(0, 10);

  const [recRes, pracRes, intRes, awRes, packRes] = await Promise.all([
    db.prepare('SELECT student_id, session_date, status, tags_json FROM daily_recitation_logs WHERE session_date >= ? ORDER BY session_date DESC LIMIT 2000').bind(cutoffDate).all<Record<string, unknown>>(),
    db.prepare('SELECT student_id, subject, topic_slug, score_10, created_at FROM student_practice_attempts WHERE created_at >= ? ORDER BY created_at ASC LIMIT 2000').bind(cutoffDate).all<Record<string, unknown>>(),
    db.prepare('SELECT id, student_id, student_name, center_class, subject, trigger_type, baseline_score, latest_score, delta_score, weak_topic, action_plan, remedial_pack_id, assigned_tutor_id, assigned_tutor_name, status, sla_due_at, parent_contacted_at, resolution_note, resolved_score, created_by, created_at, updated_at FROM learning_interventions ORDER BY created_at DESC LIMIT 400').all<Record<string, unknown>>(),
    db.prepare('SELECT id, award_code, student_id, student_name, center_class, school, award_type, title, reason_text, subject, period_label, holistic_index, mastery_score, growth_score, self_learning_score, smart_thinking_score, issued_by_name, issued_date, template_id, created_at FROM student_awards ORDER BY created_at DESC LIMIT 400').all<Record<string, unknown>>(),
    db.prepare('SELECT id, grade_min, grade_max, subject, topic_title, difficulty, duration_minutes, summary_points_json, resource_url, practice_slug, is_system, updated_by, created_at, updated_at FROM remedial_knowledge_packs ORDER BY subject ASC, grade_min ASC LIMIT 200').all<Record<string, unknown>>(),
  ]);

  return {
    recitations: (recRes.results || []).map((r) => ({
      studentId: String(r.student_id || ''),
      sessionDate: String(r.session_date || ''),
      status: (['GOOD', 'NEED_HELP', 'MISSING_HW'].includes(String(r.status || '')) ? String(r.status) : 'GOOD') as RecitationLogLite['status'],
      tags: safeParseStringArray(r.tags_json, 8),
    })),
    practiceAttempts: (pracRes.results || []).map((r) => ({
      studentId: String(r.student_id || ''),
      subject: String(r.subject || ''),
      topicSlug: String(r.topic_slug || ''),
      score10: Number(r.score_10 || 0),
      createdAt: String(r.created_at || ''),
    })),
    interventions: (intRes.results || []).map(mapInterventionRow),
    awards: (awRes.results || []).map(mapAwardRow),
    remedialPacks: (packRes.results || []).map(mapRemedialRow),
  };
}
