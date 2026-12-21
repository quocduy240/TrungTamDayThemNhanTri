import type { SchoolScoreSemester, SchoolSubjectCode } from '../types.ts';
import {
  normalizeQualitativeMark,
  normalizeSubjectCode,
  parseVnScore,
  SCHOOL_SUBJECT_CATALOG,
  stripVietnameseDiacritics,
  type ExtractedSchoolReportPayload,
} from './schoolGradebookEngine.ts';

export interface OcrWordBox {
  text: string;
  confidence: number;
  bbox: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

export interface ClientOcrProgress {
  stage: 'PREPROCESSING' | 'LOADING_ENGINE' | 'RECOGNIZING' | 'PARSING' | 'DONE';
  progress: number; // 0..100
  message: string;
}

export interface ClientGradebookOcrResult {
  extracted: ExtractedSchoolReportPayload & {
    detected_academic_year?: string | null;
    has_dmt_column?: boolean;
  };
  rawText: string;
  wordCount: number;
}

interface ColumnLayout {
  subjectRightX: number;
  dgtxLeftX: number;
  dgtxRightX: number;
  gkLeftX: number;
  gkRightX: number;
  ckLeftX: number;
  ckRightX: number;
  tbmLeftX: number;
  tbmRightX: number;
  dmtLeftX: number | null;
  hasDmtColumn: boolean;
  headerBottomY: number;
}

interface TextLineGroup {
  y0: number;
  y1: number;
  yCenter: number;
  words: OcrWordBox[];
  fullText: string;
}

function groupWordsIntoLines(words: OcrWordBox[]): TextLineGroup[] {
  const valid = words
    .filter((w) => w.text && w.text.trim().length > 0 && w.bbox.x1 > w.bbox.x0 && w.bbox.y1 > w.bbox.y0)
    .sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);

  const lines: TextLineGroup[] = [];
  for (const w of valid) {
    const wCenter = (w.bbox.y0 + w.bbox.y1) / 2;
    const wHeight = Math.max(8, w.bbox.y1 - w.bbox.y0);
    let matched: TextLineGroup | null = null;
    for (const line of lines) {
      const lineHeight = Math.max(8, line.y1 - line.y0);
      const tolerance = Math.max(lineHeight, wHeight) * 0.58;
      if (Math.abs(wCenter - line.yCenter) <= tolerance) {
        matched = line;
        break;
      }
    }
    if (matched) {
      matched.words.push(w);
      matched.y0 = Math.min(matched.y0, w.bbox.y0);
      matched.y1 = Math.max(matched.y1, w.bbox.y1);
      matched.yCenter = (matched.y0 + matched.y1) / 2;
    } else {
      lines.push({
        y0: w.bbox.y0,
        y1: w.bbox.y1,
        yCenter: wCenter,
        words: [w],
        fullText: '',
      });
    }
  }

  for (const line of lines) {
    line.words.sort((a, b) => a.bbox.x0 - b.bbox.x0);
    line.fullText = line.words.map((w) => w.text.trim()).join(' ').replace(/\s+/g, ' ').trim();
  }

  return lines.sort((a, b) => a.yCenter - b.yCenter);
}

function detectColumnLayout(lines: TextLineGroup[], imageWidth: number): ColumnLayout {
  const width = Math.max(320, imageWidth);
  const fullDocClean = stripVietnameseDiacritics(lines.map((l) => l.fullText).join(' '));
  const mentionsDmtFooter =
    fullDocClean.includes('diem muc tieu') ||
    fullDocClean.includes('diem mt') ||
    /\bdmt\b/.test(fullDocClean);

  // Locate table header line containing ĐGTX / GK / CK / TBM (and optionally ĐMT)
  for (const line of lines) {
    const cleanLine = stripVietnameseDiacritics(line.fullText);
    const hasDgtx = cleanLine.includes('dgtx') || cleanLine.includes('tx');
    const hasGk = /\bgk\b/.test(cleanLine);
    const hasCk = /\bck\b/.test(cleanLine);
    const hasTbm = /\btbm\b/.test(cleanLine);
    if ((hasDgtx && (hasGk || hasCk || hasTbm)) || (hasGk && hasCk && hasTbm)) {
      let dgtxX: number | null = null;
      let gkX: number | null = null;
      let ckX: number | null = null;
      let tbmX: number | null = null;
      let dmtX: number | null = null;

      for (const w of line.words) {
        const token = stripVietnameseDiacritics(w.text).replace(/\s+/g, '');
        const cx = (w.bbox.x0 + w.bbox.x1) / 2;
        if ((token === 'dgtx' || token === 'ogtx' || token === 'gtx') && dgtxX === null) {
          dgtxX = cx;
        } else if (token === 'gk' && gkX === null) {
          gkX = cx;
        } else if (token === 'ck' && ckX === null) {
          ckX = cx;
        } else if ((token === 'tbm' || token === 'tb') && tbmX === null) {
          tbmX = cx;
        } else if ((token === 'dmt' || token === 'omt' || token === 'mt') && dmtX === null) {
          dmtX = cx;
        }
      }

      const hasDmt = dmtX !== null || mentionsDmtFooter;
      const effDgtx = dgtxX ?? (hasDmt ? width * 0.45 : width * 0.51);
      const effGk = gkX ?? (hasDmt ? width * 0.62 : width * 0.72);
      const effCk = ckX ?? (hasDmt ? width * 0.72 : width * 0.82);
      const effTbm = tbmX ?? (hasDmt ? width * 0.83 : width * 0.92);
      const effDmt = dmtX ?? (hasDmt ? width * 0.935 : null);

      const subjectRightX = Math.max(width * 0.30, Math.min(width * 0.42, effDgtx - (effGk - effDgtx) * 0.62));
      const dgtxRightX = (effDgtx + effGk) / 2 + (effGk - effDgtx) * 0.16;
      const gkRightX = (effGk + effCk) / 2;
      const ckRightX = (effCk + effTbm) / 2;
      const dmtLeftX = effDmt !== null ? (effTbm + effDmt) / 2 : null;
      const tbmRightX = dmtLeftX ?? width;

      return {
        subjectRightX,
        dgtxLeftX: subjectRightX,
        dgtxRightX,
        gkLeftX: dgtxRightX,
        gkRightX,
        ckLeftX: gkRightX,
        ckRightX,
        tbmLeftX: ckRightX,
        tbmRightX,
        dmtLeftX,
        hasDmtColumn: hasDmt,
        headerBottomY: line.y1,
      };
    }
  }

  // Fallback proportions tuned directly to the 19 real vnEdu/SMAS mobile screenshots
  if (mentionsDmtFooter) {
    return {
      subjectRightX: width * 0.35,
      dgtxLeftX: width * 0.35,
      dgtxRightX: width * 0.56,
      gkLeftX: width * 0.56,
      gkRightX: width * 0.67,
      ckLeftX: width * 0.67,
      ckRightX: width * 0.77,
      tbmLeftX: width * 0.77,
      tbmRightX: width * 0.88,
      dmtLeftX: width * 0.88,
      hasDmtColumn: true,
      headerBottomY: 0,
    };
  }

  return {
    subjectRightX: width * 0.365,
    dgtxLeftX: width * 0.365,
    dgtxRightX: width * 0.68,
    gkLeftX: width * 0.68,
    gkRightX: width * 0.785,
    ckLeftX: width * 0.785,
    ckRightX: width * 0.885,
    tbmLeftX: width * 0.885,
    tbmRightX: width,
    dmtLeftX: null,
    hasDmtColumn: false,
    headerBottomY: 0,
  };
}

function extractNumericTokensFromWords(words: OcrWordBox[]): number[] {
  const scores: number[] = [];
  for (const w of words) {
    const cleaned = w.text
      .trim()
      .replace(/[|,;]/g, '.')
      .replace(/^[([{"']+|[)\]}"']+$/g, '');
    if (!cleaned) continue;
    // Handle OCR accidentally sticking two scores or decimal scores together like "9.5" or "10" or "8,5"
    const direct = parseVnScore(cleaned);
    if (direct !== null) {
      scores.push(direct);
      continue;
    }
    // Common OCR digit confusions inside pure score columns (e.g. "l0" -> "10", "8.S" -> "8.5", "O" -> "0")
    const fixed = cleaned
      .replace(/^[lI]0$/, '10')
      .replace(/[Oo]/g, '0')
      .replace(/[Ss]/g, '5')
      .replace(/,/g, '.');
    const fixedScore = parseVnScore(fixed);
    if (fixedScore !== null) {
      scores.push(fixedScore);
      continue;
    }
    // Extract embedded decimal scores if noise punctuation attached (e.g. "(4.5)")
    const matches = fixed.match(/\b(?:10(?:\.0)?|[0-9](?:\.[0-9]{1,2})?)\b/g);
    if (matches) {
      for (const m of matches) {
        const val = parseVnScore(m);
        if (val !== null) scores.push(val);
      }
    }
  }
  return scores;
}

function extractQualitativeTokensFromWords(words: OcrWordBox[]): Array<'Đ' | 'CĐ'> {
  const marks: Array<'Đ' | 'CĐ'> = [];
  for (const w of words) {
    const raw = w.text.trim();
    if (!raw) continue;
    const direct = normalizeQualitativeMark(raw);
    if (direct) {
      marks.push(direct);
      continue;
    }
    // Tesseract Vietnamese sometimes reads isolated "Đ" as "Ð", "D", "B" (rare), or "Đ."
    const stripped = raw.replace(/[.,:;!?'"()[\]]/g, '').toUpperCase();
    if (stripped === 'Đ' || stripped === 'Ð' || stripped === 'D') {
      marks.push('Đ');
    } else if (stripped === 'CĐ' || stripped === 'CD' || stripped === 'CÐ') {
      marks.push('CĐ');
    }
  }
  return marks;
}

function matchSubjectFromLabel(rawLabel: string): SchoolSubjectCode | null {
  const clean = stripVietnameseDiacritics(rawLabel);
  if (!clean || clean.length < 2) return null;

  // Reject header / summary / nav noise lines
  if (
    clean.includes('mon hoc') ||
    clean.includes('bang diem') ||
    clean.includes('danh gia bang') ||
    clean.includes('ket qua hoc tap') ||
    clean.includes('ket qua ren luyen') ||
    clean.includes('tong ket') ||
    clean.includes('trang chu') ||
    clean.includes('bang tin') ||
    clean.includes('ca nhan') ||
    clean.includes('luu y') ||
    clean.includes('muc tieu') ||
    clean.includes('hoc ky')
  ) {
    return null;
  }

  const direct = normalizeSubjectCode(rawLabel);
  if (direct) return direct;

  // Partial/truncated OCR matching for wrapped rows seen in screenshots
  if (clean.includes('toan')) return 'TOAN';
  if (clean.includes('ngu van') || clean === 'van') return 'VAN';
  if (clean.includes('lich su') || clean.includes('dia li') || clean.includes('dia ly')) return 'SU_DIA';
  if (clean.includes('khoa hoc tu') || clean.includes('khtn')) return 'KHTN';
  if (clean.includes('tin hoc') || clean === 'tin') return 'TIN';
  if (clean.includes('ngoai ngu') || clean.includes('tieng anh')) return 'ANH';
  if (clean.includes('gdcd') || clean.includes('cong dan')) return 'GDCD';
  if (clean.includes('cong nghe')) return 'CONG_NGHE';
  if (clean.includes('the chat') || clean.includes('gdtc')) return 'GDTC';
  if (clean.includes('nghe thuat')) return 'NGHE_THUAT';
  if (clean.includes('dia phuong') || clean.includes('noi dung giao duc')) return 'DIA_PHUONG';
  if (clean.includes('trai nghiem') || clean.includes('huong nghiep') || clean.includes('hoat dong trai')) {
    return 'TRAI_NGHIEM';
  }
  return null;
}

function isContinuationLine(cleanText: string): boolean {
  return (
    cleanText === 'nhien' ||
    cleanText === 'dia li' ||
    cleanText === 'dia ly' ||
    cleanText === 'cua dia phuong' ||
    cleanText === 'dia phuong' ||
    cleanText === 'nghiep' ||
    cleanText === 'nghiem huong' ||
    cleanText === 'huong nghiep' ||
    cleanText === 'nghiem huong nghiep' ||
    cleanText === 'tu nhien' ||
    cleanText === 'va dia li'
  );
}

/**
 * Pure deterministic layout-aware parser that turns OCR word bounding boxes (from Tesseract or any OCR engine)
 * into a structured Circular 22 gradebook payload.
 * Tested directly against all layout variants seen across the 19 Vietnamese school screenshots:
 * - Standard 5-column (Môn học | ĐGTX | GK | CK | TBM)
 * - 6-column with ĐMT / Điểm MT (explicitly ignored so target scores never pollute TBM/CK/GK)
 * - Multi-line wrapped subject names ("Khoa học tự / nhiên", "Hoạt động trải / nghiệm, hướng / nghiệp")
 * - Empty ĐGTX + filled GK ("Công nghệ | [blank] | 9.8")
 * - Red < 5.0 scores ("4.5 6.5")
 * - Scrolled/partial screenshots without top header or with bottom nav bar
 */
export function parseOcrWordsToGradebook(
  words: OcrWordBox[],
  imageWidth: number,
  imageHeight: number,
): ClientGradebookOcrResult {
  const lines = groupWordsIntoLines(words);
  const rawText = lines.map((l) => l.fullText).join('\n');
  const layout = detectColumnLayout(lines, imageWidth);

  let detectedStudentName: string | null = null;
  let detectedClass: string | null = null;
  let detectedAcademicYear: string | null = null;
  let detectedSemester: SchoolScoreSemester | null = null;

  // 1. Extract metadata from top banner & dropdowns
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const text = line.fullText;
    const clean = stripVietnameseDiacritics(text);

    // Match "Học sinh lớp 6A9 (2026-2027)" or dropdown "9A5 (2026-2027)"
    const classYearMatch = text.match(/\b(\d{1,2}\s*[A-Za-z]\s*\d{1,2})\s*\(\s*(20\d{2}\s*[-–]\s*20\d{2})\s*\)/i);
    if (classYearMatch) {
      if (!detectedClass) detectedClass = classYearMatch[1].replace(/\s+/g, '').toUpperCase();
      if (!detectedAcademicYear) {
        detectedAcademicYear = classYearMatch[2].replace(/\s+/g, '').replace('–', '-');
      }
      // If this is the "Học sinh lớp ..." line in the blue header, the very next line is the student's full name!
      if (clean.includes('hoc sinh lop') && !detectedStudentName && i + 1 < lines.length) {
        const candidateLine = lines[i + 1];
        const candText = candidateLine.fullText.trim();
        const candClean = stripVietnameseDiacritics(candText);
        if (
          candText.length >= 4 &&
          candText.length <= 50 &&
          !/\d/.test(candText) &&
          !candClean.includes('hoc ky') &&
          !candClean.includes('bang diem') &&
          !candClean.includes('tong ket') &&
          candidateLine.y0 - line.y1 < Math.max(80, imageHeight * 0.08)
        ) {
          detectedStudentName = candText;
        }
      }
    } else if (!detectedClass) {
      const clsOnly = text.match(/lớp\s*[:\-]?\s*(\d{1,2}[A-Za-z]\d{1,2})/i);
      if (clsOnly) detectedClass = clsOnly[1].toUpperCase();
    }

    if (!detectedAcademicYear) {
      const yrMatch = text.match(/\b(20\d{2})\s*[-–]\s*(20\d{2})\b/);
      if (yrMatch) detectedAcademicYear = `${yrMatch[1]}-${yrMatch[2]}`;
    }

    if (!detectedSemester) {
      if (/học\s*k[ỳì]\s*2|\bhk\s*2\b|\bhk\s*ii\b/i.test(text)) {
        detectedSemester = 'HK2';
      } else if (/học\s*k[ỳì]\s*1|\bhk\s*1\b|\bhk\s*i\b/i.test(text)) {
        detectedSemester = 'HK1';
      }
    }
  }

  // 2. Identify subject row bands strictly from subject-column words so vertically centered
  // score tokens in ĐGTX/GK never bridge or scramble 2-line / 3-line wrapped subject names!
  interface SubjectBand {
    code: SchoolSubjectCode;
    y0: number;
    y1: number;
    labelText: string;
    scoreWords: OcrWordBox[];
  }

  const subjectColWords = words.filter(
    (w) =>
      w.text &&
      w.text.trim().length > 0 &&
      (w.bbox.x0 + w.bbox.x1) / 2 < layout.subjectRightX &&
      (w.bbox.y0 + w.bbox.y1) / 2 >= layout.headerBottomY - 4,
  );
  const subjectLines = groupWordsIntoLines(subjectColWords);

  const bands: SubjectBand[] = [];
  const bottomCutoffY = imageHeight * 0.935; // Ignore bottom mobile nav ("Trang chủ | KQ học tập | Cá nhân")

  for (let i = 0; i < subjectLines.length; i++) {
    const line = subjectLines[i];
    if (line.y0 > bottomCutoffY) {
      const cleanBottom = stripVietnameseDiacritics(line.fullText);
      if (
        cleanBottom.includes('trang chu') ||
        cleanBottom.includes('kq hoc tap') ||
        cleanBottom.includes('ca nhan') ||
        cleanBottom.includes('bang tin')
      ) {
        continue;
      }
    }

    const leftText = line.fullText;
    const cleanLeft = stripVietnameseDiacritics(leftText);

    // If this line is a wrapped continuation of the previous subject row (e.g., "nhiên" under "Khoa học tự")
    if (bands.length > 0 && leftText && isContinuationLine(cleanLeft)) {
      const prevBand = bands[bands.length - 1];
      if (line.y0 - prevBand.y1 < Math.max(45, imageHeight * 0.04)) {
        prevBand.y1 = Math.max(prevBand.y1, line.y1);
        prevBand.labelText = `${prevBand.labelText} ${leftText}`;
        continue;
      }
    }

    // Try single-line subject match first, then combined 2-line/3-line lookahead for wrapped titles
    let matchedCode = matchSubjectFromLabel(leftText);
    let bandY1 = line.y1;
    let combinedLabel = leftText;

    if (!matchedCode && leftText && i + 1 < subjectLines.length) {
      const nextLine = subjectLines[i + 1];
      if (nextLine.y0 - line.y1 < Math.max(45, imageHeight * 0.04)) {
        const tryTwo = matchSubjectFromLabel(`${leftText} ${nextLine.fullText}`);
        if (tryTwo) {
          matchedCode = tryTwo;
          bandY1 = Math.max(bandY1, nextLine.y1);
          combinedLabel = `${leftText} ${nextLine.fullText}`;
          i += 1;
        } else if (i + 2 < subjectLines.length) {
          const thirdLine = subjectLines[i + 2];
          if (thirdLine.y0 - nextLine.y1 < Math.max(45, imageHeight * 0.04)) {
            const tryThree = matchSubjectFromLabel(
              `${leftText} ${nextLine.fullText} ${thirdLine.fullText}`,
            );
            if (tryThree) {
              matchedCode = tryThree;
              bandY1 = Math.max(bandY1, thirdLine.y1);
              combinedLabel = `${leftText} ${nextLine.fullText} ${thirdLine.fullText}`;
              i += 2;
            }
          }
        }
      }
    }

    if (matchedCode) {
      const already = bands.find((b) => b.code === matchedCode);
      if (!already) {
        bands.push({
          code: matchedCode,
          y0: line.y0,
          y1: bandY1,
          labelText: combinedLabel,
          scoreWords: [],
        });
      }
    }
  }

  // 3. Assign every non-subject-column word to its nearest vertical subject band (within row bounds)
  for (let idx = 0; idx < bands.length; idx++) {
    const band = bands[idx];
    const prevBand = idx > 0 ? bands[idx - 1] : null;
    const nextBand = idx < bands.length - 1 ? bands[idx + 1] : null;
    const avgRowHeight = Math.max(24, band.y1 - band.y0);

    const minY = prevBand ? (prevBand.y1 + band.y0) / 2 : Math.max(layout.headerBottomY, band.y0 - avgRowHeight * 0.75);
    const maxY = nextBand ? (band.y1 + nextBand.y0) / 2 : band.y1 + avgRowHeight * 0.85;

    for (const w of words) {
      const cx = (w.bbox.x0 + w.bbox.x1) / 2;
      const cy = (w.bbox.y0 + w.bbox.y1) / 2;
      if (cx < layout.dgtxLeftX - 4) continue;
      // CRITICAL: Drop any word in the ĐMT ("Điểm mục tiêu") column!
      if (layout.dmtLeftX !== null && cx >= layout.dmtLeftX) continue;
      if (cy >= minY && cy <= maxY) {
        band.scoreWords.push(w);
      }
    }
  }

  // 4. Bucket each band's score words into ĐGTX / GK / CK / TBM by x-coordinate
  const numericSubjects: ExtractedSchoolReportPayload['numeric_subjects'] = [];
  const qualitativeSubjects: ExtractedSchoolReportPayload['qualitative_subjects'] = [];
  let confSum = 0;
  let confCount = 0;

  for (const band of bands) {
    const spec = SCHOOL_SUBJECT_CATALOG.find((s) => s.code === band.code);
    if (!spec) continue;

    const dgtxWords: OcrWordBox[] = [];
    const gkWords: OcrWordBox[] = [];
    const ckWords: OcrWordBox[] = [];
    const tbmWords: OcrWordBox[] = [];

    for (const w of band.scoreWords.sort((a, b) => a.bbox.x0 - b.bbox.x0)) {
      const cx = (w.bbox.x0 + w.bbox.x1) / 2;
      if (cx < layout.dgtxRightX) dgtxWords.push(w);
      else if (cx < layout.gkRightX) gkWords.push(w);
      else if (cx < layout.ckRightX) ckWords.push(w);
      else if (cx <= layout.tbmRightX) tbmWords.push(w);
    }

    const avgWordConf =
      band.scoreWords.length > 0
        ? band.scoreWords.reduce((s, w) => s + (w.confidence > 1 ? w.confidence / 100 : w.confidence), 0) /
          band.scoreWords.length
        : 0.85;

    if (spec.evalType === 'NUMERIC') {
      const dgtx = extractNumericTokensFromWords(dgtxWords);
      const gkList = extractNumericTokensFromWords(gkWords);
      const ckList = extractNumericTokensFromWords(ckWords);
      const tbmList = extractNumericTokensFromWords(tbmWords);
      const gk = gkList[0] ?? null;
      const ck = ckList[0] ?? null;
      const tbm = tbmList[0] ?? null;

      if (dgtx.length > 0 || gk !== null || ck !== null || tbm !== null) {
        numericSubjects.push({
          subject_code: band.code,
          dgtx,
          gk,
          ck,
          tbm,
          confidence: Number(Math.max(0.55, Math.min(0.98, avgWordConf)).toFixed(2)),
        });
        confSum += avgWordConf;
        confCount++;
      }
    } else {
      const dgtx = extractQualitativeTokensFromWords(dgtxWords);
      const gkList = extractQualitativeTokensFromWords(gkWords);
      const ckList = extractQualitativeTokensFromWords(ckWords);
      const tbmList = extractQualitativeTokensFromWords(tbmWords);
      const gk = gkList[0] ?? null;
      const ck = ckList[0] ?? null;
      const tbm = tbmList[0] ?? null;

      if (dgtx.length > 0 || gk || ck || tbm) {
        qualitativeSubjects.push({
          subject_code: band.code,
          dgtx,
          gk,
          ck,
          tbm,
        });
        confSum += avgWordConf;
        confCount++;
      }
    }
  }

  const confidenceOverall =
    confCount > 0
      ? Number(Math.max(0.6, Math.min(0.96, confSum / confCount)).toFixed(2))
      : bands.length > 0
        ? 0.72
        : 0.45;

  return {
    extracted: {
      detected_student_name: detectedStudentName,
      detected_class: detectedClass,
      detected_semester: detectedSemester,
      detected_academic_year: detectedAcademicYear,
      has_dmt_column: layout.hasDmtColumn,
      confidence_overall: confidenceOverall,
      numeric_subjects: numericSubjects,
      qualitative_subjects: qualitativeSubjects,
    },
    rawText,
    wordCount: words.length,
  };
}

/**
 * Merges multiple extracted gradebook payloads (e.g., Screenshot 1 = top numeric table + Screenshot 2 = bottom qualitative table)
 * without letting empty rows overwrite populated subjects.
 */
export function mergeExtractedGradebookPayloads(
  payloads: Array<
    ExtractedSchoolReportPayload & {
      detected_academic_year?: string | null;
      has_dmt_column?: boolean;
    }
  >,
): ExtractedSchoolReportPayload & {
  detected_academic_year?: string | null;
  has_dmt_column?: boolean;
} {
  let detected_student_name: string | null = null;
  let detected_class: string | null = null;
  let detected_semester: 'HK1' | 'HK2' | null = null;
  let detected_academic_year: string | null = null;
  let has_dmt_column = false;

  const numMap = new Map<string, ExtractedSchoolReportPayload['numeric_subjects'][number]>();
  const qualMap = new Map<string, ExtractedSchoolReportPayload['qualitative_subjects'][number]>();
  const confs: number[] = [];

  for (const p of payloads) {
    if (!detected_student_name && p.detected_student_name) detected_student_name = p.detected_student_name;
    if (!detected_class && p.detected_class) detected_class = p.detected_class;
    if (!detected_semester && (p.detected_semester === 'HK1' || p.detected_semester === 'HK2')) {
      detected_semester = p.detected_semester;
    }
    if (!detected_academic_year && p.detected_academic_year) detected_academic_year = p.detected_academic_year;
    if (p.has_dmt_column) has_dmt_column = true;
    if (typeof p.confidence_overall === 'number') confs.push(p.confidence_overall);

    for (const s of p.numeric_subjects || []) {
      const code = normalizeSubjectCode(s.subject_code) || s.subject_code;
      const sDgtx = Array.isArray(s.dgtx) ? s.dgtx : [];
      const existing = numMap.get(code);
      if (!existing) {
        numMap.set(code, { ...s, subject_code: code, dgtx: sDgtx });
      } else {
        const exDgtx = Array.isArray(existing.dgtx) ? existing.dgtx : [];
        numMap.set(code, {
          subject_code: code,
          dgtx: sDgtx.length >= exDgtx.length ? sDgtx : exDgtx,
          gk: s.gk ?? existing.gk ?? null,
          ck: s.ck ?? existing.ck ?? null,
          tbm: s.tbm ?? existing.tbm ?? null,
          confidence: Math.max(s.confidence ?? 0.8, existing.confidence ?? 0.8),
        });
      }
    }

    for (const q of p.qualitative_subjects || []) {
      const code = normalizeSubjectCode(q.subject_code) || q.subject_code;
      const qDgtx = Array.isArray(q.dgtx) ? q.dgtx : [];
      const existing = qualMap.get(code);
      if (!existing) {
        qualMap.set(code, { ...q, subject_code: code, dgtx: qDgtx });
      } else {
        const exDgtx = Array.isArray(existing.dgtx) ? existing.dgtx : [];
        qualMap.set(code, {
          subject_code: code,
          dgtx: qDgtx.length >= exDgtx.length ? qDgtx : exDgtx,
          gk: q.gk ?? existing.gk ?? null,
          ck: q.ck ?? existing.ck ?? null,
          tbm: q.tbm ?? existing.tbm ?? null,
        });
      }
    }
  }

  const confidence_overall =
    confs.length > 0
      ? Number((confs.reduce((a, b) => a + b, 0) / confs.length).toFixed(2))
      : 0.75;

  return {
    detected_student_name,
    detected_class,
    detected_semester,
    detected_academic_year,
    has_dmt_column,
    confidence_overall,
    numeric_subjects: Array.from(numMap.values()),
    qualitative_subjects: Array.from(qualMap.values()),
  };
}

/**
 * Preprocesses a mobile gradebook screenshot on an offscreen Canvas:
 * - Scales width to ~1600px for crisp Tesseract recognition
 * - Uses minimum-channel luminance (min(R,G,B)) blended with contrast stretch so crimson RED scores (< 5.0 like "4.5")
 *   become crisp dark black text instead of fading into gray!
 */
async function preprocessGradebookImageForOcr(
  dataUrl: string,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Không thể tải ảnh để tiền xử lý OCR.'));
    el.src = dataUrl;
  });

  const targetWidth = Math.max(1200, Math.min(1800, img.naturalWidth || img.width || 1200));
  const scale = targetWidth / Math.max(1, img.naturalWidth || img.width);
  const width = Math.round((img.naturalWidth || img.width) * scale);
  const height = Math.round((img.naturalHeight || img.height) * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas, width, height };

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // Keep top blue identity card readable (white text on blue) while boosting black & RED score text on light background
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Detect blue header banner pixels (high B, low R) -> invert white text to dark on light for Tesseract
    const isBlueBanner = b > 155 && r < 70 && b - r > 85;
    if (isBlueBanner) {
      data[i] = 250;
      data[i + 1] = 250;
      data[i + 2] = 250;
      continue;
    }

    // Detect red score ink (e.g. "4.5" in red: high R, much lower G & B) -> make crisp black!
    const isRedInk = r > 140 && g < 115 && b < 115 && r - g > 45;
    if (isRedInk) {
      data[i] = 15;
      data[i + 1] = 15;
      data[i + 2] = 15;
      continue;
    }

    // Standard light-background contrast stretch using dark-channel preservation
    const lum = Math.min(r, g, b) * 0.45 + (0.299 * r + 0.587 * g + 0.114 * b) * 0.55;
    let boosted = lum;
    if (lum > 215) boosted = 255;
    else if (lum < 125) boosted = Math.max(0, lum * 0.55);
    else boosted = ((lum - 125) / 90) * 255;

    data[i] = boosted;
    data[i + 1] = boosted;
    data[i + 2] = boosted;
  }

  ctx.putImageData(imgData, 0, 0);
  return { canvas, width, height };
}

/**
 * Runs client-side Vietnamese OCR (lazy-loaded tesseract.js) with bounding-box column parsing.
 * Zero API key required, works completely offline/in-browser as fallback or primary local scanner.
 */
export async function runClientGradebookImageOcr(
  imageDataUrl: string,
  onProgress?: (info: ClientOcrProgress) => void,
): Promise<ClientGradebookOcrResult> {
  onProgress?.({
    stage: 'PREPROCESSING',
    progress: 10,
    message: 'Đang tối ưu độ nét ảnh và bảo toàn điểm đỏ < 5.0...',
  });

  const { canvas, width, height } = await preprocessGradebookImageForOcr(imageDataUrl);

  onProgress?.({
    stage: 'LOADING_ENGINE',
    progress: 22,
    message: 'Đang nạp bộ nhận diện OCR tiếng Việt trên trình duyệt...',
  });

  const tesseractModule = await import('tesseract.js');
  const createWorkerFn =
    tesseractModule.createWorker || (tesseractModule.default as typeof tesseractModule)?.createWorker;
  if (!createWorkerFn) {
    throw new Error('Không khởi tạo được bộ OCR trình duyệt (tesseract.js).');
  }

  const worker = await createWorkerFn('vie+eng', 1, {
    logger: (m: { status?: string; progress?: number }) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.({
          stage: 'RECOGNIZING',
          progress: Math.round(30 + m.progress * 60),
          message: `Đang đọc chữ và số trên bảng điểm (${Math.round(m.progress * 100)}%)...`,
        });
      }
    },
  });

  try {
    const result = await worker.recognize(canvas, {}, { blocks: true });

    onProgress?.({
      stage: 'PARSING',
      progress: 94,
      message: 'Đang căn cột Môn học · ĐGTX · GK · CK · TBM (bỏ qua cột ĐMT)...',
    });

    const words: OcrWordBox[] = [];
    const dataAny = result.data as unknown as {
      words?: Array<{ text?: string; confidence?: number; bbox?: { x0: number; y0: number; x1: number; y1: number } }>;
      blocks?: Array<{
        paragraphs?: Array<{
          lines?: Array<{
            words?: Array<{ text?: string; confidence?: number; bbox?: { x0: number; y0: number; x1: number; y1: number } }>;
          }>;
        }>;
      }>;
    };

    if (Array.isArray(dataAny.words) && dataAny.words.length > 0) {
      for (const w of dataAny.words) {
        if (w.text && w.bbox) {
          words.push({
            text: w.text,
            confidence: typeof w.confidence === 'number' ? w.confidence : 80,
            bbox: w.bbox,
          });
        }
      }
    } else if (Array.isArray(dataAny.blocks)) {
      for (const block of dataAny.blocks) {
        for (const para of block.paragraphs || []) {
          for (const line of para.lines || []) {
            for (const w of line.words || []) {
              if (w.text && w.bbox) {
                words.push({
                  text: w.text,
                  confidence: typeof w.confidence === 'number' ? w.confidence : 80,
                  bbox: w.bbox,
                });
              }
            }
          }
        }
      }
    }

    const parsed = parseOcrWordsToGradebook(words, width, height);
    onProgress?.({
      stage: 'DONE',
      progress: 100,
      message: `Hoàn tất đọc ảnh (${parsed.extracted.numeric_subjects.length + parsed.extracted.qualitative_subjects.length} môn có điểm).`,
    });
    return parsed;
  } finally {
    await worker.terminate();
  }
}
