export type NhanTriInnovationCode =
  | 'THUOC_DOI'
  | 'SLA_48H'
  | 'DUAL_TEACHER'
  | 'ZALO_CARD'
  | 'SMART_LABELS'
  | 'ONBOARDING_KIT';

export interface NhanTriInnovationItem {
  code: NhanTriInnovationCode;
  badge: string;
  phaseOrigin: string;
  title: string;
  tagline: string;
  accent: 'navy' | 'rose' | 'emerald' | 'sky' | 'indigo' | 'amber';
  iconName: 'Compass' | 'ShieldAlert' | 'Users' | 'Smartphone' | 'Printer' | 'PackageCheck';
  highlights: [string, string, string];
  actionLabel: string;
  actionTarget: 'DIAGNOSTIC_TEST' | 'PARENT_PORTAL' | 'REGISTER_TRIAL' | 'SMART_LABELS_PORTAL';
}

export const NHANTRI_INNOVATIONS_CATALOG: NhanTriInnovationItem[] = [
  {
    code: 'THUOC_DOI',
    badge: 'Độc bản Nhân Trí · Triết lý đánh giá',
    phaseOrigin: 'Phase 10',
    title: 'Thước Đôi Nhân Trí (35 / 30 / 20 / 15)',
    tagline:
      'Đánh giá công bằng cả điểm số lẫn nội lực tiến bộ cá nhân — không bỏ rơi học sinh đang vươn lên từ nền thấp.',
    accent: 'navy',
    iconName: 'Compass',
    highlights: [
      'Cân bằng 4 trụ cột: Kết quả (35%), Tiến bộ cá nhân so với nền riêng (30%), Tự học & Thái độ (20%), Tư duy thông minh & Sáng tạo (15%).',
      'Bản đồ 4 góc phần tư giúp thầy cô nhìn ngay em nào cần bệ đỡ và em nào cần bài nâng cao mở rộng.',
      'Ghi nhận 9 huy hiệu năng lực & nỗ lực thực chất thay vì chỉ vinh danh một nhóm điểm cao cố định.',
    ],
    actionLabel: 'Trải nghiệm đánh giá năng lực 5 phút',
    actionTarget: 'DIAGNOSTIC_TEST',
  },
  {
    code: 'SLA_48H',
    badge: 'Cam kết đồng hành · Phản hồi 48 giờ',
    phaseOrigin: 'Phase 10',
    title: 'Cảnh Báo Đỏ < 5.0 & Quy Trình SLA 48 Giờ',
    tagline:
      'Phát hiện sớm điểm dưới 5.0 hoặc dấu hiệu rơi nhịp (Δ ≤ -1.0) để kịp thời gỡ nút thắt ngay trong tuần.',
    accent: 'rose',
    iconName: 'ShieldAlert',
    highlights: [
      'Radar học tập tự động đánh dấu bài kiểm tra dưới 5.0, điểm giảm sâu hoặc nợ trả bài lặp lại từ 2 buổi/14 ngày.',
      'Kích hoạt quy trình SLA 48 giờ: GV bộ môn chẩn đoán lỗ hổng, phối hợp phụ huynh và chốt kế hoạch kèm bù.',
      'Phân biệt rõ học sinh đang nỗ lực nhưng hổng kiến thức nền với học sinh mất nề nếp tự học để hỗ trợ đúng cách.',
    ],
    actionLabel: 'Đăng ký kiểm tra rà soát lỗ hổng miễn phí',
    actionTarget: 'DIAGNOSTIC_TEST',
  },
  {
    code: 'DUAL_TEACHER',
    badge: 'Mô hình 2 lớp bảo vệ · Nhóm nhỏ 6–7 HS',
    phaseOrigin: 'Phase 10',
    title: 'Đội Ngũ Kép: GV Bộ Môn ↔ GV Trả Bài',
    tagline:
      'Không chỉ giảng xong là hết giờ — mỗi lỗ hổng bài học được chuyển giao thẳng sang ca Trả bài hằng ngày.',
    accent: 'emerald',
    iconName: 'Users',
    highlights: [
      'GV Bộ môn phụ trách kiến thức trọng tâm GDPT 2018, phương pháp giải và đề kiểm tra chuẩn trường Long Xuyên.',
      'Phiếu chuyển giao lỗ hổng 1 chạm đẩy thẳng vào điện thoại GV Trả bài để kèm riêng đúng dạng bài con còn yếu.',
      'Đảm bảo học sinh hiểu bản chất và hoàn thành vở sạch đẹp ngay tại lớp trước khi ra về.',
    ],
    actionLabel: 'Đăng ký 1 tuần học thử thực tế',
    actionTarget: 'REGISTER_TRIAL',
  },
  {
    code: 'ZALO_CARD',
    badge: 'Minh bạch mỗi tuần · 1 chạm qua Zalo',
    phaseOrigin: 'Phase 7',
    title: 'Thẻ Ảnh Báo Cáo Tuần / Tháng Gửi Zalo',
    tagline:
      'Phụ huynh bận rộn chỉ mất 10 giây xem trọn tình hình chuyên cần, trả bài và biểu đồ điểm của con ngay trên Zalo.',
    accent: 'sky',
    iconName: 'Smartphone',
    highlights: [
      'Đóng gói gọn trong 1 ảnh 1080×1350px sắc nét: 3 chỉ số chuyên cần – trả bài – điểm trung bình và biểu đồ thanh ngang các môn.',
      'Kèm nhận xét sát thực của GVCN và gợi ý việc nhà cụ thể giúp ba mẹ đồng hành nhẹ nhàng, không áp lực.',
      'Tích hợp mã QR bảo mật góc dưới để phụ huynh quét mở thẳng Cổng Phụ huynh xem chi tiết bảng điểm.',
    ],
    actionLabel: 'Xem thử Cổng Phụ huynh Nhân Trí',
    actionTarget: 'PARENT_PORTAL',
  },
  {
    code: 'SMART_LABELS',
    badge: 'Tiện ích miễn phí · Chuẩn in A4 Decal',
    phaseOrigin: 'Phase 6.1 / 6.2',
    title: 'Xưởng Nhãn Tập A4 QR & Cổng Tự In Miễn Phí',
    tagline:
      'Tự tạo và in trọn bộ nhãn vở đúng khối lớp 1–12 có mã QR quét bìa tập và căn lề giấy decal bế sẵn từng milimét.',
    accent: 'indigo',
    iconName: 'Printer',
    highlights: [
      'Tự động điền sẵn bộ môn chuẩn GDPT 2018 theo khối lớp, hỗ trợ 3 kiểu chữ đẹp (Chữ viết tay, Sans chuẩn, Serif trang trọng).',
      'Tích hợp mã QR định danh bìa tập sắc nét giúp thầy cô quét tra cứu nhanh lịch học và học bạ học sinh.',
      'Phụ huynh và học sinh có thể tự tùy chỉnh, in thử căn lề decal và tải PDF/Word miễn phí ngay trên Cổng Phụ huynh.',
    ],
    actionLabel: 'Mở Cổng Phụ huynh tự in nhãn tập',
    actionTarget: 'SMART_LABELS_PORTAL',
  },
  {
    code: 'ONBOARDING_KIT',
    badge: 'Chỉnh chu ngay buổi đầu · A4 4 trong 1',
    phaseOrigin: 'Phase 9',
    title: 'Bộ Hồ Sơ Nhập Học 4 Trong 1 (Chuẩn A4)',
    tagline:
      'Mỗi học sinh mới gia nhập Nhân Trí đều được trao trọn bộ hồ sơ cá nhân hóa sẵn sàng cho cả học kỳ.',
    accent: 'amber',
    iconName: 'PackageCheck',
    highlights: [
      'Trang 1: Thư chào mừng kèm hướng dẫn Cổng Phụ huynh, mã định danh tra cứu và mã VietQR minh bạch.',
      'Trang 2 & 3: Thẻ học sinh QR chuẩn CR80 (85.6×54mm), 2 thẻ dán bàn và Thời khóa biểu cá nhân khớp giờ trường chính.',
      'Trang 4+: Trọn bộ nhãn tập A4 in sẵn tên học sinh, trường, lớp và đầy đủ các môn học trong năm.',
    ],
    actionLabel: 'Đăng ký học thử & nhận bộ hồ sơ nhập học',
    actionTarget: 'REGISTER_TRIAL',
  },
];

export const NHANTRI_INNOVATION_MAP: Record<NhanTriInnovationCode, NhanTriInnovationItem> =
  NHANTRI_INNOVATIONS_CATALOG.reduce(
    (acc, item) => {
      acc[item.code] = item;
      return acc;
    },
    {} as Record<NhanTriInnovationCode, NhanTriInnovationItem>,
  );

export function getNhanTriInnovation(code?: string | null): NhanTriInnovationItem | null {
  const normalized = String(code || '')
    .trim()
    .toUpperCase() as NhanTriInnovationCode;
  return NHANTRI_INNOVATION_MAP[normalized] || null;
}

export interface PillarEmbedSuggestion {
  label: string;
  description: string;
  shortcodes: string[];
}

export function getRecommendedEmbedsForPillar(pillar?: number | ''): PillarEmbedSuggestion {
  const p = Number(pillar) || 1;
  switch (p) {
    case 1:
      return {
        label: 'Gợi ý Trụ cột 1 (Triết lý & Cai màn hình)',
        description: 'Chèn Bảng so sánh mô hình + Phát minh Đội ngũ Kép + CTA Chẩn đoán 5 phút.',
        shortcodes: [
          '[[embed:comparison mode="TRADITIONAL_VS_NHANTRI"]]',
          '[[embed:innovation code="DUAL_TEACHER"]]',
          '[[embed:cta target="DIAGNOSTIC_TEST"]]',
        ],
      };
    case 2:
      return {
        label: 'Gợi ý Trụ cột 2 (Nền tảng & Bán trú)',
        description: 'Chèn Khóa học Cấp 2 + Bộ Hồ Sơ Nhập Học 4 trong 1 + CTA Học thử.',
        shortcodes: [
          '[[embed:course id="course-cap2"]]',
          '[[embed:innovation code="ONBOARDING_KIT"]]',
          '[[embed:cta target="REGISTER_TRIAL"]]',
        ],
      };
    case 3:
      return {
        label: 'Gợi ý Trụ cột 3 (Bộ môn & Luyện thi)',
        description: 'Chèn Khóa THPT/ĐGNL + Ảnh lớp luyện thi + Cảnh báo SLA 48h.',
        shortcodes: [
          '[[embed:course id="course-cap3"]]',
          '[[embed:gallery topic="EXAM_PREP" count="3"]]',
          '[[embed:innovation code="SLA_48H"]]',
        ],
      };
    case 4:
      return {
        label: 'Gợi ý Trụ cột 4 (Chuyển đổi số & Báo cáo)',
        description: 'Chèn Thẻ Ảnh Báo Cáo Zalo + Xưởng Nhãn Tập A4 QR + CTA Chẩn đoán.',
        shortcodes: [
          '[[embed:innovation code="ZALO_CARD"]]',
          '[[embed:innovation code="SMART_LABELS"]]',
          '[[embed:cta target="DIAGNOSTIC_TEST"]]',
        ],
      };
    case 5:
      return {
        label: 'Gợi ý Trụ cột 5 (Văn hóa & Gia đình)',
        description: 'Chèn Bằng chứng tin cậy 9 Huy hiệu + Ảnh Tuyên dương + CTA Zalo Cô Mẫn.',
        shortcodes: [
          '[[embed:social_proof badge="MOST_IMPROVED"]]',
          '[[embed:gallery topic="AWARDS" count="3"]]',
          '[[embed:cta target="ZALO_CONSULT"]]',
        ],
      };
    case 6:
      return {
        label: 'Gợi ý Trụ cột 6 (Học liệu & STEM Độc bản)',
        description: 'Chèn Khóa Arduino Robotics + Thước Đôi Nhân Trí + CTA Học thử.',
        shortcodes: [
          '[[embed:course id="arduino_robotics"]]',
          '[[embed:innovation code="THUOC_DOI"]]',
          '[[embed:cta target="REGISTER_TRIAL"]]',
        ],
      };
    case 7:
    default:
      return {
        label: 'Gợi ý Trụ cột 7 (Thước Đôi & Cảnh báo SLA 48h)',
        description: 'Chèn Thước Đôi Nhân Trí + Cảnh báo Đỏ SLA 48h + CTA Chẩn đoán 5 phút.',
        shortcodes: [
          '[[embed:innovation code="THUOC_DOI"]]',
          '[[embed:innovation code="SLA_48H"]]',
          '[[embed:cta target="DIAGNOSTIC_TEST"]]',
        ],
      };
  }
}
