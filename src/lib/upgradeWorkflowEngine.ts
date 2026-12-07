import type {
  AttendanceRecord,
  DailyStudyChecklistItem,
  DatabaseState,
  EducationLevel,
  MakeupClassRequest,
  MakeupRequestStatus,
  QuickReviewMark,
  StudentPedagogicalNote,
  TrialLeadRecord,
  TrialLeadStatus,
  UserRole,
} from '../types';

/**
 * 100% Deterministic Upgrade Workflow Engine (Shared by Express server.ts, Cloudflare worker/index.ts & React UI).
 * Zero LLM / AI SDK usage — pure rule-based validation, formatting, and state transitions.
 */

export const LONG_XUYEN_SCHOOL_OPTIONS: string[] = [
  'THCS Lý Thường Kiệt',
  'THCS Nguyễn Trãi',
  'THCS Bình Khánh',
  'THCS Mạc Đĩnh Chi',
  'THPT Thực hành Sư phạm (THSP)',
  'THPT Chuyên Thoại Ngọc Hầu',
  'THPT Long Xuyên',
  'Tiểu học Nguyễn Du',
  'Tiểu học Lê Hồng Phong',
  'Tiểu học Châu Văn Liêm',
  'Trường khác tại TP. Long Xuyên',
];

export const MAKEUP_REASON_LABELS: Record<MakeupClassRequest['reason'], string> = {
  TRUNG_THE_DUC: 'Trùng tiết Thể dục tại trường',
  BAN_VIEC_GIA_DINH: 'Bận việc gia đình',
  SUC_KHOE: 'Nghỉ ốm / Sức khỏe',
  KHAC: 'Lý do khác',
};

export const TRIAL_LEAD_STATUS_LABELS: Record<TrialLeadStatus, string> = {
  NEW: 'Mới',
  CALLED_ZALO: 'Đã gọi Zalo',
  TEST_BOOKED: 'Đã hẹn test đầu vào',
  ENROLLED: 'Đã nhập học',
  ARCHIVED: 'Lưu trữ',
};

/**
 * Prevents duplicate "Phòng Phòng 1" everywhere in Frontend & CMS.
 * Examples:
 * - "1" -> "Phòng 1"
 * - "Phòng 1" -> "Phòng 1"
 * - "Phòng Phòng 1" -> "Phòng 1"
 * - "P.201" -> "Phòng 201"
 * - "Phòng Lab" -> "Phòng Lab"
 */
export function formatRoomDisplay(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'Phòng linh hoạt';
  const stripped = trimmed
    .replace(/^(?:phòng|phong|p\.?)\s+/gi, '')
    .replace(/^(?:phòng|phong|p\.?)\s+/gi, '')
    .trim();
  if (!stripped) return 'Phòng linh hoạt';
  return `Phòng ${stripped}`;
}

/**
 * Normalizes room text before saving to DB (ensures single canonical "Phòng X" prefix).
 */
export function normalizeRoomInput(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'Phòng 1';
  return formatRoomDisplay(trimmed);
}

/**
 * Auto-corrects legacy brand spelling typos such as "TT Nhan Trí 1" -> "TT Nhân Trí 1".
 */
export function normalizeBrandText(raw?: string | null): string {
  return String(raw || '')
    .replace(/\bTT\s+Nhan\s+Trí\b/gi, 'TT Nhân Trí')
    .replace(/\bTrung\s+Tâm\s+Nhan\s+Trí\b/gi, 'Trung Tâm Nhân Trí')
    .trim();
}

export function normalizeVnPhone(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length === 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidVnPhone(raw?: string | null): boolean {
  const phone = normalizeVnPhone(raw);
  return /^(03|05|07|08|09)\d{8}$/.test(phone);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function clampString(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function levelLabelFromEnum(level: EducationLevel): string {
  if (level === 'CAP_1') return 'Tiểu học (Lớp 1–5)';
  if (level === 'CAP_2') return 'THCS (Lớp 6–9)';
  return 'THPT (Lớp 10–12)';
}

export function buildLeadZaloConsultText(lead: TrialLeadRecord): string {
  const lines = [
    `[NHÂN TRÍ - ĐĂNG KÝ HỌC THỬ ${lead.trackingCode}]`,
    `• Phụ huynh / Học sinh: ${lead.parentOrStudentName}`,
    `• SĐT / Zalo: ${lead.phone}`,
    `• Trường: ${lead.school}`,
    `• Chương trình: ${lead.levelLabel}${lead.subjectCount ? ` (${lead.subjectCount} môn)` : ''}`,
  ];
  if (lead.hasBoarding) lines.push('• Dịch vụ: Kèm bán trú cơm nước');
  if (lead.hasShuttle) lines.push('• Dịch vụ: Kèm đưa rước');
  if (lead.annualPrepaid) lines.push('• Ưu đãi: Đóng trọn năm 12 tháng');
  if (lead.siblingCount && lead.siblingCount > 1) {
    lines.push(`• Gia đình: ${lead.siblingCount} anh/chị em cùng học`);
  }
  if (typeof lead.estimatedTotalFee === 'number' && lead.estimatedTotalFee > 0) {
    lines.push(`• Học phí dự kiến: ${lead.estimatedTotalFee.toLocaleString('vi-VN')} đ`);
  }
  if (lead.note) lines.push(`• Ghi chú: ${lead.note}`);
  lines.push('Nhờ Cô Mẫn sắp xếp lịch đánh giá đầu vào & học thử miễn phí giúp gia đình ạ!');
  return lines.join('\n');
}

export function createTrialLeadInState(
  db: DatabaseState,
  body: Record<string, unknown>,
): { ok: true; lead: TrialLeadRecord } | { ok: false; error: string } {
  const name = clampString(body.parentOrStudentName, 120);
  const phone = normalizeVnPhone(String(body.phone || ''));
  const school = clampString(body.school, 140) || 'TP. Long Xuyên';

  if (name.length < 2) {
    return { ok: false, error: 'Vui lòng nhập họ tên Phụ huynh hoặc Học sinh (tối thiểu 2 ký tự).' };
  }
  if (!isValidVnPhone(phone)) {
    return {
      ok: false,
      error: 'Số điện thoại / Zalo chưa đúng định dạng 10 số Việt Nam (VD: 0918xxxxxx, 0383xxxxxx).',
    };
  }

  const rawLevel = String(body.level || 'CAP_2');
  const level: EducationLevel =
    rawLevel === 'CAP_1' || rawLevel === 'CAP_2' || rawLevel === 'CAP_3' ? rawLevel : 'CAP_2';

  const sourceRaw = String(body.source || 'ESTIMATOR_30S');
  const source: TrialLeadRecord['source'] =
    sourceRaw === 'AI_ADVISOR' || sourceRaw === 'HERO_FORM' || sourceRaw === 'MANUAL'
      ? sourceRaw
      : 'ESTIMATOR_30S';

  if (!Array.isArray(db.trialLeads)) {
    db.trialLeads = [];
  }

  const nowIso = new Date().toISOString();
  const seq = String(db.trialLeads.length + 101).slice(-4);
  const rand = String(Math.floor(10 + Math.random() * 89));
  const trackingCode = `NT-TV-${seq}${rand}`;

  const lead: TrialLeadRecord = {
    id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    trackingCode,
    createdAt: nowIso,
    updatedAt: nowIso,
    source,
    parentOrStudentName: name,
    phone,
    school,
    level,
    levelLabel: clampString(body.levelLabel, 80) || levelLabelFromEnum(level),
    grade:
      typeof body.grade === 'number' && body.grade >= 1 && body.grade <= 12
        ? Math.round(body.grade)
        : undefined,
    subjectCount:
      typeof body.subjectCount === 'number' && body.subjectCount >= 1 && body.subjectCount <= 12
        ? Math.round(body.subjectCount)
        : undefined,
    selectedSubjects: Array.isArray(body.selectedSubjects)
      ? body.selectedSubjects
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 10)
          .map((s) => s.trim().slice(0, 40))
      : undefined,
    hasBoarding: Boolean(body.hasBoarding),
    hasShuttle: Boolean(body.hasShuttle),
    annualPrepaid: Boolean(body.annualPrepaid),
    siblingCount:
      typeof body.siblingCount === 'number' && body.siblingCount >= 1 && body.siblingCount <= 5
        ? Math.round(body.siblingCount)
        : 1,
    estimatedMonthlyFee:
      typeof body.estimatedMonthlyFee === 'number' && Number.isFinite(body.estimatedMonthlyFee)
        ? Math.max(0, Math.round(body.estimatedMonthlyFee))
        : undefined,
    estimatedTotalFee:
      typeof body.estimatedTotalFee === 'number' && Number.isFinite(body.estimatedTotalFee)
        ? Math.max(0, Math.round(body.estimatedTotalFee))
        : undefined,
    note: clampString(body.note, 300) || undefined,
    status: 'NEW',
  };

  db.trialLeads.unshift(lead);
  if (db.trialLeads.length > 500) {
    db.trialLeads = db.trialLeads.slice(0, 500);
  }

  // Also push an in-app notification for Admin/Manager
  db.notifications.unshift({
    id: `notif-lead-${Date.now()}`,
    createdAt: nowIso,
    title: `Lead học thử mới: ${lead.parentOrStudentName} (${lead.trackingCode})`,
    body: `${lead.phone} · ${lead.school} · ${lead.levelLabel}`,
    channel: 'APP',
    targetRole: 'ADMIN',
    read: false,
  });

  return { ok: true, lead };
}

export function updateTrialLeadInState(
  db: DatabaseState,
  leadId: string,
  body: Record<string, unknown>,
  actorName: string,
): { ok: true; lead: TrialLeadRecord } | { ok: false; error: string } {
  if (!Array.isArray(db.trialLeads)) {
    return { ok: false, error: 'Chưa có danh sách Lead tuyển sinh.' };
  }
  const idx = db.trialLeads.findIndex((l) => l.id === leadId);
  if (idx < 0) {
    return { ok: false, error: 'Không tìm thấy hồ sơ Lead cần cập nhật.' };
  }

  const current = db.trialLeads[idx];
  const validStatuses: TrialLeadStatus[] = [
    'NEW',
    'CALLED_ZALO',
    'TEST_BOOKED',
    'ENROLLED',
    'ARCHIVED',
  ];
  const nextStatus = validStatuses.includes(body.status as TrialLeadStatus)
    ? (body.status as TrialLeadStatus)
    : current.status;

  const updated: TrialLeadRecord = {
    ...current,
    status: nextStatus,
    staffNote:
      typeof body.staffNote === 'string' ? clampString(body.staffNote, 400) : current.staffNote,
    assignedBy: actorName,
    updatedAt: new Date().toISOString(),
  };

  db.trialLeads[idx] = updated;
  return { ok: true, lead: updated };
}

export function createMakeupRequestInState(
  db: DatabaseState,
  body: Record<string, unknown>,
  actor: { id: string; name: string; role: UserRole },
): { ok: true; request: MakeupClassRequest } | { ok: false; error: string } {
  const studentId = clampString(body.studentId, 128);
  const student = db.students.find((s) => s.id === studentId || s.code === studentId);
  if (!student) {
    return { ok: false, error: 'Không tìm thấy hồ sơ học sinh để đăng ký học bù.' };
  }

  const absenceDate = clampString(body.absenceDate, 20) || getTodayIsoDate();
  const makeupDate = clampString(body.makeupDate, 20) || absenceDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(absenceDate) || !/^\d{4}-\d{2}-\d{2}$/.test(makeupDate)) {
    return { ok: false, error: 'Định dạng ngày nghỉ / ngày học bù chưa hợp lệ (YYYY-MM-DD).' };
  }

  const rawReason = String(body.reason || 'TRUNG_THE_DUC');
  const reason: MakeupClassRequest['reason'] =
    rawReason === 'TRUNG_THE_DUC' ||
    rawReason === 'BAN_VIEC_GIA_DINH' ||
    rawReason === 'SUC_KHOE' ||
    rawReason === 'KHAC'
      ? rawReason
      : 'TRUNG_THE_DUC';

  if (!Array.isArray(db.makeupRequests)) {
    db.makeupRequests = [];
  }

  const nowIso = new Date().toISOString();
  const request: MakeupClassRequest = {
    id: `makeup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: nowIso,
    updatedAt: nowIso,
    studentId: student.id,
    studentCode: student.code,
    studentName: student.fullName,
    centerClass: student.centerClass,
    parentPhone: student.parentPhone,
    absenceDate,
    makeupDate,
    makeupShift: clampString(body.makeupShift, 60) || 'Ca tối 17h30–19h00',
    reason,
    reasonLabel: MAKEUP_REASON_LABELS[reason],
    note: clampString(body.note, 260) || undefined,
    status: reason === 'TRUNG_THE_DUC' ? 'CONFIRMED' : 'PENDING',
    assignedRoom: formatRoomDisplay(db.rooms[0]?.name || 'Phòng 1'),
    confirmedBy: reason === 'TRUNG_THE_DUC' ? 'Tự động xếp ca bù 17h30–19h00' : undefined,
  };

  db.makeupRequests.unshift(request);
  if (db.makeupRequests.length > 400) {
    db.makeupRequests = db.makeupRequests.slice(0, 400);
  }

  // Automatically record an EXCUSED / MAKEUP_EVENING attendance marker for parent transparency
  const attendanceRec: AttendanceRecord = {
    id: `att-makeup-${Date.now()}`,
    date: absenceDate,
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    shiftLabel: request.makeupShift,
    status: 'MAKEUP_EVENING',
    note: `${request.reasonLabel} · Học bù ${makeupDate} (${request.makeupShift})`,
    parentNotified: true,
  };
  db.attendance.unshift(attendanceRec);

  db.notifications.unshift({
    id: `notif-makeup-${Date.now()}`,
    createdAt: nowIso,
    title: `Đăng ký học bù ${request.makeupShift}: ${student.fullName}`,
    body: `${student.centerClass} · ${request.reasonLabel} · Ngày bù ${makeupDate} (gửi bởi ${actor.name})`,
    channel: 'APP',
    targetRole: 'TEACHER',
    read: false,
  });

  return { ok: true, request };
}

export function updateMakeupRequestInState(
  db: DatabaseState,
  requestId: string,
  body: Record<string, unknown>,
  actorName: string,
): { ok: true; request: MakeupClassRequest } | { ok: false; error: string } {
  if (!Array.isArray(db.makeupRequests)) {
    return { ok: false, error: 'Chưa có danh sách yêu cầu học bù.' };
  }
  const idx = db.makeupRequests.findIndex((r) => r.id === requestId);
  if (idx < 0) {
    return { ok: false, error: 'Không tìm thấy yêu cầu học bù.' };
  }
  const cur = db.makeupRequests[idx];
  const validStatuses: MakeupRequestStatus[] = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
  const nextStatus = validStatuses.includes(body.status as MakeupRequestStatus)
    ? (body.status as MakeupRequestStatus)
    : cur.status;

  const updated: MakeupClassRequest = {
    ...cur,
    status: nextStatus,
    assignedRoom:
      typeof body.assignedRoom === 'string' && body.assignedRoom.trim()
        ? formatRoomDisplay(body.assignedRoom)
        : cur.assignedRoom,
    assignedTeacherName:
      typeof body.assignedTeacherName === 'string'
        ? clampString(body.assignedTeacherName, 80)
        : cur.assignedTeacherName,
    confirmedBy: actorName,
    updatedAt: new Date().toISOString(),
  };

  db.makeupRequests[idx] = updated;
  return { ok: true, request: updated };
}

export function ensureDefaultChecklistsForStudent(
  db: DatabaseState,
  studentId: string,
  dateIso: string,
): DailyStudyChecklistItem[] {
  if (!Array.isArray(db.studyChecklists)) {
    db.studyChecklists = [];
  }
  const existing = db.studyChecklists.filter(
    (item) => item.studentId === studentId && item.date === dateIso,
  );
  if (existing.length > 0) return existing;

  const student = db.students.find((s) => s.id === studentId);
  if (!student) return [];

  const subjects =
    student.enrolledSubjects && student.enrolledSubjects.length > 0
      ? student.enrolledSubjects.slice(0, 3)
      : ['Toán', 'Ngữ văn', 'Tiếng Anh'];

  const defaults: DailyStudyChecklistItem[] = subjects.map((subj, idx) => ({
    id: `chk-${student.id}-${dateIso}-${idx + 1}`,
    date: dateIso,
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    subject: subj,
    taskTitle:
      idx === 0
        ? `Soạn bài mới & làm đủ bài tập về nhà môn ${subj}`
        : idx === 1
          ? `Ôn lý thuyết & trả bài 1-1 môn ${subj} cùng GV Quản nhiệm`
          : `Luyện đề / bài tập vận dụng môn ${subj} chuẩn GDPT 2018`,
    studentDone: false,
    teacherVerified: false,
  }));

  db.studyChecklists.unshift(...defaults);
  if (db.studyChecklists.length > 800) {
    db.studyChecklists = db.studyChecklists.slice(0, 800);
  }
  return defaults;
}

export function toggleStudyChecklistInState(
  db: DatabaseState,
  body: Record<string, unknown>,
  actor: { id: string; name: string; role: UserRole },
): { ok: true; item: DailyStudyChecklistItem } | { ok: false; error: string } {
  if (!Array.isArray(db.studyChecklists)) {
    db.studyChecklists = [];
  }

  const itemId = clampString(body.id, 128);
  const studentId = clampString(body.studentId, 128);
  const dateIso = clampString(body.date, 20) || getTodayIsoDate();

  if (studentId) {
    ensureDefaultChecklistsForStudent(db, studentId, dateIso);
  }

  const idx = db.studyChecklists.findIndex((i) => i.id === itemId);
  if (idx < 0) {
    // Allow creating a custom task item for today
    const student = db.students.find((s) => s.id === studentId);
    const taskTitle = clampString(body.taskTitle, 180);
    if (!student || !taskTitle) {
      return { ok: false, error: 'Không tìm thấy mục bài tập cần cập nhật.' };
    }
    const created: DailyStudyChecklistItem = {
      id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: dateIso,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass,
      subject: clampString(body.subject, 50) || 'Tổng hợp',
      taskTitle,
      studentDone: Boolean(body.studentDone),
      studentDoneAt: body.studentDone ? new Date().toISOString() : undefined,
      teacherVerified: false,
    };
    db.studyChecklists.unshift(created);
    return { ok: true, item: created };
  }

  const cur = db.studyChecklists[idx];
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(actor.role);
  const nowIso = new Date().toISOString();

  const updated: DailyStudyChecklistItem = { ...cur };
  if (typeof body.studentDone === 'boolean') {
    updated.studentDone = body.studentDone;
    updated.studentDoneAt = body.studentDone ? nowIso : undefined;
  }
  if (isStaff && typeof body.teacherVerified === 'boolean') {
    updated.teacherVerified = body.teacherVerified;
    updated.teacherVerifiedBy = body.teacherVerified ? actor.name : undefined;
    updated.teacherVerifiedAt = body.teacherVerified ? nowIso : undefined;
  }
  if (isStaff && typeof body.teacherNote === 'string') {
    updated.teacherNote = clampString(body.teacherNote, 200);
  }

  db.studyChecklists[idx] = updated;
  return { ok: true, item: updated };
}

export interface QuickReviewBatchItemInput {
  studentId: string;
  mark: QuickReviewMark;
  note?: string;
}

export function applyTeacherQuickGroupReviewInState(
  db: DatabaseState,
  body: Record<string, unknown>,
  actor: { id: string; name: string; role: UserRole },
): { ok: true; savedCount: number; date: string } | { ok: false; error: string } {
  const entries = Array.isArray(body.entries) ? (body.entries as QuickReviewBatchItemInput[]) : [];
  if (entries.length === 0) {
    return { ok: false, error: 'Vui lòng chọn trạng thái cho ít nhất 1 học sinh.' };
  }

  const dateIso = clampString(body.date, 20) || getTodayIsoDate();
  const shiftLabel = clampString(body.shiftLabel, 60) || 'Ca Trả bài & Soạn bài 1-1';
  const subject = clampString(body.subject, 60) || 'Trả bài 1-1';
  const nowIso = new Date().toISOString();

  if (!Array.isArray(db.pedagogicalNotes)) {
    db.pedagogicalNotes = [];
  }

  let savedCount = 0;

  for (const entry of entries.slice(0, 30)) {
    const student = db.students.find((s) => s.id === entry.studentId);
    if (!student) continue;

    const mark: QuickReviewMark =
      entry.mark === 'THUOC_BAI' || entry.mark === 'CAN_KEM_THEM' || entry.mark === 'VANG'
        ? entry.mark
        : 'THUOC_BAI';

    const noteText = clampString(entry.note, 220);
    const labelMap: Record<QuickReviewMark, string> = {
      THUOC_BAI: 'Đã thuộc bài & hoàn thành bài tập tại lớp',
      CAN_KEM_THEM: 'Cần GV Trả bài kèm thêm 1-1',
      VANG: 'Vắng buổi học hôm nay',
    };

    const attendanceStatus: AttendanceRecord['status'] =
      mark === 'VANG' ? 'ABSENT' : 'PRESENT';

    // Replace existing record for same student+date+shift if any
    const existingAttIdx = db.attendance.findIndex(
      (a) => a.studentId === student.id && a.date === dateIso && a.shiftLabel === shiftLabel,
    );
    const attRecord: AttendanceRecord = {
      id:
        existingAttIdx >= 0
          ? db.attendance[existingAttIdx].id
          : `att-qrev-${Date.now()}-${savedCount}`,
      date: dateIso,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: student.centerClass,
      shiftLabel,
      status: attendanceStatus,
      note: noteText ? `${labelMap[mark]} · ${noteText}` : `${labelMap[mark]} (${actor.name})`,
      parentNotified: true,
    };

    if (existingAttIdx >= 0) {
      db.attendance[existingAttIdx] = attRecord;
    } else {
      db.attendance.unshift(attRecord);
    }

    // Also add a pedagogical note so Parent "Hôm nay con thế nào?" & CMS Remedial Radar sync live
    const noteRec: StudentPedagogicalNote = {
      id: `pnote-qrev-${Date.now()}-${savedCount}`,
      studentId: student.id,
      studentCode: student.code,
      studentName: student.fullName,
      centerClass: student.centerClass,
      grade: student.grade,
      subject,
      authorTeacherId: actor.id,
      authorName: actor.name,
      authorRole: actor.role,
      type: mark === 'CAN_KEM_THEM' ? 'REMEDIAL' : mark === 'THUOC_BAI' ? 'PRAISE' : 'CRITIQUE',
      content: noteText || labelMap[mark],
      weakTopic: mark === 'CAN_KEM_THEM' ? noteText || 'Cần ôn củng cố kiến thức buổi học' : undefined,
      createdAt: nowIso,
      resolvedByTutor: mark === 'THUOC_BAI',
    };
    db.pedagogicalNotes.unshift(noteRec);

    // If marked THUOC_BAI, auto-verify today's student checklists for that student
    if (mark === 'THUOC_BAI' && Array.isArray(db.studyChecklists)) {
      for (const chk of db.studyChecklists) {
        if (chk.studentId === student.id && chk.date === dateIso) {
          chk.teacherVerified = true;
          chk.teacherVerifiedBy = actor.name;
          chk.teacherVerifiedAt = nowIso;
        }
      }
    }

    savedCount += 1;
  }

  return { ok: true, savedCount, date: dateIso };
}
