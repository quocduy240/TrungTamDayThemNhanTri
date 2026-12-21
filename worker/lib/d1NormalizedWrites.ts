/**
 * Phase 4 — Normalized-First D1 Atomic Writes & Fast Overlay Reader
 *
 * Moves the 4 highest-frequency operational write paths off full-blob `nhantri_state`
 * overwrites onto normalized Cloudflare D1 tables using atomic `db.batch([...])`:
 *   1. Attendance (`attendance_records`)
 *   2. TT22 & Center Scores (`student_subject_scores`, `score_records`, `score_audit_logs`, `intervention_alerts`)
 *   3. Tuition Bank Payments (`tuition_bank_transactions`, `tuition_records`)
 *   4. Exam Attempts (`nhantri_exam_attempts`, `center_practice_scores`)
 */
import type {
  AttendanceRecord,
  DatabaseState,
  ScoreRecord,
  TuitionRecord,
} from '../../src/types.ts';
import type { D1Database, D1PreparedStatement } from './types.ts';

export interface NormalizedAttendanceWriteInput {
  id?: string;
  date: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  shiftLabel: string;
  status: AttendanceRecord['status'];
  note?: string;
  parentNotified?: boolean;
}

export interface NormalizedAttendanceWriteResult {
  ok: true;
  id: string;
  record: AttendanceRecord;
  storageBackend: 'D1_NORMALIZED';
}

export interface NormalizedScoreWriteInput {
  scoreId?: string;
  studentId: string;
  studentCode?: string;
  studentName?: string;
  centerClass?: string;
  subject: string;
  subjectCode?: string;
  examType?: ScoreRecord['examType'];
  score?: number | null;
  maxScore?: number;
  date?: string;
  school?: string;
  source?: ScoreRecord['source'];
  verified?: boolean;
  aiSummary?: string;
  strengths?: string[];
  improvements?: string[];
  imageUrl?: string;
  // Circular 22 normalized fields (optional)
  enrollmentId?: string;
  schoolYear?: string;
  semester?: 1 | 2;
  txScores?: Array<number | string>;
  gkScore?: number | null;
  ckScore?: number | null;
  tbmScore?: number | null;
  commentRating?: string | null;
  teacherNote?: string;
  sourceType?: string;
  verificationStatus?: string;
  evidenceR2Key?: string;
  updatedBy?: string;
  // Audit log fields (optional)
  audit?: {
    oldSource?: string;
    oldPayload?: unknown;
    newSource?: string;
    newPayload?: unknown;
    diffFields?: string[];
  };
}

export interface NormalizedScoreWriteResult {
  ok: true;
  scoreId: string;
  alertTriggered: boolean;
  statementCount: number;
  storageBackend: 'D1_NORMALIZED';
}

export interface NormalizedTuitionTxInput {
  id?: string;
  bankTxId: string;
  studentId: string;
  studentCode: string;
  invoiceId: string;
  amount: number;
  transferContent: string;
  bankAccount: string;
  matchedStatus: 'MATCHED' | 'PARTIAL' | 'UNMATCHED';
  paidAt: string;
  createdAt?: string;
}

export interface NormalizedTuitionInvoiceUpdate {
  invoiceId: string;
  studentId: string;
  monthLabel: string;
  baseAmount: number;
  boardingAmount?: number;
  shuttleAmount?: number;
  discountAmount?: number;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: TuitionRecord['status'];
  paymentMethod?: string;
  paidAt?: string;
  remindersSent?: number;
}

export interface NormalizedTuitionPaymentBatchInput {
  transactions: NormalizedTuitionTxInput[];
  invoiceUpdates: NormalizedTuitionInvoiceUpdate[];
}

export interface NormalizedTuitionPaymentResult {
  ok: true;
  txCount: number;
  invoiceUpdatedCount: number;
  statementCount: number;
  storageBackend: 'D1_NORMALIZED';
}

export interface NormalizedExamAttemptInput {
  attemptId?: string;
  examId: string;
  studentId: string;
  studentCode?: string;
  studentName: string;
  className?: string;
  subjectCode?: string;
  mode: string;
  answers: Record<string, unknown>;
  autoScore: number;
  tabSwitchCount: number;
  weakTopics: unknown[];
  submittedAt?: string;
  recordPracticeScore?: boolean;
  teacherNote?: string;
}

export interface NormalizedExamAttemptResult {
  ok: true;
  attemptId: string;
  practiceScoreId?: string;
  statementCount: number;
  storageBackend: 'D1_NORMALIZED';
}

function slugPart(raw: string, maxLen = 28): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen) || 'default';
}

/**
 * Deterministic composite key for attendance so concurrent tabs saving attendance
 * for the same (student_id, date, center_class) upsert idempotently without duplicates.
 */
export function buildAttendanceCompositeId(
  studentId: string,
  date: string,
  centerClass: string,
): string {
  const cleanDate = String(date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  return `att_${slugPart(studentId, 32)}_${slugPart(cleanDate, 12)}_${slugPart(centerClass, 24)}`;
}

/**
 * 1) High-Frequency Write Path: Attendance -> `attendance_records` (atomic D1 batch).
 */
export async function recordAttendanceAtomic(
  db: D1Database,
  input: NormalizedAttendanceWriteInput,
): Promise<NormalizedAttendanceWriteResult> {
  const date = String(input.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const id = input.id?.trim() || buildAttendanceCompositeId(input.studentId, date, input.centerClass);
  const shiftLabel = String(input.shiftLabel || 'Chiều Ca 2 (15:15–16:45)').trim().slice(0, 120);
  const status = input.status || 'PRESENT';
  const note = input.note ? String(input.note).trim().slice(0, 400) : null;
  const parentNotified = input.parentNotified !== false;

  const stmt = db
    .prepare(
      'INSERT OR REPLACE INTO attendance_records (id, attendance_date, student_id, center_class, shift_label, status, note, parent_notified) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(
      id,
      date,
      input.studentId,
      input.centerClass || '',
      shiftLabel,
      status,
      note,
      parentNotified ? 1 : 0,
    );

  await db.batch([stmt]);

  const record: AttendanceRecord = {
    id,
    date,
    studentId: input.studentId,
    studentName: input.studentName,
    centerClass: input.centerClass,
    shiftLabel,
    status,
    note: note || undefined,
    parentNotified,
  };

  return {
    ok: true,
    id,
    record,
    storageBackend: 'D1_NORMALIZED',
  };
}

/**
 * 2) High-Frequency Write Path: Scores -> `score_records` / `student_subject_scores`
 * + `score_audit_logs` + `intervention_alerts` (if score < 5.0) in one atomic `db.batch()`.
 */
export async function upsertStudentScoreAtomic(
  db: D1Database,
  input: NormalizedScoreWriteInput,
): Promise<NormalizedScoreWriteResult> {
  const nowIso = new Date().toISOString();
  const date = String(input.date || nowIso.slice(0, 10)).slice(0, 10);
  const scoreId =
    input.scoreId?.trim() ||
    (input.subjectCode && input.semester
      ? `sss_${slugPart(input.studentId, 28)}_${slugPart(input.schoolYear || '2026-2027', 12)}_HK${input.semester}_${slugPart(input.subjectCode, 16)}`
      : `sc_${Date.now()}_${slugPart(input.studentId, 16)}`);

  const statements: D1PreparedStatement[] = [];

  if (typeof input.score === 'number' && Number.isFinite(input.score)) {
    const rounded = Math.round(input.score * 100) / 100;
    statements.push(
      db
        .prepare(
          'INSERT OR REPLACE INTO score_records (id, student_id, subject, exam_type, score, max_score, exam_date, school, source, verified, ai_summary, strengths_json, improvements_json, image_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          scoreId,
          input.studentId,
          String(input.subject || 'Toán').trim().slice(0, 80),
          String(input.examType || 'KIEM_TRA_15P'),
          rounded,
          Number(input.maxScore || 10),
          date,
          String(input.school || '').trim().slice(0, 120),
          String(input.source || 'TEACHER'),
          input.verified ? 1 : 0,
          input.aiSummary ? String(input.aiSummary).trim().slice(0, 400) : null,
          JSON.stringify(Array.isArray(input.strengths) ? input.strengths.slice(0, 6) : []),
          JSON.stringify(Array.isArray(input.improvements) ? input.improvements.slice(0, 6) : []),
          input.imageUrl || null,
        ),
    );
  }

  if (input.subjectCode && input.semester) {
    const schoolYear = String(input.schoolYear || '2026-2027').trim().slice(0, 20);
    const enrollmentId =
      input.enrollmentId?.trim() || `enr_${slugPart(input.studentId, 28)}_${slugPart(schoolYear, 12)}`;
    statements.push(
      db
        .prepare(
          'INSERT OR REPLACE INTO student_subject_scores (id, enrollment_id, student_id, school_year, semester, subject_code, tx_scores_json, gk_score, ck_score, tbm_score, comment_rating, teacher_note, source_type, verification_status, evidence_r2_key, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          scoreId,
          enrollmentId,
          input.studentId,
          schoolYear,
          input.semester,
          input.subjectCode,
          JSON.stringify(Array.isArray(input.txScores) ? input.txScores : []),
          input.gkScore ?? null,
          input.ckScore ?? null,
          input.tbmScore ?? null,
          input.commentRating ?? null,
          String(input.teacherNote || '').slice(0, 400),
          String(input.sourceType || 'TEACHER_MANUAL'),
          String(input.verificationStatus || 'VERIFIED'),
          String(input.evidenceR2Key || '').slice(0, 220),
          String(input.updatedBy || 'TEACHER').slice(0, 80),
          nowIso,
        ),
    );
  }

  if (input.audit) {
    const auditId = `sal_${Date.now()}_${slugPart(input.studentId, 12)}`;
    statements.push(
      db
        .prepare(
          'INSERT INTO score_audit_logs (id, school_score_id, student_code, subject_code, semester, old_source, old_payload_json, new_source, new_payload_json, diff_fields_json, resolved_by, resolved_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          auditId,
          scoreId,
          String(input.studentCode || input.studentId).slice(0, 40),
          String(input.subjectCode || input.subject || 'TOAN').slice(0, 32),
          input.semester ? `HK${input.semester}` : 'HK1',
          String(input.audit.oldSource || 'PREVIOUS').slice(0, 40),
          JSON.stringify(input.audit.oldPayload ?? {}),
          String(input.audit.newSource || input.sourceType || 'TEACHER_MANUAL').slice(0, 40),
          JSON.stringify(input.audit.newPayload ?? {}),
          JSON.stringify(Array.isArray(input.audit.diffFields) ? input.audit.diffFields : []),
          String(input.updatedBy || 'TEACHER').slice(0, 80),
          nowIso,
          nowIso,
        ),
    );
  }

  const effectiveScore =
    typeof input.tbmScore === 'number' && Number.isFinite(input.tbmScore)
      ? input.tbmScore
      : typeof input.ckScore === 'number' && Number.isFinite(input.ckScore)
        ? input.ckScore
        : typeof input.gkScore === 'number' && Number.isFinite(input.gkScore)
          ? input.gkScore
          : typeof input.score === 'number' && Number.isFinite(input.score)
            ? input.score
            : null;

  let alertTriggered = false;
  if (effectiveScore !== null && effectiveScore < 5.0) {
    alertTriggered = true;
    const alertId = `ial_${slugPart(input.studentCode || input.studentId, 20)}_${slugPart(input.subjectCode || input.subject, 16)}_${slugPart(date, 10)}`;
    statements.push(
      db
        .prepare(
          'INSERT OR IGNORE INTO intervention_alerts (id, student_code, subject_code, trigger_reason, trigger_score, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          alertId,
          String(input.studentCode || input.studentId).slice(0, 40),
          String(input.subjectCode || input.subject || 'TOAN').slice(0, 32),
          'SCORE_UNDER_5',
          Math.round(effectiveScore * 100) / 100,
          'OPEN',
          nowIso,
        ),
    );
  }

  if (statements.length > 0) {
    await db.batch(statements);
  }

  return {
    ok: true,
    scoreId,
    alertTriggered,
    statementCount: statements.length,
    storageBackend: 'D1_NORMALIZED',
  };
}

/**
 * 3) High-Frequency Write Path: Tuition Payment / Bank Webhook ->
 * `tuition_bank_transactions` + `tuition_records` in one atomic `db.batch()`.
 */
export async function recordTuitionPaymentAtomic(
  db: D1Database,
  input: NormalizedTuitionPaymentBatchInput,
): Promise<NormalizedTuitionPaymentResult> {
  const nowIso = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];

  for (const tx of input.transactions) {
    const id = tx.id?.trim() || `btx_${slugPart(tx.bankTxId, 28)}_${Date.now()}`;
    statements.push(
      db
        .prepare(
          'INSERT OR IGNORE INTO tuition_bank_transactions (id, bank_tx_id, student_id, student_code, invoice_id, amount, transfer_content, bank_account, matched_status, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          id,
          tx.bankTxId,
          tx.studentId || '',
          tx.studentCode || '',
          tx.invoiceId || '',
          Math.round(Number(tx.amount || 0)),
          String(tx.transferContent || '').slice(0, 260),
          String(tx.bankAccount || '').slice(0, 64),
          tx.matchedStatus,
          tx.paidAt || nowIso.slice(0, 10),
          tx.createdAt || nowIso,
        ),
    );
  }

  for (const inv of input.invoiceUpdates) {
    statements.push(
      db
        .prepare(
          'INSERT INTO tuition_records (id, student_id, month_label, base_amount, boarding_amount, shuttle_amount, discount_amount, total_amount, paid_amount, due_date, status, payment_method, paid_at, reminders_sent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET paid_amount = excluded.paid_amount, status = excluded.status, payment_method = excluded.payment_method, paid_at = excluded.paid_at',
        )
        .bind(
          inv.invoiceId,
          inv.studentId,
          inv.monthLabel,
          Math.round(Number(inv.baseAmount || 0)),
          Math.round(Number(inv.boardingAmount || 0)),
          Math.round(Number(inv.shuttleAmount || 0)),
          Math.round(Number(inv.discountAmount || 0)),
          Math.round(Number(inv.totalAmount || 0)),
          Math.round(Number(inv.paidAmount || 0)),
          inv.dueDate || '',
          ['PAID', 'DUE_SOON', 'OVERDUE'].includes(inv.status) ? inv.status : 'DUE_SOON',
          inv.paymentMethod || 'BANK_TRANSFER',
          inv.paidAt || nowIso.slice(0, 10),
          Number(inv.remindersSent || 0),
        ),
    );
  }

  if (statements.length > 0) {
    await db.batch(statements);
  }

  return {
    ok: true,
    txCount: input.transactions.length,
    invoiceUpdatedCount: input.invoiceUpdates.length,
    statementCount: statements.length,
    storageBackend: 'D1_NORMALIZED',
  };
}

/**
 * 4) High-Frequency Write Path: Exam Attempt Submit ->
 * `nhantri_exam_attempts` + optional `center_practice_scores` in one atomic `db.batch()`.
 */
export async function recordExamAttemptAtomic(
  db: D1Database,
  input: NormalizedExamAttemptInput,
): Promise<NormalizedExamAttemptResult> {
  const submittedAt = input.submittedAt || new Date().toISOString();
  const attemptId =
    input.attemptId?.trim() || `nt_att_${slugPart(input.examId, 14)}_${Date.now()}`;
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        'INSERT INTO nhantri_exam_attempts (id, exam_id, student_id, student_name, class_name, mode, answers_json, auto_score, tab_switch_count, weak_topics_json, gradebook_synced, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)',
      )
      .bind(
        attemptId,
        input.examId,
        input.studentId,
        input.studentName,
        input.className || null,
        input.mode,
        JSON.stringify(input.answers || {}),
        Math.round(Number(input.autoScore || 0) * 100) / 100,
        Math.max(0, Math.round(Number(input.tabSwitchCount || 0))),
        JSON.stringify(Array.isArray(input.weakTopics) ? input.weakTopics : []),
        submittedAt,
      ),
  ];

  let practiceScoreId: string | undefined;
  if (input.recordPracticeScore && input.studentId && input.studentId !== 'guest') {
    practiceScoreId = `cps_${slugPart(attemptId, 28)}`;
    statements.push(
      db
        .prepare(
          'INSERT OR REPLACE INTO center_practice_scores (id, student_code, subject_code, exam_library_id, score, ai_mistake_tags_json, teacher_note, tested_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          practiceScoreId,
          String(input.studentCode || input.studentId).slice(0, 40),
          String(input.subjectCode || 'TOAN').toUpperCase().slice(0, 32),
          input.examId,
          Math.round(Number(input.autoScore || 0) * 100) / 100,
          JSON.stringify(Array.isArray(input.weakTopics) ? input.weakTopics.slice(0, 8) : []),
          String(input.teacherNote || '').slice(0, 300),
          submittedAt,
        ),
    );
  }

  await db.batch(statements);

  return {
    ok: true,
    attemptId,
    practiceScoreId,
    statementCount: statements.length,
    storageBackend: 'D1_NORMALIZED',
  };
}

/**
 * Lightweight normalized D1 overlay merged into hydrated state on read so
 * writes committed directly to `attendance_records`, `score_records`, and
 * `tuition_records` are immediately visible without overwriting `nhantri_state`.
 */
export async function overlayNormalizedD1IntoState(
  db: D1Database,
  state: DatabaseState,
): Promise<void> {
  try {
    const [attRes, scoreRes, tuitionRes] = await db.batch<{ results?: Array<Record<string, unknown>> }>([
      db.prepare(
        'SELECT id, attendance_date, student_id, center_class, shift_label, status, note, parent_notified FROM attendance_records ORDER BY attendance_date DESC LIMIT 250',
      ),
      db.prepare(
        'SELECT id, student_id, subject, exam_type, score, max_score, exam_date, school, source, verified, ai_summary, strengths_json, improvements_json, image_url FROM score_records ORDER BY exam_date DESC LIMIT 300',
      ),
      db.prepare(
        'SELECT id, paid_amount, status, payment_method, paid_at FROM tuition_records WHERE paid_amount > 0 OR status = ?',
      ).bind('PAID'),
    ]);

    const studentMap = new Map((state.students || []).map((s) => [s.id, s]));

    // 1. Merge Attendance rows
    const attRows = (attRes?.results || []) as Array<Record<string, unknown>>;
    if (attRows.length > 0) {
      const existingById = new Map((state.attendance || []).map((a) => [a.id, a]));
      for (const row of attRows) {
        const id = String(row.id || '');
        if (!id) continue;
        const st = studentMap.get(String(row.student_id || ''));
        existingById.set(id, {
          id,
          date: String(row.attendance_date || ''),
          studentId: String(row.student_id || ''),
          studentName: st?.fullName || existingById.get(id)?.studentName || 'Học sinh',
          centerClass: String(row.center_class || st?.centerClass || ''),
          shiftLabel: String(row.shift_label || ''),
          status: (String(row.status || 'PRESENT') as AttendanceRecord['status']),
          note: row.note ? String(row.note) : undefined,
          parentNotified: Number(row.parent_notified ?? 1) !== 0,
        });
      }
      state.attendance = Array.from(existingById.values()).sort((a, b) =>
        String(b.date || '').localeCompare(String(a.date || '')),
      );
    }

    // 2. Merge Score rows
    const scoreRows = (scoreRes?.results || []) as Array<Record<string, unknown>>;
    if (scoreRows.length > 0) {
      const existingById = new Map((state.scores || []).map((sc) => [sc.id, sc]));
      for (const row of scoreRows) {
        const id = String(row.id || '');
        if (!id) continue;
        const st = studentMap.get(String(row.student_id || ''));
        const parseArr = (raw: unknown): string[] | undefined => {
          if (typeof raw !== 'string' || !raw.trim()) return undefined;
          try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) && parsed.length > 0 ? parsed.map(String) : undefined;
          } catch {
            return undefined;
          }
        };
        existingById.set(id, {
          id,
          studentId: String(row.student_id || ''),
          studentName: st?.fullName || existingById.get(id)?.studentName || 'Học sinh',
          centerClass: st?.centerClass || existingById.get(id)?.centerClass || '',
          subject: String(row.subject || 'Toán'),
          examType: String(row.exam_type || 'KIEM_TRA_15P') as ScoreRecord['examType'],
          score: Number(row.score ?? 0),
          maxScore: Number(row.max_score ?? 10),
          date: String(row.exam_date || ''),
          school: String(row.school || st?.school || ''),
          source: String(row.source || 'TEACHER') as ScoreRecord['source'],
          verified: Number(row.verified ?? 0) !== 0,
          aiSummary: row.ai_summary ? String(row.ai_summary) : undefined,
          strengths: parseArr(row.strengths_json),
          improvements: parseArr(row.improvements_json),
          imageUrl: row.image_url ? String(row.image_url) : undefined,
        });
      }
      state.scores = Array.from(existingById.values()).sort((a, b) =>
        String(b.date || '').localeCompare(String(a.date || '')),
      );
    }

    // 3. Overlay Tuition paid status updates
    const tuitionRows = (tuitionRes?.results || []) as Array<Record<string, unknown>>;
    if (tuitionRows.length > 0 && Array.isArray(state.tuition)) {
      const updatesById = new Map<string, Record<string, unknown>>();
      for (const row of tuitionRows) {
        const id = String(row.id || '');
        if (id) updatesById.set(id, row);
      }
      state.tuition = state.tuition.map((inv) => {
        const upd = updatesById.get(inv.id);
        if (!upd) return inv;
        const paidAmount = Math.max(inv.paidAmount || 0, Number(upd.paid_amount || 0));
        const status =
          paidAmount >= inv.totalAmount
            ? 'PAID'
            : (String(upd.status || inv.status) as TuitionRecord['status']);
        return {
          ...inv,
          paidAmount,
          status,
          paymentMethod: (upd.payment_method
            ? String(upd.payment_method)
            : inv.paymentMethod) as TuitionRecord['paymentMethod'],
          paidAt: upd.paid_at ? String(upd.paid_at) : inv.paidAt,
        };
      });
    }
  } catch {
    // Non-blocking: tables may not be migrated yet in fresh test mocks
  }
}
