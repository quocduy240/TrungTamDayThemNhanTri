import { describe, expect, it } from 'vitest';
import type { CampusInfo, CoursePackage, PricingRulesConfig, SchoolInfo } from '../src/types.ts';
import {
  CO_MAN_ZALO_DISPLAY,
  CO_MAN_ZALO_URL,
  getFallbackMiniExamByGrade,
  matchDiagnosticPlan,
} from '../src/lib/smartDiagnosticMatcher.ts';
import { buildPortfolioReferralUrl } from '../src/lib/portfolioShareCardRenderer.ts';

const MOCK_SCHOOLS: SchoolInfo[] = [
  { id: 's-leloi', name: 'Tiểu học Lê Lợi', level: 'TIEU_HOC', active: true },
  { id: 's-nguyentrai', name: 'THCS Nguyễn Trãi', level: 'THCS', active: true },
  { id: 's-tnh', name: 'THPT Chuyên Thoại Ngọc Hầu', level: 'THPT', active: true },
];

const MOCK_CAMPUSES: CampusInfo[] = [
  { code: 'CS1', shortLabel: 'CS1 · Mỹ Bình', name: 'Cơ sở 1 Mỹ Bình', active: true },
  { code: 'CS2', shortLabel: 'CS2 · Mỹ Xuyên', name: 'Cơ sở 2 Mỹ Xuyên', active: true },
];

const MOCK_COURSES: CoursePackage[] = [
  {
    id: 'c-cap1',
    level: 'CAP_1',
    title: 'Tiểu học Rèn nền tảng',
    titleEn: 'Primary Foundation',
    grades: '1-5',
    billingModel: 'ALL_IN_ONE',
    monthlyPrice: 1_200_000,
    annualDiscountPercent: 10,
    subjects: ['Toán', 'Tiếng Việt'],
    highlights: ['Nhóm nhỏ 6-7 em'],
    highlightsEn: ['Small group'],
    imageUrl: '',
    isActive: true,
  },
  {
    id: 'c-cap2',
    level: 'CAP_2',
    title: 'THCS Trọn gói',
    titleEn: 'Secondary Package',
    grades: '6-9',
    billingModel: 'ALL_IN_ONE',
    monthlyPrice: 1_450_000,
    annualDiscountPercent: 10,
    subjects: ['Toán', 'Văn', 'Anh'],
    highlights: ['Sát đề trường'],
    highlightsEn: ['School aligned'],
    imageUrl: '',
    isActive: true,
  },
  {
    id: 'c-stem',
    category: 'STEM_DOC_BAN',
    level: 'CAP_2',
    title: 'STEM Arduino & Lập trình',
    titleEn: 'STEM Robotics',
    grades: '6-12',
    billingModel: 'PER_SUBJECT',
    monthlyPrice: 950_000,
    annualDiscountPercent: 10,
    subjects: ['Lập trình', 'Arduino'],
    highlights: ['Dự án thực chiến'],
    highlightsEn: ['Hands-on projects'],
    imageUrl: '',
    isActive: true,
  },
];

const MOCK_PRICING: PricingRulesConfig = {
  boardingFee: 800_000,
  shuttleFee: 450_000,
  annualDiscountPct: 12,
  sibling2Pct: 5,
  sibling3Pct: 10,
  sibling4Pct: 15,
  maxGroupSize: 7,
};

describe('60-Second Smart Diagnostic & Scheduling Matcher (Zero-LLM)', () => {
  it('avoids daytime conflicts for Tiểu học 2-buổi/ngày schools and calculates TT29 pricing', () => {
    const plan = matchDiagnosticPlan(
      {
        grade: 4,
        schoolId: 's-leloi',
        goal: 'FOUNDATION',
      },
      {
        schools: MOCK_SCHOOLS,
        campuses: MOCK_CAMPUSES,
        courses: MOCK_COURSES,
        pricingRules: MOCK_PRICING,
      },
    );

    expect(plan.level).toBe('CAP_1');
    expect(plan.schoolMainShift).toBe('HAI_BUOI');
    expect(plan.recommendedSlots[0].period).toBe('TOI');
    expect(plan.tuition.monthlyTuition).toBe(1_200_000);
    expect(plan.tuition.annualDiscountPct).toBe(12);
    expect(plan.tuition.annualMonthlyEffective).toBe(1_056_000);
    expect(plan.tuition.tt29CommitmentText).toContain('Thông tư 29');
  });

  it('schedules morning/evening non-conflicting slots for Grade 7 THCS Nguyễn Trãi and builds Cô Mẫn Zalo context', () => {
    const plan = matchDiagnosticPlan(
      {
        grade: 7,
        schoolId: 's-nguyentrai',
        goal: 'HONORS_8PLUS',
        miniTestScore: 4,
        miniTestTotal: 5,
      },
      {
        schools: MOCK_SCHOOLS,
        campuses: MOCK_CAMPUSES,
        courses: MOCK_COURSES,
        pricingRules: MOCK_PRICING,
      },
    );

    expect(plan.schoolMainShift).toBe('CHIEU');
    expect(plan.recommendedSlots.some((s) => s.period === 'SANG')).toBe(true);
    expect(plan.zaloUrl).toBe(CO_MAN_ZALO_URL);
    expect(plan.zaloDisplayPhone).toBe(CO_MAN_ZALO_DISPLAY);
    expect(plan.zaloMessage).toContain('Học sinh lớp 7');
    expect(plan.zaloMessage).toContain('THCS Nguyễn Trãi');
    expect(plan.zaloMessage).toContain('Điểm test nhanh: 4/5');
  });

  it('matches STEM_TRACK to STEM_DOC_BAN courses and generates 5-question fallback mini-exams for all grades', () => {
    const stemPlan = matchDiagnosticPlan(
      {
        grade: 10,
        schoolId: 's-tnh',
        goal: 'STEM_TRACK',
      },
      {
        schools: MOCK_SCHOOLS,
        campuses: MOCK_CAMPUSES,
        courses: MOCK_COURSES,
      },
    );
    expect(stemPlan.matchedCourse?.id).toBe('c-stem');

    for (const g of [3, 8, 12]) {
      const mini = getFallbackMiniExamByGrade(g);
      expect(mini.questions).toHaveLength(5);
      for (const q of mini.questions) {
        expect(q.options.length).toBeGreaterThanOrEqual(4);
        expect(['A', 'B', 'C', 'D']).toContain(q.correctKey);
      }
    }
  });

  it('builds verifiable QR referral URL for Digital Portfolio lead attribution', () => {
    expect(buildPortfolioReferralUrl('9a05')).toBe(
      'https://daythemnhantri.com/ho-so/9A05?ref=NT-9A05',
    );
    expect(buildPortfolioReferralUrl('NT-6A1')).toBe(
      'https://daythemnhantri.com/ho-so/NT-6A1?ref=NT-6A1',
    );
  });
});
