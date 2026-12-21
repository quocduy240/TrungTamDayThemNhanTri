import { describe, expect, it } from 'vitest';
import {
  ALL_SHIFT_KEYS,
  evaluateSlotConstraints,
  findCrossCampusAdjacentSlot,
  makeShiftKey,
  resolveCampusFromRoom,
  type ConstraintContext,
  type SlotCandidate,
} from '../src/lib/timetableEngine';
import { annotateSchoolScheduleConflicts } from '../src/lib/schoolTimetableUtils';
import type { Room, SchoolScheduleItem, Teacher, TeacherLeave, TimetableSlot } from '../src/types';

function makeBaseContext(overrides: Partial<ConstraintContext> = {}): ConstraintContext {
  const rooms: Room[] = [
    { id: 'r-cs1-1', code: 'P101', name: 'Phòng 1 (CS1)', campus: 'CS1', capacity: 20, active: true },
    { id: 'r-cs1-2', code: 'P102', name: 'Phòng 2 (CS1)', campus: 'CS1', capacity: 20, active: true },
    { id: 'r-cs2-1', code: 'P201', name: 'Phòng 1 (CS2)', campus: 'CS2', capacity: 20, active: true },
  ];

  const teachers: Teacher[] = [
    {
      id: 't-duy',
      name: 'Nguyễn Quốc Duy',
      shortName: 'Thầy Duy',
      degree: 'Thạc sĩ Toán học',
      experienceYears: 10,
      phone: '0383884575',
      roomDefault: 'Phòng 1 (CS1)',
      teacherGroup: 'SUBJECT',
      subjects: ['Toán'],
      campuses: ['CS1', 'CS2'],
      teachableGrades: [6, 7, 8, 9, 10, 11, 12],
      availability: [...ALL_SHIFT_KEYS],
      status: 'ACTIVE',
    },
    {
      id: 't-lan',
      name: 'Trần Ngọc Lan',
      shortName: 'Cô Lan',
      degree: 'Cử nhân Sư phạm',
      experienceYears: 5,
      phone: '0911000111',
      roomDefault: 'Phòng 2 (CS1)',
      teacherGroup: 'TUTOR_REVIEW',
      subjects: ['Hỗ trợ nhiều môn'],
      multiSubjectSupport: true,
      campuses: ['CS1', 'CS2'],
      availability: [...ALL_SHIFT_KEYS],
      status: 'ACTIVE',
    },
    {
      id: 't-hung',
      name: 'Phạm Văn Hùng',
      shortName: 'Thầy Hùng',
      degree: 'Cử nhân Sư phạm',
      experienceYears: 4,
      phone: '0911000222',
      roomDefault: 'Phòng 1 (CS2)',
      teacherGroup: 'TUTOR_REVIEW',
      subjects: ['Hỗ trợ nhiều môn'],
      multiSubjectSupport: true,
      campuses: ['CS1', 'CS2'],
      availability: [...ALL_SHIFT_KEYS],
      status: 'ACTIVE',
    },
  ];

  const existingSlot: TimetableSlot = {
    id: 'slot-1',
    weekLabel: 'Tuần 1',
    day: 'T2',
    period: 'TOI',
    shift: 'CA_1',
    timeRange: '17:30–19:00',
    centerClass: 'Toán 9A1',
    subject: 'Toán',
    teacherId: 't-duy',
    teacherName: 'Thầy Duy',
    roomId: 'r-cs1-1',
    room: 'Phòng 1 (CS1)',
    campus: 'CS1',
    slotType: 'MAIN',
    status: 'SCHEDULED',
  };

  return {
    timetable: [existingSlot],
    teachers,
    rooms,
    students: [],
    leaves: [],
    ...overrides,
  };
}

describe('Timetable Constraint Engine & School Schedule Conflict Detection', () => {
  it('blocks teacher double-booking in the same shift', () => {
    const ctx = makeBaseContext();
    const candidate: SlotCandidate = {
      day: 'T2',
      period: 'TOI',
      shift: 'CA_1',
      centerClass: 'Toán 8A1',
      subject: 'Toán',
      teacherId: 't-duy',
      roomId: 'r-cs1-2',
      room: 'Phòng 2 (CS1)',
      campus: 'CS1',
      slotType: 'MAIN',
    };

    const res = evaluateSlotConstraints(candidate, ctx);
    expect(res.valid).toBe(false);
    expect(res.hardConflicts.some((c) => c.includes('Trùng giờ'))).toBe(true);
    expect(res.roomOnlyConflict).toBe(false);
  });

  it('detects room double-booking and prioritizes free rooms in the same campus', () => {
    const ctx = makeBaseContext();
    const candidate: SlotCandidate = {
      day: 'T2',
      period: 'TOI',
      shift: 'CA_1',
      centerClass: 'Toán 7A1',
      subject: 'Trả bài',
      teacherId: 't-lan',
      roomId: 'r-cs1-1',
      room: 'Phòng 1 (CS1)',
      campus: 'CS1',
      slotType: 'TRA_BAI',
    };

    const res = evaluateSlotConstraints(candidate, ctx);
    expect(res.valid).toBe(false);
    expect(res.roomOnlyConflict).toBe(true);
    expect(res.hardConflicts.some((c) => c.includes('Trùng phòng học'))).toBe(true);
    expect(res.suggestedFreeRooms[0]?.id).toBe('r-cs1-2'); // CS1 room suggested before CS2 room
  });

  it('enforces mutual exclusion between MAIN and TRA_BAI for same class, while allowing parallel distinct small groups', () => {
    const ctx = makeBaseContext();
    // Same class Toán 9A1 trying to schedule TRA_BAI during MAIN slot -> hard conflict
    const mainVsReview = evaluateSlotConstraints(
      {
        day: 'T2',
        period: 'TOI',
        shift: 'CA_1',
        centerClass: 'Toán 9A1',
        groupLabel: 'Nhóm 1',
        subject: 'Trả bài',
        teacherId: 't-lan',
        roomId: 'r-cs1-2',
        room: 'Phòng 2 (CS1)',
        campus: 'CS1',
        slotType: 'TRA_BAI',
      },
      ctx,
    );
    expect(mainVsReview.valid).toBe(false);
    expect(mainVsReview.hardConflicts.some((c) => c.includes('Xung đột TKB Phụ ↔ TKB Chính'))).toBe(true);

    // Two parallel TRA_BAI small groups (Nhóm 1 and Nhóm 2) for Toán 8A1 on T3 TOI CA_1 -> ALLOWED
    const ctxParallel = makeBaseContext({
      timetable: [
        {
          id: 'tb-1',
          weekLabel: 'Tuần 1',
          day: 'T3',
          period: 'TOI',
          shift: 'CA_1',
          timeRange: '17:30–19:00',
          centerClass: 'Toán 8A1',
          groupLabel: 'Nhóm 1',
          subject: 'Trả bài',
          teacherId: 't-lan',
          teacherName: 'Cô Lan',
          roomId: 'r-cs1-1',
          room: 'Phòng 1 (CS1)',
          campus: 'CS1',
          slotType: 'TRA_BAI',
          status: 'SCHEDULED',
        },
      ],
    });
    const parallelOk = evaluateSlotConstraints(
      {
        day: 'T3',
        period: 'TOI',
        shift: 'CA_1',
        centerClass: 'Toán 8A1',
        groupLabel: 'Nhóm 2',
        subject: 'Trả bài',
        teacherId: 't-hung',
        roomId: 'r-cs1-2',
        room: 'Phòng 2 (CS1)',
        campus: 'CS1',
        slotType: 'TRA_BAI',
      },
      ctxParallel,
    );
    expect(parallelOk.valid).toBe(true);
    expect(parallelOk.hardConflicts).toEqual([]);
  });

  it('warns on cross-campus CS1 <-> CS2 adjacent evening shifts', () => {
    const ctx = makeBaseContext();
    expect(resolveCampusFromRoom(ctx.rooms[2])).toBe('CS2');

    // Existing slot: Thầy Duy at CS1 on T2 TOI CA_1 (17:30-19:00)
    // New slot: Thầy Duy at CS2 on T2 TOI CA_2 (19:00-20:30)
    const adj = findCrossCampusAdjacentSlot('t-duy', 'T2', 'TOI', 'CA_2', 'CS2', ctx);
    expect(adj?.id).toBe('slot-1');

    const res = evaluateSlotConstraints(
      {
        day: 'T2',
        period: 'TOI',
        shift: 'CA_2',
        centerClass: 'Toán 10A1',
        subject: 'Toán',
        teacherId: 't-duy',
        roomId: 'r-cs2-1',
        room: 'Phòng 1 (CS2)',
        campus: 'CS2',
        slotType: 'MAIN',
      },
      ctx,
    );
    expect(res.valid).toBe(true);
    expect(res.warnings.some((w) => w.includes('Di chuyển liên cơ sở CS1 ↔ CS2'))).toBe(true);
  });

  it('blocks slots outside teacher availability grid (school hours) or during approved/pending teacher leave', () => {
    const restrictedAvailability = ALL_SHIFT_KEYS.filter((k) => k !== makeShiftKey('T4', 'SANG', 'CA_1'));
    const leave: TeacherLeave = {
      id: 'lv-1',
      teacherId: 't-duy',
      teacherName: 'Thầy Duy',
      day: 'T5',
      period: 'TOI',
      shift: 'CA_1',
      dateLabel: '2026-10-15',
      reason: 'Họp chuyên môn tại trường',
      status: 'APPROVED',
      createdAt: '2026-10-01T00:00:00Z',
      createdBy: 'admin@daythemnhantri.com',
    };

    const ctx = makeBaseContext({
      teachers: makeBaseContext().teachers.map((t) =>
        t.id === 't-duy' ? { ...t, availability: restrictedAvailability } : t,
      ),
      leaves: [leave],
    });

    const unavailableRes = evaluateSlotConstraints(
      {
        day: 'T4',
        period: 'SANG',
        shift: 'CA_1',
        centerClass: 'Toán 9A1',
        subject: 'Toán',
        teacherId: 't-duy',
        roomId: 'r-cs1-1',
        room: 'Phòng 1 (CS1)',
        campus: 'CS1',
        slotType: 'MAIN',
      },
      ctx,
    );
    expect(unavailableRes.valid).toBe(false);
    expect(unavailableRes.hardConflicts.some((c) => c.includes('Ngoài khung giờ rảnh'))).toBe(true);

    const onLeaveRes = evaluateSlotConstraints(
      {
        day: 'T5',
        period: 'TOI',
        shift: 'CA_1',
        centerClass: 'Toán 9A1',
        subject: 'Toán',
        teacherId: 't-duy',
        roomId: 'r-cs1-1',
        room: 'Phòng 1 (CS1)',
        campus: 'CS1',
        slotType: 'MAIN',
      },
      ctx,
    );
    expect(onLeaveRes.valid).toBe(false);
    expect(onLeaveRes.leaveWarning?.id).toBe('lv-1');
    expect(onLeaveRes.hardConflicts.some((c) => c.includes('Giáo viên nghỉ đột xuất'))).toBe(true);
  });

  it('detects overlap between a student official school timetable and center timetable slots', () => {
    const centerSlots: TimetableSlot[] = [
      {
        id: 'center-t2-chieu',
        weekLabel: 'Tuần 1',
        day: 'T2',
        period: 'CHIEU',
        shift: 'CA_2',
        timeRange: '15:15–16:45',
        centerClass: 'Toán 9A1',
        subject: 'Toán',
        teacherId: 't-duy',
        teacherName: 'Thầy Duy',
        room: 'Phòng 1 (CS1)',
        slotType: 'MAIN',
        status: 'SCHEDULED',
      },
    ];

    const schoolItems: SchoolScheduleItem[] = [
      {
        id: 'sch-1',
        studentId: 'st-1',
        studentName: 'Nguyễn Minh An',
        dayOfWeek: 2, // Thứ 2
        session: 'CHIEU',
        lessonPeriod: 4,
        startTime: '15:30',
        endTime: '16:15',
        subject: 'Thể dục',
        kind: 'CLASS',
        createdAt: '2026-10-01T00:00:00Z',
      },
      {
        id: 'sch-2',
        studentId: 'st-1',
        studentName: 'Nguyễn Minh An',
        dayOfWeek: 2, // Thứ 2 sáng -> không trùng
        session: 'SANG',
        lessonPeriod: 1,
        startTime: '07:00',
        endTime: '07:45',
        subject: 'Ngữ văn',
        kind: 'CLASS',
        createdAt: '2026-10-01T00:00:00Z',
      },
    ];

    const annotated = annotateSchoolScheduleConflicts(schoolItems, centerSlots);
    expect(annotated[0].conflictWithSlotId).toBe('center-t2-chieu');
    expect(annotated[0].conflictNote).toContain('Trùng ca Trung tâm');
    expect(annotated[1].conflictWithSlotId).toBeUndefined();
  });
});
