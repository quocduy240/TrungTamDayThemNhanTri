import {
  type WorkerRouteContext,
} from './routeContext.ts';
import { canUserAccessStudent } from '../../src/lib/unifiedSyncEngine.ts';
import { DEFAULT_ACADEMIC_YEAR, importExcelGradebookSheetsInState, reconcileSchoolReportInState, resolveSchoolScoreConflictInState, updateInterventionAlertInState, upsertManualSchoolScoreInState, type ParsedExcelSheetInput } from '../../src/lib/schoolGradebookEngine.ts';
import { extractSchoolReportWithGeminiVision } from '../lib/schoolReportVision.ts';
import { isWorkerRateLimitedDistributed } from '../lib/security.ts';
import { uploadMediaToR2 } from '../lib/r2Media.ts';

export async function handleScoresSchoolGradebookRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, user, requireRole, readJson, json, loadState, saveState } = c;

  // CIRCULAR 22 SCHOOL GRADEBOOK SYNC, GEMINI VISION OCR, RECONCILIATION & EXCEL IMPORT
  if (
    method === 'POST' &&
    (pathname === '/api/scores/upload-school-report' || pathname === '/api/v1/scores/upload-school-report')
  ) {
    const denied = requireRole();
    if (denied) return denied;
    if (await isWorkerRateLimitedDistributed(request, env, 'school-report-ocr', 15, 5 * 60_000)) {
      return json({ error: 'Bạn tải ảnh bảng điểm quá nhanh. Vui lòng thử lại sau ít phút.' }, 429);
    }
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const requestedStudentKey = String(body.studentId || body.studentCode || user!.linkedStudentId || '').trim();
    const targetStudent = db.students.find(
      (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
    );
    if (!targetStudent) {
      return json({ error: 'Không tìm thấy hồ sơ học sinh để đồng bộ bảng điểm.' }, 404);
    }
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền tải bảng điểm cho học sinh này.' }, 403);
    }

    const academicYear = String(body.academicYear || DEFAULT_ACADEMIC_YEAR).trim().slice(0, 20);
    const semester = String(body.semester || 'HK1').toUpperCase() === 'HK2' ? 'HK2' : 'HK1';
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/jpeg';
    const ocrText = typeof body.ocrText === 'string' ? body.ocrText : undefined;
    const confirmNameMismatch = Boolean(body.confirmNameMismatch);

    let evidenceR2Key = String(body.existingEvidenceKey || '').trim();
    let evidenceImageUrl = String(body.existingEvidenceUrl || '').trim();

    if (imageBase64 && !evidenceImageUrl) {
      try {
        const safeCode = targetStudent.code.replace(/[^A-Za-z0-9_-]/g, '');
        const uploaded = await uploadMediaToR2(env, {
          dataUrlOrBase64: imageBase64,
          mimeType,
          uploadedBy: user!.email,
          originalName: `gradebook_${safeCode}_${academicYear}_${semester}.jpg`,
        });
        evidenceR2Key = `private/gradebooks/${safeCode}/${academicYear}_${semester}_${Date.now()}.jpg`;
        evidenceImageUrl = uploaded.url;
      } catch (err) {
        return json(
          { error: err instanceof Error ? err.message : 'Ảnh bảng điểm không hợp lệ hoặc vượt quá dung lượng.' },
          400,
        );
      }
    }

    const rawApiKey = String(env.GEMINI_API_KEY || '').trim();
    const effectiveApiKey = rawApiKey && rawApiKey !== 'MY_GEMINI_API_KEY' ? rawApiKey : '';

    const visionRes = await extractSchoolReportWithGeminiVision({
      imageBase64: imageBase64 || undefined,
      mimeType,
      ocrText,
      apiKey: effectiveApiKey,
    });

    if (!visionRes.ok) {
      if (evidenceImageUrl && visionRes.reason !== 'INVALID_IMAGE') {
        if (!Array.isArray(db.pendingGradebookUploads)) db.pendingGradebookUploads = [];
        const pendingUpload = {
          id: `pgbu-${Date.now()}`,
          studentId: targetStudent.id,
          studentCode: targetStudent.code,
          studentName: targetStudent.fullName,
          academicYear,
          semester: semester as 'HK1' | 'HK2',
          evidenceR2Key: evidenceR2Key || `private/gradebooks/${targetStudent.code}/${Date.now()}.jpg`,
          evidenceImageUrl,
          confidenceOverall: 0,
          reason: 'VISION_UNAVAILABLE' as const,
          status: 'NEEDS_MANUAL_REVIEW' as const,
          createdAt: new Date().toISOString(),
        };
        db.pendingGradebookUploads.unshift(pendingUpload);
        await saveState(env, db);
        return json(
          {
            status: 'NEEDS_MANUAL_REVIEW',
            message: visionRes.error,
            evidenceImageUrl,
            evidenceR2Key: pendingUpload.evidenceR2Key,
            pendingUpload,
          },
          202,
        );
      }
      return json({ error: visionRes.error }, 400);
    }

    const resolvedSemester =
      visionRes.extracted.detected_semester === 'HK2' && !body.semester ? 'HK2' : semester;

    const outcome = reconcileSchoolReportInState(db, {
      student: targetStudent,
      academicYear,
      semester: resolvedSemester,
      extracted: visionRes.extracted,
      evidenceR2Key: evidenceR2Key || `private/gradebooks/${targetStudent.code}/${Date.now()}.jpg`,
      evidenceImageUrl,
      actorName: user!.name,
      confirmNameMismatch,
    });

    await saveState(env, db);
    return json({
      ...outcome,
      provider: visionRes.provider,
      extracted: visionRes.extracted,
      evidenceImageUrl,
      evidenceR2Key,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/scores/school-gradebook/batch') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      entries?: Array<{
        studentId: string;
        academicYear?: string;
        semester: 'HK1' | 'HK2';
        subjectCode: string;
        dgtx?: Array<string | number | null>;
        gkVal?: string | number | null;
        ckVal?: string | number | null;
      }>;
    }>();
    const entries = Array.isArray(body.entries) ? body.entries.slice(0, 150) : [];
    if (entries.length === 0) return json({ error: 'Chưa có dòng điểm nào để lưu.' }, 400);

    const savedRecords = [];
    const interventionsCreated = [];
    for (const item of entries) {
      const out = upsertManualSchoolScoreInState(db, {
        studentId: String(item.studentId || ''),
        academicYear: item.academicYear,
        semester: item.semester === 'HK2' ? 'HK2' : 'HK1',
        subjectCode: String(item.subjectCode || '') as never,
        dgtx: Array.isArray(item.dgtx) ? item.dgtx : [],
        gkVal: item.gkVal ?? null,
        ckVal: item.ckVal ?? null,
        sourcePriority: 'TEACHER_MANUAL',
        actorName: user!.name,
      });
      if (out.ok) {
        savedRecords.push(out.record);
        if (out.intervention) interventionsCreated.push(out.intervention);
      }
    }
    await saveState(env, db);
    return json({
      savedCount: savedRecords.length,
      interventionsCreated,
      records: savedRecords,
    });
  }

  const reconcileMatch = pathname.match(/^\/api\/v1\/scores\/school-gradebook\/([^/]+)\/reconcile$/);
  if (method === 'PATCH' && reconcileMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      action?: 'CONFIRM_SCHOOL_OCR' | 'MANUAL_OVERRIDE';
      dgtx?: Array<string | number | null>;
      gkVal?: string | number | null;
      ckVal?: string | number | null;
      assignToTraBai?: boolean;
    }>();
    const result = resolveSchoolScoreConflictInState(db, decodeURIComponent(reconcileMatch[1]), {
      action: body.action === 'MANUAL_OVERRIDE' ? 'MANUAL_OVERRIDE' : 'CONFIRM_SCHOOL_OCR',
      dgtx: body.dgtx,
      gkVal: body.gkVal,
      ckVal: body.ckVal,
      assignToTraBai: Boolean(body.assignToTraBai),
      actorName: user!.name,
      actorId: user!.id,
    });
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json(result);
  }

  if (method === 'POST' && pathname === '/api/v1/scores/import-excel') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      sheets?: ParsedExcelSheetInput[];
      academicYear?: string;
      semester?: 'HK1' | 'HK2';
    }>();
    const sheets = Array.isArray(body.sheets) ? body.sheets.slice(0, 30) : [];
    if (sheets.length === 0) return json({ error: 'Không tìm thấy dữ liệu sheet trong file Excel.' }, 400);
    const result = importExcelGradebookSheetsInState(db, sheets, {
      academicYear: body.academicYear,
      semester: body.semester === 'HK2' ? 'HK2' : 'HK1',
      actorName: user!.name,
    });
    await saveState(env, db);
    return json(result);
  }

  const interventionPatchMatch = pathname.match(/^\/api\/v1\/scores\/interventions\/([^/]+)$/);
  if (method === 'PATCH' && interventionPatchMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      status?: 'OPEN' | 'ASSIGNED_TO_TRA_BAI' | 'COMPLETED';
      assignedTeacherId?: string;
      assignedTeacherName?: string;
      note?: string;
    }>();
    const result = updateInterventionAlertInState(
      db,
      decodeURIComponent(interventionPatchMatch[1]),
      body,
      user!.name,
    );
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json(result);
  }


  return null;
}
