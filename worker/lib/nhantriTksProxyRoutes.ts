import {
  normalizeImportedTksExam,
  rewriteLegacyTksOrigin,
  sanitizeText,
  TKS_DEFAULT_BASE_URL,
  type NhanTriCuratedExam,
} from './nhantriExamCore.ts';
import { mapExamRow } from './nhantriExamD1Store.ts';
import { sanitizePositiveInt } from './nhantriExamOperationsCore.ts';
import type { NhanTriExamRouteContext } from './nhantriExamRoutes.ts';
import { SECURITY_HEADERS } from './security.ts';
import type { WorkerEnv } from './types.ts';

const SUBJECT_LABELS: Record<string, string> = {
  toan: 'Toán học',
  van: 'Ngữ văn',
  anh: 'Tiếng Anh',
  khtn: 'Khoa học Tự nhiên',
  ly: 'Vật lí',
  hoa: 'Hóa học',
  sinh: 'Sinh học',
  su_dia: 'Lịch sử & Địa lí',
  tin: 'Tin học',
  dgnl: 'Đánh giá Năng lực',
};

const KV_PREFIX = 'nhantri_tks_bank_v4:';

function cachedPublicJson(data: unknown, maxAge = 120, sMaxAge = 300): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=600`,
      ...SECURITY_HEADERS,
    },
  });
}

async function fetchUpstreamTksPath(env: WorkerEnv, path: string): Promise<Response | null> {
  if (env.TKS_WORKER && typeof env.TKS_WORKER.fetch === 'function') {
    try {
      const bound = await env.TKS_WORKER.fetch(`https://tks.internal${path}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (bound.ok) return bound;
    } catch {
      // fall back to public HTTPS worker URL below
    }
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${TKS_DEFAULT_BASE_URL}${path}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      return res.ok ? res : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

function isPdfOrExternalUrl(url: string): boolean {
  return /\.pdf(\?|$)/i.test(url) || /toanmath\.com/i.test(url);
}

function countStructuredQuestions(exam: NhanTriCuratedExam): number {
  return (
    exam.sections.part1_mcq.length +
    exam.sections.part2_true_false.length +
    exam.sections.part3_short_answer.length +
    exam.sections.other.length
  );
}

function hasInteractiveQuestions(exam: NhanTriCuratedExam): boolean {
  const all = [
    ...exam.sections.part1_mcq,
    ...exam.sections.part2_true_false,
    ...exam.sections.part3_short_answer,
    ...exam.sections.other,
  ];
  return all.length > 0 && all.some((q) => !q.id.startsWith('bp_'));
}

export function formatExamSummaryForBankList(row: Record<string, unknown>): Record<string, unknown> {
  const subject = String(row.subject || 'toan').toLowerCase();
  const embedRoomUrl = rewriteLegacyTksOrigin(row.embed_room_url || '');
  const teacherNote = String(row.teacher_note || '');
  const isInteractive = Number(row.is_interactive || 0) === 1;
  return {
    id: String(row.id || ''),
    source: 'nhantri',
    sourceSystem: String(row.source_system || 'thuvientks_migrated'),
    sourceExamId: String(row.source_exam_id || row.id || ''),
    accessCode: String(row.access_code || ''),
    contentHash: String(row.content_hash || ''),
    title: String(row.custom_title || row.title || ''),
    subject,
    subjectLabel: SUBJECT_LABELS[subject] || subject.toUpperCase(),
    grade: Number(row.grade || 12),
    difficulty: teacherNote.includes('Nâng cao') ? 'Nâng cao' : 'Chuẩn BGD 2025',
    teacherNote,
    durationMinutes: Number(row.duration_minutes || 90),
    totalQuestions: Number(row.total_questions || 0),
    hasAiSolutions: Number(row.show_ai_solution ?? 1) !== 0,
    isNativeInteractive: isInteractive,
    pdfUrl: isPdfOrExternalUrl(embedRoomUrl) ? embedRoomUrl : '',
    embedRoomUrl,
    syncedAt: String(row.synced_at || row.updated_at || ''),
  };
}

export function formatExamForTksBankResponse(exam: NhanTriCuratedExam, includeSections = true): Record<string, unknown> {
  const interactive = hasInteractiveQuestions(exam);
  const embedRoomUrl = rewriteLegacyTksOrigin(exam.embedRoomUrl);
  const pdfUrl = isPdfOrExternalUrl(embedRoomUrl) ? embedRoomUrl : '';
  const base: Record<string, unknown> = {
    id: exam.id,
    source: 'nhantri',
    sourceSystem: exam.sourceSystem,
    sourceExamId: exam.sourceExamId || exam.id,
    accessCode: exam.accessCode,
    contentHash: exam.contentHash,
    title: exam.customTitle || exam.title,
    subject: exam.subject,
    subjectLabel: SUBJECT_LABELS[exam.subject] || exam.subject.toUpperCase(),
    grade: exam.grade,
    difficulty: exam.teacherNote?.includes('Nâng cao') ? 'Nâng cao' : 'Chuẩn BGD 2025',
    teacherNote: exam.teacherNote || '',
    durationMinutes: exam.durationMinutes,
    totalQuestions: Math.max(exam.totalQuestions, countStructuredQuestions(exam)),
    hasAiSolutions: exam.showAiSolution,
    isNativeInteractive: interactive,
    pdfUrl,
    embedRoomUrl,
    syncedAt: exam.syncedAt,
  };
  if (includeSections) {
    base.sections = interactive
      ? {
          part1_mcq: exam.sections.part1_mcq.map((q) => ({ ...q, correctAnswer: undefined, explanation: undefined })),
          part2_true_false: exam.sections.part2_true_false.map((q) => ({ ...q, correctAnswer: undefined, explanation: undefined })),
          part3_short_answer: exam.sections.part3_short_answer.map((q) => ({ ...q, correctAnswer: undefined, explanation: undefined })),
          other: exam.sections.other.map((q) => ({ ...q, correctAnswer: undefined, explanation: undefined })),
        }
      : exam.sections;
  }
  return base;
}

async function fetchUpstreamFallbackExams(env: WorkerEnv, limit: number): Promise<{ exams: NhanTriCuratedExam[]; total: number }> {
  const cacheKey = `${KV_PREFIX}upstream_list_${limit}`;
  if (env.NHANTRI_KV) {
    try {
      const cached = await env.NHANTRI_KV.get(cacheKey);
      if (cached) return JSON.parse(cached) as { exams: NhanTriCuratedExam[]; total: number };
    } catch {
      // ignore KV parse errors
    }
  }
  const res = await fetchUpstreamTksPath(env, `/api/exams?limit=${Math.min(50, limit)}&page=1`);
  if (!res) return { exams: [], total: 0 };
  try {
    const payload = (await res.json()) as { data?: { items?: Record<string, unknown>[] }; meta?: { total?: number } };
    const items = Array.isArray(payload?.data?.items) ? payload.data.items : [];
    const normalized = items.map((item) =>
      normalizeImportedTksExam({ ...item, visibility: 'published', usage_mode: 'practice', source_system: 'thuvientks_live' }),
    );
    const out = { exams: normalized, total: Number(payload?.meta?.total || normalized.length) };
    if (env.NHANTRI_KV && normalized.length > 0) {
      await env.NHANTRI_KV.put(cacheKey, JSON.stringify(out), { expirationTtl: 900 }).catch(() => {});
    }
    return out;
  } catch {
    return { exams: [], total: 0 };
  }
}

async function fetchUpstreamExamBlueprints(env: WorkerEnv, sourceExamId: string): Promise<NhanTriCuratedExam | null> {
  if (!/^\d{1,12}$/.test(sourceExamId)) return null;
  const cacheKey = `${KV_PREFIX}detail_${sourceExamId}`;
  if (env.NHANTRI_KV) {
    try {
      const cached = await env.NHANTRI_KV.get(cacheKey);
      if (cached) return JSON.parse(cached) as NhanTriCuratedExam;
    } catch {
      // ignore
    }
  }
  const res = await fetchUpstreamTksPath(env, `/api/exams/${encodeURIComponent(sourceExamId)}`);
  if (!res) return null;
  try {
    const payload = (await res.json()) as { data?: { exam?: Record<string, unknown>; blueprints?: Record<string, unknown>[] } };
    const examRaw = payload?.data?.exam;
    if (!examRaw) return null;
    const norm = normalizeImportedTksExam({
      ...examRaw,
      blueprints: Array.isArray(payload?.data?.blueprints) ? payload.data.blueprints : [],
      visibility: 'published',
      usage_mode: 'practice',
    });
    if (env.NHANTRI_KV) {
      await env.NHANTRI_KV.put(cacheKey, JSON.stringify(norm), { expirationTtl: 3600 }).catch(() => {});
    }
    return norm;
  } catch {
    return null;
  }
}

export async function handleNhanTriTksBankRoutes(ctx: NhanTriExamRouteContext): Promise<Response | null> {
  const { method, pathname, url, env, json } = ctx;
  if (!pathname.startsWith('/api/nhantri/tks-bank/')) return null;
  if (!env.DB) return json({ error: 'CSDL Kho đề chưa sẵn sàng.' }, 503);

  // 1. GET /api/nhantri/tks-bank/stats (Edge cached 5m)
  if (method === 'GET' && pathname === '/api/nhantri/tks-bank/stats') {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_questions), 0) AS q_sum FROM nhantri_exams WHERE visibility = 'published' AND usage_mode = 'practice'",
    ).first<{ cnt?: number; q_sum?: number }>();
    let totalExams = Number(row?.cnt || 0);
    let totalQuestions = Number(row?.q_sum || 0);
    let source = 'nhantri_d1';

    if (totalExams < 20) {
      const upstream = await fetchUpstreamFallbackExams(env, 50);
      if (upstream.total > totalExams) {
        totalExams = upstream.total;
        totalQuestions = Math.max(totalQuestions, upstream.total * 22);
        source = 'nhantri_edge_bridge';
      }
    }

    return cachedPublicJson(
      { ok: true, totalExams, totalQuestions, totalAiSolutions: totalExams, source, updatedAt: new Date().toISOString() },
      120,
      300,
    );
  }

  // 2. GET /api/nhantri/tks-bank/exams (Slim column projection + Edge cached 5m)
  if (method === 'GET' && pathname === '/api/nhantri/tks-bank/exams') {
    const q = sanitizeText(url.searchParams.get('q'), 120).toLowerCase();
    const subject = sanitizeText(url.searchParams.get('subject'), 40).toLowerCase();
    const grade = Number(url.searchParams.get('grade') || 0);
    const limit = sanitizePositiveInt(url.searchParams.get('limit'), 60, 1, 200);
    const page = sanitizePositiveInt(url.searchParams.get('page'), 1, 1, 50);
    const offset = (page - 1) * limit;

    const clauses: string[] = ["visibility = 'published'", "usage_mode = 'practice'"];
    const params: unknown[] = [];
    if (subject && subject !== 'all') {
      clauses.push('LOWER(subject) = ?');
      params.push(subject);
    }
    if (Number.isFinite(grade) && grade >= 1 && grade <= 12) {
      clauses.push('grade = ?');
      params.push(Math.round(grade));
    }
    if (q) {
      clauses.push("(LOWER(title) LIKE ? OR LOWER(COALESCE(custom_title, '')) LIKE ? OR LOWER(COALESCE(access_code, '')) LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like);
    }

    const whereSql = clauses.join(' AND ');
    const countRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM nhantri_exams WHERE ${whereSql}`)
      .bind(...params)
      .first<{ cnt?: number }>();
    const dbTotal = Number(countRow?.cnt || 0);

    const rows = await env.DB.prepare(
      `SELECT id, source_system, source_exam_id, content_hash, access_code, title, custom_title, subject, grade, duration_minutes, total_questions, teacher_note, show_ai_solution, embed_room_url, synced_at, updated_at, CASE WHEN COALESCE(sections_json, '') LIKE '%"stem"%' AND COALESCE(sections_json, '') NOT LIKE '%"id":"bp_%' THEN 1 ELSE 0 END AS is_interactive FROM nhantri_exams WHERE ${whereSql} ORDER BY CASE WHEN source_system = 'thuvientks_migrated' THEN 1 ELSE 0 END ASC, updated_at DESC LIMIT ? OFFSET ?`,
    )
      .bind(...params, limit, offset)
      .all<Record<string, unknown>>();

    const formatted = (rows.results || []).map(formatExamSummaryForBankList);
    let total = dbTotal;
    let source = 'nhantri_d1';

    if (dbTotal < 10 && page === 1) {
      const upstream = await fetchUpstreamFallbackExams(env, limit);
      const seen = new Set(formatted.map((e) => String(e.sourceExamId || e.id)));
      for (const ex of upstream.exams) {
        if (subject && subject !== 'all' && ex.subject.toLowerCase() !== subject) continue;
        if (Number.isFinite(grade) && grade >= 1 && grade <= 12 && ex.grade !== Math.round(grade)) continue;
        if (q && !`${ex.title} ${ex.accessCode}`.toLowerCase().includes(q)) continue;
        if (!seen.has(ex.sourceExamId)) {
          seen.add(ex.sourceExamId);
          formatted.push(formatExamForTksBankResponse(ex, false));
        }
      }
      total = Math.max(dbTotal, upstream.total, formatted.length);
      source = 'nhantri_edge_bridge';
    }

    return cachedPublicJson({ ok: true, source, total, page, limit, exams: formatted.slice(0, limit) }, 120, 300);
  }

  // 3. GET /api/nhantri/tks-bank/exams/:id
  const detailMatch = pathname.match(/^\/api\/nhantri\/tks-bank\/exams\/([^/]+)$/);
  if (method === 'GET' && detailMatch) {
    const rawId = decodeURIComponent(detailMatch[1]);
    const row = await env.DB.prepare(
      "SELECT * FROM nhantri_exams WHERE (id = ? OR source_exam_id = ?) AND visibility = 'published' LIMIT 1",
    )
      .bind(rawId, rawId)
      .first<Record<string, unknown>>();

    let exam = row ? mapExamRow(row) : null;
    const numericId = exam?.sourceExamId && /^\d+$/.test(exam.sourceExamId) ? exam.sourceExamId : /^\d+$/.test(rawId) ? rawId : '';
    if ((!exam || countStructuredQuestions(exam) === 0) && numericId) {
      const enriched = await fetchUpstreamExamBlueprints(env, numericId);
      if (enriched) {
        exam = exam ? { ...exam, sections: enriched.sections, totalQuestions: Math.max(exam.totalQuestions, enriched.totalQuestions) } : enriched;
      }
    }
    if (!exam) return json({ error: 'Không tìm thấy đề thi tương ứng.' }, 404);
    return cachedPublicJson({ ok: true, exam: formatExamForTksBankResponse(exam, true) }, 300, 900);
  }

  // 4. GET /api/nhantri/tks-bank/solutions/:id
  const solMatch = pathname.match(/^\/api\/nhantri\/tks-bank\/solutions\/([^/]+)$/);
  if (method === 'GET' && solMatch) {
    const rawId = decodeURIComponent(solMatch[1]);
    const row = await env.DB.prepare(
      "SELECT * FROM nhantri_exams WHERE (id = ? OR source_exam_id = ?) AND visibility = 'published' LIMIT 1",
    )
      .bind(rawId, rawId)
      .first<Record<string, unknown>>();

    let exam = row ? mapExamRow(row) : null;
    const numericId = exam?.sourceExamId && /^\d+$/.test(exam.sourceExamId) ? exam.sourceExamId : /^\d+$/.test(rawId) ? rawId : '';
    if ((!exam || countStructuredQuestions(exam) === 0) && numericId) {
      const enriched = await fetchUpstreamExamBlueprints(env, numericId);
      if (enriched) exam = exam ? { ...exam, sections: enriched.sections } : enriched;
    }
    if (!exam || !exam.showAiSolution) return cachedPublicJson({ ok: true, solutions: [] }, 120, 300);

    const allQuestions = [
      ...exam.sections.part1_mcq,
      ...exam.sections.part2_true_false,
      ...exam.sections.part3_short_answer,
      ...exam.sections.other,
    ];
    const solutions = allQuestions
      .filter((q) => Boolean(q.explanation || q.correctAnswer))
      .map((q) => ({ questionId: q.id, questionIndex: q.index, answer: q.correctAnswer, explanation: q.explanation || '' }));
    return cachedPublicJson({ ok: true, solutions }, 300, 900);
  }

  // 5. POST /api/nhantri/tks-bank/track-attempt
  if (method === 'POST' && pathname === '/api/nhantri/tks-bank/track-attempt') {
    return json({ ok: true });
  }

  return null;
}
