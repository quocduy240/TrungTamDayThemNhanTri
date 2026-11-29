import type {
  DatabaseState,
  HomeworkAssignment,
  HomeworkSubmission,
  ProgressReport,
  Student,
  TuitionRecord,
} from '../types.ts';
import type { OperationActor } from './operationsEngine.ts';
import { inferLevelFromGrade } from './operationsEngine.ts';
import { normalizePhoneVN } from './identityPolicy.ts';
import { isNumericAcademicScore } from './gdpt2018ScoreEngine.ts';

export const QUICK_COMMENT_TAGS: string[] = [
  'Chép bài đầy đủ, tập trung tốt',
  'Hoàn thành tốt trả bài tại lớp',
  'Tiến bộ rõ rệt môn Toán',
  'Cần luyện thêm kỹ năng trình bày tự luận',
  'Chưa hoàn thành bài tập về nhà',
  'Cần GV trả bài kèm sát phần kiến thức nền',
  'Tích cực phát biểu xây dựng bài',
  'Cần chú ý đi học đúng giờ',
];

export interface RetentionRiskItem {
  studentId: string;
  studentName: string;
  studentCode: string;
  centerClass: string;
  parentName: string;
  parentPhone: string;
  riskScore: number;
  riskLevel: 'HIGH' | 'MEDIUM';
  signals: string[];
  recommendedAction: string;
}

export interface BankTransactionInput {
  reference?: string;
  description: string;
  amount: number;
  paidAt?: string;
}

export interface BankReconciliationMatch {
  reference: string;
  tuitionId: string;
  studentName: string;
  studentCode: string;
  monthLabel: string;
  amount: number;
  receiptCode: string;
  receiptVerifyToken: string;
}

export interface BankReconciliationResult {
  matchedCount: number;
  skippedDuplicateCount: number;
  unmatchedCount: number;
  totalMatchedAmount: number;
  matches: BankReconciliationMatch[];
  unmatched: { reference: string; description: string; amount: number; reason: string }[];
}

export interface RolloverPreviewRow {
  studentId: string;
  fullName: string;
  code: string;
  fromGrade: number;
  toGrade: number;
  fromClass: string;
  toClass: string;
  action: 'PROMOTE' | 'GRADUATE_PAUSE';
}

export interface RolloverResult {
  targetAcademicYear: string;
  dryRun: boolean;
  promotedCount: number;
  graduatedCount: number;
  rows: RolloverPreviewRow[];
}

export interface TutorPrepStudentItem {
  assignmentId: string;
  assignmentTitle: string;
  subject: string;
  centerClass: string;
  dueDate: string;
  studentId: string;
  studentName: string;
  studentCode?: string;
  status: HomeworkSubmission['status'];
  score?: number;
  weakTopics: string[];
  tutorNote?: string;
}

function generateSecureToken(prefix: string, byteLen = 12): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(byteLen);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = prefix;
  for (let i = 0; i < bytes.length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generateReceiptCodes(existingCount: number): {
  receiptCode: string;
  receiptVerifyToken: string;
} {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const seq = String(existingCount + 1).padStart(3, '0');
  return {
    receiptCode: `BL-${ym}-${seq}`,
    receiptVerifyToken: generateSecureToken('ntrc_', 14),
  };
}

export function ensureReceiptOnTuition(db: DatabaseState, record: TuitionRecord): TuitionRecord {
  if (record.status === 'PAID' && (!record.receiptCode || !record.receiptVerifyToken)) {
    const paidCount = (db.tuition || []).filter((t) => Boolean(t.receiptCode)).length;
    const gen = generateReceiptCodes(paidCount);
    record.receiptCode = record.receiptCode || gen.receiptCode;
    record.receiptVerifyToken = record.receiptVerifyToken || gen.receiptVerifyToken;
  }
  return record;
}

/**
 * 1. SỔ LIÊN LẠC ĐIỆN TỬ ĐỊNH KỲ (TUẦN / THÁNG)
 */
export function generateProgressReportsBatch(
  db: DatabaseState,
  options: {
    periodLabel: string;
    classFilter?: string;
    studentIds?: string[];
    defaultQuickTags?: string[];
    defaultComment?: string;
  },
  actor: OperationActor,
): { createdCount: number; updatedCount: number; reports: ProgressReport[] } {
  const periodLabel = String(options.periodLabel || '').trim() || `Tháng ${new Date().getMonth() + 1}/${new Date().getFullYear()}`;
  const classFilter = String(options.classFilter || '').trim().toLowerCase();
  const idFilter = Array.isArray(options.studentIds) && options.studentIds.length > 0 ? new Set(options.studentIds) : null;
  const defaultTags = Array.isArray(options.defaultQuickTags)
    ? options.defaultQuickTags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
    : [];
  const defaultComment = String(options.defaultComment || '').trim().slice(0, 800);

  if (!Array.isArray(db.progressReports)) db.progressReports = [];
  const touched: ProgressReport[] = [];
  let createdCount = 0;
  let updatedCount = 0;

  for (const st of db.students || []) {
    if (st.status !== 'ACTIVE') continue;
    if (idFilter && !idFilter.has(st.id)) continue;
    if (!idFilter && classFilter && classFilter !== 'all' && st.centerClass.toLowerCase() !== classFilter) {
      continue;
    }

    const stAtt = (db.attendance || []).filter((a) => a.studentId === st.id).slice(0, 12);
    const attendancePresent = stAtt.filter((a) => a.status === 'PRESENT' || a.status === 'MAKEUP_EVENING').length;
    const attendanceLate = stAtt.filter((a) => a.status === 'LATE').length;
    const attendanceAbsent = stAtt.filter((a) => a.status === 'EXCUSED').length;

    const stScores = (db.scores || [])
      .filter((sc) => sc.studentId === st.id && isNumericAcademicScore(sc))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const avgScore =
      stScores.length > 0
        ? Number((stScores.reduce((acc, s) => acc + s.score, 0) / stScores.length).toFixed(2))
        : null;
    const scoreTrendDelta =
      stScores.length >= 2
        ? Number((stScores[0].score - stScores[1].score).toFixed(2))
        : null;

    const stHomeworkSubs = (db.homeworkAssignments || [])
      .filter((hw) => hw.centerClass === st.centerClass)
      .map((hw) => hw.submissions.find((sub) => sub.studentId === st.id))
      .filter(Boolean) as HomeworkSubmission[];
    const doneHw = stHomeworkSubs.filter((s) => s.status === 'COMPLETED' || s.status === 'SUBMITTED').length;
    const homeworkSummary =
      stHomeworkSubs.length > 0
        ? `Hoàn thành ${doneHw}/${stHomeworkSubs.length} bài tập được giao`
        : 'Đang theo sát chương trình trên lớp & trả bài trực tiếp';

    const stTuition = (db.tuition || []).filter((t) => t.studentId === st.id);
    const unpaid = stTuition.reduce((sum, t) => sum + Math.max(0, t.totalAmount - t.paidAmount), 0);
    const tuitionStatusLabel =
      unpaid <= 0
        ? 'Đã hoàn tất học phí kỳ hiện tại'
        : `Còn ${Math.round(unpaid).toLocaleString('vi-VN')} đ cần đối soát`;

    const autoComment =
      defaultComment ||
      (avgScore !== null && avgScore >= 8
        ? `Em ${st.fullName} học tập ổn định (TB ${avgScore}/10), giữ vững phong độ và tiếp tục phát huy.`
        : avgScore !== null && avgScore < 6.5
          ? `Em ${st.fullName} cần được GV Trả bài kèm sát thêm kiến thức nền (TB hiện tại ${avgScore}/10).`
          : `Em ${st.fullName} tham gia đầy đủ các ca học tại ${st.centerClass}, cần duy trì đều nhịp làm bài tập về nhà.`);

    const existing = db.progressReports.find(
      (r) =>
        r.studentId === st.id &&
        r.periodLabel.toLowerCase().trim() === periodLabel.toLowerCase().trim(),
    );

    if (existing) {
      existing.attendancePresent = attendancePresent;
      existing.attendanceLate = attendanceLate;
      existing.attendanceAbsent = attendanceAbsent;
      existing.avgScore = avgScore;
      existing.scoreTrendDelta = scoreTrendDelta;
      if (defaultTags.length > 0) existing.quickTags = defaultTags;
      if (defaultComment) existing.teacherComment = defaultComment;
      existing.homeworkSummary = homeworkSummary;
      existing.tuitionStatusLabel = tuitionStatusLabel;
      updatedCount += 1;
      touched.push(existing);
    } else {
      const report: ProgressReport = {
        id: `rpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        shareToken: generateSecureToken('ntr_', 14),
        studentId: st.id,
        studentName: st.fullName,
        studentCode: st.code,
        centerClass: st.centerClass,
        periodLabel,
        attendancePresent,
        attendanceLate,
        attendanceAbsent,
        avgScore,
        scoreTrendDelta,
        quickTags: defaultTags.length > 0 ? defaultTags : ['Chép bài đầy đủ, tập trung tốt'],
        teacherComment: autoComment,
        homeworkSummary,
        tuitionStatusLabel,
        createdBy: actor.email,
        createdAt: new Date().toISOString(),
        parentViewCount: 0,
      };
      db.progressReports.unshift(report);
      createdCount += 1;
      touched.push(report);
    }
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'PROGRESS_REPORTS_GENERATED',
    targetLabel: periodLabel,
    detail: `Tạo mới ${createdCount} và cập nhật ${updatedCount} Sổ Liên Lạc kỳ ${periodLabel}.`,
  });

  return { createdCount, updatedCount, reports: touched };
}

/**
 * 2. CẢNH BÁO SỚM NGUY CƠ NGHỈ HỌC (RETENTION RADAR)
 */
export function computeRetentionRadar(db: DatabaseState): RetentionRiskItem[] {
  const results: RetentionRiskItem[] = [];

  for (const st of db.students || []) {
    if (st.status !== 'ACTIVE') continue;
    let riskScore = 0;
    const signals: string[] = [];

    // Signal 1: Attendance absences / late
    const recentAtt = (db.attendance || []).filter((a) => a.studentId === st.id).slice(0, 10);
    const absenceOrLateCount = recentAtt.filter((a) => a.status === 'EXCUSED' || a.status === 'LATE').length;
    if (absenceOrLateCount >= 2) {
      riskScore += 40;
      signals.push(`Vắng/đi trễ ${absenceOrLateCount} trong ${recentAtt.length} buổi gần nhất`);
    } else if (absenceOrLateCount === 1 && recentAtt.length <= 2) {
      riskScore += 15;
      signals.push('Có buổi nghỉ/trễ gần đây cần theo dõi');
    }

    // Signal 2: Score drop >= 1.5 or avg < 5.5
    const numericScores = (db.scores || [])
      .filter((sc) => sc.studentId === st.id && isNumericAcademicScore(sc))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    if (numericScores.length >= 2) {
      const drop = numericScores[1].score - numericScores[0].score;
      if (drop >= 1.5) {
        riskScore += 35;
        signals.push(`Điểm giảm ${drop.toFixed(1)}đ (${numericScores[1].score} → ${numericScores[0].score})`);
      }
    }
    if (numericScores.length > 0) {
      const avg = numericScores.reduce((acc, s) => acc + s.score, 0) / numericScores.length;
      if (avg < 5.5) {
        riskScore += 30;
        signals.push(`Điểm TB dưới ngưỡng an toàn (${avg.toFixed(1)}/10)`);
      }
    }

    // Signal 3: Overdue tuition
    const overdueFees = (db.tuition || []).filter(
      (t) => t.studentId === st.id && t.status === 'OVERDUE' && t.totalAmount > t.paidAmount,
    );
    if (overdueFees.length > 0) {
      riskScore += 30;
      const debt = overdueFees.reduce((sum, t) => sum + (t.totalAmount - t.paidAmount), 0);
      signals.push(`Học phí quá hạn ${Math.round(debt).toLocaleString('vi-VN')}đ (${overdueFees.length} kỳ)`);
    }

    // Signal 4: Unfinished homework
    const pendingHw = (db.homeworkAssignments || []).filter(
      (hw) =>
        hw.status === 'OPEN' &&
        hw.centerClass === st.centerClass &&
        hw.submissions.some(
          (sub) => sub.studentId === st.id && (sub.status === 'NOT_STARTED' || sub.status === 'NEEDS_REVIEW'),
        ),
    ).length;
    if (pendingHw >= 2) {
      riskScore += 20;
      signals.push(`Còn ${pendingHw} bài tập chưa hoàn tất/cần kèm lại`);
    }

    if (riskScore >= 30 && signals.length > 0) {
      const riskLevel: 'HIGH' | 'MEDIUM' = riskScore >= 60 ? 'HIGH' : 'MEDIUM';
      const recommendedAction =
        riskLevel === 'HIGH'
          ? 'Gọi trực tiếp phụ huynh hôm nay & bố trí GV Trả bài kèm riêng 1-1'
          : 'Gửi Sổ Liên Lạc tuần kèm lộ trình ôn tập cho phụ huynh';
      results.push({
        studentId: st.id,
        studentName: st.fullName,
        studentCode: st.code,
        centerClass: st.centerClass,
        parentName: st.parentName,
        parentPhone: st.parentPhone,
        riskScore: Math.min(100, riskScore),
        riskLevel,
        signals,
        recommendedAction,
      });
    }
  }

  return results.sort((a, b) => b.riskScore - a.riskScore || a.studentName.localeCompare(b.studentName, 'vi'));
}

/**
 * 3. VÒNG LẶP GIAO BÀI TẬP → BẢNG CHUẨN BỊ CA TRẢ BÀI
 */
export function createHomeworkAssignment(
  db: DatabaseState,
  input: {
    title: string;
    centerClass: string;
    subject: string;
    dueDate: string;
    examId?: string;
    description?: string;
  },
  actor: OperationActor,
): HomeworkAssignment {
  const title = String(input.title || '').trim();
  const centerClass = String(input.centerClass || '').trim();
  const subject = String(input.subject || '').trim() || 'Toán';
  if (title.length < 3) throw new Error('Vui lòng nhập tiêu đề bài tập (ít nhất 3 ký tự).');
  if (!centerClass) throw new Error('Vui lòng chọn lớp áp dụng.');

  const classStudents = (db.students || []).filter(
    (s) =>
      s.status === 'ACTIVE' &&
      (s.centerClass === centerClass || (s.enrolledClasses || []).includes(centerClass)),
  );

  const assignment: HomeworkAssignment = {
    id: `hw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: title.slice(0, 160),
    centerClass,
    subject: subject.slice(0, 60),
    dueDate: String(input.dueDate || new Date().toISOString().slice(0, 10)).slice(0, 20),
    examId: input.examId ? String(input.examId).trim() : undefined,
    description: String(input.description || '').trim().slice(0, 800),
    assignedBy: actor.email,
    assignedByRole: actor.role,
    createdAt: new Date().toISOString(),
    status: 'OPEN',
    submissions: classStudents.map((s) => ({
      studentId: s.id,
      studentName: s.fullName,
      studentCode: s.code,
      status: 'NOT_STARTED',
    })),
  };

  if (!Array.isArray(db.homeworkAssignments)) db.homeworkAssignments = [];
  db.homeworkAssignments.unshift(assignment);
  return assignment;
}

export function buildTutorPrepQueue(
  db: DatabaseState,
  classFilter?: string,
): TutorPrepStudentItem[] {
  const normFilter = String(classFilter || '').trim().toLowerCase();
  const queue: TutorPrepStudentItem[] = [];

  for (const hw of db.homeworkAssignments || []) {
    if (hw.status !== 'OPEN') continue;
    if (normFilter && normFilter !== 'all' && hw.centerClass.toLowerCase() !== normFilter) continue;
    for (const sub of hw.submissions || []) {
      const needsHelp =
        sub.status === 'NOT_STARTED' ||
        sub.status === 'NEEDS_REVIEW' ||
        (typeof sub.score === 'number' && sub.score < 6.5);
      if (needsHelp) {
        queue.push({
          assignmentId: hw.id,
          assignmentTitle: hw.title,
          subject: hw.subject,
          centerClass: hw.centerClass,
          dueDate: hw.dueDate,
          studentId: sub.studentId,
          studentName: sub.studentName,
          studentCode: sub.studentCode,
          status: sub.status,
          score: sub.score,
          weakTopics: sub.weakTopics || [],
          tutorNote: sub.tutorNote,
        });
      }
    }
  }
  return queue;
}

/**
 * 4. ĐỐI SOÁT SAO KÊ NGÂN HÀNG / WEBHOOK VIETQR TỰ ĐỘNG + BIÊN LAI ĐIỆN TỬ
 */
export function reconcileBankTransactions(
  db: DatabaseState,
  transactions: BankTransactionInput[],
  actor: OperationActor,
): BankReconciliationResult {
  if (!Array.isArray(db.reconciledTxRefs)) db.reconciledTxRefs = [];
  const seenRefs = new Set(db.reconciledTxRefs);

  const matches: BankReconciliationMatch[] = [];
  const unmatched: { reference: string; description: string; amount: number; reason: string }[] = [];
  let skippedDuplicateCount = 0;

  for (let i = 0; i < transactions.length; i += 1) {
    const tx = transactions[i];
    const amount = Math.round(Number(tx.amount) || 0);
    const description = String(tx.description || '').trim();
    const reference =
      String(tx.reference || '').trim() ||
      `TX-${amount}-${description.slice(0, 24).replace(/\s+/g, '')}-${i}`;

    if (amount <= 0 || !description) {
      unmatched.push({ reference, description, amount, reason: 'Thiếu số tiền hoặc nội dung chuyển khoản' });
      continue;
    }

    if (seenRefs.has(reference)) {
      skippedDuplicateCount += 1;
      continue;
    }

    const upperDesc = description.toUpperCase();
    const digitsOnly = description.replace(/\D/g, '');

    // Match student by Smart Code (NT26-...) or Parent Phone
    const student = (db.students || []).find((st) => {
      const normCode = st.code.toUpperCase();
      const compactCode = normCode.replace(/[^A-Z0-9]/g, '');
      const compactDesc = upperDesc.replace(/[^A-Z0-9]/g, '');
      if (upperDesc.includes(normCode) || (compactCode.length >= 6 && compactDesc.includes(compactCode))) {
        return true;
      }
      const normPhone = normalizePhoneVN(st.parentPhone);
      if (normPhone && normPhone.length >= 9 && digitsOnly.includes(normPhone)) {
        return true;
      }
      return false;
    });

    if (!student) {
      unmatched.push({
        reference,
        description,
        amount,
        reason: 'Không tìm thấy mã học sinh (NT...) hoặc SĐT phụ huynh khớp',
      });
      continue;
    }

    // Find oldest unpaid/partial tuition record for that student
    const candidateFees = (db.tuition || []).filter(
      (t) => t.studentId === student.id && t.status !== 'PAID' && t.totalAmount > t.paidAmount,
    );
    const targetFee =
      candidateFees.find((t) => Math.abs(t.totalAmount - t.paidAmount - amount) <= 1000) ||
      candidateFees[0];

    if (!targetFee) {
      unmatched.push({
        reference,
        description,
        amount,
        reason: `Học sinh ${student.fullName} (${student.code}) không còn phiếu học phí chờ thanh toán`,
      });
      continue;
    }

    const prevPaid = targetFee.paidAmount;
    const nextPaid = Math.min(targetFee.totalAmount, prevPaid + amount);
    const excess = Math.max(0, prevPaid + amount - targetFee.totalAmount);
    targetFee.paidAmount = nextPaid;
    targetFee.paymentMethod = 'VIETQR';
    targetFee.paidAt = tx.paidAt || new Date().toISOString().slice(0, 10);
    targetFee.bankTxRef = reference;
    if (nextPaid >= targetFee.totalAmount) {
      targetFee.status = 'PAID';
      ensureReceiptOnTuition(db, targetFee);
    }

    // If overpaid, credit excess to student's tuitionCreditBalance
    if (excess > 0) {
      student.tuitionCreditBalance = (student.tuitionCreditBalance || 0) + excess;
    }

    seenRefs.add(reference);
    db.reconciledTxRefs.unshift(reference);
    if (db.reconciledTxRefs.length > 2000) {
      db.reconciledTxRefs = db.reconciledTxRefs.slice(0, 2000);
    }

    matches.push({
      reference,
      tuitionId: targetFee.id,
      studentName: student.fullName,
      studentCode: student.code,
      monthLabel: targetFee.monthLabel,
      amount,
      receiptCode: targetFee.receiptCode || 'PARTIAL',
      receiptVerifyToken: targetFee.receiptVerifyToken || '',
    });
  }

  const totalMatchedAmount = matches.reduce((sum, m) => sum + m.amount, 0);

  if (matches.length > 0) {
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      createdAt: new Date().toISOString(),
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'BANK_STATEMENT_RECONCILED',
      targetLabel: `${matches.length} giao dịch`,
      detail: `Đối soát tự động khớp ${matches.length} phiếu học phí (${totalMatchedAmount.toLocaleString('vi-VN')}đ), bỏ qua ${skippedDuplicateCount} giao dịch trùng.`,
    });
  }

  return {
    matchedCount: matches.length,
    skippedDuplicateCount,
    unmatchedCount: unmatched.length,
    totalMatchedAmount,
    matches,
    unmatched,
  };
}

/**
 * 5. NGHIỆP VỤ HỌC VỤ VÒNG ĐỜI: LÊN LỚP HÀNG LOẠT CUỐI NĂM & VÍ BUỔI BÙ / BẢO LƯU
 */
function promoteClassName(centerClass: string, fromGrade: number, toGrade: number): string {
  const str = String(centerClass || '').trim();
  const re = new RegExp(`(?<!\\d)${fromGrade}(?!\\d)`);
  if (re.test(str)) {
    return str.replace(re, String(toGrade));
  }
  return `Lớp ${toGrade}A1`;
}

export function runAcademicYearRollover(
  db: DatabaseState,
  options: {
    targetAcademicYear: string;
    dryRun?: boolean;
    pauseGraduatingGrade12?: boolean;
  },
  actor: OperationActor,
): RolloverResult {
  const targetAcademicYear = String(options.targetAcademicYear || '').trim() || '2027-2028';
  const dryRun = options.dryRun !== false;
  const pauseGrade12 = options.pauseGraduatingGrade12 !== false;

  const rows: RolloverPreviewRow[] = [];
  let promotedCount = 0;
  let graduatedCount = 0;

  for (const st of db.students || []) {
    if (st.status !== 'ACTIVE') continue;
    if (st.academicYear === targetAcademicYear) continue;

    if (st.grade >= 12) {
      graduatedCount += 1;
      rows.push({
        studentId: st.id,
        fullName: st.fullName,
        code: st.code,
        fromGrade: st.grade,
        toGrade: 12,
        fromClass: st.centerClass,
        toClass: pauseGrade12 ? 'Đã tốt nghiệp (Lưu hồ sơ)' : st.centerClass,
        action: 'GRADUATE_PAUSE',
      });
      if (!dryRun) {
        st.academicYear = targetAcademicYear;
        if (pauseGrade12) st.status = 'PAUSED';
      }
    } else {
      const nextGrade = st.grade + 1;
      const nextClass = promoteClassName(st.centerClass, st.grade, nextGrade);
      promotedCount += 1;
      rows.push({
        studentId: st.id,
        fullName: st.fullName,
        code: st.code,
        fromGrade: st.grade,
        toGrade: nextGrade,
        fromClass: st.centerClass,
        toClass: nextClass,
        action: 'PROMOTE',
      });
      if (!dryRun) {
        st.grade = nextGrade;
        st.level = inferLevelFromGrade(nextGrade);
        st.centerClass = nextClass;
        st.enrolledClasses = [nextClass];
        st.academicYear = targetAcademicYear;
      }
    }
  }

  if (!dryRun && (promotedCount > 0 || graduatedCount > 0)) {
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      createdAt: new Date().toISOString(),
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ACADEMIC_YEAR_ROLLOVER',
      targetLabel: targetAcademicYear,
      detail: `Chuyển năm học ${targetAcademicYear}: lên lớp ${promotedCount} học sinh, tốt nghiệp khối 12: ${graduatedCount} học sinh.`,
    });
  }

  return {
    targetAcademicYear,
    dryRun,
    promotedCount,
    graduatedCount,
    rows,
  };
}

export function adjustStudentCredits(
  db: DatabaseState,
  studentId: string,
  input: {
    makeupDelta?: number;
    tuitionCreditDelta?: number;
    reason?: string;
  },
  actor: OperationActor,
): Student {
  const st = (db.students || []).find((s) => s.id === studentId);
  if (!st) throw new Error('Không tìm thấy hồ sơ học sinh.');

  const makeupDelta = Math.round(Number(input.makeupDelta) || 0);
  const tuitionDelta = Math.round(Number(input.tuitionCreditDelta) || 0);
  if (makeupDelta === 0 && tuitionDelta === 0) {
    throw new Error('Vui lòng nhập số buổi bù hoặc số tiền bảo lưu cần điều chỉnh.');
  }

  st.makeupCredits = Math.max(0, (st.makeupCredits || 0) + makeupDelta);
  st.tuitionCreditBalance = Math.max(0, (st.tuitionCreditBalance || 0) + tuitionDelta);

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    createdAt: new Date().toISOString(),
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'STUDENT_CREDITS_ADJUSTED',
    target: st.id,
    targetLabel: `${st.fullName} (${st.code})`,
    detail: `Điều chỉnh ví học vụ (${makeupDelta >= 0 ? '+' : ''}${makeupDelta} buổi bù, ${tuitionDelta >= 0 ? '+' : ''}${tuitionDelta.toLocaleString('vi-VN')}đ bảo lưu). Lý do: ${String(input.reason || 'Cập nhật học vụ').slice(0, 160)}.`,
  });

  return st;
}
