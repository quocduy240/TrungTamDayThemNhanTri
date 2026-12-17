import type {
  NhanTriCuratedExam,
  NhanTriExamAttemptRecord,
  NhanTriExamQuestion,
  NhanTriExamSections,
  NhanTriWeakTopic,
} from './nhantriExamCore.ts';
import { gradeNhanTriExamAttempt } from './nhantriExamGrader.ts';
import { sanitizePositiveInt, sanitizeWeakTopics } from './nhantriExamOperationsCore.ts';

export interface RemedialExamBuildResult {
  exam: NhanTriCuratedExam;
  weakTopics: NhanTriWeakTopic[];
  excludedWrongCount: number;
}

export interface StudentRemedialSuggestionItem {
  topic: string;
  wrongCount: number;
  latestAttemptId: string;
  latestExamId: string;
}

export interface StudentRemedialSuggestionsPayload {
  studentId: string;
  totalAttemptsAnalyzed: number;
  latestAttemptId: string;
  latestExamId: string;
  weakTopics: StudentRemedialSuggestionItem[];
}

export interface PublicMiniExamQuestion {
  id: string;
  index: number;
  stem: string;
  topic?: string;
  options: Array<{ key: string; text: string }>;
  mediaUrls: string[];
}

export interface PublicMiniExamPayload {
  examId: string;
  title: string;
  subject: string;
  grade: number;
  total: number;
  questions: PublicMiniExamQuestion[];
}

export interface PublicMiniExamCheckResult {
  examId: string;
  title: string;
  subject: string;
  grade: number;
  score: number;
  total: number;
  scoreScale10: number;
  levelLabel: string;
  weakTopics: string[];
  recommendedAction: string;
}

type RemedialPart = 'part1_mcq' | 'part2_true_false' | 'part3_short_answer';

function normalizeTopicKey(raw: string): string {
  return String(raw || '')
    .trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
}

function questionTopicText(q: NhanTriExamQuestion): string {
  return String(q.topic || q.chapter || '').trim();
}

function questionDifficultyRank(q: NhanTriExamQuestion): number {
  const raw = String((q as unknown as Record<string, unknown>).difficulty || '').toLowerCase();
  if (raw === 'easy' || raw === 'nhan_biet' || raw === 'co_ban') return 0;
  if (raw === 'medium' || raw === 'thong_hieu' || raw === 'trung_binh' || !raw) return 1;
  return 2;
}

function dedupeKeyForQuestion(q: NhanTriExamQuestion): string {
  return `${q.id}::${q.stem.trim().slice(0, 80).toLowerCase()}`;
}

export function buildRemedialExamFromAttempt(params: {
  attempt: NhanTriExamAttemptRecord;
  sourceExam: NhanTriCuratedExam;
  candidateExams: NhanTriCuratedExam[];
  targetCount?: number;
  nowIso?: string;
}): RemedialExamBuildResult {
  const { attempt, sourceExam, candidateExams } = params;
  const targetCount = sanitizePositiveInt(params.targetCount, 10, 3, 20);
  const nowIso = params.nowIso || new Date().toISOString();

  const graded = gradeNhanTriExamAttempt(sourceExam, attempt.answers || {}, true);
  const wrongIds = new Set<string>(graded.breakdown.filter((b) => !b.isCorrect).map((b) => b.questionId));
  const weakTopics = graded.weakTopics.length > 0 ? graded.weakTopics : sanitizeWeakTopics(attempt.weakTopics);
  const weakKeys = Array.from(new Set(weakTopics.map((w) => normalizeTopicKey(w.topic)).filter(Boolean)));

  type PoolItem = { part: RemedialPart; question: NhanTriExamQuestion; topicHit: number; subjRank: number; diff: number; sameExam: number };
  const seen = new Set<string>();
  const pool: PoolItem[] = [];
  const allExams = [...candidateExams.filter((e) => e.id !== sourceExam.id), sourceExam];

  for (const ex of allExams) {
    if (ex.sourceSystem === 'nhantri_adaptive') continue;
    const subjRank =
      ex.subject.toLowerCase() === sourceExam.subject.toLowerCase() && ex.grade === sourceExam.grade ? 0
      : ex.subject.toLowerCase() === sourceExam.subject.toLowerCase() ? 1 : 2;
    const buckets: Array<[RemedialPart, NhanTriExamQuestion[]]> = [
      ['part1_mcq', ex.sections.part1_mcq || []],
      ['part2_true_false', ex.sections.part2_true_false || []],
      ['part3_short_answer', ex.sections.part3_short_answer || []],
    ];
    for (const [part, list] of buckets) {
      for (const q of list) {
        if (wrongIds.has(q.id)) continue;
        const dk = dedupeKeyForQuestion(q);
        if (seen.has(dk)) continue;
        seen.add(dk);
        const qNorm = normalizeTopicKey(questionTopicText(q));
        const hit = qNorm.length > 0 && weakKeys.some((wk) => qNorm.includes(wk) || wk.includes(qNorm));
        pool.push({ part, question: q, topicHit: hit ? 0 : 1, subjRank, diff: questionDifficultyRank(q), sameExam: ex.id === sourceExam.id ? 1 : 0 });
      }
    }
  }

  pool.sort((a, b) => a.topicHit - b.topicHit || a.subjRank - b.subjRank || a.diff - b.diff || a.sameExam - b.sameExam);

  const mcqQuota = Math.max(1, Math.round(targetCount * 0.6));
  const tfQuota = Math.max(0, Math.round(targetCount * 0.2));
  const shortQuota = Math.max(0, targetCount - mcqQuota - tfQuota);
  const chosen: PoolItem[] = [];
  const chosenKeys = new Set<string>();

  const takeForPart = (part: RemedialPart, limit: number) => {
    let taken = 0;
    for (const item of pool) {
      if (taken >= limit || chosen.length >= targetCount) break;
      if (item.part !== part) continue;
      const k = dedupeKeyForQuestion(item.question);
      if (chosenKeys.has(k)) continue;
      chosenKeys.add(k);
      chosen.push(item);
      taken += 1;
    }
  };
  takeForPart('part1_mcq', mcqQuota);
  takeForPart('part2_true_false', tfQuota);
  takeForPart('part3_short_answer', shortQuota);
  for (const item of pool) {
    if (chosen.length >= targetCount) break;
    const k = dedupeKeyForQuestion(item.question);
    if (chosenKeys.has(k)) continue;
    chosenKeys.add(k);
    chosen.push(item);
  }

  const sections: NhanTriExamSections = { part1_mcq: [], part2_true_false: [], part3_short_answer: [], other: [] };
  chosen.forEach((item, idx) => sections[item.part].push({ ...item.question, index: idx + 1 }));

  const topTopic = weakTopics[0]?.topic || `Ôn tập ${sourceExam.subject.toUpperCase()} khối ${sourceExam.grade}`;
  const customTitle = `Đề ôn bù lỗ hổng 15 phút — ${topTopic}`.slice(0, 180);
  const stamp = nowIso.replace(/[^0-9]/g, '').slice(0, 14);
  const safeAttSuffix = attempt.id.replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'att';
  const topicNote = weakTopics.length > 0
    ? `Tự động ghép bù ${weakTopics.map((w) => `${w.topic} (${w.wrongCount} lỗi)`).join(', ')} (loại trừ câu đã làm sai).`
    : 'Đề luyện củng cố nền tảng 15 phút tự động ghép từ kho Nhân Trí.';

  const exam: NhanTriCuratedExam = {
    id: `nt_adp_${safeAttSuffix}_${stamp}`,
    sourceSystem: 'nhantri_adaptive',
    sourceExamId: sourceExam.id,
    contentHash: `adaptive_${attempt.id}_${stamp}`,
    accessCode: `ADP${stamp.slice(-6)}`,
    title: customTitle, customTitle,
    subject: sourceExam.subject, grade: sourceExam.grade,
    durationMinutes: 15, totalQuestions: chosen.length,
    usageMode: 'practice', visibility: 'published',
    assignedClasses: attempt.className ? [attempt.className] : [],
    teacherNote: topicNote, showAiSolution: true,
    openAt: '', closeAt: '', maxAttempts: 5, tabSwitchLimit: 0, syncedToGradebookAt: '',
    sections, embedRoomUrl: '', syncedAt: nowIso, updatedAt: nowIso,
  };
  return { exam, weakTopics, excludedWrongCount: wrongIds.size };
}

export function buildStudentRemedialSuggestions(
  studentId: string,
  attempts: NhanTriExamAttemptRecord[],
): StudentRemedialSuggestionsPayload {
  const sorted = [...attempts].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  const agg = new Map<string, StudentRemedialSuggestionItem>();
  for (const att of sorted.slice(0, 15)) {
    for (const wt of sanitizeWeakTopics(att.weakTopics)) {
      const key = normalizeTopicKey(wt.topic);
      if (!key) continue;
      const existing = agg.get(key);
      if (!existing) agg.set(key, { topic: wt.topic, wrongCount: wt.wrongCount, latestAttemptId: att.id, latestExamId: att.examId });
      else existing.wrongCount += wt.wrongCount;
    }
  }
  const weakTopics = Array.from(agg.values())
    .sort((a, b) => b.wrongCount - a.wrongCount || a.topic.localeCompare(b.topic, 'vi'))
    .slice(0, 3);
  return {
    studentId,
    totalAttemptsAnalyzed: Math.min(sorted.length, 15),
    latestAttemptId: sorted[0]?.id || '',
    latestExamId: sorted[0]?.examId || '',
    weakTopics,
  };
}

export function buildPublicMiniExamPayload(exam: NhanTriCuratedExam, limitRaw?: number): PublicMiniExamPayload {
  const limit = sanitizePositiveInt(limitRaw, 5, 1, 10);
  const mcqs = (exam.sections.part1_mcq || []).slice(0, limit);
  return {
    examId: exam.id,
    title: exam.customTitle || exam.title,
    subject: exam.subject,
    grade: exam.grade,
    total: mcqs.length,
    questions: mcqs.map((q, idx) => ({
      id: q.id,
      index: idx + 1,
      stem: q.stem,
      topic: questionTopicText(q) || undefined,
      options: (q.options || []).map((o) => ({ key: o.key, text: o.text })),
      mediaUrls: Array.isArray(q.mediaUrls) ? q.mediaUrls.slice(0, 2) : [],
    })),
  };
}

export function checkPublicMiniExamAnswers(
  exam: NhanTriCuratedExam,
  answers: Record<string, string>,
  limitRaw?: number,
): PublicMiniExamCheckResult {
  const limit = sanitizePositiveInt(limitRaw, 5, 1, 10);
  const mcqs = (exam.sections.part1_mcq || []).slice(0, limit);
  const miniExam: NhanTriCuratedExam = {
    ...exam,
    sections: { part1_mcq: mcqs, part2_true_false: [], part3_short_answer: [], other: [] },
  };
  const graded = gradeNhanTriExamAttempt(miniExam, answers || {}, false);
  const score = graded.correctCount;
  const total = mcqs.length;
  const ratio = total > 0 ? score / total : 0;
  const weakTopics = graded.weakTopics.map((w) => w.topic);

  let levelLabel = 'Cần bù nền gấp';
  let recommendedAction = weakTopics.length > 0
    ? `Nên ôn bù ngay các chuyên đề: ${weakTopics.join(', ')} cùng nhóm nhỏ 6–7 em tại Nhân Trí.`
    : 'Nên làm bài kiểm tra đầu vào tại Nhân Trí để giáo viên thiết kế lộ trình củng cố nền tảng.';

  if (ratio >= 0.85) {
    levelLabel = 'Vững kiến thức · Sẵn sàng nâng cao';
    recommendedAction = 'Nền tảng rất tốt! Có thể chuyển sang nhóm luyện đề vận dụng cao & bứt phá điểm 9+.';
  } else if (ratio >= 0.6) {
    levelLabel = 'Khá vững · Cần khóa lỗ hổng nhỏ';
    recommendedAction = weakTopics.length > 0
      ? `Cần luyện thêm 15 phút/ngày ở phần: ${weakTopics.join(', ')} để chắc điểm 8–9.`
      : 'Đang ở mức khá, cần rèn kỹ tốc độ xử lý câu trắc nghiệm và tránh lỗi sai đáng tiếc.';
  } else if (ratio >= 0.4) {
    levelLabel = 'Trung bình · Cần củng cố chuyên đề';
  }

  return {
    examId: exam.id,
    title: exam.customTitle || exam.title,
    subject: exam.subject,
    grade: exam.grade,
    score,
    total,
    scoreScale10: graded.autoScore,
    levelLabel,
    weakTopics,
    recommendedAction,
  };
}
