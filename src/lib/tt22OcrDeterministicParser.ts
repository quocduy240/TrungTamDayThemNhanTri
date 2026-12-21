/**
 * Phase 4 — Deterministic Circular 22/2021 (TT22) Gradebook OCR Parser (100% Zero-LLM)
 *
 * Parses raw text produced by Client-Side WASM OCR (`tesseract.js`) or pasted from
 * vnEdu / SMAS / eNetViet mobile screenshots into structured TT22 gradebook records
 * with per-cell confidence scoring (0..100) so only uncertain cells (< 80%) are flagged.
 */
import {
  normalizeQualitativeMark,
  normalizeSubjectCode,
  parseVnScore,
  type ExtractedSchoolReportPayload,
} from './schoolGradebookEngine.ts';
import type { SchoolSubjectCode } from '../types.ts';

export interface Tt22OcrCellConfidence {
  subjectCode: SchoolSubjectCode;
  field: 'dgtx' | 'gk' | 'ck' | 'tbm';
  value: string;
  confidence: number; // 0..100
  needsReview: boolean; // true when confidence < 80
  reason?: string;
}

export interface Tt22DeterministicParseOutput {
  extracted: ExtractedSchoolReportPayload;
  cellConfidences: Tt22OcrCellConfidence[];
  lowConfidenceCount: number;
  ignoredTargetColumn: boolean;
}

export interface DeterministicGradebookExtractSuccess {
  ok: true;
  extracted: ExtractedSchoolReportPayload;
  cellConfidences: Tt22OcrCellConfidence[];
  lowConfidenceCount: number;
  provider: 'CLIENT_WASM_OCR' | 'STRUCTURED_TEXT';
}

export interface DeterministicGradebookExtractFailure {
  ok: false;
  reason: 'NEEDS_OCR_TEXT' | 'INVALID_IMAGE';
  error: string;
}

const QUALITATIVE_CODES = new Set<SchoolSubjectCode>([
  'GDTC',
  'NGHE_THUAT',
  'DIA_PHUONG',
  'TRAI_NGHIEM',
]);

const STOP_SECTION_RE =
  /^(?:tổng\s*kết|kết\s*quả\s*học\s*tập|kết\s*quả\s*rèn\s*luyện|hạnh\s*kiểm|nhận\s*xét\s*chung|trang\s*chủ|kq\s*học\s*tập|cá\s*nhân)(?=$|[\s:|–-])/i;

const HEADER_SKIP_RE =
  /^(?:bảng\s*điểm|đánh\s*giá\s*bằng|môn\s*học(?=$|[\s|])|đgtx(?=$|[\s|])|kết\s*quả\s*học\s*tập$)/i;

const TARGET_COL_HEADER_RE = /(?:^|[\s|:(])(?:đmt|dmt|điểm\s*mt|mục\s*tiêu)(?=$|[\s|:)])/i;

const SUBJECT_PREFIX_PATTERNS: Array<{ code: SchoolSubjectCode; re: RegExp }> = [
  { code: 'KHTN', re: /^(?:khoa\s*học\s*tự\s*nhiên|khtn)(?=$|[\s:|–-])/i },
  { code: 'SU_DIA', re: /^(?:lịch\s*sử\s*(?:và|&)\s*địa\s*l[ií]|sử\s*[-–/]\s*địa|su_dia)(?=$|[\s:|–-])/i },
  { code: 'DIA_PHUONG', re: /^(?:nội\s*dung\s*giáo\s*dục\s*(?:của\s*)?địa\s*phương|gd\s*địa\s*phương|địa\s*phương)(?=$|[\s:|–-])/i },
  { code: 'TRAI_NGHIEM', re: /^(?:hoạt\s*động\s*trải\s*nghiệm(?:,?\s*hướng\s*nghiệp)?|hđtn(?:\s*[-–&]\s*hn)?|trải\s*nghiệm)(?=$|[\s:|–-])/i },
  { code: 'GDTC', re: /^(?:giáo\s*dục\s*thể\s*chất|thể\s*dục|gdtc)(?=$|[\s:|–-])/i },
  { code: 'NGHE_THUAT', re: /^(?:nghệ\s*thuật|âm\s*nhạc|m[ĩỹ]\s*thuật|nghe_thuat)(?=$|[\s:|–-])/i },
  { code: 'CONG_NGHE', re: /^(?:công\s*nghệ|cong_nghe)(?=$|[\s:|–-])/i },
  { code: 'GDCD', re: /^(?:giáo\s*dục\s*công\s*dân|gdcd)(?=$|[\s:|–-])/i },
  { code: 'TOAN', re: /^(?:toán\s*học|toán|toan)(?=$|[\s:|–-])/i },
  { code: 'VAN', re: /^(?:ngữ\s*văn|văn\s*học|văn|van)(?=$|[\s:|–-])/i },
  { code: 'ANH', re: /^(?:ngoại\s*ngữ(?:\s*1)?|tiếng\s*anh|anh\s*văn|anh)(?=$|[\s:|–-])/i },
  { code: 'TIN', re: /^(?:tin\s*học|tin)(?=$|[\s:|–-])/i },
];

/**
 * Normalizes noisy OCR lines & rejoins common wrapped Vietnamese subject names
 * (e.g. "Khoa học tự" + "\n" + "nhiên 8.5 8 7.8").
 */
function preprocessOcrLines(rawText: string): string[] {
  const rawLines = String(rawText || '')
    .replace(/\u00a0/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);

  const merged: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const next = rawLines[i + 1] || '';

    // Rejoin multi-line wrapped subjects seen on narrow phone screens
    if (/^khoa\s*học\s*tự$/i.test(line) && /^nhiên\b/i.test(next)) {
      merged.push(`Khoa học tự ${next}`);
      i += 1;
      continue;
    }
    if (/^lịch\s*sử\s*và$/i.test(line) && /^địa\s*l[ií]\b/i.test(next)) {
      merged.push(`Lịch sử và ${next}`);
      i += 1;
      continue;
    }
    if (/^nội\s*dung\s*giáo\s*dục$/i.test(line) && /^(?:của\s*)?địa\s*phương\b/i.test(next)) {
      merged.push(`Nội dung giáo dục ${next}`);
      i += 1;
      continue;
    }
    if (/^hoạt\s*động\s*trải$/i.test(line) && /^nghiệm\b/i.test(next)) {
      merged.push(`Hoạt động trải ${next}`);
      i += 1;
      continue;
    }
    merged.push(line);
  }
  return merged;
}

function matchSubjectPrefix(line: string): { code: SchoolSubjectCode; remainder: string } | null {
  for (const entry of SUBJECT_PREFIX_PATTERNS) {
    const m = line.match(entry.re);
    if (m) {
      const remainder = line.slice(m[0].length).replace(/^[\s:|–-]+/, '').trim();
      return { code: entry.code, remainder };
    }
  }
  // Fallback for explicit pipe/colon format with shorthand aliases
  const splitMatch = line.match(/^([^|:]+?)\s*[|:]\s*(.*)$/);
  if (splitMatch) {
    const code = normalizeSubjectCode(splitMatch[1]);
    if (code) return { code, remainder: splitMatch[2].trim() };
  }
  return null;
}

function extractNumericTokens(chunk: string): Array<{ value: number; suspicious: boolean; raw: string }> {
  const out: Array<{ value: number; suspicious: boolean; raw: string }> = [];
  const matches = chunk.match(/\b(?:10(?:[.,]0)?|[0-9](?:[.,][0-9]{1,2})?)\b/g) || [];
  for (const token of matches) {
    const parsed = parseVnScore(token);
    if (parsed === null) continue;
    // Flag unusual 2-decimal precision (rare in TT22 except OCR glitch) or comma ambiguity
    const hasTwoDecimals = /[.,]\d{2}$/.test(token);
    out.push({
      value: parsed,
      suspicious: hasTwoDecimals,
      raw: token,
    });
  }
  return out;
}

function extractQualitativeTokens(chunk: string): Array<'Đ' | 'CĐ'> {
  const cleaned = chunk.replace(/[|]/g, ' ').trim();
  if (!cleaned) return [];
  const out: Array<'Đ' | 'CĐ'> = [];
  // Split by whitespace so Vietnamese accented marks Đ / CĐ match cleanly without ASCII \b pitfalls
  const parts = cleaned.split(/\s+/);
  for (let i = 0; i < parts.length; i++) {
    const tok = parts[i];
    const twoWord = `${tok} ${parts[i + 1] || ''}`.trim();
    if (/^chưa\s*đạt$/i.test(twoWord)) {
      out.push('CĐ');
      i += 1;
      continue;
    }
    const norm = normalizeQualitativeMark(tok.replace(/[^A-Za-zĐđẠạƯư]/g, ''));
    if (norm) out.push(norm);
  }
  return out;
}

/**
 * Parses a Vietnamese Circular 22/2021 gradebook OCR text string into structured
 * numeric + qualitative subject records with per-cell confidence scores.
 */
export function parseTt22GradebookOcrText(
  rawText: string,
  options?: { baseOcrConfidence?: number },
): Tt22DeterministicParseOutput | null {
  const lines = preprocessOcrLines(rawText);
  if (lines.length === 0) return null;

  const baseConf = Math.max(
    55,
    Math.min(
      98,
      Math.round(
        typeof options?.baseOcrConfidence === 'number' && Number.isFinite(options.baseOcrConfidence)
          ? options.baseOcrConfidence <= 1
            ? options.baseOcrConfidence * 100
            : options.baseOcrConfidence
          : 92,
      ),
    ),
  );

  let detectedName = '';
  let detectedClass = '';
  let detectedYear = '';
  let detectedSemester: 'HK1' | 'HK2' = 'HK1';
  let hasTargetColumn = false;

  const numericMap = new Map<SchoolSubjectCode, ExtractedSchoolReportPayload['numeric_subjects'][number]>();
  const qualitativeMap = new Map<SchoolSubjectCode, ExtractedSchoolReportPayload['qualitative_subjects'][number]>();
  const cellConfidences: Tt22OcrCellConfidence[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];

    if (TARGET_COL_HEADER_RE.test(line)) {
      hasTargetColumn = true;
    }

    // Stop reading footer summary / bottom navigation bar
    if (STOP_SECTION_RE.test(line) && (numericMap.size > 0 || qualitativeMap.size > 0)) {
      break;
    }

    // Extract academic year (e.g. "6A9 (2026-2027)" or "Năm học: 2026-2027")
    const yearMatch = line.match(/\b(20\d{2}\s*[-–]\s*20\d{2})\b/);
    if (yearMatch && !detectedYear) {
      detectedYear = yearMatch[1].replace(/\s+/g, '').replace('–', '-');
    }

    // Extract school class (e.g. "Học sinh lớp 6A9 (2026-2027)" or "9A5 (2026-2027)")
    const classMatch = line.match(/(?:lớp\s*[:\-]?\s*)?(\b(?:[6-9]|1[0-2])[A-Z]\d{1,2}\b)/i);
    if (classMatch && !detectedClass) {
      detectedClass = classMatch[1].toUpperCase();
      // On vnEdu mobile header card, student full name sits directly on the line after "Học sinh lớp 6A9"
      if (/^học\s*sinh\s*lớp\b/i.test(line) && !detectedName && idx + 1 < lines.length) {
        const candidate = lines[idx + 1];
        if (
          candidate.length >= 5 &&
          candidate.length <= 48 &&
          !/\d/.test(candidate) &&
          !HEADER_SKIP_RE.test(candidate) &&
          !matchSubjectPrefix(candidate)
        ) {
          detectedName = candidate;
        }
      }
    }

    // Explicit student name label
    const explicitNameMatch = line.match(/(?:họ\s*(?:và\s*)?tên|học\s*sinh)\s*[:\-]\s*(.+)/i);
    if (explicitNameMatch && !detectedName && !/^lớp\b/i.test(explicitNameMatch[1].trim())) {
      detectedName = explicitNameMatch[1].trim();
      continue;
    }

    if (/học\s*kỳ\s*2|\bhk\s*2\b/i.test(line)) {
      detectedSemester = 'HK2';
      continue;
    }
    if (/học\s*kỳ\s*1|\bhk\s*1\b/i.test(line)) {
      detectedSemester = 'HK1';
      continue;
    }

    if (HEADER_SKIP_RE.test(line)) continue;

    const matched = matchSubjectPrefix(line);
    if (!matched) continue;

    const { code, remainder } = matched;
    if (!remainder) continue;

    // 1) Qualitative Subject (GDTC, NGHE_THUAT, DIA_PHUONG, TRAI_NGHIEM)
    if (QUALITATIVE_CODES.has(code)) {
      let dgtx: Array<'Đ' | 'CĐ'> = [];
      let gk: 'Đ' | 'CĐ' | null = null;
      let ck: 'Đ' | 'CĐ' | null = null;
      let tbm: 'Đ' | 'CĐ' | null = null;

      if (remainder.includes('|')) {
        const parts = remainder.split('|').map((p) => p.trim());
        dgtx = extractQualitativeTokens(parts[0] || '');
        gk = extractQualitativeTokens(parts[1] || '')[0] ?? null;
        ck = extractQualitativeTokens(parts[2] || '')[0] ?? null;
        tbm = extractQualitativeTokens(parts[3] || '')[0] ?? null;
      } else {
        const tokens = extractQualitativeTokens(remainder);
        if (tokens.length === 1) {
          dgtx = [tokens[0]];
        } else if (tokens.length === 2) {
          dgtx = [tokens[0]];
          gk = tokens[1];
        } else if (tokens.length === 3) {
          dgtx = [tokens[0]];
          gk = tokens[1];
          ck = tokens[2];
        } else if (tokens.length >= 4) {
          dgtx = tokens.slice(0, tokens.length - 3);
          gk = tokens[tokens.length - 3];
          ck = tokens[tokens.length - 2];
          tbm = tokens[tokens.length - 1];
        }
      }

      if (dgtx.length === 0 && !gk && !ck && !tbm) continue;

      qualitativeMap.set(code, { subject_code: code, dgtx, gk, ck, tbm });
      const qConf = Math.min(96, baseConf);
      if (gk) {
        cellConfidences.push({
          subjectCode: code,
          field: 'gk',
          value: gk,
          confidence: qConf,
          needsReview: qConf < 80,
        });
      }
      continue;
    }

    // 2) Numeric Subject (8 TT22 scored subjects)
    let dgtx: number[] = [];
    let gk: number | null = null;
    let ck: number | null = null;
    let tbm: number | null = null;
    let rowConfidence = baseConf;
    let ambiguityReason = '';

    if (remainder.includes('|')) {
      const rawParts = remainder.split('|').map((p) => p.trim());
      // Drop trailing ĐMT column if table has 5 pipe columns (ĐGTX | GK | CK | TBM | ĐMT)
      const parts = hasTargetColumn && rawParts.length >= 5 ? rawParts.slice(0, 4) : rawParts;
      const dgtxToks = extractNumericTokens(parts[0] || '');
      const gkToks = extractNumericTokens(parts[1] || '');
      const ckToks = extractNumericTokens(parts[2] || '');
      const tbmToks = extractNumericTokens(parts[3] || '');
      dgtx = dgtxToks.map((t) => t.value);
      gk = gkToks[0]?.value ?? null;
      ck = ckToks[0]?.value ?? null;
      tbm = tbmToks[0]?.value ?? null;
      if ([...dgtxToks, ...gkToks, ...ckToks, ...tbmToks].some((t) => t.suspicious)) {
        rowConfidence = Math.min(rowConfidence, 74);
        ambiguityReason = 'Số thập phân 2 chữ số cần giáo viên xác nhận';
      }
    } else if (/\b(?:gk|ck|tbm|đmt|dmt)\b/i.test(remainder)) {
      // Labeled inline format: "8.5 9 GK 8.0 CK 9.0 ĐMT 9.5"
      const withoutTarget = remainder.replace(/\b(?:đmt|dmt|điểm\s*mt)\s*[:=]?\s*\d+(?:[.,]\d+)?/gi, '');
      const gkM = withoutTarget.match(/\bgk\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
      const ckM = withoutTarget.match(/\bck\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
      const tbmM = withoutTarget.match(/\btbm\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
      const beforeLabels = withoutTarget.split(/\b(?:gk|ck|tbm)\b/i)[0] || '';
      dgtx = extractNumericTokens(beforeLabels).map((t) => t.value);
      gk = gkM ? parseVnScore(gkM[1]) : null;
      ck = ckM ? parseVnScore(ckM[1]) : null;
      tbm = tbmM ? parseVnScore(tbmM[1]) : null;
    } else {
      // Space-separated OCR row from mobile screenshot (e.g. "Ngoại ngữ 4.5 6.5 7")
      const toks = extractNumericTokens(remainder);
      if (toks.length === 0) continue;
      // Strip trailing ĐMT target score when header indicated ĐMT column and >= 2 tokens exist
      const effectiveToks = hasTargetColumn && toks.length >= 2 ? toks.slice(0, -1) : toks;
      const values = effectiveToks.map((t) => t.value);

      if (values.length === 1) {
        dgtx = [values[0]];
        rowConfidence = Math.min(rowConfidence, 76);
        ambiguityReason = 'Chỉ có 1 điểm trên dòng — xác nhận thuộc cột ĐGTX hay GK';
      } else if (values.length === 2) {
        dgtx = [values[0]];
        gk = values[1];
      } else if (values.length === 3) {
        dgtx = [values[0], values[1]];
        gk = values[2];
      } else if (values.length === 4) {
        dgtx = [values[0], values[1], values[2]];
        gk = values[3];
      } else if (values.length === 5) {
        dgtx = [values[0], values[1], values[2]];
        gk = values[3];
        ck = values[4];
      } else {
        dgtx = values.slice(0, values.length - 3);
        gk = values[values.length - 3];
        ck = values[values.length - 2];
        tbm = values[values.length - 1];
      }

      if (effectiveToks.some((t) => t.suspicious)) {
        rowConfidence = Math.min(rowConfidence, 72);
        ambiguityReason = 'Phát hiện số thập phân bất thường từ OCR';
      }
    }

    if (dgtx.length === 0 && gk === null && ck === null && tbm === null) continue;

    numericMap.set(code, {
      subject_code: code,
      dgtx,
      gk,
      ck,
      tbm,
      confidence: Number((rowConfidence / 100).toFixed(2)),
    });

    if (dgtx.length > 0) {
      cellConfidences.push({
        subjectCode: code,
        field: 'dgtx',
        value: dgtx.join(' '),
        confidence: rowConfidence,
        needsReview: rowConfidence < 80,
        reason: ambiguityReason || undefined,
      });
    }
    if (gk !== null) {
      const gkConf = gk < 5.0 ? Math.min(rowConfidence, 78) : rowConfidence;
      cellConfidences.push({
        subjectCode: code,
        field: 'gk',
        value: String(gk),
        confidence: gkConf,
        needsReview: gkConf < 80,
        reason: gk < 5.0 ? 'Điểm dưới trung bình (< 5.0) — kiểm tra kỹ trước khi chốt' : ambiguityReason || undefined,
      });
    }
    if (ck !== null) {
      cellConfidences.push({
        subjectCode: code,
        field: 'ck',
        value: String(ck),
        confidence: rowConfidence,
        needsReview: rowConfidence < 80,
      });
    }
    if (tbm !== null) {
      cellConfidences.push({
        subjectCode: code,
        field: 'tbm',
        value: String(tbm),
        confidence: rowConfidence,
        needsReview: rowConfidence < 80,
      });
    }
  }

  const numericSubjects = Array.from(numericMap.values());
  const qualitativeSubjects = Array.from(qualitativeMap.values());
  if (numericSubjects.length === 0 && qualitativeSubjects.length === 0) {
    return null;
  }

  const avgConfidence =
    cellConfidences.length > 0
      ? Math.round(
          cellConfidences.reduce((sum, c) => sum + c.confidence, 0) / cellConfidences.length,
        )
      : baseConf;

  const lowConfidenceCount = cellConfidences.filter((c) => c.needsReview).length;

  return {
    extracted: {
      detected_student_name: detectedName || null,
      detected_class: detectedClass || null,
      detected_academic_year: detectedYear || null,
      detected_semester: detectedSemester,
      confidence_overall: Number((avgConfidence / 100).toFixed(2)),
      numeric_subjects: numericSubjects,
      qualitative_subjects: qualitativeSubjects,
    },
    cellConfidences,
    lowConfidenceCount,
    ignoredTargetColumn: hasTargetColumn,
  };
}

/**
 * Zero-LLM Worker/Client entry point replacing legacy Gemini Vision OCR.
 * Accepts client-side WASM OCR text (or structured text) and returns parsed TT22 gradebook data.
 */
export function extractSchoolReportDeterministic(params: {
  ocrText?: string;
  baseOcrConfidence?: number;
}): DeterministicGradebookExtractSuccess | DeterministicGradebookExtractFailure {
  const raw = String(params.ocrText || '').trim();
  if (!raw) {
    return {
      ok: false,
      reason: 'NEEDS_OCR_TEXT',
      error:
        'Hệ thống vận hành 100% Zero-LLM. Vui lòng quét ảnh bằng OCR WASM trên trình duyệt hoặc dán văn bản bảng điểm để bóc tách tức thì.',
    };
  }
  const parsed = parseTt22GradebookOcrText(raw, {
    baseOcrConfidence: params.baseOcrConfidence,
  });
  if (!parsed) {
    return {
      ok: false,
      reason: 'NEEDS_OCR_TEXT',
      error:
        'Chưa nhận diện được dòng môn học chuẩn Thông tư 22 từ văn bản OCR. Thầy/cô vui lòng kiểm tra lại ảnh chụp hoặc chỉnh tay các ô điểm.',
    };
  }
  return {
    ok: true,
    extracted: parsed.extracted,
    cellConfidences: parsed.cellConfidences,
    lowConfidenceCount: parsed.lowConfidenceCount,
    provider: params.baseOcrConfidence ? 'CLIENT_WASM_OCR' : 'STRUCTURED_TEXT',
  };
}
