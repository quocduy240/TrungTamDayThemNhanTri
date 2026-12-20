import type express from 'express';
import {
  normalizeImportedTksExam,
  sanitizeText,
  TKS_DEFAULT_BASE_URL,
  type NhanTriCuratedExam,
} from '../worker/lib/nhantriExamCore.ts';
import { sanitizePositiveInt } from '../worker/lib/nhantriExamOperationsCore.ts';
import { formatExamForTksBankResponse } from '../worker/lib/nhantriTksProxyRoutes.ts';

const blueprintCache = new Map<string, { savedAt: number; exam: NhanTriCuratedExam }>();

function countStructuredQuestions(exam: NhanTriCuratedExam): number {
  return (
    exam.sections.part1_mcq.length +
    exam.sections.part2_true_false.length +
    exam.sections.part3_short_answer.length +
    exam.sections.other.length
  );
}

async function fetchUpstreamBlueprintLocal(sourceExamId: string): Promise<NhanTriCuratedExam | null> {
  if (!/^\d{1,12}$/.test(sourceExamId)) return null;
  const cached = blueprintCache.get(sourceExamId);
  if (cached && Date.now() - cached.savedAt < 30 * 60 * 1000) {
    return cached.exam;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${TKS_DEFAULT_BASE_URL}/api/exams/${encodeURIComponent(sourceExamId)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const payload = (await res.json()) as {
        data?: { exam?: Record<string, unknown>; blueprints?: Record<string, unknown>[] };
      };
      const examRaw = payload?.data?.exam;
      if (!examRaw) return null;
      const norm = normalizeImportedTksExam({
        ...examRaw,
        blueprints: Array.isArray(payload?.data?.blueprints) ? payload.data.blueprints : [],
        visibility: 'published',
        usage_mode: 'practice',
      });
      blueprintCache.set(sourceExamId, { savedAt: Date.now(), exam: norm });
      return norm;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export function registerNhanTriTksBankExpressRoutes(deps: {
  app: express.Express;
  readExams: () => NhanTriCuratedExam[];
}): void {
  const { app, readExams } = deps;

  app.get('/api/nhantri/tks-bank/stats', (_req, res) => {
    const published = readExams().filter((e) => e.visibility === 'published' && e.usageMode === 'practice');
    const totalQuestions = published.reduce((acc, ex) => acc + Math.max(ex.totalQuestions, countStructuredQuestions(ex)), 0);
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({
      ok: true,
      totalExams: published.length,
      totalQuestions,
      totalAiSolutions: published.length,
      source: 'nhantri_local_bank',
      updatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/nhantri/tks-bank/exams', (req, res) => {
    const q = sanitizeText(req.query.q, 120).toLowerCase();
    const subject = sanitizeText(req.query.subject, 40).toLowerCase();
    const grade = Number(req.query.grade || 0);
    const limit = sanitizePositiveInt(req.query.limit, 60, 1, 200);
    const page = sanitizePositiveInt(req.query.page, 1, 1, 50);
    const offset = (page - 1) * limit;

    const filtered = readExams()
      .filter((ex) => {
        if (ex.visibility !== 'published' || ex.usageMode !== 'practice') return false;
        if (subject && subject !== 'all' && ex.subject.toLowerCase() !== subject) return false;
        if (Number.isFinite(grade) && grade >= 1 && grade <= 12 && ex.grade !== Math.round(grade)) return false;
        if (q) {
          const hay = `${ex.title} ${ex.customTitle} ${ex.accessCode} ${ex.subject}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aMigrated = a.sourceSystem === 'thuvientks_migrated' ? 1 : 0;
        const bMigrated = b.sourceSystem === 'thuvientks_migrated' ? 1 : 0;
        if (aMigrated !== bMigrated) return aMigrated - bMigrated;
        return b.updatedAt.localeCompare(a.updatedAt);
      });

    const slice = filtered.slice(offset, offset + limit).map((ex) => formatExamForTksBankResponse(ex, false));
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({
      ok: true,
      source: 'nhantri_local_bank',
      total: filtered.length,
      page,
      limit,
      exams: slice,
    });
  });

  app.get('/api/nhantri/tks-bank/exams/:id', async (req, res) => {
    const rawId = decodeURIComponent(String(req.params.id || ''));
    const all = readExams();
    let exam =
      all.find((e) => (e.id === rawId || e.sourceExamId === rawId) && e.visibility === 'published') || null;
    const numericId =
      exam?.sourceExamId && /^\d+$/.test(exam.sourceExamId)
        ? exam.sourceExamId
        : /^\d+$/.test(rawId)
          ? rawId
          : '';

    if ((!exam || countStructuredQuestions(exam) === 0) && numericId) {
      const enriched = await fetchUpstreamBlueprintLocal(numericId);
      if (enriched) {
        exam = exam
          ? { ...exam, sections: enriched.sections, totalQuestions: Math.max(exam.totalQuestions, enriched.totalQuestions) }
          : enriched;
      }
    }

    if (!exam) {
      res.status(404).json({ error: 'Không tìm thấy đề thi tương ứng.' });
      return;
    }
    res.json({ ok: true, exam: formatExamForTksBankResponse(exam) });
  });

  app.get('/api/nhantri/tks-bank/solutions/:id', async (req, res) => {
    const rawId = decodeURIComponent(String(req.params.id || ''));
    const all = readExams();
    let exam =
      all.find((e) => (e.id === rawId || e.sourceExamId === rawId) && e.visibility === 'published') || null;
    const numericId =
      exam?.sourceExamId && /^\d+$/.test(exam.sourceExamId)
        ? exam.sourceExamId
        : /^\d+$/.test(rawId)
          ? rawId
          : '';

    if ((!exam || countStructuredQuestions(exam) === 0) && numericId) {
      const enriched = await fetchUpstreamBlueprintLocal(numericId);
      if (enriched) {
        exam = exam ? { ...exam, sections: enriched.sections } : enriched;
      }
    }

    if (!exam || !exam.showAiSolution) {
      res.json({ ok: true, solutions: [] });
      return;
    }

    const allQuestions = [
      ...exam.sections.part1_mcq,
      ...exam.sections.part2_true_false,
      ...exam.sections.part3_short_answer,
      ...exam.sections.other,
    ];
    const solutions = allQuestions
      .filter((q) => Boolean(q.explanation || q.correctAnswer))
      .map((q) => ({
        questionId: q.id,
        questionIndex: q.index,
        answer: q.correctAnswer,
        explanation: q.explanation || '',
      }));

    res.json({ ok: true, solutions });
  });

  app.post('/api/nhantri/tks-bank/track-attempt', (_req, res) => {
    res.json({ ok: true });
  });
}
