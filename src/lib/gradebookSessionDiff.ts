import type {
  GradebookUploadSessionRecord,
  SchoolEvalType,
  SchoolScorePayloadSnapshot,
  SchoolScoreRecord,
  SchoolScoreSemester,
  SchoolSubjectCode,
  SessionCellDiscrepancy,
  SessionDiscrepancyType,
  Student,
  SubjectSessionDiff,
} from '../types.ts';
import {
  calculateCircular22Tbm,
  compareStudentIdentity,
  normalizeQualitativeMark,
  parseVnScore,
  SCHOOL_SUBJECT_MAP,
} from './schoolGradebookEngine.ts';

export interface IncomingSubjectScoreEntry {
  subjectCode: SchoolSubjectCode;
  dgtx: Array<string | number | null>;
  gkVal: string | number | null;
  ckVal: string | number | null;
  teacherNote?: string;
}

export interface SessionDiffAnalysisResult {
  identityMatched: boolean;
  identityWarning?: string;
  subjectsSubmitted: number;
  addedCount: number;
  progressiveCount: number;
  modifiedCount: number;
  removedCount: number;
  unchangedCount: number;
  discrepancyCount: number;
  hasDiscrepancies: boolean;
  isDuplicateSession: boolean;
  subjectDiffs: SubjectSessionDiff[];
  summaryText: string;
}

function normalizeToken(evalType: SchoolEvalType, raw: string | number | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  if (evalType === 'QUALITATIVE') {
    return normalizeQualitativeMark(raw);
  }
  const num = parseVnScore(raw);
  if (num === null) return null;
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

function normalizeList(evalType: SchoolEvalType, list: Array<string | number | null | undefined>): string[] {
  const out: string[] = [];
  for (const item of list || []) {
    const token = normalizeToken(evalType, item);
    if (token !== null) out.push(token);
  }
  return out.slice(0, 6);
}

function isLowScoreToken(evalType: SchoolEvalType, token: string | null): boolean {
  if (!token) return false;
  if (evalType === 'QUALITATIVE') return token === 'CĐ';
  const num = parseVnScore(token);
  return num !== null && num < 5;
}

/**
 * Compares a single subject's previous snapshot against a newly uploaded session's scores.
 * Distinguishes:
 * - NEW_SUBJECT: first time this subject has scores
 * - PROGRESSIVE_ADD: all previous scores preserved and new ones appended (normal weekly update)
 * - VALUE_MODIFIED: existing score value changed (suspicious discrepancy)
 * - VALUE_REMOVED: previously saved score disappeared (suspicious discrepancy)
 * - UNCHANGED: exact match
 */
export function compareSubjectBetweenSessions(params: {
  subjectCode: SchoolSubjectCode;
  previous: SchoolScorePayloadSnapshot | null;
  incoming: IncomingSubjectScoreEntry;
}): SubjectSessionDiff {
  const spec = SCHOOL_SUBJECT_MAP[params.subjectCode];
  const evalType = spec.evalType;
  const inDgtx = normalizeList(evalType, params.incoming.dgtx);
  const inGk = normalizeToken(evalType, params.incoming.gkVal);
  const inCk = normalizeToken(evalType, params.incoming.ckVal);
  const tbmCalc = calculateCircular22Tbm(inDgtx, inGk, inCk, evalType);

  const incomingSnapshot: SchoolScorePayloadSnapshot = {
    dgtx: inDgtx,
    gkVal: inGk,
    ckVal: inCk,
    tbmVal: tbmCalc.tbmVal,
  };

  const prev = params.previous;
  const hasPrevData =
    prev !== null &&
    (prev.dgtx.length > 0 || Boolean(prev.gkVal) || Boolean(prev.ckVal));

  if (!hasPrevData || !prev) {
    return {
      subjectCode: params.subjectCode,
      subjectName: spec.displayName,
      evalType,
      status: 'NEW_SUBJECT',
      severity: 'INFO',
      previousSnapshot: null,
      incomingSnapshot,
      cellDiffs: [],
      summary: `${spec.displayName}: nhập lần đầu (${inDgtx.length} ĐGTX${inGk ? `, GK ${inGk}` : ''}${inCk ? `, CK ${inCk}` : ''})`,
    };
  }

  const prevDgtx = normalizeList(evalType, prev.dgtx);
  const prevGk = normalizeToken(evalType, prev.gkVal);
  const prevCk = normalizeToken(evalType, prev.ckVal);
  const previousSnapshot: SchoolScorePayloadSnapshot = {
    dgtx: prevDgtx,
    gkVal: prevGk,
    ckVal: prevCk,
    tbmVal: prev.tbmVal,
  };

  const cellDiffs: SessionCellDiscrepancy[] = [];

  // 1. Compare ĐGTX array
  const prevDgtxStr = prevDgtx.join(' ');
  const inDgtxStr = inDgtx.join(' ');
  if (prevDgtxStr !== inDgtxStr) {
    if (prevDgtx.length === 0 && inDgtx.length > 0) {
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'dgtx',
        changeType: 'PROGRESSIVE_ADD',
        severity: 'INFO',
        previousValue: '—',
        incomingValue: inDgtxStr,
        message: `${spec.displayName} ĐGTX: bổ sung [${inDgtxStr}]`,
      });
    } else if (
      inDgtx.length > prevDgtx.length &&
      prevDgtx.every((val, idx) => inDgtx[idx] === val)
    ) {
      const addedPart = inDgtx.slice(prevDgtx.length).join(' ');
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'dgtx',
        changeType: 'PROGRESSIVE_ADD',
        severity: 'INFO',
        previousValue: prevDgtxStr,
        incomingValue: inDgtxStr,
        message: `${spec.displayName} ĐGTX: giữ nguyên [${prevDgtxStr}] và thêm [${addedPart}]`,
      });
    } else if (inDgtx.length < prevDgtx.length) {
      const missingLow = prevDgtx.some(
        (v) => isLowScoreToken(evalType, v) && !inDgtx.includes(v),
      );
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'dgtx',
        changeType: 'VALUE_REMOVED',
        severity: 'CRITICAL',
        previousValue: prevDgtxStr || '—',
        incomingValue: inDgtxStr || '—',
        message: missingLow
          ? `${spec.displayName} ĐGTX: thiếu điểm < 5.0 / CĐ từ phiên trước ([${prevDgtxStr}] → [${inDgtxStr || 'trống'}])`
          : `${spec.displayName} ĐGTX: mất bớt cột điểm so với phiên trước ([${prevDgtxStr}] → [${inDgtxStr || 'trống'}])`,
      });
    } else {
      // Same length or longer, but an earlier saved score changed
      const modifiedLow = prevDgtx.some(
        (v, idx) => isLowScoreToken(evalType, v) && inDgtx[idx] !== v,
      );
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'dgtx',
        changeType: 'VALUE_MODIFIED',
        severity: 'CRITICAL',
        previousValue: prevDgtxStr || '—',
        incomingValue: inDgtxStr || '—',
        message: modifiedLow
          ? `${spec.displayName} ĐGTX: điểm dưới 5.0 / CĐ ở phiên trước bị thay đổi ([${prevDgtxStr}] → [${inDgtxStr}])`
          : `${spec.displayName} ĐGTX: sai lệch điểm so với phiên trước ([${prevDgtxStr}] → [${inDgtxStr}])`,
      });
    }
  }

  // 2. Compare GK
  if (prevGk !== inGk) {
    if (!prevGk && inGk) {
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'gk',
        changeType: 'PROGRESSIVE_ADD',
        severity: 'INFO',
        previousValue: '—',
        incomingValue: inGk,
        message: `${spec.displayName} GK: bổ sung ${inGk}`,
      });
    } else if (prevGk && !inGk) {
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'gk',
        changeType: 'VALUE_REMOVED',
        severity: 'CRITICAL',
        previousValue: prevGk,
        incomingValue: '—',
        message: isLowScoreToken(evalType, prevGk)
          ? `${spec.displayName} GK: thiếu điểm < 5.0 / CĐ (${prevGk} → trống)`
          : `${spec.displayName} GK: bị xóa/thiếu so với phiên trước (${prevGk} → trống)`,
      });
    } else {
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'gk',
        changeType: 'VALUE_MODIFIED',
        severity: 'CRITICAL',
        previousValue: prevGk || '—',
        incomingValue: inGk || '—',
        message: isLowScoreToken(evalType, prevGk)
          ? `${spec.displayName} GK: điểm < 5.0 / CĐ ở phiên trước bị đổi (${prevGk} → ${inGk})`
          : `${spec.displayName} GK: sai lệch giữa hai phiên (${prevGk} → ${inGk})`,
      });
    }
  }

  // 3. Compare CK
  if (prevCk !== inCk) {
    if (!prevCk && inCk) {
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'ck',
        changeType: 'PROGRESSIVE_ADD',
        severity: 'INFO',
        previousValue: '—',
        incomingValue: inCk,
        message: `${spec.displayName} CK: bổ sung ${inCk}`,
      });
    } else if (prevCk && !inCk) {
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'ck',
        changeType: 'VALUE_REMOVED',
        severity: 'CRITICAL',
        previousValue: prevCk,
        incomingValue: '—',
        message: isLowScoreToken(evalType, prevCk)
          ? `${spec.displayName} CK: thiếu điểm < 5.0 / CĐ (${prevCk} → trống)`
          : `${spec.displayName} CK: bị xóa/thiếu so với phiên trước (${prevCk} → trống)`,
      });
    } else {
      cellDiffs.push({
        subjectCode: params.subjectCode,
        subjectName: spec.displayName,
        field: 'ck',
        changeType: 'VALUE_MODIFIED',
        severity: 'CRITICAL',
        previousValue: prevCk || '—',
        incomingValue: inCk || '—',
        message: isLowScoreToken(evalType, prevCk)
          ? `${spec.displayName} CK: điểm < 5.0 / CĐ ở phiên trước bị đổi (${prevCk} → ${inCk})`
          : `${spec.displayName} CK: sai lệch giữa hai phiên (${prevCk} → ${inCk})`,
      });
    }
  }

  let status: SessionDiscrepancyType = 'UNCHANGED';
  let severity: SubjectSessionDiff['severity'] = 'NONE';
  if (cellDiffs.some((d) => d.changeType === 'VALUE_REMOVED')) {
    status = 'VALUE_REMOVED';
    severity = 'CRITICAL';
  } else if (cellDiffs.some((d) => d.changeType === 'VALUE_MODIFIED')) {
    status = 'VALUE_MODIFIED';
    severity = 'CRITICAL';
  } else if (cellDiffs.some((d) => d.changeType === 'PROGRESSIVE_ADD')) {
    status = 'PROGRESSIVE_ADD';
    severity = 'INFO';
  }

  return {
    subjectCode: params.subjectCode,
    subjectName: spec.displayName,
    evalType,
    status,
    severity,
    previousSnapshot,
    incomingSnapshot,
    cellDiffs,
    summary:
      cellDiffs.length > 0
        ? cellDiffs.map((d) => d.message).join(' · ')
        : `${spec.displayName}: khớp hoàn toàn với phiên trước`,
  };
}

/**
 * Analyzes an entire incoming gradebook upload session against the student's existing records
 * for the same (academicYear, semester).
 */
export function analyzeGradebookSessionDiff(params: {
  student: Pick<Student, 'id' | 'code' | 'fullName' | 'schoolClass' | 'centerClass'>;
  academicYear: string;
  semester: SchoolScoreSemester;
  existingScores: SchoolScoreRecord[];
  incomingEntries: IncomingSubjectScoreEntry[];
  detectedStudentName?: string | null;
  detectedClass?: string | null;
  detectedAcademicYear?: string | null;
}): SessionDiffAnalysisResult {
  const { student, academicYear, semester, existingScores, incomingEntries } = params;

  const identity = compareStudentIdentity(
    params.detectedStudentName,
    params.detectedClass,
    student as Student,
  );

  let identityWarning = identity.matched ? undefined : identity.reason;
  if (
    params.detectedAcademicYear &&
    params.detectedAcademicYear.trim() &&
    params.detectedAcademicYear.trim() !== academicYear.trim()
  ) {
    const yearWarn = `Năm học trên ảnh (${params.detectedAcademicYear}) khác năm học đang chọn (${academicYear}).`;
    identityWarning = identityWarning ? `${identityWarning} ${yearWarn}` : yearWarn;
  }

  const existingBySubject = new Map<SchoolSubjectCode, SchoolScoreRecord>();
  for (const rec of existingScores || []) {
    if (
      (rec.studentId === student.id || rec.studentCode === student.code) &&
      rec.academicYear === academicYear &&
      rec.semester === semester
    ) {
      existingBySubject.set(rec.subjectCode, rec);
    }
  }

  const subjectDiffs: SubjectSessionDiff[] = [];
  let addedCount = 0;
  let progressiveCount = 0;
  let modifiedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  for (const entry of incomingEntries) {
    const spec = SCHOOL_SUBJECT_MAP[entry.subjectCode];
    if (!spec) continue;
    const normDgtx = normalizeList(spec.evalType, entry.dgtx);
    const normGk = normalizeToken(spec.evalType, entry.gkVal);
    const normCk = normalizeToken(spec.evalType, entry.ckVal);
    // Partial/scrolled screenshots must not wipe out unseen rows; skip completely empty rows
    if (normDgtx.length === 0 && !normGk && !normCk) continue;

    const existing = existingBySubject.get(entry.subjectCode) || null;
    const prevSnapshot: SchoolScorePayloadSnapshot | null = existing
      ? {
          dgtx: [...existing.dgtx],
          gkVal: existing.gkVal,
          ckVal: existing.ckVal,
          tbmVal: existing.tbmVal,
        }
      : null;

    const diff = compareSubjectBetweenSessions({
      subjectCode: entry.subjectCode,
      previous: prevSnapshot,
      incoming: entry,
    });
    subjectDiffs.push(diff);

    if (diff.status === 'NEW_SUBJECT') addedCount++;
    else if (diff.status === 'PROGRESSIVE_ADD') progressiveCount++;
    else if (diff.status === 'VALUE_MODIFIED') modifiedCount++;
    else if (diff.status === 'VALUE_REMOVED') removedCount++;
    else unchangedCount++;
  }

  const discrepancyCount = modifiedCount + removedCount;
  const hasDiscrepancies = discrepancyCount > 0;
  const isDuplicateSession =
    subjectDiffs.length > 0 && unchangedCount === subjectDiffs.length;

  const summaryParts: string[] = [];
  if (addedCount > 0) summaryParts.push(`${addedCount} môn mới`);
  if (progressiveCount > 0) summaryParts.push(`${progressiveCount} môn bổ sung hợp lệ`);
  if (modifiedCount > 0) summaryParts.push(`${modifiedCount} môn sửa điểm so với phiên trước`);
  if (removedCount > 0) summaryParts.push(`${removedCount} môn thiếu/xóa điểm so với phiên trước`);
  if (unchangedCount > 0) summaryParts.push(`${unchangedCount} môn giữ nguyên`);

  return {
    identityMatched: identity.matched && !identityWarning,
    identityWarning,
    subjectsSubmitted: subjectDiffs.length,
    addedCount,
    progressiveCount,
    modifiedCount,
    removedCount,
    unchangedCount,
    discrepancyCount,
    hasDiscrepancies,
    isDuplicateSession,
    subjectDiffs,
    summaryText:
      summaryParts.length > 0
        ? summaryParts.join(' · ')
        : 'Chưa có môn học nào có dữ liệu điểm.',
  };
}

export function getNextSessionNumber(
  existingSessions: GradebookUploadSessionRecord[] | undefined,
  studentCode: string,
  academicYear: string,
  semester: SchoolScoreSemester,
): number {
  const matching = (existingSessions || []).filter(
    (s) =>
      s.studentCode === studentCode &&
      s.academicYear === academicYear &&
      s.semester === semester,
  );
  if (matching.length === 0) return 1;
  return Math.max(...matching.map((s) => s.sessionNumber || 0)) + 1;
}
