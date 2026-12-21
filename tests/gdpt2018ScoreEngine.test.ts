import { describe, expect, it } from 'vitest';
import {
  buildStudentFullTranscript,
  calculateFullYearSummary,
  calculateSemesterSummary,
  roundHalfUp1,
  validateThptElectiveSelection,
  type GdptSemesterInputRow,
} from '../src/lib/gdpt2018ScoreEngine';
import {
  calculateTermSubjectTbm,
  calculateYearSubjectTbm,
  evaluateCircular22Summary,
  parseVietnameseScore,
  summarizeStudentCircular22,
} from '../src/utils/gradeCalculator';
import type { SchoolScoreRecord, Student } from '../src/types';

function makeScoreRow(overrides: Partial<GdptSemesterInputRow> = {}): GdptSemesterInputRow {
  return {
    studentId: 'st-1',
    subjectCode: 'TOAN',
    semester: 1,
    evaluationType: 'SCORE',
    requiredTxCount: 4,
    hasStudyTopic: false,
    isExempted: false,
    txScores: [8, 9, 8.5, 9.5],
    chuyenDeScore: null,
    gkScore: 8.5,
    ckScore: 9.0,
    txPass: [null, null, null, null],
    chuyenDePass: null,
    gkPass: null,
    ckPass: null,
    teacherComment: '',
    ...overrides,
  };
}

function makePassFailRow(overrides: Partial<GdptSemesterInputRow> = {}): GdptSemesterInputRow {
  return {
    studentId: 'st-1',
    subjectCode: 'GDTC',
    semester: 1,
    evaluationType: 'PASS_FAIL',
    requiredTxCount: 2,
    hasStudyTopic: false,
    isExempted: false,
    txScores: [null, null, null, null],
    chuyenDeScore: null,
    gkScore: null,
    ckScore: null,
    txPass: ['DAT', 'DAT', null, null],
    chuyenDePass: null,
    gkPass: 'DAT',
    ckPass: 'DAT',
    teacherComment: '',
    ...overrides,
  };
}

describe('GDPT 2018 & Circular 22/2021 Score Engine', () => {
  it('computes semester TBM accurately using (sum(TX) + 2*GK + 3*CK) / (N_tx + 5) with 1-decimal half-up rounding', () => {
    // sum(TX) = 8 + 9 + 8.5 + 9.5 = 35; 2*GK = 17; 3*CK = 27 => 79 / 9 = 8.7777... => 8.8
    const summary = calculateSemesterSummary(makeScoreRow());
    expect(summary.avgScore).toBe(8.8);
    expect(summary.isComplete).toBe(true);
    expect(summary.enteredTxCount).toBe(4);
    expect(roundHalfUp1(7.45)).toBe(7.5);

    const tbm = calculateTermSubjectTbm(['8', '9', '8,5', '9,5'], '8,5', '9');
    expect(tbm.tbmOfficial).toBe(8.8);
    expect(tbm.isProvisional).toBe(false);
  });

  it('keeps official TBM null and returns provisional TBM when CK is missing', () => {
    const tbm = calculateTermSubjectTbm(['9', '8,5'], '8', null);
    // (9 + 8.5 + 2*8) / (2 + 2) = 33.5 / 4 = 8.375 -> 8.4
    expect(tbm.tbmOfficial).toBeNull();
    expect(tbm.tbmProvisional).toBe(8.4);
    expect(tbm.isProvisional).toBe(true);
    expect(parseVietnameseScore('9,8')).toBe(9.8);
    expect(parseVietnameseScore('10.5')).toBeNull();
  });

  it('computes full-year TBM using (HK1 + 2*HK2) / 3', () => {
    // (7.5 + 2*8.6) / 3 = 24.7 / 3 = 8.2333 -> 8.2
    const full = calculateFullYearSummary(
      'SCORE',
      { avgScore: 7.5, passStatus: null, isComplete: true },
      { avgScore: 8.6, passStatus: null, isComplete: true },
    );
    expect(full.avgScore).toBe(8.2);
    expect(full.isComplete).toBe(true);
    expect(calculateYearSubjectTbm(7.5, 8.6)).toBe(8.2);
    expect(calculateYearSubjectTbm(7.5, null)).toBeNull();
  });

  it('evaluates 4 qualitative PASS_FAIL subjects (GDTC, NT, HDTN, GDDP): all DAT -> DAT, any CHUA_DAT -> CHUA_DAT, full year follows HK2', () => {
    const passRes = calculateSemesterSummary(makePassFailRow({ subjectCode: 'GDTC' }));
    expect(passRes.passStatus).toBe('DAT');
    expect(passRes.isComplete).toBe(true);

    const failRes = calculateSemesterSummary(
      makePassFailRow({ subjectCode: 'NT', txPass: ['DAT', 'CHUA_DAT', null, null] }),
    );
    expect(failRes.passStatus).toBe('CHUA_DAT');

    // Full year for PASS_FAIL takes HK2 directly per Circular 22
    const yearPass = calculateFullYearSummary(
      'PASS_FAIL',
      { avgScore: null, passStatus: 'CHUA_DAT', isComplete: true },
      { avgScore: null, passStatus: 'DAT', isComplete: true },
    );
    expect(yearPass.passStatus).toBe('DAT');
    expect(yearPass.isComplete).toBe(true);
  });

  it('classifies academic rank Tốt, Khá, Đạt, and Chưa đạt per Circular 22 Article 9', () => {
    const allPassComments = [
      { subjectCode: 'GDTC' as const, rating: 'Đ' as const },
      { subjectCode: 'NGHE_THUAT' as const, rating: 'Đ' as const },
      { subjectCode: 'TRAI_NGHIEM' as const, rating: 'Đ' as const },
      { subjectCode: 'DIA_PHUONG' as const, rating: 'Đ' as const },
    ];
    const codes = ['TOAN', 'VAN', 'SU_DIA', 'KHTN', 'TIN', 'ANH', 'GDCD', 'CONG_NGHE'] as const;

    const makeNums = (scores: number[]) =>
      codes.map((code, idx) => ({
        subjectCode: code,
        subjectName: code,
        tbmOfficial: scores[idx],
        tbmProvisional: scores[idx],
      }));

    // Tốt: 100% >= 6.5 and >= 6 subjects >= 8.0 and all comments Đ
    const tot = evaluateCircular22Summary({
      numericSubjects: makeNums([8.5, 8.2, 8.0, 8.8, 9.0, 8.1, 7.0, 6.8]),
      commentSubjects: allPassComments,
    });
    expect(tot.academicRank).toBe('Tốt');
    expect(tot.needsIntervention).toBe(false);

    // Khá: 100% >= 5.0 and >= 6 subjects >= 6.5 (only 5 subjects >= 8.0)
    const kha = evaluateCircular22Summary({
      numericSubjects: makeNums([8.5, 8.2, 8.0, 8.8, 8.1, 7.0, 6.8, 5.5]),
      commentSubjects: allPassComments,
    });
    expect(kha.academicRank).toBe('Khá');

    // Đạt: 1 comment CĐ, >= 6 numeric >= 5.0, no subject < 3.5
    const dat = evaluateCircular22Summary({
      numericSubjects: makeNums([6.0, 5.5, 5.2, 5.8, 6.1, 5.0, 4.2, 4.5]),
      commentSubjects: [
        { subjectCode: 'GDTC', rating: 'CĐ' },
        { subjectCode: 'NGHE_THUAT', rating: 'Đ' },
        { subjectCode: 'TRAI_NGHIEM', rating: 'Đ' },
        { subjectCode: 'DIA_PHUONG', rating: 'Đ' },
      ],
    });
    expect(dat.academicRank).toBe('Đạt');
    expect(dat.needsIntervention).toBe(true);
    expect(dat.below5Subjects.map((s) => s.subjectCode)).toEqual(['GDCD', 'CONG_NGHE']);

    // Chưa đạt: any subject < 3.5 triggers Chưa đạt + intervention
    const chuaDat = evaluateCircular22Summary({
      numericSubjects: makeNums([8.5, 8.2, 8.0, 8.8, 8.1, 7.0, 6.8, 3.2]),
      commentSubjects: allPassComments,
    });
    expect(chuaDat.academicRank).toBe('Chưa đạt');
    expect(chuaDat.needsIntervention).toBe(true);
    expect(chuaDat.below5Subjects).toHaveLength(1);
    expect(chuaDat.below5Subjects[0].score).toBe(3.2);
  });

  it('flags < 5.0 intervention alerts in summarizeStudentCircular22 even from provisional scores', () => {
    const records: SchoolScoreRecord[] = [
      {
        id: 'sc-toan',
        studentId: 'st-6a9',
        studentCode: 'NT26-6A9',
        studentName: 'Trần Hoàng Đăng Khôi',
        centerClass: 'Toán 6A1',
        schoolClass: '6A9',
        academicYear: '2025-2026',
        semester: 'HK1',
        subjectCode: 'TOAN',
        evalType: 'NUMERIC',
        dgtx: ['9', '8.5'],
        gkVal: '8',
        ckVal: null,
        tbmVal: null,
        tbmIsProvisional: true,
        sourcePriority: 'TEACHER_MANUAL',
        hasConflict: false,
        updatedAt: '2026-01-10T00:00:00Z',
      },
      {
        id: 'sc-anh',
        studentId: 'st-6a9',
        studentCode: 'NT26-6A9',
        studentName: 'Trần Hoàng Đăng Khôi',
        centerClass: 'Toán 6A1',
        schoolClass: '6A9',
        academicYear: '2025-2026',
        semester: 'HK1',
        subjectCode: 'ANH',
        evalType: 'NUMERIC',
        dgtx: ['4.5', '4.0'],
        gkVal: '4.5',
        ckVal: null,
        tbmVal: null,
        tbmIsProvisional: true,
        sourcePriority: 'TEACHER_MANUAL',
        hasConflict: false,
        updatedAt: '2026-01-10T00:00:00Z',
      },
    ];
    const summary = summarizeStudentCircular22(records, 'HK1');
    expect(summary.academicRank).toBe('Chưa đủ dữ liệu');
    expect(summary.needsIntervention).toBe(true);
    expect(summary.below5Subjects).toHaveLength(1);
    expect(summary.below5Subjects[0].subjectCode).toBe('ANH');
    expect(summary.below5Subjects[0].score).toBeLessThan(5.0);
  });

  it('validates THPT elective selection (exactly 4 electives, max 3 study topics) and builds transcript for THCS student', () => {
    const validThpt = validateThptElectiveSelection(10, ['VL', 'HH', 'SH', 'TIN'], ['TOAN', 'VL', 'HH']);
    expect(validThpt.valid).toBe(true);

    const invalidThpt = validateThptElectiveSelection(
      11,
      ['VL', 'HH', 'SH'],
      ['TOAN', 'VL', 'HH', 'SH'],
    );
    expect(invalidThpt.valid).toBe(false);
    expect(invalidThpt.errors).toHaveLength(2);

    const student: Student = {
      id: 'st-9a1',
      code: 'NT26-9A1',
      fullName: 'Nguyễn Minh An',
      grade: 9,
      level: 'CAP_2',
      centerClass: 'Toán 9A1',
      schoolClass: '9A1',
      school: 'THCS Nguyễn Trãi',
      room: 'Phòng 1',
      homeroomTeacher: 'Thầy Duy',
      parentName: 'Nguyễn Văn B',
      parentPhone: '0912345678',
      parentZalo: '0912345678',
      packageType: 'ALL_IN_ONE',
      hasBoarding: false,
      hasShuttle: false,
      annualPrepaid: false,
      status: 'ACTIVE',
      enrolledSubjects: ['Toán'],
    };
    const transcript = buildStudentFullTranscript(student, [], '2025-2026');
    expect(transcript.gradeLevel).toBe(9);
    expect(transcript.subjects.length).toBeGreaterThanOrEqual(12);
    expect(transcript.overallStats.academicPerformanceHK1).toBe('Chưa đủ điểm');
  });
});
