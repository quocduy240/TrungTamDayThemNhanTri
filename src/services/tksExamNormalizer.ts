const DEFAULT_TKS_BASE_URL = 'https://thuvien.toankhaisang.app';
const LEGACY_TKS_ORIGIN = 'https://thuvientks.quocduy240.workers.dev';
const LEGACY_TKS_ORIGIN_REGEX = /https?:\/\/thuvientks\.quocduy240\.workers\.dev/gi;

function resolveBaseUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_TKS_LIBRARY_BASE_URL;
  const candidate = String(envUrl || DEFAULT_TKS_BASE_URL).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.origin.toLowerCase() === LEGACY_TKS_ORIGIN) {
      return DEFAULT_TKS_BASE_URL;
    }
    if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return parsed.origin;
    }
  } catch {
    // fallback below
  }
  return DEFAULT_TKS_BASE_URL;
}

export const TKS_LIBRARY_BASE_URL = resolveBaseUrl();

export function rewriteLegacyTksUrl(rawUrl?: string | null): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(LEGACY_TKS_ORIGIN_REGEX, TKS_LIBRARY_BASE_URL);
}

export interface TksHealthStatus {
  ok: boolean;
  timestamp?: string;
}

export interface TksLibraryStats {
  totalExams: number;
  totalQuestions: number;
  totalAiSolutions?: number;
  subjectsCount?: number;
  updatedAt?: string;
}

export interface TksQuestionOption {
  key: string;
  text: string;
  isCorrect?: boolean;
}

export interface TksQuestionItem {
  id: string;
  index: number;
  type: string;
  stem: string;
  options: TksQuestionOption[];
  correctAnswer?: string;
  explanation?: string;
  difficulty?: string;
  topic?: string;
  mediaUrls: string[];
}

export interface TksNormalizedSections {
  part1_mcq: TksQuestionItem[];
  part2_true_false: TksQuestionItem[];
  part3_short_answer: TksQuestionItem[];
  other: TksQuestionItem[];
}

export interface TksNormalizedExam {
  source: 'thuvientks' | 'nhantri';
  nativeExamId?: string;
  isNativeInteractive?: boolean;
  pdfUrl?: string;
  teacherNote?: string;
  sourceExamId: string;
  accessCode: string;
  contentHash: string;
  title: string;
  subject: string;
  subjectLabel: string;
  grade: number;
  difficulty: string;
  durationMinutes: number;
  totalQuestions: number;
  attemptCount?: number;
  hasAiSolutions?: boolean;
  embedRoomUrl: string;
  sections: TksNormalizedSections;
  syncedAt: string;
}

export interface TksAiSolutionItem {
  questionId: string;
  questionIndex?: number;
  answer?: string;
  explanation: string;
  steps?: string[];
  updatedAt?: string;
}

export interface TksExamQueryParams {
  q?: string;
  subject?: string;
  grade?: number | '';
  difficulty?: string;
  page?: number;
  limit?: number;
  forceRefresh?: boolean;
}

export interface TksExamsListResponse {
  exams: TksNormalizedExam[];
  total: number;
  fromCache?: boolean;
  staleFallback?: boolean;
}

const SUBJECT_LABELS: Record<string, string> = {
  toan: 'Toán học',
  van: 'Ngữ văn',
  ngu_van: 'Ngữ văn',
  anh: 'Tiếng Anh',
  tieng_anh: 'Tiếng Anh',
  ly: 'Vật lí',
  vat_li: 'Vật lí',
  vat_ly: 'Vật lí',
  hoa: 'Hóa học',
  hoa_hoc: 'Hóa học',
  sinh: 'Sinh học',
  sinh_hoc: 'Sinh học',
  khtn: 'Khoa học Tự nhiên',
  su: 'Lịch sử',
  lich_su: 'Lịch sử',
  dia: 'Địa lí',
  dia_li: 'Địa lí',
  su_dia: 'Lịch sử & Địa lí',
  gdcd: 'GDCD / GDKTPL',
  tin: 'Tin học',
  tin_hoc: 'Tin học',
  cong_nghe: 'Công nghệ',
  dgnl: 'Đánh giá Năng lực',
};

export function formatTksSubjectLabel(raw?: string | null): string {
  const str = String(raw || '').trim();
  if (!str) return 'Tổng hợp';
  const key = str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return SUBJECT_LABELS[key] || str;
}

export function normalizeMediaUrl(rawUrl?: string | null): string {
  const trimmed = rewriteLegacyTksUrl(rawUrl);
  if (!trimmed || /^(javascript|vbscript|data):/i.test(trimmed)) return '';
  if (trimmed.startsWith('/api/files/') || trimmed.startsWith('/api/cf/media/')) {
    return `${TKS_LIBRARY_BASE_URL}${trimmed}`;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${TKS_LIBRARY_BASE_URL}${trimmed}`;
  return '';
}

export function normalizeMediaUrlsInText(raw?: string | null): string {
  const text = String(raw || '');
  if (!text) return '';
  return text
    .replace(LEGACY_TKS_ORIGIN_REGEX, TKS_LIBRARY_BASE_URL)
    .replace(/(["'(\s])(\/api\/(?:files|cf\/media)\/[^"')\s<>]+)/g, `$1${TKS_LIBRARY_BASE_URL}$2`)
    .replace(/^(\/api\/(?:files|cf\/media)\/[^"')\s<>]+)/g, `${TKS_LIBRARY_BASE_URL}$1`);
}

export function buildTksEmbedRoomUrl(accessCodeOrId: string): string {
  const clean = String(accessCodeOrId || '').trim();
  return `${TKS_LIBRARY_BASE_URL}/?exam=${encodeURIComponent(clean)}`;
}

export function isTrustedTksEmbedUrl(rawUrl?: string | null): boolean {
  const trimmed = rewriteLegacyTksUrl(rawUrl);
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const trustedOrigin =
      parsed.origin === TKS_LIBRARY_BASE_URL || parsed.origin === DEFAULT_TKS_BASE_URL;
    return trustedOrigin && parsed.searchParams.has('exam');
  } catch {
    return false;
  }
}

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function normalizeQuestionItem(raw: Record<string, unknown>, idx: number): TksQuestionItem {
  const rawOptions = Array.isArray(raw.options)
    ? raw.options
    : Array.isArray(raw.choices)
      ? raw.choices
      : [];
  const options: TksQuestionOption[] = rawOptions.map((opt, optIdx) => {
    const fallbackKey = String.fromCharCode(65 + optIdx);
    if (typeof opt === 'string') {
      return { key: fallbackKey, text: normalizeMediaUrlsInText(opt) };
    }
    const obj = (opt && typeof opt === 'object' ? opt : {}) as Record<string, unknown>;
    return {
      key: String(obj.key || obj.label || obj.id || fallbackKey),
      text: normalizeMediaUrlsInText(String(obj.text || obj.content || obj.value || '')),
      isCorrect: Boolean(obj.isCorrect ?? obj.correct),
    };
  });

  const mediaCandidates: string[] = [];
  const rawMedia = raw.media ?? raw.images ?? raw.attachments;
  if (Array.isArray(rawMedia)) {
    for (const m of rawMedia) {
      const candidate =
        typeof m === 'string'
          ? m
          : m && typeof m === 'object'
            ? String((m as Record<string, unknown>).url || (m as Record<string, unknown>).src || '')
            : '';
      const safe = normalizeMediaUrl(candidate);
      if (safe) mediaCandidates.push(safe);
    }
  }
  const singleImg = normalizeMediaUrl(String(raw.imageUrl || raw.image || ''));
  if (singleImg && !mediaCandidates.includes(singleImg)) {
    mediaCandidates.push(singleImg);
  }

  return {
    id: String(raw.id || raw.questionId || `q_${idx + 1}`),
    index: Number(raw.index ?? raw.order ?? idx + 1) || idx + 1,
    type: String(raw.type || raw.questionType || 'mcq').toLowerCase(),
    stem: normalizeMediaUrlsInText(String(raw.stem || raw.prompt || raw.content || raw.question || '')),
    options,
    correctAnswer:
      raw.correctAnswer != null ? String(raw.correctAnswer) : raw.answer != null ? String(raw.answer) : undefined,
    explanation: raw.explanation ? normalizeMediaUrlsInText(String(raw.explanation)) : undefined,
    difficulty: raw.difficulty ? String(raw.difficulty) : undefined,
    topic: raw.topic ? String(raw.topic) : undefined,
    mediaUrls: mediaCandidates,
  };
}

export function classifyQuestionsIntoBgdSections(questions: TksQuestionItem[]): TksNormalizedSections {
  const sections: TksNormalizedSections = {
    part1_mcq: [],
    part2_true_false: [],
    part3_short_answer: [],
    other: [],
  };
  for (const q of questions) {
    const t = q.type.toLowerCase();
    if (t === 'mcq' || t === 'single_choice') sections.part1_mcq.push(q);
    else if (t === 'true_false' || t === 'tf') sections.part2_true_false.push(q);
    else if (t === 'short_answer' || t === 'numeric') sections.part3_short_answer.push(q);
    else sections.other.push(q);
  }
  return sections;
}

export function normalizeTksExamToNhanTriV1(raw: Record<string, unknown>): TksNormalizedExam {
  const sourceExamId = String(raw.sourceExamId || raw.id || raw.examId || '');
  const accessCode = String(raw.accessCode || raw.code || raw.slug || sourceExamId).trim();
  const title = String(raw.title || raw.name || `Đề thi ${accessCode || sourceExamId}`).trim();
  const subjectRaw = String(raw.subject || raw.subjectCode || 'tong_hop').trim();
  const gradeNum = Number(raw.grade ?? raw.gradeLevel ?? 12);
  const grade = Number.isFinite(gradeNum) && gradeNum >= 1 && gradeNum <= 12 ? Math.round(gradeNum) : 12;
  const durationMinutes = Math.max(5, Number(raw.durationMinutes ?? raw.duration ?? 45) || 45);
  const rawQuestions = Array.isArray(raw.questions)
    ? raw.questions
    : Array.isArray(raw.items)
      ? raw.items
      : [];
  const normalizedQuestions = rawQuestions.map((q, idx) =>
    normalizeQuestionItem((q && typeof q === 'object' ? q : {}) as Record<string, unknown>, idx),
  );
  const sections =
    raw.sections && typeof raw.sections === 'object'
      ? {
          part1_mcq: Array.isArray((raw.sections as Record<string, unknown>).part1_mcq)
            ? ((raw.sections as Record<string, unknown>).part1_mcq as Record<string, unknown>[]).map(
                normalizeQuestionItem,
              )
            : [],
          part2_true_false: Array.isArray((raw.sections as Record<string, unknown>).part2_true_false)
            ? ((raw.sections as Record<string, unknown>).part2_true_false as Record<string, unknown>[]).map(
                normalizeQuestionItem,
              )
            : [],
          part3_short_answer: Array.isArray((raw.sections as Record<string, unknown>).part3_short_answer)
            ? ((raw.sections as Record<string, unknown>).part3_short_answer as Record<string, unknown>[]).map(
                normalizeQuestionItem,
              )
            : [],
          other: Array.isArray((raw.sections as Record<string, unknown>).other)
            ? ((raw.sections as Record<string, unknown>).other as Record<string, unknown>[]).map(
                normalizeQuestionItem,
              )
            : [],
        }
      : classifyQuestionsIntoBgdSections(normalizedQuestions);

  const countedQuestions =
    sections.part1_mcq.length +
    sections.part2_true_false.length +
    sections.part3_short_answer.length +
    sections.other.length;
  const totalQuestions = Math.max(
    countedQuestions,
    Number(raw.totalQuestions ?? raw.questionCount ?? raw.questionsCount ?? 0) || 0,
  );
  const contentHash = String(
    raw.contentHash || fnv1aHash(`${sourceExamId}|${accessCode}|${title}|${grade}|${totalQuestions}`),
  );

  const rawPdf =
    typeof raw.pdfUrl === 'string' && /^https?:\/\//i.test(raw.pdfUrl)
      ? rewriteLegacyTksUrl(raw.pdfUrl)
      : '';
  const rawEmbed =
    typeof raw.embedRoomUrl === 'string' && /^https?:\/\//i.test(raw.embedRoomUrl)
      ? rewriteLegacyTksUrl(raw.embedRoomUrl)
      : rawPdf || buildTksEmbedRoomUrl(accessCode || sourceExamId);
  const nativeExamId = typeof raw.id === 'string' && raw.id.startsWith('nt_') ? raw.id : undefined;

  return {
    source: raw.source === 'nhantri' || nativeExamId ? 'nhantri' : 'thuvientks',
    nativeExamId,
    isNativeInteractive: Boolean(raw.isNativeInteractive),
    pdfUrl: rawPdf || (/\.pdf(\?|$)/i.test(rawEmbed) ? rawEmbed : undefined),
    teacherNote: typeof raw.teacherNote === 'string' ? raw.teacherNote : undefined,
    sourceExamId,
    accessCode,
    contentHash,
    title,
    subject: subjectRaw.toLowerCase(),
    subjectLabel: formatTksSubjectLabel(subjectRaw),
    grade,
    difficulty: String(raw.difficulty || raw.level || 'Chuẩn GDPT'),
    durationMinutes,
    totalQuestions,
    attemptCount: raw.attemptCount != null ? Number(raw.attemptCount) : undefined,
    hasAiSolutions: Boolean(raw.hasAiSolutions ?? raw.aiSolutionsCount),
    embedRoomUrl: rawEmbed,
    sections,
    syncedAt: String(raw.syncedAt || raw.updatedAt || new Date().toISOString()),
  };
}
