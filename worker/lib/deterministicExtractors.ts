// ============================================================================
// 100% DETERMINISTIC SERVER-SIDE EXTRACTION & ADVISOR ADAPTER (ZERO-LLM)
// Zero external AI SDK calls, zero API keys required, <5ms latency, offline-safe.
// ============================================================================
import {
  computeNameSimilarity,
  normalizeViCompact,
  parseExamCsvDeterministic,
  parseSchoolTimetableCsvDeterministic,
  parseScorePaperDeterministic,
} from '../../src/lib/deterministicCore.ts';

const ALLOWED_AI_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);
const MAX_AI_BASE64_CHARS = 14_000_000; // ~10.5 MB decoded

export function validateAiMediaPayload(base64Data: string, mimeType: string): { data: string; mimeType: string } {
  const normalizedMime = String(mimeType || 'image/jpeg').trim().toLowerCase();
  if (!ALLOWED_AI_MIME_TYPES.has(normalizedMime)) {
    throw new Error('Định dạng tệp tải lên chưa được hỗ trợ (chỉ nhận ảnh JPG/PNG/WEBP/GIF hoặc PDF).');
  }
  const cleaned = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const compact = cleaned.replace(/\s+/g, '');
  if (!compact || compact.length > MAX_AI_BASE64_CHARS) {
    throw new Error('Dung lượng tệp vượt quá giới hạn 10 MB cho phép.');
  }
  return {
    data: compact,
    mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
  };
}

export function parseGeminiJsonSafely<T>(rawText: string | undefined, fallback: T): T {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return fallback;
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const firstBracket = unfenced.search(/[\[{]/);
    const lastBracket = Math.max(unfenced.lastIndexOf(']'), unfenced.lastIndexOf('}'));
    if (firstBracket >= 0 && lastBracket > firstBracket) {
      try {
        return JSON.parse(unfenced.slice(firstBracket, lastBracket + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export interface AnalyzedTestResult {
  studentName: string;
  schoolClass: string;
  school: string;
  subject: string;
  examType: '15_PHUT' | '1_TIET' | 'GIUA_KY' | 'CUOI_KY';
  score: number;
  maxScore: number;
  summary: string;
  strengths: string[];
  improvements: string[];
}

export async function analyzeTestPaperImage(
  _base64Data: string,
  _mimeType: string,
  ocrText = '',
): Promise<AnalyzedTestResult> {
  const parsed = parseScorePaperDeterministic(ocrText);
  const validType =
    parsed.examType === '15_PHUT' ||
    parsed.examType === '1_TIET' ||
    parsed.examType === 'GIUA_KY' ||
    parsed.examType === 'CUOI_KY'
      ? parsed.examType
      : '15_PHUT';

  return {
    studentName: parsed.studentNameHint || 'Học sinh',
    schoolClass: '',
    school: '',
    subject: parsed.subject || 'Toán',
    examType: validType,
    score: parsed.score ?? 8,
    maxScore: parsed.maxScore || 10,
    summary: parsed.verificationHint,
    strengths: ['Đã trích xuất tự động bằng bộ phân tích thuần code (0-LLM)'],
    improvements:
      parsed.weakTopics.length > 0
        ? parsed.weakTopics
        : ['Đối chiếu trực tiếp ảnh minh chứng và xác nhận điểm'],
  };
}

export interface ExtractedStudentRow {
  fullName: string;
  schoolClass: string;
  school: string;
  centerClass: string;
  parentPhone: string;
  homeroomTeacher: string;
}

function maskPhoneMiddle(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9) return raw.trim();
  return `${digits.slice(0, 4)}***${digits.slice(-3)}`;
}

function splitDelimitedRow(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
  if (line.includes('|')) return line.split('|').map((c) => c.trim());
  if (line.includes(';')) return line.split(';').map((c) => c.trim());
  return line.split(',').map((c) => c.trim());
}

export async function extractStudentsFromRosterImage(
  _base64Data: string,
  _mimeType: string,
  rawText = '',
): Promise<ExtractedStudentRow[]> {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);
  if (lines.length === 0) return [];

  const rows: ExtractedStudentRow[] = [];
  for (const line of lines.slice(0, 80)) {
    const lower = normalizeViCompact(line);
    if (lower.startsWith('stt') || lower.includes('ho va ten') || lower.includes('full_name')) continue;
    const cols = splitDelimitedRow(line).filter((c) => c !== '');
    if (cols.length === 0) continue;

    // Strip leading index column if numeric (e.g. "1")
    const startIdx = /^\d{1,3}\.?$/.test(cols[0]) ? 1 : 0;
    const fullName = (cols[startIdx] || '').replace(/^["']|["']$/g, '').trim();
    if (fullName.length < 2) continue;

    const phoneToken = cols.find((c) => /\b0\d{8,10}\b/.test(c.replace(/[\s.-]/g, ''))) || '';
    const classToken =
      cols.find((c) => /\b(1[0-2]|[1-9])[a-zA-Z]\d?\b/.test(c)) || cols[startIdx + 1] || 'Lớp 6A1';

    rows.push({
      fullName: fullName.slice(0, 120),
      schoolClass: (cols[startIdx + 1] || classToken).slice(0, 30),
      school: (cols[startIdx + 2] || '').slice(0, 100),
      centerClass: classToken.startsWith('Lớp') ? classToken : `Lớp ${classToken}`,
      parentPhone: phoneToken ? maskPhoneMiddle(phoneToken) : '',
      homeroomTeacher: (cols[startIdx + 4] || '').slice(0, 80),
    });
    if (rows.length >= 50) break;
  }
  return rows;
}

export async function askNhanTriAdvisor(
  _question: string,
  contextSummary: string,
  _language: 'vi' | 'en' = 'vi',
): Promise<string> {
  return (
    String(contextSummary || '').trim() ||
    'Trung Tâm Dạy Thêm Nhân Trí (35 Lý Thường Kiệt, TP. Long Xuyên · Zalo Cô Mẫn: 0383 884 575) đã tiếp nhận câu hỏi của bạn.'
  );
}

export interface SmartExtractPayload {
  entityType: 'STUDENTS' | 'TEACHERS' | 'SCORES' | 'TIMETABLE';
  fileBase64?: string;
  mimeType?: string;
  rawText?: string;
  canonicalContext?: {
    teachers?: string[];
    rooms?: string[];
    classes?: string[];
  };
}

/**
 * 100% Deterministic Server-Side Tabular & OCR Text Extractor (Zero-LLM).
 * Parses structured CSV / TSV / OCR text for STUDENTS, TEACHERS, SCORES, TIMETABLE.
 */
export async function smartExtractWithGemini(
  payload: SmartExtractPayload,
  _unusedOverride?: unknown,
): Promise<Record<string, unknown>[]> {
  const rawText = String(payload.rawText || '').trim();
  if (!rawText) {
    return [];
  }

  if (payload.entityType === 'TIMETABLE') {
    const parsed = parseSchoolTimetableCsvDeterministic(rawText);
    return parsed.entries.slice(0, 100).map((e) => ({
      dayOfWeek: e.dayOfWeek,
      startTime: e.startTime,
      endTime: e.endTime,
      subject: e.subject,
      room: e.room,
      note: e.note,
    }));
  }

  if (payload.entityType === 'STUDENTS') {
    const rows = await extractStudentsFromRosterImage('', 'text/plain', rawText);
    return rows.map((r) => ({ ...r }));
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  if (payload.entityType === 'TEACHERS') {
    const out: Record<string, unknown>[] = [];
    for (const line of lines.slice(0, 60)) {
      const lower = normalizeViCompact(line);
      if (lower.startsWith('stt') || lower.includes('ho va ten')) continue;
      const cols = splitDelimitedRow(line);
      const offset = /^\d{1,3}\.?$/.test(cols[0] || '') ? 1 : 0;
      const name = (cols[offset] || '').trim();
      if (name.length < 2) continue;
      const subjects = (cols[offset + 1] || 'Toán')
        .split(/[/&+]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      out.push({
        name: name.slice(0, 120),
        shortName: name.split(/\s+/).slice(-2).join(' '),
        subjects: subjects.length > 0 ? subjects : ['Toán'],
        phone: (cols[offset + 2] || '').trim().slice(0, 30),
        degree: (cols[offset + 3] || 'Cử nhân Sư phạm').trim().slice(0, 120),
        roomDefault: (cols[offset + 4] || payload.canonicalContext?.rooms?.[0] || 'Phòng 1').trim(),
      });
    }
    return out;
  }

  // SCORES deterministic tabular extraction
  const scoresOut: Record<string, unknown>[] = [];
  for (const line of lines.slice(0, 120)) {
    const lower = normalizeViCompact(line);
    if (lower.startsWith('stt') || lower.includes('ho va ten') || lower.includes('student_name')) continue;
    const cols = splitDelimitedRow(line);
    const offset = /^\d{1,3}\.?$/.test(cols[0] || '') ? 1 : 0;
    const nameOrCode = (cols[offset] || '').trim();
    const scoreToken = cols.find((c) => /^\d{1,2}(?:[.,]\d{1,2})?$/.test(c.trim()));
    const numericScore = scoreToken ? Number(scoreToken.replace(',', '.')) : NaN;
    if (!nameOrCode || !Number.isFinite(numericScore) || numericScore < 0 || numericScore > 10) continue;
    scoresOut.push({
      studentName: nameOrCode.slice(0, 120),
      subject: (cols[offset + 1] && cols[offset + 1] !== scoreToken ? cols[offset + 1] : 'Toán').slice(0, 60),
      score: Math.round(numericScore * 100) / 100,
      examType: '15_PHUT',
      note: (cols[cols.length - 1] && cols[cols.length - 1] !== scoreToken ? cols[cols.length - 1] : '').slice(0, 180),
    });
  }

  // Fallback for exam question CSV if user passed question format
  if (scoresOut.length === 0) {
    const examFallback = parseExamCsvDeterministic(rawText);
    if (examFallback.questions.length > 0) {
      return examFallback.questions.map((q) => ({ ...q }));
    }
  }
  return scoresOut;
}

export interface ExtractedSmartExamPaper {
  studentName: string;
  schoolClass: string;
  school: string;
  subject: string;
  examType: 'MIENG' | '15_PHUT' | '1_TIET' | 'GIUA_KY' | 'CUOI_KY';
  score: number;
  maxScore: number;
  examDate: string;
  confidence: number;
  summary: string;
  weakTopics: string[];
  strengths: string[];
  improvements: string[];
  csvContent: string;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return safe.includes(',') || safe.includes('"') ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export async function extractStudentExamPaperToCsv(
  base64Data: string,
  mimeType: string,
  context?: {
    expectedStudentName?: string;
    expectedClass?: string;
    hintSubject?: string;
    hintExamType?: string;
    ocrText?: string;
    manualScore?: number;
  },
  _unusedOverride?: unknown,
): Promise<ExtractedSmartExamPaper> {
  if (base64Data) {
    validateAiMediaPayload(base64Data, mimeType);
  }
  const parsed = parseScorePaperDeterministic(String(context?.ocrText || ''), {
    expectedStudentName: context?.expectedStudentName,
    hintSubject: context?.hintSubject,
  });

  const validTypes = ['MIENG', '15_PHUT', '1_TIET', 'GIUA_KY', 'CUOI_KY'] as const;
  const rawType = String(context?.hintExamType || parsed.examType || '15_PHUT').toUpperCase();
  const examType = (
    validTypes.includes(rawType as (typeof validTypes)[number]) ? rawType : '15_PHUT'
  ) as ExtractedSmartExamPaper['examType'];

  const candidateScore =
    typeof context?.manualScore === 'number' && Number.isFinite(context.manualScore)
      ? context.manualScore
      : parsed.score ?? 0;
  const score = Math.max(0, Math.min(10, Math.round(candidateScore * 100) / 100));
  const studentName = parsed.studentNameHint || context?.expectedStudentName || 'Học sinh';
  const subject = context?.hintSubject || parsed.subject || 'Toán';
  const examDate = parsed.examDate || new Date().toISOString().slice(0, 10);
  const confidence = parsed.score !== null ? Math.max(70, parsed.confidence) : 60;
  const weakTopics = parsed.weakTopics.slice(0, 5);

  const csvHeader = 'student_name,subject,exam_type,score,max_score,exam_date,confidence,weak_topics';
  const csvRow = [
    escapeCsvCell(studentName),
    escapeCsvCell(subject),
    escapeCsvCell(examType),
    escapeCsvCell(score),
    escapeCsvCell(10),
    escapeCsvCell(examDate),
    escapeCsvCell(confidence),
    escapeCsvCell(weakTopics.join('; ')),
  ].join(',');

  return {
    studentName,
    schoolClass: context?.expectedClass || '',
    school: '',
    subject,
    examType,
    score,
    maxScore: 10,
    examDate,
    confidence,
    summary:
      parsed.score !== null
        ? `Đã trích xuất điểm ${score}/10 môn ${subject} bằng bộ phân tích thuần code (0-LLM). Vui lòng đối chiếu nhanh ảnh minh chứng.`
        : `Đã lưu ảnh minh chứng bài kiểm tra môn ${subject}. Vui lòng kiểm tra và xác nhận điểm số thực tế trên ảnh.`,
    weakTopics,
    strengths: ['Ảnh minh chứng đã lưu an toàn vào kho lưu trữ'],
    improvements: weakTopics.length > 0 ? weakTopics : ['Đối chiếu chi tiết từng câu làm sai trên ảnh gốc'],
    csvContent: `${csvHeader}\n${csvRow}`,
  };
}

export interface ExtractedBulkScoreRow {
  studentCode?: string;
  studentName: string;
  score: number;
  note?: string;
  confidence: number;
}

export async function extractClassBulkScoresToCsv(
  base64Data: string,
  mimeType: string,
  context: {
    centerClass: string;
    subject: string;
    examType: string;
    roster: Array<{ code: string; fullName: string }>;
    ocrText?: string;
  },
  _unusedOverride?: unknown,
): Promise<{ rows: ExtractedBulkScoreRow[]; csvContent: string }> {
  if (base64Data) {
    validateAiMediaPayload(base64Data, mimeType);
  }
  const rawText = String(context.ocrText || '').trim();
  const rows: ExtractedBulkScoreRow[] = [];

  if (rawText) {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 2);

    for (const line of lines.slice(0, 120)) {
      const scoreMatch = line.match(/(?:^|[\s,:;\t|])(10(?:[.,]0+)?|[0-9](?:[.,][0-9]{1,2})?)(?:$|[\s,;|\t/])/);
      if (!scoreMatch) continue;
      const numericScore = Number(scoreMatch[1].replace(',', '.'));
      if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 10) continue;

      const cleanedLabel = line
        .replace(scoreMatch[0], ' ')
        .replace(/^\d{1,3}[.)\s]+/, '')
        .replace(/\s+/g, ' ')
        .trim();

      let bestStudent: { code: string; fullName: string } | null = null;
      let bestSim = 0;
      const normLine = normalizeViCompact(line);
      for (const st of context.roster) {
        if (st.code && normLine.includes(normalizeViCompact(st.code))) {
          bestStudent = st;
          bestSim = 1;
          break;
        }
        const sim = computeNameSimilarity(cleanedLabel, st.fullName);
        if (sim > bestSim) {
          bestSim = sim;
          bestStudent = st;
        }
      }

      if (bestStudent && bestSim >= 0.48) {
        rows.push({
          studentCode: bestStudent.code,
          studentName: bestStudent.fullName,
          score: Math.round(numericScore * 100) / 100,
          note: '',
          confidence: Math.round(bestSim * 100),
        });
      } else if (cleanedLabel.length >= 2) {
        rows.push({
          studentCode: '',
          studentName: cleanedLabel.slice(0, 100),
          score: Math.round(numericScore * 100) / 100,
          note: 'Cần đối chiếu tên học sinh',
          confidence: 65,
        });
      }
    }
  }

  const csvLines = [
    'student_code,student_name,score,note,confidence',
    ...rows.map((r) =>
      [
        escapeCsvCell(r.studentCode || ''),
        escapeCsvCell(r.studentName),
        escapeCsvCell(r.score),
        escapeCsvCell(r.note || ''),
        escapeCsvCell(r.confidence),
      ].join(','),
    ),
  ];

  return {
    rows: rows.slice(0, 80),
    csvContent: csvLines.join('\n'),
  };
}
