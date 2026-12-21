import type { AuthUser, DatabaseState, UserRole } from '../../src/types.ts';
import type { WorkerEnv } from './types.ts';
import { getSessionSecret } from './security.ts';
import { listStudentRecitationLogs } from './pocketCheckinRoutes.ts';
import { getWeeklyPracticeSummary } from './practiceArenaRoutes.ts';
import { issueWeeklyDigestToken } from './parentDigestRoutes.ts';
import { canUserAccessStudent } from '../../src/lib/unifiedSyncEngine.ts';
import {
  computeProgressCardSummaryFromState,
  parsePeriodDateRange,
  sanitizePeriodKey,
  sanitizeProgressCardTheme,
  type ProgressCardDispatchRecord,
} from '../../src/lib/progressCardFormatter.ts';

export interface ProgressCardRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: <T = Record<string, unknown>>() => Promise<T>;
  json: (data: unknown, status?: number) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
}

const SUMMARY_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER', 'PARENT'];
const STAFF_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];
const ALLOWED_CHANNELS = ['ZALO_MANUAL', 'ZALO_OA', 'PARENT_SELF_DOWNLOAD'];

let progressCardSchemaCheckedInIsolate = false;

export async function ensureProgressCardSchema(db: WorkerEnv['DB']): Promise<boolean> {
  if (!db) return false;
  if (progressCardSchemaCheckedInIsolate) return true;
  try {
    await db.batch([
      db.prepare(
        "CREATE TABLE IF NOT EXISTS progress_card_dispatches (id TEXT PRIMARY KEY, student_id TEXT NOT NULL, period_key TEXT NOT NULL, theme_id TEXT NOT NULL DEFAULT 'NHANTRI_NAVY', custom_note TEXT NOT NULL DEFAULT '', channel TEXT NOT NULL DEFAULT 'ZALO_MANUAL', sent_by TEXT NOT NULL DEFAULT '', sent_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(student_id, period_key))",
      ),
      db.prepare(
        'CREATE INDEX IF NOT EXISTS idx_progress_card_period ON progress_card_dispatches (period_key, sent_at DESC)',
      ),
    ]);
    progressCardSchemaCheckedInIsolate = true;
    return true;
  } catch {
    return false;
  }
}

function mapDispatchRow(row: Record<string, unknown>): ProgressCardDispatchRecord {
  return {
    id: String(row.id || ''),
    studentId: String(row.student_id || ''),
    periodKey: sanitizePeriodKey(row.period_key),
    themeId: sanitizeProgressCardTheme(row.theme_id),
    customNote: String(row.custom_note || ''),
    channel: String(row.channel || 'ZALO_MANUAL'),
    sentBy: String(row.sent_by || ''),
    sentAt: String(row.sent_at || ''),
  };
}

function generateDispatchId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `pcd_${hex}`;
}

export async function handleProgressCardRoutes(
  context: ProgressCardRouteContext,
): Promise<Response | null> {
  const { request, method, pathname, url, env, user, requireRole, readJson, json, loadState } =
    context;
  if (!pathname.startsWith('/api/v1/progress-cards')) return null;

  if (method === 'GET' && pathname === '/api/v1/progress-cards/summary') {
    const denied = requireRole(SUMMARY_ROLES);
    if (denied) return denied;

    const studentId = String(url.searchParams.get('studentId') || '').trim().slice(0, 64);
    if (!studentId) {
      return json({ error: 'Thiếu mã học sinh (studentId).' }, 400);
    }

    const dbState = await loadState(env);
    const student = (dbState.students || []).find((s) => s.id === studentId);
    if (!student) {
      return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    }

    if (user?.role === 'PARENT') {
      const userEmail = String(user.email || '').trim().toLowerCase();
      const emailLinked =
        Boolean(userEmail) &&
        (student.parentEmails || []).some((em) => String(em || '').trim().toLowerCase() === userEmail);
      if (!canUserAccessStudent(user, student.id) && !emailLinked) {
        return json({ error: 'Phụ huynh chỉ được xem thẻ báo cáo của con em đã liên kết.' }, 403);
      }
    }

    const periodKey = sanitizePeriodKey(url.searchParams.get('periodKey'));
    const range = parsePeriodDateRange(periodKey);
    await ensureProgressCardSchema(env.DB);

    const [recitations, practiceSummary, dispatchRow, issued] = await Promise.all([
      listStudentRecitationLogs(env.DB, student.id, 30),
      getWeeklyPracticeSummary(env.DB, student.id, range.daysWindow),
      env.DB
        ? env.DB.prepare(
            'SELECT id, student_id, period_key, theme_id, custom_note, channel, sent_by, sent_at FROM progress_card_dispatches WHERE student_id = ? AND period_key = ? LIMIT 1',
          )
            .bind(student.id, periodKey)
            .first<Record<string, unknown>>()
        : Promise.resolve(null),
      issueWeeklyDigestToken(student.id, getSessionSecret(env)),
    ]);

    const reqOrigin = new URL(request.url).origin;
    const baseOrigin =
      reqOrigin.includes('localhost') || reqOrigin.includes('127.0.0.1')
        ? reqOrigin
        : 'https://daythemnhantri.com';
    const digestUrl = `${baseOrigin}/so-lien-lac/${issued.token}`;

    const summary = computeProgressCardSummaryFromState({
      db: dbState,
      student,
      periodKey,
      recitations,
      practiceSummary,
      digestUrl,
      dispatch: dispatchRow ? mapDispatchRow(dispatchRow) : null,
    });

    return json({ ok: true, summary });
  }

  if (method === 'GET' && pathname === '/api/v1/progress-cards/dispatches') {
    const denied = requireRole(STAFF_ROLES);
    if (denied) return denied;

    const periodKey = sanitizePeriodKey(url.searchParams.get('periodKey'));
    if (!env.DB) {
      return json({ ok: true, periodKey, dispatches: [] });
    }
    await ensureProgressCardSchema(env.DB);
    const res = await env.DB.prepare(
      'SELECT id, student_id, period_key, theme_id, custom_note, channel, sent_by, sent_at FROM progress_card_dispatches WHERE period_key = ? ORDER BY sent_at DESC LIMIT 500',
    )
      .bind(periodKey)
      .all<Record<string, unknown>>();
    const dispatches = (res.results || []).map(mapDispatchRow);
    return json({ ok: true, periodKey, dispatches });
  }

  if (method === 'POST' && pathname === '/api/v1/progress-cards/dispatches') {
    const denied = requireRole(STAFF_ROLES);
    if (denied) return denied;

    const body = await readJson<Record<string, unknown>>();
    const studentId = String(body.studentId || '').trim().slice(0, 64);
    if (!studentId) {
      return json({ error: 'Thiếu mã học sinh (studentId).' }, 400);
    }

    const dbState = await loadState(env);
    const student = (dbState.students || []).find((s) => s.id === studentId);
    if (!student) {
      return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    }

    const periodKey = sanitizePeriodKey(body.periodKey);
    const themeId = sanitizeProgressCardTheme(body.themeId);
    const customNote = String(body.customNote || '').trim().slice(0, 400);
    const rawChannel = String(body.channel || 'ZALO_MANUAL').trim().toUpperCase();
    const channel = ALLOWED_CHANNELS.includes(rawChannel) ? rawChannel : 'ZALO_MANUAL';
    const sentBy = String(user?.name || user?.email || 'GVCN').trim().slice(0, 100);
    const sentAt = new Date().toISOString();
    const id = generateDispatchId();

    if (!env.DB) {
      return json({
        ok: true,
        dispatch: { id, studentId, periodKey, themeId, customNote, channel, sentBy, sentAt },
      });
    }

    await ensureProgressCardSchema(env.DB);
    await env.DB.prepare(
      'INSERT INTO progress_card_dispatches (id, student_id, period_key, theme_id, custom_note, channel, sent_by, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(student_id, period_key) DO UPDATE SET theme_id = excluded.theme_id, custom_note = excluded.custom_note, channel = excluded.channel, sent_by = excluded.sent_by, sent_at = excluded.sent_at',
    )
      .bind(id, studentId, periodKey, themeId, customNote, channel, sentBy, sentAt)
      .run();

    const saved = await env.DB.prepare(
      'SELECT id, student_id, period_key, theme_id, custom_note, channel, sent_by, sent_at FROM progress_card_dispatches WHERE student_id = ? AND period_key = ? LIMIT 1',
    )
      .bind(studentId, periodKey)
      .first<Record<string, unknown>>();

    return json({
      ok: true,
      dispatch: saved
        ? mapDispatchRow(saved)
        : { id, studentId, periodKey, themeId, customNote, channel, sentBy, sentAt },
    });
  }

  return null;
}
