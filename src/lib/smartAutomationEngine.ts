import type {
  AttendanceRecord,
  AuthUser,
  DatabaseState,
  NationalExam,
  ScoreRecord,
  SiteConfig,
  Student,
  StudentPedagogicalNote,
  TuitionRecord,
} from '../types.ts';
import { isNumericAcademicScore } from './gdpt2018ScoreEngine.ts';
import type { RetentionRiskItem } from './lifecycleEngine.ts';
import { buildTuitionTransferMemo } from './vietqr.ts';

export interface BehaviorQuickTag {
  id: string;
  label: string;
  tone: 'POSITIVE' | 'ATTENTION';
}

export const CLASS_CLOSING_BEHAVIOR_TAGS: BehaviorQuickTag[] = [
  { id: 'mastered', label: 'Thuộc bài tốt', tone: 'POSITIVE' },
  { id: 'homework_done', label: 'Hoàn thành đủ BT', tone: 'POSITIVE' },
  { id: 'active', label: 'Tích cực phát biểu', tone: 'POSITIVE' },
  { id: 'improving', label: 'Tiến bộ rõ rệt', tone: 'POSITIVE' },
  { id: 'need_drill', label: 'Cần kèm thêm phần BT', tone: 'ATTENTION' },
  { id: 'distracted', label: 'Cần tập trung hơn', tone: 'ATTENTION' },
];

export interface ClassClosingStudentEntry {
  studentId: string;
  status: AttendanceRecord['status'];
  tags?: string[];
  note?: string;
}

export interface ClassClosingPayload {
  centerClass: string;
  shiftLabel: string;
  date: string;
  subject?: string;
  entries: ClassClosingStudentEntry[];
}

export interface ClassClosingResult {
  savedAttendanceCount: number;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  unexcusedAbsentCount: number;
  unexcusedStudents: { id: string; name: string; code: string; parentPhone: string }[];
  createdNotesCount: number;
  parentSummaryText: string;
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Giai đoạn 1: Thực thi "Đóng ca 30 giây" — Điểm danh ngược + Thẻ nhận xét + Báo động vắng không phép tức thì
 */
export function executeClassClosingSession(
  db: DatabaseState,
  payload: ClassClosingPayload,
  actor: Pick<AuthUser, 'id' | 'name' | 'email' | 'role'>,
): ClassClosingResult {
  const centerClass = String(payload.centerClass || '').trim();
  const shiftLabel = String(payload.shiftLabel || '').trim() || 'Ca học chính';
  const date = String(payload.date || '').trim() || new Date().toISOString().slice(0, 10);
  const subject = String(payload.subject || '').trim() || 'Tổng hợp';
  const entries = Array.isArray(payload.entries) ? payload.entries : [];

  if (!Array.isArray(db.attendance)) db.attendance = [];
  if (!Array.isArray(db.pedagogicalNotes)) db.pedagogicalNotes = [];
  if (!Array.isArray(db.notifications)) db.notifications = [];

  const studentById = new Map((db.students || []).map((s) => [s.id, s]));
  const unexcusedStudents: { id: string; name: string; code: string; parentPhone: string }[] = [];
  const praisedNames: string[] = [];
  const attentionNames: string[] = [];

  let savedAttendanceCount = 0;
  let presentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;
  let createdNotesCount = 0;

  const allowedStatuses = new Set<AttendanceRecord['status']>([
    'PRESENT',
    'LATE',
    'ABSENT',
    'EXCUSED',
    'MAKEUP_EVENING',
  ]);

  for (const item of entries) {
    const student = studentById.get(item.studentId);
    if (!student) continue;

    const status: AttendanceRecord['status'] = allowedStatuses.has(item.status)
      ? item.status
      : 'PRESENT';
    const tags = Array.isArray(item.tags)
      ? item.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 4)
      : [];
    const customNote = String(item.note || '').trim().slice(0, 240);
    const mergedNote = [tags.join(', '), customNote].filter(Boolean).join(' — ');

    if (status === 'PRESENT' || status === 'MAKEUP_EVENING') presentCount += 1;
    else if (status === 'LATE') lateCount += 1;
    else if (status === 'EXCUSED') excusedCount += 1;
    else if (status === 'ABSENT') {
      unexcusedStudents.push({
        id: student.id,
        name: student.fullName,
        code: student.code,
        parentPhone: student.parentPhone || '',
      });
    }

    const existingIdx = db.attendance.findIndex(
      (a) =>
        a.studentId === student.id &&
        a.date === date &&
        a.shiftLabel.toLowerCase() === shiftLabel.toLowerCase(),
    );
    const nextRecord: AttendanceRecord = {
      id: existingIdx >= 0 ? db.attendance[existingIdx].id : makeUid('att'),
      date,
      studentId: student.id,
      studentName: student.fullName,
      centerClass: centerClass || student.centerClass,
      shiftLabel,
      status,
      note: mergedNote || (status === 'ABSENT' ? 'Vắng không phép — đã báo quản trị' : undefined),
      parentNotified: true,
    };

    if (existingIdx >= 0) {
      db.attendance[existingIdx] = nextRecord;
    } else {
      db.attendance.unshift(nextRecord);
    }
    savedAttendanceCount += 1;

    // Auto-create Pedagogical Note when teacher tapped behavior chips
    if (tags.length > 0 || customNote) {
      const hasAttention = tags.some((t) =>
        CLASS_CLOSING_BEHAVIOR_TAGS.some((def) => def.label === t && def.tone === 'ATTENTION'),
      );
      const noteType: StudentPedagogicalNote['type'] = hasAttention ? 'REMEDIAL' : 'PRAISE';
      if (hasAttention) attentionNames.push(`${student.fullName} (${tags.join(', ')})`);
      else praisedNames.push(student.fullName);

      db.pedagogicalNotes.unshift({
        id: makeUid('pnote'),
        studentId: student.id,
        studentCode: student.code,
        studentName: student.fullName,
        centerClass: centerClass || student.centerClass,
        grade: student.grade,
        subject,
        type: noteType,
        priority: hasAttention ? 'HIGH' : 'NORMAL',
        content: mergedNote || `Ghi nhận cuối ca ${shiftLabel} (${date})`,
        weakTopic: hasAttention ? tags.filter((t) => t.includes('Cần')).join(', ') : undefined,
        authorName: actor.name,
        authorRole: actor.role,
        createdAt: new Date().toISOString(),
        resolvedByTutor: false,
      });
      createdNotesCount += 1;
    }
  }

  // Instant Urgent Alert to Admin/Manager when any student is UNEXCUSED ABSENT
  if (unexcusedStudents.length > 0) {
    const names = unexcusedStudents
      .map((s) => `${s.name} (${s.code}${s.parentPhone ? ` · PH ${s.parentPhone}` : ''})`)
      .join('; ');
    db.notifications.unshift({
      id: makeUid('notif-abs'),
      createdAt: new Date().toISOString(),
      title: `Cảnh báo vắng không phép (${unexcusedStudents.length} HS) · ${centerClass}`,
      body: `${actor.name} vừa chốt ca ${shiftLabel} (${date}). Cần gọi phụ huynh kiểm tra an toàn ngay: ${names}`,
      channel: 'ZALO',
      targetRole: 'ADMIN',
      read: false,
    });
  }

  // Build ready-to-copy Zalo summary for class/parents
  const lines = [
    `[TRUNG TÂM NHÂN TRÍ] Báo cáo kết thúc ca học ${centerClass} (${date})`,
    `Ca: ${shiftLabel} · Môn: ${subject} · GV: ${actor.name}`,
    `Chuyên cần: ${presentCount} có mặt${lateCount > 0 ? `, ${lateCount} đi trễ` : ''}${excusedCount > 0 ? `, ${excusedCount} nghỉ phép` : ''}${unexcusedStudents.length > 0 ? `, ${unexcusedStudents.length} vắng chưa phép` : ''}.`,
  ];
  if (praisedNames.length > 0) {
    lines.push(`Tuyên dương buổi học: ${praisedNames.slice(0, 6).join(', ')}.`);
  }
  if (attentionNames.length > 0) {
    lines.push(`Cần hỗ trợ thêm bài tập: ${attentionNames.slice(0, 4).join('; ')}.`);
  }
  if (unexcusedStudents.length > 0) {
    lines.push(
      `Vắng chưa báo trước (đã gửi cảnh báo để gọi phụ huynh): ${unexcusedStudents.map((s) => s.name).join(', ')}.`,
    );
  }
  lines.push('Cảm ơn Quý Phụ huynh luôn đồng hành cùng Trung tâm Nhân Trí!');

  return {
    savedAttendanceCount,
    presentCount,
    lateCount,
    excusedCount,
    unexcusedAbsentCount: unexcusedStudents.length,
    unexcusedStudents,
    createdNotesCount,
    parentSummaryText: lines.join('\n'),
  };
}

/**
 * Giai đoạn 2: Soạn sẵn tin nhắn Zalo chăm sóc cá nhân hoá theo tín hiệu Retention Radar
 */
export function buildContextualZaloCareMessage(
  risk: RetentionRiskItem,
  centerName = 'Trung Tâm Nhân Trí',
  reportUrl?: string,
): string {
  const signalText = risk.signals.length > 0 ? risk.signals.join('; ') : 'cần trao đổi thêm về tiến độ học tập';
  const lines = [
    `Kính chào Quý Phụ huynh ${risk.parentName || ''} của em ${risk.studentName} (${risk.centerClass}),`,
    `${centerName} gửi lời hỏi thăm gia đình. Qua theo dõi tuần gần đây, thầy cô nhận thấy em có lưu ý: ${signalText}.`,
    `Thầy cô rất mong phối hợp cùng gia đình để hỗ trợ em kịp thời (${risk.recommendedAction}).`,
  ];
  if (reportUrl) {
    lines.push(`Phụ huynh có thể xem nhanh Sổ Liên Lạc tuần của em tại: ${reportUrl}`);
  }
  lines.push('Quý Phụ huynh nhắn lại khung giờ thuận tiện để thầy cô trao đổi kỹ hơn nhé!');
  return lines.join('\n');
}

/**
 * Giai đoạn 2: Soạn tin nhắn Zalo nhắc học phí kèm thông tin VietQR 1 chạm
 */
export function buildBatchTuitionZaloMessage(
  rec: TuitionRecord,
  siteConfig: Partial<SiteConfig>,
  origin = '',
): string {
  const remaining = Math.max(0, rec.totalAmount - rec.paidAmount);
  const memo = buildTuitionTransferMemo(rec.studentId.slice(0, 6).toUpperCase(), rec.studentName);
  const formattedAmt = new Intl.NumberFormat('vi-VN').format(remaining) + 'đ';
  const lines = [
    `Kính chào Quý Phụ huynh của em ${rec.studentName} (${rec.centerClass}),`,
    `${siteConfig.shortName || 'Trung Tâm Nhân Trí'} xin gửi thông báo học phí kỳ ${rec.monthLabel}:`,
    `- Số tiền cần thanh toán: ${formattedAmt} (Hạn: ${rec.dueDate})`,
  ];
  if (siteConfig.bankName && siteConfig.bankAccount) {
    lines.push(
      `- Chuyển khoản: ${siteConfig.bankName} · STK ${siteConfig.bankAccount} (${siteConfig.bankOwner || 'Trung tâm Nhân Trí'})`,
    );
    lines.push(`- Nội dung CK: ${memo}`);
  }
  if (rec.receiptVerifyToken && origin) {
    lines.push(`- Xem biên lai điện tử: ${origin}/?receipt=${encodeURIComponent(rec.receiptVerifyToken)}`);
  }
  lines.push('Cảm ơn Quý Phụ huynh đã luôn đồng hành cùng Trung tâm!');
  return lines.join('\n');
}

export interface StudentProgressStreak {
  attendanceStreak: number;
  attendanceRate: number;
  totalSessions: number;
  latestAvg: number | null;
  scoreDelta: number | null;
  milestoneTitle: string;
  milestoneSubtitle: string;
  praiseDraft: string;
}

/**
 * Giai đoạn 3: Tính chuỗi chuyên cần, xu hướng điểm số & gợi ý vinh danh giữ chân học sinh
 */
export function computeStudentProgressStreak(
  student: Student,
  allAttendance: AttendanceRecord[],
  allScores: ScoreRecord[],
): StudentProgressStreak {
  const studentAtt = (allAttendance || [])
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  let attendanceStreak = 0;
  for (const rec of studentAtt) {
    if (rec.status === 'PRESENT' || rec.status === 'MAKEUP_EVENING') {
      attendanceStreak += 1;
    } else {
      break;
    }
  }
  const presentTotal = studentAtt.filter(
    (a) => a.status === 'PRESENT' || a.status === 'MAKEUP_EVENING' || a.status === 'LATE',
  ).length;
  const attendanceRate =
    studentAtt.length > 0 ? Math.round((presentTotal / studentAtt.length) * 100) : 100;

  const numericScores = (allScores || [])
    .filter((s) => s.studentId === student.id && isNumericAcademicScore(s))
    .sort((a, b) => b.date.localeCompare(a.date));

  let latestAvg: number | null = null;
  let scoreDelta: number | null = null;
  if (numericScores.length > 0) {
    const recent = numericScores.slice(0, 3);
    latestAvg = Number((recent.reduce((sum, s) => sum + s.score, 0) / recent.length).toFixed(2));
    if (numericScores.length >= 2) {
      const prev = numericScores.slice(1, 4);
      const prevAvg = prev.reduce((sum, s) => sum + s.score, 0) / prev.length;
      scoreDelta = Number((numericScores[0].score - prevAvg).toFixed(2));
    }
  }

  let milestoneTitle = 'Đang giữ nhịp học tập tốt';
  let milestoneSubtitle = 'Duy trì đi học đều đặn và hoàn thành bài tập tại lớp mỗi tuần.';
  if (scoreDelta !== null && scoreDelta >= 0.8) {
    milestoneTitle = `Bứt phá +${scoreDelta.toFixed(1)} điểm gần nhất`;
    milestoneSubtitle = `Điểm gần nhất tăng vượt trội — rất xứng đáng tuyên dương cùng gia đình!`;
  } else if (attendanceStreak >= 4) {
    milestoneTitle = `Chuỗi ${attendanceStreak} buổi chuyên cần liên tiếp`;
    milestoneSubtitle = `Tỷ lệ đi học đạt ${attendanceRate}% — tinh thần học tập rất bền bỉ.`;
  } else if (latestAvg !== null && latestAvg >= 8.5) {
    milestoneTitle = `Phong độ xuất sắc (${latestAvg.toFixed(1)}/10)`;
    milestoneSubtitle = `Giữ vững nhóm dẫn đầu lớp ${student.centerClass}.`;
  }

  const praiseDraft = `Chúc mừng em ${student.fullName} (${student.centerClass}) đã đạt dấu mốc "${milestoneTitle}" tại Trung Tâm Nhân Trí! Thầy cô và gia đình rất tự hào về sự cố gắng của em.`;

  return {
    attendanceStreak,
    attendanceRate,
    totalSessions: studentAtt.length,
    latestAvg,
    scoreDelta,
    milestoneTitle,
    milestoneSubtitle,
    praiseDraft,
  };
}

export interface MicroRemediationQuestion {
  originalIndex: number;
  questionId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  studentWrongIndex: number | undefined;
  hint: string;
  explanation: string;
}

/**
 * Giai đoạn 3: Trích xuất bộ "Thử thách sửa sai 5 phút" từ các câu làm sai sau khi nộp đề GDPT 2018
 */
export function buildMicroRemediationItems(
  exam: NationalExam,
  answers: Record<number, number>,
): MicroRemediationQuestion[] {
  const missed: MicroRemediationQuestion[] = [];
  exam.questions.forEach((q, idx) => {
    const picked = answers[idx];
    if (picked !== q.correctIndex) {
      const rawExp = String(q.explanation || '').trim();
      const firstSentence = rawExp.split(/[.!?]/)[0]?.trim() || '';
      const hint =
        firstSentence.length >= 12
          ? `Gợi ý hướng tư duy: ${firstSentence}...`
          : `Đọc kỹ dữ kiện chính trong đề bài và loại trừ phương án ${
              typeof picked === 'number' ? String.fromCharCode(65 + picked) : 'vừa chọn'
            }.`;
      missed.push({
        originalIndex: idx,
        questionId: q.id,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        studentWrongIndex: picked,
        hint,
        explanation: rawExp || 'Xem lại công thức trọng tâm của dạng bài này.',
      });
    }
  });
  return missed.slice(0, 5);
}

/**
 * Giai đoạn 2: Tìm danh sách gia đình/học sinh ưu tiên nhắc tái tục (gói đóng trước hoặc đóng đủ lâu dài)
 */
export function findRenewalCandidates(
  students: Student[],
  tuition: TuitionRecord[],
): { student: Student; lastRecord: TuitionRecord; reason: string }[] {
  const activeMap = new Map(students.filter((s) => s.status === 'ACTIVE').map((s) => [s.id, s]));
  const latestByStudent = new Map<string, TuitionRecord>();

  for (const t of tuition || []) {
    if (!activeMap.has(t.studentId)) continue;
    const prev = latestByStudent.get(t.studentId);
    if (!prev || (t.monthsCount || 1) > (prev.monthsCount || 1)) {
      latestByStudent.set(t.studentId, t);
    }
  }

  const results: { student: Student; lastRecord: TuitionRecord; reason: string }[] = [];
  for (const [sid, rec] of latestByStudent.entries()) {
    const st = activeMap.get(sid);
    if (!st) continue;
    if (rec.billingCycle === 'ANNUAL_12M' || (rec.monthsCount || 1) >= 3) {
      results.push({
        student: st,
        lastRecord: rec,
        reason:
          rec.billingCycle === 'ANNUAL_12M'
            ? 'Gói Đóng trước 12 tháng — ưu tiên gửi lời mời tái tục sớm kèm ưu đãi giữ chỗ'
            : `Gói đóng gộp ${rec.monthsCount} tháng — nhắc gia hạn trước 14 ngày để giữ ưu đãi học phí`,
      });
    }
  }
  return results.slice(0, 12);
}
