import type { AuthUser, DatabaseState, UserRole } from '../../src/types.ts';
import type { D1Database, WorkerEnv, WorkerExecutionContext } from './types.ts';
import { publishRealtimeEvent } from './realtimeHub.ts';

export type RecitationStatus = 'GOOD' | 'NEED_HELP' | 'MISSING_HW';

export interface DailyRecitationLogRecord {
  id: string;
  studentId: string;
  studentCode: string;
  centerClass: string;
  sessionDate: string;
  teacherId: string;
  teacherName: string;
  status: RecitationStatus;
  tags: string[];
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface PocketCheckinRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  ctx?: WorkerExecutionContext;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: <T = Record<string, unknown>>() => Promise<T>;
  json: (data: unknown, status?: number) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
}

interface RawRecitationRow {
  id: string;
  student_id: string;
  student_code: string;
  center_class: string;
  session_date: string;
  teacher_id: string;
  teacher_name: string;
  status: string;
  tags_json: string;
  note: string;
  created_at: string;
  updated_at: string;
}

let recitationTableReady = false;

export async function ensureDailyRecitationTable(db: D1Database): Promise<void> {
  if (recitationTableReady) return;
  const statements = [
    "CREATE TABLE IF NOT EXISTS daily_recitation_logs (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, student_code TEXT NOT NULL DEFAULT '', center_class TEXT NOT NULL DEFAULT '', session_date TEXT NOT NULL, teacher_id TEXT NOT NULL DEFAULT '', teacher_name TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'GOOD', tags_json TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_recitation_student_date ON daily_recitation_logs (student_id, session_date DESC)',
    'CREATE INDEX IF NOT EXISTS idx_recitation_class_date ON daily_recitation_logs (center_class, session_date DESC)',
  ];
  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // already exists
    }
  }
  recitationTableReady = true;
}

function normalizeStatus(raw: unknown): RecitationStatus {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'NEED_HELP' || s === 'MISSING_HW') return s;
  return 'GOOD';
}

function normalizeIsoDate(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Date().toISOString().slice(0, 10);
}

function safeParseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 6);
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

function mapRow(row: RawRecitationRow): DailyRecitationLogRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    studentCode: row.student_code || '',
    centerClass: row.center_class || '',
    sessionDate: row.session_date,
    teacherId: row.teacher_id || '',
    teacherName: row.teacher_name || '',
    status: normalizeStatus(row.status),
    tags: safeParseTags(row.tags_json || '[]'),
    note: row.note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listStudentRecitationLogs(
  db: D1Database | undefined,
  studentId: string,
  limit = 14,
): Promise<DailyRecitationLogRecord[]> {
  if (!db) return [];
  await ensureDailyRecitationTable(db);
  const res = await db
    .prepare(
      'SELECT id, student_id, student_code, center_class, session_date, teacher_id, teacher_name, status, tags_json, note, created_at, updated_at FROM daily_recitation_logs WHERE student_id = ? ORDER BY session_date DESC, updated_at DESC LIMIT ?',
    )
    .bind(studentId, Math.min(30, Math.max(1, limit)))
    .all<RawRecitationRow>();
  return (res.results || []).map(mapRow);
}

export async function handlePocketCheckinRoutes(
  params: PocketCheckinRouteContext,
): Promise<Response | null> {
  const { method, pathname, url, env, ctx, user, requireRole, readJson, json, loadState } = params;

  if (pathname !== '/api/v1/pocket-checkin') return null;

  const denied = requireRole(['TEACHER', 'MANAGER']);
  if (denied) return denied;

  if (method === 'GET') {
    const dbState = await loadState(env);
    const activeStudents = (dbState.students || []).filter((s) => s.status === 'ACTIVE');
    const classes = Array.from(
      new Set(activeStudents.map((s) => String(s.centerClass || '').trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b, 'vi'));

    const requestedClass = (url.searchParams.get('centerClass') || '').trim();
    const selectedClass = requestedClass || classes[0] || '';
    const sessionDate = normalizeIsoDate(url.searchParams.get('date'));

    const classStudents = activeStudents
      .filter((s) => !selectedClass || s.centerClass === selectedClass)
      .map((s) => ({
        id: s.id,
        code: s.code,
        fullName: s.fullName,
        centerClass: s.centerClass,
        grade: s.grade,
        school: s.school,
        parentName: s.parentName,
      }));

    let logs: DailyRecitationLogRecord[] = [];
    if (env.DB) {
      await ensureDailyRecitationTable(env.DB);
      const res = selectedClass
        ? await env.DB.prepare(
            'SELECT id, student_id, student_code, center_class, session_date, teacher_id, teacher_name, status, tags_json, note, created_at, updated_at FROM daily_recitation_logs WHERE center_class = ? AND session_date = ? ORDER BY updated_at DESC LIMIT 120',
          )
            .bind(selectedClass, sessionDate)
            .all<RawRecitationRow>()
        : await env.DB.prepare(
            'SELECT id, student_id, student_code, center_class, session_date, teacher_id, teacher_name, status, tags_json, note, created_at, updated_at FROM daily_recitation_logs WHERE session_date = ? ORDER BY updated_at DESC LIMIT 120',
          )
            .bind(sessionDate)
            .all<RawRecitationRow>();
      logs = (res.results || []).map(mapRow);
    }

    return json({
      ok: true,
      sessionDate,
      selectedClass,
      classes,
      students: classStudents,
      logs,
    });
  }

  if (method === 'POST') {
    if (!env.DB) {
      return json({ error: 'Cơ sở dữ liệu D1 chưa sẵn sàng để lưu nhật ký trả bài.' }, 503);
    }
    await ensureDailyRecitationTable(env.DB);

    const body = await readJson<Record<string, unknown>>();
    const studentId = String(body.studentId || '').trim().slice(0, 64);
    if (!studentId) {
      return json({ error: 'Thiếu mã định danh học sinh (studentId).' }, 400);
    }

    const dbState = await loadState(env);
    const student = (dbState.students || []).find((s) => s.id === studentId);
    if (!student) {
      return json({ error: 'Không tìm thấy học sinh trong hệ thống.' }, 404);
    }

    const sessionDate = normalizeIsoDate(body.sessionDate);
    const status = normalizeStatus(body.status);
    const tags = Array.isArray(body.tags)
      ? body.tags
          .map((t) => String(t || '').trim().slice(0, 48))
          .filter(Boolean)
          .slice(0, 6)
      : [];
    const note = String(body.note || '').trim().slice(0, 240);
    const nowIso = new Date().toISOString();
    const id = `rec_${student.id}_${sessionDate}`;
    const teacherId = user?.id || '';
    const teacherName = user?.name || 'Giáo viên Trả bài';

    await env.DB.prepare(
      'INSERT INTO daily_recitation_logs (id, student_id, student_code, center_class, session_date, teacher_id, teacher_name, status, tags_json, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET status = excluded.status, tags_json = excluded.tags_json, note = excluded.note, teacher_id = excluded.teacher_id, teacher_name = excluded.teacher_name, updated_at = excluded.updated_at',
    )
      .bind(
        id,
        student.id,
        student.code || '',
        student.centerClass || '',
        sessionDate,
        teacherId,
        teacherName,
        status,
        JSON.stringify(tags),
        note,
        nowIso,
        nowIso,
      )
      .run();

    const record: DailyRecitationLogRecord = {
      id,
      studentId: student.id,
      studentCode: student.code || '',
      centerClass: student.centerClass || '',
      sessionDate,
      teacherId,
      teacherName,
      status,
      tags,
      note,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const statusLabel =
      status === 'GOOD'
        ? 'Thuộc bài tốt'
        : status === 'NEED_HELP'
          ? 'Cần kèm thêm'
          : 'Chưa làm BT';

    publishRealtimeEvent(
      env,
      {
        channel: 'notifications',
        type: 'RECITATION_UPDATED',
        title: `Trả bài ${student.fullName} (${student.centerClass})`,
        detail: `${statusLabel}${tags.length > 0 ? ` · ${tags.join(', ')}` : ''}`,
        actor: teacherName,
        targetClass: student.centerClass,
      },
      ctx,
    );

    return json({ ok: true, log: record }, 201);
  }

  return json({ error: 'Method not allowed' }, 405);
}
