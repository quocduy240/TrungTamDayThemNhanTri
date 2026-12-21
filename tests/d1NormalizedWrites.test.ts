import { describe, expect, it } from 'vitest';
import {
  buildAttendanceCompositeId,
  recordAttendanceAtomic,
  recordExamAttemptAtomic,
  recordTuitionPaymentAtomic,
  upsertStudentScoreAtomic,
} from '../worker/lib/d1NormalizedWrites.ts';
import { handleMermaidDiagramRoutes } from '../worker/routes/mermaidDiagramRoutes.ts';
import {
  parseArticleWithEmbeds,
  renderArticleBodyToSemanticHtml,
  stripRawEmbedShortcodes,
} from '../src/lib/articleEmbedParser.ts';
import type { D1Database, D1PreparedStatement, WorkerEnv } from '../worker/lib/types.ts';
import type { WorkerRouteContext } from '../worker/routes/routeContext.ts';

interface CapturedStatement {
  sql: string;
  params: unknown[];
}

function createMockD1() {
  const batchedCalls: CapturedStatement[][] = [];

  const db: D1Database = {
    prepare(query: string): D1PreparedStatement {
      let bound: unknown[] = [];
      const stmt: D1PreparedStatement & { _sql: string; _params: () => unknown[] } = {
        _sql: query,
        _params: () => bound,
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async first() {
          return null;
        },
        async all() {
          return { results: [] };
        },
        async run() {
          return { success: true, meta: { changes: 1 } };
        },
      };
      return stmt;
    },
    async exec() {
      return {};
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]> {
      const captured = statements.map((s) => {
        const inner = s as unknown as { _sql: string; _params: () => unknown[] };
        return { sql: inner._sql, params: inner._params() };
      });
      batchedCalls.push(captured);
      return captured.map(() => ({ success: true, results: [] }) as T);
    },
  };

  return { db, batchedCalls };
}

describe('D1 Normalized-First Atomic Writes (Zero nhantri_state blob overwrite)', () => {
  it('upserts attendance idempotently by (student_id, date, center_class) via db.batch()', async () => {
    const { db, batchedCalls } = createMockD1();
    const id1 = buildAttendanceCompositeId('st-01', '2026-10-15', 'Lớp 9A1');
    const id2 = buildAttendanceCompositeId('st-01', '2026-10-15', 'Lớp 9A1');
    expect(id1).toBe(id2);

    const res = await recordAttendanceAtomic(db, {
      date: '2026-10-15',
      studentId: 'st-01',
      studentName: 'Nguyễn Minh Khôi',
      centerClass: 'Lớp 9A1',
      shiftLabel: 'Chiều Ca 2 (15:15–16:45)',
      status: 'PRESENT',
      note: 'Đúng giờ',
    });

    expect(res.ok).toBe(true);
    expect(res.storageBackend).toBe('D1_NORMALIZED');
    expect(batchedCalls).toHaveLength(1);
    expect(batchedCalls[0]).toHaveLength(1);
    expect(batchedCalls[0][0].sql).toContain('INSERT OR REPLACE INTO attendance_records');
    expect(batchedCalls[0][0].sql).not.toContain('nhantri_state');
  });

  it('writes student_subject_scores + score_audit_logs + intervention_alerts atomically when score < 5.0', async () => {
    const { db, batchedCalls } = createMockD1();
    const res = await upsertStudentScoreAtomic(db, {
      studentId: 'st-02',
      studentCode: 'NT26-9A1-02',
      subject: 'Toán học',
      subjectCode: 'TOAN',
      schoolYear: '2026-2027',
      semester: 1,
      txScores: [4.5, 5.0],
      gkScore: 4.5,
      score: 4.5,
      updatedBy: 'Cô Mẫn',
      audit: {
        oldSource: 'SCHOOL_OCR',
        oldPayload: { gk: 6.0 },
        newSource: 'TEACHER_MANUAL',
        newPayload: { gk: 4.5 },
        diffFields: ['gk'],
      },
    });

    expect(res.ok).toBe(true);
    expect(res.alertTriggered).toBe(true);
    expect(res.statementCount).toBe(4);
    expect(batchedCalls).toHaveLength(1);
    const sqlList = batchedCalls[0].map((s) => s.sql);
    expect(sqlList.some((s) => s.includes('INSERT OR REPLACE INTO score_records'))).toBe(true);
    expect(sqlList.some((s) => s.includes('INSERT OR REPLACE INTO student_subject_scores'))).toBe(true);
    expect(sqlList.some((s) => s.includes('INSERT INTO score_audit_logs'))).toBe(true);
    expect(sqlList.some((s) => s.includes('INSERT OR IGNORE INTO intervention_alerts'))).toBe(true);
  });

  it('batches tuition_bank_transactions and tuition_records invoice update atomically', async () => {
    const { db, batchedCalls } = createMockD1();
    const res = await recordTuitionPaymentAtomic(db, {
      transactions: [
        {
          bankTxId: 'FT2610150001',
          studentId: 'st-01',
          studentCode: 'NT26-9A1-01',
          invoiceId: 'tui-01',
          amount: 1200000,
          transferContent: 'NT26-9A1-01 HOC PHI T10',
          bankAccount: '190388889999',
          matchedStatus: 'MATCHED',
          paidAt: '2026-10-15',
        },
      ],
      invoiceUpdates: [
        {
          invoiceId: 'tui-01',
          studentId: 'st-01',
          monthLabel: 'Tháng 10/2026',
          baseAmount: 1200000,
          totalAmount: 1200000,
          paidAmount: 1200000,
          dueDate: '2026-10-10',
          status: 'PAID',
          paymentMethod: 'BANK_TRANSFER',
          paidAt: '2026-10-15',
        },
      ],
    });

    expect(res.ok).toBe(true);
    expect(res.statementCount).toBe(2);
    expect(batchedCalls[0][0].sql).toContain('INSERT OR IGNORE INTO tuition_bank_transactions');
    expect(batchedCalls[0][1].sql).toContain('INSERT INTO tuition_records');
  });

  it('batches nhantri_exam_attempts and center_practice_scores atomically', async () => {
    const { db, batchedCalls } = createMockD1();
    const res = await recordExamAttemptAtomic(db, {
      examId: 'nt_exam_01',
      studentId: 'st-01',
      studentCode: 'NT26-9A1-01',
      studentName: 'Nguyễn Minh Khôi',
      className: 'Lớp 9A1',
      subjectCode: 'TOAN',
      mode: 'practice',
      answers: { q1: 'A' },
      autoScore: 8.5,
      tabSwitchCount: 0,
      weakTopics: ['Hệ phương trình'],
      recordPracticeScore: true,
    });

    expect(res.ok).toBe(true);
    expect(res.statementCount).toBe(2);
    expect(batchedCalls[0][0].sql).toContain('INSERT INTO nhantri_exam_attempts');
    expect(batchedCalls[0][1].sql).toContain('INSERT OR REPLACE INTO center_practice_scores');
  });
});

describe('MERMAID_SERVICE Edge Proxy & {{diagram:slug}} Article Shortcode', () => {
  it('returns HTTP 200 SVG with strict CSP and Edge Cache-Control even when MERMAID_SERVICE is unbound', async () => {
    const url = new URL('https://toankhaisang.app/api/v1/diagrams/lo-trinh-toan-thcs.svg');
    const ctx: WorkerRouteContext = {
      request: new Request(url.toString(), { method: 'GET' }),
      method: 'GET',
      pathname: url.pathname,
      url,
      env: {} as WorkerEnv,
      user: null,
      requireRole: () => null,
      readJson: async () => ({} as never),
      json: (data, status = 200) =>
        new Response(JSON.stringify(data), {
          status,
          headers: { 'Content-Type': 'application/json' },
        }),
      loadState: async () => ({} as never),
      saveState: async () => 1,
    };

    const res = await handleMermaidDiagramRoutes(ctx);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(200);
    expect(res!.headers.get('content-type')).toContain('image/svg+xml');
    expect(res!.headers.get('cache-control')).toContain('s-maxage=604800');
    expect(res!.headers.get('content-security-policy')).toContain("default-src 'none'");
    const svg = await res!.text();
    expect(svg).toContain('<svg');
    expect(svg).toContain('Lộ trình Toán THCS');
  });

  it('rejects malformed diagram slugs with HTTP 400', async () => {
    const url = new URL('https://toankhaisang.app/api/v1/diagrams/..%2Fetc%2Fpasswd.svg');
    const ctx: WorkerRouteContext = {
      request: new Request(url.toString(), { method: 'GET' }),
      method: 'GET',
      pathname: url.pathname,
      url,
      env: {} as WorkerEnv,
      user: null,
      requireRole: () => null,
      readJson: async () => ({} as never),
      json: (data, status = 200) => new Response(JSON.stringify(data), { status }),
      loadState: async () => ({} as never),
      saveState: async () => 1,
    };

    const res = await handleMermaidDiagramRoutes(ctx);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(400);
  });

  it('parses {{diagram:lo-trinh-toan-thcs}} shortcode and renders safe <img> tag in SSR HTML', () => {
    const content = '<p>Mở đầu bài viết</p><p>{{diagram:lo-trinh-toan-thcs|title=Lộ trình Toán 6-9}}</p><p>Kết luận</p>';
    const segments = parseArticleWithEmbeds(content);
    const diagramSeg = segments.find((s) => s.kind === 'EMBED' && s.embedType === 'diagram');
    expect(diagramSeg).toBeDefined();
    if (diagramSeg && diagramSeg.kind === 'EMBED') {
      expect(diagramSeg.attrs.slug).toBe('lo-trinh-toan-thcs');
      expect(diagramSeg.attrs.title).toBe('Lộ trình Toán 6-9');
    }

    const html = renderArticleBodyToSemanticHtml(content, { slug: 'bai-viet-test' });
    expect(html).toContain('<img src="/api/v1/diagrams/lo-trinh-toan-thcs.svg"');
    expect(html).toContain('loading="lazy"');
    expect(html).not.toContain('<svg');

    expect(stripRawEmbedShortcodes(content)).not.toContain('{{diagram:');
  });
});
