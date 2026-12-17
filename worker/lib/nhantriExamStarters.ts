import {
  normalizeImportedTksExam,
  TKS_DEFAULT_BASE_URL,
  type NhanTriCuratedExam,
} from './nhantriExamCore.ts';

export function buildStarterCuratedExams(): NhanTriCuratedExam[] {
  const now = new Date().toISOString();
  return [
    normalizeImportedTksExam(
      {
        id: 'nt_tks_starter_toan12_practice',
        source_exam_id: 'starter_toan12_practice',
        access_code: 'NT-TOAN12-TH01',
        content_hash: 'nt_starter_toan12_bgd2025_v1',
        title: 'Đề Thực Hành Toán 12 — Khảo sát Hàm số & Tích phân (Chuẩn BGD 2025)',
        custom_title: '[Thực hành Tuần] Toán 12 — Luyện chắc 3 phần BGD 2025',
        subject: 'toan',
        grade: 12,
        duration_minutes: 45,
        usage_mode: 'practice',
        visibility: 'published',
        assigned_classes_json: ['12A1', '12A2'],
        teacher_note: 'Các em làm kỹ Phần II Đúng/Sai để tránh mất điểm lũy tiến. Nộp xong xem ngay lời giải từng bước.',
        show_ai_solution: 1,
        sections: {
          part1_mcq: [
            {
              id: 'q1_mcq',
              index: 1,
              type: 'mcq',
              stem: 'Hàm số y = x³ - 3x + 2 đồng biến trên khoảng nào dưới đây?',
              options: [
                { key: 'A', text: '(-1; 1)', isCorrect: false },
                { key: 'B', text: '(-∞; -1) và (1; +∞)', isCorrect: true },
                { key: 'C', text: '(0; +∞)', isCorrect: false },
                { key: 'D', text: '(-∞; 1)', isCorrect: false },
              ],
              correctAnswer: 'B',
              topic: 'Tính đơn điệu hàm số',
              explanation: "Đạo hàm y' = 3x² - 3 = 3(x² - 1). Ta có y' > 0 ⇔ x < -1 hoặc x > 1.",
            },
            {
              id: 'q2_mcq',
              index: 2,
              type: 'mcq',
              stem: 'Giá trị của tích phân ∫₀¹ (2x + 1) dx bằng bao nhiêu?',
              options: [
                { key: 'A', text: '1', isCorrect: false },
                { key: 'B', text: '2', isCorrect: true },
                { key: 'C', text: '3', isCorrect: false },
                { key: 'D', text: '4', isCorrect: false },
              ],
              correctAnswer: 'B',
              topic: 'Tích phân cơ bản',
              explanation: 'Nguyên hàm là F(x) = x² + x. Vậy F(1) - F(0) = (1 + 1) - 0 = 2.',
            },
          ],
          part2_true_false: [
            {
              id: 'q3_tf',
              index: 3,
              type: 'true_false',
              stem: 'Cho hàm số f(x) = x² - 4x + 3. Xét tính Đúng / Sai của các mệnh đề sau:',
              options: [
                { key: 'a', text: "Đạo hàm của hàm số là f'(x) = 2x - 4.", isCorrect: true },
                { key: 'b', text: 'Hàm số đạt cực tiểu tại x = 2.', isCorrect: true },
                { key: 'c', text: 'Giá trị nhỏ nhất của f(x) trên R bằng 1.', isCorrect: false },
                { key: 'd', text: 'Phương trình f(x) = 0 có đúng hai nghiệm phân biệt.', isCorrect: true },
              ],
              topic: 'Cực trị & GTLN-GTNN hàm số',
              explanation: "f'(x)=2x-4=0 ⇔ x=2, cực tiểu f(2)=-1 (nên ý c Sai). Nghiệm x=1, x=3 (ý d Đúng).",
            },
          ],
          part3_short_answer: [
            {
              id: 'q4_sa',
              index: 4,
              type: 'short_answer',
              stem: 'Tính giá trị lớn nhất của hàm số y = -x² + 6x - 5 trên đoạn [0; 5] (nhập số nguyên).',
              options: [],
              correctAnswer: '4',
              topic: 'Giá trị lớn nhất trên đoạn',
              explanation: 'Đỉnh parabol tại x = 3 ∈ [0; 5], giá trị cực đại y(3) = -9 + 18 - 5 = 4.',
            },
          ],
          other: [],
        },
        synced_at: now,
      },
      TKS_DEFAULT_BASE_URL,
    ),
    normalizeImportedTksExam(
      {
        id: 'nt_tks_starter_toan9_test',
        source_exam_id: 'starter_toan9_test',
        access_code: 'NT-TOAN9-KT01',
        content_hash: 'nt_starter_toan9_test_v1',
        title: 'Đề Kiểm Thử 15 Phút Toán 9 — Phương trình bậc hai & Hệ thức Vi-ét',
        custom_title: '[Kiểm thử định kỳ] Toán 9 — Hệ thức Vi-ét (Ẩn đáp án)',
        subject: 'toan',
        grade: 9,
        duration_minutes: 15,
        usage_mode: 'test',
        visibility: 'published',
        assigned_classes_json: ['9A1', '9A2', 'Lớp 9 Toán'],
        teacher_note: 'Bài kiểm thử chấm tự động. Đáp án & lời giải chỉ mở sau khi giáo viên duyệt.',
        show_ai_solution: 0,
        sections: {
          part1_mcq: [
            {
              id: 'q9_1',
              index: 1,
              type: 'mcq',
              stem: 'Tổng hai nghiệm x₁ + x₂ của phương trình x² - 7x + 10 = 0 là:',
              options: [
                { key: 'A', text: '-7', isCorrect: false },
                { key: 'B', text: '7', isCorrect: true },
                { key: 'C', text: '10', isCorrect: false },
                { key: 'D', text: '-10', isCorrect: false },
              ],
              correctAnswer: 'B',
              topic: 'Tổng nghiệm Hệ thức Vi-ét',
              explanation: 'Theo định lí Vi-ét: x₁ + x₂ = -b/a = 7.',
            },
          ],
          part2_true_false: [],
          part3_short_answer: [
            {
              id: 'q9_2',
              index: 2,
              type: 'short_answer',
              stem: 'Tính tích hai nghiệm x₁ · x₂ của phương trình 2x² - 6x + 4 = 0.',
              options: [],
              correctAnswer: '2',
              topic: 'Tích nghiệm Hệ thức Vi-ét',
              explanation: 'Theo định lí Vi-ét: x₁ · x₂ = c/a = 4/2 = 2.',
            },
          ],
          other: [],
        },
        synced_at: now,
      },
      TKS_DEFAULT_BASE_URL,
    ),
  ];
}
