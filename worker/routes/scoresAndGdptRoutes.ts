import {
  type WorkerRouteContext,
  getAllowedStudentIds,
  nowFormatted,
  todayIso,
  appendAuditLog,
  readExpectedVersion,
} from './routeContext.ts';
import { normalizePhoneVN } from '../../src/lib/identityPolicy.ts';
import { isSafeMediaOrImageUrl, safePublicErrorMessage } from '../../src/lib/securityGuards.ts';
import { studentBelongsToClass } from '../../src/lib/timetableEngine.ts';
import { extractClassBulkScoresToCsv, extractStudentExamPaperToCsv } from '../lib/deterministicExtractors.ts';
import { fuzzyMatchStudentInClass, normalizeExamType } from '../../src/lib/scoreSmartEngine.ts';
import { bulkImportScores } from '../../src/lib/smartBulkOperations.ts';
import { commitBulkTeacherScores, createPendingExamArchiveJob, failExamArchiveJob, finalizeExamArchiveJob, recordManualScoreEntry, verifyOrReviewExamArchive } from '../../src/lib/domainMutations.ts';
import type { AuthUser, DatabaseState, ScoreRecord } from '../../src/types.ts';
import { queryGdptGradebook, syncGdptBatchToD1 } from '../../src/lib/gdptD1Repository.ts';
import type { GdptBatchUpsertItem } from '../../src/lib/gdpt2018ScoreEngine.ts';
import { runAcademicYearRollover } from '../../src/lib/lifecycleEngine.ts';
import { WorkerStateConflictError } from '../lib/types.ts';
import { isWorkerRateLimited } from '../lib/security.ts';
import { decodeBase64ToBytes } from '../lib/r2Media.ts';
import {
  evaluateStudentRemedialTriggers,
  shouldTriggerScoreRemedial,
} from '../lib/closedLoopPedagogyCore.ts';
import { upsertStudentScoreAtomic } from '../lib/d1NormalizedWrites.ts';

export async function handleScoresAndGdptRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, ctx, user, requireRole, readJson, json, loadState, saveState } = c;

  // 7. SCORES & ATTENDANCE
  if (method === 'POST' && pathname === '/api/v1/scores') {
    const denied = requireRole();
    if (denied) return denied;
    const isStaff =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const student = db.students.find((s) => s.id === b.studentId);
    if (!student) return json({ error: 'Vui lòng chọn học sinh hợp lệ.' }, 400);
    if (!isStaff && !getAllowedStudentIds(user).includes(student.id)) {
      return json({ error: 'Bạn chỉ có thể cập nhật điểm cho học sinh thuộc tài khoản của mình.' }, 403);
    }
    const numericScore = Number(b.score);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 10) {
      return json({ error: 'Điểm số phải nằm trong thang điểm 0 – 10.' }, 400);
    }
    const record: ScoreRecord = {
      id: `sc-${Date.now()}`,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass,
      subject: String(b.subject || 'Toán').trim().slice(0, 80) || 'Toán',
      examType: normalizeExamType(b.examType) as ScoreRecord['examType'],
      score: Math.round(numericScore * 100) / 100,
      maxScore: 10,
      date: String(b.date || todayIso()).slice(0, 10),
      school: String(b.school || student.school).trim().slice(0, 120),
      source: isStaff
        ? ((b.source as ScoreRecord['source']) || 'TEACHER')
        : (b.source === 'AI_SCAN' ? 'AI_SCAN' : 'SELF_ENTRY'),
      verified: isStaff,
      aiSummary: b.aiSummary ? String(b.aiSummary).trim().slice(0, 400) : undefined,
      strengths: Array.isArray(b.strengths)
        ? b.strengths.map((x) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 6)
        : undefined,
      improvements: Array.isArray(b.improvements)
        ? b.improvements.map((x) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 6)
        : undefined,
      imageUrl: isSafeMediaOrImageUrl(b.imageUrl) ? b.imageUrl.trim() : undefined,
    };
    let storageBackend: 'D1_NORMALIZED' | 'STATE_JSON' = 'STATE_JSON';
    if (env.DB) {
      await upsertStudentScoreAtomic(env.DB, {
        scoreId: record.id,
        studentId: student.id,
        studentCode: student.code,
        studentName: student.fullName,
        centerClass: student.centerClass,
        subject: record.subject,
        examType: record.examType,
        score: record.score,
        maxScore: record.maxScore,
        date: record.date,
        school: record.school,
        source: record.source,
        verified: record.verified,
        aiSummary: record.aiSummary,
        strengths: record.strengths,
        improvements: record.improvements,
        imageUrl: record.imageUrl,
        updatedBy: user!.email,
      });
      storageBackend = 'D1_NORMALIZED';
    } else {
      db.scores.unshift(record);
      db.notifications.unshift({
        id: `ntf-${Date.now()}`,
        createdAt: nowFormatted(),
        title: `Học bạ mới: ${student.fullName} — ${record.subject}`,
        body: `Điểm ${record.score}/10. Đã cập nhật Học bạ Online Nhân Trí.`,
        channel: 'ZALO',
        targetRole: 'PARENT',
        read: false,
      });
      await saveState(env, db);
    }
    if (env.DB && shouldTriggerScoreRemedial(record.score)) {
      try {
        await evaluateStudentRemedialTriggers(env, {
          studentId: student.id,
          studentName: student.fullName,
          centerClass: student.centerClass,
          subject: record.subject,
          topic: `${record.subject} · ${record.examType} (${record.score} điểm)`,
          score: record.score,
          triggerSource: 'TT22_SCORE',
          sourceRefId: record.id,
        });
      } catch {
        // Non-blocking closed-loop trigger
      }
    }
    return json({ score: record, storageBackend }, 201);
  }


  if (method === 'POST' && pathname === '/api/v1/scores/bulk-import') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[]; expectedVersion?: number; academicYear?: string }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ error: 'Chưa có dòng dữ liệu điểm số nào để nhập.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(request, b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = bulkImportScores(db, rows, user!.role);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'SCORES_BULK_IMPORT',
      targetLabel: `${result.added} cột điểm đã lưu`,
      detail: `Nhập điểm hàng loạt (Chưa khớp: ${result.unmatched}).`,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    let d1Sync = { syncedToD1: false, upsertedEntries: 0, deletedEntries: 0, updatedSummaries: 0 };
    if (env.DB) {
      try {
        d1Sync = await syncGdptBatchToD1(
          env.DB,
          db.students,
          rows as unknown as GdptBatchUpsertItem[],
          db.scores,
          b.academicYear || '2025-2026',
        );
      } catch {
        // Keep primary JSON state write intact if D1 relational sync hits transient error
      }
    }
    return json({ ...result, stateVersion: nextVersion, ...d1Sync });
  }

  if (method === 'GET' && pathname === '/api/v1/gdpt/gradebook') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const gradeParam = url.searchParams.get('grade');
    const gradeNum = gradeParam ? Number(gradeParam) : undefined;
    const payload = await queryGdptGradebook(
      db,
      {
        academicYear: url.searchParams.get('academicYear') || '2025-2026',
        grade: gradeNum && Number.isFinite(gradeNum) ? gradeNum : undefined,
        subjectCode: url.searchParams.get('subjectCode') || undefined,
        semester: Number(url.searchParams.get('semester')) === 2 ? 2 : 1,
        studentId: url.searchParams.get('studentId') || undefined,
      },
      env.DB,
    );
    return json(payload);
  }

  if (method === 'PUT' && pathname === '/api/v1/gdpt/score-entries/batch') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[]; expectedVersion?: number; academicYear?: string }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ error: 'Chưa có dòng dữ liệu điểm GDPT 2018 nào để lưu.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(request, b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = bulkImportScores(db, rows, user!.role);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'GDPT_SCORE_BATCH_SAVE',
      targetLabel: `${result.added} đầu điểm GDPT 2018`,
      detail: `Lưu sổ điểm GDPT 2018 (Bỏ qua/chưa khớp: ${result.unmatched}).`,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    let d1Sync = { syncedToD1: false, upsertedEntries: 0, deletedEntries: 0, updatedSummaries: 0 };
    if (env.DB) {
      try {
        d1Sync = await syncGdptBatchToD1(
          env.DB,
          db.students,
          rows as unknown as GdptBatchUpsertItem[],
          db.scores,
          b.academicYear || '2025-2026',
        );
      } catch {
        // Keep primary JSON state write intact if D1 relational sync hits transient error
      }
      try {
        let triggeredCount = 0;
        for (const r of rows) {
          if (triggeredCount >= 25) break;
          const scoreVal = Number(r.score ?? r.tbm ?? r.value);
          const sid = String(r.studentId || '').trim();
          if (!sid || !shouldTriggerScoreRemedial(scoreVal)) continue;
          const st = db.students.find((s) => s.id === sid || s.code === sid);
          if (!st) continue;
          const subj = String(r.subject || r.subjectCode || 'Toán').trim();
          await evaluateStudentRemedialTriggers(env, {
            studentId: st.id,
            studentName: st.fullName,
            centerClass: st.centerClass,
            subject: subj,
            topic: `Củng cố ${subj} (điểm ${scoreVal})`,
            score: scoreVal,
            triggerSource: 'TT22_SCORE',
            sourceRefId: `gdpt-batch-${Date.now()}`,
          });
          triggeredCount += 1;
        }
      } catch {
        // Non-blocking closed-loop trigger
      }
    }
    return json({
      ...result,
      stateVersion: nextVersion,
      ...d1Sync,
      storageBackend: d1Sync.syncedToD1 ? 'D1_RELATIONAL' : 'STATE_JSON',
    });
  }


  if (method === 'POST' && pathname === '/api/v1/academic/rollover') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const dryRun = b.dryRun !== false;
    if (!dryRun) {
      const phrase = String(b.confirmPhrase || '').trim().toUpperCase();
      if (phrase !== 'LEN LOP NHAN TRI') {
        return json(
          { error: 'Vui lòng nhập chính xác cụm xác nhận "LEN LOP NHAN TRI" để thực thi lên lớp hàng loạt.' },
          400,
        );
      }
    }
    const result = runAcademicYearRollover(
      db,
      {
        targetAcademicYear: String(b.targetAcademicYear || '2027-2028'),
        dryRun,
        pauseGraduatingGrade12: b.pauseGraduatingGrade12 !== false,
      },
      { email: user!.email, role: user!.role },
    );
    if (!dryRun && (result.promotedCount > 0 || result.graduatedCount > 0)) {
      const rawVer = request.headers.get('x-expected-version');
      const expectedVer =
        rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion });
    }
    return json({ ...result, stateVersion: db.stateVersion || 1 });
  }


  // SMARTPHONE SMART SCORE ENTRY, BACKGROUND OCR QUEUE & TEACHER BULK SCORES
  const resolveWorkerScopedStudentIds = (db: DatabaseState, u: AuthUser): Set<string> => {
    const allowed = new Set(getAllowedStudentIds(u));
    if (u.role === 'PARENT') {
      const seedStudents = db.students.filter((s) => allowed.has(s.id));
      const phones = new Set(
        seedStudents.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8),
      );
      const emails = new Set<string>();
      if (u.email && u.email.includes('@')) emails.add(u.email.toLowerCase());
      seedStudents.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
      db.students.forEach((s) => {
        if (s.accessStatus === 'LOCKED') return;
        const pMatch = phones.has(normalizePhoneVN(s.parentPhone));
        const eMatch = (s.parentEmails || []).some((e) => emails.has(e.toLowerCase()));
        if (pMatch || eMatch) allowed.add(s.id);
      });
    }
    return allowed;
  };

  const persistWorkerScanImage = async (imageBase64: string, mimeType: string): Promise<string> => {
    const decoded = decodeBase64ToBytes(imageBase64, mimeType);
    if (env.MEDIA_BUCKET) {
      const now = new Date();
      const year = String(now.getUTCFullYear());
      const month = String(now.getUTCMonth() + 1).padStart(2, '0');
      const fileName = `${crypto.randomUUID().replace(/-/g, '')}.${decoded.ext}`;
      const key = `uploads/${year}/${month}/${fileName}`;
      await env.MEDIA_BUCKET.put(key, decoded.bytes, {
        httpMetadata: {
          contentType: decoded.mimeType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });
      return `/api/v1/media/${year}/${month}/${fileName}`;
    }
    if (decoded.bytes.length <= 450 * 1024) {
      const raw = imageBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      return `data:${decoded.mimeType};base64,${raw}`;
    }
    return '';
  };

  if (method === 'POST' && pathname === '/api/v1/scores/smart-entry') {
    const denied = requireRole();
    if (denied) return denied;
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const b = await readJson<Record<string, unknown>>();
    const inputMethod = String(b.inputMethod || 'MANUAL').toUpperCase();
    const db = await loadState(env);
    const allowedIds = resolveWorkerScopedStudentIds(db, user!);

    const requestedStudentId = String(b.studentId || user!.linkedStudentId || '').trim();
    if (!requestedStudentId) return json({ error: 'Thiếu thông tin học sinh để ghi nhận điểm.' }, 400);
    if (!isStaff && !allowedIds.has(requestedStudentId)) {
      return json({ error: 'Bạn chỉ được phép nhập điểm cho hồ sơ học sinh của mình.' }, 403);
    }
    const student = db.students.find((s) => s.id === requestedStudentId);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh trong hệ thống.' }, 404);

    if (inputMethod === 'MANUAL') {
      const result = recordManualScoreEntry(db, { ...b, studentId: student.id }, user!);
      if (result.error) return json({ error: result.error }, 400);
      await saveState(env, db);
      return json({ score: result.score, auditLog: result.auditLog, mode: 'MANUAL' }, 201);
    }

    if (isWorkerRateLimited(request, 'smart-score-ai', 20, 5 * 60_000)) {
      return json({ error: 'Bạn gửi ảnh phân tích quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const imageBase64 = typeof b.imageBase64 === 'string' ? b.imageBase64.trim() : '';
    const mimeType = typeof b.mimeType === 'string' && b.mimeType.trim() ? b.mimeType.trim() : 'image/jpeg';
    if (!imageBase64) return json({ error: 'Vui lòng chụp hoặc tải lên ảnh bài kiểm tra để lưu và trích xuất.' }, 400);

    let storedImageUrl = '';
    try {
      storedImageUrl = await persistWorkerScanImage(imageBase64, mimeType);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Ảnh tải lên không hợp lệ.' }, 400);
    }

    const subjectHint = String(b.subject || '').trim().slice(0, 80) || 'Toán';
    const examTypeHint = normalizeExamType(b.examType);
    const examDateHint = typeof b.date === 'string' ? b.date.slice(0, 10) : undefined;
    const backgroundMode = b.backgroundMode === true;

    const pendingArchive = createPendingExamArchiveJob(
      db,
      {
        student,
        subjectHint,
        examTypeHint,
        imageUrl: storedImageUrl || undefined,
        imageHash: typeof b.imageHash === 'string' ? b.imageHash.trim().slice(0, 64) : undefined,
        originalKB: Number(b.originalKB) || undefined,
        compressedKB: Number(b.compressedKB) || undefined,
        isMonochrome: b.isMonochrome !== false,
        inputMethod: 'SMART_PHOTO_AI',
        examDate: examDateHint,
      },
      user!,
    );
    await saveState(env, db);

    const runWorkerDeterministic = async () => {
      try {
        const ocrText = typeof b.ocrText === 'string'
          ? b.ocrText
          : typeof b.rawText === 'string'
            ? b.rawText
            : undefined;
        const manualScore = b.score !== undefined && Number.isFinite(Number(b.score))
          ? Number(b.score)
          : undefined;
        const extracted = await extractStudentExamPaperToCsv(imageBase64, mimeType, {
          expectedStudentName: student.fullName,
          expectedClass: student.centerClass,
          hintSubject: subjectHint,
          hintExamType: examTypeHint,
          ocrText,
          manualScore,
        });
        const latestDb = await loadState(env);
        const fin = finalizeExamArchiveJob(latestDb, pendingArchive.id, extracted, user!);
        await saveState(env, latestDb);
        return fin;
      } catch (err) {
        const latestDb = await loadState(env);
        failExamArchiveJob(latestDb, pendingArchive.id, safePublicErrorMessage(err, 'Không thể xử lý bài kiểm tra.'));
        await saveState(env, latestDb);
        throw err;
      }
    };

    if (backgroundMode && ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(runWorkerDeterministic().catch(() => {}));
      return json({ archive: pendingArchive, status: 'PROCESSING', mode: 'BACKGROUND' }, 202);
    }

    try {
      const fin = await runWorkerDeterministic();
      if (fin.error) return json({ error: fin.error }, 400);
      return json(
        { archive: fin.archive, score: fin.score, auditLog: fin.auditLog, mode: 'SYNC', engine: 'DETERMINISTIC_OCR_PARSER' },
        201,
      );
    } catch (err) {
      return json(
        {
          error: safePublicErrorMessage(err, 'Chưa thể phân tích bài kiểm tra lúc này.'),
          archiveId: pendingArchive.id,
        },
        502,
      );
    }
  }

  const archStatusMatch = pathname.match(/^\/api\/v1\/scores\/archive-status\/([^/]+)$/);
  if (method === 'GET' && archStatusMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const db = await loadState(env);
    const archive = (db.examArchives || []).find((a) => a.id === decodeURIComponent(archStatusMatch[1]));
    if (!archive) return json({ error: 'Không tìm thấy phiên lưu trữ bài kiểm tra.' }, 404);
    if (!isStaff) {
      const allowedIds = resolveWorkerScopedStudentIds(db, user!);
      if (!allowedIds.has(archive.studentId)) {
        return json({ error: 'Bạn không có quyền xem hồ sơ bài kiểm tra này.' }, 403);
      }
    }
    const linkedScore = archive.linkedScoreId
      ? db.scores.find((s) => s.id === archive.linkedScoreId)
      : undefined;
    return json({ archive, score: linkedScore });
  }

  if (method === 'POST' && pathname === '/api/v1/scores/bulk-photo-extract') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'bulk-score-ai', 15, 5 * 60_000)) {
      return json({ error: 'Bạn quét bảng điểm quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const b = await readJson<Record<string, unknown>>();
    const centerClass = String(b.centerClass || '').trim();
    const subject = String(b.subject || '').trim().slice(0, 80) || 'Toán';
    const examType = normalizeExamType(b.examType);
    const imageBase64 = typeof b.imageBase64 === 'string' ? b.imageBase64.trim() : '';
    const mimeType = typeof b.mimeType === 'string' && b.mimeType.trim() ? b.mimeType.trim() : 'image/jpeg';
    if (!imageBase64) return json({ error: 'Vui lòng chụp hoặc tải lên ảnh bảng điểm / bài kiểm tra.' }, 400);

    let uploadedUrl = '';
    try {
      uploadedUrl = await persistWorkerScanImage(imageBase64, mimeType);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Ảnh tải lên không hợp lệ.' }, 400);
    }

    const db = await loadState(env);
    const classStudents = db.students.filter(
      (s) => s.status === 'ACTIVE' && (!centerClass || studentBelongsToClass(s, centerClass)),
    );
    const roster = classStudents.map((s) => ({ code: s.code, fullName: s.fullName }));

    try {
      const ocrText = typeof b.ocrText === 'string'
        ? b.ocrText
        : typeof b.rawText === 'string'
          ? b.rawText
          : undefined;
      const extracted = await extractClassBulkScoresToCsv(imageBase64, mimeType, {
        centerClass: centerClass || 'Toàn trung tâm',
        subject,
        examType,
        roster,
        ocrText,
      });
      const matchedRows = extracted.rows.map((row) => {
        const match = fuzzyMatchStudentInClass(row.studentName, row.studentCode, classStudents);
        return {
          extractedName: row.studentName,
          extractedCode: row.studentCode || '',
          matchedStudentId: match.student?.id || '',
          matchedStudentCode: match.student?.code || '',
          matchedStudentName: match.student?.fullName || '',
          matchConfidence: Math.round(match.similarity * 100),
          score: row.score,
          note: row.note || '',
          aiConfidence: row.confidence,
        };
      });
      return json({
        rows: matchedRows,
        csvContent: extracted.csvContent,
        imageUrl: uploadedUrl || undefined,
        imageHash: typeof b.imageHash === 'string' ? b.imageHash.trim().slice(0, 64) : undefined,
        originalKB: Number(b.originalKB) || undefined,
        compressedKB: Number(b.compressedKB) || undefined,
        engine: 'DETERMINISTIC_BULK_SCORE_PARSER',
      });
    } catch (err) {
      return json(
        { error: safePublicErrorMessage(err, 'Chưa thể bóc tách bảng điểm lúc này.') },
        502,
      );
    }
  }

  if (method === 'POST' && pathname === '/api/v1/scores/bulk-entry') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = commitBulkTeacherScores(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json(
      {
        createdCount: result.createdScores?.length || 0,
        createdScores: result.createdScores,
        csvContent: result.csvContent,
        archiveIds: result.archiveIds,
      },
      201,
    );
  }

  const archVerifyMatch = pathname.match(/^\/api\/v1\/scores\/archives\/([^/]+)\/verify$/);
  if (method === 'PATCH' && archVerifyMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = verifyOrReviewExamArchive(db, decodeURIComponent(archVerifyMatch[1]), b, user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ archive: result.archive, score: result.score });
  }


  return null;
}
