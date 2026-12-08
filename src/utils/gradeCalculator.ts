import type { SchoolScoreRecord, SchoolSubjectCode } from '../types';

export type Circular22Rank = 'Tốt' | 'Khá' | 'Đạt' | 'Chưa đạt' | 'Chưa đủ dữ liệu';

export interface CanonicalGradeSubject {
  dbCode: string;
  appCode: SchoolSubjectCode;
  name: string;
  shortName: string;
  evalType: 'SCORE' | 'COMMENT';
  gradeLevels: number[];
  defaultTxSlots: number;
  displayOrder: number;
}

export const CANONICAL_CIRCULAR22_SUBJECTS: CanonicalGradeSubject[] = [
  {
    dbCode: 'toan',
    appCode: 'TOAN',
    name: 'Toán học',
    shortName: 'Toán',
    evalType: 'SCORE',
    gradeLevels: [6, 7, 8, 9, 10, 11, 12],
    defaultTxSlots: 4,
    displayOrder: 1,
  },
  {
    dbCode: 'ngu_van',
    appCode: 'VAN',
    name: 'Ngữ văn',
    shortName: 'Văn',
    evalType: 'SCORE',
    gradeLevels: [6, 7, 8, 9, 10, 11, 12],
    defaultTxSlots: 4,
    displayOrder: 2,
  },
  {
    dbCode: 'lich_su_dia_li',
    appCode: 'SU_DIA',
    name: 'Lịch sử và Địa lí',
    shortName: 'Sử - Địa',
    evalType: 'SCORE',
    gradeLevels: [6, 7, 8, 9],
    defaultTxSlots: 4,
    displayOrder: 3,
  },
  {
    dbCode: 'khtn',
    appCode: 'KHTN',
    name: 'Khoa học tự nhiên',
    shortName: 'KHTN',
    evalType: 'SCORE',
    gradeLevels: [6, 7, 8, 9],
    defaultTxSlots: 4,
    displayOrder: 4,
  },
  {
    dbCode: 'tin_hoc',
    appCode: 'TIN',
    name: 'Tin học',
    shortName: 'Tin học',
    evalType: 'SCORE',
    gradeLevels: [6, 7, 8, 9, 10, 11, 12],
    defaultTxSlots: 3,
    displayOrder: 5,
  },
  {
    dbCode: 'ngoai_ngu',
    appCode: 'ANH',
    name: 'Ngoại ngữ',
    shortName: 'Anh',
    evalType: 'SCORE',
    gradeLevels: [6, 7, 8, 9, 10, 11, 12],
    defaultTxSlots: 4,
    displayOrder: 6,
  },
  {
    dbCode: 'gdcd',
    appCode: 'GDCD',
    name: 'GDCD',
    shortName: 'GDCD',
    evalType: 'SCORE',
    gradeLevels: [6, 7, 8, 9],
    defaultTxSlots: 2,
    displayOrder: 7,
  },
  {
    dbCode: 'cong_nghe',
    appCode: 'CONG_NGHE',
    name: 'Công nghệ',
    shortName: 'Công nghệ',
    evalType: 'SCORE',
    gradeLevels: [6, 7, 8, 9, 10, 11, 12],
    defaultTxSlots: 2,
    displayOrder: 8,
  },
  {
    dbCode: 'gdtc',
    appCode: 'GDTC',
    name: 'Giáo dục thể chất',
    shortName: 'GDTC',
    evalType: 'COMMENT',
    gradeLevels: [6, 7, 8, 9, 10, 11, 12],
    defaultTxSlots: 0,
    displayOrder: 21,
  },
  {
    dbCode: 'nghe_thuat',
    appCode: 'NGHE_THUAT',
    name: 'Nghệ thuật',
    shortName: 'Nghệ thuật',
    evalType: 'COMMENT',
    gradeLevels: [6, 7, 8, 9],
    defaultTxSlots: 0,
    displayOrder: 22,
  },
  {
    dbCode: 'hdtn',
    appCode: 'TRAI_NGHIEM',
    name: 'Hoạt động trải nghiệm, hướng nghiệp',
    shortName: 'HĐTN-HN',
    evalType: 'COMMENT',
    gradeLevels: [6, 7, 8, 9, 10, 11, 12],
    defaultTxSlots: 0,
    displayOrder: 23,
  },
  {
    dbCode: 'gddp',
    appCode: 'DIA_PHUONG',
    name: 'Giáo dục địa phương',
    shortName: 'GDĐP',
    evalType: 'COMMENT',
    gradeLevels: [6, 7, 8, 9, 10, 11, 12],
    defaultTxSlots: 0,
    displayOrder: 24,
  },
];

const DB_TO_APP_SUBJECT_MAP: Record<string, SchoolSubjectCode> = {
  toan: 'TOAN',
  ngu_van: 'VAN',
  van: 'VAN',
  lich_su_dia_li: 'SU_DIA',
  su_dia: 'SU_DIA',
  khtn: 'KHTN',
  vat_li: 'KHTN',
  hoa_hoc: 'KHTN',
  sinh_hoc: 'KHTN',
  tin_hoc: 'TIN',
  tin: 'TIN',
  ngoai_ngu: 'ANH',
  anh: 'ANH',
  gdcd: 'GDCD',
  cong_nghe: 'CONG_NGHE',
  gdtc: 'GDTC',
  nghe_thuat: 'NGHE_THUAT',
  hdtn: 'TRAI_NGHIEM',
  trai_nghiem: 'TRAI_NGHIEM',
  gddp: 'DIA_PHUONG',
  dia_phuong: 'DIA_PHUONG',
};

const APP_TO_DB_SUBJECT_MAP: Record<SchoolSubjectCode, string> = {
  TOAN: 'toan',
  VAN: 'ngu_van',
  SU_DIA: 'lich_su_dia_li',
  KHTN: 'khtn',
  TIN: 'tin_hoc',
  ANH: 'ngoai_ngu',
  GDCD: 'gdcd',
  CONG_NGHE: 'cong_nghe',
  GDTC: 'gdtc',
  NGHE_THUAT: 'nghe_thuat',
  TRAI_NGHIEM: 'hdtn',
  DIA_PHUONG: 'gddp',
};

export function toAppSubjectCode(raw: string): SchoolSubjectCode | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  const upper = clean.toUpperCase();
  if (upper in APP_TO_DB_SUBJECT_MAP) return upper as SchoolSubjectCode;
  const lower = clean.toLowerCase();
  if (lower in DB_TO_APP_SUBJECT_MAP) return DB_TO_APP_SUBJECT_MAP[lower];
  return null;
}

export function toDbSubjectCode(code: SchoolSubjectCode): string {
  return APP_TO_DB_SUBJECT_MAP[code] || code.toLowerCase();
}

/**
 * Normalizes both Vietnamese comma decimals ("8,5", "9,8") and dot decimals ("8.5", "9.8")
 * into a validated float in [0.0, 10.0], or null if invalid/empty.
 */
export function parseVietnameseScore(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > 10) return null;
    return Math.round(raw * 100 + Number.EPSILON) / 100;
  }
  const str = String(raw).trim().replace(/\s+/g, '').replace(',', '.');
  if (!str || str === '-' || str === '--' || str === '—' || str.toLowerCase() === 'null') {
    return null;
  }
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(str)) return null;
  const val = Number(str);
  if (!Number.isFinite(val) || val < 0 || val > 10) return null;
  return Math.round(val * 100 + Number.EPSILON) / 100;
}

/**
 * Splits space/semicolon-separated DGTX string (e.g. "10 8.5" or "8,5 9,0") or array
 * into validated numeric scores (up to 6 entries).
 */
export function parseDgtxScores(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw
      .map(parseVietnameseScore)
      .filter((n): n is number => n !== null)
      .slice(0, 6);
  }
  if (typeof raw === 'string') {
    const tokens = raw
      .trim()
      .split(/[\s;]+/)
      .filter(Boolean);
    return tokens
      .map(parseVietnameseScore)
      .filter((n): n is number => n !== null)
      .slice(0, 6);
  }
  const single = parseVietnameseScore(raw);
  return single !== null ? [single] : [];
}

export function formatDgtxInline(scores: Array<number | string>): string {
  if (!Array.isArray(scores) || scores.length === 0) return '—';
  return scores
    .map((v) => {
      if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(1);
      const n = parseVietnameseScore(v);
      if (n !== null) return Number.isInteger(n) ? String(n) : n.toFixed(1);
      return String(v).trim();
    })
    .filter(Boolean)
    .join('  ');
}

export function round1Decimal(value: number): number {
  return Math.round(value * 10 + Number.EPSILON) / 10;
}

export interface TermTbmResult {
  /** Official Circular 22 TBM (null if CK is missing) */
  tbmOfficial: number | null;
  /** Early trend provisional TBM when CK is not entered yet */
  tbmProvisional: number | null;
  isProvisional: boolean;
}

/**
 * Circular 22/2021/TT-BGDĐT Semester Subject Average:
 *   TBM_hk = (sum(DGTX) + 2 * GK + 3 * CK) / (DGTX.length + 5)
 * Rounded to 1 decimal place.
 * If CK is missing, tbmOfficial stays null (matching school app UI) while tbmProvisional tracks early trend.
 */
export function calculateTermSubjectTbm(
  txScores: Array<number | string | null | undefined>,
  gkRaw: number | string | null | undefined,
  ckRaw: number | string | null | undefined,
): TermTbmResult {
  const tx = txScores.map(parseVietnameseScore).filter((n): n is number => n !== null);
  const gk = parseVietnameseScore(gkRaw);
  const ck = parseVietnameseScore(ckRaw);

  if (ck !== null && gk !== null && tx.length > 0) {
    const txSum = tx.reduce((acc, n) => acc + n, 0);
    const official = round1Decimal((txSum + 2 * gk + 3 * ck) / (tx.length + 5));
    return {
      tbmOfficial: official,
      tbmProvisional: official,
      isProvisional: false,
    };
  }

  let weightedSum = tx.reduce((acc, n) => acc + n, 0);
  let totalWeight = tx.length;
  if (gk !== null) {
    weightedSum += 2 * gk;
    totalWeight += 2;
  }
  if (ck !== null) {
    weightedSum += 3 * ck;
    totalWeight += 3;
  }
  if (totalWeight === 0) {
    return { tbmOfficial: null, tbmProvisional: null, isProvisional: false };
  }

  return {
    tbmOfficial: null,
    tbmProvisional: round1Decimal(weightedSum / totalWeight),
    isProvisional: true,
  };
}

/**
 * Circular 22 Full-Year Subject Average:
 *   TBM_cn = (TBM_hk1 + 2 * TBM_hk2) / 3
 * Only computed when both HK1 and HK2 official TBMs exist.
 */
export function calculateYearSubjectTbm(
  hk1Tbm: number | string | null | undefined,
  hk2Tbm: number | string | null | undefined,
): number | null {
  const n1 = parseVietnameseScore(hk1Tbm);
  const n2 = parseVietnameseScore(hk2Tbm);
  if (n1 === null || n2 === null) return null;
  return round1Decimal((n1 + 2 * n2) / 3);
}

export interface Circular22TermSummary {
  gpaOfficial: number | null;
  gpaProvisional: number | null;
  countedOfficialSubjects: number;
  academicRank: Circular22Rank;
  needsIntervention: boolean;
  below5Subjects: Array<{ subjectCode: SchoolSubjectCode; subjectName: string; score: number }>;
  focusSubjects: Array<{
    subjectCode: SchoolSubjectCode;
    subjectName: string;
    score: number | null;
    reason: string;
  }>;
  pendingVerifyCount: number;
}

/**
 * Evaluates Circular 22/2021/TT-BGDĐT Academic Ranking (Tốt / Khá / Đạt / Chưa đạt)
 * strictly from official numeric TBMs and qualitative Đ/CĐ ratings:
 * - Tốt: 100% comment = Đ; 100% numeric >= 6.5; >= 6 subjects >= 8.0
 * - Khá: 100% comment = Đ; 100% numeric >= 5.0; >= 6 subjects >= 6.5
 * - Đạt: at most 1 comment = CĐ; >= 6 numeric >= 5.0; NO subject < 3.5
 * - Chưa đạt: all other completed cases (flagged for Tổ GV Trả kiểm bài).
 */
export function evaluateCircular22Summary(params: {
  numericSubjects: Array<{
    subjectCode: SchoolSubjectCode;
    subjectName: string;
    tbmOfficial: number | null;
    tbmProvisional: number | null;
    lowestComponent?: number | null;
  }>;
  commentSubjects: Array<{
    subjectCode: SchoolSubjectCode;
    rating: 'Đ' | 'CĐ' | null;
  }>;
  pendingVerifyCount?: number;
}): Circular22TermSummary {
  const officialNums = params.numericSubjects
    .map((s) => ({ ...s, val: s.tbmOfficial }))
    .filter((s): s is typeof s & { val: number } => s.val !== null);

  const provisionalNums = params.numericSubjects
    .map((s) => ({ ...s, val: s.tbmOfficial ?? s.tbmProvisional }))
    .filter((s): s is typeof s & { val: number } => s.val !== null);

  const gpaOfficial =
    officialNums.length > 0
      ? round1Decimal(officialNums.reduce((acc, s) => acc + s.val, 0) / officialNums.length)
      : null;

  const gpaProvisional =
    provisionalNums.length > 0
      ? round1Decimal(
          provisionalNums.reduce((acc, s) => acc + s.val, 0) / provisionalNums.length,
        )
      : null;

  const cdCount = params.commentSubjects.filter((c) => c.rating === 'CĐ').length;

  let academicRank: Circular22Rank = 'Chưa đủ dữ liệu';
  if (officialNums.length > 0) {
    const scores = officialNums.map((s) => s.val);
    const minScore = Math.min(...scores);
    const countGe8 = scores.filter((v) => v >= 8.0).length;
    const countGe65 = scores.filter((v) => v >= 6.5).length;
    const countGe5 = scores.filter((v) => v >= 5.0).length;

    const minRequired = Math.min(6, officialNums.length);
    if (cdCount === 0 && minScore >= 6.5 && countGe8 >= minRequired) {
      academicRank = 'Tốt';
    } else if (cdCount === 0 && minScore >= 5.0 && countGe65 >= minRequired) {
      academicRank = 'Khá';
    } else if (cdCount <= 1 && minScore >= 3.5 && countGe5 >= minRequired) {
      academicRank = 'Đạt';
    } else {
      academicRank = 'Chưa đạt';
    }
  }

  const below5Subjects = params.numericSubjects
    .map((s) => {
      const checkVal = s.tbmOfficial ?? s.tbmProvisional ?? s.lowestComponent ?? null;
      if (checkVal !== null && checkVal < 5.0) {
        return { subjectCode: s.subjectCode, subjectName: s.subjectName, score: checkVal };
      }
      return null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.score - b.score);

  const focusCandidates: Circular22TermSummary['focusSubjects'] = [];
  for (const s of below5Subjects.slice(0, 2)) {
    focusCandidates.push({
      subjectCode: s.subjectCode,
      subjectName: s.subjectName,
      score: s.score,
      reason: `Điểm dưới 5.0 (${s.score.toFixed(1)}) — cần Tổ Trả bài kèm bù`,
    });
  }

  if (focusCandidates.length < 2) {
    const lowSorted = provisionalNums
      .filter((s) => !focusCandidates.some((f) => f.subjectCode === s.subjectCode))
      .sort((a, b) => a.val - b.val);
    for (const s of lowSorted.slice(0, 2 - focusCandidates.length)) {
      focusCandidates.push({
        subjectCode: s.subjectCode,
        subjectName: s.subjectName,
        score: s.val,
        reason:
          s.val < 6.5
            ? `Cần củng cố nền tảng (${s.val.toFixed(1)}) để lên mức Khá`
            : `Đang ở mức ${s.val.toFixed(1)} — tập trung bứt phá lên ≥ 8.0`,
      });
    }
  }

  if (focusCandidates.length === 0) {
    const missing = params.numericSubjects.find(
      (s) => s.tbmOfficial === null && s.tbmProvisional === null,
    );
    if (missing) {
      focusCandidates.push({
        subjectCode: missing.subjectCode,
        subjectName: missing.subjectName,
        score: null,
        reason: 'Chưa có đầu điểm trong kỳ này',
      });
    }
  }

  return {
    gpaOfficial,
    gpaProvisional,
    countedOfficialSubjects: officialNums.length,
    academicRank,
    needsIntervention: academicRank === 'Chưa đạt' || below5Subjects.length > 0,
    below5Subjects,
    focusSubjects: focusCandidates,
    pendingVerifyCount: params.pendingVerifyCount || 0,
  };
}

/**
 * Helper to compute a full Circular 22 summary directly from a student's SchoolScoreRecord[]
 * for HK1, HK2, or CA_NAM.
 */
export function summarizeStudentCircular22(
  records: SchoolScoreRecord[],
  term: 'HK1' | 'HK2' | 'CA_NAM',
): Circular22TermSummary {
  const numericCanonical = CANONICAL_CIRCULAR22_SUBJECTS.filter((s) => s.evalType === 'SCORE');
  const commentCanonical = CANONICAL_CIRCULAR22_SUBJECTS.filter((s) => s.evalType === 'COMMENT');

  const pendingVerifyCount = records.filter(
    (r) =>
      r.verificationStatus === 'PENDING_VERIFY' &&
      (term === 'CA_NAM' || r.semester === term),
  ).length;

  const numericSubjects = numericCanonical.map((spec) => {
    if (term === 'CA_NAM') {
      const r1 = records.find((r) => r.subjectCode === spec.appCode && r.semester === 'HK1');
      const r2 = records.find((r) => r.subjectCode === spec.appCode && r.semester === 'HK2');
      const c1 = r1 ? calculateTermSubjectTbm(r1.dgtx, r1.gkVal, r1.ckVal) : null;
      const c2 = r2 ? calculateTermSubjectTbm(r2.dgtx, r2.gkVal, r2.ckVal) : null;
      const official = calculateYearSubjectTbm(
        c1?.tbmOfficial ?? parseVietnameseScore(r1?.tbmVal),
        c2?.tbmOfficial ?? parseVietnameseScore(r2?.tbmVal),
      );
      const prov1 = c1?.tbmOfficial ?? c1?.tbmProvisional ?? null;
      const prov2 = c2?.tbmOfficial ?? c2?.tbmProvisional ?? null;
      const provisional =
        official ??
        (prov1 !== null && prov2 !== null
          ? round1Decimal((prov1 + 2 * prov2) / 3)
          : prov2 ?? prov1);
      return {
        subjectCode: spec.appCode,
        subjectName: spec.name,
        tbmOfficial: official,
        tbmProvisional: provisional,
      };
    }

    const rec = records.find((r) => r.subjectCode === spec.appCode && r.semester === term);
    if (!rec) {
      return {
        subjectCode: spec.appCode,
        subjectName: spec.name,
        tbmOfficial: null,
        tbmProvisional: null,
        lowestComponent: null,
      };
    }
    const calc = calculateTermSubjectTbm(rec.dgtx, rec.gkVal, rec.ckVal);
    const comps = [...rec.dgtx, rec.gkVal, rec.ckVal]
      .map(parseVietnameseScore)
      .filter((n): n is number => n !== null);
    return {
      subjectCode: spec.appCode,
      subjectName: spec.name,
      tbmOfficial: calc.tbmOfficial ?? parseVietnameseScore(rec.tbmVal),
      tbmProvisional: calc.tbmProvisional ?? parseVietnameseScore(rec.provisionalTbm),
      lowestComponent: comps.length > 0 ? Math.min(...comps) : null,
    };
  });

  const commentSubjects = commentCanonical.map((spec) => {
    const rec =
      term === 'CA_NAM'
        ? records.find((r) => r.subjectCode === spec.appCode && r.semester === 'HK2') ||
          records.find((r) => r.subjectCode === spec.appCode && r.semester === 'HK1')
        : records.find((r) => r.subjectCode === spec.appCode && r.semester === term);
    const raw = (rec?.tbmVal || rec?.ckVal || rec?.gkVal || rec?.dgtx?.[0] || '').trim().toUpperCase();
    const rating: 'Đ' | 'CĐ' | null =
      raw === 'Đ' || raw === 'D' ? 'Đ' : raw === 'CĐ' || raw === 'CD' ? 'CĐ' : null;
    return {
      subjectCode: spec.appCode,
      rating,
    };
  });

  return evaluateCircular22Summary({
    numericSubjects,
    commentSubjects,
    pendingVerifyCount,
  });
}
