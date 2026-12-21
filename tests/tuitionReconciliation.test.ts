import { describe, expect, it } from 'vitest';
import {
  ANNUAL_BILLING_MONTHS,
  MAX_COMBINED_DISCOUNT_PERCENT,
  calculateTuitionBreakdown,
  findFamilyForStudent,
} from '../src/lib/tuitionCalculator';
import { reconcileBankTransactions } from '../src/lib/lifecycleEngine';
import type { DatabaseState, FamilyProfile, Student, TuitionRecord } from '../src/types';

function makeReconciliationDb(): DatabaseState {
  const students: Student[] = [
    {
      id: 'st-1',
      code: 'NT26-001',
      fullName: 'Trần Hoàng Khôi',
      grade: 6,
      level: 'CAP_2',
      centerClass: 'Toán 6A1',
      schoolClass: '6A1',
      school: 'THCS Nguyễn Trãi',
      room: 'Phòng 1',
      homeroomTeacher: 'Thầy Duy',
      parentName: 'Trần Văn Nam',
      parentPhone: '0918222333',
      parentZalo: '0918222333',
      packageType: 'ALL_IN_ONE',
      hasBoarding: true,
      hasShuttle: false,
      annualPrepaid: false,
      status: 'ACTIVE',
      enrolledSubjects: ['Toán'],
      tuitionCreditBalance: 0,
    },
    {
      id: 'st-2',
      code: 'NT26-002',
      fullName: 'Lê Ngọc Hân',
      grade: 8,
      level: 'CAP_2',
      centerClass: 'Toán 8A1',
      schoolClass: '8A1',
      school: 'THCS Lý Thường Kiệt',
      room: 'Phòng 2',
      homeroomTeacher: 'Cô Lan',
      parentName: 'Lê Thị Hoa',
      parentPhone: '0987654321',
      parentZalo: '0987654321',
      packageType: 'TUTORING',
      hasBoarding: false,
      hasShuttle: false,
      annualPrepaid: false,
      status: 'ACTIVE',
      enrolledSubjects: ['Toán', 'Tiếng Anh'],
      tuitionCreditBalance: 0,
    },
  ];

  const tuition: TuitionRecord[] = [
    {
      id: 'fee-1',
      studentId: 'st-1',
      studentName: 'Trần Hoàng Khôi',
      centerClass: 'Toán 6A1',
      parentPhone: '0918222333',
      monthLabel: 'Tháng 10/2026',
      baseAmount: 1_200_000,
      discountAmount: 0,
      boardingAmount: 300_000,
      shuttleAmount: 0,
      totalAmount: 1_500_000,
      paidAmount: 0,
      status: 'DUE_SOON',
      dueDate: '2026-10-10',
      remindersSent: 0,
    },
    {
      id: 'fee-2',
      studentId: 'st-2',
      studentName: 'Lê Ngọc Hân',
      centerClass: 'Toán 8A1',
      parentPhone: '0987654321',
      monthLabel: 'Tháng 10/2026',
      baseAmount: 1_000_000,
      discountAmount: 0,
      boardingAmount: 0,
      shuttleAmount: 0,
      totalAmount: 1_000_000,
      paidAmount: 0,
      status: 'DUE_SOON',
      dueDate: '2026-10-10',
      remindersSent: 0,
    },
  ];

  return {
    students,
    tuition,
    reconciledTxRefs: [],
    auditLogs: [],
  } as unknown as DatabaseState;
}

describe('Tuition Calculator & VietQR Bank Reconciliation Engine', () => {
  it('computes monthly tuition applying sibling discount strictly on baseAmount (boarding & shuttle never discounted)', () => {
    const res = calculateTuitionBreakdown({
      baseMonthly: 1_000_000,
      boardingMonthly: 400_000,
      shuttleMonthly: 200_000,
      siblingDiscountPercent: 10,
      annualDiscountPercent: 10, // ignored for MONTHLY
      billingCycle: 'MONTHLY',
    });

    expect(res.monthsCount).toBe(1);
    expect(res.annualDiscountPercent).toBe(0);
    expect(res.effectiveDiscountPercent).toBe(10);
    expect(res.discountAmount).toBe(100_000); // 10% of 1,000,000 ONLY
    expect(res.boardingAmount).toBe(400_000);
    expect(res.shuttleAmount).toBe(200_000);
    expect(res.totalAmount).toBe(1_500_000);
  });

  it('stacks sibling + 12-month annual discounts on baseAmount and enforces the 40% ceiling', () => {
    const stacked = calculateTuitionBreakdown({
      baseMonthly: 1_000_000,
      boardingMonthly: 500_000,
      shuttleMonthly: 0,
      siblingDiscountPercent: 10,
      annualDiscountPercent: 15,
      billingCycle: 'ANNUAL_12M',
    });

    expect(stacked.monthsCount).toBe(ANNUAL_BILLING_MONTHS);
    expect(stacked.baseAmount).toBe(12_000_000);
    expect(stacked.effectiveDiscountPercent).toBe(25);
    expect(stacked.discountAmount).toBe(3_000_000);
    expect(stacked.boardingAmount).toBe(6_000_000);
    expect(stacked.totalAmount).toBe(15_000_000);

    // 30% sibling + 30% annual -> capped strictly at 40%
    const capped = calculateTuitionBreakdown({
      baseMonthly: 1_000_000,
      boardingMonthly: 0,
      shuttleMonthly: 0,
      siblingDiscountPercent: 30,
      annualDiscountPercent: 30,
      billingCycle: 'ANNUAL_12M',
    });
    expect(capped.effectiveDiscountPercent).toBe(MAX_COMBINED_DISCOUNT_PERCENT);
    expect(capped.discountAmount).toBe(4_800_000);
    expect(capped.totalAmount).toBe(7_200_000);
  });

  it('resolves family profile by familyId or normalized Vietnamese parent phone', () => {
    const families: FamilyProfile[] = [
      {
        id: 'fam-1',
        parentName: 'Trần Văn Nam',
        parentPhone: '+84 918 222 333',
        parentEmails: ['nam@example.com'],
        siblingDiscountPercent: 10,
        defaultBillingCycle: 'MONTHLY',
      },
    ];
    const matched = findFamilyForStudent(
      { parentPhone: '0918.222.333', parentEmails: [] },
      families,
    );
    expect(matched?.id).toBe('fam-1');
  });

  it('reconciles exact VietQR payment -> marks PAID, generates receipt code & verify token', () => {
    const db = makeReconciliationDb();
    const res = reconcileBankTransactions(
      db,
      [
        {
          reference: 'VCB-20261005-001',
          description: 'HOC PHI THANG 10 NT26-001 TRAN HOANG KHOI',
          amount: 1_500_000,
          paidAt: '2026-10-05',
        },
      ],
      { email: 'ketoan@daythemnhantri.com', role: 'MANAGER' },
    );

    expect(res.matchedCount).toBe(1);
    expect(res.unmatchedCount).toBe(0);
    expect(res.skippedDuplicateCount).toBe(0);
    expect(db.tuition[0].status).toBe('PAID');
    expect(db.tuition[0].paidAmount).toBe(1_500_000);
    expect(db.tuition[0].receiptCode).toBeTruthy();
    expect(res.matches[0].receiptCode).toBe(db.tuition[0].receiptCode);
    expect(res.matches[0].receiptVerifyToken).toBeTruthy();
  });

  it('handles PARTIAL payment by accumulating paidAmount without marking PAID', () => {
    const db = makeReconciliationDb();
    const res = reconcileBankTransactions(
      db,
      [
        {
          reference: 'MB-PARTIAL-01',
          description: 'CHUYEN KHOAN HOC PHI 0918222333',
          amount: 600_000,
          paidAt: '2026-10-06',
        },
      ],
      { email: 'ketoan@daythemnhantri.com', role: 'MANAGER' },
    );

    expect(res.matchedCount).toBe(1);
    expect(db.tuition[0].paidAmount).toBe(600_000);
    expect(db.tuition[0].status).toBe('DUE_SOON');
    expect(res.matches[0].receiptCode).toBe('PARTIAL');
  });

  it('credits excess overpayment into student tuitionCreditBalance', () => {
    const db = makeReconciliationDb();
    const res = reconcileBankTransactions(
      db,
      [
        {
          reference: 'ACB-OVER-01',
          description: 'NT26002 dong hoc phi',
          amount: 1_250_000,
          paidAt: '2026-10-07',
        },
      ],
      { email: 'ketoan@daythemnhantri.com', role: 'MANAGER' },
    );

    expect(res.matchedCount).toBe(1);
    expect(db.tuition[1].status).toBe('PAID');
    expect(db.tuition[1].paidAmount).toBe(1_000_000);
    expect(db.students[1].tuitionCreditBalance).toBe(250_000);
  });

  it('prevents duplicate bankTxId reconciliation and flags unknown transfers as UNMATCHED', () => {
    const db = makeReconciliationDb();
    const actor = { email: 'admin@daythemnhantri.com', role: 'ADMIN' as const };

    const first = reconcileBankTransactions(
      db,
      [
        { reference: 'DUP-TX-99', description: 'NT26-002', amount: 400_000 },
        { reference: 'UNKNOWN-TX-1', description: 'CK KHONG RO MA', amount: 500_000 },
        { reference: 'ZERO-TX-1', description: 'NT26-001', amount: 0 },
      ],
      actor,
    );
    expect(first.matchedCount).toBe(1);
    expect(first.unmatchedCount).toBe(2);
    expect(db.tuition[1].paidAmount).toBe(400_000);

    // Re-submitting the exact same bank reference must be skipped idempotently
    const second = reconcileBankTransactions(
      db,
      [{ reference: 'DUP-TX-99', description: 'NT26-002', amount: 400_000 }],
      actor,
    );
    expect(second.matchedCount).toBe(0);
    expect(second.skippedDuplicateCount).toBe(1);
    expect(db.tuition[1].paidAmount).toBe(400_000);
  });
});
