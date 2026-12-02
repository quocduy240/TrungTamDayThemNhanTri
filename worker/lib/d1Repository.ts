// Phase 1: Clean Architecture Cloudflare D1 Direct SQL Repository with Indexing & Pagination
import type { AccessAuditLog, DatabaseState } from '../../src/types.ts';
import { ensureD1RelationalSchema } from './storage.ts';
import type { D1Database, PaginatedD1Result } from './types.ts';

let extendedSchemaReady = false;

/**
 * Creates high-selectivity B-tree indexes + immutable audit/job tables using single-line D1 SQL.
 */
export async function ensureD1ExtendedSchema(db: D1Database): Promise<void> {
  if (extendedSchemaReady) return;
  await ensureD1RelationalSchema(db);
  const statements = [
    'CREATE TABLE IF NOT EXISTS edge_audit_logs (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, actor_name TEXT NOT NULL, actor_role TEXT NOT NULL, action TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT, detail TEXT, ip_address TEXT)',
    'CREATE TABLE IF NOT EXISTS edge_jobs (id TEXT PRIMARY KEY, type TEXT NOT NULL, status TEXT NOT NULL, payload_json TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 3, result_summary TEXT, last_error TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT)',
    'CREATE INDEX IF NOT EXISTS idx_students_class_status ON students(center_class, status, grade)',
    'CREATE INDEX IF NOT EXISTS idx_students_name_code ON students(full_name, code)',
    'CREATE INDEX IF NOT EXISTS idx_tuition_status_month ON tuition_records(status, month_label, student_id)',
    'CREATE INDEX IF NOT EXISTS idx_attendance_date_class ON attendance_records(attendance_date, center_class, status)',
    'CREATE INDEX IF NOT EXISTS idx_scores_student_subject ON score_records(student_id, subject, exam_date)',
    'CREATE INDEX IF NOT EXISTS idx_edge_audit_created ON edge_audit_logs(created_at DESC, target_type)',
    'CREATE INDEX IF NOT EXISTS idx_edge_jobs_status ON edge_jobs(status, created_at DESC)',
  ];
  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Index or table already exists
    }
  }
  extendedSchemaReady = true;
}

export interface D1StudentQueryRow {
  id: string;
  code: string;
  fullName: string;
  grade: number;
  level: string;
  centerClass: string;
  school: string;
  homeroomTeacher: string;
  parentName: string;
  parentPhone: string;
  packageType: string;
  status: string;
}

export async function queryStudentsDirectD1(
  db: D1Database | undefined,
  fallbackState: DatabaseState,
  params: {
    search?: string;
    centerClass?: string;
    status?: string;
    grade?: number;
    page?: number;
    pageSize?: number;
  },
): Promise<PaginatedD1Result<D1StudentQueryRow>> {
  const started = Date.now();
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const search = String(params.search || '').trim();
  const centerClass = String(params.centerClass || '').trim();
  const status = String(params.status || '').trim();
  const grade = Number(params.grade || 0);

  if (db) {
    try {
      await ensureD1ExtendedSchema(db);
      const countAll = await db.prepare('SELECT COUNT(*) AS cnt FROM students').first<{ cnt: number }>();
      if (Number(countAll?.cnt || 0) > 0) {
        const where: string[] = [];
        const binds: unknown[] = [];

        if (search) {
          const like = `%${search}%`;
          where.push('(full_name LIKE ? OR code LIKE ? OR parent_name LIKE ? OR parent_phone LIKE ? OR school LIKE ?)');
          binds.push(like, like, like, like, like);
        }
        if (centerClass) {
          where.push('center_class = ?');
          binds.push(centerClass);
        }
        if (status) {
          where.push('status = ?');
          binds.push(status);
        }
        if (grade > 0) {
          where.push('grade = ?');
          binds.push(grade);
        }

        const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
        const totalRow = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM students ${whereClause}`)
          .bind(...binds)
          .first<{ cnt: number }>();
        const total = Number(totalRow?.cnt || 0);

        const rowsRes = await db
          .prepare(
            `SELECT id, code, full_name, grade, level, center_class, school, homeroom_teacher, parent_name, parent_phone, package_type, status FROM students ${whereClause} ORDER BY grade ASC, center_class ASC, full_name ASC LIMIT ? OFFSET ?`,
          )
          .bind(...binds, pageSize, offset)
          .all<Record<string, unknown>>();

        const items: D1StudentQueryRow[] = (rowsRes.results || []).map((r) => ({
          id: String(r.id || ''),
          code: String(r.code || ''),
          fullName: String(r.full_name || ''),
          grade: Number(r.grade || 0),
          level: String(r.level || 'CAP_2'),
          centerClass: String(r.center_class || ''),
          school: String(r.school || ''),
          homeroomTeacher: String(r.homeroom_teacher || ''),
          parentName: String(r.parent_name || ''),
          parentPhone: String(r.parent_phone || ''),
          packageType: String(r.package_type || 'ALL_IN_ONE'),
          status: String(r.status || 'ACTIVE'),
        }));

        return {
          items,
          total,
          page,
          pageSize,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
          source: 'D1_SQL',
          queryMs: Math.max(1, Date.now() - started),
        };
      }
    } catch {
      // Fall back to state array cleanly
    }
  }

  const lower = search.toLowerCase();
  const filtered = (fallbackState.students || []).filter((st) => {
    if (centerClass && st.centerClass !== centerClass) return false;
    if (status && st.status !== status) return false;
    if (grade > 0 && st.grade !== grade) return false;
    if (lower) {
      const hay = `${st.fullName} ${st.code} ${st.parentName} ${st.parentPhone} ${st.school}`.toLowerCase();
      if (!hay.includes(lower)) return false;
    }
    return true;
  });

  const sliced = filtered.slice(offset, offset + pageSize).map((st) => ({
    id: st.id,
    code: st.code,
    fullName: st.fullName,
    grade: st.grade,
    level: st.level,
    centerClass: st.centerClass,
    school: st.school,
    homeroomTeacher: st.homeroomTeacher,
    parentName: st.parentName,
    parentPhone: st.parentPhone,
    packageType: st.packageType,
    status: st.status,
  }));

  return {
    items: sliced,
    total: filtered.length,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    source: 'STATE_FALLBACK',
    queryMs: Math.max(1, Date.now() - started),
  };
}

export interface D1TuitionQueryRow {
  id: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  centerClass: string;
  monthLabel: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: string;
  paymentMethod: string;
  remindersSent: number;
}

export async function queryTuitionDirectD1(
  db: D1Database | undefined,
  fallbackState: DatabaseState,
  params: {
    status?: string;
    monthLabel?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  },
): Promise<PaginatedD1Result<D1TuitionQueryRow>> {
  const started = Date.now();
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const status = String(params.status || '').trim();
  const monthLabel = String(params.monthLabel || '').trim();
  const search = String(params.search || '').trim();

  if (db) {
    try {
      await ensureD1ExtendedSchema(db);
      const countAll = await db.prepare('SELECT COUNT(*) AS cnt FROM tuition_records').first<{ cnt: number }>();
      if (Number(countAll?.cnt || 0) > 0) {
        const where: string[] = [];
        const binds: unknown[] = [];

        if (status) {
          where.push('t.status = ?');
          binds.push(status);
        }
        if (monthLabel) {
          where.push('t.month_label = ?');
          binds.push(monthLabel);
        }
        if (search) {
          const like = `%${search}%`;
          where.push('(s.full_name LIKE ? OR s.code LIKE ? OR s.center_class LIKE ?)');
          binds.push(like, like, like);
        }

        const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
        const agg = await db
          .prepare(
            `SELECT COUNT(*) AS cnt, COALESCE(SUM(t.total_amount), 0) AS sum_total, COALESCE(SUM(t.paid_amount), 0) AS sum_paid FROM tuition_records t LEFT JOIN students s ON s.id = t.student_id ${whereClause}`,
          )
          .bind(...binds)
          .first<{ cnt: number; sum_total: number; sum_paid: number }>();

        const total = Number(agg?.cnt || 0);
        const rowsRes = await db
          .prepare(
            `SELECT t.id, t.student_id, COALESCE(s.full_name, t.student_id) AS student_name, COALESCE(s.code, '') AS student_code, COALESCE(s.center_class, '') AS center_class, t.month_label, t.total_amount, t.paid_amount, t.due_date, t.status, COALESCE(t.payment_method, '') AS payment_method, t.reminders_sent FROM tuition_records t LEFT JOIN students s ON s.id = t.student_id ${whereClause} ORDER BY t.due_date DESC, t.id DESC LIMIT ? OFFSET ?`,
          )
          .bind(...binds, pageSize, offset)
          .all<Record<string, unknown>>();

        const items: D1TuitionQueryRow[] = (rowsRes.results || []).map((r) => ({
          id: String(r.id || ''),
          studentId: String(r.student_id || ''),
          studentName: String(r.student_name || ''),
          studentCode: String(r.student_code || ''),
          centerClass: String(r.center_class || ''),
          monthLabel: String(r.month_label || ''),
          totalAmount: Number(r.total_amount || 0),
          paidAmount: Number(r.paid_amount || 0),
          dueDate: String(r.due_date || ''),
          status: String(r.status || 'DUE_SOON'),
          paymentMethod: String(r.payment_method || ''),
          remindersSent: Number(r.reminders_sent || 0),
        }));

        return {
          items,
          total,
          page,
          pageSize,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
          source: 'D1_SQL',
          queryMs: Math.max(1, Date.now() - started),
          summary: {
            totalExpected: Number(agg?.sum_total || 0),
            totalCollected: Number(agg?.sum_paid || 0),
            totalOutstanding: Math.max(0, Number(agg?.sum_total || 0) - Number(agg?.sum_paid || 0)),
          },
        };
      }
    } catch {
      // Fall back to state array
    }
  }

  const studentMap = new Map((fallbackState.students || []).map((s) => [s.id, s]));
  const lower = search.toLowerCase();
  const filtered = (fallbackState.tuition || []).filter((t) => {
    if (status && t.status !== status) return false;
    if (monthLabel && t.monthLabel !== monthLabel) return false;
    const st = studentMap.get(t.studentId);
    if (lower) {
      const hay = `${st?.fullName || ''} ${st?.code || ''} ${st?.centerClass || ''}`.toLowerCase();
      if (!hay.includes(lower)) return false;
    }
    return true;
  });

  const sumTotal = filtered.reduce((acc, r) => acc + Number(r.totalAmount || 0), 0);
  const sumPaid = filtered.reduce((acc, r) => acc + Number(r.paidAmount || 0), 0);
  const items = filtered.slice(offset, offset + pageSize).map((t) => {
    const st = studentMap.get(t.studentId);
    return {
      id: t.id,
      studentId: t.studentId,
      studentName: st?.fullName || t.studentId,
      studentCode: st?.code || '',
      centerClass: st?.centerClass || '',
      monthLabel: t.monthLabel,
      totalAmount: Number(t.totalAmount || 0),
      paidAmount: Number(t.paidAmount || 0),
      dueDate: t.dueDate,
      status: t.status,
      paymentMethod: t.paymentMethod || '',
      remindersSent: Number(t.remindersSent || 0),
    };
  });

  return {
    items,
    total: filtered.length,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    source: 'STATE_FALLBACK',
    queryMs: Math.max(1, Date.now() - started),
    summary: {
      totalExpected: sumTotal,
      totalCollected: sumPaid,
      totalOutstanding: Math.max(0, sumTotal - sumPaid),
    },
  };
}

export async function appendAuditLogD1(
  db: D1Database | undefined,
  entry: {
    actorName: string;
    actorRole: string;
    action: string;
    targetType: string;
    targetId?: string;
    detail?: string;
    ipAddress?: string;
  },
): Promise<void> {
  if (!db) return;
  try {
    await ensureD1ExtendedSchema(db);
    await db
      .prepare(
        'INSERT INTO edge_audit_logs (id, created_at, actor_name, actor_role, action, target_type, target_id, detail, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        `aud_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        new Date().toISOString(),
        entry.actorName.slice(0, 120),
        entry.actorRole.slice(0, 40),
        entry.action.slice(0, 120),
        entry.targetType.slice(0, 60),
        (entry.targetId || '').slice(0, 80),
        (entry.detail || '').slice(0, 400),
        (entry.ipAddress || '').slice(0, 64),
      )
      .run();
  } catch {
    // Non-blocking audit persistence
  }
}

export interface D1AuditLogRow {
  id: string;
  createdAt: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: string;
}

export async function queryAuditLogsDirectD1(
  db: D1Database | undefined,
  fallbackLogs: AccessAuditLog[],
  params: { page?: number; pageSize?: number; search?: string },
): Promise<PaginatedD1Result<D1AuditLogRow>> {
  const started = Date.now();
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const search = String(params.search || '').trim();

  if (db) {
    try {
      await ensureD1ExtendedSchema(db);
      const countAll = await db.prepare('SELECT COUNT(*) AS cnt FROM edge_audit_logs').first<{ cnt: number }>();
      if (Number(countAll?.cnt || 0) > 0) {
        const where = search ? 'WHERE actor_name LIKE ? OR action LIKE ? OR detail LIKE ?' : '';
        const like = `%${search}%`;
        const binds = search ? [like, like, like] : [];
        const totalRow = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM edge_audit_logs ${where}`)
          .bind(...binds)
          .first<{ cnt: number }>();
        const total = Number(totalRow?.cnt || 0);
        const rowsRes = await db
          .prepare(
            `SELECT id, created_at, actor_name, actor_role, action, target_type, target_id, detail FROM edge_audit_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
          )
          .bind(...binds, pageSize, offset)
          .all<Record<string, unknown>>();
        return {
          items: (rowsRes.results || []).map((r) => ({
            id: String(r.id || ''),
            createdAt: String(r.created_at || ''),
            actorName: String(r.actor_name || ''),
            actorRole: String(r.actor_role || ''),
            action: String(r.action || ''),
            targetType: String(r.target_type || ''),
            targetId: String(r.target_id || ''),
            detail: String(r.detail || ''),
          })),
          total,
          page,
          pageSize,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
          source: 'D1_SQL',
          queryMs: Math.max(1, Date.now() - started),
        };
      }
    } catch {
      // Fallback
    }
  }

  const lower = search.toLowerCase();
  const filtered = (fallbackLogs || []).filter((l) => {
    if (!lower) return true;
    return `${l.actorEmail} ${l.action} ${l.detail}`.toLowerCase().includes(lower);
  });
  return {
    items: filtered.slice(offset, offset + pageSize).map((l) => ({
      id: l.id,
      createdAt: l.createdAt,
      actorName: l.actorEmail,
      actorRole: l.actorRole,
      action: l.action,
      targetType: l.target || 'SYSTEM',
      targetId: l.id,
      detail: l.detail,
    })),
    total: filtered.length,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    source: 'STATE_FALLBACK',
    queryMs: Math.max(1, Date.now() - started),
  };
}
