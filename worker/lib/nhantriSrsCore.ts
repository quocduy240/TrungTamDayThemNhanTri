import type {
  NhanTriCuratedExam,
  NhanTriExamQuestion,
  NhanTriGradeBreakdownItem,
  NhanTriWeakTopic,
} from './nhantriExamCore.ts';

export interface SrsMistakeRecord {
  id: string;
  student_id: string;
  question_id: string;
  exam_id: string;
  topic: string;
  question_snapshot_json: string;
  box_level: number;
  wrong_count: number;
  correct_streak: number;
  next_review_at: string;
  mastered: number;
  last_reviewed_at: string;
  created_at?: string;
  updated_at?: string;
}

export interface SrsNextState {
  box_level: number;
  wrong_count: number;
  correct_streak: number;
  mastered: number;
  next_review_at: string;
}

export interface SrsMistakeQuestionPayload {
  questionId: string;
  examId: string;
  topic: string;
  snapshot: NhanTriExamQuestion;
}

export interface ClassHeatmapCell {
  topic: string;
  totalAttempts: number;
  wrongCount: number;
  errorRate: number;
  weakStudentNames: string[];
  weakStudentIds: string[];
  sampleAttemptId?: string;
}

export interface ClassTopicHeatmapSummary {
  totalAttempts: number;
  topics: ClassHeatmapCell[];
  weakStudentGroups: Array<{ topic: string; errorRate: number; students: string[]; sampleAttemptId?: string }>;
}

export interface HeatmapAttemptInput {
  id?: string;
  studentId?: string;
  student_id?: string;
  studentName?: string;
  student_name?: string;
  weakTopics?: NhanTriWeakTopic[];
  weak_topics_json?: string;
  autoScore?: number;
  auto_score?: number;
}

export const SRS_INTERVAL_DAYS: Record<number, number> = { 1: 1, 2: 3, 3: 7, 4: 14 };

export function addDaysIso(baseIso: string, days: number): string {
  const baseMs = Date.parse(baseIso);
  return new Date((Number.isNaN(baseMs) ? Date.now() : baseMs) + days * 86_400_000).toISOString();
}

export function computeNextSrsState(
  current: Pick<SrsMistakeRecord, 'box_level' | 'wrong_count' | 'correct_streak'> | null,
  isCorrect: boolean,
  nowIso = new Date().toISOString(),
): SrsNextState {
  if (!isCorrect) {
    return {
      box_level: 1,
      wrong_count: (current?.wrong_count ?? 0) + 1,
      correct_streak: 0,
      mastered: 0,
      next_review_at: addDaysIso(nowIso, 1),
    };
  }
  const nextStreak = (current?.correct_streak ?? 0) + 1;
  const nextBox = Math.min(4, Math.max(1, (current?.box_level ?? 1) + 1));
  const mastered = nextStreak >= 3 ? 1 : 0;
  const intervalDays = mastered ? 30 : (SRS_INTERVAL_DAYS[nextBox] ?? 14);
  return {
    box_level: nextBox,
    wrong_count: current?.wrong_count ?? 1,
    correct_streak: nextStreak,
    mastered,
    next_review_at: addDaysIso(nowIso, intervalDays),
  };
}

export function stripSrsSnapshotForStudent(snapshot: NhanTriExamQuestion): NhanTriExamQuestion {
  return {
    ...snapshot,
    correctAnswer: undefined,
    explanation: undefined,
    options: Array.isArray(snapshot.options) ? snapshot.options.map((o) => ({ key: o.key, text: o.text })) : [],
  };
}

function normalizeToken(val: unknown): string {
  return String(val ?? '').trim().replace(/,/g, '.').replace(/\s+/g, '').toUpperCase();
}

export function gradeSrsReviewAnswer(
  snapshot: NhanTriExamQuestion,
  rawAnswer: unknown,
): { isCorrect: boolean; correctAnswer: string; explanation: string } {
  const qType = String(snapshot.type || 'mcq').toLowerCase();
  const explanation = String(snapshot.explanation || '');

  if (qType === 'true_false' || qType === 'tf') {
    const subAnswers = (rawAnswer && typeof rawAnswer === 'object' ? rawAnswer : {}) as Record<string, unknown>;
    const options = Array.isArray(snapshot.options) ? snapshot.options : [];
    let matched = 0;
    options.forEach((opt, idx) => {
      const expectedBool = opt.isCorrect ? 'T' : 'F';
      const norm = String(subAnswers[opt.key] ?? subAnswers[String(idx)] ?? subAnswers[opt.key.toLowerCase()] ?? '')
        .trim()
        .toUpperCase();
      const givenBool =
        norm === 'TRUE' || norm === 'T' || norm === 'Đ' || norm === 'D' || norm === '1'
          ? 'T'
          : norm === 'FALSE' || norm === 'F' || norm === 'S' || norm === '0'
            ? 'F'
            : '';
      if (givenBool && givenBool === expectedBool) matched += 1;
    });
    return {
      isCorrect: matched === Math.max(1, options.length),
      correctAnswer: options.map((o) => `${o.key}:${o.isCorrect ? 'Đ' : 'S'}`).join(' '),
      explanation,
    };
  }

  if (qType === 'short_answer' || qType === 'numeric') {
    const expected = normalizeToken(snapshot.correctAnswer || '');
    const given = normalizeToken(rawAnswer);
    const numericMatch =
      expected !== '' && given !== '' && !Number.isNaN(Number(expected)) && !Number.isNaN(Number(given)) && Math.abs(Number(expected) - Number(given)) <= 0.001;
    return {
      isCorrect: Boolean(expected && given && (expected === given || numericMatch)),
      correctAnswer: String(snapshot.correctAnswer || ''),
      explanation,
    };
  }

  const expected = normalizeToken(snapshot.correctAnswer || snapshot.options?.find((o) => o.isCorrect)?.key || '');
  const given = normalizeToken(rawAnswer);
  return {
    isCorrect: Boolean(expected && given && expected === given),
    correctAnswer: expected || String(snapshot.correctAnswer || ''),
    explanation,
  };
}

export function extractWrongQuestionsFromGrading(
  exam: NhanTriCuratedExam,
  breakdown: NhanTriGradeBreakdownItem[],
): SrsMistakeQuestionPayload[] {
  const questionMap = new Map<string, { q: NhanTriExamQuestion; fallbackTopic: string }>();
  const register = (list: NhanTriExamQuestion[], fallbackTopic: string) => {
    for (const q of list) if (q?.id) questionMap.set(q.id, { q, fallbackTopic });
  };
  register(exam.sections.part1_mcq, 'Phần I: Trắc nghiệm');
  register(exam.sections.part2_true_false, 'Phần II: Đúng / Sai');
  register(exam.sections.part3_short_answer, 'Phần III: Trả lời ngắn');
  register(exam.sections.other, 'Tổng hợp');

  const out: SrsMistakeQuestionPayload[] = [];
  const seen = new Set<string>();
  for (const item of breakdown) {
    if (item.isCorrect || seen.has(item.questionId)) continue;
    const found = questionMap.get(item.questionId);
    if (!found) continue;
    seen.add(item.questionId);
    const topic = String(found.q.topic || found.q.chapter || found.fallbackTopic || 'Tổng hợp').trim().slice(0, 120) || 'Tổng hợp';
    out.push({ questionId: found.q.id, examId: exam.id, topic, snapshot: found.q });
  }
  return out;
}

export function buildClassTopicHeatmap(attempts: HeatmapAttemptInput[]): ClassTopicHeatmapSummary {
  const totalAttempts = attempts.length;
  const map = new Map<
    string,
    { affectedAttempts: number; wrongCount: number; students: Set<string>; studentIds: Set<string>; sampleAttemptId?: string; lowestScore: number }
  >();

  for (const att of attempts) {
    let weakList: NhanTriWeakTopic[] = [];
    if (Array.isArray(att.weakTopics)) weakList = att.weakTopics;
    else if (typeof att.weak_topics_json === 'string' && att.weak_topics_json.trim()) {
      try {
        const parsed = JSON.parse(att.weak_topics_json);
        if (Array.isArray(parsed)) weakList = parsed as NhanTriWeakTopic[];
      } catch {
        weakList = [];
      }
    }
    const name = String(att.studentName || att.student_name || 'Học sinh').trim() || 'Học sinh';
    const sid = String(att.studentId || att.student_id || '').trim();
    const score = Number(att.autoScore ?? att.auto_score ?? 10);

    for (const wt of weakList) {
      const topic = String(wt?.topic || '').trim();
      if (!topic) continue;
      const entry = map.get(topic) || {
        affectedAttempts: 0,
        wrongCount: 0,
        students: new Set<string>(),
        studentIds: new Set<string>(),
        sampleAttemptId: undefined,
        lowestScore: Number.POSITIVE_INFINITY,
      };
      entry.affectedAttempts += 1;
      entry.wrongCount += Math.max(1, Number(wt?.wrongCount || 1));
      entry.students.add(name);
      if (sid) entry.studentIds.add(sid);
      if (att.id && score < entry.lowestScore) {
        entry.lowestScore = score;
        entry.sampleAttemptId = att.id;
      }
      map.set(topic, entry);
    }
  }

  const topics: ClassHeatmapCell[] = Array.from(map.entries())
    .map(([topic, d]) => ({
      topic,
      totalAttempts,
      wrongCount: d.wrongCount,
      errorRate: totalAttempts > 0 ? Math.min(100, Math.round((d.affectedAttempts / totalAttempts) * 100)) : 0,
      weakStudentNames: Array.from(d.students),
      weakStudentIds: Array.from(d.studentIds),
      sampleAttemptId: d.sampleAttemptId,
    }))
    .sort((a, b) => b.errorRate - a.errorRate || b.wrongCount - a.wrongCount || a.topic.localeCompare(b.topic, 'vi'));

  const weakStudentGroups = topics
    .filter((t) => t.weakStudentNames.length > 0)
    .slice(0, 6)
    .map((t) => ({ topic: t.topic, errorRate: t.errorRate, students: t.weakStudentNames, sampleAttemptId: t.sampleAttemptId }));

  return { totalAttempts, topics, weakStudentGroups };
}
