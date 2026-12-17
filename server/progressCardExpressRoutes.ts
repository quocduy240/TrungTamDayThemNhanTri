import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import type { AuthUser, DatabaseState, UserRole } from '../src/types.ts';
import type { DailyRecitationLogRecord } from '../worker/lib/pocketCheckinRoutes.ts';
import { canUserAccessStudent } from '../src/lib/unifiedSyncEngine.ts';
import {
  computeProgressCardSummaryFromState,
  parsePeriodDateRange,
  sanitizePeriodKey,
  sanitizeProgressCardTheme,
  type ProgressCardDispatchRecord,
} from '../src/lib/progressCardFormatter.ts';
import { issueLocalDigestToken } from './phase3RetentionRoutes.ts';
import { getLocalWeeklyPracticeSummary } from './phase4Routes.ts';

type AuthedRequest = express.Request & { user?: AuthUser };

const DISPATCH_FILE_PATH = path.resolve(process.cwd(), 'data', 'progress-card-dispatches.json');
const RECITATION_FILE_PATH = path.resolve(process.cwd(), 'data', 'daily-recitation-logs.json');
const SUMMARY_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER', 'PARENT'];
const STAFF_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'];
const ALLOWED_CHANNELS = ['ZALO_MANUAL', 'ZALO_OA', 'PARENT_SELF_DOWNLOAD'];

function readLocalDispatches(): ProgressCardDispatchRecord[] {
  try {
    if (!fs.existsSync(DISPATCH_FILE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(DISPATCH_FILE_PATH, 'utf8'));
    return Array.isArray(parsed) ? (parsed as ProgressCardDispatchRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalDispatches(records: ProgressCardDispatchRecord[]): void {
  const dir = path.dirname(DISPATCH_FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${DISPATCH_FILE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records.slice(0, 2000), null, 2), 'utf8');
  fs.renameSync(tmp, DISPATCH_FILE_PATH);
}

function readLocalRecitationsForStudent(studentId: string): DailyRecitationLogRecord[] {
  try {
    if (!fs.existsSync(RECITATION_FILE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(RECITATION_FILE_PATH, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return (parsed as DailyRecitationLogRecord[])
      .filter((r) => r.studentId === studentId)
      .sort((a, b) => String(b.sessionDate || '').localeCompare(String(a.sessionDate || '')))
      .slice(0, 30);
  } catch {
    return [];
  }
}

export function registerProgressCardExpressRoutes(deps: {
  app: express.Express;
  loadDb: () => DatabaseState;
  requireAuth: (allowed?: UserRole[]) => express.RequestHandler;
}): void {
  const { app, loadDb, requireAuth } = deps;

  app.get('/api/v1/progress-cards/summary', requireAuth(SUMMARY_ROLES), (req: AuthedRequest, res) => {
    const studentId = String(req.query.studentId || '').trim().slice(0, 64);
    if (!studentId) {
      res.status(400).json({ error: 'Thiếu mã học sinh (studentId).' });
      return;
    }

    const dbState = loadDb();
    const student = (dbState.students || []).find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
      return;
    }

    if (req.user?.role === 'PARENT') {
      const userEmail = String(req.user.email || '').trim().toLowerCase();
      const emailLinked =
        Boolean(userEmail) &&
        (student.parentEmails || []).some((em) => String(em || '').trim().toLowerCase() === userEmail);
      if (!canUserAccessStudent(req.user, student.id) && !emailLinked) {
        res.status(403).json({ error: 'Phụ huynh chỉ được xem thẻ báo cáo của con em đã liên kết.' });
        return;
      }
    }

    const periodKey = sanitizePeriodKey(req.query.periodKey);
    const range = parsePeriodDateRange(periodKey);
    const recitations = readLocalRecitationsForStudent(student.id);
    const practiceSummary = getLocalWeeklyPracticeSummary(student.id, range.daysWindow);
    const dispatches = readLocalDispatches();
    const existingDispatch =
      dispatches.find((d) => d.studentId === student.id && d.periodKey === periodKey) || null;
    const issued = issueLocalDigestToken(student.id);
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers.host || 'localhost:3000';
    const digestUrl = `${proto}://${host}/so-lien-lac/${issued.token}`;

    const summary = computeProgressCardSummaryFromState({
      db: dbState,
      student,
      periodKey,
      recitations,
      practiceSummary,
      digestUrl,
      dispatch: existingDispatch,
    });

    res.json({ ok: true, summary });
  });

  app.get('/api/v1/progress-cards/dispatches', requireAuth(STAFF_ROLES), (req, res) => {
    const periodKey = sanitizePeriodKey(req.query.periodKey);
    const dispatches = readLocalDispatches()
      .filter((d) => d.periodKey === periodKey)
      .sort((a, b) => String(b.sentAt || '').localeCompare(String(a.sentAt || '')));
    res.json({ ok: true, periodKey, dispatches });
  });

  app.post('/api/v1/progress-cards/dispatches', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const studentId = String(body.studentId || '').trim().slice(0, 64);
    if (!studentId) {
      res.status(400).json({ error: 'Thiếu mã học sinh (studentId).' });
      return;
    }

    const dbState = loadDb();
    const student = (dbState.students || []).find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
      return;
    }

    const periodKey = sanitizePeriodKey(body.periodKey);
    const themeId = sanitizeProgressCardTheme(body.themeId);
    const customNote = String(body.customNote || '').trim().slice(0, 400);
    const rawChannel = String(body.channel || 'ZALO_MANUAL').trim().toUpperCase();
    const channel = ALLOWED_CHANNELS.includes(rawChannel) ? rawChannel : 'ZALO_MANUAL';
    const sentBy = String(req.user?.name || req.user?.email || 'GVCN').trim().slice(0, 100);
    const sentAt = new Date().toISOString();

    const list = readLocalDispatches();
    const existingIdx = list.findIndex((d) => d.studentId === studentId && d.periodKey === periodKey);
    const record: ProgressCardDispatchRecord = {
      id: existingIdx >= 0 ? list[existingIdx].id : `pcd_${crypto.randomBytes(6).toString('hex')}`,
      studentId,
      periodKey,
      themeId,
      customNote,
      channel,
      sentBy,
      sentAt,
    };

    if (existingIdx >= 0) {
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }
    writeLocalDispatches(list);

    res.json({ ok: true, dispatch: record });
  });
}
