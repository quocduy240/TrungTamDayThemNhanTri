import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import type { AuthUser, UserRole } from '../src/types.ts';
import {
  NHANTRI_EXAM_CURATOR_ROLES,
  sanitizeText,
  type NhanTriCuratedExam,
  type NhanTriExamAttemptRecord,
  type NhanTriExamQuestion,
  type NhanTriGradeBreakdownItem,
} from '../worker/lib/nhantriExamCore.ts';
import {
  buildClassTopicHeatmap,
  computeNextSrsState,
  extractWrongQuestionsFromGrading,
  gradeSrsReviewAnswer,
  stripSrsSnapshotForStudent,
  type SrsMistakeRecord,
} from '../worker/lib/nhantriSrsCore.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SRS_STORE_PATH = path.join(DATA_DIR, 'nhantri-srs-mistakes.json');

function readSrsList(): SrsMistakeRecord[] {
  try {
    if (!fs.existsSync(SRS_STORE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(SRS_STORE_PATH, 'utf8'));
    return Array.isArray(parsed) ? (parsed as SrsMistakeRecord[]) : [];
  } catch {
    return [];
  }
}

function writeSrsListAtomic(list: SrsMistakeRecord[]): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${SRS_STORE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8');
  fs.renameSync(tmp, SRS_STORE_PATH);
}

function parseSnapshotSafe(raw: string): NhanTriExamQuestion | null {
  try {
    const parsed = JSON.parse(raw) as NhanTriExamQuestion;
    return parsed && typeof parsed === 'object' && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

export function recordWrongQuestionsToLocalSrs(params: {
  studentId: string;
  exam: NhanTriCuratedExam;
  breakdown: NhanTriGradeBreakdownItem[];
  nowIso?: string;
}): number {
  const studentId = sanitizeText(params.studentId, 80);
  if (!studentId || studentId === 'guest') return 0;
  const wrongItems = extractWrongQuestionsFromGrading(params.exam, params.breakdown);
  if (wrongItems.length === 0) return 0;
  const nowIso = params.nowIso || new Date().toISOString();
  const list = readSrsList();

  for (const item of wrongItems) {
    const idx = list.findIndex((r) => r.student_id === studentId && r.question_id === item.questionId);
    const current = idx >= 0 ? list[idx] : null;
    const nextState = computeNextSrsState(current, false, nowIso);
    const nextRecord: SrsMistakeRecord = {
      id: current?.id || `srs_${crypto.randomBytes(6).toString('hex')}`,
      student_id: studentId,
      question_id: item.questionId,
      exam_id: item.examId,
      topic: item.topic,
      question_snapshot_json: JSON.stringify(item.snapshot),
      box_level: nextState.box_level,
      wrong_count: nextState.wrong_count,
      correct_streak: nextState.correct_streak,
      next_review_at: nextState.next_review_at,
      mastered: nextState.mastered,
      last_reviewed_at: nowIso,
      created_at: current?.created_at || nowIso,
      updated_at: nowIso,
    };
    if (idx >= 0) list[idx] = nextRecord;
    else list.unshift(nextRecord);
  }
  writeSrsListAtomic(list);
  return wrongItems.length;
}

function resolveStudentScope(
  user: AuthUser | null,
  requestedRaw: unknown,
): { studentId: string; denied: boolean } {
  const requested = sanitizeText(requestedRaw, 80);
  const isStaff = Boolean(user && NHANTRI_EXAM_CURATOR_ROLES.includes(user.role));
  if (isStaff) {
    return { studentId: requested || sanitizeText(user?.linkedStudentId || '', 80), denied: false };
  }
  const linked = sanitizeText(user?.linkedStudentId || '', 80);
  if (linked && requested && requested !== linked) return { studentId: '', denied: true };
  return { studentId: requested || linked, denied: false };
}

export function registerNhanTriSrsExpressRoutes(deps: {
  app: express.Express;
  requireAuth: (roles?: UserRole[]) => express.RequestHandler;
  readStore: () => { exams: NhanTriCuratedExam[]; attempts: NhanTriExamAttemptRecord[] };
  resolveUser: (req: express.Request) => AuthUser | null;
}): void {
  const { app, requireAuth, readStore, resolveUser } = deps;

  app.get('/api/nhantri/student/srs-due', (req, res) => {
    const scope = resolveStudentScope(resolveUser(req), req.query.student_id || req.query.studentId);
    if (scope.denied) {
      res.status(403).json({ error: 'Không có quyền xem sổ câu sai của học sinh khác.' });
      return;
    }
    const studentId = scope.studentId;
    if (!studentId || studentId === 'guest') {
      res.json({ ok: true, studentId: '', items: [], dueToday: 0, upcomingCount: 0, totalActive: 0, masteredCount: 0, nextReviewAt: '' });
      return;
    }

    const rawLimit = Number(req.query.limit || 5);
    const limit = Math.max(1, Math.min(10, Number.isFinite(rawLimit) ? Math.round(rawLimit) : 5));
    const includeUpcoming = String(req.query.include_upcoming || '') === '1';
    const nowIso = new Date().toISOString();
    const mine = readSrsList().filter((r) => r.student_id === studentId);
    const active = mine.filter((r) => !r.mastered);
    const due = active.filter((r) => r.next_review_at <= nowIso);
    const masteredCount = mine.filter((r) => Boolean(r.mastered)).length;
    const sorted = (includeUpcoming ? active : due)
      .slice()
      .sort((a, b) => a.next_review_at.localeCompare(b.next_review_at) || b.wrong_count - a.wrong_count)
      .slice(0, limit);

    const items = sorted
      .map((rec) => {
        const snapshot = parseSnapshotSafe(rec.question_snapshot_json);
        if (!snapshot) return null;
        return {
          id: rec.id,
          questionId: rec.question_id,
          examId: rec.exam_id,
          topic: rec.topic,
          boxLevel: rec.box_level,
          wrongCount: rec.wrong_count,
          correctStreak: rec.correct_streak,
          nextReviewAt: rec.next_review_at,
          isDue: rec.next_review_at <= nowIso,
          question: stripSrsSnapshotForStudent(snapshot),
        };
      })
      .filter(Boolean);

    const earliest = active.slice().sort((a, b) => a.next_review_at.localeCompare(b.next_review_at))[0]?.next_review_at || '';
    res.json({
      ok: true,
      studentId,
      items,
      dueToday: due.length,
      upcomingCount: Math.max(0, active.length - due.length),
      totalActive: active.length,
      masteredCount,
      nextReviewAt: earliest,
    });
  });

  app.post('/api/nhantri/student/srs-review', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const scope = resolveStudentScope(resolveUser(req), body.student_id || body.studentId);
    if (scope.denied) {
      res.status(403).json({ error: 'Không có quyền cập nhật sổ câu sai của học sinh khác.' });
      return;
    }
    const studentId = scope.studentId;
    const questionId = sanitizeText(body.question_id || body.questionId, 80);
    if (!studentId || !questionId) {
      res.status(400).json({ error: 'Thiếu mã học sinh hoặc mã câu hỏi cần ôn tập.' });
      return;
    }

    const list = readSrsList();
    const idx = list.findIndex((r) => r.student_id === studentId && r.question_id === questionId);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy câu hỏi trong sổ câu sai của học sinh.' });
      return;
    }
    const rec = list[idx];
    const snapshot = parseSnapshotSafe(rec.question_snapshot_json);
    if (!snapshot) {
      res.status(500).json({ error: 'Dữ liệu câu hỏi ôn tập bị hỏng.' });
      return;
    }

    const graded = gradeSrsReviewAnswer(snapshot, body.answer);
    const nowIso = new Date().toISOString();
    const nextState = computeNextSrsState(rec, graded.isCorrect, nowIso);
    list[idx] = {
      ...rec,
      box_level: nextState.box_level,
      wrong_count: nextState.wrong_count,
      correct_streak: nextState.correct_streak,
      next_review_at: nextState.next_review_at,
      mastered: nextState.mastered,
      last_reviewed_at: nowIso,
      updated_at: nowIso,
    };
    writeSrsListAtomic(list);

    res.json({
      ok: true,
      questionId: rec.question_id,
      topic: rec.topic,
      isCorrect: graded.isCorrect,
      boxLevel: nextState.box_level,
      wrongCount: nextState.wrong_count,
      correctStreak: nextState.correct_streak,
      mastered: Boolean(nextState.mastered),
      nextReviewAt: nextState.next_review_at,
      correctAnswer: graded.correctAnswer,
      explanation: graded.explanation,
    });
  });

  app.get('/api/nhantri/student/srs-summary', (req, res) => {
    const scope = resolveStudentScope(resolveUser(req), req.query.student_id || req.query.studentId);
    if (scope.denied) {
      res.status(403).json({ error: 'Không có quyền xem tóm tắt câu sai của học sinh khác.' });
      return;
    }
    const studentId = scope.studentId;
    if (!studentId || studentId === 'guest') {
      res.json({ ok: true, studentId: '', dueToday: 0, totalActive: 0, masteredCount: 0, nextReviewAt: '' });
      return;
    }
    const nowIso = new Date().toISOString();
    const mine = readSrsList().filter((r) => r.student_id === studentId);
    const active = mine.filter((r) => !r.mastered);
    const dueToday = active.filter((r) => r.next_review_at <= nowIso).length;
    const masteredCount = mine.filter((r) => Boolean(r.mastered)).length;
    const nextReviewAt = active.slice().sort((a, b) => a.next_review_at.localeCompare(b.next_review_at))[0]?.next_review_at || '';
    res.json({ ok: true, studentId, dueToday, totalActive: active.length, masteredCount, nextReviewAt });
  });

  app.get('/api/nhantri/exams/:id/heatmap', requireAuth(NHANTRI_EXAM_CURATOR_ROLES), (req, res) => {
    const store = readStore();
    const exam = store.exams.find((e) => e.id === req.params.id);
    if (!exam) {
      res.status(404).json({ error: 'Không tìm thấy đề thi để phân tích bản đồ nhiệt.' });
      return;
    }
    const attempts = store.attempts.filter((a) => a.examId === exam.id).slice(0, 300);
    const summary = buildClassTopicHeatmap(attempts);
    res.json({
      ok: true,
      examId: exam.id,
      examTitle: exam.customTitle || exam.title,
      subject: exam.subject,
      grade: exam.grade,
      totalAttempts: summary.totalAttempts,
      topics: summary.topics,
      topicStats: summary.topics,
      weakStudentGroups: summary.weakStudentGroups,
    });
  });
}
