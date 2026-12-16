export type MainSchoolShift = 'MORNING' | 'AFTERNOON';
export type WeekdayCode = 'NONE' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7';

export interface MatcherSchoolPreset {
  id: string;
  name: string;
  level: 'CAP_2' | 'CAP_3';
  defaultCampus: 'CS1' | 'CS2';
  distanceNote: string;
}

export const LONG_XUYEN_MATCHER_SCHOOLS: MatcherSchoolPreset[] = [
  {
    id: 'thcs-ltk',
    name: 'THCS Lý Thường Kiệt',
    level: 'CAP_2',
    defaultCampus: 'CS1',
    distanceNote: 'Cách CS1 (35 Lý Thường Kiệt) ~2 phút đi bộ',
  },
  {
    id: 'thcs-nt',
    name: 'THCS Nguyễn Trãi',
    level: 'CAP_2',
    defaultCampus: 'CS1',
    distanceNote: 'Gần CS1 Lý Thường Kiệt · Có tuyến đưa rước nội ô',
  },
  {
    id: 'thcs-bk',
    name: 'THCS Bình Khánh',
    level: 'CAP_2',
    defaultCampus: 'CS2',
    distanceNote: 'Thuận tiện học CS2 (80B Lê Lợi) hoặc CS1 có xe đưa rước',
  },
  {
    id: 'thcs-hv',
    name: 'THCS Hùng Vương',
    level: 'CAP_2',
    defaultCampus: 'CS1',
    distanceNote: 'Thuận tiện học tại CS1 (35 Lý Thường Kiệt)',
  },
  {
    id: 'thsp',
    name: 'Trường Phổ thông Thực hành Sư phạm (THSP)',
    level: 'CAP_2',
    defaultCampus: 'CS2',
    distanceNote: 'Gần CS2 (80B Lê Lợi) · Lịch linh hoạt theo ca trường',
  },
  {
    id: 'thpt-tnh',
    name: 'THPT Chuyên Thoại Ngọc Hầu',
    level: 'CAP_3',
    defaultCampus: 'CS1',
    distanceNote: 'Lớp chuyên sâu Toán - Văn - Anh - Lý - Hóa gần trường',
  },
  {
    id: 'thpt-lx',
    name: 'THPT Long Xuyên',
    level: 'CAP_3',
    defaultCampus: 'CS2',
    distanceNote: 'Thuận tiện học tại CS2 (80B Lê Lợi) hoặc ca tối CS1',
  },
];

export interface MatchedScheduleDay {
  day: 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7';
  dayLabel: string;
  mainSessionText: string;
  centerSlotTime: string;
  centerActivity: string;
  isPeMakeup: boolean;
  badgeText: string;
}

export interface ScheduleMatcherPlan {
  schoolName: string;
  campus: 'CS1' | 'CS2';
  campusLabel: string;
  distanceNote: string;
  days: MatchedScheduleDay[];
  peConflictNote: string;
  summaryText: string;
}

const WEEKDAYS: Array<{ code: 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7'; label: string }> = [
  { code: 'T2', label: 'Thứ 2' },
  { code: 'T3', label: 'Thứ 3' },
  { code: 'T4', label: 'Thứ 4' },
  { code: 'T5', label: 'Thứ 5' },
  { code: 'T6', label: 'Thứ 6' },
  { code: 'T7', label: 'Thứ 7' },
];

const DAILY_FOCUS_BY_DAY: Record<'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7', string> = {
  T2: 'Toán + Kèm trả bài 1-1',
  T3: 'Tiếng Anh + Soạn bài trường',
  T4: 'Ngữ văn + Luyện đề chuẩn',
  T5: 'Toán + KHTN (Lý - Hóa)',
  T6: 'Tiếng Anh + Kiểm tra bài cũ',
  T7: 'Tổng ôn & Test định kỳ tuần',
};

export function buildDeterministicScheduleMatch(input: {
  schoolName: string;
  mainShift: MainSchoolShift;
  peDay: WeekdayCode;
}): ScheduleMatcherPlan {
  const preset =
    LONG_XUYEN_MATCHER_SCHOOLS.find((s) => s.name === input.schoolName) ||
    LONG_XUYEN_MATCHER_SCHOOLS[0];

  const defaultCenterTime =
    input.mainShift === 'MORNING' ? '14h00 – 16h30 (Ca Chiều)' : '07h30 – 10h00 (Ca Sáng)';
  const mainSchoolLabel =
    input.mainShift === 'MORNING' ? 'Học chính khóa Sáng' : 'Học chính khóa Chiều';

  const days: MatchedScheduleDay[] = WEEKDAYS.map(({ code, label }) => {
    const isPeConflict = input.peDay !== 'NONE' && input.peDay === code;
    if (isPeConflict) {
      return {
        day: code,
        dayLabel: label,
        mainSessionText: `${mainSchoolLabel} + Thể dục trái buổi`,
        centerSlotTime: '17h30 – 19h00 (Ca học bù)',
        centerActivity: `${DAILY_FOCUS_BY_DAY[code]} (Giữ nguyên tiến độ lớp)`,
        isPeMakeup: true,
        badgeText: 'Ca bù Thể dục 17h30–19h00',
      };
    }

    return {
      day: code,
      dayLabel: label,
      mainSessionText: mainSchoolLabel,
      centerSlotTime: code === 'T7' ? '08h00 – 10h30 / 14h00 – 16h30' : defaultCenterTime,
      centerActivity: DAILY_FOCUS_BY_DAY[code],
      isPeMakeup: false,
      badgeText: input.mainShift === 'MORNING' ? 'Ca Chiều tiêu chuẩn' : 'Ca Sáng tiêu chuẩn',
    };
  });

  const peDayLabel = WEEKDAYS.find((d) => d.code === input.peDay)?.label;
  const peConflictNote =
    input.peDay === 'NONE'
      ? `Chính khóa ${input.mainShift === 'MORNING' ? 'Sáng' : 'Chiều'} · Không trùng tiết Thể dục`
      : `Trùng Thể dục trái buổi ${peDayLabel || input.peDay} (${input.mainShift === 'MORNING' ? 'Chiều' : 'Sáng'}) → Bố trí ca bù 17h30–19h00`;

  const campusLabel =
    preset.defaultCampus === 'CS2'
      ? 'CS2 · 80B Lê Lợi, Long Xuyên'
      : 'CS1 · 35 Lý Thường Kiệt, Long Xuyên';

  const summaryText = `Trường ${preset.name} (${mainSchoolLabel}) · ${peConflictNote} · Đề xuất ${campusLabel}`;

  return {
    schoolName: preset.name,
    campus: preset.defaultCampus,
    campusLabel,
    distanceNote: preset.distanceNote,
    days,
    peConflictNote,
    summaryText,
  };
}
