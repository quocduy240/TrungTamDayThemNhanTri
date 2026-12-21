import {
  type WorkerRouteContext,
  getAllowedStudentIds,
  formatIcsSafeText,
  parseTimeRangeParts,
  computeCurrentWeekYmdForDay,
  nowFormatted,
} from './routeContext.ts';
import { evaluateMoveOrSwap, evaluateSlotConstraints, getTimeRangeForShift, normalizeGroupLabel, resolveCampusFromRoom, studentBelongsToClass, suggestAvailableSubstitutes } from '../../src/lib/timetableEngine.ts';
import { syncTimetableSlotToReviewGroups } from '../../src/lib/reviewGroupsEngine.ts';
import { formatShiftLabel, recordTimetableChange, slotToSnapshot } from '../../src/lib/teacherSelfService.ts';
import type { DayOfWeek, SessionPeriod, ShiftCode, TimetableSlot } from '../../src/types.ts';
import { SECURITY_HEADERS } from '../lib/security.ts';

export async function handleTimetableAndTeachersRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState, saveState } = c;

  // 6. TIMETABLE ROUTES (STRICTLY MANAGER+ ONLY, 5-LAYER ENGINE)
  if (method === 'POST' && pathname === '/api/v1/timetable/check-conflict') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const matchedRoom = db.rooms.find((r) => (b.roomId && r.id === b.roomId) || r.name === b.room);
    const result = evaluateSlotConstraints(
      {
        id: typeof b.id === 'string' ? b.id : undefined,
        day: b.day as DayOfWeek,
        period: b.period as SessionPeriod,
        shift: b.shift as ShiftCode,
        teacherId: String(b.teacherId || ''),
        room: String(b.room || ''),
        roomId: matchedRoom?.id || (typeof b.roomId === 'string' ? b.roomId : undefined),
        campus: resolveCampusFromRoom(matchedRoom, String(b.room || '')),
        centerClass: String(b.centerClass || ''),
        groupLabel: normalizeGroupLabel(typeof b.groupLabel === 'string' ? b.groupLabel : undefined) || undefined,
        studentIds: Array.isArray(b.studentIds) ? b.studentIds.map(String).filter(Boolean) : undefined,
        subject: String(b.subject || ''),
        slotType: (b.slotType as TimetableSlot['slotType']) || 'MAIN',
      },
      {
        timetable: db.timetable,
        teachers: db.teachers,
        rooms: db.rooms,
        students: db.students,
        leaves: db.teacherLeaves,
        ignoreSlotIds: typeof b.id === 'string' ? [b.id] : [],
      },
    );
    return json({
      hasConflict: !result.valid,
      conflicts: result.hardConflicts,
      warnings: result.warnings,
      suggestedFreeRooms: result.suggestedFreeRooms,
      roomOnlyConflict: result.roomOnlyConflict,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/timetable/batch-groups') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ slots?: Record<string, unknown>[] }>();
    const rawSlots = Array.isArray(b.slots) ? b.slots : [];
    if (rawSlots.length === 0 || rawSlots.length > 10) {
      return json({ error: 'Vui lòng gửi từ 1 đến 10 nhóm nhỏ hợp lệ để xếp song song.' }, 400);
    }
    const staged: TimetableSlot[] = [];
    const allWarnings: string[] = [];
    const workingTimetable = [...db.timetable];
    for (let i = 0; i < rawSlots.length; i++) {
      const item = rawSlots[i] || {};
      const teacher = db.teachers.find((t) => t.id === item.teacherId);
      const matchedRoom = db.rooms.find((r) => (item.roomId && r.id === item.roomId) || r.name === item.room);
      const roomName = matchedRoom?.name || String(item.room || '').trim();
      const cleanedGroup = normalizeGroupLabel(String(item.groupLabel || `Nhóm ${i + 1}`)).slice(0, 60);
      const campus = resolveCampusFromRoom(matchedRoom, roomName);
      const day = item.day as DayOfWeek;
      const period = item.period as SessionPeriod;
      const shift = item.shift as ShiftCode;
      const centerClass = String(item.centerClass || '').trim();
      const subject = String(item.subject || 'Trả bài & Kiểm tra soạn bài').trim();
      const slotType = (item.slotType === 'PHU_DAO' ? 'PHU_DAO' : 'TRA_BAI') as TimetableSlot['slotType'];
      const cleanedStudentIds: string[] | undefined = Array.isArray(item.studentIds)
        ? Array.from(new Set<string>(item.studentIds.map((x: unknown) => String(x)).filter(Boolean))).slice(0, 60)
        : undefined;
      if (!teacher || !day || !period || !shift || !centerClass || !roomName) {
        return json({ error: `Nhóm #${i + 1} thiếu thông tin bắt buộc.` }, 400);
      }
      const check = evaluateSlotConstraints(
        {
          day,
          period,
          shift,
          centerClass,
          groupLabel: cleanedGroup,
          studentIds: cleanedStudentIds,
          subject,
          teacherId: teacher.id,
          room: roomName,
          roomId: matchedRoom?.id,
          campus,
          slotType,
        },
        {
          timetable: workingTimetable,
          teachers: db.teachers,
          rooms: db.rooms,
          students: db.students,
          leaves: db.teacherLeaves,
        },
      );
      if (!check.valid) {
        return json({ error: `[${cleanedGroup}] ${check.hardConflicts[0]}`, conflicts: check.hardConflicts }, 409);
      }
      const newSlot: TimetableSlot = {
        id: `tt-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        weekLabel: 'Tuần 13 (23/11 – 28/11)',
        period,
        shift,
        timeRange: getTimeRangeForShift(period, shift),
        day,
        centerClass,
        groupLabel: cleanedGroup,
        studentIds: cleanedStudentIds && cleanedStudentIds.length > 0 ? cleanedStudentIds : undefined,
        subject,
        teacherId: teacher.id,
        teacherName: teacher.shortName,
        roomId: matchedRoom?.id,
        room: roomName,
        campus,
        slotType,
        status: 'SCHEDULED',
        note: item.note
          ? String(item.note).trim().slice(0, 220)
          : `Chia ${rawSlots.length} nhóm Trả kiểm bài (${cleanedStudentIds?.length ? `${cleanedStudentIds.length} HS` : '6–7 HS/nhóm'})`,
      };
      staged.push(newSlot);
      workingTimetable.push(newSlot);
      allWarnings.push(...check.warnings);
    }
    db.timetable.push(...staged);
    const affectedTeacherIds = Array.from(new Set(staged.map((s) => s.teacherId)));
    const first = staged[0];
    recordTimetableChange(db, {
      action: 'ADDED',
      updatedBy: user!.email,
      slotId: first.id,
      summary: `Chia ${staged.length} nhóm nhỏ song song cho ${first.centerClass} · ${formatShiftLabel(first.day, first.period, first.shift)}`,
      after: slotToSnapshot(first),
      affectedTeacherIds,
    });
    await saveState(env, db);
    return json({ slots: staged, count: staged.length, warnings: allWarnings }, 201);
  }

  if (method === 'POST' && pathname === '/api/v1/timetable/move-or-swap') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();

    const rawMoveVer = request.headers.get('x-expected-version') ?? b.expectedVersion;
    const expectedMoveVersion =
      rawMoveVer !== undefined && rawMoveVer !== null && rawMoveVer !== '' && Number.isInteger(Number(rawMoveVer)) && Number(rawMoveVer) > 0
        ? Number(rawMoveVer)
        : undefined;

    if (Array.isArray(b.restoreSlots) && b.restoreSlots.length > 0) {
      const restored: TimetableSlot[] = [];
      for (const snap of b.restoreSlots as TimetableSlot[]) {
        const idx = db.timetable.findIndex((s) => s.id === snap.id);
        if (idx >= 0) {
          db.timetable[idx] = { ...snap };
          restored.push(db.timetable[idx]);
        }
      }
      const nextVersion = await saveState(env, db, expectedMoveVersion);
      return json({ restored: true, slots: restored, stateVersion: nextVersion });
    }

    const sourceSlot = db.timetable.find((s) => s.id === b.slotId);
    if (!sourceSlot) return json({ error: 'Không tìm thấy block ca học nguồn.' }, 404);
    const targetSlot = b.swapWithSlotId ? db.timetable.find((s) => s.id === b.swapWithSlotId) || null : null;
    const targetDay = (b.targetDay || targetSlot?.day || sourceSlot.day) as DayOfWeek;
    const targetPeriod = (b.targetPeriod || targetSlot?.period || sourceSlot.period) as SessionPeriod;
    const targetShift = (b.targetShift || targetSlot?.shift || sourceSlot.shift) as ShiftCode;

    const evalRes = evaluateMoveOrSwap(
      sourceSlot,
      { day: targetDay, period: targetPeriod, shift: targetShift },
      targetSlot,
      {
        timetable: db.timetable,
        teachers: db.teachers,
        rooms: db.rooms,
        students: db.students,
        leaves: db.teacherLeaves,
      },
    );
    if (!evalRes.valid) {
      return json({ error: evalRes.reasons[0] || 'Xung đột lịch học.', conflicts: evalRes.reasons }, 409);
    }

    const previousSnapshots: TimetableSlot[] = targetSlot
      ? [{ ...sourceSlot }, { ...targetSlot }]
      : [{ ...sourceSlot }];

    if (evalRes.mode === 'SWAP' && targetSlot) {
      const srcCopy = { ...sourceSlot };
      const tgtCopy = { ...targetSlot };
      sourceSlot.day = tgtCopy.day;
      sourceSlot.period = tgtCopy.period;
      sourceSlot.shift = tgtCopy.shift;
      sourceSlot.timeRange = getTimeRangeForShift(tgtCopy.period, tgtCopy.shift);
      sourceSlot.room = tgtCopy.room;
      sourceSlot.roomId = tgtCopy.roomId;
      sourceSlot.campus = tgtCopy.campus || resolveCampusFromRoom(db.rooms.find((r) => r.id === tgtCopy.roomId || r.name === tgtCopy.room), tgtCopy.room);

      targetSlot.day = srcCopy.day;
      targetSlot.period = srcCopy.period;
      targetSlot.shift = srcCopy.shift;
      targetSlot.timeRange = getTimeRangeForShift(srcCopy.period, srcCopy.shift);
      targetSlot.room = srcCopy.room;
      targetSlot.roomId = srcCopy.roomId;
      targetSlot.campus = srcCopy.campus || resolveCampusFromRoom(db.rooms.find((r) => r.id === srcCopy.roomId || r.name === srcCopy.room), srcCopy.room);

      recordTimetableChange(db, {
        action: 'UPDATED',
        updatedBy: user!.email,
        slotId: sourceSlot.id,
        summary: `Hoán đổi 2 chiều: ${sourceSlot.centerClass} (${sourceSlot.subject}) ↔ ${targetSlot.centerClass} (${targetSlot.subject})`,
        before: slotToSnapshot(srcCopy),
        after: slotToSnapshot(sourceSlot),
        affectedTeacherIds: [sourceSlot.teacherId, targetSlot.teacherId],
      });

      const nextVersion = await saveState(env, db, expectedMoveVersion);
      return json({ mode: 'SWAP', updatedSlots: [sourceSlot, targetSlot], previousSnapshots, warnings: evalRes.warnings, stateVersion: nextVersion });
    }

    const beforeMove = slotToSnapshot(sourceSlot);
    sourceSlot.day = targetDay;
    sourceSlot.period = targetPeriod;
    sourceSlot.shift = targetShift;
    sourceSlot.timeRange = getTimeRangeForShift(targetPeriod, targetShift);
    if (b.overrideRoomId || b.overrideRoom) {
      const matched = db.rooms.find((r) => (b.overrideRoomId && r.id === b.overrideRoomId) || r.name === b.overrideRoom);
      if (matched) {
        sourceSlot.room = matched.name;
        sourceSlot.roomId = matched.id;
        sourceSlot.campus = resolveCampusFromRoom(matched);
      }
    } else if (evalRes.mode === 'MOVE_AUTO_ROOM' && evalRes.autoRoom) {
      sourceSlot.room = evalRes.autoRoom.name;
      sourceSlot.roomId = evalRes.autoRoom.id;
      sourceSlot.campus = resolveCampusFromRoom(evalRes.autoRoom);
    }
    recordTimetableChange(db, {
      action: 'UPDATED',
      updatedBy: user!.email,
      slotId: sourceSlot.id,
      summary: `Chuyển ca ${sourceSlot.centerClass}${sourceSlot.groupLabel ? ` · ${sourceSlot.groupLabel}` : ''} (${sourceSlot.subject}) từ ${formatShiftLabel(beforeMove.day, beforeMove.period, beforeMove.shift)} sang ${formatShiftLabel(sourceSlot.day, sourceSlot.period, sourceSlot.shift)} (${sourceSlot.room})`,
      before: beforeMove,
      after: slotToSnapshot(sourceSlot),
      affectedTeacherIds: [sourceSlot.teacherId],
    });
    const nextVersion = await saveState(env, db, expectedMoveVersion);
    return json({ mode: evalRes.mode, updatedSlots: [sourceSlot], previousSnapshots, autoRoom: evalRes.autoRoom, warnings: evalRes.warnings, stateVersion: nextVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/timetable') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const teacher = db.teachers.find((t) => t.id === b.teacherId);
    const matchedRoom = db.rooms.find((r) => (b.roomId && r.id === b.roomId) || r.name === b.room);
    const roomName = matchedRoom?.name || String(b.room || '').trim();
    const cleanedGroup = normalizeGroupLabel(typeof b.groupLabel === 'string' ? b.groupLabel : undefined).slice(0, 60) || undefined;
    const cleanedStudentIds = Array.isArray(b.studentIds)
      ? Array.from(new Set(b.studentIds.map(String).filter(Boolean))).slice(0, 60)
      : undefined;
    const campus = resolveCampusFromRoom(matchedRoom, roomName);
    if (!teacher || !b.day || !b.period || !b.shift || !b.centerClass || !b.subject || !roomName) {
      return json({ error: 'Vui lòng điền đầy đủ thông tin ca học.' }, 400);
    }
    const check = evaluateSlotConstraints(
      {
        day: b.day as DayOfWeek,
        period: b.period as SessionPeriod,
        shift: b.shift as ShiftCode,
        centerClass: String(b.centerClass),
        groupLabel: cleanedGroup,
        studentIds: cleanedStudentIds,
        subject: String(b.subject),
        teacherId: teacher.id,
        room: roomName,
        roomId: matchedRoom?.id,
        campus,
        slotType: (b.slotType as TimetableSlot['slotType']) || 'MAIN',
      },
      {
        timetable: db.timetable,
        teachers: db.teachers,
        rooms: db.rooms,
        students: db.students,
        leaves: db.teacherLeaves,
      },
    );
    if (!check.valid) {
      return json({ error: check.hardConflicts[0], conflicts: check.hardConflicts, warnings: check.warnings, suggestedFreeRooms: check.suggestedFreeRooms }, 409);
    }
    const newSlot: TimetableSlot = {
      id: `tt-${Date.now()}`,
      weekLabel: 'Tuần 13 (23/11 – 28/11)',
      period: b.period as SessionPeriod,
      shift: b.shift as ShiftCode,
      timeRange:
        typeof b.timeRange === 'string' && b.timeRange.trim()
          ? b.timeRange.trim()
          : getTimeRangeForShift(b.period as SessionPeriod, b.shift as ShiftCode),
      day: b.day as DayOfWeek,
      centerClass: String(b.centerClass).trim(),
      groupLabel: cleanedGroup,
      studentIds: cleanedStudentIds && cleanedStudentIds.length > 0 ? cleanedStudentIds : undefined,
      subject: String(b.subject).trim(),
      teacherId: teacher.id,
      teacherName: teacher.shortName,
      roomId: matchedRoom?.id,
      room: roomName,
      campus,
      slotType: (b.slotType as TimetableSlot['slotType']) || 'MAIN',
      status: 'SCHEDULED',
      note: b.note ? String(b.note).trim() : undefined,
    };
    db.timetable.push(newSlot);
    if (newSlot.slotType === 'TRA_BAI') {
      db.reviewGroups = syncTimetableSlotToReviewGroups({
        slot: newSlot,
        existingGroups: db.reviewGroups,
        students: db.students,
        centerClasses: db.centerClasses,
      });
    }
    const groupSuffix = newSlot.groupLabel ? ` · ${newSlot.groupLabel}` : '';
    recordTimetableChange(db, {
      action: 'ADDED',
      updatedBy: user!.email,
      slotId: newSlot.id,
      summary: `Thêm ca mới ${newSlot.centerClass}${groupSuffix} (${newSlot.subject}) · ${formatShiftLabel(newSlot.day, newSlot.period, newSlot.shift)} tại ${newSlot.room} (${campus})`,
      after: slotToSnapshot(newSlot),
      affectedTeacherIds: [newSlot.teacherId],
    });
    await saveState(env, db);
    return json({ slot: newSlot, warnings: check.warnings }, 201);
  }

  const subSuggestMatch = pathname.match(/^\/api\/v1\/timetable\/([^/]+)\/suggest-substitute$/);
  if (method === 'POST' && subSuggestMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const slot = db.timetable.find((s) => s.id === subSuggestMatch[1]);
    if (!slot) return json({ error: 'Không tìm thấy tiết học.' }, 404);
    const candidates = suggestAvailableSubstitutes(slot, {
      timetable: db.timetable,
      teachers: db.teachers,
      rooms: db.rooms,
      students: db.students,
      leaves: db.teacherLeaves,
    });
    const substituteTeachers = candidates.slice(0, 8).map((c) => ({
      teacherId: c.teacher.id,
      teacherName: c.teacher.shortName,
      fullName: c.teacher.name,
      teacherGroup: c.teacher.teacherGroup,
      subjects: c.teacher.subjects,
      matchScore: c.reason,
      isExactSubject: c.matchScore >= 80,
    }));
    return json({
      slot,
      substituteTeachers,
      eveningMakeupSuggestion: {
        day: slot.day,
        period: 'TOI',
        shift: 'CA_1',
        timeRange: '17:30–19:00',
        room: 'Phòng 2',
        reason: 'Chuyển sang ca Tối 17h30–19h00 ghép Trả bài / Học bù không xung đột lịch chính khóa.',
      },
    });
  }

  const subApplyMatch = pathname.match(/^\/api\/v1\/timetable\/([^/]+)\/substitute$/);
  if (method === 'PATCH' && subApplyMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const slot = db.timetable.find((s) => s.id === subApplyMatch[1]);
    if (!slot) return json({ error: 'Không tìm thấy tiết học.' }, 404);
    const b = await readJson<{ newTeacherId?: string; action?: string }>();
    const beforeSub = slotToSnapshot(slot);
    const affectedTeacherIds = [slot.teacherId];
    if (b.action === 'MOVE_TO_EVENING_MAKEUP') {
      slot.period = 'TOI';
      slot.shift = 'CA_1';
      slot.timeRange = '17:30–19:00';
      slot.slotType = 'BU_THE_DUC';
      slot.status = 'SUBSTITUTED';
      slot.note = 'Đã chuyển lịch học bù ca Tối (17h30–19h00) và thông báo phụ huynh.';
    } else {
      const subTeacher = db.teachers.find((t) => t.id === b.newTeacherId);
      if (!subTeacher) return json({ error: 'Giáo viên dạy thay không hợp lệ.' }, 400);
      const check = evaluateSlotConstraints(
        { ...slot, teacherId: subTeacher.id },
        {
          timetable: db.timetable,
          teachers: db.teachers,
          rooms: db.rooms,
          students: db.students,
          leaves: db.teacherLeaves,
          ignoreSlotIds: [slot.id],
        },
      );
      if (!check.valid) return json({ error: check.hardConflicts[0], conflicts: check.hardConflicts }, 409);
      const oldName = slot.teacherName;
      slot.teacherId = subTeacher.id;
      slot.teacherName = subTeacher.shortName;
      slot.status = 'SUBSTITUTED';
      slot.note = `Dạy thay ${oldName} nghỉ đột xuất`;
      affectedTeacherIds.push(subTeacher.id);
    }
    recordTimetableChange(db, {
      action: 'SUBSTITUTED',
      updatedBy: user!.email,
      slotId: slot.id,
      summary: `Điều phối thay thế ${slot.centerClass} (${slot.subject}) · ${formatShiftLabel(slot.day, slot.period, slot.shift)}: ${slot.teacherName}`,
      before: beforeSub,
      after: slotToSnapshot(slot),
      affectedTeacherIds,
    });
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Thay đổi lịch học ${slot.centerClass} (${slot.day})`,
      body: `Tiết ${slot.subject} (${slot.timeRange}) đã cập nhật: ${slot.teacherName} — ${slot.note}.`,
      channel: 'ZALO',
      targetRole: 'ALL',
      read: false,
    });
    await saveState(env, db);
    return json({ slot });
  }

  const slotIdMatch = pathname.match(/^\/api\/v1\/timetable\/([^/]+)$/);
  if (method === 'PATCH' && slotIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const slot = db.timetable.find((s) => s.id === slotIdMatch[1]);
    if (!slot) return json({ error: 'Không tìm thấy block ca học.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const nextDay = (b.day || slot.day) as DayOfWeek;
    const nextPeriod = (b.period || slot.period) as SessionPeriod;
    const nextShift = (b.shift || slot.shift) as ShiftCode;
    const nextTeacherId = String(b.teacherId || slot.teacherId);
    const teacher = db.teachers.find((t) => t.id === nextTeacherId);
    if (!teacher) return json({ error: 'Giáo viên không hợp lệ.' }, 400);
    const matchedRoom = db.rooms.find(
      (r) => (b.roomId && r.id === b.roomId) || (b.room && r.name === b.room) || (!b.room && slot.roomId && r.id === slot.roomId) || (!b.room && r.name === slot.room),
    );
    const nextRoomName = matchedRoom?.name || String(b.room || slot.room);
    const nextRoomId = matchedRoom?.id || (b.room ? undefined : slot.roomId);
    const nextCampus = resolveCampusFromRoom(matchedRoom, nextRoomName);
    const nextClass = String(b.centerClass || slot.centerClass).trim();
    const nextGroupLabel =
      b.groupLabel !== undefined
        ? normalizeGroupLabel(typeof b.groupLabel === 'string' ? b.groupLabel : '').slice(0, 60) || undefined
        : slot.groupLabel;
    const nextStudentIds =
      b.studentIds !== undefined
        ? Array.isArray(b.studentIds)
          ? Array.from(new Set(b.studentIds.map(String).filter(Boolean))).slice(0, 60)
          : undefined
        : slot.studentIds;
    const nextSubject = String(b.subject || slot.subject).trim();
    const nextSlotType = (b.slotType || slot.slotType) as TimetableSlot['slotType'];
    const nextStatus = (b.status || slot.status) as TimetableSlot['status'];
    let softWarnings: string[] = [];
    if (nextStatus !== 'OFF') {
      const check = evaluateSlotConstraints(
        {
          id: slot.id,
          day: nextDay,
          period: nextPeriod,
          shift: nextShift,
          centerClass: nextClass,
          groupLabel: nextGroupLabel,
          studentIds: nextStudentIds,
          subject: nextSubject,
          teacherId: teacher.id,
          room: nextRoomName,
          roomId: nextRoomId,
          campus: nextCampus,
          slotType: nextSlotType,
          status: nextStatus,
        },
        {
          timetable: db.timetable,
          teachers: db.teachers,
          rooms: db.rooms,
          students: db.students,
          leaves: db.teacherLeaves,
          ignoreSlotIds: [slot.id],
        },
      );
      if (!check.valid) {
        return json({ error: check.hardConflicts[0], conflicts: check.hardConflicts, warnings: check.warnings, suggestedFreeRooms: check.suggestedFreeRooms }, 409);
      }
      softWarnings = check.warnings;
    }
    const beforeSlot = slotToSnapshot(slot);
    slot.day = nextDay;
    slot.period = nextPeriod;
    slot.shift = nextShift;
    slot.timeRange =
      typeof b.timeRange === 'string' && b.timeRange.trim()
        ? b.timeRange.trim()
        : getTimeRangeForShift(nextPeriod, nextShift);
    slot.centerClass = nextClass;
    slot.groupLabel = nextGroupLabel;
    slot.studentIds = nextStudentIds && nextStudentIds.length > 0 ? nextStudentIds : undefined;
    slot.subject = nextSubject;
    slot.teacherId = teacher.id;
    slot.teacherName = teacher.shortName;
    slot.room = nextRoomName;
    slot.roomId = nextRoomId;
    slot.campus = nextCampus;
    slot.slotType = nextSlotType;
    slot.status = nextStatus;
    if (b.note !== undefined) slot.note = String(b.note || '').trim() || undefined;
    if (typeof b.weekLabel === 'string' && b.weekLabel.trim()) slot.weekLabel = b.weekLabel.trim();
    const groupSuffix = slot.groupLabel ? ` · ${slot.groupLabel}` : '';
    recordTimetableChange(db, {
      action: nextStatus === 'OFF' ? 'CANCELLED' : 'UPDATED',
      updatedBy: user!.email,
      slotId: slot.id,
      summary: `Cập nhật ca ${slot.centerClass}${groupSuffix} (${slot.subject}) · ${formatShiftLabel(slot.day, slot.period, slot.shift)} tại ${slot.room} (${nextCampus})`,
      before: beforeSlot,
      after: slotToSnapshot(slot),
      affectedTeacherIds: [beforeSlot.teacherId, slot.teacherId],
    });
    if (slot.slotType === 'TRA_BAI') {
      db.reviewGroups = syncTimetableSlotToReviewGroups({
        slot,
        existingGroups: db.reviewGroups,
        students: db.students,
        centerClasses: db.centerClasses,
      });
    }
    await saveState(env, db);
    return json({ slot, warnings: softWarnings });
  }

  if (method === 'DELETE' && slotIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const target = db.timetable.find((s) => s.id === slotIdMatch[1]);
    db.timetable = db.timetable.filter((s) => s.id !== slotIdMatch[1]);
    if (target) {
      recordTimetableChange(db, {
        action: 'REMOVED',
        updatedBy: user!.email,
        slotId: target.id,
        summary: `Xóa ca ${target.centerClass} (${target.subject}) · ${formatShiftLabel(target.day, target.period, target.shift)}`,
        before: slotToSnapshot(target),
        affectedTeacherIds: [target.teacherId],
      });
    }
    const rawDelVer = request.headers.get('x-expected-version');
    const expectedDelVersion =
      rawDelVer && Number.isInteger(Number(rawDelVer)) && Number(rawDelVer) > 0
        ? Number(rawDelVer)
        : undefined;
    const nextVersion = await saveState(env, db, expectedDelVersion);
    return json({ deleted: true, stateVersion: nextVersion });
  }

  const icsMatch = pathname.match(/^\/api\/v1\/timetable\/student\/([^/]+)\/ics$/);
  if (method === 'GET' && icsMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const isStaff =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    if (!isStaff && !getAllowedStudentIds(user).includes(icsMatch[1])) {
      return json({ error: 'Bạn chỉ có thể tải lịch học của học sinh đã liên kết với tài khoản.' }, 403);
    }
    const db = await loadState(env);
    const student = db.students.find((s) => s.id === icsMatch[1]);
    if (!student) return json({ error: 'Không tìm thấy học sinh.' }, 404);
    const slots = db.timetable.filter(
      (s) => s.status !== 'OFF' && studentBelongsToClass(student, s.centerClass),
    );
    const events = slots.map((slot) => {
      const [startHm, endHm] = parseTimeRangeParts(slot.timeRange);
      const ymd = computeCurrentWeekYmdForDay(slot.day);
      return [
        'BEGIN:VEVENT',
        `UID:${formatIcsSafeText(`${slot.id}-${student.id}@nhantri.edu.vn`)}`,
        `DTSTART;TZID=Asia/Ho_Chi_Minh:${ymd}T${startHm}`,
        `DTEND;TZID=Asia/Ho_Chi_Minh:${ymd}T${endHm}`,
        `SUMMARY:${formatIcsSafeText(`[Nhân Trí] ${slot.subject} (${slot.teacherName})`)}`,
        `LOCATION:${formatIcsSafeText(`Trung Tâm Nhân Trí - ${slot.room}`)}`,
        `DESCRIPTION:${formatIcsSafeText(`Lớp ${slot.centerClass} · Học sinh ${student.fullName}`)}`,
        'RRULE:FREQ=WEEKLY;COUNT=12',
        'END:VEVENT',
      ].join('\r\n');
    });
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Trung Tam Nhan Tri//TKB Ca Nhan Hoa//VI',
      'CALSCALE:GREGORIAN',
      ...events,
      'END:VCALENDAR',
    ].join('\r\n');
    const safeFileCode = student.code.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'HocSinh';
    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="TKB-NhanTri-${safeFileCode}.ics"`,
        ...SECURITY_HEADERS,
      },
    });
  }


  return null;
}
