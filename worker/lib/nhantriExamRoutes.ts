import type { AuthUser, UserRole } from '../../src/types.ts';
import {
  gradeNhanTriExamAttempt,
  NHANTRI_EXAM_CURATOR_ROLES,
  normalizeImportedTksExam,
  sanitizeAssignedClasses,
  sanitizeText,
  sanitizeUsageMode,
  sanitizeVisibility,
  stripSolutionsForStudent,
  TKS_DEFAULT_BASE_URL,
} from './nhantriExamCore.ts';
import {
  ensureNhanTriExamsSchema,
  insertExamIgnore,
  mapAttemptRow,
  mapExamRow,
  persistGradebookSyncToD1,
} from './nhantriExamD1Store.ts';
import {
  buildSyncToGradebookArtifacts,
  decorateStudentTestExam,
  evaluateTestAccessState,
  sanitizeIsoDateTime,
  sanitizePositiveInt,
  selectAttemptsForGradebookSync,
} from './nhantriExamOperationsCore.ts';
import {
  fetchTksLibraryViaBindingOrHttp,
  handleNhanTriAdaptiveExamRoutes,
} from './nhantriAdaptiveExamRoutes.ts';
import { handleNhanTriSrsRoutes, recordWrongQuestionsToD1Srs } from './nhantriSrsRoutes.ts';
import { handleNhanTriTksBankRoutes } from './nhantriTksProxyRoutes.ts';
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

  const tksBankResponse = await handleNhanTriTksBankRoutes(ctx);
  if (tksBankResponse) return tksBankResponse;
  const adaptiveResponse = await handleNhanTriAdaptiveExamRoutes(ctx);
  if (adaptiveResponse) return adaptiveResponse;
  const srsResponse = await handleNhanTriSrsRoutes(ctx);
  if (srsResponse) return srsResponse;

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

    const [rows, unsyncedRows] = await Promise.all([
      env.DB.prepare(
        `SELECT * FROM nhantri_exams WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC LIMIT 200`,
      )
        .bind(...params)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        'SELECT exam_id, COUNT(*) AS cnt FROM nhantri_exam_attempts WHERE COALESCE(gradebook_synced, 0) = 0 GROUP BY exam_id',
      ).all<Record<string, unknown>>(),
    ]);
    const unsyncedMap = new Map<string, number>();
    for (const r of unsyncedRows.results || []) {
      unsyncedMap.set(String(r.exam_id || ''), Number(r.cnt || 0));
    }

    let exams = (rows.results || []).map((r) => mapExamRow(r, unsyncedMap.get(String(r.id || '')) || 0));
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
    let baseUrl = sanitizeText(body.baseUrl, 200) || TKS_DEFAULT_BASE_URL;
    let transport: 'SERVICE_BINDING' | 'HTTP' | 'MANUAL_JSON' = 'MANUAL_JSON';
    let rawList: unknown[] = [];

    if (Array.isArray(body.exams)) {
      rawList = body.exams;
    } else {
      try {
        const fetched = await fetchTksLibraryViaBindingOrHttp(env, baseUrl);
        transport = fetched.transport;
        baseUrl = fetched.resolvedBaseUrl;
        const res = fetched.response;
        if (!res.ok) {
          return json(
            {
              error: `Kho đề thuvientks phản hồi HTTP ${res.status}. Bạn có thể xuất file JSON bằng script pull-tks-to-nhantri.mjs và nạp trực tiếp tại đây.`,
            },
            502,
          );
        }
        const payload = (await res.json()) as unknown;
        const pObj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
        const nestedData = pObj?.data && typeof pObj.data === 'object' ? (pObj.data as Record<string, unknown>) : null;
        rawList = Array.isArray(payload)
          ? payload
          : (pObj?.exams as unknown[]) ||
            (pObj?.items as unknown[]) ||
            (nestedData?.items as unknown[]) ||
            (Array.isArray(pObj?.data) ? (pObj.data as unknown[]) : []) ||
            [];
      } catch (err) {
        return json(
          { error: `Không thể kết nối thuvientks: ${err instanceof Error ? err.message : 'Lỗi mạng'}` },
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
    return json({ ok: true, inserted, skipped, processed: inserted + skipped, transport });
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
    const res = json({ ok: true, total: exams.length, exams });
    const headers = new Headers(res.headers);
    headers.set('Cache-Control', 'public, max-age=60, s-maxage=180, stale-while-revalidate=300');
    return new Response(res.body, { status: res.status, headers });
  }

  // 4. Student: GET /api/nhantri/student/test-exams (with access_state, attempts_used, can_start)
  if (method === 'GET' && pathname === '/api/nhantri/student/test-exams') {
    const className = sanitizeText(url.searchParams.get('class_name'), 60);
    const studentId = sanitizeText(
      url.searchParams.get('student_id') || user?.linkedStudentId || user?.id || '',
      80,
    );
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

    const attemptsByExam = new Map<string, number>();
    if (studentId && exams.length > 0) {
      const attRows = await env.DB.prepare(
        'SELECT exam_id, COUNT(*) AS cnt FROM nhantri_exam_attempts WHERE student_id = ? GROUP BY exam_id',
      )
        .bind(studentId)
        .all<Record<string, unknown>>();
      for (const r of attRows.results || []) {
        attemptsByExam.set(String(r.exam_id || ''), Number(r.cnt || 0));
      }
    }

    const nowMs = Date.now();
    const decorated = exams.map((ex) => {
      const used = attemptsByExam.get(ex.id) || 0;
      const item = decorateStudentTestExam(ex, used, nowMs);
      return isStaff ? { ...item, canStart: true } : item;
    });
    return json({ ok: true, total: decorated.length, exams: decorated });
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
        ? sanitizePositiveInt(body.duration_minutes ?? body.durationMinutes, current.durationMinutes, 5, 240)
        : current.durationMinutes;
    const openAt =
      body.open_at !== undefined || body.openAt !== undefined
        ? sanitizeIsoDateTime(body.open_at ?? body.openAt)
        : current.openAt;
    const closeAt =
      body.close_at !== undefined || body.closeAt !== undefined
        ? sanitizeIsoDateTime(body.close_at ?? body.closeAt)
        : current.closeAt;
    const maxAttempts =
      body.max_attempts !== undefined || body.maxAttempts !== undefined
        ? sanitizePositiveInt(body.max_attempts ?? body.maxAttempts, current.maxAttempts, 1, 20)
        : current.maxAttempts;
    const tabSwitchLimit =
      body.tab_switch_limit !== undefined || body.tabSwitchLimit !== undefined
        ? sanitizePositiveInt(body.tab_switch_limit ?? body.tabSwitchLimit, current.tabSwitchLimit, 0, 20)
        : current.tabSwitchLimit;
    const now = new Date().toISOString();

    await env.DB.prepare(
      'UPDATE nhantri_exams SET custom_title = ?, usage_mode = ?, visibility = ?, assigned_classes_json = ?, teacher_note = ?, show_ai_solution = ?, duration_minutes = ?, open_at = ?, close_at = ?, max_attempts = ?, tab_switch_limit = ?, updated_at = ? WHERE id = ?',
    )
      .bind(
        customTitle || null,
        usageMode,
        visibility,
        JSON.stringify(assignedClasses),
        teacherNote || null,
        showAiSolution ? 1 : 0,
        durationMinutes,
        openAt || null,
        closeAt || null,
        maxAttempts,
        tabSwitchLimit,
        now,
        examId,
      )
      .run();

    const updated = await env.DB.prepare('SELECT * FROM nhantri_exams WHERE id = ?')
      .bind(examId)
      .first<Record<string, unknown>>();
    const unsyncedCnt = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM nhantri_exam_attempts WHERE exam_id = ? AND COALESCE(gradebook_synced, 0) = 0',
    )
      .bind(examId)
      .first<{ cnt: number }>();
    return json({ ok: true, exam: updated ? mapExamRow(updated, Number(unsyncedCnt?.cnt || 0)) : current });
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

  // 7. Teacher / Admin: POST /api/nhantri/exams/:id/sync-to-gradebook
  const syncMatch = pathname.match(/^\/api\/nhantri\/exams\/([^/]+)\/sync-to-gradebook$/);
  if (method === 'POST' && syncMatch) {
    const denied = requireRole(NHANTRI_EXAM_CURATOR_ROLES);
    if (denied) return denied;

    const examId = decodeURIComponent(syncMatch[1]);
    const examRow = await env.DB.prepare('SELECT * FROM nhantri_exams WHERE id = ?')
      .bind(examId)
      .first<Record<string, unknown>>();
    if (!examRow) return json({ error: 'Không tìm thấy đề thi để chốt điểm.' }, 404);

    const exam = mapExamRow(examRow);
    const unsyncedRows = await env.DB.prepare(
      'SELECT * FROM nhantri_exam_attempts WHERE exam_id = ? AND COALESCE(gradebook_synced, 0) = 0 ORDER BY submitted_at ASC LIMIT 200',
    )
      .bind(examId)
      .all<Record<string, unknown>>();
    const unsyncedAttempts = (unsyncedRows.results || []).map(mapAttemptRow);
    if (unsyncedAttempts.length === 0) {
      return json({
        ok: true,
        syncedCount: 0,
        interventionCount: 0,
        brightCandidates: [],
        syncedAt: exam.syncedToGradebookAt || new Date().toISOString(),
      });
    }

    const nowIso = new Date().toISOString();
    const selected = selectAttemptsForGradebookSync(exam, unsyncedAttempts);
    const artifacts = buildSyncToGradebookArtifacts({
      exam,
      selectedAttempts: selected,
      actorName: user?.name || user?.email || 'TEACHER',
      nowIso,
    });

    await persistGradebookSyncToD1(env, examId, artifacts, nowIso);

    return json({
      ok: true,
      syncedCount: artifacts.practiceScoreRows.length,
      interventionCount: artifacts.interventionRows.length,
      brightCandidates: artifacts.brightCandidates,
      syncedAt: nowIso,
    });
  }

  // 8. Student / Public: POST /api/nhantri/exams/:id/submit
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
    const studentId = sanitizeText(body.studentId || user?.linkedStudentId || user?.id || 'guest', 80) || 'guest';
    if (exam.usageMode === 'test' && !isStaff) {
      const accessState = evaluateTestAccessState(exam);
      if (accessState === 'upcoming') return json({ error: 'Bài kiểm thử chưa đến giờ mở.' }, 403);
      if (accessState === 'closed') return json({ error: 'Bài kiểm thử đã hết hạn nộp.' }, 403);
      const usedRow = await env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM nhantri_exam_attempts WHERE exam_id = ? AND student_id = ?',
      )
        .bind(exam.id, studentId)
        .first<{ cnt: number }>();
      if (Number(usedRow?.cnt || 0) >= exam.maxAttempts) {
        return json({ error: `Em đã sử dụng hết ${exam.maxAttempts} lượt làm bài kiểm thử này.` }, 403);
      }
    }

    const answers =
      body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};
    const studentName = sanitizeText(body.studentName || user?.name || 'Học sinh Nhân Trí', 120);
    const className = sanitizeText(body.className || body.class_name || '', 60);
    const tabSwitchCount = sanitizePositiveInt(body.tab_switch_count ?? body.tabSwitchCount, 0, 0, 999);
    const grading = gradeNhanTriExamAttempt(exam, answers, exam.showAiSolution);
    const attemptId = `nt_att_${crypto.randomUUID().slice(0, 12)}`;
    const submittedAt = new Date().toISOString();

    await env.DB.prepare(
      'INSERT INTO nhantri_exam_attempts (id, exam_id, student_id, student_name, class_name, mode, answers_json, auto_score, tab_switch_count, weak_topics_json, gradebook_synced, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)',
    )
      .bind(
        attemptId,
        exam.id,
        studentId,
        studentName,
        className || null,
        exam.usageMode,
        JSON.stringify(answers),
        grading.autoScore,
        tabSwitchCount,
        JSON.stringify(grading.weakTopics),
        submittedAt,
      )
      .run();
    await recordWrongQuestionsToD1Srs(env, { studentId, exam, breakdown: grading.breakdown, nowIso: submittedAt });

    return json({
      ok: true,
      attemptId,
      examId: exam.id,
      mode: exam.usageMode,
      showAiSolution: exam.showAiSolution,
      autoScore: grading.autoScore,
      correctCount: grading.correctCount,
      totalGradable: grading.totalGradable,
      earnedRaw: grading.earnedRaw,
      maxRaw: grading.maxRaw,
      tabSwitchCount,
      weakTopics: grading.weakTopics,
      breakdown: exam.showAiSolution ? grading.breakdown : [],
      submittedAt,
    });
  }

  return null;
}
