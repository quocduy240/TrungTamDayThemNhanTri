import {
  type WorkerRouteContext,
  generateParentLinkCode,
  computeDynamicBillingPeriod,
  nowFormatted,
  todayIso,
  appendAuditLog,
  sanitizeEmailList,
} from './routeContext.ts';
import { generateAccessPin, maskPhoneVN, normalizePhoneVN } from '../../src/lib/identityPolicy.ts';
import { isGradePublished } from '../../src/lib/gradeLevelConfig.ts';
import { calculateTuitionBreakdown } from '../../src/lib/tuitionCalculator.ts';
import { applyTeacherQuickGroupReviewInState, createMakeupRequestInState, createTrialLeadInState, toggleStudyChecklistInState, updateMakeupRequestInState } from '../../src/lib/upgradeWorkflowEngine.ts';
import { canUserAccessStudent } from '../../src/lib/unifiedSyncEngine.ts';
import { generateQrToken, generateSmartStudentCode } from '../../src/lib/smartCodeAndQr.ts';
import { bulkUpsertStudents } from '../../src/lib/smartBulkOperations.ts';
import { applyBulkPatchStudents, type BulkStudentPatch } from '../../src/lib/smartBatchEngine.ts';
import type { AttendanceRecord, BillingCycle, DayOfWeek, Student, TuitionRecord } from '../../src/types.ts';
import { lookupProspectStatus, registerProspectLead, type ProspectRegisterInput } from '../../src/lib/operationsEngine.ts';
import { WorkerStateConflictError } from '../lib/types.ts';
import { isWorkerRateLimited } from '../lib/security.ts';
import { recordAttendanceAtomic } from '../lib/d1NormalizedWrites.ts';

export async function handleStudentsAndAttendanceRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState, saveState } = c;

  // 3B. PUBLIC PROSPECT REGISTRATION & 2-FACTOR STATUS LOOKUP
  if (method === 'POST' && pathname === '/api/v1/public/prospect-register') {
    if (isWorkerRateLimited(request, 'prospect-register', 10, 60_000)) {
      return json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const db = await loadState(env);
    try {
      const b = await readJson<ProspectRegisterInput>();
      const { ticket, prospect } = registerProspectLead(db, b);
      await saveState(env, db);
      return json(
        {
          ok: true,
          ticketId: ticket.id,
          trackingCode: prospect.trackingCode,
          prospect,
        },
        201,
      );
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể gửi đăng ký tài khoản mới.' },
        400,
      );
    }
  }

  if (method === 'POST' && pathname === '/api/v1/public/prospect-status') {
    if (isWorkerRateLimited(request, 'prospect-status', 20, 60_000)) {
      return json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const b = await readJson<{ trackingCode?: string; phoneLast4?: string }>();
    const trackingCode = String(b.trackingCode || '').trim().toUpperCase();
    const phoneLast4 = String(b.phoneLast4 || '').replace(/\D/g, '').slice(-4);
    if (!trackingCode || phoneLast4.length !== 4) {
      return json(
        { error: 'Vui lòng nhập Mã đăng ký (DK-...) và đúng 4 số cuối điện thoại.' },
        400,
      );
    }
    const db = await loadState(env);
    const status = lookupProspectStatus(db, trackingCode, phoneLast4);
    if (!status) {
      return json({ error: 'Không tìm thấy hồ sơ khớp Mã đăng ký và 4 số cuối SĐT.' }, 404);
    }
    return json({ ok: true, status });
  }

  // 4. PUBLIC ENROLLMENT (12-MONTH + MULTI-CHILD STACKED DISCOUNT ON BASE TUITION)
  if (method === 'POST' && pathname === '/api/v1/enrollments') {
    if (isWorkerRateLimited(request, 'enroll', 10, 60_000)) {
      return json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const b = await readJson<Record<string, unknown>>();
    const studentName = String(b.studentName || '').trim().slice(0, 120);
    const parentPhone = String(b.parentPhone || '').trim().slice(0, 30);
    if (studentName.length < 2) return json({ error: 'Vui lòng nhập họ tên học sinh.' }, 400);
    if (parentPhone.length < 8) return json({ error: 'Vui lòng nhập số điện thoại Zalo phụ huynh hợp lệ.' }, 400);

    const db = await loadState(env);
    const course = db.courses.find((c) => c.id === b.courseId) || db.courses[1] || db.courses[0];
    if (!course) return json({ error: 'Hệ thống chưa có khóa học nào được cấu hình.' }, 400);
    const numericGrade = Math.min(12, Math.max(1, Number(b.grade) || 6));
    if (!isGradePublished(numericGrade, db.levelVisibility)) {
      return json(
        {
          error: `Khối lớp ${numericGrade} hiện đang tạm đóng tuyển sinh công khai. Vui lòng liên hệ Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'} để được hỗ trợ.`,
        },
        400,
      );
    }
    const subjectsArray =
      Array.isArray(b.selectedSubjects) && b.selectedSubjects.length > 0
        ? b.selectedSubjects.map((s) => String(s || '').trim().slice(0, 60)).filter(Boolean).slice(0, 12)
        : course.subjects.slice(0, 3);

    const normalizedPhone = normalizePhoneVN(parentPhone) || parentPhone;
    let family = db.families.find((f) => normalizePhoneVN(f.parentPhone) === normalizedPhone);
    const existingSiblings = db.students.filter((s) => normalizePhoneVN(s.parentPhone) === normalizedPhone);
    if (!family && existingSiblings.length > 0) {
      family = {
        id: `fam-${Date.now()}`,
        parentName:
          typeof b.parentName === 'string' && b.parentName.trim()
            ? b.parentName.trim().slice(0, 120)
            : existingSiblings[0].parentName,
        parentPhone: normalizedPhone,
        parentEmails: existingSiblings[0].parentEmails || [],
        siblingDiscountPercent: 5,
        defaultBillingCycle: b.annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY',
        note: 'Tự động gom nhóm gia đình có nhiều con theo SĐT phụ huynh.',
      };
      db.families.unshift(family);
      existingSiblings.forEach((s) => {
        s.familyId = family!.id;
      });
    }

    const baseMonthly =
      course.billingModel === 'PER_SUBJECT'
        ? course.monthlyPrice * subjectsArray.length
        : course.monthlyPrice;
    const boardingAmt = b.hasBoarding && course.boardingAddonPrice ? course.boardingAddonPrice : 0;
    const shuttleAmt = b.hasShuttle && course.shuttleAddonPrice ? course.shuttleAddonPrice : 0;
    const billingCycle: BillingCycle = b.annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY';

    const calc = calculateTuitionBreakdown({
      baseMonthly,
      boardingMonthly: boardingAmt,
      shuttleMonthly: shuttleAmt,
      siblingDiscountPercent: family ? family.siblingDiscountPercent : 0,
      annualDiscountPercent: course.annualDiscountPercent || 10,
      billingCycle,
    });

    const newStudentId = `st-${Date.now()}`;
    const centerClass =
      numericGrade <= 5 ? 'Lớp 4,5' : numericGrade <= 9 ? `Lớp ${numericGrade}A1` : `Lớp ${numericGrade}`;
    const validPeDays: DayOfWeek[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const peDay = validPeDays.includes(b.peConflictDay as DayOfWeek) ? (b.peConflictDay as DayOfWeek) : undefined;
    const activeTeacher =
      db.teachers.find(
        (t) =>
          t.status === 'ACTIVE' &&
          (!Array.isArray(t.teachableGrades) || t.teachableGrades.length === 0 || t.teachableGrades.includes(numericGrade)),
      ) || db.teachers[0];
    const activeRoom = db.rooms.find((r) => r.active) || db.rooms[0];
    const billingPeriod = computeDynamicBillingPeriod();

    const newStudent: Student = {
      id: newStudentId,
      familyId: family?.id,
      code: generateSmartStudentCode(centerClass, db.students.map((s) => s.code), {
        fallbackGrade: numericGrade,
      }),
      qrToken: generateQrToken(),
      parentLinkCode: generateParentLinkCode(numericGrade),
      fullName: studentName,
      grade: numericGrade,
      level: course.level,
      centerClass,
      enrolledClasses: [centerClass],
      schoolClass: `${numericGrade}A`,
      school:
        typeof b.school === 'string' && b.school.trim()
          ? b.school.trim().slice(0, 140)
          : 'THCS Lý Thường Kiệt',
      homeroomTeacherId: activeTeacher?.id,
      homeroomTeacher: activeTeacher?.shortName || 'Chưa phân công',
      roomId: activeRoom?.id,
      room: activeRoom?.name || 'Phòng 1',
      parentName:
        typeof b.parentName === 'string' && b.parentName.trim()
          ? b.parentName.trim().slice(0, 120)
          : 'Phụ huynh mới',
      parentPhone: normalizedPhone,
      parentZalo: normalizedPhone,
      accessPin: generateAccessPin(),
      accessStatus: 'ACTIVE',
      packageType: course.billingModel,
      hasBoarding: Boolean(b.hasBoarding),
      hasShuttle: Boolean(b.hasShuttle),
      annualPrepaid: Boolean(b.annualPrepaid),
      peConflictDay: peDay,
      eveningMakeupSlot: peDay ? `Tối ${peDay} · Ca 1 (17h30–19h00) · Trả bài & Soạn bài` : undefined,
      enrolledSubjects: subjectsArray,
      status: 'ACTIVE',
    };

    const discountNotes: string[] = [];
    if (calc.siblingDiscountPercent > 0) discountNotes.push(`-${calc.siblingDiscountPercent}% nhiều con`);
    if (calc.annualDiscountPercent > 0) discountNotes.push(`-${calc.annualDiscountPercent}% đóng 12 tháng`);

    const newTuition: TuitionRecord = {
      id: `tui-${Date.now()}`,
      familyId: family?.id,
      studentId: newStudentId,
      studentName: newStudent.fullName,
      centerClass: newStudent.centerClass,
      parentPhone: newStudent.parentPhone,
      monthLabel:
        billingCycle === 'ANNUAL_12M'
          ? `Gói nguyên năm 12 tháng (${discountNotes.join(' + ') || 'Chuẩn'})`
          : `${billingPeriod.monthText}${discountNotes.length ? ` (${discountNotes.join(' + ')})` : ''}`,
      billingCycle,
      monthsCount: calc.monthsCount,
      baseAmount: calc.baseAmount,
      boardingAmount: calc.boardingAmount,
      shuttleAmount: calc.shuttleAmount,
      siblingDiscountPercent: calc.siblingDiscountPercent,
      annualDiscountPercent: calc.annualDiscountPercent,
      siblingDiscountAmount: calc.siblingDiscountAmount,
      annualDiscountAmount: calc.annualDiscountAmount,
      discountAmount: calc.discountAmount,
      totalAmount: calc.totalAmount,
      paidAmount: 0,
      dueDate: billingPeriod.dueDate,
      status: 'DUE_SOON',
      remindersSent: 0,
    };

    const cleanTrackingCode =
      typeof b.trackingCode === 'string' ? b.trackingCode.trim().toUpperCase().slice(0, 20) : '';
    const existingProspectTicket = cleanTrackingCode
      ? db.tickets.find(
          (t) =>
            t.prospectMeta &&
            t.prospectMeta.trackingCode.toUpperCase() === cleanTrackingCode &&
            t.prospectMeta.approvalStatus !== 'APPROVED',
        )
      : undefined;

    db.students.unshift(newStudent);
    db.tuition.unshift(newTuition);
    if (existingProspectTicket && existingProspectTicket.prospectMeta) {
      existingProspectTicket.prospectMeta = {
        ...existingProspectTicket.prospectMeta,
        studentName: newStudent.fullName,
        parentName: newStudent.parentName,
        parentPhone: newStudent.parentPhone,
        grade: numericGrade,
        school: newStudent.school,
        courseId: course.id,
        courseTitle: course.title,
        selectedSubjects: subjectsArray,
        hasBoarding: Boolean(b.hasBoarding),
        hasShuttle: Boolean(b.hasShuttle),
        annualPrepaid: Boolean(b.annualPrepaid),
        convertedStudentId: newStudent.id,
        convertedStudentCode: newStudent.code,
        convertedCenterClass: newStudent.centerClass,
      };
      existingProspectTicket.subject = `[Đăng ký khóa · ${cleanTrackingCode}] ${newStudent.fullName} — ${course.title}`.slice(0, 180);
      existingProspectTicket.message = `${existingProspectTicket.message} | Đã chọn khóa ${course.title} (${centerClass}, môn: ${subjectsArray.join(', ')}).`;
    } else {
      db.tickets.unshift({
        id: `tk-${Date.now()}`,
        createdAt: nowFormatted(),
        authorName: `${newStudent.parentName} (PH em ${newStudent.fullName})`,
        authorRole: 'GUEST',
        phone: newStudent.parentPhone,
        category: 'CONSULTATION',
        subject: `Đăng ký khóa ${course.title}`,
        message: `Đăng ký lớp ${centerClass}, môn: ${subjectsArray.join(', ')}. Chu kỳ: ${billingCycle === 'ANNUAL_12M' ? 'Nguyên năm 12 tháng' : 'Theo tháng'}.`,
        status: 'OPEN',
        prospectMeta: {
          trackingCode: `DK-${Date.now().toString(36).toUpperCase().slice(-6)}`,
          applicantRole: 'PARENT',
          studentName: newStudent.fullName,
          parentName: newStudent.parentName,
          parentPhone: newStudent.parentPhone,
          grade: numericGrade,
          school: newStudent.school,
          courseId: course.id,
          courseTitle: course.title,
          selectedSubjects: subjectsArray,
          hasBoarding: Boolean(b.hasBoarding),
          hasShuttle: Boolean(b.hasShuttle),
          annualPrepaid: Boolean(b.annualPrepaid),
          approvalStatus: 'PENDING',
          convertedStudentId: newStudent.id,
          convertedStudentCode: newStudent.code,
          convertedCenterClass: newStudent.centerClass,
        },
      });
    }
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: 'Đăng ký khóa học mới',
      body: `Em ${newStudent.fullName} (${centerClass}) vừa đăng ký ${course.title}.`,
      channel: 'APP',
      targetRole: 'ADMIN',
      read: false,
    });
    await saveState(env, db);
    return json(
      {
        student: newStudent,
        tuition: newTuition,
        trackingCode: existingProspectTicket?.prospectMeta?.trackingCode || cleanTrackingCode || undefined,
      },
      201,
    );
  }

  // 5. STUDENTS & BULK IMPORT
  if (method === 'POST' && pathname === '/api/v1/students') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const b = await readJson<Record<string, unknown>>();
    const fullName = String(b.fullName || '').trim();
    if (!fullName) return json({ error: 'Thiếu họ tên học sinh.' }, 400);
    const db = await loadState(env);
    const grade = Math.min(12, Math.max(1, Number(b.grade) || 7));
    const centerClass = String(b.centerClass || `Lớp ${grade}A1`);
    const requestedCode = typeof b.code === 'string' ? b.code.trim().toUpperCase() : '';
    const existingCodes = db.students.map((s) => s.code);
    const smartCode =
      requestedCode && !existingCodes.some((c) => c.toUpperCase() === requestedCode)
        ? requestedCode
        : generateSmartStudentCode(centerClass, existingCodes, { fallbackGrade: grade });
    const student: Student = {
      id: `st-${Date.now()}`,
      code: smartCode,
      qrToken: generateQrToken(),
      parentLinkCode: generateParentLinkCode(grade),
      fullName,
      grade,
      level: grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3',
      centerClass: String(b.centerClass || `Lớp ${grade}A1`),
      schoolClass: String(b.schoolClass || `${grade}A1`),
      school: String(b.school || 'THCS Lý Thường Kiệt'),
      homeroomTeacher: String(b.homeroomTeacher || 'Cô Nghi'),
      room: String(b.room || 'Phòng 2'),
      parentName: String(b.parentName || 'Phụ huynh'),
      parentPhone: normalizePhoneVN(String(b.parentPhone || '')) || String(b.parentPhone || '0918000000'),
      parentZalo:
        normalizePhoneVN(String(b.parentZalo || b.parentPhone || '')) ||
        String(b.parentZalo || b.parentPhone || '0918000000'),
      parentEmails: sanitizeEmailList(b.parentEmails),
      studentPhone:
        typeof b.studentPhone === 'string' && b.studentPhone.trim()
          ? normalizePhoneVN(b.studentPhone) || b.studentPhone.trim().slice(0, 20)
          : undefined,
      studentEmail:
        typeof b.studentEmail === 'string' && b.studentEmail.trim().includes('@')
          ? b.studentEmail.trim().toLowerCase().slice(0, 160)
          : undefined,
      accessPin: generateAccessPin(),
      accessStatus: 'ACTIVE',
      packageType: grade <= 5 ? 'TUTORING' : grade <= 9 ? 'ALL_IN_ONE' : 'PER_SUBJECT',
      hasBoarding: Boolean(b.hasBoarding),
      hasShuttle: Boolean(b.hasShuttle),
      annualPrepaid: Boolean(b.annualPrepaid),
      enrolledSubjects: ['Toán', 'Ngữ Văn', 'Tiếng Anh'],
      status: 'ACTIVE',
    };
    db.students.unshift(student);
    await saveState(env, db);
    return json({ student }, 201);
  }

  const studentAccessMatch = pathname.match(/^\/api\/v1\/students\/([^/]+)\/access$/);
  if (method === 'PATCH' && studentAccessMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === studentAccessMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy học sinh.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const prevStatus = student.accessStatus || 'ACTIVE';

    if (typeof b.parentPhone === 'string' && b.parentPhone.trim().length >= 8) {
      student.parentPhone = normalizePhoneVN(b.parentPhone) || b.parentPhone.trim();
    }
    if (typeof b.parentZalo === 'string') {
      student.parentZalo = normalizePhoneVN(b.parentZalo) || b.parentZalo.trim();
    }
    if (typeof b.parentSecondaryPhone === 'string') {
      const normSec = normalizePhoneVN(b.parentSecondaryPhone);
      student.parentSecondaryPhone = normSec || undefined;
    }
    if (b.parentEmails !== undefined) {
      student.parentEmails = sanitizeEmailList(b.parentEmails);
    }
    if (typeof b.studentEmail === 'string') {
      const cleaned = b.studentEmail.trim().toLowerCase();
      student.studentEmail = cleaned && cleaned.includes('@') ? cleaned.slice(0, 160) : undefined;
    }
    if (typeof b.allowPersonalGmailOverride === 'boolean') {
      student.allowPersonalGmailOverride = b.allowPersonalGmailOverride;
    }
    if (typeof b.accessPin === 'string' && b.accessPin.trim()) {
      const cleanPin = b.accessPin.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
      if (cleanPin.length < 4) return json({ error: 'Mã PIN cần tối thiểu 4 ký tự.' }, 400);
      student.accessPin = cleanPin;
    }
    if (typeof b.parentLinkCode === 'string' && b.parentLinkCode.trim().length >= 4) {
      student.parentLinkCode = b.parentLinkCode.trim().toUpperCase().slice(0, 16);
    }
    if (b.accessStatus === 'ACTIVE' || b.accessStatus === 'PENDING_VERIFY' || b.accessStatus === 'LOCKED') {
      student.accessStatus = b.accessStatus;
    }
    if (typeof b.accessNote === 'string') {
      student.accessNote = b.accessNote.trim().slice(0, 260) || undefined;
    }

    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: student.accessStatus === 'LOCKED' && prevStatus !== 'LOCKED' ? 'ACCESS_LOCK' : 'ACCESS_UPDATE',
      targetLabel: `${student.fullName} (${student.code})`,
      detail: `Cập nhật định danh: SĐT ${maskPhoneVN(student.parentPhone)}, trạng thái ${student.accessStatus || 'ACTIVE'}${student.allowPersonalGmailOverride ? ', bật ngoại lệ Gmail cá nhân' : ''}.`,
    });
    await saveState(env, db);
    return json({ student });
  }


  if (method === 'POST' && pathname === '/api/v1/students/import') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const b = await readJson<{ students?: Record<string, unknown>[] }>();
    const rows = Array.isArray(b.students) ? b.students : [];
    if (rows.length === 0) return json({ error: 'Không có dữ liệu học sinh để nhập.' }, 400);
    const db = await loadState(env);
    const imported: Student[] = [];
    for (const row of rows.slice(0, 100)) {
      const fullName = String(row.fullName || '').trim();
      if (!fullName) continue;
      const centerClass = String(row.centerClass || 'Lớp 7A1').trim();
      const gradeMatch = centerClass.match(/\d+/);
      const grade = gradeMatch ? Math.min(12, Math.max(1, Number(gradeMatch[0]))) : 7;
      const rawPhone = String(row.parentPhone || '0918000000').trim();
      imported.push({
        id: `st-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: `NT-${grade}-${String(db.students.length + imported.length + 1).padStart(2, '0')}`,
        parentLinkCode: generateParentLinkCode(grade),
        fullName,
        grade,
        level: grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3',
        centerClass,
        schoolClass: String(row.schoolClass || `${grade}A`).trim(),
        school: String(row.school || 'THCS Lý Thường Kiệt').trim(),
        homeroomTeacher: String(row.homeroomTeacher || 'Cô Nghi').trim(),
        room: String(row.room || 'Phòng 2').trim(),
        parentName: String(row.parentName || `PH em ${fullName.split(' ').slice(-1)[0]}`).trim(),
        parentPhone: normalizePhoneVN(rawPhone) || rawPhone,
        parentZalo: normalizePhoneVN(rawPhone) || rawPhone,
        accessPin: generateAccessPin(),
        accessStatus: 'ACTIVE',
        packageType: grade <= 5 ? 'TUTORING' : grade <= 9 ? 'ALL_IN_ONE' : 'PER_SUBJECT',
        hasBoarding: false,
        hasShuttle: false,
        annualPrepaid: false,
        enrolledSubjects: ['Toán', 'Ngữ Văn', 'Tiếng Anh', 'Trả bài'],
        status: 'ACTIVE',
      });
    }
    db.students = [...imported, ...db.students];
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: 'Nhập danh sách học sinh tự động',
      body: `Đã cập nhật thành công ${imported.length} học sinh mới vào cơ sở dữ liệu trung tâm.`,
      channel: 'APP',
      targetRole: 'ALL',
      read: false,
    });
    await saveState(env, db);
    return json({ importedCount: imported.length, students: imported }, 201);
  }


  if (method === 'POST' && pathname === '/api/v1/attendance') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{
      studentId?: string;
      date?: string;
      shiftLabel?: string;
      status?: AttendanceRecord['status'];
      note?: string;
    }>();
    const student = db.students.find((s) => s.id === b.studentId);
    if (!student) return json({ error: 'Không tìm thấy học sinh.' }, 400);
    const attDate = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : todayIso();
    const shiftLabel = String(b.shiftLabel || 'Chiều Ca 2 (15:15–16:45)');
    const status = b.status || 'PRESENT';
    const note = b.note ? String(b.note) : undefined;

    if (env.DB) {
      const atomic = await recordAttendanceAtomic(env.DB, {
        date: attDate,
        studentId: student.id,
        studentName: student.fullName,
        centerClass: student.centerClass,
        shiftLabel,
        status,
        note,
        parentNotified: true,
      });
      return json({ attendance: atomic.record, storageBackend: atomic.storageBackend }, 201);
    }

    const rec: AttendanceRecord = {
      id: `att-${Date.now()}`,
      date: attDate,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass,
      shiftLabel,
      status,
      note,
      parentNotified: true,
    };
    db.attendance.unshift(rec);
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Điểm danh tự động · ${student.fullName}`,
      body: `Trạng thái: ${rec.status} (${rec.shiftLabel}). Đã gửi thông báo Zalo tới phụ huynh.`,
      channel: 'ZALO',
      targetRole: 'PARENT',
      read: false,
    });
    await saveState(env, db);
    return json({ attendance: rec, storageBackend: 'STATE_JSON' }, 201);
  }


  if (method === 'POST' && pathname === '/api/v1/students/bulk-import') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[] }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ error: 'Chưa có dòng dữ liệu học sinh nào để nhập.' }, 400);
    const db = await loadState(env);
    const result = bulkUpsertStudents(db, rows);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'STUDENTS_BULK_IMPORT',
      targetLabel: `${result.added} mới · ${result.updated} cập nhật · ${result.familiesLinked} GĐ ghép`,
      detail: `Nhập hàng loạt học sinh kèm mã NT26 + QR động (Bỏ qua: ${result.skipped}).`,
    });
    await saveState(env, db);
    return json(result);
  }

  const readExpectedVersion = (bodyObj?: { expectedVersion?: unknown }): number | undefined => {
    const raw = request.headers.get('x-expected-version') ?? bodyObj?.expectedVersion;
    if (raw === undefined || raw === null || raw === '') return undefined;
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };


  if (method === 'POST' && pathname === '/api/v1/students/bulk-patch') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ ids?: string[]; patch?: BulkStudentPatch; expectedVersion?: number }>();
    const ids = Array.isArray(b.ids) ? b.ids : [];
    if (ids.length === 0) return json({ error: 'Vui lòng chọn ít nhất 1 học sinh để cập nhật hàng loạt.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = applyBulkPatchStudents(db, ids, b.patch || {}, {
      email: user!.email,
      role: user!.role,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    return json({ ...result, students: db.students, stateVersion: nextVersion });
  }


  if (method === 'POST' && pathname === '/api/v1/leads') {
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const result = createTrialLeadInState(db, body || {});
    if (!result.ok) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ lead: result.lead }, 201);
  }

  if (method === 'POST' && pathname === '/api/v1/makeup-requests') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const requestedStudentId = String(body?.studentId || '').trim();
    const targetStudent = db.students.find(
      (s) => s.id === requestedStudentId || s.code === requestedStudentId,
    );
    if (!targetStudent) return json({ error: 'Không tìm thấy hồ sơ học sinh.' }, 404);
    if (!isStaff && !canUserAccessStudent(user!, targetStudent.id)) {
      return json({ error: 'Bạn không có quyền đăng ký học bù cho học sinh này.' }, 403);
    }
    const result = createMakeupRequestInState(
      db,
      { ...(body || {}), studentId: targetStudent.id },
      { id: user!.id, name: user!.name, role: user!.role },
    );
    if (!result.ok) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ request: result.request }, 201);
  }

  const makeupPatchMatch = pathname.match(/^\/api\/v1\/makeup-requests\/([^/]+)$/);
  if (method === 'PATCH' && makeupPatchMatch) {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const result = updateMakeupRequestInState(
      db,
      decodeURIComponent(makeupPatchMatch[1]),
      body || {},
      user!.name,
    );
    if (!result.ok) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ request: result.request });
  }

  if (method === 'POST' && pathname === '/api/v1/study-checklists/toggle') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(user!.role);
    const studentId = String(body?.studentId || '').trim();
    if (!isStaff && studentId) {
      const targetStudent = db.students.find((s) => s.id === studentId);
      if (!targetStudent || !canUserAccessStudent(user!, targetStudent.id)) {
        return json({ error: 'Bạn không có quyền cập nhật mục học tập này.' }, 403);
      }
    }
    const result = toggleStudyChecklistInState(
      db,
      body || {},
      { id: user!.id, name: user!.name, role: user!.role },
    );
    if (!result.ok) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ item: result.item });
  }

  if (method === 'POST' && pathname === '/api/v1/teacher/quick-review-batch') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const result = applyTeacherQuickGroupReviewInState(
      db,
      body || {},
      { id: user!.id, name: user!.name, role: user!.role },
    );
    if (!result.ok) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json(result);
  }


  return null;
}
