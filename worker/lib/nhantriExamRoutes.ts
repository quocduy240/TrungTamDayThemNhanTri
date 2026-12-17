import type { AuthUser, UserRole } from '../../src/types.ts';
import {
  buildStarterCuratedExams,
  gradeNhanTriExamAttempt,
  NHANTRI_EXAM_CURATOR_ROLES,
  normalizeImportedTksExam,
  sanitizeAssignedClasses,
  sanitizeText,
  sanitizeUsageMode,
  sanitizeVisibility,
  stripSolutionsForStudent,
  TKS_DEFAULT_BASE_URL,
  type NhanTriCuratedExam,
  type NhanTriExamAttemptRecord,
  type NhanTriExamSections,
} from './nhantriExamCore.ts';
import type { WorkerEnv } from './types.ts';

export * from './nhantriExamCore.ts';

export interface NhanTriExamRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: (request: Request) => Promise<Record<string, unknown>>;
  json: (data: unknown, status?: number) => Response;
}

const EMPTY_SECTIONS: NhanTriExamSections = {
  part1_mcq: [],
  part2_true_false: [],
  part3_short_answer: [],
  other: [],
};

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw === 'string' && raw.trim()) return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
  return fallback;
}

function mapExamRow(r: Record<string, unknown>): NhanTriCuratedExam {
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
    sections: {
      part1_mcq: Array.isArray(sections.part1_mcq) ? sections.part1_mcq : [],
      part2_true_false: Array.isArray(sections.part2_true_false) ? sections.part2_true_false : [],
      part3_short_answer: Array.isArray(sections.part3_short_answer) ? sections.part3_short_answer : [],
      other: Array.isArray(sections.other) ? sections.other : [],
    },
    embedRoomUrl: String(r.embed_room_url || ''),
    syncedAt: String(r.synced_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

function mapAttemptRow(r: Record<string, unknown>): NhanTriExamAttemptRecord {
  return {
    id: String(r.id || ''),
    examId: String(r.exam_id || ''),
    studentId: String(r.student_id || ''),
    studentName: String(r.student_name || ''),
    className: String(r.class_name || ''),
    mode: sanitizeUsageMode(r.mode),
    answers: parseJsonSafe<Record<string, unknown>>(r.answers_json, {}),
    autoScore: Number(r.auto_score || 0),
    submittedAt: String(r.submitted_at || ''),
  };
}

async function insertExamIgnore(env: WorkerEnv, exam: NhanTriCuratedExam): Promise<boolean> {
  if (!env.DB) return false;
  const res = await env.DB.prepare(
    'INSERT OR IGNORE INTO nhantri_exams (id, source_system, source_exam_id, content_hash, access_code, title, custom_title, subject, grade, duration_minutes, total_questions, usage_mode, visibility, assigned_classes_json, teacher_note, show_ai_solution, sections_json, embed_room_url, synced_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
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
        "CREATE TABLE IF NOT EXISTS nhantri_exams (id TEXT PRIMARY KEY, source_system TEXT NOT NULL DEFAULT 'thuvientks', source_exam_id TEXT, content_hash TEXT UNIQUE, access_code TEXT, title TEXT NOT NULL, custom_title TEXT, subject TEXT NOT NULL DEFAULT 'toan', grade INTEGER, duration_minutes INTEGER NOT NULL DEFAULT 90, total_questions INTEGER NOT NULL DEFAULT 0, usage_mode TEXT NOT NULL DEFAULT 'practice', visibility TEXT NOT NULL DEFAULT 'draft', assigned_classes_json TEXT NOT NULL DEFAULT '[]', teacher_note TEXT, show_ai_solution INTEGER NOT NULL DEFAULT 1, sections_json TEXT NOT NULL DEFAULT '{}', embed_room_url TEXT, synced_at TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
      ).run();
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS nhantri_exam_attempts (id TEXT PRIMARY KEY, exam_id TEXT NOT NULL, student_id TEXT NOT NULL, student_name TEXT, class_name TEXT, mode TEXT NOT NULL, answers_json TEXT NOT NULL DEFAULT '{}', auto_score REAL, submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (exam_id) REFERENCES nhantri_exams(id))",
      ).run();
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_exams_mode ON nhantri_exams(usage_mode, visibility)',
      ).run();
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_exams_grade ON nhantri_exams(subject, grade)',
      ).run();
      await env.DB.prepare(
        'CREATE INDEX IF NOT EXISTS idx_nhantri_exam_attempts_exam ON nhantri_exam_attempts(exam_id, submitted_at DESC)',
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

function matchesClassAssignment(assigned: string[], targetClass: string): boolean {
  const cleanTarget = targetClass.trim().toLowerCase();
  if (!cleanTarget) return false;
  return assigned.some((cls) => {
    const c = cls.trim().toLowerCase();
    return c === cleanTarget || cleanTarget.includes(c) || c.includes(cleanTarget);
  });
}

export async function handleNhanTriExamRoutes(ctx: NhanTriExamRouteContext): Promise<Response | null> {
  const { method, pathname, url, env, user, requireRole, readJson, json } = ctx;
  if (!pathname.startsWith('/api/nhantri/')) return null;

  const ready = await ensureNhanTriExamsSchema(env);
  if (!ready || !env.DB) {
    return json({ error: 'CSDL Kho Đề Nhân Trí chưa sẵn sàng.' }, 503);
  }

  // 1. Teacher / Admin: GET /api/nhantri/exams
  if (method === 'GET' && pathname === '/api/nhantri/exams') {
    const denied = requireRole(NHANTRI_EXAM_CURATOR_ROLES);
    if (denied) return denied;

    const visibility = sanitizeText(url.searchParams.get('visibility'), 20).toLowerCase();
    const usageMode = sanitizeText(url.searchParams.get('usage_mode'), 20).toLowerCase();
    const subject = sanitizeText(url.searchParams.get('subject'), 40).toLowerCase();
    const gradeParam = Number(url.searchParams.get('grade') || 0);
    const q = sanitizeText(url.searchParams.get('q'), 120).toLowerCase();

    const clauses: string[] = ['1 = 1'];
    const params: unknown[] = [];
    if (visibility && visibility !== 'all') {
      clauses.push('visibility = ?');
      params.push(visibility);
    }
    if (usageMode && usageMode !== 'all') {
      clauses.push('usage_mode = ?');
      params.push(usageMode);
    }
    if (subject && subject !== 'all') {
      clauses.push('LOWER(subject) = ?');
      params.push(subject);
    }
    if (Number.isFinite(gradeParam) && gradeParam >= 1 && gradeParam <= 12) {
      clauses.push('grade = ?');
      params.push(Math.round(gradeParam));
    }

    const sql = `SELECT * FROM nhantri_exams WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC LIMIT 200`;
    const rows = await env.DB.prepare(sql)
      .bind(...params)
      .all<Record<string, unknown>>();
    let exams = (rows.results || []).map(mapExamRow);
    if (q) {
      exams = exams.filter((ex) =>
        `${ex.title} ${ex.customTitle} ${ex.accessCode} ${ex.subject} ${ex.teacherNote}`.toLowerCase().includes(q),
      );
    }
    return json({ ok: true, total: exams.length, exams });
  }

  // 2. Teacher / Admin: POST /api/nhantri/exams/sync-tks
  if (method === 'POST' && pathname === '/api/nhantri/exams/sync-tks') {
    const denied = requireRole(NHANTRI_EXAM_CURATOR_ROLES);
    if (denied) return denied;

    const body = await readJson(ctx.request);
    const baseUrl = sanitizeText(body.baseUrl, 200) || TKS_DEFAULT_BASE_URL;
    let rawList: unknown[] = [];

    if (Array.isArray(body.exams)) {
      rawList = body.exams;
    } else {
      try {
        const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/cf/library/export`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          return json(
            {
              error: `Kho đề thuvientks phản hồi HTTP ${res.status}. Bạn có thể xuất file JSON bằng script pull-tks-to-nhantri.mjs và nạp trực tiếp tại đây.`,
            },
            502,
          );
        }
        const payload = (await res.json()) as unknown;
        rawList = Array.isArray(payload)
          ? payload
          : payload && typeof payload === 'object'
            ? ((payload as Record<string, unknown>).exams as unknown[]) ||
              ((payload as Record<string, unknown>).items as unknown[]) ||
              ((payload as Record<string, unknown>).data as unknown[]) ||
              []
            : [];
      } catch (err) {
        return json(
          {
            error: `Không thể kết nối thuvientks: ${err instanceof Error ? err.message : 'Lỗi mạng'}`,
          },
          502,
        );
      }
    }

    let inserted = 0;
    let skipped = 0;
    for (const item of rawList.slice(0, 500)) {
      if (!item || typeof item !== 'object') continue;
      const normalized = normalizeImportedTksExam(
        {
          ...(item as Record<string, unknown>),
          usage_mode: (item as Record<string, unknown>).usage_mode || 'practice',
          visibility: (item as Record<string, unknown>).visibility || 'draft',
        },
        baseUrl,
      );
      const didInsert = await insertExamIgnore(env, normalized);
      if (didInsert) inserted += 1;
      else skipped += 1;
    }
    return json({ ok: true, inserted, skipped, processed: inserted + skipped });
  }

  // 3. Student / Public: GET /api/nhantri/student/practice-exams
  if (method === 'GET' && pathname === '/api/nhantri/student/practice-exams') {
    const subject = sanitizeText(url.searchParams.get('subject'), 40).toLowerCase();
    const gradeParam = Number(url.searchParams.get('grade') || 0);
    const q = sanitizeText(url.searchParams.get('q'), 120).toLowerCase();

    const clauses = ["visibility = 'published'", "usage_mode = 'practice'"];
    const params: unknown[] = [];
    if (subject && subject !== 'all') {
      clauses.push('LOWER(subject) = ?');
      params.push(subject);
    }
    if (Number.isFinite(gradeParam) && gradeParam >= 1 && gradeParam <= 12) {
      clauses.push('grade = ?');
      params.push(Math.round(gradeParam));
    }
    const rows = await env.DB.prepare(
      `SELECT * FROM nhantri_exams WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC LIMIT 120`,
    )
      .bind(...params)
      .all<Record<string, unknown>>();
    let exams = (rows.results || []).map((r) => stripSolutionsForStudent(mapExamRow(r)));
    if (q) {
      exams = exams.filter((ex) =>
        `${ex.customTitle || ex.title} ${ex.title} ${ex.subject} ${ex.accessCode}`.toLowerCase().includes(q),
      );
    }
    return json({ ok: true, total: exams.length, exams });
  }

  // 4. Student: GET /api/nhantri/student/test-exams
  if (method === 'GET' && pathname === '/api/nhantri/student/test-exams') {
    const className = sanitizeText(url.searchParams.get('class_name'), 60);
    const isStaff = Boolean(user && NHANTRI_EXAM_CURATOR_ROLES.includes(user.role));

    const rows = await env.DB.prepare(
      "SELECT * FROM nhantri_exams WHERE visibility = 'published' AND usage_mode = 'test' ORDER BY updated_at DESC LIMIT 120",
    ).all<Record<string, unknown>>();
    let exams = (rows.results || []).map((r) => stripSolutionsForStudent(mapExamRow(r)));
    if (className) {
      exams = exams.filter((ex) => matchesClassAssignment(ex.assignedClasses, className));
    } else if (!isStaff) {
      exams = [];
    }
    return json({ ok: true, total: exams.length, exams });
  }

  // 5. Teacher / Admin: PATCH /api/nhantri/exams/:id
  const patchMatch = pathname.match(/^\/api\/nhantri\/exams\/([^/]+)$/);
  if (method === 'PATCH' && patchMatch) {
    const denied = requireRole(NHANTRI_EXAM_CURATOR_ROLES);
    if (denied) return denied;

    const examId = decodeURIComponent(patchMatch[1]);
    const existingRow = await env.DB.prepare('SELECT * FROM nhantri_exams WHERE id = ?')
      .bind(examId)
      .first<Record<string, unknown>>();
    if (!existingRow) return json({ error: 'Không tìm thấy đề thi.' }, 404);

    const current = mapExamRow(existingRow);
    const body = await readJson(ctx.request);
    const customTitle =
      body.custom_title !== undefined || body.customTitle !== undefined
        ? sanitizeText(body.custom_title ?? body.customTitle, 220)
        : current.customTitle;
    const usageMode =
      body.usage_mode !== undefined || body.usageMode !== undefined
        ? sanitizeUsageMode(body.usage_mode ?? body.usageMode)
        : current.usageMode;
    const visibility =
      body.visibility !== undefined ? sanitizeVisibility(body.visibility) : current.visibility;
    const assignedClasses =
      body.assigned_classes_json !== undefined || body.assignedClasses !== undefined
        ? sanitizeAssignedClasses(body.assigned_classes_json ?? body.assignedClasses)
        : current.assignedClasses;
    const teacherNote =
      body.teacher_note !== undefined || body.teacherNote !== undefined
        ? sanitizeText(body.teacher_note ?? body.teacherNote, 1000)
        : current.teacherNote;
    const showAiSolution =
      body.show_ai_solution !== undefined
        ? Number(body.show_ai_solution) !== 0
        : body.showAiSolution !== undefined
          ? Boolean(body.showAiSolution)
          : current.showAiSolution;
    const durationMinutes =
      body.duration_minutes !== undefined || body.durationMinutes !== undefined
        ? Math.max(5, Math.min(240, Number(body.duration_minutes ?? body.durationMinutes) || current.durationMinutes))
        : current.durationMinutes;
    const now = new Date().toISOString();

    await env.DB.prepare(
      'UPDATE nhantri_exams SET custom_title = ?, usage_mode = ?, visibility = ?, assigned_classes_json = ?, teacher_note = ?, show_ai_solution = ?, duration_minutes = ?, updated_at = ? WHERE id = ?',
    )
      .bind(
        customTitle || null,
        usageMode,
        visibility,
        JSON.stringify(assignedClasses),
        teacherNote || null,
        showAiSolution ? 1 : 0,
        durationMinutes,
        now,
        examId,
      )
      .run();

    const updated = await env.DB.prepare('SELECT * FROM nhantri_exams WHERE id = ?')
      .bind(examId)
      .first<Record<string, unknown>>();
    return json({ ok: true, exam: updated ? mapExamRow(updated) : current });
  }

  // 6. Teacher / Admin: GET /api/nhantri/exams/:id/attempts
  const attemptsMatch = pathname.match(/^\/api\/nhantri\/exams\/([^/]+)\/attempts$/);
  if (method === 'GET' && attemptsMatch) {
    const denied = requireRole(NHANTRI_EXAM_CURATOR_ROLES);
    if (denied) return denied;
    const examId = decodeURIComponent(attemptsMatch[1]);
    const rows = await env.DB.prepare(
      'SELECT * FROM nhantri_exam_attempts WHERE exam_id = ? ORDER BY submitted_at DESC LIMIT 100',
    )
      .bind(examId)
      .all<Record<string, unknown>>();
    return json({ ok: true, attempts: (rows.results || []).map(mapAttemptRow) });
  }

  // 7. Student / Public: POST /api/nhantri/exams/:id/submit
  const submitMatch = pathname.match(/^\/api\/nhantri\/exams\/([^/]+)\/submit$/);
  if (method === 'POST' && submitMatch) {
    const examId = decodeURIComponent(submitMatch[1]);
    const row = await env.DB.prepare('SELECT * FROM nhantri_exams WHERE id = ?')
      .bind(examId)
      .first<Record<string, unknown>>();
    if (!row) return json({ error: 'Không tìm thấy đề thi để chấm điểm.' }, 404);

    const exam = mapExamRow(row);
    const isStaff = Boolean(user && NHANTRI_EXAM_CURATOR_ROLES.includes(user.role));
    if (exam.visibility !== 'published' && !isStaff) {
      return json({ error: 'Đề thi này chưa được xuất bản.' }, 403);
    }

    const body = await readJson(ctx.request);
    const answers =
      body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};
    const studentId = sanitizeText(body.studentId || user?.linkedStudentId || user?.id || 'guest', 80) || 'guest';
    const studentName = sanitizeText(body.studentName || user?.name || 'Học sinh Nhân Trí', 120);
    const className = sanitizeText(body.className || body.class_name || '', 60);
    const mode = exam.usageMode;

    const grading = gradeNhanTriExamAttempt(exam, answers, exam.showAiSolution);
    const attemptId = `nt_att_${crypto.randomUUID().slice(0, 12)}`;
    const submittedAt = new Date().toISOString();

    await env.DB.prepare(
      'INSERT INTO nhantri_exam_attempts (id, exam_id, student_id, student_name, class_name, mode, answers_json, auto_score, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        attemptId,
        exam.id,
        studentId,
        studentName,
        className || null,
        mode,
        JSON.stringify(answers),
        grading.autoScore,
        submittedAt,
      )
      .run();

    return json({
      ok: true,
      attemptId,
      examId: exam.id,
      mode,
      showAiSolution: exam.showAiSolution,
      autoScore: grading.autoScore,
      correctCount: grading.correctCount,
      totalGradable: grading.totalGradable,
      earnedRaw: grading.earnedRaw,
      maxRaw: grading.maxRaw,
      breakdown: exam.showAiSolution ? grading.breakdown : [],
      submittedAt,
    });
  }

  return null;
}
