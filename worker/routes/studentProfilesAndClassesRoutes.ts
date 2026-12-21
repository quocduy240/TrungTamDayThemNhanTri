import {
  type WorkerRouteContext,
  getAllowedStudentIds,
  appendAuditLog,
  studentMatchesPhone,
  studentMatchesSecret,
} from './routeContext.ts';
import { generateAccessPin, normalizePhoneVN } from '../../src/lib/identityPolicy.ts';
import { applyStudentAvatarPatch } from '../../src/lib/studentAvatarLibrary.ts';
import { annotateSchoolScheduleConflicts, getPersonalSlotsForStudent, gradeToEducationLevel, inferGradeFromClassName, mergeCenterClassCatalog, SCHOOL_PERIOD_ROWS } from '../../src/lib/schoolTimetableUtils.ts';
import { generateQrToken } from '../../src/lib/smartCodeAndQr.ts';
import { buildUnlockedQrStudentData, findStudentByQrTokenOrCode, recordQrAttendanceCheckIn } from '../../src/lib/smartBulkOperations.ts';
import { cascadeSyncStudentUpdate } from '../../src/lib/workspaceIntegrity.ts';
import { isExactConfirmNameMatch } from '../../src/lib/contentStudioEngine.ts';
import type { AttendanceRecord, DatabaseState, EducationLevel, SchoolScheduleItem, Student } from '../../src/types.ts';
import { adjustStudentCredits } from '../../src/lib/lifecycleEngine.ts';
import { isWorkerRateLimited, timingSafeStringEqual } from '../lib/security.ts';

export async function handleStudentProfilesAndClassesRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState, saveState } = c;

  const regenQrMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/regenerate-qr$/);
  if (method === 'POST' && regenQrMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === regenQrMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    const b = await readJson<{ regeneratePin?: boolean }>();
    student.qrToken = generateQrToken();
    if (b.regeneratePin) student.accessPin = generateAccessPin();
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENT_QR_ROTATED',
      targetLabel: `${student.fullName} (${student.code})`,
      detail: 'Cấp lại Token QR động (vô hiệu hóa thẻ QR cũ).',
    });
    await saveState(env, db);
    return json({ student });
  }

  const qrUnlockMatch = pathname.match(/^\/api\/v1\/qr\/([^/]+)\/unlock$/);
  if (method === 'POST' && qrUnlockMatch) {
    if (isWorkerRateLimited(request, 'qr-unlock', 12, 5 * 60_000)) {
      return json({ error: 'Bạn đã nhập sai mã PIN quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const db = await loadState(env);
    const student = findStudentByQrTokenOrCode(db, decodeURIComponent(qrUnlockMatch[1]));
    if (!student || student.accessStatus === 'LOCKED') {
      return json({ error: 'Mã QR không hợp lệ hoặc hồ sơ đang tạm khóa.' }, 404);
    }
    const b = await readJson<{ pin?: string }>();
    const pin = String(b.pin || '').trim();
    if (!pin || !studentMatchesSecret(student, pin)) {
      return json({ error: `Mã PIN xác thực chưa chính xác. Vui lòng kiểm tra trên thẻ hoặc nhắn Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` }, 401);
    }
    return json({ unlocked: true, bundle: buildUnlockedQrStudentData(db, student) });
  }

  // Secure 2FA Public GDPT 2018 Transcript Lookup (requires exact studentCode + parent phone last 4 digits or PIN)
  if (method === 'POST' && pathname === '/api/v1/public/transcript-lookup') {
    if (isWorkerRateLimited(request, 'public-transcript', 12, 5 * 60_000)) {
      return json({ error: 'Bạn tra cứu bảng điểm quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const b = await readJson<{
      studentCode?: string;
      query?: string;
      verifySecret?: string;
      phoneLast4?: string;
      pin?: string;
    }>();
    const query = String(b.studentCode || b.query || '').trim();
    const verifySecret = String(b.verifySecret || b.phoneLast4 || b.pin || '').trim();
    if (query.length < 3) {
      return json({ error: 'Vui lòng nhập Mã số học sinh hợp lệ (VD: NT26-6A1-001).' }, 400);
    }
    const db = await loadState(env);
    const isStaff = Boolean(
      user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role),
    );

    let student = findStudentByQrTokenOrCode(db, query);
    if (!student && isStaff) {
      const qLower = query.toLowerCase();
      const normPhone = normalizePhoneVN(query);
      student = db.students.find(
        (s) =>
          s.fullName.toLowerCase().includes(qLower) ||
          (normPhone.length >= 8 && studentMatchesPhone(s, normPhone)),
      );
    }
    if (!student || student.accessStatus === 'LOCKED') {
      return json(
        { error: 'Không tìm thấy hồ sơ học sinh khớp với Mã HS đã nhập hoặc hồ sơ đang tạm khóa.' },
        404,
      );
    }

    if (!isStaff) {
      const cleanDigits = verifySecret.replace(/\D/g, '');
      const p1 = normalizePhoneVN(student.parentPhone);
      const p2 = normalizePhoneVN(student.parentSecondaryPhone);
      const p3 = normalizePhoneVN(student.parentZalo);
      const pinMatch =
        typeof student.accessPin === 'string' &&
        student.accessPin.trim().length >= 4 &&
        verifySecret.length >= 4 &&
        (await timingSafeStringEqual(student.accessPin.trim().toUpperCase(), verifySecret.toUpperCase()));
      const phoneLast4Match =
        cleanDigits.length === 4 &&
        ((p1.length >= 4 && p1.endsWith(cleanDigits)) ||
          (p2.length >= 4 && p2.endsWith(cleanDigits)) ||
          (p3.length >= 4 && p3.endsWith(cleanDigits)));

      if (!pinMatch && !phoneLast4Match) {
        return json(
          {
            error: 'Để bảo vệ thông tin học sinh, vui lòng nhập đúng 4 số cuối SĐT Phụ huynh hoặc Mã PIN gia đình.',
            requiresVerification: true,
          },
          401,
        );
      }
    }

    const safeStudent: Student = {
      id: student.id,
      code: student.code,
      fullName: student.fullName,
      grade: student.grade,
      level: student.level,
      centerClass: student.centerClass,
      schoolClass: student.schoolClass || '',
      school: student.school,
      homeroomTeacher: student.homeroomTeacher,
      room: student.room,
      parentName: '',
      parentPhone: '',
      parentZalo: '',
      packageType: student.packageType,
      hasBoarding: false,
      hasShuttle: false,
      annualPrepaid: false,
      enrolledSubjects: student.enrolledSubjects,
      status: student.status,
    };
    const scores = db.scores.filter((sc) => sc.studentId === student!.id);
    return json({ student: safeStudent, scores });
  }

  const qrAttMatch = pathname.match(/^\/api\/v1\/qr\/([^/]+)\/attendance$/);
  if (method === 'POST' && qrAttMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = findStudentByQrTokenOrCode(db, decodeURIComponent(qrAttMatch[1]));
    if (!student) return json({ error: 'Không tìm thấy học sinh khớp với mã QR / Mã HS này.' }, 404);
    const b = await readJson<{ shiftLabel?: string; status?: AttendanceRecord['status']; note?: string }>();
    const result = recordQrAttendanceCheckIn(db, student, {
      shiftLabel: b.shiftLabel,
      status: b.status,
      note: b.note,
      actorName: user!.name,
    });
    await saveState(env, db);
    return json({
      student,
      attendance: result.record,
      alreadyCheckedInToday: result.alreadyCheckedInToday,
    });
  }

  const qrLookupMatch = pathname.match(/^\/api\/v1\/qr\/([^/]+)$/);
  if (method === 'GET' && qrLookupMatch) {
    if (isWorkerRateLimited(request, 'qr-lookup', 30, 60_000)) {
      return json({ error: 'Bạn tra cứu QR quá nhanh. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const db = await loadState(env);
    const student = findStudentByQrTokenOrCode(db, decodeURIComponent(qrLookupMatch[1]));
    if (!student) {
      return json({ error: 'Mã QR học sinh không tồn tại hoặc đã bị thu hồi.' }, 404);
    }
    const isStaff = Boolean(
      user && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user.role),
    );
    return json({
      publicPreview: {
        code: student.code,
        centerClass: student.centerClass,
        school: student.school,
        grade: student.grade,
        accessStatus: student.accessStatus || 'ACTIVE',
        hasPin: Boolean(student.accessPin),
      },
      isStaff,
      staffBundle: isStaff ? buildUnlockedQrStudentData(db, student) : undefined,
    });
  }


  // STUDENT QUICK-EDIT (WITH CASCADE INTEGRITY SYNC)
  const studentPatchMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)$/);
  if (method === 'PATCH' && studentPatchMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === studentPatchMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.fullName === 'string' && b.fullName.trim().length >= 2) {
      student.fullName = b.fullName.trim().slice(0, 120);
    }
    if (b.grade !== undefined) {
      const g = Math.min(12, Math.max(1, Number(b.grade) || student.grade));
      student.grade = g;
      student.level = (g <= 5 ? 'CAP_1' : g <= 9 ? 'CAP_2' : 'CAP_3') as EducationLevel;
    }
    if (b.level === 'CAP_1' || b.level === 'CAP_2' || b.level === 'CAP_3') student.level = b.level;
    if (typeof b.centerClass === 'string' && b.centerClass.trim().length >= 2) {
      student.centerClass = b.centerClass.trim().slice(0, 60);
    }
    if (typeof b.schoolClass === 'string') {
      student.schoolClass = b.schoolClass.trim().slice(0, 40) || student.schoolClass;
    }
    if (typeof b.school === 'string' && b.school.trim()) student.school = b.school.trim().slice(0, 140);
    if (typeof b.homeroomTeacherId === 'string') {
      student.homeroomTeacherId = b.homeroomTeacherId.trim() || undefined;
    }
    if (typeof b.homeroomTeacher === 'string' && b.homeroomTeacher.trim()) {
      student.homeroomTeacher = b.homeroomTeacher.trim().slice(0, 80);
    }
    if (typeof b.roomId === 'string') student.roomId = b.roomId.trim() || undefined;
    if (typeof b.room === 'string' && b.room.trim()) student.room = b.room.trim().slice(0, 60);
    if (typeof b.parentName === 'string' && b.parentName.trim()) student.parentName = b.parentName.trim().slice(0, 120);
    if (typeof b.parentPhone === 'string' && b.parentPhone.trim().length >= 8) {
      student.parentPhone = normalizePhoneVN(b.parentPhone) || b.parentPhone.trim().slice(0, 30);
    }
    if (
      b.packageType === 'ALL_IN_ONE' ||
      b.packageType === 'PER_SUBJECT' ||
      b.packageType === 'TUTORING'
    ) {
      student.packageType = b.packageType;
    }
    if (typeof b.hasBoarding === 'boolean') student.hasBoarding = b.hasBoarding;
    if (typeof b.hasShuttle === 'boolean') student.hasShuttle = b.hasShuttle;
    if (typeof b.annualPrepaid === 'boolean') student.annualPrepaid = b.annualPrepaid;
    if (b.enrolledSubjects !== undefined) {
      const arr = Array.isArray(b.enrolledSubjects)
        ? b.enrolledSubjects
        : String(b.enrolledSubjects).split(/[,;]/);
      const cleaned = arr.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 12);
      if (cleaned.length > 0) student.enrolledSubjects = cleaned;
    }
    if (b.status === 'ACTIVE' || b.status === 'PAUSED') student.status = b.status;
    applyStudentAvatarPatch(student, b);

    const synced = cascadeSyncStudentUpdate(db, student);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENT_QUICK_UPDATE',
      targetLabel: `${student.fullName} (${student.code})`,
      detail: `Cập nhật hồ sơ học sinh lớp ${student.centerClass}. Đồng bộ: ${synced.updatedScores} điểm, ${synced.updatedAttendance} điểm danh, ${synced.updatedTuition} phiếu học phí.`,
    });
    await saveState(env, db);
    return json({ student, synced });
  }

  const canWorkerMutateStudentSelfOrSchool = (
    actor: NonNullable<typeof user>,
    student: DatabaseState['students'][number],
    db: DatabaseState,
  ): boolean => {
    if (actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN' || actor.role === 'MANAGER') return true;
    const directIds = new Set(getAllowedStudentIds(actor));
    if (directIds.has(student.id)) return true;
    if (actor.role === 'PARENT') {
      const seed = db.students.filter((s) => directIds.has(s.id));
      const phones = new Set(seed.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8));
      const emails = new Set<string>();
      if (actor.email && actor.email.includes('@')) emails.add(actor.email.toLowerCase());
      seed.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
      if (student.accessStatus === 'LOCKED') return false;
      if (phones.has(normalizePhoneVN(student.parentPhone))) return true;
      if ((student.parentEmails || []).some((e) => emails.has(e.toLowerCase()))) return true;
    }
    return false;
  };

  // STUDENT SELF-PROFILE (Avatar 1:1 + Official School Class)
  const studentSelfProfileMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/self-profile$/);
  if (method === 'PATCH' && studentSelfProfileMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === studentSelfProfileMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!canWorkerMutateStudentSelfOrSchool(user!, student, db)) {
      return json({ error: 'Bạn chỉ có quyền cập nhật hồ sơ của chính mình hoặc con đã liên kết.' }, 403);
    }
    const b = await readJson<Record<string, unknown>>();
    const changedFields: string[] = [];
    if (applyStudentAvatarPatch(student, b)) changedFields.push('Ảnh đại diện 1:1');
    if (typeof b.schoolClass === 'string') {
      const nextClass = b.schoolClass.trim().slice(0, 40);
      if (nextClass && nextClass !== student.schoolClass) {
        student.schoolClass = nextClass;
        changedFields.push(`Lớp tại trường (${nextClass})`);
      }
    }
    if (typeof b.school === 'string' && b.school.trim()) {
      const nextSchool = b.school.trim().slice(0, 140);
      if (nextSchool !== student.school) {
        student.school = nextSchool;
        changedFields.push(`Trường học (${nextSchool})`);
      }
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENT_SELF_PROFILE_UPDATED',
      targetLabel: `${student.fullName} (${student.code})`,
      detail: changedFields.length ? `Cập nhật: ${changedFields.join(', ')}.` : 'Cập nhật hồ sơ cá nhân.',
    });
    await saveState(env, db);
    return json({ student, changedFields });
  }

  // OFFICIAL SCHOOL TIMETABLE GRID (Period 1-5 Morning/Afternoon T2-T7 + Conflict Detection)
  const studentSchoolTtMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/school-timetable$/);
  if (method === 'PUT' && studentSchoolTtMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === studentSchoolTtMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!canWorkerMutateStudentSelfOrSchool(user!, student, db)) {
      return json({ error: 'Bạn không có quyền chỉnh sửa thời khóa biểu chính khóa của học sinh này.' }, 403);
    }
    const b = await readJson<Record<string, unknown>>();
    const rawEntries = Array.isArray(b.entries) ? b.entries : [];
    if (rawEntries.length > 60) {
      return json({ error: 'Tối đa 60 tiết chính khóa mỗi tuần.' }, 400);
    }
    if (typeof b.schoolClass === 'string' && b.schoolClass.trim()) {
      student.schoolClass = b.schoolClass.trim().slice(0, 40);
    }
    if (typeof b.school === 'string' && b.school.trim()) {
      student.school = b.school.trim().slice(0, 140);
    }
    const nowIso = new Date().toISOString();
    const dedup = new Map<string, SchoolScheduleItem>();
    for (const raw of rawEntries) {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const subject = String(r.subject || '').trim().slice(0, 60);
      if (!subject) continue;
      const dayOfWeek = Math.min(7, Math.max(2, Number(r.dayOfWeek) || 2));
      const session: 'SANG' | 'CHIEU' = String(r.session || '').toUpperCase() === 'CHIEU' ? 'CHIEU' : 'SANG';
      const lessonPeriod = Math.min(5, Math.max(1, Number(r.lessonPeriod) || 1)) as 1 | 2 | 3 | 4 | 5;
      const slotMeta = SCHOOL_PERIOD_ROWS.find((p) => p.session === session && p.lessonPeriod === lessonPeriod);
      const startTime = String(r.startTime || slotMeta?.startTime || '07:00').trim().slice(0, 10);
      const endTime = String(r.endTime || slotMeta?.endTime || '07:45').trim().slice(0, 10);
      const cellKey = `${dayOfWeek}_${session}_${lessonPeriod}`;
      dedup.set(cellKey, {
        id: `sch_${student.id}_${cellKey}`,
        studentId: student.id,
        studentName: student.fullName,
        dayOfWeek,
        session,
        lessonPeriod,
        startTime,
        endTime,
        subject,
        room: typeof r.room === 'string' ? r.room.trim().slice(0, 40) || undefined : undefined,
        kind: 'CLASS',
        note: typeof r.note === 'string' ? r.note.trim().slice(0, 140) || undefined : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    const studentCenterSlots = getPersonalSlotsForStudent(student, db.timetable);
    const annotated = annotateSchoolScheduleConflicts(Array.from(dedup.values()), studentCenterSlots);
    const conflictCount = annotated.filter((it) => Boolean(it.conflictNote)).length;
    const existingOthers = (db.schoolSchedules || []).filter(
      (s) => s.studentId !== student.id || s.kind === 'EXAM',
    );
    db.schoolSchedules = [...annotated, ...existingOthers];
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'SCHOOL_TIMETABLE_SAVED',
      targetLabel: `${student.fullName} (${student.schoolClass || student.centerClass})`,
      detail: `Lưu ${annotated.length} tiết TKB Chính khóa tại trường (${conflictCount} tiết trùng giờ Trung tâm).`,
    });
    await saveState(env, db);
    return json({ items: annotated, conflictCount, student });
  }

  // CENTER CLASS REGISTRY CRUD
  if (method === 'GET' && pathname === '/api/v1/center-classes') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    return json({ centerClasses: mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable) });
  }

  if (method === 'POST' && pathname === '/api/v1/center-classes') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const name = String(b.name || '').trim().slice(0, 60);
    if (name.length < 2) return json({ error: 'Vui lòng nhập tên lớp tại trung tâm.' }, 400);
    const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
    if (merged.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      return json({ error: `Lớp "${name}" đã tồn tại.` }, 409);
    }
    const grade = Math.min(12, Math.max(1, Number(b.grade) || inferGradeFromClassName(name)));
    const teacherObj =
      typeof b.homeroomTeacherId === 'string'
        ? db.teachers.find((t) => t.id === b.homeroomTeacherId)
        : undefined;
    const nowIso = new Date().toISOString();
    const created = {
      id: `cls_${crypto.randomUUID().slice(0, 8)}`,
      name,
      grade,
      level: gradeToEducationLevel(grade),
      campus: String(b.campus || 'CS1').trim().slice(0, 20) || 'CS1',
      defaultRoom: String(b.defaultRoom || 'Phòng 1').trim().slice(0, 40) || 'Phòng 1',
      homeroomTeacherId: teacherObj?.id,
      homeroomTeacherName: teacherObj?.shortName,
      capacity: Math.min(60, Math.max(2, Number(b.capacity) || 20)),
      active: b.active !== false,
      note: typeof b.note === 'string' ? b.note.trim().slice(0, 160) || undefined : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.centerClasses = [...merged, created];
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'CENTER_CLASS_CREATED',
      targetLabel: created.name,
      detail: `Tạo lớp trung tâm ${created.name} (Khối ${created.grade} · ${created.campus}).`,
    });
    await saveState(env, db);
    return json({ centerClass: created, centerClasses: db.centerClasses }, 201);
  }

  const centerClassItemMatch = pathname.match(/^\/api\/v1\/center-classes\/([^/]+)$/);
  if (method === 'PATCH' && centerClassItemMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
    const idx = merged.findIndex((c) => c.id === centerClassItemMatch[1]);
    if (idx < 0) return json({ error: 'Không tìm thấy lớp tại trung tâm.' }, 404);
    const target = { ...merged[idx] };
    const oldName = target.name;
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.name === 'string' && b.name.trim().length >= 2) {
      const nextName = b.name.trim().slice(0, 60);
      if (
        nextName.toLowerCase() !== oldName.toLowerCase() &&
        merged.some((c, i) => i !== idx && c.name.toLowerCase() === nextName.toLowerCase())
      ) {
        return json({ error: `Tên lớp "${nextName}" đã tồn tại.` }, 409);
      }
      target.name = nextName;
    }
    if (b.grade !== undefined) {
      const g = Math.min(12, Math.max(1, Number(b.grade) || target.grade));
      target.grade = g;
      target.level = gradeToEducationLevel(g);
    }
    if (typeof b.campus === 'string' && b.campus.trim()) target.campus = b.campus.trim().slice(0, 20);
    if (typeof b.defaultRoom === 'string' && b.defaultRoom.trim()) target.defaultRoom = b.defaultRoom.trim().slice(0, 40);
    if (typeof b.homeroomTeacherId === 'string') {
      const t = db.teachers.find((x) => x.id === b.homeroomTeacherId);
      target.homeroomTeacherId = t?.id;
      target.homeroomTeacherName = t?.shortName || undefined;
    }
    if (b.capacity !== undefined) target.capacity = Math.min(60, Math.max(2, Number(b.capacity) || target.capacity));
    if (typeof b.active === 'boolean') target.active = b.active;
    if (typeof b.note === 'string') target.note = b.note.trim().slice(0, 160) || undefined;
    target.updatedAt = new Date().toISOString();
    merged[idx] = target;
    db.centerClasses = merged;

    let cascadedStudents = 0;
    let cascadedSlots = 0;
    if (target.name !== oldName) {
      db.students.forEach((st) => {
        if (st.centerClass === oldName) {
          st.centerClass = target.name;
          cascadedStudents++;
        }
        if (Array.isArray(st.enrolledClasses)) {
          st.enrolledClasses = st.enrolledClasses.map((c) => (c === oldName ? target.name : c));
        }
      });
      db.timetable.forEach((sl) => {
        if (sl.centerClass === oldName) {
          sl.centerClass = target.name;
          cascadedSlots++;
        }
      });
      db.tuition.forEach((tu) => {
        if (tu.centerClass === oldName) tu.centerClass = target.name;
      });
      (db.homeworkAssignments || []).forEach((hw) => {
        if (hw.centerClass === oldName) hw.centerClass = target.name;
      });
      (db.reviewGroups || []).forEach((rg) => {
        if (rg.centerClass === oldName) rg.centerClass = target.name;
      });
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'CENTER_CLASS_UPDATED',
      targetLabel: target.name,
      detail: `Cập nhật lớp "${oldName}" → "${target.name}" (${cascadedStudents} HS, ${cascadedSlots} ca TKB).`,
    });
    await saveState(env, db);
    return json({ centerClass: target, centerClasses: db.centerClasses, cascadedStudents, cascadedSlots });
  }

  if (method === 'DELETE' && centerClassItemMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const merged = mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable);
    const target = merged.find((c) => c.id === centerClassItemMatch[1]);
    if (!target) return json({ error: 'Không tìm thấy lớp tại trung tâm.' }, 404);
    const activeCount = db.students.filter(
      (s) => s.centerClass.toLowerCase() === target.name.toLowerCase(),
    ).length;
    if (activeCount > 0) {
      return json(
        { error: `Lớp "${target.name}" còn ${activeCount} học sinh. Hãy chuyển lớp hoặc tạm ẩn lớp thay vì xóa.` },
        409,
      );
    }
    db.centerClasses = merged.filter((c) => c.id !== centerClassItemMatch[1]);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'CENTER_CLASS_DELETED',
      targetLabel: target.name,
      detail: `Đã xóa lớp trống "${target.name}".`,
    });
    await saveState(env, db);
    return json({ deletedId: centerClassItemMatch[1], centerClasses: db.centerClasses });
  }


  const studentCreditsMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/credits$/);
  if (method === 'POST' && studentCreditsMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<Record<string, unknown>>();
    const tuitionDelta = Number(b.tuitionCreditDelta || 0);
    if (tuitionDelta !== 0 && !['SUPER_ADMIN', 'ADMIN'].includes(user!.role)) {
      return json({ error: 'Chỉ Admin hoặc SuperAdmin mới được điều chỉnh số dư học phí bảo lưu.' }, 403);
    }
    const db = await loadState(env);
    try {
      const student = adjustStudentCredits(
        db,
        studentCreditsMatch[1],
        {
          makeupDelta: Number(b.makeupDelta || 0),
          tuitionCreditDelta: tuitionDelta,
          reason: typeof b.reason === 'string' ? b.reason : undefined,
        },
        { email: user!.email, role: user!.role },
      );
      const rawVer = request.headers.get('x-expected-version');
      const expectedVer =
        rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ student, stateVersion: nextVersion });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Không thể cập nhật ví học vụ.' }, 400);
    }
  }


  // SAFE 2-STEP DELETE & ARCHIVE (STUDENTS & TEACHERS)
  const delStudentMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)$/);
  if (method === 'DELETE' && delStudentMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === delStudentMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    const b = await readJson<{ confirmName?: string; reason?: string }>();
    if (!isExactConfirmNameMatch(String(b.confirmName || ''), student.fullName)) {
      return json(
        { error: `Tên xác nhận chưa khớp. Vui lòng nhập chính xác "${student.fullName}" để xóa hồ sơ.` },
        400,
      );
    }
    const preservedScoresCount = db.scores.filter((sc) => sc.studentId === student.id).length;
    const preservedTuitionCount = db.tuition.filter((t) => t.studentId === student.id).length;
    const archived = {
      id: `arch-st-${Date.now()}`,
      originalId: student.id,
      code: student.code,
      fullName: student.fullName,
      centerClass: student.centerClass,
      parentName: student.parentName,
      parentPhone: student.parentPhone,
      archivedAt: new Date().toISOString(),
      archivedBy: user!.email,
      reason: String(b.reason || '').trim().slice(0, 300) || 'Xóa theo yêu cầu quản trị (đã bảo lưu lịch sử tài chính & điểm số)',
      preservedScoresCount,
      preservedTuitionCount,
      snapshot: structuredClone(student),
    };
    if (!Array.isArray(db.archivedStudents)) db.archivedStudents = [];
    db.archivedStudents.unshift(archived);
    db.students = db.students.filter((s) => s.id !== student.id);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENT_ARCHIVED_DELETED',
      target: student.id,
      targetLabel: `${student.fullName} (${student.code})`,
      detail: `Đã xóa hồ sơ học sinh & bảo lưu ${preservedScoresCount} điểm, ${preservedTuitionCount} phiếu học phí.`,
    });
    await saveState(env, db);
    return json({ deleted: true, archived, preservedScoresCount, preservedTuitionCount });
  }


  return null;
}
