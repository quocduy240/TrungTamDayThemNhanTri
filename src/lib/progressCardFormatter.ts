import type { DatabaseState, Student } from '../types.ts';
import type { DailyRecitationLogRecord } from '../../worker/lib/pocketCheckinRoutes.ts';
import type { WeeklyPracticeDigestSummary } from '../../worker/lib/practiceArenaRoutes.ts';

export type ProgressCardThemeId = 'NHANTRI_NAVY' | 'CELEBRATION_GOLD' | 'EMERALD_GROWTH' | 'EXAM_SPRINT';
export type ProgressCardTone = 'WARM_CO_MAN' | 'CONCISE_CLASS' | 'CELEBRATION_PRAISE';

export interface ProgressCardSubjectScore {
  subject: string;
  score: number;
  maxScore: number;
  examType: string;
  examDate: string;
}

export interface ProgressCardDispatchRecord {
  id: string;
  studentId: string;
  periodKey: string;
  themeId: ProgressCardThemeId;
  customNote: string;
  channel: string;
  sentBy: string;
  sentAt: string;
}

export interface ProgressCardSummary {
  studentId: string;
  studentCode: string;
  fullName: string;
  avatarUrl?: string;
  grade: number;
  school: string;
  schoolClass: string;
  centerClass: string;
  parentName: string;
  periodKey: string;
  periodLabel: string;
  attendance: { total: number; present: number; late: number; absent: number; makeup: number; ratePercent: number };
  recitation: { total: number; goodCount: number; needRetryCount: number; recentTags: string[] };
  practice: { attemptsCount: number; avgScore10: number; totalCorrect: number; totalQuestions: number };
  avgScore10: number | null;
  subjectScores: ProgressCardSubjectScore[];
  tuitionStatus: 'PAID' | 'PARTIAL' | 'UNPAID' | 'NONE';
  tuitionMonthLabel: string;
  badgeLabel: string;
  badgeTone: 'GOLD' | 'EMERALD' | 'NAVY' | 'AMBER';
  suggestedTheme: ProgressCardThemeId;
  autoComment: string;
  digestUrl: string;
  remedialQrUrl?: string;
  center: { brandName: string; hotline: string; zaloUrl: string; address: string };
  dispatch: ProgressCardDispatchRecord | null;
}

export function buildRemedialExamQrUrl(studentId: string, origin = 'https://daythemnhantri.com'): string {
  const cleanId = String(studentId || '').trim(), base = String(origin || 'https://daythemnhantri.com').replace(/\/+$/, '');
  return cleanId ? `${base}/exam-hub?remedial=${encodeURIComponent(cleanId)}` : `${base}/exam-hub`;
}

export const PROGRESS_CARD_THEMES: {
  id: ProgressCardThemeId;
  name: string;
  tagline: string;
  swatchPrimary: string;
  swatchAccent: string;
  swatchBg: string;
}[] = [
  { id: 'NHANTRI_NAVY', name: 'Nhân Trí Navy', tagline: 'Chuyên nghiệp · Xanh navy & vàng hổ phách', swatchPrimary: '#1e3a8a', swatchAccent: '#d97706', swatchBg: '#fffdf7' },
  { id: 'CELEBRATION_GOLD', name: 'Tuyên Dương Vàng', tagline: 'Khen thưởng · Phụ huynh thích tải chia sẻ', swatchPrimary: '#92400e', swatchAccent: '#f59e0b', swatchBg: '#fffbeb' },
  { id: 'EMERALD_GROWTH', name: 'Tiến Bộ Xanh Ngọc', tagline: 'Động viên tích cực · Nhẹ nhàng, thân thiện', swatchPrimary: '#047857', swatchAccent: '#10b981', swatchBg: '#f0fdf4' },
  { id: 'EXAM_SPRINT', name: 'Nước Rút Kỳ Thi', tagline: 'Ôn thi & TS10 · Đỏ đô nổi bật mục tiêu', swatchPrimary: '#9f1239', swatchAccent: '#1e3a8a', swatchBg: '#fff1f2' },
];

export const PROGRESS_CARD_TONE_OPTIONS: { id: ProgressCardTone; label: string; hint: string }[] = [
  { id: 'WARM_CO_MAN', label: 'Ấm áp (Cô Mẫn)', hint: 'Chuẩn mực, gần gũi với phụ huynh' },
  { id: 'CONCISE_CLASS', label: 'Ngắn gọn', hint: '3 gạch đầu dòng KPI gửi nhanh cả lớp' },
  { id: 'CELEBRATION_PRAISE', label: 'Khen ngợi', hint: 'Nhấn mạnh điểm sáng & môn tiến bộ' },
];

const VALID_THEMES: ProgressCardThemeId[] = ['NHANTRI_NAVY', 'CELEBRATION_GOLD', 'EMERALD_GROWTH', 'EXAM_SPRINT'];

export function sanitizeProgressCardTheme(raw: unknown): ProgressCardThemeId {
  const val = String(raw || '').trim().toUpperCase() as ProgressCardThemeId;
  return VALID_THEMES.includes(val) ? val : 'NHANTRI_NAVY';
}

export function getCurrentMonthPeriodKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getCurrentIsoWeekPeriodKey(now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function sanitizePeriodKey(raw: unknown): string {
  const clean = String(raw || '').trim().toUpperCase();
  if (/^\d{4}-(?:W(?:0[1-9]|[1-4]\d|5[0-3])|(?:0[1-9]|1[0-2]))$/.test(clean)) return clean;
  return getCurrentMonthPeriodKey();
}

export function formatPeriodDisplayLabel(periodKey: string): string {
  const clean = sanitizePeriodKey(periodKey);
  const weekMatch = clean.match(/^(\d{4})-W(\d{2})$/);
  if (weekMatch) return `Tuần ${Number(weekMatch[2])}/${weekMatch[1]}`;
  const monthMatch = clean.match(/^(\d{4})-(\d{2})$/);
  return monthMatch ? `Tháng ${monthMatch[2]}/${monthMatch[1]}` : clean;
}

export function parsePeriodDateRange(periodKey: string): { startIso: string; endIso: string; daysWindow: number } {
  const clean = sanitizePeriodKey(periodKey);
  const weekMatch = clean.match(/^(\d{4})-W(\d{2})$/);
  if (weekMatch) {
    const year = Number(weekMatch[1]);
    const week = Number(weekMatch[2]);
    const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
    const dow = simple.getUTCDay();
    const monday = new Date(simple);
    monday.setUTCDate(simple.getUTCDate() - (dow === 0 ? 6 : dow - 1));
    const sunday = new Date(monday);
    sunday.setUTCDate(monday.getUTCDate() + 6);
    return { startIso: monday.toISOString().slice(0, 10), endIso: sunday.toISOString().slice(0, 10), daysWindow: 7 };
  }
  const monthMatch = clean.match(/^(\d{4})-(\d{2})$/);
  const year = monthMatch ? Number(monthMatch[1]) : new Date().getFullYear();
  const month = monthMatch ? Number(monthMatch[2]) : new Date().getMonth() + 1;
  return {
    startIso: new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10),
    endIso: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
    daysWindow: 31,
  };
}

export function buildAutoTeacherComment(input: {
  fullName: string;
  grade: number;
  attendance: ProgressCardSummary['attendance'];
  recitation: ProgressCardSummary['recitation'];
  practice: ProgressCardSummary['practice'];
  avgScore10: number | null;
  subjectScores: ProgressCardSubjectScore[];
}): string {
  const parts: string[] = [];
  const shortName = input.fullName.trim().split(/\s+/).slice(-2).join(' ') || input.fullName;

  if (input.attendance.total > 0) {
    if (input.attendance.absent === 0 && input.attendance.ratePercent >= 95) {
      parts.push(`Em ${shortName} đi học rất đều đặn (${input.attendance.present}/${input.attendance.total} buổi) và giữ nề nếp tốt.`);
    } else if (input.attendance.absent >= 2) {
      parts.push(`Kỳ này em vắng ${input.attendance.absent} buổi, phụ huynh phối hợp nhắc em đi học bù đầy đủ để kịp bài trên lớp.`);
    } else {
      parts.push(`Em duy trì chuyên cần ổn định (${input.attendance.present}/${input.attendance.total} buổi).`);
    }
  } else {
    parts.push(`Em ${shortName} tham gia học tập nghiêm túc cùng lớp tại Trung tâm Nhân Trí.`);
  }

  if (input.recitation.total > 0) {
    parts.push(
      input.recitation.needRetryCount === 0
        ? `Hoàn thành tốt ${input.recitation.goodCount}/${input.recitation.total} lượt kiểm tra & trả bài.`
        : `Trả bài đạt ${input.recitation.goodCount}/${input.recitation.total} lượt, cần ôn kỹ lại ${input.recitation.needRetryCount} phần còn sót.`,
    );
  }

  const bestSubject = [...input.subjectScores].sort((a, b) => b.score - a.score)[0];
  const weakSubject = [...input.subjectScores].sort((a, b) => a.score - b.score)[0];
  if (input.avgScore10 !== null && input.avgScore10 >= 8.2) {
    parts.push(
      bestSubject
        ? `Kết quả nổi bật (TB ${input.avgScore10.toFixed(1)}/10), đặc biệt môn ${bestSubject.subject} đạt ${bestSubject.score}đ.`
        : `Kết quả kiểm tra nổi bật với điểm trung bình ${input.avgScore10.toFixed(1)}/10.`,
    );
  } else if (weakSubject && weakSubject.score < 6.5) {
    parts.push(`Thầy cô đang tăng cường kèm thêm phần nền tảng môn ${weakSubject.subject} (${weakSubject.score}đ) để em bứt tốc.`);
  } else if (input.practice.attemptsCount > 0) {
    parts.push(`Đã tích cực luyện ${input.practice.attemptsCount} đề trực tuyến (TB ${input.practice.avgScore10.toFixed(1)}/10).`);
  }

  return parts.join(' ').slice(0, 360);
}

export function computeProgressCardSummaryFromState(params: {
  db: DatabaseState;
  student: Student;
  periodKey: string;
  recitations: DailyRecitationLogRecord[];
  practiceSummary?: WeeklyPracticeDigestSummary | null;
  digestUrl: string;
  dispatch: ProgressCardDispatchRecord | null;
}): ProgressCardSummary {
  const { db, student, recitations, practiceSummary, digestUrl, dispatch } = params;
  const periodKey = sanitizePeriodKey(params.periodKey);
  const periodLabel = formatPeriodDisplayLabel(periodKey);
  const range = parsePeriodDateRange(periodKey);

  const allStudentAtt = (db.attendance || []).filter((a) => a.studentId === student.id);
  const periodAtt = allStudentAtt.filter((a) => {
    const d = String(a.date || '').slice(0, 10);
    return d >= range.startIso && d <= range.endIso;
  });
  const attSource = periodAtt.length > 0 ? periodAtt : allStudentAtt.slice(0, 12);
  const present = attSource.filter((a) => a.status === 'PRESENT').length;
  const late = attSource.filter((a) => a.status === 'LATE').length;
  const absent = attSource.filter((a) => a.status === 'ABSENT' || a.status === 'EXCUSED').length;
  const makeup = attSource.filter((a) => Boolean(a.note && /bù|makeup/i.test(a.note))).length;
  const attTotal = attSource.length;
  const ratePercent = attTotal > 0 ? Math.round(((present + late) / attTotal) * 100) : 100;

  const periodRecitations = recitations.filter((r) => {
    const d = String(r.sessionDate || r.updatedAt || '').slice(0, 10);
    return d >= range.startIso && d <= range.endIso;
  });
  const recSource = periodRecitations.length > 0 ? periodRecitations : recitations.slice(0, 10);
  const goodCount = recSource.filter((r) => r.status === 'GOOD').length;
  const needRetryCount = recSource.length - goodCount;
  const recentTags = Array.from(
    new Set(recSource.flatMap((r) => (Array.isArray(r.tags) ? r.tags : [])).filter(Boolean)),
  ).slice(0, 4);

  const allScores = (db.scores || [])
    .filter((sc) => sc.studentId === student.id)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const subjectMap = new Map<string, ProgressCardSubjectScore>();
  for (const sc of allScores) {
    const subj = String(sc.subject || '').trim();
    if (!subj || subjectMap.has(subj)) continue;
    subjectMap.set(subj, {
      subject: subj,
      score: Number(sc.score) || 0,
      maxScore: Number(sc.maxScore) || 10,
      examType: String(sc.examType || 'Kiểm tra'),
      examDate: String(sc.date || ''),
    });
    if (subjectMap.size >= 5) break;
  }
  const subjectScores = Array.from(subjectMap.values());
  const avgScore10 =
    subjectScores.length > 0
      ? Number(
          (
            subjectScores.reduce((acc, s) => acc + (s.maxScore > 0 ? (s.score / s.maxScore) * 10 : s.score), 0) /
            subjectScores.length
          ).toFixed(1),
        )
      : practiceSummary && practiceSummary.attemptCount > 0
        ? Number(practiceSummary.avgScore10.toFixed(1))
        : null;

  const latestTuition = (db.tuition || [])
    .filter((t) => t.studentId === student.id)
    .sort((a, b) => String(b.monthLabel || '').localeCompare(String(a.monthLabel || '')))[0];
  const tuitionStatus: ProgressCardSummary['tuitionStatus'] = !latestTuition
    ? 'NONE'
    : latestTuition.status === 'PAID'
      ? 'PAID'
      : latestTuition.paidAmount > 0 && latestTuition.paidAmount < latestTuition.totalAmount
        ? 'PARTIAL'
        : 'UNPAID';

  const isExamYear = student.grade === 9 || student.grade === 12;
  let badgeLabel = 'Học tập ổn định';
  let badgeTone: ProgressCardSummary['badgeTone'] = 'NAVY';
  let suggestedTheme: ProgressCardThemeId = 'NHANTRI_NAVY';

  if ((avgScore10 !== null && avgScore10 >= 8.5) || (attTotal >= 4 && ratePercent === 100 && needRetryCount === 0)) {
    badgeLabel = avgScore10 !== null && avgScore10 >= 8.5 ? 'Thành tích xuất sắc' : 'Chuyên cần xuất sắc';
    badgeTone = 'GOLD';
    suggestedTheme = 'CELEBRATION_GOLD';
  } else if (isExamYear) {
    badgeLabel = student.grade === 9 ? 'Nước rút Tuyển sinh 10' : 'Nước rút Tốt nghiệp THPT';
    badgeTone = 'AMBER';
    suggestedTheme = 'EXAM_SPRINT';
  } else if (absent >= 2 || needRetryCount >= 2 || (avgScore10 !== null && avgScore10 < 6.5)) {
    badgeLabel = 'Cần kèm sát thêm';
    badgeTone = 'AMBER';
    suggestedTheme = 'EMERALD_GROWTH';
  } else if (goodCount > 0 || (practiceSummary && practiceSummary.attemptCount > 0)) {
    badgeLabel = 'Tiến bộ đều đặn';
    badgeTone = 'EMERALD';
    suggestedTheme = 'EMERALD_GROWTH';
  }

  const attendance = { total: attTotal, present, late, absent, makeup, ratePercent };
  const recitation = { total: recSource.length, goodCount, needRetryCount, recentTags };
  const practice = {
    attemptsCount: practiceSummary?.attemptCount || 0,
    avgScore10: practiceSummary?.avgScore10 || 0,
    totalCorrect: practiceSummary?.totalCorrect || 0,
    totalQuestions: practiceSummary?.totalQuestions || 0,
  };
  const cfg = db.siteConfigOverrides || {};
  const autoComment = buildAutoTeacherComment({
    fullName: student.fullName,
    grade: student.grade,
    attendance,
    recitation,
    practice,
    avgScore10,
    subjectScores,
  });

  return {
    studentId: student.id,
    studentCode: student.code,
    fullName: student.fullName,
    avatarUrl: student.avatarUrl || undefined,
    grade: student.grade,
    school: student.school || '',
    schoolClass: student.schoolClass || `Khối ${student.grade}`,
    centerClass: student.centerClass || '',
    parentName: student.parentName || '',
    periodKey,
    periodLabel,
    attendance,
    recitation,
    practice,
    avgScore10,
    subjectScores,
    tuitionStatus,
    tuitionMonthLabel: latestTuition?.monthLabel || '',
    badgeLabel,
    badgeTone,
    suggestedTheme,
    autoComment,
    digestUrl,
    remedialQrUrl: buildRemedialExamQrUrl(student.id, origin),
    center: {
      brandName: cfg.centerName || 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
      hotline: cfg.hotlineZalo || '0383.884.575',
      zaloUrl: cfg.zaloUrl || 'https://zalo.me/0383884575',
      address: [cfg.campus1, cfg.campus2].filter(Boolean).join(' · ') || '35 Lý Thường Kiệt · 80B Lê Lợi, Long Xuyên',
    },
    dispatch,
  };
}

export function buildZaloProgressMessage(
  summary: ProgressCardSummary,
  customNote: string,
  tone: ProgressCardTone = 'WARM_CO_MAN',
): string {
  const note = (customNote || summary.autoComment || '').trim();
  const attText =
    summary.attendance.total > 0
      ? `${summary.attendance.present}/${summary.attendance.total} buổi (${summary.attendance.ratePercent}%)`
      : 'Đi học đều đặn';
  const recText =
    summary.recitation.total > 0
      ? `${summary.recitation.goodCount}/${summary.recitation.total} lượt Đạt tốt`
      : 'Hoàn thành bài tập trên lớp';
  const scoreText =
    summary.avgScore10 !== null
      ? `${summary.avgScore10.toFixed(1)}/10`
      : summary.practice.attemptsCount > 0
        ? `${summary.practice.attemptsCount} đề luyện tập`
        : 'Đang cập nhật';

  const remedialLine = summary.remedialQrUrl ? `• Ôn bù & gỡ câu sai 1 chạm: ${summary.remedialQrUrl}` : '';
  if (tone === 'CONCISE_CLASS') {
    return [
      `[Nhân Trí] Báo cáo ${summary.periodLabel} — Em ${summary.fullName} (${summary.centerClass}):`,
      `• Chuyên cần: ${attText}`,
      `• Trả bài: ${recText}`,
      `• Điểm TB / Luyện đề: ${scoreText}`,
      note ? `• Nhận xét: ${note}` : '',
      summary.digestUrl ? `Xem chi tiết Sổ liên lạc: ${summary.digestUrl}` : '',
      remedialLine,
    ].filter(Boolean).join('\n');
  }
  if (tone === 'CELEBRATION_PRAISE') {
    const topSubj = [...summary.subjectScores].sort((a, b) => b.score - a.score)[0];
    return [
      `🌟 Kính gửi Quý Phụ huynh em ${summary.fullName} (${summary.centerClass}),`,
      `Trung tâm Nhân Trí rất vui gửi ảnh ghi nhận nỗ lực học tập ${summary.periodLabel} của con (${summary.badgeLabel})!`,
      topSubj
        ? `• Điểm sáng nổi bật: Môn ${topSubj.subject} đạt ${topSubj.score}/${topSubj.maxScore}đ · Chuyên cần ${attText}.`
        : `• Chuyên cần ${attText} · Trả bài ${recText}.`,
      note ? `• Lời nhắn từ GVCN: ${note}` : '',
      summary.digestUrl ? `• Xem chi tiết điểm & lịch học: ${summary.digestUrl}` : '',
      remedialLine,
      `Cảm ơn Quý Phụ huynh luôn đồng hành cùng Trung tâm Nhân Trí (${summary.center.hotline})!`,
    ].filter(Boolean).join('\n');
  }
  return [
    `Kính gửi Quý Phụ huynh em ${summary.fullName} (${summary.centerClass}),`,
    `Trung tâm Nhân Trí xin gửi ảnh tổng kết học tập ${summary.periodLabel} của con:`,
    `• Chuyên cần: ${attText} | Trả bài: ${recText} | Điểm TB: ${scoreText}`,
    note ? `• Nhận xét GVCN: ${note}` : '',
    summary.digestUrl ? `• Xem Sổ liên lạc chi tiết 1 chạm: ${summary.digestUrl}` : '',
    remedialLine,
    `Cần trao đổi thêm về việc học của con, Quý Phụ huynh cứ nhắn trực tiếp Cô Mẫn (${summary.center.hotline}). Trân trọng!`,
  ].filter(Boolean).join('\n');
}
