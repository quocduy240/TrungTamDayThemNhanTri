import {
  type WorkerRouteContext,
  getPolicy,
  appendAuditLog,
  SAFE_R2_BACKUP_RE,
} from './routeContext.ts';
import { getVietnamClock } from '../../src/lib/quickClassEngine.ts';
import { sanitizeSchoolCatalog } from '../../src/lib/schoolCatalog.ts';
import { applySiteConfigOverride } from '../../src/lib/domainMutations.ts';
import { auditDatabaseHealth, repairDatabaseHealth } from '../../src/lib/workspaceIntegrity.ts';
import type { DatabaseState } from '../../src/types.ts';
import { buildDatabaseSnapshotPackage, restoreArchivedStudent, restoreArchivedTeacher, validateSnapshotPackage } from '../../src/lib/operationsEngine.ts';
import { getD1RelationalCounts, getKvBootstrapCache, syncRelationalD1Tables } from '../lib/storage.ts';
import { listR2Media } from '../lib/r2Media.ts';

export async function handleSystemAdminAndBackupRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState, saveState } = c;

  // DATA HEALTH AUDIT & 1-CLICK AUTO-REPAIR
  if (method === 'GET' && pathname === '/api/v1/system/data-health') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({ report: auditDatabaseHealth(db) });
  }


  if (method === 'GET' && pathname === '/api/v1/system/diagnostics') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    let d1GdptSummariesCount = 0;
    let d1RelationalCounts = null;
    if (env.DB) {
      try {
        const row = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM subject_summaries').first<{ cnt: number }>();
        d1GdptSummariesCount = Number(row?.cnt || 0);
      } catch {
        d1GdptSummariesCount = 0;
      }
      d1RelationalCounts = await getD1RelationalCounts(env.DB);
    }
    let r2MediaCount = 0;
    if (env.MEDIA_BUCKET) {
      try {
        const items = await listR2Media(env, 250);
        r2MediaCount = items.length;
      } catch {
        r2MediaCount = 0;
      }
    }
    const kvCacheReady = Boolean(await getKvBootstrapCache(env));
    const geminiKey = (env.GEMINI_API_KEY || '').trim();
    return json({
      runtime: 'CLOUDFLARE_WORKERS',
      stateVersion: db.stateVersion || 1,
      storage: {
        d1Bound: Boolean(env.DB),
        d1GdptSummariesCount,
        r2Bound: Boolean(env.MEDIA_BUCKET),
        r2MediaCount,
        kvBound: Boolean(env.NHANTRI_KV),
        kvCacheReady,
        localUploadsCount: 0,
        d1RelationalCounts,
      },
      counts: {
        students: db.students.length,
        teachers: db.teachers.length,
        rooms: db.rooms.length,
        timetableSlots: db.timetable.length,
        scores: db.scores.length,
        tuition: db.tuition.length,
        auditLogs: (db.auditLogs || []).length,
      },
      security: {
        sessionSecretConfigured: Boolean(env.SESSION_SECRET?.trim()),
        geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
        adminPasscodeConfigured: Boolean(env.ADMIN_PASSCODE?.trim() || db.adminPasscodeHash),
        bankWebhookConfigured: Boolean(env.BANK_WEBHOOK_SECRET?.trim()),
        productionMode: Boolean(db.productionMode),
        firestoreDecoupled: true,
        tokenRevocationEnabled: true,
      },
      timestamp: new Date().toISOString(),
    });
  }

  if (method === 'POST' && pathname === '/api/v1/system/d1-sync-relational') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!env.DB) {
      return json({ error: 'Cloudflare D1 binding (DB) chưa được gắn trong môi trường này.' }, 503);
    }
    const counts = await syncRelationalD1Tables(env.DB, db);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'D1_RELATIONAL_SYNC',
      targetLabel: 'nhantri-db',
      detail: `Đồng bộ 7 bảng SQL D1 (${counts.students} HS, ${counts.teachers} GV, ${counts.timetableSlots} TKB, ${counts.scoreRecords} điểm, ${counts.tuitionRecords} học phí).`,
    });
    await saveState(env, db);
    return json({
      ok: true,
      syncedToD1: true,
      message: 'Đã đồng bộ toàn bộ dữ liệu hoạt động sang 7 bảng SQL của Cloudflare D1 thành công.',
      counts,
    });
  }

  if (method === 'GET' && pathname === '/api/v1/system/backup') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const snapshot = await buildDatabaseSnapshotPackage(db);
    return json(snapshot);
  }

  if (method === 'POST' && pathname === '/api/v1/system/restore') {
    const denied = requireRole(['SUPER_ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ snapshot?: unknown; dryRun?: boolean; confirmPhrase?: string }>();
    try {
      const { preview, parsedData } = await validateSnapshotPackage(db, b.snapshot);
      if (b.dryRun !== false) {
        return json({ dryRun: true, preview });
      }
      const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
      if (phrase !== 'KHOI PHUC NHAN TRI') {
        return json(
          { error: 'Vui lòng nhập chính xác cụm xác nhận "KHOI PHUC NHAN TRI" để khôi phục toàn bộ CSDL.' },
          400,
        );
      }

      // Automatic pre-restore safety snapshot to Cloudflare R2 before overwriting D1 + KV
      let preRestoreBackupKey: string | undefined;
      if (env.MEDIA_BUCKET) {
        try {
          const safetySnapshot = await buildDatabaseSnapshotPackage(db);
          const stamp = new Date().toISOString().replace(/[:.]/g, '-');
          preRestoreBackupKey = `backups/pre-restore-${stamp}.json`;
          await env.MEDIA_BUCKET.put(preRestoreBackupKey, JSON.stringify(safetySnapshot), {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
          });
        } catch {
          preRestoreBackupKey = undefined;
        }
      }

      if (!Array.isArray(parsedData.auditLogs)) parsedData.auditLogs = [];
      parsedData.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        createdAt: new Date().toISOString(),
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'DATABASE_SNAPSHOT_RESTORED',
        targetLabel: `v${preview.incomingStateVersion} (${preview.exportedAt.slice(0, 16)})`,
        detail: `Khôi phục toàn bộ CSDL từ bản sao lưu SHA-256 (${preview.checksumSha256.slice(0, 12)}...)${
          preRestoreBackupKey ? ` · Đã chụp bản an toàn R2: ${preRestoreBackupKey}` : ''
        }.`,
      });
      const nextVersion = await saveState(env, parsedData);
      return json({ restored: true, preview, stateVersion: nextVersion, preRestoreBackupKey });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Tệp sao lưu không hợp lệ.' }, 400);
    }
  }

  const restoreArchStudentMatch = pathname.match(/^\/api\/v1\/archives\/students\/([^/]+)\/restore$/);
  if (method === 'POST' && restoreArchStudentMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    try {
      const result = restoreArchivedStudent(db, restoreArchStudentMatch[1], {
        email: user!.email,
        role: user!.role,
      });
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion });
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể khôi phục hồ sơ học sinh.' },
        404,
      );
    }
  }

  const restoreArchTeacherMatch = pathname.match(/^\/api\/v1\/archives\/teachers\/([^/]+)\/restore$/);
  if (method === 'POST' && restoreArchTeacherMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    try {
      const result = restoreArchivedTeacher(db, restoreArchTeacherMatch[1], {
        email: user!.email,
        role: user!.role,
      });
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion });
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể khôi phục hồ sơ giáo viên.' },
        404,
      );
    }
  }


  if (method === 'GET' && pathname === '/api/v1/system/auto-backups') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    if (!env.MEDIA_BUCKET) {
      return json({ storage: 'R2', backups: [] });
    }
    const listed = await env.MEDIA_BUCKET.list({ prefix: 'backups/', limit: 60 });
    const backups = (listed.objects || [])
      .map((obj) => ({
        key: obj.key,
        filename: obj.key.replace(/^backups\//, ''),
        createdAt: obj.uploaded instanceof Date ? obj.uploaded.toISOString() : String(obj.uploaded),
        sizeBytes: obj.size,
        storage: 'R2' as const,
      }))
      .filter((b) => SAFE_R2_BACKUP_RE.test(b.filename))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30);
    return json({ storage: 'R2', backups });
  }

  if (method === 'POST' && pathname === '/api/v1/system/auto-backups/run') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    if (!env.MEDIA_BUCKET) {
      return json({ error: 'Chưa gắn kết Cloudflare R2 (MEDIA_BUCKET) cho sao lưu tự động.' }, 503);
    }
    const db = await loadState(env);
    const snapshot = await buildDatabaseSnapshotPackage(db);
    const datePart = getVietnamClock().isoDate;
    const tag = Date.now().toString(36).slice(-4);
    const filename = `nhantri-${datePart}-${tag}.json`;
    const key = `backups/${filename}`;
    const serialized = JSON.stringify(snapshot);
    await env.MEDIA_BUCKET.put(key, serialized, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    const listed = await env.MEDIA_BUCKET.list({ prefix: 'backups/', limit: 80 });
    const sorted = (listed.objects || []).sort(
      (a, b) => new Date(b.uploaded).getTime() - new Date(a.uploaded).getTime(),
    );
    if (sorted.length > 30) {
      await env.MEDIA_BUCKET.delete(sorted.slice(30).map((o) => o.key));
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'AUTO_BACKUP_CREATED',
      targetLabel: filename,
      detail: `Tạo bản sao lưu R2 ${filename} (SHA-256 ${snapshot.checksumSha256.slice(0, 10)}...).`,
    });
    await saveState(env, db);
    return json(
      {
        backup: {
          key,
          filename,
          createdAt: snapshot.exportedAt,
          sizeBytes: serialized.length,
          storage: 'R2',
          checksumSha256: snapshot.checksumSha256,
        },
      },
      201,
    );
  }

  const restoreAutoBackupMatch = pathname.match(/^\/api\/v1\/system\/auto-backups\/([^/]+)\/restore$/);
  if (method === 'POST' && restoreAutoBackupMatch) {
    const denied = requireRole(['SUPER_ADMIN']);
    if (denied) return denied;
    const filename = decodeURIComponent(restoreAutoBackupMatch[1]).trim();
    if (!SAFE_R2_BACKUP_RE.test(filename) || !env.MEDIA_BUCKET) {
      return json({ error: 'Không tìm thấy bản sao lưu tự động hợp lệ.' }, 404);
    }
    const obj = await env.MEDIA_BUCKET.get(`backups/${filename}`);
    if (!obj) return json({ error: 'Bản sao lưu không tồn tại trên R2.' }, 404);
    try {
      const rawJson = JSON.parse(await obj.text());
      const db = await loadState(env);
      const { preview, parsedData } = await validateSnapshotPackage(db, rawJson);
      const b = await readJson<{ dryRun?: boolean; confirmPhrase?: string }>();
      if (b.dryRun !== false) {
        return json({ dryRun: true, filename, preview });
      }
      const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
      if (phrase !== 'KHOI PHUC NHAN TRI') {
        return json(
          { error: 'Vui lòng nhập chính xác "KHOI PHUC NHAN TRI" để khôi phục từ bản sao lưu R2.' },
          400,
        );
      }
      if (!Array.isArray(parsedData.auditLogs)) parsedData.auditLogs = [];
      parsedData.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        createdAt: new Date().toISOString(),
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'AUTO_BACKUP_RESTORED',
        targetLabel: filename,
        detail: `Khôi phục CSDL từ bản sao lưu R2 ${filename} (SHA-256 ${preview.checksumSha256.slice(0, 12)}...).`,
      });
      const nextVersion = await saveState(env, parsedData);
      return json({ restored: true, filename, preview, stateVersion: nextVersion });
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Bản sao lưu R2 bị hỏng hoặc không hợp lệ.' },
        400,
      );
    }
  }


  if (method === 'POST' && pathname === '/api/v1/system/data-health/repair') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = repairDatabaseHealth(db);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'DATA_HEALTH_REPAIR',
      targetLabel: `Điểm sức khỏe: ${result.reportAfter.healthyScore}/100`,
      detail:
        result.summary.length > 0
          ? result.summary.join(' ')
          : 'Kiểm tra toàn vẹn dữ liệu: CSDL đã đạt chuẩn, không cần sửa lỗi.',
    });
    await saveState(env, db);
    return json(result);
  }


  if (method === 'POST' && pathname === '/api/v1/system/hydrate-from-cloud') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const payload = await readJson<Record<string, unknown>>();
    const applied: string[] = [];
    if (payload.siteConfigOverrides && typeof payload.siteConfigOverrides === 'object') {
      applySiteConfigOverride(
        db,
        payload.siteConfigOverrides as Record<string, unknown>,
        user!.email,
        user!.role === 'SUPER_ADMIN',
      );
      applied.push('siteConfig');
    }
    if (Array.isArray(payload.courses) && payload.courses.length > 0) {
      db.courses = payload.courses as DatabaseState['courses'];
      applied.push(`courses(${payload.courses.length})`);
    }
    if (Array.isArray(payload.schools) && payload.schools.length > 0) {
      db.schools = sanitizeSchoolCatalog(payload.schools as DatabaseState['schools']);
      applied.push(`schools(${db.schools.length})`);
    }
    if (Array.isArray(payload.campuses) && payload.campuses.length > 0) {
      db.campuses = payload.campuses as DatabaseState['campuses'];
      applied.push(`campuses(${payload.campuses.length})`);
    }
    if (Array.isArray(payload.rooms) && payload.rooms.length > 0) {
      db.rooms = payload.rooms as DatabaseState['rooms'];
      applied.push(`rooms(${payload.rooms.length})`);
    }
    if (Array.isArray(payload.teachers) && payload.teachers.length > 0) {
      db.teachers = payload.teachers as DatabaseState['teachers'];
      applied.push(`teachers(${payload.teachers.length})`);
    }
    if (Array.isArray(payload.students) && payload.students.length > 0) {
      db.students = payload.students as DatabaseState['students'];
      applied.push(`students(${payload.students.length})`);
    }
    if (Array.isArray(payload.timetable) && payload.timetable.length > 0) {
      db.timetable = payload.timetable as DatabaseState['timetable'];
      applied.push(`timetable(${payload.timetable.length})`);
    }
    if (Array.isArray(payload.scores) && payload.scores.length > 0) {
      db.scores = payload.scores as DatabaseState['scores'];
      applied.push(`scores(${payload.scores.length})`);
    }
    if (Array.isArray(payload.attendance) && payload.attendance.length > 0) {
      db.attendance = payload.attendance as DatabaseState['attendance'];
      applied.push(`attendance(${payload.attendance.length})`);
    }
    if (Array.isArray(payload.tuition) && payload.tuition.length > 0) {
      db.tuition = payload.tuition as DatabaseState['tuition'];
      applied.push(`tuition(${payload.tuition.length})`);
    }
    if (Array.isArray(payload.expenses) && payload.expenses.length > 0) {
      db.expenses = payload.expenses as DatabaseState['expenses'];
      applied.push(`expenses(${payload.expenses.length})`);
    }
    if (Array.isArray(payload.exams) && payload.exams.length > 0) {
      db.exams = payload.exams as DatabaseState['exams'];
      applied.push(`exams(${payload.exams.length})`);
    }
    if (Array.isArray(payload.examArchives) && payload.examArchives.length > 0) {
      db.examArchives = payload.examArchives as DatabaseState['examArchives'];
      applied.push(`examArchives(${payload.examArchives.length})`);
    }
    if (Array.isArray(payload.scoreAuditLogs) && payload.scoreAuditLogs.length > 0) {
      db.scoreAuditLogs = payload.scoreAuditLogs as DatabaseState['scoreAuditLogs'];
      applied.push(`scoreAuditLogs(${payload.scoreAuditLogs.length})`);
    }
    db.productionMode = true;
    if (applied.length > 0) {
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'POLICY_UPDATE',
        targetLabel: 'Đồng bộ từ Cloud Firestore',
        detail: `Khôi phục dữ liệu thực từ Firestore: ${applied.join(', ')}.`,
      });
      await saveState(env, db);
    }
    return json({ hydrated: applied.length > 0, applied, stateVersion: db.stateVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/system/go-live-clean') {
    const denied = requireRole(['SUPER_ADMIN']);
    if (denied) return denied;
    const b = await readJson<{ confirmPhrase?: string; clearSampleContent?: boolean; clearSampleExams?: boolean }>();
    if (String(b.confirmPhrase || '').trim().toUpperCase() !== 'CHUYEN CHINH THUC') {
      return json(
        { error: 'Vui lòng nhập chính xác cụm xác nhận "CHUYEN CHINH THUC" để dọn sạch nội dung mẫu.' },
        400,
      );
    }
    const db = await loadState(env);
    const clearEditorial = b.clearSampleContent !== false;
    const clearExams = Boolean(b.clearSampleExams);
    db.productionMode = true;
    db.productionActivatedAt = new Date().toISOString();
    db.authPolicy = { ...getPolicy(db), allowDemoPreview: false };
    if (clearEditorial) {
      db.socialPosts = [];
      db.promoBanners = [];
      db.editorialArticles = [];
      db.communityPosts = [];
    }
    if (clearExams) {
      db.exams = [];
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'POLICY_UPDATE',
      targetLabel: 'Chế độ Hoạt động Chính thức (Production)',
      detail: `Đã tắt chế độ Demo/Mockdata và dọn sạch nội dung mẫu (${clearEditorial ? 'Tin bài/Banner/Cộng đồng' : 'Giữ nguyên bài viết'}${clearExams ? ', Kho đề mẫu' : ''}).`,
    });
    await saveState(env, db);
    return json({ productionMode: true, allowDemoPreview: false, stateVersion: db.stateVersion });
  }


  return null;
}
