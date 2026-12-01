import type {
  CampusCode,
  DatabaseState,
  DayOfWeek,
  EducationLevel,
  SessionPeriod,
  ShiftCode,
  SmartImportEntityType,
  Student,
  Teacher,
  TeacherGroup,
  TimetableChangeEvent,
  TimetableSlot,
  UserRole,
} from '../types.ts';
import { normalizePhoneVN } from './identityPolicy.ts';
import {
  DAYS,
  MULTI_SUBJECT_SUPPORT_LABEL,
  SHIFT_ROWS,
  dayLabel,
  evaluateSlotConstraints,
  evaluateTeacherCapabilityMatch,
  getTimeRangeForShift,
  isSmallGroupSlotType,
  normalizeCampusCode,
  planParallelTutorGroups,
  rankTeachersForSlot,
  resolveCampusFromRoom,
  sanitizeCampuses,
  sanitizeTeachableGrades,
  sanitizeTeacherRoomIds,
  shiftLabel,
} from './timetableEngine.ts';
import {
  matchCanonicalRoom,
  matchCanonicalTeacher,
  normalizeDayCode,
  normalizeExamType,
  normalizePeriodCode,
  normalizeShiftCode,
  normalizeSlotType,
} from './smartBulkOperations.ts';
import {
  cascadeSyncStudentUpdate,
  cascadeSyncTeacherUpdate,
} from './workspaceIntegrity.ts';

// ============================================================
// SHARED NORMALIZATION HELPERS (EDGE-SAFE, ZERO NODE BUILT-INS)
// ============================================================

function stripAccents(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd');
}

function normLower(input: string): string {
  return stripAccents(input).toLowerCase().replace(/\s+/g, ' ').trim();
}

function nowCompact(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 16);
}

const CANONICAL_SUBJECTS: { label: string; aliases: string[] }[] = [
  { label: 'Toán', aliases: ['toan', 'math', 'dai so', 'hinh hoc'] },
  { label: 'Ngữ Văn', aliases: ['ngu van', 'van', 'tap lam van'] },
  { label: 'Tiếng Anh', aliases: ['tieng anh', 'anh van', 'english', 'av', 'anh'] },
  { label: 'Vật Lý', aliases: ['vat ly', 'vat li', 'ly', 'li'] },
  { label: 'Hóa Học', aliases: ['hoa hoc', 'hoa'] },
  { label: 'Sinh Học', aliases: ['sinh hoc', 'sinh'] },
  { label: 'KHTN', aliases: ['khtn', 'khoa hoc tu nhien'] },
  { label: 'Tiếng Việt', aliases: ['tieng viet', 'tv'] },
  { label: 'Lịch Sử', aliases: ['lich su', 'su'] },
  { label: 'Địa Lý', aliases: ['dia ly', 'dia li', 'dia'] },
  { label: 'Tin Học', aliases: ['tin hoc', 'tin'] },
  { label: 'Trả bài & Kiểm tra soạn bài', aliases: ['tra bai', 'soan bai', 'kem bai', 'bo tuc'] },
  { label: 'Phụ đạo chuyên sâu', aliases: ['phu dao'] },
];

function extractSubjectsFromText(raw: string): string[] {
  const norm = normLower(raw);
  const found: string[] = [];
  for (const subj of CANONICAL_SUBJECTS) {
    for (const alias of subj.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
      if (regex.test(norm)) {
        if (!found.includes(subj.label)) found.push(subj.label);
        break;
      }
    }
  }
  return found;
}

function extractPhoneFromText(raw: string): { phone: string; cleanedText: string } {
  const match = raw.match(/(?:\+84|0)(?:[\s.-]?\d){8,10}/);
  if (!match) return { phone: '', cleanedText: raw };
  const phone = normalizePhoneVN(match[0]);
  const cleanedText = raw.replace(match[0], ' ');
  return { phone, cleanedText };
}

function extractEmailFromText(raw: string): { email: string; cleanedText: string } {
  const match = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (!match) return { email: '', cleanedText: raw };
  return { email: match[0].toLowerCase(), cleanedText: raw.replace(match[0], ' ') };
}

function extractCenterClassFromText(raw: string): { centerClass: string; grade?: number; cleanedText: string } {
  // Matches: "Lớp 7A1", "lop 8a2", "7A1", "10B", "Lớp 5", "khối 7A"
  const explicit = raw.match(/(?:lớp|lop)\s*(1[0-2]|[3-9])([a-zA-Z]\d?|\d)?\b/i);
  if (explicit) {
    const grade = Number(explicit[1]);
    const suffix = (explicit[2] || 'A1').toUpperCase();
    return {
      centerClass: `Lớp ${grade}${suffix}`,
      grade,
      cleanedText: raw.replace(explicit[0], ' '),
    };
  }
  const compact = raw.match(/\b(1[0-2]|[3-9])([a-zA-Z]\d?)\b/);
  if (compact) {
    const grade = Number(compact[1]);
    const suffix = compact[2].toUpperCase();
    return {
      centerClass: `Lớp ${grade}${suffix}`,
      grade,
      cleanedText: raw.replace(compact[0], ' '),
    };
  }
  return { centerClass: '', cleanedText: raw };
}

function extractGradesRangeFromText(raw: string): number[] {
  const norm = normLower(raw);
  const grades = new Set<number>();

  // Range: "khoi 6-9", "lop 1 den 5", "6 - 9", "6->9"
  const rangeRegex = /(?:khoi|lop|cap)?\s*(1[0-2]|[1-9])\s*(?:-|–|->|den|toi)\s*(1[0-2]|[1-9])/g;
  let m: RegExpExecArray | null;
  while ((m = rangeRegex.exec(norm)) !== null) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    for (let g = Math.min(a, b); g <= Math.max(a, b); g++) {
      if (g >= 1 && g <= 12) grades.add(g);
    }
  }

  // Explicit list: "khoi 1, 2, 3" or "khoi 6, 7, 8"
  const listMatch = norm.match(/(?:khoi|lop)\s*((?:1[0-2]|[1-9])(?:\s*[,/&va]+\s*(?:1[0-2]|[1-9]))*)/);
  if (listMatch) {
    const nums = listMatch[1].match(/1[0-2]|[1-9]/g) || [];
    nums.forEach((n) => grades.add(Number(n)));
  }

  if (norm.includes('tieu hoc') || norm.includes('cap 1')) {
    [1, 2, 3, 4, 5].forEach((g) => grades.add(g));
  }
  if (norm.includes('thcs') || norm.includes('cap 2')) {
    [6, 7, 8, 9].forEach((g) => grades.add(g));
  }
  if (norm.includes('thpt') || norm.includes('cap 3')) {
    [10, 11, 12].forEach((g) => grades.add(g));
  }

  return Array.from(grades).sort((a, b) => a - b);
}

function extractCampusesFromText(raw: string): CampusCode[] {
  const norm = normLower(raw);
  const found = new Set<CampusCode>();
  if (/\bcs\s*1\b/.test(norm) || norm.includes('co so 1') || norm.includes('ly thuong kiet')) {
    found.add('CS1');
  }
  if (/\bcs\s*2\b/.test(norm) || norm.includes('co so 2') || norm.includes('nhan tri 2')) {
    found.add('CS2');
  }
  if (norm.includes('ca 2 co so') || norm.includes('2 co so') || norm.includes('moi co so')) {
    found.add('CS1');
    found.add('CS2');
  }
  return found.size > 0 ? (Array.from(found).sort() as CampusCode[]) : ['CS1', 'CS2'];
}

function extractDaysFromLine(raw: string): DayOfWeek[] {
  const norm = normLower(raw);
  const days: DayOfWeek[] = [];

  // Pattern: "thu 2, 4, 6" or "t2, t4, t6" or "2-4-6" or "3-5-7"
  const comboMatch = norm.match(/\b(?:thu\s*|t)?([2-7])(?:\s*[,/&-]\s*(?:thu\s*|t)?([2-7]))+\b/);
  if (comboMatch) {
    const digits = comboMatch[0].match(/[2-7]/g) || [];
    for (const d of digits) {
      const code = normalizeDayCode(`T${d}`);
      if (code && !days.includes(code)) days.push(code);
    }
  }

  // Individual mentions: "thu 2", "t2", "t4"
  const singleRegex = /\b(?:thu\s*([2-7])|t([2-7]))\b/g;
  let m: RegExpExecArray | null;
  while ((m = singleRegex.exec(norm)) !== null) {
    const d = m[1] || m[2];
    const code = normalizeDayCode(`T${d}`);
    if (code && !days.includes(code)) days.push(code);
  }

  return days;
}

function cleanVietnameseName(raw: string): string {
  return raw
    .replace(/^[\s\-–—•*+►\d.)]+/, '')
    .replace(/\b(?:em|hs|hoc sinh|học sinh|cháu|bé)\b/gi, '')
    .replace(/[|;,-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================
// 1. SMART VIETNAMESE FREE-TEXT / ZALO / VOICE PARSER
// ============================================================

export interface SmartTextParseResult {
  rows: Record<string, string>[];
  warnings: string[];
  recognizedLines: number;
}

export function parseSmartVietnameseFreeText(
  entityType: SmartImportEntityType,
  rawText: string,
  context?: {
    teachers?: Teacher[];
    rooms?: DatabaseState['rooms'];
    students?: Student[];
  },
): SmartTextParseResult {
  const teachers = context?.teachers || [];
  const rooms = context?.rooms || [];

  // Split by newlines or semicolons when there are no newlines
  const normalizedInput = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!normalizedInput) {
    return { rows: [], warnings: ['Chưa có nội dung để tách dữ liệu.'], recognizedLines: 0 };
  }

  const rawLines = normalizedInput
    .split(/\n+/)
    .flatMap((line) => (line.includes(';') && entityType === 'TIMETABLE' ? line.split(';') : [line]))
    .map((line) => line.replace(/^[\s\-–—•*+►]+\s*/, '').replace(/^\d+[.)]\s*/, '').trim())
    .filter((line) => line.length >= 2);

  const rows: Record<string, string>[] = [];
  const warnings: string[] = [];
  let recognizedLines = 0;

  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx];
    const lineNorm = normLower(line);

    if (entityType === 'STUDENTS') {
      const { phone, cleanedText: afterPhone } = extractPhoneFromText(line);
      const { email, cleanedText: afterEmail } = extractEmailFromText(afterPhone);
      const { centerClass, cleanedText: afterClass } = extractCenterClassFromText(afterEmail);

      const hasBoarding =
        lineNorm.includes('ban tru') || lineNorm.includes('o lai trua') || lineNorm.includes('an trua');
      const hasShuttle =
        lineNorm.includes('dua don') || lineNorm.includes('dua ruoc') || lineNorm.includes('xe dua');

      // Extract parent name: "PH Chị Lan", "Mẹ Hoa", "Ba Tuấn", "Phụ huynh Anh Dũng"
      let parentName = '';
      let afterParent = afterClass;
      const parentRegex =
        /(?:phụ huynh|phu huynh|\bph\b|mẹ|me|ba|bố|bo|chị|chi|anh)\s*[:.]?\s*([A-ZÀ-Ỹa-zà-ỹ]+(?:\s+[A-ZÀ-Ỹa-zà-ỹ]+){0,3})/i;
      const pMatch = afterParent.match(parentRegex);
      if (pMatch) {
        parentName = pMatch[0]
          .replace(/^(?:phụ huynh|phu huynh|ph)\s*[:.]?\s*/i, '')
          .replace(/\b(?:bán trú|ban tru|đưa đón|dua don|đưa rước|dua ruoc|thcs|thpt|tiểu học)\b.*$/i, '')
          .trim();
        afterParent = afterParent.replace(pMatch[0], ' ');
      }

      // Extract school: "THCS Lý Thường Kiệt", "THPT ...", "Tiểu học ..."
      let school = '';
      const schoolMatch = afterParent.match(
        /(?:trường\s*)?(?:THCS|THPT|Tiểu học|Tieu hoc)\s+[A-ZÀ-Ỹa-zà-ỹ0-9\s]{2,28}/i,
      );
      if (schoolMatch) {
        school = schoolMatch[0]
          .replace(/\b(?:bán trú|ban tru|đưa đón|dua don)\b.*$/i, '')
          .replace(/[,|-].*$/, '')
          .trim();
        afterParent = afterParent.replace(schoolMatch[0], ' ');
      }

      // Remove service & filler keywords to isolate student full name
      const nameCandidateRaw = afterParent
        .split(/[-–—|,]/)[0]
        .replace(
          /\b(?:bán trú|ban tru|đưa đón|dua don|đưa rước|dua ruoc|có|khong|không|đăng ký|dang ky|sđt|sdt|zalo|trường|truong)\b/gi,
          ' ',
        )
        .trim();
      const fullName = cleanVietnameseName(nameCandidateRaw);

      if (fullName.length < 2) {
        warnings.push(`Dòng ${idx + 1}: Không nhận diện được họ tên học sinh ("${line.slice(0, 45)}").`);
        continue;
      }

      const subjects = extractSubjectsFromText(line).filter((s) => !s.includes('Trả bài'));

      rows.push({
        fullName,
        centerClass: centerClass || 'Lớp 6A1',
        schoolClass: centerClass ? centerClass.replace(/^Lớp\s*/i, '') : '',
        school: school || 'THCS Lý Thường Kiệt',
        parentName: parentName || `PH em ${fullName.split(' ').slice(-1)[0]}`,
        parentPhone: phone,
        parentEmail: email,
        hasBoarding: hasBoarding ? 'Có' : 'Không',
        hasShuttle: hasShuttle ? 'Có' : 'Không',
        enrolledSubjects: subjects.length > 0 ? subjects.join(', ') : '',
      });
      recognizedLines++;
      continue;
    }

    if (entityType === 'TEACHERS') {
      const { phone, cleanedText: afterPhone } = extractPhoneFromText(line);
      const { email, cleanedText: afterEmail } = extractEmailFromText(afterPhone);
      const grades = extractGradesRangeFromText(line);
      const campuses = extractCampusesFromText(line);
      const subjects = extractSubjectsFromText(line);

      const isTutor =
        lineNorm.includes('tra bai') ||
        lineNorm.includes('kem bai') ||
        lineNorm.includes('soan bai') ||
        lineNorm.includes('bo tuc') ||
        lineNorm.includes('gv tra bai');
      const multiSupport =
        isTutor || lineNorm.includes('nhieu mon') || lineNorm.includes('da mon');

      const matchedRoom = rooms.find((r) => lineNorm.includes(normLower(r.name)) || lineNorm.includes(normLower(r.code)));
      const roomMatch = line.match(/(?:phòng|phong|\bp)\s*([0-9]{1,3})\b/i);
      const roomDefault = matchedRoom?.name || (roomMatch ? `Phòng ${roomMatch[1]}` : rooms[0]?.name || 'Phòng 1');

      // Extract experience years: "5 năm", "10 năm KN"
      const expMatch = lineNorm.match(/(\d{1,2})\s*(?:nam|kn)/);
      const experienceYears = expMatch ? expMatch[1] : '3';

      // Extract teacher name (first segment before keywords like "dạy", "-", "|", ",", "khối", "CS1")
      const nameCut = afterEmail
        .split(/\b(?:dạy|day|môn|mon|chuyên|chuyen|khối|khoi|cs\s*[12]|cơ sở|co so|trả bài|tra bai|phòng|phong)\b|[-–—|,]/i)[0]
        .replace(/^(?:gv|giáo viên|giao vien)\s+/i, '')
        .trim();
      const name = cleanVietnameseName(nameCut);

      if (name.length < 2) {
        warnings.push(`Dòng ${idx + 1}: Không nhận diện được tên giáo viên ("${line.slice(0, 45)}").`);
        continue;
      }

      const nameParts = name.split(/\s+/);
      const prefix = /^(?:thầy|thay|cô|co)$/i.test(nameParts[0]) ? nameParts[0] : '';
      const shortName = prefix
        ? `${prefix} ${nameParts[nameParts.length - 1]}`
        : nameParts.length >= 2
          ? nameParts.slice(-2).join(' ')
          : name;

      const finalSubjects =
        subjects.length > 0
          ? subjects
          : multiSupport
            ? [MULTI_SUBJECT_SUPPORT_LABEL]
            : ['Toán'];

      rows.push({
        name,
        shortName,
        teacherGroup: isTutor ? 'TUTOR_REVIEW' : 'SUBJECT',
        subjects: finalSubjects.join(', '),
        teachableGrades: grades.length > 0 ? grades.join(', ') : '',
        campuses: campuses.join(', '),
        multiSubjectSupport: multiSupport ? 'true' : 'false',
        degree: lineNorm.includes('thac si') || lineNorm.includes('ths') ? 'Thạc sĩ Sư phạm' : 'Cử nhân Sư phạm',
        experienceYears,
        phone,
        email,
        roomDefault,
      });
      recognizedLines++;
      continue;
    }

    if (entityType === 'TIMETABLE') {
      const days = extractDaysFromLine(line);
      if (days.length === 0) {
        warnings.push(`Dòng ${idx + 1}: Không thấy Thứ học (T2..T7) trong "${line.slice(0, 50)}".`);
        continue;
      }

      const period: SessionPeriod = lineNorm.includes('sang')
        ? 'SANG'
        : lineNorm.includes('toi') || lineNorm.includes('17:30') || lineNorm.includes('19:00')
          ? 'TOI'
          : 'CHIEU';
      const shift: ShiftCode =
        /\bca\s*2\b/.test(lineNorm) ||
        /\bc2\b/.test(lineNorm) ||
        lineNorm.includes('09:15') ||
        lineNorm.includes('15:15') ||
        lineNorm.includes('19:00')
          ? 'CA_2'
          : 'CA_1';

      const { centerClass } = extractCenterClassFromText(line);
      if (!centerClass) {
        warnings.push(`Dòng ${idx + 1}: Thiếu tên lớp học (VD: 7A1, Lớp 8A2) trong "${line.slice(0, 50)}".`);
        continue;
      }

      // Detect small group label: "Nhóm 1", "Nhóm 2", "Nhóm bổ túc"
      const groupMatch = line.match(/(?:nhóm|nhom)\s*(?:bổ túc|bo tuc|kèm riêng|kem rieng|[0-9a-zA-Z]{1,4})/i);
      const groupLabel = groupMatch
        ? groupMatch[0].replace(/^nhom/i, 'Nhóm').replace(/\s+/g, ' ').trim()
        : '';

      const detectedSubjects = extractSubjectsFromText(line);
      const subject =
        detectedSubjects[0] ||
        (groupLabel || lineNorm.includes('tra bai') ? 'Trả bài & Kiểm tra soạn bài' : 'Toán');
      const slotType = normalizeSlotType(
        groupLabel || (lineNorm.includes('tra bai') ? 'TRA_BAI' : lineNorm.includes('phu dao') ? 'PHU_DAO' : 'MAIN'),
        subject,
      );

      // Match teacher from canonical list first, else parse "Cô X / Thầy Y"
      let teacherName = '';
      for (const t of teachers) {
        if (
          (t.shortName && lineNorm.includes(normLower(t.shortName))) ||
          (t.name && lineNorm.includes(normLower(t.name)))
        ) {
          teacherName = t.shortName || t.name;
          break;
        }
      }
      if (!teacherName) {
        const tMatch = line.match(/(?:cô|co|thầy|thay|gv)\s+[A-ZÀ-Ỹa-zà-ỹ]+(?:\s+[A-ZÀ-Ỹa-zà-ỹ]+)?/i);
        if (tMatch) {
          const rawT = tMatch[0].trim();
          const canonical = matchCanonicalTeacher(rawT, teachers);
          teacherName = canonical ? canonical.shortName : rawT;
        }
      }

      // Match room from canonical list or "P1", "Phòng 2", "P201"
      let roomName = '';
      for (const r of rooms) {
        if (lineNorm.includes(normLower(r.name)) || lineNorm.includes(normLower(r.code))) {
          roomName = r.name;
          break;
        }
      }
      if (!roomName) {
        const rMatch = line.match(/(?:phòng|phong|\bp)\s*([0-9]{1,3})\b/i);
        if (rMatch) {
          const canonicalRoom = matchCanonicalRoom(`P${rMatch[1]}`, rooms);
          roomName = canonicalRoom ? canonicalRoom.name : `Phòng ${rMatch[1]}`;
        }
      }

      for (const day of days) {
        rows.push({
          day,
          period,
          shift,
          timeRange: getTimeRangeForShift(period, shift),
          centerClass,
          groupLabel,
          subject,
          teacherName: teacherName || teachers[0]?.shortName || 'Chưa phân công',
          room: roomName || rooms[0]?.name || 'Phòng 1',
          slotType,
          note: groupLabel ? `Tách ${groupLabel}` : '',
        });
      }
      recognizedLines++;
      continue;
    }

    if (entityType === 'SCORES') {
      const codeMatch = line.match(/\bNT\d{2}-[A-Z0-9-]+\b/i);
      const scoreMatch = line.match(/(?:điểm|diem|:|-|\s)(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:đ|diem|điểm|\/10)?$/i)
        || line.match(/\b(10(?:[.,]0)?|[0-9](?:[.,]\d{1,2})?)\s*(?:đ|diem|điểm|\/10)\b/i);
      const numericScore = scoreMatch ? Number(scoreMatch[1].replace(',', '.')) : NaN;
      if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 10) {
        warnings.push(`Dòng ${idx + 1}: Không tìm thấy điểm số hợp lệ (0–10) trong "${line.slice(0, 45)}".`);
        continue;
      }

      const { centerClass, cleanedText: afterClass } = extractCenterClassFromText(line);
      const subjects = extractSubjectsFromText(line);
      const examType = normalizeExamType(line);
      const nameRaw = afterClass
        .replace(codeMatch?.[0] || '', ' ')
        .replace(scoreMatch?.[0] || '', ' ')
        .replace(/\b(?:toán|toan|ngữ văn|ngu van|văn|van|tiếng anh|tieng anh|vật lý|vat ly|hóa học|hoa hoc|15 phút|15 phut|1 tiết|1 tiet|giữa kỳ|giua ky|cuối kỳ|cuoi ky|điểm|diem)\b/gi, ' ')
        .split(/[-–—|,]/)[0];
      const studentName = cleanVietnameseName(nameRaw);

      rows.push({
        studentCode: codeMatch ? codeMatch[0].toUpperCase() : '',
        studentName,
        centerClass,
        subject: subjects[0] || 'Toán',
        examType,
        score: String(Math.round(numericScore * 10) / 10),
        date: new Date().toISOString().slice(0, 10),
        aiSummary: '',
      });
      recognizedLines++;
    }
  }

  return { rows, warnings: warnings.slice(0, 20), recognizedLines };
}

// ============================================================
// 2. SMART CONFLICT-FREE TIMETABLE AUTO-SCHEDULER
// ============================================================

export interface AutoScheduleSubjectRequest {
  subject: string;
  slotsPerWeek: number;
  slotType: TimetableSlot['slotType'];
  tutorGroupsCount?: number;
  preferredTeacherId?: string;
  /** Checklist phòng riêng cho môn này (VD: Tin học -> chỉ xếp Phòng Tin). Rỗng = theo checklist phòng của lớp/GV. */
  allowedRoomIds?: string[];
  /** Cơ sở ưu tiên riêng cho môn này (tùy chọn). */
  campus?: CampusCode | 'ANY';
}

export interface AutoScheduleRequest {
  centerClass: string;
  campus?: CampusCode | 'ANY';
  /** Checklist phòng được phép sử dụng cho lớp này (nhiều phòng cùng cơ sở hoặc liên cơ sở). Rỗng = linh hoạt mọi phòng. */
  allowedRoomIds?: string[];
  /** Tôn trọng tuyệt đối checklist phòng của Lớp / Môn / Ma trận GV (mặc định true). */
  respectRoomChecklists?: boolean;
  preferredPeriods?: SessionPeriod[];
  preferredDays?: DayOfWeek[];
  avoidSameDaySameSubject?: boolean;
  weekLabel?: string;
  subjects: AutoScheduleSubjectRequest[];
}

export interface AutoScheduleUnplaced {
  subject: string;
  slotType: TimetableSlot['slotType'];
  reason: string;
}

export interface AutoScheduleDraftResult {
  proposedSlots: TimetableSlot[];
  unplaced: AutoScheduleUnplaced[];
  warnings: string[];
  summary: {
    requestedCount: number;
    placedCount: number;
    unplacedCount: number;
  };
}

const DAY_SPREAD_ORDER: DayOfWeek[] = ['T2', 'T4', 'T6', 'T3', 'T5', 'T7'];

export function autoGenerateTimetableDraft(
  db: DatabaseState,
  request: AutoScheduleRequest,
): AutoScheduleDraftResult {
  const rawClass = String(request.centerClass || '').trim();
  const centerClass = rawClass
    ? rawClass.toLowerCase().startsWith('lớp')
      ? rawClass
      : `Lớp ${rawClass}`
    : 'Lớp 7A1';
  const normalizedReqCampus =
    request.campus && request.campus !== 'ANY' ? normalizeCampusCode(request.campus) : '';
  const campusPref: CampusCode | 'ANY' = normalizedReqCampus || 'ANY';
  const classAllowedRoomIds = sanitizeTeacherRoomIds(request.allowedRoomIds, db.rooms);
  const respectRoomChecklists = request.respectRoomChecklists !== false;
  const allowedPeriods: SessionPeriod[] =
    Array.isArray(request.preferredPeriods) && request.preferredPeriods.length > 0
      ? request.preferredPeriods
      : ['CHIEU', 'TOI', 'SANG'];
  const allowedDays: DayOfWeek[] =
    Array.isArray(request.preferredDays) && request.preferredDays.length > 0
      ? request.preferredDays
      : DAY_SPREAD_ORDER;
  const orderedDays = DAY_SPREAD_ORDER.filter((d) => allowedDays.includes(d));
  const avoidSameDaySameSubject = request.avoidSameDaySameSubject !== false;
  const weekLabel = request.weekLabel || db.timetable[0]?.weekLabel || 'Tuần hiện tại (Chính thức)';

  // Working copy of timetable so newly placed slots avoid colliding with each other
  const workingTimetable: TimetableSlot[] = [...db.timetable];
  const proposedSlots: TimetableSlot[] = [];
  const unplaced: AutoScheduleUnplaced[] = [];
  const warnings: string[] = [];

  const activeTeachers = db.teachers.filter((t) => t.status === 'ACTIVE');
  const activeRooms = db.rooms.filter((r) => r.active);
  if (activeTeachers.length === 0 || activeRooms.length === 0) {
    const missingLabel =
      activeTeachers.length === 0
        ? 'Chưa có Giáo viên nào đang hoạt động trong hệ thống để phân công.'
        : 'Chưa có Phòng học nào đang mở để xếp lịch.';
    let requestedCount = 0;
    for (const item of request.subjects || []) {
      const cnt = Math.max(1, Math.min(6, Math.floor(Number(item.slotsPerWeek) || 1)));
      requestedCount += cnt;
      unplaced.push({ subject: item.subject, slotType: item.slotType || 'MAIN', reason: missingLabel });
    }
    return {
      proposedSlots: [],
      unplaced,
      warnings: [missingLabel],
      summary: { requestedCount, placedCount: 0, unplacedCount: unplaced.length },
    };
  }

  // Build ordered candidate (day, period, shift) cells
  const candidateCells: { day: DayOfWeek; period: SessionPeriod; shift: ShiftCode }[] = [];
  for (const period of allowedPeriods) {
    const periodShifts = SHIFT_ROWS.filter((r) => r.period === period);
    for (const day of orderedDays) {
      for (const sh of periodShifts) {
        candidateCells.push({ day, period: sh.period, shift: sh.shift });
      }
    }
  }

  let requestedCount = 0;

  for (const reqItem of (request.subjects || []).slice(0, 12)) {
    const subject = String(reqItem.subject || '').trim();
    const slotType = reqItem.slotType || 'MAIN';
    const count = Math.max(1, Math.min(6, Math.floor(Number(reqItem.slotsPerWeek) || 1)));
    const tutorGroupsCount = isSmallGroupSlotType(slotType)
      ? Math.max(1, Math.min(4, Math.floor(Number(reqItem.tutorGroupsCount) || 1)))
      : 1;

    if (!subject) continue;

    // Track days already used for this class+subject to spread out nicely (e.g., T2-T4-T6)
    const usedDaysForSubject = new Set<DayOfWeek>(
      workingTimetable
        .filter(
          (s) =>
            s.status !== 'OFF' &&
            normLower(s.centerClass) === normLower(centerClass) &&
            normLower(s.subject) === normLower(subject),
        )
        .map((s) => s.day),
    );

    for (let occurrence = 0; occurrence < count; occurrence++) {
      requestedCount += tutorGroupsCount;

      // Sort candidate cells dynamically: prefer days without this subject and balanced class load per day
      const dayLoadForClass = new Map<DayOfWeek, number>();
      for (const d of DAYS) dayLoadForClass.set(d.code, 0);
      for (const s of workingTimetable) {
        if (s.status !== 'OFF' && normLower(s.centerClass) === normLower(centerClass)) {
          dayLoadForClass.set(s.day, (dayLoadForClass.get(s.day) || 0) + 1);
        }
      }

      const sortedCells = [...candidateCells].sort((a, b) => {
        const aSameSubj = avoidSameDaySameSubject && usedDaysForSubject.has(a.day) ? 1 : 0;
        const bSameSubj = avoidSameDaySameSubject && usedDaysForSubject.has(b.day) ? 1 : 0;
        if (aSameSubj !== bSameSubj) return aSameSubj - bSameSubj;
        const aLoad = dayLoadForClass.get(a.day) || 0;
        const bLoad = dayLoadForClass.get(b.day) || 0;
        if (aLoad !== bLoad) return aLoad - bLoad;
        const aP = allowedPeriods.indexOf(a.period);
        const bP = allowedPeriods.indexOf(b.period);
        if (aP !== bP) return aP - bP;
        return orderedDays.indexOf(a.day) - orderedDays.indexOf(b.day);
      });

      let placed = false;

      const subjectCampusNorm =
        reqItem.campus && reqItem.campus !== 'ANY' ? normalizeCampusCode(reqItem.campus) : '';
      const effectiveCampusPref: CampusCode | 'ANY' = subjectCampusNorm || campusPref;
      const subjectAllowedRoomIds = sanitizeTeacherRoomIds(reqItem.allowedRoomIds, db.rooms);
      // Effective room pool for this subject: subject checklist takes precedence; else class checklist; else all active rooms
      const explicitRoomIds =
        subjectAllowedRoomIds.length > 0
          ? subjectAllowedRoomIds
          : classAllowedRoomIds.length > 0
            ? classAllowedRoomIds
            : [];
      const explicitRoomSet = explicitRoomIds.length > 0 ? new Set(explicitRoomIds) : null;

      // Branch A: Multi-group parallel small-group tutor session (e.g. TRA_BAI Nhóm 1 + Nhóm 2)
      if (isSmallGroupSlotType(slotType) && tutorGroupsCount > 1) {
        for (const cell of sortedCells) {
          // Ensure class does not already have a MAIN slot in this cell
          const classHasMain = workingTimetable.some(
            (s) =>
              s.status !== 'OFF' &&
              s.day === cell.day &&
              s.period === cell.period &&
              s.shift === cell.shift &&
              normLower(s.centerClass) === normLower(centerClass) &&
              s.slotType === 'MAIN',
          );
          if (classHasMain) continue;

          const plan = planParallelTutorGroups(
            {
              day: cell.day,
              period: cell.period,
              shift: cell.shift,
              centerClass,
              subject,
              slotType: slotType === 'PHU_DAO' ? 'PHU_DAO' : 'TRA_BAI',
              groupCount: tutorGroupsCount,
              preferredCampus: effectiveCampusPref,
              allowedRoomIds: explicitRoomIds.length > 0 ? explicitRoomIds : undefined,
            },
            {
              timetable: workingTimetable,
              teachers: db.teachers,
              rooms: db.rooms,
              students: db.students,
              leaves: db.teacherLeaves,
              campuses: db.campuses,
            },
          );

          if (plan.planned.length === tutorGroupsCount) {
            for (const p of plan.planned) {
              const newSlot: TimetableSlot = {
                id: `auto-${Date.now().toString(36)}-${proposedSlots.length}-${Math.random().toString(36).slice(2, 5)}`,
                weekLabel,
                day: cell.day,
                period: cell.period,
                shift: cell.shift,
                timeRange: getTimeRangeForShift(cell.period, cell.shift),
                centerClass,
                groupLabel: p.groupLabel,
                studentIds: p.studentIds.length > 0 ? p.studentIds : undefined,
                subject: p.subject,
                teacherId: p.teacher.id,
                teacherName: p.teacher.shortName || p.teacher.name,
                roomId: p.room.id,
                room: p.room.name,
                campus: p.campus,
                slotType: p.slotType,
                status: 'SCHEDULED',
                note: `AI xếp ${p.groupLabel} (${p.studentIds.length > 0 ? p.studentIds.length : p.estimatedSize} HS · ${p.campus})`,
              };
              workingTimetable.push(newSlot);
              proposedSlots.push(newSlot);
              if (p.warnings.length > 0) warnings.push(...p.warnings);
            }
            usedDaysForSubject.add(cell.day);
            placed = true;
            break;
          }
        }

        if (!placed) {
          for (let g = 0; g < tutorGroupsCount; g++) {
            unplaced.push({
              subject: `${subject} (Nhóm ${g + 1})`,
              slotType,
              reason: `Không đủ ${tutorGroupsCount} GV Trả bài rảnh và phòng trống đồng thời${
                explicitRoomSet ? ' (trong checklist phòng đã chọn)' : ''
              } cho ${centerClass}.`,
            });
          }
        }
        continue;
      }

      // Branch B: Single slot (MAIN / TRA_BAI / PHU_DAO / BU_THE_DUC) — evaluates ALL valid (teacher × freeRoom) pairs!
      let bestPick: {
        slot: TimetableSlot;
        score: number;
        warnings: string[];
      } | null = null;

      for (const cell of sortedCells) {
        const busyRooms = new Set(
          workingTimetable
            .filter(
              (s) =>
                s.status !== 'OFF' &&
                s.day === cell.day &&
                s.period === cell.period &&
                s.shift === cell.shift,
            )
            .map((s) => normLower(s.room)),
        );

        const freeRooms = db.rooms
          .filter((r) => {
            if (!r.active || busyRooms.has(normLower(r.name))) return false;
            if (respectRoomChecklists && explicitRoomSet && !explicitRoomSet.has(r.id)) {
              return false;
            }
            return true;
          })
          .sort((a, b) => {
            if (effectiveCampusPref !== 'ANY') {
              const aM = resolveCampusFromRoom(a, undefined, db.campuses) === effectiveCampusPref ? 0 : 1;
              const bM = resolveCampusFromRoom(b, undefined, db.campuses) === effectiveCampusPref ? 0 : 1;
              if (aM !== bM) return aM - bM;
            }
            return a.name.localeCompare(b.name, 'vi');
          });

        if (freeRooms.length === 0) continue;

        const rankedTeachers = rankTeachersForSlot(
          {
            day: cell.day,
            period: cell.period,
            shift: cell.shift,
            centerClass,
            subject,
            slotType,
            campus: effectiveCampusPref === 'ANY' ? undefined : effectiveCampusPref,
          },
          {
            timetable: workingTimetable,
            teachers: db.teachers,
            rooms: db.rooms,
            students: db.students,
            leaves: db.teacherLeaves,
            campuses: db.campuses,
          },
        ).filter((opt) => opt.canAssign);

        if (rankedTeachers.length === 0) continue;

        const orderedTeachers = reqItem.preferredTeacherId
          ? [
              ...rankedTeachers.filter((t) => t.teacher.id === reqItem.preferredTeacherId),
              ...rankedTeachers.filter((t) => t.teacher.id !== reqItem.preferredTeacherId),
            ]
          : rankedTeachers;

        for (const tOpt of orderedTeachers.slice(0, 6)) {
          // Score & filter candidate rooms for this teacher using 4D capability matrix
          const scoredRooms = freeRooms
            .map((r) => {
              const rc = resolveCampusFromRoom(r, undefined, db.campuses);
              const cap = evaluateTeacherCapabilityMatch(
                tOpt.teacher,
                {
                  campus: rc,
                  subject,
                  centerClass,
                  room: r,
                  roomId: r.id,
                  roomName: r.name,
                  slotType,
                },
                db.rooms,
                db.campuses,
              );
              let roomScore = cap.scoreDelta;
              if (effectiveCampusPref !== 'ANY') {
                roomScore += rc === effectiveCampusPref ? 18 : -25;
              }
              if (tOpt.teacher.roomDefault && r.name === tOpt.teacher.roomDefault) {
                roomScore += 4;
              }
              return { room: r, campus: rc, cap, roomScore };
            })
            .filter((entry) => !(respectRoomChecklists && entry.cap.roomHardBlocked))
            .sort((a, b) => b.roomScore - a.roomScore);

          for (const roomEntry of scoredRooms.slice(0, 4)) {
            const matchedTags: string[] = [];
            if (roomEntry.cap.matchedRule) {
              matchedTags.push(`Ma trận ${roomEntry.campus}·${roomEntry.cap.matchedRule.subject}`);
            }
            if (roomEntry.cap.allowedRoomIdsForContext.length > 0 && roomEntry.cap.roomOk) {
              matchedTags.push('Checklist phòng GV');
            }
            if (explicitRoomSet && explicitRoomSet.has(roomEntry.room.id)) {
              matchedTags.push(subjectAllowedRoomIds.length > 0 ? 'Checklist phòng môn' : 'Checklist phòng lớp');
            }

            const candidate: TimetableSlot = {
              id: `auto-${Date.now().toString(36)}-${proposedSlots.length}-${Math.random().toString(36).slice(2, 5)}`,
              weekLabel,
              day: cell.day,
              period: cell.period,
              shift: cell.shift,
              timeRange: getTimeRangeForShift(cell.period, cell.shift),
              centerClass,
              groupLabel: isSmallGroupSlotType(slotType) ? 'Nhóm 1' : undefined,
              subject,
              teacherId: tOpt.teacher.id,
              teacherName: tOpt.teacher.shortName || tOpt.teacher.name,
              roomId: roomEntry.room.id,
              room: roomEntry.room.name,
              campus: roomEntry.campus,
              slotType,
              status: 'SCHEDULED',
              note:
                matchedTags.length > 0
                  ? `AI khớp: ${matchedTags.join(' + ')}`
                  : `AI xếp thông minh (${roomEntry.campus})`,
            };

            const check = evaluateSlotConstraints(candidate, {
              timetable: workingTimetable,
              teachers: db.teachers,
              rooms: db.rooms,
              students: db.students,
              leaves: db.teacherLeaves,
              campuses: db.campuses,
            });

            if (!check.valid) continue;

            // Score candidate: prioritize high 4D capability match, zero warnings, avoiding same-day duplicate subject
            let totalScore = tOpt.score + roomEntry.roomScore - check.warnings.length * 14;
            if (reqItem.preferredTeacherId && tOpt.teacher.id === reqItem.preferredTeacherId) {
              totalScore += 45;
            }
            if (avoidSameDaySameSubject && usedDaysForSubject.has(cell.day)) {
              totalScore -= 30;
            }
            totalScore -= (dayLoadForClass.get(cell.day) || 0) * 8;

            if (!bestPick || totalScore > bestPick.score) {
              bestPick = { slot: candidate, score: totalScore, warnings: check.warnings };
            }
            // Strong conflict-free 4D match on a fresh day -> accept quickly
            if (totalScore >= 175 && check.warnings.length === 0 && !usedDaysForSubject.has(cell.day)) {
              break;
            }
          }

          if (bestPick && bestPick.score >= 175 && bestPick.warnings.length === 0 && !usedDaysForSubject.has(cell.day)) {
            break;
          }
        }

        if (bestPick && bestPick.score >= 175 && bestPick.warnings.length === 0) {
          break;
        }
      }

      if (bestPick) {
        workingTimetable.push(bestPick.slot);
        proposedSlots.push(bestPick.slot);
        usedDaysForSubject.add(bestPick.slot.day);
        if (bestPick.warnings.length > 0) {
          warnings.push(...bestPick.warnings);
        }
      } else {
        unplaced.push({
          subject,
          slotType,
          reason: `Không tìm được tổ hợp (GV rảnh khớp ma trận môn/khối/cơ sở + Phòng trống${
            explicitRoomSet ? ' thuộc checklist phòng đã chọn' : ''
          }) cho ${centerClass} trong khung ca đã chọn.`,
        });
      }
    }
  }

  return {
    proposedSlots,
    unplaced,
    warnings: Array.from(new Set(warnings)).slice(0, 20),
    summary: {
      requestedCount,
      placedCount: proposedSlots.length,
      unplacedCount: unplaced.length,
    },
  };
}

// ============================================================
// 3. 1-CLICK CLONE TIMETABLE SLOT TO OTHER DAYS / SHIFTS
// ============================================================

export function cloneTimetableSlotToTargets(
  db: DatabaseState,
  slotId: string,
  params: {
    targetDays: DayOfWeek[];
    targetPeriod?: SessionPeriod;
    targetShift?: ShiftCode;
    autoPickFreeRoom?: boolean;
  },
  actorName: string,
): {
  createdSlots: TimetableSlot[];
  skipped: { day: DayOfWeek; reason: string }[];
} {
  const source = db.timetable.find((s) => s.id === slotId);
  if (!source) {
    throw new Error('Không tìm thấy ca học gốc để nhân bản.');
  }

  const targetPeriod = params.targetPeriod || source.period;
  const targetShift = params.targetShift || source.shift;
  const autoPickFreeRoom = params.autoPickFreeRoom !== false;

  const createdSlots: TimetableSlot[] = [];
  const skipped: { day: DayOfWeek; reason: string }[] = [];

  for (const day of params.targetDays) {
    if (!DAYS.some((d) => d.code === day)) continue;
    if (day === source.day && targetPeriod === source.period && targetShift === source.shift) {
      skipped.push({ day, reason: 'Trùng chính ô thời khóa biểu gốc.' });
      continue;
    }

    const candidate: TimetableSlot = {
      ...source,
      id: `tt-clone-${Date.now().toString(36)}-${createdSlots.length}-${Math.random().toString(36).slice(2, 5)}`,
      day,
      period: targetPeriod,
      shift: targetShift,
      timeRange: getTimeRangeForShift(targetPeriod, targetShift),
      status: 'SCHEDULED',
    };

    let check = evaluateSlotConstraints(candidate, {
      timetable: db.timetable,
      teachers: db.teachers,
      rooms: db.rooms,
      students: db.students,
      leaves: db.teacherLeaves,
    });

    if (!check.valid && check.roomOnlyConflict && autoPickFreeRoom && check.suggestedFreeRooms.length > 0) {
      const freeRoom = check.suggestedFreeRooms[0];
      candidate.roomId = freeRoom.id;
      candidate.room = freeRoom.name;
      candidate.campus = resolveCampusFromRoom(freeRoom);
      check = evaluateSlotConstraints(candidate, {
        timetable: db.timetable,
        teachers: db.teachers,
        rooms: db.rooms,
        students: db.students,
        leaves: db.teacherLeaves,
      });
    }

    if (!check.valid) {
      skipped.push({
        day,
        reason: check.hardConflicts[0] || 'Xung đột lịch học / giáo viên / phòng học.',
      });
      continue;
    }

    db.timetable.push(candidate);
    createdSlots.push(candidate);
  }

  if (createdSlots.length > 0) {
    const nextVersion = (db.timetableVersion || 1) + 1;
    db.timetableVersion = nextVersion;
    db.timetableUpdatedAt = new Date().toISOString();
    const changeEvt: TimetableChangeEvent = {
      id: `ttchg-${Date.now().toString(36)}`,
      version: nextVersion,
      createdAt: nowCompact(),
      updatedBy: actorName,
      action: 'BULK_IMPORT',
      slotId: source.id,
      summary: `Nhân bản ca ${source.centerClass} · ${source.subject} (${source.teacherName}) sang ${createdSlots.map((c) => dayLabel(c.day)).join(', ')} (${shiftLabel(targetPeriod, targetShift)}).`,
      affectedTeacherIds: [source.teacherId],
      acknowledgedByTeacherIds: [],
    };
    db.timetableChanges = [changeEvt, ...(db.timetableChanges || [])].slice(0, 80);
  }

  return { createdSlots, skipped };
}

// ============================================================
// 4. ATOMIC BULK PATCH TEACHERS (WITH CASCADE INTEGRITY)
// ============================================================

export interface BulkTeacherPatch {
  status?: 'ACTIVE' | 'ON_LEAVE';
  campuses?: CampusCode[];
  teachableGrades?: number[];
  multiSubjectSupport?: boolean;
  teacherGroup?: TeacherGroup;
  roomDefault?: string;
}

export function applyBulkPatchTeachers(
  db: DatabaseState,
  ids: string[],
  patch: BulkTeacherPatch,
  actor: { email: string; role: UserRole },
): { updatedCount: number; updatedTeachers: Teacher[] } {
  const targetIds = new Set(Array.isArray(ids) ? ids.map(String) : []);
  if (targetIds.size === 0) {
    return { updatedCount: 0, updatedTeachers: [] };
  }

  const updatedTeachers: Teacher[] = [];
  const nowIso = new Date().toISOString();

  for (const teacher of db.teachers) {
    if (!targetIds.has(teacher.id)) continue;

    const prevName = teacher.name;
    const prevShort = teacher.shortName;

    if (patch.status === 'ACTIVE' || patch.status === 'ON_LEAVE') {
      teacher.status = patch.status;
    }
    if (patch.campuses !== undefined) {
      teacher.campuses = sanitizeCampuses(patch.campuses);
    }
    if (patch.teachableGrades !== undefined) {
      teacher.teachableGrades = sanitizeTeachableGrades(patch.teachableGrades);
    }
    if (patch.teacherGroup === 'SUBJECT' || patch.teacherGroup === 'TUTOR_REVIEW') {
      teacher.teacherGroup = patch.teacherGroup;
    }
    if (typeof patch.multiSubjectSupport === 'boolean') {
      teacher.multiSubjectSupport = patch.multiSubjectSupport;
      if (patch.multiSubjectSupport) {
        if (!teacher.subjects.some((s) => s.toLowerCase() === MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase())) {
          teacher.subjects = [MULTI_SUBJECT_SUPPORT_LABEL, ...teacher.subjects];
        }
      } else {
        teacher.subjects = teacher.subjects.filter(
          (s) => s.toLowerCase() !== MULTI_SUBJECT_SUPPORT_LABEL.toLowerCase(),
        );
        if (teacher.subjects.length === 0) teacher.subjects = ['Toán'];
      }
    }
    if (typeof patch.roomDefault === 'string' && patch.roomDefault.trim()) {
      const matched = matchCanonicalRoom(patch.roomDefault, db.rooms);
      teacher.roomDefault = matched ? matched.name : patch.roomDefault.trim();
    }

    teacher.profileUpdatedAt = nowIso;
    teacher.profileUpdatedBy = actor.email;

    cascadeSyncTeacherUpdate(db, teacher, prevName, prevShort);
    updatedTeachers.push(teacher);
  }

  if (updatedTeachers.length > 0) {
    db.auditLogs = [
      {
        id: `aud-btea-${Date.now().toString(36)}`,
        createdAt: nowCompact(),
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'BULK_PATCH_TEACHERS',
        targetLabel: `${updatedTeachers.length} Giáo viên`,
        detail: `Cập nhật hàng loạt ${updatedTeachers.length} giáo viên (${Object.keys(patch).join(', ')}).`,
        status: 'UPDATED' as const,
      },
      ...(db.auditLogs || []),
    ].slice(0, 300);
  }

  return { updatedCount: updatedTeachers.length, updatedTeachers };
}

// ============================================================
// 5. ATOMIC BULK PATCH STUDENTS (WITH CASCADE INTEGRITY)
// ============================================================

export interface BulkStudentPatch {
  centerClass?: string;
  homeroomTeacherId?: string;
  roomId?: string;
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  packageType?: Student['packageType'];
  status?: 'ACTIVE' | 'PAUSED';
  academicYear?: string;
}

function inferGradeAndLevel(centerClass: string, fallbackGrade: number): { grade: number; level: EducationLevel } {
  const m = centerClass.match(/(\d{1,2})/);
  const parsed = m ? Number(m[1]) : fallbackGrade;
  const grade = Number.isFinite(parsed) && parsed >= 1 && parsed <= 12 ? parsed : fallbackGrade;
  const level: EducationLevel = grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3';
  return { grade, level };
}

export function applyBulkPatchStudents(
  db: DatabaseState,
  ids: string[],
  patch: BulkStudentPatch,
  actor: { email: string; role: UserRole },
): { updatedCount: number; updatedStudents: Student[] } {
  const targetIds = new Set(Array.isArray(ids) ? ids.map(String) : []);
  if (targetIds.size === 0) {
    return { updatedCount: 0, updatedStudents: [] };
  }

  const targetTeacher = patch.homeroomTeacherId
    ? db.teachers.find((t) => t.id === patch.homeroomTeacherId)
    : undefined;
  const targetRoom = patch.roomId
    ? db.rooms.find((r) => r.id === patch.roomId)
    : undefined;

  const updatedStudents: Student[] = [];

  for (const student of db.students) {
    if (!targetIds.has(student.id)) continue;

    if (typeof patch.centerClass === 'string' && patch.centerClass.trim()) {
      const raw = patch.centerClass.trim();
      const formatted = raw.toLowerCase().startsWith('lớp') ? raw : `Lớp ${raw}`;
      const { grade, level } = inferGradeAndLevel(formatted, student.grade);
      student.centerClass = formatted;
      student.grade = grade;
      student.level = level;
      student.enrolledClasses = Array.from(
        new Set([formatted, ...(student.enrolledClasses || []).filter((c) => c !== formatted)]),
      );
    }
    if (targetTeacher) {
      student.homeroomTeacherId = targetTeacher.id;
      student.homeroomTeacher = targetTeacher.shortName || targetTeacher.name;
    }
    if (targetRoom) {
      student.roomId = targetRoom.id;
      student.room = targetRoom.name;
    }
    if (typeof patch.hasBoarding === 'boolean') {
      student.hasBoarding = patch.hasBoarding;
    }
    if (typeof patch.hasShuttle === 'boolean') {
      student.hasShuttle = patch.hasShuttle;
    }
    if (typeof patch.annualPrepaid === 'boolean') {
      student.annualPrepaid = patch.annualPrepaid;
    }
    if (
      patch.packageType === 'TUTORING' ||
      patch.packageType === 'ALL_IN_ONE' ||
      patch.packageType === 'PER_SUBJECT'
    ) {
      student.packageType = patch.packageType;
    }
    if (patch.status === 'ACTIVE' || patch.status === 'PAUSED') {
      student.status = patch.status;
    }
    if (typeof patch.academicYear === 'string' && patch.academicYear.trim()) {
      student.academicYear = patch.academicYear.trim().slice(0, 20);
    }

    cascadeSyncStudentUpdate(db, student);
    updatedStudents.push(student);
  }

  if (updatedStudents.length > 0) {
    db.auditLogs = [
      {
        id: `aud-bstu-${Date.now().toString(36)}`,
        createdAt: nowCompact(),
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'BULK_PATCH_STUDENTS',
        targetLabel: `${updatedStudents.length} Học sinh`,
        detail: `Cập nhật hàng loạt ${updatedStudents.length} học sinh (${Object.keys(patch).join(', ')}).`,
        status: 'UPDATED' as const,
      },
      ...(db.auditLogs || []),
    ].slice(0, 300);
  }

  return { updatedCount: updatedStudents.length, updatedStudents };
}
