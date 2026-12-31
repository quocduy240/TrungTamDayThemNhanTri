import { getVietnamClock } from '../src/lib/quickClassEngine.ts';
import { dispatchUpcomingReminders } from '../src/lib/reminderDispatcher.ts';
import {
  safePublicErrorMessage,
  sanitizeJsonPayload,
} from '../src/lib/securityGuards.ts';
import { buildDatabaseSnapshotPackage } from '../src/lib/operationsEngine.ts';
import type { DatabaseState, UserRole } from '../src/types.ts';
import { handleEdgePlatformRoutes } from './lib/edgeRoutes.ts';
import { serveHomeSsrShell } from './lib/homeSsrShell.ts';
import { processPendingEdgeJobs } from './lib/jobQueue.ts';
import { handleLeadsAnalyticsRoutes } from './lib/leadsAnalyticsRoutes.ts';
import { handleLearningRadarRoutes } from './lib/learningRadarRoutes.ts';
import { handleNhanTriExamRoutes } from './lib/nhantriExamRoutes.ts';
import { handleNotebookLabelRoutes } from './lib/notebookLabelRoutes.ts';
import { handleParentDigestRoutes } from './lib/parentDigestRoutes.ts';
import { handlePocketCheckinRoutes } from './lib/pocketCheckinRoutes.ts';
import { handlePracticeArenaRoutes } from './lib/practiceArenaRoutes.ts';
import { handleProgressCardRoutes } from './lib/progressCardRoutes.ts';
import { serveBrandGalleryFromR2 } from './lib/r2Media.ts';
import {
  SECURITY_HEADERS,
  enforceBodySizeLimit,
  getRequestUser,
  isWorkerRateLimitedDistributed,
  verifyMutationOrigin,
} from './lib/security.ts';
import { handleSeoEdgeRoutes } from './lib/seoEdgeRoutes.ts';
import {
  handleSocialPublisherRoutes,
  processScheduledSocialPosts,
} from './lib/socialPublisherRoutes.ts';
import {
  loadState as loadStateFromEdge,
  loadStateReadOnly as loadStateReadOnlyFromEdge,
  saveState as saveStateToEdge,
} from './lib/storage.ts';
import { handleTuitionWebhookRoutes } from './lib/tuitionWebhookRoutes.ts';
import {
  WorkerStateConflictError,
  type WorkerEnv,
  type WorkerExecutionContext,
} from './lib/types.ts';
import { handleUnifiedLeadRoutes } from './lib/unifiedLeadsRoutes.ts';
import { handleAuthAndAccessRoutes } from './routes/authAndAccessRoutes.ts';
import { handleAuthBridgeAndRbacRoutes } from './routes/authBridgeAndRbacRoutes.ts';
import { handleBootstrapAndConfigRoutes } from './routes/bootstrapAndConfigRoutes.ts';
import { handleContentAndCommunityRoutes } from './routes/contentAndCommunityRoutes.ts';
import { handleExamStudioAndMediaRoutes } from './routes/examStudioAndMediaRoutes.ts';
import {
  json,
  type WorkerRouteContext,
  type WorkerRouteHandler,
} from './routes/routeContext.ts';
import { handleScoresAndGdptRoutes } from './routes/scoresAndGdptRoutes.ts';
import { handleScoresCircular22Routes } from './routes/scoresCircular22Routes.ts';
import { handleScoresSchoolGradebookRoutes } from './routes/scoresSchoolGradebookRoutes.ts';
import { handleSocialAndDeterministicAiRoutes } from './routes/socialAndDeterministicAiRoutes.ts';
import { handleStudentProfilesAndClassesRoutes } from './routes/studentProfilesAndClassesRoutes.ts';
import { handleStudentsAndAttendanceRoutes } from './routes/studentsAndAttendanceRoutes.ts';
import { handleSystemAdminAndBackupRoutes } from './routes/systemAdminAndBackupRoutes.ts';
import { handleTeacherLeavesAndPayrollRoutes } from './routes/teacherLeavesAndPayrollRoutes.ts';
import { handleTeachersRoutes } from './routes/teachersRoutes.ts';
import { handleTimetableAndTeachersRoutes } from './routes/timetableAndTeachersRoutes.ts';
import { handleTimetableExtrasAndGroupsRoutes } from './routes/timetableExtrasAndGroupsRoutes.ts';
import { handleTuitionAndReportsRoutes } from './routes/tuitionAndReportsRoutes.ts';
import { handleWorkspaceProjectionRoutes } from './routes/workspaceProjectionRoutes.ts';
import { handleClosedLoopRoutes } from './routes/closedLoopRoutes.ts';
import { handleStudentPortfolioRoutes } from './routes/studentPortfolioRoutes.ts';
import { handleMermaidDiagramRoutes } from './routes/mermaidDiagramRoutes.ts';
import { handleArticleCoverRoutes } from './routes/articleCoverRoutes.ts';

export { NhanTriRealtimeHub } from './lib/realtimeHub.ts';
export type { WorkerEnv } from './lib/types.ts';

const DOMAIN_ROUTERS: readonly WorkerRouteHandler[] = [
  handleArticleCoverRoutes,
  handleMermaidDiagramRoutes,
  handleBootstrapAndConfigRoutes,
  handleAuthAndAccessRoutes,
  handleAuthBridgeAndRbacRoutes,
  handleWorkspaceProjectionRoutes,
  (c) => handleUnifiedLeadRoutes(c),
  (c) => handlePocketCheckinRoutes(c),
  (c) => handleParentDigestRoutes(c),
  (c) => handlePracticeArenaRoutes(c),
  (c) => handleLeadsAnalyticsRoutes(c),
  (c) => handleTuitionWebhookRoutes(c),
  (c) => handleSocialPublisherRoutes(c),
  (c) => handleNotebookLabelRoutes(c),
  (c) => handleProgressCardRoutes(c),
  (c) => handleLearningRadarRoutes(c),
  (c) => handleNhanTriExamRoutes(c),
  handleClosedLoopRoutes,
  handleStudentPortfolioRoutes,
  handleStudentsAndAttendanceRoutes,
  handleStudentProfilesAndClassesRoutes,
  handleTeachersRoutes,
  handleTeacherLeavesAndPayrollRoutes,
  handleTimetableExtrasAndGroupsRoutes,
  handleTimetableAndTeachersRoutes,
  handleTuitionAndReportsRoutes,
  handleScoresAndGdptRoutes,
  handleScoresSchoolGradebookRoutes,
  handleScoresCircular22Routes,
  handleContentAndCommunityRoutes,
  handleSocialAndDeterministicAiRoutes,
  handleExamStudioAndMediaRoutes,
  handleSystemAdminAndBackupRoutes,
];

export async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  ctx?: WorkerExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  const originDenied = verifyMutationOrigin(request, pathname, (data, status) => json(data, status));
  if (originDenied) return originDenied;

  const sizeDenied = enforceBodySizeLimit(request, pathname, (data, status) => json(data, status));
  if (sizeDenied) return sizeDenied;

  const loadState = (e: WorkerEnv) => loadStateFromEdge(e, ctx);
  const saveState = (e: WorkerEnv, s: DatabaseState, expectedVersion?: number) =>
    saveStateToEdge(e, s, expectedVersion, ctx);

  if (pathname.startsWith('/api/v1/ai/') && method === 'POST') {
    if (await isWorkerRateLimitedDistributed(request, env, 'ai-edge', 30, 5 * 60_000)) {
      return json(
        { error: 'Bạn đang gửi quá nhiều yêu cầu AI liên tiếp. Vui lòng chờ vài phút rồi thử lại.' },
        429,
      );
    }
  }

  const edgePlatformResponse = await handleEdgePlatformRoutes(request, env, ctx, pathname, {
    loadState: (e, c) => loadStateFromEdge(e, c ?? ctx),
    saveState: (e, db) => saveState(e, db),
    json,
  });
  if (edgePlatformResponse) {
    return edgePlatformResponse;
  }

  const user = await getRequestUser(request, env);

  const requireRole = (roles?: UserRole[]): Response | null => {
    if (!user) {
      return json({ error: 'Vui lòng đăng nhập phiên làm việc để thực hiện thao tác này.' }, 401);
    }
    if (roles && roles.length > 0) {
      const allowed =
        roles.includes(user.role) ||
        (user.role === 'SUPER_ADMIN' && (roles.includes('ADMIN') || roles.includes('MANAGER'))) ||
        (user.role === 'ADMIN' && roles.includes('MANAGER'));
      if (!allowed) {
        return json({ error: 'Tài khoản hiện tại không đủ quyền truy cập chức năng này.' }, 403);
      }
    }
    return null;
  };

  const readJson = async <T = Record<string, unknown>>(): Promise<T> => {
    try {
      const parsed = await request.json();
      return sanitizeJsonPayload(parsed) as T;
    } catch {
      return {} as T;
    }
  };

  const routeContext: WorkerRouteContext = {
    request,
    method,
    pathname,
    url,
    env,
    ctx,
    user,
    requireRole,
    readJson,
    json,
    loadState,
    saveState,
  };

  for (const routeHandler of DOMAIN_ROUTERS) {
    const response = await routeHandler(routeContext);
    if (response) return response;
  }

  return json({ error: 'Không tìm thấy endpoint API.' }, 404);
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx?: { waitUntil(promise: Promise<unknown>): void },
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, ctx);
      } catch (err) {
        if (err instanceof WorkerStateConflictError) {
          return json(
            {
              error: err.message,
              conflict: true,
              currentVersion: err.currentVersion,
            },
            409,
          );
        }
        return json(
          { error: safePublicErrorMessage(err, 'Máy chủ tạm thời gặp sự cố. Vui lòng thử lại sau.') },
          500,
        );
      }
    }

    const directBrandMatch = url.pathname.match(
      /^\/media\/brand-gallery\/([A-Fa-f])\/([a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg))$/,
    );
    if (request.method === 'GET' && directBrandMatch) {
      return serveBrandGalleryFromR2(
        request,
        env,
        directBrandMatch[1].toUpperCase(),
        directBrandMatch[2],
        ctx,
      );
    }

    const readOnlyLoader = (e: WorkerEnv) => loadStateReadOnlyFromEdge(e, ctx);
    const seoResponse = await handleSeoEdgeRoutes(request, env, readOnlyLoader, ctx);
    if (seoResponse) return seoResponse;

    const homeSsrResponse = await serveHomeSsrShell(request, env, ctx, readOnlyLoader);
    if (homeSsrResponse) return homeSsrResponse;

    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      const contentType = (assetRes.headers.get('content-type') || '').toLowerCase();
      if (
        url.pathname.startsWith('/assets/') &&
        (!assetRes.ok || contentType.includes('text/html'))
      ) {
        return new Response('Asset not found', {
          status: 404,
          headers: {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }
      const headers = new Headers(assetRes.headers);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        headers.set(k, v);
      }
      if (url.pathname.startsWith('/assets/')) {
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (
        url.pathname === '/' ||
        url.pathname === '/index.html' ||
        url.pathname === '/sw.js' ||
        url.pathname === '/registerSW.js' ||
        url.pathname === '/manifest.webmanifest' ||
        contentType.includes('text/html')
      ) {
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      });
    }
    return new Response('Static assets binding (ASSETS) not configured.', { status: 404 });
  },

  async scheduled(_controller: unknown, env: WorkerEnv): Promise<void> {
    const db = await loadStateFromEdge(env);
    const reminderResult = await dispatchUpcomingReminders(db, { triggeredBy: 'CRON' });

    if (env.MEDIA_BUCKET) {
      try {
        const vnDate = getVietnamClock().isoDate;
        const dailyKey = `backups/nhantri-${vnDate}.json`;
        const existing =
          typeof env.MEDIA_BUCKET.head === 'function'
            ? await env.MEDIA_BUCKET.head(dailyKey)
            : (await env.MEDIA_BUCKET.list({ prefix: dailyKey, limit: 1 })).objects?.[0] || null;
        if (!existing) {
          const snapshot = await buildDatabaseSnapshotPackage(db);
          await env.MEDIA_BUCKET.put(dailyKey, JSON.stringify(snapshot), {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
          });
          const listed = await env.MEDIA_BUCKET.list({ prefix: 'backups/', limit: 80 });
          const sorted = (listed.objects || []).sort(
            (a, b) => new Date(b.uploaded).getTime() - new Date(a.uploaded).getTime(),
          );
          if (sorted.length > 30) {
            await env.MEDIA_BUCKET.delete(sorted.slice(30).map((o) => o.key));
          }
        }
      } catch {
        // Non-blocking R2 nightly backup
      }
    }

    let jobsProcessed = 0;
    try {
      const jobsResult = await processPendingEdgeJobs(env, db, 8);
      jobsProcessed = jobsResult.processed;
    } catch {
      // Non-blocking background queue drain
    }

    try {
      await processScheduledSocialPosts(env);
    } catch {
      // Non-blocking social scheduler
    }

    const didMutateState =
      reminderResult.dispatchedCount > 0 || reminderResult.logs.length > 0 || jobsProcessed > 0;
    if (didMutateState) {
      await saveStateToEdge(env, db);
    }
  },

  async queue(
    batch: { messages: Array<{ body: unknown; ack?: () => void; retry?: () => void }> },
    env: WorkerEnv,
  ): Promise<void> {
    const db = await loadStateFromEdge(env);
    try {
      await processPendingEdgeJobs(env, db, Math.max(5, batch.messages.length));
      for (const msg of batch.messages) {
        msg.ack?.();
      }
    } catch {
      for (const msg of batch.messages) {
        msg.retry?.();
      }
    }
  },
};
