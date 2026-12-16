import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import type { AuthUser, DatabaseState, UserRole } from '../src/types.ts';
import { reconcileBankTransactions } from '../src/lib/lifecycleEngine.ts';
import { canUserAccessStudent } from '../src/lib/unifiedSyncEngine.ts';
import {
  extractWebhookSecretFromHeaders,
  parseBankWebhookTransactions,
  type TuitionBankTxRecord,
} from '../worker/lib/tuitionWebhookRoutes.ts';
import {
  summarizePracticeAttempts,
  type PracticeAttemptRecord,
  type WeeklyPracticeDigestSummary,
} from '../worker/lib/practiceArenaRoutes.ts';
import {
  computeCroFunnelAnalytics,
  type AnalyticsAttributionRow,
  type AnalyticsLeadRow,
} from '../worker/lib/leadsAnalyticsRoutes.ts';

const BANK_TX_FILE_PATH = path.resolve(process.cwd(), 'data', 'tuition-bank-transactions.json');
const PRACTICE_FILE_PATH = path.resolve(process.cwd(), 'data', 'student-practice-attempts.json');
const UNIFIED_LEADS_FILE_PATH = path.resolve(process.cwd(), 'data', 'unified-leads.json');
const LEAD_ATTRS_FILE_PATH = path.resolve(process.cwd(), 'data', 'lead-attributions.json');
const localInvoiceLocks = new Map<string, number>();

function readLocalPracticeAttempts(): PracticeAttemptRecord[] {
  try {
    if (!fs.existsSync(PRACTICE_FILE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(PRACTICE_FILE_PATH, 'utf8'));
    return Array.isArray(parsed) ? (parsed as PracticeAttemptRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalPracticeAttempts(records: PracticeAttemptRecord[]): void {
  const dir = path.dirname(PRACTICE_FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${PRACTICE_FILE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records.slice(0, 2000), null, 2), 'utf8');
  fs.renameSync(tmp, PRACTICE_FILE_PATH);
}

export function getLocalWeeklyPracticeSummary(
  studentId: string,
  daysWindow = 7,
): WeeklyPracticeDigestSummary {
  const studentAttempts = readLocalPracticeAttempts().filter((a) => a.studentId === studentId);
  return summarizePracticeAttempts(studentAttempts, daysWindow);
}

function readLocalBankTxs(): TuitionBankTxRecord[] {
  try {
    if (!fs.existsSync(BANK_TX_FILE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(BANK_TX_FILE_PATH, 'utf8'));
    return Array.isArray(parsed) ? (parsed as TuitionBankTxRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalBankTxs(records: TuitionBankTxRecord[]): void {
  const dir = path.dirname(BANK_TX_FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${BANK_TX_FILE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records.slice(0, 1000), null, 2), 'utf8');
  fs.renameSync(tmp, BANK_TX_FILE_PATH);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function acquireLocalLock(key: string): boolean {
  const now = Date.now();
  const existing = localInvoiceLocks.get(key);
  if (existing && existing > now) return false;
  localInvoiceLocks.set(key, now + 15_000);
  return true;
}

function releaseLocalLock(key: string): void {
  localInvoiceLocks.delete(key);
}

export function registerPhase4Routes(params: {
  app: express.Express;
  loadDb: () => DatabaseState;
  saveDb: (db: DatabaseState) => void;
  requireAuth: (roles?: UserRole[]) => express.RequestHandler;
  isRateLimited: (ip: string, key: string, maxRequests: number, windowMs: number) => boolean;
}): void {
  const { app, loadDb, saveDb, requireAuth, isRateLimited } = params;

  app.get('/api/v1/tuition/bank-transactions', requireAuth(['MANAGER']), (req, res) => {
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 40)));
    let items = readLocalBankTxs();
    if (statusFilter && ['MATCHED', 'PARTIAL', 'UNMATCHED'].includes(statusFilter)) {
      items = items.filter((item) => item.matchedStatus === statusFilter);
    }
    res.json({
      ok: true,
      transactions: items.slice(0, limit),
      source: 'LOCAL_JSON',
    });
  });

  app.post('/api/v1/webhooks/bank-transfer', (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'local');
    if (isRateLimited(clientIp, 'bank-webhook', 30, 5 * 60_000)) {
      res
        .status(429)
        .json({ error: 'Webhook nhận quá nhiều yêu cầu liên tiếp. Vui lòng thử lại sau.' });
      return;
    }

    const configuredSecret = (process.env.BANK_WEBHOOK_SECRET || '').trim();
    if (!configuredSecret) {
      res.status(503).json({
        error: 'Chưa cấu hình BANK_WEBHOOK_SECRET trên máy chủ để kích hoạt webhook ngân hàng.',
      });
      return;
    }

    const supplied = extractWebhookSecretFromHeaders({
      authorization: String(req.headers.authorization || ''),
      xWebhookSecret: String(req.headers['x-webhook-secret'] || ''),
      secureToken: String(req.headers['secure-token'] || ''),
    });

    if (!supplied || !timingSafeEqualStr(supplied, configuredSecret)) {
      res.status(401).json({ error: 'Mã xác thực Webhook ngân hàng không hợp lệ.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const parsedList = parseBankWebhookTransactions(body);
    if (parsedList.length === 0) {
      res.status(400).json({ error: 'Payload webhook không có giao dịch hợp lệ.' });
      return;
    }

    const lockKey = 'bank-webhook-batch';
    if (!acquireLocalLock(lockKey)) {
      res.status(409).json({
        error: 'Hệ thống đang xử lý webhook học phí khác. Vui lòng thử lại sau.',
      });
      return;
    }

    try {
      const existingLogs = readLocalBankTxs();
      const existingIds = new Set(existingLogs.map((t) => t.bankTxId));
      const freshTransactions = parsedList.filter((tx) => !existingIds.has(tx.reference || ''));
      const skippedFromStore = parsedList.length - freshTransactions.length;

      const db = loadDb();
      const result = reconcileBankTransactions(db, freshTransactions, {
        email: 'bank-webhook@nhantri.system',
        role: 'ADMIN',
      });

      const txByRef = new Map(freshTransactions.map((t) => [t.reference || '', t]));
      const nowIso = new Date().toISOString();
      const newLogs: TuitionBankTxRecord[] = [];

      for (const m of result.matches) {
        const src = txByRef.get(m.reference);
        const invoice = (db.tuition || []).find((t) => t.id === m.tuitionId);
        newLogs.push({
          id: `btx_${crypto.randomBytes(6).toString('hex')}`,
          bankTxId: m.reference,
          studentId: invoice?.studentId || '',
          studentCode: m.studentCode,
          invoiceId: m.tuitionId,
          amount: m.amount,
          transferContent: src?.description || '',
          bankAccount: src?.bankAccount || '',
          matchedStatus: invoice?.status === 'PAID' ? 'MATCHED' : 'PARTIAL',
          paidAt: src?.paidAt || nowIso.slice(0, 10),
          createdAt: nowIso,
        });
      }

      for (const u of result.unmatched) {
        if (!u.reference || u.amount <= 0) continue;
        const src = txByRef.get(u.reference);
        newLogs.push({
          id: `btx_${crypto.randomBytes(6).toString('hex')}`,
          bankTxId: u.reference,
          studentId: '',
          studentCode: '',
          invoiceId: '',
          amount: u.amount,
          transferContent: u.description,
          bankAccount: src?.bankAccount || '',
          matchedStatus: 'UNMATCHED',
          paidAt: src?.paidAt || nowIso.slice(0, 10),
          createdAt: nowIso,
        });
      }

      if (newLogs.length > 0) {
        writeLocalBankTxs([...newLogs, ...existingLogs]);
      }
      if (result.matchedCount > 0) {
        saveDb(db);
      }

      res.json({
        ok: true,
        ...result,
        skippedDuplicateCount: result.skippedDuplicateCount + skippedFromStore,
        recordedCount: newLogs.length,
        stateVersion: db.stateVersion || 1,
      });
    } finally {
      releaseLocalLock(lockKey);
    }
  });

  // Phase 4B: Student Practice Arena attempts (1:1 mirror of worker/lib/practiceArenaRoutes.ts)
  app.get('/api/v1/practice/attempts', requireAuth(), (req, res) => {
    const authUser = (req as express.Request & { user?: AuthUser }).user!;
    const db = loadDb();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(authUser.role);
    const requestedId = typeof req.query.studentId === 'string' ? req.query.studentId.trim() : '';

    let target = requestedId
      ? (db.students || []).find((s) => s.id === requestedId || s.code === requestedId)
      : undefined;
    if (!target && !isStaff) {
      const fallbackId = authUser.linkedStudentId || authUser.linkedStudentIds?.[0] || '';
      if (fallbackId) target = (db.students || []).find((s) => s.id === fallbackId);
    }
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh phù hợp.' });
      return;
    }
    if (!isStaff && !canUserAccessStudent(authUser, target.id)) {
      res
        .status(403)
        .json({ error: 'Bạn chỉ được truy cập dữ liệu tự luyện của học sinh đã liên kết.' });
      return;
    }

    const days = Math.min(30, Math.max(1, Number(req.query.days || 7)));
    const attempts = readLocalPracticeAttempts()
      .filter((a) => a.studentId === target.id)
      .slice(0, 30);

    res.json({
      ok: true,
      studentId: target.id,
      attempts,
      weeklySummary: summarizePracticeAttempts(attempts, days),
    });
  });

  app.post('/api/v1/practice/attempts', requireAuth(), (req, res) => {
    const authUser = (req as express.Request & { user?: AuthUser }).user!;
    const db = loadDb();
    const b = (req.body || {}) as Record<string, unknown>;
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(authUser.role);
    const requestedId = String(b.studentId || '').trim();

    let target = requestedId
      ? (db.students || []).find((s) => s.id === requestedId || s.code === requestedId)
      : undefined;
    if (!target && !isStaff) {
      const fallbackId = authUser.linkedStudentId || authUser.linkedStudentIds?.[0] || '';
      if (fallbackId) target = (db.students || []).find((s) => s.id === fallbackId);
    }
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh phù hợp.' });
      return;
    }
    if (!isStaff && !canUserAccessStudent(authUser, target.id)) {
      res
        .status(403)
        .json({ error: 'Bạn chỉ được lưu kết quả tự luyện của học sinh đã liên kết.' });
      return;
    }

    const gradeNum = Math.min(12, Math.max(1, Math.round(Number(b.grade || target.grade || 6))));
    const subject = String(b.subject || '').trim().slice(0, 60);
    const topicSlug = String(b.topicSlug || '').trim().slice(0, 120);
    const totalQuestions = Math.min(50, Math.max(1, Math.round(Number(b.totalQuestions || 0))));
    const correctCount = Math.min(
      totalQuestions,
      Math.max(0, Math.round(Number(b.correctCount || 0))),
    );
    const score10 = Math.round((correctCount / totalQuestions) * 100) / 10;
    const durationSeconds = Math.min(
      3600,
      Math.max(1, Math.round(Number(b.durationSeconds || 60))),
    );
    const weakTags = Array.isArray(b.weakTags)
      ? b.weakTags
          .map((t) => String(t || '').trim().slice(0, 64))
          .filter(Boolean)
          .slice(0, 8)
      : [];

    if (!subject || !topicSlug) {
      res.status(400).json({ error: 'Thiếu môn học hoặc tên chuyên đề luyện tập.' });
      return;
    }

    const attempt: PracticeAttemptRecord = {
      id: `prc_${crypto.randomBytes(7).toString('hex')}`,
      studentId: target.id,
      studentCode: target.code || '',
      grade: gradeNum,
      subject,
      topicSlug,
      totalQuestions,
      correctCount,
      score10,
      weakTags,
      durationSeconds,
      createdAt: new Date().toISOString(),
    };

    const all = readLocalPracticeAttempts();
    all.unshift(attempt);
    writeLocalPracticeAttempts(all);

    const studentAttempts = all.filter((a) => a.studentId === target.id).slice(0, 30);
    res.status(201).json({
      ok: true,
      attempt,
      weeklySummary: summarizePracticeAttempts(studentAttempts, 7),
    });
  });

  // Phase 4C: CRO Funnel & Referral Analytics (1:1 mirror of worker/lib/leadsAnalyticsRoutes.ts)
  app.get('/api/v1/leads/analytics', requireAuth(['MANAGER']), (req, res) => {
    const rawDays = Number(req.query.days ?? 90);
    const daysWindow =
      Number.isFinite(rawDays) && rawDays >= 0 ? Math.min(365, Math.round(rawDays)) : 90;

    let localLeads: AnalyticsLeadRow[] = [];
    let localAttrs: AnalyticsAttributionRow[] = [];

    try {
      if (fs.existsSync(UNIFIED_LEADS_FILE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(UNIFIED_LEADS_FILE_PATH, 'utf8'));
        if (Array.isArray(parsed)) {
          localLeads = (parsed as Array<Record<string, unknown>>).map((r) => ({
            id: String(r.id || ''),
            trackingCode: String(r.trackingCode || ''),
            source: String(r.source || 'LANDING_CTA'),
            status: String(r.status || 'NEW'),
            estimatedMonthlyFee: Number(r.estimatedMonthlyFee || 0),
            estimatedTotalFee: Number(r.estimatedTotalFee || 0),
            createdAt: String(r.createdAt || ''),
          }));
        }
      }
    } catch {
      localLeads = [];
    }

    try {
      if (fs.existsSync(LEAD_ATTRS_FILE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(LEAD_ATTRS_FILE_PATH, 'utf8'));
        if (Array.isArray(parsed)) {
          localAttrs = (parsed as Array<Record<string, unknown>>).map((r) => ({
            leadId: String(r.leadId || ''),
            trackingCode: String(r.trackingCode || ''),
            referralCode: String(r.referralCode || ''),
            utmSource: String(r.utmSource || ''),
            utmCampaign: String(r.utmCampaign || ''),
            createdAt: String(r.createdAt || ''),
          }));
        }
      }
    } catch {
      localAttrs = [];
    }

    if (localLeads.length > 0 || localAttrs.length > 0) {
      res.json(
        computeCroFunnelAnalytics({
          leads: localLeads,
          attributions: localAttrs,
          daysWindow,
          source: 'LOCAL_JSON',
        }),
      );
      return;
    }

    const db = loadDb();
    const fallbackLeads: AnalyticsLeadRow[] = (db.trialLeads || []).map((l) => ({
      id: l.id,
      trackingCode: l.trackingCode || '',
      source: l.source || 'LANDING_CTA',
      status: l.status || 'NEW',
      estimatedMonthlyFee: Number(l.estimatedMonthlyFee || 0),
      estimatedTotalFee: Number(l.estimatedTotalFee || 0),
      createdAt: l.createdAt || '',
    }));

    res.json(
      computeCroFunnelAnalytics({
        leads: fallbackLeads,
        attributions: [],
        daysWindow,
        source: 'STATE_FALLBACK',
      }),
    );
  });
}
