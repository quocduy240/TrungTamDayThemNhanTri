import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import type { AuthUser, DatabaseState, UserRole } from '../src/types.ts';
import { canUserAccessStudent } from '../src/lib/unifiedSyncEngine.ts';
import type { DailyRecitationLogRecord, RecitationStatus } from '../worker/lib/pocketCheckinRoutes.ts';
import {
  buildWeeklyDigestPayload,
  buildWeeklyZaloShareText,
} from '../worker/lib/parentDigestRoutes.ts';
import { getLocalWeeklyPracticeSummary } from './phase4Routes.ts';

const RECITATION_FILE_PATH = path.resolve(process.cwd(), 'data', 'daily-recitation-logs.json');
const DIGEST_TTL_MS = 14 * 24 * 60 * 60 * 1000;
let localFallbackDigestSecret: string | null = null;

function getLocalDigestSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (!localFallbackDigestSecret) {
    localFallbackDigestSecret = crypto.randomBytes(32).toString('hex');
  }
  return localFallbackDigestSecret;
}

function readLocalRecitations(): DailyRecitationLogRecord[] {
  try {
    if (!fs.existsSync(RECITATION_FILE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(RECITATION_FILE_PATH, 'utf8'));
    return Array.isArray(parsed) ? (parsed as DailyRecitationLogRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRecitations(logs: DailyRecitationLogRecord[]): void {
  const dir = path.dirname(RECITATION_FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${RECITATION_FILE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(logs.slice(0, 1000), null, 2), 'utf8');
  fs.renameSync(tmpPath, RECITATION_FILE_PATH);
}

function signLocalDigest(payloadB64: string, secret: string): string {
  return crypto
    .createHmac('sha256', `nhantri-weekly-digest:${secret}`)
    .update(payloadB64)
    .digest('base64url');
}

export function issueLocalDigestToken(studentId: string): { token: string; expiresAt: string } {
  const exp = Date.now() + DIGEST_TTL_MS;
  const payloadB64 = Buffer.from(JSON.stringify({ sid: studentId, exp }), 'utf8').toString('base64url');
  const sig = signLocalDigest(payloadB64, getLocalDigestSecret());
  return {
    token: `${payloadB64}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

function verifyLocalDigestToken(
  token: string,
): { ok: true; studentId: string; exp: number } | { ok: false; error: string } {
  const clean = String(token || '').trim();
  const dotIdx = clean.indexOf('.');
  if (dotIdx <= 0 || dotIdx === clean.length - 1) {
    return { ok: false, error: 'Đường dẫn Sổ liên lạc không hợp lệ.' };
  }
  const payloadB64 = clean.slice(0, dotIdx);
  const providedSig = clean.slice(dotIdx + 1);
  const expectedSig = signLocalDigest(payloadB64, getLocalDigestSecret());
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Mã xác thực Sổ liên lạc không hợp lệ.' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sid?: unknown;
      exp?: unknown;
    };
    const sid = String(parsed.sid || '').trim();
    const exp = Number(parsed.exp || 0);
    if (!sid || !Number.isFinite(exp)) {
      return { ok: false, error: 'Liên kết Sổ liên lạc thiếu thông tin học sinh.' };
    }
    if (Date.now() > exp) {
      return { ok: false, error: 'Liên kết Sổ liên lạc tuần này đã hết hạn 14 ngày.' };
    }
    return { ok: true, studentId: sid, exp };
  } catch {
    return { ok: false, error: 'Không thể giải mã liên kết Sổ liên lạc.' };
  }
}

export function registerPhase3RetentionRoutes(params: {
  app: express.Express;
  loadDb: () => DatabaseState;
  requireAuth: (roles?: UserRole[]) => express.RequestHandler;
  isRateLimited: (ip: string, key: string, maxRequests: number, windowMs: number) => boolean;
}): void {
  const { app, loadDb, requireAuth, isRateLimited } = params;

  app.get('/api/v1/pocket-checkin', requireAuth(['TEACHER', 'MANAGER']), (req, res) => {
    const db = loadDb();
    const activeStudents = (db.students || []).filter((s) => s.status === 'ACTIVE');
    const classes = Array.from(
      new Set(activeStudents.map((s) => String(s.centerClass || '').trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b, 'vi'));

    const requestedClass = typeof req.query.centerClass === 'string' ? req.query.centerClass.trim() : '';
    const selectedClass = requestedClass || classes[0] || '';
    const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const sessionDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);

    const students = activeStudents
      .filter((s) => !selectedClass || s.centerClass === selectedClass)
      .map((s) => ({
        id: s.id,
        code: s.code,
        fullName: s.fullName,
        centerClass: s.centerClass,
        grade: s.grade,
        school: s.school,
        parentName: s.parentName,
      }));

    const logs = readLocalRecitations().filter(
      (l) => l.sessionDate === sessionDate && (!selectedClass || l.centerClass === selectedClass),
    );

    res.json({ ok: true, sessionDate, selectedClass, classes, students, logs });
  });

  app.post('/api/v1/pocket-checkin', requireAuth(['TEACHER', 'MANAGER']), (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const studentId = String(b.studentId || '').trim().slice(0, 64);
    if (!studentId) {
      res.status(400).json({ error: 'Thiếu mã định danh học sinh (studentId).' });
      return;
    }
    const db = loadDb();
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Không tìm thấy học sinh trong hệ thống.' });
      return;
    }

    const rawDate = String(b.sessionDate || '').trim();
    const sessionDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const rawStatus = String(b.status || '').trim().toUpperCase();
    const status: RecitationStatus =
      rawStatus === 'NEED_HELP' || rawStatus === 'MISSING_HW' ? rawStatus : 'GOOD';
    const tags = Array.isArray(b.tags)
      ? b.tags
          .map((t) => String(t || '').trim().slice(0, 48))
          .filter(Boolean)
          .slice(0, 6)
      : [];
    const note = String(b.note || '').trim().slice(0, 240);
    const authUser = (req as express.Request & { user?: AuthUser }).user;
    const nowIso = new Date().toISOString();
    const id = `rec_${student.id}_${sessionDate}`;

    const record: DailyRecitationLogRecord = {
      id,
      studentId: student.id,
      studentCode: student.code || '',
      centerClass: student.centerClass || '',
      sessionDate,
      teacherId: authUser?.id || '',
      teacherName: authUser?.name || 'Giáo viên Trả bài',
      status,
      tags,
      note,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const all = readLocalRecitations();
    const idx = all.findIndex((r) => r.id === id);
    if (idx >= 0) {
      all[idx] = { ...record, createdAt: all[idx].createdAt };
    } else {
      all.unshift(record);
    }
    writeLocalRecitations(all);
    res.status(201).json({ ok: true, log: record });
  });

  app.post('/api/v1/digest/issue', requireAuth(['TEACHER', 'MANAGER', 'PARENT']), (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const studentId = String(b.studentId || '').trim().slice(0, 64);
    if (!studentId) {
      res.status(400).json({ error: 'Thiếu mã học sinh (studentId).' });
      return;
    }
    const db = loadDb();
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
    const authUser = (req as express.Request & { user?: AuthUser }).user;
    if (authUser?.role === 'PARENT' && !canUserAccessStudent(authUser, student.id)) {
      res.status(403).json({ error: 'Phụ huynh chỉ được tạo Sổ liên lạc cho con em đã liên kết.' });
      return;
    }

    const issued = issueLocalDigestToken(student.id);
    const origin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const digestPath = `/so-lien-lac/${issued.token}`;
    const url = `${origin}${digestPath}`;
    const studentLogs = readLocalRecitations()
      .filter((r) => r.studentId === student.id)
      .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));

    res.json({
      ok: true,
      token: issued.token,
      path: digestPath,
      url,
      expiresAt: issued.expiresAt,
      zaloText: buildWeeklyZaloShareText(student, url, studentLogs[0]),
    });
  });

  app.get('/api/v1/public/digest/:token', (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'local');
    if (isRateLimited(clientIp, 'public-digest', 30, 60_000)) {
      res.status(429).json({ error: 'Bạn truy cập hơi nhanh. Vui lòng thử lại sau ít giây.' });
      return;
    }
    const verified = verifyLocalDigestToken(String(req.params.token || ''));
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }
    const db = loadDb();
    const student = (db.students || []).find((s) => s.id === verified.studentId);
    if (!student) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh cho Sổ liên lạc này.' });
      return;
    }
    const studentLogs = readLocalRecitations()
      .filter((r) => r.studentId === student.id)
      .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
    const practiceSummary = getLocalWeeklyPracticeSummary(student.id, 7);
    const payload = buildWeeklyDigestPayload(
      db,
      student,
      studentLogs,
      new Date(verified.exp).toISOString(),
      practiceSummary,
    );
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.json(payload);
  });
}
