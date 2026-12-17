import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import type { AuthUser, UserRole } from '../src/types.ts';
import {
  buildStarterCuratedExams,
  gradeNhanTriExamAttempt,
  NHANTRI_EXAM_CURATOR_ROLES,
  normalizeImportedTksExam,
  sanitizeAssignedClasses,
  sanitizeText,
  sanitizeUsageMode,
  sanitizeVisibility,
  stripSolutionsForStudent,
  TKS_DEFAULT_BASE_URL,
  type NhanTriCuratedExam,
  type NhanTriExamAttemptRecord,
} from '../worker/lib/nhantriExamCore.ts';

interface LocalNhanTriExamsStore {
  exams: NhanTriCuratedExam[];
  attempts: NhanTriExamAttemptRecord[];
}

const STORE_PATH = path.resolve(process.cwd(), 'data', 'nhantri-exams-store.json');
const READY_IMPORT_PATH = path.resolve(process.cwd(), 'data', 'nhantri-import', 'nhantri_exams_ready.json');

function readStore(): LocalNhanTriExamsStore {
  let store: LocalNhanTriExamsStore = { exams: [], attempts: [] };
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<LocalNhanTriExamsStore>;
      store = {
        exams: Array.isArray(parsed.exams) ? parsed.exams : [],
        attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      };
    }
  } catch {
    store = { exams: [], attempts: [] };
  }

  if (store.exams.length === 0) {
    store.exams = buildStarterCuratedExams();
    if (fs.existsSync(READY_IMPORT_PATH)) {
      try {
        const ready = JSON.parse(fs.readFileSync(READY_IMPORT_PATH, 'utf8')) as { exams?: Record<string, unknown>[] };
        const hashes = new Set(store.exams.map((e) => e.contentHash));
        for (const raw of ready.exams || []) {
          const norm = normalizeImportedTksExam(raw);
          if (!hashes.has(norm.contentHash)) {
            hashes.add(norm.contentHash);
            store.exams.push(norm);
          }
        }
      } catch {
        // ignore malformed optional ready file
      }
    }
    writeStore(store);
  }
  return store;
}

function writeStore(store: LocalNhanTriExamsStore): void {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, STORE_PATH);
}

function matchesClass(assigned: string[], targetClass: string): boolean {
  const cleanTarget = targetClass.trim().toLowerCase();
  if (!cleanTarget) return false;
  return assigned.some((cls) => {
    const c = cls.trim().toLowerCase();
    return c === cleanTarget || cleanTarget.includes(c) || c.includes(cleanTarget);
  });
}

type AuthedRequest = express.Request & { user?: AuthUser };

export function registerNhanTriExamExpressRoutes(deps: {
  app: express.Express;
  requireAuth: (allowed?: UserRole[]) => express.RequestHandler;
  optionalAuth?: express.RequestHandler;
}): void {
  const { app, requireAuth } = deps;

  app.get('/api/nhantri/exams', requireAuth(NHANTRI_EXAM_CURATOR_ROLES), (req, res) => {
    const store = readStore();
    const visibility = sanitizeText(req.query.visibility, 20).toLowerCase();
    const usageMode = sanitizeText(req.query.usage_mode, 20).toLowerCase();
    const subject = sanitizeText(req.query.subject, 40).toLowerCase();
    const grade = Number(req.query.grade || 0);
    const q = sanitizeText(req.query.q, 120).toLowerCase();

    const exams = store.exams
      .filter((ex) => {
        if (visibility && visibility !== 'all' && ex.visibility !== visibility) return false;
        if (usageMode && usageMode !== 'all' && ex.usageMode !== usageMode) return false;
        if (subject && subject !== 'all' && ex.subject.toLowerCase() !== subject) return false;
        if (Number.isFinite(grade) && grade >= 1 && grade <= 12 && ex.grade !== Math.round(grade)) return false;
        if (q) {
          const hay = `${ex.title} ${ex.customTitle} ${ex.accessCode} ${ex.subject} ${ex.teacherNote}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    res.json({ ok: true, total: exams.length, exams });
  });

  app.post('/api/nhantri/exams/sync-tks', requireAuth(NHANTRI_EXAM_CURATOR_ROLES), async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const baseUrl = sanitizeText(body.baseUrl, 200) || TKS_DEFAULT_BASE_URL;
    let rawList: unknown[] = [];

    if (Array.isArray(body.exams)) {
      rawList = body.exams;
    } else {
      try {
        const upstream = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/cf/library/export`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (!upstream.ok) {
          res.status(502).json({
            error: `Kho đề thuvientks phản hồi HTTP ${upstream.status}. Bạn có thể xuất JSON bằng script pull-tks-to-nhantri.mjs và nạp trực tiếp.`,
          });
          return;
        }
        const payload = (await upstream.json()) as unknown;
        rawList = Array.isArray(payload)
          ? payload
          : payload && typeof payload === 'object'
            ? ((payload as Record<string, unknown>).exams as unknown[]) ||
              ((payload as Record<string, unknown>).items as unknown[]) ||
              ((payload as Record<string, unknown>).data as unknown[]) ||
              []
            : [];
      } catch (err) {
        res.status(502).json({
          error: `Không thể kết nối thuvientks: ${err instanceof Error ? err.message : 'Lỗi mạng'}`,
        });
        return;
      }
    }

    const store = readStore();
    const seenHashes = new Set(store.exams.map((e) => e.contentHash));
    const seenIds = new Set(store.exams.map((e) => e.id));
    let inserted = 0;
    let skipped = 0;

    for (const item of rawList.slice(0, 500)) {
      if (!item || typeof item !== 'object') continue;
      const normalized = normalizeImportedTksExam(
        {
          ...(item as Record<string, unknown>),
          usage_mode: (item as Record<string, unknown>).usage_mode || 'practice',
          visibility: (item as Record<string, unknown>).visibility || 'draft',
        },
        baseUrl,
      );
      if (seenHashes.has(normalized.contentHash) || seenIds.has(normalized.id)) {
        skipped += 1;
        continue;
      }
      seenHashes.add(normalized.contentHash);
      seenIds.add(normalized.id);
      store.exams.unshift(normalized);
      inserted += 1;
    }

    if (inserted > 0) writeStore(store);
    res.json({ ok: true, inserted, skipped, processed: inserted + skipped });
  });

  app.get('/api/nhantri/student/practice-exams', (req, res) => {
    const store = readStore();
    const subject = sanitizeText(req.query.subject, 40).toLowerCase();
    const grade = Number(req.query.grade || 0);
    const q = sanitizeText(req.query.q, 120).toLowerCase();

    const exams = store.exams
      .filter((ex) => {
        if (ex.visibility !== 'published' || ex.usageMode !== 'practice') return false;
        if (subject && subject !== 'all' && ex.subject.toLowerCase() !== subject) return false;
        if (Number.isFinite(grade) && grade >= 1 && grade <= 12 && ex.grade !== Math.round(grade)) return false;
        if (q) {
          const hay = `${ex.customTitle || ex.title} ${ex.title} ${ex.subject} ${ex.accessCode}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map(stripSolutionsForStudent);

    res.json({ ok: true, total: exams.length, exams });
  });

  app.get('/api/nhantri/student/test-exams', (req: AuthedRequest, res) => {
    const store = readStore();
    const className = sanitizeText(req.query.class_name, 60);
    const isStaff = Boolean(req.user && NHANTRI_EXAM_CURATOR_ROLES.includes(req.user.role));

    let exams = store.exams
      .filter((ex) => ex.visibility === 'published' && ex.usageMode === 'test')
      .map(stripSolutionsForStudent);

    if (className) {
      exams = exams.filter((ex) => matchesClass(ex.assignedClasses, className));
    } else if (!isStaff) {
      exams = [];
    }

    res.json({ ok: true, total: exams.length, exams });
  });

  app.patch('/api/nhantri/exams/:id', requireAuth(NHANTRI_EXAM_CURATOR_ROLES), (req, res) => {
    const store = readStore();
    const idx = store.exams.findIndex((e) => e.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy đề thi.' });
      return;
    }
    const cur = store.exams[idx];
    const body = (req.body || {}) as Record<string, unknown>;
    const updated: NhanTriCuratedExam = {
      ...cur,
      customTitle:
        body.custom_title !== undefined || body.customTitle !== undefined
          ? sanitizeText(body.custom_title ?? body.customTitle, 220)
          : cur.customTitle,
      usageMode:
        body.usage_mode !== undefined || body.usageMode !== undefined
          ? sanitizeUsageMode(body.usage_mode ?? body.usageMode)
          : cur.usageMode,
      visibility: body.visibility !== undefined ? sanitizeVisibility(body.visibility) : cur.visibility,
      assignedClasses:
        body.assigned_classes_json !== undefined || body.assignedClasses !== undefined
          ? sanitizeAssignedClasses(body.assigned_classes_json ?? body.assignedClasses)
          : cur.assignedClasses,
      teacherNote:
        body.teacher_note !== undefined || body.teacherNote !== undefined
          ? sanitizeText(body.teacher_note ?? body.teacherNote, 1000)
          : cur.teacherNote,
      showAiSolution:
        body.show_ai_solution !== undefined
          ? Number(body.show_ai_solution) !== 0
          : body.showAiSolution !== undefined
            ? Boolean(body.showAiSolution)
            : cur.showAiSolution,
      durationMinutes:
        body.duration_minutes !== undefined || body.durationMinutes !== undefined
          ? Math.max(5, Math.min(240, Number(body.duration_minutes ?? body.durationMinutes) || cur.durationMinutes))
          : cur.durationMinutes,
      updatedAt: new Date().toISOString(),
    };
    store.exams[idx] = updated;
    writeStore(store);
    res.json({ ok: true, exam: updated });
  });

  app.get('/api/nhantri/exams/:id/attempts', requireAuth(NHANTRI_EXAM_CURATOR_ROLES), (req, res) => {
    const store = readStore();
    const attempts = store.attempts
      .filter((a) => a.examId === req.params.id)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .slice(0, 100);
    res.json({ ok: true, attempts });
  });

  app.post('/api/nhantri/exams/:id/submit', (req: AuthedRequest, res) => {
    const store = readStore();
    const exam = store.exams.find((e) => e.id === req.params.id);
    if (!exam) {
      res.status(404).json({ error: 'Không tìm thấy đề thi để chấm điểm.' });
      return;
    }
    const isStaff = Boolean(req.user && NHANTRI_EXAM_CURATOR_ROLES.includes(req.user.role));
    if (exam.visibility !== 'published' && !isStaff) {
      res.status(403).json({ error: 'Đề thi này chưa được xuất bản.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const answers =
      body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};
    const studentId = sanitizeText(body.studentId || req.user?.linkedStudentId || req.user?.id || 'guest', 80) || 'guest';
    const studentName = sanitizeText(body.studentName || req.user?.name || 'Học sinh Nhân Trí', 120);
    const className = sanitizeText(body.className || body.class_name || '', 60);
    const grading = gradeNhanTriExamAttempt(exam, answers, exam.showAiSolution);
    const attemptId = `nt_att_${crypto.randomBytes(6).toString('hex')}`;
    const submittedAt = new Date().toISOString();

    store.attempts.unshift({
      id: attemptId,
      examId: exam.id,
      studentId,
      studentName,
      className,
      mode: exam.usageMode,
      answers,
      autoScore: grading.autoScore,
      submittedAt,
    });
    if (store.attempts.length > 500) store.attempts.length = 500;
    writeStore(store);

    res.json({
      ok: true,
      attemptId,
      examId: exam.id,
      mode: exam.usageMode,
      showAiSolution: exam.showAiSolution,
      autoScore: grading.autoScore,
      correctCount: grading.correctCount,
      totalGradable: grading.totalGradable,
      earnedRaw: grading.earnedRaw,
      maxRaw: grading.maxRaw,
      breakdown: exam.showAiSolution ? grading.breakdown : [],
      submittedAt,
    });
  });
}
