import type express from 'express';
import type { AuthUser } from '../src/types.ts';
import {
  buildPublicMiniExamPayload,
  buildRemedialExamFromAttempt,
  buildStudentRemedialSuggestions,
  checkPublicMiniExamAnswers,
} from '../worker/lib/nhantriAdaptiveExamCore.ts';
import {
  NHANTRI_EXAM_CURATOR_ROLES,
  sanitizeText,
  type NhanTriCuratedExam,
  type NhanTriExamAttemptRecord,
} from '../worker/lib/nhantriExamCore.ts';
import { sanitizePositiveInt } from '../worker/lib/nhantriExamOperationsCore.ts';

export interface LocalAdaptiveExamsStore {
  exams: NhanTriCuratedExam[];
  attempts: NhanTriExamAttemptRecord[];
}

export function registerNhanTriAdaptiveExamExpressRoutes(params: {
  app: express.Express;
  readStore: () => LocalAdaptiveExamsStore;
  writeStore: (store: LocalAdaptiveExamsStore) => void;
  resolveUser: (req: express.Request) => AuthUser | null;
}) {
  const { app, readStore, writeStore, resolveUser } = params;

  // 1. POST /api/nhantri/exams/generate-remedial
  app.post('/api/nhantri/exams/generate-remedial', (req, res) => {
    const user = resolveUser(req);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const attemptId = sanitizeText(body.attempt_id ?? body.attemptId, 100);
    const bodyStudentId = sanitizeText(body.student_id ?? body.studentId, 80);
    const targetCount = sanitizePositiveInt(body.target_count ?? body.targetCount, 10, 3, 20);
    if (!attemptId) {
      res.status(400).json({ error: 'Thiếu mã bài nộp (attempt_id) để tạo đề ôn bù lỗ hổng.' });
      return;
    }

    const store = readStore();
    const attempt = store.attempts.find((a) => a.id === attemptId);
    if (!attempt) {
      res.status(404).json({ error: 'Không tìm thấy bài nộp tương ứng.' });
      return;
    }

    const isStaff = Boolean(user && NHANTRI_EXAM_CURATOR_ROLES.includes(user.role));
    const callerStudentId = user?.linkedStudentId || user?.id || bodyStudentId;
    if (!isStaff) {
      if (attempt.mode !== 'practice') {
        res.status(403).json({ error: 'Chỉ giáo viên mới được sinh đề bù trực tiếp từ bài Kiểm thử.' });
        return;
      }
      if (attempt.studentId && callerStudentId && attempt.studentId !== callerStudentId) {
        res.status(403).json({ error: 'Không có quyền truy cập bài nộp của học sinh khác.' });
        return;
      }
    }

    const sourceExam = store.exams.find((e) => e.id === attempt.examId);
    if (!sourceExam) {
      res.status(404).json({ error: 'Không tìm thấy đề gốc của bài nộp này.' });
      return;
    }

    const candidateExams = store.exams.filter(
      (e) => e.subject.toLowerCase() === sourceExam.subject.toLowerCase() && e.sourceSystem !== 'nhantri_adaptive',
    );
    const built = buildRemedialExamFromAttempt({
      attempt,
      sourceExam,
      candidateExams,
      targetCount,
    });
    if (built.exam.totalQuestions === 0) {
      res.status(400).json({
        error: 'Kho đề hiện chưa có đủ câu hỏi cùng chuyên đề khác với các câu đã sai để ghép đề bù.',
      });
      return;
    }

    store.exams.unshift(built.exam);
    writeStore(store);

    res.json({
      ok: true,
      exam_id: built.exam.id,
      title: built.exam.customTitle || built.exam.title,
      weak_topics: built.weakTopics,
      total_questions: built.exam.totalQuestions,
      duration_minutes: built.exam.durationMinutes,
      exam: built.exam,
    });
  });

  // 2. GET /api/nhantri/student/remedial-suggestions?student_id=...
  app.get('/api/nhantri/student/remedial-suggestions', (req, res) => {
    const user = resolveUser(req);
    const isStaff = Boolean(user && NHANTRI_EXAM_CURATOR_ROLES.includes(user.role));
    const requestedId = sanitizeText(req.query.student_id, 80);
    const studentId = isStaff
      ? requestedId || user?.linkedStudentId || user?.id || ''
      : user?.linkedStudentId || user?.id || requestedId;

    if (!studentId) {
      res.json({
        ok: true,
        studentId: '',
        totalAttemptsAnalyzed: 0,
        latestAttemptId: '',
        latestExamId: '',
        weakTopics: [],
      });
      return;
    }

    const store = readStore();
    const attempts = store.attempts.filter((a) => a.studentId === studentId);
    const payload = buildStudentRemedialSuggestions(studentId, attempts);
    res.json({ ok: true, ...payload });
  });

  // 3. Public SEO Mini-Exam: GET /api/nhantri/public/mini-exam/:examId?limit=5
  app.get('/api/nhantri/public/mini-exam/:examId', (req, res) => {
    const examId = String(req.params.examId || '');
    const limit = sanitizePositiveInt(req.query.limit, 5, 1, 10);
    const store = readStore();
    const exam = store.exams.find(
      (e) => e.id === examId && e.visibility === 'published' && e.usageMode === 'practice',
    );
    if (!exam) {
      res.status(404).json({ error: 'Không tìm thấy bài chẩn đoán nhanh công khai phù hợp.' });
      return;
    }
    const payload = buildPublicMiniExamPayload(exam, limit);
    res.json({ ok: true, ...payload });
  });

  // 4. Public SEO Mini-Exam Check: POST /api/nhantri/public/mini-exam/:examId/check
  app.post('/api/nhantri/public/mini-exam/:examId/check', (req, res) => {
    const examId = String(req.params.examId || '');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const limit = sanitizePositiveInt(body.limit ?? req.query.limit, 5, 1, 10);
    const rawAnswers = body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};
    const answers: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawAnswers).slice(0, 20)) {
      answers[sanitizeText(k, 80)] = sanitizeText(v, 40);
    }

    const store = readStore();
    const exam = store.exams.find(
      (e) => e.id === examId && e.visibility === 'published' && e.usageMode === 'practice',
    );
    if (!exam) {
      res.status(404).json({ error: 'Không tìm thấy bài chẩn đoán nhanh để chấm điểm.' });
      return;
    }
    const checked = checkPublicMiniExamAnswers(exam, answers, limit);
    res.json({ ok: true, ...checked });
  });
}
