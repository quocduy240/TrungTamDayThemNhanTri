import type {
  CampusInfo,
  CoursePackage,
  EducationLevel,
  PricingRulesConfig,
  SchoolInfo,
} from '../types.ts';

export type DiagnosticGoal = 'FOUNDATION' | 'HONORS_8PLUS' | 'EXAM_PREP' | 'STEM_TRACK';

export interface DiagnosticGoalMeta {
  code: DiagnosticGoal;
  label: string;
  shortDesc: string;
  subjects: string[];
}

export const DIAGNOSTIC_GOALS: readonly DiagnosticGoalMeta[] = [
  {
    code: 'FOUNDATION',
    label: 'Lấy lại gốc vững chắc',
    shortDesc: 'Củng cố kiến thức căn bản, rèn thói quen tự học & kiểm tra 15p/GK đạt 7.5+.',
    subjects: ['Toán', 'Ngữ văn', 'Tiếng Anh'],
  },
  {
    code: 'HONORS_8PLUS',
    label: 'Bứt phá 8.0+ & Học sinh Giỏi',
    shortDesc: 'Nâng cao tư duy vận dụng, bám sát đề thi các trường trọng điểm Long Xuyên.',
    subjects: ['Toán', 'KHTN / Lý - Hóa', 'Tiếng Anh'],
  },
  {
    code: 'EXAM_PREP',
    label: 'Ôn thi Chuyển cấp / TN THPT',
    shortDesc: 'Lộ trình luyện đề chuẩn cấu trúc Sở GD An Giang, tổng ôn chuyên đề trọng tâm.',
    subjects: ['Toán', 'Ngữ văn', 'Tiếng Anh'],
  },
  {
    code: 'STEM_TRACK',
    label: 'STEM · Lập trình & Robotics',
    shortDesc: 'Xây dựng sản phẩm phần mềm, mạch Arduino/IoT và hồ sơ năng lực số thực chiến.',
    subjects: ['Tin học lập trình', 'Arduino Robotics', 'Tư duy STEM'],
  },
] as const;

export const CO_MAN_ZALO_URL = 'https://zalo.me/0383884575';
export const CO_MAN_ZALO_DISPLAY = '0383.88.45.75';

export interface MiniExamQuestion {
  id: string;
  topic: string;
  stem: string;
  options: Array<{ key: string; text: string }>;
  correctKey: string;
  explanation: string;
}

export interface RecommendedTimeSlot {
  id: string;
  label: string;
  period: 'SANG' | 'CHIEU' | 'TOI';
  daysLabel: string;
  timeRange: string;
  campusCode: 'CS1' | 'CS2';
  campusLabel: string;
  conflictFreeNote: string;
  seatsLeft: number;
}

export interface DiagnosticTuitionBreakdown {
  monthlyTuition: number;
  annualDiscountPct: number;
  annualMonthlyEffective: number;
  boardingFee: number;
  shuttleFee: number;
  maxGroupSize: number;
  billingModelLabel: string;
  tt29CommitmentText: string;
}

export interface DiagnosticMatchInput {
  grade: number;
  schoolId: string;
  schoolName?: string;
  goal: DiagnosticGoal;
  miniTestScore?: number;
  miniTestTotal?: number;
  campusPreference?: 'CS1' | 'CS2';
}

export interface DiagnosticMatchCatalog {
  courses?: CoursePackage[];
  campuses?: CampusInfo[];
  schools?: SchoolInfo[];
  pricingRules?: PricingRulesConfig | null;
}

export interface DiagnosticMatchResult {
  level: EducationLevel;
  grade: number;
  schoolId: string;
  schoolName: string;
  schoolMainShift: 'SANG' | 'CHIEU' | 'HAI_BUOI';
  goal: DiagnosticGoal;
  goalLabel: string;
  matchedCourse: CoursePackage | null;
  recommendedSlots: RecommendedTimeSlot[];
  tuition: DiagnosticTuitionBreakdown;
  zaloUrl: string;
  zaloDisplayPhone: string;
  zaloMessage: string;
  diagnosticSummary: string;
}

export function gradeToEducationLevel(grade: number): EducationLevel {
  const g = Math.max(1, Math.min(12, Math.round(Number(grade) || 6)));
  if (g <= 5) return 'CAP_1';
  if (g <= 9) return 'CAP_2';
  return 'CAP_3';
}

export function inferSchoolMainShift(
  grade: number,
  schoolName: string,
): 'SANG' | 'CHIEU' | 'HAI_BUOI' {
  const normalized = String(schoolName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (grade <= 5 || normalized.includes('tieu hoc') || normalized.includes('ischool')) {
    return 'HAI_BUOI';
  }
  if (grade === 6 || grade === 7) {
    if (normalized.includes('nguyen trai') || normalized.includes('ly thuong kiet')) {
      return 'CHIEU';
    }
  }
  return 'SANG';
}

function getDefaultMonthlyPrice(level: EducationLevel, goal: DiagnosticGoal): number {
  if (goal === 'STEM_TRACK') return 950_000;
  if (level === 'CAP_1') return 1_200_000;
  if (level === 'CAP_2') return 1_450_000;
  return 650_000;
}

function matchBestCourse(
  courses: CoursePackage[],
  level: EducationLevel,
  goal: DiagnosticGoal,
): CoursePackage | null {
  const active = courses.filter((c) => c.isActive !== false);
  if (active.length === 0) return null;
  if (goal === 'STEM_TRACK') {
    const stem = active.find(
      (c) =>
        c.category === 'STEM_DOC_BAN' ||
        /stem|robotics|coding|arduino|lập trình/i.test(`${c.title} ${c.courseKey || ''}`),
    );
    if (stem) return stem;
  }
  const byLevel = active.find(
    (c) => c.level === level && c.category !== 'STEM_DOC_BAN',
  );
  return byLevel || active.find((c) => c.level === level) || active[0] || null;
}

export function buildDiagnosticZaloMessage(params: {
  grade: number;
  schoolName: string;
  goalLabel: string;
  slotLabel: string;
  miniTestScore?: number;
  miniTestTotal?: number;
}): string {
  const testPart =
    typeof params.miniTestScore === 'number' && typeof params.miniTestTotal === 'number'
      ? `Điểm test nhanh: ${params.miniTestScore}/${params.miniTestTotal}`
      : 'Chưa làm test nhanh (nhờ Cô xếp kiểm tra đầu vào miễn phí)';
  const tagLine = `[Học sinh lớp ${params.grade} - ${params.schoolName} - Mục tiêu: ${params.goalLabel} - Khung giờ đề xuất: ${params.slotLabel} - ${testPart}]`;
  return `${tagLine}\nChào Cô Mẫn, phụ huynh muốn đăng ký học thử & giữ chỗ sĩ số vàng 6–7 HS tại Trung tâm Nhân Trí Long Xuyên.`;
}

export function matchDiagnosticPlan(
  input: DiagnosticMatchInput,
  catalog: DiagnosticMatchCatalog = {},
): DiagnosticMatchResult {
  const grade = Math.max(1, Math.min(12, Math.round(Number(input.grade) || 6)));
  const level = gradeToEducationLevel(grade);
  const schools = catalog.schools || [];
  const campuses = (catalog.campuses || []).filter((c) => c.active !== false);
  const matchedSchool = schools.find((s) => s.id === input.schoolId);
  const schoolName = (input.schoolName || matchedSchool?.name || `Trường khu vực Long Xuyên`).trim();
  const goalMeta =
    DIAGNOSTIC_GOALS.find((g) => g.code === input.goal) || DIAGNOSTIC_GOALS[0];

  const mainShift = inferSchoolMainShift(grade, schoolName);
  const cs1Name = campuses.find((c) => c.code === 'CS1')?.shortLabel || 'CS1 · Mỹ Bình';
  const cs2Name = campuses.find((c) => c.code === 'CS2')?.shortLabel || 'CS2 · Mỹ Xuyên';
  const preferredCampus: 'CS1' | 'CS2' = input.campusPreference === 'CS2' ? 'CS2' : 'CS1';
  const secondaryCampus: 'CS1' | 'CS2' = preferredCampus === 'CS1' ? 'CS2' : 'CS1';
  const campusLabel = (code: 'CS1' | 'CS2') => (code === 'CS1' ? cs1Name : cs2Name);

  const recommendedSlots: RecommendedTimeSlot[] = [];
  if (mainShift === 'HAI_BUOI') {
    recommendedSlots.push(
      {
        id: `slot-${grade}-eve-246`,
        label: 'Ca Tối 2-4-6 (17h45 – 19h15)',
        period: 'TOI',
        daysLabel: 'Thứ 2 · Thứ 4 · Thứ 6',
        timeRange: '17h45 – 19h15',
        campusCode: preferredCampus,
        campusLabel: campusLabel(preferredCampus),
        conflictFreeNote: `Khớp lịch 2 buổi/ngày của ${schoolName} — đón con xong vào học nhẹ nhàng`,
        seatsLeft: 2,
      },
      {
        id: `slot-${grade}-wknd-sat`,
        label: 'Ca Cuối tuần T7 (08h00 – 10h00)',
        period: 'SANG',
        daysLabel: 'Thứ 7 (Sáng)',
        timeRange: '08h00 – 10h00',
        campusCode: secondaryCampus,
        campusLabel: campusLabel(secondaryCampus),
        conflictFreeNote: 'Không trùng lịch học chính khóa & câu lạc bộ trong tuần',
        seatsLeft: 3,
      },
    );
  } else if (mainShift === 'CHIEU') {
    recommendedSlots.push(
      {
        id: `slot-${grade}-morn-246`,
        label: 'Ca Sáng 2-4-6 (08h00 – 09h30)',
        period: 'SANG',
        daysLabel: 'Thứ 2 · Thứ 4 · Thứ 6',
        timeRange: '08h00 – 09h30',
        campusCode: preferredCampus,
        campusLabel: campusLabel(preferredCampus),
        conflictFreeNote: `Tránh hoàn toàn ca chiều chính khóa tại ${schoolName}`,
        seatsLeft: 2,
      },
      {
        id: `slot-${grade}-eve-357`,
        label: 'Ca Tối 3-5-7 (18h00 – 19h30)',
        period: 'TOI',
        daysLabel: 'Thứ 3 · Thứ 5 · Thứ 7',
        timeRange: '18h00 – 19h30',
        campusCode: secondaryCampus,
        campusLabel: campusLabel(secondaryCampus),
        conflictFreeNote: 'Linh hoạt sau giờ tan trường, hỗ trợ kèm bài về nhà 1-1',
        seatsLeft: 3,
      },
    );
  } else {
    recommendedSlots.push(
      {
        id: `slot-${grade}-aft-246`,
        label: 'Ca Chiều 2-4-6 (14h30 – 16h15)',
        period: 'CHIEU',
        daysLabel: 'Thứ 2 · Thứ 4 · Thứ 6',
        timeRange: '14h30 – 16h15',
        campusCode: preferredCampus,
        campusLabel: campusLabel(preferredCampus),
        conflictFreeNote: `Khớp lịch chính khóa buổi sáng của ${schoolName} (không đụng tiết thể dục)`,
        seatsLeft: 2,
      },
      {
        id: `slot-${grade}-eve-357`,
        label: 'Ca Tối 3-5-7 (17h45 – 19h30)',
        period: 'TOI',
        daysLabel: 'Thứ 3 · Thứ 5 · Thứ 7',
        timeRange: '17h45 – 19h30',
        campusCode: secondaryCampus,
        campusLabel: campusLabel(secondaryCampus),
        conflictFreeNote: 'Phù hợp học sinh có tiết trái buổi chiều hoặc học bồi dưỡng tại trường',
        seatsLeft: 2,
      },
    );
  }

  const matchedCourse = matchBestCourse(catalog.courses || [], level, input.goal);
  const rules = catalog.pricingRules;
  const monthlyTuition =
    matchedCourse && matchedCourse.monthlyPrice > 0
      ? matchedCourse.monthlyPrice
      : getDefaultMonthlyPrice(level, input.goal);
  const annualDiscountPct = Number(
    rules?.annualDiscountPct ?? matchedCourse?.annualDiscountPercent ?? 10,
  );
  const annualMonthlyEffective = Math.round((monthlyTuition * (100 - annualDiscountPct)) / 100);
  const maxGroupSize = Number(rules?.maxGroupSize ?? matchedCourse?.maxGroupSize ?? 7);
  const boardingFee = Number(rules?.boardingFee ?? matchedCourse?.boardingAddonPrice ?? 800_000);
  const shuttleFee = Number(rules?.shuttleFee ?? matchedCourse?.shuttleAddonPrice ?? 450_000);
  const billingModelLabel =
    input.goal === 'STEM_TRACK'
      ? 'Học phí trọn khóa dự án STEM / tháng'
      : level === 'CAP_3'
        ? 'Học phí theo môn chuyên sâu / tháng'
        : 'Học phí trọn gói nhóm nhỏ 6–7 HS / tháng';

  const tt29CommitmentText =
    'Công khai minh bạch 100% học phí, thời khóa biểu & hợp đồng theo Thông tư 29/2024/TT-BGDĐT — Không thu phí ẩn, hoàn trả minh bạch nếu nghỉ bảo lưu.';

  const primarySlotLabel = recommendedSlots[0]?.label || 'Ca chiều/tối linh hoạt';
  const zaloMessage = buildDiagnosticZaloMessage({
    grade,
    schoolName,
    goalLabel: goalMeta.label,
    slotLabel: primarySlotLabel,
    miniTestScore: input.miniTestScore,
    miniTestTotal: input.miniTestTotal,
  });

  const diagnosticSummary = `Lớp ${grade} · ${schoolName} · ${goalMeta.label} · ${primarySlotLabel}${
    typeof input.miniTestScore === 'number' && typeof input.miniTestTotal === 'number'
      ? ` · Mini-Test ${input.miniTestScore}/${input.miniTestTotal}`
      : ''
  }`;

  return {
    level,
    grade,
    schoolId: matchedSchool?.id || input.schoolId || 'long-xuyen-other',
    schoolName,
    schoolMainShift: mainShift,
    goal: goalMeta.code,
    goalLabel: goalMeta.label,
    matchedCourse,
    recommendedSlots,
    tuition: {
      monthlyTuition,
      annualDiscountPct,
      annualMonthlyEffective,
      boardingFee,
      shuttleFee,
      maxGroupSize,
      billingModelLabel,
      tt29CommitmentText,
    },
    zaloUrl: CO_MAN_ZALO_URL,
    zaloDisplayPhone: CO_MAN_ZALO_DISPLAY,
    zaloMessage,
    diagnosticSummary,
  };
}

export function getFallbackMiniExamByGrade(grade: number): {
  title: string;
  questions: MiniExamQuestion[];
} {
  const g = Math.max(1, Math.min(12, Math.round(Number(grade) || 9)));
  if (g <= 5) {
    return {
      title: `Mini-Test chẩn đoán nhanh 5 câu — Toán Tiểu học (Lớp ${g})`,
      questions: [
        {
          id: `mt-c1-1`,
          topic: 'Số tự nhiên & phép tính',
          stem: 'Giá trị của biểu thức 125 + 75 × 2 là bao nhiêu?',
          options: [
            { key: 'A', text: '400' },
            { key: 'B', text: '275' },
            { key: 'C', text: '250' },
            { key: 'D', text: '350' },
          ],
          correctKey: 'B',
          explanation: 'Thực hiện nhân trước cộng sau: 75 × 2 = 150; 125 + 150 = 275.',
        },
        {
          id: `mt-c1-2`,
          topic: 'Phân số cơ bản',
          stem: 'Phân số nào sau đây bằng với phân số 3/4?',
          options: [
            { key: 'A', text: '6/12' },
            { key: 'B', text: '9/12' },
            { key: 'C', text: '6/10' },
            { key: 'D', text: '12/20' },
          ],
          correctKey: 'B',
          explanation: 'Nhân cả tử và mẫu của 3/4 với 3 ta được 9/12.',
        },
        {
          id: `mt-c1-3`,
          topic: 'Hình học phẳng',
          stem: 'Một hình chữ nhật có chiều dài 12 cm, chiều rộng 8 cm. Chu vi của hình chữ nhật đó là:',
          options: [
            { key: 'A', text: '20 cm' },
            { key: 'B', text: '40 cm' },
            { key: 'C', text: '96 cm' },
            { key: 'D', text: '32 cm' },
          ],
          correctKey: 'B',
          explanation: 'Chu vi = (12 + 8) × 2 = 40 cm.',
        },
        {
          id: `mt-c1-4`,
          topic: 'Đổi đơn vị đo',
          stem: '2 giờ 30 phút bằng bao nhiêu phút?',
          options: [
            { key: 'A', text: '120 phút' },
            { key: 'B', text: '130 phút' },
            { key: 'C', text: '150 phút' },
            { key: 'D', text: '230 phút' },
          ],
          correctKey: 'C',
          explanation: '2 giờ = 120 phút, cộng thêm 30 phút bằng 150 phút.',
        },
        {
          id: `mt-c1-5`,
          topic: 'Toán có lời văn',
          stem: 'An có 24 viên bi, Bình có số bi bằng một nửa số bi của An. Hỏi cả hai bạn có tất cả bao nhiêu viên bi?',
          options: [
            { key: 'A', text: '12 viên' },
            { key: 'B', text: '36 viên' },
            { key: 'C', text: '48 viên' },
            { key: 'D', text: '30 viên' },
          ],
          correctKey: 'B',
          explanation: 'Bình có 24 : 2 = 12 viên; cả hai có 24 + 12 = 36 viên.',
        },
      ],
    };
  }

  if (g <= 9) {
    return {
      title: `Mini-Test chẩn đoán nhanh 5 câu — Toán THCS (Lớp ${g})`,
      questions: [
        {
          id: `mt-c2-1`,
          topic: 'Phương trình bậc nhất',
          stem: 'Nghiệm của phương trình 3x - 7 = 8 là:',
          options: [
            { key: 'A', text: 'x = 3' },
            { key: 'B', text: 'x = 5' },
            { key: 'C', text: 'x = 1/3' },
            { key: 'D', text: 'x = -5' },
          ],
          correctKey: 'B',
          explanation: '3x = 15 suy ra x = 5.',
        },
        {
          id: `mt-c2-2`,
          topic: 'Hằng đẳng thức đại số',
          stem: 'Khai triển (x - 3)² bằng biểu thức nào sau đây?',
          options: [
            { key: 'A', text: 'x² - 9' },
            { key: 'B', text: 'x² - 3x + 9' },
            { key: 'C', text: 'x² - 6x + 9' },
            { key: 'D', text: 'x² + 6x + 9' },
          ],
          correctKey: 'C',
          explanation: 'Theo hằng đẳng thức (a - b)² = a² - 2ab + b² = x² - 6x + 9.',
        },
        {
          id: `mt-c2-3`,
          topic: 'Định lí Pythagore',
          stem: 'Tam giác ABC vuông tại A có AB = 6 cm, AC = 8 cm. Độ dài cạnh huyền BC là:',
          options: [
            { key: 'A', text: '10 cm' },
            { key: 'B', text: '12 cm' },
            { key: 'C', text: '14 cm' },
            { key: 'D', text: '9 cm' },
          ],
          correctKey: 'A',
          explanation: 'BC = √(6² + 8²) = √100 = 10 cm.',
        },
        {
          id: `mt-c2-4`,
          topic: 'Hàm số bậc nhất',
          stem: 'Đồ thị hàm số y = 2x + 3 cắt trục tung tại điểm có tung độ bằng:',
          options: [
            { key: 'A', text: '2' },
            { key: 'B', text: '-3/2' },
            { key: 'C', text: '3' },
            { key: 'D', text: '5' },
          ],
          correctKey: 'C',
          explanation: 'Thay x = 0 vào y = 2x + 3 ta được tung độ giao điểm y = 3.',
        },
        {
          id: `mt-c2-5`,
          topic: 'Xác suất & Thống kê',
          stem: 'Gieo một con xúc xắc cân đối 6 mặt một lần. Xác suất xuất hiện mặt có số chấm chẵn là:',
          options: [
            { key: 'A', text: '1/6' },
            { key: 'B', text: '1/3' },
            { key: 'C', text: '1/2' },
            { key: 'D', text: '2/3' },
          ],
          correctKey: 'C',
          explanation: 'Có 3 mặt chẵn (2, 4, 6) trên tổng số 6 mặt nên xác suất là 3/6 = 1/2.',
        },
      ],
    };
  }

  return {
    title: `Mini-Test chẩn đoán nhanh 5 câu — Toán THPT (Lớp ${g})`,
    questions: [
      {
        id: `mt-c3-1`,
        topic: 'Hàm số & Đạo hàm',
        stem: 'Đạo hàm của hàm số y = x³ - 3x² + 2 là:',
        options: [
          { key: 'A', text: "y' = 3x² - 6x" },
          { key: 'B', text: "y' = 3x² - 3x" },
          { key: 'C', text: "y' = x² - 6x" },
          { key: 'D', text: "y' = 3x² - 6x + 2" },
        ],
        correctKey: 'A',
        explanation: 'Áp dụng (xⁿ)\' = n·xⁿ⁻¹ ta có y\' = 3x² - 6x.',
      },
      {
        id: `mt-c3-2`,
        topic: 'Phương trình mũ - Logarit',
        stem: 'Nghiệm của phương trình 2^(x - 1) = 16 là:',
        options: [
          { key: 'A', text: 'x = 3' },
          { key: 'B', text: 'x = 4' },
          { key: 'C', text: 'x = 5' },
          { key: 'D', text: 'x = 6' },
        ],
        correctKey: 'C',
        explanation: '16 = 2⁴ nên x - 1 = 4 suy ra x = 5.',
      },
      {
        id: `mt-c3-3`,
        topic: 'Tổ hợp & Xác suất',
        stem: 'Số cách chọn 2 học sinh từ một nhóm gồm 6 học sinh để trực nhật là:',
        options: [
          { key: 'A', text: '12' },
          { key: 'B', text: '15' },
          { key: 'C', text: '30' },
          { key: 'D', text: '36' },
        ],
        correctKey: 'B',
        explanation: 'Tổ hợp chập 2 của 6: C(6, 2) = 6 × 5 / 2 = 15.',
      },
      {
        id: `mt-c3-4`,
        topic: 'Vectơ & Hình học tọa độ',
        stem: 'Trong mặt phẳng Oxy, cho A(1; 2) và B(5; 5). Độ dài đoạn thẳng AB bằng:',
        options: [
          { key: 'A', text: '4' },
          { key: 'B', text: '5' },
          { key: 'C', text: '7' },
          { key: 'D', text: '25' },
        ],
        correctKey: 'B',
        explanation: 'AB = √((5-1)² + (5-2)²) = √(16 + 9) = 5.',
      },
      {
        id: `mt-c3-5`,
        topic: 'Bất phương trình bậc hai',
        stem: 'Tập nghiệm của bất phương trình x² - 4x + 3 < 0 là:',
        options: [
          { key: 'A', text: '(1; 3)' },
          { key: 'B', text: '(-∞; 1) ∪ (3; +∞)' },
          { key: 'C', text: '[1; 3]' },
          { key: 'D', text: '(-3; -1)' },
        ],
        correctKey: 'A',
        explanation: 'Tam thức có 2 nghiệm 1 và 3, hệ số a = 1 > 0 nên âm trong khoảng (1; 3).',
      },
    ],
  };
}
