import type {
  ExamArchiveItem,
  ScoreExamType,
  ScoreInputMethod,
  ScoreRecord,
  ScoreVerificationStatus,
  Student,
  UserRole,
} from '../types.ts';

export const SCORE_EXAM_TYPE_OPTIONS: Array<{
  code: ScoreExamType;
  label: string;
  shortLabel: string;
  weightHint: string;
}> = [
  { code: 'MIENG', label: 'Trả bài miệng / Đánh giá thường xuyên', shortLabel: 'Miệng', weightHint: 'Hệ số 1 (TX)' },
  { code: '15_PHUT', label: 'Kiểm tra 15 phút', shortLabel: '15 phút', weightHint: 'Hệ số 1 (TX)' },
  { code: '1_TIET', label: 'Kiểm tra 1 tiết (45 phút)', shortLabel: '1 tiết', weightHint: 'Hệ số 1–2' },
  { code: 'GIUA_KY', label: 'Kiểm tra Giữa kỳ', shortLabel: 'Giữa kỳ', weightHint: 'Hệ số 2 (GK)' },
  { code: 'CUOI_KY', label: 'Kiểm tra Cuối kỳ', shortLabel: 'Cuối kỳ', weightHint: 'Hệ số 3 (CK)' },
];

export function formatExamTypeLabel(examType: ScoreExamType | string): string {
  switch (examType) {
    case 'MIENG':
      return 'Trả bài miệng';
    case '15_PHUT':
      return 'Kiểm tra 15 phút';
    case '1_TIET':
      return 'Kiểm tra 1 tiết';
    case 'GIUA_KY':
      return 'Giữa kỳ';
    case 'CUOI_KY':
      return 'Cuối kỳ';
    case 'TRAC_NGHIEM_ONLINE':
      return 'Trắc nghiệm Online';
    default:
      return String(examType || 'Kiểm tra 15 phút');
  }
}

export function normalizeExamType(raw: unknown): ScoreExamType {
  const s = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!s) return '15_PHUT';
  if (s === 'mieng' || s.includes('mieng') || s.includes('tra bai') || s === 'tx' || s.includes('van dap')) {
    return 'MIENG';
  }
  if (s === '15_phut' || s.includes('15') || s.includes('thuong xuyen')) {
    return '15_PHUT';
  }
  if (s === '1_tiet' || s.includes('1 tiet') || s.includes('45') || s.includes('mot tiet')) {
    return '1_TIET';
  }
  if (s === 'giua_ky' || s.includes('giua ky') || s.includes('giua ki') || s === 'gk') {
    return 'GIUA_KY';
  }
  if (s === 'cuoi_ky' || s.includes('cuoi ky') || s.includes('cuoi ki') || s.includes('hoc ky') || s === 'ck') {
    return 'CUOI_KY';
  }
  if (s === 'trac_nghiem_online') return 'TRAC_NGHIEM_ONLINE';
  return '15_PHUT';
}

export function slugifyPathPart(input: string): string {
  const cleaned = String(input || 'khac')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'khac';
}

export function buildArchiveFolderPath(params: {
  studentCode: string;
  studentName: string;
  subject: string;
  examType: ScoreExamType;
  date?: string;
  archiveId: string;
}): string {
  const studentSegment = `${slugifyPathPart(params.studentCode)}_${slugifyPathPart(params.studentName)}`;
  const subjectSegment = slugifyPathPart(params.subject);
  const typeSegment = slugifyPathPart(params.examType);
  const day = (params.date || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, '').slice(0, 10);
  const shortId = slugifyPathPart(params.archiveId).slice(-8);
  return `students/${studentSegment}/${subjectSegment}/${typeSegment}/${day}_${shortId}.jpg`;
}

export interface StructuredScoreCsvRow {
  studentCode: string;
  studentName: string;
  centerClass: string;
  subject: string;
  examType: ScoreExamType;
  score: number;
  maxScore: number;
  examDate: string;
  confidence: number;
  weakTopics: string;
  summary: string;
}

const CSV_HEADER =
  'student_code,student_name,center_class,subject,exam_type,score,max_score,exam_date,confidence,weak_topics,summary';

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  // Neutralize CSV formula injection (Excel/Sheets safety)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildStructuredScoreCsv(rows: StructuredScoreCsvRow[]): string {
  const lines = [CSV_HEADER];
  for (const r of rows) {
    lines.push(
      [
        escapeCsvCell(r.studentCode),
        escapeCsvCell(r.studentName),
        escapeCsvCell(r.centerClass),
        escapeCsvCell(r.subject),
        escapeCsvCell(r.examType),
        escapeCsvCell(r.score),
        escapeCsvCell(r.maxScore || 10),
        escapeCsvCell(r.examDate),
        escapeCsvCell(Math.round(r.confidence)),
        escapeCsvCell(r.weakTopics),
        escapeCsvCell(r.summary),
      ].join(','),
    );
  }
  return lines.join('\n');
}

function normalizeNameForCompare(name: string): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeNameSimilarity(a: string, b: string): number {
  const na = normalizeNameForCompare(a);
  const nb = normalizeNameForCompare(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const tokA = na.split(' ').filter(Boolean);
  const tokB = nb.split(' ').filter(Boolean);
  if (tokA.length === 0 || tokB.length === 0) return 0;
  const setB = new Set(tokB);
  let overlap = 0;
  for (const t of tokA) {
    if (setB.has(t)) overlap++;
  }
  // Extra weight if given name (last token in Vietnamese names) matches
  const lastMatch = tokA[tokA.length - 1] === tokB[tokB.length - 1] ? 0.2 : 0;
  const jaccard = overlap / Math.max(tokA.length, tokB.length);
  return Math.min(1, jaccard * 0.85 + lastMatch);
}

export function fuzzyMatchStudentInClass(
  ocrName: string,
  ocrCode: string | undefined,
  classStudents: Student[],
): { student: Student | null; similarity: number } {
  if (classStudents.length === 0) return { student: null, similarity: 0 };
  const cleanCode = String(ocrCode || '').trim().toLowerCase();
  if (cleanCode) {
    const exactCode = classStudents.find(
      (s) => s.code.trim().toLowerCase() === cleanCode || s.id.trim().toLowerCase() === cleanCode,
    );
    if (exactCode) return { student: exactCode, similarity: 1 };
  }
  let best: Student | null = null;
  let bestSim = 0;
  for (const st of classStudents) {
    const sim = computeNameSimilarity(ocrName, st.fullName);
    if (sim > bestSim) {
      bestSim = sim;
      best = st;
    }
  }
  return bestSim >= 0.48 ? { student: best, similarity: bestSim } : { student: null, similarity: bestSim };
}

export interface AntiTamperEvaluation {
  verificationStatus: ScoreVerificationStatus;
  verified: boolean;
  anomalyFlags: string[];
}

/**
 * Anti-error & anti-tamper verification engine for student self-entry & AI photo scans:
 * 1. Detects duplicate photo uploads via SHA-256 fingerprint.
 * 2. Cross-checks OCR student name on paper against logged-in student profile.
 * 3. Flags out-of-range scores, low OCR confidence (<80%), or sudden jumps (>=3.0 pts vs historical average).
 * 4. Applies trust-tier policy: Staff submissions are immediately VERIFIED; Student high-stakes exams
 *    (Giữa kỳ / Cuối kỳ), manual student self-entries, or any flagged entry require Teacher/Admin verification.
 */
export function evaluateScoreAntiTamper(params: {
  student: Student;
  actorRole: UserRole;
  inputMethod: ScoreInputMethod;
  examType: ScoreExamType;
  score: number;
  subject: string;
  ocrStudentName?: string;
  aiConfidence?: number;
  imageHash?: string;
  existingScores: ScoreRecord[];
  existingArchives: ExamArchiveItem[];
}): AntiTamperEvaluation {
  const anomalyFlags: string[] = [];
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(params.actorRole);

  // 1. Score range sanity
  if (!Number.isFinite(params.score) || params.score < 0 || params.score > 10) {
    anomalyFlags.push(`Điểm số (${params.score}) nằm ngoài thang điểm hợp lệ 0–10.`);
  }

  // 2. Duplicate photo fingerprint check
  if (params.imageHash) {
    const dup = params.existingArchives.find(
      (a) =>
        a.imageHash &&
        a.imageHash === params.imageHash &&
        a.verificationStatus !== 'REJECTED',
    );
    if (dup) {
      anomalyFlags.push(
        `Ảnh bài kiểm tra trùng dấu vân tay với bài đã nộp ngày ${dup.createdAt.slice(0, 10)} (${dup.subject} · ${dup.extractedScore ?? ''}đ).`,
      );
    }
  }

  // 3. OCR student name cross-check
  if (
    params.inputMethod === 'SMART_PHOTO_AI' &&
    params.ocrStudentName &&
    params.ocrStudentName.trim().length >= 3 &&
    !params.ocrStudentName.toLowerCase().includes('chưa rõ')
  ) {
    const sim = computeNameSimilarity(params.ocrStudentName, params.student.fullName);
    if (sim < 0.52) {
      anomalyFlags.push(
        `Tên trên bài chụp ("${params.ocrStudentName}") khác hồ sơ học sinh "${params.student.fullName}" (độ khớp ${Math.round(sim * 100)}%).`,
      );
    }
  }

  // 4. Low OCR confidence
  if (
    typeof params.aiConfidence === 'number' &&
    params.aiConfidence > 0 &&
    params.aiConfidence < 80
  ) {
    anomalyFlags.push(
      `Độ tin cậy nhận diện AI thấp (${Math.round(params.aiConfidence)}%) — cần đối chiếu ảnh gốc.`,
    );
  }

  // 5. Historical score jump anomaly (>= 3.0 points above or below average when >= 2 prior scores in same subject)
  const priorSameSubject = params.existingScores.filter(
    (s) =>
      s.studentId === params.student.id &&
      s.subject.trim().toLowerCase() === params.subject.trim().toLowerCase() &&
      s.verificationStatus !== 'REJECTED' &&
      Number.isFinite(s.score),
  );
  if (priorSameSubject.length >= 2) {
    const avg =
      priorSameSubject.reduce((sum, s) => sum + Number(s.score), 0) / priorSameSubject.length;
    const diff = Math.abs(params.score - avg);
    if (diff >= 3.0) {
      anomalyFlags.push(
        `Chênh lệch lớn (${params.score.toFixed(1)}đ so với TB môn ${avg.toFixed(1)}đ) — cần GV xác minh.`,
      );
    }
  }

  // 6. Trust-tier policy
  if (isStaff) {
    return {
      verificationStatus: 'VERIFIED',
      verified: true,
      anomalyFlags,
    };
  }

  if (anomalyFlags.length > 0) {
    return {
      verificationStatus: 'FLAGGED',
      verified: false,
      anomalyFlags,
    };
  }

  // High-stakes exams or student manual self-entry ALWAYS await teacher quick verification
  if (
    params.inputMethod === 'MANUAL' ||
    params.examType === 'GIUA_KY' ||
    params.examType === 'CUOI_KY'
  ) {
    return {
      verificationStatus: 'PENDING_VERIFY',
      verified: false,
      anomalyFlags: [],
    };
  }

  // High-confidence AI scan on low-stakes daily quiz (Miệng / 15 phút / 1 tiết) with matching name & no duplicate
  return {
    verificationStatus: 'PENDING_VERIFY',
    verified: false,
    anomalyFlags: [],
  };
}
