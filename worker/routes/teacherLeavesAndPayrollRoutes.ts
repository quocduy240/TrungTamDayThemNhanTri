import {
  type WorkerRouteContext,
  nowFormatted,
  todayIso,
} from './routeContext.ts';
import { buildParentClassCancelNotice, computeSubstituteSuggestions, findAffectedSlotsForLeave, formatShiftLabel, recordTimetableChange, slotToSnapshot } from '../../src/lib/teacherSelfService.ts';
import { createPedagogicalNote, deletePedagogicalNote, resolvePedagogicalNote } from '../../src/lib/domainMutations.ts';
import type { DayOfWeek, ShiftCode, TeacherLeave, TimetableSlot } from '../../src/types.ts';
import { calculateTeacherPayrollSummary, postPayrollToExpenses } from '../../src/lib/operationsEngine.ts';

export async function handleTeacherLeavesAndPayrollRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState, saveState } = c;

  if (method === 'POST' && pathname === '/api/v1/teacher-leaves') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const isManager = user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER';
    const teacherId = isManager ? String(b.teacherId || user!.linkedTeacherId || '') : String(user!.linkedTeacherId || '');
    const teacher = db.teachers.find((t) => t.id === teacherId);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên tương ứng.' }, 400);
    const validDays: DayOfWeek[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const day = validDays.includes(b.day as DayOfWeek) ? (b.day as DayOfWeek) : null;
    const period =
      b.period === 'ALL' || b.period === 'SANG' || b.period === 'CHIEU' || b.period === 'TOI'
        ? (b.period as TeacherLeave['period'])
        : 'ALL';
    const shift = b.shift === 'CA_1' || b.shift === 'CA_2' ? (b.shift as ShiftCode) : undefined;
    const reason = String(b.reason || '').trim();
    if (!day || reason.length < 3) {
      return json({ error: 'Vui lòng chọn thứ/ca nghỉ và nhập lý do nghỉ (tối thiểu 3 ký tự).' }, 400);
    }
    const affectedSlots = findAffectedSlotsForLeave(db.timetable, {
      teacherId: teacher.id,
      day,
      period,
      shift: period === 'ALL' ? undefined : shift,
    });
    const leave: TeacherLeave = {
      id: `lv-${Date.now()}`,
      teacherId: teacher.id,
      teacherName: teacher.shortName,
      day,
      dateLabel: String(b.dateLabel || todayIso()).trim().slice(0, 40),
      period,
      shift: period === 'ALL' ? undefined : shift,
      reason: reason.slice(0, 300),
      status: isManager && b.autoApprove ? 'APPROVED' : 'PENDING',
      createdBy: user!.email,
      reviewedBy: isManager && b.autoApprove ? user!.email : undefined,
      createdAt: nowFormatted(),
      affectedSlotIds: affectedSlots.map((sl) => sl.id),
    };
    db.teacherLeaves.unshift(leave);
    if (leave.status === 'APPROVED') {
      affectedSlots.forEach((sl) => {
        const before = slotToSnapshot(sl);
        sl.status = 'TEACHER_ABSENT';
        sl.note = `GV nghỉ phép (${leave.reason}) · Cần xếp GV dạy thay`;
        recordTimetableChange(db, {
          action: 'UPDATED',
          updatedBy: user!.email,
          slotId: sl.id,
          summary: `${teacher.shortName} nghỉ phép ca ${formatShiftLabel(sl.day, sl.period, sl.shift)} (${sl.centerClass})`,
          before,
          after: slotToSnapshot(sl),
          affectedTeacherIds: [teacher.id],
        });
      });
    }
    const { suggestions } = computeSubstituteSuggestions(db, leave);
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Đơn xin nghỉ · ${teacher.shortName} (${leave.day})`,
      body: `${teacher.shortName} xin nghỉ ${leave.dateLabel} — Lý do: ${leave.reason}. Ảnh hưởng ${affectedSlots.length} ca trên TKB.`,
      channel: 'APP',
      targetRole: 'MANAGER',
      read: false,
    });
    await saveState(env, db);
    return json({ leave, affectedCount: affectedSlots.length, affectedSlots, topSuggestions: suggestions.slice(0, 5) }, 201);
  }

  const leaveSubMatch = pathname.match(/^\/api\/v1\/teacher-leaves\/([^/]+)\/substitutes$/);
  if (method === 'GET' && leaveSubMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const leave = db.teacherLeaves.find((l) => l.id === leaveSubMatch[1]);
    if (!leave) return json({ error: 'Không tìm thấy đơn xin nghỉ.' }, 404);
    const { affectedSlots, suggestions } = computeSubstituteSuggestions(db, leave);
    const cancelNotice = buildParentClassCancelNotice({ leave, affectedSlots, students: db.students });
    return json({ leave, affectedSlots, suggestions: suggestions.slice(0, 10), cancelNotice });
  }

  const leaveResolveMatch = pathname.match(/^\/api\/v1\/teacher-leaves\/([^/]+)\/resolve$/);
  if (method === 'POST' && leaveResolveMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const leave = db.teacherLeaves.find((l) => l.id === leaveResolveMatch[1]);
    if (!leave) return json({ error: 'Không tìm thấy đơn xin nghỉ.' }, 404);
    const b = await readJson<{ action?: string; substituteTeacherId?: string }>();
    const action = String(b.action || '').toUpperCase();
    const affectedSlots = findAffectedSlotsForLeave(db.timetable, leave);

    if (action === 'ASSIGN_SUBSTITUTE') {
      const subTeacher = db.teachers.find((t) => t.id === String(b.substituteTeacherId || '').trim());
      if (!subTeacher) return json({ error: 'Vui lòng chọn giáo viên dạy thay hợp lệ.' }, 400);
      if (subTeacher.id === leave.teacherId) {
        return json({ error: 'Không thể chọn chính giáo viên đang xin nghỉ làm người dạy thay.' }, 400);
      }
      const updatedSlots: TimetableSlot[] = [];
      for (const sl of affectedSlots) {
        const before = slotToSnapshot(sl);
        sl.teacherId = subTeacher.id;
        sl.teacherName = subTeacher.shortName;
        sl.status = 'SUBSTITUTED';
        sl.note = `Dạy thay ${leave.teacherName} (${leave.reason})`;
        updatedSlots.push(sl);
        recordTimetableChange(db, {
          action: 'SUBSTITUTED',
          updatedBy: user!.email,
          slotId: sl.id,
          summary: `Phân công ${subTeacher.shortName} dạy thay ${leave.teacherName} · ${sl.centerClass} (${sl.subject}) vào ${formatShiftLabel(sl.day, sl.period, sl.shift)}`,
          before,
          after: slotToSnapshot(sl),
          affectedTeacherIds: [leave.teacherId, subTeacher.id],
        });
      }
      leave.status = 'APPROVED';
      leave.reviewedBy = user!.email;
      leave.resolutionType = 'SUBSTITUTE_ASSIGNED';
      leave.substituteTeacherId = subTeacher.id;
      leave.substituteTeacherName = subTeacher.shortName;
      leave.affectedSlotIds = updatedSlots.map((s) => s.id);
      await saveState(env, db);
      return json({ leave, updatedSlots });
    }

    if (action === 'CANCEL_AND_NOTIFY_PARENTS') {
      const cancelNotice = buildParentClassCancelNotice({ leave, affectedSlots, students: db.students });
      const updatedSlots: TimetableSlot[] = [];
      for (const sl of affectedSlots) {
        const before = slotToSnapshot(sl);
        sl.status = 'OFF';
        sl.note = `Tạm nghỉ buổi (${leave.teacherName}: ${leave.reason}) · Đã báo sớm PH/HS`;
        updatedSlots.push(sl);
        recordTimetableChange(db, {
          action: 'CANCELLED',
          updatedBy: user!.email,
          slotId: sl.id,
          summary: `Tạm nghỉ buổi ${sl.centerClass} (${sl.subject}) vào ${formatShiftLabel(sl.day, sl.period, sl.shift)} — Đã gửi thông báo sớm tới Phụ huynh & Học sinh`,
          before,
          after: slotToSnapshot(sl),
          affectedTeacherIds: [leave.teacherId],
        });
      }
      leave.status = 'APPROVED';
      leave.reviewedBy = user!.email;
      leave.resolutionType = 'CLASS_CANCELLED_NOTIFIED';
      leave.parentNoticeSentAt = new Date().toISOString();
      leave.affectedSlotIds = updatedSlots.map((s) => s.id);
      const classLabel = cancelNotice.affectedClasses.join(', ') || leave.day;
      db.notifications.unshift({
        id: `ntf-cancel-p-${Date.now().toString(36)}`,
        createdAt: nowFormatted(),
        title: `Thông báo tạm nghỉ buổi học · ${classLabel} (${leave.dateLabel})`,
        body: cancelNotice.zaloMessage.slice(0, 560),
        channel: 'ZALO',
        targetRole: 'PARENT',
        read: false,
      });
      await saveState(env, db);
      return json({ leave, updatedSlots, cancelNotice });
    }

    return json({ error: 'Hành động xử lý đơn nghỉ không hợp lệ.' }, 400);
  }

  const leaveIdMatch = pathname.match(/^\/api\/v1\/teacher-leaves\/([^/]+)$/);
  if (method === 'PATCH' && leaveIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const leave = db.teacherLeaves.find((l) => l.id === leaveIdMatch[1]);
    if (!leave) return json({ error: 'Không tìm thấy đơn xin nghỉ.' }, 404);
    const b = await readJson<{ status?: string }>();
    if (b.status !== 'APPROVED' && b.status !== 'REJECTED' && b.status !== 'PENDING') {
      return json({ error: 'Trạng thái duyệt không hợp lệ.' }, 400);
    }
    leave.status = b.status;
    leave.reviewedBy = user!.email;
    if (b.status === 'APPROVED') {
      db.timetable.forEach((sl) => {
        if (
          sl.status !== 'OFF' &&
          sl.teacherId === leave.teacherId &&
          sl.day === leave.day &&
          (leave.period === 'ALL' || (sl.period === leave.period && (!leave.shift || sl.shift === leave.shift)))
        ) {
          sl.status = 'TEACHER_ABSENT';
          sl.note = `GV nghỉ đã duyệt (${leave.reason}) · Cần bố trí dạy thay`;
        }
      });
    }
    await saveState(env, db);
    return json({ leave });
  }

  if (method === 'DELETE' && leaveIdMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const leave = db.teacherLeaves.find((l) => l.id === leaveIdMatch[1]);
    if (!leave) return json({ error: 'Không tìm thấy đơn xin nghỉ.' }, 404);
    if (user!.role === 'TEACHER' && (leave.teacherId !== user!.linkedTeacherId || leave.status !== 'PENDING')) {
      return json({ error: 'Giáo viên chỉ có thể hủy đơn xin nghỉ đang chờ duyệt của chính mình.' }, 403);
    }
    db.teacherLeaves = db.teacherLeaves.filter((l) => l.id !== leave.id);
    await saveState(env, db);
    return json({ deleted: true });
  }


  if (method === 'POST' && pathname === '/api/v1/payroll/calculate') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const summary = calculateTeacherPayrollSummary(db, {
      monthLabel: typeof b.monthLabel === 'string' ? b.monthLabel : undefined,
      weeksInMonth: b.weeksInMonth !== undefined ? Number(b.weeksInMonth) : undefined,
      defaultSubjectRate:
        b.defaultSubjectRate !== undefined ? Number(b.defaultSubjectRate) : undefined,
      defaultTutorRate: b.defaultTutorRate !== undefined ? Number(b.defaultTutorRate) : undefined,
      customRates:
        b.customRates && typeof b.customRates === 'object'
          ? (b.customRates as Record<string, number>)
          : undefined,
    });
    return json({ summary });
  }

  if (method === 'POST' && pathname === '/api/v1/payroll/post-expense') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const rawVer = request.headers.get('x-expected-version') ?? b.expectedVersion;
    const expectedVer =
      rawVer !== undefined && rawVer !== null && rawVer !== '' && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0
        ? Number(rawVer)
        : undefined;
    const summary = calculateTeacherPayrollSummary(db, {
      monthLabel: typeof b.monthLabel === 'string' ? b.monthLabel : undefined,
      weeksInMonth: b.weeksInMonth !== undefined ? Number(b.weeksInMonth) : undefined,
      defaultSubjectRate:
        b.defaultSubjectRate !== undefined ? Number(b.defaultSubjectRate) : undefined,
      defaultTutorRate: b.defaultTutorRate !== undefined ? Number(b.defaultTutorRate) : undefined,
      customRates:
        b.customRates && typeof b.customRates === 'object'
          ? (b.customRates as Record<string, number>)
          : undefined,
    });
    const posted = postPayrollToExpenses(db, summary, { email: user!.email, role: user!.role });
    const nextVersion = await saveState(env, db, expectedVer);
    return json({ ...posted, summary, stateVersion: nextVersion }, 201);
  }


  // PEDAGOGICAL FEEDBACK & REMEDIAL HAND-OFF
  if (method === 'POST' && pathname === '/api/v1/pedagogical-notes') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = createPedagogicalNote(db, b, user!);
    if (result.error) return json({ error: result.error }, 400);
    await saveState(env, db);
    return json({ note: result.note, pedagogicalNotes: db.pedagogicalNotes }, 201);
  }

  const pedResolveMatch = pathname.match(/^\/api\/v1\/pedagogical-notes\/([^/]+)\/resolve$/);
  if (method === 'PATCH' && pedResolveMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = resolvePedagogicalNote(db, pedResolveMatch[1], String(b.tutorFollowupNote || ''), user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ note: result.note, pedagogicalNotes: db.pedagogicalNotes });
  }

  const pedDeleteMatch = pathname.match(/^\/api\/v1\/pedagogical-notes\/([^/]+)$/);
  if (method === 'DELETE' && pedDeleteMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = deletePedagogicalNote(db, pedDeleteMatch[1], user!);
    if (result.error) return json({ error: result.error }, result.status || 400);
    await saveState(env, db);
    return json({ deleted: true, pedagogicalNotes: db.pedagogicalNotes });
  }


  return null;
}
