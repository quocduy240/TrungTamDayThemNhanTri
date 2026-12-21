import type { DatabaseState } from '../../src/types.ts';
import { studentBelongsToClass } from '../../src/lib/timetableEngine.ts';
import { getVietnamClock } from '../../src/lib/quickClassEngine.ts';
import {
  sanitizeText,
  type NhanTriExamQuestion,
  type NhanTriExamSections,
} from './nhantriExamCore.ts';
import type { WorkerEnv } from './types.ts';

export const REMEDIAL_SCORE_THRESHOLD = 6.5;
export const SRS_TRIGGER_WRONG_COUNT = 2;
export const SRS_AUTO_CLOSE_BOX_LEVEL = 3;

export interface RemedialQuestionCandidate {
  id: string;
  examId: string;
  subject: string;
  topic: string;
  stem: string;
  part: 'part1_mcq' | 'part2_true_false' | 'part3_short_answer' | 'other';
  difficultyRank: number;
}

export interface MicroRemedialTaskView {
  id: string;
  studentId: string;
  subject: string;
  topic: string;
  triggerSource: string;
  sourceRefId: string;
  questionIds: string[];
  status: 'OPEN' | 'DONE';
  assignedSessionDate: string;
  completedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentBriefingMistakeItem {
  questionId: string;
  topic: string;
  stemPreview: string;
  wrongCount: number;
  boxLevel: number;
  isDueToday: boolean;
}

export interface StudentClassBriefingItem {
  studentId: string;
  studentCode: string;
  fullName: string;
  centerClass: string;
  openTasks: MicroRemedialTaskView[];
  srsDueTodayCount: number;
  srsTotalActiveCount: number;
  topMistakes: StudentBriefingMistakeItem[];
  recentResolvedCount: number;
  progressCardReady: boolean;
  progressZaloText: string;
}

export interface ClassPedagogyBriefingResponse {
  ok: boolean;
  centerClass: string;
  sessionDate: string;
  students: StudentClassBriefingItem[];
  totalOpenTasks: number;
  totalSrsDueToday: number;
}

export function normalizeSubjectKey(raw: string): string {
  const s = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
  if (s.includes('toan')) return 'toan';
  if (s.includes('van')) return 'ngu_van';
  if (s.includes('anh') || s.includes('english') || s.includes('ngoai ngu')) return 'tieng_anh';
  if (s.includes('ly') || s.includes('vat li')) return 'vat_ly';
  if (s.includes('hoa')) return 'hoa_hoc';
  if (s.includes('sinh')) return 'sinh_hoc';
  if (s.includes('khtn') || s.includes('khoa hoc tu nhien')) return 'khtn';
  if (s.includes('tin')) return 'tin_hoc';
  return s.replace(/[^a-z0-9]+/g, '_') || 'toan';
}

export function shouldTriggerScoreRemedial(score: number): boolean {
  return Number.isFinite(score) && score >= 0 && score < REMEDIAL_SCORE_THRESHOLD;
}

export function shouldTriggerSrsRemedial(
  wrongCount: number,
  mastered: number | boolean,
): boolean {
  const isMastered = typeof mastered === 'boolean' ? mastered : Number(mastered) === 1;
  return !isMastered && Number(wrongCount) >= SRS_TRIGGER_WRONG_COUNT;
}

export function shouldAutoCloseRemedialOnSrs(
  boxLevel: number,
  mastered: number | boolean,
): boolean {
  const isMastered = typeof mastered === 'boolean' ? mastered : Number(mastered) === 1;
  return isMastered || Number(boxLevel) >= SRS_AUTO_CLOSE_BOX_LEVEL;
}

function tokenizeVietnamese(text: string): string[] {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
}

export function selectMicroRemedialQuestions(
  pool: RemedialQuestionCandidate[],
  subject: string,
  topic: string,
  limit = 5,
): RemedialQuestionCandidate[] {
  const maxItems = Math.max(1, Math.min(5, Math.round(limit)));
  const targetSubject = normalizeSubjectKey(subject);
  const topicTokens = new Set(tokenizeVietnamese(topic));

  const scored = pool.map((cand) => {
    const candSubject = normalizeSubjectKey(cand.subject);
    const subjectScore = candSubject === targetSubject ? 100 : 0;
    const candTokens = new Set(tokenizeVietnamese(`${cand.topic} ${cand.stem}`));
    let overlap = 0;
    for (const tk of candTokens) {
      if (topicTokens.has(tk)) overlap += 1;
    }
    const topicScore = overlap * 25;
    const partBonus = cand.part === 'part1_mcq' ? 20 : cand.part === 'part2_true_false' ? 10 : 5;
    const foundationalBonus = Math.max(0, 15 - cand.difficultyRank);
    return {
      cand,
      score: subjectScore + topicScore + partBonus + foundationalBonus,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.cand.difficultyRank - b.cand.difficultyRank;
  });

  const picked: RemedialQuestionCandidate[] = [];
  const seenIds = new Set<string>();
  for (const row of scored) {
    if (picked.length >= maxItems) break;
    if (seenIds.has(row.cand.id)) continue;
    seenIds.add(row.cand.id);
    picked.push(row.cand);
  }
  return picked;
}

export function buildRemedialProgressZaloText(params: {
  studentName: string;
  centerClass?: string;
  subject: string;
  topic: string;
  boxLevel?: number;
}): string {
  const clsPart = params.centerClass ? ` (${params.centerClass})` : '';
  const boxPart =
    typeof params.boxLevel === 'number' && params.boxLevel >= SRS_AUTO_CLOSE_BOX_LEVEL
      ? ` — đã vượt Hộp SRS cấp ${params.boxLevel}/4 (ghi nhớ bền vững)`
      : ' — đã hoàn thành Gói bù lỗ hổng 5 câu';
  return [
    `[TRUNG TÂM NHÂN TRÍ LONG XUYÊN · THẺ TIẾN BỘ]`,
    `Kính gửi Quý phụ huynh em ${params.studentName}${clsPart},`,
    `Em vừa gỡ xong nút thắt môn ${params.subject} — chuyên đề "${params.topic}"${boxPart}.`,
    `Hệ thống Radar học lực đã tự động đóng cảnh báo. Thầy cô rất khen ngợi sự cố gắng của em!`,
  ].join('\n');
}

function extractCandidatesFromExamRow(row: Record<string, unknown>): RemedialQuestionCandidate[] {
  const examId = String(row.id || '');
  const subject = String(row.subject || 'Toán');
  const rawJson = String(row.questions_json || '');
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson) as Partial<NhanTriExamSections>;
    const result: RemedialQuestionCandidate[] = [];
    const pushList = (
      list: NhanTriExamQuestion[] | undefined,
      part: RemedialQuestionCandidate['part'],
    ) => {
      if (!Array.isArray(list)) return;
      list.forEach((q, idx) => {
        if (!q || !q.id) return;
        result.push({
          id: String(q.id),
          examId,
          subject,
          topic: sanitizeText(q.topic || q.chapter || 'Tổng hợp', 120),
          stem: sanitizeText(q.stem || '', 240),
          part,
          difficultyRank: Number.isFinite(Number(q.index)) ? Number(q.index) : idx + 1,
        });
      });
    };
    pushList(parsed.part1_mcq, 'part1_mcq');
    pushList(parsed.part2_true_false, 'part2_true_false');
    pushList(parsed.part3_short_answer, 'part3_short_answer');
    pushList(parsed.other, 'other');
    return result;
  } catch {
    return [];
  }
}

async function fetchRemedialQuestionPool(
  env: WorkerEnv,
  subject: string,
): Promise<RemedialQuestionCandidate[]> {
  if (!env.DB) return [];
  try {
    const rows = await env.DB.prepare(
      'SELECT id, subject, questions_json FROM nhantri_exams ORDER BY CASE WHEN visibility = ? THEN 0 ELSE 1 END, updated_at DESC LIMIT 30',
    )
      .bind('published')
      .all<Record<string, unknown>>();
    const all: RemedialQuestionCandidate[] = [];
    for (const r of rows.results || []) {
      all.push(...extractCandidatesFromExamRow(r));
    }
    const targetSub = normalizeSubjectKey(subject);
    const sameSubject = all.filter((c) => normalizeSubjectKey(c.subject) === targetSub);
    return sameSubject.length > 0 ? sameSubject : all;
  } catch {
    return [];
  }
}

export async function evaluateStudentRemedialTriggers(
  env: WorkerEnv,
  params: {
    studentId: string;
    studentName?: string;
    centerClass?: string;
    subject: string;
    topic?: string;
    score?: number;
    srsWrongCount?: number;
    srsMastered?: number | boolean;
    triggerSource: 'TT22_SCORE' | 'SRS_MISTAKE' | 'MANUAL';
    sourceRefId?: string;
    assignedSessionDate?: string;
    nowIso?: string;
  },
): Promise<{ triggered: boolean; taskId?: string; questionIds: string[]; status?: string }> {
  if (!env.DB) return { triggered: false, questionIds: [] };
  const studentId = sanitizeText(params.studentId, 80);
  if (!studentId || studentId === 'guest') return { triggered: false, questionIds: [] };

  const isScoreTriggered =
    typeof params.score === 'number' && shouldTriggerScoreRemedial(params.score);
  const isSrsTriggered =
    typeof params.srsWrongCount === 'number' &&
    shouldTriggerSrsRemedial(params.srsWrongCount, params.srsMastered ?? 0);
  const shouldRun =
    params.triggerSource === 'MANUAL' || isScoreTriggered || isSrsTriggered;

  if (!shouldRun) {
    return { triggered: false, questionIds: [] };
  }

  const subject = sanitizeText(params.subject || 'Toán', 80) || 'Toán';
  const topic = sanitizeText(params.topic || `Ôn tập trọng tâm ${subject}`, 140);
  const nowIso = params.nowIso || new Date().toISOString();
  const sessionDate = params.assignedSessionDate || getVietnamClock().isoDate;

  const pool = await fetchRemedialQuestionPool(env, subject);
  const selected = selectMicroRemedialQuestions(pool, subject, topic, 5);
  const questionIds =
    selected.length > 0
      ? selected.map((q) => q.id)
      : [`rem-${normalizeSubjectKey(subject)}-1`, `rem-${normalizeSubjectKey(subject)}-2`, `rem-${normalizeSubjectKey(subject)}-3`];

  const existing = await env.DB.prepare(
    'SELECT id FROM student_micro_remedial_tasks WHERE student_id = ? AND subject = ? AND topic = ? AND status = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(studentId, subject, topic, 'OPEN')
    .first<Record<string, unknown>>();

  let taskId: string;
  const safeRef = sanitizeText(params.sourceRefId || '', 100);
  const qJson = JSON.stringify(questionIds);
  if (existing?.id) {
    taskId = String(existing.id);
    await env.DB.prepare(
      'UPDATE student_micro_remedial_tasks SET trigger_source = ?, source_ref_id = ?, question_ids_json = ?, assigned_session_date = ?, updated_at = ? WHERE id = ?',
    ).bind(params.triggerSource, safeRef, qJson, sessionDate, nowIso, taskId).run();
  } else {
    taskId = `mrt_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    await env.DB.prepare(
      'INSERT INTO student_micro_remedial_tasks (id, student_id, subject, topic, trigger_source, source_ref_id, question_ids_json, status, assigned_session_date, completed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)',
    ).bind(taskId, studentId, subject, topic, params.triggerSource, safeRef, qJson, 'OPEN', sessionDate, nowIso, nowIso).run();
  }

  try {
    const openInterv = await env.DB.prepare(
      'SELECT id FROM learning_interventions WHERE student_id = ? AND subject = ? AND status != ? LIMIT 1',
    ).bind(studentId, subject, 'RESOLVED').first<Record<string, unknown>>();
    if (!openInterv?.id) {
      const slaDue = new Date(Date.now() + 72 * 3600_000).toISOString();
      const intervId = `int_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const baseScore = typeof params.score === 'number' ? params.score : 6.0;
      await env.DB.prepare(
        'INSERT INTO learning_interventions (id, student_id, student_name, center_class, subject, trigger_type, baseline_score, latest_score, delta_score, weak_topic, action_plan, remedial_pack_id, assigned_tutor_id, assigned_tutor_name, status, sla_due_at, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(
          intervId, studentId, sanitizeText(params.studentName || studentId, 120),
          sanitizeText(params.centerClass || '', 60), subject,
          params.triggerSource === 'SRS_MISTAKE' ? 'SRS_REPEAT' : 'LOW_SCORE',
          baseScore, baseScore, 0, topic,
          `Kèm nhanh 5 phút đầu giờ với Micro-Remedial Pack (${questionIds.length} câu).`,
          taskId, '', '', 'OPEN', slaDue, 'CLOSED_LOOP_ENGINE', nowIso, nowIso,
        )
        .run();
    }
  } catch {
    // Non-blocking if learning_interventions table is absent in partial dev DB
  }

  return { triggered: true, taskId, questionIds, status: 'OPEN' };
}

export async function completeMicroRemedialTaskAndCloseLoop(
  env: WorkerEnv,
  params: {
    taskId?: string;
    studentId?: string;
    studentName?: string;
    centerClass?: string;
    subject?: string;
    topic?: string;
    resolvedBy?: string;
    resolutionNote?: string;
    boxLevel?: number;
    nowIso?: string;
  },
): Promise<{
  closedTaskIds: string[];
  resolvedInterventionIds: string[];
  progressCardReady: boolean;
  zaloText: string;
}> {
  if (!env.DB) {
    return {
      closedTaskIds: [],
      resolvedInterventionIds: [],
      progressCardReady: false,
      zaloText: '',
    };
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const closedTaskIds: string[] = [];
  let resolvedStudentId = sanitizeText(params.studentId || '', 80);
  let resolvedSubject = sanitizeText(params.subject || '', 80);
  let resolvedTopic = sanitizeText(params.topic || '', 140);

  if (params.taskId) {
    const taskRow = await env.DB.prepare(
      'SELECT id, student_id, subject, topic FROM student_micro_remedial_tasks WHERE id = ?',
    )
      .bind(params.taskId)
      .first<Record<string, unknown>>();
    if (taskRow?.id) {
      resolvedStudentId = resolvedStudentId || String(taskRow.student_id || '');
      resolvedSubject = resolvedSubject || String(taskRow.subject || 'Toán');
      resolvedTopic = resolvedTopic || String(taskRow.topic || 'Chuyên đề trọng tâm');
      await env.DB.prepare(
        'UPDATE student_micro_remedial_tasks SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?',
      )
        .bind('DONE', nowIso, nowIso, String(taskRow.id))
        .run();
      closedTaskIds.push(String(taskRow.id));
    }
  } else if (resolvedStudentId) {
    const matching = resolvedTopic
      ? await env.DB.prepare(
          'SELECT id, subject, topic FROM student_micro_remedial_tasks WHERE student_id = ? AND status = ? AND (topic = ? OR subject = ?)',
        )
          .bind(resolvedStudentId, 'OPEN', resolvedTopic, resolvedSubject || resolvedTopic)
          .all<Record<string, unknown>>()
      : await env.DB.prepare(
          'SELECT id, subject, topic FROM student_micro_remedial_tasks WHERE student_id = ? AND status = ?',
        )
          .bind(resolvedStudentId, 'OPEN')
          .all<Record<string, unknown>>();

    for (const r of matching.results || []) {
      const id = String(r.id || '');
      if (!id) continue;
      resolvedSubject = resolvedSubject || String(r.subject || 'Toán');
      resolvedTopic = resolvedTopic || String(r.topic || 'Chuyên đề trọng tâm');
      await env.DB.prepare(
        'UPDATE student_micro_remedial_tasks SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?',
      )
        .bind('DONE', nowIso, nowIso, id)
        .run();
      closedTaskIds.push(id);
    }
  }

  const resolvedInterventionIds: string[] = [];
  if (resolvedStudentId) {
    try {
      const openRows = await env.DB.prepare(
        'SELECT id, subject, weak_topic FROM learning_interventions WHERE student_id = ? AND status != ?',
      )
        .bind(resolvedStudentId, 'RESOLVED')
        .all<Record<string, unknown>>();
      const note = sanitizeText(
        params.resolutionNote ||
          (params.boxLevel && params.boxLevel >= SRS_AUTO_CLOSE_BOX_LEVEL
            ? `Tự đóng khi vượt SRS Hộp ${params.boxLevel}/4`
            : `Đã hoàn thành Micro-Remedial Pack bởi ${params.resolvedBy || 'Giáo viên'}`),
        240,
      );
      for (const row of openRows.results || []) {
        const rowId = String(row.id || '');
        const rowSub = normalizeSubjectKey(String(row.subject || ''));
        const targetSub = resolvedSubject ? normalizeSubjectKey(resolvedSubject) : '';
        if (targetSub && rowSub && rowSub !== targetSub && !params.taskId) continue;
        await env.DB.prepare(
          'UPDATE learning_interventions SET status = ?, resolution_note = ?, updated_at = ? WHERE id = ?',
        )
          .bind('RESOLVED', note, nowIso, rowId)
          .run();
        resolvedInterventionIds.push(rowId);
      }
    } catch {
      // Non-blocking
    }
  }

  const progressCardReady = closedTaskIds.length > 0 || resolvedInterventionIds.length > 0;
  const zaloText = progressCardReady
    ? buildRemedialProgressZaloText({
        studentName: params.studentName || 'Học sinh',
        centerClass: params.centerClass,
        subject: resolvedSubject || 'Toán',
        topic: resolvedTopic || 'Chuyên đề trọng tâm',
        boxLevel: params.boxLevel,
      })
    : '';

  return {
    closedTaskIds,
    resolvedInterventionIds,
    progressCardReady,
    zaloText,
  };
}

function mapTaskRow(r: Record<string, unknown>): MicroRemedialTaskView {
  let qIds: string[] = [];
  try {
    const parsed = JSON.parse(String(r.question_ids_json || '[]'));
    if (Array.isArray(parsed)) qIds = parsed.map((x) => String(x));
  } catch {
    qIds = [];
  }
  return {
    id: String(r.id || ''),
    studentId: String(r.student_id || ''),
    subject: String(r.subject || 'Toán'),
    topic: String(r.topic || 'Chuyên đề trọng tâm'),
    triggerSource: String(r.trigger_source || 'TT22_SCORE'),
    sourceRefId: String(r.source_ref_id || ''),
    questionIds: qIds,
    status: String(r.status || 'OPEN') === 'DONE' ? 'DONE' : 'OPEN',
    assignedSessionDate: String(r.assigned_session_date || ''),
    completedAt: String(r.completed_at || ''),
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

export async function getClassPedagogyBriefing(
  env: WorkerEnv,
  db: DatabaseState,
  centerClass: string,
  sessionDate?: string,
): Promise<ClassPedagogyBriefingResponse> {
  const dateStr = sessionDate || getVietnamClock().isoDate;
  const nowIso = new Date().toISOString();
  const activeStudents = (db.students || []).filter(
    (s) => s.status === 'ACTIVE' && (!centerClass || studentBelongsToClass(s, centerClass)),
  );

  const openTasksByStudent = new Map<string, MicroRemedialTaskView[]>();
  const doneCountByStudent = new Map<string, { count: number; subject: string; topic: string }>();
  const srsByStudent = new Map<
    string,
    { dueToday: number; totalActive: number; topMistakes: StudentBriefingMistakeItem[] }
  >();

  if (env.DB && activeStudents.length > 0) {
    try {
      const taskRows = await env.DB.prepare(
        'SELECT * FROM student_micro_remedial_tasks ORDER BY updated_at DESC LIMIT 300',
      ).all<Record<string, unknown>>();
      for (const row of taskRows.results || []) {
        const task = mapTaskRow(row);
        if (task.status === 'OPEN') {
          const list = openTasksByStudent.get(task.studentId) || [];
          if (list.length < 2) {
            list.push(task);
            openTasksByStudent.set(task.studentId, list);
          }
        } else if (task.status === 'DONE') {
          const prev = doneCountByStudent.get(task.studentId);
          doneCountByStudent.set(task.studentId, {
            count: (prev?.count || 0) + 1,
            subject: prev?.subject || task.subject,
            topic: prev?.topic || task.topic,
          });
        }
      }
    } catch {
      // Table may not exist before migration runs
    }

    try {
      const srsRows = await env.DB.prepare(
        'SELECT student_id, question_id, topic, question_snapshot_json, box_level, wrong_count, next_review_at FROM nhantri_srs_mistakes WHERE mastered = 0 ORDER BY wrong_count DESC, next_review_at ASC LIMIT 400',
      ).all<Record<string, unknown>>();
      for (const row of srsRows.results || []) {
        const sid = String(row.student_id || '');
        if (!sid) continue;
        const entry = srsByStudent.get(sid) || {
          dueToday: 0,
          totalActive: 0,
          topMistakes: [],
        };
        const nextReviewAt = String(row.next_review_at || '');
        const isDueToday = Boolean(nextReviewAt && nextReviewAt <= nowIso);
        entry.totalActive += 1;
        if (isDueToday) entry.dueToday += 1;
        if (entry.topMistakes.length < 3) {
          let stemPreview = String(row.topic || 'Câu hỏi cần ôn lại');
          try {
            const snap = JSON.parse(String(row.question_snapshot_json || '{}')) as { stem?: string };
            if (snap?.stem) stemPreview = sanitizeText(snap.stem, 140);
          } catch {
            // keep topic fallback
          }
          entry.topMistakes.push({
            questionId: String(row.question_id || ''),
            topic: String(row.topic || 'Tổng hợp'),
            stemPreview,
            wrongCount: Number(row.wrong_count || 1),
            boxLevel: Number(row.box_level || 1),
            isDueToday,
          });
        }
        srsByStudent.set(sid, entry);
      }
    } catch {
      // Non-blocking
    }
  }

  let totalOpenTasks = 0;
  let totalSrsDueToday = 0;
  const students: StudentClassBriefingItem[] = activeStudents.map((st) => {
    const openTasks = openTasksByStudent.get(st.id) || [];
    const srs = srsByStudent.get(st.id) || { dueToday: 0, totalActive: 0, topMistakes: [] };
    const doneMeta = doneCountByStudent.get(st.id);
    totalOpenTasks += openTasks.length;
    totalSrsDueToday += srs.dueToday;
    const progressCardReady = Boolean(doneMeta && doneMeta.count > 0 && openTasks.length === 0);
    return {
      studentId: st.id,
      studentCode: st.code,
      fullName: st.fullName,
      centerClass: st.centerClass,
      openTasks,
      srsDueTodayCount: srs.dueToday,
      srsTotalActiveCount: srs.totalActive,
      topMistakes: srs.topMistakes,
      recentResolvedCount: doneMeta?.count || 0,
      progressCardReady,
      progressZaloText: progressCardReady && doneMeta
        ? buildRemedialProgressZaloText({
            studentName: st.fullName,
            centerClass: st.centerClass,
            subject: doneMeta.subject,
            topic: doneMeta.topic,
          })
        : '',
    };
  });

  return {
    ok: true,
    centerClass,
    sessionDate: dateStr,
    students,
    totalOpenTasks,
    totalSrsDueToday,
  };
}
