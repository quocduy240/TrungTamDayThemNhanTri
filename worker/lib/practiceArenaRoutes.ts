import type { AuthUser, DatabaseState, UserRole } from '../../src/types.ts';
import { canUserAccessStudent } from '../../src/lib/unifiedSyncEngine.ts';
import type { D1Database, WorkerEnv } from './types.ts';

export interface PracticeAttemptRecord {
  id: string;
  studentId: string;
  studentCode: string;
  grade: number;
  subject: string;
  topicSlug: string;
  totalQuestions: number;
  correctCount: number;
  score10: number;
  weakTags: string[];
  durationSeconds: number;
  createdAt: string;
}

export interface WeeklyPracticeDigestSummary {
  daysWindow: number;
  attemptCount: number;
  avgScore10: number;
  totalQuestions: number;
  totalCorrect: number;
  weakTags: string[];
  recentTopics: Array<{
    topicSlug: string;
    subject: string;
    score10: number;
    createdAt: string;
  }>;
}

export interface PracticeArenaRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: <T = Record<string, unknown>>() => Promise<T>;
  json: (data: unknown, status?: number) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
}

interface RawPracticeRow {
  id: string;
  student_id: string;
  student_code: string;
  grade: number;
  subject: string;
  topic_slug: string;
  total_questions: number;
  correct_count: number;
  score_10: number;
  weak_tags_json: string;
  duration_seconds: number;
  created_at: string;
}

let practiceTableReady = false;

export async function ensurePracticeAttemptsTable(db: D1Database): Promise<void> {
  if (practiceTableReady) return;
  const statements = [
    "CREATE TABLE IF NOT EXISTS student_practice_attempts (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, student_code TEXT NOT NULL DEFAULT '', grade INTEGER NOT NULL DEFAULT 6, subject TEXT NOT NULL DEFAULT '', topic_slug TEXT NOT NULL DEFAULT '', total_questions INTEGER NOT NULL DEFAULT 0, correct_count INTEGER NOT NULL DEFAULT 0, score_10 REAL NOT NULL DEFAULT 0, weak_tags_json TEXT NOT NULL DEFAULT '[]', duration_seconds INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_practice_student_date ON student_practice_attempts (student_id, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_practice_grade_subject ON student_practice_attempts (grade, subject, created_at DESC)',
  ];
  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // table or index already exists
    }
  }
  practiceTableReady = true;
}

function safeParseWeakTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((v) => String(v || '').trim().slice(0, 64))
        .filter(Boolean)
        .slice(0, 8);
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

function mapRawAttempt(row: RawPracticeRow): PracticeAttemptRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    studentCode: row.student_code || '',
    grade: Number(row.grade || 6),
    subject: row.subject || '',
    topicSlug: row.topic_slug || '',
    totalQuestions: Number(row.total_questions || 0),
    correctCount: Number(row.correct_count || 0),
    score10: Number(row.score_10 || 0),
    weakTags: safeParseWeakTags(row.weak_tags_json || '[]'),
    durationSeconds: Number(row.duration_seconds || 0),
    createdAt: row.created_at || '',
  };
}

export function summarizePracticeAttempts(
  attempts: PracticeAttemptRecord[],
  daysWindow = 7,
): WeeklyPracticeDigestSummary {
  const cutoffMs = Date.now() - daysWindow * 24 * 60 * 60 * 1000;
  const recent = attempts.filter((a) => {
    const ts = new Date(a.createdAt || 0).getTime();
    return Number.isFinite(ts) && ts >= cutoffMs;
  });

  const attemptCount = recent.length;
  const totalQuestions = recent.reduce((acc, a) => acc + a.totalQuestions, 0);
  const totalCorrect = recent.reduce((acc, a) => acc + a.correctCount, 0);
  const avgScore10 =
    attemptCount > 0
      ? Math.round((recent.reduce((acc, a) => acc + a.score10, 0) / attemptCount) * 10) / 10
      : 0;

  const tagCounts = new Map<string, number>();
  for (const a of recent) {
    for (const tag of a.weakTags) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }
  const weakTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([tag]) => tag);

  return {
    daysWindow,
    attemptCount,
    avgScore10,
    totalQuestions,
    totalCorrect,
    weakTags,
    recentTopics: recent.slice(0, 6).map((a) => ({
      topicSlug: a.topicSlug,
      subject: a.subject,
      score10: a.score10,
      createdAt: a.createdAt,
    })),
  };
}

export async function listStudentPracticeAttempts(
  db: D1Database | undefined,
  studentId: string,
  limit = 30,
): Promise<PracticeAttemptRecord[]> {
  if (!db) return [];
  await ensurePracticeAttemptsTable(db);
  const rows = await db
    .prepare(
      'SELECT id, student_id, student_code, grade, subject, topic_slug, total_questions, correct_count, score_10, weak_tags_json, duration_seconds, created_at FROM student_practice_attempts WHERE student_id = ? ORDER BY created_at DESC LIMIT ?',
    )
    .bind(studentId, Math.min(60, Math.max(1, limit)))
    .all<RawPracticeRow>();
  return (rows.results || []).map(mapRawAttempt);
}

export async function getWeeklyPracticeSummary(
  db: D1Database | undefined,
  studentId: string,
  daysWindow = 7,
): Promise<WeeklyPracticeDigestSummary> {
  const attempts = await listStudentPracticeAttempts(db, studentId, 40);
  return summarizePracticeAttempts(attempts, daysWindow);
}

function resolveTargetStudentId(
  user: AuthUser,
  requestedId: string,
  db: DatabaseState,
): { studentId: string; studentCode: string; grade: number } | { error: string; status: number } {
  const cleanId = requestedId.trim();
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role);

  let target = cleanId
    ? (db.students || []).find((s) => s.id === cleanId || s.code === cleanId)
    : undefined;

  if (!target && !isStaff) {
    const fallbackId = user.linkedStudentId || user.linkedStudentIds?.[0] || '';
    if (fallbackId) {
      target = (db.students || []).find((s) => s.id === fallbackId);
    }
  }

  if (!target) {
    return { error: 'Không tìm thấy hồ sơ học sinh phù hợp.', status: 404 };
  }

  if (!isStaff && !canUserAccessStudent(user, target.id)) {
    return { error: 'Bạn chỉ được truy cập dữ liệu tự luyện của học sinh đã liên kết.', status: 403 };
  }

  return {
    studentId: target.id,
    studentCode: target.code || '',
    grade: Number(target.grade || 6),
  };
}

export async function handlePracticeArenaRoutes(
  params: PracticeArenaRouteContext,
): Promise<Response | null> {
  const { method, pathname, url, env, user, requireRole, readJson, json, loadState } = params;

  if (pathname !== '/api/v1/practice/attempts') return null;

  const denied = requireRole();
  if (denied) return denied;

  if (method === 'GET') {
    const db = await loadState(env);
    const requestedId = String(url.searchParams.get('studentId') || '');
    const resolved = resolveTargetStudentId(user!, requestedId, db);
    if ('error' in resolved) {
      return json({ error: resolved.error }, resolved.status);
    }

    const days = Math.min(30, Math.max(1, Number(url.searchParams.get('days') || 7)));
    const attempts = await listStudentPracticeAttempts(env.DB, resolved.studentId, 30);
    return json({
      ok: true,
      studentId: resolved.studentId,
      attempts,
      weeklySummary: summarizePracticeAttempts(attempts, days),
    });
  }

  if (method === 'POST') {
    if (!env.DB) {
      return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng để lưu kết quả tự luyện.' }, 503);
    }
    await ensurePracticeAttemptsTable(env.DB);

    const body = await readJson<Record<string, unknown>>();
    const db = await loadState(env);
    const resolved = resolveTargetStudentId(
      user!,
      String(body.studentId || ''),
      db,
    );
    if ('error' in resolved) {
      return json({ error: resolved.error }, resolved.status);
    }

    const gradeNum = Math.min(12, Math.max(1, Math.round(Number(body.grade || resolved.grade))));
    const subject = String(body.subject || '').trim().slice(0, 60);
    const topicSlug = String(body.topicSlug || '').trim().slice(0, 120);
    const totalQuestions = Math.min(50, Math.max(1, Math.round(Number(body.totalQuestions || 0))));
    const correctCount = Math.min(
      totalQuestions,
      Math.max(0, Math.round(Number(body.correctCount || 0))),
    );
    const score10 = Math.round((correctCount / totalQuestions) * 100) / 10;
    const durationSeconds = Math.min(
      3600,
      Math.max(1, Math.round(Number(body.durationSeconds || 60))),
    );
    const weakTags = Array.isArray(body.weakTags)
      ? body.weakTags
          .map((t) => String(t || '').trim().slice(0, 64))
          .filter(Boolean)
          .slice(0, 8)
      : [];

    if (!subject || !topicSlug) {
      return json({ error: 'Thiếu môn học hoặc tên chuyên đề luyện tập.' }, 400);
    }

    const id = `prc_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      'INSERT INTO student_practice_attempts (id, student_id, student_code, grade, subject, topic_slug, total_questions, correct_count, score_10, weak_tags_json, duration_seconds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        resolved.studentId,
        resolved.studentCode,
        gradeNum,
        subject,
        topicSlug,
        totalQuestions,
        correctCount,
        score10,
        JSON.stringify(weakTags),
        durationSeconds,
        nowIso,
      )
      .run();

    const attempt: PracticeAttemptRecord = {
      id,
      studentId: resolved.studentId,
      studentCode: resolved.studentCode,
      grade: gradeNum,
      subject,
      topicSlug,
      totalQuestions,
      correctCount,
      score10,
      weakTags,
      durationSeconds,
      createdAt: nowIso,
    };

    const attempts = await listStudentPracticeAttempts(env.DB, resolved.studentId, 30);
    return json(
      {
        ok: true,
        attempt,
        weeklySummary: summarizePracticeAttempts(attempts, 7),
      },
      201,
    );
  }

  return json({ error: 'Method not allowed' }, 405);
}
