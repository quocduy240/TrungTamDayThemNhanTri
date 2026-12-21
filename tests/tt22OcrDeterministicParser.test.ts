import { describe, expect, it } from 'vitest';
import {
  extractSchoolReportDeterministic,
  parseTt22GradebookOcrText,
} from '../src/lib/tt22OcrDeterministicParser.ts';

describe('TT22 Deterministic Gradebook OCR Parser (Zero-LLM)', () => {
  it('parses vnEdu mobile OCR text with 8 numeric subjects, red <5.0 scores, wrapped lines, and 4 qualitative subjects', () => {
    const sampleVnEduOcr = `
      Học sinh lớp 6A9 (2026-2027)
      Trần Hoàng Đăng Khôi
      Học kỳ 1
      ĐÁNH GIÁ BẰNG NHẬN XÉT KẾT HỢP ĐIỂM SỐ
      Môn học ĐGTX GK CK TBM
      Toán học 10 8
      Ngữ văn 8
      Lịch sử và Địa lí 6.5 7
      Khoa học tự
      nhiên 8.5 8 7.8
      Tin học 8
      Ngoại ngữ 4.5 6.5 7
      GDCD 10 10
      Công nghệ 9,5 9,0
      BẢNG ĐIỂM
      Giáo dục thể chất Đ Đ
      Nghệ thuật Đ Đ
      Nội dung giáo dục
      của địa phương Đ
      Hoạt động trải
      nghiệm, hướng nghiệp Đ CĐ
      TỔNG KẾT
      Kết quả học tập: Khá
      Trang chủ KQ học tập Cá nhân
    `;

    const parsed = parseTt22GradebookOcrText(sampleVnEduOcr, { baseOcrConfidence: 0.91 });
    expect(parsed).not.toBeNull();
    expect(parsed!.extracted.detected_student_name).toBe('Trần Hoàng Đăng Khôi');
    expect(parsed!.extracted.detected_class).toBe('6A9');
    expect(parsed!.extracted.detected_academic_year).toBe('2026-2027');
    expect(parsed!.extracted.detected_semester).toBe('HK1');

    const byCode = new Map(parsed!.extracted.numeric_subjects.map((s) => [s.subject_code, s]));
    expect(byCode.get('TOAN')).toMatchObject({ dgtx: [10], gk: 8 });
    expect(byCode.get('KHTN')).toMatchObject({ dgtx: [8.5, 8], gk: 7.8 });
    expect(byCode.get('ANH')).toMatchObject({ dgtx: [4.5, 6.5], gk: 7 });
    expect(byCode.get('CONG_NGHE')).toMatchObject({ dgtx: [9.5], gk: 9 });
    expect(byCode.get('GDCD')).toMatchObject({ dgtx: [10], gk: 10 });

    const qualByCode = new Map(parsed!.extracted.qualitative_subjects.map((s) => [s.subject_code, s]));
    expect(qualByCode.get('GDTC')).toMatchObject({ dgtx: ['Đ'], gk: 'Đ' });
    expect(qualByCode.get('NGHE_THUAT')).toMatchObject({ dgtx: ['Đ'], gk: 'Đ' });
    expect(qualByCode.get('DIA_PHUONG')).toMatchObject({ dgtx: ['Đ'] });
    expect(qualByCode.get('TRAI_NGHIEM')).toMatchObject({ dgtx: ['Đ'], gk: 'CĐ' });

    // Single-score rows like Ngữ văn (8) & Tin học (8) should be flagged < 80% for quick review
    expect(parsed!.lowConfidenceCount).toBeGreaterThanOrEqual(2);
    expect(parsed!.cellConfidences.some((c) => c.subjectCode === 'VAN' && c.needsReview)).toBe(true);
  });

  it('strips trailing blue ĐMT (target score) column and ignores footer summaries', () => {
    const sampleWithTargetColumn = `
      Học sinh: Nguyễn Thị Minh Thư
      Lớp: 7A2 (2026-2027)
      Học kỳ 2
      Môn học | ĐGTX | GK | CK | TBM | ĐMT
      Toán học | 8.3 9.0 | 9.8 | 9.2 | 9.1 | 9.5
      Ngoại ngữ | 4.5 | 4.8 | | | 8.0
      TỔNG KẾT
      Toán học | 1.0 | 1.0
    `;

    const parsed = parseTt22GradebookOcrText(sampleWithTargetColumn);
    expect(parsed).not.toBeNull();
    expect(parsed!.ignoredTargetColumn).toBe(true);
    expect(parsed!.extracted.detected_semester).toBe('HK2');

    const toan = parsed!.extracted.numeric_subjects.find((s) => s.subject_code === 'TOAN');
    expect(toan).toMatchObject({ dgtx: [8.3, 9], gk: 9.8, ck: 9.2, tbm: 9.1 });

    const anh = parsed!.extracted.numeric_subjects.find((s) => s.subject_code === 'ANH');
    expect(anh).toMatchObject({ dgtx: [4.5], gk: 4.8, ck: null, tbm: null });
    // Red GK score < 5.0 triggers amber review highlight
    expect(
      parsed!.cellConfidences.some((c) => c.subjectCode === 'ANH' && c.field === 'gk' && c.needsReview),
    ).toBe(true);
  });

  it('returns clean NEEDS_OCR_TEXT guidance when ocrText is empty (Zero-LLM fallback)', () => {
    const res = extractSchoolReportDeterministic({ ocrText: '' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe('NEEDS_OCR_TEXT');
      expect(res.error).toContain('Zero-LLM');
    }
  });
});
