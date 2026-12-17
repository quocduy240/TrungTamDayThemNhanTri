import {
  TKS_LIBRARY_BASE_URL,
  normalizeMediaUrlsInText,
  normalizeTksExamToNhanTriV1,
  type TksAiSolutionItem,
  type TksExamQueryParams,
  type TksExamsListResponse,
  type TksHealthStatus,
  type TksLibraryStats,
  type TksNormalizedExam,
} from './tksExamNormalizer';

export * from './tksExamNormalizer';

const CACHE_PREFIX = 'nhantri_tks_cache_v1:';
const DEFAULT_CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes

interface CacheEnvelope<T> {
  savedAt: number;
  data: T;
}

function readLocalCache<T>(key: string, allowStale = false, ttlMs = DEFAULT_CACHE_TTL_MS): T | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (!allowStale && Date.now() - parsed.savedAt > ttlMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const payload: CacheEnvelope<T> = { savedAt: Date.now(), data };
    window.localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchTksJson<T>(path: string, timeoutMs = 10000): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${TKS_LIBRARY_BASE_URL}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Kho đề thuvientks phản hồi HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function checkTksHealth(): Promise<TksHealthStatus> {
  try {
    return await fetchTksJson<TksHealthStatus>('/api/health', 5000);
  } catch {
    return { ok: false };
  }
}

export async function getStats(options?: { forceRefresh?: boolean }): Promise<TksLibraryStats> {
  const cacheKey = 'stats';
  if (!options?.forceRefresh) {
    const cached = readLocalCache<TksLibraryStats>(cacheKey);
    if (cached) return cached;
  }
  try {
    const raw = await fetchTksJson<Record<string, unknown>>('/api/cf/library/stats');
    const inner = (raw.stats && typeof raw.stats === 'object' ? raw.stats : raw) as Record<string, unknown>;
    const stats: TksLibraryStats = {
      totalExams: Number(inner.totalExams ?? inner.examsCount ?? inner.exams ?? 0) || 0,
      totalQuestions: Number(inner.totalQuestions ?? inner.questionsCount ?? inner.questions ?? 0) || 0,
      totalAiSolutions: Number(inner.totalAiSolutions ?? inner.aiSolutionsCount ?? 0) || 0,
      subjectsCount: Number(inner.subjectsCount ?? inner.subjects ?? 0) || undefined,
      updatedAt: String(inner.updatedAt || raw.timestamp || new Date().toISOString()),
    };
    writeLocalCache(cacheKey, stats);
    return stats;
  } catch (err) {
    const stale = readLocalCache<TksLibraryStats>(cacheKey, true);
    if (stale) return stale;
    throw err;
  }
}

export async function getExams(params: TksExamQueryParams = {}): Promise<TksExamsListResponse> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.subject && params.subject !== 'ALL') qs.set('subject', params.subject);
  if (params.grade) qs.set('grade', String(params.grade));
  if (params.difficulty && params.difficulty !== 'ALL') qs.set('difficulty', params.difficulty);
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));

  const queryStr = qs.toString();
  const cacheKey = `exams:${queryStr || 'default'}`;

  if (!params.forceRefresh) {
    const cached = readLocalCache<TksExamsListResponse>(cacheKey);
    if (cached) return { ...cached, fromCache: true };
  }

  try {
    const raw = await fetchTksJson<unknown>(`/api/cf/library/exams${queryStr ? `?${queryStr}` : ''}`);
    const listRaw: unknown[] = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object'
        ? ((raw as Record<string, unknown>).exams as unknown[]) ||
          ((raw as Record<string, unknown>).items as unknown[]) ||
          ((raw as Record<string, unknown>).data as unknown[]) ||
          []
        : [];
    const seen = new Set<string>();
    const exams: TksNormalizedExam[] = [];
    for (const item of listRaw) {
      if (!item || typeof item !== 'object') continue;
      const norm = normalizeTksExamToNhanTriV1(item as Record<string, unknown>);
      const dedupKey = norm.contentHash || norm.sourceExamId;
      if (dedupKey && seen.has(dedupKey)) continue;
      if (dedupKey) seen.add(dedupKey);
      exams.push(norm);
    }
    const total =
      raw && typeof raw === 'object' && typeof (raw as Record<string, unknown>).total === 'number'
        ? Number((raw as Record<string, unknown>).total)
        : exams.length;
    const result: TksExamsListResponse = { exams, total };
    writeLocalCache(cacheKey, result);
    return result;
  } catch (err) {
    const stale = readLocalCache<TksExamsListResponse>(cacheKey, true);
    if (stale) return { ...stale, fromCache: true, staleFallback: true };
    throw err;
  }
}

export async function getExamDetail(examId: string): Promise<TksNormalizedExam> {
  const cleanId = encodeURIComponent(String(examId || '').trim());
  const cacheKey = `exam_detail:${cleanId}`;
  const cached = readLocalCache<TksNormalizedExam>(cacheKey);
  if (cached) return cached;

  try {
    const raw = await fetchTksJson<Record<string, unknown>>(`/api/cf/library/exams/${cleanId}`);
    const obj = (raw.exam && typeof raw.exam === 'object' ? raw.exam : raw) as Record<string, unknown>;
    if (!Array.isArray(obj.questions) && Array.isArray(raw.questions)) {
      obj.questions = raw.questions;
    }
    const normalized = normalizeTksExamToNhanTriV1(obj);
    writeLocalCache(cacheKey, normalized);
    return normalized;
  } catch (err) {
    const stale = readLocalCache<TksNormalizedExam>(cacheKey, true);
    if (stale) return stale;
    throw err;
  }
}

export async function getAiSolutionsByExam(examId: string): Promise<TksAiSolutionItem[]> {
  const cleanId = encodeURIComponent(String(examId || '').trim());
  const cacheKey = `ai_exam:${cleanId}`;
  const cached = readLocalCache<TksAiSolutionItem[]>(cacheKey);
  if (cached) return cached;

  try {
    const raw = await fetchTksJson<unknown>(`/api/cf/ai-library/exam/${cleanId}`);
    const listRaw: unknown[] = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object'
        ? ((raw as Record<string, unknown>).solutions as unknown[]) ||
          ((raw as Record<string, unknown>).items as unknown[]) ||
          ((raw as Record<string, unknown>).data as unknown[]) ||
          []
        : [];
    const items: TksAiSolutionItem[] = listRaw
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((s, idx) => ({
        questionId: String(s.questionId || s.question_id || s.id || `q_${idx + 1}`),
        questionIndex: s.questionIndex != null ? Number(s.questionIndex) : idx + 1,
        answer: s.answer != null ? String(s.answer) : s.correctAnswer != null ? String(s.correctAnswer) : undefined,
        explanation: normalizeMediaUrlsInText(
          String(s.explanation || s.solution || s.content || s.analysis || ''),
        ),
        steps: Array.isArray(s.steps)
          ? s.steps.map((st) => normalizeMediaUrlsInText(String(st)))
          : undefined,
        updatedAt: s.updatedAt ? String(s.updatedAt) : undefined,
      }));
    writeLocalCache(cacheKey, items);
    return items;
  } catch (err) {
    const stale = readLocalCache<TksAiSolutionItem[]>(cacheKey, true);
    if (stale) return stale;
    throw err;
  }
}

export async function getAiSolutionByQuestion(questionId: string): Promise<TksAiSolutionItem | null> {
  const cleanId = encodeURIComponent(String(questionId || '').trim());
  if (!cleanId) return null;
  const raw = await fetchTksJson<Record<string, unknown>>(`/api/cf/ai-library/question/${cleanId}`);
  const obj = (raw.solution && typeof raw.solution === 'object' ? raw.solution : raw) as Record<string, unknown>;
  const explanation = normalizeMediaUrlsInText(String(obj.explanation || obj.solution || obj.content || ''));
  if (!explanation) return null;
  return {
    questionId: String(obj.questionId || questionId),
    answer: obj.answer != null ? String(obj.answer) : undefined,
    explanation,
    steps: Array.isArray(obj.steps) ? obj.steps.map((st) => normalizeMediaUrlsInText(String(st))) : undefined,
    updatedAt: obj.updatedAt ? String(obj.updatedAt) : undefined,
  };
}

export async function trackAttempt(examId: string): Promise<boolean> {
  const cleanId = String(examId || '').trim();
  if (!cleanId) return false;
  try {
    const res = await fetch(`${TKS_LIBRARY_BASE_URL}/api/cf/library/track-attempt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ examId: cleanId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
