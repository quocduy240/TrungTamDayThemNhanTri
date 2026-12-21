import { describe, expect, it } from 'vitest';
import {
  SRS_INTERVAL_DAYS,
  buildClassTopicHeatmap,
  computeNextSrsState,
  extractWrongQuestionsFromGrading,
  gradeSrsReviewAnswer,
  stripSrsSnapshotForStudent,
} from '../worker/lib/nhantriSrsCore';
import type { NhanTriCuratedExam, NhanTriExamQuestion } from '../worker/lib/nhantriExamCore';

const BASE_NOW = '2026-10-01T00:00:00.000Z';

describe('NhanTri Leitner SRS & Class Topic Heatmap Engine', () => {
  it('resets box_level to 1, streak to 0, increments wrong_count and schedules +1 day on wrong answer', () => {
    const next = computeNextSrsState(
      { box_level: 3, wrong_count: 2, correct_streak: 2 },
      false,
      BASE_NOW,
    );
    expect(next.box_level).toBe(1);
    expect(next.correct_streak).toBe(0);
    expect(next.wrong_count).toBe(3);
    expect(next.mastered).toBe(0);
    expect(next.next_review_at).toBe('2026-10-02T00:00:00.000Z');
  });

  it('advances Leitner boxes (1->2->3->4) and marks mastered=1 with +30d interval at streak >= 3', () => {
    expect(SRS_INTERVAL_DAYS).toEqual({ 1: 1, 2: 3, 3: 7, 4: 14 });

    // Review 1 correct: box 1 -> 2, streak 1, +3 days
    const s1 = computeNextSrsState({ box_level: 1, wrong_count: 1, correct_streak: 0 }, true, BASE_NOW);
    expect(s1.box_level).toBe(2);
    expect(s1.correct_streak).toBe(1);
    expect(s1.mastered).toBe(0);
    expect(s1.next_review_at).toBe('2026-10-04T00:00:00.000Z');

    // Review 2 correct: box 2 -> 3, streak 2, +7 days
    const s2 = computeNextSrsState(s1, true, BASE_NOW);
    expect(s2.box_level).toBe(3);
    expect(s2.correct_streak).toBe(2);
    expect(s2.mastered).toBe(0);
    expect(s2.next_review_at).toBe('2026-10-08T00:00:00.000Z');

    // Review 3 correct: box 3 -> 4, streak 3 -> mastered=1, +30 days
    const s3 = computeNextSrsState(s2, true, BASE_NOW);
    expect(s3.box_level).toBe(4);
    expect(s3.correct_streak).toBe(3);
    expect(s3.mastered).toBe(1);
    expect(s3.next_review_at).toBe('2026-10-31T00:00:00.000Z');

    // Review 4 correct: box_level stays capped at 4
    const s4 = computeNextSrsState(s3, true, BASE_NOW);
    expect(s4.box_level).toBe(4);
    expect(s4.correct_streak).toBe(4);
    expect(s4.mastered).toBe(1);
  });

  it('grades SRS review answers across mcq, true_false, and short_answer types', () => {
    const mcq: NhanTriExamQuestion = {
      id: 'q-mcq',
      index: 1,
      type: 'mcq',
      stem: '2 + 2 = ?',
      correctAnswer: 'C',
      explanation: '2 + 2 = 4',
      mediaUrls: [],
      options: [
        { key: 'A', text: '2' },
        { key: 'C', text: '4', isCorrect: true },
      ],
    };
    expect(gradeSrsReviewAnswer(mcq, 'c').isCorrect).toBe(true);
    expect(gradeSrsReviewAnswer(mcq, 'A').isCorrect).toBe(false);
    expect(stripSrsSnapshotForStudent(mcq).correctAnswer).toBeUndefined();

    const tf: NhanTriExamQuestion = {
      id: 'q-tf',
      index: 2,
      type: 'true_false',
      stem: 'Kiểm tra mệnh đề',
      mediaUrls: [],
      options: [
        { key: 'a', text: 'Mệnh đề 1', isCorrect: true },
        { key: 'b', text: 'Mệnh đề 2', isCorrect: false },
      ],
    };
    expect(gradeSrsReviewAnswer(tf, { a: 'Đ', b: 'S' }).isCorrect).toBe(true);
    expect(gradeSrsReviewAnswer(tf, { a: 'Đ', b: 'Đ' }).isCorrect).toBe(false);

    const sa: NhanTriExamQuestion = {
      id: 'q-sa',
      index: 3,
      type: 'short_answer',
      stem: 'Giá trị của 1/4',
      correctAnswer: '0.25',
      mediaUrls: [],
      options: [],
    };
    expect(gradeSrsReviewAnswer(sa, '0,25').isCorrect).toBe(true);
    expect(gradeSrsReviewAnswer(sa, '0.2505').isCorrect).toBe(true);
    expect(gradeSrsReviewAnswer(sa, '0.3').isCorrect).toBe(false);
  });

  it('extracts unique wrong questions from grading breakdown and builds class topic heatmap', () => {
    const exam: NhanTriCuratedExam = {
      id: 'exam-1',
      sourceSystem: 'thuvientks',
      sourceExamId: 'tks-9-01',
      contentHash: 'hash-9-01',
      accessCode: 'NT0901',
      title: 'Đề kiểm tra Đại số',
      customTitle: 'Đề kiểm tra Đại số',
      subject: 'Toán học',
      grade: 9,
      durationMinutes: 45,
      totalQuestions: 2,
      usageMode: 'practice',
      visibility: 'published',
      assignedClasses: ['Toán 9A1'],
      teacherNote: '',
      showAiSolution: true,
      openAt: '2026-10-01T00:00:00Z',
      closeAt: '2026-10-31T23:59:59Z',
      maxAttempts: 3,
      tabSwitchLimit: 0,
      syncedToGradebookAt: '',
      embedRoomUrl: 'https://thuvien.toankhaisang.app/exam/tks-9-01',
      syncedAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
      sections: {
        part1_mcq: [
          { id: 'q1', index: 1, type: 'mcq', stem: 'Câu 1', topic: 'Hệ phương trình', mediaUrls: [], options: [] },
          { id: 'q2', index: 2, type: 'mcq', stem: 'Câu 2', topic: 'Căn bậc hai', mediaUrls: [], options: [] },
        ],
        part2_true_false: [],
        part3_short_answer: [],
        other: [],
      },
    };

    const wrongs = extractWrongQuestionsFromGrading(exam, [
      { questionId: 'q1', part: 'part1_mcq', earnedPoints: 0, maxPoints: 0.25, isCorrect: false, studentAnswer: 'A' },
      { questionId: 'q1', part: 'part1_mcq', earnedPoints: 0, maxPoints: 0.25, isCorrect: false, studentAnswer: 'A' }, // duplicate
      { questionId: 'q2', part: 'part1_mcq', earnedPoints: 0.25, maxPoints: 0.25, isCorrect: true, studentAnswer: 'B' },
    ]);
    expect(wrongs).toHaveLength(1);
    expect(wrongs[0].questionId).toBe('q1');
    expect(wrongs[0].topic).toBe('Hệ phương trình');

    const heatmap = buildClassTopicHeatmap([
      {
        id: 'att-1',
        studentId: 's1',
        studentName: 'Nguyễn An',
        autoScore: 5.5,
        weakTopics: [{ topic: 'Hệ phương trình', wrongCount: 3 }],
      },
      {
        id: 'att-2',
        studentId: 's2',
        studentName: 'Trần Bình',
        autoScore: 4.0,
        weakTopics: [
          { topic: 'Hệ phương trình', wrongCount: 2 },
          { topic: 'Hình tròn', wrongCount: 1 },
        ],
      },
      {
        id: 'att-3',
        studentId: 's3',
        studentName: 'Lê Chi',
        autoScore: 9.0,
        weakTopics: [],
      },
    ]);

    expect(heatmap.totalAttempts).toBe(3);
    expect(heatmap.topics[0].topic).toBe('Hệ phương trình');
    expect(heatmap.topics[0].errorRate).toBe(67);
    expect(heatmap.topics[0].wrongCount).toBe(5);
    expect(heatmap.topics[0].sampleAttemptId).toBe('att-2'); // lowest score student
    expect(heatmap.weakStudentGroups[0].students).toEqual(['Nguyễn An', 'Trần Bình']);
  });
});
