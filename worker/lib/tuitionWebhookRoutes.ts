import type { AuthUser, DatabaseState, UserRole } from '../../src/types.ts';
import {
  reconcileBankTransactions,
  type BankTransactionInput,
} from '../../src/lib/lifecycleEngine.ts';
import {
  acquireInvoiceLock,
  publishRealtimeEvent,
  releaseInvoiceLock,
} from './realtimeHub.ts';
import { isWorkerRateLimited, timingSafeStringEqual } from './security.ts';
import type { D1Database, WorkerEnv, WorkerExecutionContext } from './types.ts';

export interface TuitionBankTxRecord {
  id: string;
  bankTxId: string;
  studentId: string;
  studentCode: string;
  invoiceId: string;
  amount: number;
  transferContent: string;
  bankAccount: string;
  matchedStatus: 'MATCHED' | 'PARTIAL' | 'UNMATCHED';
  paidAt: string;
  createdAt: string;
}

export interface ParsedWebhookBankTx extends BankTransactionInput {
  bankAccount: string;
}

export interface TuitionWebhookRouteContext {
  request: Request;
  method: string;
  pathname: string;
  url: URL;
  env: WorkerEnv;
  ctx?: WorkerExecutionContext;
  user: AuthUser | null;
  requireRole: (allowed?: UserRole[]) => Response | null;
  readJson: <T = Record<string, unknown>>() => Promise<T>;
  json: (data: unknown, status?: number) => Response;
  loadState: (env: WorkerEnv) => Promise<DatabaseState>;
  saveState: (env: WorkerEnv, db: DatabaseState, expectedVersion?: number) => Promise<number>;
}

interface RawBankTxRow {
  id: string;
  bank_tx_id: string;
  student_id: string;
  student_code: string;
  invoice_id: string;
  amount: number;
  transfer_content: string;
  bank_account: string;
  matched_status: string;
  paid_at: string;
  created_at: string;
}

let bankTxTableReady = false;

export async function ensureTuitionBankTransactionsTable(db: D1Database): Promise<void> {
  if (bankTxTableReady) return;
  const statements = [
    "CREATE TABLE IF NOT EXISTS tuition_bank_transactions (id TEXT PRIMARY KEY, bank_tx_id TEXT UNIQUE NOT NULL, student_id TEXT NOT NULL DEFAULT '', student_code TEXT NOT NULL DEFAULT '', invoice_id TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL DEFAULT 0, transfer_content TEXT NOT NULL DEFAULT '', bank_account TEXT NOT NULL DEFAULT '', matched_status TEXT NOT NULL DEFAULT 'UNMATCHED', paid_at TEXT NOT NULL DEFAULT (datetime('now')), created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    'CREATE INDEX IF NOT EXISTS idx_tuition_tx_student ON tuition_bank_transactions (student_id, paid_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_tuition_tx_status ON tuition_bank_transactions (matched_status, created_at DESC)',
  ];
  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // table or index already exists
    }
  }
  bankTxTableReady = true;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function extractWebhookSecretFromHeaders(headers: {
  authorization?: string | null;
  xWebhookSecret?: string | null;
  secureToken?: string | null;
}): string {
  const auth = String(headers.authorization || '').trim();
  if (/^Bearer\s+/i.test(auth)) return auth.replace(/^Bearer\s+/i, '').trim();
  if (/^Apikey\s+/i.test(auth)) return auth.replace(/^Apikey\s+/i, '').trim();
  const xSec = String(headers.xWebhookSecret || '').trim();
  if (xSec) return xSec;
  const cassoToken = String(headers.secureToken || '').trim();
  if (cassoToken) return cassoToken;
  return '';
}

export function parseBankWebhookTransactions(
  body: Record<string, unknown>,
): ParsedWebhookBankTx[] {
  const fallbackDate = todayIso();
  const toSingle = (row: Record<string, unknown>, idx: number): ParsedWebhookBankTx => {
    const rawRef = String(
      row.referenceCode || row.reference || row.tid || row.bankTxId || row.id || '',
    )
      .trim()
      .slice(0, 80);
    const description = String(
      row.content || row.description || row.transferContent || '',
    )
      .trim()
      .slice(0, 260);
    const amount = Math.round(Number(row.transferAmount ?? row.amount ?? 0) || 0);
    const rawDate = String(row.transactionDate || row.when || row.paidAt || '').trim();
    const paidAt = /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : fallbackDate;
    const bankAccount = String(
      row.accountNumber || row.subAccount || row.bankAccount || row.gateway || '',
    )
      .trim()
      .slice(0, 64);
    const fallbackRef = `BK-${paidAt}-${amount}-${description.replace(/[^A-Za-z0-9]/g, '').slice(0, 18)}-${idx}`;
    return {
      reference: rawRef || fallbackRef,
      description,
      amount,
      paidAt,
      bankAccount,
    };
  };

  if (Array.isArray(body.transactions)) {
    return (body.transactions as Record<string, unknown>[])
      .slice(0, 200)
      .map((row, idx) => toSingle(row || {}, idx));
  }
  if (Array.isArray(body.data)) {
    return (body.data as Record<string, unknown>[])
      .slice(0, 200)
      .map((row, idx) => toSingle(row || {}, idx));
  }
  return [toSingle(body, 0)];
}

function mapRawBankTx(row: RawBankTxRow): TuitionBankTxRecord {
  const statusUpper = String(row.matched_status || '').toUpperCase();
  const matchedStatus: TuitionBankTxRecord['matchedStatus'] =
    statusUpper === 'MATCHED' || statusUpper === 'PARTIAL' ? statusUpper : 'UNMATCHED';
  return {
    id: row.id,
    bankTxId: row.bank_tx_id,
    studentId: row.student_id || '',
    studentCode: row.student_code || '',
    invoiceId: row.invoice_id || '',
    amount: Number(row.amount || 0),
    transferContent: row.transfer_content || '',
    bankAccount: row.bank_account || '',
    matchedStatus,
    paidAt: row.paid_at || '',
    createdAt: row.created_at || '',
  };
}

export async function handleTuitionWebhookRoutes(
  params: TuitionWebhookRouteContext,
): Promise<Response | null> {
  const {
    request,
    method,
    pathname,
    url,
    env,
    ctx,
    requireRole,
    readJson,
    json,
    loadState,
    saveState,
  } = params;

  if (method === 'GET' && pathname === '/api/v1/tuition/bank-transactions') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;

    const statusFilter = String(url.searchParams.get('status') || '').trim().toUpperCase();
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 40)));

    if (!env.DB) {
      return json({ ok: true, transactions: [], source: 'NO_D1' });
    }
    await ensureTuitionBankTransactionsTable(env.DB);

    const rows =
      statusFilter && ['MATCHED', 'PARTIAL', 'UNMATCHED'].includes(statusFilter)
        ? await env.DB.prepare(
            'SELECT id, bank_tx_id, student_id, student_code, invoice_id, amount, transfer_content, bank_account, matched_status, paid_at, created_at FROM tuition_bank_transactions WHERE matched_status = ? ORDER BY created_at DESC LIMIT ?',
          )
            .bind(statusFilter, limit)
            .all<RawBankTxRow>()
        : await env.DB.prepare(
            'SELECT id, bank_tx_id, student_id, student_code, invoice_id, amount, transfer_content, bank_account, matched_status, paid_at, created_at FROM tuition_bank_transactions ORDER BY created_at DESC LIMIT ?',
          )
            .bind(limit)
            .all<RawBankTxRow>();

    return json({
      ok: true,
      transactions: (rows.results || []).map(mapRawBankTx),
      source: 'D1_SQL',
    });
  }

  if (method === 'POST' && pathname === '/api/v1/webhooks/bank-transfer') {
    if (isWorkerRateLimited(request, 'bank-webhook', 30, 5 * 60_000)) {
      return json(
        { error: 'Webhook nhận quá nhiều yêu cầu liên tiếp. Vui lòng thử lại sau.' },
        429,
      );
    }

    const configuredSecret = (env.BANK_WEBHOOK_SECRET || '').trim();
    if (!configuredSecret) {
      return json(
        {
          error:
            'Chưa cấu hình BANK_WEBHOOK_SECRET trên Worker để kích hoạt webhook ngân hàng.',
        },
        503,
      );
    }

    const supplied = extractWebhookSecretFromHeaders({
      authorization: request.headers.get('authorization'),
      xWebhookSecret: request.headers.get('x-webhook-secret'),
      secureToken: request.headers.get('secure-token'),
    });

    if (!supplied || !(await timingSafeStringEqual(supplied, configuredSecret))) {
      return json({ error: 'Mã xác thực Webhook ngân hàng không hợp lệ.' }, 401);
    }

    const body = await readJson<Record<string, unknown>>();
    const parsedList = parseBankWebhookTransactions(body || {});
    if (parsedList.length === 0) {
      return json({ error: 'Payload webhook không có giao dịch hợp lệ.' }, 400);
    }

    const lockKey = `bank-webhook-batch`;
    const lock = await acquireInvoiceLock(env, lockKey, 'bank-webhook');
    if (!lock.acquired) {
      return json(
        { error: lock.error || 'Hệ thống đang xử lý webhook học phí khác. Vui lòng thử lại sau.' },
        409,
      );
    }

    try {
      if (env.DB) {
        await ensureTuitionBankTransactionsTable(env.DB);
      }

      const freshTransactions: ParsedWebhookBankTx[] = [];
      let skippedFromD1 = 0;

      for (const tx of parsedList) {
        if (env.DB && tx.reference) {
          const existing = await env.DB.prepare(
            'SELECT id FROM tuition_bank_transactions WHERE bank_tx_id = ? LIMIT 1',
          )
            .bind(tx.reference)
            .first<{ id: string }>();
          if (existing) {
            skippedFromD1 += 1;
            continue;
          }
        }
        freshTransactions.push(tx);
      }

      const db = await loadState(env);
      const result = reconcileBankTransactions(db, freshTransactions, {
        email: 'bank-webhook@nhantri.system',
        role: 'ADMIN',
      });

      const txByRef = new Map<string, ParsedWebhookBankTx>();
      for (const tx of freshTransactions) {
        if (tx.reference) txByRef.set(tx.reference, tx);
      }

      const nowIso = new Date().toISOString();
      const recordedTxs: TuitionBankTxRecord[] = [];

      for (const m of result.matches) {
        const src = txByRef.get(m.reference);
        const invoice = (db.tuition || []).find((t) => t.id === m.tuitionId);
        const studentId = invoice?.studentId || '';
        const matchedStatus: TuitionBankTxRecord['matchedStatus'] =
          invoice?.status === 'PAID' ? 'MATCHED' : 'PARTIAL';
        const txRecord: TuitionBankTxRecord = {
          id: `btx_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          bankTxId: m.reference,
          studentId,
          studentCode: m.studentCode,
          invoiceId: m.tuitionId,
          amount: m.amount,
          transferContent: src?.description || '',
          bankAccount: src?.bankAccount || '',
          matchedStatus,
          paidAt: src?.paidAt || todayIso(),
          createdAt: nowIso,
        };
        recordedTxs.push(txRecord);

        if (env.DB) {
          await env.DB.prepare(
            'INSERT OR IGNORE INTO tuition_bank_transactions (id, bank_tx_id, student_id, student_code, invoice_id, amount, transfer_content, bank_account, matched_status, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          )
            .bind(
              txRecord.id,
              txRecord.bankTxId,
              txRecord.studentId,
              txRecord.studentCode,
              txRecord.invoiceId,
              txRecord.amount,
              txRecord.transferContent,
              txRecord.bankAccount,
              txRecord.matchedStatus,
              txRecord.paidAt,
              txRecord.createdAt,
            )
            .run();
        }
      }

      for (const u of result.unmatched) {
        if (!u.reference || u.amount <= 0) continue;
        const src = txByRef.get(u.reference);
        const txRecord: TuitionBankTxRecord = {
          id: `btx_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          bankTxId: u.reference,
          studentId: '',
          studentCode: '',
          invoiceId: '',
          amount: u.amount,
          transferContent: u.description,
          bankAccount: src?.bankAccount || '',
          matchedStatus: 'UNMATCHED',
          paidAt: src?.paidAt || todayIso(),
          createdAt: nowIso,
        };
        recordedTxs.push(txRecord);

        if (env.DB) {
          await env.DB.prepare(
            'INSERT OR IGNORE INTO tuition_bank_transactions (id, bank_tx_id, student_id, student_code, invoice_id, amount, transfer_content, bank_account, matched_status, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          )
            .bind(
              txRecord.id,
              txRecord.bankTxId,
              txRecord.studentId,
              txRecord.studentCode,
              txRecord.invoiceId,
              txRecord.amount,
              txRecord.transferContent,
              txRecord.bankAccount,
              txRecord.matchedStatus,
              txRecord.paidAt,
              txRecord.createdAt,
            )
            .run();
        }
      }

      let nextVersion = db.stateVersion || 1;
      if (result.matchedCount > 0) {
        nextVersion = await saveState(env, db);
        for (const m of result.matches) {
          const invoice = (db.tuition || []).find((t) => t.id === m.tuitionId);
          publishRealtimeEvent(
            env,
            {
              channel: 'tuition',
              type: 'TUITION_PAID',
              title: `Tự động gạch nợ VietQR: ${m.studentName}`,
              detail: `${m.monthLabel} · ${m.amount.toLocaleString('vi-VN')}đ · Biên lai ${m.receiptCode}`,
              actor: 'VietQR Webhook',
              targetClass: invoice?.centerClass,
              targetStudentId: invoice?.studentId,
              stateVersion: nextVersion,
            },
            ctx,
          );
        }
      }

      return json({
        ok: true,
        ...result,
        skippedDuplicateCount: result.skippedDuplicateCount + skippedFromD1,
        recordedCount: recordedTxs.length,
        stateVersion: nextVersion,
      });
    } finally {
      await releaseInvoiceLock(env, lockKey);
    }
  }

  return null;
}
