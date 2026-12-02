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

export async function recordMediaAssetD1(
  db: D1Database | undefined,
  asset: {
    r2Key: string;
    url: string;
    category: string;
    mimeType: string;
    sizeBytes: number;
    uploadedBy?: string;
    studentId?: string;
  },
): Promise<void> {
  if (!db) return;
  try {
    await ensureD1ExtendedSchema(db);
    await db
      .prepare(
        'INSERT OR REPLACE INTO media_assets (id, r2_key, url, category, mime_type, size_bytes, uploaded_by, student_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        `med_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        asset.r2Key,
        asset.url,
        asset.category.slice(0, 40),
        asset.mimeType.slice(0, 60),
        Math.max(0, Math.round(asset.sizeBytes || 0)),
        (asset.uploadedBy || 'system').slice(0, 100),
        (asset.studentId || '').slice(0, 80) || null,
        new Date().toISOString(),
      )
      .run();
  } catch {
    // Non-blocking metadata indexing
  }
}

export interface D1PendingScoreRow {
  id: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  subject: string;
  examType: string;
  score: number;
  date: string;
  imageUrl?: string;
  aiSummary?: string;
}

export async function queryPendingScoresDirectD1(
  db: D1Database | undefined,
  fallbackState: DatabaseState,
  params: { centerClass?: string; subject?: string; page?: number; pageSize?: number },
): Promise<PaginatedD1Result<D1PendingScoreRow>> {
  const started = Date.now();
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize || 25)));
  const offset = (page - 1) * pageSize;
  const centerClass = String(params.centerClass || '').trim();
  const subject = String(params.subject || '').trim();

  if (db) {
    try {
      await ensureD1ExtendedSchema(db);
      const countAll = await db.prepare('SELECT COUNT(*) AS cnt FROM score_records').first<{ cnt: number }>();
      if (Number(countAll?.cnt || 0) > 0) {
        const where: string[] = ['sc.verified = 0'];
        const binds: unknown[] = [];
        if (centerClass) {
          where.push('s.center_class = ?');
          binds.push(centerClass);
        }
        if (subject) {
          where.push('sc.subject = ?');
          binds.push(subject);
        }
        const whereClause = `WHERE ${where.join(' AND ')}`;
        const totalRow = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM score_records sc LEFT JOIN students s ON s.id = sc.student_id ${whereClause}`)
          .bind(...binds)
          .first<{ cnt: number }>();
        const total = Number(totalRow?.cnt || 0);
        const rowsRes = await db
          .prepare(
            `SELECT sc.id, sc.student_id, COALESCE(s.full_name, sc.student_id) AS student_name, COALESCE(s.center_class, '') AS center_class, sc.subject, sc.exam_type, sc.score, sc.exam_date, sc.image_url, sc.ai_summary FROM score_records sc LEFT JOIN students s ON s.id = sc.student_id ${whereClause} ORDER BY sc.exam_date DESC LIMIT ? OFFSET ?`,
          )
          .bind(...binds, pageSize, offset)
          .all<Record<string, unknown>>();
        return {
          items: (rowsRes.results || []).map((r) => ({
            id: String(r.id || ''),
            studentId: String(r.student_id || ''),
            studentName: String(r.student_name || ''),
            centerClass: String(r.center_class || ''),
            subject: String(r.subject || ''),
            examType: String(r.exam_type || ''),
            score: Number(r.score || 0),
            date: String(r.exam_date || ''),
            imageUrl: r.image_url ? String(r.image_url) : undefined,
            aiSummary: r.ai_summary ? String(r.ai_summary) : undefined,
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
      // Fallback cleanly
    }
  }

  const filtered = (fallbackState.scores || []).filter((sc) => {
    if (sc.verified && sc.verificationStatus !== 'PENDING_VERIFY' && sc.verificationStatus !== 'FLAGGED') {
      return false;
    }
    if (centerClass && sc.centerClass !== centerClass) return false;
    if (subject && sc.subject !== subject) return false;
    return true;
  });
  return {
    items: filtered.slice(offset, offset + pageSize).map((sc) => ({
      id: sc.id,
      studentId: sc.studentId,
      studentName: sc.studentName,
      centerClass: sc.centerClass,
      subject: sc.subject,
      examType: sc.examType,
      score: sc.score,
      date: sc.date,
      imageUrl: sc.imageUrl,
      aiSummary: sc.aiSummary,
    })),
    total: filtered.length,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    source: 'STATE_FALLBACK',
    queryMs: Math.max(1, Date.now() - started),
  };
}

export async function queryTimetableDirectD1(
  db: D1Database | undefined,
  fallbackState: DatabaseState,
  params: { centerClass?: string; teacherId?: string; day?: string },
): Promise<{
  items: Array<{
    id: string;
    day: string;
    period: string;
    shift: string;
    timeRange: string;
    centerClass: string;
    subject: string;
    teacherId: string;
    teacherName: string;
    room: string;
    slotType: string;
    status: string;
  }>;
  source: 'D1_SQL' | 'STATE_FALLBACK';
  queryMs: number;
}> {
  const started = Date.now();
  const centerClass = String(params.centerClass || '').trim();
  const teacherId = String(params.teacherId || '').trim();
  const day = String(params.day || '').trim();

  if (db) {
    try {
      await ensureD1ExtendedSchema(db);
      const countAll = await db.prepare('SELECT COUNT(*) AS cnt FROM timetable_slots').first<{ cnt: number }>();
      if (Number(countAll?.cnt || 0) > 0) {
        const where: string[] = [];
        const binds: unknown[] = [];
        if (centerClass) {
          where.push('center_class = ?');
          binds.push(centerClass);
        }
        if (teacherId) {
          where.push('teacher_id = ?');
          binds.push(teacherId);
        }
        if (day) {
          where.push('day = ?');
          binds.push(day);
        }
        const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
        const rowsRes = await db
          .prepare(
            `SELECT id, day, period, shift, time_range, center_class, subject, teacher_id, teacher_name, room, slot_type, status FROM timetable_slots ${whereClause} ORDER BY day ASC, period ASC, shift ASC LIMIT 200`,
          )
          .bind(...binds)
          .all<Record<string, unknown>>();
        return {
          items: (rowsRes.results || []).map((r) => ({
            id: String(r.id || ''),
            day: String(r.day || ''),
            period: String(r.period || ''),
            shift: String(r.shift || ''),
            timeRange: String(r.time_range || ''),
            centerClass: String(r.center_class || ''),
            subject: String(r.subject || ''),
            teacherId: String(r.teacher_id || ''),
            teacherName: String(r.teacher_name || ''),
            room: String(r.room || ''),
            slotType: String(r.slot_type || 'MAIN'),
            status: String(r.status || 'SCHEDULED'),
          })),
          source: 'D1_SQL',
          queryMs: Math.max(1, Date.now() - started),
        };
      }
    } catch {
      // Fallback cleanly
    }
  }

  const filtered = (fallbackState.timetable || []).filter((sl) => {
    if (centerClass && sl.centerClass !== centerClass) return false;
    if (teacherId && sl.teacherId !== teacherId) return false;
    if (day && sl.day !== day) return false;
    return true;
  });
  return {
    items: filtered.map((sl) => ({
      id: sl.id,
      day: sl.day,
      period: sl.period,
      shift: sl.shift,
      timeRange: sl.timeRange,
      centerClass: sl.centerClass,
      subject: sl.subject,
      teacherId: sl.teacherId,
      teacherName: sl.teacherName,
      room: sl.room,
      slotType: sl.slotType,
      status: sl.status,
    })),
    source: 'STATE_FALLBACK',
    queryMs: Math.max(1, Date.now() - started),
  };
}

