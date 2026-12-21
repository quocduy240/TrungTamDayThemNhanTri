import type { UserRole } from '../../src/types.ts';

export const TKS_DEFAULT_BASE_URL = 'https://thuvien.toankhaisang.app';
export const LEGACY_TKS_ORIGIN_REGEX = /https?:\/\/thuvientks\.quocduy240\.workers\.dev/gi;
export const NHANTRI_EXAM_CURATOR_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];

export function rewriteLegacyTksOrigin(rawUrl: unknown, baseUrl = TKS_DEFAULT_BASE_URL): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return '';
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return trimmed.replace(LEGACY_TKS_ORIGIN_REGEX, cleanBase);
}

export type NhanTriExamUsageMode = 'practice' | 'test';
export type NhanTriExamVisibility = 'draft' | 'published' | 'archived';

export interface NhanTriQuestionOption {
  key: string;
  text: string;
  isCorrect?: boolean;
}

export interface NhanTriExamQuestion {
  id: string;
  index: number;
  type: string;
  stem: string;
  options: NhanTriQuestionOption[];
  correctAnswer?: string;
  explanation?: string;
  topic?: string;
  chapter?: string;
  mediaUrls: string[];
}

export interface NhanTriWeakTopic {
  topic: string;
  wrongCount: number;
}

export interface NhanTriExamSections {
  part1_mcq: NhanTriExamQuestion[];
  part2_true_false: NhanTriExamQuestion[];
  part3_short_answer: NhanTriExamQuestion[];
  other: NhanTriExamQuestion[];
}

export interface NhanTriCuratedExam {
  id: string;
  sourceSystem: string;
  sourceExamId: string;
  contentHash: string;
  accessCode: string;
  title: string;
  customTitle: string;
  subject: string;
  grade: number;
  durationMinutes: number;
  totalQuestions: number;
  usageMode: NhanTriExamUsageMode;
  visibility: NhanTriExamVisibility;
  assignedClasses: string[];
  teacherNote: string;
  showAiSolution: boolean;
  openAt: string;
  closeAt: string;
  maxAttempts: number;
  tabSwitchLimit: number;
  syncedToGradebookAt: string;
  unsyncedAttemptsCount?: number;
  accessState?: 'upcoming' | 'open' | 'closed';
  attemptsUsed?: number;
  canStart?: boolean;
  sections: NhanTriExamSections;
  embedRoomUrl: string;
  syncedAt: string;
  updatedAt: string;
}

export interface NhanTriExamAttemptRecord {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  className: string;
  mode: NhanTriExamUsageMode;
  answers: Record<string, unknown>;
  autoScore: number;
  tabSwitchCount: number;
  weakTopics: NhanTriWeakTopic[];
  gradebookSynced: boolean;
  gradebookSyncedAt: string;
  submittedAt: string;
}

export interface NhanTriGradeBreakdownItem {
  questionId: string;
  part: 'part1_mcq' | 'part2_true_false' | 'part3_short_answer' | 'other';
  earnedPoints: number;
  maxPoints: number;
  isCorrect: boolean;
  studentAnswer: unknown;
  correctAnswer?: string;
  explanation?: string;
}

export interface NhanTriGradingResult {
  autoScore: number;
  correctCount: number;
  totalGradable: number;
  earnedRaw: number;
  maxRaw: number;
  weakTopics: NhanTriWeakTopic[];
  breakdown: NhanTriGradeBreakdownItem[];
}

export function sanitizeText(value: unknown, maxLen = 400): string {
  return String(value ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeUsageMode(value: unknown): NhanTriExamUsageMode {
  return String(value || '').toLowerCase() === 'test' ? 'test' : 'practice';
}

export function sanitizeVisibility(value: unknown): NhanTriExamVisibility {
  const v = String(value || '').toLowerCase();
  if (v === 'published' || v === 'archived') return v;
  return 'draft';
}

export function sanitizeAssignedClasses(value: unknown): string[] {
  const rawList = Array.isArray(value)
    ? value
    : typeof value === 'string' && value.trim().startsWith('[')
      ? (() => {
          try {
            return JSON.parse(value);
          } catch {
            return [];
          }
        })()
      : typeof value === 'string'
        ? value.split(',')
        : [];
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const clean = sanitizeText(item, 48);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.slice(0, 40);
}

export function normalizeTksMediaUrl(rawUrl: unknown, baseUrl = TKS_DEFAULT_BASE_URL): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const trimmed = rewriteLegacyTksOrigin(rawUrl, cleanBase);
  if (!trimmed || /^(javascript|vbscript|data):/i.test(trimmed)) return '';
  if (trimmed.startsWith('/api/files/') || trimmed.startsWith('/api/cf/media/')) {
    return `${cleanBase}${trimmed}`;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${cleanBase}${trimmed}`;
  return '';
}

export function normalizeTksMediaText(raw: unknown, baseUrl = TKS_DEFAULT_BASE_URL): string {
  const text = String(raw ?? '');
  if (!text) return '';
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return text
    .replace(LEGACY_TKS_ORIGIN_REGEX, cleanBase)
    .replace(/(["'(\s])(\/api\/(?:files|cf\/media)\/[^"')\s<>]+)/g, `$1${cleanBase}$2`)
    .replace(/^(\/api\/(?:files|cf\/media)\/[^"')\s<>]+)/g, `${cleanBase}$1`);
}

export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function normalizeRawQuestion(raw: unknown, idx: number, baseUrl = TKS_DEFAULT_BASE_URL): NhanTriExamQuestion {
  const q = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawOpts = Array.isArray(q.options) ? q.options : Array.isArray(q.choices) ? q.choices : [];
  const options: NhanTriQuestionOption[] = rawOpts.map((opt, optIdx) => {
    const fallbackKey = String.fromCharCode(65 + optIdx);
    if (typeof opt === 'string') {
      return { key: fallbackKey, text: normalizeTksMediaText(opt, baseUrl) };
    }
    const obj = (opt && typeof opt === 'object' ? opt : {}) as Record<string, unknown>;
    return {
      key: sanitizeText(obj.key || obj.label || obj.id || fallbackKey, 16) || fallbackKey,
      text: normalizeTksMediaText(obj.text || obj.content || obj.value || '', baseUrl),
      isCorrect: obj.isCorrect != null || obj.correct != null ? Boolean(obj.isCorrect ?? obj.correct) : undefined,
    };
  });

  const mediaUrls: string[] = [];
  const rawMedia = q.mediaUrls ?? q.media ?? q.images ?? q.attachments;
  if (Array.isArray(rawMedia)) {
    for (const m of rawMedia) {
      const candidate =
        typeof m === 'string'
          ? m
          : m && typeof m === 'object'
            ? (m as Record<string, unknown>).url || (m as Record<string, unknown>).src
            : '';
      const safe = normalizeTksMediaUrl(candidate, baseUrl);
      if (safe && !mediaUrls.includes(safe)) mediaUrls.push(safe);
    }
  }
  const single = normalizeTksMediaUrl(q.imageUrl || q.image || q.media_url, baseUrl);
  if (single && !mediaUrls.includes(single)) mediaUrls.push(single);

  return {
    id: sanitizeText(q.id || q.questionId || `q_${idx + 1}`, 80) || `q_${idx + 1}`,
    index: Number(q.index ?? q.order ?? idx + 1) || idx + 1,
    type: sanitizeText(q.type || q.questionType || 'mcq', 40).toLowerCase() || 'mcq',
    stem: normalizeTksMediaText(q.stem || q.prompt || q.content || q.question || '', baseUrl),
    options,
    correctAnswer:
      q.correctAnswer != null
        ? sanitizeText(q.correctAnswer, 120)
        : q.answer != null
          ? sanitizeText(q.answer, 120)
          : undefined,
    explanation: q.explanation ? normalizeTksMediaText(q.explanation, baseUrl) : undefined,
    topic: q.topic ? sanitizeText(q.topic, 120) : undefined,
    chapter: q.chapter ? sanitizeText(q.chapter, 120) : undefined,
    mediaUrls,
  };
}

export function classifyBgdSections(questions: NhanTriExamQuestion[]): NhanTriExamSections {
  const sections: NhanTriExamSections = {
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

function parseGradeNumber(rawGrade: unknown, title = ''): number {
  if (typeof rawGrade === 'number' && Number.isFinite(rawGrade) && rawGrade >= 1 && rawGrade <= 12) {
    return Math.round(rawGrade);
  }
  const str = String(rawGrade ?? '').trim();
  const match = str.match(/\b(1[0-2]|[1-9])\b/);
  if (match) return Number(match[1]);
  const titleMatch = String(title || '').match(/(?:lớp|lop|toán|toan|văn|van|anh|lý|ly|hóa|hoa|sinh|khtn)\s*(1[0-2]|[1-9])\b/i);
  if (titleMatch) return Number(titleMatch[1]);
  return 12;
}

function detectSubjectCode(rawSubject: unknown, title = ''): string {
  const explicit = sanitizeText(rawSubject, 40).toLowerCase();
  if (explicit && explicit !== 'all') return explicit;
  const hay = String(title || '').toLowerCase();
  if (/(tiếng anh|tieng anh|english)/i.test(hay)) return 'anh';
  if (/(ngữ văn|ngu van|văn học)/i.test(hay)) return 'van';
  if (/(vật lí|vật lý|vat ly|vat li)/i.test(hay)) return 'ly';
  if (/(hóa học|hoa hoc)/i.test(hay)) return 'hoa';
  if (/(sinh học|sinh hoc)/i.test(hay)) return 'sinh';
  if (/(khoa học tự nhiên|khtn)/i.test(hay)) return 'khtn';
  if (/(lịch sử|địa lí|địa lý|su dia)/i.test(hay)) return 'su_dia';
  if (/(tin học|tin hoc)/i.test(hay)) return 'tin';
  if (/(đánh giá năng lực|dgnl)/i.test(hay)) return 'dgnl';
  return 'toan';
}

function extractFirstPdfUrl(raw: Record<string, unknown>): string {
  const direct = sanitizeText(raw.pdf_url ?? raw.pdfUrl, 500);
  if (/^https?:\/\//i.test(direct)) return direct;
  const jsonVal = raw.pdf_urls_json ?? raw.pdfUrls;
  let arr: unknown[] = [];
  if (Array.isArray(jsonVal)) {
    arr = jsonVal;
  } else if (typeof jsonVal === 'string' && jsonVal.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(jsonVal);
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = [];
    }
  }
  for (const item of arr) {
    const candidate = sanitizeText(item, 500);
    if (/^https?:\/\//i.test(candidate)) return candidate;
  }
  const sourceUrl = sanitizeText(raw.source_url ?? raw.sourceUrl, 500);
  return /^https?:\/\//i.test(sourceUrl) ? sourceUrl : '';
}

function normalizeBlueprintAsQuestion(raw: unknown, idx: number): NhanTriExamQuestion {
  const bp = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const partCode = String(bp.part_code || '').toUpperCase();
  let type = 'mcq';
  if (partCode.includes('TF')) type = 'true_false';
  else if (partCode.includes('SHORT')) type = 'short_answer';
  else if (partCode.includes('ESSAY')) type = 'essay';
  const qNo = Number(bp.question_no ?? idx + 1) || idx + 1;
  const cog = sanitizeText(bp.cognitive_level, 40);
  const pts = bp.points != null ? `${bp.points}đ` : '';
  const brief = sanitizeText(bp.yccd_brief || bp.topic || `Câu ${qNo}`, 600);
  return {
    id: sanitizeText(bp.id ? `bp_${bp.id}` : `bp_q_${qNo}`, 80),
    index: qNo,
    type,
    stem: brief,
    options: [],
    explanation: [cog ? `Mức độ: ${cog}` : '', pts ? `Điểm chuẩn: ${pts}` : '', sanitizeText(bp.strand, 120)]
      .filter(Boolean)
      .join(' · '),
    topic: sanitizeText(bp.topic || bp.strand, 120) || undefined,
    mediaUrls: [],
  };
}

export function normalizeImportedTksExam(
  raw: Record<string, unknown>,
  baseUrl = TKS_DEFAULT_BASE_URL,
): NhanTriCuratedExam {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const sourceExamId = sanitizeText(raw.source_exam_id || raw.sourceExamId || raw.id || raw.examId, 80);
  const accessCode = sanitizeText(raw.access_code || raw.accessCode || raw.code || raw.slug || sourceExamId, 64);
  const title = sanitizeText(raw.title || raw.name || `Đề thi ${accessCode || sourceExamId}`, 220);
  const subject = detectSubjectCode(raw.subject || raw.subjectCode, title);
  const grade = parseGradeNumber(raw.grade ?? raw.gradeLevel, title);
  const durationMinutes = Math.max(5, Math.min(240, Number(raw.duration_minutes ?? raw.durationMinutes ?? raw.duration ?? 90) || 90));

  let sections: NhanTriExamSections;
  const rawSec = raw.sections as Record<string, unknown> | undefined;
  if (rawSec && typeof rawSec === 'object') {
    sections = {
      part1_mcq: Array.isArray(rawSec.part1_mcq) ? rawSec.part1_mcq.map((q, i) => normalizeRawQuestion(q, i, cleanBase)) : [],
      part2_true_false: Array.isArray(rawSec.part2_true_false)
        ? rawSec.part2_true_false.map((q, i) => normalizeRawQuestion(q, i, cleanBase))
        : [],
      part3_short_answer: Array.isArray(rawSec.part3_short_answer)
        ? rawSec.part3_short_answer.map((q, i) => normalizeRawQuestion(q, i, cleanBase))
        : [],
      other: Array.isArray(rawSec.other) ? rawSec.other.map((q, i) => normalizeRawQuestion(q, i, cleanBase)) : [],
    };
  } else if (Array.isArray(raw.blueprints) && raw.blueprints.length > 0) {
    sections = classifyBgdSections(raw.blueprints.map((bp, i) => normalizeBlueprintAsQuestion(bp, i)));
  } else {
    const rawList = Array.isArray(raw.questions) ? raw.questions : Array.isArray(raw.items) ? raw.items : [];
    sections = classifyBgdSections(rawList.map((q, i) => normalizeRawQuestion(q, i, cleanBase)));
  }

  const counted =
    sections.part1_mcq.length +
    sections.part2_true_false.length +
    sections.part3_short_answer.length +
    sections.other.length;
  const totalQuestions = Math.max(
    counted,
    Number(raw.total_questions ?? raw.totalQuestions ?? raw.questionCount ?? raw.parsed_question_count ?? 0) || 0,
  );
  const contentHash = sanitizeText(
    raw.content_hash || raw.contentHash || fnv1aHash(`${sourceExamId}|${accessCode}|${title}|${grade}|${totalQuestions}`),
    80,
  );
  const id = sanitizeText(raw.id && String(raw.id).startsWith('nt_') ? raw.id : '', 100) || `nt_tks_${sourceExamId || contentHash}`;
  const now = new Date().toISOString();
  const pdfOrSourceUrl = extractFirstPdfUrl(raw);
  const examPeriod = sanitizeText(raw.exam_period ?? raw.examPeriod, 80);
  const defaultNote = [
    examPeriod ? `Kỳ thi: ${examPeriod}` : '',
    Number(raw.has_cv7991_structure) === 1 ? 'Chuẩn cấu trúc CV 7991 (BGD 2025)' : '',
    Number(raw.has_answer_key) === 1 ? 'Có đáp án' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    id,
    sourceSystem: sanitizeText(raw.source_system || raw.sourceSystem || 'thuvientks', 40) || 'thuvientks',
    sourceExamId: sourceExamId || id,
    contentHash,
    accessCode: accessCode || sourceExamId || id,
    title,
    customTitle: sanitizeText(raw.custom_title ?? raw.customTitle, 220),
    subject,
    grade,
    durationMinutes,
    totalQuestions,
    usageMode: sanitizeUsageMode(raw.usage_mode ?? raw.usageMode ?? 'practice'),
    visibility: sanitizeVisibility(raw.visibility ?? 'draft'),
    assignedClasses: sanitizeAssignedClasses(raw.assigned_classes_json ?? raw.assignedClasses),
    teacherNote: sanitizeText(raw.teacher_note ?? raw.teacherNote, 1000) || defaultNote,
    showAiSolution:
      raw.show_ai_solution !== undefined
        ? Number(raw.show_ai_solution) !== 0
        : raw.showAiSolution !== undefined
          ? Boolean(raw.showAiSolution)
          : true,
    openAt: sanitizeText(raw.open_at ?? raw.openAt, 40),
    closeAt: sanitizeText(raw.close_at ?? raw.closeAt, 40),
    maxAttempts: Math.max(1, Math.min(20, Number(raw.max_attempts ?? raw.maxAttempts ?? 1) || 1)),
    tabSwitchLimit: Math.max(0, Math.min(20, Number(raw.tab_switch_limit ?? raw.tabSwitchLimit ?? 3) || 3)),
    syncedToGradebookAt: sanitizeText(raw.synced_to_gradebook_at ?? raw.syncedToGradebookAt, 40),
    sections,
    embedRoomUrl:
      rewriteLegacyTksOrigin(sanitizeText(raw.embed_room_url ?? raw.embedRoomUrl, 500), cleanBase) ||
      rewriteLegacyTksOrigin(pdfOrSourceUrl, cleanBase) ||
      `${cleanBase}/?exam=${encodeURIComponent(accessCode || sourceExamId || id)}`,
    syncedAt: sanitizeText(raw.synced_at ?? raw.syncedAt, 40) || now,
    updatedAt: sanitizeText(raw.updated_at ?? raw.updatedAt, 40) || now,
  };
}

export { stripSolutionsForStudent, gradeNhanTriExamAttempt } from './nhantriExamGrader.ts';
export { buildStarterCuratedExams } from './nhantriExamStarters.ts';


