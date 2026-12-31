// Clean Architecture Edge Platform HTTP Controller (Phases 1, 2 & 3)
import type { AuthUser, DatabaseState } from '../../src/types.ts';
import {
  appendAuditLogD1,
  ensureD1ExtendedSchema,
  queryAuditLogsDirectD1,
  queryPendingScoresDirectD1,
  queryStudentsDirectD1,
  queryTimetableDirectD1,
  queryTuitionDirectD1,
} from './d1Repository.ts';
import {
  generateDeterministicStudentEvaluation,
  runDeterministicVietnameseSearch,
} from '../../src/lib/deterministicCore.ts';
import {
  ALL_EDGE_CACHE_TAGS,
  getEdgeCacheTagEpochs,
  purgeEdgeCacheTags,
  type EdgeCacheTag,
} from './edgeCache.ts';
import { clearL1BootstrapCache } from './homeSsrShell.ts';
import { getL1ResponseStats, invalidateL1StateCache } from './threeTierCache.ts';
import { buildCenterEmailTemplate, dispatchCenterEmail, type EmailTemplateKind } from './emailService.ts';
import { enqueueEdgeJob, listEdgeJobs, processPendingEdgeJobs } from './jobQueue.ts';
import { renderOfficialA4ReportHtml, type OfficialReportType } from './pdfGenerator.ts';
import {
  countInlineBase64Images,
  createSignedR2MediaUrl,
  listR2Media,
  offloadInlineBase64ImagesToR2,
  uploadMediaToR2,
  verifyAndServeSignedR2Media,
} from './r2Media.ts';
import { getRealtimeHubStub, publishRealtimeEvent } from './realtimeHub.ts';
import { getRequestUser, isWorkerRateLimited, SECURITY_HEADERS } from './security.ts';
import { isSafeMediaOrImageUrl } from '../../src/lib/securityGuards.ts';
import { getD1RelationalCounts, syncRelationalD1Tables } from './storage.ts';
import { getTurnstilePublicConfig } from './turnstile.ts';
import type { EdgeJobType, WorkerEnv, WorkerExecutionContext } from './types.ts';
import {
  parseDeterministicDocumentText,
  parseExamCsvDeterministic,
  parseSchoolTimetableCsvDeterministic,
} from '../../src/lib/deterministicCore.ts';
import { generateProgressReportsBatch } from '../../src/lib/lifecycleEngine.ts';
import {
  executeClassClosingSession,
  type ClassClosingPayload,
} from '../../src/lib/smartAutomationEngine.ts';

import {
  buildPersonalIcsCalendar,
  buildStudent360Timeline,
  canUserAccessStudent,
  detectTimetableConflicts,
  normalizeDayOfWeekNumber,
} from '../../src/lib/unifiedSyncEngine.ts';
import {
  createCalendarSubscriptionToken,
  verifyCalendarSubscriptionToken,
} from '../../src/lib/calendarToken.ts';
import type {
  ClassExamAssignment,
  NationalExam,
  SchoolScheduleItem,
  VisionAnalysisMode,
} from '../../src/types.ts';

export interface EdgeRouteDeps {
  loadState: (env: WorkerEnv, ctx?: WorkerExecutionContext) => Promise<DatabaseState>;
  saveState: (env: WorkerEnv, db: DatabaseState) => Promise<unknown>;
  json: (data: unknown, status?: number) => Response;
}

function isAdminRole(role?: string | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

function isStaffRole(role?: string | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'MANAGER' || role === 'TEACHER';
}

function getClientIp(request: Request): string {
  return (request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'edge')
    .split(',')[0]
    .trim();
}

export async function handleEdgePlatformRoutes(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerExecutionContext | undefined,
  pathname: string,
  deps: EdgeRouteDeps,
): Promise<Response | null> {
  const method = request.method.toUpperCase();
  const url = new URL(request.url);

  // 1. Public Cloudflare Turnstile config
  if (pathname === '/api/v1/security/turnstile-config' && method === 'GET') {
    return deps.json(getTurnstilePublicConfig(env));
  }

  // 2. Signed R2 Media delivery (publicly accessible ONLY with valid HMAC signature & unexpired timestamp)
  const signedMediaMatch = pathname.match(/^\/api\/v1\/media\/signed\/(\d{4})\/(\d{2})\/([^/]+)$/);
  if (signedMediaMatch && method === 'GET') {
    return verifyAndServeSignedR2Media(
      request,
      env,
      signedMediaMatch[1],
      signedMediaMatch[2],
      signedMediaMatch[3],
    );
  }

  // 3. Durable Object WebSocket Upgrade (Phase 3 Realtime Hub)
  if (pathname === '/api/v1/realtime/ws' && method === 'GET') {
    const stub = getRealtimeHubStub(env);
    if (!stub) {
      return deps.json(
        {
          error: 'Durable Object REALTIME_HUB chỉ hoạt động trên hạ tầng Cloudflare Workers Edge.',
        },
        503,
      );
    }
    const channel = url.searchParams.get('channel') || 'all';
    return stub.fetch(
      new Request(`https://realtime.internal/ws?channel=${encodeURIComponent(channel)}`, request),
    );
  }

  // 4. Phase 3: Edge AI Hybrid Semantic Search (public items for guests; full CMS items for authenticated staff)
  if (pathname === '/api/v1/ai/semantic-search' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      query?: string;
      limit?: number;
      includeAiSummary?: boolean;
    };
    const query = String(body.query || '').trim();
    if (!query) {
      return deps.json({ error: 'Vui lòng nhập từ khóa tìm kiếm.' }, 400);
    }
    const user = await getRequestUser(request, env);
    const db = await deps.loadState(env, ctx);
    const searchRes = runDeterministicVietnameseSearch(db, query, {
      limit: body.limit,
      allowPrivate: Boolean(user && isStaffRole(user.role)),
    });
    const result = {
      query,
      hits: searchRes.hits,
      aiSummary:
        searchRes.summary ||
        (searchRes.hits.length > 0
          ? `Tìm thấy ${searchRes.hits.length} kết quả phù hợp nhất cho "${query}". Mục khớp cao nhất: ${searchRes.hits[0].title} (${searchRes.hits[0].meta}).`
          : `Chưa tìm thấy dữ liệu khớp trực tiếp với "${query}". Hãy thử từ khóa ngắn hơn (ví dụ tên học sinh, mã lớp 6A1 hoặc môn Toán).`),
      source: 'DETERMINISTIC_BM25' as const,
      latencyMs: searchRes.latencyMs,
    };
    return deps.json(result);
  }

  // 4b. Signed personal .ics live calendar subscription feed (Google Calendar / Apple Calendar)
  if (pathname === '/api/v1/sync/calendar.ics' && method === 'GET') {
    const token = url.searchParams.get('token') || '';
    const payload = await verifyCalendarSubscriptionToken(token, env.SESSION_SECRET);
    if (!payload) {
      return new Response('Calendar subscription link is invalid or expired.', {
        status: 401,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS },
      });
    }
    const db = await deps.loadState(env, ctx);
    const linkedIds = new Set(payload.linkedStudentIds || []);
    const matchedStudents = (db.students || []).filter((s) => linkedIds.has(s.id));
    const classSet = new Set(matchedStudents.map((s) => String(s.centerClass || '').toLowerCase()));
    const isStaff =
      payload.role === 'SUPER_ADMIN' || payload.role === 'ADMIN' || payload.role === 'MANAGER';
    const slots = isStaff
      ? db.timetable || []
      : payload.role === 'TEACHER' && payload.linkedTeacherId
        ? (db.timetable || []).filter((t) => t.teacherId === payload.linkedTeacherId)
        : (db.timetable || []).filter((t) => classSet.has(String(t.centerClass || '').toLowerCase()));
    const schoolExams = (db.schoolSchedules || []).filter(
      (s) => s.kind === 'EXAM' && (isStaff || linkedIds.has(s.studentId)),
    );
    const assignments = (db.classExamAssignments || []).filter(
      (a) => isStaff || classSet.has(String(a.targetClass || '').toLowerCase()),
    );
    const centerName = db.siteConfigOverrides?.shortName || 'Trung Tâm Nhân Trí';
    const ics = buildPersonalIcsCalendar({
      calendarTitle: `Lịch học ${centerName} · ${payload.name}`,
      centerName,
      slots,
      schoolExams,
      assignments,
    });
    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="lich-hoc-nhan-tri.ics"',
        'Cache-Control': 'private, max-age=300',
        ...SECURITY_HEADERS,
      },
    });
  }

  // ---- Authenticated routes below ----
  const isEdgeProtectedPath =
    pathname.startsWith('/api/v1/d1/') ||
    pathname.startsWith('/api/v1/edge/') ||
    pathname.startsWith('/api/v1/infra/') ||
    pathname.startsWith('/api/v1/jobs') ||
    pathname.startsWith('/api/v1/email/') ||
    pathname.startsWith('/api/v1/reports/pdf/') ||
    pathname.startsWith('/api/v1/realtime/') ||
    pathname.startsWith('/api/v1/automation/') ||
    pathname.startsWith('/api/v1/vision/') ||
    pathname.startsWith('/api/v1/sync/') ||
    pathname === '/api/v1/media/sign' ||
    pathname === '/api/v1/ai/student-evaluation';

  if (!isEdgeProtectedPath) {
    return null;
  }

  // Allow Bearer header OR short-lived query token for opening A4 PDF documents in a new tab
  let user: AuthUser | null = await getRequestUser(request, env);
  if (!user && pathname.startsWith('/api/v1/reports/pdf/')) {
    const qToken = url.searchParams.get('token');
    if (qToken) {
      const fakeReq = new Request(request.url, {
        headers: { Authorization: `Bearer ${qToken}` },
      });
      user = await getRequestUser(fakeReq, env);
    }
  }

  if (!user) {
    return deps.json({ error: 'Vui lòng đăng nhập phiên làm việc để sử dụng tính năng Cloudflare Edge.' }, 401);
  }

  // 5. Phase 1: D1 Direct SQL Paginated Queries
  if (pathname === '/api/v1/d1/students' && method === 'GET') {
    if (!isStaffRole(user.role)) return deps.json({ error: 'Không đủ quyền truy cập dữ liệu D1.' }, 403);
    const db = await deps.loadState(env, ctx);
    const result = await queryStudentsDirectD1(env.DB, db, {
      search: url.searchParams.get('search') || '',
      centerClass: url.searchParams.get('centerClass') || '',
      status: url.searchParams.get('status') || '',
      grade: Number(url.searchParams.get('grade') || 0),
      page: Number(url.searchParams.get('page') || 1),
      pageSize: Number(url.searchParams.get('pageSize') || 20),
    });
    return deps.json(result);
  }

  if (pathname === '/api/v1/d1/tuition' && method === 'GET') {
    if (!isAdminRole(user.role)) return deps.json({ error: 'Chỉ Admin/SuperAdmin được tra cứu sổ học phí SQL.' }, 403);
    const db = await deps.loadState(env, ctx);
    const result = await queryTuitionDirectD1(env.DB, db, {
      status: url.searchParams.get('status') || '',
      monthLabel: url.searchParams.get('monthLabel') || '',
      search: url.searchParams.get('search') || '',
      page: Number(url.searchParams.get('page') || 1),
      pageSize: Number(url.searchParams.get('pageSize') || 20),
    });
    return deps.json(result);
  }

  if (pathname === '/api/v1/d1/audit-logs' && method === 'GET') {
    if (!isAdminRole(user.role)) return deps.json({ error: 'Chỉ Admin/SuperAdmin được xem Audit Log.' }, 403);
    const db = await deps.loadState(env, ctx);
    const result = await queryAuditLogsDirectD1(env.DB, db.auditLogs || [], {
      search: url.searchParams.get('search') || '',
      page: Number(url.searchParams.get('page') || 1),
      pageSize: Number(url.searchParams.get('pageSize') || 20),
    });
    return deps.json(result);
  }

  // 6. Phase 1: Edge Telemetry & Cache Tag Purge
  if (pathname === '/api/v1/edge/telemetry' && method === 'GET') {
    if (!isStaffRole(user.role)) return deps.json({ error: 'Không đủ quyền xem thông số Edge.' }, 403);
    if (env.DB) {
      await ensureD1ExtendedSchema(env.DB).catch(() => undefined);
    }
    const [d1Counts, jobs, realtimeStats] = await Promise.all([
      env.DB ? getD1RelationalCounts(env.DB) : Promise.resolve(null),
      listEdgeJobs(env, 10),
      (async () => {
        const stub = getRealtimeHubStub(env);
        if (!stub) return null;
        try {
          const r = await stub.fetch('https://realtime.internal/stats');
          return (await r.json()) as Record<string, unknown>;
        } catch {
          return null;
        }
      })(),
    ]);

    return deps.json({
      runtime: 'CLOUDFLARE_WORKERS',
      bindings: {
        d1: Boolean(env.DB),
        kv: Boolean(env.NHANTRI_KV),
        r2: Boolean(env.MEDIA_BUCKET),
        durableObjects: Boolean(env.REALTIME_HUB),
        mermaidService: Boolean(env.MERMAID_SERVICE),
        workersAi: false,
        nativeQueues: Boolean(env.TASK_QUEUE),
        emailWorker: Boolean(env.EMAIL_SENDER || env.RESEND_API_KEY),
        turnstile: getTurnstilePublicConfig(env).enabled,
        signedR2: true,
        browserRendering: Boolean(env.BROWSER),
      },
      d1Counts,
      pendingJobsCount: jobs.filter((j) => j.status === 'PENDING').length,
      totalJobsCount: jobs.length,
      realtime: realtimeStats || {
        mode: 'STANDBY',
        activeConnections: 0,
        activeInvoiceLocks: 0,
      },
      l1Cache: getL1ResponseStats(),
      timestamp: new Date().toISOString(),
    });
  }

  if (pathname === '/api/v1/edge/cache/purge' && method === 'POST') {
    if (!isAdminRole(user.role)) return deps.json({ error: 'Chỉ Admin/SuperAdmin được xóa Edge Cache.' }, 403);
    const body = (await request.json().catch(() => ({}))) as { tags?: EdgeCacheTag[] };
    const allowed: EdgeCacheTag[] = ['public', 'bootstrap', 'timetable', 'courses', 'news', 'community', 'exams', 'seo'];
    const tags =
      Array.isArray(body.tags) && body.tags.length > 0
        ? body.tags.filter((t) => allowed.includes(t))
        : allowed;
    clearL1BootstrapCache();
    invalidateL1StateCache();
    const purged = await purgeEdgeCacheTags(env, tags, ctx);
    await appendAuditLogD1(env.DB, {
      actorName: user.name,
      actorRole: user.role,
      action: 'EDGE_CACHE_PURGE',
      targetType: 'CACHE',
      detail: `Xóa Edge Cache 3 tầng (L1/L2/KV) tags: ${purged.purgedTags.join(', ')}`,
      ipAddress: getClientIp(request),
    });
    return deps.json({
      ok: true,
      ...purged,
      message: `Đã xóa tức thời ${purged.purgedTags.length} nhóm Cache 3 tầng (L1 + Edge + KV) trên toàn cầu Cloudflare.`,
    });
  }

  // 7. Phase 2: Generate Signed R2 URL
  if (pathname === '/api/v1/media/sign' && method === 'POST') {
    if (!isStaffRole(user.role)) return deps.json({ error: 'Không đủ quyền cấp liên kết R2 bảo mật.' }, 403);
    const body = (await request.json().catch(() => ({}))) as {
      year?: string;
      month?: string;
      fileName?: string;
      ttlSeconds?: number;
    };
    try {
      const signed = await createSignedR2MediaUrl(
        env,
        String(body.year || ''),
        String(body.month || ''),
        String(body.fileName || ''),
        Number(body.ttlSeconds || 900),
      );
      return deps.json(signed);
    } catch (err) {
      return deps.json({ error: err instanceof Error ? err.message : 'Không thể ký URL R2.' }, 400);
    }
  }

  // 8. Phase 2: Background Job Queue
  if (pathname === '/api/v1/jobs' && method === 'GET') {
    if (!isAdminRole(user.role)) return deps.json({ error: 'Chỉ Admin/SuperAdmin được xem hàng đợi tác vụ.' }, 403);
    const jobs = await listEdgeJobs(env, 40);
    return deps.json({ jobs });
  }

  if (pathname === '/api/v1/jobs/enqueue' && method === 'POST') {
    if (!isAdminRole(user.role)) return deps.json({ error: 'Chỉ Admin/SuperAdmin được tạo tác vụ nền.' }, 403);
    const body = (await request.json().catch(() => ({}))) as {
      type?: EdgeJobType;
      payload?: Record<string, unknown>;
    };
    const allowedTypes: EdgeJobType[] = [
      'TUITION_REMINDER_BATCH',
      'EMAIL_REPORT_DISPATCH',
      'R2_SNAPSHOT_BACKUP',
      'D1_RELATIONAL_SYNC',
    ];
    if (!body.type || !allowedTypes.includes(body.type)) {
      return deps.json({ error: 'Loại tác vụ nền không hợp lệ.' }, 400);
    }
    const job = await enqueueEdgeJob(env, {
      type: body.type,
      payload: body.payload || {},
      createdBy: user.email || user.name,
    });
    await appendAuditLogD1(env.DB, {
      actorName: user.name,
      actorRole: user.role,
      action: 'EDGE_JOB_ENQUEUED',
      targetType: 'JOB',
      targetId: job.id,
      detail: `Đưa tác vụ ${job.type} vào hàng đợi xử lý nền`,
      ipAddress: getClientIp(request),
    });
    return deps.json({ job, message: `Đã đưa tác vụ ${job.type} vào hàng đợi xử lý nền.` }, 201);
  }

  if (pathname === '/api/v1/jobs/run' && method === 'POST') {
    if (!isAdminRole(user.role)) return deps.json({ error: 'Chỉ Admin/SuperAdmin được chạy hàng đợi.' }, 403);
    const db = await deps.loadState(env, ctx);
    const outcome = await processPendingEdgeJobs(env, db, 10);
    return deps.json({
      ...outcome,
      message: `Đã xử lý ${outcome.processed} tác vụ (${outcome.completed} thành công, ${outcome.failed} lỗi).`,
    });
  }

  // 9. Phase 2: Transactional Vietnamese Email Dispatch
  if (pathname === '/api/v1/email/send' && method === 'POST') {
    if (!isStaffRole(user.role)) return deps.json({ error: 'Không đủ quyền gửi email học vụ.' }, 403);
    const body = (await request.json().catch(() => ({}))) as {
      studentId?: string;
      toEmail?: string;
      kind?: EmailTemplateKind;
      note?: string;
    };
    const db = await deps.loadState(env, ctx);
    const student = (db.students || []).find((s) => s.id === body.studentId) || (db.students || [])[0];
    if (!student) return deps.json({ error: 'Không tìm thấy học viên.' }, 404);
    const kind: EmailTemplateKind =
      body.kind === 'TUITION_RECEIPT' || body.kind === 'ATTENDANCE_ALERT' ? body.kind : 'SCORE_REPORT';
    const rendered = buildCenterEmailTemplate(db, student, kind, body.note);
    try {
      const result = await dispatchCenterEmail(env, String(body.toEmail || ''), rendered);
      await appendAuditLogD1(env.DB, {
        actorName: user.name,
        actorRole: user.role,
        action: 'EMAIL_DISPATCH',
        targetType: 'STUDENT',
        targetId: student.id,
        detail: `${kind} -> ${result.to} (${result.provider})`,
        ipAddress: getClientIp(request),
      });
      return deps.json(result);
    } catch (err) {
      return deps.json({ error: err instanceof Error ? err.message : 'Không thể gửi email.' }, 400);
    }
  }

  // 10. Phase 2: Official A4 PDF/Print Document Generator
  const pdfMatch = pathname.match(/^\/api\/v1\/reports\/pdf\/(GRADE_REPORT|TUITION_RECEIPT|CERTIFICATE)\/([^/]+)$/);
  if (pdfMatch && method === 'GET') {
    const reportType = pdfMatch[1] as OfficialReportType;
    const studentId = decodeURIComponent(pdfMatch[2]);
    const allowedOwn =
      user.linkedStudentId === studentId || (user.linkedStudentIds || []).includes(studentId);
    if (!isStaffRole(user.role) && !allowedOwn) {
      return deps.json({ error: 'Bạn không có quyền xem chứng từ của học viên này.' }, 403);
    }
    const db = await deps.loadState(env, ctx);
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      return deps.json({ error: 'Không tìm thấy hồ sơ học viên.' }, 404);
    }
    const html = renderOfficialA4ReportHtml(db, student, reportType);
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        ...SECURITY_HEADERS,
      },
    });
  }

  // 11. Phase 3: Durable Object Realtime Stats & Broadcast
  if (pathname === '/api/v1/realtime/stats' && method === 'GET') {
    if (!isStaffRole(user.role)) return deps.json({ error: 'Không đủ quyền.' }, 403);
    const stub = getRealtimeHubStub(env);
    if (!stub) {
      return deps.json({
        mode: 'LOCAL_FALLBACK',
        activeConnections: 0,
        recentEventsCount: 0,
        recentEvents: [],
        activeInvoiceLocks: 0,
      });
    }
    const res = await stub.fetch('https://realtime.internal/stats');
    return deps.json(await res.json());
  }

  if (pathname === '/api/v1/realtime/broadcast' && method === 'POST') {
    if (!isAdminRole(user.role) && user.role !== 'MANAGER') {
      return deps.json({ error: 'Chỉ Ban Giám Đốc/Quản lý được phát thông báo trực tuyến.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as {
      channel?: 'attendance' | 'tuition' | 'community' | 'notifications' | 'system';
      title?: string;
      detail?: string;
    };
    const title = String(body.title || '').trim();
    if (!title) return deps.json({ error: 'Vui lòng nhập tiêu đề thông báo.' }, 400);
    const channel = body.channel || 'notifications';
    publishRealtimeEvent(
      env,
      {
        channel,
        type: 'ADMIN_BROADCAST',
        title,
        detail: body.detail ? String(body.detail).trim() : undefined,
        actor: user.name,
      },
      ctx,
    );
    return deps.json({ ok: true, message: 'Đã phát tín hiệu thời gian thực tới tất cả thiết bị đang mở.' });
  }

  // 12. Phase 3: Workers AI GDPT 2018 Student Evaluation Comment Generator
  if (pathname === '/api/v1/ai/student-evaluation' && method === 'POST') {
    if (!isStaffRole(user.role)) {
      return deps.json({ error: 'Chỉ giáo viên và quản trị viên được tạo nhận xét AI.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as { studentId?: string };
    const db = await deps.loadState(env, ctx);
    try {
      const started = Date.now();
      const evaluated = generateDeterministicStudentEvaluation(db, String(body.studentId || ''));
      return deps.json({
        ...evaluated,
        source: 'DETERMINISTIC_RULES' as const,
        latencyMs: Math.max(1, Date.now() - started),
      });
    } catch (err) {
      return deps.json({ error: err instanceof Error ? err.message : 'Không thể tạo nhận xét AI.' }, 400);
    }
  }

  // 13. Smart Automation Phase 1: 30-Second Class Closing (Exception-first attendance + Quick tags + Instant Absence Alert)
  if (pathname === '/api/v1/automation/close-session' && method === 'POST') {
    if (!isStaffRole(user.role)) {
      return deps.json({ error: 'Chỉ giáo viên và ban quản trị được chốt ca học.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as Partial<ClassClosingPayload>;
    if (!body.centerClass || !Array.isArray(body.entries) || body.entries.length === 0) {
      return deps.json({ error: 'Vui lòng chọn lớp học và ít nhất 1 học sinh để chốt ca.' }, 400);
    }
    const db = await deps.loadState(env, ctx);
    const result = executeClassClosingSession(
      db,
      {
        centerClass: String(body.centerClass),
        shiftLabel: String(body.shiftLabel || 'Ca học chính'),
        date: String(body.date || new Date().toISOString().slice(0, 10)),
        subject: body.subject ? String(body.subject) : undefined,
        entries: body.entries,
      },
      user,
    );
    await deps.saveState(env, db);
    if (ctx?.waitUntil) {
      ctx.waitUntil(
        appendAuditLogD1(env.DB, {
          actorName: user.name,
          actorRole: user.role,
          action: 'AUTOMATION_CLOSE_SESSION',
          targetType: 'attendance',
          targetId: String(body.centerClass),
          detail: `Chốt ca 30s lớp ${body.centerClass}: ${result.presentCount} có mặt, ${result.unexcusedAbsentCount} vắng KP, ${result.createdNotesCount} nhận xét`,
          ipAddress: getClientIp(request),
        }),
      );
    }
    if (result.unexcusedAbsentCount > 0) {
      publishRealtimeEvent(
        env,
        {
          channel: 'attendance',
          type: 'ADMIN_BROADCAST',
          title: `Cảnh báo vắng không phép (${result.unexcusedAbsentCount} HS) · ${body.centerClass}`,
          detail: result.unexcusedStudents.map((s) => s.name).join(', '),
          actor: user.name,
        },
        ctx,
      );
    }
    return deps.json({ ok: true, result });
  }

  // 14. Smart Automation Phase 2: Retention Radar Care Log
  if (pathname === '/api/v1/automation/care-log' && method === 'POST') {
    if (!isStaffRole(user.role)) {
      return deps.json({ error: 'Không đủ quyền ghi nhật ký chăm sóc.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as {
      studentId?: string;
      channel?: 'ZALO' | 'PHONE' | 'MEETING';
      note?: string;
    };
    const db = await deps.loadState(env, ctx);
    const student = (db.students || []).find((s) => s.id === body.studentId);
    if (!student) {
      return deps.json({ error: 'Không tìm thấy học sinh để ghi nhận chăm sóc.' }, 404);
    }
    const channel = body.channel || 'ZALO';
    const noteText =
      String(body.note || '').trim().slice(0, 400) ||
      `Đã liên hệ chăm sóc phụ huynh qua ${channel} từ Radar Giữ chân.`;
    if (!Array.isArray(db.pedagogicalNotes)) db.pedagogicalNotes = [];
    db.pedagogicalNotes.unshift({
      id: `care-${Date.now().toString(36)}`,
      studentId: student.id,
      studentCode: student.code,
      studentName: student.fullName,
      centerClass: student.centerClass,
      grade: student.grade,
      subject: 'Chăm sóc học viên',
      type: 'PRAISE',
      priority: 'NORMAL',
      content: `[Chăm sóc ${channel}] ${noteText}`,
      authorName: user.name,
      authorRole: user.role,
      createdAt: new Date().toISOString(),
      resolvedByTutor: true,
    });
    await deps.saveState(env, db);
    return deps.json({
      ok: true,
      message: `Đã ghi nhận lịch sử chăm sóc phụ huynh em ${student.fullName} qua ${channel}.`,
    });
  }

  // 15. Smart Automation Phase 3: 1-Click No-Login Weekly Parent Digest Link
  if (pathname === '/api/v1/automation/weekly-digest-link' && method === 'POST') {
    if (!isStaffRole(user.role)) {
      return deps.json({ error: 'Không đủ quyền tạo bản tin Sổ Liên Lạc.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as {
      studentId?: string;
      periodLabel?: string;
      customComment?: string;
    };
    const studentId = String(body.studentId || '').trim();
    if (!studentId) {
      return deps.json({ error: 'Vui lòng chọn học sinh.' }, 400);
    }
    const db = await deps.loadState(env, ctx);
    const now = new Date();
    const defaultPeriod = `Tuần ${Math.ceil(now.getDate() / 7)} · Tháng ${now.getMonth() + 1}/${now.getFullYear()}`;
    const batch = generateProgressReportsBatch(
      db,
      {
        periodLabel: String(body.periodLabel || '').trim() || defaultPeriod,
        studentIds: [studentId],
        defaultComment: body.customComment ? String(body.customComment).trim() : undefined,
      },
      { email: user.email, role: user.role },
    );
    const report = batch.reports[0];
    if (!report) {
      return deps.json({ error: 'Không tìm thấy học sinh để tạo Bản tin cuối tuần.' }, 404);
    }
    await deps.saveState(env, db);
    const origin = url.origin;
    const shareUrl = `${origin}/?report=${encodeURIComponent(report.shareToken)}`;
    const zaloMessage = [
      `Kính chào Quý Phụ huynh của em ${report.studentName} (${report.centerClass}),`,
      `Trung Tâm Nhân Trí gửi Bản tin Tiến bộ ${report.periodLabel}:`,
      `- Chuyên cần: ${report.attendancePresent} buổi đi học${report.attendanceLate > 0 ? `, ${report.attendanceLate} trễ` : ''}.`,
      report.avgScore !== null ? `- Điểm TB gần nhất: ${report.avgScore.toFixed(1)}/10.` : '',
      `- Xem chi tiết trong 15 giây (không cần đăng nhập): ${shareUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
    return deps.json({ ok: true, report, shareUrl, zaloMessage });
  }

  // 16. Deterministic-First Document / OCR / CSV Analyzer + R2 Proof Offload + Optional AI Adapter
  if (pathname === '/api/v1/vision/analyze' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: VisionAnalysisMode;
      ocrText?: string;
      csvText?: string;
      rawText?: string;
      images?: { dataUrl?: string; base64?: string; mimeType?: string }[];
      contextHint?: string;
      useOptionalAi?: boolean;
    };
    if (isWorkerRateLimited(request, 'vision-analyze', 20, 5 * 60_000)) {
      return deps.json({ error: 'Bạn đã gửi quá nhiều yêu cầu trích xuất tài liệu. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const mode = body.mode;
    if (mode !== 'SCORE_PAPER' && mode !== 'EXAM_DIGITIZE' && mode !== 'SCHOOL_TIMETABLE') {
      return deps.json({ error: 'Chế độ trích xuất dữ liệu không hợp lệ.' }, 400);
    }

    const rawImages = Array.isArray(body.images) ? body.images.slice(0, 4) : [];

    // Offload first proof image to Cloudflare R2 immediately when present so D1 never holds base64
    let uploadedImageUrl: string | undefined;
    if (rawImages.length > 0 && env.MEDIA_BUCKET) {
      const firstImg = rawImages[0];
      const payload = firstImg.dataUrl || firstImg.base64 || '';
      if (payload) {
        try {
          const uploaded = await uploadMediaToR2(env, {
            dataUrlOrBase64: payload,
            mimeType: firstImg.mimeType || 'image/jpeg',
            uploadedBy: user.name,
            originalName: `${mode.toLowerCase()}-${Date.now()}.jpg`,
          });
          if (uploaded.storage === 'R2') {
            uploadedImageUrl = uploaded.url;
          }
        } catch {
          // Non-blocking: continue analysis even if proof upload skipped
        }
      }
    }

    // Path A: 100% Deterministic CSV / Excel Table Parser
    const csvText = typeof body.csvText === 'string' ? body.csvText.trim() : '';
    if (csvText) {
      const analyzed =
        mode === 'EXAM_DIGITIZE'
          ? { mode, model: 'deterministic-csv-v1', result: parseExamCsvDeterministic(csvText) }
          : mode === 'SCHOOL_TIMETABLE'
            ? { mode, model: 'deterministic-csv-v1', result: parseSchoolTimetableCsvDeterministic(csvText) }
            : parseDeterministicDocumentText('SCORE_PAPER', csvText, {
                expectedStudentName: body.contextHint,
              });
      return deps.json({
        ok: true,
        ...analyzed,
        uploadedImageUrl,
        engine: 'DETERMINISTIC_CSV_PARSER',
      });
    }

    // Path B: 100% Deterministic OCR / Text State-Machine Parser (Zero-LLM)
    const textInput = String(body.ocrText || body.rawText || '').trim();
    const analyzed = parseDeterministicDocumentText(mode, textInput, {
      expectedStudentName: body.contextHint,
    });
    return deps.json({
      ok: true,
      ...analyzed,
      uploadedImageUrl,
      engine: 'DETERMINISTIC_OCR_PARSER',
    });
  }

  // 17. Save School Timetable / Exam Schedule + Detect Conflicts with Nhân Trí Timetable
  if (pathname === '/api/v1/sync/school-schedule' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      studentId?: string;
      sourcePhotoUrl?: string;
      entries?: {
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        subject: string;
        kind?: 'CLASS' | 'EXAM';
        examDate?: string;
        room?: string;
        note?: string;
      }[];
    };
    const studentId = String(body.studentId || user.linkedStudentId || '').trim();
    if (!studentId || !canUserAccessStudent(user, studentId)) {
      return deps.json({ error: 'Không có quyền cập nhật lịch học cho học sinh này.' }, 403);
    }
    const entries = Array.isArray(body.entries) ? body.entries.slice(0, 40) : [];
    if (entries.length === 0) {
      return deps.json({ error: 'Chưa có dòng thời khóa biểu nào để lưu.' }, 400);
    }
    const db = await deps.loadState(env, ctx);
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      return deps.json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    }
    const nowIso = new Date().toISOString();
    const draftItems: SchoolScheduleItem[] = entries.map((e, idx) => ({
      id: `sch-${Date.now().toString(36)}-${idx}`,
      studentId: student.id,
      studentName: student.fullName,
      dayOfWeek: normalizeDayOfWeekNumber(e.dayOfWeek),
      startTime: String(e.startTime || '07:15').slice(0, 5),
      endTime: String(e.endTime || '08:45').slice(0, 5),
      subject: String(e.subject || 'Môn học').trim().slice(0, 80),
      room: e.room ? String(e.room).trim().slice(0, 40) : undefined,
      kind: e.kind === 'EXAM' ? 'EXAM' : 'CLASS',
      examDate: e.examDate ? String(e.examDate).slice(0, 10) : undefined,
      note: e.note ? String(e.note).trim().slice(0, 200) : undefined,
      sourcePhotoUrl: isSafeMediaOrImageUrl(body.sourcePhotoUrl) ? String(body.sourcePhotoUrl).trim() : undefined,
      createdAt: nowIso,
    }));
    const checked = detectTimetableConflicts(draftItems, db.timetable || [], student.centerClass);
    const enrichedItems = checked.map((c) => c.item);
    const conflicts = checked.filter((c) => Boolean(c.conflictNote));
    const upcomingExams = checked.filter(
      (c) => c.item.kind === 'EXAM' && typeof c.daysUntilExam === 'number' && c.daysUntilExam >= 0 && c.daysUntilExam <= 14,
    );

    if (!Array.isArray(db.schoolSchedules)) db.schoolSchedules = [];
    db.schoolSchedules = [
      ...enrichedItems,
      ...db.schoolSchedules.filter((x) => x.studentId !== student.id),
    ].slice(0, 500);

    if (conflicts.length > 0 || upcomingExams.length > 0) {
      if (!Array.isArray(db.notifications)) db.notifications = [];
      if (conflicts.length > 0) {
        db.notifications.unshift({
          id: `ntf-conf-${Date.now().toString(36)}`,
          createdAt: nowIso,
          title: `Cảnh báo trùng lịch trường: ${student.fullName} (${student.centerClass})`,
          body: conflicts.map((c) => `${c.item.subject}: ${c.conflictNote}`).join(' | ').slice(0, 380),
          channel: 'APP',
          targetRole: 'ALL',
          read: false,
        });
      }
      if (upcomingExams.length > 0) {
        db.notifications.unshift({
          id: `ntf-sexam-${Date.now().toString(36)}`,
          createdAt: nowIso,
          title: `Lịch thi trường sắp tới (${upcomingExams.length} môn): ${student.fullName}`,
          body: upcomingExams
            .map((e) => `${e.item.subject} (${e.item.examDate} · còn ${e.daysUntilExam} ngày)`)
            .join(', '),
          channel: 'APP',
          targetRole: 'TEACHER',
          read: false,
        });
      }
    }

    await deps.saveState(env, db);
    publishRealtimeEvent(
      env,
      {
        channel: 'timetable',
        type: 'SCHOOL_SCHEDULE_SYNCED',
        title: `Đồng bộ TKB trường: ${student.fullName} (${conflicts.length} trùng lịch, ${upcomingExams.length} lịch thi)`,
        detail: student.centerClass,
        actor: user.name,
        targetClass: student.centerClass,
        targetStudentId: student.id,
      },
      ctx,
    );

    return deps.json({
      ok: true,
      savedCount: enrichedItems.length,
      conflictsCount: conflicts.length,
      upcomingExamsCount: upcomingExams.length,
      items: enrichedItems,
    });
  }

  // 18. Publish Digitized Exam & Assign Directly to a Class (Staff Only)
  if (pathname === '/api/v1/sync/exam-publish' && method === 'POST') {
    if (!isStaffRole(user.role)) {
      return deps.json({ error: 'Chỉ Giáo viên hoặc Quản trị mới có quyền phát đề cho lớp.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as {
      examId?: string;
      title?: string;
      subject?: string;
      grade?: number;
      durationMinutes?: number;
      questions?: { prompt: string; options: string[]; correctIndex: number; explanation?: string }[];
      targetClass?: string;
      dueDate?: string;
      note?: string;
      sourceType?: 'LIBRARY' | 'CAMERA_AI_DIGITIZED';
    };
    const db = await deps.loadState(env, ctx);
    let foundExam: NationalExam | undefined;
    if (body.examId) {
      foundExam = (db.exams || []).find((e) => e.id === body.examId);
    }
    let resolvedExam: NationalExam;
    if (foundExam) {
      resolvedExam = foundExam;
    } else {
      const qs = Array.isArray(body.questions) ? body.questions : [];
      if (qs.length === 0) {
        return deps.json({ error: 'Đề thi cần có ít nhất 1 câu hỏi để phát cho lớp.' }, 400);
      }
      const gradeNum = Math.max(1, Math.min(12, Math.round(Number(body.grade) || 9)));
      resolvedExam = {
        id: `ex-cam-${Date.now().toString(36)}`,
        title: String(body.title || 'Đề luyện tập số hóa từ ảnh').trim().slice(0, 160),
        subject: String(body.subject || 'Toán').trim().slice(0, 60),
        level: gradeNum <= 5 ? 'CAP_1' : gradeNum <= 9 ? 'CAP_2' : 'CAP_3',
        grade: gradeNum,
        durationMinutes: Math.max(10, Math.min(180, Math.round(Number(body.durationMinutes) || 45))),
        curriculumStandard: 'GDPT 2018 · Số hóa từ ảnh chụp',
        difficulty: 'KHA',
        attemptsCount: 0,
        questions: qs.slice(0, 30).map((q, idx) => ({
          id: `q-${Date.now().toString(36)}-${idx + 1}`,
          prompt: String(q.prompt || '').trim(),
          options: (Array.isArray(q.options) ? q.options : []).slice(0, 4).map((o) => String(o || '')),
          correctIndex: Math.max(0, Math.min(3, Math.round(Number(q.correctIndex) || 0))),
          explanation: String(q.explanation || 'Ôn lại lý thuyết trọng tâm và thử làm lại câu này.').trim(),
        })),
      };
      if (!Array.isArray(db.exams)) db.exams = [];
      db.exams.unshift(resolvedExam);
    }

    let assignment: ClassExamAssignment | null = null;
    const targetClass = String(body.targetClass || '').trim();
    if (targetClass) {
      const dueDate =
        String(body.dueDate || '').slice(0, 10) ||
        new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
      assignment = {
        id: `asg-${Date.now().toString(36)}`,
        examId: resolvedExam.id,
        examTitle: resolvedExam.title,
        subject: resolvedExam.subject,
        grade: resolvedExam.grade,
        targetClass,
        dueDate,
        assignedBy: user.name,
        assignedAt: new Date().toISOString(),
        note: body.note ? String(body.note).trim().slice(0, 240) : undefined,
        sourceType: body.sourceType || 'CAMERA_AI_DIGITIZED',
        submissions: [],
      };
      if (!Array.isArray(db.classExamAssignments)) db.classExamAssignments = [];
      db.classExamAssignments.unshift(assignment);
      if (!Array.isArray(db.notifications)) db.notifications = [];
      db.notifications.unshift({
        id: `ntf-asg-${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
        title: `Đề luyện mới cho lớp ${targetClass}: ${resolvedExam.title}`,
        body: `Giáo viên ${user.name} vừa phát đề môn ${resolvedExam.subject} (${resolvedExam.questions.length} câu, hạn nộp ${dueDate}).`,
        channel: 'APP',
        targetRole: 'ALL',
        read: false,
      });
    }

    await deps.saveState(env, db);
    publishRealtimeEvent(
      env,
      {
        channel: 'exams',
        type: 'EXAM_ASSIGNED',
        title: assignment
          ? `Đã phát đề ${resolvedExam.title} cho lớp ${assignment.targetClass}`
          : `Đã thêm đề mới vào thư viện: ${resolvedExam.title}`,
        detail: `${resolvedExam.subject} · ${resolvedExam.questions.length} câu`,
        actor: user.name,
        targetClass: assignment?.targetClass,
      },
      ctx,
    );
    return deps.json({ ok: true, exam: resolvedExam, assignment });
  }

  // 19. Record Student Exam Submission & Auto-Sync Score + Missed Questions to Teacher & Parent
  if (pathname === '/api/v1/sync/exam-submit' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      assignmentId?: string;
      examId?: string;
      studentId?: string;
      correctCount?: number;
      totalQuestions?: number;
      missedQuestionIds?: string[];
    };
    const studentId = String(body.studentId || user.linkedStudentId || '').trim();
    if (!studentId || !canUserAccessStudent(user, studentId)) {
      return deps.json({ error: 'Không có quyền nộp bài cho học sinh này.' }, 403);
    }
    const db = await deps.loadState(env, ctx);
    const student = (db.students || []).find((s) => s.id === studentId);
    if (!student) {
      return deps.json({ error: 'Không tìm thấy học sinh.' }, 404);
    }
    const total = Math.max(1, Math.round(Number(body.totalQuestions) || 1));
    const correct = Math.max(0, Math.min(total, Math.round(Number(body.correctCount) || 0)));
    const score = Math.round((correct / total) * 100) / 10;
    const missedIds = Array.isArray(body.missedQuestionIds)
      ? body.missedQuestionIds.map((x) => String(x)).slice(0, 50)
      : [];
    const nowIso = new Date().toISOString();

    const assignment = (db.classExamAssignments || []).find(
      (a) =>
        (body.assignmentId && a.id === body.assignmentId) ||
        (body.examId &&
          a.examId === body.examId &&
          String(a.targetClass).toLowerCase() === String(student.centerClass).toLowerCase()),
    );
    if (assignment) {
      assignment.submissions = [
        {
          studentId: student.id,
          studentName: student.fullName,
          score,
          totalQuestions: total,
          correctCount: correct,
          missedQuestionIds: missedIds,
          submittedAt: nowIso,
        },
        ...(assignment.submissions || []).filter((s) => s.studentId !== student.id),
      ];
    }

    const exam = (db.exams || []).find((e) => e.id === (assignment?.examId || body.examId));
    if (exam) {
      db.scores.unshift({
        id: `sc-ex-${Date.now().toString(36)}`,
        studentId: student.id,
        studentName: student.fullName,
        centerClass: student.centerClass,
        subject: exam.subject,
        examType: 'TRAC_NGHIEM_ONLINE',
        score,
        maxScore: 10,
        date: nowIso.slice(0, 10),
        source: 'ONLINE_QUIZ',
        verified: true,
        inputMethod: 'MANUAL',
        verificationStatus: 'VERIFIED',
        submittedByName: student.fullName,
        submittedByRole: user.role,
        verifiedBy: 'Tự động chấm điểm GDPT 2018',
        aiSummary:
          missedIds.length === 0
            ? `${exam.title}: Hoàn thành xuất sắc ${correct}/${total} câu.`
            : `${exam.title}: Đúng ${correct}/${total} câu. Cần làm Thử thách sửa sai 5 phút cho ${missedIds.length} câu còn nhầm.`,
      });
      if (!Array.isArray(db.notifications)) db.notifications = [];
      db.notifications.unshift({
        id: `ntf-sub-${Date.now().toString(36)}`,
        createdAt: nowIso,
        title: `Kết quả luyện đề: ${student.fullName} đạt ${score.toFixed(1)}/10`,
        body: `Đề ${exam.title} (${exam.subject}) · Đúng ${correct}/${total} câu.`,
        channel: 'APP',
        targetRole: 'PARENT',
        read: false,
      });
    }

    await deps.saveState(env, db);
    publishRealtimeEvent(
      env,
      {
        channel: 'scores',
        type: 'EXAM_SUBMITTED',
        title: `${student.fullName} vừa nộp đề đạt ${score.toFixed(1)}/10`,
        detail: exam?.title || '',
        actor: student.fullName,
        targetClass: student.centerClass,
        targetStudentId: student.id,
      },
      ctx,
    );
    return deps.json({ ok: true, score, assignmentId: assignment?.id || null });
  }

  // 20. Teacher 1-Click Score Verification -> Instant Sync to Scorebook + Parent Notification
  if (pathname === '/api/v1/sync/score-verify' && method === 'POST') {
    if (!isStaffRole(user.role)) {
      return deps.json({ error: 'Chỉ Giáo viên hoặc Quản trị mới được duyệt điểm.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as {
      scoreId?: string;
      status?: 'VERIFIED' | 'FLAGGED' | 'REJECTED';
      adjustedScore?: number;
      teacherNote?: string;
    };
    const db = await deps.loadState(env, ctx);
    const target = (db.scores || []).find((s) => s.id === body.scoreId);
    if (!target) {
      return deps.json({ error: 'Không tìm thấy bản ghi điểm cần duyệt.' }, 404);
    }
    const nextStatus =
      body.status === 'FLAGGED' || body.status === 'REJECTED' ? body.status : 'VERIFIED';
    target.verificationStatus = nextStatus;
    if (
      typeof body.adjustedScore === 'number' &&
      Number.isFinite(body.adjustedScore) &&
      body.adjustedScore >= 0 &&
      body.adjustedScore <= 10
    ) {
      target.score = Math.round(body.adjustedScore * 100) / 100;
    }
    target.verified = nextStatus === 'VERIFIED';
    if (body.teacherNote && String(body.teacherNote).trim()) {
      target.aiSummary = String(body.teacherNote).trim().slice(0, 300);
    }
    target.verifiedBy = user.name;
    target.verifiedAt = new Date().toISOString();

    if (!Array.isArray(db.notifications)) db.notifications = [];
    db.notifications.unshift({
      id: `ntf-ver-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      title:
        nextStatus === 'VERIFIED'
          ? `Đã xác thực điểm ${target.subject}: ${target.studentName} (${target.score.toFixed(1)}/10)`
          : `Cần kiểm tra lại bài ${target.subject}: ${target.studentName}`,
      body: `${user.name} đã ${nextStatus === 'VERIFIED' ? 'xác thực và cập nhật sổ điểm' : 'đánh dấu cần đối chiếu lại'}${target.aiSummary ? ` · Nhận xét: ${target.aiSummary}` : ''}.`,
      channel: 'APP',
      targetRole: 'PARENT',
      read: false,
    });

    await deps.saveState(env, db);
    publishRealtimeEvent(
      env,
      {
        channel: 'scores',
        type: 'SCORE_VERIFIED',
        title: `Đã duyệt điểm ${target.subject} của ${target.studentName}: ${target.score.toFixed(1)}/10`,
        actor: user.name,
        targetStudentId: target.studentId,
      },
      ctx,
    );
    return deps.json({ ok: true, score: target });
  }

  // 21. Timetable Change Read Receipt ("Đã xem & Xác nhận")
  if (pathname === '/api/v1/sync/timetable-ack' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      eventId?: string;
      studentId?: string;
    };
    const eventId = String(body.eventId || '').trim();
    if (!eventId) {
      return deps.json({ error: 'Thiếu mã sự kiện thay đổi lịch học.' }, 400);
    }
    const db = await deps.loadState(env, ctx);
    if (!Array.isArray(db.timetableChangeAcks)) db.timetableChangeAcks = [];
    const existing = db.timetableChangeAcks.find(
      (a) => a.eventId === eventId && a.userId === user.id,
    );
    if (!existing) {
      db.timetableChangeAcks.unshift({
        id: `ack-${Date.now().toString(36)}`,
        eventId,
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        studentId: body.studentId || user.linkedStudentId,
        ackedAt: new Date().toISOString(),
      });
      db.timetableChangeAcks = db.timetableChangeAcks.slice(0, 600);
      await deps.saveState(env, db);
      publishRealtimeEvent(
        env,
        {
          channel: 'timetable',
          type: 'TIMETABLE_ACK',
          title: `${user.name} đã xác nhận lịch học mới`,
          actor: user.name,
        },
        ctx,
      );
    }
    return deps.json({ ok: true, acked: true });
  }

  // 22. Issue Signed Personal Calendar (.ics) Subscription URL
  if (pathname === '/api/v1/sync/calendar-token' && method === 'GET') {
    const linkedStudentIds = Array.from(
      new Set([
        ...(user.linkedStudentId ? [user.linkedStudentId] : []),
        ...(Array.isArray(user.linkedStudentIds) ? user.linkedStudentIds : []),
      ]),
    );
    const token = await createCalendarSubscriptionToken(
      {
        sub: user.id,
        name: user.name,
        role: user.role,
        linkedStudentIds,
        linkedTeacherId: user.linkedTeacherId,
      },
      env.SESSION_SECRET,
    );
    const icsUrl = `${url.origin}/api/v1/sync/calendar.ics?token=${encodeURIComponent(token)}`;
    const webcalUrl = icsUrl.replace(/^https?:/, 'webcal:');
    return deps.json({ ok: true, icsUrl, webcalUrl });
  }

  // 23. Unified 360° Student Timeline (Ownership Enforced)
  const timelineMatch = pathname.match(/^\/api\/v1\/sync\/timeline\/([^/]+)$/);
  if (timelineMatch && method === 'GET') {
    const studentId = decodeURIComponent(timelineMatch[1]);
    if (!canUserAccessStudent(user, studentId)) {
      return deps.json({ error: 'Không có quyền xem hồ sơ 360° của học sinh này.' }, 403);
    }
    const db = await deps.loadState(env, ctx);
    const items = buildStudent360Timeline(db, studentId);
    return deps.json({ ok: true, studentId, items });
  }

  // 24. Direct Indexed D1 SQL Reads for Pending Scores & Timetable
  if (pathname === '/api/v1/d1/scores/pending' && method === 'GET') {
    if (!isStaffRole(user.role)) return deps.json({ error: 'Không đủ quyền truy cập dữ liệu D1.' }, 403);
    const db = await deps.loadState(env, ctx);
    const result = await queryPendingScoresDirectD1(env.DB, db, {
      centerClass: url.searchParams.get('centerClass') || undefined,
      subject: url.searchParams.get('subject') || undefined,
      page: Number(url.searchParams.get('page') || 1),
      pageSize: Number(url.searchParams.get('pageSize') || 25),
    });
    return deps.json(result);
  }

  if (pathname === '/api/v1/d1/timetable' && method === 'GET') {
    const db = await deps.loadState(env, ctx);
    const result = await queryTimetableDirectD1(env.DB, db, {
      centerClass: url.searchParams.get('centerClass') || undefined,
      teacherId: url.searchParams.get('teacherId') || undefined,
      day: url.searchParams.get('day') || undefined,
    });
    return deps.json(result);
  }

  // 25. Cloudflare Infrastructure Control Plane (D1 Normalized Tables, KV Domain Cache, R2 Offload)
  if (pathname === '/api/v1/infra/status' && method === 'GET') {
    if (!isAdminRole(user.role) && user.role !== 'MANAGER') {
      return deps.json({ error: 'Chỉ Quản trị viên hoặc Quản lý mới được xem hạ tầng Cloudflare.' }, 403);
    }
    const db = await deps.loadState(env, ctx);
    const [d1Counts, kvEpochs, r2Items] = await Promise.all([
      env.DB ? getD1RelationalCounts(env.DB) : Promise.resolve(null),
      getEdgeCacheTagEpochs(env),
      listR2Media(env, 200).catch(() => []),
    ]);
    const inlineStats = countInlineBase64Images(db);
    const r2TotalBytes = r2Items.reduce((acc, i) => acc + Number(i.sizeBytes || 0), 0);
    return deps.json({
      ok: true,
      architecture: 'DETERMINISTIC_FIRST_HYBRID',
      d1Attached: Boolean(env.DB),
      kvAttached: Boolean(env.NHANTRI_KV),
      r2Attached: Boolean(env.MEDIA_BUCKET),
      realtimeAttached: Boolean(env.REALTIME_HUB),
      d1Counts,
      kvTagEpochs: kvEpochs,
      r2Stats: {
        objectCount: r2Items.length,
        totalBytes: r2TotalBytes,
      },
      inlineBase64: inlineStats,
      enableOptionalAiBoost: false,
      optionalAiConfigured: false,
      zeroLlmCore: true,
      stateVersion: db.stateVersion || 1,
    });
  }

  if (pathname === '/api/v1/infra/sync-d1' && method === 'POST') {
    if (!isAdminRole(user.role) && user.role !== 'MANAGER') {
      return deps.json({ error: 'Chỉ Quản trị viên mới được đồng bộ bảng D1.' }, 403);
    }
    const started = Date.now();
    const db = await deps.loadState(env, ctx);
    const counts = env.DB ? await syncRelationalD1Tables(env.DB, db) : null;
    await appendAuditLogD1(env.DB, {
      actorName: user.name,
      actorRole: user.role,
      action: 'INFRA_SYNC_D1',
      targetType: 'D1',
      detail: counts ? `Synced ${counts.students} HS, ${counts.timetableSlots} TKB, ${counts.scoreRecords} điểm` : 'Local mode',
      ipAddress: getClientIp(request),
    });
    return deps.json({ ok: true, counts, elapsedMs: Math.max(1, Date.now() - started) });
  }

  if (pathname === '/api/v1/infra/purge-cache' && method === 'POST') {
    if (!isAdminRole(user.role) && user.role !== 'MANAGER') {
      return deps.json({ error: 'Chỉ Quản trị viên mới được làm mới KV Cache.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as { tags?: string[] };
    const allowed = new Set<string>(ALL_EDGE_CACHE_TAGS);
    const requested = Array.isArray(body.tags)
      ? (body.tags.filter((t) => allowed.has(t)) as EdgeCacheTag[])
      : ALL_EDGE_CACHE_TAGS;
    const tags = requested.length > 0 ? requested : ALL_EDGE_CACHE_TAGS;
    const result = await purgeEdgeCacheTags(env, tags, ctx);
    return deps.json({ ok: true, ...result });
  }

  if (pathname === '/api/v1/infra/offload-r2' && method === 'POST') {
    if (!isAdminRole(user.role) && user.role !== 'MANAGER') {
      return deps.json({ error: 'Chỉ Quản trị viên mới được chuyển ảnh minh chứng sang R2.' }, 403);
    }
    const db = await deps.loadState(env, ctx);
    const result = await offloadInlineBase64ImagesToR2(env, db, user.name);
    if (result.migratedCount > 0) {
      await deps.saveState(env, db);
    }
    return deps.json({ ok: true, ...result });
  }

  // 26. Full Official Cloudflare D1 + KV + R2 Hydration (locks production mode, syncs D1 SQL + KV + R2 backup)
  if (pathname === '/api/v1/infra/hydrate-all' && method === 'POST') {
    if (!isAdminRole(user.role)) {
      return deps.json({ error: 'Chỉ Admin/SuperAdmin mới được nạp toàn bộ dữ liệu chính thức lên D1 + KV + R2.' }, 403);
    }
    const started = Date.now();
    const db = await deps.loadState(env, ctx);
    db.productionMode = true;
    db.productionActivatedAt = db.productionActivatedAt || new Date().toISOString();
    if (db.authPolicy) {
      db.authPolicy.allowDemoPreview = false;
    }

    const r2Offload = await offloadInlineBase64ImagesToR2(env, db, user.name);
    await deps.saveState(env, db);
    const d1Counts = env.DB ? await syncRelationalD1Tables(env.DB, db) : null;
    const kvPurge = await purgeEdgeCacheTags(env, ALL_EDGE_CACHE_TAGS, ctx);

    let r2BackupKey: string | null = null;
    if (env.MEDIA_BUCKET) {
      try {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        r2BackupKey = `backups/official-hydrate-${stamp}.json`;
        await env.MEDIA_BUCKET.put(
          r2BackupKey,
          JSON.stringify({
            schemaVersion: 2,
            hydratedAt: new Date().toISOString(),
            hydratedBy: user.email || user.name,
            productionMode: true,
            data: db,
          }),
          {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
          },
        );
      } catch {
        r2BackupKey = null;
      }
    }

    await appendAuditLogD1(env.DB, {
      actorName: user.name,
      actorRole: user.role,
      action: 'INFRA_HYDRATE_CLOUDFLARE_ALL',
      targetType: 'CLOUDFLARE',
      detail: `Hydrated D1 + KV + R2 (v${db.stateVersion || 1}, offload=${r2Offload.migratedCount}, backup=${r2BackupKey || 'none'})`,
      ipAddress: getClientIp(request),
    });

    return deps.json({
      ok: true,
      productionMode: true,
      stateVersion: db.stateVersion || 1,
      d1Counts,
      r2Offload,
      r2BackupKey,
      kvPurgedTags: kvPurge.purgedTags,
      elapsedMs: Math.max(1, Date.now() - started),
      message:
        'Đã nạp và đồng bộ toàn bộ dữ liệu chính thức lên Cloudflare D1 + KV + R2 (đã khóa chế độ chính thức, tắt hoàn toàn dữ liệu mẫu).',
    });
  }

  return null;
}
