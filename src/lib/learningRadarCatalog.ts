export type BrightTagCode =
  | 'BRIGHT:SELF_STUDY'
  | 'BRIGHT:CURIOUS'
  | 'BRIGHT:CREATIVE_METHOD'
  | 'BRIGHT:SELF_FIX'
  | 'BRIGHT:PEER_HELP';

export type QuadrantKey =
  | 'Q1_EXCEL_GROW'
  | 'Q2_RISING_EFFORT'
  | 'Q3_HIGH_STAGNANT'
  | 'Q4_PRIORITY_SUPPORT';

export type RadarQuickFilter =
  | 'ALL'
  | 'UNDER_5'
  | 'SCORE_DROP'
  | 'MISSING_RECITATION'
  | 'RISING_CREATIVE';

export type AwardType =
  | 'EXCELLENCE'
  | 'COMEBACK_HERO'
  | 'MOST_IMPROVED'
  | 'SELF_STUDY_FLAME'
  | 'CURIOSITY_STAR'
  | 'DILIGENCE_STAR'
  | 'CREATIVE_THINKER'
  | 'SMART_STRATEGIST'
  | 'PEER_MENTOR';

export type CertificateTemplateId =
  | 'GOLD_ROYAL_A4'
  | 'COMEBACK_STAR_A4'
  | 'MINI_A5_DUAL'
  | 'CONGRATS_BADGE_SHEET';

export type InterventionStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type InterventionTriggerType =
  | 'UNDER_5'
  | 'SCORE_DROP'
  | 'MISSING_RECITATION'
  | 'MANUAL';

export interface BrightTagOption {
  code: BrightTagCode;
  shortLabel: string;
  description: string;
  pillar: 'SELF_LEARNING' | 'SMART_THINKING';
  primary: boolean;
}

export interface AwardCatalogItem {
  type: AwardType;
  group: 'RESULT_BREAKTHROUGH' | 'SELF_LEARNING_ATTITUDE' | 'SMART_CREATIVE';
  groupLabel: string;
  title: string;
  badgeTag: string;
  defaultTemplate: CertificateTemplateId;
  defaultReason: string;
}

export interface RecitationLogLite {
  studentId: string;
  sessionDate: string;
  status: 'GOOD' | 'NEED_HELP' | 'MISSING_HW';
  tags: string[];
}

export interface PracticeAttemptLite {
  studentId: string;
  subject: string;
  topicSlug: string;
  score10: number;
  createdAt: string;
}

export interface LearningInterventionRecord {
  id: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  subject: string;
  triggerType: InterventionTriggerType;
  baselineScore: number | null;
  latestScore: number | null;
  deltaScore: number | null;
  weakTopic: string;
  actionPlan: string;
  remedialPackId: string;
  assignedTutorId: string;
  assignedTutorName: string;
  status: InterventionStatus;
  slaDueAt: string;
  parentContactedAt: string;
  resolutionNote: string;
  resolvedScore: number | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentAwardRecord {
  id: string;
  awardCode: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  school: string;
  awardType: AwardType;
  title: string;
  reasonText: string;
  subject: string;
  periodLabel: string;
  holisticIndex: number;
  masteryScore: number;
  growthScore: number;
  selfLearningScore: number;
  smartThinkingScore: number;
  issuedByName: string;
  issuedDate: string;
  templateId: CertificateTemplateId;
  createdAt: string;
}

export interface RemedialKnowledgePack {
  id: string;
  gradeMin: number;
  gradeMax: number;
  subject: string;
  topicTitle: string;
  difficulty: 'FOUNDATION' | 'BRIDGE' | 'EXAM_CORE';
  durationMinutes: number;
  summaryPoints: string[];
  resourceUrl: string;
  practiceSlug: string;
  isSystem: boolean;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentHolisticScore {
  masteryScore: number;
  personalGrowthScore: number;
  selfLearningScore: number;
  smartThinkingScore: number;
  holisticIndex: number;
  baselineScore: number | null;
  latestScore: number | null;
  deltaScore: number | null;
  quadrant: QuadrantKey;
  brightTagCounts: Record<BrightTagCode, number>;
  under5Count: number;
  repeatUnder5Count: number;
  isComebackHero: boolean;
}

export interface StudentRadarEntry {
  studentId: string;
  studentCode: string;
  fullName: string;
  grade: number;
  centerClass: string;
  school: string;
  homeroomTeacher: string;
  parentName: string;
  parentPhone: string;
  holistic: StudentHolisticScore;
  weakestSubject: string;
  weakestScore: number | null;
  strongestDeltaSubject: string;
  missingHw14d: number;
  goodRecitationRate: number;
  recitationCount30d: number;
  practiceAttempts30d: number;
  totalBrightTags30d: number;
  under5EffortType: 'NONE' | 'TRYING_HARD' | 'HABIT_SUPPORT';
  suggestedAwards: Array<{ awardType: AwardType; title: string; reason: string }>;
  openInterventionsCount: number;
  overdueInterventionsCount: number;
}

export interface LearningRadarOverviewPayload {
  ok: boolean;
  generatedAt: string;
  summary: {
    totalStudents: number;
    under5Count: number;
    scoreDropCount: number;
    missingRecitationCount: number;
    risingStarCount: number;
    openInterventionsCount: number;
    overdueSlaCount: number;
    quadrantCounts: Record<QuadrantKey, number>;
  };
  entries: StudentRadarEntry[];
  interventions: LearningInterventionRecord[];
  awards: StudentAwardRecord[];
  remedialPacks: RemedialKnowledgePack[];
}

export const BRIGHT_TAG_OPTIONS: readonly BrightTagOption[] = [
  { code: 'BRIGHT:SELF_STUDY', shortLabel: 'Tự học tốt', description: 'Chủ động xem trước / tự ôn bài không đợi nhắc', pillar: 'SELF_LEARNING', primary: true },
  { code: 'BRIGHT:CURIOUS', shortLabel: 'Chủ động hỏi', description: 'Dám đặt câu hỏi hay, hỏi lại đúng chỗ chưa hiểu', pillar: 'SELF_LEARNING', primary: true },
  { code: 'BRIGHT:CREATIVE_METHOD', shortLabel: 'Sáng tạo / Cách hay', description: 'Tìm cách giải ngắn gọn, sơ đồ tư duy, góc nhìn mới', pillar: 'SMART_THINKING', primary: true },
  { code: 'BRIGHT:SELF_FIX', shortLabel: 'Tự sửa lỗi sai', description: 'Tự phát hiện & sửa lỗi bài cũ, rút kinh nghiệm tốt', pillar: 'SELF_LEARNING', primary: true },
  { code: 'BRIGHT:PEER_HELP', shortLabel: 'Hỗ trợ bạn', description: 'Hiểu bản chất và giảng lại được cho bạn cùng nhóm', pillar: 'SMART_THINKING', primary: false },
];

export const AWARD_CATALOG: readonly AwardCatalogItem[] = [
  { type: 'EXCELLENCE', group: 'RESULT_BREAKTHROUGH', groupLabel: 'Kết quả & Bứt phá', title: 'Ngôi Sao Xuất Sắc', badgeTag: 'XUẤT SẮC', defaultTemplate: 'GOLD_ROYAL_A4', defaultReason: 'Đạt thành tích học tập xuất sắc (TBM >= 8.5) cùng nề nếp trả bài ổn định.' },
  { type: 'COMEBACK_HERO', group: 'RESULT_BREAKTHROUGH', groupLabel: 'Kết quả & Bứt phá', title: 'Chiến Binh Vượt Ngưỡng', badgeTag: 'VƯỢT NGƯỠNG', defaultTemplate: 'COMEBACK_STAR_A4', defaultReason: 'Bứt phá ấn tượng từ nền điểm dưới trung bình (<5.0) lên vững vàng (>=5.5).' },
  { type: 'MOST_IMPROVED', group: 'RESULT_BREAKTHROUGH', groupLabel: 'Kết quả & Bứt phá', title: 'Bước Nhảy Ấn Tượng', badgeTag: 'TIẾN BỘ', defaultTemplate: 'COMEBACK_STAR_A4', defaultReason: 'Tiến bộ rõ rệt so với nền điểm trước đó của chính bản thân (+1.0 điểm trở lên).' },
  { type: 'SELF_STUDY_FLAME', group: 'SELF_LEARNING_ATTITUDE', groupLabel: 'Tự học & Thái độ', title: 'Ngọn Lửa Tự Học', badgeTag: 'TỰ HỌC', defaultTemplate: 'COMEBACK_STAR_A4', defaultReason: 'Thể hiện tinh thần tự học chủ động, tự ôn bài và hoàn thành tốt lộ trình rèn luyện.' },
  { type: 'CURIOSITY_STAR', group: 'SELF_LEARNING_ATTITUDE', groupLabel: 'Tự học & Thái độ', title: 'Tinh Thần Cầu Thị', badgeTag: 'CẦU THỊ', defaultTemplate: 'MINI_A5_DUAL', defaultReason: 'Chủ động đặt câu hỏi sâu, dám hỏi lại chỗ chưa hiểu và tự sửa lỗi sai nghiêm túc.' },
  { type: 'DILIGENCE_STAR', group: 'SELF_LEARNING_ATTITUDE', groupLabel: 'Tự học & Thái độ', title: 'Ngôi Sao Chuyên Cần', badgeTag: 'CHUYÊN CẦN', defaultTemplate: 'MINI_A5_DUAL', defaultReason: 'Đi học đầy đủ, trả bài đạt tốt liên tục và duy trì kỷ luật học tập đáng khen.' },
  { type: 'CREATIVE_THINKER', group: 'SMART_CREATIVE', groupLabel: 'Học Thông Minh', title: 'Tư Duy Sáng Tạo', badgeTag: 'SÁNG TẠO', defaultTemplate: 'COMEBACK_STAR_A4', defaultReason: 'Có phương pháp giải ngắn gọn, tư duy sắc bén hoặc trình bày sơ đồ tư duy sáng tạo.' },
  { type: 'SMART_STRATEGIST', group: 'SMART_CREATIVE', groupLabel: 'Học Thông Minh', title: 'Bậc Thầy Tối Ưu', badgeTag: 'HỌC THÔNG MINH', defaultTemplate: 'GOLD_ROYAL_A4', defaultReason: 'Giữ phong độ vững vàng kết hợp biết phân tích lỗi sai và tối ưu cách học.' },
  { type: 'PEER_MENTOR', group: 'SMART_CREATIVE', groupLabel: 'Học Thông Minh', title: 'Người Bạn Đồng Hành', badgeTag: 'ĐỒNG HÀNH', defaultTemplate: 'CONGRATS_BADGE_SHEET', defaultReason: 'Hiểu bản chất kiến thức và nhiệt tình giảng bài, hỗ trợ bạn cùng nhóm tiến bộ.' },
];

export const QUADRANT_META: Record<
  QuadrantKey,
  { label: string; shortLabel: string; actionHint: string; tone: 'emerald' | 'sky' | 'amber' | 'rose' }
> = {
  Q1_EXCEL_GROW: { label: 'Q1 · Xuất sắc & Tăng trưởng', shortLabel: 'Bồi dưỡng & Lan tỏa', actionHint: 'Bồi dưỡng nâng cao, trao vai trò đồng hành & khen thưởng lan tỏa.', tone: 'emerald' },
  Q2_RISING_EFFORT: { label: 'Q2 · Đang bứt phá & Giàu nỗ lực', shortLabel: 'Động viên kịp thời', actionHint: 'Gửi Giấy khen Tiến bộ / Tự học ngay để giữ lửa trước khi đạt điểm giỏi.', tone: 'sky' },
  Q3_HIGH_STAGNANT: { label: 'Q3 · Điểm cao nhưng chững / thụ động', shortLabel: 'Đổi cách học thông minh', actionHint: 'Gợi mở tư duy phản biện, tránh học vẹt hoặc chủ quan trước kỳ thi.', tone: 'amber' },
  Q4_PRIORITY_SUPPORT: { label: 'Q4 · Cần can thiệp ưu tiên (SLA 48h)', shortLabel: 'Kèm cặp & Gỡ nút thắt', actionHint: 'Tạo phiếu kèm SLA 48h cho GV trả bài, gắn gói bổ túc nền & trao đổi PH.', tone: 'rose' },
};

export const DEFAULT_REMEDIAL_PACKS: readonly Omit<RemedialKnowledgePack, 'createdAt' | 'updatedAt'>[] = [
  { id: 'rem_toan_6_so_nguyen', gradeMin: 6, gradeMax: 7, subject: 'Toán', topicTitle: 'Gỡ mất gốc Số nguyên, Phân số & Thứ tự phép tính', difficulty: 'FOUNDATION', durationMinutes: 25, summaryPoints: ['Quy tắc dấu ngoặc và cộng trừ số nguyên khác dấu không nhầm dấu', 'Quy đồng mẫu chung nhanh bằng BCNN cho phân số', '3 bước trình bày bài tìm x chuẩn giáo viên chấm'], resourceUrl: '', practiceSlug: 'toan-lop-6', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_toan_7_ti_le', gradeMin: 7, gradeMax: 8, subject: 'Toán', topicTitle: 'Tỉ lệ thức, Đại lượng tỉ lệ & Tam giác bằng nhau', difficulty: 'FOUNDATION', durationMinutes: 25, summaryPoints: ['Tính chất dãy tỉ số bằng nhau giải bài toán thực tế', 'Nhận diện 3 trường hợp bằng nhau của tam giác (c-c-c, c-g-c, g-c-g)', 'Mẹo vẽ hình phụ và ghi giả thiết - kết luận gọn sạch'], resourceUrl: '', practiceSlug: 'toan-lop-7', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_toan_8_hang_dang_thuc', gradeMin: 8, gradeMax: 9, subject: 'Toán', topicTitle: '7 Hằng đẳng thức & Phân tích đa thức thành nhân tử', difficulty: 'BRIDGE', durationMinutes: 30, summaryPoints: ['Thuộc nhanh 7 hằng đẳng thức qua 3 nhóm đối xứng', 'Quy trình 4 bước chọn phương pháp phân tích đa thức', 'Điều kiện xác định khi rút gọn phân thức đại số'], resourceUrl: '', practiceSlug: 'toan-lop-8', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_toan_9_vao10', gradeMin: 9, gradeMax: 9, subject: 'Toán', topicTitle: 'Căn bậc hai, Hệ phương trình & Viet ôn thi vào 10 An Giang', difficulty: 'EXAM_CORE', durationMinutes: 35, summaryPoints: ['Khử mẫu căn thức và rút gọn biểu thức chứa căn không mất điều kiện', 'Giải hệ phương trình bậc nhất hai ẩn và lập phương trình bài toán thực tế', 'Ứng dụng hệ thức Vi-ét tìm tham số m chắc điểm câu 2–3 đề tỉnh'], resourceUrl: '', practiceSlug: 'toan-lop-9', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_toan_10_hamso', gradeMin: 10, gradeMax: 11, subject: 'Toán', topicTitle: 'Hàm số bậc hai, Bất phương trình & Vectơ nền tảng THPT', difficulty: 'BRIDGE', durationMinutes: 30, summaryPoints: ['Lập bảng biến thiên parabol và xét dấu tam thức bậc hai nhanh', 'Quy tắc cộng trừ vectơ, trung điểm, trọng tâm trong tọa độ Oxy', 'Tránh 4 lỗi sai mất điểm trắc nghiệm đúng/sai GDPT 2018'], resourceUrl: '', practiceSlug: 'toan-lop-10', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_toan_12_khaosat', gradeMin: 11, gradeMax: 12, subject: 'Toán', topicTitle: 'Đạo hàm, Cực trị & Tích phân cơ bản chống liệt TN THPT', difficulty: 'EXAM_CORE', durationMinutes: 35, summaryPoints: ['Bảng đạo hàm & nguyên hàm 12 công thức cốt lõi cần nhớ', 'Đọc đồ thị cực trị, tiệm cận và GTLN-GTNN ăn trọn 6 điểm đầu', 'Mẹo kiểm tra lại kết quả bằng máy tính cầm tay trong 20 giây'], resourceUrl: '', practiceSlug: 'toan-lop-12', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_van_67_doc_hieu', gradeMin: 6, gradeMax: 7, subject: 'Ngữ Văn', topicTitle: 'Đọc hiểu ngữ liệu ngoài SGK & 5 Biện pháp tu từ hay thi', difficulty: 'FOUNDATION', durationMinutes: 20, summaryPoints: ['Công thức trả lời câu hỏi nêu tác dụng biện pháp tu từ đủ 3 ý', 'Phân biệt ẩn dụ, hoán dụ, nhân hóa, so sánh, điệp ngữ', 'Khung viết đoạn văn 200 chữ mở - thân - kết mạch lạc'], resourceUrl: '', practiceSlug: 'ngu_van-lop-6', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_van_89_nghi_luan', gradeMin: 8, gradeMax: 9, subject: 'Ngữ Văn', topicTitle: 'Nghị luận Xã hội & Đọc hiểu tuyển sinh lớp 10 GDPT 2018', difficulty: 'EXAM_CORE', durationMinutes: 30, summaryPoints: ['Cấu trúc 5 bước viết bài nghị luận xã hội có dẫn chứng đời thực', 'Cách xác định phương thức biểu đạt và thông điệp ngữ liệu mới', 'Checklist tự rà lỗi diễn đạt và chia đoạn trước khi nộp bài'], resourceUrl: '', practiceSlug: 'ngu_van-lop-9', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_van_1012_thpt', gradeMin: 10, gradeMax: 12, subject: 'Ngữ Văn', topicTitle: 'Đọc hiểu & Nghị luận Văn học chuẩn cấu trúc TN THPT mới', difficulty: 'EXAM_CORE', durationMinutes: 30, summaryPoints: ['Kỹ thuật trả lời ngắn gọn đúng từ khóa thang điểm 4 câu đọc hiểu', 'Phân tích hình tượng nhân vật/thơ kết hợp liên hệ thực tế', 'Phân bổ thời gian 120 phút không bị bỏ dở đoạn kết'], resourceUrl: '', practiceSlug: 'ngu_van-lop-12', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_anh_67_thico_ban', gradeMin: 6, gradeMax: 7, subject: 'Tiếng Anh', topicTitle: '4 Thì cốt lõi & Dấu hiệu nhận biết Global Success 6–7', difficulty: 'FOUNDATION', durationMinutes: 20, summaryPoints: ['Sơ đồ so sánh Hiện tại đơn, Hiện tại tiếp diễn, Quá khứ đơn, Tương lai đơn', 'Quy tắc thêm s/es, ed và phát âm đuôi dễ ăn điểm', 'Mẫu câu hỏi - phủ định với trợ động từ do/does/did'], resourceUrl: '', practiceSlug: 'tieng_anh-lop-6', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_anh_89_vao10', gradeMin: 8, gradeMax: 9, subject: 'Tiếng Anh', topicTitle: 'Câu điều kiện, Câu bị động & Viết lại câu ôn vào 10', difficulty: 'EXAM_CORE', durationMinutes: 25, summaryPoints: ['Công thức chuyển chủ động sang bị động ở 6 thì phổ biến', 'Câu tường thuật, mệnh đề quan hệ who/which/that không mất điểm', '10 mẫu viết lại câu đồng nghĩa thường xuất hiện đề thi tỉnh'], resourceUrl: '', practiceSlug: 'tieng_anh-lop-9', isSystem: true, updatedBy: 'SYSTEM' },
  { id: 'rem_khtn_69_lyhoa', gradeMin: 6, gradeMax: 9, subject: 'KHTN', topicTitle: 'Công thức KHTN Lý–Hóa cốt lõi: Tốc độ, Mol & Định luật Ôm', difficulty: 'FOUNDATION', durationMinutes: 25, summaryPoints: ['Tam giác công thức đổi đơn vị tốc độ, khối lượng riêng, áp suất', 'Tính số mol, nồng độ dung dịch và cân bằng phương trình hóa học cơ bản', 'Sơ đồ mạch nối tiếp - song song & định luật Ôm lớp 8–9'], resourceUrl: '', practiceSlug: 'khtn-lop-8', isSystem: true, updatedBy: 'SYSTEM' },
];
