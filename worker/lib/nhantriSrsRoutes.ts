import {
  NHANTRI_EXAM_CURATOR_ROLES,
  sanitizeText,
  type NhanTriCuratedExam,
  type NhanTriExamQuestion,
  type NhanTriGradeBreakdownItem,
} from './nhantriExamCore.ts';
import type { NhanTriExamRouteContext } from './nhantriExamRoutes.ts';
import {
  buildClassTopicHeatmap,
  computeNextSrsState,
  extractWrongQuestionsFromGrading,
  gradeSrsReviewAnswer,
  stripSrsSnapshotForStudent,
  type SrsMistakeRecord,
} from './nhantriSrsCore.ts';
import type { WorkerEnv } from './types.ts';
import {
  completeMicroRemedialTaskAndCloseLoop,
  evaluateStudentRemedialTriggers,
  shouldAutoCloseRemedialOnSrs,
  shouldTriggerSrsRemedial,
} from './closedLoopPedagogyCore.ts';

function parseSnapshotSafe(raw: unknown): NhanTriExamQuestion | null {
  try {
    if (typeof raw === 'string' && raw.trim()) {
      const parsed = JSON.parse(raw) as NhanTriExamQuestion;
      if (parsed && typeof parsed === 'object' && parsed.id) return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function mapSrsRow(row: Record<string, unknown>): SrsMistakeRecord {
  return {
    id: String(row.id || ''),
    student_id: String(row.student_id || ''),
    question_id: String(row.question_id || ''),
    exam_id: String(row.exam_id || ''),
    topic: String(row.topic || 'Tổng hợp'),
    question_snapshot_json: String(row.question_snapshot_json || '{}'),
    box_level: Number(row.box_level || 1),
    wrong_count: Number(row.wrong_count || 1),
    correct_streak: Number(row.correct_streak || 0),
    next_review_at: String(row.next_review_at || ''),
    mastered: Number(row.mastered || 0) ? 1 : 0,
    last_reviewed_at: String(row.last_reviewed_at || ''),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  };
}

export async function recordWrongQuestionsToD1Srs(
  env: WorkerEnv,
  params: {
    studentId: string;
    exam: NhanTriCuratedExam;
    breakdown: NhanTriGradeBreakdownItem[];
    nowIso?: string;
  },
): Promise<number> {
  if (!env.DB) return 0;
  const studentId = sanitizeText(params.studentId, 80);
  if (!studentId || studentId === 'guest') return 0;
  const wrongItems = extractWrongQuestionsFromGrading(params.exam, params.breakdown);
  if (wrongItems.length === 0) return 0;
  const nowIso = params.nowIso || new Date().toISOString();
  let recorded = 0;

  for (const item of wrongItems) {
    const existingRow = await env.DB.prepare(
      'SELECT id, box_level, wrong_count, correct_streak FROM nhantri_srs_mistakes WHERE student_id = ? AND question_id = ?',
    )
      .bind(studentId, item.questionId)
      .first<Record<string, unknown>>();

    const nextState = computeNextSrsState(
      existingRow
        ? {
            box_level: Number(existingRow.box_level || 1),
            wrong_count: Number(existingRow.wrong_count || 0),
            correct_streak: Number(existingRow.correct_streak || 0),
          }
        : null,
      false,
      nowIso,
    );
    const snapshotJson = JSON.stringify(item.snapshot);

    if (existingRow?.id) {
      await env.DB.prepare(
        'UPDATE nhantri_srs_mistakes SET exam_id = ?, topic = ?, question_snapshot_json = ?, box_level = ?, wrong_count = ?, correct_streak = ?, next_review_at = ?, mastered = ?, last_reviewed_at = ?, updated_at = ? WHERE id = ?',
      )
        .bind(
          item.examId,
          item.topic,
          snapshotJson,
          nextState.box_level,
          nextState.wrong_count,
          nextState.correct_streak,
          nextState.next_review_at,
          nextState.mastered,
          nowIso,
          nowIso,
          String(existingRow.id),
        )
        .run();
    } else {
      const id = `srs_${crypto.randomUUID().slice(0, 12)}`;
      await env.DB.prepare(
        'INSERT INTO nhantri_srs_mistakes (id, student_id, question_id, exam_id, topic, question_snapshot_json, box_level, wrong_count, correct_streak, next_review_at, mastered, last_reviewed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(
          id,
          studentId,
          item.questionId,
          item.examId,
          item.topic,
          snapshotJson,
          nextState.box_level,
          nextState.wrong_count,
          nextState.correct_streak,
          nextState.next_review_at,
          nextState.mastered,
          nowIso,
          nowIso,
          nowIso,
        )
        .run();
    }
    if (shouldTriggerSrsRemedial(nextState.wrong_count, nextState.mastered)) {
      try {
        await evaluateStudentRemedialTriggers(env, {
          studentId,
          subject: params.exam.subject || 'Toán',
          topic: item.topic,
          srsWrongCount: nextState.wrong_count,
          srsMastered: nextState.mastered,
          triggerSource: 'SRS_MISTAKE',
          sourceRefId: item.questionId,
          nowIso,
        });
      } catch {
        // Non-blocking closed-loop trigger
      }
    }
    recorded += 1;
  }

  return recorded;
}

function resolveAuthorizedStudentId(
  ctx: NhanTriExamRouteContext,
  requestedRaw: unknown,
): { studentId: string; errorResponse: Response | null } {
  const { user, json } = ctx;
  const requested = sanitizeText(requestedRaw, 80);
  const isStaff = Boolean(user && NHANTRI_EXAM_CURATOR_ROLES.includes(user.role));
  if (isStaff) {
    return { studentId: requested || sanitizeText(user?.linkedStudentId || '', 80), errorResponse: null };
  }
  const linked = sanitizeText(user?.linkedStudentId || '', 80);
  if (linked && requested && requested !== linked) {
    return { studentId: '', errorResponse: json({ error: 'Không có quyền xem sổ câu sai của học sinh khác.' }, 403) };
  }
  return { studentId: requested || linked, errorResponse: null };
}

export async function handleNhanTriSrsRoutes(ctx: NhanTriExamRouteContext): Promise<Response | null> {
  const { method, pathname, url, env, requireRole, readJson, json } = ctx;
  if (!env.DB) return null;

  if (method === 'GET' && pathname === '/api/nhantri/student/srs-due') {
    const authCheck = resolveAuthorizedStudentId(ctx, url.searchParams.get('student_id') || url.searchParams.get('studentId'));
    if (authCheck.errorResponse) return authCheck.errorResponse;
    const studentId = authCheck.studentId;
    if (!studentId || studentId === 'guest') {
      return json({ ok: true, studentId: '', items: [], dueToday: 0, upcomingCount: 0, masteredCount: 0, nextReviewAt: '' });
    }

    const rawLimit = Number(url.searchParams.get('limit') || 5);
    const limit = Math.max(1, Math.min(10, Number.isFinite(rawLimit) ? Math.round(rawLimit) : 5));
    const includeUpcoming = url.searchParams.get('include_upcoming') === '1';
    const nowIso = new Date().toISOString();

    const rows = includeUpcoming
      ? await env.DB.prepare(
          'SELECT * FROM nhantri_srs_mistakes WHERE student_id = ? AND mastered = 0 ORDER BY next_review_at ASC, wrong_count DESC LIMIT ?',
        )
          .bind(studentId, limit)
          .all<Record<string, unknown>>()
      : await env.DB.prepare(
          'SELECT * FROM nhantri_srs_mistakes WHERE student_id = ? AND mastered = 0 AND next_review_at <= ? ORDER BY next_review_at ASC, wrong_count DESC LIMIT ?',
        )
          .bind(studentId, nowIso, limit)
          .all<Record<string, unknown>>();

    const summaryRow = await env.DB.prepare(
      'SELECT SUM(CASE WHEN mastered = 0 AND next_review_at <= ? THEN 1 ELSE 0 END) AS due_today, SUM(CASE WHEN mastered = 0 THEN 1 ELSE 0 END) AS total_active, SUM(CASE WHEN mastered = 1 THEN 1 ELSE 0 END) AS mastered_count, MIN(CASE WHEN mastered = 0 THEN next_review_at ELSE NULL END) AS next_review_at FROM nhantri_srs_mistakes WHERE student_id = ?',
    )
      .bind(nowIso, studentId)
      .first<Record<string, unknown>>();

    const items = (rows.results || [])
      .map(mapSrsRow)
      .map((rec) => {
        const snapshot = parseSnapshotSafe(rec.question_snapshot_json);
        if (!snapshot) return null;
        return {
          id: rec.id,
          questionId: rec.question_id,
          examId: rec.exam_id,
          topic: rec.topic,
          boxLevel: rec.box_level,
          wrongCount: rec.wrong_count,
          correctStreak: rec.correct_streak,
          nextReviewAt: rec.next_review_at,
          isDue: rec.next_review_at <= nowIso,
          question: stripSrsSnapshotForStudent(snapshot),
        };
      })
      .filter(Boolean);

    const dueToday = Number(summaryRow?.due_today || 0);
    const totalActive = Number(summaryRow?.total_active || 0);
    return json({
      ok: true,
      studentId,
      items,
      dueToday,
      upcomingCount: Math.max(0, totalActive - dueToday),
      totalActive,
      masteredCount: Number(summaryRow?.mastered_count || 0),
      nextReviewAt: String(summaryRow?.next_review_at || ''),
    });
  }

  if (method === 'POST' && pathname === '/api/nhantri/student/srs-review') {
    const body = await readJson(ctx.request);
    const authCheck = resolveAuthorizedStudentId(ctx, body.student_id || body.studentId);
    if (authCheck.errorResponse) return authCheck.errorResponse;
    const studentId = authCheck.studentId;
    const questionId = sanitizeText(body.question_id || body.questionId, 80);
    if (!studentId || !questionId) {
      return json({ error: 'Thiếu mã học sinh hoặc mã câu hỏi cần ôn tập.' }, 400);
    }

    const row = await env.DB.prepare(
      'SELECT * FROM nhantri_srs_mistakes WHERE student_id = ? AND question_id = ?',
    )
      .bind(studentId, questionId)
      .first<Record<string, unknown>>();
    if (!row) {
      return json({ error: 'Không tìm thấy câu hỏi trong sổ câu sai của học sinh.' }, 404);
    }

    const rec = mapSrsRow(row);
    const snapshot = parseSnapshotSafe(rec.question_snapshot_json);
    if (!snapshot) {
      return json({ error: 'Dữ liệu câu hỏi ôn tập bị hỏng.' }, 500);
    }

    const graded = gradeSrsReviewAnswer(snapshot, body.answer);
    const nowIso = new Date().toISOString();
    const nextState = computeNextSrsState(rec, graded.isCorrect, nowIso);

    await env.DB.prepare(
      'UPDATE nhantri_srs_mistakes SET box_level = ?, wrong_count = ?, correct_streak = ?, next_review_at = ?, mastered = ?, last_reviewed_at = ?, updated_at = ? WHERE id = ?',
    )
      .bind(
        nextState.box_level,
        nextState.wrong_count,
        nextState.correct_streak,
        nextState.next_review_at,
        nextState.mastered,
        nowIso,
        nowIso,
        rec.id,
      )
      .run();

    let closedLoop: {
      closedTaskIds: string[];
      resolvedInterventionIds: string[];
      progressCardReady: boolean;
      zaloText: string;
    } | null = null;
    if (shouldAutoCloseRemedialOnSrs(nextState.box_level, nextState.mastered)) {
      try {
        closedLoop = await completeMicroRemedialTaskAndCloseLoop(env, {
          studentId,
          topic: rec.topic,
          boxLevel: nextState.box_level,
          nowIso,
        });
      } catch {
        closedLoop = null;
      }
    }

    return json({
      ok: true,
      questionId: rec.question_id,
      topic: rec.topic,
      isCorrect: graded.isCorrect,
      boxLevel: nextState.box_level,
      wrongCount: nextState.wrong_count,
      correctStreak: nextState.correct_streak,
      mastered: Boolean(nextState.mastered),
      nextReviewAt: nextState.next_review_at,
      correctAnswer: graded.correctAnswer,
      explanation: graded.explanation,
      closedLoop,
    });
  }

  if (method === 'GET' && pathname === '/api/nhantri/student/srs-summary') {
    const authCheck = resolveAuthorizedStudentId(ctx, url.searchParams.get('student_id') || url.searchParams.get('studentId'));
    if (authCheck.errorResponse) return authCheck.errorResponse;
    const studentId = authCheck.studentId;
    if (!studentId || studentId === 'guest') {
      return json({ ok: true, studentId: '', dueToday: 0, totalActive: 0, masteredCount: 0, nextReviewAt: '' });
    }
    const nowIso = new Date().toISOString();
    const row = await env.DB.prepare(
      'SELECT SUM(CASE WHEN mastered = 0 AND next_review_at <= ? THEN 1 ELSE 0 END) AS due_today, SUM(CASE WHEN mastered = 0 THEN 1 ELSE 0 END) AS total_active, SUM(CASE WHEN mastered = 1 THEN 1 ELSE 0 END) AS mastered_count, MIN(CASE WHEN mastered = 0 THEN next_review_at ELSE NULL END) AS next_review_at FROM nhantri_srs_mistakes WHERE student_id = ?',
    )
      .bind(nowIso, studentId)
      .first<Record<string, unknown>>();
    return json({
      ok: true,
      studentId,
      dueToday: Number(row?.due_today || 0),
      totalActive: Number(row?.total_active || 0),
      masteredCount: Number(row?.mastered_count || 0),
      nextReviewAt: String(row?.next_review_at || ''),
    });
  }

  const heatmapMatch = pathname.match(/^\/api\/nhantri\/exams\/([^/]+)\/heatmap$/);
  if (method === 'GET' && heatmapMatch) {
    const denied = requireRole(NHANTRI_EXAM_CURATOR_ROLES);
    if (denied) return denied;
    const examId = decodeURIComponent(heatmapMatch[1]);
    const examRow = await env.DB.prepare('SELECT id, title, custom_title, subject, grade FROM nhantri_exams WHERE id = ?')
      .bind(examId)
      .first<Record<string, unknown>>();
    if (!examRow) return json({ error: 'Không tìm thấy đề thi để phân tích bản đồ nhiệt.' }, 404);

    const attemptRows = await env.DB.prepare(
      'SELECT id, student_id, student_name, auto_score, weak_topics_json FROM nhantri_exam_attempts WHERE exam_id = ? ORDER BY submitted_at DESC LIMIT 300',
    )
      .bind(examId)
      .all<Record<string, unknown>>();

    const summary = buildClassTopicHeatmap(attemptRows.results || []);
    return json({
      ok: true,
      examId,
      examTitle: String(examRow.custom_title || examRow.title || examId),
      subject: String(examRow.subject || 'toan'),
      grade: Number(examRow.grade || 12),
      totalAttempts: summary.totalAttempts,
      topics: summary.topics,
      topicStats: summary.topics,
      weakStudentGroups: summary.weakStudentGroups,
    });
  }

  return null;
}
