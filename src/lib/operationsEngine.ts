import type {
  ArchivedStudentRecord,
  ArchivedTeacherRecord,
  CoursePackage,
  DatabaseState,
  EducationLevel,
  ExpenseRecord,
  FamilyProfile,
  Student,
  Teacher,
  TuitionRecord,
  UserRole,
} from '../types.ts';
import { generateAccessPin, normalizePhoneVN } from './identityPolicy.ts';
import { generateQrToken, generateSmartStudentCode } from './smartCodeAndQr.ts';
import {
  calculateTuitionBreakdown,
  DEFAULT_ANNUAL_DISCOUNT_PERCENT,
  findFamilyForStudent,
  getStudentsInFamily,
} from './tuitionCalculator.ts';

export interface OperationActor {
  email: string;
  role: UserRole;
}

export interface ConvertTicketInput {
  fullName: string;
  grade: number;
  centerClass?: string;
  school?: string;
  schoolClass?: string;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string;
  packageType?: Student['packageType'];
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  createFirstTuition?: boolean;
  monthLabel?: string;
  dueDate?: string;
}

export interface MonthlyBillingOptions {
  monthLabel: string;
  dueDate?: string;
  annualDiscountPercent?: number;
  classFilter?: string;
}

export interface MonthlyBillingResult {
  monthLabel: string;
  createdCount: number;
  skippedCount: number;
  totalBilledAmount: number;
  createdRecords: TuitionRecord[];
}

export interface TeacherPayrollRow {
  teacherId: string;
  teacherName: string;
  shortName: string;
  teacherGroup: Teacher['teacherGroup'];
  mainSlotsPerWeek: number;
  tutorSlotsPerWeek: number;
  makeupSlotsPerWeek: number;
  substitutedSlots: number;
  totalSlotsPerWeek: number;
  weeksInMonth: number;
  estimatedMonthlySlots: number;
  checkedInCount: number;
  unitRateVnd: number;
  grossPayVnd: number;
}

export interface TeacherPayrollSummary {
  monthLabel: string;
  weeksInMonth: number;
  defaultSubjectRate: number;
  defaultTutorRate: number;
  totalTeachers: number;
  totalMonthlySlots: number;
  totalPayrollVnd: number;
  rows: TeacherPayrollRow[];
}

export interface SnapshotDiffPreview {
  schemaVersion: string;
  exportedAt: string;
  checksumValid: boolean;
  checksumSha256: string;
  incomingStateVersion: number;
  currentCounts: Record<string, number>;
  incomingCounts: Record<string, number>;
}

export function inferLevelFromGrade(grade: number): EducationLevel {
  if (grade <= 5) return 'CAP_1';
  if (grade <= 9) return 'CAP_2';
  return 'CAP_3';
}

export function normalizeMonthLabel(raw?: string): string {
  const cleaned = String(raw || '').trim();
  if (cleaned) return cleaned;
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `Tháng ${m}/${now.getFullYear()}`;
}

export function defaultDueDateForMonth(rawDueDate?: string): string {
  const cleaned = String(rawDueDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned) || /^\d{2}\/\d{2}\/\d{4}$/.test(cleaned)) {
    return cleaned;
  }
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `10/${m}/${now.getFullYear()}`;
}

function resolveCourseForStudent(student: Student, courses: CoursePackage[]): CoursePackage | undefined {
  return courses.find((c) => c.level === student.level) || courses[0];
}

function computeTuitionRecordForStudent(
  student: Student,
  db: DatabaseState,
  monthLabel: string,
  dueDate: string,
  annualDiscountPercent: number,
): TuitionRecord {
  const course = resolveCourseForStudent(student, db.courses || []);
  const family = findFamilyForStudent(student, db.families || []);
  const siblingsCount = family ? getStudentsInFamily(family, db.students || []).length : 1;
  const siblingPct = family
    ? family.siblingDiscountPercent
    : siblingsCount >= 2
      ? 5
      : 0;

  let baseMonthly = course?.monthlyPrice || 1_200_000;
  if (student.packageType === 'PER_SUBJECT' && course?.billingModel === 'PER_SUBJECT') {
    const enrolledCount = Math.max(1, (student.enrolledClasses || []).length || 2);
    baseMonthly = course.monthlyPrice * enrolledCount;
  } else if (student.packageType === 'TUTORING') {
    baseMonthly = Math.max(baseMonthly, 1_500_000);
  }

  const boardingMonthly =
    student.hasBoarding && course?.boardingAddonPrice ? course.boardingAddonPrice : 0;
  const shuttleMonthly =
    student.hasShuttle && course?.shuttleAddonPrice ? course.shuttleAddonPrice : 0;

  const billingCycle = student.annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY';
  const breakdown = calculateTuitionBreakdown({
    baseMonthly,
    boardingMonthly,
    shuttleMonthly,
    siblingDiscountPercent: siblingPct,
    annualDiscountPercent,
    billingCycle,
  });

  return {
    id: `fee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerUid: student.ownerUid,
    familyId: family?.id || student.familyId,
    studentId: student.id,
    studentName: student.fullName,
    centerClass: student.centerClass,
    parentPhone: student.parentPhone,
    monthLabel,
    billingCycle: breakdown.billingCycle,
    monthsCount: breakdown.monthsCount,
    baseAmount: breakdown.baseAmount,
    boardingAmount: breakdown.boardingAmount,
    shuttleAmount: breakdown.shuttleAmount,
    siblingDiscountPercent: breakdown.siblingDiscountPercent,
    annualDiscountPercent: breakdown.annualDiscountPercent,
    siblingDiscountAmount: breakdown.siblingDiscountAmount,
    annualDiscountAmount: breakdown.annualDiscountAmount,
    discountAmount: breakdown.discountAmount,
    totalAmount: breakdown.totalAmount,
    paidAmount: 0,
    dueDate,
    status: 'DUE_SOON',
    remindersSent: 0,
  };
}

export function convertTicketToStudentAndTuition(
  db: DatabaseState,
  ticketId: string,
  input: ConvertTicketInput,
  actor: OperationActor,
): { student: Student; family?: FamilyProfile; tuitionRecord?: TuitionRecord } {
  const ticket = db.tickets.find((t) => t.id === ticketId);
  if (!ticket) {
    throw new Error('Không tìm thấy phiếu tư vấn / ghi danh cần chuyển đổi.');
  }

  const fullName = String(input.fullName || '').trim();
  if (fullName.length < 2) {
    throw new Error('Vui lòng nhập đầy đủ họ tên học sinh.');
  }
  const grade = Math.max(1, Math.min(12, Math.round(Number(input.grade) || 6)));
  const level = inferLevelFromGrade(grade);
  const centerClass = String(input.centerClass || `Lớp ${grade}A1`).trim();
  const parentName = String(input.parentName || ticket.authorName || 'Phụ huynh').trim();
  const parentPhone = normalizePhoneVN(input.parentPhone || ticket.phone || '') || String(input.parentPhone || ticket.phone || '').trim();
  const parentEmail = String(input.parentEmail || '').trim().toLowerCase();

  // Auto-link or create FamilyProfile when matching parent phone exists
  let matchedFamily = findFamilyForStudent(
    {
      parentPhone,
      parentEmails: parentEmail ? [parentEmail] : [],
    },
    db.families || [],
  );

  const existingSamePhoneStudents = parentPhone
    ? (db.students || []).filter((s) => normalizePhoneVN(s.parentPhone) === normalizePhoneVN(parentPhone))
    : [];

  if (!matchedFamily && existingSamePhoneStudents.length >= 1 && parentPhone) {
    matchedFamily = {
      id: `fam-${Date.now()}`,
      parentName,
      parentPhone,
      parentEmails: parentEmail ? [parentEmail] : [],
      siblingDiscountPercent: 5,
      defaultBillingCycle: input.annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY',
      note: 'Tự động gom nhóm gia đình nhiều con khi duyệt hồ sơ ghi danh',
    };
    db.families.unshift(matchedFamily);
    for (const sib of existingSamePhoneStudents) {
      if (!sib.familyId) sib.familyId = matchedFamily.id;
    }
  }

  const defaultTeacher = db.teachers.find((t) => t.status === 'ACTIVE') || db.teachers[0];
  const defaultRoom = db.rooms.find((r) => r.active) || db.rooms[0];
  const code = generateSmartStudentCode(
    centerClass,
    (db.students || []).map((s) => s.code),
    { fallbackGrade: grade },
  );
  const studentId = `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

  const student: Student = {
    id: studentId,
    familyId: matchedFamily?.id,
    code,
    qrToken: generateQrToken(),
    parentLinkCode: `PH-${code.slice(-6)}`,
    fullName,
    grade,
    level,
    centerClass,
    enrolledClasses: [centerClass],
    schoolClass: String(input.schoolClass || `${grade}A`).trim(),
    school: String(input.school || 'THCS/THPT Long Xuyên').trim(),
    homeroomTeacherId: defaultTeacher?.id,
    homeroomTeacher: defaultTeacher?.shortName || 'Chưa phân công',
    roomId: defaultRoom?.id,
    room: defaultRoom?.name || 'Phòng 1',
    parentName,
    parentPhone,
    parentZalo: parentPhone,
    parentEmails: parentEmail ? [parentEmail] : [],
    accessPin: generateAccessPin(),
    accessStatus: 'ACTIVE',
    packageType: input.packageType || (level === 'CAP_3' ? 'PER_SUBJECT' : 'ALL_IN_ONE'),
    hasBoarding: Boolean(input.hasBoarding),
    hasShuttle: Boolean(input.hasShuttle),
    annualPrepaid: Boolean(input.annualPrepaid),
    enrolledSubjects:
      level === 'CAP_1' ? ['Toán', 'Tiếng Việt', 'Tiếng Anh'] : ['Toán', 'Ngữ văn', 'Tiếng Anh'],
    status: 'ACTIVE',
  };

  db.students.unshift(student);

  let tuitionRecord: TuitionRecord | undefined;
  if (input.createFirstTuition !== false) {
    const monthLabel = normalizeMonthLabel(input.monthLabel);
    const dueDate = defaultDueDateForMonth(input.dueDate);
    tuitionRecord = computeTuitionRecordForStudent(
      student,
      db,
      monthLabel,
      dueDate,
      DEFAULT_ANNUAL_DISCOUNT_PERCENT,
    );
    db.tuition.unshift(tuitionRecord);
  }

  ticket.status = 'RESOLVED';
  ticket.reply = `Đã duyệt nhập học 1 chạm → Học sinh ${student.fullName} (Mã ${student.code}, Lớp ${student.centerClass})${
    tuitionRecord ? ` & đã tạo phiếu học phí ${tuitionRecord.monthLabel}` : ''
  }.`;

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'LEAD_CONVERTED_TO_STUDENT',
    target: student.id,
    targetLabel: `${student.fullName} (${student.code})`,
    detail: `Chuyển đổi phiếu "${ticket.subject}" thành hồ sơ học sinh chính thức${
      tuitionRecord ? ` và phiếu học phí ${tuitionRecord.monthLabel}` : ''
    }.`,
  });

  return { student, family: matchedFamily, tuitionRecord };
}

export function generateMonthlyTuitionBatch(
  db: DatabaseState,
  options: MonthlyBillingOptions,
  actor: OperationActor,
): MonthlyBillingResult {
  const monthLabel = normalizeMonthLabel(options.monthLabel);
  const dueDate = defaultDueDateForMonth(options.dueDate);
  const annualPct =
    typeof options.annualDiscountPercent === 'number' && Number.isFinite(options.annualDiscountPercent)
      ? Math.max(0, Math.min(30, options.annualDiscountPercent))
      : DEFAULT_ANNUAL_DISCOUNT_PERCENT;
  const normMonth = monthLabel.toLowerCase().replace(/\s+/g, ' ').trim();
  const classFilter = String(options.classFilter || '').trim().toLowerCase();

  const existingKeys = new Set(
    (db.tuition || []).map(
      (t) => `${t.studentId}::${String(t.monthLabel || '').toLowerCase().replace(/\s+/g, ' ').trim()}`,
    ),
  );

  const createdRecords: TuitionRecord[] = [];
  let skippedCount = 0;

  for (const student of db.students || []) {
    if (classFilter && classFilter !== 'all' && student.centerClass.toLowerCase() !== classFilter) {
      continue;
    }
    const dedupeKey = `${student.id}::${normMonth}`;
    if (existingKeys.has(dedupeKey)) {
      skippedCount += 1;
      continue;
    }
    const record = computeTuitionRecordForStudent(student, db, monthLabel, dueDate, annualPct);
    db.tuition.unshift(record);
    existingKeys.add(dedupeKey);
    createdRecords.push(record);
  }

  const totalBilledAmount = createdRecords.reduce((sum, r) => sum + r.totalAmount, 0);

  if (createdRecords.length > 0) {
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      createdAt: new Date().toISOString(),
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'MONTHLY_TUITION_BATCH_GENERATED',
      targetLabel: monthLabel,
      detail: `Chốt & sinh hàng loạt ${createdRecords.length} phiếu học phí kỳ ${monthLabel} (bỏ qua ${skippedCount} hồ sơ đã có phiếu). Tổng dự thu: ${totalBilledAmount.toLocaleString('vi-VN')}đ.`,
    });
  }

  return {
    monthLabel,
    createdCount: createdRecords.length,
    skippedCount,
    totalBilledAmount,
    createdRecords,
  };
}

export function calculateTeacherPayrollSummary(
  db: DatabaseState,
  options: {
    monthLabel?: string;
    weeksInMonth?: number;
    defaultSubjectRate?: number;
    defaultTutorRate?: number;
    customRates?: Record<string, number>;
  } = {},
): TeacherPayrollSummary {
  const monthLabel = normalizeMonthLabel(options.monthLabel);
  const weeksInMonth = Math.max(1, Math.min(6, Math.round(Number(options.weeksInMonth) || 4)));
  const defaultSubjectRate = Math.max(0, Math.round(Number(options.defaultSubjectRate) || 180_000));
  const defaultTutorRate = Math.max(0, Math.round(Number(options.defaultTutorRate) || 130_000));
  const customRates = options.customRates || {};

  const activeSlots = (db.timetable || []).filter((sl) => sl.status !== 'OFF');
  const checkins = db.classCheckins || [];

  const rows: TeacherPayrollRow[] = (db.teachers || []).map((teacher) => {
    const tSlots = activeSlots.filter((sl) => sl.teacherId === teacher.id);
    const mainSlotsPerWeek = tSlots.filter((sl) => sl.slotType === 'MAIN' || sl.slotType === 'PHU_DAO').length;
    const tutorSlotsPerWeek = tSlots.filter((sl) => sl.slotType === 'TRA_BAI').length;
    const makeupSlotsPerWeek = tSlots.filter((sl) => sl.slotType === 'BU_THE_DUC').length;
    const substitutedSlots = tSlots.filter((sl) => sl.status === 'SUBSTITUTED').length;
    const totalSlotsPerWeek = tSlots.length;
    const estimatedMonthlySlots = totalSlotsPerWeek * weeksInMonth;
    const checkedInCount = checkins.filter(
      (c) =>
        c.actorId === teacher.id ||
        (c.actorRole === 'TEACHER' && c.actorName === teacher.name),
    ).length;

    const baseRate =
      teacher.teacherGroup === 'TUTOR_REVIEW' ? defaultTutorRate : defaultSubjectRate;
    const custom = Number(customRates[teacher.id]);
    const unitRateVnd = Number.isFinite(custom) && custom > 0 ? Math.round(custom) : baseRate;
    const grossPayVnd = estimatedMonthlySlots * unitRateVnd;

    return {
      teacherId: teacher.id,
      teacherName: teacher.name,
      shortName: teacher.shortName,
      teacherGroup: teacher.teacherGroup,
      mainSlotsPerWeek,
      tutorSlotsPerWeek,
      makeupSlotsPerWeek,
      substitutedSlots,
      totalSlotsPerWeek,
      weeksInMonth,
      estimatedMonthlySlots,
      checkedInCount,
      unitRateVnd,
      grossPayVnd,
    };
  });

  rows.sort((a, b) => b.grossPayVnd - a.grossPayVnd || a.teacherName.localeCompare(b.teacherName, 'vi'));

  return {
    monthLabel,
    weeksInMonth,
    defaultSubjectRate,
    defaultTutorRate,
    totalTeachers: rows.length,
    totalMonthlySlots: rows.reduce((acc, r) => acc + r.estimatedMonthlySlots, 0),
    totalPayrollVnd: rows.reduce((acc, r) => acc + r.grossPayVnd, 0),
    rows,
  };
}

export function postPayrollToExpenses(
  db: DatabaseState,
  summary: TeacherPayrollSummary,
  actor: OperationActor,
): { expense: ExpenseRecord; replacedExisting: boolean } {
  const description = `Chi trả thù lao giảng dạy & trả bài ${summary.monthLabel} (${summary.totalTeachers} GV · ${summary.totalMonthlySlots} ca)`;
  const dateStr = new Date().toISOString().slice(0, 10);

  const existingIdx = (db.expenses || []).findIndex(
    (ex) => ex.category === 'SALARY' && ex.description.includes(summary.monthLabel),
  );
  const expense: ExpenseRecord = {
    id: existingIdx >= 0 ? db.expenses[existingIdx].id : `exp-pay-${Date.now()}`,
    date: dateStr,
    category: 'SALARY',
    description,
    amount: summary.totalPayrollVnd,
  };

  if (existingIdx >= 0) {
    db.expenses[existingIdx] = expense;
  } else {
    db.expenses.unshift(expense);
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'PAYROLL_POSTED_TO_EXPENSES',
    target: expense.id,
    targetLabel: summary.monthLabel,
    detail: `Đã chốt bảng thù lao ${summary.monthLabel} sang Sổ Chi vận hành: ${summary.totalPayrollVnd.toLocaleString('vi-VN')}đ.`,
  });

  return { expense, replacedExisting: existingIdx >= 0 };
}

export function restoreArchivedStudent(
  db: DatabaseState,
  archiveId: string,
  actor: OperationActor,
): { restored: Student; archived: ArchivedStudentRecord } {
  const list = db.archivedStudents || [];
  const idx = list.findIndex((a) => a.id === archiveId);
  if (idx < 0) {
    throw new Error('Không tìm thấy hồ sơ học sinh trong kho lưu trữ.');
  }
  const archived = list[idx];
  const snapshot: Student = structuredClone(archived.snapshot);

  const duplicateId = db.students.some((s) => s.id === snapshot.id);
  if (duplicateId) {
    snapshot.id = `st-restored-${Date.now()}`;
  }
  const duplicateCode = db.students.some(
    (s) => s.code.toLowerCase() === snapshot.code.toLowerCase(),
  );
  if (duplicateCode) {
    snapshot.code = generateSmartStudentCode(
      snapshot.centerClass,
      db.students.map((s) => s.code),
      { fallbackGrade: snapshot.grade },
    );
  }
  if (!snapshot.qrToken) {
    snapshot.qrToken = generateQrToken();
  }

  db.students.unshift(snapshot);
  db.archivedStudents = list.filter((a) => a.id !== archiveId);

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'STUDENT_RESTORED_FROM_ARCHIVE',
    target: snapshot.id,
    targetLabel: `${snapshot.fullName} (${snapshot.code})`,
    detail: `Đã khôi phục hồ sơ học sinh từ kho lưu trữ trở lại danh sách hoạt động.`,
  });

  return { restored: snapshot, archived };
}

export function restoreArchivedTeacher(
  db: DatabaseState,
  archiveId: string,
  actor: OperationActor,
): { restored: Teacher; archived: ArchivedTeacherRecord } {
  const list = db.archivedTeachers || [];
  const idx = list.findIndex((a) => a.id === archiveId);
  if (idx < 0) {
    throw new Error('Không tìm thấy hồ sơ giáo viên trong kho lưu trữ.');
  }
  const archived = list[idx];
  const snapshot: Teacher = structuredClone(archived.snapshot);

  if (db.teachers.some((t) => t.id === snapshot.id)) {
    snapshot.id = `tc-restored-${Date.now()}`;
  }

  db.teachers.unshift(snapshot);
  db.archivedTeachers = list.filter((a) => a.id !== archiveId);

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'TEACHER_RESTORED_FROM_ARCHIVE',
    target: snapshot.id,
    targetLabel: `${snapshot.name} (${snapshot.shortName})`,
    detail: `Đã khôi phục hồ sơ giáo viên từ kho lưu trữ trở lại danh bạ giảng dạy.`,
  });

  return { restored: snapshot, archived };
}

async function computeSha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildDatabaseSnapshotPackage(db: DatabaseState): Promise<{
  schemaVersion: string;
  exportedAt: string;
  stateVersion: number;
  checksumSha256: string;
  data: Omit<DatabaseState, 'adminPasscodeHash'>;
}> {
  const safeData = structuredClone(db) as DatabaseState;
  // Never export password hashes into downloadable snapshot files
  delete safeData.adminPasscodeHash;
  const canonical = JSON.stringify(safeData);
  const checksumSha256 = await computeSha256Hex(canonical);
  return {
    schemaVersion: 'nhantri-v4',
    exportedAt: new Date().toISOString(),
    stateVersion: db.stateVersion || 1,
    checksumSha256,
    data: safeData,
  };
}

function summarizeCounts(state: Partial<DatabaseState>): Record<string, number> {
  return {
    students: Array.isArray(state.students) ? state.students.length : 0,
    teachers: Array.isArray(state.teachers) ? state.teachers.length : 0,
    rooms: Array.isArray(state.rooms) ? state.rooms.length : 0,
    timetable: Array.isArray(state.timetable) ? state.timetable.length : 0,
    scores: Array.isArray(state.scores) ? state.scores.length : 0,
    tuition: Array.isArray(state.tuition) ? state.tuition.length : 0,
    expenses: Array.isArray(state.expenses) ? state.expenses.length : 0,
    families: Array.isArray(state.families) ? state.families.length : 0,
  };
}

export async function validateSnapshotPackage(
  currentDb: DatabaseState,
  rawPackage: unknown,
): Promise<{ preview: SnapshotDiffPreview; parsedData: DatabaseState }> {
  if (!rawPackage || typeof rawPackage !== 'object') {
    throw new Error('Tệp sao lưu JSON không đúng định dạng đối tượng.');
  }
  const pkg = rawPackage as {
    schemaVersion?: string;
    exportedAt?: string;
    stateVersion?: number;
    checksumSha256?: string;
    data?: Partial<DatabaseState>;
  };

  const data = pkg.data;
  if (
    !data ||
    typeof data !== 'object' ||
    !Array.isArray(data.students) ||
    !Array.isArray(data.teachers) ||
    !Array.isArray(data.timetable) ||
    !Array.isArray(data.tuition) ||
    !Array.isArray(data.scores)
  ) {
    throw new Error(
      'Tệp sao lưu thiếu các bảng dữ liệu cốt lõi (students, teachers, timetable, scores, tuition).',
    );
  }

  const canonical = JSON.stringify(data);
  const computedChecksum = await computeSha256Hex(canonical);
  const checksumValid = pkg.checksumSha256
    ? pkg.checksumSha256.toLowerCase() === computedChecksum.toLowerCase()
    : false;

  if (pkg.checksumSha256 && !checksumValid) {
    throw new Error(
      'Mã kiểm tra toàn vẹn SHA-256 không khớp — tệp sao lưu có thể đã bị chỉnh sửa hoặc hỏng.',
    );
  }

  const mergedData: DatabaseState = {
    ...structuredClone(currentDb),
    ...(structuredClone(data) as DatabaseState),
    // Always preserve live adminPasscodeHash and carry forward stateVersion safely
    adminPasscodeHash: currentDb.adminPasscodeHash,
    stateVersion: currentDb.stateVersion || 1,
  };

  return {
    parsedData: mergedData,
    preview: {
      schemaVersion: String(pkg.schemaVersion || 'unknown'),
      exportedAt: String(pkg.exportedAt || ''),
      checksumValid,
      checksumSha256: computedChecksum,
      incomingStateVersion: Number(pkg.stateVersion || 1),
      currentCounts: summarizeCounts(currentDb),
      incomingCounts: summarizeCounts(mergedData),
    },
  };
}
