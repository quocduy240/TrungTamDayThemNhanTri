import {
  type WorkerRouteContext,
  nowFormatted,
  appendAuditLog,
  readExpectedVersion,
} from './routeContext.ts';
import { inferGradeFromClassName } from '../../src/lib/schoolTimetableUtils.ts';
import { applyStudentGroupAssignment, computeAutoSplitGroups, getReviewGroupLinkedSlots, makeReviewGroupCompositeKey, normalizeClassKey, normalizeReviewGroupName, reconcileReviewGroupsFromState, studentBelongsToCenterClass, syncReviewGroupToTimetable } from '../../src/lib/reviewGroupsEngine.ts';
import type { ReviewGroup } from '../../src/types.ts';
import { validateWebhookUrl } from '../../src/lib/reminderDispatcher.ts';
import { smartSyncTimetable } from '../../src/lib/smartBulkOperations.ts';
import { autoGenerateTimetableDraft, cloneTimetableSlotToTargets, type AutoScheduleRequest } from '../../src/lib/smartBatchEngine.ts';
import { recordTimetableChange } from '../../src/lib/teacherSelfService.ts';
import { sanitizeHexColor as sanitizeSpecialHex, sanitizeShiftKeys as sanitizeSpecialShiftKeys } from '../../src/lib/timetableSpecialBlocks.ts';
import type { DayOfWeek, SessionPeriod, ShiftCode, UserRole } from '../../src/types.ts';
import { WorkerStateConflictError } from '../lib/types.ts';

export async function handleTimetableExtrasAndGroupsRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, user, requireRole, readJson, json, loadState, saveState } = c;

  if (method === 'POST' && pathname === '/api/v1/timetable/smart-sync') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[]; mode?: string; expectedVersion?: number }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    const rawMode = String(b.mode || 'UPSERT').toUpperCase();
    const mode = (['UPSERT', 'APPEND', 'REPLACE_ALL'].includes(rawMode) ? rawMode : 'UPSERT') as
      | 'UPSERT'
      | 'APPEND'
      | 'REPLACE_ALL';
    if (rows.length === 0) return json({ error: 'Chưa có ca học nào để đồng bộ Thời khóa biểu.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(request, b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = smartSyncTimetable(db, rows, mode);
    if (result.added > 0 || result.updated > 0) {
      const allTeacherIds = Array.from(new Set(db.timetable.map((sl) => sl.teacherId).filter(Boolean)));
      recordTimetableChange(db, {
        action: 'BULK_IMPORT',
        updatedBy: user!.email,
        summary: `Đồng bộ TKB đa chiều (${mode}): +${result.added} ca mới, cập nhật ${result.updated} ca`,
        affectedTeacherIds: allTeacherIds,
      });
    }
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'TIMETABLE_SMART_SYNC',
      targetLabel: `Chế độ ${mode}: +${result.added} / cập nhật ${result.updated}`,
      detail: `Đồng bộ TKB đa chiều (Bỏ qua: ${result.skipped}, Cảnh báo: ${result.warnings.length}).`,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    return json({ ...result, stateVersion: nextVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/timetable/auto-schedule') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<AutoScheduleRequest & { dryRun?: boolean; expectedVersion?: number }>();
    if (!b.centerClass || !Array.isArray(b.subjects) || b.subjects.length === 0) {
      return json({ error: 'Vui lòng chọn lớp học và ít nhất 1 môn học để xếp TKB tự động.' }, 400);
    }
    const db = await loadState(env);
    const draft = autoGenerateTimetableDraft(db, b);
    if (b.dryRun !== false) {
      return json({ ...draft, committed: false, stateVersion: db.stateVersion || 1 });
    }
    const expectedVersion = readExpectedVersion(request, b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    if (draft.proposedSlots.length > 0) {
      db.timetable.push(...draft.proposedSlots);
      const affectedTeacherIds = Array.from(new Set(draft.proposedSlots.map((s) => s.teacherId)));
      recordTimetableChange(db, {
        action: 'BULK_IMPORT',
        updatedBy: user!.email,
        summary: `Xếp TKB tự động cho ${b.centerClass}: +${draft.proposedSlots.length} ca học không xung đột`,
        affectedTeacherIds,
      });
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'TIMETABLE_AUTO_SCHEDULE',
        targetLabel: `${b.centerClass} (+${draft.proposedSlots.length} ca)`,
        detail: `Xếp TKB tự động cho ${b.centerClass}: đã xếp ${draft.summary.placedCount}/${draft.summary.requestedCount} ca.`,
      });
    }
    const nextVersion = await saveState(env, db, expectedVersion);
    return json({ ...draft, committed: true, timetable: db.timetable, stateVersion: nextVersion });
  }

  const cloneSlotMatch = pathname.match(/^\/api\/v1\/timetable\/([^/]+)\/clone$/);
  if (method === 'POST' && cloneSlotMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{
      targetDays?: DayOfWeek[];
      targetPeriod?: SessionPeriod;
      targetShift?: ShiftCode;
      autoPickFreeRoom?: boolean;
      expectedVersion?: number;
    }>();
    const targetDays = Array.isArray(b.targetDays) ? b.targetDays : [];
    if (targetDays.length === 0) {
      return json({ error: 'Vui lòng chọn ít nhất 1 Thứ muốn nhân bản ca học.' }, 400);
    }
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(request, b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    try {
      const result = cloneTimetableSlotToTargets(
        db,
        decodeURIComponent(cloneSlotMatch[1]),
        {
          targetDays,
          targetPeriod: b.targetPeriod,
          targetShift: b.targetShift,
          autoPickFreeRoom: b.autoPickFreeRoom !== false,
        },
        user!.email,
      );
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'TIMETABLE_CLONE_SLOT',
        targetLabel: `+${result.createdSlots.length} ca nhân bản`,
        detail: `Nhân bản ca ${cloneSlotMatch[1]}: tạo ${result.createdSlots.length} ca, bỏ qua ${result.skipped.length} ô trùng.`,
      });
      const nextVersion = await saveState(env, db, expectedVersion);
      return json({ ...result, timetable: db.timetable, stateVersion: nextVersion });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Không thể nhân bản ca học.' }, 404);
    }
  }


  if (method === 'POST' && pathname === '/api/v1/timetable/dispatch-personal') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{
      items?: Array<{
        recipientName: string;
        recipientRole: UserRole;
        channel?: 'ZALO' | 'EMAIL' | 'APP';
        targetPhone?: string;
        targetEmail?: string;
        summary: string;
      }>;
    }>();
    const items = Array.isArray(b.items) ? b.items : [];
    if (items.length === 0) {
      return json({ error: 'Chưa chọn người nhận nào để gửi Thời khóa biểu cá nhân hóa.' }, 400);
    }
    const db = await loadState(env);
    if (!Array.isArray(db.reminderDispatchLogs)) db.reminderDispatchLogs = [];
    const webhookUrl = db.notificationConfig?.unifiedWebhookUrl || db.notificationConfig?.zaloWebhookUrl;
    const webhookSafe = webhookUrl ? validateWebhookUrl(webhookUrl).ok : false;
    let webhookDelivered = 0;
    const nowStr = nowFormatted();
    const createdLogs = [];
    const batch = items.slice(0, 80);

    for (let i = 0; i < batch.length; i += 5) {
      const chunk = batch.slice(i, i + 5);
      const chunkLogs = await Promise.all(
        chunk.map(async (item) => {
          let status: 'SENT' | 'QUEUED_WEBHOOK' | 'SIMULATED' | 'FAILED' = 'SENT';
          if (webhookSafe && webhookUrl) {
            try {
              const hookRes = await fetch(webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                redirect: 'manual',
                signal: AbortSignal.timeout(5000),
                body: JSON.stringify({
                  type: 'PERSONAL_TIMETABLE_DISPATCH',
                  recipientName: item.recipientName,
                  recipientRole: item.recipientRole,
                  phone: item.targetPhone,
                  email: item.targetEmail,
                  message: item.summary,
                  sentBy: user!.name,
                  sentAt: nowStr,
                }),
              });
              status = hookRes.ok ? 'QUEUED_WEBHOOK' : 'FAILED';
              if (hookRes.ok) webhookDelivered += 1;
            } catch {
              status = 'FAILED';
            }
          }
          return {
            id: `dsp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            sentAt: nowStr,
            slotId: 'personal-pdf',
            slotLabel: 'Gửi TKB Cá nhân hóa',
            recipientName: String(item.recipientName || 'Phụ huynh').slice(0, 120),
            recipientRole: item.recipientRole || 'PARENT',
            channel: (item.channel || 'ZALO') as 'ZALO' | 'EMAIL' | 'APP',
            status,
            detail: String(item.summary || '').slice(0, 260),
          };
        }),
      );
      for (const log of chunkLogs) {
        db.reminderDispatchLogs.unshift(log);
        createdLogs.push(log);
      }
    }
    if (db.reminderDispatchLogs.length > 200) {
      db.reminderDispatchLogs = db.reminderDispatchLogs.slice(0, 200);
    }
    await saveState(env, db);
    return json({ dispatched: createdLogs.length, webhookDelivered, logs: createdLogs });
  }


  // REVIEW GROUPS (NHÓM TRẢ BÀI & GV KIỂM TRẢ BÀI) — 2-WAY TIMETABLE SYNC
  if (method === 'GET' && pathname === '/api/v1/review-groups') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({
      reviewGroups: reconcileReviewGroupsFromState(
        db.reviewGroups,
        db.timetable,
        db.students,
        db.centerClasses,
      ),
    });
  }

  if (method === 'POST' && pathname === '/api/v1/review-groups/assign') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const centerClass = String(body.centerClass || '').trim();
    const rawStudentIds = Array.isArray(body.studentIds) ? body.studentIds.map((id) => String(id)) : [];
    const targetGroupId = body.targetGroupId ? String(body.targetGroupId).trim() : null;
    if (!centerClass || rawStudentIds.length === 0) {
      return json({ error: 'Vui lòng chọn lớp và ít nhất 1 học sinh để phân nhóm.' }, 400);
    }
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    if (
      targetGroupId &&
      !allGroups.some((g) => g.id === targetGroupId && normalizeClassKey(g.centerClass) === normalizeClassKey(centerClass))
    ) {
      return json({ error: 'Nhóm trả bài đích không thuộc lớp đã chọn.' }, 404);
    }
    const validStudentIds = rawStudentIds.filter((id) => db.students.some((s) => s.id === id));
    const { updatedGroups, touchedGroupIds } = applyStudentGroupAssignment({
      groups: allGroups,
      centerClass,
      studentIds: validStudentIds,
      targetGroupId,
    });
    let totalUpdatedSlots = 0;
    const allConflicts: { slotId: string; day: string; shift: string; timeRange: string; reason: string }[] = [];
    if (body.syncTimetable !== false) {
      for (const gid of touchedGroupIds) {
        const grp = updatedGroups.find((g) => g.id === gid);
        if (!grp) continue;
        const syncRes = syncReviewGroupToTimetable({
          group: grp,
          timetable: db.timetable,
          teachers: db.teachers,
          actorName: user!.email,
        });
        totalUpdatedSlots += syncRes.updatedSlotsCount;
        allConflicts.push(...syncRes.conflictSlots);
        syncRes.changes.forEach((ch) => recordTimetableChange(db, ch));
      }
    }
    db.reviewGroups = reconcileReviewGroupsFromState(updatedGroups, db.timetable, db.students, db.centerClasses);
    const targetName = targetGroupId
      ? db.reviewGroups.find((g) => g.id === targetGroupId)?.name || targetGroupId
      : 'Chưa phân nhóm';
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_STUDENTS_ASSIGNED',
      targetLabel: `${centerClass} → ${targetName}`,
      detail: `Chuyển ${validStudentIds.length} HS lớp ${centerClass} vào "${targetName}".`,
    });
    await saveState(env, db);
    return json({
      reviewGroups: db.reviewGroups,
      updatedCount: validStudentIds.length,
      sync: { updatedSlotsCount: totalUpdatedSlots, conflictSlots: allConflicts },
    });
  }

  if (method === 'POST' && pathname === '/api/v1/review-groups/auto-split') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const centerClass = String(body.centerClass || '').trim();
    const groupCount = Number(body.groupCount || 2);
    const mode = body.mode === 'REBALANCE_ALL' ? 'REBALANCE_ALL' : 'ONLY_UNASSIGNED';
    if (!centerClass) return json({ error: 'Vui lòng chọn Lớp tại trung tâm.' }, 400);
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    const classKey = normalizeClassKey(centerClass);
    const otherGroups = allGroups.filter((g) => normalizeClassKey(g.centerClass) !== classKey);
    const existingClassGroups = allGroups.filter((g) => normalizeClassKey(g.centerClass) === classKey);
    const studentsInClass = db.students.filter((st) => studentBelongsToCenterClass(st, centerClass));
    const ccObj = (db.centerClasses || []).find((c) => normalizeClassKey(c.name) === classKey);
    const grade = ccObj?.grade || studentsInClass[0]?.grade || inferGradeFromClassName(centerClass);
    const classGroups = computeAutoSplitGroups({
      centerClass,
      grade,
      groupCount,
      mode,
      studentsInClass,
      existingClassGroups,
      tutorTeachers: db.teachers,
      defaultRoom: ccObj?.defaultRoom,
    });
    let totalUpdatedSlots = 0;
    const allConflicts: { slotId: string; day: string; shift: string; timeRange: string; reason: string }[] = [];
    if (body.syncTimetable !== false) {
      for (const grp of classGroups) {
        const syncRes = syncReviewGroupToTimetable({
          group: grp,
          timetable: db.timetable,
          teachers: db.teachers,
          actorName: user!.email,
        });
        totalUpdatedSlots += syncRes.updatedSlotsCount;
        allConflicts.push(...syncRes.conflictSlots);
        syncRes.changes.forEach((ch) => recordTimetableChange(db, ch));
      }
    }
    db.reviewGroups = reconcileReviewGroupsFromState(
      [...otherGroups, ...classGroups],
      db.timetable,
      db.students,
      db.centerClasses,
    );
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_AUTO_SPLIT',
      targetLabel: centerClass,
      detail: `Chia nhanh ${studentsInClass.length} HS lớp ${centerClass} thành ${classGroups.length} nhóm trả bài.`,
    });
    await saveState(env, db);
    return json({
      reviewGroups: db.reviewGroups,
      classGroups: db.reviewGroups.filter((g) => normalizeClassKey(g.centerClass) === classKey),
      sync: { updatedSlotsCount: totalUpdatedSlots, conflictSlots: allConflicts },
    });
  }

  if (method === 'POST' && pathname === '/api/v1/review-groups') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const centerClass = String(body.centerClass || '').trim();
    const name = normalizeReviewGroupName(String(body.name || ''));
    if (!centerClass || !name) {
      return json({ error: 'Vui lòng chọn Lớp tại trung tâm và nhập Tên nhóm trả bài.' }, 400);
    }
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    const compKey = makeReviewGroupCompositeKey(centerClass, name);
    if (allGroups.some((g) => makeReviewGroupCompositeKey(g.centerClass, g.name) === compKey)) {
      return json({ error: `Lớp ${centerClass} đã có "${name}". Vui lòng đặt tên nhóm khác.` }, 409);
    }
    const tutorTeacherId = body.tutorTeacherId ? String(body.tutorTeacherId).trim() : undefined;
    const teacherObj = tutorTeacherId ? db.teachers.find((t) => t.id === tutorTeacherId) : undefined;
    const ccObj = (db.centerClasses || []).find((c) => normalizeClassKey(c.name) === normalizeClassKey(centerClass));
    const grade = ccObj?.grade || inferGradeFromClassName(centerClass);
    const requestedStudentIds = Array.isArray(body.studentIds)
      ? body.studentIds.map((id) => String(id)).filter((id) => db.students.some((s) => s.id === id))
      : [];
    const nowIso = new Date().toISOString();
    const created: ReviewGroup = {
      id: `rg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      centerClass,
      grade,
      name,
      tutorTeacherId: teacherObj?.id,
      tutorTeacherName: teacherObj?.name,
      room: body.room ? String(body.room).trim() : ccObj?.defaultRoom || undefined,
      studentIds: requestedStudentIds,
      note: body.note ? String(body.note).trim() : undefined,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    let nextGroups = [...allGroups, created];
    if (requestedStudentIds.length > 0) {
      nextGroups = applyStudentGroupAssignment({
        groups: nextGroups,
        centerClass,
        studentIds: requestedStudentIds,
        targetGroupId: created.id,
      }).updatedGroups;
    }
    let syncResult = { updatedSlotsCount: 0, conflictSlots: [] as { slotId: string; day: string; shift: string; timeRange: string; reason: string }[], changes: [] as ReturnType<typeof syncReviewGroupToTimetable>['changes'] };
    if (body.syncTimetable !== false) {
      syncResult = syncReviewGroupToTimetable({
        group: created,
        timetable: db.timetable,
        teachers: db.teachers,
        actorName: user!.email,
      });
      syncResult.changes.forEach((ch) => recordTimetableChange(db, ch));
    }
    db.reviewGroups = reconcileReviewGroupsFromState(nextGroups, db.timetable, db.students, db.centerClasses);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_CREATED',
      targetLabel: `${centerClass} · ${name}`,
      detail: `Tạo nhóm trả bài "${name}" lớp ${centerClass}${teacherObj ? ` · GV: ${teacherObj.name}` : ''}.`,
    });
    await saveState(env, db);
    return json(
      {
        reviewGroup: db.reviewGroups.find((g) => g.id === created.id) || created,
        reviewGroups: db.reviewGroups,
        sync: { updatedSlotsCount: syncResult.updatedSlotsCount, conflictSlots: syncResult.conflictSlots },
      },
      201,
    );
  }

  const reviewGroupItemMatch = pathname.match(/^\/api\/v1\/review-groups\/([^/]+)$/);
  if (method === 'PATCH' && reviewGroupItemMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    const idx = allGroups.findIndex((g) => g.id === reviewGroupItemMatch[1]);
    if (idx < 0) return json({ error: 'Không tìm thấy nhóm trả bài.' }, 404);
    const existing = allGroups[idx];
    const prevName = existing.name;
    const body = await readJson<Record<string, unknown>>();
    const nextName =
      body.name !== undefined ? normalizeReviewGroupName(String(body.name || '')) : existing.name;
    if (!nextName) return json({ error: 'Tên nhóm trả bài không được để trống.' }, 400);
    const nextCompKey = makeReviewGroupCompositeKey(existing.centerClass, nextName);
    if (
      allGroups.some(
        (g) => g.id !== existing.id && makeReviewGroupCompositeKey(g.centerClass, g.name) === nextCompKey,
      )
    ) {
      return json({ error: `Lớp ${existing.centerClass} đã có nhóm "${nextName}".` }, 409);
    }
    let tutorTeacherId = existing.tutorTeacherId;
    let tutorTeacherName = existing.tutorTeacherName;
    if (body.tutorTeacherId !== undefined) {
      const rawTid = body.tutorTeacherId ? String(body.tutorTeacherId).trim() : '';
      if (!rawTid) {
        tutorTeacherId = undefined;
        tutorTeacherName = undefined;
      } else {
        const teacherObj = db.teachers.find((t) => t.id === rawTid);
        if (!teacherObj) return json({ error: 'Không tìm thấy giáo viên được chọn.' }, 404);
        tutorTeacherId = teacherObj.id;
        tutorTeacherName = teacherObj.name;
      }
    }
    const updatedGroup: ReviewGroup = {
      ...existing,
      name: nextName,
      tutorTeacherId,
      tutorTeacherName,
      room: body.room !== undefined ? String(body.room || '').trim() || undefined : existing.room,
      note: body.note !== undefined ? String(body.note || '').trim() || undefined : existing.note,
      active: typeof body.active === 'boolean' ? body.active : existing.active,
      studentIds: Array.isArray(body.studentIds)
        ? Array.from(
            new Set(
              body.studentIds.map((id) => String(id)).filter((id) => db.students.some((s) => s.id === id)),
            ),
          )
        : existing.studentIds,
      updatedAt: new Date().toISOString(),
    };
    let nextGroups = allGroups.map((g, i) => (i === idx ? updatedGroup : g));
    if (Array.isArray(body.studentIds)) {
      nextGroups = applyStudentGroupAssignment({
        groups: nextGroups,
        centerClass: updatedGroup.centerClass,
        studentIds: updatedGroup.studentIds,
        targetGroupId: updatedGroup.id,
      }).updatedGroups;
    }
    let syncResult = { updatedSlotsCount: 0, conflictSlots: [] as { slotId: string; day: string; shift: string; timeRange: string; reason: string }[], changes: [] as ReturnType<typeof syncReviewGroupToTimetable>['changes'] };
    if (body.syncTimetable !== false) {
      syncResult = syncReviewGroupToTimetable({
        group: updatedGroup,
        previousName: prevName,
        timetable: db.timetable,
        teachers: db.teachers,
        actorName: user!.email,
      });
      syncResult.changes.forEach((ch) => recordTimetableChange(db, ch));
    }
    db.reviewGroups = reconcileReviewGroupsFromState(nextGroups, db.timetable, db.students, db.centerClasses);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_UPDATED',
      targetLabel: `${updatedGroup.centerClass} · ${updatedGroup.name}`,
      detail: `Cập nhật nhóm "${updatedGroup.name}" (${updatedGroup.centerClass}) · GV: ${updatedGroup.tutorTeacherName || 'Chưa gán'}.`,
    });
    await saveState(env, db);
    return json({
      reviewGroup: db.reviewGroups.find((g) => g.id === updatedGroup.id) || updatedGroup,
      reviewGroups: db.reviewGroups,
      sync: { updatedSlotsCount: syncResult.updatedSlotsCount, conflictSlots: syncResult.conflictSlots },
    });
  }

  if (method === 'DELETE' && reviewGroupItemMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const allGroups = reconcileReviewGroupsFromState(db.reviewGroups, db.timetable, db.students, db.centerClasses);
    const target = allGroups.find((g) => g.id === reviewGroupItemMatch[1]);
    if (!target) return json({ error: 'Không tìm thấy nhóm trả bài cần xóa.' }, 404);
    let removedSlotsCount = 0;
    const removeSlotsParam = url.searchParams.get('removeSlots');
    if (removeSlotsParam === '1' || removeSlotsParam === 'true') {
      const linkedIds = new Set(getReviewGroupLinkedSlots(target, db.timetable).map((s) => s.id));
      removedSlotsCount = linkedIds.size;
      if (removedSlotsCount > 0) {
        db.timetable = db.timetable.filter((s) => !linkedIds.has(s.id));
        recordTimetableChange(db, {
          action: 'REMOVED',
          updatedBy: user!.email,
          summary: `Xóa ${removedSlotsCount} ca Trả bài liên kết khi xóa "${target.name}" (${target.centerClass})`,
          affectedTeacherIds: target.tutorTeacherId ? [target.tutorTeacherId] : [],
        });
      }
    }
    db.reviewGroups = allGroups.filter((g) => g.id !== target.id);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'REVIEW_GROUP_DELETED',
      targetLabel: `${target.centerClass} · ${target.name}`,
      detail: `Đã xóa nhóm trả bài "${target.name}" lớp ${target.centerClass}.`,
    });
    await saveState(env, db);
    return json({ deletedId: target.id, reviewGroups: db.reviewGroups, removedSlotsCount });
  }


  // TIMETABLE SPECIAL OVERRIDE BLOCKS
  if (method === 'POST' && pathname === '/api/v1/timetable/special-blocks') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.timetableSpecialBlocks)) db.timetableSpecialBlocks = [];
    const b = await readJson<Record<string, unknown>>();
    const title = String(b.title || '').trim().slice(0, 120);
    const shiftKeys = sanitizeSpecialShiftKeys(b.shiftKeys);
    if (!title) return json({ error: 'Vui lòng nhập tiêu đề Block đặc biệt.' }, 400);
    if (shiftKeys.length === 0) return json({ error: 'Vui lòng tick chọn ít nhất 1 ca học.' }, 400);
    const targetClasses = Array.isArray(b.targetClasses)
      ? Array.from(new Set(b.targetClasses.map((c) => String(c || '').trim()).filter(Boolean)))
      : [];
    const block = {
      id: `tsb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      templateKey: typeof b.templateKey === 'string' ? b.templateKey.slice(0, 60) : undefined,
      blockType: (['NGHI', 'PHU_DAO', 'KIEM_TRA', 'SU_KIEN', 'CUSTOM'].includes(String(b.blockType))
        ? b.blockType
        : 'CUSTOM') as 'NGHI' | 'PHU_DAO' | 'KIEM_TRA' | 'SU_KIEN' | 'CUSTOM',
      title,
      subtitle: String(b.subtitle || '').trim().slice(0, 240),
      shiftKeys,
      targetClasses,
      bgColor: sanitizeSpecialHex(b.bgColor, '#FEF2F2'),
      borderColor: sanitizeSpecialHex(b.borderColor, '#DC2626'),
      textColor: sanitizeSpecialHex(b.textColor, '#991B1B'),
      accentColor: sanitizeSpecialHex(b.accentColor, '#DC2626'),
      borderWidth: ([1, 2, 3].includes(Number(b.borderWidth)) ? Number(b.borderWidth) : 2) as 1 | 2 | 3,
      borderStyle: (['solid', 'dashed', 'double'].includes(String(b.borderStyle))
        ? b.borderStyle
        : 'solid') as 'solid' | 'dashed' | 'double',
      fontFamily: (['SANS', 'DISPLAY', 'SERIF', 'MONO'].includes(String(b.fontFamily))
        ? b.fontFamily
        : 'SANS') as 'SANS' | 'DISPLAY' | 'SERIF' | 'MONO',
      fontSize: (['SM', 'MD', 'LG'].includes(String(b.fontSize)) ? b.fontSize : 'MD') as 'SM' | 'MD' | 'LG',
      fontWeight: (['SEMIBOLD', 'BOLD', 'EXTRABOLD'].includes(String(b.fontWeight))
        ? b.fontWeight
        : 'BOLD') as 'SEMIBOLD' | 'BOLD' | 'EXTRABOLD',
      priority: Math.max(1, Math.min(200, Number(b.priority) || 100)),
      active: b.active !== false,
      updatedAt: new Date().toISOString(),
      updatedBy: user!.email,
    };
    db.timetableSpecialBlocks.unshift(block);
    db.timetableUpdatedAt = block.updatedAt;
    db.timetableVersion = (db.timetableVersion || 1) + 1;
    await saveState(env, db);
    return json({ block, blocks: db.timetableSpecialBlocks }, 201);
  }

  const tsbMatch = pathname.match(/^\/api\/v1\/timetable\/special-blocks\/([^/]+)$/);
  if (tsbMatch && (method === 'PATCH' || method === 'DELETE')) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    if (!Array.isArray(db.timetableSpecialBlocks)) db.timetableSpecialBlocks = [];
    if (method === 'DELETE') {
      db.timetableSpecialBlocks = db.timetableSpecialBlocks.filter((item) => item.id !== tsbMatch[1]);
      db.timetableUpdatedAt = new Date().toISOString();
      db.timetableVersion = (db.timetableVersion || 1) + 1;
      await saveState(env, db);
      return json({ deleted: true, blocks: db.timetableSpecialBlocks });
    }
    const block = db.timetableSpecialBlocks.find((item) => item.id === tsbMatch[1]);
    if (!block) return json({ error: 'Không tìm thấy Block đặc biệt.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.templateKey === 'string') block.templateKey = b.templateKey.slice(0, 60);
    if (['NGHI', 'PHU_DAO', 'KIEM_TRA', 'SU_KIEN', 'CUSTOM'].includes(String(b.blockType))) {
      block.blockType = b.blockType as typeof block.blockType;
    }
    if (typeof b.title === 'string' && b.title.trim()) block.title = b.title.trim().slice(0, 120);
    if (typeof b.subtitle === 'string') block.subtitle = b.subtitle.trim().slice(0, 240);
    if (Array.isArray(b.shiftKeys)) {
      const cleanShifts = sanitizeSpecialShiftKeys(b.shiftKeys);
      if (cleanShifts.length === 0) return json({ error: 'Block phải chọn ít nhất 1 ca học.' }, 400);
      block.shiftKeys = cleanShifts;
    }
    if (Array.isArray(b.targetClasses)) {
      block.targetClasses = Array.from(
        new Set(b.targetClasses.map((c) => String(c || '').trim()).filter(Boolean)),
      );
    }
    if (b.bgColor) block.bgColor = sanitizeSpecialHex(b.bgColor, block.bgColor);
    if (b.borderColor) block.borderColor = sanitizeSpecialHex(b.borderColor, block.borderColor);
    if (b.textColor) block.textColor = sanitizeSpecialHex(b.textColor, block.textColor);
    if (b.accentColor) block.accentColor = sanitizeSpecialHex(b.accentColor, block.accentColor);
    if ([1, 2, 3].includes(Number(b.borderWidth))) block.borderWidth = Number(b.borderWidth) as 1 | 2 | 3;
    if (['solid', 'dashed', 'double'].includes(String(b.borderStyle))) block.borderStyle = b.borderStyle as typeof block.borderStyle;
    if (['SANS', 'DISPLAY', 'SERIF', 'MONO'].includes(String(b.fontFamily))) block.fontFamily = b.fontFamily as typeof block.fontFamily;
    if (['SM', 'MD', 'LG'].includes(String(b.fontSize))) block.fontSize = b.fontSize as typeof block.fontSize;
    if (['SEMIBOLD', 'BOLD', 'EXTRABOLD'].includes(String(b.fontWeight))) block.fontWeight = b.fontWeight as typeof block.fontWeight;
    if (b.priority !== undefined) block.priority = Math.max(1, Math.min(200, Number(b.priority) || 100));
    if (typeof b.active === 'boolean') block.active = b.active;
    block.updatedAt = new Date().toISOString();
    block.updatedBy = user!.email;
    db.timetableUpdatedAt = block.updatedAt;
    db.timetableVersion = (db.timetableVersion || 1) + 1;
    await saveState(env, db);
    return json({ block, blocks: db.timetableSpecialBlocks });
  }


  return null;
}
