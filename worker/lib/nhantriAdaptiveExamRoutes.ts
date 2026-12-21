import {
  buildPublicMiniExamPayload,
  buildRemedialExamFromAttempt,
  buildStudentRemedialSuggestions,
  checkPublicMiniExamAnswers,
} from './nhantriAdaptiveExamCore.ts';
import {
  NHANTRI_EXAM_CURATOR_ROLES,
  sanitizeText,
  TKS_DEFAULT_BASE_URL,
} from './nhantriExamCore.ts';
import { insertExamIgnore, mapAttemptRow, mapExamRow } from './nhantriExamD1Store.ts';
import { sanitizePositiveInt } from './nhantriExamOperationsCore.ts';
import type { NhanTriExamRouteContext } from './nhantriExamRoutes.ts';
import type { WorkerEnv } from './types.ts';

function sanitizeTrustedTksBaseUrl(rawBaseUrl?: string): string {
  const candidate = sanitizeText(rawBaseUrl, 200);
  if (!candidate) return TKS_DEFAULT_BASE_URL;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (host === 'thuvientks.quocduy240.workers.dev') {
      return TKS_DEFAULT_BASE_URL;
    }
    const isTrustedHost =
      host === 'thuvien.toankhaisang.app' ||
      host.endsWith('.toankhaisang.app') ||
      host.endsWith('.thuvientks.vn') ||
      host === 'thuvientks.vn';
    if (parsed.protocol === 'https:' && isTrustedHost) {
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    }
  } catch {
    return TKS_DEFAULT_BASE_URL;
  }
  return TKS_DEFAULT_BASE_URL;
}

export async function fetchTksLibraryViaBindingOrHttp(
  env: WorkerEnv,
  rawBaseUrl?: string,
): Promise<{ response: Response; transport: 'SERVICE_BINDING' | 'HTTP'; resolvedBaseUrl: string }> {
  const resolvedBaseUrl = sanitizeTrustedTksBaseUrl(rawBaseUrl);
  const candidatePaths = ['/api/cf/library/export', '/api/exams?limit=50&page=1'];

  if (env.TKS_WORKER && typeof env.TKS_WORKER.fetch === 'function') {
    for (const p of candidatePaths) {
      try {
        const boundRes = await env.TKS_WORKER.fetch(`https://tks.internal${p}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (boundRes.ok) {
          return { response: boundRes, transport: 'SERVICE_BINDING', resolvedBaseUrl };
        }
      } catch {
        // try next path or HTTP fallback
      }
    }
  }

  let lastRes: Response | null = null;
  for (const p of candidatePaths) {
    const httpRes = await fetch(`${resolvedBaseUrl}${p}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (httpRes.ok) {
      return { response: httpRes, transport: 'HTTP', resolvedBaseUrl };
    }
    lastRes = httpRes;
  }
  return {
    response: lastRes || new Response(JSON.stringify({ error: 'Upstream unavailable' }), { status: 502 }),
    transport: 'HTTP',
    resolvedBaseUrl,
  };
}

export async function handleNhanTriAdaptiveExamRoutes(
  ctx: NhanTriExamRouteContext,
): Promise<Response | null> {
  const { method, pathname, url, env, user, readJson, json } = ctx;
  if (!env.DB) return null;

  // 1. POST /api/nhantri/exams/generate-remedial
  if (method === 'POST' && pathname === '/api/nhantri/exams/generate-remedial') {
    const body = await readJson(ctx.request);
    const attemptId = sanitizeText(body.attempt_id ?? body.attemptId, 100);
    const bodyStudentId = sanitizeText(body.student_id ?? body.studentId, 80);
    const targetCount = sanitizePositiveInt(body.target_count ?? body.targetCount, 10, 3, 20);
    if (!attemptId) {
      return json({ error: 'Thiếu mã bài nộp (attempt_id) để tạo đề ôn bù lỗ hổng.' }, 400);
    }

    const attRow = await env.DB.prepare('SELECT * FROM nhantri_exam_attempts WHERE id = ?')
      .bind(attemptId)
      .first<Record<string, unknown>>();
    if (!attRow) return json({ error: 'Không tìm thấy bài nộp tương ứng.' }, 404);
    const attempt = mapAttemptRow(attRow);

    const isStaff = Boolean(user && NHANTRI_EXAM_CURATOR_ROLES.includes(user.role));
    const callerStudentId = user?.linkedStudentId || user?.id || bodyStudentId;
    if (!isStaff) {
      if (attempt.mode !== 'practice') {
        return json({ error: 'Chỉ giáo viên mới được sinh đề bù trực tiếp từ bài Kiểm thử.' }, 403);
      }
      if (attempt.studentId && callerStudentId && attempt.studentId !== callerStudentId) {
        return json({ error: 'Không có quyền truy cập bài nộp của học sinh khác.' }, 403);
      }
    }

    const sourceRow = await env.DB.prepare('SELECT * FROM nhantri_exams WHERE id = ?')
      .bind(attempt.examId)
      .first<Record<string, unknown>>();
    if (!sourceRow) return json({ error: 'Không tìm thấy đề gốc của bài nộp này.' }, 404);
    const sourceExam = mapExamRow(sourceRow);

    const poolRows = await env.DB.prepare(
      "SELECT * FROM nhantri_exams WHERE LOWER(subject) = ? AND source_system != 'nhantri_adaptive' ORDER BY updated_at DESC LIMIT 60",
    )
      .bind(sourceExam.subject.toLowerCase())
      .all<Record<string, unknown>>();
    const candidateExams = (poolRows.results || []).map((r) => mapExamRow(r));

    const built = buildRemedialExamFromAttempt({
      attempt,
      sourceExam,
      candidateExams,
      targetCount,
    });
    if (built.exam.totalQuestions === 0) {
      return json(
        { error: 'Kho đề hiện chưa có đủ câu hỏi cùng chuyên đề khác với các câu đã sai để ghép đề bù.' },
        400,
      );
    }

    await insertExamIgnore(env, built.exam);
    return json({
      ok: true,
      exam_id: built.exam.id,
      title: built.exam.customTitle || built.exam.title,
      weak_topics: built.weakTopics,
      total_questions: built.exam.totalQuestions,
      duration_minutes: built.exam.durationMinutes,
      exam: built.exam,
    });
  }

  // 2. GET /api/nhantri/student/remedial-suggestions?student_id=...
  if (method === 'GET' && pathname === '/api/nhantri/student/remedial-suggestions') {
    const isStaff = Boolean(user && NHANTRI_EXAM_CURATOR_ROLES.includes(user.role));
    const requestedId = sanitizeText(url.searchParams.get('student_id'), 80);
    const studentId = isStaff
      ? requestedId || user?.linkedStudentId || user?.id || ''
      : user?.linkedStudentId || user?.id || requestedId;

    if (!studentId) {
      return json({
        ok: true,
        studentId: '',
        totalAttemptsAnalyzed: 0,
        latestAttemptId: '',
        latestExamId: '',
        weakTopics: [],
      });
    }

    const attRows = await env.DB.prepare(
      'SELECT * FROM nhantri_exam_attempts WHERE student_id = ? ORDER BY submitted_at DESC LIMIT 20',
    )
      .bind(studentId)
      .all<Record<string, unknown>>();
    const attempts = (attRows.results || []).map(mapAttemptRow);
    const payload = buildStudentRemedialSuggestions(studentId, attempts);
    return json({ ok: true, ...payload });
  }

  // 3. Public SEO Mini-Exam: GET /api/nhantri/public/mini-exam/:examId?limit=5
  const miniGetMatch = pathname.match(/^\/api\/nhantri\/public\/mini-exam\/([^/]+)$/);
  if (method === 'GET' && miniGetMatch) {
    const examId = decodeURIComponent(miniGetMatch[1]);
    const limit = sanitizePositiveInt(url.searchParams.get('limit'), 5, 1, 10);
    const row = await env.DB.prepare(
      "SELECT * FROM nhantri_exams WHERE id = ? AND visibility = 'published' AND usage_mode = 'practice'",
    )
      .bind(examId)
      .first<Record<string, unknown>>();
    if (!row) {
      return json({ error: 'Không tìm thấy bài chẩn đoán nhanh công khai phù hợp.' }, 404);
    }
    const exam = mapExamRow(row);
    const payload = buildPublicMiniExamPayload(exam, limit);
    const res = json({ ok: true, ...payload });
    const cachedHeaders = new Headers(res.headers);
    cachedHeaders.set('Cache-Control', 'public, max-age=180, s-maxage=600, stale-while-revalidate=900');
    return new Response(res.body, { status: res.status, headers: cachedHeaders });
  }

  // 4. Public SEO Mini-Exam Check: POST /api/nhantri/public/mini-exam/:examId/check
  const miniCheckMatch = pathname.match(/^\/api\/nhantri\/public\/mini-exam\/([^/]+)\/check$/);
  if (method === 'POST' && miniCheckMatch) {
    const examId = decodeURIComponent(miniCheckMatch[1]);
    const body = await readJson(ctx.request);
    const limit = sanitizePositiveInt(body.limit ?? url.searchParams.get('limit'), 5, 1, 10);
    const rawAnswers = body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};
    const answers: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawAnswers).slice(0, 20)) {
      answers[sanitizeText(k, 80)] = sanitizeText(v, 40);
    }

    const row = await env.DB.prepare(
      "SELECT * FROM nhantri_exams WHERE id = ? AND visibility = 'published' AND usage_mode = 'practice'",
    )
      .bind(examId)
      .first<Record<string, unknown>>();
    if (!row) {
      return json({ error: 'Không tìm thấy bài chẩn đoán nhanh để chấm điểm.' }, 404);
    }
    const exam = mapExamRow(row);
    const checked = checkPublicMiniExamAnswers(exam, answers, limit);
    return json({ ok: true, ...checked });
  }

  return null;
}
