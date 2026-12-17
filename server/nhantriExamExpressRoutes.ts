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
import {
  buildSyncToGradebookArtifacts,
  decorateStudentTestExam,
  evaluateTestAccessState,
  sanitizeIsoDateTime,
  sanitizePositiveInt,
  selectAttemptsForGradebookSync,
} from '../worker/lib/nhantriExamOperationsCore.ts';
import { registerNhanTriAdaptiveExamExpressRoutes } from './nhantriAdaptiveExamExpressRoutes.ts';
import { recordWrongQuestionsToLocalSrs, registerNhanTriSrsExpressRoutes } from './nhantriSrsExpressRoutes.ts';
import { registerNhanTriTksBankExpressRoutes } from './nhantriTksProxyExpressRoutes.ts';

interface LocalNhanTriExamsStore {
  exams: NhanTriCuratedExam[];
  attempts: NhanTriExamAttemptRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'nhantri-exams-store.json');
const READY_IMPORT_PATH = path.join(DATA_DIR, 'nhantri-import', 'nhantri_exams_ready.json');
const PRACTICE_SCORES_PATH = path.join(DATA_DIR, 'center-practice-scores.json');
const INTERVENTIONS_PATH = path.join(DATA_DIR, 'learning-interventions.json');

function readJsonList<T>(filePath: string): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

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

  let changed = false;
  if (store.exams.length === 0) {
    store.exams = buildStarterCuratedExams();
    changed = true;
  }
  if (fs.existsSync(READY_IMPORT_PATH)) {
    try {
      const ready = JSON.parse(fs.readFileSync(READY_IMPORT_PATH, 'utf8')) as { exams?: Record<string, unknown>[] };
      const readyList = Array.isArray(ready.exams) ? ready.exams : [];
      if (readyList.length > 0) {
        const hashes = new Set(store.exams.map((e) => e.contentHash));
        const ids = new Set(store.exams.map((e) => e.id));
        for (const raw of readyList) {
          const norm = normalizeImportedTksExam(raw);
          if (!hashes.has(norm.contentHash) && !ids.has(norm.id)) {
            hashes.add(norm.contentHash);
            ids.add(norm.id);
            store.exams.push(norm);
            changed = true;
          }
        }
      }
    } catch {
      // ignore malformed optional ready file
    }
  }
  if (changed) {
    writeJsonAtomic(STORE_PATH, store);
  }
  return store;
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
}): void {
  const { app, requireAuth } = deps;

  app.get('/api/nhantri/exams', requireAuth(NHANTRI_EXAM_CURATOR_ROLES), (req, res) => {
    const store = readStore();
    const visibility = sanitizeText(req.query.visibility, 20).toLowerCase();
    const usageMode = sanitizeText(req.query.usage_mode, 20).toLowerCase();
    const subject = sanitizeText(req.query.subject, 40).toLowerCase();
    const grade = Number(req.query.grade || 0);
    const q = sanitizeText(req.query.q, 120).toLowerCase();

    const unsyncedCountByExam = new Map<string, number>();
    for (const att of store.attempts) {
      if (!att.gradebookSynced) {
        unsyncedCountByExam.set(att.examId, (unsyncedCountByExam.get(att.examId) || 0) + 1);
      }
    }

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
      .map((ex) => ({
        ...ex,
        openAt: ex.openAt || '',
        closeAt: ex.closeAt || '',
        maxAttempts: sanitizePositiveInt(ex.maxAttempts, 1, 1, 20),
        tabSwitchLimit: sanitizePositiveInt(ex.tabSwitchLimit, 3, 0, 20),
        syncedToGradebookAt: ex.syncedToGradebookAt || '',
        unsyncedAttemptsCount: unsyncedCountByExam.get(ex.id) || 0,
      }))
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
        const cleanBase = baseUrl.replace(/\/+$/, '');
        let upstream = await fetch(`${cleanBase}/api/cf/library/export`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (!upstream.ok) {
          upstream = await fetch(`${cleanBase}/api/exams?limit=50&page=1`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
        }
        if (!upstream.ok) {
          res.status(502).json({
            error: `Kho đề thuvientks phản hồi HTTP ${upstream.status}. Bạn có thể xuất JSON bằng script pull-tks-to-nhantri.mjs và nạp trực tiếp.`,
          });
          return;
        }
        const payload = (await upstream.json()) as unknown;
        const pObj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
        const nestedData = pObj?.data && typeof pObj.data === 'object' ? (pObj.data as Record<string, unknown>) : null;
        rawList = Array.isArray(payload)
          ? payload
          : (pObj?.exams as unknown[]) ||
            (pObj?.items as unknown[]) ||
            (nestedData?.items as unknown[]) ||
            (Array.isArray(pObj?.data) ? (pObj.data as unknown[]) : []) ||
            [];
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

    if (inserted > 0) writeJsonAtomic(STORE_PATH, store);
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
    const studentId = sanitizeText(req.query.student_id || req.user?.linkedStudentId || req.user?.id || '', 80);
    const isStaff = Boolean(req.user && NHANTRI_EXAM_CURATOR_ROLES.includes(req.user.role));

    let exams = store.exams
      .filter((ex) => ex.visibility === 'published' && ex.usageMode === 'test')
      .map(stripSolutionsForStudent);

    if (className) {
      exams = exams.filter((ex) => matchesClass(ex.assignedClasses, className));
    } else if (!isStaff) {
      exams = [];
    }

    const nowMs = Date.now();
    const decorated = exams.map((ex) => {
      const used = studentId
        ? store.attempts.filter((a) => a.examId === ex.id && a.studentId === studentId).length
        : 0;
      const item = decorateStudentTestExam(ex, used, nowMs);
      return isStaff ? { ...item, canStart: true } : item;
    });

    res.json({ ok: true, total: decorated.length, exams: decorated });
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
          ? sanitizePositiveInt(body.duration_minutes ?? body.durationMinutes, cur.durationMinutes, 5, 240)
          : cur.durationMinutes,
      openAt:
        body.open_at !== undefined || body.openAt !== undefined
          ? sanitizeIsoDateTime(body.open_at ?? body.openAt)
          : cur.openAt || '',
      closeAt:
        body.close_at !== undefined || body.closeAt !== undefined
          ? sanitizeIsoDateTime(body.close_at ?? body.closeAt)
          : cur.closeAt || '',
      maxAttempts:
        body.max_attempts !== undefined || body.maxAttempts !== undefined
          ? sanitizePositiveInt(body.max_attempts ?? body.maxAttempts, cur.maxAttempts || 1, 1, 20)
          : cur.maxAttempts || 1,
      tabSwitchLimit:
        body.tab_switch_limit !== undefined || body.tabSwitchLimit !== undefined
          ? sanitizePositiveInt(body.tab_switch_limit ?? body.tabSwitchLimit, cur.tabSwitchLimit ?? 3, 0, 20)
          : cur.tabSwitchLimit ?? 3,
      updatedAt: new Date().toISOString(),
    };
    store.exams[idx] = updated;
    writeJsonAtomic(STORE_PATH, store);
    const unsyncedAttemptsCount = store.attempts.filter(
      (a) => a.examId === updated.id && !a.gradebookSynced,
    ).length;
    res.json({ ok: true, exam: { ...updated, unsyncedAttemptsCount } });
  });

  app.get('/api/nhantri/exams/:id/attempts', requireAuth(NHANTRI_EXAM_CURATOR_ROLES), (req, res) => {
    const store = readStore();
    const attempts = store.attempts
      .filter((a) => a.examId === req.params.id)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .slice(0, 100);
    res.json({ ok: true, attempts });
  });

  app.post('/api/nhantri/exams/:id/sync-to-gradebook', requireAuth(NHANTRI_EXAM_CURATOR_ROLES), (req: AuthedRequest, res) => {
    const store = readStore();
    const examIdx = store.exams.findIndex((e) => e.id === req.params.id);
    if (examIdx < 0) {
      res.status(404).json({ error: 'Không tìm thấy đề thi để chốt điểm.' });
      return;
    }
    const exam = store.exams[examIdx];
    const unsynced = store.attempts.filter((a) => a.examId === exam.id && !a.gradebookSynced);
    if (unsynced.length === 0) {
      res.json({
        ok: true,
        syncedCount: 0,
        interventionCount: 0,
        brightCandidates: [],
        syncedAt: exam.syncedToGradebookAt || new Date().toISOString(),
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const selected = selectAttemptsForGradebookSync(exam, unsynced);
    const artifacts = buildSyncToGradebookArtifacts({
      exam,
      selectedAttempts: selected,
      actorName: req.user?.name || req.user?.email || 'TEACHER',
      nowIso,
    });

    const existingScores = readJsonList<Record<string, unknown>>(PRACTICE_SCORES_PATH);
    const scoreById = new Map(existingScores.map((s) => [String(s.id || ''), s]));
    for (const row of artifacts.practiceScoreRows) {
      scoreById.set(row.id, { ...row });
    }
    writeJsonAtomic(PRACTICE_SCORES_PATH, Array.from(scoreById.values()));

    const existingInterventions = readJsonList<Record<string, unknown>>(INTERVENTIONS_PATH);
    const seenIntIds = new Set(existingInterventions.map((i) => String(i.id || '')));
    for (const item of artifacts.interventionRows) {
      if (!seenIntIds.has(item.id)) {
        seenIntIds.add(item.id);
        existingInterventions.unshift({
          ...item,
          baselineScore: null,
          deltaScore: null,
          remedialPackId: '',
          assignedTutorId: '',
          assignedTutorName: '',
          parentContactedAt: '',
          resolutionNote: '',
          resolvedScore: null,
        });
      }
    }
    writeJsonAtomic(INTERVENTIONS_PATH, existingInterventions);

    store.attempts = store.attempts.map((a) =>
      a.examId === exam.id && !a.gradebookSynced
        ? { ...a, gradebookSynced: true, gradebookSyncedAt: nowIso }
        : a,
    );
    store.exams[examIdx] = { ...exam, syncedToGradebookAt: nowIso, updatedAt: nowIso };
    writeJsonAtomic(STORE_PATH, store);

    res.json({
      ok: true,
      syncedCount: artifacts.practiceScoreRows.length,
      interventionCount: artifacts.interventionRows.length,
      brightCandidates: artifacts.brightCandidates,
      syncedAt: nowIso,
    });
  });

  app.post('/api/nhantri/exams/:id/submit', (req: AuthedRequest, res) => {
    const store = readStore();
    const exam = store.exams.find((e) => e.id === req.params.id);
    if (!exam) { res.status(404).json({ error: 'Không tìm thấy đề thi để chấm điểm.' }); return; }
    const isStaff = Boolean(req.user && NHANTRI_EXAM_CURATOR_ROLES.includes(req.user.role));
    if (exam.visibility !== 'published' && !isStaff) { res.status(403).json({ error: 'Đề thi này chưa được xuất bản.' }); return; }
    const body = (req.body || {}) as Record<string, unknown>;
    const studentId = sanitizeText(body.studentId || req.user?.linkedStudentId || req.user?.id || 'guest', 80) || 'guest';
    if (exam.usageMode === 'test' && !isStaff) {
      const accessState = evaluateTestAccessState(exam);
      if (accessState === 'upcoming') { res.status(403).json({ error: 'Bài kiểm thử chưa đến giờ mở.' }); return; }
      if (accessState === 'closed') { res.status(403).json({ error: 'Bài kiểm thử đã hết hạn nộp.' }); return; }
      const usedCount = store.attempts.filter((a) => a.examId === exam.id && a.studentId === studentId).length;
      if (usedCount >= (exam.maxAttempts || 1)) {
        res.status(403).json({ error: `Em đã sử dụng hết ${exam.maxAttempts || 1} lượt làm bài kiểm thử này.` });
        return;
      }
    }

    const answers =
      body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};
    const studentName = sanitizeText(body.studentName || req.user?.name || 'Học sinh Nhân Trí', 120);
    const className = sanitizeText(body.className || body.class_name || '', 60);
    const tabSwitchCount = sanitizePositiveInt(body.tab_switch_count ?? body.tabSwitchCount, 0, 0, 999);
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
      tabSwitchCount,
      weakTopics: grading.weakTopics,
      gradebookSynced: false,
      gradebookSyncedAt: '',
      submittedAt,
    });
    if (store.attempts.length > 500) store.attempts.length = 500;
    writeJsonAtomic(STORE_PATH, store);
    recordWrongQuestionsToLocalSrs({ studentId, exam, breakdown: grading.breakdown, nowIso: submittedAt });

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
      tabSwitchCount,
      weakTopics: grading.weakTopics,
      breakdown: exam.showAiSolution ? grading.breakdown : [],
      submittedAt,
    });
  });

  registerNhanTriAdaptiveExamExpressRoutes({
    app,
    readStore,
    writeStore: (nextStore) => writeJsonAtomic(STORE_PATH, nextStore),
    resolveUser: (req) => (req as AuthedRequest).user || null,
  });
  registerNhanTriSrsExpressRoutes({
    app,
    requireAuth,
    readStore,
    resolveUser: (req) => (req as AuthedRequest).user || null,
  });
  registerNhanTriTksBankExpressRoutes({
    app,
    readExams: () => readStore().exams,
  });
}
