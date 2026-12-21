import { describe, expect, it } from 'vitest';
import {
  buildRemedialProgressZaloText,
  selectMicroRemedialQuestions,
  shouldAutoCloseRemedialOnSrs,
  shouldTriggerScoreRemedial,
  shouldTriggerSrsRemedial,
  type RemedialQuestionCandidate,
} from '../worker/lib/closedLoopPedagogyCore.ts';
import {
  buildStudentInitials,
  sanitizePublicPortfolioPayload,
} from '../worker/routes/studentPortfolioRoutes.ts';

describe('Closed-Loop Pedagogical Engine (Zero-LLM)', () => {
  it('triggers remedial pack strictly when TT22 score < 6.5', () => {
    expect(shouldTriggerScoreRemedial(6.49)).toBe(true);
    expect(shouldTriggerScoreRemedial(4.5)).toBe(true);
    expect(shouldTriggerScoreRemedial(0)).toBe(true);
    expect(shouldTriggerScoreRemedial(6.5)).toBe(false);
    expect(shouldTriggerScoreRemedial(8.8)).toBe(false);
    expect(shouldTriggerScoreRemedial(Number.NaN)).toBe(false);
  });

  it('triggers remedial pack when SRS wrong_count >= 2 and mastered = 0', () => {
    expect(shouldTriggerSrsRemedial(2, 0)).toBe(true);
    expect(shouldTriggerSrsRemedial(4, false)).toBe(true);
    expect(shouldTriggerSrsRemedial(1, 0)).toBe(false);
    expect(shouldTriggerSrsRemedial(3, 1)).toBe(false);
    expect(shouldTriggerSrsRemedial(3, true)).toBe(false);
  });

  it('selects up to 5 foundational questions matching subject and topic deterministically', () => {
    const pool: RemedialQuestionCandidate[] = [
      {
        id: 'q-van-1',
        examId: 'ex-van',
        subject: 'Ngữ văn',
        topic: 'Nghị luận xã hội',
        stem: 'Viết đoạn văn ngắn',
        part: 'part3_short_answer',
        difficultyRank: 1,
      },
      {
        id: 'q-toan-hard',
        examId: 'ex-toan',
        subject: 'Toán',
        topic: 'Phương trình bậc hai',
        stem: 'Tìm tham số m để phương trình có hai nghiệm phân biệt',
        part: 'part3_short_answer',
        difficultyRank: 20,
      },
      {
        id: 'q-toan-easy-1',
        examId: 'ex-toan',
        subject: 'Toán',
        topic: 'Phương trình bậc hai',
        stem: 'Giải phương trình x^2 - 5x + 6 = 0',
        part: 'part1_mcq',
        difficultyRank: 1,
      },
      {
        id: 'q-toan-easy-2',
        examId: 'ex-toan',
        subject: 'Toán',
        topic: 'Phương trình bậc hai',
        stem: 'Tính biệt thức delta của phương trình bậc hai',
        part: 'part1_mcq',
        difficultyRank: 2,
      },
      {
        id: 'q-toan-easy-3',
        examId: 'ex-toan',
        subject: 'Toán',
        topic: 'Hệ thức Vi-ét',
        stem: 'Tổng hai nghiệm của phương trình bậc hai là',
        part: 'part1_mcq',
        difficultyRank: 3,
      },
      {
        id: 'q-toan-easy-4',
        examId: 'ex-toan',
        subject: 'Toán',
        topic: 'Hàm số bậc nhất',
        stem: 'Tìm hệ số góc của đường thẳng',
        part: 'part1_mcq',
        difficultyRank: 4,
      },
      {
        id: 'q-toan-easy-5',
        examId: 'ex-toan',
        subject: 'Toán',
        topic: 'Phương trình bậc hai',
        stem: 'Kiểm tra nghiệm của phương trình',
        part: 'part2_true_false',
        difficultyRank: 5,
      },
    ];

    const picked = selectMicroRemedialQuestions(pool, 'Toán học', 'Phương trình bậc hai', 5);
    expect(picked).toHaveLength(5);
    expect(picked[0].id).toBe('q-toan-easy-1');
    expect(picked[1].id).toBe('q-toan-easy-2');
    expect(picked.some((q) => q.id === 'q-van-1')).toBe(false);
  });

  it('auto-closes loop on SRS box_level >= 3 or mastered and builds Zalo Progress Card text', () => {
    expect(shouldAutoCloseRemedialOnSrs(2, 0)).toBe(false);
    expect(shouldAutoCloseRemedialOnSrs(3, 0)).toBe(true);
    expect(shouldAutoCloseRemedialOnSrs(4, 1)).toBe(true);

    const zalo = buildRemedialProgressZaloText({
      studentName: 'Nguyễn Phúc Hào',
      centerClass: '6A5',
      subject: 'Toán',
      topic: 'Phân số và số thập phân',
      boxLevel: 3,
    });
    expect(zalo).toContain('Nguyễn Phúc Hào');
    expect(zalo).toContain('SRS cấp 3/4');
    expect(zalo).toContain('đóng cảnh báo');
  });

  it('enforces strict ZERO-PII guarantee on public Digital Portfolio projection', () => {
    const rawStudentWithPii = {
      code: 'NT8A01',
      fullName: 'Trần Hoàng Đăng Khôi',
      centerClass: '8A1',
      grade: 8,
      school: 'THCS Nguyễn Trãi',
      parentPhone: '0912345678',
      parentZalo: '0912345678',
      email: 'phuhuynh@example.com',
      address: '123 Trần Hưng Đạo, Long Xuyên',
      tuition: 1450000,
      debt: 500000,
      accessPin: '998877',
    };

    const maskedPayload = sanitizePublicPortfolioPayload({
      student: rawStudentWithPii,
      maskName: true,
      scoreTrend: [{ label: 'HK1 · Toán', subject: 'Toán', score: 8.8, date: '2026-01-15' }],
      attendance: { totalSessions: 20, attendedSessions: 19, attendanceRatePct: 95 },
      stemProjects: [],
      awards: [],
    });

    const serialized = JSON.stringify(maskedPayload);
    expect(maskedPayload.student.displayName).toBe(buildStudentInitials('Trần Hoàng Đăng Khôi'));
    expect(maskedPayload.student.displayName).toBe('T. H. Đ. Khôi');
    expect(maskedPayload.verification.referralCode).toBe('NT-NT8A01');
    expect(maskedPayload.verification.referralUrl).toContain('/ho-so/NT8A01?ref=NT-NT8A01');

    // Privacy assertions: ZERO sensitive fields or values leaked
    expect(serialized).not.toContain('parentPhone');
    expect(serialized).not.toContain('0912345678');
    expect(serialized).not.toContain('email');
    expect(serialized).not.toContain('phuhuynh@example.com');
    expect(serialized).not.toContain('address');
    expect(serialized).not.toContain('123 Trần Hưng Đạo');
    expect(serialized).not.toContain('tuition');
    expect(serialized).not.toContain('debt');
    expect(serialized).not.toContain('accessPin');
    expect(serialized).not.toContain('998877');
  });
});
