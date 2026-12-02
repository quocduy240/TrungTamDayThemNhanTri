// Phase 2: Async Background Job Queue & Workflow Engine (D1 Persistent Queue + Cloudflare Queues Adapter)
import type { DatabaseState } from '../../src/types.ts';
import { ensureD1ExtendedSchema } from './d1Repository.ts';
import { buildCenterEmailTemplate, dispatchCenterEmail, type EmailTemplateKind } from './emailService.ts';
import { syncRelationalD1Tables } from './storage.ts';
import type { EdgeJobRecord, EdgeJobType, WorkerEnv } from './types.ts';

const isolateFallbackJobs: EdgeJobRecord[] = [];

export async function enqueueEdgeJob(
  env: WorkerEnv,
  input: {
    type: EdgeJobType;
    payload?: Record<string, unknown>;
    createdBy: string;
    maxAttempts?: number;
  },
): Promise<EdgeJobRecord> {
  const now = new Date().toISOString();
  const job: EdgeJobRecord = {
    id: `job_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
    type: input.type,
    status: 'PENDING',
    payload: input.payload || {},
    attempts: 0,
    maxAttempts: Math.min(5, Math.max(1, Number(input.maxAttempts || 3))),
    createdBy: input.createdBy.slice(0, 100),
    createdAt: now,
    updatedAt: now,
  };

  if (env.DB) {
    try {
      await ensureD1ExtendedSchema(env.DB);
      await env.DB.prepare(
        'INSERT INTO edge_jobs (id, type, status, payload_json, attempts, max_attempts, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(
          job.id,
          job.type,
          job.status,
          JSON.stringify(job.payload),
          job.attempts,
          job.maxAttempts,
          job.createdBy,
          job.createdAt,
          job.updatedAt,
        )
        .run();
    } catch {
      isolateFallbackJobs.unshift(job);
    }
  } else {
    isolateFallbackJobs.unshift(job);
  }

  // Forward to native Cloudflare Queue producer if attached
  if (env.TASK_QUEUE && typeof env.TASK_QUEUE.send === 'function') {
    try {
      await env.TASK_QUEUE.send({ jobId: job.id, type: job.type, payload: job.payload });
    } catch {
      // D1 table already guarantees at-least-once processing by Cron or manual runner
    }
  }

  return job;
}

export async function listEdgeJobs(env: WorkerEnv, limit = 30): Promise<EdgeJobRecord[]> {
  const safeLimit = Math.min(100, Math.max(1, limit));
  if (env.DB) {
    try {
      await ensureD1ExtendedSchema(env.DB);
      const res = await env.DB.prepare(
        'SELECT id, type, status, payload_json, attempts, max_attempts, result_summary, last_error, created_by, created_at, updated_at, completed_at FROM edge_jobs ORDER BY created_at DESC LIMIT ?',
      )
        .bind(safeLimit)
        .all<Record<string, unknown>>();
      return (res.results || []).map((r) => ({
        id: String(r.id || ''),
        type: String(r.type || 'D1_RELATIONAL_SYNC') as EdgeJobType,
        status: String(r.status || 'PENDING') as EdgeJobRecord['status'],
        payload: (() => {
          try {
            return JSON.parse(String(r.payload_json || '{}')) as Record<string, unknown>;
          } catch {
            return {};
          }
        })(),
        attempts: Number(r.attempts || 0),
        maxAttempts: Number(r.max_attempts || 3),
        resultSummary: r.result_summary ? String(r.result_summary) : undefined,
        lastError: r.last_error ? String(r.last_error) : undefined,
        createdBy: String(r.created_by || 'system'),
        createdAt: String(r.created_at || ''),
        updatedAt: String(r.updated_at || ''),
        completedAt: r.completed_at ? String(r.completed_at) : undefined,
      }));
    } catch {
      // Fallback
    }
  }
  return isolateFallbackJobs.slice(0, safeLimit);
}

async function updateEdgeJobRecord(env: WorkerEnv, job: EdgeJobRecord): Promise<void> {
  if (env.DB) {
    try {
      await ensureD1ExtendedSchema(env.DB);
      await env.DB.prepare(
        'UPDATE edge_jobs SET status = ?, attempts = ?, result_summary = ?, last_error = ?, updated_at = ?, completed_at = ? WHERE id = ?',
      )
        .bind(
          job.status,
          job.attempts,
          job.resultSummary || null,
          job.lastError || null,
          job.updatedAt,
          job.completedAt || null,
          job.id,
        )
        .run();
      return;
    } catch {
      // Fall through to isolate list
    }
  }
  const idx = isolateFallbackJobs.findIndex((j) => j.id === job.id);
  if (idx >= 0) isolateFallbackJobs[idx] = job;
}

export async function executeSingleEdgeJob(
  env: WorkerEnv,
  state: DatabaseState,
  job: EdgeJobRecord,
): Promise<EdgeJobRecord> {
  job.attempts += 1;
  job.status = 'RUNNING';
  job.updatedAt = new Date().toISOString();
  await updateEdgeJobRecord(env, job);

  try {
    let summary = 'Đã hoàn thành tác vụ nền.';
    if (job.type === 'D1_RELATIONAL_SYNC') {
      if (env.DB) {
        const counts = await syncRelationalD1Tables(env.DB, state);
        summary = `Đồng bộ SQL D1 thành công: ${counts.students} HS, ${counts.teachers} GV, ${counts.tuitionRecords} học phí, ${counts.scoreRecords} điểm.`;
      } else {
        summary = 'Hoàn tất kiểm tra trạng thái cục bộ (D1 chưa gắn trong chế độ cục bộ).';
      }
    } else if (job.type === 'TUITION_REMINDER_BATCH') {
      const overdue = (state.tuition || []).filter((t) => t.status === 'OVERDUE' || t.status === 'DUE_SOON');
      summary = `Đã quét ${overdue.length} khoản học phí sắp hạn/quá hạn để chuẩn bị gửi thông báo nhắc đóng.`;
    } else if (job.type === 'EMAIL_REPORT_DISPATCH') {
      const studentId = String(job.payload?.studentId || '');
      const toEmail = String(job.payload?.toEmail || '');
      const kind = (String(job.payload?.kind || 'SCORE_REPORT') as EmailTemplateKind);
      const student = (state.students || []).find((s) => s.id === studentId) || (state.students || [])[0];
      if (!student) throw new Error('Không tìm thấy học viên để kết xuất email.');
      const rendered = buildCenterEmailTemplate(state, student, kind, String(job.payload?.note || ''));
      const res = await dispatchCenterEmail(env, toEmail, rendered);
      summary = res.message;
    } else if (job.type === 'R2_SNAPSHOT_BACKUP') {
      if (env.MEDIA_BUCKET) {
        const key = `backups/manual-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        await env.MEDIA_BUCKET.put(
          key,
          JSON.stringify({
            exportedAt: new Date().toISOString(),
            stateVersion: state.stateVersion || 1,
            counts: {
              students: (state.students || []).length,
              teachers: (state.teachers || []).length,
              tuition: (state.tuition || []).length,
            },
            data: state,
          }),
          { httpMetadata: { contentType: 'application/json; charset=utf-8' } },
        );
        summary = `Đã lưu bản sao lưu toàn hệ thống lên Cloudflare R2 (${key}).`;
      } else {
        summary = 'Bỏ qua sao lưu R2 (bucket MEDIA_BUCKET chỉ hoạt động trên Cloudflare Edge).';
      }
    }

    job.status = 'COMPLETED';
    job.resultSummary = summary;
    job.lastError = undefined;
    job.completedAt = new Date().toISOString();
    job.updatedAt = job.completedAt;
    await updateEdgeJobRecord(env, job);
    return job;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Lỗi xử lý tác vụ nền.';
    job.lastError = errMsg;
    job.status = job.attempts >= job.maxAttempts ? 'FAILED' : 'PENDING';
    job.updatedAt = new Date().toISOString();
    await updateEdgeJobRecord(env, job);
    return job;
  }
}

export async function processPendingEdgeJobs(
  env: WorkerEnv,
  state: DatabaseState,
  maxBatch = 5,
): Promise<{ processed: number; completed: number; failed: number; jobs: EdgeJobRecord[] }> {
  const all = await listEdgeJobs(env, 40);
  const pending = all.filter((j) => j.status === 'PENDING' && j.attempts < j.maxAttempts).slice(0, maxBatch);
  let completed = 0;
  let failed = 0;
  const results: EdgeJobRecord[] = [];
  for (const job of pending) {
    const done = await executeSingleEdgeJob(env, state, job);
    if (done.status === 'COMPLETED') completed += 1;
    else if (done.status === 'FAILED') failed += 1;
    results.push(done);
  }
  return { processed: results.length, completed, failed, jobs: results };
}
