import { describe, expect, it } from 'vitest';
import {
  gradeNhanTriExamAttempt,
  stripSolutionsForStudent,
} from '../worker/lib/nhantriExamGrader';
import type { NhanTriCuratedExam } from '../worker/lib/nhantriExamCore';

function buildSampleExam(): NhanTriCuratedExam {
  return {
    id: 'exam-toan-12-cv7991',
    sourceSystem: 'thuvientks',
    sourceExamId: 'tks-12-01',
    contentHash: 'hash-01',
    accessCode: 'NT1201',
    title: 'Đề kiểm tra định kỳ Toán 12 (CV 7991)',
    customTitle: 'Đề kiểm tra định kỳ Toán 12 (CV 7991)',
    subject: 'Toán học',
    grade: 12,
    durationMinutes: 90,
    totalQuestions: 5,
    usageMode: 'test',
    visibility: 'published',
    assignedClasses: ['Toán 12A1'],
    teacherNote: '',
    showAiSolution: true,
    openAt: '2026-10-01T00:00:00Z',
    closeAt: '2026-10-31T23:59:59Z',
    maxAttempts: 1,
    tabSwitchLimit: 3,
    syncedToGradebookAt: '',
    embedRoomUrl: 'https://thuvien.toankhaisang.app/exam/tks-12-01',
    syncedAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    sections: {
      part1_mcq: [
        {
          id: 'q1',
          index: 1,
          type: 'mcq',
          stem: 'Đạo hàm của $x^2$ là?',
          topic: 'Đạo hàm',
          correctAnswer: 'B',
          explanation: '$(x^2)\' = 2x$',
          mediaUrls: [],
          options: [
            { key: 'A', text: '$x$' },
            { key: 'B', text: '$2x$', isCorrect: true },
            { key: 'C', text: '$x^2$' },
            { key: 'D', text: '$2$' },
          ],
        },
        {
          id: 'q2',
          index: 2,
          type: 'mcq',
          stem: 'Giá trị $\\sin(\\pi/2)$ là?',
          topic: 'Lượng giác',
          correctAnswer: 'A',
          explanation: '$\\sin(\\pi/2) = 1$',
          mediaUrls: [],
          options: [
            { key: 'A', text: '$1$', isCorrect: true },
            { key: 'B', text: '$0$' },
            { key: 'C', text: '$-1$' },
            { key: 'D', text: '$1/2$' },
          ],
        },
      ],
      part2_true_false: [
        {
          id: 'tf1',
          index: 1,
          type: 'true_false',
          stem: 'Xét hàm số $y = x^3 - 3x$',
          topic: 'Khảo sát hàm số',
          explanation: 'Đạo hàm $y\' = 3x^2 - 3$.',
          mediaUrls: [],
          options: [
            { key: 'a', text: 'Tập xác định là $\\mathbb{R}$', isCorrect: true },
            { key: 'b', text: 'Hàm số đồng biến trên $\\mathbb{R}$', isCorrect: false },
            { key: 'c', text: 'Có 2 điểm cực trị', isCorrect: true },
            { key: 'd', text: 'Cực đại bằng $-2$', isCorrect: false },
          ],
        },
      ],
      part3_short_answer: [
        {
          id: 'sa1',
          index: 1,
          type: 'short_answer',
          stem: 'Tính $\\int_0^1 7x\\,dx$',
          topic: 'Tích phân',
          correctAnswer: '3.5',
          explanation: '$\\frac{7}{2} = 3,5$',
          mediaUrls: [],
          options: [],
        },
        {
          id: 'sa2',
          index: 2,
          type: 'short_answer',
          stem: 'Tính $10 / 3$ làm tròn 3 chữ số thập phân',
          topic: 'Số học',
          correctAnswer: '3.333',
          explanation: '3.333',
          mediaUrls: [],
          options: [],
        },
      ],
      other: [],
    },
  };
}

describe('NhanTri Exam Grader (CV 7991 / BGD 2025)', () => {
  it('grades Part I MCQ (0.25 pts each) with case and whitespace normalization', () => {
    const exam = buildSampleExam();
    const res = gradeNhanTriExamAttempt(exam, { q1: ' b ', q2: 'C' }, true);

    const q1 = res.breakdown.find((b) => b.questionId === 'q1');
    const q2 = res.breakdown.find((b) => b.questionId === 'q2');
    expect(q1?.isCorrect).toBe(true);
    expect(q1?.earnedPoints).toBe(0.25);
    expect(q2?.isCorrect).toBe(false);
    expect(q2?.earnedPoints).toBe(0);
    expect(q2?.correctAnswer).toBe('A');
  });

  it('applies exact CV 7991 progressive scoring for Part II True/False (0 -> 0, 1 -> 0.1, 2 -> 0.25, 3 -> 0.5, 4 -> 1.0)', () => {
    const exam = buildSampleExam();
    // Correct answers for tf1: a=Đ, b=S, c=Đ, d=S
    const cases: Array<{ ans: Record<string, string>; expectedPts: number; fullCorrect: boolean }> = [
      { ans: { a: 'S', b: 'Đ', c: 'S', d: 'Đ' }, expectedPts: 0, fullCorrect: false },
      { ans: { a: 'Đ', b: 'Đ', c: 'S', d: 'Đ' }, expectedPts: 0.1, fullCorrect: false },
      { ans: { a: 'TRUE', b: 'FALSE', c: 'F', d: 'T' }, expectedPts: 0.25, fullCorrect: false },
      { ans: { a: '1', b: '0', c: 'T', d: '1' }, expectedPts: 0.5, fullCorrect: false },
      { ans: { a: 'Đ', b: 'S', c: 'true', d: 'false' }, expectedPts: 1.0, fullCorrect: true },
    ];

    for (const tc of cases) {
      const res = gradeNhanTriExamAttempt(exam, { tf1: tc.ans }, false);
      const tfItem = res.breakdown.find((b) => b.questionId === 'tf1');
      expect(tfItem?.earnedPoints).toBe(tc.expectedPts);
      expect(tfItem?.isCorrect).toBe(tc.fullCorrect);
    }
  });

  it('grades Part III Short Answer (0.5 pts each) accepting Vietnamese comma decimals and <= 0.001 numeric tolerance', () => {
    const exam = buildSampleExam();
    const res = gradeNhanTriExamAttempt(exam, { sa1: ' 3,5 ', sa2: '3,3334' }, false);

    const sa1 = res.breakdown.find((b) => b.questionId === 'sa1');
    const sa2 = res.breakdown.find((b) => b.questionId === 'sa2');
    expect(sa1?.isCorrect).toBe(true);
    expect(sa1?.earnedPoints).toBe(0.5);
    expect(sa2?.isCorrect).toBe(true);
    expect(sa2?.earnedPoints).toBe(0.5);

    // Tolerance strictly <= 0.001: 3.335 is off by 0.002 -> wrong
    const failTol = gradeNhanTriExamAttempt(exam, { sa2: '3.335' }, false);
    expect(failTol.breakdown.find((b) => b.questionId === 'sa2')?.isCorrect).toBe(false);
  });

  it('calculates 10-point normalized autoScore and aggregates top weakTopics', () => {
    const exam = buildSampleExam();
    // Perfect attempt: 0.25 + 0.25 + 1.0 + 0.5 + 0.5 = 2.5 / 2.5 -> 10.00
    const perfect = gradeNhanTriExamAttempt(
      exam,
      {
        q1: 'B',
        q2: 'A',
        tf1: { a: 'Đ', b: 'S', c: 'Đ', d: 'S' },
        sa1: '3,5',
        sa2: '3.333',
      },
      true,
    );
    expect(perfect.earnedRaw).toBe(2.5);
    expect(perfect.maxRaw).toBe(2.5);
    expect(perfect.autoScore).toBe(10);
    expect(perfect.weakTopics).toEqual([]);

    // Partial attempt: misses q2 (Lượng giác) and sa1 (Tích phân)
    const partial = gradeNhanTriExamAttempt(
      exam,
      {
        q1: 'B',
        q2: 'D',
        tf1: { a: 'Đ', b: 'S', c: 'Đ', d: 'S' },
        sa1: '99',
        sa2: '3.333',
      },
      false,
    );
    // Earned = 0.25 + 1.0 + 0.5 = 1.75 / 2.5 = 7.00
    expect(partial.autoScore).toBe(7);
    expect(partial.weakTopics.map((w) => w.topic)).toEqual(['Lượng giác', 'Tích phân']);
    // When includeSolutions = false, breakdown must not leak correctAnswer/explanation
    expect(partial.breakdown[0].correctAnswer).toBeUndefined();
    expect(partial.breakdown[0].explanation).toBeUndefined();
  });

  it('strips correctAnswer, explanation, and option isCorrect flags before sending exam to students', () => {
    const stripped = stripSolutionsForStudent(buildSampleExam());
    expect(stripped.sections.part1_mcq[0].correctAnswer).toBeUndefined();
    expect(stripped.sections.part1_mcq[0].explanation).toBeUndefined();
    expect(stripped.sections.part1_mcq[0].options.every((o) => o.isCorrect === undefined)).toBe(true);
    expect(stripped.sections.part2_true_false[0].options.every((o) => o.isCorrect === undefined)).toBe(true);
    expect(stripped.sections.part3_short_answer[0].correctAnswer).toBeUndefined();
  });
});
