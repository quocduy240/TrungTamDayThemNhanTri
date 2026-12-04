import type {
  CenterClassConfig,
  ReviewGroup,
  SiteConfig,
  Student,
  Teacher,
  TimetableChangeEvent,
  TimetableChangeSnapshot,
  TimetableSlot,
} from '../types';
import {
  buildNtHeaderLogoHtml,
  buildNtWatermarkLayerHtml,
  buildNtWatermarkPrintCss,
  resolveContactLinks,
} from './brandWatermark';
import { inferGradeFromClassName } from './schoolTimetableUtils';
import { slotToSnapshot } from './teacherSelfService';

export function normalizeClassKey(name?: string | null): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function normalizeReviewGroupName(name?: string | null): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeGroupKey(name?: string | null): string {
  return normalizeReviewGroupName(name).toLowerCase();
}

export function makeReviewGroupCompositeKey(centerClass: string, groupName: string): string {
  return `${normalizeClassKey(centerClass)}::${normalizeGroupKey(groupName)}`;
}

export function studentBelongsToCenterClass(student: Student, centerClass: string): boolean {
  const target = normalizeClassKey(centerClass);
  if (!target) return false;
  if (normalizeClassKey(student.centerClass) === target) return true;
  if (Array.isArray(student.enrolledClasses)) {
    return student.enrolledClasses.some((c) => normalizeClassKey(c) === target);
  }
  return false;
}

function makeDeterministicGroupId(centerClass: string, name: string): string {
  const slug = `${centerClass}-${name}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 40);
  return `rg-${slug || 'nhom'}`;
}

/**
 * Pure domain reconciler (Modular Monolith):
 * 1. Normalizes stored ReviewGroups and enforces unique student membership per centerClass.
 * 2. Auto-bootstraps missing ReviewGroups from existing TRA_BAI timetable slots (zero mock data).
 * 3. Sorts deterministically by grade -> centerClass -> group name.
 */
export function reconcileReviewGroupsFromState(
  existingGroups: ReviewGroup[] | undefined,
  timetable: TimetableSlot[] | undefined,
  students: Student[] | undefined,
  centerClasses?: CenterClassConfig[],
): ReviewGroup[] {
  const classGradeMap = new Map<string, number>();
  for (const cc of centerClasses || []) {
    if (cc.name) classGradeMap.set(normalizeClassKey(cc.name), cc.grade);
  }
  for (const st of students || []) {
    if (st.centerClass && !classGradeMap.has(normalizeClassKey(st.centerClass))) {
      classGradeMap.set(normalizeClassKey(st.centerClass), st.grade);
    }
  }

  const validStudentIds = new Set((students || []).map((s) => s.id));
  const byComposite = new Map<string, ReviewGroup>();

  const resolveGrade = (centerClass: string, fallback?: number): number => {
    const mapped = classGradeMap.get(normalizeClassKey(centerClass));
    if (typeof mapped === 'number' && mapped >= 1 && mapped <= 12) return mapped;
    if (typeof fallback === 'number' && fallback >= 1 && fallback <= 12) return fallback;
    return inferGradeFromClassName(centerClass);
  };

  for (const raw of existingGroups || []) {
    const centerClass = String(raw.centerClass || '').trim();
    const name = normalizeReviewGroupName(raw.name);
    if (!centerClass || !name) continue;
    const key = makeReviewGroupCompositeKey(centerClass, name);
    const cleanedStudentIds = Array.from(
      new Set((raw.studentIds || []).filter((sid) => validStudentIds.has(sid))),
    );
    byComposite.set(key, {
      id: raw.id || makeDeterministicGroupId(centerClass, name),
      centerClass,
      grade: resolveGrade(centerClass, raw.grade),
      name,
      tutorTeacherId: raw.tutorTeacherId || undefined,
      tutorTeacherName: raw.tutorTeacherName || undefined,
      room: raw.room ? String(raw.room).trim() : undefined,
      studentIds: cleanedStudentIds,
      note: raw.note ? String(raw.note).trim() : undefined,
      active: raw.active !== false,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }

  // Bootstrap / enrich from existing TRA_BAI slots on the official timetable
  for (const slot of timetable || []) {
    if (slot.slotType !== 'TRA_BAI') continue;
    const centerClass = String(slot.centerClass || '').trim();
    if (!centerClass) continue;
    const name = normalizeReviewGroupName(slot.groupLabel) || 'Nhóm 1';
    const key = makeReviewGroupCompositeKey(centerClass, name);
    const existing = byComposite.get(key);
    const slotStudentIds = (slot.studentIds || []).filter((sid) => validStudentIds.has(sid));
    if (!existing) {
      byComposite.set(key, {
        id: makeDeterministicGroupId(centerClass, name),
        centerClass,
        grade: resolveGrade(centerClass),
        name,
        tutorTeacherId: slot.teacherId || undefined,
        tutorTeacherName: slot.teacherName || undefined,
        room: slot.room || undefined,
        studentIds: Array.from(new Set(slotStudentIds)),
        note: slot.note || undefined,
        active: true,
      });
    } else {
      if (!existing.tutorTeacherId && slot.teacherId) {
        existing.tutorTeacherId = slot.teacherId;
        existing.tutorTeacherName = slot.teacherName;
      }
      if (!existing.room && slot.room) {
        existing.room = slot.room;
      }
      if (existing.studentIds.length === 0 && slotStudentIds.length > 0) {
        existing.studentIds = Array.from(new Set(slotStudentIds));
      }
    }
  }

  // Enforce invariant: each student belongs to at most 1 ReviewGroup per centerClass
  const claimedByClass = new Map<string, Set<string>>();
  const result = Array.from(byComposite.values()).sort((a, b) => {
    if (a.grade !== b.grade) return a.grade - b.grade;
    const clsCmp = a.centerClass.localeCompare(b.centerClass, 'vi');
    if (clsCmp !== 0) return clsCmp;
    return a.name.localeCompare(b.name, 'vi', { numeric: true });
  });

  for (const grp of result) {
    const classKey = normalizeClassKey(grp.centerClass);
    let claimed = claimedByClass.get(classKey);
    if (!claimed) {
      claimed = new Set<string>();
      claimedByClass.set(classKey, claimed);
    }
    const deduped: string[] = [];
    for (const sid of grp.studentIds) {
      if (!claimed.has(sid)) {
        claimed.add(sid);
        deduped.push(sid);
      }
    }
    grp.studentIds = deduped;
  }

  return result;
}

/**
 * Returns all TRA_BAI timetable slots linked to a given ReviewGroup.
 */
export function getReviewGroupLinkedSlots(
  group: Pick<ReviewGroup, 'centerClass' | 'name'>,
  timetable: TimetableSlot[] | undefined,
): TimetableSlot[] {
  const clsKey = normalizeClassKey(group.centerClass);
  const grpKey = normalizeGroupKey(group.name);
  return (timetable || []).filter((slot) => {
    if (slot.slotType !== 'TRA_BAI') return false;
    if (normalizeClassKey(slot.centerClass) !== clsKey) return false;
    const slotGrpKey = normalizeGroupKey(slot.groupLabel || 'Nhóm 1');
    return slotGrpKey === grpKey;
  });
}

export interface ReviewGroupPendingTimetableChange {
  action: TimetableChangeEvent['action'];
  slotId?: string;
  updatedBy: string;
  summary: string;
  before?: TimetableChangeSnapshot;
  after?: TimetableChangeSnapshot;
  affectedTeacherIds?: string[];
}

export interface ReviewGroupTimetableSyncResult {
  updatedSlotsCount: number;
  conflictSlots: {
    slotId: string;
    day: string;
    shift: string;
    timeRange: string;
    reason: string;
  }[];
  changes: ReviewGroupPendingTimetableChange[];
}

/**
 * 2-Way Sync (ReviewGroup -> Timetable TRA_BAI slots):
 * Safely updates matching TRA_BAI slots' groupLabel, studentIds, room, and teacher (only if teacher is free on that shift).
 */
export function syncReviewGroupToTimetable(params: {
  group: ReviewGroup;
  previousName?: string;
  timetable: TimetableSlot[];
  teachers: Teacher[];
  actorName: string;
}): ReviewGroupTimetableSyncResult {
  const { group, previousName, timetable, teachers, actorName } = params;
  const matchName = normalizeReviewGroupName(previousName || group.name);
  const targetSlots = getReviewGroupLinkedSlots(
    { centerClass: group.centerClass, name: matchName },
    timetable,
  );

  const teacherObj = group.tutorTeacherId
    ? teachers.find((t) => t.id === group.tutorTeacherId)
    : undefined;

  let updatedSlotsCount = 0;
  const conflictSlots: ReviewGroupTimetableSyncResult['conflictSlots'] = [];
  const changes: ReviewGroupPendingTimetableChange[] = [];

  for (const slot of targetSlots) {
    const beforeSnap = slotToSnapshot(slot);
    let slotChanged = false;

    if (normalizeGroupKey(slot.groupLabel || 'Nhóm 1') !== normalizeGroupKey(group.name)) {
      slot.groupLabel = group.name;
      slotChanged = true;
    }

    const prevIds = JSON.stringify([...(slot.studentIds || [])].sort());
    const nextIds = JSON.stringify([...group.studentIds].sort());
    if (prevIds !== nextIds) {
      slot.studentIds = [...group.studentIds];
      slotChanged = true;
    }

    if (group.room && group.room !== slot.room) {
      slot.room = group.room;
      slotChanged = true;
    }

    if (group.tutorTeacherId && slot.teacherId !== group.tutorTeacherId) {
      const busyConflict = timetable.find(
        (other) =>
          other.id !== slot.id &&
          other.status !== 'OFF' &&
          other.day === slot.day &&
          other.period === slot.period &&
          other.shift === slot.shift &&
          other.teacherId === group.tutorTeacherId,
      );

      if (busyConflict) {
        conflictSlots.push({
          slotId: slot.id,
          day: slot.day,
          shift: slot.shift,
          timeRange: slot.timeRange,
          reason: `GV ${teacherObj?.name || group.tutorTeacherName || ''} đang bận lớp ${busyConflict.centerClass} (${busyConflict.subject})`,
        });
      } else {
        const oldTeacherId = slot.teacherId;
        slot.teacherId = group.tutorTeacherId;
        slot.teacherName = teacherObj?.shortName || teacherObj?.name || group.tutorTeacherName || slot.teacherName;
        slotChanged = true;

        const affectedIds = Array.from(new Set([oldTeacherId, slot.teacherId].filter(Boolean)));
        changes.push({
          action: 'UPDATED',
          slotId: slot.id,
          updatedBy: actorName,
          summary: `Đồng bộ Nhóm trả bài "${group.name}" (${group.centerClass}): đổi GV Kiểm & trả bài sang ${slot.teacherName}`,
          before: beforeSnap,
          after: slotToSnapshot(slot),
          affectedTeacherIds: affectedIds,
        });
      }
    } else if (slotChanged) {
      changes.push({
        action: 'UPDATED',
        slotId: slot.id,
        updatedBy: actorName,
        summary: `Đồng bộ Nhóm trả bài "${group.name}" (${group.centerClass}): cập nhật sĩ số ${group.studentIds.length} HS`,
        before: beforeSnap,
        after: slotToSnapshot(slot),
        affectedTeacherIds: slot.teacherId ? [slot.teacherId] : [],
      });
    }

    if (slotChanged) {
      updatedSlotsCount += 1;
    }
  }

  return { updatedSlotsCount, conflictSlots, changes };
}

/**
 * Reverse 2-Way Sync (Timetable TRA_BAI slot -> ReviewGroups):
 * Whenever a TRA_BAI slot is created or updated in Timetable Management,
 * keeps the matching ReviewGroup in lockstep (teacher, room, and studentIds).
 */
export function syncTimetableSlotToReviewGroups(params: {
  slot: TimetableSlot;
  existingGroups: ReviewGroup[] | undefined;
  students: Student[];
  centerClasses?: CenterClassConfig[];
}): ReviewGroup[] {
  const { slot, existingGroups, students, centerClasses } = params;
  const groups = reconcileReviewGroupsFromState(existingGroups, [slot], students, centerClasses);
  if (slot.slotType !== 'TRA_BAI') return groups;

  const grpName = normalizeReviewGroupName(slot.groupLabel) || 'Nhóm 1';
  const key = makeReviewGroupCompositeKey(slot.centerClass, grpName);
  const nowIso = new Date().toISOString();

  const updated = groups.map((g) => {
    if (makeReviewGroupCompositeKey(g.centerClass, g.name) !== key) return g;
    return {
      ...g,
      tutorTeacherId: slot.teacherId || g.tutorTeacherId,
      tutorTeacherName: slot.teacherName || g.tutorTeacherName,
      room: slot.room || g.room,
      studentIds:
        slot.studentIds && slot.studentIds.length > 0
          ? Array.from(new Set(slot.studentIds))
          : g.studentIds,
      updatedAt: nowIso,
    };
  });

  return updated;
}

/**
 * Assigns or moves one or more students to a target ReviewGroup (or null = Unassigned)
 * within a given centerClass while preserving the 1-group-per-class invariant.
 */
export function applyStudentGroupAssignment(params: {
  groups: ReviewGroup[];
  centerClass: string;
  studentIds: string[];
  targetGroupId: string | null;
}): { updatedGroups: ReviewGroup[]; touchedGroupIds: string[] } {
  const { groups, centerClass, studentIds, targetGroupId } = params;
  const classKey = normalizeClassKey(centerClass);
  const movingSet = new Set(studentIds);
  const nowIso = new Date().toISOString();
  const touched = new Set<string>();

  const updatedGroups = groups.map((g) => {
    if (normalizeClassKey(g.centerClass) !== classKey) return g;

    const hadAny = g.studentIds.some((id) => movingSet.has(id));
    const filtered = g.studentIds.filter((id) => !movingSet.has(id));

    if (targetGroupId && g.id === targetGroupId) {
      const merged = Array.from(new Set([...filtered, ...studentIds]));
      if (merged.length !== g.studentIds.length || !hadAny) {
        touched.add(g.id);
      }
      return { ...g, studentIds: merged, updatedAt: nowIso };
    }

    if (hadAny) {
      touched.add(g.id);
      return { ...g, studentIds: filtered, updatedAt: nowIso };
    }
    return g;
  });

  return { updatedGroups, touchedGroupIds: Array.from(touched) };
}

export interface AutoSplitPlanInput {
  centerClass: string;
  grade: number;
  groupCount: number;
  mode: 'ONLY_UNASSIGNED' | 'REBALANCE_ALL';
  studentsInClass: Student[];
  existingClassGroups: ReviewGroup[];
  tutorTeachers: Teacher[];
  defaultRoom?: string;
}

/**
 * Pure balanced auto-split distributor for a centerClass.
 * Creates needed ReviewGroups ("Nhóm 1", "Nhóm 2", ...), assigns distinct TUTOR_REVIEW teachers
 * when available, and balances students evenly across groups.
 */
export function computeAutoSplitGroups(input: AutoSplitPlanInput): ReviewGroup[] {
  const {
    centerClass,
    grade,
    groupCount,
    mode,
    studentsInClass,
    existingClassGroups,
    tutorTeachers,
    defaultRoom,
  } = input;

  const safeCount = Math.max(1, Math.min(8, Math.round(groupCount || 2)));
  const nowIso = new Date().toISOString();
  const prioritizedTutors = [
    ...tutorTeachers.filter((t) => t.teacherGroup === 'TUTOR_REVIEW'),
    ...tutorTeachers.filter((t) => t.teacherGroup !== 'TUTOR_REVIEW'),
  ];

  // Start from existing groups (ordered) and create up to safeCount
  const working: ReviewGroup[] = existingClassGroups
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
    .map((g) => ({
      ...g,
      studentIds: mode === 'REBALANCE_ALL' ? [] : [...g.studentIds],
      updatedAt: nowIso,
    }));

  const usedTeacherIds = new Set(working.map((g) => g.tutorTeacherId).filter(Boolean));
  const usedNames = new Set(working.map((g) => normalizeGroupKey(g.name)));

  let seq = 1;
  while (working.length < safeCount) {
    while (usedNames.has(normalizeGroupKey(`Nhóm ${seq}`))) {
      seq += 1;
    }
    const name = `Nhóm ${seq}`;
    usedNames.add(normalizeGroupKey(name));
    const nextTutor =
      prioritizedTutors.find((t) => !usedTeacherIds.has(t.id)) || prioritizedTutors[working.length % Math.max(1, prioritizedTutors.length)];
    if (nextTutor) usedTeacherIds.add(nextTutor.id);

    working.push({
      id: makeDeterministicGroupId(centerClass, `${name}-${Date.now().toString(36)}-${seq}`),
      centerClass,
      grade,
      name,
      tutorTeacherId: nextTutor?.id,
      tutorTeacherName: nextTutor?.name,
      room: defaultRoom || undefined,
      studentIds: [],
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    seq += 1;
  }

  const alreadyAssigned = new Set(working.flatMap((g) => g.studentIds));
  const orderedStudents = studentsInClass
    .slice()
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  const toPlace =
    mode === 'REBALANCE_ALL'
      ? orderedStudents
      : orderedStudents.filter((s) => !alreadyAssigned.has(s.id));

  // Greedy least-loaded balancing so group sizes stay within ±1 student
  for (const st of toPlace) {
    let targetIdx = 0;
    for (let i = 1; i < working.length; i++) {
      if (working[i].studentIds.length < working[targetIdx].studentIds.length) {
        targetIdx = i;
      }
    }
    working[targetIdx].studentIds.push(st.id);
  }

  return working;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates an official A4 Printable HTML roster for 1 or all ReviewGroups in a class
 * with Nhân Trí NT Logo header + diagonal faint watermark + Cô Mẫn contact footer.
 */
export function buildReviewGroupsPrintHtml(params: {
  title: string;
  subtitle?: string;
  groups: ReviewGroup[];
  students: Student[];
  timetable: TimetableSlot[];
  siteConfig?: Partial<SiteConfig>;
}): string {
  const { title, subtitle, groups, students, timetable, siteConfig } = params;
  const contact = resolveContactLinks(siteConfig);
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const printedDate = new Date().toLocaleDateString('vi-VN');

  const sectionsHtml = groups
    .map((grp) => {
      const members = grp.studentIds
        .map((id) => studentMap.get(id))
        .filter((s): s is Student => Boolean(s))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
      const linkedSlots = getReviewGroupLinkedSlots(grp, timetable);
      const scheduleText =
        linkedSlots.length > 0
          ? linkedSlots.map((sl) => `${sl.day} (${sl.timeRange}) · P.${sl.room}`).join(' | ')
          : 'Chưa xếp ca Trả bài trên TKB';

      const rowsHtml =
        members.length === 0
          ? `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:14px;">Chưa có học sinh trong nhóm này.</td></tr>`
          : members
              .map(
                (st, idx) => `
                <tr>
                  <td style="text-align:center;font-variant-numeric:tabular-nums;">${idx + 1}</td>
                  <td style="font-family:monospace;font-size:11px;">${escapeHtml(st.code)}</td>
                  <td style="font-weight:600;color:#0f172a;">${escapeHtml(st.fullName)}</td>
                  <td>${escapeHtml(st.schoolClass || '—')}</td>
                  <td style="font-variant-numeric:tabular-nums;">${escapeHtml(st.parentPhone || '—')}</td>
                  <td style="color:#64748b;"></td>
                </tr>`,
              )
              .join('');

      return `
        <section class="group-section">
          <div class="group-meta">
            <div>
              <div class="group-name">${escapeHtml(grp.centerClass)} · ${escapeHtml(grp.name)}</div>
              <div class="group-sub">
                GV Kiểm &amp; trả bài: <strong>${escapeHtml(grp.tutorTeacherName || 'Chưa phân công')}</strong>
                &nbsp;·&nbsp; Sĩ số: <strong>${members.length} HS</strong>
                ${grp.room ? `&nbsp;·&nbsp; Phòng: <strong>${escapeHtml(grp.room)}</strong>` : ''}
              </div>
              <div class="group-sub">Lịch trả bài liên kết: ${escapeHtml(scheduleText)}</div>
              ${grp.note ? `<div class="group-sub">Ghi chú: ${escapeHtml(grp.note)}</div>` : ''}
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width:42px;text-align:center;">STT</th>
                <th style="width:100px;">Mã HS</th>
                <th>Họ và tên học sinh</th>
                <th style="width:95px;">Lớp trường</th>
                <th style="width:115px;">SĐT Phụ huynh</th>
                <th style="width:150px;">Kiểm bài / Ghi chú</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </section>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 20px;
      background: #fff;
      font-size: 12px;
      line-height: 1.45;
    }
    ${buildNtWatermarkPrintCss()}
    .doc-shell { position: relative; z-index: 1; }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 12px;
      margin-bottom: 16px;
      gap: 16px;
    }
    .brand-left { display: flex; align-items: center; gap: 12px; }
    .brand-name { font-size: 14px; font-weight: 800; color: #1e3a8a; }
    .brand-sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .doc-title-wrap { text-align: right; }
    .doc-title { font-size: 16px; font-weight: 800; color: #0f172a; margin: 0; }
    .doc-sub { font-size: 11px; color: #475569; margin-top: 3px; }
    .group-section { margin-bottom: 20px; break-inside: avoid; }
    .group-meta {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 8px;
    }
    .group-name { font-size: 14px; font-weight: 800; color: #1e3a8a; }
    .group-sub { font-size: 11.5px; color: #334155; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #eff6ff; color: #1e3a8a; font-weight: 700; font-size: 11px; }
    .doc-footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #475569;
    }
  </style>
</head>
<body>
  ${buildNtWatermarkLayerHtml({ domain: contact.domain })}
  <div class="doc-shell">
    <header class="doc-header">
      <div class="brand-left">
        ${buildNtHeaderLogoHtml(undefined, 44)}
        <div>
          <div class="brand-name">${escapeHtml(contact.centerName)}</div>
          <div class="brand-sub">${escapeHtml(contact.domain)} · Hotline/Zalo Cô Mẫn: ${escapeHtml(contact.hotlineLabel)}</div>
        </div>
      </div>
      <div class="doc-title-wrap">
        <h1 class="doc-title">${escapeHtml(title)}</h1>
        <div class="doc-sub">${escapeHtml(subtitle || `Ngày in: ${printedDate}`)}</div>
      </div>
    </header>
    ${sectionsHtml}
    <footer class="doc-footer">
      <span>${escapeHtml(contact.centerName)} · ${escapeHtml(contact.campus1)}</span>
      <span>Ngày xuất: ${escapeHtml(printedDate)} · Zalo Cô Mẫn: ${escapeHtml(contact.hotlineLabel)}</span>
    </footer>
  </div>
</body>
</html>`;
}
