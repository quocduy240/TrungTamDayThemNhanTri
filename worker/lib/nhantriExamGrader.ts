import type {
  NhanTriCuratedExam,
  NhanTriExamQuestion,
  NhanTriGradeBreakdownItem,
  NhanTriGradingResult,
} from './nhantriExamCore.ts';

export function stripSolutionsForStudent(exam: NhanTriCuratedExam): NhanTriCuratedExam {
  const scrub = (list: NhanTriExamQuestion[]): NhanTriExamQuestion[] =>
    list.map((q) => ({
      ...q,
      correctAnswer: undefined,
      explanation: undefined,
      options: q.options.map((o) => ({ key: o.key, text: o.text })),
    }));
  return {
    ...exam,
    sections: {
      part1_mcq: scrub(exam.sections.part1_mcq),
      part2_true_false: scrub(exam.sections.part2_true_false),
      part3_short_answer: scrub(exam.sections.part3_short_answer),
      other: scrub(exam.sections.other),
    },
  };
}

function normalizeAnswerToken(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/,/g, '.')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function gradeNhanTriExamAttempt(
  exam: NhanTriCuratedExam,
  answers: Record<string, unknown>,
  includeSolutions: boolean,
): NhanTriGradingResult {
  const breakdown: NhanTriGradeBreakdownItem[] = [];
  let earnedRaw = 0;
  let maxRaw = 0;
  let correctCount = 0;
  let totalGradable = 0;

  for (const q of exam.sections.part1_mcq) {
    const maxPts = 0.25;
    maxRaw += maxPts;
    totalGradable += 1;
    const expected = normalizeAnswerToken(
      q.correctAnswer || q.options.find((o) => o.isCorrect)?.key || '',
    );
    const given = normalizeAnswerToken(answers[q.id]);
    const isCorrect = Boolean(expected && given && expected === given);
    const earned = isCorrect ? maxPts : 0;
    earnedRaw += earned;
    if (isCorrect) correctCount += 1;
    breakdown.push({
      questionId: q.id,
      part: 'part1_mcq',
      earnedPoints: earned,
      maxPoints: maxPts,
      isCorrect,
      studentAnswer: answers[q.id] ?? null,
      ...(includeSolutions ? { correctAnswer: expected || q.correctAnswer, explanation: q.explanation } : {}),
    });
  }

  for (const q of exam.sections.part2_true_false) {
    const maxPts = 1.0;
    maxRaw += maxPts;
    totalGradable += 1;
    const subAnswers = (
      answers[q.id] && typeof answers[q.id] === 'object' ? answers[q.id] : {}
    ) as Record<string, unknown>;
    const totalSub = Math.max(1, q.options.length);
    let matchedSub = 0;
    q.options.forEach((opt, idx) => {
      const expectedBool = opt.isCorrect ? 'T' : 'F';
      const rawGiven = subAnswers[opt.key] ?? subAnswers[String(idx)] ?? subAnswers[opt.key.toLowerCase()];
      const givenNorm = String(rawGiven ?? '').trim().toUpperCase();
      const givenBool =
        givenNorm === 'TRUE' || givenNorm === 'T' || givenNorm === 'Đ' || givenNorm === 'D' || givenNorm === '1'
          ? 'T'
          : givenNorm === 'FALSE' || givenNorm === 'F' || givenNorm === 'S' || givenNorm === '0'
            ? 'F'
            : '';
      if (givenBool && givenBool === expectedBool) matchedSub += 1;
    });
    const progressiveMap: Record<number, number> = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };
    const earned =
      totalSub === 4 ? (progressiveMap[matchedSub] ?? 0) : Number(((matchedSub / totalSub) * maxPts).toFixed(2));
    const isCorrect = matchedSub === totalSub;
    earnedRaw += earned;
    if (isCorrect) correctCount += 1;
    const expectedSummary = q.options.map((o) => `${o.key}:${o.isCorrect ? 'Đ' : 'S'}`).join(' ');
    breakdown.push({
      questionId: q.id,
      part: 'part2_true_false',
      earnedPoints: earned,
      maxPoints: maxPts,
      isCorrect,
      studentAnswer: answers[q.id] ?? null,
      ...(includeSolutions ? { correctAnswer: expectedSummary, explanation: q.explanation } : {}),
    });
  }

  for (const q of exam.sections.part3_short_answer) {
    const maxPts = 0.5;
    maxRaw += maxPts;
    totalGradable += 1;
    const expected = normalizeAnswerToken(q.correctAnswer || '');
    const given = normalizeAnswerToken(answers[q.id]);
    const numericMatch =
      expected !== '' &&
      given !== '' &&
      !Number.isNaN(Number(expected)) &&
      !Number.isNaN(Number(given)) &&
      Math.abs(Number(expected) - Number(given)) <= 0.001;
    const isCorrect = Boolean(expected && given && (expected === given || numericMatch));
    const earned = isCorrect ? maxPts : 0;
    earnedRaw += earned;
    if (isCorrect) correctCount += 1;
    breakdown.push({
      questionId: q.id,
      part: 'part3_short_answer',
      earnedPoints: earned,
      maxPoints: maxPts,
      isCorrect,
      studentAnswer: answers[q.id] ?? null,
      ...(includeSolutions ? { correctAnswer: q.correctAnswer, explanation: q.explanation } : {}),
    });
  }

  const autoScore = maxRaw > 0 ? Number(((earnedRaw / maxRaw) * 10).toFixed(2)) : 0;
  return {
    autoScore,
    correctCount,
    totalGradable,
    earnedRaw: Number(earnedRaw.toFixed(2)),
    maxRaw: Number(maxRaw.toFixed(2)),
    breakdown,
  };
}
