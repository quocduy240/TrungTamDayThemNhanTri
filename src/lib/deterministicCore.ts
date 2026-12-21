// ============================================================================
// 100% DETERMINISTIC CORE ENGINE (ZERO-LLM · MILLISECOND LATENCY · OFFLINE-SAFE)
// Shared identically across Cloudflare Worker, Express Server, and Vite Frontend
// ============================================================================
import type {
  DatabaseState,
  ScoreExamType,
  Student,
  VisionAnalysisMode,
} from '../types.ts';
import { buildDynamicTokensPayload } from './dynamicTokensEngine.ts';

export interface VisionImageInput {
  base64Data: string;
  mimeType: string;
}

export interface VisionScoreExtraction {
  score: number | null;
  maxScore: number;
  subject: string;
  examType: '15_PHUT' | '1_TIET' | 'GIUA_KY' | 'CUOI_KY' | 'KIEM_TRA_KHAC';
  examDate: string;
  studentNameHint: string;
  teacherComment: string;
  weakTopics: string[];
  confidence: number;
  verificationHint: string;
}

export interface VisionExamQuestionExtraction {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface VisionExamDigitizeExtraction {
  title: string;
  subject: string;
  grade: number;
  durationMinutes: number;
  questions: VisionExamQuestionExtraction[];
  confidence: number;
}

export interface VisionTimetableEntryExtraction {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  kind: 'CLASS' | 'EXAM';
  examDate: string;
  room: string;
  note: string;
}

export interface VisionTimetableExtraction {
  schoolNameHint: string;
  entries: VisionTimetableEntryExtraction[];
  confidence: number;
}

// ── 1. Vietnamese Text Normalization & Fuzzy Matching ───────────────────────

export function normalizeViText(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s.:/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeViCompact(input: string): string {
  return normalizeViText(input).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const s = a || '';
  const t = b || '';
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const prev = new Array<number>(t.length + 1);
  const curr = new Array<number>(t.length + 1);
  for (let j = 0; j <= t.length; j++) prev[j] = j;
  for (let i = 1; i <= s.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t.length; j++) prev[j] = curr[j];
  }
  return prev[t.length];
}

export function computeNameSimilarity(a: string, b: string): number {
  const na = normalizeViCompact(a);
  const nb = normalizeViCompact(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (nb.includes(na) || na.includes(nb)) return 0.92;
  const dist = levenshteinDistance(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  return Math.max(0, 1 - dist / maxLen);
}

export function matchStudentDeterministic(
  rawName: string,
  rawCode: string,
  students: Student[],
): { student: Student | null; confidence: number } {
  const cleanCode = normalizeViCompact(rawCode).replace(/\s+/g, '');
  if (cleanCode) {
    const byCode = students.find(
      (s) => normalizeViCompact(s.code).replace(/\s+/g, '') === cleanCode,
    );
    if (byCode) return { student: byCode, confidence: 1 };
  }
  const cleanName = normalizeViCompact(rawName);
  if (!cleanName) return { student: null, confidence: 0 };

  let best: Student | null = null;
  let bestScore = 0;
  for (const st of students) {
    const sim = computeNameSimilarity(cleanName, st.fullName);
    if (sim > bestScore) {
      bestScore = sim;
      best = st;
    }
  }
  if (best && bestScore >= 0.55) {
    return { student: best, confidence: Number(bestScore.toFixed(2)) };
  }
  return { student: null, confidence: 0 };
}

// ── 2. Deterministic Tuition, Schedule & Admission Advisor ──────────────────

export interface DeterministicAdvisorResult {
  reply: string;
  intent:
    | 'TUITION_FEE'
    | 'TIMETABLE_SCHEDULE'
    | 'TEACHERS'
    | 'BOARDING_SHUTTLE'
    | 'CONTACT_CAMPUS'
    | 'ENROLLMENT_PROCESS'
    | 'EXAM_PRACTICE'
    | 'GENERAL_OVERVIEW';
  matchedFacts: string[];
  engine: 'DETERMINISTIC_RULE_ADVISOR';
  latencyMs: number;
}

const formatVnd = (n: number): string =>
  `${Math.round(Number(n || 0)).toLocaleString('vi-VN')} đ`;

export function runDeterministicAdvisor(
  db: Pick<
    DatabaseState,
    | 'siteConfigOverrides'
    | 'courses'
    | 'pricingRules'
    | 'timetable'
    | 'teachers'
    | 'students'
    | 'rooms'
    | 'exams'
    | 'lessonPreps'
    | 'teacherResources'
    | 'stateVersion'
  >,
  rawQuestion: string,
): DeterministicAdvisorResult {
  const started = Date.now();
  const q = normalizeViCompact(rawQuestion);
  const cfg = db.siteConfigOverrides;
  const courses = db.courses || [];
  const timetable = db.timetable || [];
  const teachers = db.teachers || [];
  const tokens = buildDynamicTokensPayload(db);
  const facts: string[] = [];

  // Detect STEM / Công nghệ Độc bản intent
  const isStemQuery =
    q.includes('stem') ||
    q.includes('lap trinh') ||
    q.includes('code') ||
    q.includes('python') ||
    q.includes('scratch') ||
    q.includes('arduino') ||
    q.includes('robot') ||
    q.includes('video') ||
    q.includes('tin hoc nang cao') ||
    q.includes('doc ban');

  // Detect specific grade (1..12)
  const gradeMatch = q.match(/(?:lop|khoi)\s*(1[0-2]|[1-9])\b/) || q.match(/\b(1[0-2]|[1-9])[a-z]\b/);
  const gradeNum = gradeMatch ? Number(gradeMatch[1]) : null;
  const targetLevel =
    gradeNum === null
      ? q.includes('tieu hoc') || q.includes('cap 1')
        ? 'CAP_1'
        : q.includes('thcs') || q.includes('cap 2')
          ? 'CAP_2'
          : q.includes('thpt') || q.includes('cap 3')
            ? 'CAP_3'
            : null
      : gradeNum <= 5
        ? 'CAP_1'
        : gradeNum <= 9
          ? 'CAP_2'
          : 'CAP_3';

  // Detect specific subject
  const subjectCatalog = [
    { key: 'toan', label: 'Toán' },
    { key: 'ngu van', label: 'Ngữ văn' },
    { key: 'van', label: 'Ngữ văn' },
    { key: 'tieng anh', label: 'Tiếng Anh' },
    { key: 'anh', label: 'Tiếng Anh' },
    { key: 'vat li', label: 'Vật lí' },
    { key: 'vat ly', label: 'Vật lí' },
    { key: 'ly', label: 'Vật lí' },
    { key: 'hoa', label: 'Hóa học' },
    { key: 'sinh', label: 'Sinh học' },
    { key: 'khtn', label: 'KHTN' },
    { key: 'tin hoc', label: 'Tin học' },
  ];
  const matchedSubject = subjectCatalog.find((s) => q.includes(s.key))?.label || null;

  // Intent 0: STEM Độc bản courses
  if (isStemQuery) {
    const stemCourses = courses.filter((c) => c.category === 'STEM_DOC_BAN');
    const lines = [
      `Khối Công nghệ STEM Độc bản tại ${cfg?.centerName || 'Trung Tâm Nhân Trí'} (nhóm nhỏ tối đa ${tokens.stats.group_size_max} HS · ưu đãi đóng năm -${tokens.discounts.annual_pct}%):`,
      ...stemCourses.map(
        (c) => `• ${c.title} (${c.grades}): ${formatVnd(c.monthlyPrice)}${c.unitLabel || '/tháng'}.`,
      ),
      `Phụ huynh có thể tính ngay Combo Văn hóa + STEM tại công cụ Dự toán 30s hoặc nhắn Zalo ${cfg?.hotlineZalo || '0383.88.45.75 (Cô Mẫn)'} để đăng ký trải nghiệm Phòng Lab miễn phí.`,
    ];
    stemCourses.forEach((c) => facts.push(`${c.title}: ${formatVnd(c.monthlyPrice)}`));
    return {
      reply: lines.join('\n'),
      intent: 'TUITION_FEE',
      matchedFacts: facts,
      engine: 'DETERMINISTIC_RULE_ADVISOR',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  // Intent 1: Tuition / Pricing / Discounts / Circular 29
  if (
    q.includes('hoc phi') ||
    q.includes('bao nhieu') ||
    q.includes('gia') ||
    q.includes('uu dai') ||
    q.includes('giam') ||
    q.includes('dong ca nam') ||
    q.includes('ban tru') ||
    q.includes('dua ruoc') ||
    q.includes('goi hoc') ||
    q.includes('thong tu 29')
  ) {
    const relevantCourses = targetLevel
      ? courses.filter((c) => c.category !== 'STEM_DOC_BAN' && c.level === targetLevel)
      : courses;
    const discountPct = tokens.discounts.annual_pct;
    const lines: string[] = [];

    if (relevantCourses.length > 0) {
      lines.push(
        `Biểu học phí công khai đồng bộ thời gian thực tại ${cfg?.centerName || 'Trung Tâm Nhân Trí'}${gradeNum ? ` (áp dụng Khối ${gradeNum})` : ''} — Tuân thủ Thông tư 29/2024:`,
      );
      for (const c of relevantCourses) {
        const monthly = Number(c.monthlyPrice || 0);
        const annualTotal = Math.round(monthly * 12 * (1 - discountPct / 100));
        const annualMonthlyEq = Math.round(annualTotal / 12);
        const unit = c.unitLabel || (c.billingModel === 'PER_SUBJECT' ? '/môn/tháng' : '/tháng');
        const line = `• ${c.title} (${c.grades}): ${formatVnd(monthly)}${unit}. Đóng 12 tháng (-${discountPct}%): ${formatVnd(annualTotal)}/năm (~${formatVnd(annualMonthlyEq)}/tháng).`;
        lines.push(line);
        facts.push(`${c.title}: ${formatVnd(monthly)}${unit}`);
      }
    }
    lines.push(
      `• Phụ thu tùy chọn: Bán trú cơm nước +${tokens.addons.boarding.price}/tháng · Đưa rước an toàn +${tokens.addons.shuttle.price}/tháng.`,
    );
    lines.push(
      `• Ưu đãi Gia đình đồng hành: 2 con -${tokens.discounts.sibling_2_pct}%, 3 con -${tokens.discounts.sibling_3_pct}%, 4 con+ -${tokens.discounts.sibling_4_pct}% (cộng dồn với ưu đãi năm -${discountPct}% trên học phí chính).`,
    );
    lines.push(
      `Quý Phụ huynh có thể dùng bảng Dự toán 30s ngay bên cạnh hoặc nhắn Zalo ${cfg?.hotlineZalo || '0383.88.45.75 (Cô Mẫn)'} để giữ suất học thử miễn phí.`,
    );
    return {
      reply: lines.join('\n'),
      intent: q.includes('ban tru') || q.includes('dua ruoc') ? 'BOARDING_SHUTTLE' : 'TUITION_FEE',
      matchedFacts: facts,
      engine: 'DETERMINISTIC_RULE_ADVISOR',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  // Intent 2: Timetable / Class Schedule
  if (
    q.includes('lich hoc') ||
    q.includes('thoi khoa bieu') ||
    q.includes('tkb') ||
    q.includes('thu ') ||
    q.includes('ca hoc') ||
    q.includes('gio hoc') ||
    q.includes('trung the duc') ||
    q.includes('hoc bu')
  ) {
    const filteredSlots = timetable.filter((sl) => {
      if (sl.status === 'OFF') return false;
      if (gradeNum && !normalizeViCompact(sl.centerClass).includes(String(gradeNum))) return false;
      if (matchedSubject && !normalizeViCompact(sl.subject).includes(normalizeViCompact(matchedSubject))) {
        return false;
      }
      return true;
    });

    const lines: string[] = [];
    if (filteredSlots.length > 0) {
      lines.push(
        `Lịch học hiện đang mở${gradeNum ? ` cho Khối ${gradeNum}` : ''}${matchedSubject ? ` · môn ${matchedSubject}` : ''} (${filteredSlots.length} ca/tuần):`,
      );
      for (const sl of filteredSlots.slice(0, 6)) {
        lines.push(
          `• ${sl.day} (${sl.timeRange}) · Lớp ${sl.centerClass} · ${sl.subject} · GV ${sl.teacherName} · Phòng ${sl.room}`,
        );
        facts.push(`${sl.day} ${sl.timeRange} ${sl.centerClass} ${sl.subject}`);
      }
      if (filteredSlots.length > 6) {
        lines.push(`… và ${filteredSlots.length - 6} ca học khác trong mục Thời khóa biểu.`);
      }
    } else {
      lines.push(
        `Trung tâm xếp lịch linh hoạt 3 buổi Sáng / Chiều / Tối từ Thứ 2 đến Thứ 7, có ca học bù buổi tối tự động cho học sinh trùng lịch Thể dục hoặc hoạt động ở trường.`,
      );
    }
    lines.push(
      `Học sinh và phụ huynh có thể đồng bộ trực tiếp lịch học vào Google/Apple Calendar (.ics) ngay sau khi đăng nhập.`,
    );
    return {
      reply: lines.join('\n'),
      intent: 'TIMETABLE_SCHEDULE',
      matchedFacts: facts,
      engine: 'DETERMINISTIC_RULE_ADVISOR',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  // Intent 3: Teachers
  if (q.includes('giao vien') || q.includes('thay') || q.includes('co ') || q.includes('giang day')) {
    const matchedTeachers = teachers.filter((t) => {
      if (t.status !== 'ACTIVE') return false;
      if (matchedSubject) {
        return (t.subjects || []).some((s) =>
          normalizeViCompact(s).includes(normalizeViCompact(matchedSubject)),
        );
      }
      return true;
    });
    const lines: string[] = [
      `Đội ngũ giáo viên đang trực tiếp giảng dạy tại ${cfg?.shortName || 'Nhân Trí'}${matchedSubject ? ` môn ${matchedSubject}` : ''} (${matchedTeachers.length} thầy/cô):`,
    ];
    for (const t of matchedTeachers.slice(0, 6)) {
      lines.push(
        `• ${t.name} (${t.degree || 'Giáo viên chuyên môn'}, ${t.experienceYears} năm kinh nghiệm) · Bộ môn: ${(t.subjects || []).join(', ')}`,
      );
      facts.push(`${t.name} - ${(t.subjects || []).join(', ')}`);
    }
    return {
      reply: lines.join('\n'),
      intent: 'TEACHERS',
      matchedFacts: facts,
      engine: 'DETERMINISTIC_RULE_ADVISOR',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  // Intent 4: Address / Campus / Contact
  if (
    q.includes('dia chi') ||
    q.includes('o dau') ||
    q.includes('co so') ||
    q.includes('lien he') ||
    q.includes('so dien thoai') ||
    q.includes('zalo') ||
    q.includes('hotline')
  ) {
    const lines = [
      `Thông tin liên hệ chính thức của ${cfg?.centerName || 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí'}:`,
      `• Cơ sở 1: ${cfg?.campus1 || 'Đang cập nhật'}`,
      cfg?.campus2 ? `• Cơ sở 2: ${cfg.campus2}` : '',
      `• Hotline / Zalo tư vấn trực tiếp: ${cfg?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}`,
      cfg?.contactEmail ? `• Email học vụ: ${cfg.contactEmail}` : '',
    ].filter(Boolean);
    facts.push(cfg?.hotlineZalo || 'Hotline', cfg?.campus1 || 'CS1');
    return {
      reply: lines.join('\n'),
      intent: 'CONTACT_CAMPUS',
      matchedFacts: facts,
      engine: 'DETERMINISTIC_RULE_ADVISOR',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  // Intent 5: Exams & Practice
  if (q.includes('de thi') || q.includes('luyen de') || q.includes('on thi') || q.includes('gdpt')) {
    const examCount = (db.exams || []).length;
    const lines = [
      `Kho luyện đề trực tuyến chuẩn chương trình GDPT 2018 hiện có ${examCount} bộ đề từ Khối 1 đến Khối 12.`,
      `• Tự động chấm điểm tức thì sau khi nộp bài và đưa các câu làm sai vào "Thử thách sửa sai 5 phút".`,
      `• Kết quả bài làm được đồng bộ thẳng về sổ điểm Giáo viên và báo cáo của Phụ huynh.`,
    ];
    facts.push(`${examCount} bộ đề GDPT 2018`);
    return {
      reply: lines.join('\n'),
      intent: 'EXAM_PRACTICE',
      matchedFacts: facts,
      engine: 'DETERMINISTIC_RULE_ADVISOR',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  // Intent 6: Enrollment / General Overview
  const activeCourseLines = courses
    .slice(0, 3)
    .map((c) => `• ${c.title} (${c.grades}): ${formatVnd(c.monthlyPrice)}/tháng`)
    .join('\n');
  const overview = [
    `Chào bạn! ${cfg?.centerName || 'Trung Tâm Nhân Trí'} chuyên bồi dưỡng Toán, Ngữ văn, Tiếng Anh và các môn tổ hợp GDPT 2018 cho học sinh từ Lớp 1 đến Lớp 12.`,
    activeCourseLines,
    `• Cơ sở 1: ${cfg?.campus1 || 'Long Xuyên'} · Hotline/Zalo: ${cfg?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.`,
    `Bạn có thể hỏi cụ thể hơn về "học phí lớp 9", "lịch học Toán lớp 12", "bán trú đưa rước" hoặc "địa chỉ cơ sở" để nhận thông tin chính xác ngay lập tức.`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    reply: overview,
    intent: q.includes('dang ky') || q.includes('nhap hoc') ? 'ENROLLMENT_PROCESS' : 'GENERAL_OVERVIEW',
    matchedFacts: courses.map((c) => `${c.title}: ${formatVnd(c.monthlyPrice)}`),
    engine: 'DETERMINISTIC_RULE_ADVISOR',
    latencyMs: Math.max(1, Date.now() - started),
  };
}

// ── 3. Deterministic Pedagogical Rubric Engine (GDPT 2018 / Thông tư 22) ───

export interface DeterministicStudentEvaluation {
  studentName: string;
  studentCode: string;
  avgScore: number | null;
  trendDelta: number | null;
  attendanceRate: number;
  strongestSubject: string | null;
  focusSubject: string | null;
  ratingLabel: 'Tốt' | 'Khá' | 'Đạt' | 'Cần kèm sát';
  evaluation: string;
  weeklyActionPlan: string[];
  engine: 'PEDAGOGICAL_RULE_ENGINE';
  latencyMs: number;
}

export function generateDeterministicStudentEvaluation(
  db: Pick<DatabaseState, 'students' | 'scores' | 'attendance' | 'classExamAssignments' | 'pedagogicalNotes'>,
  studentId: string,
): DeterministicStudentEvaluation {
  const started = Date.now();
  const student = (db.students || []).find((s) => s.id === studentId);
  if (!student) {
    throw new Error('Không tìm thấy học viên để tạo nhận xét học lực.');
  }

  const scores = (db.scores || [])
    .filter((s) => s.studentId === student.id)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const attendance = (db.attendance || []).filter((a) => a.studentId === student.id);
  const assignments = (db.classExamAssignments || []).filter(
    (a) => normalizeViCompact(a.targetClass) === normalizeViCompact(student.centerClass),
  );
  const submittedAssignments = assignments.filter((a) =>
    (a.submissions || []).some((sub) => sub.studentId === student.id),
  );

  const avgScore =
    scores.length > 0
      ? Number((scores.reduce((acc, s) => acc + Number(s.score || 0), 0) / scores.length).toFixed(2))
      : null;

  // Chronological trend (second half avg minus first half avg)
  let trendDelta: number | null = null;
  if (scores.length >= 2) {
    const mid = Math.floor(scores.length / 2);
    const firstAvg = scores.slice(0, mid).reduce((acc, s) => acc + s.score, 0) / mid;
    const secondAvg =
      scores.slice(mid).reduce((acc, s) => acc + s.score, 0) / (scores.length - mid);
    trendDelta = Number((secondAvg - firstAvg).toFixed(2));
  }

  // Per-subject breakdown
  const subjectStats = new Map<string, { sum: number; count: number }>();
  for (const sc of scores) {
    const cur = subjectStats.get(sc.subject) || { sum: 0, count: 0 };
    cur.sum += Number(sc.score || 0);
    cur.count += 1;
    subjectStats.set(sc.subject, cur);
  }
  const rankedSubjects = Array.from(subjectStats.entries())
    .map(([subject, st]) => ({ subject, avg: Number((st.sum / st.count).toFixed(2)) }))
    .sort((a, b) => b.avg - a.avg);

  const strongestSubject = rankedSubjects[0]?.subject || null;
  const focusSubject =
    rankedSubjects.length > 1 && rankedSubjects[rankedSubjects.length - 1].avg < 7.5
      ? rankedSubjects[rankedSubjects.length - 1].subject
      : rankedSubjects[0] && rankedSubjects[0].avg < 6.5
        ? rankedSubjects[0].subject
        : null;

  const presentCount = attendance.filter(
    (a) => a.status === 'PRESENT' || a.status === 'MAKEUP_EVENING',
  ).length;
  const absentUnexcused = attendance.filter((a) => a.status === 'ABSENT').length;
  const attendanceRate =
    attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : 100;

  const ratingLabel: DeterministicStudentEvaluation['ratingLabel'] =
    avgScore === null
      ? 'Đạt'
      : avgScore >= 8.0
        ? 'Tốt'
        : avgScore >= 6.5
          ? 'Khá'
          : avgScore >= 5.0
            ? 'Đạt'
            : 'Cần kèm sát';

  const trendSentence =
    trendDelta === null
      ? ''
      : trendDelta >= 0.4
        ? ` Điểm số đang có xu hướng tiến bộ rõ rệt (+${trendDelta.toFixed(1)} điểm so với giai đoạn đầu).`
        : trendDelta <= -0.4
          ? ` Điểm gần đây có dấu hiệu chững lại (${trendDelta.toFixed(1)} điểm), cần ôn củng cố lại phần kiến thức mới.`
          : ' Phong độ học tập duy trì ổn định qua các bài kiểm tra.';

  const levelClause =
    avgScore === null
      ? 'có tinh thần học tập nghiêm túc và hòa nhập tốt với nhịp độ lớp học'
      : avgScore >= 8.0
        ? `đạt mức học lực Tốt theo chuẩn GDPT 2018 (ĐTB ${avgScore.toFixed(1)}/10)`
        : avgScore >= 6.5
          ? `đạt mức học lực Khá (ĐTB ${avgScore.toFixed(1)}/10), nắm vững phần lớn kiến thức nền tảng`
          : avgScore >= 5.0
            ? `đạt mức Đạt (ĐTB ${avgScore.toFixed(1)}/10), cần rèn thêm kỹ năng làm bài tốc độ và trình bày`
            : `đang cần được kèm sát thêm (ĐTB ${avgScore.toFixed(1)}/10) để bù lỗ hổng kiến thức căn bản`;

  const subjectClause = strongestSubject
    ? focusSubject && focusSubject !== strongestSubject
      ? ` Môn nổi bật nhất là ${strongestSubject} (${rankedSubjects[0].avg.toFixed(1)} đ); cần tăng cường phụ đạo môn ${focusSubject} (${rankedSubjects[rankedSubjects.length - 1].avg.toFixed(1)} đ).`
      : ` Em thể hiện tốt nhất ở môn ${strongestSubject} (${rankedSubjects[0].avg.toFixed(1)} đ).`
    : '';

  const attendanceClause =
    attendanceRate >= 90
      ? ` Tỷ lệ chuyên cần rất tốt (${attendanceRate}%).`
      : ` Tỷ lệ chuyên cần đạt ${attendanceRate}%${absentUnexcused > 0 ? ` (${absentUnexcused} buổi vắng không phép)` : ''}, đề nghị phụ huynh phối hợp đôn đốc em đi học đầy đủ.`;

  const examClause =
    assignments.length > 0
      ? ` Đã hoàn thành ${submittedAssignments.length}/${assignments.length} đề luyện tập giáo viên giao.`
      : '';

  const evaluation = `Em ${student.fullName} (lớp ${student.centerClass}) ${levelClause}.${trendSentence}${subjectClause}${attendanceClause}${examClause} Giáo viên sẽ tiếp tục theo sát và cập nhật lộ trình ôn tập tuần tới cùng gia đình.`;

  const weeklyActionPlan: string[] = [];
  if (focusSubject) {
    weeklyActionPlan.push(`Dành thêm 2 buổi trả bài/phụ đạo trọng tâm cho môn ${focusSubject}.`);
  }
  if (assignments.length > submittedAssignments.length) {
    weeklyActionPlan.push(
      `Hoàn thành ${assignments.length - submittedAssignments.length} đề luyện tập còn hạn trên cổng học sinh.`,
    );
  }
  if (attendanceRate < 90) {
    weeklyActionPlan.push('Sắp xếp lịch học bù ca tối cho các buổi nghỉ để không bị hổng bài mới.');
  }
  if (weeklyActionPlan.length === 0) {
    weeklyActionPlan.push('Duy trì nhịp độ luyện đề nâng cao mỗi tuần 1 đề để giữ vững phong độ.');
  }

  return {
    studentName: student.fullName,
    studentCode: student.code,
    avgScore,
    trendDelta,
    attendanceRate,
    strongestSubject,
    focusSubject,
    ratingLabel,
    evaluation,
    weeklyActionPlan,
    engine: 'PEDAGOGICAL_RULE_ENGINE',
    latencyMs: Math.max(1, Date.now() - started),
  };
}

// ── 4. Deterministic Vietnamese BM25 + Synonym Search Engine ────────────────

export interface DeterministicSearchHit {
  id: string;
  category: 'COURSE' | 'ARTICLE' | 'TIMETABLE' | 'TEACHER' | 'STUDENT' | 'NOTIFICATION' | 'EXAM';
  title: string;
  snippet: string;
  meta: string;
  score: number;
  targetTab?: string;
}

const VI_SEARCH_SYNONYMS: Record<string, string[]> = {
  tkb: ['thoi khoa bieu', 'lich hoc', 'ca hoc'],
  hp: ['hoc phi', 'cong no'],
  gv: ['giao vien', 'thay', 'co'],
  hs: ['hoc sinh', 'hoc vien'],
  anh: ['tieng anh', 'ngoai ngu'],
  van: ['ngu van'],
  ly: ['vat li', 'vat ly'],
};

function expandQueryTokens(normQuery: string): string[] {
  const base = normQuery.split(' ').filter((t) => t.length >= 2);
  const expanded = new Set<string>(base);
  for (const tok of base) {
    const syns = VI_SEARCH_SYNONYMS[tok];
    if (syns) {
      for (const s of syns) {
        for (const sub of s.split(' ')) {
          if (sub.length >= 2) expanded.add(sub);
        }
      }
    }
  }
  return Array.from(expanded);
}

function scoreBm25Field(haystack: string, normQuery: string, tokens: string[], titleBoost = 1): number {
  const normHay = normalizeViCompact(haystack);
  if (!normHay || !normQuery) return 0;
  let score = 0;
  if (normHay === normQuery) score += 24 * titleBoost;
  else if (normHay.includes(normQuery)) score += 14 * titleBoost;

  const words = normHay.split(' ');
  for (const tok of tokens) {
    if (words.includes(tok)) {
      score += 5 * titleBoost;
    } else if (normHay.includes(tok)) {
      score += (tok.length >= 4 ? 3 : 1.5) * titleBoost;
    }
  }
  return score;
}

export function runDeterministicVietnameseSearch(
  db: DatabaseState,
  query: string,
  options?: { limit?: number; allowPrivate?: boolean },
): {
  query: string;
  hits: DeterministicSearchHit[];
  summary: string | null;
  engine: 'EDGE_BM25_DETERMINISTIC';
  latencyMs: number;
} {
  const started = Date.now();
  const cleanQuery = String(query || '').trim().slice(0, 200);
  const normQuery = normalizeViCompact(cleanQuery);
  const tokens = expandQueryTokens(normQuery);
  const limit = Math.min(25, Math.max(3, Number(options?.limit || 12)));
  const hits: DeterministicSearchHit[] = [];

  if (!normQuery) {
    return {
      query: cleanQuery,
      hits: [],
      summary: null,
      engine: 'EDGE_BM25_DETERMINISTIC',
      latencyMs: 1,
    };
  }

  for (const c of db.courses || []) {
    const score =
      scoreBm25Field(c.title, normQuery, tokens, 1.5) +
      scoreBm25Field(`${c.grades} ${(c.subjects || []).join(' ')} ${(c.highlights || []).join(' ')}`, normQuery, tokens, 1);
    if (score > 0) {
      hits.push({
        id: `course:${c.id}`,
        category: 'COURSE',
        title: c.title,
        snippet: (c.highlights || []).slice(0, 2).join(' · ') || c.grades,
        meta: `${formatVnd(c.monthlyPrice)}/tháng`,
        score: score + 2,
        targetTab: 'system',
      });
    }
  }

  for (const art of db.editorialArticles || []) {
    const plain = String(art.contentHtml || '').replace(/<[^>]+>/g, ' ');
    const score =
      scoreBm25Field(art.title, normQuery, tokens, 1.5) +
      scoreBm25Field(`${art.excerpt || ''} ${plain} ${art.category || ''}`, normQuery, tokens, 0.8);
    if (score > 0) {
      hits.push({
        id: `art:${art.id}`,
        category: 'ARTICLE',
        title: art.title,
        snippet: (art.excerpt || plain).slice(0, 150),
        meta: art.category || 'Tin tức Nhân Trí',
        score: score + 1,
        targetTab: 'content-studio',
      });
    }
  }

  for (const sl of db.timetable || []) {
    const score = scoreBm25Field(
      `${sl.centerClass} ${sl.subject} ${sl.teacherName} ${sl.day} ${sl.timeRange} ${sl.room}`,
      normQuery,
      tokens,
      1.2,
    );
    if (score > 0) {
      hits.push({
        id: `tt:${sl.id}`,
        category: 'TIMETABLE',
        title: `${sl.centerClass} · ${sl.subject}`,
        snippet: `${sl.day} (${sl.timeRange}) · GV ${sl.teacherName} · Phòng ${sl.room}`,
        meta: sl.slotType === 'MAIN' ? 'TKB Chính' : 'TKB Phụ',
        score,
        targetTab: 'timetable',
      });
    }
  }

  for (const t of db.teachers || []) {
    const score =
      scoreBm25Field(`${t.name} ${t.shortName}`, normQuery, tokens, 1.5) +
      scoreBm25Field(`${(t.subjects || []).join(' ')} ${t.degree || ''} ${t.roomDefault || ''}`, normQuery, tokens, 1);
    if (score > 0) {
      hits.push({
        id: `teacher:${t.id}`,
        category: 'TEACHER',
        title: t.name,
        snippet: `${(t.subjects || []).join(', ')} · ${t.degree || 'Giáo viên Nhân Trí'}`,
        meta: `Phòng ${t.roomDefault || '—'}`,
        score: score + 1,
        targetTab: 'teachers',
      });
    }
  }

  for (const ex of db.exams || []) {
    const score =
      scoreBm25Field(`${ex.title} ${ex.subject}`, normQuery, tokens, 1.4) +
      scoreBm25Field(`Khối ${ex.grade} ${ex.curriculumStandard || ''}`, normQuery, tokens, 1);
    if (score > 0) {
      hits.push({
        id: `exam:${ex.id}`,
        category: 'EXAM',
        title: ex.title,
        snippet: `Môn ${ex.subject} · Khối ${ex.grade} · ${(ex.questions || []).length} câu`,
        meta: `${ex.durationMinutes} phút`,
        score,
        targetTab: 'exams',
      });
    }
  }

  if (options?.allowPrivate) {
    for (const st of db.students || []) {
      const score =
        scoreBm25Field(`${st.fullName} ${st.code}`, normQuery, tokens, 1.6) +
        scoreBm25Field(`${st.centerClass} ${st.school || ''} ${st.parentName || ''} ${st.parentPhone || ''}`, normQuery, tokens, 1);
      if (score > 0) {
        hits.push({
          id: `student:${st.id}`,
          category: 'STUDENT',
          title: `${st.fullName} (${st.code})`,
          snippet: `Lớp ${st.centerClass} · Trường ${st.school || '—'} · PH ${st.parentName || '—'}`,
          meta: st.status,
          score: score + 3,
          targetTab: 'students',
        });
      }
    }
  }

  for (const n of db.notifications || []) {
    const score = scoreBm25Field(`${n.title} ${n.body || ''}`, normQuery, tokens, 1);
    if (score > 0) {
      hits.push({
        id: `notif:${n.id}`,
        category: 'NOTIFICATION',
        title: n.title,
        snippet: (n.body || '').slice(0, 150),
        meta: n.createdAt?.slice(0, 10) || 'Thông báo',
        score,
        targetTab: 'social',
      });
    }
  }

  hits.sort((a, b) => b.score - a.score);
  const topHits = hits.slice(0, limit);
  const summary =
    topHits.length > 0
      ? `Tìm thấy ${topHits.length} kết quả khớp nhất cho "${cleanQuery}". Nổi bật: ${topHits[0].title} (${topHits[0].snippet}).`
      : null;

  return {
    query: cleanQuery,
    hits: topHits,
    summary,
    engine: 'EDGE_BM25_DETERMINISTIC',
    latencyMs: Math.max(1, Date.now() - started),
  };
}

// ── 5. Deterministic Document / OCR / CSV / Exam / Timetable Parsers ────────

const SUBJECT_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\btoan\b/i, label: 'Toán' },
  { regex: /\b(?:ngu\s*van|van\s*hoc|mon\s*van)\b/i, label: 'Ngữ văn' },
  { regex: /\b(?:tieng\s*anh|anh\s*van|english|ngoai\s*ngu)\b/i, label: 'Tiếng Anh' },
  { regex: /\b(?:vat\s*l[iy]|mon\s*l[iy])\b/i, label: 'Vật lí' },
  { regex: /\b(?:hoa\s*hoc|mon\s*hoa)\b/i, label: 'Hóa học' },
  { regex: /\b(?:sinh\s*hoc|mon\s*sinh)\b/i, label: 'Sinh học' },
  { regex: /\b(?:khtn|khoa\s*hoc\s*tu\s*nhien)\b/i, label: 'KHTN' },
  { regex: /\b(?:lich\s*su|mon\s*su)\b/i, label: 'Lịch sử' },
  { regex: /\b(?:dia\s*l[iy]|mon\s*dia)\b/i, label: 'Địa lí' },
  { regex: /\b(?:tin\s*hoc)\b/i, label: 'Tin học' },
  { regex: /\b(?:gdcd|giao\s*duc\s*cong\s*dan)\b/i, label: 'GDCD' },
];

export function detectSubjectFromText(raw: string, fallback = 'Toán'): string {
  const norm = normalizeViText(raw);
  for (const p of SUBJECT_PATTERNS) {
    if (p.regex.test(norm)) return p.label;
  }
  return fallback;
}

export function detectExamTypeFromText(raw: string): ScoreExamType {
  const norm = normalizeViText(raw);
  if (norm.includes('cuoi ky') || norm.includes('hoc ky') || norm.includes('hk1') || norm.includes('hk2')) {
    return 'CUOI_KY';
  }
  if (norm.includes('giua ky') || norm.includes('gk1') || norm.includes('gk2')) {
    return 'GIUA_KY';
  }
  if (norm.includes('1 tiet') || norm.includes('45 phut') || norm.includes('45p')) {
    return '1_TIET';
  }
  if (norm.includes('mieng') || norm.includes('thuong xuyen')) {
    return 'MIENG';
  }
  return '15_PHUT';
}

function normalizeDateToIso(raw: string): string {
  const isoMatch = raw.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const vnMatch = raw.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);
  if (vnMatch) {
    return `${vnMatch[3]}-${vnMatch[2].padStart(2, '0')}-${vnMatch[1].padStart(2, '0')}`;
  }
  return new Date().toISOString().slice(0, 10);
}

export function parseScorePaperDeterministic(
  rawText: string,
  context?: { expectedStudentName?: string; hintSubject?: string },
): VisionScoreExtraction {
  const clean = String(rawText || '').trim();
  const norm = normalizeViText(clean);

  // Extract score: look for "diem: 8.5", "8,5/10", "9.0 đ", or standalone valid score
  let score: number | null = null;
  let scoreConfidence = 40;
  const labeledScore = clean.match(
    /(?:điểm|diem|score|kết\s*quả|ket\s*qua)\s*[:=\-]?\s*(10(?:[.,]0+)?|[0-9](?:[.,][0-9]{1,2})?)/i,
  );
  const slashScore = clean.match(/\b(10(?:[.,]0+)?|[0-9](?:[.,][0-9]{1,2})?)\s*\/\s*10\b/);
  if (labeledScore) {
    score = Number(labeledScore[1].replace(',', '.'));
    scoreConfidence = 92;
  } else if (slashScore) {
    score = Number(slashScore[1].replace(',', '.'));
    scoreConfidence = 90;
  } else {
    const anyNum = clean.match(/\b(10(?:[.,]0)?|[0-9][.,][0-9]{1,2})\b/);
    if (anyNum) {
      score = Number(anyNum[1].replace(',', '.'));
      scoreConfidence = 72;
    }
  }
  if (score !== null) {
    score = Math.max(0, Math.min(10, Math.round(score * 100) / 100));
  }

  // Extract student name if labeled
  const nameMatch = clean.match(/(?:họ\s*(?:và\s*)?tên|ho\s*ten|học\s*sinh|hoc\s*sinh)\s*[:\-]\s*([^\n\r,;]{3,50})/i);
  const studentNameHint = nameMatch ? nameMatch[1].trim() : context?.expectedStudentName || '';

  const subject = detectSubjectFromText(clean, context?.hintSubject || 'Toán');
  const detectedExam = detectExamTypeFromText(clean);
  const examType: VisionScoreExtraction['examType'] =
    detectedExam === '15_PHUT' ||
    detectedExam === '1_TIET' ||
    detectedExam === 'GIUA_KY' ||
    detectedExam === 'CUOI_KY'
      ? detectedExam
      : 'KIEM_TRA_KHAC';
  const examDate = normalizeDateToIso(clean);

  const teacherCommentMatch = clean.match(/(?:nhận\s*xét|nhan\s*xet|lời\s*phê|loi\s*phe)\s*[:\-]\s*([^\n\r]{3,160})/i);
  const teacherComment = teacherCommentMatch ? teacherCommentMatch[1].trim() : '';

  const verificationHint = clean
    ? `Trích xuất tự động: Môn ${subject}${score !== null ? `, điểm ${score.toFixed(1)}/10` : ', chưa đọc rõ chữ số điểm'}.${teacherComment ? ` Nhận xét: ${teacherComment}.` : ''} Vui lòng đối chiếu nhanh với ảnh minh chứng R2.`
    : 'Ảnh đã lưu lên R2. Hãy đối chiếu trực tiếp ảnh minh chứng và nhập/xác nhận điểm số chính xác.';

  return {
    score,
    maxScore: 10,
    subject,
    examType,
    examDate,
    studentNameHint,
    teacherComment,
    weakTopics: norm.includes('hinh hoc') ? ['Hình học'] : norm.includes('phuong trinh') ? ['Phương trình'] : [],
    confidence: scoreConfidence,
    verificationHint,
  };
}

export function parseExamQuestionsDeterministic(
  rawText: string,
  context?: { hintSubject?: string; hintGrade?: number },
): VisionExamDigitizeExtraction {
  const clean = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const subject = detectSubjectFromText(clean, context?.hintSubject || 'Toán');
  const gradeMatch = normalizeViText(clean).match(/(?:lop|khoi)\s*(1[0-2]|[1-9])\b/);
  const grade = gradeMatch ? Number(gradeMatch[1]) : context?.hintGrade || 9;
  const durMatch = normalizeViText(clean).match(/(\d{2,3})\s*(?:phut|p\b)/);
  const durationMinutes = durMatch ? Math.max(10, Math.min(180, Number(durMatch[1]))) : 45;

  const firstLine = clean.split('\n').find((l) => l.trim().length >= 6) || '';
  const title =
    firstLine && !/^(?:câu|cau|bài|bai)\s*\d+/i.test(firstLine.trim())
      ? firstLine.trim().slice(0, 120)
      : `Đề luyện tập ${subject} Khối ${grade}`;

  // Split blocks starting with "Câu 1:" / "Câu 1." / "1." / "Bài 1:"
  const blocks = clean
    .split(/(?=(?:^|\n)\s*(?:câu|cau|bài|bai)?\s*\d{1,2}\s*[.:)\-])/)
    .map((b) => b.trim())
    .filter((b) => /^(?:câu|cau|bài|bai)?\s*\d{1,2}\s*[.:)\-]/i.test(b));

  const questions: VisionExamDigitizeExtraction['questions'] = [];
  const letterToIdx: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };

  for (const block of blocks.slice(0, 30)) {
    const cleanedBlock = block.replace(/^(?:câu|cau|bài|bai)?\s*\d{1,2}\s*[.:)\-]\s*/i, '').trim();
    const ansMatch = cleanedBlock.match(/(?:đáp\s*án|dap\s*an|đ\/a|da)\s*[:\-]?\s*([ABCD])/i);
    const correctIndex = ansMatch ? letterToIdx[ansMatch[1].toUpperCase()] ?? 0 : 0;

    const expMatch = cleanedBlock.match(/(?:giải\s*thích|giai\s*thich|hướng\s*dẫn|huong\s*dan)\s*[:\-]\s*([^\n]+)/i);
    const explanation = expMatch
      ? expMatch[1].trim()
      : 'Xem lại kiến thức trọng tâm và đối chiếu các phương án A, B, C, D.';

    const bodyForOpts = cleanedBlock
      .replace(/(?:đáp\s*án|dap\s*an|đ\/a|da)\s*[:\-]?\s*[ABCD][^\n]*/gi, '')
      .replace(/(?:giải\s*thích|giai\s*thich|hướng\s*dẫn|huong\s*dan)\s*[:\-][^\n]*/gi, '')
      .trim();

    const optMatch = bodyForOpts.match(
      /([\s\S]*?)(?:^|\s)A\s*[.)]\s*([\s\S]*?)(?:^|\s)B\s*[.)]\s*([\s\S]*?)(?:^|\s)C\s*[.)]\s*([\s\S]*?)(?:^|\s)D\s*[.)]\s*([\s\S]*)$/i,
    );

    if (optMatch) {
      questions.push({
        prompt: optMatch[1].replace(/\s+/g, ' ').trim(),
        options: [
          optMatch[2].replace(/\s+/g, ' ').trim(),
          optMatch[3].replace(/\s+/g, ' ').trim(),
          optMatch[4].replace(/\s+/g, ' ').trim(),
          optMatch[5].replace(/\s+/g, ' ').trim(),
        ],
        correctIndex,
        explanation,
      });
    } else if (bodyForOpts.length >= 10) {
      questions.push({
        prompt: bodyForOpts.replace(/\s+/g, ' ').slice(0, 400),
        options: ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D'],
        correctIndex,
        explanation,
      });
    }
  }

  return {
    title,
    subject,
    grade,
    durationMinutes,
    questions,
    confidence: questions.length > 0 ? 88 : 45,
  };
}

export function parseSchoolTimetableDeterministic(rawText: string): VisionTimetableExtraction {
  const lines = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const entries: VisionTimetableExtraction['entries'] = [];
  let currentDay = 2;

  for (const line of lines) {
    const norm = normalizeViText(line);
    const dayMatch = norm.match(/\b(?:thu\s*([2-7])|t([2-7])\b|chu\s*nhat|\bcn\b)/i);
    if (dayMatch) {
      if (norm.includes('chu nhat') || /\bcn\b/.test(norm)) currentDay = 8;
      else currentDay = Number(dayMatch[1] || dayMatch[2] || currentDay);
    }

    const isExam = norm.includes('thi') || norm.includes('kiem tra') || norm.includes('giua ky') || norm.includes('cuoi ky');
    const timeMatch = line.match(/(\d{1,2}\s*[:hH]\s*\d{2})\s*[-–—]\s*(\d{1,2}\s*[:hH]\s*\d{2})/);
    const singleTimeMatch = !timeMatch ? line.match(/(\d{1,2}\s*[:hH]\s*\d{2})/) : null;
    const dateMatch = line.match(/\b(?:\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}|20\d{2}[-/.]\d{1,2}[-/.]\d{1,2})\b/);

    let startTime = '07:00';
    let endTime = '11:30';
    if (timeMatch) {
      startTime = timeMatch[1].replace(/[hH\s]/g, ':').replace(/::/g, ':');
      endTime = timeMatch[2].replace(/[hH\s]/g, ':').replace(/::/g, ':');
    } else if (singleTimeMatch) {
      startTime = singleTimeMatch[1].replace(/[hH\s]/g, ':').replace(/::/g, ':');
      const [hh, mm] = startTime.split(':').map(Number);
      endTime = `${String(Math.min(22, (hh || 7) + 1)).padStart(2, '0')}:${String(mm || 30).padStart(2, '0')}`;
    } else if (norm.includes('chieu')) {
      startTime = '13:30';
      endTime = '17:00';
    } else if (norm.includes('toi')) {
      startTime = '18:00';
      endTime = '20:30';
    }

    const detectedSubjects: string[] = [];
    for (const p of SUBJECT_PATTERNS) {
      if (p.regex.test(norm)) detectedSubjects.push(p.label);
    }
    if (detectedSubjects.length === 0 && (timeMatch || dateMatch || isExam)) {
      detectedSubjects.push(line.slice(0, 40));
    }

    for (const subj of detectedSubjects) {
      entries.push({
        kind: isExam || Boolean(dateMatch) ? 'EXAM' : 'CLASS',
        subject: subj,
        dayOfWeek: currentDay,
        startTime,
        endTime,
        examDate: dateMatch ? normalizeDateToIso(dateMatch[0]) : '',
        room: '',
        note: line.length <= 100 ? line : line.slice(0, 100),
      });
    }
  }

  return {
    schoolNameHint: lines[0] && /trường|thcs|thpt|tiểu học/i.test(lines[0]) ? lines[0].slice(0, 80) : '',
    entries: entries.slice(0, 40),
    confidence: entries.length > 0 ? 86 : 45,
  };
}

export function parseDeterministicDocumentText(
  mode: VisionAnalysisMode,
  rawText: string,
  context?: { expectedStudentName?: string; hintSubject?: string; hintGrade?: number },
): {
  mode: VisionAnalysisMode;
  model: string;
  result: VisionScoreExtraction | VisionExamDigitizeExtraction | VisionTimetableExtraction;
} {
  if (mode === 'SCORE_PAPER') {
    return {
      mode,
      model: 'deterministic-ocr-parser-v1',
      result: parseScorePaperDeterministic(rawText, context),
    };
  }
  if (mode === 'EXAM_DIGITIZE') {
    return {
      mode,
      model: 'deterministic-ocr-parser-v1',
      result: parseExamQuestionsDeterministic(rawText, context),
    };
  }
  return {
    mode,
    model: 'deterministic-ocr-parser-v1',
    result: parseSchoolTimetableDeterministic(rawText),
  };
}

// ── 6. Deterministic CSV / Excel Table Parser & Templates ───────────────────

export function parseCsvLines(rawCsv: string): string[][] {
  const rows: string[][] = [];
  const text = String(rawCsv || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!text) return rows;

  const firstLine = text.split('\n')[0] || '';
  const delimiter =
    firstLine.includes('\t')
      ? '\t'
      : (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length
        ? ';'
        : ',';

  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      currentRow.push(field.trim());
      if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      field = '';
    } else {
      field += ch;
    }
  }
  currentRow.push(field.trim());
  if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
  return rows;
}

export function parseExamCsvDeterministic(
  rawCsv: string,
  defaults?: { title?: string; subject?: string; grade?: number },
): VisionExamDigitizeExtraction {
  const rows = parseCsvLines(rawCsv);
  const letterToIdx: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, '0': 0, '1': 1, '2': 2, '3': 3 };
  const questions: VisionExamDigitizeExtraction['questions'] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (i === 0 && /câu|cau|prompt|nội dung/i.test(r[0] || '')) continue;
    if (r.length < 5) continue;
    const prompt = r[0].trim();
    if (!prompt) continue;
    const options = [r[1] || 'A', r[2] || 'B', r[3] || 'C', r[4] || 'D'];
    const ansRaw = String(r[5] || 'A').trim().toUpperCase();
    const correctIndex = letterToIdx[ansRaw] ?? 0;
    const explanation = r[6]?.trim() || 'Xem lại lý thuyết trọng tâm trong sách giáo khoa GDPT 2018.';
    questions.push({ prompt, options, correctIndex, explanation });
  }

  return {
    title: defaults?.title || `Đề luyện tập ${defaults?.subject || 'Toán'} (Nhập từ CSV/Excel)`,
    subject: defaults?.subject || 'Toán',
    grade: defaults?.grade || 9,
    durationMinutes: 45,
    questions: questions.slice(0, 30),
    confidence: questions.length > 0 ? 100 : 50,
  };
}

export function parseSchoolTimetableCsvDeterministic(rawCsv: string): VisionTimetableExtraction {
  const rows = parseCsvLines(rawCsv);
  const entries: VisionTimetableExtraction['entries'] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (i === 0 && /loại|loai|môn|mon|thứ|thu/i.test(r.join(' '))) continue;
    if (r.length < 4) continue;
    const kindNorm = normalizeViCompact(r[0]);
    const kind: 'CLASS' | 'EXAM' = kindNorm.includes('thi') || kindNorm.includes('exam') ? 'EXAM' : 'CLASS';
    const subject = r[1]?.trim() || 'Môn học';
    const dayRaw = normalizeViCompact(r[2]);
    const dayDigit = dayRaw.match(/[2-7]/);
    const dayOfWeek = dayRaw.includes('cn') || dayRaw.includes('chu nhat') ? 8 : dayDigit ? Number(dayDigit[0]) : 2;
    const startTime = (r[3] || '07:00').replace(/[hH]/g, ':');
    const endTime = (r[4] || '11:30').replace(/[hH]/g, ':');
    const examDate = r[5]?.trim() ? normalizeDateToIso(r[5].trim()) : '';
    const note = r[6]?.trim() || '';
    entries.push({ kind, subject, dayOfWeek, startTime, endTime, examDate, room: '', note });
  }

  return {
    schoolNameHint: '',
    entries: entries.slice(0, 40),
    confidence: entries.length > 0 ? 100 : 50,
  };
}

export function parseBulkScoresDeterministic(
  rawTextOrCsv: string,
  classStudents: Student[],
): Array<{
  extractedName: string;
  extractedCode: string;
  matchedStudentId: string;
  matchedStudentCode: string;
  matchedStudentName: string;
  matchConfidence: number;
  score: number;
  note: string;
  aiConfidence: number;
}> {
  const rows = parseCsvLines(rawTextOrCsv);
  const out: Array<{
    extractedName: string;
    extractedCode: string;
    matchedStudentId: string;
    matchedStudentCode: string;
    matchedStudentName: string;
    matchConfidence: number;
    score: number;
    note: string;
    aiConfidence: number;
  }> = [];

  for (let i = 0; i < rows.length; i++) {
    const cols = rows[i];
    if (i === 0 && /mã|ma|họ tên|ho ten|điểm|diem/i.test(cols.join(' '))) continue;
    let code = '';
    let name = '';
    let scoreVal: number | null = null;
    let note = '';

    if (cols.length >= 3) {
      code = cols[0];
      name = cols[1];
      const parsed = Number(String(cols[2]).replace(',', '.'));
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 10) scoreVal = parsed;
      note = cols[3] || '';
    } else {
      const line = cols.join(' ');
      const m = line.match(/^(?:(NT[0-9A-Z-]+)\s+)?([^\d]{3,50})\s+(10(?:[.,]0)?|[0-9](?:[.,][0-9]{1,2})?)\s*(.*)$/i);
      if (m) {
        code = m[1] || '';
        name = m[2].trim();
        scoreVal = Number(m[3].replace(',', '.'));
        note = (m[4] || '').trim();
      }
    }

    if (scoreVal === null || (!name && !code)) continue;
    const matched = matchStudentDeterministic(name, code, classStudents);
    out.push({
      extractedName: name || matched.student?.fullName || code,
      extractedCode: code || matched.student?.code || '',
      matchedStudentId: matched.student?.id || '',
      matchedStudentCode: matched.student?.code || '',
      matchedStudentName: matched.student?.fullName || '',
      matchConfidence: Math.round(matched.confidence * 100),
      score: Math.round(scoreVal * 100) / 100,
      note,
      aiConfidence: matched.confidence >= 0.8 ? 0.98 : 0.82,
    });
  }
  return out;
}

export function buildDeterministicCsvTemplate(
  kind: 'SCORE_PAPER' | 'EXAM_DIGITIZE' | 'SCHOOL_TIMETABLE' | 'BULK_SCORES',
): { fileName: string; content: string } {
  if (kind === 'EXAM_DIGITIZE') {
    return {
      fileName: 'mau_de_trac_nghiem_nhantri.csv',
      content:
        '\uFEFFCâu hỏi,Đáp án A,Đáp án B,Đáp án C,Đáp án D,Đáp án đúng (A/B/C/D),Giải thích\n' +
        '"Nghiệm của phương trình 2x - 6 = 0 là?","x = 2","x = 3","x = -3","x = 6","B","Chuyển vế 2x = 6 suy ra x = 3."\n' +
        '"Giá trị biểu thức 3^2 + 4^2 bằng bao nhiêu?","12","20","25","49","C","9 + 16 = 25."\n',
    };
  }
  if (kind === 'SCHOOL_TIMETABLE') {
    return {
      fileName: 'mau_tkb_lich_thi_truong_nhantri.csv',
      content:
        '\uFEFFLoại (HOC/THI),Môn học,Thứ (2-7 hoặc CN),Giờ bắt đầu,Giờ kết thúc,Ngày thi (YYYY-MM-DD nếu là THI),Ghi chú\n' +
        'HOC,Toán,2,07:00,08:30,,Chính khóa buổi sáng\n' +
        'HOC,Tiếng Anh,4,13:30,15:00,,Học chiều trên trường\n' +
        'THI,Toán,6,07:30,09:00,2026-12-18,Kiểm tra cuối học kỳ I\n',
    };
  }
  if (kind === 'BULK_SCORES') {
    return {
      fileName: 'mau_nhap_diem_lop_nhantri.csv',
      content:
        '\uFEFFMã HS,Họ và tên,Điểm (0-10),Nhận xét\n' +
        'NT-9A-01,Nguyễn Minh Anh,8.5,Làm bài cẩn thận\n' +
        'NT-9A-02,Trần Gia Huy,7.0,Cần ôn thêm phần hình học\n',
    };
  }
  return {
    fileName: 'mau_diem_bai_kiem_tra_nhantri.csv',
    content:
      '\uFEFFHọ tên,Môn học,Loại điểm (15_PHUT/1_TIET/GIUA_KY/CUOI_KY),Điểm,Ngày (YYYY-MM-DD),Nhận xét\n' +
      'Nguyễn Minh Anh,Toán,15_PHUT,8.5,2026-12-02,Trình bày rõ ràng\n',
  };
}
