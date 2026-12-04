import type { FrontendMode } from '../types';

export type FrontendManualPersona = 'NEW_CUSTOMER' | 'STUDENT' | 'PARENT' | 'TEACHER';

export interface ZpdFlowNode {
  step: string;
  title: string;
  summary: string;
  tip: string;
  targetAnchor?: string;
  targetTab?: string;
}

export interface ZpdActionStep {
  number: string;
  title: string;
  instruction: string;
  example: string;
  ctaLabel?: string;
  targetAnchor?: string;
  targetTab?: string;
}

export interface ZpdMasteryTip {
  title: string;
  detail: string;
}

export interface ZpdDataflowLink {
  from: string;
  to: string;
  syncNote: string;
}

export interface ZpdTroubleshootingItem {
  issue: string;
  fix: string;
}

export interface ZpdManualChapter {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  readMinutes: string;
  zpdPromise: string;
  layer1Flow: ZpdFlowNode[];
  layer2Steps: ZpdActionStep[];
  layer3Mastery: ZpdMasteryTip[];
  dataflowTrail?: ZpdDataflowLink[];
  troubleshooting?: ZpdTroubleshootingItem[];
  keywords: string[];
}

// ============================================================
// 1. FRONTEND ZPD USER MANUALS (4 PERSONALIZED AUDIENCES)
// ============================================================

export const FRONTEND_ZPD_MANUALS: Record<FrontendManualPersona, ZpdManualChapter> = {
  NEW_CUSTOMER: {
    id: 'fe-new-customer',
    badge: 'Khách tìm hiểu chương trình',
    title: 'Xem chương trình Khối 1–12, dự toán học phí & đăng ký học thử trong 2 phút',
    subtitle:
      'Hướng dẫn nhanh dành cho gia đình lần đầu ghé thăm daythemnhantri.com — xem khóa học Tiểu học (Lớp 1–5), THCS (Lớp 6–9), THPT (Lớp 10–12), mô hình kèm nhóm nhỏ 6–7 em và dự toán học phí minh bạch.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Biết ngay lớp học phù hợp theo khối, mức học phí chính xác và cách đặt lịch học thử với Cô Mẫn.',
    layer1Flow: [
      {
        step: '01',
        title: 'Chọn cấp lớp & chương trình (Khối 1–12)',
        summary: 'Xem chi tiết gói Tiểu học (Khối 1–5: Kèm/Bán trú), THCS (Khối 6–9) và THPT (Khối 10–12) bám sát chương trình phổ thông.',
        tip: 'Trang chủ chỉ hiển thị các khối lớp trung tâm đang mở tuyển sinh để phụ huynh dễ chọn.',
        targetAnchor: '#courses',
      },
      {
        step: '02',
        title: 'Mô hình 2 tuyến: GV Bộ môn + GV Trả kiểm bài',
        summary: 'Học kiến thức trọng tâm với GV Bộ môn và luyện bài – dò bài theo nhóm nhỏ 6–7 em với GV Trả kiểm bài riêng.',
        tip: 'Mỗi lớp được chia nhóm nhỏ khi trả kiểm bài để thầy cô kèm sát từng em.',
        targetAnchor: '#courses',
      },
      {
        step: '03',
        title: 'Dự toán học phí & Xem hoạt động lớp học',
        summary: 'Tự tính học phí theo tháng hoặc gói 12 tháng + Bán trú/Đưa rước và xem ảnh lớp học thực tế.',
        tip: 'Gia đình có từ 2 anh chị em ruột được cộng thêm ưu đãi học phí tự động.',
        targetAnchor: '#activities',
      },
      {
        step: '04',
        title: 'Đặt lịch tư vấn / Học thử cùng Cô Mẫn',
        summary: 'Gửi thông tin SĐT hoặc nhắn trực tiếp Zalo 0383 884 575 (Cô Mẫn) để được xếp lớp phù hợp.',
        tip: 'Trung tâm phản hồi nhanh và cấp tài khoản Phụ huynh + Mã học sinh ngay sau khi nhập học.',
        targetAnchor: '#contact',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Chọn đúng vai trò ngay đầu trang',
        instruction:
          'Mặc định trang mở ở chế độ "Khách". Nếu gia đình đã có tài khoản Phụ huynh hoặc Học sinh, bấm chuyển ngay ở thanh chế độ phía trên.',
        example: 'Ví dụ: Gia đình tìm lớp cho bé lớp 2 hoặc lớp 7 → xem ngay nhóm Tiểu học (Khối 1–5) hoặc THCS (Khối 6–9).',
        ctaLabel: 'Xem Khóa học & Bảng giá',
        targetAnchor: '#courses',
      },
      {
        number: 'Bước 2',
        title: 'So sánh gói đóng theo tháng và gói 12 tháng',
        instruction:
          'Bật nút so sánh chu kỳ đóng phí trong mục Khóa học để thấy ngay số tiền tiết kiệm khi đăng ký dài hạn hoặc kết hợp Bán trú/Đưa rước.',
        example: 'Ví dụ: Chọn gói 12 tháng hoặc 2 anh em ruột để xem tổng chi phí dự kiến minh bạch.',
        ctaLabel: 'Mở Bảng Khóa học',
        targetAnchor: '#courses',
      },
      {
        number: 'Bước 3',
        title: 'Gửi đăng ký tư vấn theo lịch học ở trường của con',
        instruction:
          'Điền họ tên phụ huynh, SĐT Zalo và khối lớp của con ở mục Liên hệ — hoặc bấm nút Zalo Cô Mẫn (0383 884 575) để trao đổi trực tiếp.',
        example: 'Ví dụ: Ghi chú "Bé học sáng lớp 7 ở trường, cần học chiều tại Nhân Trí môn Toán - Lý - Anh".',
        ctaLabel: 'Đi tới Đăng ký Tư vấn',
        targetAnchor: '#contact',
      },
    ],
    layer3Mastery: [
      {
        title: 'Hỏi lịch học phù hợp với lịch chính khóa ở trường',
        detail: 'Sau khi nhập học, học sinh có thể nhập sẵn Thời khóa biểu ở trường để trung tâm xếp lịch học thêm không bị trùng giờ.',
      },
      {
        title: 'Chuyển sang cổng Phụ huynh ngay khi có mã liên kết',
        detail: 'Chỉ cần SĐT phụ huynh hoặc Gmail là xem trọn Học bạ, Điểm danh, lịch học tại trung tâm và lịch chính khóa ở trường của con.',
      },
    ],
    keywords: ['khách', 'học phí', 'khóa học', 'khối 1', 'khối 2', 'tư vấn', 'đăng ký', 'bán trú', 'cô mẫn'],
  },

  STUDENT: {
    id: 'fe-student',
    badge: 'Cổng Học sinh',
    title: 'Xem TKB cá nhân, nhập TKB Chính khóa ở trường, cập nhật ảnh đại diện & luyện đề trực tuyến',
    subtitle:
      'Hướng dẫn nhanh giúp học sinh vào lớp bằng Mã số học sinh, xem rõ lịch tại trung tâm, tự nhập lịch học ở trường để tránh trùng giờ và luyện đề kèm bảng nháp + máy tính.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Vào lớp trong 10 giây → Quản lý cả TKB Trung tâm lẫn TKB Chính khóa ở trường → Luyện đề & xem điểm dễ dàng.',
    layer1Flow: [
      {
        step: '01',
        title: 'Đăng nhập & Đổi ảnh đại diện',
        summary: 'Đăng nhập bằng Mã Học sinh (VD: NT26-7A1-001) + 4 số cuối SĐT phụ huynh; chạm ảnh đại diện để chọn hình có sẵn hoặc tải ảnh của em.',
        tip: 'Em có thể cập nhật tên "Lớp tại trường" ngay trong hồ sơ để thầy cô dễ theo dõi.',
        targetAnchor: '#classroom',
      },
      {
        step: '02',
        title: 'Xem TKB Trung tâm & Nhập TKB ở trường',
        summary: 'Tab Xanh dương là lịch học tại Nhân Trí; tab Xanh ngọc là nơi em tự nhập Tiết 1–5 Sáng/Chiều (T2–T7) ở trường.',
        tip: 'Nếu có tiết ở trường trùng giờ với ca trung tâm, hệ thống tự tô cảnh báo để em báo thầy cô đổi ca kịp thời.',
        targetAnchor: '#classroom',
      },
      {
        step: '03',
        title: 'Luyện đề kèm Bảng nháp & Máy tính',
        summary: 'Mở Thư viện Đề; bật Bảng vẽ nháp & Máy tính 580VNX / 880BTG / 570VN+ / Vinacal 680EX+ ngay trong lúc làm bài.',
        tip: 'Đề thi tải về bản in hoặc PDF đều gắn sẵn Logo Nhân Trí rõ đẹp để ôn trên giấy.',
        targetAnchor: '#exams',
      },
      {
        step: '04',
        title: 'Xem điểm & Tải/Chia sẻ TKB cá nhân',
        summary: 'Xem bảng điểm từng môn, chụp gửi ảnh bài kiểm tra ở trường và tải TKB cá nhân dạng Word (.doc), PDF hoặc chia sẻ nhanh.',
        tip: 'Mọi cập nhật TKB ở trường và điểm kiểm tra đều tự hiển thị trên Cổng Phụ huynh cho ba mẹ xem.',
        targetAnchor: '#classroom',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Đăng nhập vào lớp và cập nhật hồ sơ cá nhân',
        instruction:
          'Mở chế độ "Giáo viên & Học sinh", nhập Mã Học sinh cùng 4 số cuối SĐT phụ huynh. Chạm vào khung ảnh đại diện để chọn hình có sẵn hoặc tải ảnh từ máy tính / Google Drive.',
        example: 'Mẹo: Quét mã QR trên thẻ học sinh cũng mở thẳng hồ sơ học tập của em.',
        ctaLabel: 'Mở Cổng Vào lớp',
        targetAnchor: '#classroom',
      },
      {
        number: 'Bước 2',
        title: 'Nhập Thời khóa biểu Chính khóa ở trường',
        instruction:
          'Trong khu vực Thời khóa biểu cá nhân, bấm sang tab "TKB Chính khóa trường" (màu xanh ngọc), chạm từng ô Tiết 1–5 (Sáng/Chiều) để điền môn học ở trường rồi bấm Lưu.',
        example: 'Nếu có ca trùng giờ với lớp Nhân Trí, cảnh báo màu cam sẽ hiện ngay để ba mẹ và thầy cô cùng biết.',
        ctaLabel: 'Mở Thời khóa biểu',
        targetAnchor: '#classroom',
      },
      {
        number: 'Bước 3',
        title: 'Luyện đề thi thử hoặc tải TKB cá nhân (.doc / PDF)',
        instruction:
          'Dùng thanh công cụ phía trên TKB để tải file Word (.doc), in/lưu PDF hoặc gửi link chia sẻ cho gia đình. Khi ôn bài, mở Thư viện Đề để làm bài trực tiếp và xem đáp án ngay.',
        example: 'Kết quả làm đề trực tuyến tự động lưu vào Học bạ của em.',
        ctaLabel: 'Đi tới Thư viện Đề thi',
        targetAnchor: '#exams',
      },
    ],
    layer3Mastery: [
      {
        title: 'Xem gộp cả lịch trường lẫn lịch trung tâm trong 1 tuần',
        detail: 'Chuyển sang tab "Xem gộp toàn tuần" để thấy liền mạch từng ngày Thứ 2 đến Chủ nhật — không bao giờ quên ca học.',
      },
      {
        title: 'Chụp ảnh bài kiểm tra trên lớp để lưu học bạ',
        detail: 'Trong mục Xem điểm, bấm "Chụp ảnh bài thi" để lưu ảnh bài gốc và cập nhật điểm mới gửi ba mẹ cùng thầy cô.',
      },
    ],
    keywords: ['học sinh', 'mã học sinh', 'ảnh đại diện', 'tkb trường', 'chính khóa', 'đề thi', 'casio', 'xem điểm', 'tải word', 'pdf'],
  },

  PARENT: {
    id: 'fe-parent',
    badge: 'Cổng Phụ huynh',
    title: 'Theo dõi đồng thời TKB Trung tâm & TKB Chính khóa ở trường, Xem điểm, Ảnh bài thi & Học phí',
    subtitle:
      'Dành cho Quý Phụ huynh quản lý trọn vẹn lịch học tại Nhân Trí lẫn lịch chính khóa ở trường của một hoặc nhiều con trên cùng một màn hình dễ đọc.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Đăng nhập 1 lần → Thấy rõ cả lịch học Nhân Trí, lịch ở trường (có cảnh báo trùng giờ), điểm số và học phí VietQR.',
    layer1Flow: [
      {
        step: '01',
        title: 'Đăng nhập bằng SĐT hoặc Gmail',
        summary: 'Đăng nhập bằng SĐT đã đăng ký (kèm mã PIN/mã học sinh) hoặc Gmail phụ huynh.',
        tip: 'Gia đình có từ 2 con trở lên chỉ cần 1 tài khoản để chuyển nhanh giữa từng con.',
        targetAnchor: '#parent-portal',
      },
      {
        step: '02',
        title: 'Xem 3 chế độ TKB: Trung tâm · Trường · Gộp tuần',
        summary: 'Phân biệt màu rõ ràng: Xanh dương là lịch tại Nhân Trí (Bộ môn & Trả bài), Xanh ngọc là lịch Chính khóa ở trường của con.',
        tip: 'Phụ huynh có thể tải file Word (.doc), in PDF có Logo Nhân Trí hoặc chia sẻ link TKB cho ông bà/người đưa đón.',
        targetAnchor: '#parent-portal',
      },
      {
        step: '03',
        title: 'Xem điểm, Nhận xét & Ảnh bài kiểm tra gốc',
        summary: 'Theo dõi điểm 15p/1 tiết/thi thử theo từng môn, biểu đồ tiến bộ và xem lại ảnh bài kiểm tra đã lưu của con.',
        tip: 'Phụ huynh cũng có thể đổi ảnh đại diện hoặc cập nhật giúp con tên lớp và TKB ở trường.',
        targetAnchor: '#parent-portal',
      },
      {
        step: '04',
        title: 'Tra cứu Học phí & Quét VietQR minh bạch',
        summary: 'Xem rõ từng khoản học phí, bán trú, đưa rước, chiết khấu anh em ruột và biên lai điện tử.',
        tip: 'Cần hỗ trợ nhanh về lịch học hay học phí, bấm gọi hoặc nhắn Zalo Cô Mẫn: 0383 884 575.',
        targetAnchor: '#parent-portal',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Chuyển sang chế độ "Phụ huynh" và đăng nhập',
        instruction:
          'Bấm nút "Phụ huynh" trên thanh chế độ, nhập SĐT Zalo phụ huynh cùng mã xác thực (hoặc đăng nhập Gmail). Nếu có nhiều con, chọn tên từng con ở thanh chuyển nhanh.',
        example: 'Phụ huynh có thể bấm vào ảnh đại diện của con để cập nhật hình ảnh rõ đẹp ngay trên điện thoại.',
        ctaLabel: 'Mở Cổng Phụ huynh',
        targetAnchor: '#parent-portal',
      },
      {
        number: 'Bước 2',
        title: 'Đối chiếu TKB Trung tâm và TKB Chính khóa tại trường',
        instruction:
          'Bấm chuyển giữa 3 tab: "TKB Trung tâm", "TKB Chính khóa trường" và "Xem gộp toàn tuần". Nếu có cảnh báo trùng giờ màu cam, nhắn Zalo Cô Mẫn để trung tâm xếp ca bù phù hợp.',
        example: 'Bấm "Tải .doc", "In / PDF" hoặc "Chia sẻ" ngay thanh công cụ TKB để lưu lịch đưa đón con trong tuần.',
      },
      {
        number: 'Bước 3',
        title: 'Xem điểm mới nhất và đóng học phí qua mã VietQR',
        instruction:
          'Mở mục "Xem điểm" để lọc theo môn học và xem ảnh bài kiểm tra đã lưu. Ở mục Học phí, quét mã VietQR điền sẵn số tiền và nội dung chuyển khoản chuẩn.',
        example: 'Mọi phiếu điểm, thời khóa biểu và biên lai tải về đều gắn Logo & dấu bản quyền Trung Tâm Nhân Trí.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Chia sẻ lịch đưa đón an toàn cho người thân',
        detail: 'Liên kết chia sẻ TKB chỉ hiển thị lịch học, tự động ẩn số điện thoại, mã PIN và thông tin học phí của gia đình.',
      },
      {
        title: 'Bật nhắc lịch trước giờ học 10 phút',
        detail: 'Bấm biểu tượng chuông nhắc lịch để chọn nhận nhắc trên điện thoại hoặc Zalo trước mỗi ca học của con.',
      },
    ],
    keywords: ['phụ huynh', 'thời khóa biểu', 'tkb trường', 'chính khóa', 'xem điểm', 'học phí', 'vietqr', 'tải word', 'pdf', 'cô mẫn'],
  },

  TEACHER: {
    id: 'fe-teacher',
    badge: 'Giáo viên Bộ môn & Giáo viên Trả kiểm bài',
    title: 'Xem TKB cá nhân, tải Word/PDF/Ảnh, chia sẻ lịch, báo ca rảnh/bận & xin nghỉ ca',
    subtitle:
      'Hướng dẫn nhanh cho cả Giáo viên Bộ môn và Giáo viên Kiểm trả bài: xem lịch mới nhất từng ca, xuất bản in có Logo Nhân Trí, nhập điểm nhanh và chủ động báo lịch rảnh/xin nghỉ.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Đăng nhập là thấy ngay lịch dạy tuần này, tải .doc/PDF/Ảnh trong 1 chạm và nhận thông báo ngay khi lịch thay đổi.',
    layer1Flow: [
      {
        step: '01',
        title: 'Xem TKB cá nhân (Bộ môn & Trả kiểm bài)',
        summary: 'Mở mục "Lịch & Hồ sơ của tôi" để thấy đủ các ca dạy trong tuần, phòng học, lớp và nhóm học sinh phụ trách.',
        tip: 'Bấm tải file Word (.doc), in/lưu PDF có Logo Nhân Trí hoặc lưu ảnh PNG về điện thoại.',
      },
      {
        step: '02',
        title: 'Bật Chuông báo thay đổi lịch',
        summary: 'Khi trung tâm đổi phòng, đổi ca hoặc xếp dạy thay, chuông báo kêu nhẹ kèm bảng so sánh Trước → Sau rõ ràng.',
        tip: 'Sau khi xem xong, bấm "Đã xem & xác nhận lịch mới" để hoàn tất.',
      },
      {
        step: '03',
        title: 'Nhập điểm & Gửi tài liệu lớp học',
        summary: 'Dùng nút "Chụp bài & Nhập nhanh" để nhập điểm từ ảnh chụp bảng điểm, bảng Excel hoặc dán danh sách trong vài giây.',
        tip: 'Điểm nhập xong tự động hiển thị trên Học bạ học sinh và Cổng Phụ huynh.',
      },
      {
        step: '04',
        title: 'Cập nhật Ca rảnh/bận & Xin nghỉ ca',
        summary: 'Đánh dấu khung giờ rảnh/bận hàng tuần hoặc gửi đơn xin nghỉ ca có lý do để trung tâm kịp bố trí giáo viên thay.',
        tip: 'Áp dụng thuận tiện cho cả Giáo viên Bộ môn và Giáo viên Trả kiểm bài.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Tải hoặc chia sẻ Thời khóa biểu cá nhân',
        instruction:
          'Ngay phía trên bảng lịch cá nhân, chọn "Tải .doc", "In / PDF" hoặc "Chia sẻ" (sao chép link, mẫu tin Zalo hoặc nút Share trên điện thoại).',
        example: 'Bản in và file PDF tự động gắn Logo tròn NT ở đầu trang và watermark ẩn mờ nền chuyên nghiệp.',
      },
      {
        number: 'Bước 2',
        title: 'Bật Chuông báo thay đổi lịch và kiểm tra thay đổi',
        instruction:
          'Bật công tắc "Chuông báo thay đổi TKB" để nhận thông báo sớm khi có điều chỉnh phòng học hoặc lịch dạy thay.',
        example: 'Ví dụ: "T4 Chiều Ca 1 · Lớp 7A1 (Vật Lý): Phòng 2 → Phòng 4" → Bấm "Đã xem" sau khi ghi nhận.',
      },
      {
        number: 'Bước 3',
        title: 'Gửi đơn xin nghỉ ca trực tiếp ngay trên ô lịch',
        instruction:
          'Khi có việc đột xuất, bấm nút "Xin nghỉ ca này" ngay trên ô lịch tương ứng, nhập lý do ngắn gọn và gửi.',
        example: 'Học vụ sẽ nhận thông báo ngay để sắp xếp giáo viên thay thế kịp thời.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Giáo viên Bộ môn dạy nhiều môn',
        detail: 'Mỗi ô ca dạy ghi rõ tên môn cụ thể của lớp đó để thầy/cô chuẩn bị đúng giáo án.',
      },
      {
        title: 'Giáo viên Trả kiểm bài theo nhóm nhỏ 6–7 HS',
        detail: 'Mỗi ca ghi rõ Nhóm 1/2/3 và danh sách học sinh cần dò bài, không bao giờ trùng giờ học Bộ môn của lớp.',
      },
    ],
    keywords: ['giáo viên', 'bộ môn', 'trả bài', 'chuông báo', 'tải word', 'pdf', 'zalo', 'xin nghỉ', 'ca rảnh', 'nhập điểm'],
  },
};

export function mapFrontendModeToManualPersona(
  mode: FrontendMode,
  userRole?: string,
): FrontendManualPersona {
  if (userRole === 'TEACHER') return 'TEACHER';
  if (userRole === 'PARENT' || mode === 'PARENT') return 'PARENT';
  if (userRole === 'STUDENT') return 'STUDENT';
  if (mode === 'TEACHER_STUDENT') return 'STUDENT';
  return 'NEW_CUSTOMER';
}

// ============================================================
// 2. BACKEND ADMIN ZPD MANUALS (GENERAL HANDBOOK + ALL 12 SCREENS)
// ============================================================

export const BACKEND_ZPD_MANUALS: Record<string, ZpdManualChapter> = {
  general: {
    id: 'general',
    badge: 'Cẩm nang Tổng quan Hệ thống · Bản chuẩn mới nhất',
    title: 'Bản đồ vận hành toàn diện Nhân Trí CMS (3 Nhóm Menu · 2 TKB · 2 Nhóm GV · Khối 1–12)',
    subtitle:
      'Tài liệu xương sống dành cho SuperAdmin, Admin và Quản lý học vụ: nắm trọn kiến trúc menu gộp gọn, thanh Nhập liệu nhanh 1 chạm, bật/tắt cấp học, 2 nhóm giáo viên và 2 bảng Thời khóa biểu Chính – Phụ.',
    readMinutes: '4 phút đọc',
    zpdPromise: 'Đọc 1 lần nắm toàn bộ luồng vận hành từ A→Z: Nhập HS/GV siêu tốc → Xếp TKB Chính & Chia 3 nhóm TKB Phụ → Chấm điểm, Điểm danh & Thu học phí.',
    layer1Flow: [
      {
        step: '01',
        title: '3 Nhóm Menu gộp + Nút "+ Nhập liệu nhanh"',
        summary: 'Toàn bộ 12 phân hệ được gom gọn vào 3 nhóm lớn (6–7 mục chính), chuyển tab con ngay đầu trang & bấm "+ Nhập liệu nhanh" từ bất kỳ đâu.',
        tip: 'Không còn cảnh 12 mục rời rạc che khuất màn hình; trên tablet/điện thoại cũng hiện đủ gọn gàng.',
        targetTab: 'overview',
      },
      {
        step: '02',
        title: 'Bật/Tắt hiển thị theo Cấp học (Khối 1–12)',
        summary: 'Thanh điều khiển cố định trên đầu CMS cho phép Công khai / Tạm ẩn 1 chạm Cấp 1 (Khối 1–5), Cấp 2 (Khối 6–9), Cấp 3 (Khối 10–12).',
        tip: 'Tắt cấp nào sẽ ẩn đồng bộ toàn bộ khóa học, đề thi, lịch học, tuyển sinh của các khối thuộc cấp đó — không xóa dữ liệu.',
        targetTab: 'system',
      },
      {
        step: '03',
        title: '2 Nhóm Giáo viên & Danh mục Môn linh hoạt',
        summary: 'Nhóm 1: GV Bộ môn (bảng check chọn nhiều môn + thêm môn mới ngay trong dropdown). Nhóm 2: GV Trả kiểm bài kèm sát nhóm 6–7 HS.',
        tip: 'Khi GV Bộ môn dạy nhiều môn, lúc xếp lịch TKB Chính sẽ tự bật ô chọn 1 môn cụ thể cho ca đó.',
        targetTab: 'teachers',
      },
      {
        step: '04',
        title: '2 TKB Trung tâm + TKB Chính khóa trường & 6 lớp chống trùng',
        summary: 'TKB Chính (Xanh dương · GV Bộ môn), TKB Phụ (Xanh ngọc · Trả bài 6–7 HS) và Tab TKB Chính khóa trường do HS tự nhập để đối chiếu trùng giờ.',
        tip: 'Mọi tài liệu, đề thi và TKB in ra đều tự gắn Logo NT ở đầu trang và watermark ẩn mờ nền.',
        targetTab: 'timetable',
      },
    ],
    dataflowTrail: [
      { from: 'Cấu hình Danh mục Lớp TT', to: 'Hồ sơ Học sinh', syncNote: 'Hiển thị dropdown chọn Lớp tại trung tâm, tách biệt Lớp tại trường' },
      { from: 'Học sinh / Phụ huynh Frontend', to: 'TKB Chính khóa HS (Backend)', syncNote: 'Tự đồng bộ tiết học ở trường + cờ cảnh báo trùng giờ trung tâm' },
      { from: 'TKB · Điểm số · Học phí (CMS)', to: 'Cloudflare D1 + KV + R2', syncNote: 'Vận hành dữ liệu chính thức 100%, 0% mockdata, CRUD đồng bộ 2 chiều' },
    ],
    troubleshooting: [
      {
        issue: 'Thêm học sinh mới nhưng chưa thấy tên lớp trung tâm trong dropdown?',
        fix: 'Vào Học sinh & Điểm danh → bấm "Cấu hình Lớp TT" để thêm tên lớp, khối và phòng mặc định.',
      },
      {
        issue: 'Cần đổi số Zalo/Hotline liên hệ trên toàn website (hiện là Cô Mẫn: 0383 884 575)?',
        fix: 'Vào Cấu hình CMS → cập nhật trường Hotline/Zalo và Link Zalo → toàn bộ Frontend, Footer và bản in PDF tự đổi theo.',
      },
    ],
    layer2Steps: [
      {
        number: 'Quy trình 1',
        title: 'Thiết lập nhanh đầu năm / đầu tháng (5 phút)',
        instruction:
          'Bật các Cấp học đang mở lớp trên thanh Cấp 1–2–3 ở đầu trang → Bấm "+ Nhập liệu nhanh" → Thêm hoặc Nhập Excel danh sách Giáo viên (chọn đúng Nhóm 1 Bộ môn kèm bảng check môn, hoặc Nhóm 2 Trả kiểm bài) → Nhập danh sách Học sinh để tự sinh mã NT26 + Thẻ QR.',
        example: 'Mẹo: Bấm "+ Nhập liệu nhanh" màu xanh lá góc trên phải từ bất kỳ màn hình nào để tạo mới hoặc nhập Excel/Ảnh/AI ngay lập tức.',
        ctaLabel: 'Mở Hồ sơ Học sinh & Giáo viên',
        targetTab: 'students',
      },
      {
        number: 'Quy trình 2',
        title: 'Lên 2 Thời khóa biểu chuẩn không bao giờ xung đột',
        instruction:
          'Vào "Thời khóa biểu (Chính & Phụ)": Bước A xếp ca chuyên môn trên "TKB Chính · GV Bộ môn" (nếu GV dạy nhiều môn, chọn rõ 1 môn cho ca đó). Bước B chuyển sang "TKB Phụ · Trả kiểm bài" (màu xanh ngọc bích) và bấm "Chia nhóm Trả kiểm bài" — hệ thống tự tách lớp ~20 HS thành 3 nhóm 6–7 HS, gán 3 GV Trả bài khác nhau ở 3 phòng trống.',
        example: 'Ô nào lớp đã có lịch GV Bộ môn sẽ hiện thẻ khóa màu xanh dương trên TKB Phụ để tránh xếp nhầm trùng giờ học sinh.',
        ctaLabel: 'Mở Thời khóa biểu (Chính & Phụ)',
        targetTab: 'timetable',
      },
      {
        number: 'Quy trình 3',
        title: 'Vận hành hàng ngày: Điểm danh → Điểm AI → Sổ Liên Lạc → Học phí',
        instruction:
          'Đầu giờ quét QR điểm danh trong cụm "Học sinh & Giáo viên" → Sau kiểm tra nhập điểm/quét ảnh AI trong cụm "Học tập & Khảo thí" → Cuối tuần xuất Sổ Liên Lạc Điện Tử gửi Zalo trong "Tổng quan & Điều hành" → Đối soát công nợ VietQR ở "Học phí & Công nợ".',
        example: 'Mỗi ngày mở "Tổng quan & Điều hành" là thấy ngay số đơn GV xin nghỉ, số ca sắp vào lớp và phiếu tư vấn đang mở.',
        ctaLabel: 'Về Tổng quan & Điều hành',
        targetTab: 'overview',
      },
    ],
    layer3Mastery: [
      {
        title: 'Sơ đồ 3 Nhóm Menu gộp trong Backend CMS',
        detail: 'Nhóm 1 · Điều hành & Lịch học (Tổng quan · Sổ Liên Lạc · Cổng GV | Thời khóa biểu Chính & Phụ) → Nhóm 2 · Hồ sơ & Đào tạo (Học sinh & Giáo viên | Học bạ AI & Đề chuẩn) → Nhóm 3 · Tài chính & Quản trị (Học phí & Công nợ | Truyền thông · Cấu hình CMS · Hỗ trợ 24/7).',
      },
      {
        title: '6 lớp chống xung đột cứng của Động cơ Thời khóa biểu',
        detail: '(1) Trùng GV cùng ca; (2) Trùng Phòng cùng ca; (3) Vi phạm ca bận GV; (4) Trùng đơn nghỉ phép GV; (5) Quá sức chứa phòng / lệch cơ sở; (6) Loại trừ cứng 2 chiều: Lớp đã học GV Bộ môn ca nào thì KHÔNG học Trả kiểm bài ca đó và ngược lại.',
      },
      {
        title: 'Đồng bộ thời gian thực & Toàn vẹn dữ liệu 1 chạm',
        detail: 'Mọi sửa đổi tên GV, đổi tên phòng, thêm môn học mới hay tắt/mở cấp học đều đồng bộ xuyên suốt Backend ↔ Frontend ↔ Bản in PDF. Hàng tuần nên chạy "Quét toàn vẹn" trong Cấu hình CMS.',
      },
    ],
    keywords: [
      'tổng quan hệ thống',
      'cẩm nang chung',
      'menu gộp',
      'nhập liệu nhanh',
      'cấp 1',
      'khối 1',
      'khối 2',
      '2 nhóm giáo viên',
      'tkb chính',
      'tkb phụ',
      'trả kiểm bài',
      '6 lớp',
      'loại trừ 2 chiều',
    ],
  },

  overview: {
    id: 'overview',
    badge: 'Nhóm 1 · Điều hành & Lịch học',
    title: 'Tổng quan & Phân tích Điều hành',
    subtitle: 'Bức tranh toàn cảnh sĩ số (Khối 1–12), doanh thu, đơn nghỉ phép giáo viên và điểm nóng cần xử lý ngay trong ngày.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Mở trang mỗi sáng → Trong 30 giây biết ngay ca nào sắp vào lớp, GV nào xin nghỉ, công nợ đến hạn và bật nhanh "+ Nhập liệu nhanh".',
    layer1Flow: [
      {
        step: '01',
        title: 'Đọc 4 chỉ số vận hành cốt lõi',
        summary: 'Theo dõi tổng học sinh đang học, tổng ca tuần (Chính + Phụ), tỷ lệ chuyên cần và doanh thu đã thu/công nợ.',
        tip: 'Số liệu tự động tính theo các Cấp học đang bật công khai và dữ liệu thật thời gian thực.',
      },
      {
        step: '02',
        title: 'Chuyển nhanh sang Sổ Liên Lạc & Cổng GV ngay thanh trên',
        summary: 'Trong cùng cụm "Tổng quan & Điều hành", bấm tab con phía trên để chuyển sang Sổ Liên Lạc & Tự động hóa hoặc Không gian Giáo viên.',
        tip: 'Không cần cuộn tìm trong menu trái dài dòng.',
        targetTab: 'operations',
      },
      {
        step: '03',
        title: 'Điều phối & Nhập liệu 1 chạm',
        summary: 'Dùng nút xanh "+ Nhập liệu nhanh" trên thanh tiêu đề để thêm HS, thêm GV, xếp ca TKB Chính hoặc chia 3 nhóm Trả bài tức thì.',
        tip: 'Mọi thẻ cảnh báo đều có nút nhảy thẳng tới đúng lớp/học sinh cần xử lý.',
        targetTab: 'timetable',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Kiểm tra Thanh Hiển thị Cấp học (Cấp 1 · Cấp 2 · Cấp 3) và Chuông báo',
        instruction: 'Xác nhận các cấp học đang công khai trên thanh ngay dưới header (VD: Cấp 1 Khối 1–5, Cấp 2 Khối 6–9, Cấp 3 Khối 10–12) và mở Chuông góc phải để kiểm tra đơn xin nghỉ GV.',
        example: 'Ví dụ: Thấy thông báo "Cô Thảo báo nghỉ T4 Chiều Ca 1" → bấm sang Thời khóa biểu xử lý dạy thay trong 10 giây.',
        ctaLabel: 'Mở Thời khóa biểu',
        targetTab: 'timetable',
      },
      {
        number: 'Bước 2',
        title: 'Dùng nút "+ Nhập liệu nhanh" cho mọi tác vụ tạo mới trong ngày',
        instruction: 'Bấm "+ Nhập liệu nhanh" (màu xanh lá trên thanh tiêu đề) để mở thẳng form Thêm HS, Thêm GV, Xếp ca TKB Chính, Chia 3 nhóm Trả bài hoặc Nhập hàng loạt Excel/Ảnh/AI.',
        example: 'Phụ huynh mới tới đăng ký → bấm "+ Nhập liệu nhanh" → "+ Thêm Học sinh mới" mà không phải chuyển nhiều màn hình.',
        ctaLabel: 'Mở Hồ sơ Học sinh',
        targetTab: 'students',
      },
      {
        number: 'Bước 3',
        title: 'Kiểm tra điểm danh đầu giờ & phiên làm việc an toàn',
        instruction: 'Bấm "Điểm danh lớp này" trên thẻ ca sắp học để tự lọc đúng lớp. Nếu phiên hết hạn, hệ thống tự khôi phục hoặc cho đăng nhập lại tại chỗ không mất dữ liệu đang gõ.',
        example: 'Tiết kiệm thời gian lọc lớp thủ công cho giáo vụ mỗi đầu ca.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Cấu trúc 3 nhóm menu gộp siêu gọn',
        detail: '1. Điều hành & Lịch học (Tổng quan/Sổ Liên Lạc · TKB Chính & Phụ) → 2. Hồ sơ & Đào tạo (HS & GV · Học bạ & Đề chuẩn) → 3. Tài chính & Quản trị (Học phí · Truyền thông/Cấu hình/Hỗ trợ).',
      },
      {
        title: 'Ngăn kéo Xem/Sửa nhanh bên phải trên mọi bảng',
        detail: 'Bấm vào tên bất kỳ Giáo viên hoặc Học sinh nào để sửa nhanh, xem lịch liên quan và chuyển tab tự lọc chỉ với 1 chạm.',
      },
    ],
    keywords: ['tổng quan', 'dashboard', 'menu', 'nhập liệu nhanh', 'điều hành', 'cấp học', 'phiên đăng nhập'],
  },

  operations: {
    id: 'operations',
    badge: 'Nhóm 1 · Điều hành & Lịch học',
    title: 'Sổ Liên Lạc Điện Tử, Báo cáo Tiến độ & Tự động hóa',
    subtitle: 'Tạo và gửi Sổ Liên Lạc tuần/tháng có link tra cứu riêng cho từng gia đình, quản lý quy trình gửi Zalo tự động và theo dõi lịch sử vận hành.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Tổng hợp tự động chuyên cần + điểm số + nhận xét → Xuất link Sổ Liên Lạc điện tử gửi Zalo phụ huynh chỉ trong 10 giây.',
    layer1Flow: [
      {
        step: '01',
        title: 'Tổng hợp Sổ Liên Lạc định kỳ theo Học sinh / Lớp',
        summary: 'Hệ thống tự kéo dữ liệu điểm danh, điểm kiểm tra mới nhất và nhận xét giáo viên vào từng phiếu báo cáo.',
        tip: 'Không phải copy-paste thủ công từ nhiều bảng khác nhau.',
      },
      {
        step: '02',
        title: 'Phát hành Link tra cứu riêng (?report=...)',
        summary: 'Mỗi phiếu Sổ Liên Lạc sinh một liên kết bảo mật riêng để gửi trực tiếp vào Zalo gia đình.',
        tip: 'Phụ huynh mở trên điện thoại thấy rõ biểu đồ tiến bộ, lịch học và lời nhắn thầy cô.',
      },
      {
        step: '03',
        title: 'Theo dõi Tự động hóa & Nhắc việc định kỳ',
        summary: 'Kiểm soát nhật ký gửi nhắc học phí, nhắc lịch trước 10 phút và cảnh báo học sinh nghỉ nhiều buổi.',
        tip: 'Giúp học vụ không bỏ sót bất kỳ gia đình nào cần chăm sóc kịp thời.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Chọn lớp hoặc học sinh cần lập Sổ Liên Lạc',
        instruction: 'Lọc theo lớp hoặc tìm tên học sinh, kiểm tra lại phần điểm số & chuyên cần hệ thống vừa tổng hợp và bổ sung lời nhận xét riêng của giáo viên.',
        example: 'Ví dụ: Nhận xét "Em tiến bộ rõ phần hình học lớp 7, cần duy trì đều 2 buổi Trả kiểm bài mỗi tuần".',
      },
      {
        number: 'Bước 2',
        title: 'Lưu & Sao chép tin nhắn Zalo kèm Link Sổ Liên Lạc',
        instruction: 'Bấm "Tạo / Xuất bản Sổ Liên Lạc", sau đó bấm "Sao chép mẫu gửi Zalo" để dán gửi ngay cho phụ huynh.',
        example: 'Phụ huynh bấm vào link là xem được bản Sổ Liên Lạc điện tử gắn Logo Trung Tâm Nhân Trí.',
      },
      {
        number: 'Bước 3',
        title: 'Kiểm tra danh sách đã xem & phản hồi phụ huynh',
        instruction: 'Theo dõi trạng thái đã phát hành và kết hợp chuyển sang "Học bạ & Điểm AI" nếu cần bổ sung điểm kiểm tra mới.',
        example: 'Gom chung lịch sử chăm sóc học sinh theo từng tuần/tháng.',
        ctaLabel: 'Mở Học bạ & Điểm AI',
        targetTab: 'scores',
      },
    ],
    layer3Mastery: [
      {
        title: 'Đồng bộ với Bộ lọc Cấp học Công khai / Tạm ẩn',
        detail: 'Sổ Liên Lạc chỉ ưu tiên các lớp thuộc cấp học đang hoạt động giúp danh sách luôn gọn sạch.',
      },
      {
        title: 'Kết hợp Sổ Liên Lạc + Biên lai Điện tử',
        detail: 'Cuối tháng gửi kèm link Sổ Liên Lạc và Phiếu học phí VietQR giúp phụ huynh thấy rõ giá trị học tập và đóng phí đúng hạn.',
      },
    ],
    keywords: ['sổ liên lạc', 'báo cáo', 'zalo', 'tự động hóa', 'tiến độ', 'phụ huynh', 'operations'],
  },

  'teacher-portal': {
    id: 'teacher-portal',
    badge: 'Nhóm 1 · Điều hành & Lịch học (Cổng Giáo viên)',
    title: 'Không gian Giáo viên (Bộ môn & Trả kiểm bài)',
    subtitle: 'Trung tâm tác nghiệp dành riêng cho cả Nhóm 1 (GV Bộ môn) và Nhóm 2 (GV Trả kiểm bài): xem lịch TKB Chính/Phụ, bật chuông báo, xuất ảnh PNG/PDF và xin nghỉ ca.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Nắm ngay lịch mới nhất + môn/nhóm từng ca → Xuất ảnh/PDF/Zalo → Chủ động báo rảnh/bận & xin nghỉ ca.',
    layer1Flow: [
      {
        step: '01',
        title: 'Xem TKB cá nhân & Chi tiết Môn/Nhóm',
        summary: 'Theo dõi mốc giờ cập nhật mới nhất, môn giảng dạy cụ thể (với GV Bộ môn dạy nhiều môn) hoặc danh sách 6–7 HS của nhóm Trả kiểm bài.',
        tip: 'Bấm "Đã xem" sau khi đối chiếu bảng thay đổi Cũ → Mới.',
      },
      {
        step: '02',
        title: 'Xuất Ảnh PNG / PDF / Chia sẻ Zalo & Email',
        summary: 'Tải ảnh PNG 2x sắc nét lưu vào điện thoại hoặc gửi lịch trực tiếp vào Zalo cá nhân.',
        tip: 'Tài liệu PDF luôn gắn Logo & Watermark chính thức của Trung Tâm Nhân Trí.',
      },
      {
        step: '03',
        title: 'Tự chuẩn hóa Hồ sơ cá nhân',
        summary: 'Sửa ngay SĐT, Email, Họ tên, Học vị hoặc Môn dạy nếu nhập nhầm — hệ thống tự ghi log Cũ → Mới báo Admin.',
        tip: 'Tên hiển thị mới tự đồng bộ sang cả TKB Chính và TKB Phụ.',
      },
      {
        step: '04',
        title: 'Lịch rảnh/bận & Đơn xin nghỉ ca',
        summary: 'Cập nhật ma trận ca rảnh/bận trong tuần hoặc gửi đơn xin nghỉ ca có lý do để Admin bố trí người thay.',
        tip: 'Admin sẽ nhận gợi ý GV dạy thay lọc đủ 6 lớp chống trùng ngay lập tức.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Bật Chuông báo thay đổi TKB ở góc trên',
        instruction: 'Bật công tắc Chuông báo và chấp nhận quyền Thông báo trình duyệt để nghe tiếng chuông nhẹ mỗi khi TKB thay đổi ảnh hưởng tới ca của mình.',
        example: 'Nếu Admin đổi phòng từ P2 sang P4 hoặc đổi nhóm Trả bài, bảng đối chiếu Cũ → Mới sẽ nổi lên ngay đầu trang.',
      },
      {
        number: 'Bước 2',
        title: 'Tải ảnh PNG về điện thoại để xem ngoại tuyến',
        instruction: 'Bấm nút "Tải ảnh PNG" để lưu lịch tuần 2x Retina về máy, hoặc bấm "Chia sẻ Zalo / Email".',
        example: 'Tiện kiểm tra nhanh phòng dạy & danh sách nhóm học sinh ngay khi tới lớp.',
      },
      {
        number: 'Bước 3',
        title: 'Xin nghỉ đột xuất 1 ca ngay từ ô lịch',
        instruction: 'Bấm nút "Xin nghỉ ca này" trên ô lịch tương ứng, ghi lý do ngắn gọn (VD: "Bận coi thi trên trường") và bấm Gửi đơn.',
        example: 'Hệ thống tự tính lớp/nhóm bị ảnh hưởng và gửi thông báo khẩn cho Quản lý xử lý ngay.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Phân biệt Ma trận Rảnh/Bận và Đơn xin nghỉ đột xuất',
        detail: 'Ma trận Rảnh/Bận dùng để khai báo khung giờ cố định hàng tuần; còn khi đã có ca xếp sẵn nhưng bận đột xuất, hãy gửi "Đơn xin nghỉ ca" để trung tâm xử lý dạy thay hoặc báo phụ huynh.',
      },
    ],
    keywords: ['giáo viên', 'bộ môn', 'trả bài', 'chuông báo', 'xin nghỉ', 'tải ảnh', 'png', 'hồ sơ', 'ca rảnh'],
  },

  timetable: {
    id: 'timetable',
    badge: 'Nhóm 1 · Điều hành & Lịch học',
    title: 'Thời khóa biểu Chính (GV Bộ môn) & Phụ (Trả kiểm bài · 3 nhóm) — 6 lớp chống trùng',
    subtitle: 'Tách bạch 2 bảng Thời khóa biểu độc lập nhưng liên kết loại trừ 2 chiều: TKB Chính xanh dương cho GV Bộ môn (chọn rõ 1 môn nếu GV dạy nhiều môn) và TKB Phụ xanh ngọc bích cho GV Trả kiểm bài (6–7 HS/nhóm).',
    readMinutes: '3 phút đọc',
    zpdPromise: 'Xếp lịch Bộ môn & chia 3 nhóm Trả kiểm bài không bao giờ trùng giờ học sinh, trùng GV hay trùng phòng.',
    layer1Flow: [
      {
        step: '01',
        title: 'TKB Chính (Xanh dương · GV Bộ môn)',
        summary: 'Lên lịch Toán, Lý, Hóa, Anh, Văn, Sinh... với Nhóm 1 (GV Bộ môn). Nếu GV dạy nhiều môn, ô Môn học tự hiển thị chọn 1 môn cụ thể cho ca đó.',
        tip: 'Kéo-thả hoán đổi ca 2 chiều, nhân bản sang T2–T4–T6, hoặc thêm môn mới ngay trong dropdown.',
      },
      {
        step: '02',
        title: 'TKB Phụ (Xanh ngọc bích · Trả kiểm bài)',
        summary: 'Bảng riêng màu xanh ngọc bích cho Nhóm 2 (GV Trả kiểm bài). Bấm "Chia nhóm Trả kiểm bài" để tách lớp ~20 HS thành 3 nhóm (6–7 HS/nhóm), mỗi nhóm 1 GV riêng.',
        tip: 'Có thể xem & chỉnh danh sách học sinh cụ thể từng nhóm ngay trong modal chia nhóm.',
      },
      {
        step: '03',
        title: 'Ràng buộc cứng 6 lớp (Loại trừ 2 chiều)',
        summary: 'Trong cùng 1 ca, nếu lớp đã học GV Bộ môn trên TKB Chính thì hệ thống KHÓA không cho xếp Trả kiểm bài trên TKB Phụ — và ngược lại.',
        tip: 'Trên TKB Phụ hiện sẵn thẻ khóa lớp đã bận học Bộ môn; trên TKB Chính hiện cảnh báo lớp đang có nhóm Trả bài.',
      },
      {
        step: '04',
        title: 'Xếp TKB Tự động, Nhập Excel/Ảnh AI & Dạy thay',
        summary: 'Dùng Trợ lý Xếp TKB Tự động, nhập Excel/Ảnh, xuất PDF cá nhân hóa (từng GV/HS/anh em ruột) và duyệt đơn xin nghỉ GV 1 chạm.',
        tip: 'Mọi thay đổi TKB tự tăng phiên bản và bật chuông báo Cũ → Mới tới giáo viên liên quan.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Xếp ca trên TKB Chính khi GV Bộ môn dạy nhiều môn',
        instruction:
          'Mở tab "TKB Chính · GV Bộ môn", bấm "+ Thêm ca học" (hoặc kéo-thả). Chọn Giáo viên Bộ môn → nếu thầy/cô dạy từ 2 môn trở lên (VD: Toán & Vật Lý), chọn chính xác 1 môn cho ca này ở ô Môn học ngay bên dưới (hoặc bấm "+ Thêm môn mới" nếu chưa có).',
        example: 'Ví dụ: Thầy Minh dạy cả Toán & Lý → Ca T2 Chiều chọn môn Toán (Lớp 7A1), Ca T4 Chiều chọn môn Vật Lý (Lớp 8A1).',
      },
      {
        number: 'Bước 2',
        title: 'Chia 3 nhóm Trả kiểm bài (6–7 HS/nhóm) trên TKB Phụ chỉ với 1 chạm',
        instruction:
          'Chuyển sang tab "TKB Phụ · Trả kiểm bài" (giao diện xanh ngọc bích) → bấm "+ Chia nhóm Trả kiểm bài". Chọn Lớp (~20 HS) và Ca trống (không có lịch Bộ môn) → hệ thống tự đề xuất 3 nhóm (7+7+6 HS) và ghép sẵn 3 GV Trả kiểm bài + 3 phòng trống khác nhau → bấm Lưu.',
        example: 'Lớp 7A1 (20 HS) học Bộ môn T2-T4-T6 → xếp TKB Phụ vào T3-T5 Chiều Ca 1 với 3 nhóm: Nhóm 1 (7 HS · Cô Hương), Nhóm 2 (7 HS · Cô Lan), Nhóm 3 (6 HS · Thầy Tuấn).',
      },
      {
        number: 'Bước 3',
        title: 'Xử lý Đơn xin nghỉ GV & Nhập TKB thông minh',
        instruction:
          'Mở tab "Lịch rảnh & Báo nghỉ" để xem Top GV dạy thay (lọc đủ 6 lớp chống trùng) và gán thay bằng 1 chạm hoặc báo phụ huynh nghỉ buổi. Hoặc bấm "Nhập TKB Thông minh" để tải Excel/Ảnh/PDF.',
        example: 'Có thể bấm trực tiếp tên GV hoặc Lớp trên bất kỳ ô lịch nào để mở Ngăn kéo xem/sửa nhanh bên phải.',
      },
    ],
    layer3Mastery: [
      {
        title: '6 lớp kiểm duyệt chống xung đột cứng',
        detail: '(1) 1 GV tối đa 1 lớp/nhóm mỗi ca; (2) 1 Phòng tối đa 1 lớp/nhóm mỗi ca; (3) Cảnh báo ca GV đăng ký bận; (4) Cảnh báo GV có đơn nghỉ phép; (5) Kiểm tra sức chứa phòng & cơ sở CS1/CS2; (6) Loại trừ cứng 2 chiều TKB Chính ↔ TKB Phụ cho cùng một lớp trong cùng một ca.',
      },
      {
        title: 'Kiểm tra TKB Chính khóa tại trường & Cảnh báo trùng giờ',
        detail: 'Mở tab con "TKB Chính khóa HS" trong mục Thời khóa biểu để xem lịch học ở trường của từng em do HS/PH nhập lên; các tiết trùng khung giờ với ca trung tâm được đánh dấu nổi bật để điều phối sớm.',
      },
    ],
    dataflowTrail: [
      { from: 'TKB Chính & TKB Phụ', to: 'Cổng GV / HS / Phụ huynh', syncNote: 'Tự lọc TKB cá nhân (.doc / PDF / In / Chia sẻ) + chuông báo đổi lịch' },
      { from: 'TKB Chính khóa HS (Frontend)', to: 'Tab TKB Chính khóa HS (CMS)', syncNote: 'Tự đối chiếu giờ học trường vs giờ học trung tâm theo từng thứ' },
    ],
    troubleshooting: [
      {
        issue: 'Hệ thống chặn không cho xếp ca Trả kiểm bài cho lớp 7A1?',
        fix: 'Kiểm tra TKB Chính ở đúng thứ & ca đó: lớp 7A1 đang có ca GV Bộ môn nên khóa loại trừ 2 chiều tự động chặn để tránh trùng giờ học sinh.',
      },
      {
        issue: 'Học sinh báo trùng lịch trường với ca trung tâm?',
        fix: 'Mở tab "TKB Chính khóa HS" chọn đúng em đó để xem tiết trùng, sau đó điều chuyển sang ca trống hoặc ca bù tối.',
      },
    ],
    keywords: ['thời khóa biểu', 'tkb chính', 'tkb phụ', 'tkb chính khóa', 'trả kiểm bài', '3 nhóm', 'trùng giờ', 'dạy thay', 'phòng học'],
  },

  teachers: {
    id: 'teachers',
    badge: 'Nhóm 2 · Hồ sơ & Đào tạo',
    title: 'Quản lý Giáo viên (2 Nhóm: Bộ môn & Trả kiểm bài) & Danh mục Môn',
    subtitle: 'Tách bạch Nhóm 1 (GV Bộ môn với bảng check nhiều môn + thêm môn mới tại chỗ) và Nhóm 2 (GV Trả kiểm bài kèm nhóm 6–7 HS), nhập 1 dòng siêu tốc, sửa hàng loạt và in danh sách tùy biến.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Quản lý chuẩn 2 nhóm giáo viên & môn dạy → Tự liên thông mượt sang TKB Chính, TKB Phụ và bộ lọc dạy thay.',
    layer1Flow: [
      {
        step: '01',
        title: 'Phân tách rõ 2 Nhóm Giáo viên',
        summary: 'Nhóm 1: Giáo viên Bộ môn (phụ trách TKB Chính theo môn chuyên sâu). Nhóm 2: Giáo viên Trả kiểm bài (phụ trách TKB Phụ kèm nhóm 6–7 HS).',
        tip: 'Lọc 1 chạm theo từng nhóm và thấy ngay số ca Bộ môn vs số ca Trả bài đang phụ trách.',
      },
      {
        step: '02',
        title: 'Bảng check nhiều môn + Thêm môn học mới tại chỗ',
        summary: 'Mở dropdown trường Môn học để tick nhiều môn cho 1 GV Bộ môn (VD: Toán + Vật Lý) hoặc gõ thêm môn mới ngay trong dropdown.',
        tip: 'Môn mới lưu vào CSDL chung của trung tâm và xuất hiện ngay trên mọi bộ lọc & TKB.',
      },
      {
        step: '03',
        title: 'Nhập nhanh 1 dòng, Nhập Excel/Ảnh AI & In mẫu chuẩn',
        summary: 'Thêm nhanh 1 giáo viên ngay trên thanh 1 dòng, sửa hàng loạt nhiều GV cùng lúc, hoặc mở Xưởng Mẫu in A4 gắn Logo/Watermark.',
        tip: 'Đổi tên hoặc môn dạy trong Ngăn kéo phải tự đồng bộ lan truyền toàn TKB.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Chọn đúng Nhóm và tick nhiều môn cho GV Bộ môn',
        instruction: 'Khi thêm hoặc sửa Giáo viên, chọn "Nhóm 1: Giáo viên Bộ môn" → mở dropdown "Môn giảng dạy" → tick tất cả các môn thầy/cô phụ trách. Nếu thiếu môn (VD: Tin học, KHTN), nhập tên môn vào ô "+ Thêm môn học mới" ngay trong dropdown và bấm Thêm.',
        example: 'Khi GV có từ 2 môn trở lên, TKB Chính sẽ tự bật danh sách chọn 1 môn cụ thể cho từng ca dạy của GV đó.',
      },
      {
        number: 'Bước 2',
        title: 'Thêm nhanh giáo viên mới bằng thanh 1 dòng hoặc Nhập Excel',
        instruction: 'Dùng thanh "Thêm nhanh 1 dòng" ngay trên bảng để nhập Tên, Nhóm, Môn, Cơ sở, SĐT rồi bấm Enter; hoặc bấm "Nhập thông minh (Excel/Ảnh/PDF)" để tải cả danh sách giáo viên.',
        example: 'Có thể tick chọn nhiều giáo viên để đổi phòng ưu tiên hoặc cơ sở hàng loạt trong 1 bấm.',
      },
      {
        number: 'Bước 3',
        title: 'Liên kết chéo sang TKB Chính/Phụ & In danh sách nhân sự',
        instruction: 'Bấm biểu tượng Lịch trên dòng giáo viên để kiểm tra ngay lịch tuần của thầy/cô; bấm "In danh sách tùy biến" để chọn mẫu Đơn giản/Đầy đủ có thêm cột ký nhận.',
        example: 'Chuyển nhanh sang tab "Học sinh & Điểm danh" ngay thanh trên cùng trong cụm Hồ sơ & Đào tạo.',
        targetTab: 'timetable',
      },
    ],
    layer3Mastery: [
      {
        title: 'Chính xác hóa dữ liệu cho Động cơ TKB',
        detail: 'Khai báo đủ "Khối lớp dạy được (K1–K12)" và "Cơ sở (CS1/CS2)" cho từng giáo viên giúp Trợ lý Xếp TKB Tự động và gợi ý dạy thay đạt độ chính xác tối đa.',
      },
      {
        title: 'Theo dõi Nhật ký khi giáo viên tự chỉnh sửa thông tin',
        detail: 'Mọi thay đổi SĐT, Email, Học vị từ Cổng Giáo viên đều tự ghi log Cũ → Mới trong Chuông thông báo & Nhật ký Audit.',
      },
    ],
    keywords: ['giáo viên', 'bộ môn', 'trả kiểm bài', 'nhiều môn', 'thêm môn học', 'bảng check', 'nhân sự', 'mẫu in'],
  },

  students: {
    id: 'students',
    badge: 'Nhóm 2 · Hồ sơ & Đào tạo',
    title: 'Quản lý Học sinh (Khối 1–12), Mã NT26, Thẻ QR Động & Điểm danh',
    subtitle: 'Quản lý trọn vòng đời học sinh từ Lớp 1 đến Lớp 12: thêm nhanh 1 dòng, nhập đa chiều Excel/Ảnh/PDF, tự sinh mã NT26 + Thẻ QR động, quét camera điểm danh và lọc theo cấp học đang công khai.',
    readMinutes: '3 phút đọc',
    zpdPromise: 'Nhập 50 học sinh trong 1 phút → Tự sinh mã NT26 + Thẻ QR động → Sẵn sàng chia 3 nhóm Trả kiểm bài & điểm danh 1 chạm.',
    layer1Flow: [
      {
        step: '01',
        title: 'Nhập 1 dòng / Nhập đa chiều & Tự sinh mã NT26',
        summary: 'Thêm lẻ ngay 1 dòng hoặc dùng Nhập thông minh (Excel/Chụp ảnh/PDF); tự cấp mã NT26-Lớp-STT cho cả Khối 1–2 Tiểu học tới Khối 12.',
        tip: 'Tự động gom anh chị em cùng SĐT phụ huynh vào cùng Hồ sơ Gia đình.',
      },
      {
        step: '02',
        title: 'Lọc thông minh theo Cấp học Công khai / Tạm ẩn',
        summary: 'Tự đồng bộ trạng thái Cấp 1 (Khối 1–5), Cấp 2 (Khối 6–9), Cấp 3 (Khối 10–12) từ thanh bật/tắt trên đầu trang.',
        tip: 'Bấm "Hiện cả cấp đang tạm ẩn" bất cứ lúc nào khi cần kiểm tra hồ sơ cũ.',
      },
      {
        step: '03',
        title: 'Thẻ QR Động, Quét điểm danh & Sửa hàng loạt',
        summary: 'Quét camera điểm danh 1 chạm, in hàng loạt bộ Thẻ QR cả lớp trên khổ A4, hoặc tick nhiều HS để chuyển lớp/đổi GV chủ nhiệm đồng loạt.',
        tip: 'Hỗ trợ Xưởng Mẫu in danh sách lớp tùy biến có cột trống ký tên/điểm danh giấy.',
      },
      {
        step: '04',
        title: 'Liên kết chéo 1 chạm sang TKB, Học bạ & Học phí',
        summary: 'Bấm vào tên học sinh mở Ngăn kéo xem/sửa nhanh hoặc nhảy thẳng sang TKB lớp / Học bạ / Công nợ của em đó.',
        tip: 'Chuyển nhanh sang danh sách Giáo viên ngay trên thanh tab con đầu trang.',
        targetTab: 'scores',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Thêm nhanh 1 học sinh hoặc Nhập cả lớp từ Excel/Ảnh',
        instruction: 'Dùng thanh "Thêm nhanh 1 dòng" để nhập nhanh Họ tên, Lớp (từ Lớp 1A1 đến Lớp 12), SĐT phụ huynh, Bán trú/Đưa rước; hoặc bấm "Nhập thông minh (Excel/Ảnh/PDF)" để tải nguyên danh sách lớp.',
        example: 'Nhập đủ danh sách ~20 HS cho 1 lớp giúp TKB Phụ tự động chia chuẩn 3 nhóm (7 + 7 + 6 HS) có tên từng em.',
      },
      {
        number: 'Bước 2',
        title: 'Điểm danh đầu giờ bằng Quét QR hoặc bấm nhanh',
        instruction: 'Chọn ca điểm danh, bấm "Quét QR Điểm danh" đưa thẻ học sinh trước camera, hoặc bấm trực tiếp Có mặt / Trễ / Nghỉ phép / Bù tối.',
        example: 'Trạng thái chuyên cần cập nhật tức thì lên Cổng Phụ huynh và Sổ Liên Lạc Điện Tử.',
      },
      {
        number: 'Bước 3',
        title: 'In danh sách lớp & bộ Thẻ QR A4',
        instruction: 'Lọc đúng lớp cần in (VD: Lớp 7A1) → bấm "In danh sách tùy biến" hoặc "In Thẻ QR cả lớp" để xuất bản in A4 có Logo Nhân Trí.',
        example: 'Mẫu in đã lưu xuống CSDL dùng chung cho toàn bộ nhân sự học vụ.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Bảo mật Thẻ QR Động khi làm mất thẻ',
        detail: 'Trong hộp thoại Thẻ QR của học sinh, Admin có nút "Cấp lại mã QR mới" để vô hiệu hóa ngay mã QR cũ bị thất lạc.',
      },
      {
        title: 'Ảnh đại diện học sinh & Tách rõ Lớp tại trường vs Lớp tại trung tâm',
        detail: 'Bấm vào ảnh đại diện học sinh để chọn hình có sẵn hoặc tải ảnh từ máy tính / Google Drive. Trường "Lớp tại trường" dùng để đối chiếu học bạ trường; trường "Lớp tại trung tâm" chọn từ danh mục lớp do quản trị cấu hình trong nút "Cấu hình Lớp TT".',
      },
    ],
    dataflowTrail: [
      { from: 'Cấu hình Lớp TT', to: 'Form Thêm HS / Duyệt Lead / Chuyển lớp', syncNote: 'Mọi ô chọn lớp trung tâm tự lấy từ danh mục chuẩn theo Khối 1–12' },
      { from: 'Ảnh đại diện & Lớp trường', to: 'Cổng Phụ huynh & Ngăn kéo HS', syncNote: 'Học sinh, Phụ huynh và Admin cập nhật đồng bộ ngay lập tức' },
    ],
    troubleshooting: [
      {
        issue: 'Học sinh nhập sai lớp tại trường hoặc muốn đổi ảnh đại diện?',
        fix: 'Bấm vào tên học sinh mở Ngăn kéo phải → sửa trực tiếp trường Lớp tại trường hoặc bấm nút đổi ảnh đại diện; hoặc hướng dẫn HS/PH tự đổi trong Cổng của mình.',
      },
      {
        issue: 'Phụ huynh phản hồi chưa thấy lịch học của con sau khi thêm hồ sơ?',
        fix: 'Kiểm tra học sinh đã được gán đúng "Lớp tại trung tâm" trùng với tên lớp đang xếp trên Thời khóa biểu hay chưa.',
      },
    ],
    keywords: ['học sinh', 'ảnh đại diện', 'lớp tại trường', 'lớp tại trung tâm', 'cấu hình lớp', 'điểm danh', 'nt26', 'qr'],
  },

  scores: {
    id: 'scores',
    badge: 'Nhóm 2 · Hồ sơ & Đào tạo',
    title: 'Học bạ Online, Nhập điểm Đa chiều & Chấm bài Quét ảnh AI',
    subtitle: 'Quản lý bảng điểm toàn trung tâm, nhập hàng loạt từ bảng điểm Excel/Ảnh chụp và xuất Học bạ PDF có bản quyền.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Nhập điểm cả lớp trong vài giây → AI tự phân tích điểm mạnh/cần cải thiện → Xuất Học bạ A4 & đồng bộ Sổ Liên Lạc.',
    layer1Flow: [
      {
        step: '01',
        title: 'Nhập điểm 3 kênh thông minh',
        summary: 'Nhập tay từng bài, nhập hàng loạt từ file Excel/Ảnh chụp bảng điểm, hoặc chụp trực tiếp tờ bài kiểm tra cho AI đọc điểm.',
        tip: 'Hệ thống tự ghép tên/mã học sinh với hồ sơ đang học.',
      },
      {
        step: '02',
        title: 'Xác thực & Nhận xét học thuật',
        summary: 'Giáo viên duyệt xác thực điểm học sinh tự nhập và bổ sung nhận xét cá nhân hóa.',
        tip: 'Học sinh & Phụ huynh nhìn thấy biểu đồ tiến bộ ngay lập tức.',
      },
      {
        step: '03',
        title: 'Xuất Học bạ PDF & Chuyển nhanh sang Đề chuẩn',
        summary: 'In hoặc lưu PDF Học bạ tổng hợp gắn Logo & Watermark; chuyển sang Thư viện Đề chuẩn ngay trên thanh tab con đầu trang.',
        tip: 'Bấm vào tên học sinh để mở Ngăn kéo kiểm tra nhanh lịch học & học phí liên quan.',
        targetTab: 'exams',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Lọc theo học sinh hoặc dùng "Nhập điểm Thông minh"',
        instruction: 'Chọn học sinh cần xem học bạ, hoặc bấm "Nhập điểm Thông minh" để tải lên ảnh chụp sổ điểm / file Excel điểm kiểm tra 15p, 1 tiết, giữa kỳ.',
        example: 'AI tự nhận diện cột Họ tên, Môn, Loại điểm và Điểm số để nhập hàng loạt.',
      },
      {
        number: 'Bước 2',
        title: 'Quét ảnh bài kiểm tra bằng AI',
        instruction: 'Tải lên ảnh bài làm của học sinh để AI tự trích xuất điểm số, điểm mạnh và gợi ý phần kiến thức cần ôn tập.',
        example: 'Giúp giáo viên tiết kiệm thời gian viết nhận xét cá nhân cho từng em.',
      },
      {
        number: 'Bước 3',
        title: 'Xuất Học bạ A4 & gửi phụ huynh',
        instruction: 'Bấm "In / Tải Học bạ PDF" trên hồ sơ học sinh để tải bản in đẹp mắt có sẵn dấu bản quyền trung tâm.',
        example: 'Có thể chuyển nhanh sang Cổng Học phí hoặc Hồ sơ học sinh từ Ngăn kéo phải.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Phân biệt rõ nguồn điểm',
        detail: 'Mỗi con điểm đều ghi rõ nguồn (GV nhập, AI quét, Thi online hay HS tự nhập) và trạng thái Đã xác thực để phụ huynh hoàn toàn tin cậy.',
      },
    ],
    keywords: ['điểm', 'học bạ', 'ai', 'quét bài', 'nhập điểm', 'excel', 'nhận xét'],
  },

  exams: {
    id: 'exams',
    badge: 'Nhóm 2 · Hồ sơ & Đào tạo',
    title: 'Thư viện Đề chuẩn GDPT 2018 (Khối 1–12) & Bảng thông minh + Máy tính',
    subtitle: 'Kho đề luyện tập theo Khối 1–12 tự lọc theo Cấp học đang bật công khai, kèm không gian làm bài tích hợp bảng viết nháp và 4 dòng máy tính chuẩn Bộ GD&ĐT.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Quản lý kho đề rõ ràng theo Cấp/Khối/Môn → Học sinh thi thử tự chấm → In đề PDF gắn bản quyền Nhân Trí.',
    layer1Flow: [
      {
        step: '01',
        title: 'Lọc kho đề theo Cấp / Khối 1–12 / Môn',
        summary: 'Tổ chức đề theo chuẩn GDPT 2018 với mức độ Cơ bản, Khá, Nâng cao và tự ẩn đề thuộc cấp học đang tắt.',
        tip: 'Mọi đề đều có lời giải chi tiết từng câu.',
      },
      {
        step: '02',
        title: 'Môi trường làm bài đa phương tiện',
        summary: 'Tích hợp sẵn Bảng nháp thông minh + 4 dòng máy tính (Casio 580VNX, 880BTG, 570VN+, Vinacal 680EX+).',
        tip: 'Thanh công cụ nổi đi theo khi cuộn và phóng to/thu nhỏ linh hoạt.',
      },
      {
        step: '03',
        title: 'In / Tải đề PDF bản quyền',
        summary: 'Xuất bản in đề thi A4 có Logo và Watermark chìm Trung Tâm Nhân Trí để phát trực tiếp trên lớp.',
        tip: 'Tăng nhận diện thương hiệu trên mọi tài liệu học sinh mang về nhà.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Chọn đề theo khối lớp để xem trước hoặc thi thử',
        instruction: 'Dùng bộ lọc Cấp học / Môn học để chọn bộ đề phù hợp (từ Toán/Tiếng Việt Lớp 1–2 tới ôn thi Lớp 10 và THPT QG), bấm "Vào làm bài" để trải nghiệm đúng giao diện học sinh thấy.',
        example: 'Ví dụ: Lọc Toán Lớp 9 — Ôn thi vào lớp 10.',
      },
      {
        number: 'Bước 2',
        title: 'Xuất bản in A4 phát giấy tại lớp',
        instruction: 'Bấm "Tải / In Đề PDF" để mở bản xem trước khổ A4 đã căn lề chuẩn, gắn đầu trang Logo và Watermark chìm.',
        example: 'Bấm "In / Lưu PDF" để lưu file gửi nhóm Zalo lớp hoặc in trực tiếp.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Tự động lưu kết quả thi online vào Học bạ',
        detail: 'Khi học sinh nộp bài, điểm thi trắc nghiệm tự động cộng vào Học bạ Online với nhãn "Thi Online" để giáo viên theo dõi sát tiến độ.',
      },
    ],
    keywords: ['đề thi', 'thư viện đề', 'khối 1', 'khối 12', 'gdpt 2018', 'casio', 'bảng thông minh', 'in đề'],
  },

  tuition: {
    id: 'tuition',
    badge: 'Nhóm 3 · Tài chính & Quản trị',
    title: 'Học phí, Ưu đãi Anh em ruột, Gói 12 tháng & Đối soát VietQR',
    subtitle: 'Tự động tính học phí minh bạch, quản lý Hồ sơ Gia đình nhiều con, nhắc công nợ và phát hành Biên lai Điện tử có mã QR xác thực.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Không còn tính tay dễ sai chiết khấu → Tự tạo mã VietQR chuẩn → In biên lai PDF & theo dõi lãi/lỗ chi phí vận hành.',
    layer1Flow: [
      {
        step: '01',
        title: 'Hồ sơ Gia đình & Công thức tính tự động',
        summary: 'Tự cộng Học phí gốc + Bán trú + Đưa rước rồi trừ chiết khấu Anh em ruột và gói đóng 12 tháng.',
        tip: 'Mọi khoản giảm trừ đều hiển thị rõ từng dòng cho phụ huynh kiểm tra.',
      },
      {
        step: '02',
        title: 'Thanh toán VietQR & Xác nhận thu',
        summary: 'Tạo mã VietQR đúng số tiền + nội dung chuyển khoản; Admin xác nhận đã thu chỉ bằng 1 bấm.',
        tip: 'Hỗ trợ ghi nhận Tiền mặt, VietQR, MoMo, ZaloPay.',
      },
      {
        step: '03',
        title: 'Biên lai Điện tử (?receipt=...) & Chi phí vận hành',
        summary: 'Xuất phiếu thu A4 có Logo + Watermark + mã QR xác thực điện tử và theo dõi chi phí lương/bán trú/điện nước.',
        tip: 'Chỉ Admin/SuperAdmin mới thấy bảng chi phí vận hành nội bộ.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Lọc công nợ "Sắp đến hạn" hoặc "Quá hạn"',
        instruction: 'Dùng bộ lọc trạng thái học phí để lọc nhanh các khoản cần nhắc trong tháng và bấm "Gửi nhắc học phí" qua Zalo/Ứng dụng.',
        example: 'Hệ thống tự đếm số lần đã nhắc để tránh làm phiền phụ huynh.',
      },
      {
        number: 'Bước 2',
        title: 'Xác nhận thanh toán & In Biên lai Điện tử PDF',
        instruction: 'Khi phụ huynh chuyển khoản xong, bấm "Xác nhận đã thu" rồi bấm "In Phiếu học phí" để gửi bản PDF xác nhận có mã QR đối chiếu.',
        example: 'Bấm vào tên học sinh bất kỳ để mở Ngăn kéo xem gói học & dịch vụ bán trú/đưa rước.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Liên kết tự động anh chị em cùng SĐT phụ huynh',
        detail: 'Nếu nhập thêm em ruột sau này, chạy nút "Tự sửa toàn vẹn dữ liệu" trong Cấu hình CMS để hệ thống tự gom vào cùng Hồ sơ Gia đình hưởng ưu đãi.',
      },
    ],
    keywords: ['học phí', 'công nợ', 'vietqr', 'phiếu thu', 'biên lai', 'chiết khấu', 'anh em ruột', '12 tháng'],
  },

  social: {
    id: 'social',
    badge: 'Nhóm 3 · Tài chính & Quản trị',
    title: 'Bài viết, Banner, Truyền thông Đa kênh & Nhắc lịch trước 10 phút',
    subtitle: 'Đồng bộ bài viết/video từ Facebook, YouTube, TikTok, Zalo lên trang chủ, quản lý banner ưu đãi và cấu hình nhắc lịch tự động trước mỗi ca học.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Cập nhật hoạt động trung tâm sinh động để hút khách mới + Tự động nhắc lịch 10 phút giúp giảm tối đa tình trạng đi trễ.',
    layer1Flow: [
      {
        step: '01',
        title: 'Quản lý 4 kênh mạng xã hội, Bài viết & Banner',
        summary: 'Khai báo link Facebook, YouTube, TikTok, Zalo OA, soạn bài viết tư vấn học tập và bật/tắt banner tuyển sinh.',
        tip: 'Bật nút "Nổi bật" để đưa bài quan trọng lên đầu trang khách hàng mới.',
      },
      {
        step: '02',
        title: 'Cấu hình Nhắc lịch trước 10 phút',
        summary: 'Thiết lập thời gian nhắc trước (mặc định 10 phút), mẫu tin nhắn và các kênh Web / Zalo / Email / Facebook.',
        tip: 'Theo dõi lịch sử gửi nhắc ca theo từng khung giờ.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Thêm nhanh bài viết / video hoạt động mới',
        instruction: 'Dán đường dẫn bài viết/video YouTube, TikTok hoặc Facebook và chọn chuyên mục để hiển thị ngay trên trang chủ.',
        example: 'Giúp phụ huynh mới thấy hình ảnh lớp học thực tế ngay khi vào website.',
      },
      {
        number: 'Bước 2',
        title: 'Kiểm tra và gửi thử thông báo nhắc ca học',
        instruction: 'Vào mục Cấu hình Nhắc lịch, tùy chỉnh mẫu nội dung nhắc và bấm chạy thử để kiểm tra luồng gửi thông báo.',
        example: 'Mỗi giáo viên, phụ huynh và học sinh đều có thể tự bật/tắt kênh nhận nhắc phù hợp.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Chuyển nhanh trong cụm Truyền thông & Hệ thống',
        detail: 'Sử dụng thanh tab con đầu trang để chuyển tức thì giữa Bài viết & Banner, Cấu hình CMS & Toàn vẹn và Hỗ trợ 24/7.',
      },
    ],
    keywords: ['truyền thông', 'bài viết', 'banner', 'facebook', 'youtube', 'tiktok', 'zalo', 'nhắc lịch', '10 phút'],
  },

  system: {
    id: 'system',
    badge: 'Nhóm 3 · Tài chính & Quản trị',
    title: 'Cấu hình CMS, Bật/Tắt Cấp học (Khối 1–12), RBAC & Toàn vẹn Dữ liệu',
    subtitle: 'Trung tâm kiểm soát giao diện trang chủ, bật/tắt công khai từng Cấp học & Khối lớp (1–12), phân quyền RBAC, kho lưu trữ khôi phục xóa mềm và tự động sửa lỗi toàn vẹn CSDL.',
    readMinutes: '3 phút đọc',
    zpdPromise: 'Kiểm soát hoàn toàn cấp lớp hiển thị, nội dung website, log Audit và tự sửa lỗi toàn vẹn CSDL chỉ bằng 1 bấm.',
    layer1Flow: [
      {
        step: '01',
        title: 'Điều khiển hiển thị Cấp học & Khối lớp (Khối 1–12)',
        summary: 'Bật/tắt nguyên Cấp 1 (Khối 1–5), Cấp 2 (Khối 6–9), Cấp 3 (Khối 10–12) hoặc tinh chỉnh từng khối lẻ bên trong.',
        tip: 'Tạm ẩn không làm mất dữ liệu — bật lại là toàn bộ khóa học, đề thi, TKB hiển thị lại ngay.',
      },
      {
        step: '02',
        title: 'Sức khỏe & Toàn vẹn Dữ liệu (1-Click Repair) + Khôi phục Xóa mềm',
        summary: 'Quét tự động khóa ngoại TKB, mã học sinh trùng, thiếu QR động, anh em ruột chưa gộp gia đình và khôi phục HS/GV vừa xóa nhầm.',
        tip: 'Bấm "Tự động chuẩn hóa" để sửa sạch lỗi liên kết trong 1 giây.',
      },
      {
        step: '03',
        title: 'Cấu hình CMS, RBAC & Nhật ký Audit',
        summary: 'Chỉnh thông tin trung tâm, bật sửa trực tiếp 1 chạm trên trang chủ, quản lý SuperAdmin/Admin/Manager và xem log chi tiết Cũ → Mới.',
        tip: 'Mọi thay đổi đồng bộ ngay lên cả bản in PDF & Watermark.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Bật/Tắt hiển thị toàn khối theo cấp học',
        instruction: 'Dùng thanh tắt/mở Cấp 1 (1–5), Cấp 2 (6–9), Cấp 3 (10–12) ngay đầu mọi trang CMS hoặc bấm "Chi tiết Khối 1–12" trong Cấu hình CMS để bật/tắt từng khối riêng lẻ.',
        example: 'Ví dụ: Mùa hè tạm đóng tuyển sinh Cấp 3 → tắt 1 chạm "Cấp 3 (10–12)" để trang chủ chỉ tập trung Cấp 1 & Cấp 2.',
      },
      {
        number: 'Bước 2',
        title: 'Chạy Kiểm tra Toàn vẹn Dữ liệu định kỳ mỗi tuần',
        instruction: 'Mở thẻ "Kiểm tra Sức khỏe & Toàn vẹn Dữ liệu", bấm "Quét lại". Nếu có cảnh báo, bấm "Tự động sửa ngay".',
        example: 'Tự cấp lại QR động cho học sinh mới nhập, đồng bộ khóa ngoại phòng học/giáo viên và gộp anh em ruột.',
      },
      {
        number: 'Bước 3',
        title: 'Theo dõi Nhật ký Audit & Sao lưu / Khôi phục an toàn',
        instruction: 'Xem log chi tiết mỗi lần GV tự sửa hồ sơ, thêm môn học mới hay thay đổi TKB; tải file sao lưu JSON hoặc khôi phục bản lưu tự động khi cần.',
        example: 'Nếu xóa nhầm 1 học sinh hoặc giáo viên, mở mục "Kho lưu trữ & Khôi phục" bấm Khôi phục ngay tại chỗ.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Phân cấp quản trị an toàn (RBAC) & Chế độ Dữ liệu chính thức Cloudflare (D1 + KV + R2)',
        detail: 'Hệ thống chạy chế độ dữ liệu chính thức (0% mockdata) và cho phép CRUD đồng bộ cả Frontend lẫn Backend. Trong mục Hạ tầng Cloudflare, Admin có thể bấm "Nạp toàn bộ D1 + KV + R2" để đồng bộ toàn bộ bảng dữ liệu & cấu hình liên hệ Cô Mẫn (0383 884 575).',
      },
      {
        title: 'Đóng dấu Logo NT & Watermark bản quyền tự động',
        detail: 'Mọi đề thi, tài liệu, thời khóa biểu, phiếu điểm và biên lai khi xuất Word/PDF hoặc bấm in trực tiếp (Ctrl+P) đều tự động đính Logo NT và phủ watermark mờ nền của trung tâm.',
      },
    ],
    dataflowTrail: [
      { from: 'Cấu hình Liên hệ (Cô Mẫn)', to: 'Toàn bộ Frontend · Footer · Share · PDF', syncNote: 'Đổi 1 nơi tại Backend, cập nhật tự động toàn website' },
      { from: 'Nạp toàn bộ D1 + KV + R2', to: 'Cloudflare Edge Production', syncNote: 'Đẩy đồng bộ toàn bộ bảng quan hệ D1, snapshot KV và tệp R2' },
    ],
    troubleshooting: [
      {
        issue: 'Cần ẩn bớt thông tin kỹ thuật khỏi trang công khai?',
        fix: 'Hệ thống đã tự lọc toàn bộ nhật ký Audit, log hệ thống và thuật ngữ kỹ thuật về riêng Backend CMS — Frontend chỉ hiển thị thông tin học vụ thân thiện.',
      },
      {
        issue: 'Cập nhật xong dữ liệu mới cần đồng bộ lên cụm Cloudflare?',
        fix: 'Mở thẻ Hạ tầng Cloudflare trong Cấu hình CMS → bấm "Nạp toàn bộ D1 + KV + R2" (hoặc chạy npm run cf:push-data).',
      },
    ],
    keywords: ['cms', 'cấu hình', 'cloudflare', 'd1', 'kv', 'r2', 'cô mẫn', 'watermark', 'cấp học', 'toàn vẹn', 'audit', 'admin'],
  },

  support: {
    id: 'support',
    badge: 'Nhóm 3 · Tài chính & Quản trị',
    title: 'Hỗ trợ 24/7, Tiếp nhận Tư vấn & Chuyển đổi Học sinh mới',
    subtitle: 'Quản lý toàn bộ yêu cầu tư vấn từ khách hàng mới, phản hồi từ phụ huynh/giáo viên và chuyển đổi trực tiếp phiếu tư vấn thành hồ sơ học sinh Khối 1–12.',
    readMinutes: '2 phút đọc',
    zpdPromise: 'Không bỏ sót bất kỳ tin nhắn tư vấn hay yêu cầu đổi lịch nào — chốt học sinh mới vào danh sách lớp chỉ trong 1 chạm.',
    layer1Flow: [
      {
        step: '01',
        title: 'Tiếp nhận Phiếu Tư vấn & Phản hồi',
        summary: 'Gom toàn bộ yêu cầu từ form trang chủ, phản hồi phụ huynh và yêu cầu đổi lịch vào 1 danh sách.',
        tip: 'Số phiếu đang mở (OPEN) hiển thị trực tiếp ngay cạnh mục menu Hệ thống & Hỗ trợ.',
      },
      {
        step: '02',
        title: 'Chuyển đổi nhanh Khách tư vấn → Học sinh chính thức',
        summary: 'Từ phiếu tư vấn đã chốt, bấm "Chuyển thành Học sinh" (chọn đúng Khối 1–12) để tự sinh mã NT26 và tạo hồ sơ gia đình.',
        tip: 'Không phải gõ lại SĐT và họ tên phụ huynh lần hai.',
      },
    ],
    layer2Steps: [
      {
        number: 'Bước 1',
        title: 'Ưu tiên xử lý phiếu "Đang mở" (OPEN)',
        instruction:
          'Kiểm tra các phiếu tư vấn mới kèm số điện thoại Zalo của phụ huynh để gọi tư vấn kịp thời trong khung giờ vàng.',
        example: 'Ví dụ: Phụ huynh đăng ký học thử lớp 2A1 hoặc lớp 7A1 → gọi xác nhận lịch và ghi chú kết quả vào phiếu.',
      },
      {
        number: 'Bước 2',
        title: 'Phân luồng yêu cầu Đổi lịch / Học phí sang đúng phân hệ',
        instruction:
          'Với phiếu liên quan đổi ca hoặc kiểm tra học phí, chuyển nhanh sang mục Thời khóa biểu (Chính & Phụ) hoặc Học phí để đối chiếu dữ liệu trước khi phản hồi.',
        example: 'Ví dụ: Phụ huynh báo con trùng lịch Thể dục → mở TKB xếp ca bù rồi trả lời xác nhận trên phiếu.',
        ctaLabel: 'Mở Thời khóa biểu',
        targetTab: 'timetable',
      },
      {
        number: 'Bước 3',
        title: 'Chốt học sinh & Đóng phiếu để giữ danh sách sạch',
        instruction:
          'Bấm "Chuyển thành Học sinh" nếu gia đình đăng ký nhập học (hỗ trợ đầy đủ Khối 1–12), sau đó chuyển trạng thái Hoàn tất để kết thúc phiếu.',
        example: 'Mỗi cuối ngày kiểm tra mục Đang mở = 0 phiếu tồn đọng.',
      },
    ],
    layer3Mastery: [
      {
        title: 'Quy chuẩn thời gian phản hồi',
        detail:
          'Phản hồi yêu cầu tư vấn khách mới trong vòng 15 phút giờ hành chính giúp tăng tỷ lệ đăng ký học thử lên rõ rệt.',
      },
      {
        title: 'Lưu lại lịch sử giải quyết làm hồ sơ đối chiếu',
        detail:
          'Ghi ngắn gọn ngày giờ đã liên hệ và phương án thống nhất với phụ huynh ngay trong ô phản hồi để bất kỳ quản lý nào mở lại cũng nắm ngay ngữ cảnh.',
      },
    ],
    keywords: ['hỗ trợ', 'tư vấn', 'phiếu', 'chuyển đổi học sinh', 'phản hồi', 'ticket', 'hạ tầng'],
  },
};

export const BACKEND_MANUAL_ORDER = [
  'general',
  'overview',
  'operations',
  'teacher-portal',
  'timetable',
  'students',
  'teachers',
  'scores',
  'exams',
  'tuition',
  'social',
  'system',
  'support',
] as const;
