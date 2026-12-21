import {
  type WorkerRouteContext,
  nowFormatted,
  appendAuditLog,
  readExpectedVersion,
} from './routeContext.ts';
import { normalizePhoneVN } from '../../src/lib/identityPolicy.ts';
import { sanitizeSubjectCatalog } from '../../src/lib/subjectCatalog.ts';
import { ALL_SHIFT_KEYS, MULTI_SUBJECT_SUPPORT_LABEL, sanitizeCampuses, sanitizeTeachableGrades } from '../../src/lib/timetableEngine.ts';
import { applyTeacherAvatarPatch } from '../../src/lib/teacherAvatarLibrary.ts';
import { normalizeRoomInput } from '../../src/lib/upgradeWorkflowEngine.ts';
import { bulkUpsertTeachers } from '../../src/lib/smartBulkOperations.ts';
import { applyBulkPatchTeachers, type BulkTeacherPatch } from '../../src/lib/smartBatchEngine.ts';
import { diffTeacherProfileFields, makeShiftKey, recordTimetableChange } from '../../src/lib/teacherSelfService.ts';
import { applyTeacherCapabilityPatch } from '../../src/lib/domainMutations.ts';
import { cascadeSyncTeacherUpdate } from '../../src/lib/workspaceIntegrity.ts';
import { isExactConfirmNameMatch } from '../../src/lib/contentStudioEngine.ts';
import type { Teacher, TeacherGroup } from '../../src/types.ts';
import { WorkerStateConflictError } from '../lib/types.ts';

export async function handleTeachersRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState, saveState } = c;

  if (method === 'POST' && pathname === '/api/v1/teachers') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const name = String(b.name || '').trim();
    const shortName = String(b.shortName || name.split(' ').slice(-2).join(' ')).trim();
    if (name.length < 2) return json({ error: 'Vui lòng nhập đầy đủ họ tên giáo viên.' }, 400);
    const group: TeacherGroup = b.teacherGroup === 'TUTOR_REVIEW' ? 'TUTOR_REVIEW' : 'SUBJECT';
    const subjectsRaw = Array.isArray(b.subjects)
      ? b.subjects
      : typeof b.subjects === 'string'
        ? b.subjects.split(/[,;]/)
        : [];
    const subjects = subjectsRaw.map((s) => String(s || '').trim()).filter(Boolean);
    const multiSubjectSupport =
      typeof b.multiSubjectSupport === 'boolean'
        ? b.multiSubjectSupport
        : group === 'TUTOR_REVIEW' || subjects.some((s) => s.toLowerCase().includes('nhiều môn'));
    const normalizedSubjects =
      subjects.length > 0
        ? subjects
        : group === 'TUTOR_REVIEW'
          ? [MULTI_SUBJECT_SUPPORT_LABEL, 'Trả bài', 'Soạn bài']
          : ['Toán'];
    if (
      multiSubjectSupport &&
      !normalizedSubjects.some((s) => s.toLowerCase() === MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase())
    ) {
      normalizedSubjects.unshift(MULTI_SUBJECT_SUPPORT_LABEL);
    }
    const teachableGrades = sanitizeTeachableGrades(b.teachableGrades);
    const campuses = sanitizeCampuses(b.campuses);
    const teacher: Teacher = {
      id: `t-${Date.now()}`,
      name: name.slice(0, 120),
      shortName: (shortName || name).slice(0, 60),
      teacherGroup: group,
      subjects: normalizedSubjects,
      teachableGrades,
      campuses,
      multiSubjectSupport,
      degree: String(b.degree || 'Cử nhân Sư phạm').trim().slice(0, 140),
      experienceYears: Math.max(0, Math.min(60, Number(b.experienceYears) || 3)),
      phone: normalizePhoneVN(String(b.phone || '')) || String(b.phone || '').trim().slice(0, 40),
      email: typeof b.email === 'string' && b.email.includes('@') ? b.email.trim().toLowerCase().slice(0, 160) : undefined,
      roomDefault: normalizeRoomInput(String(b.roomDefault || db.rooms[0]?.name || 'Phòng 1')).slice(0, 60),
      status: b.status === 'ON_LEAVE' ? 'ON_LEAVE' : 'ACTIVE',
      availability: Array.isArray(b.availability) && b.availability.length > 0 ? b.availability.map(String) : [...ALL_SHIFT_KEYS],
    };
    applyTeacherCapabilityPatch(teacher, b, db);
    applyTeacherAvatarPatch(teacher, b);
    db.teachers.push(teacher);
    if (group === 'SUBJECT') {
      db.subjectCatalog = sanitizeSubjectCatalog(db.subjectCatalog, teacher.subjects);
    }
    await saveState(env, db);
    return json({ teacher }, 201);
  }

  const teacherAvailMatch = pathname.match(/^\/api\/v1\/teachers\/([^/]+)\/availability$/);
  if (method === 'PATCH' && teacherAvailMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    if (user!.role === 'TEACHER' && user!.linkedTeacherId !== teacherAvailMatch[1]) {
      return json({ error: 'Giáo viên chỉ có thể cập nhật khung giờ rảnh của chính mình.' }, 403);
    }
    const db = await loadState(env);
    const teacher = db.teachers.find((t) => t.id === teacherAvailMatch[1]);
    if (!teacher) return json({ error: 'Không tìm thấy giáo viên.' }, 404);
    const b = await readJson<{ availability?: unknown[] }>();
    const prevCount = (teacher.availability || []).length;
    const rawList = Array.isArray(b.availability) ? b.availability : [];
    const nextAvail = Array.from(new Set(rawList.map(String).filter((k) => ALL_SHIFT_KEYS.includes(k))));
    teacher.availability = nextAvail;
    const availSet = new Set(nextAvail);
    const conflictingSlots = db.timetable.filter(
      (sl) =>
        sl.status !== 'OFF' &&
        sl.teacherId === teacher.id &&
        !availSet.has(makeShiftKey(sl.day, sl.period, sl.shift)),
    );
    if (user!.role === 'TEACHER') {
      const busyCount = ALL_SHIFT_KEYS.length - nextAvail.length;
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'TEACHER_AVAILABILITY_UPDATED',
        target: teacher.id,
        targetLabel: teacher.shortName,
        detail: `Cập nhật lịch rảnh/bận (${prevCount} → ${nextAvail.length} ca rảnh, ${busyCount} ca bận).`,
        status: 'UPDATED',
      });
      db.notifications.unshift({
        id: `ntf-avail-${Date.now().toString(36)}`,
        createdAt: nowFormatted(),
        title: `Cập nhật ca rảnh/bận · ${teacher.shortName}`,
        body: `${teacher.shortName} vừa cập nhật lịch tuần (${nextAvail.length} ca rảnh, ${busyCount} ca bận).`,
        channel: 'APP',
        targetRole: 'MANAGER',
        read: false,
      });
    }
    await saveState(env, db);
    return json({ teacher, conflictingSlots });
  }

  if (method === 'PATCH' && pathname === '/api/v1/teachers/me/profile') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const isManager = user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER';
    const targetTeacherId =
      user!.role === 'TEACHER'
        ? String(user!.linkedTeacherId || '')
        : String(b.teacherId || user!.linkedTeacherId || '');
    if (!targetTeacherId) return json({ error: 'Tài khoản chưa được liên kết với hồ sơ giáo viên.' }, 400);
    if (user!.role === 'TEACHER' && targetTeacherId !== user!.linkedTeacherId) {
      return json({ error: 'Giáo viên chỉ có thể chỉnh sửa hồ sơ cá nhân của chính mình.' }, 403);
    }
    const teacher = db.teachers.find((t) => t.id === targetTeacherId);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên.' }, 404);

    const before = {
      name: teacher.name,
      shortName: teacher.shortName,
      phone: teacher.phone,
      email: teacher.email,
      degree: teacher.degree,
      experienceYears: teacher.experienceYears,
      subjects: [...(teacher.subjects || [])],
      avatarMode: teacher.avatarMode,
      avatarUrl: teacher.avatarUrl,
      avatarPresetId: teacher.avatarPresetId,
    };

    if (typeof b.name === 'string' && b.name.trim().length >= 2) teacher.name = b.name.trim().slice(0, 120);
    if (typeof b.shortName === 'string' && b.shortName.trim().length >= 2) teacher.shortName = b.shortName.trim().slice(0, 60);
    if (typeof b.phone === 'string') {
      const cleanPhone = normalizePhoneVN(b.phone) || b.phone.trim().slice(0, 40);
      if (cleanPhone.length >= 8) teacher.phone = cleanPhone;
    }
    if (typeof b.email === 'string') {
      const cleaned = b.email.trim().toLowerCase();
      teacher.email = cleaned && cleaned.includes('@') ? cleaned.slice(0, 160) : undefined;
    }
    if (typeof b.degree === 'string' && b.degree.trim().length >= 2) teacher.degree = b.degree.trim().slice(0, 140);
    if (b.experienceYears !== undefined) {
      const yrs = Number(b.experienceYears);
      if (Number.isFinite(yrs)) teacher.experienceYears = Math.max(0, Math.min(60, Math.round(yrs)));
    }
    if (b.subjects !== undefined) {
      const arr = Array.isArray(b.subjects) ? b.subjects : String(b.subjects).split(/[,;]/);
      const cleaned = arr.map((s) => String(s || '').trim().slice(0, 80)).filter(Boolean).slice(0, 10);
      if (cleaned.length > 0) teacher.subjects = cleaned;
    }
    applyTeacherAvatarPatch(teacher, b);

    const diffs = diffTeacherProfileFields(before, teacher);
    teacher.profileUpdatedAt = new Date().toISOString();
    teacher.profileUpdatedBy = user!.email;
    const synced = cascadeSyncTeacherUpdate(db, teacher, before.name, before.shortName);

    if (diffs.length > 0) {
      const diffSummary = diffs.map((d) => `${d.label}: "${d.oldValue}" → "${d.newValue}"`).join(' | ');
      const groupLabel = teacher.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn';
      appendAuditLog(db, {
        actorEmail: user!.email,
        actorRole: user!.role,
        action: 'TEACHER_SELF_PROFILE_UPDATE',
        target: teacher.id,
        targetLabel: `${groupLabel} · ${teacher.name}`,
        detail: `Tự chuẩn hóa ${diffs.length} trường: ${diffSummary}`,
        status: 'UPDATED',
      });
      if (!isManager || user!.linkedTeacherId === teacher.id) {
        db.notifications.unshift({
          id: `ntf-tprof-${Date.now().toString(36)}`,
          createdAt: nowFormatted(),
          title: `GV tự chuẩn hóa hồ sơ · ${teacher.shortName}`,
          body: `${teacher.name} (${groupLabel} · ${user!.email}) vừa cập nhật thông tin cá nhân: ${diffSummary}`,
          channel: 'APP',
          targetRole: 'ADMIN',
          read: false,
        });
      }
    }
    await saveState(env, db);
    return json({ teacher, diffs, synced });
  }

  if (method === 'PATCH' && pathname === '/api/v1/teachers/me/alert-prefs') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const targetTeacherId =
      user!.role === 'TEACHER'
        ? String(user!.linkedTeacherId || '')
        : String(b.teacherId || user!.linkedTeacherId || '');
    const teacher = db.teachers.find((t) => t.id === targetTeacherId);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên.' }, 404);
    if (typeof b.scheduleAlertEnabled === 'boolean') teacher.scheduleAlertEnabled = b.scheduleAlertEnabled;
    if (typeof b.scheduleAlertSound === 'boolean') teacher.scheduleAlertSound = b.scheduleAlertSound;
    if (b.scheduleAlertChannels && typeof b.scheduleAlertChannels === 'object') {
      const ch = b.scheduleAlertChannels as Record<string, unknown>;
      teacher.scheduleAlertChannels = {
        web: typeof ch.web === 'boolean' ? ch.web : (teacher.scheduleAlertChannels?.web ?? true),
        zalo: typeof ch.zalo === 'boolean' ? ch.zalo : (teacher.scheduleAlertChannels?.zalo ?? true),
        email: typeof ch.email === 'boolean' ? ch.email : (teacher.scheduleAlertChannels?.email ?? true),
      };
    }
    await saveState(env, db);
    return json({ teacher });
  }

  if (method === 'POST' && pathname === '/api/v1/teachers/me/ack-timetable') {
    const denied = requireRole(['TEACHER', 'MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ teacherId?: string; eventIds?: string[] }>();
    const targetTeacherId =
      user!.role === 'TEACHER'
        ? String(user!.linkedTeacherId || '')
        : String(b.teacherId || user!.linkedTeacherId || '');
    const teacher = db.teachers.find((t) => t.id === targetTeacherId);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên.' }, 404);
    const eventIds = Array.isArray(b.eventIds) ? new Set(b.eventIds.map(String)) : null;
    let ackCount = 0;
    for (const ev of db.timetableChanges || []) {
      if (!ev.affectedTeacherIds.includes(teacher.id)) continue;
      if (eventIds && !eventIds.has(ev.id)) continue;
      if (!ev.acknowledgedByTeacherIds.includes(teacher.id)) {
        ev.acknowledgedByTeacherIds.push(teacher.id);
        ackCount++;
      }
    }
    teacher.lastTimetableAckAt = new Date().toISOString();
    await saveState(env, db);
    return json({ acknowledged: ackCount, lastTimetableAckAt: teacher.lastTimetableAckAt });
  }

  const teacherIdMatch = pathname.match(/^\/api\/v1\/teachers\/([^/]+)$/);
  if (method === 'PATCH' && teacherIdMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const teacher = db.teachers.find((t) => t.id === teacherIdMatch[1]);
    if (!teacher) return json({ error: 'Không tìm thấy giáo viên.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    const oldName = teacher.name;
    const oldShort = teacher.shortName;
    if (typeof b.name === 'string' && b.name.trim().length >= 2) teacher.name = b.name.trim().slice(0, 120);
    if (typeof b.shortName === 'string' && b.shortName.trim().length >= 2) teacher.shortName = b.shortName.trim().slice(0, 60);
    if (b.teacherGroup === 'SUBJECT' || b.teacherGroup === 'TUTOR_REVIEW') teacher.teacherGroup = b.teacherGroup;
    if (b.subjects !== undefined) {
      const arr = Array.isArray(b.subjects) ? b.subjects : String(b.subjects).split(/[,;]/);
      const cleaned = arr.map((s) => String(s || '').trim()).filter(Boolean);
      if (cleaned.length > 0) teacher.subjects = cleaned;
    }
    if (b.teachableGrades !== undefined) {
      teacher.teachableGrades = sanitizeTeachableGrades(b.teachableGrades);
    }
    if (b.campuses !== undefined) {
      teacher.campuses = sanitizeCampuses(b.campuses);
    }
    if (typeof b.multiSubjectSupport === 'boolean') {
      teacher.multiSubjectSupport = b.multiSubjectSupport;
      const hasLabel = (teacher.subjects || []).some(
        (s) => s.toLowerCase() === MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase(),
      );
      if (b.multiSubjectSupport && !hasLabel) {
        teacher.subjects = [MULTI_SUBJECT_SUPPORT_LABEL, ...(teacher.subjects || [])];
      } else if (!b.multiSubjectSupport && hasLabel) {
        const remaining = (teacher.subjects || []).filter(
          (s) => s.toLowerCase() !== MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase(),
        );
        teacher.subjects = remaining.length > 0 ? remaining : teacher.subjects;
      }
    }
    if (typeof b.degree === 'string' && b.degree.trim()) teacher.degree = b.degree.trim().slice(0, 140);
    if (b.experienceYears !== undefined) teacher.experienceYears = Math.max(0, Math.min(60, Number(b.experienceYears) || 0));
    if (typeof b.phone === 'string') teacher.phone = normalizePhoneVN(b.phone) || b.phone.trim().slice(0, 40);
    if (typeof b.email === 'string') {
      const cleaned = b.email.trim().toLowerCase();
      teacher.email = cleaned && cleaned.includes('@') ? cleaned.slice(0, 160) : undefined;
    }
    if (typeof b.roomDefault === 'string' && b.roomDefault.trim()) teacher.roomDefault = normalizeRoomInput(b.roomDefault).slice(0, 60);
    if (b.status === 'ACTIVE' || b.status === 'ON_LEAVE') teacher.status = b.status;
    if (Array.isArray(b.availability)) {
      teacher.availability = b.availability.map(String).filter((k) => ALL_SHIFT_KEYS.includes(k));
    }
    applyTeacherCapabilityPatch(teacher, b, db);
    applyTeacherAvatarPatch(teacher, b);
    if (teacher.teacherGroup === 'SUBJECT' && Array.isArray(teacher.subjects) && teacher.subjects.length > 0) {
      db.subjectCatalog = sanitizeSubjectCatalog(db.subjectCatalog, teacher.subjects);
    }
    const synced = cascadeSyncTeacherUpdate(db, teacher, oldName, oldShort);
    await saveState(env, db);
    return json({ teacher, synced });
  }


  if (method === 'POST' && pathname === '/api/v1/teachers/bulk-import') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ rows?: Record<string, unknown>[] }>();
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ error: 'Chưa có dòng dữ liệu giáo viên nào để nhập.' }, 400);
    const db = await loadState(env);
    const result = bulkUpsertTeachers(db, rows);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'TEACHERS_BULK_IMPORT',
      targetLabel: `${result.added} mới · ${result.updated} cập nhật`,
      detail: `Nhập hàng loạt giáo viên (Bỏ qua: ${result.skipped}).`,
    });
    await saveState(env, db);
    return json(result);
  }


  if (method === 'POST' && pathname === '/api/v1/teachers/bulk-patch') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ ids?: string[]; patch?: BulkTeacherPatch; expectedVersion?: number }>();
    const ids = Array.isArray(b.ids) ? b.ids : [];
    if (ids.length === 0) return json({ error: 'Vui lòng chọn ít nhất 1 giáo viên để cập nhật hàng loạt.' }, 400);
    const db = await loadState(env);
    const expectedVersion = readExpectedVersion(request, b);
    if (expectedVersion && expectedVersion !== (db.stateVersion || 1)) {
      throw new WorkerStateConflictError(db.stateVersion || 1);
    }
    const result = applyBulkPatchTeachers(db, ids, b.patch || {}, {
      email: user!.email,
      role: user!.role,
    });
    const nextVersion = await saveState(env, db, expectedVersion);
    return json({ ...result, teachers: db.teachers, stateVersion: nextVersion });
  }


  const delTeacherMatch = pathname.match(/^\/api\/v1\/teachers\/([^/]+)$/);
  if (method === 'DELETE' && delTeacherMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const teacher = db.teachers.find((t) => t.id === delTeacherMatch[1]);
    if (!teacher) return json({ error: 'Không tìm thấy hồ sơ giáo viên.' }, 404);
    const b = await readJson<{ confirmName?: string; reason?: string }>();
    if (!isExactConfirmNameMatch(String(b.confirmName || ''), teacher.name)) {
      return json(
        { error: `Tên xác nhận chưa khớp. Vui lòng nhập chính xác "${teacher.name}" để xóa hồ sơ giáo viên.` },
        400,
      );
    }
    const affectedSlots = db.timetable.filter((sl) => sl.teacherId === teacher.id);
    db.timetable = db.timetable.filter((sl) => sl.teacherId !== teacher.id);
    db.teacherLeaves = db.teacherLeaves.filter((lv) => lv.teacherId !== teacher.id);
    if (affectedSlots.length > 0) {
      recordTimetableChange(db, {
        action: 'REMOVED',
        updatedBy: user!.email,
        summary: `Gỡ ${affectedSlots.length} ca TKB của ${teacher.shortName} sau khi xóa & lưu trữ hồ sơ giáo viên`,
        affectedTeacherIds: [teacher.id],
      });
    }
    const archived = {
      id: `arch-tc-${Date.now()}`,
      originalId: teacher.id,
      name: teacher.name,
      shortName: teacher.shortName,
      teacherGroup: teacher.teacherGroup,
      subjects: [...(teacher.subjects || [])],
      archivedAt: new Date().toISOString(),
      archivedBy: user!.email,
      reason: String(b.reason || '').trim().slice(0, 300) || 'Xóa theo yêu cầu quản trị',
      removedTimetableSlotsCount: affectedSlots.length,
      snapshot: structuredClone(teacher),
    };
    if (!Array.isArray(db.archivedTeachers)) db.archivedTeachers = [];
    db.archivedTeachers.unshift(archived);
    db.teachers = db.teachers.filter((t) => t.id !== teacher.id);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'TEACHER_ARCHIVED_DELETED',
      target: teacher.id,
      targetLabel: `${teacher.name} (${teacher.shortName})`,
      detail: `Đã xóa hồ sơ giáo viên & gỡ ${affectedSlots.length} ca trên TKB.`,
    });
    await saveState(env, db);
    return json({ deleted: true, archived, removedTimetableSlotsCount: affectedSlots.length });
  }


  return null;
}
