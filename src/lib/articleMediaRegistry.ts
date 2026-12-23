/**
 * Phase 5 — 60-Slot Unique Article Media Registry (1-1 Mapping A-01..F-10)
 *
 * Replaces legacy `PILLAR_IMAGE_POOLS` so all 60 knowledge library articles have:
 * - 60 unique article codes (`A-01..A-10`, ..., `F-01..F-10`)
 * - 60 unique R2 keys (`public/brand-gallery/articles/{pillar}/{code}-{slug}.webp`)
 * - 60 unique public URLs (`/api/v1/media/articles/{code}-{slug}.webp` & `.svg`)
 * - Deterministic visual production matrix (`photoType` + `shotPrompt`) for CMS Batch Studio
 * - Pillar-matched Mermaid diagram slug & Context-Aware CRO widget type
 */

export type ArticlePillarCode = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type ArticlePhotoType = 'REAL_PHOTO' | 'INFOGRAPHIC' | 'STEM_SHOWCASE';
export type ArticleCroWidgetType =
  | 'DIAGNOSTIC_60S'
  | 'MINI_EXAM'
  | 'TUITION_ESTIMATOR'
  | 'STEM_SHOWCASE';

export interface PillarEditorialPalette {
  pillar: 1 | 2 | 3 | 4 | 5 | 6;
  code: ArticlePillarCode;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  badgeTextHex: string;
}

export interface ArticleMediaSlot {
  articleId: string;
  articleCode: string;
  orderNum: number;
  pillar: 1 | 2 | 3 | 4 | 5 | 6;
  pillarCode: ArticlePillarCode;
  slug: string;
  title: string;
  r2Key: string;
  publicUrl: string;
  svgFallbackUrl: string;
  photoType: ArticlePhotoType;
  shotPrompt: string;
  altText: string;
  caption: string;
  diagramSlug: string;
  croWidgetType: ArticleCroWidgetType;
}

export const ARTICLE_MEDIA_R2_KEY_REGEX =
  /^public\/brand-gallery\/articles\/([A-F])\/([A-F]-(?:0[1-9]|10)-[a-z0-9][a-z0-9-]{1,130}\.webp)$/;

export const PILLAR_PALETTES: Record<ArticlePillarCode, PillarEditorialPalette> = {
  A: {
    pillar: 1,
    code: 'A',
    label: 'Triết lý · TT29 & Cai màn hình',
    primaryHex: '#0F2942',
    secondaryHex: '#1E3A5F',
    accentHex: '#F59E0B',
    badgeTextHex: '#FEF3C7',
  },
  B: {
    pillar: 2,
    code: 'B',
    label: 'Tiểu học · Bán trú & Chuyển cấp',
    primaryHex: '#1D4ED8',
    secondaryHex: '#1E3A8A',
    accentHex: '#38BDF8',
    badgeTextHex: '#E0F2FE',
  },
  C: {
    pillar: 3,
    code: 'C',
    label: 'Bộ môn GDPT 2018 & Luyện thi',
    primaryHex: '#0369A1',
    secondaryHex: '#0C4A6E',
    accentHex: '#FBBF24',
    badgeTextHex: '#FEF3C7',
  },
  D: {
    pillar: 4,
    code: 'D',
    label: 'Chuyển đổi số Minh bạch & TT22',
    primaryHex: '#0F766E',
    secondaryHex: '#115E59',
    accentHex: '#5EEAD4',
    badgeTextHex: '#CCFBF1',
  },
  E: {
    pillar: 5,
    code: 'E',
    label: 'Văn hóa Lớp học & Gia đình',
    primaryHex: '#1E3A8A',
    secondaryHex: '#0F2942',
    accentHex: '#FB923C',
    badgeTextHex: '#FFEDD5',
  },
  F: {
    pillar: 6,
    code: 'F',
    label: '4 Khóa Công nghệ STEM Độc bản',
    primaryHex: '#4338CA',
    secondaryHex: '#312E81',
    accentHex: '#34D399',
    badgeTextHex: '#D1FAE5',
  },
};

type RawSlotSeed = readonly [
  orderNum: number,
  pillar: 1 | 2 | 3 | 4 | 5 | 6,
  pillarCode: ArticlePillarCode,
  slotInPillar: number,
  slug: string,
  title: string,
  photoType: ArticlePhotoType,
  shotPrompt: string,
  diagramSlug: string,
];

const RAW_60_SLOTS: readonly RawSlotSeed[] = [
  // Pillar A (A-01..A-10): 6 REAL_PHOTO + 4 INFOGRAPHIC
  [1, 1, 'A', 1, 'khi-chiec-dien-thoai-danh-cap-su-tap-trung-noi-lo-phu-huynh', 'Khi chiếc điện thoại đánh cắp sự tập trung: Nỗi lo thầm lặng của phụ huynh thời đại số', 'REAL_PHOTO', 'Ảnh thật hộp cất smartphone đầu giờ học tại CS1, nhóm 6–7 HS tập trung ghi chép trên bàn gỗ sáng', 'cai-man-hinh-hoc-sau'],
  [2, 1, 'A', 2, 'day-them-dung-tinh-than-thong-tu-29-minh-bach-tu-nguyen', 'Dạy thêm đúng tinh thần Thông tư 29: Minh bạch, tự nguyện và vì sự tiến bộ thực chất', 'INFOGRAPHIC', 'Infographic 4 nguyên tắc tuân thủ Thông tư 29/2024/TT-BGDĐT và bảng niêm yết công khai Nhân Trí', 'quy-trinh-thong-tu-29'],
  [3, 1, 'A', 3, 'trao-tri-thuc-gui-yeu-thuong-vi-sao-tre-can-nguoi-thay-dong-hanh', 'Trao tri thức – Gửi yêu thương: Vì sao trẻ cần người thầy đồng hành hơn kho video?', 'REAL_PHOTO', 'Ảnh thật giáo viên cúi xuống kèm 1-1 ngay bên cạnh học sinh trong ca Trả kiểm bài buổi tối', 'cai-man-hinh-hoc-sau'],
  [4, 1, 'A', 4, 'si-so-vang-nhom-nho-bai-hoc-tu-phan-lan-va-singapore', 'Sĩ số vàng 6–7 học sinh: Bài học từ Phần Lan và Singapore', 'REAL_PHOTO', 'Ảnh góc rộng lớp học nhóm nhỏ tối đa 6–7 học sinh tại Nhân Trí, không gian thoáng và đủ ánh sáng', 'quy-trinh-thong-tu-29'],
  [5, 1, 'A', 5, 'tu-hoc-vet-sang-tu-duy-ban-chat-triet-ly-gdpt-2018', 'Từ học vẹt sang tư duy bản chất: Triết lý cốt lõi của Chương trình GDPT 2018', 'INFOGRAPHIC', 'Infographic so sánh học vẹt truyền thống và phương pháp 3 Câu hỏi Bản chất chuẩn GDPT 2018', 'lo-trinh-toan-thcs'],
  [6, 1, 'A', 6, 'chung-so-hoc-va-tri-hoan-o-tuoi-thieu-nien-go-nut-that-tam-ly', 'Chứng sợ học và trì hoãn ở tuổi thiếu niên: Gỡ nút thắt tâm lý trước khi nhồi kiến thức', 'INFOGRAPHIC', 'Sơ đồ quy trình 3 tuần gỡ nút thắt tâm lý sợ học bằng những chiến thắng nhỏ (small wins)', 'bu-lo-hong-kien-thuc'],
  [7, 1, 'A', 7, 'quy-tac-3-khong-voi-smartphone-trong-gio-hoc-van-hoa-nhan-tri', 'Quy tắc 3 Không với smartphone trong giờ học văn hóa tại Trung tâm Nhân Trí', 'REAL_PHOTO', 'Ảnh cận cảnh học sinh tự giác đặt điện thoại vào tủ quản nhiệm đầu giờ trước khi mở vở bài tập', 'cai-man-hinh-hoc-sau'],
  [8, 1, 'A', 8, 'bo-tro-hay-thay-the-cach-nhan-tri-ket-noi-nhip-nhang-truong-chinh', 'Bổ trợ hay Thay thế? Cách Nhân Trí kết nối nhịp nhàng với bài giảng trên trường chính', 'REAL_PHOTO', 'Ảnh thật giáo viên đối chiếu vở học trên lớp của học sinh THCS Long Xuyên để kèm đúng tiến độ trường', 'quy-trinh-thong-tu-29'],
  [9, 1, 'A', 9, 'nghe-thuat-khen-ngoi-dung-cach-growth-mindset-nuoi-duong-noi-luc', 'Nghệ thuật khen ngợi đúng cách (Growth Mindset): Nuôi dưỡng nội lực bền bỉ cho con', 'INFOGRAPHIC', 'Biểu đồ tư duy phát triển (Growth Mindset) và 5 mẫu lời khen khuyến khích nỗ lực của trẻ', 'so-do-van-hoa-dong-hanh'],
  [10, 1, 'A', 10, 'giao-duc-ky-nguyen-so-day-con-lam-chu-cong-nghe-thay-vi-le-thuoc', 'Giáo dục kỷ nguyên số: Dạy con làm chủ công nghệ thay vì làm nô lệ cho thuật toán', 'REAL_PHOTO', 'Ảnh thật học sinh chuyển từ dùng điện thoại thụ động sang tự lập trình sản phẩm tại góc học tập Nhân Trí', 'lo-trinh-kep-stem-doc-ban'],

  // Pillar B (B-01..B-10): 7 REAL_PHOTO + 3 INFOGRAPHIC
  [11, 2, 'B', 1, 'tieu-hoc-theo-thong-tu-29-boi-duong-ky-nang-song-ren-nep-tu-hoc', 'Tiểu học theo Thông tư 29: Bồi dưỡng kỹ năng sống, rèn nếp tự học và giữ tuổi thơ cho con', 'REAL_PHOTO', 'Ảnh thật lớp Tiểu học rèn nếp tự học vui vẻ, không áp lực luyện thi tại CS1 Lý Thường Kiệt', 'lo-trinh-tieu-hoc-chuyen-cap'],
  [12, 2, 'B', 2, 'noi-am-anh-toi-ve-danh-vat-voi-bai-tap-giai-phap-ca-nha-thanh-thoi', 'Nỗi ám ảnh tối về đánh vật với bài tập của con: Giải pháp để cả nhà thảnh thơi sum họp', 'REAL_PHOTO', 'Ảnh thật học sinh Tiểu học hoàn thành xong vở bài tập ngay tại trung tâm dưới sự hướng dẫn của cô giáo', 'lo-trinh-tieu-hoc-chuyen-cap'],
  [13, 2, 'B', 3, 'mot-ngay-ban-tru-chuan-khoa-hoc-tai-nhan-tri-an-sach-ngu-ngon-hoc-vui', 'Một ngày bán trú chuẩn khoa học tại Nhân Trí: Ăn sạch, ngủ ngon, học vui', 'REAL_PHOTO', 'Ảnh thật khu bán trú sạch sẽ, bữa trưa dinh dưỡng và phòng nghỉ trưa máy lạnh cho học sinh Tiểu học', 'lo-trinh-tieu-hoc-chuyen-cap'],
  [14, 2, 'B', 4, 'ren-chu-ren-tinh-can-than-nen-mong-tu-duy-logic-lop-1-5', 'Rèn chữ, rèn tính cẩn thận: Nền móng của tư duy logic ở học sinh Lớp 1–5', 'REAL_PHOTO', 'Ảnh cận cảnh trang vở sạch chữ đẹp và tư thế ngồi viết chuẩn của học sinh lớp 2–4 tại Nhân Trí', 'lo-trinh-tieu-hoc-chuyen-cap'],
  [15, 2, 'B', 5, 'ky-nang-doc-hieu-va-tom-tat-y-chia-khoa-truoc-de-thi-mo', 'Kỹ năng đọc hiểu và tóm tắt ý: Chìa khóa giúp trẻ không ngợp trước đề thi mở', 'REAL_PHOTO', 'Ảnh thật góc đọc sách và ghi chú sơ đồ ý chính cùng giáo viên Tiểu học tại Nhân Trí', 'lo-trinh-tieu-hoc-chuyen-cap'],
  [16, 2, 'B', 6, 'cu-soc-chuyen-cap-lop-5-len-lop-6-5-thay-doi-lon-can-chuan-bi', 'Cú sốc chuyển cấp Lớp 5 lên Lớp 6: 5 thay đổi lớn phụ huynh cần chuẩn bị từ hè', 'INFOGRAPHIC', 'Infographic 5 thay đổi cốt lõi khi chuyển cấp Lớp 5 lên Lớp 6 theo chương trình GDPT 2018', 'lo-trinh-tieu-hoc-chuyen-cap'],
  [17, 2, 'B', 7, 'thoi-quen-soan-bai-truoc-khi-den-lop-cung-kho-bai-soan-rieng', 'Thói quen Soạn bài trước khi đến lớp cùng Kho Bài soạn riêng Nhân Trí', 'REAL_PHOTO', 'Ảnh thật học sinh lớp 6 mở phiếu bài soạn ngắn 15 phút trước giờ vào lớp THCS', 'lo-trinh-tieu-hoc-chuyen-cap'],
  [18, 2, 'B', 8, 'day-con-quan-ly-thoi-gian-bang-time-blocking-tu-nam-lop-6', 'Dạy con quản lý thời gian bằng Time-blocking đơn giản từ năm Lớp 6', 'INFOGRAPHIC', 'Infographic mẫu bảng Time-blocking 1 tuần cân bằng học chính khóa, bán trú và nghỉ ngơi', 'lo-trinh-tieu-hoc-chuyen-cap'],
  [19, 2, 'B', 9, 'dua-ruoc-an-toan-va-diem-danh-tuc-thi-cho-phu-huynh-long-xuyen', 'Đưa rước an toàn & Điểm danh tức thì cho phụ huynh Long Xuyên', 'REAL_PHOTO', 'Ảnh thật cổng đón học sinh an toàn tại CS1 & CS2 Long Xuyên kèm quy trình điểm danh gửi Zalo', 'quy-trinh-thong-tu-29'],
  [20, 2, 'B', 10, 'vi-sao-nen-tang-vung-o-lop-6-7-quyet-dinh-70-su-nhan-nha-lop-9', 'Vì sao nền tảng vững ở Lớp 6–7 quyết định 70% sự nhàn nhã ở năm thi Lớp 9?', 'INFOGRAPHIC', 'Sơ đồ đường cong tích lũy kiến thức từ Lớp 6 đến Lớp 9 chuẩn bị vào Lớp 10 công lập An Giang', 'lo-trinh-toan-thcs'],

  // Pillar C (C-01..C-10): 5 REAL_PHOTO + 5 INFOGRAPHIC
  [21, 3, 'C', 1, 'xoa-noi-so-hinh-hoc-thcs-phan-tich-nguoc-luyen-de-chuan', 'Xóa nỗi sợ Hình học THCS: Phân tích ngược kết hợp luyện đề chuẩn', 'REAL_PHOTO', 'Ảnh thật bảng phấn/bảng trắng vẽ sơ đồ phân tích ngược chứng minh hình học THCS cùng nhóm 6 HS', 'so-do-hinh-hoc'],
  [22, 3, 'C', 2, 'mon-khoa-hoc-tu-nhien-gdpt-2018-cach-chong-hoc-lech-thcs', 'Môn Khoa học Tự nhiên (Lý – Hóa – Sinh) GDPT 2018: Cách chống học lệch cho học sinh THCS', 'REAL_PHOTO', 'Ảnh thật giờ thực hành minh họa Lý – Hóa – Sinh tích hợp cho nhóm học sinh THCS tại Nhân Trí', 'lo-trinh-toan-thcs'],
  [23, 3, 'C', 3, 'chinh-phuc-ngu-van-chuong-trinh-moi-khi-de-thi-khong-con-van-mau', 'Chinh phục Ngữ Văn chương trình mới: Khi đề thi không còn dùng văn mẫu SGK', 'INFOGRAPHIC', 'Sơ đồ khung lập luận đọc hiểu & nghị luận ngữ liệu mới chuẩn GDPT 2018 không học tủ', 'so-do-luyen-thi-lop-10'],
  [24, 3, 'C', 4, 'tieng-anh-thcs-thpt-thoat-bay-hoc-vet-ngu-phap-tang-phan-xa', 'Tiếng Anh THCS & THPT: Thoát bẫy học vẹt ngữ pháp để tăng phản xạ đọc hiểu', 'REAL_PHOTO', 'Ảnh thật nhóm nhỏ 6 HS luyện phản xạ đọc hiểu và phát âm Tiếng Anh trực tiếp với giáo viên', 'so-do-luyen-thi-lop-10'],
  [25, 3, 'C', 5, 'thoi-diem-vang-lop-8-9-lo-trinh-3-giai-doan-on-thi-lop-10-an-giang', 'Thời điểm vàng Lớp 8–9: Lộ trình 3 giai đoạn ôn thi vào Lớp 10 công lập tại An Giang', 'INFOGRAPHIC', 'Sơ đồ 3 giai đoạn ôn thi Tuyển sinh Lớp 10 An Giang: Nền tảng → Chuyên đề → Tổng ôn thực chiến', 'so-do-luyen-thi-lop-10'],
  [26, 3, 'C', 6, 'chien-luoc-chinh-phuc-thpt-chuyen-thoai-ngoc-hau-tu-nen-tang-den-nang-cao', 'Chiến lược chinh phục THPT Chuyên Thoại Ngọc Hầu: Từ nền tảng đến tư duy nâng cao', 'INFOGRAPHIC', 'Lộ trình phân tầng bài tập từ chuẩn nền lên vận dụng cao chinh phục THPT Chuyên Thoại Ngọc Hầu', 'so-do-luyen-thi-lop-10'],
  [27, 3, 'C', 7, 'lop-10-chon-to-hop-mon-sao-cho-dung-tu-van-dinh-huong-dau-cap-thpt', 'Lớp 10 chọn tổ hợp môn sao cho đúng? Tư vấn định hướng ngay từ đầu cấp THPT', 'INFOGRAPHIC', 'Ma trận chọn 4 môn tự chọn THPT GDPT 2018 gắn với khối xét tuyển Đại học và năng lực học sinh', 'so-do-luyen-thi-lop-10'],
  [28, 3, 'C', 8, 'giai-ma-cac-ky-thi-dgnl-v-act-v-sat-bo-cong-an-hcmue-xu-huong-moi', 'Giải mã các kỳ thi ĐGNL (V-ACT, V-SAT, Bộ Công an, HCMUE): Xu hướng tuyển sinh mới', 'INFOGRAPHIC', 'Bảng so sánh cấu trúc đề thi ĐGNL V-ACT, V-SAT, Bộ Công an và HCMUE cho học sinh THPT', 'so-do-luyen-thi-lop-10'],
  [29, 3, 'C', 9, 'ca-toi-linh-hoat-17h30-19h00-va-19h00-20h30-thiet-ke-lich-hoc-thpt', 'Ca tối linh hoạt 17h30–19h00 & 19h00–20h30: Thiết kế lịch học thông minh cho THPT', 'REAL_PHOTO', 'Ảnh thật không khí lớp luyện đề ca tối 17h30–19h00 tập trung nghiêm túc của học sinh THPT', 'so-do-dai-so'],
  [30, 3, 'C', 10, 'vuot-qua-khung-hoang-diem-so-giua-ky-quy-trinh-va-lo-hong-14-ngay', 'Vượt qua khủng hoảng điểm số giữa kỳ: Quy trình vá lỗ hổng kiến thức trong 14 ngày', 'REAL_PHOTO', 'Ảnh thật thầy cô rà soát bài kiểm tra giữa kỳ cùng học sinh và lập phiếu vá lỗ hổng 14 ngày', 'bu-lo-hong-kien-thuc'],

  // Pillar D (D-01..D-10): 4 REAL_PHOTO + 6 INFOGRAPHIC
  [31, 4, 'D', 1, 'ai-trong-giao-duc-tro-ly-cua-thay-co-khong-phai-cong-cu-lam-bai-ho', 'Chuyển đổi số trong giáo dục: Công nghệ là trợ lý của thầy cô, không phải công cụ làm bài hộ', 'INFOGRAPHIC', 'Infographic vai trò công nghệ chuyển đổi số minh bạch Zero-LLM hỗ trợ thầy cô giảm giấy tờ, tăng giờ kèm 1-1', 'vong-lap-tt22-srs'],
  [32, 4, 'D', 2, 'giai-ma-hoc-ba-online-ai-chup-1-trang-giay-thau-hieu-10-lo-hong', 'Giải mã Sổ điểm Thông tư 22 & Học bạ Online Minh bạch: Quét 1 bảng điểm, phát hiện ngay 10 lỗ hổng', 'INFOGRAPHIC', 'Mockup giao diện Sổ điểm Thông tư 22 & quét ảnh bảng điểm trực tiếp trên trình duyệt phát hiện môn dưới 6.5', 'vong-lap-tt22-srs'],
  [33, 4, 'D', 3, 'bao-cao-zalo-va-the-hom-nay-con-the-nao-nam-bat-tien-bo-trong-10-giay', 'Báo cáo Zalo & Thẻ Hôm nay con thế nào?: Nắm bắt tiến bộ của con trong 10 giây', 'REAL_PHOTO', 'Ảnh thật phụ huynh xem thẻ ảnh báo cáo tiến độ tuần của con qua Zalo trên điện thoại', 'vong-lap-tt22-srs'],
  [34, 4, 'D', 4, 'bai-toan-trung-tiet-the-duc-cach-tkb-tu-dong-xep-ca-bu-toi-17h30-19h00', 'Bài toán trùng tiết Thể dục: Cách TKB tự động xếp ca bù tối 17h30–19h00', 'INFOGRAPHIC', 'Sơ đồ thuật toán đối chiếu TKB chính khóa các trường Long Xuyên tự động gợi ý ca bù không trùng giờ', 'quy-trinh-thong-tu-29'],
  [35, 4, 'D', 5, 'checklist-tra-bai-so-hoa-ket-hop-bai-soan-rieng-ren-tinh-tu-giac', 'Checklist Trả bài số hóa kết hợp Bài soạn riêng: Rèn tính tự giác mỗi ngày', 'REAL_PHOTO', 'Ảnh thật giáo viên điểm danh & tích checklist Trả bài nhanh trên Teacher Pocket Check-in', 'vong-lap-tt22-srs'],
  [36, 4, 'D', 6, 'co-van-tu-van-24-7-dong-bo-du-lieu-song-hoi-nhanh-hoc-phi-lich-hoc', 'Cổng Tra cứu & Xếp lịch 60 giây đồng bộ dữ liệu sống: Xem ngay học phí, lịch học trống', 'INFOGRAPHIC', 'Mockup phễu Chẩn đoán & Xếp lịch 60 giây đồng bộ trực tiếp học phí TT29 và phòng học trống', 'quy-trinh-thong-tu-29'],
  [37, 4, 'D', 7, 'minh-bach-tai-chinh-voi-du-toan-30-giay-tu-dong-tinh-uu-dai', 'Minh bạch tài chính với Dự toán 30 giây & VietQR: Tự động tính ưu đãi theo thời gian thực', 'INFOGRAPHIC', 'Mockup bảng Dự toán 30 giây + mã chuyển khoản VietQR tự động điền số tiền và nội dung minh bạch', 'quy-trinh-thong-tu-29'],
  [38, 4, 'D', 8, 'cach-nhan-tri-dung-ha-tang-so-giam-80-giay-to-tang-thoi-gian-kem-tro', 'Cách Nhân Trí dùng hạ tầng số để giảm 80% giấy tờ, tăng thời gian thầy kèm trò', 'REAL_PHOTO', 'Ảnh thật giáo viên dành trọn thời gian ngồi kèm học sinh tại bàn nhờ sổ điểm và điểm danh số hóa', 'vong-lap-tt22-srs'],
  [39, 4, 'D', 9, 'an-toan-du-lieu-va-chuan-muc-su-pham-tren-khong-gian-mang-noi-bo', 'An toàn dữ liệu và chuẩn mực sư phạm trên không gian mạng nội bộ', 'INFOGRAPHIC', 'Sơ đồ bảo mật Zero-PII cho Hồ sơ năng lực QR công khai và phân quyền dữ liệu từng gia đình', 'vong-lap-tt22-srs'],
  [40, 4, 'D', 10, 'lop-hoc-ket-hop-tai-long-xuyen-tiep-can-kho-de-chuan-quoc-gia', 'Lớp học kết hợp tại Long Xuyên: Tiếp cận kho đề chuẩn quốc gia ngay tại địa phương', 'REAL_PHOTO', 'Ảnh thật học sinh Long Xuyên luyện đề trên hệ thống chuẩn BGD 2025 kết hợp chấm sửa trực tiếp cùng thầy cô', 'bu-lo-hong-kien-thuc'],

  // Pillar E (E-01..E-10): 8 REAL_PHOTO + 2 INFOGRAPHIC
  [41, 5, 'E', 1, 'phia-sau-mot-buoi-tra-bai-chuyen-nghe-tham-lang-to-giao-vien-tra-kiem-bai', 'Phía sau một buổi trả bài: Chuyện nghề thầm lặng của Tổ Giáo viên Trả kiểm bài', 'REAL_PHOTO', 'Ảnh thật khoảnh khắc ấm áp thầy cô Tổ Trả bài kiên nhẫn chấm từng dòng vở của học sinh', 'so-do-van-hoa-dong-hanh'],
  [42, 5, 'E', 2, 'goc-lop-hoc-nhan-tri-khi-loi-khen-cua-thay-va-cai-gat-dau-cua-cha-me', 'Góc Lớp Học Nhân Trí: Khi lời khen của thầy và cái gật đầu của cha mẹ tiếp lửa cho con', 'REAL_PHOTO', 'Ảnh thật lễ trao huy hiệu tiến bộ và nụ cười rạng rỡ của học sinh cùng giáo viên tại lớp', 'so-do-van-hoa-dong-hanh'],
  [43, 5, 'E', 3, 'tuyen-duong-hoc-sinh-tien-bo-vuot-bac-ton-vinh-buoc-tien-tu-5-len-7', 'Tuyên dương học sinh tiến bộ vượt bậc: Tôn vinh cả bước tiến từ 5 điểm lên 7 điểm', 'REAL_PHOTO', 'Ảnh thật buổi tuyên dương khen thưởng học sinh tiến bộ vượt bậc tháng tại Trung tâm Nhân Trí', 'so-do-van-hoa-dong-hanh'],
  [44, 5, 'E', 4, 'dong-hanh-cung-con-tuoi-day-thi-lop-7-9-nghe-thuat-lang-nghe-khi-con-it-noi', 'Đồng hành cùng con tuổi dậy thì (Lớp 7–9): Nghệ thuật lắng nghe khi con ít nói', 'INFOGRAPHIC', 'Thẻ trích dẫn & 4 nguyên tắc lắng nghe không phán xét giúp cha mẹ kết nối lại với con tuổi dậy thì', 'so-do-van-hoa-dong-hanh'],
  [45, 5, 'E', 5, 'giu-suc-khoe-mua-thi-ngu-du-an-dung-va-chien-luoc-on-tap-khong-kiet-suc', 'Giữ sức khỏe mùa thi: Ngủ đủ, ăn đúng và chiến lược ôn tập không kiệt sức', 'INFOGRAPHIC', 'Thẻ hướng dẫn nhịp sinh học mùa thi: giấc ngủ 7–8 tiếng, chia nhỏ 45 phút học – 10 phút nghỉ', 'so-do-van-hoa-dong-hanh'],
  [46, 5, 'E', 6, 'phong-trao-tuan-le-vo-sach-bai-du-cach-nhan-tri-ren-ky-luat-tu-than', 'Phong trào Tuần lễ Vở sạch – Bài đủ: Cách Nhân Trí rèn kỷ luật tự thân', 'REAL_PHOTO', 'Ảnh thật trang vở trình bày sạch đẹp được tuyên dương trong Tuần lễ Vở sạch – Bài đủ', 'so-do-van-hoa-dong-hanh'],
  [47, 5, 'E', 7, 'chinh-sach-gia-dinh-dong-hanh-cong-don-uu-dai-nhieu-con-va-dong-nam', 'Chính sách Gia đình đồng hành: Cộng dồn ưu đãi nhiều con & đóng năm', 'REAL_PHOTO', 'Ảnh thật anh chị em trong cùng gia đình vui vẻ cùng đến lớp học tại Trung tâm Nhân Trí', 'quy-trinh-thong-tu-29'],
  [48, 5, 'E', 8, 'ket-noi-da-kenh-facebook-youtube-tiktok-zalo-oa-hoc-moi-luc-tap-trung-dung-luc', 'Kết nối đa kênh (Facebook – YouTube – TikTok – Zalo OA): Học mọi lúc, tập trung đúng lúc', 'REAL_PHOTO', 'Ảnh thật phụ huynh và học sinh cùng xem clip giải đáp ngắn hữu ích trên kênh chính thức Nhân Trí', 'so-do-van-hoa-dong-hanh'],
  [49, 5, 'E', 9, 'tu-35-ly-thuong-kiet-va-80b-le-loi-den-nhung-uoc-mo-lon-hoc-tro-long-xuyen', 'Từ 35 Lý Thường Kiệt & 80B Lê Lợi đến những ước mơ lớn của học trò Long Xuyên', 'REAL_PHOTO', 'Ảnh thật mặt tiền khang trang và phòng học thân thiện tại CS1 Lý Thường Kiệt & CS2 Lê Lợi Long Xuyên', 'so-do-van-hoa-dong-hanh'],
  [50, 5, 'E', 10, 'thu-ngo-nam-hoc-moi-moi-phu-huynh-trai-nghiem-1-tuan-hoc-thu-danh-gia-dau-vao', 'Thư ngỏ năm học mới: Mời phụ huynh trải nghiệm 1 tuần học thử & đánh giá đầu vào', 'REAL_PHOTO', 'Ảnh thật buổi họp kết nối phụ huynh và đội ngũ giáo viên Nhân Trí trước thềm năm học mới', 'so-do-van-hoa-dong-hanh'],

  // Pillar F (F-01..F-10): 8 STEM_SHOWCASE + 2 INFOGRAPHIC
  [51, 6, 'F', 1, 'thu-vien-de-thi-chuan-luyen-tu-duy-moi-luc-ranh-khong-hoc-tu', 'Thư viện Đề thi chuẩn: Luyện tư duy mọi lúc rảnh, không học tủ', 'INFOGRAPHIC', 'Sơ đồ hệ sinh thái Kho Đề thi chuẩn BGD 2025 phân tầng theo chuyên đề và cấp lớp tại Nhân Trí', 'lo-trinh-kep-stem-doc-ban'],
  [52, 6, 'F', 2, 'thu-vien-bai-soan-rieng-soan-bai-15-phut-trung-trong-tam', 'Thư viện Bài soạn riêng: Soạn bài 15 phút trúng trọng tâm', 'STEM_SHOWCASE', 'Ảnh thật học sinh học cùng phiếu Bài soạn riêng biên soạn sát sách giáo khoa các trường Long Xuyên', 'lo-trinh-kep-stem-doc-ban'],
  [53, 6, 'F', 3, 'tu-nghien-game-sang-tu-duy-lap-trinh-phan-mem-khi-con-tu-viet-tro-choi', 'Từ nghiện game sang tư duy lập trình phần mềm: Khi con tự viết ra trò chơi của mình', 'STEM_SHOWCASE', 'Ảnh thật màn hình code và học sinh lớp Lập trình Phần mềm tự chạy thử trò chơi do em viết', 'lo-trinh-kep-stem-doc-ban'],
  [54, 6, 'F', 4, 'lap-trinh-phan-cung-arduino-robotics-hoc-bang-tay-bot-le-thuoc-man-hinh', 'Lập trình Phần cứng & Tự động hóa Arduino – Robotics: Học bằng tay, bớt lệ thuộc màn hình', 'STEM_SHOWCASE', 'Ảnh thật học sinh lắp ráp mạch Arduino, cảm biến và xe robot tự hành tại phòng Lab STEM Nhân Trí', 'lo-trinh-kep-stem-doc-ban'],
  [55, 6, 'F', 5, 'sang-tao-noi-dung-va-lam-video-so-day-con-lam-chu-ong-kinh-thay-vi-luot-tiktok', 'Sáng tạo Nội dung & Làm Video số: Dạy con làm chủ ống kính thay vì lướt TikTok vô định', 'STEM_SHOWCASE', 'Ảnh thật góc quay dựng học thuật, kịch bản và phần mềm dựng phim của lớp Sáng tạo Video số', 'lo-trinh-kep-stem-doc-ban'],
  [56, 6, 'F', 6, 'tin-hoc-nang-cao-va-doc-ban-tai-nhan-tri-hanh-trang-so-cong-dan-toan-cau', 'Tin học Nâng cao & Độc bản tại Nhân Trí: Hành trang số cho công dân toàn cầu', 'STEM_SHOWCASE', 'Ảnh thật học sinh thuyết trình báo cáo dữ liệu và bài trình chiếu chuyên nghiệp lớp Tin học Nâng cao', 'lo-trinh-kep-stem-doc-ban'],
  [57, 6, 'F', 7, 'vong-lap-khep-kin-lam-de-thu-vien-ai-gom-loi-gv-tra-bai-kem-bu-buoi-toi', 'Vòng lặp sư phạm khép kín: Làm đề Thư viện → SRS gom lỗi tự động → GV Trả bài kèm bù buổi tối', 'INFOGRAPHIC', 'Sơ đồ vòng lặp khép kín Zero-LLM: Làm đề → SRS Hộp 1–4 gom lỗi → GV Trả bài kèm bù đầu giờ', 'bu-lo-hong-kien-thuc'],
  [58, 6, 'F', 8, 'xay-dung-ho-so-nang-luc-so-digital-portfolio-tu-cap-thcs-thpt', 'Xây dựng Hồ sơ Năng lực Số (Digital Portfolio) từ cấp THCS – THPT', 'STEM_SHOWCASE', 'Ảnh thật Hồ sơ Năng lực Số & mã QR xác thực trưng bày sản phẩm STEM và huy hiệu học sinh', 'lo-trinh-kep-stem-doc-ban'],
  [59, 6, 'F', 9, 'cuoc-thi-sang-tao-stem-va-giai-de-tu-duy-noi-bo-san-choi-gan-ket', 'Cuộc thi Sáng tạo STEM & Giải đề Tư duy nội bộ: Sân chơi gắn kết toàn trung tâm', 'STEM_SHOWCASE', 'Ảnh thật ngày hội thi đấu robot Arduino và giải đề tư duy đồng đội giữa CS1 & CS2 Nhân Trí', 'lo-trinh-kep-stem-doc-ban'],
  [60, 6, 'F', 10, 'lo-trinh-kep-doc-ban-nhan-tri-vung-diem-truong-chinh-but-pha-ky-nang-the-ky-21', 'Lộ trình Kép Độc bản Nhân Trí: Vững điểm trường chính + Bứt phá kỹ năng thế kỷ 21', 'STEM_SHOWCASE', 'Ảnh tổng hợp không gian học Văn hóa nhóm nhỏ kết hợp phòng Lab STEM Độc bản tại Nhân Trí Long Xuyên', 'lo-trinh-kep-stem-doc-ban'],
];

function croWidgetForPillar(pillar: 1 | 2 | 3 | 4 | 5 | 6): ArticleCroWidgetType {
  if (pillar === 1 || pillar === 2) return 'DIAGNOSTIC_60S';
  if (pillar === 3) return 'MINI_EXAM';
  if (pillar === 4 || pillar === 5) return 'TUITION_ESTIMATOR';
  return 'STEM_SHOWCASE';
}

export const ARTICLE_MEDIA_SLOTS_60: readonly ArticleMediaSlot[] = RAW_60_SLOTS.map(
  ([orderNum, pillar, pillarCode, slotInPillar, slug, title, photoType, shotPrompt, diagramSlug]) => {
    const articleId = `art-${String(orderNum).padStart(2, '0')}`;
    const articleCode = `${pillarCode}-${String(slotInPillar).padStart(2, '0')}`;
    const fileStem = `${articleCode}-${slug}`;
    return {
      articleId,
      articleCode,
      orderNum,
      pillar,
      pillarCode,
      slug,
      title,
      r2Key: `public/brand-gallery/articles/${pillarCode}/${fileStem}.webp`,
      publicUrl: `/api/v1/media/articles/${fileStem}.webp`,
      svgFallbackUrl: `/api/v1/media/articles/${fileStem}.svg`,
      photoType,
      shotPrompt,
      altText: `${title} — Cẩm nang Trung Tâm Nhân Trí Long Xuyên (${articleCode})`,
      caption: `${shotPrompt} · Trung Tâm Nhân Trí Long Xuyên (${articleCode})`,
      diagramSlug,
      croWidgetType: croWidgetForPillar(pillar),
    };
  },
);

export const ARTICLE_MEDIA_BY_ID: ReadonlyMap<string, ArticleMediaSlot> = new Map(
  ARTICLE_MEDIA_SLOTS_60.map((s) => [s.articleId, s]),
);

export const ARTICLE_MEDIA_BY_CODE: ReadonlyMap<string, ArticleMediaSlot> = new Map(
  ARTICLE_MEDIA_SLOTS_60.map((s) => [s.articleCode, s]),
);

export const ARTICLE_MEDIA_BY_SLUG: ReadonlyMap<string, ArticleMediaSlot> = new Map(
  ARTICLE_MEDIA_SLOTS_60.map((s) => [s.slug, s]),
);

export const ARTICLE_MEDIA_BY_R2_KEY: ReadonlyMap<string, ArticleMediaSlot> = new Map(
  ARTICLE_MEDIA_SLOTS_60.map((s) => [s.r2Key, s]),
);

export function getArticleMediaSlot(lookup: {
  articleId?: string | null;
  articleCode?: string | null;
  slug?: string | null;
  orderNum?: number | null;
}): ArticleMediaSlot | undefined {
  if (lookup.articleId && ARTICLE_MEDIA_BY_ID.has(lookup.articleId)) {
    return ARTICLE_MEDIA_BY_ID.get(lookup.articleId);
  }
  const codeNorm = String(lookup.articleCode || '').trim().toUpperCase();
  if (codeNorm && ARTICLE_MEDIA_BY_CODE.has(codeNorm)) {
    return ARTICLE_MEDIA_BY_CODE.get(codeNorm);
  }
  const slugNorm = String(lookup.slug || '').trim().toLowerCase();
  if (slugNorm && ARTICLE_MEDIA_BY_SLUG.has(slugNorm)) {
    return ARTICLE_MEDIA_BY_SLUG.get(slugNorm);
  }
  if (typeof lookup.orderNum === 'number' && lookup.orderNum >= 1 && lookup.orderNum <= 60) {
    return ARTICLE_MEDIA_SLOTS_60[lookup.orderNum - 1];
  }
  return undefined;
}
