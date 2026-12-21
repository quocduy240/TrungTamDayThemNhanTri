import type {
  CenterPracticeScoreRecord,
  DailyStudyChecklistItem,
  DatabaseState,
  GradebookUploadSessionRecord,
  InterventionAlertRecord,
  PendingGradebookUploadRecord,
  SchoolEvalType,
  SchoolScoreAuditLog,
  SchoolScorePayloadSnapshot,
  SchoolScoreRecord,
  SchoolScoreSemester,
  SchoolScoreSourcePriority,
  SchoolSubjectCode,
  Student,
  StudentPedagogicalNote,
  UserRole,
} from '../types.ts';
import {
  summarizeStudentCircular22,
  toAppSubjectCode,
  toDbSubjectCode,
  type Circular22TermSummary,
} from '../utils/gradeCalculator.ts';
import {
  analyzeGradebookSessionDiff,
  getNextSessionNumber,
  type IncomingSubjectScoreEntry,
} from './gradebookSessionDiff.ts';

// ============================================================================
// BƯỚC 1: TỪ ĐIỂN ÁNH XẠ 12 MÔN CHUẨN THÔNG TƯ 22/2021/TT-BGDĐT
// Đồng nhất giữa App Trường chính quy <-> Excel Nhân Trí <-> Cloudflare D1
// ============================================================================

export interface SchoolSubjectSpec {
  code: SchoolSubjectCode;
  displayName: string;
  excelHeader: string;
  evalType: SchoolEvalType;
  aliases: string[];
  examKeywords: string[];
}

export const SCHOOL_SUBJECT_CATALOG: SchoolSubjectSpec[] = [
  {
    code: 'TOAN',
    displayName: 'Toán học',
    excelHeader: 'MÔN TOÁN',
    evalType: 'NUMERIC',
    aliases: ['toan', 'toan hoc', 'mon toan', 'dai so', 'hinh hoc'],
    examKeywords: ['toan', 'toán'],
  },
  {
    code: 'VAN',
    displayName: 'Ngữ văn',
    excelHeader: 'MÔN VĂN',
    evalType: 'NUMERIC',
    aliases: ['van', 'ngu van', 'mon van', 'mon ngu van'],
    examKeywords: ['van', 'văn', 'ngữ văn'],
  },
  {
    code: 'ANH',
    displayName: 'Ngoại ngữ',
    excelHeader: 'MÔN ANH',
    evalType: 'NUMERIC',
    aliases: [
      'anh',
      'tieng anh',
      'ngoai ngu',
      'ngoai ngu 1',
      'mon anh',
      'mon tieng anh',
      'english',
    ],
    examKeywords: ['anh', 'tiếng anh', 'ngoại ngữ', 'english'],
  },
  {
    code: 'KHTN',
    displayName: 'Khoa học tự nhiên',
    excelHeader: 'MÔN KHTN',
    evalType: 'NUMERIC',
    aliases: ['khtn', 'khoa hoc tu nhien', 'mon khtn', 'ly hoa sinh', 'vat ly', 'hoa hoc', 'sinh hoc'],
    examKeywords: ['khtn', 'khoa học tự nhiên', 'vật lý', 'hóa học', 'sinh học'],
  },
  {
    code: 'SU_DIA',
    displayName: 'Lịch sử và Địa lí',
    excelHeader: 'MÔN SỬ - ĐỊA',
    evalType: 'NUMERIC',
    aliases: [
      'su dia',
      'su - dia',
      'lich su va dia li',
      'lich su va dia ly',
      'lich su - dia li',
      'mon su - dia',
      'mon su dia',
      'lich su',
      'dia li',
      'dia ly',
    ],
    examKeywords: ['sử', 'địa', 'lịch sử', 'địa lí', 'địa lý'],
  },
  {
    code: 'TIN',
    displayName: 'Tin học',
    excelHeader: 'MÔN TIN HỌC',
    evalType: 'NUMERIC',
    aliases: ['tin', 'tin hoc', 'mon tin', 'mon tin hoc'],
    examKeywords: ['tin học', 'tin'],
  },
  {
    code: 'CONG_NGHE',
    displayName: 'Công nghệ',
    excelHeader: 'MÔN CÔNG NGHỆ',
    evalType: 'NUMERIC',
    aliases: ['cong nghe', 'mon cong nghe', 'cn'],
    examKeywords: ['công nghệ'],
  },
  {
    code: 'GDCD',
    displayName: 'GDCD',
    excelHeader: 'MÔN GDCD',
    evalType: 'NUMERIC',
    aliases: ['gdcd', 'giao duc cong dan', 'mon gdcd', 'giao duc kinh te va phap luat'],
    examKeywords: ['gdcd', 'công dân'],
  },
  {
    code: 'GDTC',
    displayName: 'Giáo dục thể chất',
    excelHeader: 'GDTC',
    evalType: 'QUALITATIVE',
    aliases: ['gdtc', 'giao duc the chat', 'the duc'],
    examKeywords: ['thể chất'],
  },
  {
    code: 'NGHE_THUAT',
    displayName: 'Nghệ thuật',
    excelHeader: 'NGHỆ THUẬT',
    evalType: 'QUALITATIVE',
    aliases: ['nghe thuat', 'am nhac', 'mi thuat', 'my thuat', 'nghe thuat (am nhac, mi thuat)'],
    examKeywords: ['nghệ thuật'],
  },
  {
    code: 'DIA_PHUONG',
    displayName: 'Nội dung giáo dục của địa phương',
    excelHeader: 'GD ĐỊA PHƯƠNG',
    evalType: 'QUALITATIVE',
    aliases: [
      'dia phuong',
      'gd dia phuong',
      'giao duc dia phuong',
      'noi dung giao duc cua dia phuong',
      'ndgd dia phuong',
    ],
    examKeywords: ['địa phương'],
  },
  {
    code: 'TRAI_NGHIEM',
    displayName: 'Hoạt động trải nghiệm, hướng nghiệp',
    excelHeader: 'HĐTN, HN',
    evalType: 'QUALITATIVE',
    aliases: [
      'trai nghiem',
      'hdtn',
      'hdtn hn',
      'hdtn, hn',
      'hoat dong trai nghiem',
      'hoat dong trai nghiem, huong nghiep',
      'hoat dong trai nghiem huong nghiep',
    ],
    examKeywords: ['trải nghiệm'],
  },
];

export const NUMERIC_SUBJECT_SPECS = SCHOOL_SUBJECT_CATALOG.filter(
  (s) => s.evalType === 'NUMERIC',
);
export const QUALITATIVE_SUBJECT_SPECS = SCHOOL_SUBJECT_CATALOG.filter(
  (s) => s.evalType === 'QUALITATIVE',
);

export const SCHOOL_SUBJECT_MAP: Record<SchoolSubjectCode, SchoolSubjectSpec> =
  SCHOOL_SUBJECT_CATALOG.reduce(
    (acc, item) => {
      acc[item.code] = item;
      return acc;
    },
    {} as Record<SchoolSubjectCode, SchoolSubjectSpec>,
  );

export const DEFAULT_ACADEMIC_YEAR = '2026-2027';

// ============================================================================
// TEXT, SCORE & CIRCULAR 22 FORMULA NORMALIZATION
// ============================================================================

export function stripVietnameseDiacritics(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSubjectCode(raw: string): SchoolSubjectCode | null {
  const upper = String(raw || '')
    .trim()
    .toUpperCase();
  if (upper in SCHOOL_SUBJECT_MAP) return upper as SchoolSubjectCode;

  const clean = stripVietnameseDiacritics(raw)
    .replace(/^mon\s+/, '')
    .replace(/\s*[-–—/]\s*/g, ' ')
    .trim();
  if (!clean) return null;

  for (const spec of SCHOOL_SUBJECT_CATALOG) {
    if (stripVietnameseDiacritics(spec.displayName) === clean) return spec.code;
    if (stripVietnameseDiacritics(spec.excelHeader).replace(/^mon\s+/, '') === clean) {
      return spec.code;
    }
    for (const alias of spec.aliases) {
      const normAlias = alias.replace(/\s*[-–—/]\s*/g, ' ').trim();
      if (clean === normAlias || clean.includes(normAlias)) {
        return spec.code;
      }
    }
  }
  return null;
}

export function normalizeSchoolAbbreviation(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'THCS Lý Thường Kiệt';
  const upper = stripVietnameseDiacritics(trimmed).toUpperCase();
  if (upper === 'LTK' || upper.includes('LY THUONG KIET')) return 'THCS Lý Thường Kiệt';
  if (upper === 'NT' || upper.includes('NGUYEN TRAI')) return 'THCS Nguyễn Trãi';
  if (upper === 'HV' || upper.includes('HUNG VUONG')) return 'THCS Hùng Vương';
  if (upper === 'BK' || upper.includes('BINH KHANH')) return 'THCS Bình Khánh';
  if (upper === 'MX' || upper.includes('MY XUYEN')) return 'THCS Mỹ Xuyên';
  if (upper === 'THSP' || upper.includes('THUC HANH SU PHAM')) return 'THPT Thực hành Sư phạm';
  if (upper === 'TXN' || upper.includes('THOAI NGOC HAU')) return 'THPT Chuyên Thoại Ngọc Hầu';
  if (upper === 'LL' || upper.includes('LE LOI')) return 'THCS Lê Lợi';
  return trimmed;
}

/**
 * Parses Vietnamese decimal scores from either Excel comma format ("3,5", "8,3", "10,0")
 * or School App dot format ("4.5", "9.8") into a validated float in [0.0, 10.0].
 */
export function parseVnScore(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > 10) return null;
    return Math.round(raw * 100) / 100;
  }
  const str = String(raw)
    .trim()
    .replace(/\s+/g, '')
    .replace(',', '.');
  if (!str || str === '-' || str === '--' || str.toLowerCase() === 'null') return null;
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(str)) return null;
  const val = Number(str);
  if (!Number.isFinite(val) || val < 0 || val > 10) return null;
  return Math.round(val * 100) / 100;
}

export function formatScoreDisplay(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === 'Đ' || trimmed === 'CĐ') return trimmed;
    const parsed = parseVnScore(trimmed);
    if (parsed === null) return '';
    return Number.isInteger(parsed) ? String(parsed) : String(Math.round(parsed * 10) / 10);
  }
  if (!Number.isFinite(val)) return '';
  return Number.isInteger(val) ? String(val) : String(Math.round(val * 10) / 10);
}

export function normalizeQualitativeMark(raw: unknown): 'Đ' | 'CĐ' | null {
  if (raw === null || raw === undefined) return null;
  const clean = stripVietnameseDiacritics(String(raw)).toUpperCase();
  if (!clean) return null;
  if (clean === 'CD' || clean === 'CHUA DAT' || clean === 'KHONG DAT' || clean === 'KDAT') {
    return 'CĐ';
  }
  if (clean === 'D' || clean === 'DAT') {
    return 'Đ';
  }
  return null;
}

/**
 * Circular 22/2021/TT-BGDĐT formula:
 * TBM = (sum(ĐGTX) + 2 * GK + 3 * CK) / (count(ĐGTX) + 5), rounded to 1 decimal place.
 * When CK is not available yet:
 *   - official `tbmVal` stays null (matching school app)
 *   - `provisionalTbm` computes early weighted trend so parents can monitor progress early.
 */
export function calculateCircular22Tbm(
  dgtxRaw: Array<string | number | null | undefined>,
  gkRaw: string | number | null | undefined,
  ckRaw: string | number | null | undefined,
  evalType: SchoolEvalType = 'NUMERIC',
): {
  tbmVal: string | null;
  provisionalTbm: string | null;
  tbmIsProvisional: boolean;
} {
  if (evalType === 'QUALITATIVE') {
    const marks = [
      ...dgtxRaw.map(normalizeQualitativeMark),
      normalizeQualitativeMark(gkRaw),
      normalizeQualitativeMark(ckRaw),
    ].filter((m): m is 'Đ' | 'CĐ' => m !== null);
    if (marks.length === 0) {
      return { tbmVal: null, provisionalTbm: null, tbmIsProvisional: false };
    }
    const ck = normalizeQualitativeMark(ckRaw);
    const hasCd = marks.includes('CĐ');
    if (ck) {
      return {
        tbmVal: hasCd ? 'CĐ' : 'Đ',
        provisionalTbm: hasCd ? 'CĐ' : 'Đ',
        tbmIsProvisional: false,
      };
    }
    return {
      tbmVal: null,
      provisionalTbm: hasCd ? 'CĐ' : 'Đ',
      tbmIsProvisional: true,
    };
  }

  const dgtxNums = dgtxRaw
    .map((x) => parseVnScore(x))
    .filter((n): n is number => n !== null);
  const gk = parseVnScore(gkRaw);
  const ck = parseVnScore(ckRaw);

  if (gk !== null && ck !== null && dgtxNums.length > 0) {
    const sumDgtx = dgtxNums.reduce((s, n) => s + n, 0);
    const rawTbm = (sumDgtx + 2 * gk + 3 * ck) / (dgtxNums.length + 5);
    const rounded = (Math.round(rawTbm * 10) / 10).toFixed(1);
    return {
      tbmVal: rounded,
      provisionalTbm: rounded,
      tbmIsProvisional: false,
    };
  }

  // Early provisional average when CK is missing (weights: ĐGTX=1, GK=2, CK=3 if present)
  let weightedSum = dgtxNums.reduce((s, n) => s + n, 0);
  let totalWeight = dgtxNums.length;
  if (gk !== null) {
    weightedSum += 2 * gk;
    totalWeight += 2;
  }
  if (ck !== null) {
    weightedSum += 3 * ck;
    totalWeight += 3;
  }

  if (totalWeight === 0) {
    return { tbmVal: null, provisionalTbm: null, tbmIsProvisional: false };
  }

  const prov = (Math.round((weightedSum / totalWeight) * 10) / 10).toFixed(1);
  return {
    tbmVal: null,
    provisionalTbm: prov,
    tbmIsProvisional: true,
  };
}

// ============================================================================
// IDENTITY GUARD (VIETNAMESE DIACRITIC-INSENSITIVE MATCHING)
// ============================================================================

export function compareStudentIdentity(
  detectedName: string | null | undefined,
  detectedClass: string | null | undefined,
  student: Student,
): {
  matched: boolean;
  nameSimilarity: number;
  classMatched: boolean;
  reason?: string;
} {
  const normDetectedName = stripVietnameseDiacritics(detectedName || '');
  const normExpectedName = stripVietnameseDiacritics(student.fullName || '');

  const normDetectedClass = stripVietnameseDiacritics(detectedClass || '')
    .replace(/^lop\s+/, '')
    .replace(/\s+/g, '');
  const normExpectedSchoolClass = stripVietnameseDiacritics(student.schoolClass || '')
    .replace(/^lop\s+/, '')
    .replace(/\s+/g, '');
  const normExpectedCenterClass = stripVietnameseDiacritics(student.centerClass || '')
    .replace(/^lop\s+/, '')
    .replace(/\s+/g, '');

  const classMatched =
    !normDetectedClass ||
    normDetectedClass === normExpectedSchoolClass ||
    normDetectedClass === normExpectedCenterClass ||
    (normExpectedSchoolClass.length > 0 && normDetectedClass.includes(normExpectedSchoolClass));

  if (!normDetectedName) {
    return {
      matched: true,
      nameSimilarity: 1,
      classMatched,
    };
  }

  const detTokens = normDetectedName.split(' ').filter(Boolean);
  const expTokens = normExpectedName.split(' ').filter(Boolean);
  const expSet = new Set(expTokens);
  const overlap = detTokens.filter((t) => expSet.has(t)).length;
  const maxLen = Math.max(detTokens.length, expTokens.length, 1);
  const nameSimilarity = Math.round((overlap / maxLen) * 100) / 100;

  // Match if exact inclusion or >= 60% token overlap (handles middle name truncation)
  const nameOk =
    normDetectedName === normExpectedName ||
    normDetectedName.includes(normExpectedName) ||
    normExpectedName.includes(normDetectedName) ||
    nameSimilarity >= 0.6;

  if (!nameOk) {
    return {
      matched: false,
      nameSimilarity,
      classMatched,
      reason: `Tên trên ảnh ("${detectedName}") khác với hồ sơ đang chọn ("${student.fullName}").`,
    };
  }
  return {
    matched: true,
    nameSimilarity,
    classMatched,
  };
}

// ============================================================================
// CLOSED-LOOP INTERVENTION TRIGGER (< 5.0 OR DROP >= 1.5)
// ============================================================================

function findMatchingExamAndPrep(
  db: DatabaseState,
  subjectCode: SchoolSubjectCode,
  studentGrade: number,
): {
  suggestedExamId?: string;
  suggestedExamTitle?: string;
  suggestedPrepId?: string;
  suggestedPrepTitle?: string;
} {
  const spec = SCHOOL_SUBJECT_MAP[subjectCode];
  const kws = spec.examKeywords.map((k) => stripVietnameseDiacritics(k));

  const matchesSubject = (text: string) => {
    const norm = stripVietnameseDiacritics(text);
    return kws.some((kw) => norm.includes(kw));
  };

  const exams = Array.isArray(db.exams) ? db.exams : [];
  const exactGradeExam = exams.find(
    (e) => e.grade === studentGrade && matchesSubject(`${e.subject} ${e.title}`),
  );
  const anyGradeExam = exams.find((e) => matchesSubject(`${e.subject} ${e.title}`));
  const pickedExam = exactGradeExam || anyGradeExam;

  const resources = Array.isArray(db.teacherResources) ? db.teacherResources : [];
  const exactPrep = resources.find(
    (r) =>
      (!r.grade || r.grade === studentGrade) && matchesSubject(`${r.subject} ${r.title}`),
  );
  const anyPrep = resources.find((r) => matchesSubject(`${r.subject} ${r.title}`));
  const pickedPrep = exactPrep || anyPrep;

  return {
    suggestedExamId: pickedExam?.id,
    suggestedExamTitle: pickedExam?.title,
    suggestedPrepId: pickedPrep?.id,
    suggestedPrepTitle: pickedPrep?.title,
  };
}

function getAllNumericValuesFromRecord(rec: SchoolScorePayloadSnapshot): number[] {
  const out: number[] = [];
  for (const d of rec.dgtx) {
    const v = parseVnScore(d);
    if (v !== null) out.push(v);
  }
  const gk = parseVnScore(rec.gkVal);
  if (gk !== null) out.push(gk);
  const ck = parseVnScore(rec.ckVal);
  if (ck !== null) out.push(ck);
  return out;
}

function getLatestNumericScore(rec: SchoolScorePayloadSnapshot): number | null {
  const ck = parseVnScore(rec.ckVal);
  if (ck !== null) return ck;
  const gk = parseVnScore(rec.gkVal);
  if (gk !== null) return gk;
  for (let i = rec.dgtx.length - 1; i >= 0; i--) {
    const v = parseVnScore(rec.dgtx[i]);
    if (v !== null) return v;
  }
  return null;
}

export function triggerClosedLoopInterventionIfNeeded(
  db: DatabaseState,
  student: Student,
  subjectCode: SchoolSubjectCode,
  previousSnapshot: SchoolScorePayloadSnapshot | null,
  newSnapshot: SchoolScorePayloadSnapshot,
  actorName: string,
): InterventionAlertRecord | null {
  const spec = SCHOOL_SUBJECT_MAP[subjectCode];
  if (!spec || spec.evalType !== 'NUMERIC') return null;

  const newValues = getAllNumericValuesFromRecord(newSnapshot);
  if (newValues.length === 0) return null;

  const minNewScore = Math.min(...newValues);
  const latestNew = getLatestNumericScore(newSnapshot);
  const prevLatest = previousSnapshot ? getLatestNumericScore(previousSnapshot) : null;

  // Check intra-subject drop as well (e.g. ĐGTX 7.5 -> GK 5.5)
  let dropFrom: number | undefined;
  let triggerReason: 'BELOW_5' | 'DROP_1_5' | null = null;
  let triggerScore = minNewScore;

  if (minNewScore < 5.0) {
    triggerReason = 'BELOW_5';
    triggerScore = minNewScore;
  } else if (prevLatest !== null && latestNew !== null && prevLatest - latestNew >= 1.5) {
    triggerReason = 'DROP_1_5';
    triggerScore = latestNew;
    dropFrom = prevLatest;
  } else if (newValues.length >= 2) {
    const prevVal = newValues[newValues.length - 2];
    const currVal = newValues[newValues.length - 1];
    if (prevVal - currVal >= 1.5) {
      triggerReason = 'DROP_1_5';
      triggerScore = currVal;
      dropFrom = prevVal;
    }
  }

  if (!triggerReason) return null;

  if (!Array.isArray(db.interventionAlerts)) db.interventionAlerts = [];
  if (!Array.isArray(db.studyChecklists)) db.studyChecklists = [];
  if (!Array.isArray(db.pedagogicalNotes)) db.pedagogicalNotes = [];

  // Deduplicate active OPEN/ASSIGNED alert for same student + subject + same trigger score
  const existing = db.interventionAlerts.find(
    (a) =>
      a.studentCode === student.code &&
      a.subjectCode === subjectCode &&
      a.status !== 'COMPLETED' &&
      Math.abs(a.triggerScore - triggerScore) < 0.05,
  );
  if (existing) return existing;

  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const matched = findMatchingExamAndPrep(db, subjectCode, student.grade);

  // Auto-attach practice exercise to Student Daily Checklist
  const checklistId = `chk-intv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const taskDetail = matched.suggestedExamTitle
    ? `Ôn kèm bù ${spec.displayName} (Điểm ${triggerScore.toFixed(1)}) — Làm đề: ${matched.suggestedExamTitle}`
    : matched.suggestedPrepTitle
      ? `Ôn kèm bù ${spec.displayName} (Điểm ${triggerScore.toFixed(1)}) — Xem bài soạn: ${matched.suggestedPrepTitle}`
      : `Ôn kèm bù ${spec.displayName} (Điểm ${triggerScore.toFixed(1)} < 5.0) cùng Tổ GV Trả bài`;

  const checklistItem: DailyStudyChecklistItem = {
    id: checklistId,
    date: todayIso,
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    subject: spec.displayName,
    taskTitle: taskDetail,
    studentDone: false,
    teacherVerified: false,
    teacherNote:
      triggerReason === 'BELOW_5'
        ? 'Tự động giao từ cảnh báo điểm trường dưới 5.0'
        : `Tự động giao do điểm giảm ${dropFrom ? `${dropFrom.toFixed(1)} → ${triggerScore.toFixed(1)}` : '>= 1.5 điểm'}`,
  };
  db.studyChecklists.unshift(checklistItem);

  const alert: InterventionAlertRecord = {
    id: `intv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    studentId: student.id,
    studentCode: student.code,
    studentName: student.fullName,
    centerClass: student.centerClass,
    schoolClass: student.schoolClass || '',
    subjectCode,
    triggerReason,
    triggerScore,
    previousScore: dropFrom,
    suggestedExamId: matched.suggestedExamId,
    suggestedExamTitle: matched.suggestedExamTitle,
    suggestedPrepId: matched.suggestedPrepId,
    suggestedPrepTitle: matched.suggestedPrepTitle,
    checklistItemId: checklistId,
    status: 'OPEN',
    note:
      triggerReason === 'BELOW_5'
        ? `Phát hiện điểm ${spec.displayName} đạt ${triggerScore.toFixed(1)} (< 5.0). Đã gắn bài luyện vào Checklist học sinh.`
        : `Phát hiện điểm ${spec.displayName} tụt từ ${dropFrom?.toFixed(1)} xuống ${triggerScore.toFixed(1)}.`,
    createdAt: nowIso,
  };
  db.interventionAlerts.unshift(alert);

  // Sync remedial pedagogical note for Tổ Giáo viên Trả bài
  const pedNote: StudentPedagogicalNote = {
    id: `pnote-intv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    studentId: student.id,
    studentCode: student.code,
    studentName: student.fullName,
    centerClass: student.centerClass,
    grade: student.grade,
    subject: spec.displayName,
    type: 'REMEDIAL',
    priority: 'HIGH',
    content: alert.note || taskDetail,
    weakTopic: `${spec.displayName} — Củng cố kiến thức nền (Điểm ${triggerScore.toFixed(1)})`,
    remedialPlan: matched.suggestedExamTitle
      ? `Kèm 1-1 & cho làm lại đề "${matched.suggestedExamTitle}" trong ca Trả bài gần nhất.`
      : 'Kiểm tra lại các dạng bài cơ bản và rà soát bài tập về nhà trong ca Trả bài.',
    authorName: actorName || 'Hệ thống Cảnh báo Học vụ',
    authorRole: 'MANAGER',
    createdAt: nowIso,
    resolvedByTutor: false,
  };
  db.pedagogicalNotes.unshift(pedNote);

  db.notifications.unshift({
    id: `notif-intv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    createdAt: nowIso,
    title: `Cảnh báo kèm bù ${spec.displayName}: ${student.fullName} (${triggerScore.toFixed(1)})`,
    body: `${student.centerClass} · ${alert.note}`,
    channel: 'APP',
    targetRole: 'TEACHER',
    read: false,
  });

  return alert;
}

// ============================================================================
// BƯỚC 3: RECONCILIATION ENGINE (SCHOOL OCR PRIORITY + AUDIT LOGS + DIFFS)
// ============================================================================

export interface ExtractedSchoolReportSubject {
  subject_code: string;
  dgtx?: Array<number | string | null>;
  gk?: number | string | null;
  ck?: number | string | null;
  tbm?: number | string | null;
  confidence?: number;
}

export interface ExtractedSchoolReportPayload {
  detected_student_name?: string | null;
  detected_class?: string | null;
  detected_academic_year?: string | null;
  detected_semester?: string | null;
  confidence_overall: number;
  numeric_subjects: ExtractedSchoolReportSubject[];
  qualitative_subjects: ExtractedSchoolReportSubject[];
}

function sanitizeRowValues(
  evalType: SchoolEvalType,
  dgtxRaw: Array<number | string | null | undefined> | undefined,
  gkRaw: number | string | null | undefined,
  ckRaw: number | string | null | undefined,
): SchoolScorePayloadSnapshot & { provisionalTbm: string | null; tbmIsProvisional: boolean } {
  const safeDgtx: string[] = [];
  for (const item of (dgtxRaw || []).slice(0, 6)) {
    if (evalType === 'QUALITATIVE') {
      const m = normalizeQualitativeMark(item);
      if (m) safeDgtx.push(m);
    } else {
      const n = parseVnScore(item);
      if (n !== null) safeDgtx.push(formatScoreDisplay(n));
    }
  }
  const gkVal =
    evalType === 'QUALITATIVE'
      ? normalizeQualitativeMark(gkRaw)
      : parseVnScore(gkRaw) !== null
        ? formatScoreDisplay(parseVnScore(gkRaw))
        : null;
  const ckVal =
    evalType === 'QUALITATIVE'
      ? normalizeQualitativeMark(ckRaw)
      : parseVnScore(ckRaw) !== null
        ? formatScoreDisplay(parseVnScore(ckRaw))
        : null;

  const tbmCalc = calculateCircular22Tbm(safeDgtx, gkVal, ckVal, evalType);
  return {
    dgtx: safeDgtx,
    gkVal,
    ckVal,
    tbmVal: tbmCalc.tbmVal,
    provisionalTbm: tbmCalc.provisionalTbm,
    tbmIsProvisional: tbmCalc.tbmIsProvisional,
  };
}

function computeDiffSummary(
  subjectDisplayName: string,
  oldSnap: SchoolScorePayloadSnapshot,
  newSnap: SchoolScorePayloadSnapshot,
  oldSource: SchoolScoreSourcePriority,
): { diffFields: string[]; summary: string } {
  const diffFields: string[] = [];
  const parts: string[] = [];
  const oldLabel =
    oldSource === 'EXCEL_IMPORT'
      ? 'Excel'
      : oldSource === 'TEACHER_MANUAL'
        ? 'Nhập tay'
        : 'Ảnh cũ';

  const oldDgtxStr = oldSnap.dgtx.join(' ');
  const newDgtxStr = newSnap.dgtx.join(' ');
  if (oldDgtxStr !== newDgtxStr && (oldSnap.dgtx.length > 0 || newSnap.dgtx.length > 0)) {
    diffFields.push('dgtx');
    parts.push(
      `${subjectDisplayName} ĐGTX: ${oldLabel} [${oldDgtxStr || '—'}] → Ảnh trường [${newDgtxStr || '—'}]`,
    );
  }
  if ((oldSnap.gkVal || '') !== (newSnap.gkVal || '')) {
    diffFields.push('gk');
    parts.push(
      `${subjectDisplayName} GK: ${oldLabel} ${oldSnap.gkVal || '—'} → Ảnh trường ${newSnap.gkVal || '—'}`,
    );
  }
  if ((oldSnap.ckVal || '') !== (newSnap.ckVal || '')) {
    diffFields.push('ck');
    parts.push(
      `${subjectDisplayName} CK: ${oldLabel} ${oldSnap.ckVal || '—'} → Ảnh trường ${newSnap.ckVal || '—'}`,
    );
  }
  return {
    diffFields,
    summary: parts.join(' · '),
  };
}

export function reconcileSchoolReportInState(
  db: DatabaseState,
  params: {
    student: Student;
    academicYear: string;
    semester: SchoolScoreSemester;
    extracted: ExtractedSchoolReportPayload;
    evidenceR2Key: string;
    evidenceImageUrl: string;
    actorName: string;
    confirmNameMismatch?: boolean;
  },
): {
  status: 'SYNCED' | 'NAME_MISMATCH' | 'NEEDS_MANUAL_REVIEW';
  updatedCount: number;
  conflictCount: number;
  interventionsCreated: InterventionAlertRecord[];
  conflicts: Array<{ subjectCode: SchoolSubjectCode; summary: string }>;
  identityCheck?: ReturnType<typeof compareStudentIdentity>;
  pendingUpload?: PendingGradebookUploadRecord;
  message: string;
} {
  const { student, academicYear, semester, extracted, evidenceR2Key, evidenceImageUrl, actorName } =
    params;
  if (!Array.isArray(db.schoolScores)) db.schoolScores = [];
  if (!Array.isArray(db.schoolScoreAuditLogs)) db.schoolScoreAuditLogs = [];
  if (!Array.isArray(db.pendingGradebookUploads)) db.pendingGradebookUploads = [];

  const nowIso = new Date().toISOString();

  // 1. Confidence Gate (< 0.85 -> Queue for manual review, do not blindly overwrite)
  if (
    typeof extracted.confidence_overall === 'number' &&
    extracted.confidence_overall < 0.85
  ) {
    const pending: PendingGradebookUploadRecord = {
      id: `pgbu-${Date.now()}`,
      studentId: student.id,
      studentCode: student.code,
      studentName: student.fullName,
      academicYear,
      semester,
      evidenceR2Key,
      evidenceImageUrl,
      confidenceOverall: extracted.confidence_overall,
      detectedStudentName: extracted.detected_student_name || undefined,
      detectedClass: extracted.detected_class || undefined,
      reason: 'LOW_CONFIDENCE',
      status: 'NEEDS_MANUAL_REVIEW',
      createdAt: nowIso,
    };
    db.pendingGradebookUploads.unshift(pending);
    return {
      status: 'NEEDS_MANUAL_REVIEW',
      updatedCount: 0,
      conflictCount: 0,
      interventionsCreated: [],
      conflicts: [],
      pendingUpload: pending,
      message: `Ảnh hơi mờ (độ tin cậy ${Math.round(extracted.confidence_overall * 100)}% < 85%). Hệ thống đã lưu ảnh vào hàng đợi chờ Giáo viên đối soát — em có thể chụp rõ hơn để tự động đồng bộ ngay.`,
    };
  }

  // 2. Identity Guard
  const identityCheck = compareStudentIdentity(
    extracted.detected_student_name,
    extracted.detected_class,
    student,
  );
  if (!identityCheck.matched && !params.confirmNameMismatch) {
    return {
      status: 'NAME_MISMATCH',
      updatedCount: 0,
      conflictCount: 0,
      interventionsCreated: [],
      conflicts: [],
      identityCheck,
      message:
        identityCheck.reason ||
        'Tên học sinh trên ảnh bảng điểm không khớp với tài khoản đang đăng nhập. Vui lòng xác nhận trước khi lưu.',
    };
  }

  const allExtracted: Array<{ raw: ExtractedSchoolReportSubject; forcedEval?: SchoolEvalType }> = [
    ...(extracted.numeric_subjects || []).map((raw) => ({
      raw,
      forcedEval: 'NUMERIC' as const,
    })),
    ...(extracted.qualitative_subjects || []).map((raw) => ({
      raw,
      forcedEval: 'QUALITATIVE' as const,
    })),
  ];

  let updatedCount = 0;
  let conflictCount = 0;
  const conflicts: Array<{ subjectCode: SchoolSubjectCode; summary: string }> = [];
  const interventionsCreated: InterventionAlertRecord[] = [];

  for (const item of allExtracted) {
    const code = normalizeSubjectCode(item.raw.subject_code);
    if (!code) continue;
    const spec = SCHOOL_SUBJECT_MAP[code];
    const evalType = spec.evalType;
    const sanitized = sanitizeRowValues(evalType, item.raw.dgtx, item.raw.gk, item.raw.ck);

    // Skip completely empty rows from OCR
    if (sanitized.dgtx.length === 0 && !sanitized.gkVal && !sanitized.ckVal) continue;

    const existingIdx = db.schoolScores.findIndex(
      (s) =>
        s.studentCode === student.code &&
        s.academicYear === academicYear &&
        s.semester === semester &&
        s.subjectCode === code,
    );

    const existing = existingIdx >= 0 ? db.schoolScores[existingIdx] : null;
    const prevSnapshot: SchoolScorePayloadSnapshot | null = existing
      ? {
          dgtx: [...existing.dgtx],
          gkVal: existing.gkVal,
          ckVal: existing.ckVal,
          tbmVal: existing.tbmVal,
        }
      : null;

    let hasConflict = false;
    let conflictSummary: string | undefined;

    if (existing && prevSnapshot) {
      const diff = computeDiffSummary(
        spec.displayName,
        prevSnapshot,
        sanitized,
        existing.sourcePriority,
      );
      if (diff.diffFields.length > 0) {
        hasConflict = true;
        conflictSummary = diff.summary;
        conflictCount++;
        conflicts.push({ subjectCode: code, summary: diff.summary });

        const auditLog: SchoolScoreAuditLog = {
          id: `saudit-${Date.now()}-${code}`,
          schoolScoreId: existing.id,
          studentId: student.id,
          studentCode: student.code,
          studentName: student.fullName,
          subjectCode: code,
          semester,
          oldSource: existing.sourcePriority,
          oldPayload: prevSnapshot,
          newSource: 'SCHOOL_OCR',
          newPayload: {
            dgtx: sanitized.dgtx,
            gkVal: sanitized.gkVal,
            ckVal: sanitized.ckVal,
            tbmVal: sanitized.tbmVal,
          },
          diffFields: diff.diffFields,
          evidenceImageUrl,
          createdAt: nowIso,
        };
        db.schoolScoreAuditLogs.unshift(auditLog);
      }
    }

    const nextRecord: SchoolScoreRecord = {
      id: existing?.id || `ss-${student.code}-${academicYear}-${semester}-${code}`,
      studentId: student.id,
      studentCode: student.code,
      studentName: student.fullName,
      centerClass: student.centerClass,
      academicYear,
      semester,
      schoolClass: extracted.detected_class?.trim() || student.schoolClass || existing?.schoolClass || '',
      subjectCode: code,
      evalType,
      dgtx: sanitized.dgtx,
      gkVal: sanitized.gkVal,
      ckVal: sanitized.ckVal,
      tbmVal: sanitized.tbmVal,
      provisionalTbm: sanitized.provisionalTbm,
      tbmIsProvisional: sanitized.tbmIsProvisional,
      sourcePriority: 'SCHOOL_OCR', // Always prioritize real School App score
      hasConflict,
      conflictSummary,
      evidenceR2Key,
      evidenceImageUrl,
      ocrConfidence: item.raw.confidence ?? extracted.confidence_overall,
      updatedAt: nowIso,
      updatedBy: actorName,
    };

    if (existingIdx >= 0) {
      db.schoolScores[existingIdx] = nextRecord;
    } else {
      db.schoolScores.unshift(nextRecord);
    }
    updatedCount++;

    const intervention = triggerClosedLoopInterventionIfNeeded(
      db,
      student,
      code,
      prevSnapshot,
      sanitized,
      actorName,
    );
    if (intervention) {
      interventionsCreated.push(intervention);
    }
  }

  if (conflictCount > 0) {
    db.notifications.unshift({
      id: `notif-conflict-${Date.now()}`,
      createdAt: nowIso,
      title: `Cần đối soát ${conflictCount} sai lệch điểm trường: ${student.fullName}`,
      body: conflicts
        .slice(0, 2)
        .map((c) => c.summary)
        .join(' | '),
      channel: 'APP',
      targetRole: 'MANAGER',
      read: false,
    });
  }

  return {
    status: 'SYNCED',
    updatedCount,
    conflictCount,
    interventionsCreated,
    conflicts,
    identityCheck,
    message:
      conflictCount > 0
        ? `Đã đồng bộ ${updatedCount} môn từ ảnh bảng điểm trường (ưu tiên điểm thật tại trường). Có ${conflictCount} môn sai lệch so với dữ liệu cũ đã gửi Giáo viên đối soát.`
        : `Đã đồng bộ thành công ${updatedCount} môn học chuẩn theo bảng điểm trường.`,
  };
}

// ============================================================================
// MANUAL ENTRY & RECONCILIATION RESOLUTION (CMS TAB=SCORES)
// ============================================================================

export function upsertManualSchoolScoreInState(
  db: DatabaseState,
  params: {
    studentId: string;
    academicYear?: string;
    semester: SchoolScoreSemester;
    subjectCode: SchoolSubjectCode;
    dgtx: Array<string | number | null>;
    gkVal: string | number | null;
    ckVal: string | number | null;
    sourcePriority?: SchoolScoreSourcePriority;
    verificationStatus?: 'VERIFIED' | 'PENDING_VERIFY';
    teacherNote?: string;
    evidenceR2Key?: string;
    evidenceImageUrl?: string;
    actorName: string;
  },
): { ok: true; record: SchoolScoreRecord; intervention: InterventionAlertRecord | null } | { ok: false; error: string } {
  const student = db.students.find(
    (s) => s.id === params.studentId || s.code === params.studentId,
  );
  if (!student) return { ok: false, error: 'Không tìm thấy hồ sơ học sinh.' };

  const spec = SCHOOL_SUBJECT_MAP[params.subjectCode];
  if (!spec) return { ok: false, error: 'Mã môn học không hợp lệ.' };

  if (!Array.isArray(db.schoolScores)) db.schoolScores = [];
  if (!Array.isArray(db.schoolScoreAuditLogs)) db.schoolScoreAuditLogs = [];

  const academicYear = (params.academicYear || DEFAULT_ACADEMIC_YEAR).trim();
  const semester: SchoolScoreSemester = params.semester === 'HK2' ? 'HK2' : 'HK1';
  const nowIso = new Date().toISOString();

  const sanitized = sanitizeRowValues(spec.evalType, params.dgtx, params.gkVal, params.ckVal);

  const existingIdx = db.schoolScores.findIndex(
    (s) =>
      s.studentCode === student.code &&
      s.academicYear === academicYear &&
      s.semester === semester &&
      s.subjectCode === params.subjectCode,
  );
  const existing = existingIdx >= 0 ? db.schoolScores[existingIdx] : null;
  const prevSnap: SchoolScorePayloadSnapshot | null = existing
    ? {
        dgtx: [...existing.dgtx],
        gkVal: existing.gkVal,
        ckVal: existing.ckVal,
        tbmVal: existing.tbmVal,
      }
    : null;

  const source = params.sourcePriority || 'TEACHER_MANUAL';
  if (existing && prevSnap) {
    const diff = computeDiffSummary(spec.displayName, prevSnap, sanitized, existing.sourcePriority);
    if (diff.diffFields.length > 0) {
      db.schoolScoreAuditLogs.unshift({
        id: `saudit-man-${Date.now()}-${params.subjectCode}`,
        schoolScoreId: existing.id,
        studentId: student.id,
        studentCode: student.code,
        studentName: student.fullName,
        subjectCode: params.subjectCode,
        semester,
        oldSource: existing.sourcePriority,
        oldPayload: prevSnap,
        newSource: source,
        newPayload: {
          dgtx: sanitized.dgtx,
          gkVal: sanitized.gkVal,
          ckVal: sanitized.ckVal,
          tbmVal: sanitized.tbmVal,
        },
        diffFields: diff.diffFields,
        evidenceImageUrl: existing.evidenceImageUrl,
        resolvedBy: params.actorName,
        resolvedAt: nowIso,
        createdAt: nowIso,
      });
    }
  }

  const nextRecord: SchoolScoreRecord = {
    id: existing?.id || `ss-${student.code}-${academicYear}-${semester}-${params.subjectCode}`,
    studentId: student.id,
    studentCode: student.code,
    studentName: student.fullName,
    centerClass: student.centerClass,
    academicYear,
    semester,
    schoolClass: student.schoolClass || existing?.schoolClass || '',
    subjectCode: params.subjectCode,
    evalType: spec.evalType,
    dgtx: sanitized.dgtx,
    gkVal: sanitized.gkVal,
    ckVal: sanitized.ckVal,
    tbmVal: sanitized.tbmVal,
    provisionalTbm: sanitized.provisionalTbm,
    tbmIsProvisional: sanitized.tbmIsProvisional,
    sourcePriority: source,
    verificationStatus: params.verificationStatus || 'VERIFIED',
    teacherNote:
      params.teacherNote !== undefined
        ? String(params.teacherNote).trim().slice(0, 400)
        : existing?.teacherNote,
    hasConflict: false,
    conflictSummary: undefined,
    evidenceR2Key: params.evidenceR2Key || existing?.evidenceR2Key,
    evidenceImageUrl: params.evidenceImageUrl || existing?.evidenceImageUrl,
    ocrConfidence: existing?.ocrConfidence,
    updatedAt: nowIso,
    updatedBy: params.actorName,
  };

  if (existingIdx >= 0) {
    db.schoolScores[existingIdx] = nextRecord;
  } else {
    db.schoolScores.unshift(nextRecord);
  }

  const intervention = triggerClosedLoopInterventionIfNeeded(
    db,
    student,
    params.subjectCode,
    prevSnap,
    sanitized,
    params.actorName,
  );

  return { ok: true, record: nextRecord, intervention };
}

export function resolveSchoolScoreConflictInState(
  db: DatabaseState,
  scoreId: string,
  payload: {
    action: 'CONFIRM_SCHOOL_OCR' | 'MANUAL_OVERRIDE';
    dgtx?: Array<string | number | null>;
    gkVal?: string | number | null;
    ckVal?: string | number | null;
    assignToTraBai?: boolean;
    actorName: string;
    actorId?: string;
  },
): { ok: true; record: SchoolScoreRecord; intervention?: InterventionAlertRecord | null } | { ok: false; error: string } {
  if (!Array.isArray(db.schoolScores)) db.schoolScores = [];
  if (!Array.isArray(db.schoolScoreAuditLogs)) db.schoolScoreAuditLogs = [];

  const idx = db.schoolScores.findIndex((s) => s.id === scoreId);
  if (idx < 0) return { ok: false, error: 'Không tìm thấy bản ghi điểm cần đối soát.' };

  const existing = db.schoolScores[idx];
  const spec = SCHOOL_SUBJECT_MAP[existing.subjectCode];
  const nowIso = new Date().toISOString();

  let updatedRecord: SchoolScoreRecord = { ...existing };

  if (payload.action === 'MANUAL_OVERRIDE') {
    const sanitized = sanitizeRowValues(
      spec.evalType,
      payload.dgtx ?? existing.dgtx,
      payload.gkVal !== undefined ? payload.gkVal : existing.gkVal,
      payload.ckVal !== undefined ? payload.ckVal : existing.ckVal,
    );
    db.schoolScoreAuditLogs.unshift({
      id: `saudit-res-${Date.now()}`,
      schoolScoreId: existing.id,
      studentId: existing.studentId,
      studentCode: existing.studentCode,
      studentName: existing.studentName,
      subjectCode: existing.subjectCode,
      semester: existing.semester,
      oldSource: existing.sourcePriority,
      oldPayload: {
        dgtx: [...existing.dgtx],
        gkVal: existing.gkVal,
        ckVal: existing.ckVal,
        tbmVal: existing.tbmVal,
      },
      newSource: 'TEACHER_MANUAL',
      newPayload: {
        dgtx: sanitized.dgtx,
        gkVal: sanitized.gkVal,
        ckVal: sanitized.ckVal,
        tbmVal: sanitized.tbmVal,
      },
      diffFields: ['manual_reconcile'],
      evidenceImageUrl: existing.evidenceImageUrl,
      resolvedBy: payload.actorName,
      resolvedAt: nowIso,
      createdAt: nowIso,
    });
    updatedRecord = {
      ...existing,
      dgtx: sanitized.dgtx,
      gkVal: sanitized.gkVal,
      ckVal: sanitized.ckVal,
      tbmVal: sanitized.tbmVal,
      provisionalTbm: sanitized.provisionalTbm,
      tbmIsProvisional: sanitized.tbmIsProvisional,
      sourcePriority: 'TEACHER_MANUAL',
      hasConflict: false,
      conflictSummary: undefined,
      updatedAt: nowIso,
      updatedBy: payload.actorName,
    };
  } else {
    updatedRecord = {
      ...existing,
      hasConflict: false,
      conflictSummary: undefined,
      updatedAt: nowIso,
      updatedBy: payload.actorName,
    };
    // Mark latest audit logs for this score as resolved
    for (const log of db.schoolScoreAuditLogs) {
      if (log.schoolScoreId === existing.id && !log.resolvedAt) {
        log.resolvedBy = payload.actorName;
        log.resolvedAt = nowIso;
      }
    }
  }

  db.schoolScores[idx] = updatedRecord;

  let intervention: InterventionAlertRecord | null = null;
  const student = db.students.find((s) => s.id === existing.studentId || s.code === existing.studentCode);
  if (student && payload.assignToTraBai) {
    intervention = triggerClosedLoopInterventionIfNeeded(
      db,
      student,
      existing.subjectCode,
      null,
      {
        dgtx: updatedRecord.dgtx,
        gkVal: updatedRecord.gkVal,
        ckVal: updatedRecord.ckVal,
        tbmVal: updatedRecord.tbmVal,
      },
      payload.actorName,
    );
    if (!intervention) {
      // Force create an assigned alert if teacher manually clicked "Giao bài kèm bù"
      if (!Array.isArray(db.interventionAlerts)) db.interventionAlerts = [];
      const matched = findMatchingExamAndPrep(db, existing.subjectCode, student.grade);
      const latestNum = getLatestNumericScore(updatedRecord) ?? 5.0;
      intervention = {
        id: `intv-manual-${Date.now()}`,
        studentId: student.id,
        studentCode: student.code,
        studentName: student.fullName,
        centerClass: student.centerClass,
        schoolClass: student.schoolClass || '',
        subjectCode: existing.subjectCode,
        triggerReason: latestNum < 5 ? 'BELOW_5' : 'DROP_1_5',
        triggerScore: latestNum,
        suggestedExamId: matched.suggestedExamId,
        suggestedExamTitle: matched.suggestedExamTitle,
        suggestedPrepId: matched.suggestedPrepId,
        suggestedPrepTitle: matched.suggestedPrepTitle,
        status: 'ASSIGNED_TO_TRA_BAI',
        assignedTeacherId: payload.actorId,
        assignedTeacherName: payload.actorName,
        note: `GV ${payload.actorName} chỉ định giao kèm bù môn ${spec.displayName} cho Tổ Trả bài.`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.interventionAlerts.unshift(intervention);
    } else {
      intervention.status = 'ASSIGNED_TO_TRA_BAI';
      intervention.assignedTeacherId = payload.actorId;
      intervention.assignedTeacherName = payload.actorName;
      intervention.updatedAt = nowIso;
    }
  }

  return { ok: true, record: updatedRecord, intervention };
}

export function updateInterventionAlertInState(
  db: DatabaseState,
  alertId: string,
  patch: {
    status?: 'OPEN' | 'ASSIGNED_TO_TRA_BAI' | 'COMPLETED';
    assignedTeacherId?: string;
    assignedTeacherName?: string;
    note?: string;
  },
  actorName: string,
): { ok: true; alert: InterventionAlertRecord } | { ok: false; error: string } {
  if (!Array.isArray(db.interventionAlerts)) db.interventionAlerts = [];
  const idx = db.interventionAlerts.findIndex((a) => a.id === alertId);
  if (idx < 0) return { ok: false, error: 'Không tìm thấy cảnh báo kèm bù.' };
  const curr = db.interventionAlerts[idx];
  const nowIso = new Date().toISOString();
  const next: InterventionAlertRecord = {
    ...curr,
    status: patch.status || curr.status,
    assignedTeacherId: patch.assignedTeacherId ?? curr.assignedTeacherId,
    assignedTeacherName: patch.assignedTeacherName || (patch.status === 'ASSIGNED_TO_TRA_BAI' ? actorName : curr.assignedTeacherName),
    note: patch.note !== undefined ? patch.note : curr.note,
    updatedAt: nowIso,
  };
  db.interventionAlerts[idx] = next;

  if (next.status === 'COMPLETED' && next.checklistItemId && Array.isArray(db.studyChecklists)) {
    const chk = db.studyChecklists.find((c) => c.id === next.checklistItemId);
    if (chk) {
      chk.studentDone = true;
      chk.teacherVerified = true;
      chk.teacherVerifiedBy = actorName;
      chk.teacherVerifiedAt = nowIso;
    }
  }
  return { ok: true, alert: next };
}

// ============================================================================
// BƯỚC 4.4: IMPORT EXCEL 1 CHẠM ("Theo doi diem cac Mon- Lop 6, 7,8,9 2026-2027.xlsx")
// ============================================================================

export interface ParsedExcelSheetInput {
  sheetName: string;
  rows: Array<Array<string | number | null | undefined>>;
}

export function importExcelGradebookSheetsInState(
  db: DatabaseState,
  sheets: ParsedExcelSheetInput[],
  options: {
    academicYear?: string;
    semester?: SchoolScoreSemester;
    actorName: string;
  },
): {
  importedRows: number;
  studentsMatched: number;
  studentsCreated: number;
  interventionsTriggered: number;
  sheetsProcessed: string[];
  summary: string;
} {
  if (!Array.isArray(db.schoolScores)) db.schoolScores = [];
  if (!Array.isArray(db.students)) db.students = [];

  const academicYear = (options.academicYear || DEFAULT_ACADEMIC_YEAR).trim();
  const semester: SchoolScoreSemester = options.semester === 'HK2' ? 'HK2' : 'HK1';

  let importedRows = 0;
  let studentsMatched = 0;
  let studentsCreated = 0;
  let interventionsTriggered = 0;
  const sheetsProcessed: string[] = [];
  const touchedStudents = new Set<string>();

  for (const sheet of sheets) {
    const sheetName = String(sheet.sheetName || '').trim();
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    if (rows.length < 2) continue;

    // Infer center class from sheet name (e.g. "LỚP 6A1", "6A1", "Lớp 9A1")
    const classMatch = sheetName.match(/(?:lớp\s*)?(\d{1,2}\s*[a-zA-Z]\d*)/i);
    const inferredCenterClass = classMatch
      ? `Lớp ${classMatch[1].replace(/\s+/g, '').toUpperCase()}`
      : sheetName || 'Lớp 6A1';
    const gradeMatch = inferredCenterClass.match(/\d{1,2}/);
    const inferredGrade = gradeMatch ? Math.min(12, Math.max(1, Number(gradeMatch[0]))) : 6;

    // Scan first 6 rows to locate subject blocks & sub-column headers (ĐGTX, GK, CK, ĐTB)
    // Handles copy-paste duplicate header rows gracefully
    let nameColIdx = -1;
    let schoolClassColIdx = -1;
    let schoolColIdx = -1;
    let headerRowIdx = -1;
    let subHeaderRowIdx = -1;

    interface SubjectColMapping {
      subjectCode: SchoolSubjectCode;
      dgtxCols: number[];
      gkCol: number;
      ckCol: number;
    }
    const subjectMappings: SubjectColMapping[] = [];

    for (let r = 0; r < Math.min(rows.length, 7); r++) {
      const row = rows[r] || [];
      let foundSubjectsInRow = 0;
      for (let c = 0; c < row.length; c++) {
        const cell = stripVietnameseDiacritics(String(row[c] ?? ''));
        if (!cell) continue;
        if (
          nameColIdx < 0 &&
          (cell.includes('ho va ten') || cell === 'ho ten' || cell === 'ten hoc sinh')
        ) {
          nameColIdx = c;
          headerRowIdx = r;
        }
        if (
          schoolClassColIdx < 0 &&
          (cell === 'lop' || cell.includes('lop truong') || cell === 'lop hoc')
        ) {
          schoolClassColIdx = c;
        }
        if (schoolColIdx < 0 && (cell === 'truong' || cell.includes('truong hoc'))) {
          schoolColIdx = c;
        }
        const subCode = normalizeSubjectCode(String(row[c] ?? ''));
        if (subCode) foundSubjectsInRow++;
      }
      if (foundSubjectsInRow >= 2 && headerRowIdx < 0) {
        headerRowIdx = r;
      }
    }

    if (headerRowIdx < 0) headerRowIdx = 0;
    if (nameColIdx < 0) nameColIdx = 1; // Standard Excel: col 0 = STT, col 1 = Họ và tên

    // Identify subject spans from headerRowIdx (and check row+1 for subheaders TX/ĐGTX/GK/CK)
    const subjectRow = rows[headerRowIdx] || [];
    const nextRow = rows[headerRowIdx + 1] || [];
    const nextRow2 = rows[headerRowIdx + 2] || [];

    // Check if nextRow is a subheader (contains TX / DGTX / GK / CK)
    const isSubHeaderRow = (r: Array<string | number | null | undefined>) =>
      r.some((cell) => {
        const clean = stripVietnameseDiacritics(String(cell ?? ''));
        return (
          clean.includes('dgtx') ||
          clean === 'tx' ||
          clean.startsWith('tx') ||
          clean === 'gk' ||
          clean === 'ck' ||
          clean === 'giua ky' ||
          clean === 'cuoi ky'
        );
      });

    if (isSubHeaderRow(nextRow)) {
      subHeaderRowIdx = headerRowIdx + 1;
    } else if (isSubHeaderRow(nextRow2)) {
      // Skips a broken copy-paste duplicate header row at row 2!
      subHeaderRowIdx = headerRowIdx + 2;
    }

    // Build subject column ranges
    const subjectStarts: Array<{ col: number; code: SchoolSubjectCode }> = [];
    for (let c = 0; c < subjectRow.length; c++) {
      const code = normalizeSubjectCode(String(subjectRow[c] ?? ''));
      if (code) {
        subjectStarts.push({ col: c, code });
      }
    }
    // Also check row above subHeaderRowIdx if subject headers were on a different row
    if (subjectStarts.length === 0 && subHeaderRowIdx > 0) {
      const altRow = rows[subHeaderRowIdx - 1] || [];
      for (let c = 0; c < altRow.length; c++) {
        const code = normalizeSubjectCode(String(altRow[c] ?? ''));
        if (code) subjectStarts.push({ col: c, code });
      }
    }

    const subHeaderRow = subHeaderRowIdx >= 0 ? rows[subHeaderRowIdx] || [] : [];
    const maxCols = Math.max(subjectRow.length, subHeaderRow.length);

    for (let i = 0; i < subjectStarts.length; i++) {
      const start = subjectStarts[i].col;
      const end = i + 1 < subjectStarts.length ? subjectStarts[i + 1].col : maxCols;
      const mapping: SubjectColMapping = {
        subjectCode: subjectStarts[i].code,
        dgtxCols: [],
        gkCol: -1,
        ckCol: -1,
      };
      if (subHeaderRowIdx >= 0) {
        for (let c = start; c < end; c++) {
          const lbl = stripVietnameseDiacritics(String(subHeaderRow[c] ?? ''));
          if (lbl.includes('tbm') || lbl.includes('dtb') || lbl.includes('tb mon')) continue;
          if (lbl === 'gk' || lbl.includes('giua ki') || lbl.includes('giua ky')) {
            mapping.gkCol = c;
          } else if (lbl === 'ck' || lbl.includes('cuoi ki') || lbl.includes('cuoi ky')) {
            mapping.ckCol = c;
          } else if (
            lbl.includes('tx') ||
            lbl.includes('15p') ||
            lbl.includes('mieng') ||
            lbl === '' ||
            /^[1-4]$/.test(lbl)
          ) {
            mapping.dgtxCols.push(c);
          }
        }
      } else {
        // Simple 1-column-per-subject format
        mapping.dgtxCols.push(start);
      }
      subjectMappings.push(mapping);
    }

    if (subjectMappings.length === 0) continue;
    sheetsProcessed.push(sheetName || inferredCenterClass);

    const dataStartRow = Math.max(headerRowIdx, subHeaderRowIdx) + 1;
    for (let r = dataStartRow; r < rows.length; r++) {
      const row = rows[r] || [];
      const rawName = String(row[nameColIdx] ?? '').trim();
      if (!rawName || rawName.length < 3) continue;

      const normName = stripVietnameseDiacritics(rawName);
      // Skip duplicate copy-paste headers or summary rows
      if (
        normName.includes('ho va ten') ||
        normName === 'stt' ||
        normName.startsWith('tong') ||
        normName.startsWith('trung binh') ||
        normName.startsWith('lop ')
      ) {
        continue;
      }

      const rawSchoolClass =
        schoolClassColIdx >= 0 ? String(row[schoolClassColIdx] ?? '').trim() : '';
      const rawSchool = schoolColIdx >= 0 ? String(row[schoolColIdx] ?? '').trim() : '';
      const normalizedSchool = rawSchool ? normalizeSchoolAbbreviation(rawSchool) : 'THCS Lý Thường Kiệt';

      // Match existing student by normalized full name (and optionally schoolClass)
      let student = db.students.find(
        (s) => stripVietnameseDiacritics(s.fullName) === normName,
      );
      if (student) {
        if (rawSchoolClass && !student.schoolClass) student.schoolClass = rawSchoolClass;
        if (rawSchool && (!student.school || student.school.length <= 5)) {
          student.school = normalizedSchool;
        }
        if (!touchedStudents.has(student.id)) {
          touchedStudents.add(student.id);
          studentsMatched++;
        }
      } else {
        const newCode = `NT${inferredGrade}${String(db.students.length + 1).padStart(3, '0')}`;
        const newStudent: Student = {
          id: `stu-xlsx-${Date.now()}-${r}-${Math.floor(Math.random() * 100)}`,
          code: newCode,
          fullName: rawName,
          grade: inferredGrade,
          level: inferredGrade <= 5 ? 'CAP_1' : inferredGrade <= 9 ? 'CAP_2' : 'CAP_3',
          centerClass: inferredCenterClass,
          schoolClass: rawSchoolClass || inferredCenterClass.replace(/^Lớp\s+/i, ''),
          school: normalizedSchool,
          homeroomTeacher: '',
          room: 'Phòng 1',
          parentName: `Phụ huynh em ${rawName.split(/\s+/).slice(-2).join(' ')}`,
          parentPhone: '',
          parentZalo: '',
          packageType: inferredGrade <= 5 ? 'TUTORING' : inferredGrade <= 9 ? 'ALL_IN_ONE' : 'PER_SUBJECT',
          hasBoarding: false,
          hasShuttle: false,
          annualPrepaid: false,
          enrolledSubjects: ['Toán học', 'Ngữ văn', 'Ngoại ngữ', 'Khoa học tự nhiên'],
          status: 'ACTIVE',
        };
        db.students.push(newStudent);
        student = newStudent;
        touchedStudents.add(student.id);
        studentsCreated++;
      }

      for (const mapping of subjectMappings) {
        const dgtxRaw = mapping.dgtxCols
          .map((c) => row[c])
          .filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
        const gkRaw = mapping.gkCol >= 0 ? row[mapping.gkCol] : null;
        const ckRaw = mapping.ckCol >= 0 ? row[mapping.ckCol] : null;

        const hasAnyValue =
          dgtxRaw.length > 0 ||
          (gkRaw !== null && gkRaw !== undefined && String(gkRaw).trim() !== '') ||
          (ckRaw !== null && ckRaw !== undefined && String(ckRaw).trim() !== '');
        if (!hasAnyValue) continue;

        const res = upsertManualSchoolScoreInState(db, {
          studentId: student.id,
          academicYear,
          semester,
          subjectCode: mapping.subjectCode,
          dgtx: dgtxRaw as Array<string | number | null>,
          gkVal: (gkRaw ?? null) as string | number | null,
          ckVal: (ckRaw ?? null) as string | number | null,
          sourcePriority: 'EXCEL_IMPORT',
          actorName: `${options.actorName} (Excel ${sheetName})`,
        });
        if (res.ok) {
          importedRows++;
          if (res.intervention) interventionsTriggered++;
        }
      }
    }
  }

  return {
    importedRows,
    studentsMatched,
    studentsCreated,
    interventionsTriggered,
    sheetsProcessed,
    summary: `Đã nạp ${importedRows} bảng điểm môn từ ${sheetsProcessed.length} sheet (${studentsMatched} HS đã khớp, ${studentsCreated} HS mới tạo, ${interventionsTriggered} cảnh báo kèm bù tự động).`,
  };
}

// ============================================================================
// HELPER: BUILD PRACTICE COMPARISON TIMELINE FOR FRONTEND CHART
// ============================================================================

export function buildCenterPracticeComparison(
  student: Student,
  schoolScores: SchoolScoreRecord[],
  centerPracticeScores: CenterPracticeScoreRecord[],
  legacyScores: Array<{
    studentId: string;
    subject: string;
    score: number;
    date: string;
  }>,
): Array<{
  subjectCode: SchoolSubjectCode;
  subjectName: string;
  schoolAvg: number | null;
  centerAvg: number | null;
}> {
  return NUMERIC_SUBJECT_SPECS.map((spec) => {
    const sRecs = schoolScores.filter(
      (s) =>
        (s.studentId === student.id || s.studentCode === student.code) &&
        s.subjectCode === spec.code,
    );
    const schoolNums: number[] = [];
    for (const r of sRecs) {
      const tbm = parseVnScore(r.tbmVal || r.provisionalTbm);
      if (tbm !== null) schoolNums.push(tbm);
      else schoolNums.push(...getAllNumericValuesFromRecord(r));
    }

    const practiceNums = centerPracticeScores
      .filter(
        (p) =>
          (p.studentId === student.id || p.studentCode === student.code) &&
          p.subjectCode === spec.code,
      )
      .map((p) => p.score);

    for (const ls of legacyScores) {
      if (ls.studentId !== student.id) continue;
      if (normalizeSubjectCode(ls.subject) === spec.code && Number.isFinite(ls.score)) {
        practiceNums.push(ls.score);
      }
    }

    const avg = (arr: number[]) =>
      arr.length > 0
        ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
        : null;

    return {
      subjectCode: spec.code,
      subjectName: spec.displayName
        .replace('Khoa học tự nhiên', 'KHTN')
        .replace('Lịch sử và Địa lí', 'Sử - Địa'),
      schoolAvg: avg(schoolNums),
      centerAvg: avg(practiceNums),
    };
  });
}

// ============================================================================
// SEED / HYDRATION HELPER: DERIVE INITIAL SCHOOL SCORES FROM EXISTING SCORES
// ============================================================================

export function ensureInitialSchoolScoresForStudent(
  db: DatabaseState,
  student: Student,
): SchoolScoreRecord[] {
  if (!Array.isArray(db.schoolScores)) db.schoolScores = [];
  const existing = db.schoolScores.filter(
    (s) => s.studentId === student.id || s.studentCode === student.code,
  );
  if (existing.length > 0) return existing;

  // Hydrate initial view cleanly from existing student score records if present (no mock fabrication)
  const studentLegacy = (db.scores || []).filter((sc) => sc.studentId === student.id);
  const grouped = new Map<SchoolSubjectCode, { dgtx: string[]; gk: string | null; ck: string | null }>();
  for (const sc of studentLegacy) {
    const code = normalizeSubjectCode(sc.subject);
    if (!code) continue;
    const spec = SCHOOL_SUBJECT_MAP[code];
    if (spec.evalType !== 'NUMERIC') continue;
    const bucket = grouped.get(code) || { dgtx: [], gk: null, ck: null };
    const valStr = formatScoreDisplay(sc.score);
    if (sc.examType === 'GIUA_KY') bucket.gk = valStr;
    else if (sc.examType === 'CUOI_KY') bucket.ck = valStr;
    else if (bucket.dgtx.length < 6) bucket.dgtx.push(valStr);
    grouped.set(code, bucket);
  }

  const nowIso = new Date().toISOString();
  const derived: SchoolScoreRecord[] = [];
  for (const [code, bucket] of grouped.entries()) {
    const calc = calculateCircular22Tbm(bucket.dgtx, bucket.gk, bucket.ck, 'NUMERIC');
    derived.push({
      id: `ss-${student.code}-${DEFAULT_ACADEMIC_YEAR}-HK1-${code}`,
      studentId: student.id,
      studentCode: student.code,
      studentName: student.fullName,
      centerClass: student.centerClass,
      academicYear: DEFAULT_ACADEMIC_YEAR,
      semester: 'HK1',
      schoolClass: student.schoolClass || '',
      subjectCode: code,
      evalType: 'NUMERIC',
      dgtx: bucket.dgtx,
      gkVal: bucket.gk,
      ckVal: bucket.ck,
      tbmVal: calc.tbmVal,
      provisionalTbm: calc.provisionalTbm,
      tbmIsProvisional: calc.tbmIsProvisional,
      sourcePriority: 'TEACHER_MANUAL',
      hasConflict: false,
      updatedAt: nowIso,
    });
  }
  return derived;
}

// ============================================================================
// CIRCULAR 22 UPGRADE: VERIFY PENDING SCORE, EXCEL 2-STEP PREVIEW, GRID & STUDENT VIEW
// ============================================================================

export function verifyPendingSchoolScoreInState(
  db: DatabaseState,
  scoreId: string,
  actorName: string,
  teacherNote?: string,
): { ok: true; record: SchoolScoreRecord } | { ok: false; error: string } {
  if (!Array.isArray(db.schoolScores)) db.schoolScores = [];
  const idx = db.schoolScores.findIndex((s) => s.id === scoreId);
  if (idx < 0) return { ok: false, error: 'Không tìm thấy bản ghi điểm cần duyệt.' };
  const curr = db.schoolScores[idx];
  const nowIso = new Date().toISOString();
  const next: SchoolScoreRecord = {
    ...curr,
    verificationStatus: 'VERIFIED',
    teacherNote: teacherNote !== undefined ? String(teacherNote).trim().slice(0, 400) : curr.teacherNote,
    updatedAt: nowIso,
    updatedBy: actorName,
  };
  db.schoolScores[idx] = next;
  return { ok: true, record: next };
}

export interface ExcelPreviewSheetSummary {
  sheetName: string;
  inferredCenterClass: string;
  detectedSubjects: Array<{ code: SchoolSubjectCode; name: string }>;
  totalRows: number;
  studentsMatched: number;
  studentsNew: number;
  scoreEntriesCount: number;
  warnings: string[];
  sampleRows: Array<{
    studentName: string;
    schoolClass: string;
    school: string;
    status: 'MATCHED' | 'NEW';
    subjectSummary: string;
  }>;
}

export interface ExcelPreviewResult {
  mode: 'preview';
  academicYear: string;
  semester: SchoolScoreSemester;
  totalSheets: number;
  totalScoreEntries: number;
  studentsMatched: number;
  studentsCreated: number;
  warnings: string[];
  sheets: ExcelPreviewSheetSummary[];
}

export function previewExcelGradebookSheets(
  db: DatabaseState,
  sheets: ParsedExcelSheetInput[],
  options: { academicYear?: string; semester?: SchoolScoreSemester },
): ExcelPreviewResult {
  const academicYear = (options.academicYear || DEFAULT_ACADEMIC_YEAR).trim();
  const semester: SchoolScoreSemester = options.semester === 'HK2' ? 'HK2' : 'HK1';
  const existingStudents = Array.isArray(db.students) ? db.students : [];
  const sheetSummaries: ExcelPreviewSheetSummary[] = [];
  const allWarnings: string[] = [];
  let totalScoreEntries = 0;
  let totalMatched = 0;
  let totalNew = 0;

  for (const sheet of sheets) {
    const sheetName = String(sheet.sheetName || '').trim();
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    if (rows.length < 2) continue;

    const classMatch = sheetName.match(/(?:lớp\s*)?(\d{1,2}\s*[a-zA-Z]\d*)/i);
    const inferredCenterClass = classMatch
      ? `Lớp ${classMatch[1].replace(/\s+/g, '').toUpperCase()}`
      : sheetName || 'Lớp 6A1';

    let nameColIdx = -1;
    let schoolClassColIdx = -1;
    let schoolColIdx = -1;
    let headerRowIdx = -1;
    let subHeaderRowIdx = -1;
    const sheetWarnings: string[] = [];

    const subjectMappings: Array<{
      subjectCode: SchoolSubjectCode;
      dgtxCols: number[];
      gkCol: number;
      ckCol: number;
    }> = [];

    for (let r = 0; r < Math.min(rows.length, 7); r++) {
      const row = rows[r] || [];
      let foundSubjectsInRow = 0;
      for (let c = 0; c < row.length; c++) {
        const cell = stripVietnameseDiacritics(String(row[c] ?? ''));
        if (!cell) continue;
        if (
          nameColIdx < 0 &&
          (cell.includes('ho va ten') || cell === 'ho ten' || cell === 'ten hoc sinh')
        ) {
          nameColIdx = c;
          headerRowIdx = r;
        }
        if (schoolClassColIdx < 0 && (cell === 'lop' || cell.includes('lop truong'))) {
          schoolClassColIdx = c;
        }
        if (schoolColIdx < 0 && (cell === 'truong' || cell.includes('ten truong'))) {
          schoolColIdx = c;
        }
        const subjectCode = normalizeSubjectCode(cell);
        if (subjectCode && (cell.includes('mon') || r <= 3)) {
          foundSubjectsInRow++;
        }
      }
      if (foundSubjectsInRow >= 2 && headerRowIdx < 0) headerRowIdx = r;
    }

    if (headerRowIdx < 0) {
      sheetWarnings.push(`Sheet "${sheetName}": Không tìm thấy dòng tiêu đề cột Họ và tên / Môn học.`);
      allWarnings.push(...sheetWarnings);
      sheetSummaries.push({
        sheetName,
        inferredCenterClass,
        detectedSubjects: [],
        totalRows: 0,
        studentsMatched: 0,
        studentsNew: 0,
        scoreEntriesCount: 0,
        warnings: sheetWarnings,
        sampleRows: [],
      });
      continue;
    }

    subHeaderRowIdx = Math.min(rows.length - 1, headerRowIdx + 1);
    const headerRow = rows[headerRowIdx] || [];
    const subRow = rows[subHeaderRowIdx] || [];

    // Locate subject ranges across the header row (handles merged columns in 117-col Excel)
    const subjectStarts: Array<{ col: number; code: SchoolSubjectCode }> = [];
    for (let c = 0; c < headerRow.length; c++) {
      const rawCell = String(headerRow[c] ?? '').trim();
      if (!rawCell) continue;
      const code = normalizeSubjectCode(rawCell);
      if (code && !subjectStarts.some((s) => s.code === code && Math.abs(s.col - c) <= 6)) {
        subjectStarts.push({ col: c, code });
      }
    }

    for (let i = 0; i < subjectStarts.length; i++) {
      const startCol = subjectStarts[i].col;
      const endCol = i + 1 < subjectStarts.length ? subjectStarts[i + 1].col : Math.min(subRow.length, startCol + 12);
      const dgtxCols: number[] = [];
      let gkCol = -1;
      let ckCol = -1;
      for (let c = startCol; c < endCol; c++) {
        const sub = stripVietnameseDiacritics(String(subRow[c] ?? ''));
        if (!sub) continue;
        if (sub.includes('tx') || sub.includes('dgtx') || sub.includes('mieng') || sub.includes('15p')) {
          dgtxCols.push(c);
        } else if (sub === 'gk' || sub.includes('giua')) {
          gkCol = c;
        } else if (sub === 'ck' || sub.includes('cuoi')) {
          ckCol = c;
        }
      }
      if (dgtxCols.length === 0 && gkCol < 0 && ckCol < 0) {
        dgtxCols.push(startCol, startCol + 1);
        gkCol = startCol + 2;
        ckCol = startCol + 3;
      }
      subjectMappings.push({ subjectCode: subjectStarts[i].code, dgtxCols, gkCol, ckCol });
    }

    if (subjectMappings.length === 0) {
      sheetWarnings.push(`Sheet "${sheetName}": Không ánh xạ được cột môn học nào.`);
    }

    const dataStart = subHeaderRowIdx + 1;
    let sheetMatched = 0;
    let sheetNew = 0;
    let sheetEntries = 0;
    let studentRows = 0;
    const sampleRows: ExcelPreviewSheetSummary['sampleRows'] = [];

    for (let r = dataStart; r < rows.length; r++) {
      const row = rows[r] || [];
      const rawName = String(nameColIdx >= 0 ? row[nameColIdx] ?? '' : '').trim();
      if (!rawName || rawName.length < 2) continue;
      const normName = stripVietnameseDiacritics(rawName);
      if (normName.includes('ho va ten') || normName === 'tong' || normName === 'trung binh') continue;

      studentRows++;
      const matched = existingStudents.find(
        (st) => stripVietnameseDiacritics(st.fullName) === normName,
      );
      if (matched) sheetMatched++;
      else sheetNew++;

      const rawSchoolClass = schoolClassColIdx >= 0 ? String(row[schoolClassColIdx] ?? '').trim() : '';
      const rawSchool = schoolColIdx >= 0 ? String(row[schoolColIdx] ?? '').trim() : '';
      const subjectBits: string[] = [];

      for (const m of subjectMappings) {
        const dgtxRaw = m.dgtxCols
          .map((c) => row[c])
          .filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
        const gkRaw = m.gkCol >= 0 ? row[m.gkCol] : null;
        const ckRaw = m.ckCol >= 0 ? row[m.ckCol] : null;

        // Validate out-of-range numeric format warnings
        for (const v of [...dgtxRaw, gkRaw, ckRaw]) {
          if (v === null || v === undefined || String(v).trim() === '') continue;
          const str = String(v).trim();
          if (SCHOOL_SUBJECT_MAP[m.subjectCode]?.evalType === 'NUMERIC') {
            if (parseVnScore(str) === null && str !== '-' && str !== '--') {
              if (sheetWarnings.length < 12) {
                sheetWarnings.push(
                  `Sheet "${sheetName}" dòng ${r + 1} (${rawName} · ${SCHOOL_SUBJECT_MAP[m.subjectCode].displayName}): giá trị "${str}" không hợp lệ (cần 0.0–10.0).`,
                );
              }
            }
          }
        }

        const hasVal =
          dgtxRaw.length > 0 ||
          (gkRaw !== null && gkRaw !== undefined && String(gkRaw).trim() !== '') ||
          (ckRaw !== null && ckRaw !== undefined && String(ckRaw).trim() !== '');
        if (hasVal) {
          sheetEntries++;
          if (subjectBits.length < 4) {
            subjectBits.push(SCHOOL_SUBJECT_MAP[m.subjectCode]?.displayName || m.subjectCode);
          }
        }
      }

      if (sampleRows.length < 6) {
        sampleRows.push({
          studentName: rawName,
          schoolClass: rawSchoolClass || '—',
          school: rawSchool ? normalizeSchoolAbbreviation(rawSchool) : '—',
          status: matched ? 'MATCHED' : 'NEW',
          subjectSummary: subjectBits.length > 0 ? subjectBits.join(', ') : 'Chưa có điểm',
        });
      }
    }

    totalScoreEntries += sheetEntries;
    totalMatched += sheetMatched;
    totalNew += sheetNew;
    allWarnings.push(...sheetWarnings);

    sheetSummaries.push({
      sheetName,
      inferredCenterClass,
      detectedSubjects: subjectMappings.map((m) => ({
        code: m.subjectCode,
        name: SCHOOL_SUBJECT_MAP[m.subjectCode]?.displayName || m.subjectCode,
      })),
      totalRows: studentRows,
      studentsMatched: sheetMatched,
      studentsNew: sheetNew,
      scoreEntriesCount: sheetEntries,
      warnings: sheetWarnings,
      sampleRows,
    });
  }

  return {
    mode: 'preview',
    academicYear,
    semester,
    totalSheets: sheetSummaries.length,
    totalScoreEntries,
    studentsMatched: totalMatched,
    studentsCreated: totalNew,
    warnings: allWarnings.slice(0, 30),
    sheets: sheetSummaries,
  };
}

export function buildAdminScoresGridResponse(
  db: DatabaseState,
  params: {
    schoolYear?: string;
    centerClass?: string;
    semester?: string;
    subjectCode?: string;
  },
) {
  const academicYear = (params.schoolYear || DEFAULT_ACADEMIC_YEAR).trim();
  const semester: SchoolScoreSemester =
    String(params.semester || 'HK1').toUpperCase() === 'HK2' || String(params.semester) === '2'
      ? 'HK2'
      : 'HK1';
  const subjectCode: SchoolSubjectCode =
    toAppSubjectCode(String(params.subjectCode || 'TOAN')) || 'TOAN';
  const centerClass = String(params.centerClass || '').trim();
  const schoolScores = Array.isArray(db.schoolScores) ? db.schoolScores : [];

  const students = (db.students || [])
    .filter((s) => (!centerClass || centerClass === 'ALL' ? true : s.centerClass === centerClass))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));

  const rows = students.map((st) => {
    const studentYearScores = schoolScores.filter(
      (r) =>
        (r.studentId === st.id || r.studentCode === st.code) &&
        r.academicYear === academicYear,
    );
    const rec = studentYearScores.find(
      (r) => r.subjectCode === subjectCode && r.semester === semester,
    );
    const termSummary = summarizeStudentCircular22(studentYearScores, semester);
    return {
      studentId: st.id,
      studentCode: st.code,
      studentName: st.fullName,
      centerClass: st.centerClass,
      schoolClass: st.schoolClass || '',
      school: st.school || '',
      enrollmentTiming: st.enrollmentTiming || 'Đầu năm',
      recordId: rec?.id || null,
      dgtx: rec?.dgtx || [],
      gkVal: rec?.gkVal ?? null,
      ckVal: rec?.ckVal ?? null,
      tbmVal: rec?.tbmVal ?? null,
      provisionalTbm: rec?.provisionalTbm ?? null,
      tbmIsProvisional: Boolean(rec?.tbmIsProvisional),
      verificationStatus: rec?.verificationStatus || 'VERIFIED',
      teacherNote: rec?.teacherNote || '',
      termSummary,
    };
  });

  const pendingVerifyRecords = schoolScores.filter((r) => r.verificationStatus === 'PENDING_VERIFY');

  return {
    schoolYear: academicYear,
    centerClass: centerClass || 'ALL',
    semester,
    subjectCode,
    dbSubjectCode: toDbSubjectCode(subjectCode),
    rows,
    pendingVerifyCount: pendingVerifyRecords.length,
    pendingVerifyRecords: pendingVerifyRecords.slice(0, 60),
  };
}

export function buildStudentCircular22GradebookResponse(
  db: DatabaseState,
  student: Student,
  params: { schoolYear?: string; semester?: string },
) {
  const academicYear = (params.schoolYear || DEFAULT_ACADEMIC_YEAR).trim();
  const semRaw = String(params.semester || 'HK1').toUpperCase();
  const term: 'HK1' | 'HK2' | 'CA_NAM' =
    semRaw === 'CA_NAM' || semRaw === 'YEAR' || semRaw === 'FULL'
      ? 'CA_NAM'
      : semRaw === 'HK2' || semRaw === '2'
        ? 'HK2'
        : 'HK1';

  const allScores = (db.schoolScores || []).filter(
    (s) =>
      (s.studentId === student.id || s.studentCode === student.code) &&
      s.academicYear === academicYear,
  );

  const summary: Circular22TermSummary = summarizeStudentCircular22(allScores, term);

  return {
    student: {
      id: student.id,
      code: student.code,
      fullName: student.fullName,
      centerClass: student.centerClass,
      schoolClass: student.schoolClass || '',
      school: student.school || '',
      enrollmentTiming: student.enrollmentTiming || 'Đầu năm',
      avatarUrl: student.avatarUrl || '',
    },
    schoolYear: academicYear,
    term,
    scores: allScores,
    summary,
  };
}

// ============================================================================
// BƯỚC 4: CROSS-SESSION UPLOAD COMMIT & DISCREPANCY RESOLUTION ENGINE
// ============================================================================

export function commitGradebookUploadSessionInState(
  db: DatabaseState,
  params: {
    student: Student;
    academicYear: string;
    semester: SchoolScoreSemester;
    entries: IncomingSubjectScoreEntry[];
    actorName: string;
    actorRole: UserRole;
    ocrProvider: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'STRUCTURED_TEXT' | 'MANUAL_EDIT';
    confidenceOverall?: number;
    evidenceImageUrls?: string[];
    evidenceR2Keys?: string[];
    detectedStudentName?: string | null;
    detectedClass?: string | null;
    detectedAcademicYear?: string | null;
    applyDiscrepanciesImmediately?: boolean;
  },
): {
  session: GradebookUploadSessionRecord;
  savedRecords: SchoolScoreRecord[];
  heldDiscrepancySubjects: SchoolSubjectCode[];
  interventionsCreated: InterventionAlertRecord[];
  verificationStatus: 'VERIFIED' | 'PENDING_VERIFY';
  message: string;
} {
  if (!Array.isArray(db.schoolScores)) db.schoolScores = [];
  if (!Array.isArray(db.schoolScoreAuditLogs)) db.schoolScoreAuditLogs = [];
  if (!Array.isArray(db.gradebookUploadSessions)) db.gradebookUploadSessions = [];
  if (!Array.isArray(db.notifications)) db.notifications = [];

  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(params.actorRole);
  const verificationStatus: 'VERIFIED' | 'PENDING_VERIFY' = isStaff ? 'VERIFIED' : 'PENDING_VERIFY';
  const nowIso = new Date().toISOString();

  const analysis = analyzeGradebookSessionDiff({
    student: params.student,
    academicYear: params.academicYear,
    semester: params.semester,
    existingScores: db.schoolScores,
    incomingEntries: params.entries,
    detectedStudentName: params.detectedStudentName,
    detectedClass: params.detectedClass,
    detectedAcademicYear: params.detectedAcademicYear,
  });

  const sessionNumber = getNextSessionNumber(
    db.gradebookUploadSessions,
    params.student.code,
    params.academicYear,
    params.semester,
  );
  const sessionId = `gbus-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const primaryImageUrl = (params.evidenceImageUrls || []).find(Boolean);
  const primaryR2Key = (params.evidenceR2Keys || []).find(Boolean);

  const savedRecords: SchoolScoreRecord[] = [];
  const heldDiscrepancySubjects: SchoolSubjectCode[] = [];
  const interventionsCreated: InterventionAlertRecord[] = [];

  for (const diff of analysis.subjectDiffs) {
    const spec = SCHOOL_SUBJECT_MAP[diff.subjectCode];
    if (!spec) continue;

    const existingIdx = db.schoolScores.findIndex(
      (s) =>
        (s.studentId === params.student.id || s.studentCode === params.student.code) &&
        s.academicYear === params.academicYear &&
        s.semester === params.semester &&
        s.subjectCode === diff.subjectCode,
    );
    const existing = existingIdx >= 0 ? db.schoolScores[existingIdx] : null;
    const isDiscrepancy = diff.status === 'VALUE_MODIFIED' || diff.status === 'VALUE_REMOVED';

    // Always record audit log whenever anything changes from a previous session
    if (existing && diff.previousSnapshot && diff.status !== 'UNCHANGED') {
      db.schoolScoreAuditLogs.unshift({
        id: `saudit-sess-${Date.now()}-${diff.subjectCode}`,
        schoolScoreId: existing.id,
        studentId: params.student.id,
        studentCode: params.student.code,
        studentName: params.student.fullName,
        subjectCode: diff.subjectCode,
        semester: params.semester,
        oldSource: existing.sourcePriority,
        oldPayload: diff.previousSnapshot,
        newSource: 'SCHOOL_OCR',
        newPayload: diff.incomingSnapshot,
        diffFields: diff.cellDiffs.map((c) => `${c.field}:${c.changeType}`),
        evidenceImageUrl: primaryImageUrl || existing.evidenceImageUrl,
        resolvedBy: isStaff && !isDiscrepancy ? params.actorName : isStaff && params.applyDiscrepanciesImmediately ? params.actorName : undefined,
        resolvedAt: isStaff && (!isDiscrepancy || params.applyDiscrepanciesImmediately) ? nowIso : undefined,
        createdAt: nowIso,
      });
    }

    // PROTECTION: If a student/parent submits a modified or removed score compared to an earlier session,
    // preserve the prior saved scores on the live record while flagging `hasConflict = true` for teacher review!
    const shouldHoldForTeacherReview =
      isDiscrepancy && !isStaff && existing !== null && !params.applyDiscrepanciesImmediately;

    if (shouldHoldForTeacherReview && existing) {
      const flaggedRecord: SchoolScoreRecord = {
        ...existing,
        hasConflict: true,
        conflictSummary: `Phiên #${sessionNumber}: ${diff.summary}`,
        evidenceR2Key: primaryR2Key || existing.evidenceR2Key,
        evidenceImageUrl: primaryImageUrl || existing.evidenceImageUrl,
        updatedAt: nowIso,
      };
      db.schoolScores[existingIdx] = flaggedRecord;
      savedRecords.push(flaggedRecord);
      heldDiscrepancySubjects.push(diff.subjectCode);
      continue;
    }

    // Clean new subject, progressive addition, or staff-approved commit
    const sanitized = sanitizeRowValues(
      spec.evalType,
      diff.incomingSnapshot.dgtx,
      diff.incomingSnapshot.gkVal,
      diff.incomingSnapshot.ckVal,
    );
    const nextRecord: SchoolScoreRecord = {
      id: existing?.id || `ss-${params.student.code}-${params.academicYear}-${params.semester}-${diff.subjectCode}`,
      studentId: params.student.id,
      studentCode: params.student.code,
      studentName: params.student.fullName,
      centerClass: params.student.centerClass,
      academicYear: params.academicYear,
      semester: params.semester,
      schoolClass: params.detectedClass?.trim() || params.student.schoolClass || existing?.schoolClass || '',
      subjectCode: diff.subjectCode,
      evalType: spec.evalType,
      dgtx: sanitized.dgtx,
      gkVal: sanitized.gkVal,
      ckVal: sanitized.ckVal,
      tbmVal: sanitized.tbmVal,
      provisionalTbm: sanitized.provisionalTbm,
      tbmIsProvisional: sanitized.tbmIsProvisional,
      sourcePriority: 'SCHOOL_OCR',
      verificationStatus,
      teacherNote: existing?.teacherNote,
      hasConflict: isDiscrepancy && !isStaff,
      conflictSummary: isDiscrepancy && !isStaff ? `Phiên #${sessionNumber}: ${diff.summary}` : undefined,
      evidenceR2Key: primaryR2Key || existing?.evidenceR2Key,
      evidenceImageUrl: primaryImageUrl || existing?.evidenceImageUrl,
      ocrConfidence: params.confidenceOverall ?? existing?.ocrConfidence,
      updatedAt: nowIso,
      updatedBy: params.actorName,
    };

    if (existingIdx >= 0) {
      db.schoolScores[existingIdx] = nextRecord;
    } else {
      db.schoolScores.unshift(nextRecord);
    }
    savedRecords.push(nextRecord);

    const intervention = triggerClosedLoopInterventionIfNeeded(
      db,
      params.student,
      diff.subjectCode,
      diff.previousSnapshot,
      sanitized,
      params.actorName,
    );
    if (intervention) interventionsCreated.push(intervention);
  }

  const sessionStatus: GradebookUploadSessionRecord['status'] =
    analysis.hasDiscrepancies
      ? isStaff && params.applyDiscrepanciesImmediately !== false
        ? 'RESOLVED'
        : 'HAS_DISCREPANCIES'
      : 'CLEAN';

  const session: GradebookUploadSessionRecord = {
    id: sessionId,
    sessionNumber,
    studentId: params.student.id,
    studentCode: params.student.code,
    studentName: params.student.fullName,
    centerClass: params.student.centerClass,
    academicYear: params.academicYear,
    semester: params.semester,
    uploadedBy: params.actorName,
    uploaderRole: params.actorRole,
    ocrProvider: params.ocrProvider,
    confidenceOverall: Number((params.confidenceOverall ?? 0.9).toFixed(2)),
    evidenceImageUrls: (params.evidenceImageUrls || []).filter(Boolean).slice(0, 6),
    evidenceR2Keys: (params.evidenceR2Keys || []).filter(Boolean).slice(0, 6),
    detectedStudentName: params.detectedStudentName || undefined,
    detectedClass: params.detectedClass || undefined,
    detectedAcademicYear: params.detectedAcademicYear || undefined,
    identityMatched: analysis.identityMatched,
    identityWarning: analysis.identityWarning,
    subjectsSubmitted: analysis.subjectsSubmitted,
    addedCount: analysis.addedCount,
    progressiveCount: analysis.progressiveCount,
    modifiedCount: analysis.modifiedCount,
    removedCount: analysis.removedCount,
    unchangedCount: analysis.unchangedCount,
    discrepancyCount: analysis.discrepancyCount,
    hasDiscrepancies: analysis.hasDiscrepancies,
    status: sessionStatus,
    subjectDiffs: analysis.subjectDiffs,
    createdAt: nowIso,
    resolvedBy: sessionStatus === 'RESOLVED' ? params.actorName : undefined,
    resolvedAt: sessionStatus === 'RESOLVED' ? nowIso : undefined,
  };

  db.gradebookUploadSessions.unshift(session);
  if (db.gradebookUploadSessions.length > 300) {
    db.gradebookUploadSessions = db.gradebookUploadSessions.slice(0, 300);
  }

  if (analysis.hasDiscrepancies || !analysis.identityMatched) {
    const issueSummary = [
      !analysis.identityMatched ? analysis.identityWarning : null,
      ...analysis.subjectDiffs
        .filter((d) => d.status === 'VALUE_MODIFIED' || d.status === 'VALUE_REMOVED')
        .slice(0, 2)
        .map((d) => d.summary),
    ]
      .filter(Boolean)
      .join(' | ');

    db.notifications.unshift({
      id: `notif-sess-diff-${Date.now()}`,
      createdAt: nowIso,
      title: `Phát hiện sai lệch bảng điểm (Phiên #${sessionNumber}): ${params.student.fullName}`,
      body: issueSummary || analysis.summaryText,
      channel: 'APP',
      targetRole: 'MANAGER',
      read: false,
    });
  }

  let message = '';
  if (heldDiscrepancySubjects.length > 0) {
    message = `Đã lưu Phiên #${sessionNumber} (${analysis.addedCount + analysis.progressiveCount} môn cập nhật an toàn). Phát hiện ${heldDiscrepancySubjects.length} môn sai lệch so với phiên trước — điểm cũ được giữ nguyên để Giáo viên đối soát.`;
  } else if (analysis.hasDiscrepancies) {
    message = `Đã lưu Phiên #${sessionNumber} kèm ghi nhận ${analysis.discrepancyCount} điểm thay đổi so với phiên trước vào nhật ký đối soát.`;
  } else if (analysis.isDuplicateSession) {
    message = `Phiên #${sessionNumber}: Bảng điểm khớp hoàn toàn với phiên đã lưu trước đó (không phát hiện sai lệch).`;
  } else {
    message =
      verificationStatus === 'VERIFIED'
        ? `Đã lưu & xác thực Phiên #${sessionNumber} (${analysis.summaryText}) cho ${params.student.fullName}.`
        : `Đã gửi Phiên #${sessionNumber} (${analysis.summaryText}) cho ${params.student.fullName} — chờ Giáo viên đối chiếu 1 chạm.`;
  }

  return {
    session,
    savedRecords,
    heldDiscrepancySubjects,
    interventionsCreated,
    verificationStatus,
    message,
  };
}

export function resolveGradebookUploadSessionInState(
  db: DatabaseState,
  sessionId: string,
  params: {
    action: 'ACCEPT_NEW_SESSION' | 'KEEP_PREVIOUS_SESSION';
    actorName: string;
    resolutionNote?: string;
  },
): { ok: true; session: GradebookUploadSessionRecord; updatedScores: SchoolScoreRecord[] } | { ok: false; error: string } {
  if (!Array.isArray(db.gradebookUploadSessions)) db.gradebookUploadSessions = [];
  if (!Array.isArray(db.schoolScores)) db.schoolScores = [];
  if (!Array.isArray(db.schoolScoreAuditLogs)) db.schoolScoreAuditLogs = [];

  const idx = db.gradebookUploadSessions.findIndex((s) => s.id === sessionId);
  if (idx < 0) return { ok: false, error: 'Không tìm thấy phiên tải bảng điểm cần đối soát.' };

  const session = db.gradebookUploadSessions[idx];
  const student = db.students.find(
    (s) => s.id === session.studentId || s.code === session.studentCode,
  );
  const nowIso = new Date().toISOString();
  const updatedScores: SchoolScoreRecord[] = [];

  for (const diff of session.subjectDiffs) {
    const scoreIdx = db.schoolScores.findIndex(
      (r) =>
        (r.studentId === session.studentId || r.studentCode === session.studentCode) &&
        r.academicYear === session.academicYear &&
        r.semester === session.semester &&
        r.subjectCode === diff.subjectCode,
    );
    const existing = scoreIdx >= 0 ? db.schoolScores[scoreIdx] : null;

    if (params.action === 'ACCEPT_NEW_SESSION') {
      const spec = SCHOOL_SUBJECT_MAP[diff.subjectCode];
      if (!spec) continue;
      const sanitized = sanitizeRowValues(
        spec.evalType,
        diff.incomingSnapshot.dgtx,
        diff.incomingSnapshot.gkVal,
        diff.incomingSnapshot.ckVal,
      );
      const nextRec: SchoolScoreRecord = {
        id:
          existing?.id ||
          `ss-${session.studentCode}-${session.academicYear}-${session.semester}-${diff.subjectCode}`,
        studentId: session.studentId,
        studentCode: session.studentCode,
        studentName: session.studentName,
        centerClass: session.centerClass || student?.centerClass || '',
        academicYear: session.academicYear,
        semester: session.semester,
        schoolClass: session.detectedClass || student?.schoolClass || existing?.schoolClass || '',
        subjectCode: diff.subjectCode,
        evalType: spec.evalType,
        dgtx: sanitized.dgtx,
        gkVal: sanitized.gkVal,
        ckVal: sanitized.ckVal,
        tbmVal: sanitized.tbmVal,
        provisionalTbm: sanitized.provisionalTbm,
        tbmIsProvisional: sanitized.tbmIsProvisional,
        sourcePriority: 'SCHOOL_OCR',
        verificationStatus: 'VERIFIED',
        teacherNote: params.resolutionNote?.trim() || existing?.teacherNote,
        hasConflict: false,
        conflictSummary: undefined,
        evidenceR2Key: session.evidenceR2Keys[0] || existing?.evidenceR2Key,
        evidenceImageUrl: session.evidenceImageUrls[0] || existing?.evidenceImageUrl,
        ocrConfidence: session.confidenceOverall,
        updatedAt: nowIso,
        updatedBy: params.actorName,
      };
      if (scoreIdx >= 0) db.schoolScores[scoreIdx] = nextRec;
      else db.schoolScores.unshift(nextRec);
      updatedScores.push(nextRec);
    } else if (existing) {
      // KEEP_PREVIOUS_SESSION: Clear conflict flag while preserving previous verified scores
      const keptRec: SchoolScoreRecord = {
        ...existing,
        hasConflict: false,
        conflictSummary: undefined,
        verificationStatus: 'VERIFIED',
        teacherNote: params.resolutionNote?.trim() || existing.teacherNote,
        updatedAt: nowIso,
        updatedBy: params.actorName,
      };
      db.schoolScores[scoreIdx] = keptRec;
      updatedScores.push(keptRec);
    }
  }

  for (const log of db.schoolScoreAuditLogs) {
    if (
      (log.studentId === session.studentId || log.studentCode === session.studentCode) &&
      log.semester === session.semester &&
      !log.resolvedAt
    ) {
      log.resolvedBy = params.actorName;
      log.resolvedAt = nowIso;
    }
  }

  const resolvedSession: GradebookUploadSessionRecord = {
    ...session,
    status: params.action === 'ACCEPT_NEW_SESSION' ? 'RESOLVED' : 'KEEP_PREVIOUS',
    resolvedBy: params.actorName,
    resolvedAt: nowIso,
    resolutionNote:
      params.resolutionNote?.trim() ||
      (params.action === 'ACCEPT_NEW_SESSION'
        ? 'Giáo viên đã đối chiếu ảnh gốc và chấp nhận dữ liệu phiên mới.'
        : 'Giáo viên đã đối chiếu và giữ nguyên dữ liệu phiên trước.'),
  };
  db.gradebookUploadSessions[idx] = resolvedSession;

  return { ok: true, session: resolvedSession, updatedScores };
}


