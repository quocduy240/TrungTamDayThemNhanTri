export type DiagnosticAxis = 'FOUNDATION' | 'APPLICATION' | 'PRESENTATION';

export type DiagnosticSubjectKey = 'TOAN' | 'NGU_VAN' | 'TIENG_ANH' | 'KHTN';

export interface DiagnosticQuestion {
  id: string;
  axis: DiagnosticAxis;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface DiagnosticSubjectMeta {
  key: DiagnosticSubjectKey;
  label: string;
  shortLabel: string;
}

export const DIAGNOSTIC_SUBJECTS: DiagnosticSubjectMeta[] = [
  { key: 'TOAN', label: 'Toán học (GDPT 2018)', shortLabel: 'Toán' },
  { key: 'NGU_VAN', label: 'Ngữ văn (Đọc hiểu & Nghị luận)', shortLabel: 'Ngữ văn' },
  { key: 'TIENG_ANH', label: 'Tiếng Anh (Global Success)', shortLabel: 'Tiếng Anh' },
  { key: 'KHTN', label: 'KHTN / Lý - Hóa (THCS & THPT)', shortLabel: 'KHTN / Lý-Hóa' },
];

export const DIAGNOSTIC_AXIS_LABELS: Record<DiagnosticAxis, string> = {
  FOUNDATION: 'Nền tảng kiến thức',
  APPLICATION: 'Vận dụng & Giải quyết vấn đề',
  PRESENTATION: 'Trình bày & Tránh bẫy đề',
};

type GradeBand = 'THCS_6_7' | 'THCS_8_9' | 'THPT_10_12';

function getGradeBand(grade: number): GradeBand {
  if (grade <= 7) return 'THCS_6_7';
  if (grade <= 9) return 'THCS_8_9';
  return 'THPT_10_12';
}

const QUIZ_BANK: Record<GradeBand, Record<DiagnosticSubjectKey, DiagnosticQuestion[]>> = {
  THCS_6_7: {
    TOAN: [
      {
        id: 't67_1',
        axis: 'FOUNDATION',
        prompt: 'Kết quả của phép tính (-12) + 7 - (-5) bằng bao nhiêu?',
        options: ['0', '-10', '-24', '10'],
        correctIndex: 0,
        explanation: '(-12) + 7 = -5; sau đó (-5) - (-5) = -5 + 5 = 0.',
      },
      {
        id: 't67_2',
        axis: 'FOUNDATION',
        prompt: 'Phân số nào dưới đây bằng phân số -3/4?',
        options: ['6/8', '-9/12', '-3/8', '9/12'],
        correctIndex: 1,
        explanation: 'Nhân cả tử và mẫu của -3/4 với 3 ta được -9/12.',
      },
      {
        id: 't67_3',
        axis: 'APPLICATION',
        prompt: 'Một quyển sách giá 80.000đ được giảm giá 25%. Số tiền cần trả sau khi giảm là:',
        options: ['20.000đ', '55.000đ', '60.000đ', '65.000đ'],
        correctIndex: 2,
        explanation: 'Giảm 25% tức là giảm 20.000đ, còn lại 80.000 - 20.000 = 60.000đ.',
      },
      {
        id: 't67_4',
        axis: 'APPLICATION',
        prompt: 'Hai đại lượng x và y tỉ lệ thuận. Khi x = 3 thì y = 12. Khi x = 5 thì y bằng:',
        options: ['15', '18', '20', '24'],
        correctIndex: 2,
        explanation: 'Hệ số tỉ lệ k = 12 / 3 = 4, nên khi x = 5 thì y = 4 × 5 = 20.',
      },
      {
        id: 't67_5',
        axis: 'PRESENTATION',
        prompt: 'Khi giải bài toán tìm x: 2x - 5 = 11, bước biến đổi ĐÚNG đầu tiên theo chuẩn trình bày là:',
        options: [
          '2x = 11 - 5',
          '2x = 11 + 5',
          'x = (11 - 5) : 2',
          '2x = 5 - 11',
        ],
        correctIndex: 1,
        explanation: 'Quy tắc chuyển vế đổi dấu: chuyển -5 sang vế phải thành +5, được 2x = 11 + 5 = 16.',
      },
    ],
    NGU_VAN: [
      {
        id: 'v67_1',
        axis: 'FOUNDATION',
        prompt: 'Câu "Mặt trời xuống biển như hòn lửa" sử dụng biện pháp tu từ nào là chính?',
        options: ['Ẩn dụ', 'So sánh', 'Hoán dụ', 'Nói quá'],
        correctIndex: 1,
        explanation: 'Có từ so sánh "như" đối chiếu trực tiếp "mặt trời" với "hòn lửa".',
      },
      {
        id: 'v67_2',
        axis: 'FOUNDATION',
        prompt: 'Trong tiếng Việt, cụm từ "những bông hoa cúc vàng rực" thuộc loại cụm từ nào?',
        options: ['Cụm động từ', 'Cụm tính từ', 'Cụm danh từ', 'Cụm chủ - vị'],
        correctIndex: 2,
        explanation: 'Trung tâm là danh từ "bông hoa", kèm phụ ngữ trước "những" và phụ ngữ sau "cúc vàng rực".',
      },
      {
        id: 'v67_3',
        axis: 'APPLICATION',
        prompt: 'Khi đọc một ngữ liệu ngoài SGK (chuẩn GDPT 2018), bước nào giúp không lạc đề phần đọc hiểu?',
        options: [
          'Học thuộc văn mẫu từ nhà',
          'Gạch chân từ khóa câu hỏi và bám sát chi tiết trong văn bản',
          'Viết càng dài càng tốt không cần chia ý',
          'Bỏ qua câu hỏi nhận biết, làm thẳng đoạn văn',
        ],
        correctIndex: 1,
        explanation: 'Đề GDPT 2018 dùng ngữ liệu mới 100%, bám sát từ khóa và dẫn chứng từ văn bản là cốt lõi.',
      },
      {
        id: 'v67_4',
        axis: 'APPLICATION',
        prompt: 'Phương thức biểu đạt chính của một văn bản kể lại trải nghiệm đáng nhớ của em là:',
        options: ['Nghị luận', 'Thuyết minh', 'Tự sự', 'Hành chính - công vụ'],
        correctIndex: 2,
        explanation: 'Kể lại chuỗi sự việc, nhân vật và cảm xúc từ trải nghiệm thuộc phương thức tự sự.',
      },
      {
        id: 'v67_5',
        axis: 'PRESENTATION',
        prompt: 'Khi đề yêu cầu "Viết đoạn văn khoảng 150 chữ", lỗi trình bày nào làm mất điểm nặng nhất?',
        options: [
          'Mở đoạn có câu chủ đề rõ ràng',
          'Xuống dòng tách thành nhiều đoạn nhỏ',
          'Dùng từ nối mạch lạc giữa các câu',
          'Chốt lại bằng câu khẳng định bài học',
        ],
        correctIndex: 1,
        explanation: 'Đoạn văn chuẩn hình thức chỉ lùi đầu dòng 1 lần duy nhất và không xuống dòng giữa chừng.',
      },
    ],
    TIENG_ANH: [
      {
        id: 'a67_1',
        axis: 'FOUNDATION',
        prompt: 'My sister usually _____ her homework at 7 p.m. every day.',
        options: ['do', 'does', 'doing', 'did'],
        correctIndex: 1,
        explanation: 'Thì Hiện tại đơn với chủ ngữ ngôi thứ 3 số ít "My sister" -> chia "does".',
      },
      {
        id: 'a67_2',
        axis: 'FOUNDATION',
        prompt: 'There _____ two libraries and a science lab in our school.',
        options: ['is', 'am', 'are', 'be'],
        correctIndex: 2,
        explanation: 'Danh từ đứng ngay sau là số nhiều "two libraries" -> dùng "There are".',
      },
      {
        id: 'a67_3',
        axis: 'APPLICATION',
        prompt: 'Chọn câu trả lời phù hợp nhất: "Would you like to join our STEM club this Sunday?"',
        options: [
          'Yes, I do.',
          'I am fine, thank you.',
          "I'd love to! What time does it start?",
          'No, I am not.',
        ],
        correctIndex: 2,
        explanation: 'Lời mời "Would you like to..." đáp lại tự nhiên nhất bằng "I\'d love to!".',
      },
      {
        id: 'a67_4',
        axis: 'APPLICATION',
        prompt: 'Last weekend, our class _____ to Sam Mountain in An Giang.',
        options: ['go', 'goes', 'went', 'going'],
        correctIndex: 2,
        explanation: 'Dấu hiệu quá khứ "Last weekend" -> chia Quá khứ đơn của "go" là "went".',
      },
      {
        id: 'a67_5',
        axis: 'PRESENTATION',
        prompt: 'Tìm lỗi sai cần sửa trong câu: "He enjoys to play badminton after school."',
        options: ['He', 'enjoys', 'to play', 'after school'],
        correctIndex: 2,
        explanation: 'Cấu trúc "enjoy + V-ing" -> phải sửa "to play" thành "playing".',
      },
    ],
    KHTN: [
      {
        id: 'k67_1',
        axis: 'FOUNDATION',
        prompt: 'Đơn vị đo tốc độ hợp pháp chuẩn trong hệ SI thường gặp ở chương trình KHTN là:',
        options: ['kg/m³', 'm/s hoặc km/h', 'N/m²', 'J/s'],
        correctIndex: 1,
        explanation: 'Tốc độ bằng quãng đường chia thời gian, đơn vị chuẩn là m/s (và thực tế dùng km/h).',
      },
      {
        id: 'k67_2',
        axis: 'FOUNDATION',
        prompt: 'Quá trình chuyển thể từ thể lỏng sang thể khí trên mặt thoáng chất lỏng gọi là:',
        options: ['Sự nóng chảy', 'Sự đông đặc', 'Sự bay hơi', 'Sự ngưng tụ'],
        correctIndex: 2,
        explanation: 'Lỏng -> khí ở mặt thoáng là sự bay hơi.',
      },
      {
        id: 'k67_3',
        axis: 'APPLICATION',
        prompt: 'Một học sinh đạp xe từ nhà đến trường cách 3 km hết 15 phút. Tốc độ trung bình là:',
        options: ['6 km/h', '12 km/h', '15 km/h', '45 km/h'],
        correctIndex: 1,
        explanation: 'Đổi 15 phút = 0,25 giờ. v = s / t = 3 / 0,25 = 12 km/h.',
      },
      {
        id: 'k67_4',
        axis: 'APPLICATION',
        prompt: 'Nguyên tố nào chiếm tỉ lệ thể tích lớn nhất (khoảng 78%) trong không khí sạch?',
        options: ['Oxygen (O₂)', 'Carbon dioxide (CO₂)', 'Nitrogen (N₂)', 'Hydrogen (H₂)'],
        correctIndex: 2,
        explanation: 'Không khí gồm khoảng 78% Nitrogen, 21% Oxygen và 1% các khí khác.',
      },
      {
        id: 'k67_5',
        axis: 'PRESENTATION',
        prompt: 'Khi giải bài tập tính tốc độ mà đề cho quãng đường bằng km và thời gian bằng phút, cần làm gì trước?',
        options: [
          'Lấy thẳng km chia cho phút',
          'Đổi thống nhất đơn vị (phút -> giờ hoặc km -> m, phút -> giây) rồi mới thế số',
          'Nhân cả hai số với 10',
          'Không cần ghi đơn vị ở đáp số',
        ],
        correctIndex: 1,
        explanation: 'Quên đổi đồng nhất đơn vị là lỗi sai phổ biến nhất trong bài thi KHTN lớp 6–7.',
      },
    ],
  },
  THCS_8_9: {
    TOAN: [
      {
        id: 't89_1',
        axis: 'FOUNDATION',
        prompt: 'Khai triển hằng đẳng thức (a - b)² cho kết quả đúng là:',
        options: ['a² - b²', 'a² - 2ab + b²', 'a² + 2ab + b²', 'a² - ab + b²'],
        correctIndex: 1,
        explanation: 'Bình phương của một hiệu: (a - b)² = a² - 2ab + b².',
      },
      {
        id: 't89_2',
        axis: 'FOUNDATION',
        prompt: 'Điều kiện xác định của biểu thức √(2x - 6) là:',
        options: ['x ≥ 3', 'x > 3', 'x ≤ 3', 'x ≠ 3'],
        correctIndex: 0,
        explanation: 'Biểu thức dưới dấu căn bậc hai phải không âm: 2x - 6 ≥ 0 ⇔ x ≥ 3.',
      },
      {
        id: 't89_3',
        axis: 'APPLICATION',
        prompt: 'Đồ thị hàm số bậc nhất y = 2x - 4 cắt trục hoành Ox tại điểm có tọa độ:',
        options: ['(0; -4)', '(2; 0)', '(-2; 0)', '(4; 0)'],
        correctIndex: 1,
        explanation: 'Cắt Ox khi y = 0 ⇒ 2x - 4 = 0 ⇒ x = 2, tọa độ giao điểm là (2; 0).',
      },
      {
        id: 't89_4',
        axis: 'APPLICATION',
        prompt: 'Tam giác ABC vuông tại A có AB = 6 cm, AC = 8 cm. Độ dài đường cao AH bằng:',
        options: ['4,8 cm', '5 cm', '7 cm', '10 cm'],
        correctIndex: 0,
        explanation: 'BC = √(6² + 8²) = 10 cm; hệ thức lượng AH · BC = AB · AC ⇒ AH = 48 / 10 = 4,8 cm.',
      },
      {
        id: 't89_5',
        axis: 'PRESENTATION',
        prompt: 'Khi giải phương trình chứa ẩn ở mẫu (đề tuyển sinh lớp 10 An Giang), bước dễ bị trừ điểm nhất nếu bỏ quên là:',
        options: [
          'Ghi ĐKXĐ đầu bài và đối chiếu nghiệm với ĐKXĐ trước khi kết luận',
          'Chép lại đề bài 2 lần',
          'Vẽ hình minh họa',
          'Đổi tất cả hệ số sang số thập phân',
        ],
        correctIndex: 0,
        explanation: 'Thiếu ĐKXĐ hoặc quên đối chiếu loại nghiệm ngoại lai sẽ mất 0,25–0,5đ trong đề vào 10.',
      },
    ],
    NGU_VAN: [
      {
        id: 'v89_1',
        axis: 'FOUNDATION',
        prompt: 'Trong bài văn nghị luận xã hội, 3 thành phần cốt lõi của một hệ thống lập luận chặt chẽ là:',
        options: [
          'Nhân vật, cốt truyện, bối cảnh',
          'Luận điểm, lí lẽ và bằng chứng (dẫn chứng) xác thực',
          'Vần, nhịp và thanh điệu',
          'Mở bài dài và kể nhiều chuyện cá nhân',
        ],
        correctIndex: 1,
        explanation: 'Nghị luận chuẩn GDPT 2018 đánh giá cao luận điểm rõ, lí lẽ sắc và dẫn chứng thực tế.',
      },
      {
        id: 'v89_2',
        axis: 'FOUNDATION',
        prompt: 'Câu ghép "Tuy trời mưa rất to nhưng em vẫn đến lớp đúng giờ" biểu thị quan hệ ý nghĩa gì?',
        options: ['Nguyên nhân - kết quả', 'Tương phản (nhượng bộ)', 'Điều kiện - giả thiết', 'Tăng tiến'],
        correctIndex: 1,
        explanation: 'Cặp quan hệ từ "Tuy ... nhưng ..." biểu thị quan hệ tương phản / nhượng bộ.',
      },
      {
        id: 'v89_3',
        axis: 'APPLICATION',
        prompt: 'Với đề thi vào 10 dạng mới (ngữ liệu thơ ngoài SGK), cách phân tích nào đạt điểm cao nhất?',
        options: [
          'Diễn xuôi lại toàn bộ bài thơ thành văn xuôi',
          'Đi từ tín hiệu nghệ thuật (hình ảnh, từ ngữ, biện pháp tu từ) rồi rút ra nội dung, cảm xúc',
          'Chỉ nêu tiểu sử tác giả',
          'Chép đoạn bình giảng của bài thơ khác',
        ],
        correctIndex: 1,
        explanation: 'Phân tích bám tín hiệu nghệ thuật giúp tránh lỗi diễn xuôi và ăn trọn điểm tiêu chí cảm thụ.',
      },
      {
        id: 'v89_4',
        axis: 'APPLICATION',
        prompt: 'Dẫn chứng nào dưới đây thuyết phục nhất cho đoạn nghị luận về tinh thần tự học của học sinh?',
        options: [
          'Nghe nói có nhiều bạn học rất giỏi',
          'Tấm gương một học sinh cụ thể vượt khó tự nghiên cứu đạt giải KHKT cấp tỉnh/quốc gia',
          'Một nhân vật hư cấu không rõ tên',
          'Lặp lại câu tục ngữ mà không giải thích',
        ],
        correctIndex: 1,
        explanation: 'Dẫn chứng cụ thể, có thật, ngắn gọn và gắn chặt luận điểm luôn được điểm tối đa.',
      },
      {
        id: 'v89_5',
        axis: 'PRESENTATION',
        prompt: 'Trong phần Nghị luận xã hội về một vấn đề đời sống, phần "Bàn luận mở rộng / Phản đề" có vai trò gì?',
        options: [
          'Không cần thiết, có thể bỏ',
          'Giúp góc nhìn toàn diện, phê phán biểu hiện trái chiều và tránh phiến diện',
          'Dùng để lặp lại nguyên văn mở bài',
          'Dùng để kể lại cốt truyện văn học',
        ],
        correctIndex: 1,
        explanation: 'Phản đề / mở rộng là tiêu chí phân hóa học sinh Khá (7đ) và Giỏi (8,5đ+) trong bài thi vào 10.',
      },
    ],
    TIENG_ANH: [
      {
        id: 'a89_1',
        axis: 'FOUNDATION',
        prompt: 'If Nam _____ harder, he will pass the entrance exam to Thoai Ngoc Hau High School.',
        options: ['study', 'studies', 'studied', 'will study'],
        correctIndex: 1,
        explanation: 'Câu điều kiện loại 1: If + S + V(hiện tại đơn), S + will + V0 -> "studies".',
      },
      {
        id: 'a89_2',
        axis: 'FOUNDATION',
        prompt: 'The traditional craft village _____ by thousands of tourists every year.',
        options: ['visits', 'is visited', 'visited', 'was visiting'],
        correctIndex: 1,
        explanation: 'Câu bị động thì Hiện tại đơn (every year): S + am/is/are + V3/ed -> "is visited".',
      },
      {
        id: 'a89_3',
        axis: 'APPLICATION',
        prompt: 'Chọn câu viết lại đúng nghĩa: "I haven\'t seen my cousin for three years."',
        options: [
          'I last saw my cousin three years ago.',
          'I didn\'t see my cousin three years ago.',
          'I have seen my cousin since three years.',
          'The last time I see my cousin was three years ago.',
        ],
        correctIndex: 0,
        explanation: 'S + haven\'t/hasn\'t + V3 for [time] ⇔ S + last + V2 + [time] + ago.',
      },
      {
        id: 'a89_4',
        axis: 'APPLICATION',
        prompt: 'She asked me _____ I liked learning robotics and programming.',
        options: ['that', 'whether', 'what', 'which'],
        correctIndex: 1,
        explanation: 'Câu tường thuật dạng Yes/No question dùng "if" hoặc "whether".',
      },
      {
        id: 'a89_5',
        axis: 'PRESENTATION',
        prompt: 'Bẫy phổ biến nhất khi chuyển câu trực tiếp sang gián tiếp trong đề vào 10 là:',
        options: [
          'Quên lùi thì động từ và quên đổi trạng từ chỉ thời gian (now -> then, tomorrow -> the next day)',
          'Viết hoa chữ cái đầu câu',
          'Dùng dấu chấm ở cuối câu',
          'Giữ nguyên tên riêng',
        ],
        correctIndex: 0,
        explanation: 'Bỏ sót đổi trạng từ thời gian hoặc quên đổi đại từ là lỗi mất 0,25đ rất đáng tiếc.',
      },
    ],
    KHTN: [
      {
        id: 'k89_1',
        axis: 'FOUNDATION',
        prompt: 'Theo định luật Ohm, cường độ dòng điện chạy qua dây dẫn tỉ lệ thuận với:',
        options: [
          'Điện trở của dây dẫn',
          'Hiệu điện thế đặt vào hai đầu dây dẫn',
          'Chiều dài dây dẫn',
          'Nhiệt độ phòng',
        ],
        correctIndex: 1,
        explanation: 'Công thức I = U / R: cường độ dòng điện I tỉ lệ thuận với U và tỉ lệ nghịch với R.',
      },
      {
        id: 'k89_2',
        axis: 'FOUNDATION',
        prompt: 'Dung dịch làm quỳ tím hóa đỏ thuộc loại hợp chất nào dưới đây?',
        options: ['Acid (Axit)', 'Base (Bazơ)', 'Muối trung hòa', 'Nước cất'],
        correctIndex: 0,
        explanation: 'Dung dịch acid có pH < 7 làm quỳ tím chuyển sang màu đỏ.',
      },
      {
        id: 'k89_3',
        axis: 'APPLICATION',
        prompt: 'Đặt hiệu điện thế U = 12 V vào hai đầu điện trở R = 6 Ω. Công suất tiêu thụ của điện trở là:',
        options: ['2 W', '18 W', '24 W', '72 W'],
        correctIndex: 2,
        explanation: 'I = U / R = 12 / 6 = 2 A ⇒ P = U · I = 12 × 2 = 24 W (hoặc P = U² / R = 144 / 6 = 24 W).',
      },
      {
        id: 'k89_4',
        axis: 'APPLICATION',
        prompt: 'Hòa tan hoàn toàn 6,5 gam Zn (M = 65) vào dung dịch HCl dư. Số mol khí H₂ sinh ra là:',
        options: ['0,05 mol', '0,10 mol', '0,20 mol', '0,50 mol'],
        correctIndex: 1,
        explanation: 'n(Zn) = 6,5 / 65 = 0,1 mol. PTHH: Zn + 2HCl → ZnCl₂ + H₂ ⇒ n(H₂) = n(Zn) = 0,1 mol.',
      },
      {
        id: 'k89_5',
        axis: 'PRESENTATION',
        prompt: 'Khi giải bài tập Hóa học trong KHTN 8–9, nguyên nhân phổ biến nhất dẫn đến sai đáp số cuối cùng là:',
        options: [
          'Quên cân bằng phương trình hóa học trước khi kê số mol',
          'Ghi rõ công thức n = m / M',
          'Tóm tắt dữ kiện đề bài',
          'Ghi đơn vị mol và gam đầy đủ',
        ],
        correctIndex: 0,
        explanation: 'Không cân bằng PTHH làm sai toàn bộ tỉ lệ mol các chất tham gia và sản phẩm.',
      },
    ],
  },
  THPT_10_12: {
    TOAN: [
      {
        id: 't1012_1',
        axis: 'FOUNDATION',
        prompt: 'Tập xác định của hàm số y = log₂(x - 3) là:',
        options: ['(3; +∞)', '[3; +∞)', 'ℝ \\ {3}', '(-∞; 3)'],
        correctIndex: 0,
        explanation: 'Biểu thức trong hàm logarit phải dương nghiêm ngặt: x - 3 > 0 ⇔ x > 3.',
      },
      {
        id: 't1012_2',
        axis: 'FOUNDATION',
        prompt: 'Đạo hàm của hàm số y = x³ - 3x² + 2 là:',
        options: ['3x² - 6x', '3x² - 3x', 'x² - 6x', '3x² - 6x + 2'],
        correctIndex: 0,
        explanation: "(x³)' = 3x², (-3x²)' = -6x, (2)' = 0 ⇒ y' = 3x² - 6x.",
      },
      {
        id: 't1012_3',
        axis: 'APPLICATION',
        prompt: 'Hàm số y = x³ - 3x + 1 đồng biến trên khoảng nào dưới đây?',
        options: ['(-1; 1)', '(1; +∞)', '(-2; 0)', '(0; 2)'],
        correctIndex: 1,
        explanation: "y' = 3x² - 3 > 0 ⇔ x < -1 hoặc x > 1, nên hàm số đồng biến trên (1; +∞).",
      },
      {
        id: 't1012_4',
        axis: 'APPLICATION',
        prompt: 'Trong không gian Oxyz, vectơ pháp tuyến của mặt phẳng (P): 2x - y + 3z - 5 = 0 là:',
        options: ['(2; 1; 3)', '(2; -1; 3)', '(2; -1; -5)', '(-1; 3; -5)'],
        correctIndex: 1,
        explanation: 'Mặt phẳng Ax + By + Cz + D = 0 có vectơ pháp tuyến n = (A; B; C) = (2; -1; 3).',
      },
      {
        id: 't1012_5',
        axis: 'PRESENTATION',
        prompt: 'Trong cấu trúc đề thi TN THPT từ 2025 (GDPT 2018), phần câu hỏi "Đúng / Sai (4 ý)" có cơ chế chấm điểm đặc biệt nào?',
        options: [
          'Mỗi ý đúng luôn được 0,25đ đều nhau',
          'Điểm tăng lũy tiến (1 ý: 0,1đ; 2 ý: 0,25đ; 3 ý: 0,5đ; cả 4 ý đúng: 1,0đ)',
          'Sai 1 ý vẫn được 0,9đ',
          'Chỉ chấm ý đầu tiên',
        ],
        correctIndex: 1,
        explanation: 'Chỉ cần nhầm 1 ý trong câu Đúng/Sai sẽ mất ngay 0,5đ! Cần rèn kỹ tư duy kiểm chứng từng mệnh đề.',
      },
    ],
    NGU_VAN: [
      {
        id: 'v1012_1',
        axis: 'FOUNDATION',
        prompt: 'Điểm đổi mới lớn nhất của đề thi Ngữ văn TN THPT chương trình GDPT 2018 là:',
        options: [
          '100% ngữ liệu trích từ SGK',
          '100% ngữ liệu đọc hiểu & nghị luận văn học nằm ngoài SGK',
          'Bỏ hoàn toàn phần nghị luận xã hội',
          'Chỉ thi trắc nghiệm',
        ],
        correctIndex: 1,
        explanation: 'Đề thi mới sử dụng ngữ liệu hoàn toàn ngoài SGK để đo năng lực đọc hiểu và viết thực chất.',
      },
      {
        id: 'v1012_2',
        axis: 'FOUNDATION',
        prompt: 'Thao tác lập luận nào dùng để làm rõ điểm giống và khác nhau giữa hai đối tượng hoặc hai tác phẩm?',
        options: ['Giải thích', 'So sánh', 'Chứng minh', 'Bác bỏ'],
        correctIndex: 1,
        explanation: 'Thao tác lập luận so sánh giúp nổi bật nét tương đồng và khác biệt bản chất.',
      },
      {
        id: 'v1012_3',
        axis: 'APPLICATION',
        prompt: 'Khi gặp câu hỏi đọc hiểu "Nhận xét tình cảm của tác giả thể hiện qua văn bản", cách trả lời ăn trọn điểm là:',
        options: [
          'Chỉ ghi 2 chữ "rất buồn"',
          'Nêu rõ sắc thái tình cảm + nhận xét đó là tình cảm chân thành/sâu sắc/nhân văn + gắn chi tiết minh chứng',
          'Chép lại toàn bộ đoạn thơ',
          'Kể tiểu sử tác giả',
        ],
        correctIndex: 1,
        explanation: 'Câu hỏi nhận xét luôn có 2 vế điểm: gọi đúng sắc thái tình cảm và đánh giá ý nghĩa/giá trị của tình cảm đó.',
      },
      {
        id: 'v1012_4',
        axis: 'APPLICATION',
        prompt: 'Để bài nghị luận xã hội 600 chữ đạt 3,5+/4,0 điểm, yếu tố quyết định là:',
        options: [
          'Viết thật hoa mỹ nhưng không có dẫn chứng',
          'Góc nhìn sắc sảo của người trẻ, lập luận đa chiều (có đối thoại phản biện) và dẫn chứng thời sự mới',
          'Chỉ dùng dẫn chứng cổ tích',
          'Viết lan man 4 trang không chia đoạn',
        ],
        correctIndex: 1,
        explanation: 'Barems THPT mới ưu tiên tư duy phản biện, dẫn chứng đời sống đương đại và lập luận rõ ràng.',
      },
      {
        id: 'v1012_5',
        axis: 'PRESENTATION',
        prompt: 'Phân bổ thời gian hợp lý nhất cho bài thi Ngữ văn 120 phút (Đọc hiểu 4đ + Viết 6đ) là:',
        options: [
          'Đọc hiểu 60 phút, Viết 60 phút',
          'Đọc hiểu 25–30 phút, Đoạn văn 25 phút, Bài văn 60–65 phút, soát lỗi 5 phút',
          'Làm bài văn trước suốt 100 phút',
          'Không cần chia thời gian',
        ],
        correctIndex: 1,
        explanation: 'Kiểm soát nhịp thời gian giúp không bị bỏ dở kết bài hoặc mất điểm oan ở câu Đọc hiểu.',
      },
    ],
    TIENG_ANH: [
      {
        id: 'a1012_1',
        axis: 'FOUNDATION',
        prompt: 'Hardly _____ the classroom when the bell rang.',
        options: [
          'he had entered',
          'had he entered',
          'he entered',
          'did he enter',
        ],
        correctIndex: 1,
        explanation: 'Cấu trúc đảo ngữ: Hardly + had + S + V3 + when + S + V2.',
      },
      {
        id: 'a1012_2',
        axis: 'FOUNDATION',
        prompt: 'The project _____ by the Grade 11 students won first prize in An Giang.',
        options: ['designing', 'designed', 'was designed', 'which designing'],
        correctIndex: 1,
        explanation: 'Rút gọn mệnh đề quan hệ dạng bị động dùng quá khứ phân từ V3/ed -> "designed".',
      },
      {
        id: 'a1012_3',
        axis: 'APPLICATION',
        prompt: 'Trong đề thi TN THPT mới (đọc hiểu & sắp xếp đoạn hội thoại/thư), kỹ năng quan trọng nhất để tránh hết giờ là:',
        options: [
          'Dịch từng từ một sang tiếng Việt',
          'Đọc lướt tìm câu chủ đề, từ nối (However, Therefore, First...) và xác định mạch logic',
          'Chọn ngẫu nhiên đáp án dài nhất',
          'Bỏ qua bài đọc hiểu 10 câu',
        ],
        correctIndex: 1,
        explanation: 'Đề mới 40 câu / 50 phút yêu cầu kỹ thuật skimming/scanning và nhận diện từ nối mạch văn.',
      },
      {
        id: 'a1012_4',
        axis: 'APPLICATION',
        prompt: 'Despite _____ heavily, the team completed the outdoor robotics test on time.',
        options: ['it rained', 'raining', 'rain', 'of raining'],
        correctIndex: 1,
        explanation: 'Sau giới từ "Despite" dùng danh từ hoặc V-ing (không dùng "of" hay mệnh đề).',
      },
      {
        id: 'a1012_5',
        axis: 'PRESENTATION',
        prompt: 'Lỗi mất điểm thường gặp nhất ở câu đọc điền (Cloze test) THPT là:',
        options: [
          'Chỉ nhìn 1 từ ngay trước chỗ trống mà bỏ qua ngữ cảnh cả câu và cụm từ cố định (collocation)',
          'Gạch chân từ loại cần điền',
          'Loại trừ 2 phương án sai rõ ràng trước',
          'Đọc lại cả câu sau khi điền',
        ],
        correctIndex: 0,
        explanation: 'Phải xét đồng thời từ loại, cấu trúc ngữ pháp và collocation trong cả câu.',
      },
    ],
    KHTN: [
      {
        id: 'k1012_1',
        axis: 'FOUNDATION',
        prompt: 'Trong dao động điều hòa x = A cos(ωt + φ), đại lượng ω (rad/s) là:',
        options: ['Biên độ dao động', 'Tần số góc', 'Pha ban đầu', 'Chu kỳ'],
        correctIndex: 1,
        explanation: 'ω là tần số góc (rad/s), liên hệ với chu kỳ T qua công thức T = 2π / ω.',
      },
      {
        id: 'k1012_2',
        axis: 'FOUNDATION',
        prompt: 'Hợp chất hữu cơ nào sau đây thuộc loại ester (este) đơn chức mạch hở?',
        options: ['CH₃COOH', 'CH₃COOC₂H₅', 'C₂H₅OH', 'CH₃CHO'],
        correctIndex: 1,
        explanation: 'CH₃COOC₂H₅ (ethyl acetate) có nhóm chức -COO- đặc trưng của ester.',
      },
      {
        id: 'k1012_3',
        axis: 'APPLICATION',
        prompt: 'Một vật khối lượng 2 kg chịu hợp lực không đổi 6 N. Gia tốc của vật có độ lớn là:',
        options: ['0,33 m/s²', '3 m/s²', '4 m/s²', '12 m/s²'],
        correctIndex: 1,
        explanation: 'Theo định luật II Newton: a = F / m = 6 / 2 = 3 m/s².',
      },
      {
        id: 'k1012_4',
        axis: 'APPLICATION',
        prompt: 'Thủy phân hoàn toàn 8,8 gam CH₃COOC₂H₅ (M = 88) trong dung dịch NaOH dư thu được bao nhiêu gam muối CH₃COONa (M = 82)?',
        options: ['4,1 gam', '8,2 gam', '8,8 gam', '16,4 gam'],
        correctIndex: 1,
        explanation: 'n(este) = 8,8 / 88 = 0,1 mol ⇒ n(CH₃COONa) = 0,1 mol ⇒ m = 0,1 × 82 = 8,2 gam.',
      },
      {
        id: 'k1012_5',
        axis: 'PRESENTATION',
        prompt: 'Trong phần Trả lời ngắn (Short Answer) của đề thi Lý/Hóa THPT mới, cần đặc biệt lưu ý điều gì?',
        options: [
          'Làm tròn đúng chữ số thập phân theo yêu cầu đề và kiểm tra đơn vị cần điền',
          'Viết cả công thức vào ô đáp án',
          'Luôn làm tròn lên số nguyên gần nhất',
          'Không cần kiểm tra lại phép bấm máy',
        ],
        correctIndex: 0,
        explanation: 'Câu trả lời ngắn chấm tự động theo giá trị số — sai đơn vị hoặc làm tròn sai sẽ mất trọn điểm câu đó.',
      },
    ],
  },
};

export function getDiagnosticQuestions(
  grade: number,
  subject: DiagnosticSubjectKey,
): DiagnosticQuestion[] {
  const band = getGradeBand(grade);
  return QUIZ_BANK[band][subject] || QUIZ_BANK.THCS_8_9.TOAN;
}

export interface AxisScoreBreakdown {
  axis: DiagnosticAxis;
  label: string;
  correct: number;
  total: number;
  percent: number;
}

export interface DiagnosticEvaluationResult {
  grade: number;
  subject: DiagnosticSubjectKey;
  subjectLabel: string;
  correctCount: number;
  totalCount: number;
  score10: number;
  axes: AxisScoreBreakdown[];
  weakestAxis: AxisScoreBreakdown;
  diagnosisTitle: string;
  diagnosisDetail: string;
  recommendedPackage: string;
  summaryText: string;
}

export function evaluateDiagnosticQuiz(
  grade: number,
  subject: DiagnosticSubjectKey,
  answers: Record<string, number>,
): DiagnosticEvaluationResult {
  const questions = getDiagnosticQuestions(grade, subject);
  const subjectMeta =
    DIAGNOSTIC_SUBJECTS.find((s) => s.key === subject) || DIAGNOSTIC_SUBJECTS[0];

  const axisStats: Record<DiagnosticAxis, { correct: number; total: number }> = {
    FOUNDATION: { correct: 0, total: 0 },
    APPLICATION: { correct: 0, total: 0 },
    PRESENTATION: { correct: 0, total: 0 },
  };

  let correctCount = 0;
  for (const q of questions) {
    axisStats[q.axis].total += 1;
    if (answers[q.id] === q.correctIndex) {
      correctCount += 1;
      axisStats[q.axis].correct += 1;
    }
  }

  const axes: AxisScoreBreakdown[] = (
    ['FOUNDATION', 'APPLICATION', 'PRESENTATION'] as DiagnosticAxis[]
  ).map((axis) => {
    const st = axisStats[axis];
    const percent = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
    return {
      axis,
      label: DIAGNOSTIC_AXIS_LABELS[axis],
      correct: st.correct,
      total: st.total,
      percent,
    };
  });

  const sortedByWeak = [...axes].sort((a, b) => a.percent - b.percent);
  const weakestAxis = sortedByWeak[0];
  const score10 = Math.round((correctCount / Math.max(1, questions.length)) * 100) / 10;

  let diagnosisTitle = 'Nền tảng vững — Sẵn sàng tăng tốc điểm 8,5+';
  let diagnosisDetail =
    'Em nắm chắc kiến thức cốt lõi và kỹ năng làm bài. Nên tham gia lớp nâng cao / luyện đề thực chiến để giữ phong độ ổn định.';

  if (correctCount <= 2) {
    diagnosisTitle = `Đang hổng rõ mảng "${weakestAxis.label}" — Cần bù nền gấp`;
    diagnosisDetail = `Kết quả ${correctCount}/${questions.length} câu cho thấy em cần được kèm sát nhóm nhỏ 6–7 em, kiểm tra trả bài trực tiếp mỗi buổi để vá lỗ hổng "${weakestAxis.label}" trước kỳ kiểm tra.`;
  } else if (correctCount <= 4) {
    diagnosisTitle = `Có nền tảng khá, cần siết chặt "${weakestAxis.label}"`;
    diagnosisDetail = `Em đạt ${correctCount}/${questions.length} câu. Điểm số dễ bị hụt ở phần "${weakestAxis.label}" (${weakestAxis.percent}%). Chỉ cần 3–4 tuần rèn phương pháp và chấm sửa từng bước tại Nhân Trí là bật lên nhóm Giỏi.`;
  }

  const recommendedPackage =
    grade >= 10
      ? `Lớp THPT Chuyên sâu ${subjectMeta.shortLabel} Khối ${grade} (Luyện đề GDPT 2018)`
      : grade === 9
        ? `Lớp Ôn thi vào 10 & Trọn gói Khối 9 (Kèm trả bài 6–7 em)`
        : `Lớp THCS Trọn gói Khối ${grade} (Kèm bài + Trả bài 1-1 mỗi buổi)`;

  const summaryText = `Quiz ${subjectMeta.shortLabel} Lớp ${grade}: ${correctCount}/${questions.length} (${score10}/10) | Nền tảng ${axes[0].percent}%, Vận dụng ${axes[1].percent}%, Trình bày ${axes[2].percent}% | Cần bổ sung: ${weakestAxis.label}`;

  return {
    grade,
    subject,
    subjectLabel: subjectMeta.shortLabel,
    correctCount,
    totalCount: questions.length,
    score10,
    axes,
    weakestAxis,
    diagnosisTitle,
    diagnosisDetail,
    recommendedPackage,
    summaryText,
  };
}
