import { describe, expect, it } from 'vitest';
import { isPublicGeoQualityExam, type GeoExamSummary } from '../worker/lib/geoSeoBuilder.ts';

function makeExam(title: string, overrides?: Partial<GeoExamSummary>): GeoExamSummary {
  return {
    id: 'ex-01',
    title,
    subject: 'toan',
    grade: 12,
    duration_minutes: 90,
    total_questions: 22,
    ...overrides,
  };
}

describe('GEO / llms.txt Public Quality Gate (isPublicGeoQualityExam)', () => {
  it('blocks unaccented titles that only contain a single accented word like "Toán"', () => {
    expect(
      isPublicGeoQualityExam(makeExam('De KSCL thpt Toán tinh ninh binh 2026 lan 1')),
    ).toBe(false);
    expect(
      isPublicGeoQualityExam(makeExam('KSCL thpt Toán tinh ninh binh 2026 lan 1')),
    ).toBe(false);
    expect(
      isPublicGeoQualityExam(makeExam('Phieu bai tap Toán lop 9 tuan 3')),
    ).toBe(false);
  });

  it('allows proper accented Vietnamese pedagogical exam titles', () => {
    expect(
      isPublicGeoQualityExam(
        makeExam('Đề thi thử Tốt nghiệp THPT môn Toán Sở GD&ĐT Hà Nội 2026'),
      ),
    ).toBe(true);
    expect(
      isPublicGeoQualityExam(
        makeExam('Đề kiểm tra Giữa học kỳ 1 Toán 9 Trường THCS Lý Thường Kiệt'),
      ),
    ).toBe(true);
  });

  it('rejects junk prefixes, short titles, excessive underscores, and low question counts', () => {
    expect(isPublicGeoQualityExam(makeExam('Test đề thi thử môn Toán 9'))).toBe(false);
    expect(isPublicGeoQualityExam(makeExam('Đề Toán 9'))).toBe(false);
    expect(isPublicGeoQualityExam(makeExam('Đề_thi_Toán_9_2026'))).toBe(false);
    expect(
      isPublicGeoQualityExam(
        makeExam('Đề ôn tập Toán lớp 9 học kỳ 1', { total_questions: 3 }),
      ),
    ).toBe(false);
  });
});
