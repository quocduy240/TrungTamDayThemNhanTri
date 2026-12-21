import {
  type WorkerRouteContext,
} from './routeContext.ts';
import { canUserAccessStudent } from '../../src/lib/unifiedSyncEngine.ts';
import { DEFAULT_ACADEMIC_YEAR, commitGradebookUploadSessionInState, importExcelGradebookSheetsInState, buildAdminScoresGridResponse, buildStudentCircular22GradebookResponse, previewExcelGradebookSheets, resolveGradebookUploadSessionInState, upsertManualSchoolScoreInState, verifyPendingSchoolScoreInState, type ParsedExcelSheetInput } from '../../src/lib/schoolGradebookEngine.ts';
import { toAppSubjectCode } from '../../src/utils/gradeCalculator.ts';
import { extractSchoolReportDeterministic } from '../../src/lib/tt22OcrDeterministicParser.ts';
import { sanitizeSafeUrl } from '../../src/lib/contentStudioEngine.ts';
import { isWorkerRateLimitedDistributed } from '../lib/security.ts';
import { uploadMediaToR2 } from '../lib/r2Media.ts';
import {
  evaluateStudentRemedialTriggers,
  shouldTriggerScoreRemedial,
} from '../lib/closedLoopPedagogyCore.ts';
import { upsertStudentScoreAtomic } from '../lib/d1NormalizedWrites.ts';

export async function handleScoresCircular22Routes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, user, requireRole, readJson, json, loadState, saveState } = c;

  // CIRCULAR 22/2021 UPGRADE ROUTES (GRID, STUDENT VIEW, ENTRY, VERIFY, 2-STEP EXCEL, OCR PARSE)
  if (method === 'GET' && pathname === '/api/admin/scores/grid') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json(
      buildAdminScoresGridResponse(db, {
        schoolYear: url.searchParams.get('school_year') || undefined,
        centerClass: url.searchParams.get('center_class') || undefined,
        semester: url.searchParams.get('semester') || undefined,
        subjectCode: url.searchParams.get('subject_code') || undefined,
      }),
    );
  }

  if (method === 'POST' && pathname === '/api/admin/scores/grid-save') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      entries?: Array<{
        studentId: string;
        academicYear?: string;
        schoolYear?: string;
        semester: 'HK1' | 'HK2' | 1 | 2;
        subjectCode: string;
        dgtx?: Array<string | number | null>;
        gkVal?: string | number | null;
        ckVal?: string | number | null;
        teacherNote?: string;
      }>;
    }>();
    const entries = Array.isArray(body.entries) ? body.entries.slice(0, 200) : [];
    if (entries.length === 0) return json({ error: 'Chưa có dòng điểm nào để lưu.' }, 400);
    const savedRecords = [];
    const interventionsCreated = [];
    for (const item of entries) {
      const appCode = toAppSubjectCode(String(item.subjectCode || ''));
      if (!appCode) continue;
      const sem =
        String(item.semester || 'HK1').toUpperCase() === 'HK2' || Number(item.semester) === 2
          ? 'HK2'
          : 'HK1';
      const out = upsertManualSchoolScoreInState(db, {
        studentId: String(item.studentId || ''),
        academicYear: item.academicYear || item.schoolYear,
        semester: sem,
        subjectCode: appCode,
        dgtx: Array.isArray(item.dgtx) ? item.dgtx : [],
        gkVal: item.gkVal ?? null,
        ckVal: item.ckVal ?? null,
        teacherNote: item.teacherNote,
        sourcePriority: 'TEACHER_MANUAL',
        verificationStatus: 'VERIFIED',
        actorName: user!.name,
      });
      if (out.ok) {
        savedRecords.push(out.record);
        if (out.intervention) interventionsCreated.push(out.intervention);
      }
    }
    let storageBackend: 'D1_NORMALIZED' | 'STATE_JSON' = 'STATE_JSON';
    if (env.DB) {
      for (const rec of savedRecords.slice(0, 60)) {
        const st = db.students.find((s) => s.id === rec.studentId);
        await upsertStudentScoreAtomic(env.DB, {
          scoreId: rec.id,
          studentId: rec.studentId,
          studentCode: st?.code || rec.studentId,
          subject: rec.subjectCode,
          subjectCode: rec.subjectCode,
          schoolYear: rec.academicYear,
          semester: rec.semester === 'HK2' ? 2 : 1,
          txScores: Array.isArray(rec.dgtx) ? rec.dgtx : [],
          gkScore: typeof rec.gkVal === 'number' ? rec.gkVal : null,
          ckScore: typeof rec.ckVal === 'number' ? rec.ckVal : null,
          tbmScore: typeof rec.tbmVal === 'number' ? rec.tbmVal : null,
          commentRating: typeof rec.tbmVal === 'string' ? rec.tbmVal : null,
          teacherNote: rec.teacherNote,
          sourceType: rec.sourcePriority || 'TEACHER_MANUAL',
          verificationStatus: rec.verificationStatus || 'VERIFIED',
          updatedBy: user!.name,
        }).catch(() => null);
      }
      storageBackend = 'D1_NORMALIZED';
    }
    await saveState(env, db);
    if (env.DB) {
      try {
        for (const rec of savedRecords.slice(0, 25)) {
          const rawScore = rec.tbmVal ?? rec.provisionalTbm ?? rec.ckVal ?? rec.gkVal;
          const scoreCandidate = rawScore !== null && rawScore !== undefined ? Number(rawScore) : NaN;
          if (!shouldTriggerScoreRemedial(scoreCandidate)) continue;
          const st = db.students.find((s) => s.id === rec.studentId);
          await evaluateStudentRemedialTriggers(env, {
            studentId: rec.studentId,
            studentName: st?.fullName,
            centerClass: st?.centerClass,
            subject: rec.subjectCode,
            topic: `${rec.subjectCode} · ${rec.semester} (${scoreCandidate} điểm)`,
            score: scoreCandidate,
            triggerSource: 'TT22_SCORE',
            sourceRefId: rec.id,
          });
        }
      } catch {
        // Non-blocking closed-loop trigger
      }
    }
    return json({
      savedCount: savedRecords.length,
      interventionsCreated,
      records: savedRecords,
      storageBackend,
    });
  }

  const studentScoresMatch = pathname.match(/^\/api\/scores\/student\/([^/]+)$/);
  if (method === 'GET' && studentScoresMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const studentKey = decodeURIComponent(studentScoresMatch[1]).trim();
    const targetStudent = db.students.find((s) => s.id === studentKey || s.code === studentKey);
    if (!targetStudent) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền xem bảng điểm của học sinh này.' }, 403);
    }
    return json(
      buildStudentCircular22GradebookResponse(db, targetStudent, {
        schoolYear: url.searchParams.get('school_year') || undefined,
        semester: url.searchParams.get('semester') || undefined,
      }),
    );
  }

  if (method === 'POST' && pathname === '/api/scores/entry') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const body = await readJson<{
      studentId?: string;
      academicYear?: string;
      schoolYear?: string;
      semester?: 'HK1' | 'HK2' | 1 | 2;
      sourcePriority?: 'TEACHER_MANUAL' | 'SCHOOL_OCR';
      evidenceR2Key?: string;
      evidenceImageUrl?: string;
      entries?: Array<{
        subjectCode: string;
        dgtx?: Array<string | number | null>;
        gkVal?: string | number | null;
        ckVal?: string | number | null;
        teacherNote?: string;
      }>;
      subjectCode?: string;
      dgtx?: Array<string | number | null>;
      gkVal?: string | number | null;
      ckVal?: string | number | null;
      teacherNote?: string;
    }>();

    const requestedStudentKey = String(body.studentId || user!.linkedStudentId || '').trim();
    const targetStudent = db.students.find(
      (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
    );
    if (!targetStudent) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền nhập điểm cho học sinh này.' }, 403);
    }

    const sem =
      String(body.semester || 'HK1').toUpperCase() === 'HK2' || Number(body.semester) === 2
        ? 'HK2'
        : 'HK1';
    const rawList =
      Array.isArray(body.entries) && body.entries.length > 0
        ? body.entries.slice(0, 20)
        : body.subjectCode
          ? [
              {
                subjectCode: body.subjectCode,
                dgtx: body.dgtx,
                gkVal: body.gkVal,
                ckVal: body.ckVal,
                teacherNote: body.teacherNote,
              },
            ]
          : [];
    if (rawList.length === 0) return json({ error: 'Vui lòng nhập ít nhất 1 môn học hợp lệ.' }, 400);

    const verificationStatus: 'VERIFIED' | 'PENDING_VERIFY' = isStaff ? 'VERIFIED' : 'PENDING_VERIFY';
    const sourcePriority = body.sourcePriority === 'SCHOOL_OCR' ? 'SCHOOL_OCR' : 'TEACHER_MANUAL';
    const savedRecords = [];
    const interventionsCreated = [];

    for (const item of rawList) {
      const appCode = toAppSubjectCode(String(item.subjectCode || ''));
      if (!appCode) continue;
      const out = upsertManualSchoolScoreInState(db, {
        studentId: targetStudent.id,
        academicYear: body.academicYear || body.schoolYear,
        semester: sem,
        subjectCode: appCode,
        dgtx: Array.isArray(item.dgtx) ? item.dgtx : [],
        gkVal: item.gkVal ?? null,
        ckVal: item.ckVal ?? null,
        teacherNote: item.teacherNote,
        sourcePriority,
        verificationStatus,
        evidenceR2Key: typeof body.evidenceR2Key === 'string' ? body.evidenceR2Key.slice(0, 220) : undefined,
        evidenceImageUrl:
          typeof body.evidenceImageUrl === 'string'
            ? sanitizeSafeUrl(body.evidenceImageUrl, true)
            : undefined,
        actorName: user!.name,
      });
      if (out.ok) {
        savedRecords.push(out.record);
        if (out.intervention) interventionsCreated.push(out.intervention);
      }
    }
    let storageBackend: 'D1_NORMALIZED' | 'STATE_JSON' = 'STATE_JSON';
    if (env.DB) {
      for (const rec of savedRecords.slice(0, 20)) {
        await upsertStudentScoreAtomic(env.DB, {
          scoreId: rec.id,
          studentId: targetStudent.id,
          studentCode: targetStudent.code,
          subject: rec.subjectCode,
          subjectCode: rec.subjectCode,
          schoolYear: rec.academicYear,
          semester: rec.semester === 'HK2' ? 2 : 1,
          txScores: Array.isArray(rec.dgtx) ? rec.dgtx : [],
          gkScore: typeof rec.gkVal === 'number' ? rec.gkVal : null,
          ckScore: typeof rec.ckVal === 'number' ? rec.ckVal : null,
          tbmScore: typeof rec.tbmVal === 'number' ? rec.tbmVal : null,
          commentRating: typeof rec.tbmVal === 'string' ? rec.tbmVal : null,
          teacherNote: rec.teacherNote,
          sourceType: rec.sourcePriority || sourcePriority,
          verificationStatus,
          evidenceR2Key: typeof body.evidenceR2Key === 'string' ? body.evidenceR2Key.slice(0, 220) : '',
          updatedBy: user!.name,
        }).catch(() => null);
      }
      storageBackend = 'D1_NORMALIZED';
    }
    await saveState(env, db);
    if (env.DB) {
      try {
        for (const rec of savedRecords.slice(0, 20)) {
          const rawScore = rec.tbmVal ?? rec.provisionalTbm ?? rec.ckVal ?? rec.gkVal;
          const scoreCandidate = rawScore !== null && rawScore !== undefined ? Number(rawScore) : NaN;
          if (!shouldTriggerScoreRemedial(scoreCandidate)) continue;
          await evaluateStudentRemedialTriggers(env, {
            studentId: targetStudent.id,
            studentName: targetStudent.fullName,
            centerClass: targetStudent.centerClass,
            subject: rec.subjectCode,
            topic: `${rec.subjectCode} · ${rec.semester} (${scoreCandidate} điểm)`,
            score: scoreCandidate,
            triggerSource: 'TT22_SCORE',
            sourceRefId: rec.id,
          });
        }
      } catch {
        // Non-blocking closed-loop trigger
      }
    }
    const gradebook = buildStudentCircular22GradebookResponse(db, targetStudent, {
      schoolYear: body.academicYear || body.schoolYear,
      semester: sem,
    });
    return json({
      savedCount: savedRecords.length,
      verificationStatus,
      interventionsCreated,
      records: savedRecords,
      summary: gradebook.summary,
      storageBackend,
    });
  }

  const verifyScoreMatch = pathname.match(/^\/api\/admin\/scores\/([^/]+)\/verify$/);
  if (method === 'PATCH' && verifyScoreMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{ teacherNote?: string }>();
    const result = verifyPendingSchoolScoreInState(
      db,
      decodeURIComponent(verifyScoreMatch[1]),
      user!.name,
      body.teacherNote,
    );
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json(result);
  }

  if (method === 'POST' && pathname === '/api/admin/scores/import-excel') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      mode?: 'preview' | 'commit';
      sheets?: ParsedExcelSheetInput[];
      academicYear?: string;
      schoolYear?: string;
      semester?: 'HK1' | 'HK2' | 1 | 2;
    }>();
    const sheets = Array.isArray(body.sheets) ? body.sheets.slice(0, 30) : [];
    if (sheets.length === 0) return json({ error: 'Không tìm thấy dữ liệu sheet trong file Excel.' }, 400);
    const academicYear = body.academicYear || body.schoolYear;
    const semester =
      String(body.semester || 'HK1').toUpperCase() === 'HK2' || Number(body.semester) === 2
        ? 'HK2'
        : 'HK1';
    if (body.mode === 'preview') {
      return json(previewExcelGradebookSheets(db, sheets, { academicYear, semester }));
    }
    const result = importExcelGradebookSheetsInState(db, sheets, {
      academicYear,
      semester,
      actorName: user!.name,
    });
    await saveState(env, db);
    return json({ mode: 'commit', ...result });
  }

  if (method === 'POST' && pathname === '/api/scores/ocr-parse') {
    const denied = requireRole();
    if (denied) return denied;
    if (await isWorkerRateLimitedDistributed(request, env, 'scores-ocr-parse', 15, 5 * 60_000)) {
      return json({ error: 'Bạn quét ảnh bảng điểm quá nhanh. Vui lòng thử lại sau ít phút.' }, 429);
    }
    const db = await loadState(env);
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const body = await readJson<{
      studentId?: string;
      academicYear?: string;
      semester?: 'HK1' | 'HK2';
      imageBase64?: string;
      mimeType?: string;
      ocrText?: string;
    }>();
    const requestedKey = String(body.studentId || user!.linkedStudentId || '').trim();
    const targetStudent = requestedKey
      ? db.students.find((s) => s.id === requestedKey || s.code === requestedKey)
      : undefined;
    if (targetStudent && !isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền quét bảng điểm cho học sinh này.' }, 403);
    }
    const academicYear = String(body.academicYear || DEFAULT_ACADEMIC_YEAR).trim().slice(0, 20);
    const semester = String(body.semester || 'HK1').toUpperCase() === 'HK2' ? 'HK2' : 'HK1';
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/jpeg';

    let evidenceR2Key = '';
    let evidenceImageUrl = '';
    if (imageBase64) {
      try {
        const safeCode = (targetStudent?.code || 'UNMATCHED').replace(/[^A-Za-z0-9_-]/g, '');
        const uploaded = await uploadMediaToR2(env, {
          dataUrlOrBase64: imageBase64,
          mimeType,
          uploadedBy: user!.email,
          originalName: `gradebook_${safeCode}_${academicYear}_${semester}.webp`,
        });
        evidenceR2Key = uploaded.key;
        evidenceImageUrl = uploaded.url;
      } catch (err) {
        return json(
          { error: err instanceof Error ? err.message : 'Ảnh bảng điểm không hợp lệ hoặc vượt quá dung lượng.' },
          400,
        );
      }
    }

    const visionRes = extractSchoolReportDeterministic({
      ocrText: typeof body.ocrText === 'string' ? body.ocrText : undefined,
    });

    if (!visionRes.ok) {
      return json(
        {
          ok: false,
          status: visionRes.reason,
          error: visionRes.error,
          evidenceImageUrl,
          evidenceR2Key,
        },
        visionRes.reason === 'INVALID_IMAGE' ? 400 : 202,
      );
    }

    const extracted = visionRes.extracted;
    const subjects = [
      ...extracted.numeric_subjects.map((s) => ({
        subject_code: s.subject_code,
        eval_type: 'SCORE' as const,
        tx_scores: Array.isArray(s.dgtx) ? s.dgtx : [],
        gk_score: s.gk ?? null,
        ck_score: s.ck ?? null,
        tbm_score: s.tbm ?? null,
        comment_rating: null as string | null,
        confidence: s.confidence ?? extracted.confidence_overall,
      })),
      ...extracted.qualitative_subjects.map((s) => ({
        subject_code: s.subject_code,
        eval_type: 'COMMENT' as const,
        tx_scores: [] as number[],
        gk_score: null as number | null,
        ck_score: null as number | null,
        tbm_score: null as number | null,
        dgtx_marks: Array.isArray(s.dgtx) ? s.dgtx.map((m) => String(m || '')).filter(Boolean) : [],
        gk_mark: s.gk ? String(s.gk) : null,
        ck_mark: s.ck ? String(s.ck) : null,
        tbm_mark: s.tbm ? String(s.tbm) : null,
        comment_rating: s.tbm || s.ck || s.gk || s.dgtx?.[0] || null,
        confidence: extracted.confidence_overall,
      })),
    ];

    return json({
      ok: true,
      provider: visionRes.provider,
      student_name: extracted.detected_student_name || targetStudent?.fullName || '',
      school_class: extracted.detected_class || targetStudent?.schoolClass || '',
      school_year: extracted.detected_academic_year || academicYear,
      semester: extracted.detected_semester === 'HK2' ? 'HK2' : semester,
      confidence_overall: extracted.confidence_overall,
      low_confidence_count: visionRes.lowConfidenceCount,
      cell_confidences: visionRes.cellConfidences,
      subjects,
      evidenceImageUrl,
      evidenceR2Key,
    });
  }

  // CROSS-SESSION GRADEBOOK UPLOAD COMMIT & DISCREPANCY TRACKING
  if (method === 'POST' && pathname === '/api/scores/upload-session') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const body = await readJson<{
      studentId?: string;
      academicYear?: string;
      schoolYear?: string;
      semester?: 'HK1' | 'HK2' | 1 | 2;
      ocrProvider?: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'STRUCTURED_TEXT' | 'MANUAL_EDIT';
      confidenceOverall?: number;
      evidenceImageUrls?: string[];
      evidenceR2Keys?: string[];
      detectedStudentName?: string | null;
      detectedClass?: string | null;
      detectedAcademicYear?: string | null;
      applyDiscrepanciesImmediately?: boolean;
      entries?: Array<{
        subjectCode: string;
        dgtx?: Array<string | number | null>;
        gkVal?: string | number | null;
        ckVal?: string | number | null;
        teacherNote?: string;
      }>;
    }>();

    const requestedStudentKey = String(body.studentId || user!.linkedStudentId || '').trim();
    const targetStudent = db.students.find(
      (s) => s.id === requestedStudentKey || s.code === requestedStudentKey,
    );
    if (!targetStudent) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền tải bảng điểm cho học sinh này.' }, 403);
    }

    const academicYear = String(body.academicYear || body.schoolYear || DEFAULT_ACADEMIC_YEAR)
      .trim()
      .slice(0, 20);
    const sem =
      String(body.semester || 'HK1').toUpperCase() === 'HK2' || Number(body.semester) === 2
        ? 'HK2'
        : 'HK1';

    const rawEntries = Array.isArray(body.entries) ? body.entries.slice(0, 20) : [];
    const normalizedEntries = rawEntries
      .map((item) => {
        const appCode = toAppSubjectCode(String(item.subjectCode || ''));
        if (!appCode) return null;
        return {
          subjectCode: appCode,
          dgtx: Array.isArray(item.dgtx) ? item.dgtx : [],
          gkVal: item.gkVal ?? null,
          ckVal: item.ckVal ?? null,
          teacherNote: item.teacherNote,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (normalizedEntries.length === 0) {
      return json({ error: 'Chưa có môn học nào có dữ liệu điểm để lưu.' }, 400);
    }

    const safeUrls = (Array.isArray(body.evidenceImageUrls) ? body.evidenceImageUrls : [])
      .map((u) => sanitizeSafeUrl(String(u || ''), true))
      .filter((u): u is string => Boolean(u))
      .slice(0, 6);
    const safeKeys = (Array.isArray(body.evidenceR2Keys) ? body.evidenceR2Keys : [])
      .map((k) => String(k || '').trim().slice(0, 220))
      .filter(Boolean)
      .slice(0, 6);

    const provider =
      body.ocrProvider === 'GEMINI_VISION' ||
      body.ocrProvider === 'CLIENT_TESSERACT' ||
      body.ocrProvider === 'STRUCTURED_TEXT' ||
      body.ocrProvider === 'MANUAL_EDIT'
        ? body.ocrProvider
        : 'CLIENT_TESSERACT';

    const outcome = commitGradebookUploadSessionInState(db, {
      student: targetStudent,
      academicYear,
      semester: sem,
      entries: normalizedEntries,
      actorName: user!.name,
      actorRole: user!.role,
      ocrProvider: provider,
      confidenceOverall:
        typeof body.confidenceOverall === 'number' && Number.isFinite(body.confidenceOverall)
          ? Math.max(0, Math.min(1, body.confidenceOverall))
          : 0.9,
      evidenceImageUrls: safeUrls,
      evidenceR2Keys: safeKeys,
      detectedStudentName: body.detectedStudentName ?? null,
      detectedClass: body.detectedClass ?? null,
      detectedAcademicYear: body.detectedAcademicYear ?? null,
      applyDiscrepanciesImmediately: isStaff ? Boolean(body.applyDiscrepanciesImmediately ?? true) : false,
    });

    await saveState(env, db);

    // Relational D1 persistence for fast SQL reporting & cross-session auditing
    if (env.DB) {
      try {
        const s = outcome.session;
        await env.DB.prepare(
          `INSERT OR REPLACE INTO gradebook_upload_sessions (
            id, session_number, student_id, student_code, student_name, center_class,
            academic_year, semester, uploaded_by, uploader_role, ocr_provider, confidence_overall,
            evidence_image_urls_json, evidence_r2_keys_json, detected_student_name, detected_class,
            detected_academic_year, identity_matched, identity_warning, subjects_submitted,
            added_count, progressive_count, modified_count, removed_count, unchanged_count,
            discrepancy_count, status, subject_diffs_json, resolved_by, resolved_at, resolution_note, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            s.id,
            s.sessionNumber,
            s.studentId,
            s.studentCode,
            s.studentName,
            s.centerClass,
            s.academicYear,
            s.semester,
            s.uploadedBy,
            s.uploaderRole,
            s.ocrProvider,
            s.confidenceOverall,
            JSON.stringify(s.evidenceImageUrls),
            JSON.stringify(s.evidenceR2Keys),
            s.detectedStudentName || null,
            s.detectedClass || null,
            s.detectedAcademicYear || null,
            s.identityMatched ? 1 : 0,
            s.identityWarning || null,
            s.subjectsSubmitted,
            s.addedCount,
            s.progressiveCount,
            s.modifiedCount,
            s.removedCount,
            s.unchangedCount,
            s.discrepancyCount,
            s.status,
            JSON.stringify(s.subjectDiffs),
            s.resolvedBy || null,
            s.resolvedAt || null,
            s.resolutionNote || null,
            s.createdAt,
          )
          .run();
      } catch {
        // Non-blocking: app_state already persisted safely
      }
    }

    const gradebook = buildStudentCircular22GradebookResponse(db, targetStudent, {
      schoolYear: academicYear,
      semester: sem,
    });
    return json({
      savedCount: outcome.savedRecords.length,
      verificationStatus: outcome.verificationStatus,
      session: outcome.session,
      heldDiscrepancySubjects: outcome.heldDiscrepancySubjects,
      interventionsCreated: outcome.interventionsCreated,
      records: outcome.savedRecords,
      summary: gradebook.summary,
      message: outcome.message,
    });
  }

  const resolveSessionMatch = pathname.match(/^\/api\/admin\/scores\/upload-sessions\/([^/]+)\/resolve$/);
  if (method === 'PATCH' && resolveSessionMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<{
      action?: 'ACCEPT_NEW_SESSION' | 'KEEP_PREVIOUS_SESSION';
      resolutionNote?: string;
    }>();
    const sessionId = decodeURIComponent(resolveSessionMatch[1]);
    const action =
      body.action === 'KEEP_PREVIOUS_SESSION' ? 'KEEP_PREVIOUS_SESSION' : 'ACCEPT_NEW_SESSION';
    const result = resolveGradebookUploadSessionInState(db, sessionId, {
      action,
      actorName: user!.name,
      resolutionNote: body.resolutionNote,
    });
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);

    if (env.DB) {
      try {
        await env.DB.prepare(
          `UPDATE gradebook_upload_sessions SET status = ?, resolved_by = ?, resolved_at = ?, resolution_note = ? WHERE id = ?`,
        )
          .bind(
            result.session.status,
            result.session.resolvedBy || null,
            result.session.resolvedAt || null,
            result.session.resolutionNote || null,
            result.session.id,
          )
          .run();
      } catch {
        // Non-blocking
      }
    }

    return json(result);
  }


  return null;
}
