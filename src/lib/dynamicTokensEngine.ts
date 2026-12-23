import type {
  CanonicalCourseKey,
  CoursePackage,
  DatabaseState,
  DynamicTokensPayload,
  LessonPrepRecord,
  PricingRulesConfig,
} from '../types.ts';
import { DEFAULT_PRICING_RULES } from './defaultPricingRules.ts';

export { DEFAULT_PRICING_RULES };

export const DEFAULT_VAN_HOA_COURSES: CoursePackage[] = [
  {
    id: 'course-cap1',
    courseKey: 'primary_skills',
    category: 'VAN_HOA',
    level: 'CAP_1',
    title: 'Tiểu học — Kỹ năng sống, Rèn nếp tự học & Bán trú (Khối 1–5 · TT29)',
    titleEn: 'Primary Life Skills, Study Habits & Boarding (Grades 1–5 · Circular 29)',
    grades: 'Lớp 1 · Lớp 2 · Lớp 3 · Lớp 4 · Lớp 5',
    billingModel: 'TUTORING',
    monthlyPrice: 1100000,
    unitLabel: '/ tháng',
    maxGroupSize: 7,
    annualDiscountPercent: 10,
    boardingAddonPrice: 950000,
    shuttleAddonPrice: 450000,
    subjects: [
      'Kỹ năng sống & rèn nếp tự học chủ động (TT29)',
      'Rèn chữ đẹp, đọc hiểu & tư duy logic nền tảng',
      'Trải nghiệm nghệ thuật, Tiếng Anh giao tiếp & STEM tự nguyện',
    ],
    highlights: [
      'Bám sát Thông tư 29/2024/TT-BGDĐT: bồi dưỡng kỹ năng sống, rèn chữ đẹp, nếp tự học & trải nghiệm nghệ thuật/STEM tự nguyện',
      'Hỗ trợ bán trú cơm nước, đưa rước an toàn và kèm sát nhóm nhỏ tối đa 6–7 học sinh',
      'Báo cáo tiến độ và nề nếp hằng tuần qua Cổng Phụ huynh & Zalo Cô Mẫn (0383.88.45.75)',
    ],
    highlightsEn: [
      'Aligned with Circular 29/2024: life skills, handwriting, independent study habits & creative STEM',
      'Optional full-day boarding meals, safe shuttle & mentored small groups (max 6–7 students)',
      'Weekly progress updates via Parent Portal & Zalo hotline',
    ],
    imageUrl: '/assets/activities/primary_tutoring.jpg',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'course-cap2',
    courseKey: 'thcs_full',
    category: 'VAN_HOA',
    level: 'CAP_2',
    title: 'Cấp 2 — Trọn gói GDPT 2018 & Luyện thi Tuyển sinh Lớp 10 (Khối 6, 7, 8, 9)',
    titleEn: 'Middle School All-in-One GDPT 2018 & Grade 10 Entrance Prep (Grades 6–9)',
    grades: 'Lớp 6 · Lớp 7 · Lớp 8 · Lớp 9',
    billingModel: 'ALL_IN_ONE',
    monthlyPrice: 1850000,
    unitLabel: '/ tháng',
    maxGroupSize: 7,
    annualDiscountPercent: 10,
    boardingAddonPrice: 950000,
    shuttleAddonPrice: 450000,
    subjects: [
      'Toán GDPT 2018 & Toán Thực tế',
      'Ngữ Văn đọc hiểu & nghị luận không văn mẫu',
      'Tiếng Anh phản xạ & đọc hiểu',
      'Khoa học Tự nhiên (Lý – Hóa – Sinh tích hợp)',
    ],
    highlights: [
      'Lộ trình vàng từ Lớp 8–9 chống hổng kiến thức KHTN, tự tin thi Tuyển sinh Lớp 10 công lập',
      'Bán trú cơm nước, đưa rước an toàn & Học bù Thể dục ca tối 17h30–19h00',
      'Học đủ môn chính khóa + ca Trả bài, Soạn bài hằng ngày theo đúng thời khóa biểu trường',
    ],
    highlightsEn: [
      'Golden-window roadmap from Grades 8–9 preventing Science gaps for Grade 10 entrance exams',
      'Optional full-day boarding meals, safe shuttle & automatic 17:30–19:00 PE makeup slots',
      'Full core subjects plus daily guided review & homework checks',
    ],
    imageUrl: '/assets/aistudio/IMG_9559_62d21d91.webp',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'course-cap3',
    courseKey: 'thpt_subject',
    category: 'VAN_HOA',
    level: 'CAP_3',
    title: 'Cấp 3 — Chuyên sâu từng môn & Luyện thi ĐGNL Đại học (Khối 10, 11, 12)',
    titleEn: 'High School Per-Subject Mastery & University Aptitude Prep (Grades 10–12)',
    grades: 'Lớp 10 · Lớp 11 · Lớp 12',
    billingModel: 'PER_SUBJECT',
    monthlyPrice: 650000,
    unitLabel: '/ môn / tháng',
    maxGroupSize: 7,
    annualDiscountPercent: 10,
    subjects: [
      'Toán THPT (Cô Mẫn)',
      'Ngữ Văn (Cô Nhung)',
      'Tiếng Anh (Cô Lan / Cô Trang)',
      'Vật Lý (Thầy Đặng / Cô Thoa)',
      'Hóa Học (Cô Yên / Thầy Nam)',
      'Sinh Học & Luyện thi ĐGNL (V-ACT, V-SAT, Bộ Công an, HCMUE)',
    ],
    highlights: [
      'Định hướng chọn tổ hợp môn ngay từ Lớp 10 và ôn luyện sớm các kỳ thi riêng Đánh giá năng lực (V-ACT, V-SAT, ĐGNL Bộ Công an, ĐGNL HCMUE)',
      'Đăng ký linh hoạt từng môn (Toán, Văn, Anh, Lý, Hóa, Sinh) với bộ bài soạn mới 2026–2027',
      'Lịch học ca tối linh hoạt (17h30–19h00 & 19h00–20h30) kết hợp kho đề chuẩn quốc gia',
    ],
    highlightsEn: [
      'Early subject-combination guidance from Grade 10 and University Aptitude Prep (V-ACT, V-SAT, BCA, HCMUE)',
      'Flexible per-subject registration across Math, Literature, English, Physics, Chemistry & Biology',
      'Evening shifts (17:30–19:00 & 19:00–20:30) synced cleanly with high school schedules',
    ],
    imageUrl: '/assets/aistudio/IMG_9567_b3861143.webp',
    sortOrder: 3,
    isActive: true,
  },
];

export const DEFAULT_STEM_COURSES: CoursePackage[] = [
  {
    id: 'software_coding',
    courseKey: 'software_coding',
    category: 'STEM_DOC_BAN',
    level: 'CAP_2',
    title: 'Lập trình Phần mềm & Tư duy Thuật toán (Scratch · Python · Web)',
    titleEn: 'Software Coding & Algorithmic Thinking',
    grades: 'Lớp 4 – Lớp 12',
    billingModel: 'TUTORING',
    monthlyPrice: 850000,
    unitLabel: '/ tháng',
    maxGroupSize: 7,
    annualDiscountPercent: 10,
    subjects: [
      'Scratch tư duy lập trình game giáo dục (Khối 4–6)',
      'Python cơ bản đến ứng dụng thuật toán & Toán tin (Khối 6–12)',
      'Thiết kế Web App & xây dựng Digital Portfolio cá nhân',
    ],
    highlights: [
      'Chuyển hóa thói quen chơi game thụ động thành năng lực tự viết ứng dụng và trò chơi',
      'Nhóm nhỏ tối đa 6–7 học sinh/lớp, thực hành trực tiếp trên máy có giáo viên kèm sát từng dòng code',
      'Lưu trữ sản phẩm lập trình trực tiếp trên Hồ sơ Năng lực Số (Digital Portfolio) tại Nhân Trí',
    ],
    highlightsEn: [
      'Transform screen time into real software building with Scratch, Python & Web apps',
      'Small mentored groups (max 6–7 students) with project-based learning',
      'Published directly to each student Digital Portfolio',
    ],
    imageUrl: '/assets/stem/software_coding.jpg',
    isActive: true,
  },
  {
    id: 'arduino_robotics',
    courseKey: 'arduino_robotics',
    category: 'STEM_DOC_BAN',
    level: 'CAP_2',
    title: 'Lập trình Phần cứng Arduino & Robotics Tự động hóa',
    titleEn: 'Arduino Hardware & Robotics Automation',
    grades: 'Lớp 5 – Lớp 12',
    billingModel: 'TUTORING',
    monthlyPrice: 950000,
    unitLabel: '/ tháng',
    maxGroupSize: 7,
    annualDiscountPercent: 10,
    subjects: [
      'Mạch điện tử căn bản, cảm biến siêu âm, hồng ngoại & vi điều khiển Arduino',
      'Lập trình C/C++ điều khiển xe robot dò line, nhà thông minh IoT',
      'Luyện dự án thi Sáng tạo Khoa học Kỹ thuật & STEM cấp Trường/Tỉnh',
    ],
    highlights: [
      'Học bằng đôi tay — lắp ráp mạch và robot thật ngay tại phòng Lab, giảm lệ thuộc màn hình',
      'Liên thông trực tiếp kiến thức Vật lí – Công nghệ – Toán học chương trình GDPT 2018',
      'Trang bị sẵn bộ KIT thực hành tại trung tâm, nhóm nhỏ 6–7 học sinh đảm bảo an toàn tuyệt đối',
    ],
    highlightsEn: [
      'Hands-on electronics, sensors, and autonomous robot building in our STEM Lab',
      'Bridges Physics, Technology, and Mathematics in GDPT 2018',
      'All hardware kits provided on-site in small 6–7 student groups',
    ],
    imageUrl: '/assets/stem/arduino_robotics.jpg',
    isActive: true,
  },
  {
    id: 'video_creator',
    courseKey: 'video_creator',
    category: 'STEM_DOC_BAN',
    level: 'CAP_2',
    title: 'Sáng tạo Nội dung & Sản xuất Video Số Chuyên nghiệp',
    titleEn: 'Digital Content Creation & Video Studio',
    grades: 'Lớp 5 – Lớp 12',
    billingModel: 'TUTORING',
    monthlyPrice: 780000,
    unitLabel: '/ tháng',
    maxGroupSize: 7,
    annualDiscountPercent: 10,
    subjects: [
      'Viết kịch bản kể chuyện (Storytelling) & kỹ năng thuyết trình tự tin trước ống kính',
      'Kỹ thuật quay phim, ánh sáng studio, thu âm sạch & dựng phim hậu kỳ',
      'Đạo đức số & xây dựng kênh kiến thức học tập văn minh',
    ],
    highlights: [
      'Dạy con làm chủ ống kính và tư duy sáng tạo thay vì lướt video ngắn vô định',
      'Rèn sự tự tin thuyết trình, diễn đạt mạch lạc hỗ trợ tốt môn Ngữ Văn & Tiếng Anh',
      'Hoàn thiện video dự án học tập chất lượng cao lưu vào Hồ sơ năng lực số cuối khóa',
    ],
    highlightsEn: [
      'Storytelling, lighting, camera work, and non-linear video editing for youth',
      'Builds presentation confidence supporting Literature & English speaking skills',
      'Portfolio-ready educational video projects completed every module',
    ],
    imageUrl: '/assets/stem/video_creator.jpg',
    isActive: true,
  },
  {
    id: 'advanced_it',
    courseKey: 'advanced_it',
    category: 'STEM_DOC_BAN',
    level: 'CAP_2',
    title: 'Tin học Nâng cao & Độc bản Nhân Trí (IC3 · MOS · AI học tập)',
    titleEn: 'Advanced IT & Productivity Mastery',
    grades: 'Lớp 4 – Lớp 12',
    billingModel: 'TUTORING',
    monthlyPrice: 720000,
    unitLabel: '/ tháng',
    maxGroupSize: 7,
    annualDiscountPercent: 10,
    subjects: [
      'Soạn thảo văn bản khoa học Word, xử lý bảng tính Excel & thiết kế slide thuyết trình',
      'Chuẩn hóa kỹ năng chứng chỉ Tin học quốc tế IC3 Spark / IC3 / MOS',
      'An toàn thông tin mạng & sử dụng công cụ số thông minh phục vụ tự học',
    ],
    highlights: [
      'Hành trang công dân số chuẩn quốc tế cho học sinh Tiểu học, THCS và THPT Long Xuyên',
      'Ứng dụng trực tiếp vào làm bài thuyết trình, đồ án học tập và ôn thi Tin học trường chính',
      'Nhóm nhỏ 6–7 em kèm thực hành 100% thời lượng trên máy tính cấu hình cao',
    ],
    highlightsEn: [
      'Master academic Word, Excel, PowerPoint and IC3/MOS certification foundations',
      'Safe digital citizenship and responsible study productivity workflows',
      '100% hands-on lab sessions in mentored 6–7 student groups',
    ],
    imageUrl: '/assets/stem/advanced_it_library.jpg',
    isActive: true,
  },
];

export const DEFAULT_LESSON_PREPS: LessonPrepRecord[] = [
  {
    id: 'prep-toan-6-w1',
    title: 'Bài soạn trọng tâm Toán 6 — Tập hợp, Số tự nhiên & Lũy thừa (15 phút trước giờ học)',
    grade: 6,
    level: 'CAP_2',
    subject: 'Toán',
    weekNumber: 2,
    schoolTag: 'THCS Lý Thường Kiệt',
    summary: 'Tóm tắt công thức lũy thừa, 5 lỗi sai hay gặp khi tính giá trị biểu thức và 6 bài tập tự luyện theo SGK Kết nối tri thức.',
    keyTakeaways: [
      'Phân biệt thứ tự thực hiện phép tính có dấu ngoặc (), [], {}',
      'Quy tắc nhân/chia hai lũy thừa cùng cơ số và quy ước a^0 = 1',
      'Checklist tự kiểm tra 3 bước trước khi nộp vở Trả bài',
    ],
    r2FileKey: 'protected/lesson-preps/toan-6-tuan-02.pdf',
    isPublished: true,
    updatedAt: '2026-09-10T08:00:00.000Z',
  },
  {
    id: 'prep-van-7-w1',
    title: 'Bài soạn Ngữ Văn 7 — Phương pháp đọc hiểu văn bản ngoài SGK (Chuẩn GDPT 2018)',
    grade: 7,
    level: 'CAP_2',
    subject: 'Ngữ Văn',
    weekNumber: 3,
    schoolTag: 'THCS Nguyễn Trãi',
    summary: 'Khung 4 bước gạch chân từ khóa, nhận diện biện pháp tu từ và viết đoạn văn nghị luận xã hội 200 chữ không lệ thuộc văn mẫu.',
    keyTakeaways: [
      'Cách xác định phương thức biểu đạt chính & ngôi kể trong 30 giây',
      'Cấu trúc đoạn văn 3 phần: Mở ý – Dẫn chứng đời sống – Bài học bản thân',
    ],
    r2FileKey: 'protected/lesson-preps/van-7-tuan-03.pdf',
    isPublished: true,
    updatedAt: '2026-09-12T08:00:00.000Z',
  },
  {
    id: 'prep-khtn-8-w1',
    title: 'Bài soạn KHTN 8 (Lý – Hóa – Sinh) — Phản ứng hóa học & Bảo toàn khối lượng',
    grade: 8,
    level: 'CAP_2',
    subject: 'Khoa học Tự nhiên',
    weekNumber: 4,
    schoolTag: 'THCS Bình Khánh',
    summary: 'Sơ đồ cân bằng phương trình hóa học nhanh, tính số mol – khối lượng mol và chống học lệch liên môn Lý Hóa Sinh.',
    keyTakeaways: [
      'Quy tắc cân bằng nguyên tố từ phức tạp đến đơn giản',
      '3 công thức chuyển đổi nhanh n = m/M = V/24,79 (đkc)',
    ],
    r2FileKey: 'protected/lesson-preps/khtn-8-tuan-04.pdf',
    isPublished: true,
    updatedAt: '2026-09-15T08:00:00.000Z',
  },
  {
    id: 'prep-toan-9-w1',
    title: 'Bài soạn Toán 9 — Chuyên đề Hệ phương trình & Phương pháp phân tích ngược Hình học',
    grade: 9,
    level: 'CAP_2',
    subject: 'Toán',
    weekNumber: 5,
    schoolTag: 'THCS Lý Thường Kiệt',
    summary: 'Tuyển tập dạng toán thực tế lập hệ phương trình và sơ đồ chứng minh tứ giác nội tiếp thi Tuyển sinh vào Lớp 10 An Giang.',
    keyTakeaways: [
      'Mẹo đặt ẩn phụ và kiểm tra điều kiện thực tế của nghiệm',
      '4 dấu hiệu nhận biết tứ giác nội tiếp thường ra trong đề Sở GD An Giang',
    ],
    r2FileKey: 'protected/lesson-preps/toan-9-tuan-05.pdf',
    isPublished: true,
    updatedAt: '2026-09-18T08:00:00.000Z',
  },
  {
    id: 'prep-anh-9-w1',
    title: 'Bài soạn Tiếng Anh 9 — Phản xạ Đọc hiểu & 12 cấu trúc viết lại câu ăn điểm tuyệt đối',
    grade: 9,
    level: 'CAP_2',
    subject: 'Tiếng Anh',
    weekNumber: 6,
    schoolTag: 'THSP',
    summary: 'Hệ thống hóa câu điều kiện, câu tường thuật, mệnh đề quan hệ và chiến lược đọc lướt tìm ý chính không cần dịch từng từ.',
    keyTakeaways: [
      'Phân loại nhanh từ loại danh – động – tính – trạng theo hậu tố',
      'Bộ 40 cụm động từ (Phrasal Verbs) trọng tâm thi vào Lớp 10',
    ],
    r2FileKey: 'protected/lesson-preps/anh-9-tuan-06.pdf',
    isPublished: true,
    updatedAt: '2026-09-20T08:00:00.000Z',
  },
  {
    id: 'prep-toan-10-w1',
    title: 'Bài soạn Toán 10 — Mệnh đề, Tập hợp & Bất phương trình bậc nhất hai ẩn',
    grade: 10,
    level: 'CAP_3',
    subject: 'Toán',
    weekNumber: 2,
    schoolTag: 'THPT Chuyên Thoại Ngọc Hầu',
    summary: 'Phương pháp biểu diễn miền nghiệm và bài toán tối ưu kinh tế chuẩn cấu trúc trắc nghiệm Đúng/Sai – Trả lời ngắn GDPT 2018.',
    keyTakeaways: [
      'Cách xác định nhanh miền nghiệm bằng phép thử điểm gốc O(0;0)',
      'Định hướng chọn tổ hợp môn Khoa học Tự nhiên / Xã hội từ đầu năm Lớp 10',
    ],
    r2FileKey: 'protected/lesson-preps/toan-10-tuan-02.pdf',
    isPublished: true,
    updatedAt: '2026-09-22T08:00:00.000Z',
  },
  {
    id: 'prep-ly-11-w1',
    title: 'Bài soạn Vật Lí 11 — Dao động điều hòa & Đường tròn lượng giác giải nhanh',
    grade: 11,
    level: 'CAP_3',
    subject: 'Vật Lý',
    weekNumber: 3,
    schoolTag: 'THPT Chuyên Thoại Ngọc Hầu',
    summary: 'Ứng dụng vòng tròn lượng giác tính thời gian, quãng đường và vận tốc tức thời phục vụ kiểm tra giữa kỳ & ĐGNL V-ACT.',
    keyTakeaways: [
      'Bảng góc đặc biệt và công thức độc lập thời gian A^2 = x^2 + (v/ω)^2',
      'Các câu hỏi đồ thị x(t), v(t), a(t) thường gặp',
    ],
    r2FileKey: 'protected/lesson-preps/ly-11-tuan-03.pdf',
    isPublished: true,
    updatedAt: '2026-09-24T08:00:00.000Z',
  },
  {
    id: 'prep-hoa-12-w1',
    title: 'Bài soạn Hóa Học 12 — Este, Lipit & Luyện tư duy thực nghiệm chuẩn ĐGNL',
    grade: 12,
    level: 'CAP_3',
    subject: 'Hóa Học',
    weekNumber: 4,
    schoolTag: 'Chung',
    summary: 'Tổng hợp tính chất hóa học đặc trưng, bảo toàn khối lượng – nguyên tố và dạng câu hỏi thí nghiệm thực hành theo mẫu mới.',
    keyTakeaways: [
      'Nhận diện nhanh este tạo anđehit / xeton / muối phenol',
      'Chiến lược phân bổ thời gian cho 3 phần thi trắc nghiệm mới',
    ],
    r2FileKey: 'protected/lesson-preps/hoa-12-tuan-04.pdf',
    isPublished: true,
    updatedAt: '2026-09-26T08:00:00.000Z',
  },
  {
    id: 'prep-tieu-hoc-5-w1',
    title: 'Cẩm nang Kỹ năng Tự học Lớp 4–5 — Tóm tắt đề Toán lời văn & Đọc hiểu (TT29)',
    grade: 5,
    level: 'CAP_1',
    subject: 'Tiểu học nền tảng',
    weekNumber: 3,
    schoolTag: 'Chung',
    summary: 'Hướng dẫn học sinh Tiểu học cách vẽ sơ đồ đoạn thẳng, rèn trình bày vở sạch chữ đẹp và tự kiểm tra bài trong 15 phút buổi chiều.',
    keyTakeaways: [
      '3 bước đọc đề không bỏ sót dữ kiện và đơn vị đo',
      'Thói quen soạn cặp sách và tự đánh dấu checklist mỗi tối',
    ],
    r2FileKey: 'protected/lesson-preps/tieuhoc-5-tuan-03.pdf',
    isPublished: true,
    updatedAt: '2026-09-28T08:00:00.000Z',
  },
  {
    id: 'prep-stem-arduino-1',
    title: 'Tài liệu Thực hành Lab STEM — Lắp ráp mạch LED & Cảm biến siêu âm Arduino đầu tiên',
    grade: 7,
    level: 'CAP_2',
    subject: 'Arduino & Robotics',
    weekNumber: 1,
    schoolTag: 'Chung',
    summary: 'Sơ đồ đấu nối breadboard an toàn, đọc khoảng cách cảm biến HC-SR04 và lập trình còi cảnh báo chướng ngại vật.',
    keyTakeaways: [
      'Nguyên tắc an toàn điện áp 5V và nhận diện cực dương/âm của linh kiện',
      'Cấu trúc hàm setup() và loop() trong Arduino IDE',
    ],
    r2FileKey: 'protected/lesson-preps/stem-arduino-lab-01.pdf',
    isPublished: true,
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
];

const formatVndCompact = (num: number): string =>
  `${Math.max(0, Math.round(Number(num) || 0)).toLocaleString('vi-VN')}đ`;

export function inferCanonicalCourseKey(course: CoursePackage): CanonicalCourseKey {
  if (course.courseKey) return course.courseKey;
  if (course.id === 'primary_skills' || course.id === 'course-cap1' || (course.category !== 'STEM_DOC_BAN' && course.level === 'CAP_1')) {
    return 'primary_skills';
  }
  if (course.id === 'thcs_full' || course.id === 'course-cap2' || (course.category !== 'STEM_DOC_BAN' && course.level === 'CAP_2')) {
    return 'thcs_full';
  }
  if (course.id === 'thpt_subject' || course.id === 'course-cap3' || (course.category !== 'STEM_DOC_BAN' && course.level === 'CAP_3')) {
    return 'thpt_subject';
  }
  if (course.id === 'software_coding') return 'software_coding';
  if (course.id === 'arduino_robotics') return 'arduino_robotics';
  if (course.id === 'video_creator') return 'video_creator';
  return 'advanced_it';
}

/**
 * Ensures any persisted DatabaseState includes:
 * - Standardized category/courseKey/maxGroupSize/unitLabel on the 3 core Văn hóa packages (TT29 compliant for Tiểu học)
 * - The 4 Khóa Công nghệ Độc bản (STEM_DOC_BAN) if not yet present
 * - Default pricingRules and starter lessonPreps
 */
export function ensureMasterCatalogDefaults(db: DatabaseState): void {
  if (!Array.isArray(db.courses)) db.courses = [];

  // Normalize existing courses without overwriting admin edits
  db.courses.forEach((c, idx) => {
    const key = inferCanonicalCourseKey(c);
    if (!c.category) {
      c.category =
        key === 'software_coding' ||
        key === 'arduino_robotics' ||
        key === 'video_creator' ||
        key === 'advanced_it'
          ? 'STEM_DOC_BAN'
          : 'VAN_HOA';
    }
    if (!c.unitLabel) {
      c.unitLabel = c.billingModel === 'PER_SUBJECT' ? '/ môn / tháng' : '/ tháng';
    }
    if (!c.maxGroupSize) {
      c.maxGroupSize = 7;
    }
    if (c.isActive === undefined) {
      c.isActive = true;
    }
    if (typeof c.sortOrder !== 'number') {
      c.sortOrder = idx + 1;
    }
    // Upgrade Tiểu học legacy title only prior to first master catalog seed
    if (
      !db.masterCatalogSeeded &&
      key === 'primary_skills' &&
      !c.title.includes('Thông tư 29') &&
      !c.title.includes('Kỹ năng sống')
    ) {
      c.title = 'Tiểu học — Kỹ năng sống, Rèn nếp tự học & Bán trú (Khối 1–5 · TT29)';
      c.highlights = [
        'Bám sát Thông tư 29/2024/TT-BGDĐT: bồi dưỡng kỹ năng sống, rèn chữ đẹp, nếp tự học & trải nghiệm nghệ thuật/STEM tự nguyện',
        'Hỗ trợ bán trú cơm nước, đưa rước an toàn và kèm sát nhóm nhỏ tối đa 6–7 học sinh',
        'Báo cáo tiến độ và nề nếp hằng tuần qua Cổng Phụ huynh & Zalo Cô Mẫn (0383.88.45.75)',
      ];
    }
  });

  // Seed missing default STEM courses ONLY on initial bootstrap (respects subsequent Admin deletions)
  if (!db.masterCatalogSeeded) {
    const existingKeys = new Set(db.courses.map((c) => c.courseKey || inferCanonicalCourseKey(c)));
    for (let i = 0; i < DEFAULT_STEM_COURSES.length; i++) {
      const stem = DEFAULT_STEM_COURSES[i];
      if (!existingKeys.has(stem.courseKey!)) {
        db.courses.push({
          ...structuredClone(stem),
          sortOrder: db.courses.length + 1,
        });
      }
    }
    db.masterCatalogSeeded = true;
  }

  // Ensure pricingRules
  const cap2 = db.courses.find((c) => inferCanonicalCourseKey(c) === 'thcs_full');
  const annualFromSite = db.siteConfigOverrides?.annualDiscountPercent;
  if (!db.pricingRules) {
    db.pricingRules = {
      boardingFee: cap2?.boardingAddonPrice ?? DEFAULT_PRICING_RULES.boardingFee,
      shuttleFee: cap2?.shuttleAddonPrice ?? DEFAULT_PRICING_RULES.shuttleFee,
      annualDiscountPct:
        typeof annualFromSite === 'number' && annualFromSite >= 0
          ? annualFromSite
          : DEFAULT_PRICING_RULES.annualDiscountPct,
      sibling2Pct: DEFAULT_PRICING_RULES.sibling2Pct,
      sibling3Pct: DEFAULT_PRICING_RULES.sibling3Pct,
      sibling4Pct: DEFAULT_PRICING_RULES.sibling4Pct,
      maxGroupSize: DEFAULT_PRICING_RULES.maxGroupSize,
      updatedAt: new Date().toISOString(),
    };
  }

  // Ensure lessonPreps
  if (!Array.isArray(db.lessonPreps) || db.lessonPreps.length === 0) {
    db.lessonPreps = structuredClone(DEFAULT_LESSON_PREPS);
  }
}

/**
 * Restores any missing default Văn hóa (3) or STEM Độc bản (4) packages
 * without overwriting packages the Admin already customized.
 */
export function restoreMissingDefaultCourses(db: DatabaseState): {
  restored: CoursePackage[];
  courses: CoursePackage[];
} {
  if (!Array.isArray(db.courses)) db.courses = [];
  const existingIds = new Set(db.courses.map((c) => c.id));
  const existingKeys = new Set(db.courses.map((c) => c.courseKey).filter(Boolean));
  const restored: CoursePackage[] = [];
  const allDefaults = [...DEFAULT_VAN_HOA_COURSES, ...DEFAULT_STEM_COURSES];
  for (const def of allDefaults) {
    if (!existingIds.has(def.id) && (!def.courseKey || !existingKeys.has(def.courseKey))) {
      const clone: CoursePackage = {
        ...structuredClone(def),
        sortOrder: db.courses.length + 1,
        updatedAt: new Date().toISOString(),
      };
      db.courses.push(clone);
      restored.push(clone);
    }
  }
  db.masterCatalogSeeded = true;
  return { restored, courses: db.courses };
}

/**
 * Builds the Single-Source-of-Truth Dynamic Tokens payload (stored in Cloudflare KV `config:dynamic_tokens`
 * and consumed by Articles, Bootstrap, 30s Estimator, and 24/7 Advisor).
 */
export function buildDynamicTokensPayload(
  db: Pick<
    DatabaseState,
    | 'courses'
    | 'pricingRules'
    | 'teachers'
    | 'students'
    | 'exams'
    | 'lessonPreps'
    | 'teacherResources'
    | 'siteConfigOverrides'
    | 'stateVersion'
  >,
): DynamicTokensPayload {
  const rules: PricingRulesConfig = {
    ...DEFAULT_PRICING_RULES,
    ...(db.pricingRules || {}),
    annualDiscountPct:
      typeof db.pricingRules?.annualDiscountPct === 'number'
        ? db.pricingRules.annualDiscountPct
        : typeof db.siteConfigOverrides?.annualDiscountPercent === 'number'
          ? db.siteConfigOverrides.annualDiscountPercent
          : DEFAULT_PRICING_RULES.annualDiscountPct,
  };

  const coursesMap: DynamicTokensPayload['courses'] = {};
  const flatTokens: Record<string, string> = {};

  const allCourses = Array.isArray(db.courses) ? db.courses : [];
  for (const c of allCourses) {
    const key = inferCanonicalCourseKey(c);
    const unit = c.unitLabel || (c.billingModel === 'PER_SUBJECT' ? '/ môn / tháng' : '/ tháng');
    const maxGroup = c.maxGroupSize || rules.maxGroupSize || 7;
    const priceFormatted = formatVndCompact(c.monthlyPrice);
    coursesMap[key] = {
      id: c.id,
      title: c.title,
      category: c.category || 'VAN_HOA',
      priceNum: c.monthlyPrice,
      price: priceFormatted,
      unit,
      max_group: maxGroup,
    };
    flatTokens[`courses.${key}.price`] = priceFormatted;
    flatTokens[`courses.${key}.unit`] = unit;
    flatTokens[`courses.${key}.max_group`] = String(maxGroup);
    flatTokens[`courses.${c.id}.price`] = priceFormatted;
    flatTokens[`courses.${c.id}.unit`] = unit;
    flatTokens[`courses.${c.id}.max_group`] = String(maxGroup);
  }

  // Fallback defaults if any canonical course key is missing
  const defaultVanHoaFallbacks: Array<{ key: CanonicalCourseKey; title: string; price: number; unit: string }> = [
    { key: 'primary_skills', title: 'Tiểu học — Kỹ năng sống & Bán trú (TT29)', price: 1100000, unit: '/ tháng' },
    { key: 'thcs_full', title: 'THCS — Trọn gói GDPT 2018 & Luyện thi Lớp 10', price: 1850000, unit: '/ tháng' },
    { key: 'thpt_subject', title: 'THPT — Chuyên sâu từng môn & ĐGNL', price: 650000, unit: '/ môn / tháng' },
  ];
  for (const vh of defaultVanHoaFallbacks) {
    if (!coursesMap[vh.key]) {
      const priceFormatted = formatVndCompact(vh.price);
      coursesMap[vh.key] = {
        id: vh.key,
        title: vh.title,
        category: 'VAN_HOA',
        priceNum: vh.price,
        price: priceFormatted,
        unit: vh.unit,
        max_group: rules.maxGroupSize || 7,
      };
      flatTokens[`courses.${vh.key}.price`] = priceFormatted;
      flatTokens[`courses.${vh.key}.unit`] = vh.unit;
      flatTokens[`courses.${vh.key}.max_group`] = String(rules.maxGroupSize || 7);
    }
  }
  for (const stem of DEFAULT_STEM_COURSES) {
    const key = stem.courseKey!;
    if (!coursesMap[key]) {
      const priceFormatted = formatVndCompact(stem.monthlyPrice);
      coursesMap[key] = {
        id: stem.id,
        title: stem.title,
        category: 'STEM_DOC_BAN',
        priceNum: stem.monthlyPrice,
        price: priceFormatted,
        unit: stem.unitLabel || '/ tháng',
        max_group: stem.maxGroupSize || 7,
      };
      flatTokens[`courses.${key}.price`] = priceFormatted;
      flatTokens[`courses.${key}.unit`] = stem.unitLabel || '/ tháng';
      flatTokens[`courses.${key}.max_group`] = String(stem.maxGroupSize || 7);
    }
  }

  const activeTeachersCount = (db.teachers || []).filter((t) => t.status !== 'ON_LEAVE').length;
  const activeStudentsCount = (db.students || []).filter((s) => s.status === 'ACTIVE').length;
  const examSetsCount = Math.max((db.exams || []).length, 1);
  const lessonPrepsCount = Math.max(
    (db.lessonPreps || []).filter((p) => p.isPublished !== false).length +
      (db.teacherResources || []).filter((r) => r.status === 'PUBLISHED').length,
    DEFAULT_LESSON_PREPS.length,
  );
  const groupSizeMax = Math.max(4, Math.min(12, Number(rules.maxGroupSize) || 7));

  const boardingFormatted = formatVndCompact(rules.boardingFee);
  const shuttleFormatted = formatVndCompact(rules.shuttleFee);

  const hotline = (db.siteConfigOverrides?.hotlineZalo || '0383.88.45.75').trim();
  const campus1 = (
    db.siteConfigOverrides?.campus1 || '35 Lý Thường Kiệt, P. Long Xuyên, An Giang'
  ).trim();
  const campus2 = (
    db.siteConfigOverrides?.campus2 || '80B Lê Lợi, P. Long Xuyên, An Giang'
  ).trim();
  const advisorName = (
    (db.siteConfigOverrides as { advisorName?: string } | undefined)?.advisorName || 'Cô Mẫn'
  ).trim();
  const activeTerm = `Năm học ${new Date().getFullYear()}–${new Date().getFullYear() + 1}`;
  const stemPrice =
    coursesMap.software_coding?.price ||
    coursesMap.arduino_robotics?.price ||
    formatVndCompact(750000);

  flatTokens['addons.boarding.price'] = boardingFormatted;
  flatTokens['addons.shuttle.price'] = shuttleFormatted;
  flatTokens['discounts.annual_pct'] = String(rules.annualDiscountPct);
  flatTokens['discounts.sibling_2_pct'] = String(rules.sibling2Pct);
  flatTokens['discounts.sibling_3_pct'] = String(rules.sibling3Pct);
  flatTokens['discounts.sibling_4_pct'] = String(rules.sibling4Pct);
  flatTokens['stats.teachers_count'] = String(activeTeachersCount || 19);
  flatTokens['stats.active_students'] = String(activeStudentsCount);
  flatTokens['stats.exam_sets_count'] = String(examSetsCount);
  flatTokens['stats.lesson_preps_count'] = String(lessonPrepsCount);
  flatTokens['stats.group_size_max'] = String(groupSizeMax);

  // Phase 5 standardized short tokens (Single Source of Truth across 60 articles + SSR + /llms.txt)
  flatTokens['fee_primary'] = coursesMap.primary_skills?.price || formatVndCompact(1100000);
  flatTokens['fee_thcs'] = coursesMap.thcs_full?.price || formatVndCompact(1850000);
  flatTokens['fee_thpt'] = coursesMap.thpt_subject?.price || formatVndCompact(650000);
  flatTokens['fee_stem'] = stemPrice;
  flatTokens['fee_boarding'] = boardingFormatted;
  flatTokens['golden_class_size'] = `6–${groupSizeMax} học sinh`;
  flatTokens['campus_cs1'] = campus1;
  flatTokens['campus_cs2'] = campus2;
  flatTokens['zalo_phone'] = hotline;
  flatTokens['advisor_name'] = advisorName;
  flatTokens['exam_count_public'] = String(examSetsCount);
  flatTokens['article_count'] = '60';
  flatTokens['active_term'] = activeTerm;

  return {
    version: db.stateVersion || 1,
    updatedAt: rules.updatedAt || new Date().toISOString(),
    flatTokens,
    courses: coursesMap,
    addons: {
      boarding: { priceNum: rules.boardingFee, price: boardingFormatted },
      shuttle: { priceNum: rules.shuttleFee, price: shuttleFormatted },
    },
    discounts: {
      annual_pct: rules.annualDiscountPct,
      sibling_2_pct: rules.sibling2Pct,
      sibling_3_pct: rules.sibling3Pct,
      sibling_4_pct: rules.sibling4Pct,
    },
    stats: {
      teachers_count: activeTeachersCount || 19,
      active_students: activeStudentsCount,
      exam_sets_count: examSetsCount,
      lesson_preps_count: lessonPrepsCount,
      group_size_max: groupSizeMax,
    },
  };
}

function escapePlainTokenValue(val: string): string {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Replaces every `{{token}}` with its live value from DynamicTokensPayload.
 * Safe for both plain text and HTML (when htmlSafe=true).
 */
export function resolveDynamicTokens(
  text: string | undefined | null,
  tokens: DynamicTokensPayload | undefined | null,
  htmlSafe = false,
): string {
  if (!text) return '';
  if (!tokens || !tokens.flatTokens) return String(text);
  return String(text).replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key: string) => {
    const val = tokens.flatTokens[key];
    if (val === undefined) return match;
    return htmlSafe ? escapePlainTokenValue(val) : val;
  });
}

export interface DynamicTokenCatalogItem {
  token: string;
  label: string;
  group: 'Học phí Văn hóa' | 'Khóa STEM Độc bản' | 'Phụ thu & Ưu đãi' | 'Số liệu sống';
}

export const DYNAMIC_TOKEN_CATALOG: DynamicTokenCatalogItem[] = [
  { token: '{{fee_primary}}', label: 'Học phí Tiểu học (TT29)', group: 'Học phí Văn hóa' },
  { token: '{{fee_thcs}}', label: 'Học phí THCS Trọn gói', group: 'Học phí Văn hóa' },
  { token: '{{fee_thpt}}', label: 'Học phí THPT từng môn', group: 'Học phí Văn hóa' },
  { token: '{{fee_stem}}', label: 'Học phí Khóa STEM Độc bản', group: 'Khóa STEM Độc bản' },
  { token: '{{fee_boarding}}', label: 'Phụ thu Bán trú cơm nước', group: 'Phụ thu & Ưu đãi' },
  { token: '{{golden_class_size}}', label: 'Sĩ số vàng (6–7 học sinh)', group: 'Số liệu sống' },
  { token: '{{campus_cs1}}', label: 'Địa chỉ Cơ sở 1 (35 Lý Thường Kiệt)', group: 'Số liệu sống' },
  { token: '{{campus_cs2}}', label: 'Địa chỉ Cơ sở 2 (80B Lê Lợi)', group: 'Số liệu sống' },
  { token: '{{zalo_phone}}', label: 'Hotline / Zalo Cô Mẫn', group: 'Số liệu sống' },
  { token: '{{advisor_name}}', label: 'Tên Cố vấn Tuyển sinh (Cô Mẫn)', group: 'Số liệu sống' },
  { token: '{{exam_count_public}}', label: 'Số lượng Đề thi công khai', group: 'Số liệu sống' },
  { token: '{{article_count}}', label: 'Tổng số bài Thư viện Kiến thức (60)', group: 'Số liệu sống' },
  { token: '{{active_term}}', label: 'Năm học hiện hành', group: 'Số liệu sống' },
  { token: '{{courses.primary_skills.price}}', label: 'Giá gói Tiểu học (đầy đủ)', group: 'Học phí Văn hóa' },
  { token: '{{courses.thcs_full.price}}', label: 'Giá gói THCS Trọn gói (đầy đủ)', group: 'Học phí Văn hóa' },
  { token: '{{courses.thpt_subject.price}}', label: 'Giá gói THPT theo môn (đầy đủ)', group: 'Học phí Văn hóa' },
  { token: '{{courses.software_coding.price}}', label: 'Giá khóa Lập trình Phần mềm', group: 'Khóa STEM Độc bản' },
  { token: '{{courses.arduino_robotics.price}}', label: 'Giá khóa Arduino & Robotics', group: 'Khóa STEM Độc bản' },
  { token: '{{courses.video_creator.price}}', label: 'Giá khóa Sáng tạo Video', group: 'Khóa STEM Độc bản' },
  { token: '{{courses.advanced_it.price}}', label: 'Giá khóa Tin học Nâng cao', group: 'Khóa STEM Độc bản' },
  { token: '{{addons.boarding.price}}', label: 'Phụ thu Bán trú (legacy)', group: 'Phụ thu & Ưu đãi' },
  { token: '{{addons.shuttle.price}}', label: 'Phụ thu Đưa rước', group: 'Phụ thu & Ưu đãi' },
  { token: '{{discounts.annual_pct}}', label: '% Ưu đãi đóng 12 tháng', group: 'Phụ thu & Ưu đãi' },
  { token: '{{discounts.sibling_2_pct}}', label: '% Ưu đãi 2 con', group: 'Phụ thu & Ưu đãi' },
  { token: '{{discounts.sibling_3_pct}}', label: '% Ưu đãi 3 con', group: 'Phụ thu & Ưu đãi' },
  { token: '{{stats.teachers_count}}', label: 'Tổng số Giáo viên đang đứng lớp', group: 'Số liệu sống' },
  { token: '{{stats.active_students}}', label: 'Tổng số Học sinh đang học', group: 'Số liệu sống' },
  { token: '{{stats.exam_sets_count}}', label: 'Số lượng Bộ đề thi chuẩn', group: 'Số liệu sống' },
  { token: '{{stats.lesson_preps_count}}', label: 'Số lượng Bài soạn riêng', group: 'Số liệu sống' },
  { token: '{{stats.group_size_max}}', label: 'Sĩ số tối đa mỗi nhóm (6–7 HS)', group: 'Số liệu sống' },
];
