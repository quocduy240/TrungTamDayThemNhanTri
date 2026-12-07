import type { EditorialArticle } from '../types.ts';

export interface ArticlePillarMeta {
  id: 1 | 2 | 3 | 4 | 5 | 6;
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  shortName: string;
  fullName: string;
  description: string;
  accentHex: string;
}

export const ARTICLE_PILLARS: ArticlePillarMeta[] = [
  {
    id: 1,
    code: 'A',
    shortName: '1. Triết lý & Cai màn hình',
    fullName: 'Trụ cột 1 · Triết lý Giáo dục & Không gian Tập trung Không Màn hình',
    description: 'Thông tư 29/2024, sĩ số vàng 6–7 học sinh và phương pháp gỡ tâm lý sợ học.',
    accentHex: '#0F2942',
  },
  {
    id: 2,
    code: 'B',
    shortName: '2. Nền tảng & Bán trú',
    fullName: 'Trụ cột 2 · Tiểu học Nền tảng, Kỹ năng sống & Bán trú Khoa học',
    description: 'Rèn nếp tự học Tiểu học theo TT29, bước đệm chuyển cấp Lớp 5→6, bán trú & đưa rước.',
    accentHex: '#1D4ED8',
  },
  {
    id: 3,
    code: 'C',
    shortName: '3. Bộ môn & Luyện thi',
    fullName: 'Trụ cột 3 · Chuyên đề Bộ môn GDPT 2018 & Luyện thi Long Xuyên',
    description: 'Toán – Văn – Anh – KHTN – Lớp 10 công lập, Chuyên Thoại Ngọc Hầu & ĐGNL Đại học.',
    accentHex: '#0369A1',
  },
  {
    id: 4,
    code: 'D',
    shortName: '4. Chuyển đổi số & AI',
    fullName: 'Trụ cột 4 · Học bạ Online AI, Lịch bù Thể dục & Minh bạch Số liệu',
    description: 'Công nghệ phục vụ thầy cô và phụ huynh theo sát tiến bộ mỗi ngày trong 10 giây.',
    accentHex: '#0F766E',
  },
  {
    id: 5,
    code: 'E',
    shortName: '5. Văn hóa & Gia đình',
    fullName: 'Trụ cột 5 · Văn hóa Lớp học, Tổ Trả bài & Gia đình Đồng hành',
    description: 'Góc Lớp Học Nhân Trí, câu chuyện nghề giáo, chính sách ưu đãi nhiều con & kết nối.',
    accentHex: '#1E3A8A',
  },
  {
    id: 6,
    code: 'F',
    shortName: '6. Học liệu & Công nghệ Độc bản',
    fullName: 'Trụ cột 6 · Kho Đề thi, Bài soạn riêng & Phòng Lab STEM Độc bản',
    description: 'Lập trình Phần mềm, Arduino/Robotics, Sáng tạo Video, Tin học Nâng cao & Digital Portfolio.',
    accentHex: '#0E7490',
  },
];

// Curated local image pools mapped deterministically across Sets A..F (zero broken URLs)
const PILLAR_IMAGE_POOLS: Record<1 | 2 | 3 | 4 | 5 | 6, string[]> = {
  1: [
    '/assets/activities/classroom_review.jpg',
    '/assets/aistudio/IMG_9568_3d65bd83.webp',
    '/assets/aistudio/IMG_9559_62d21d91.webp',
    '/assets/aistudio/IMG_9551_61755866.webp',
    '/assets/activities/parent_connection.jpg',
    '/assets/aistudio/IMG_9566_d1cc9d74.webp',
    '/assets/aistudio/IMG_9534_fd106b28.webp',
    '/assets/aistudio/IMG_9567_b3861143.webp',
    '/assets/activities/award_ceremony.jpg',
    '/assets/aistudio/IMG_9542_4ffccfa4.webp',
  ],
  2: [
    '/assets/activities/primary_tutoring.jpg',
    '/assets/activities/classroom_review.jpg',
    '/assets/aistudio/IMG_9566_d1cc9d74.webp',
    '/assets/activities/literature_reading.jpg',
    '/assets/aistudio/IMG_9538_cadb03a1.webp',
    '/assets/aistudio/IMG_9559_62d21d91.webp',
    '/assets/stem/advanced_it_library.jpg',
    '/assets/aistudio/IMG_9551_61755866.webp',
    '/assets/activities/parent_connection.jpg',
    '/assets/activities/summer_camp_joy.jpg',
  ],
  3: [
    '/assets/activities/math_geometry.jpg',
    '/assets/activities/science_workshop.jpg',
    '/assets/activities/literature_reading.jpg',
    '/assets/activities/english_speaking.jpg',
    '/assets/activities/exam_prep.jpg',
    '/assets/aistudio/IMG_9567_b3861143.webp',
    '/assets/aistudio/IMG_9534_fd106b28.webp',
    '/assets/stem/advanced_it_library.jpg',
    '/assets/aistudio/IMG_9538_cadb03a1.webp',
    '/assets/activities/award_ceremony.jpg',
  ],
  4: [
    '/assets/stem/advanced_it_library.jpg',
    '/assets/activities/exam_prep.jpg',
    '/assets/activities/parent_connection.jpg',
    '/assets/aistudio/IMG_9566_d1cc9d74.webp',
    '/assets/activities/classroom_review.jpg',
    '/assets/stem/software_coding.jpg',
    '/assets/aistudio/IMG_9542_4ffccfa4.webp',
    '/assets/aistudio/IMG_9568_3d65bd83.webp',
    '/assets/aistudio/IMG_9551_61755866.webp',
    '/assets/activities/math_geometry.jpg',
  ],
  5: [
    '/assets/aistudio/IMG_9561_5011e394.webp',
    '/assets/aistudio/IMG_9559_62d21d91.webp',
    '/assets/activities/award_ceremony.jpg',
    '/assets/activities/parent_connection.jpg',
    '/assets/activities/summer_camp_joy.jpg',
    '/assets/activities/classroom_review.jpg',
    '/assets/aistudio/IMG_9568_3d65bd83.webp',
    '/assets/aistudio/IMG_9542_4ffccfa4.webp',
    '/assets/aistudio/IMG_9551_61755866.webp',
    '/assets/aistudio/IMG_9534_fd106b28.webp',
  ],
  6: [
    '/assets/stem/advanced_it_library.jpg',
    '/assets/activities/exam_prep.jpg',
    '/assets/stem/software_coding.jpg',
    '/assets/stem/arduino_robotics.jpg',
    '/assets/stem/video_creator.jpg',
    '/assets/stem/advanced_it_library.jpg',
    '/assets/activities/classroom_review.jpg',
    '/assets/stem/software_coding.jpg',
    '/assets/stem/arduino_robotics.jpg',
    '/assets/stem/video_creator.jpg',
  ],
};

interface RawMasterArticleSpec {
  orderNum: number;
  pillar: 1 | 2 | 3 | 4 | 5 | 6;
  coverCode: string;
  title: string;
  linkedModule: string;
  linkedCourseId?: string;
  focusAngle: string;
  keyPoints: [string, string, string];
  actionHint: string;
}

const RAW_MASTER_60_SPECS: RawMasterArticleSpec[] = [
  // ================= TRỤ CỘT 1: TRIẾT LÝ & CAI MÀN HÌNH (01–10) =================
  {
    orderNum: 1,
    pillar: 1,
    coverCode: 'A-01',
    title: 'Khi chiếc điện thoại đánh cắp sự tập trung: Nỗi lo thầm lặng của phụ huynh thời đại số',
    linkedModule: 'Tổ GV Trả bài 1-1 · Học thử',
    focusAngle: 'Xây dựng không gian học tập không điện thoại với sự đồng hành trực tiếp của Tổ Giáo viên Trả kiểm bài tại Long Xuyên.',
    keyPoints: [
      'Cơ chế gián đoạn chú ý khiến học sinh mất 15–20 phút để tập trung lại sau mỗi lần kiểm tra thông báo điện thoại.',
      'Tại Trung Tâm Nhân Trí, nhóm nhỏ tối đa {{stats.group_size_max}} học sinh được quản nhiệm hướng dẫn ghi chép tay và trả bài trực tiếp.',
      'Phụ huynh có thể đăng ký 1 tuần học thử & đánh giá đầu vào miễn phí cùng đội ngũ {{stats.teachers_count}} thầy cô tận tâm.',
    ],
    actionHint: 'Đặt lịch đánh giá sự tập trung & học thử miễn phí ngay tại mục Dự toán 30s.',
  },
  {
    orderNum: 2,
    pillar: 1,
    coverCode: 'A-02',
    title: 'Dạy thêm đúng tinh thần Thông tư 29: Minh bạch, tự nguyện và vì sự tiến bộ thực chất',
    linkedModule: 'Bảng học phí công khai · GV',
    focusAngle: 'Cam kết tuân thủ nghiêm Thông tư 29/2024/TT-BGDĐT: công khai biểu phí, tổ chức hoàn toàn tự nguyện và cá nhân hóa theo năng lực.',
    keyPoints: [
      'Khối Tiểu học tập trung bồi dưỡng kỹ năng sống, rèn nếp tự học, chữ đẹp, bán trú và trải nghiệm STEM/nghệ thuật ({{courses.primary_skills.price}} / tháng).',
      'Khối THCS ({{courses.thcs_full.price}} / tháng) và THPT ({{courses.thpt_subject.price}} / môn / tháng) bồi dưỡng năng lực GDPT 2018 minh bạch.',
      'Toàn bộ lịch học, chuyên cần và học phí đều công khai rõ ràng qua Cổng Phụ huynh và dự toán 30 giây.',
    ],
    actionHint: 'Tra cứu bảng học phí công khai và các chính sách ưu đãi minh bạch ngay trên trang chủ.',
  },
  {
    orderNum: 3,
    pillar: 1,
    coverCode: 'A-03',
    title: '"Trao tri thức – Gửi yêu thương": Vì sao trẻ cần người thầy đồng hành hơn kho video?',
    linkedModule: 'Quy trình 4 bước · Góc Lớp Học',
    focusAngle: 'Video bài giảng chỉ truyền đạt một chiều; sự tiến bộ bền vững đến từ ánh mắt khích lệ và lời sửa bài kịp thời của người thầy.',
    keyPoints: [
      'Học sinh thường bỏ qua lỗi sai nhỏ khi tự xem video ở nhà — lâu dần tích tụ thành lỗ hổng kiến thức khó vá.',
      'Quy trình 4 bước tại Nhân Trí kết hợp giảng bài mới của GV Bộ môn và ca Soạn – Trả bài hằng ngày của Tổ Quản nhiệm.',
      'Lời khen đúng lúc trên Góc Lớp Học Nhân Trí giúp trẻ yêu trường lớp và tự tin phát biểu.',
    ],
    actionHint: 'Khám phá quy trình Soạn – Trả bài 4 bước độc quyền tại Cơ sở 1 (35 Lý Thường Kiệt) và Cơ sở 2 (80B Lê Lợi).',
  },
  {
    orderNum: 4,
    pillar: 1,
    coverCode: 'A-04',
    title: 'Sĩ số vàng {{stats.group_size_max}} học sinh: Bài học từ Phần Lan và Singapore',
    linkedModule: 'Bộ lọc GV theo Trường & Môn',
    focusAngle: 'Vì sao Nhân Trí giới hạn mỗi nhóm trả bài tối đa {{stats.group_size_max}} học sinh theo đúng năng lực và trường đang học.',
    keyPoints: [
      'Với sĩ số tối đa {{stats.group_size_max}} em, giáo viên kiểm tra được từng trang vở, từng bước trình bày của từng học sinh trong mỗi ca.',
      'Phân nhóm sát theo tiến độ thực tế của THCS Lý Thường Kiệt, Nguyễn Trãi, Bình Khánh, THSP và THPT tại Long Xuyên.',
      'Đội ngũ {{stats.teachers_count}} giáo viên giúp mọi câu hỏi của học sinh đều được giải đáp ngay tại lớp.',
    ],
    actionHint: 'Xem Bộ lọc Đội ngũ Giáo viên theo khối lớp & môn học để chọn nhóm còn chỗ cho con.',
  },
  {
    orderNum: 5,
    pillar: 1,
    coverCode: 'A-05',
    title: 'Từ học vẹt sang tư duy bản chất: Triết lý cốt lõi của Chương trình GDPT 2018',
    linkedModule: 'Gói THCS & THPT',
    linkedCourseId: 'course-cap2',
    focusAngle: 'Đề thi GDPT 2018 ưu tiên đọc hiểu, vận dụng thực tiễn và giải quyết vấn đề — đòi hỏi cách học hiểu sâu thay vì chép thuộc lòng.',
    keyPoints: [
      'Học sinh được rèn thói quen đặt câu hỏi "Tại sao?" và lập sơ đồ tư duy trước khi giải bài tập.',
      'Kết hợp luyện trực tiếp trên kho {{stats.exam_sets_count}}+ bộ đề chuẩn GDPT 2018 theo cấu trúc trắc nghiệm mới.',
      'Gói THCS trọn gói ({{courses.thcs_full.price}}) và THPT chuyên sâu ({{courses.thpt_subject.price}}/môn) bảo đảm chắc gốc lẫn nâng cao.',
    ],
    actionHint: 'Xem chi tiết lộ trình THCS & THPT chuẩn GDPT 2018 và đăng ký kiểm tra xếp lớp.',
  },
  {
    orderNum: 6,
    pillar: 1,
    coverCode: 'A-06',
    title: 'Chứng "sợ học" và trì hoãn ở tuổi thiếu niên: Gỡ nút thắt tâm lý trước khi nhồi kiến thức',
    linkedModule: 'Đánh giá đầu vào miễn phí',
    focusAngle: 'Trẻ trì hoãn không hẳn vì lười mà thường do bị hổng kiến thức nền khiến bài tập trở nên quá sức.',
    keyPoints: [
      'Bước đầu tiên tại Nhân Trí luôn là đánh giá đầu vào nhẹ nhàng để tìm đúng điểm hổng, không gây áp lực điểm số.',
      'Chia nhỏ mục tiêu hằng ngày thành các nhiệm vụ 15 phút vừa sức giúp học sinh nhanh chóng cảm nhận niềm vui "mình làm được".',
      'Khi học sinh đạt bước tiến đầu tiên, sự tự tin tự khắc thay thế cảm giác sợ hãi mỗi khi mở vở.',
    ],
    actionHint: 'Đặt lịch đánh giá năng lực đầu vào hoàn toàn miễn phí qua Zalo Cô Mẫn (0383.88.45.75).',
  },
  {
    orderNum: 7,
    pillar: 1,
    coverCode: 'A-07',
    title: 'Quy tắc "3 Không" với smartphone trong giờ học văn hóa tại Trung tâm Nhân Trí',
    linkedModule: 'Nội quy · Cổng Phụ huynh',
    focusAngle: 'Không đặt điện thoại trên bàn · Không lướt mạng trong giờ giải lao học vụ · Không phụ thuộc công cụ giải hộ bài tập.',
    keyPoints: [
      'Học sinh gửi điện thoại tại bàn quản nhiệm đầu giờ và nhận lại ngay khi kết thúc ca học.',
      'Phụ huynh luôn nắm chính xác giờ vào lớp – giờ ra về qua Cổng Phụ huynh mà không cần nhắn tin gọi con trong giờ học.',
      'Khi cần thực hành số, các em chuyển sang phòng Lab STEM với mục đích học tập rõ ràng.',
    ],
    actionHint: 'Trải nghiệm môi trường học tập tập trung cao độ qua Cổng Phụ huynh Nhân Trí.',
  },
  {
    orderNum: 8,
    pillar: 1,
    coverCode: 'A-08',
    title: 'Bổ trợ hay Thay thế? Cách Nhân Trí kết nối nhịp nhàng với bài giảng trên trường chính',
    linkedModule: 'Thời khóa biểu cá nhân hóa',
    focusAngle: 'Trung tâm đồng bộ chặt chẽ theo thời khóa biểu chính khóa từng trường tại Long Xuyên, giúp học sinh hiểu sâu bài trên lớp.',
    keyPoints: [
      'Ca soạn bài đi trước 1 nhịp theo phân phối chương trình giúp học sinh tự tin giơ tay phát biểu ở trường.',
      'Hệ thống Thời khóa biểu tự động phát hiện trùng tiết Thể dục và sắp xếp ca tối 17h30–19h00 hợp lý.',
      'Học sinh không bị quá tải hay học chồng chéo kiến thức giữa trường và trung tâm.',
    ],
    actionHint: 'Xem cách Nhân Trí lập Thời khóa biểu cá nhân hóa không xung đột cho từng học sinh.',
  },
  {
    orderNum: 9,
    pillar: 1,
    coverCode: 'A-09',
    title: 'Nghệ thuật khen ngợi đúng cách (Growth Mindset): Nuôi dưỡng nội lực bền bỉ cho con',
    linkedModule: 'Góc Lớp Học · Tuyên dương',
    focusAngle: 'Khen vào nỗ lực, phương pháp và sự tiến bộ cụ thể giúp học sinh không sợ sai và dám chinh phục bài khó.',
    keyPoints: [
      'Thay vì chỉ khen "con thông minh", thầy cô ghi nhận cụ thể: "Hôm nay con trình bày lời giải hình học rất mạch lạc".',
      'Tuyên dương hằng tuần trên Góc Lớp Học ghi nhận cả những em tiến bộ từ 5 điểm lên 7 điểm.',
      'Phụ huynh phối hợp khích lệ cùng giáo viên tạo vòng tròn yêu thương vững chắc quanh con.',
    ],
    actionHint: 'Cùng xem những khoảnh khắc tuyên dương đầy cảm xúc tại Góc Lớp Học Nhân Trí.',
  },
  {
    orderNum: 10,
    pillar: 1,
    coverCode: 'A-10',
    title: 'Giáo dục kỷ nguyên số: Dạy con làm chủ công nghệ thay vì làm nô lệ cho thuật toán',
    linkedModule: 'Dự toán 30s · Zalo Cô Mẫn',
    linkedCourseId: 'software_coding',
    focusAngle: 'Cân bằng hoàn hảo giữa kỷ luật không màn hình khi học văn hóa và sáng tạo chủ động tại phòng Lab Công nghệ Độc bản.',
    keyPoints: [
      'Học sinh vừa giữ vững điểm số văn hóa trên trường, vừa được thực hành Lập trình ({{courses.software_coding.price}}), Arduino/Robotics ({{courses.arduino_robotics.price}}).',
      'Hiểu bản chất thuật toán giúp trẻ chủ động kiểm soát thời gian online và xây dựng Hồ sơ Năng lực Số sớm.',
      'Đóng nguyên năm nhận ưu đãi -{{discounts.annual_pct}}%, cộng dồn ưu đãi nhiều con -{{discounts.sibling_2_pct}}% đến -{{discounts.sibling_4_pct}}%.',
    ],
    actionHint: 'Dùng Dự toán 30s để thiết kế ngay lộ trình Văn hóa + Công nghệ tối ưu cho con.',
  },

  // ================= TRỤ CỘT 2: NỀN TẢNG & BÁN TRÚ (11–20) =================
  {
    orderNum: 11,
    pillar: 2,
    coverCode: 'B-11',
    title: 'Tiểu học theo Thông tư 29: Bồi dưỡng kỹ năng sống, rèn nếp tự học và giữ tuổi thơ cho con',
    linkedModule: 'Gói Tiểu học ({{courses.primary_skills.price}})',
    linkedCourseId: 'course-cap1',
    focusAngle: 'Thực hiện nghiêm Thông tư 29/2024: không dạy thêm kiến thức nặng nề cho Tiểu học, tập trung rèn nếp tự học, chữ đẹp, kỹ năng sống và bán trú an toàn.',
    keyPoints: [
      'Học phí công khai {{courses.primary_skills.price}} / tháng cho nhóm nhỏ tối đa {{stats.group_size_max}} bé, hoàn toàn tự nguyện theo nhu cầu gia đình.',
      'Rèn thói quen ngồi học đúng tư thế, trình bày vở sạch đẹp, đọc hiểu mạch lạc và giao tiếp tự tin.',
      'Kết hợp hoạt động nghệ thuật, kỹ năng sống và làm quen tư duy STEM nhẹ nhàng phù hợp lứa tuổi Lớp 1–5.',
    ],
    actionHint: 'Xem gói Tiểu học chuẩn Thông tư 29 và đăng ký tham quan phòng bán trú tại Long Xuyên.',
  },
  {
    orderNum: 12,
    pillar: 2,
    coverCode: 'B-12',
    title: 'Nỗi ám ảnh "tối về đánh vật với bài tập của con": Giải pháp để cả nhà thảnh thơi sum họp',
    linkedModule: 'Ca Trả bài & Bán trú',
    linkedCourseId: 'course-cap1',
    focusAngle: 'Cha mẹ đi làm về mệt mỏi, con cái căng thẳng nước mắt — ca Soạn & Trả bài ngay buổi chiều trả lại bữa cơm tối êm ấm cho gia đình.',
    keyPoints: [
      'Học sinh hoàn thành trọn vẹn bài tập về nhà và soạn bài mới dưới sự hướng dẫn nhẹ nhàng của Tổ GV Trả bài.',
      'Tối về nhà, phụ huynh chỉ cần mở điện thoại xem báo cáo 10 giây và trò chuyện vui vẻ cùng con.',
      'Giữ trọn tình cảm gia đình mà vẫn bảo đảm con nắm chắc bài mỗi ngày.',
    ],
    actionHint: 'Đăng ký trải nghiệm Ca Trả bài & Soạn bài hằng ngày tại Nhân Trí.',
  },
  {
    orderNum: 13,
    pillar: 2,
    coverCode: 'B-13',
    title: 'Một ngày bán trú chuẩn khoa học tại Nhân Trí: Ăn sạch, ngủ ngon, học vui',
    linkedModule: 'Bán trú (+{{addons.boarding.price}})',
    linkedCourseId: 'course-cap1',
    focusAngle: 'Lịch trình bán trú trọn ngày (+{{addons.boarding.price}}/tháng) giúp phụ huynh công sở tại Long Xuyên yên tâm công tác.',
    keyPoints: [
      'Bữa trưa dinh dưỡng nóng hổi, đảm bảo vệ sinh an toàn thực phẩm, thực đơn đổi món mỗi ngày.',
      'Phòng nghỉ trưa máy lạnh sạch sẽ, tách biệt không gian học tập giúp trẻ ngủ sâu tái tạo năng lượng.',
      'Buổi chiều rèn nếp tự học, hoàn thành bài vở và tham gia hoạt động kỹ năng trước khi phụ huynh đón.',
    ],
    actionHint: 'Tính nhanh chi phí học + bán trú (+{{addons.boarding.price}}) trong công cụ Dự toán 30s.',
  },
  {
    orderNum: 14,
    pillar: 2,
    coverCode: 'B-14',
    title: 'Rèn chữ, rèn tính cẩn thận: Nền móng của tư duy logic ở học sinh Lớp 1–5',
    linkedModule: 'Khối Tiểu học · Rèn nền tảng',
    linkedCourseId: 'course-cap1',
    focusAngle: 'Nét chữ ngay ngắn đi liền với tư duy trình bày rõ ràng — nền tảng giúp học sinh hạn chế tối đa lỗi tính toán cẩu thả về sau.',
    keyPoints: [
      'Chỉnh từng nét cầm bút, tư thế ngồi chống cận thị và gù lưng trong nhóm nhỏ tối đa {{stats.group_size_max}} học sinh.',
      'Rèn thói quen đọc kỹ đề, gạch chân dữ kiện và kiểm tra lại đáp số trước khi gấp vở.',
      'Tuyên dương vở sạch chữ đẹp mỗi tuần giúp các bé hào hứng tự giác rèn luyện.',
    ],
    actionHint: 'Tìm hiểu lộ trình rèn nền tảng Tiểu học (Lớp 1–5) với học phí {{courses.primary_skills.price}}/tháng.',
  },
  {
    orderNum: 15,
    pillar: 2,
    coverCode: 'B-15',
    title: 'Kỹ năng đọc hiểu và tóm tắt ý: Chìa khóa giúp trẻ không "ngợp" trước đề thi mở',
    linkedModule: 'Cẩm nang · Ngữ Văn nền tảng',
    focusAngle: 'Đề thi mới dài và gắn với ngữ liệu thực tế; trẻ đọc hiểu tốt sẽ làm bài tự tin ở cả Ngữ Văn, Toán lời văn và KHTN.',
    keyPoints: [
      'Hướng dẫn kỹ thuật 3 màu bút: gạch chân câu hỏi chính, từ khóa điều kiện và ý dẫn chứng.',
      'Luyện tóm tắt 1 đoạn văn dài thành 3 gạch đầu dòng ngắn gọn ngay trong giờ trả bài.',
      'Kết hợp hệ thống {{stats.lesson_preps_count}}+ bài soạn riêng tóm tắt ý trọng tâm dễ hiểu.',
    ],
    actionHint: 'Tham khảo các mẫu Bài soạn trọng tâm trong Thư viện Học liệu Nhân Trí.',
  },
  {
    orderNum: 16,
    pillar: 2,
    coverCode: 'B-16',
    title: 'Cú sốc chuyển cấp Lớp 5 lên Lớp 6: 5 thay đổi lớn phụ huynh cần chuẩn bị từ hè',
    linkedModule: 'Gói Cấp 2 ({{courses.thcs_full.price}})',
    linkedCourseId: 'course-cap2',
    focusAngle: 'Từ 1 cô chủ nhiệm sang hơn 10 thầy cô bộ môn cùng môn tích hợp KHTN và Lịch sử – Địa lí khiến nhiều em Lớp 6 hụt hơi đầu năm.',
    keyPoints: [
      'Làm quen phương pháp ghi chép nhanh, tự quản lý nhiều quyển vở và phân bổ thời gian học 8 môn tính điểm.',
      'Gói THCS trọn gói ({{courses.thcs_full.price}}/tháng) bao gồm đầy đủ Toán, Văn, Anh, KHTN, Tin học và ca Trả bài mỗi ngày.',
      'Nhóm lớp được xếp sát theo trường THCS Lý Thường Kiệt, Nguyễn Trãi, Bình Khánh, THSP.',
    ],
    actionHint: 'Dự toán học phí Lớp 6 trọn gói và nhận lộ trình chuyển cấp miễn phí.',
  },
  {
    orderNum: 17,
    pillar: 2,
    coverCode: 'B-17',
    title: 'Thói quen "Soạn bài trước khi đến lớp" cùng Kho {{stats.lesson_preps_count}}+ Bài soạn riêng',
    linkedModule: 'Thư viện Bài soạn riêng',
    focusAngle: 'Chỉ cần 15 phút đọc trước Bài soạn riêng của Nhân Trí, học sinh đã nắm 60% khung bài mới trước khi nghe giảng ở trường.',
    keyPoints: [
      'Mỗi bài soạn trong kho {{stats.lesson_preps_count}}+ tài liệu đều chắt lọc kiến thức cốt lõi, ví dụ trực quan và lỗi sai cần tránh.',
      'Tích hợp trực tiếp vào Checklist hằng ngày trong Cổng Học sinh để các em mở đọc chỉ với 1 chạm.',
      'Giáo viên quản nhiệm kiểm tra vở soạn ngay đầu ca, hình thành tính chủ động bền vững.',
    ],
    actionHint: 'Khám phá danh mục Thư viện Bài soạn riêng theo khối lớp ngay trên trang chủ.',
  },
  {
    orderNum: 18,
    pillar: 2,
    coverCode: 'B-18',
    title: 'Dạy con quản lý thời gian bằng Time-blocking đơn giản từ năm Lớp 6',
    linkedModule: 'TKB · Google Calendar',
    focusAngle: 'Chia ngày thành các khung giờ rõ ràng cho học trường – ăn nghỉ – soạn trả bài – vận động giúp trẻ học hiệu quả mà không thức khuya.',
    keyPoints: [
      'Thời khóa biểu cá nhân hóa của Nhân Trí tự động đồng bộ lịch Sáng/Chiều/Tối lên Google Calendar.',
      'Tự động tách biệt khung giờ học văn hóa và khung giờ nghỉ ngơi, vui chơi lành mạnh.',
      'Trẻ học được kỹ năng tự quản lý lịch trình ngay từ cấp THCS.',
    ],
    actionHint: 'Xem tính năng Thời khóa biểu cá nhân & đồng bộ lịch tại Cổng Học sinh.',
  },
  {
    orderNum: 19,
    pillar: 2,
    coverCode: 'B-19',
    title: 'Đưa rước an toàn (+{{addons.shuttle.price}}) & Điểm danh tức thì cho phụ huynh Long Xuyên',
    linkedModule: 'Dịch vụ Đưa rước · Cổng PH',
    focusAngle: 'Dịch vụ đưa rước tận trường học tại Long Xuyên (+{{addons.shuttle.price}}/tháng) kết hợp báo điểm danh tức thì về điện thoại phụ huynh.',
    keyPoints: [
      'Đón học sinh đúng cổng trường THCS/Tiểu học theo giờ tan học thực tế, đưa về Cơ sở 1 (35 Lý Thường Kiệt) hoặc Cơ sở 2 (80B Lê Lợi).',
      'Quét mã QR điểm danh ngay khi học sinh vào sảnh trung tâm và hiển thị tức thì trên thẻ "Hôm nay con thế nào?".',
      'Phụ huynh hoàn toàn an tâm ngay cả trong những ngày mưa lớn hoặc tăng ca đột xuất.',
    ],
    actionHint: 'Chọn tùy chọn Đưa rước (+{{addons.shuttle.price}}) trong công cụ Dự toán 30s.',
  },
  {
    orderNum: 20,
    pillar: 2,
    coverCode: 'B-20',
    title: 'Vì sao nền tảng vững ở Lớp 6–7 quyết định 70% sự nhàn nhã ở năm thi Lớp 9?',
    linkedModule: 'Ưu đãi 12 tháng (-{{discounts.annual_pct}}%)',
    linkedCourseId: 'course-cap2',
    focusAngle: 'Kiến thức Đại số, Hình học phẳng và KHTN Lớp 6–7 là gốc rễ trực tiếp của đề thi Tuyển sinh vào Lớp 10.',
    keyPoints: [
      'Học chắc từ Lớp 6–7 giúp học sinh Lớp 9 không phải chạy đua học nhồi đêm khuya.',
      'Gắn bó trọn năm học 12 tháng được áp dụng ưu đãi -{{discounts.annual_pct}}% trên học phí chính khóa.',
      'Cộng dồn thêm ưu đãi gia đình nhiều con (-{{discounts.sibling_2_pct}}% đến -{{discounts.sibling_4_pct}}%) giúp tối ưu ngân sách dài hạn.',
    ],
    actionHint: 'Thử bật chế độ Đóng trước 12 tháng (-{{discounts.annual_pct}}%) trên bảng Dự toán 30s.',
  },

  // ================= TRỤ CỘT 3: BỘ MÔN & LUYỆN THI (21–30) =================
  {
    orderNum: 21,
    pillar: 3,
    coverCode: 'C-21',
    title: 'Xóa nỗi sợ Hình học THCS: Phân tích ngược kết hợp luyện {{stats.exam_sets_count}}+ đề chuẩn',
    linkedModule: 'Thư viện Đề thi · Lớp Toán',
    linkedCourseId: 'course-cap2',
    focusAngle: 'Phương pháp sơ đồ phân tích ngược giúp học sinh biết bắt đầu vẽ hình và chọn định lý từ đâu thay vì ngồi nhìn đề bế tắc.',
    keyPoints: [
      'Mỗi bài toán hình được tách thành 3 tầng: Cần chứng minh gì → Cần điều kiện trung gian nào → Giả thiết đã cho gì.',
      'Thực hành trực tiếp trên {{stats.exam_sets_count}}+ bộ đề chuẩn GDPT 2018 có lời giải chi tiết từng bước.',
      'Cô Mẫn và đội ngũ GV Toán kèm sửa cách trình bày chuẩn chấm điểm thi Tuyển sinh 10.',
    ],
    actionHint: 'Mở Thư viện Đề thi chuẩn để xem thử các bộ đề Toán THCS Long Xuyên.',
  },
  {
    orderNum: 22,
    pillar: 3,
    coverCode: 'C-22',
    title: 'Môn Khoa học Tự nhiên (Lý – Hóa – Sinh) GDPT 2018: Cách chống học lệch cho học sinh THCS',
    linkedModule: 'Gói Cấp 2 Trọn gói',
    linkedCourseId: 'course-cap2',
    focusAngle: 'Tích hợp 3 phân môn Lý – Hóa – Sinh trong 1 môn KHTN đòi hỏi giáo viên chuyên sâu từng phân môn phối hợp giảng dạy.',
    keyPoints: [
      'Tại Nhân Trí, từng phân môn Vật lí, Hóa học, Sinh học được phụ trách bởi thầy cô đúng chuyên ngành (Thầy Đặng, Cô Thoa, Cô Yên, Thầy Nam...).',
      'Tránh tình trạng học sinh chỉ giỏi 1 phân môn mà hổng 2 phân môn còn lại khi bước vào Lớp 10 chọn tổ hợp.',
      'Gói Cấp 2 trọn gói ({{courses.thcs_full.price}}/tháng) đã bao gồm đầy đủ KHTN và ca phụ đạo thí nghiệm – bài tập.',
    ],
    actionHint: 'Đăng ký gói THCS Trọn gói để được kèm chắc cả 3 mạch Lý – Hóa – Sinh.',
  },
  {
    orderNum: 23,
    pillar: 3,
    coverCode: 'C-23',
    title: 'Chinh phục Ngữ Văn chương trình mới: Khi đề thi không còn dùng văn mẫu SGK',
    linkedModule: 'Lớp Ngữ Văn (Cô Nhung/Cô Thu)',
    linkedCourseId: 'course-cap2',
    focusAngle: 'Đề thi Ngữ Văn GDPT 2018 sử dụng 100% ngữ liệu ngoài sách giáo khoa — học sinh cần công cụ tư duy đọc hiểu và viết sáng tạo.',
    keyPoints: [
      'Cô Nhung và Cô Thu hướng dẫn học sinh nắm chắc đặc trưng thể loại (thơ, truyện ngắn, nghị luận, văn bản thông tin).',
      'Luyện lập dàn ý nhanh trong 5 phút và diễn đạt giàu cảm xúc bằng chính vốn sống của học sinh.',
      'Sửa bài viết chi tiết từng câu chữ giúp học sinh tăng rõ rệt điểm bài kiểm tra giữa kỳ & cuối kỳ.',
    ],
    actionHint: 'Xem lịch các lớp Ngữ Văn THCS & THPT trong Bộ lọc Giáo viên.',
  },
  {
    orderNum: 24,
    pillar: 3,
    coverCode: 'C-24',
    title: 'Tiếng Anh THCS & THPT: Thoát bẫy "học vẹt ngữ pháp" để tăng phản xạ đọc hiểu',
    linkedModule: 'Lớp Anh · Video TikTok 30s',
    focusAngle: 'Kết hợp ngữ pháp trọng tâm, từ vựng theo chủ điểm và kỹ năng đọc hiểu đoạn văn dài chuẩn đề thi mới.',
    keyPoints: [
      'Cô Lan và Cô Trang rèn kỹ thuật đoán nghĩa từ trong ngữ cảnh và quản lý thời gian làm đề 60 phút.',
      'Hệ thống hóa các bẫy ngữ pháp thường gặp qua chuỗi bài luyện ngắn và video ôn nhanh trên kênh truyền thông Nhân Trí.',
      'Tích hợp bài kiểm tra từ vựng ngay trong ca Trả bài hằng ngày.',
    ],
    actionHint: 'Đăng ký kiểm tra năng lực Tiếng Anh đầu vào để xếp đúng nhóm trình độ.',
  },
  {
    orderNum: 25,
    pillar: 3,
    coverCode: 'C-25',
    title: '"Thời điểm vàng" Lớp 8–9: Lộ trình 3 giai đoạn ôn thi vào Lớp 10 công lập tại An Giang',
    linkedModule: 'Gói Luyện thi Lớp 10',
    linkedCourseId: 'course-cap2',
    focusAngle: 'Bắt đầu chắc gốc từ Lớp 8 và tăng tốc luyện đề Lớp 9 giúp học sinh tự tin đậu nguyện vọng 1 tại Long Xuyên.',
    keyPoints: [
      'Giai đoạn 1 (Học kỳ 1): Hoàn thiện vững kiến thức nền tảng và khóa sạch các dạng bài cơ bản ăn trọn 7–8 điểm.',
      'Giai đoạn 2 (Học kỳ 2): Chuyên đề vận dụng – vận dụng cao bám sát cấu trúc đề Sở GD&ĐT An Giang.',
      'Giai đoạn 3 (Về đích): Thi thử định kỳ trên kho {{stats.exam_sets_count}}+ đề chuẩn kết hợp AI gom lỗi sai để vá ngay.',
    ],
    actionHint: 'Nhắn Zalo Cô Mẫn (0383.88.45.75) để nhận lộ trình luyện thi Lớp 10 cá nhân hóa.',
  },
  {
    orderNum: 26,
    pillar: 3,
    coverCode: 'C-26',
    title: 'Chiến lược chinh phục THPT Chuyên Thoại Ngọc Hầu: Từ nền tảng đến tư duy nâng cao',
    linkedModule: 'Kho đề chuyên · GV chuyên môn',
    linkedCourseId: 'course-cap2',
    focusAngle: 'Xây dựng tư duy giải toán, văn, anh và khoa học chuyên sâu có hệ thống cho học sinh mục tiêu trường Chuyên tại An Giang.',
    keyPoints: [
      'Đánh giá năng lực phân tầng để xếp vào nhóm nâng cao tối đa {{stats.group_size_max}} học sinh cùng mục tiêu.',
      'Luyện chuyên đề nâng cao song song với việc giữ vững điểm tuyệt đối ở đề điều kiện.',
      'Theo sát tâm lý phòng thi và kỹ thuật trình bày khoa học để không mất điểm đáng tiếc.',
    ],
    actionHint: 'Đăng ký đánh giá đầu vào nhóm luyện thi Chuyên Thoại Ngọc Hầu.',
  },
  {
    orderNum: 27,
    pillar: 3,
    coverCode: 'C-27',
    title: 'Lớp 10 chọn tổ hợp môn sao cho đúng? Tư vấn định hướng ngay từ đầu cấp THPT',
    linkedModule: 'Gói Cấp 3 ({{courses.thpt_subject.price}})',
    linkedCourseId: 'course-cap3',
    focusAngle: 'Chọn tổ hợp môn Lớp 10 gắn liền với ngành đại học 3 năm sau — cần cân nhắc năng lực thật, sở thích và xu hướng tuyển sinh.',
    keyPoints: [
      'Gói THPT linh hoạt đăng ký từng môn ({{courses.thpt_subject.price}} / môn / tháng): Toán, Văn, Anh, Lý, Hóa, Sinh.',
      'Đóng 12 tháng giảm ngay -{{discounts.annual_pct}}%, học sinh dễ dàng điều chỉnh số môn theo nhu cầu từng học kỳ.',
      'Thầy cô cố vấn trực tiếp giúp phụ huynh và học sinh chọn tổ hợp hài hòa nhất.',
    ],
    actionHint: 'Kéo thanh trượt chọn số môn THPT ngay trong bảng Dự toán 30s.',
  },
  {
    orderNum: 28,
    pillar: 3,
    coverCode: 'C-28',
    title: 'Giải mã các kỳ thi ĐGNL (V-ACT, V-SAT, Bộ Công an, HCMUE): Xu hướng tuyển sinh mới',
    linkedModule: 'Lớp luyện thi ĐGNL Cấp 3',
    linkedCourseId: 'course-cap3',
    focusAngle: 'Tuyển sinh Đại học ngày càng mở rộng chỉ tiêu Đánh giá năng lực — đòi hỏi kỹ năng đọc hiểu dữ liệu, tư duy logic và phản xạ tốc độ.',
    keyPoints: [
      'Làm quen sớm từ Lớp 11–12 với cấu trúc câu hỏi Đúng/Sai, Trả lời ngắn và Tư duy khoa học liên môn.',
      'Luyện đề định kỳ có bấm giờ chuẩn trên Thư viện Đề thi Nhân Trí ({{stats.exam_sets_count}}+ bộ đề).',
      'Phân tích chi tiết điểm yếu từng mảng kiến thức để tập trung ôn trúng đích.',
    ],
    actionHint: 'Xem các bộ đề thử ĐGNL trong Thư viện Đề thi chuẩn Nhân Trí.',
  },
  {
    orderNum: 29,
    pillar: 3,
    coverCode: 'C-29',
    title: 'Ca tối linh hoạt 17h30–19h00 & 19h00–20h30: Thiết kế lịch học thông minh cho THPT',
    linkedModule: 'Dự toán 30s (Thanh trượt môn)',
    linkedCourseId: 'course-cap3',
    focusAngle: 'Học sinh THPT thường kín lịch 2 buổi trên trường — hai khung ca tối khoa học giúp các em vẫn có thời gian nghỉ ngơi và tự học.',
    keyPoints: [
      'Ca 1 (17h30–19h00) và Ca 2 (19h00–20h30) bố trí khoa học tại Cơ sở 1 & Cơ sở 2 Long Xuyên.',
      'Hệ thống tự động kiểm tra chống trùng ca giữa các môn Toán, Lý, Hóa, Anh, Văn, Sinh.',
      'Chi phí minh bạch {{courses.thpt_subject.price}} / môn / tháng, ưu đãi -{{discounts.annual_pct}}% khi đăng ký trọn năm.',
    ],
    actionHint: 'Dùng thanh trượt chọn môn THPT trên Dự toán 30s để xem chi phí ngay.',
  },
  {
    orderNum: 30,
    pillar: 3,
    coverCode: 'C-30',
    title: 'Vượt qua "khủng hoảng điểm số" giữa kỳ: Quy trình vá lỗ hổng kiến thức trong 14 ngày',
    linkedModule: 'Học bạ Online AI · Học thử',
    focusAngle: 'Khi điểm kiểm tra dưới 5.0 hoặc sụt giảm đột ngột, hệ thống Học bạ Online tự động kích hoạt quy trình kèm bù 14 ngày.',
    keyPoints: [
      'Phụ huynh chỉ cần chụp ảnh bài kiểm tra hoặc bảng điểm trường gửi lên Học bạ Online Nhân Trí.',
      'Hệ thống tự động phát hiện môn yếu (< 5.0 hoặc giảm >= 1.5 điểm) và gắn ngay bài tập ôn vào Checklist hằng ngày.',
      'Tổ GV Trả bài kèm riêng 1-1 trong 14 ngày cho đến khi học sinh lấy lại phong độ.',
    ],
    actionHint: 'Xem Demo Học bạ Online & Quy trình Can thiệp Kịp thời ngay trên trang chủ.',
  },

  // ================= TRỤ CỘT 4: CHUYỂN ĐỔI SỐ & AI (31–40) =================
  {
    orderNum: 31,
    pillar: 4,
    coverCode: 'D-31',
    title: 'AI trong giáo dục: Là "trợ lý của thầy cô", không phải công cụ làm bài hộ học sinh',
    linkedModule: 'Học bạ Online AI',
    focusAngle: 'Nhân Trí ứng dụng công nghệ để tự động hóa khâu đối chiếu điểm số và tổng hợp lỗi sai, giúp thầy cô có thêm thời gian kèm trực tiếp học trò.',
    keyPoints: [
      'Học sinh vẫn tự suy nghĩ, tự viết tay và tự trả bài trực tiếp — không dùng AI để giải hộ bài tập.',
      'Công nghệ chỉ hỗ trợ giáo viên đọc nhanh bảng điểm trường, phát hiện sớm lỗ hổng và gửi báo cáo minh bạch cho phụ huynh.',
      'Giữ trọn giá trị nhân văn của người thầy trong kỷ nguyên công nghệ.',
    ],
    actionHint: 'Khám phá Học bạ Online chuẩn Thông tư 22/2021 ngay trên Cổng Phụ huynh.',
  },
  {
    orderNum: 32,
    pillar: 4,
    coverCode: 'D-32',
    title: 'Giải mã "Học bạ Online AI": Chụp 1 trang giấy, thấu hiểu 10 lỗ hổng kiến thức',
    linkedModule: 'Demo Học bạ AI · Cổng PH',
    focusAngle: 'Tải ảnh bảng điểm trường hoặc bài kiểm tra giấy lên hệ thống để tự động đối chiếu ĐGTX, GK, CK và tính TBM chuẩn Thông tư 22/2021.',
    keyPoints: [
      'Hiển thị rõ đủ 8 môn tính điểm và 4 môn nhận xét Đạt/Chưa đạt theo chuẩn GDPT 2018.',
      'Cơ chế ưu tiên số liệu thật từ trường và lưu nhật ký đối chiếu minh bạch mọi thay đổi.',
      'Biểu đồ so sánh điểm luyện tại trung tâm và điểm thực tế trên trường giúp nhìn rõ đà tiến bộ.',
    ],
    actionHint: 'Xem ngay phần Demo Học bạ Online & Case Study tiến bộ trên trang chủ.',
  },
  {
    orderNum: 33,
    pillar: 4,
    coverCode: 'D-33',
    title: 'Báo cáo Zalo & Thẻ "Hôm nay con thế nào?": Nắm bắt tiến bộ của con trong 10 giây',
    linkedModule: 'Cổng Phụ huynh (?mode=PARENT)',
    focusAngle: 'Không cần lội hàng trăm tin nhắn nhóm — mọi thông tin chuyên cần, trả bài và điểm mới của con hiện gọn trong 3 thẻ trực quan.',
    keyPoints: [
      'Thẻ 1: Chuyên cần hôm nay (giờ điểm danh, cơ sở, phòng học).',
      'Thẻ 2: Trạng thái ca Trả bài & Soạn bài 1-1 cùng nhận xét trực tiếp của giáo viên.',
      'Thẻ 3: Điểm kiểm tra mới nhất, công nợ học phí minh bạch và nút kết nối Zalo Cô Mẫn.',
    ],
    actionHint: 'Mở Cổng Phụ huynh (?mode=PARENT) và đăng nhập nhanh bằng SĐT hoặc Mã HS.',
  },
  {
    orderNum: 34,
    pillar: 4,
    coverCode: 'D-34',
    title: 'Bài toán trùng tiết Thể dục: Cách TKB tự động xếp ca bù tối 17h30–19h00',
    linkedModule: 'Nút Báo nghỉ & Xếp bù 1 chạm',
    focusAngle: 'Học sinh Long Xuyên thường đột xuất học Thể dục trái buổi — chỉ 1 chạm trên Cổng Phụ huynh để chuyển sang ca bù tối 17h30–19h00.',
    keyPoints: [
      'Phụ huynh chọn ngày trùng lịch Thể dục và bấm gửi yêu cầu học bù trực tiếp trên điện thoại.',
      'Yêu cầu tự động chuyển vào hàng đợi điều phối của CMS và thông báo ngay cho giáo viên phụ trách.',
      'Học sinh không bị mất bài, không phải tự xoay xở chép bài của bạn.',
    ],
    actionHint: 'Trải nghiệm nút Báo nghỉ & Xếp ca bù 1 chạm trong Cổng Phụ huynh.',
  },
  {
    orderNum: 35,
    pillar: 4,
    coverCode: 'D-35',
    title: 'Checklist Trả bài số hóa kết hợp Bài soạn riêng: Rèn tính tự giác mỗi ngày',
    linkedModule: 'Cổng Học sinh · Kho Bài soạn',
    focusAngle: 'Mỗi ngày học sinh tick hoàn thành 3 việc nhỏ: Soạn bài trước · Làm bài tập · Ôn câu sai — tích lũy thói quen tự học suốt đời.',
    keyPoints: [
      'Gắn trực tiếp đường dẫn mở nhanh {{stats.lesson_preps_count}}+ Bài soạn riêng và {{stats.exam_sets_count}}+ Bộ đề luyện tập.',
      'Học sinh đăng nhập siêu tốc bằng Mã HS + 4 số cuối SĐT phụ huynh, không cần email phức tạp.',
      'Phụ huynh và giáo viên theo dõi tỷ lệ hoàn thành checklist hằng ngày.',
    ],
    actionHint: 'Mở Cổng Học sinh để xem Checklist học tập và Kho Bài soạn riêng.',
  },
  {
    orderNum: 36,
    pillar: 4,
    coverCode: 'D-36',
    title: 'Cố vấn Tư vấn 24/7 đồng bộ dữ liệu sống: Hỏi nhanh học phí, lịch học ngay trong đêm',
    linkedModule: 'Chatbot Cố vấn 24/7',
    focusAngle: 'Mọi thay đổi đơn giá khóa học, ưu đãi hay số lượng giáo viên trong CMS đều đồng bộ tức thì vào Cố vấn Tư vấn 24/7.',
    keyPoints: [
      'Trả lời chính xác ngay lập tức giá gói Tiểu học ({{courses.primary_skills.price}}), THCS ({{courses.thcs_full.price}}), THPT ({{courses.thpt_subject.price}}/môn) và 4 khóa STEM.',
      'Giải đáp rõ ràng về bán trú (+{{addons.boarding.price}}), đưa rước (+{{addons.shuttle.price}}) và lịch bù Thể dục.',
      'Hoạt động ổn định 24/7, kết nối mượt sang Zalo Cô Mẫn khi phụ huynh cần xếp lớp chi tiết.',
    ],
    actionHint: 'Đặt câu hỏi ngay cho Cố vấn Tư vấn 24/7 tại khu vực Dự toán 30s.',
  },
  {
    orderNum: 37,
    pillar: 4,
    coverCode: 'D-37',
    title: 'Minh bạch tài chính với "Dự toán 30 giây": Tự động tính ưu đãi theo thời gian thực',
    linkedModule: 'Công cụ Dự toán 30s',
    focusAngle: 'Không mập mờ học phí, không phát sinh chi phí ẩn — phụ huynh tự chọn cấp học, môn học, STEM, bán trú và thấy ngay tổng chi phí.',
    keyPoints: [
      'Tự động cộng dồn ưu đãi đóng nguyên năm (-{{discounts.annual_pct}}%) và ưu đãi gia đình nhiều con (-{{discounts.sibling_2_pct}}% đến -{{discounts.sibling_4_pct}}%).',
      'Hỗ trợ tính đồng thời cả khối Văn hóa 3 cấp và 4 khóa Công nghệ STEM Độc bản.',
      'Bấm 1 chạm để gửi thẳng cấu hình đã tính kèm đăng ký học thử cho Cô Mẫn.',
    ],
    actionHint: 'Thử ngay công cụ Dự toán học phí 30 giây ngay trên trang chủ.',
  },
  {
    orderNum: 38,
    pillar: 4,
    coverCode: 'D-38',
    title: 'Cách Nhân Trí dùng hạ tầng số để giảm 80% giấy tờ, tăng thời gian thầy kèm trò',
    linkedModule: 'CMS vận hành (?view=cms)',
    focusAngle: 'Thay vì mất hàng giờ chép sổ điểm danh và cộng bảng điểm thủ công, giáo viên Nhân Trí thao tác 1 chạm để dành trọn tâm sức dạy học.',
    keyPoints: [
      'Điểm danh nhóm {{stats.group_size_max}} học sinh và ghi nhận xét trả bài chỉ mất 30 giây cuối buổi.',
      'Nhập bảng điểm Excel nhiều lớp và đối chiếu ảnh điểm trường chuẩn Thông tư 22 ngay trên CMS.',
      'Đồng bộ tức thì qua hạ tầng đám mây Cloudflare D1, KV và R2 tốc độ cao.',
    ],
    actionHint: 'Hệ thống vận hành chuẩn hóa giúp mỗi giờ lên lớp của thầy cô đạt hiệu quả cao nhất.',
  },
  {
    orderNum: 39,
    pillar: 4,
    coverCode: 'D-39',
    title: 'An toàn dữ liệu và chuẩn mực sư phạm trên không gian mạng nội bộ',
    linkedModule: 'Góc Lớp Học Nhân Trí',
    focusAngle: 'Bảo vệ tuyệt đối thông tin học sinh: ảnh học bạ lưu riêng tư theo chính chủ, bài đăng cộng đồng kiểm duyệt chuẩn mực sư phạm.',
    keyPoints: [
      'Phân quyền chặt chẽ giữa Quản trị viên, Giáo viên, Phụ huynh và Học sinh — không ai xem được điểm số của học sinh khác.',
      'Góc Lớp Học Nhân Trí chỉ mở cho thành viên đã xác thực và có bộ lọc ngôn từ sư phạm tích cực.',
      'Tài liệu học tập lưu trữ an toàn trên vùng bảo vệ riêng của trung tâm.',
    ],
    actionHint: 'Phụ huynh và học sinh đăng nhập an toàn qua Cổng Phụ huynh hoặc Cổng Học sinh.',
  },
  {
    orderNum: 40,
    pillar: 4,
    coverCode: 'D-40',
    title: 'Lớp học kết hợp tại Long Xuyên: Tiếp cận kho đề chuẩn quốc gia ngay tại địa phương',
    linkedModule: 'Kho Đề thi · Thư viện đa kênh',
    focusAngle: 'Học sinh Long Xuyên không cần đi xa vẫn được tiếp cận kho {{stats.exam_sets_count}}+ đề chuẩn GDPT 2018 và {{stats.lesson_preps_count}}+ bài soạn tinh tuyển.',
    keyPoints: [
      'Học trực tiếp tại lớp cùng thầy cô địa phương am hiểu sát đề thi từng trường Long Xuyên.',
      'Luyện thêm ở nhà qua kho đề trực tuyến chấm điểm tức thì và giải thích chi tiết từng câu.',
      'Kết nối đa kênh Facebook, YouTube, TikTok và Zalo OA cho trải nghiệm học tập xuyên suốt.',
    ],
    actionHint: 'Trải nghiệm Thư viện Đề thi chuẩn và Thư viện truyền thông đa kênh ngay hôm nay.',
  },

  // ================= TRỤ CỘT 5: VĂN HÓA & GIA ĐÌNH (41–50) =================
  {
    orderNum: 41,
    pillar: 5,
    coverCode: 'E-41',
    title: 'Phía sau một buổi trả bài: Chuyện nghề thầm lặng của Tổ Giáo viên Trả kiểm bài',
    linkedModule: 'Đội ngũ {{stats.teachers_count}} GV',
    focusAngle: 'Không chỉ chấm đúng sai, Tổ Giáo viên Trả kiểm bài kiên nhẫn ngồi cạnh sửa từng phép tính, dò từng từ vựng cho đến khi học sinh hiểu hẳn.',
    keyPoints: [
      'Đội ngũ {{stats.teachers_count}} thầy cô chia 2 tuyến rõ ràng: Giáo viên Bộ môn giảng sâu và Giáo viên Quản nhiệm kèm sát từng em.',
      'Mỗi nhóm tối đa {{stats.group_size_max}} học sinh giúp thầy cô nhớ rõ tính cách, điểm mạnh và thói quen hay sai của từng bạn.',
      'Sự kiên nhẫn và ấm áp của thầy cô là điểm tựa giúp nhiều học sinh trung bình vươn lên Khá – Giỏi.',
    ],
    actionHint: 'Xem danh sách Đội ngũ Giáo viên đứng lớp và chọn nhóm học phù hợp.',
  },
  {
    orderNum: 42,
    pillar: 5,
    coverCode: 'E-42',
    title: 'Góc Lớp Học Nhân Trí: Khi lời khen của thầy và cái gật đầu của cha mẹ tiếp lửa cho con',
    linkedModule: 'Góc Lớp Học Nhân Trí',
    focusAngle: 'Không gian kết nối tích cực giữa Thầy – Trò – Phụ huynh nơi những bức ảnh vở sạch, bài điểm cao và khoảnh khắc vui học được lan tỏa.',
    keyPoints: [
      'Phụ huynh xem được không khí học tập thật của con tại Cơ sở 1 & Cơ sở 2 mỗi tuần.',
      'Những bình luận động viên từ cha mẹ và thầy cô tạo động lực tinh thần lớn cho các em.',
      'Hoàn toàn khép kín, văn minh và không có nội dung gây xao nhãng.',
    ],
    actionHint: 'Đăng nhập Cổng Phụ huynh để tương tác cùng Góc Lớp Học Nhân Trí.',
  },
  {
    orderNum: 43,
    pillar: 5,
    coverCode: 'E-43',
    title: 'Tuyên dương học sinh tiến bộ vượt bậc: Tôn vinh cả bước tiến từ 5 điểm lên 7 điểm',
    linkedModule: 'Case Study tiến bộ',
    focusAngle: 'Ở Nhân Trí, mọi nỗ lực vượt qua chính mình đều xứng đáng được trân trọng — không chỉ vinh danh học sinh đứng đầu.',
    keyPoints: [
      'Ghi nhận cụ thể từng cú bứt phá sau 4–8 tuần rèn nền tảng và trả bài đều đặn.',
      'Học sinh tăng sự tự tin khi thấy sự cố gắng của mình được thầy cô và bố mẹ công nhận.',
      'Tạo văn hóa thi đua lành mạnh, giúp đỡ nhau cùng tiến trong từng nhóm nhỏ.',
    ],
    actionHint: 'Xem các Case Study tiến bộ thực tế tại khu vực Kết quả Học viên trên trang chủ.',
  },
  {
    orderNum: 44,
    pillar: 5,
    coverCode: 'E-44',
    title: 'Đồng hành cùng con tuổi dậy thì (Lớp 7–9): Nghệ thuật lắng nghe khi con ít nói',
    linkedModule: 'Cẩm nang · Zalo Cô Mẫn',
    focusAngle: 'Tuổi 12–15 nhạy cảm và cần sự tôn trọng — cách đặt câu hỏi mở thay vì tra khảo điểm số giúp cha mẹ gần con hơn.',
    keyPoints: [
      'Thay vì hỏi "Hôm nay mấy điểm?", hãy hỏi "Hôm nay ở lớp có bài nào thú vị hoặc làm con thấy khó không?".',
      'Giáo viên quản nhiệm Nhân Trí đóng vai trò cầu nối nhẹ nhàng giữa tâm sự của học sinh và kỳ vọng của phụ huynh.',
      'Phụ huynh có thể trao đổi riêng 1-1 với Cô Mẫn qua Zalo 0383.88.45.75 bất cứ khi nào cần phối hợp.',
    ],
    actionHint: 'Kết nối trực tiếp với Cô Mẫn để cùng xây dựng lộ trình đồng hành tâm lý cho con.',
  },
  {
    orderNum: 45,
    pillar: 5,
    coverCode: 'E-45',
    title: 'Giữ sức khỏe mùa thi: Ngủ đủ, ăn đúng và chiến lược ôn tập không kiệt sức',
    linkedModule: 'Lịch ôn thi khoa học',
    focusAngle: 'Não bộ chỉ ghi nhớ sâu khi được ngủ đủ giấc — chiến lược ôn cuốn chiếu sớm giúp học sinh mùa thi luôn tỉnh táo và khỏe mạnh.',
    keyPoints: [
      'Kết thúc ca học tối trước 20h30, ưu tiên ôn trọng tâm bằng sơ đồ thay vì thức trắng đêm.',
      'Kết hợp bữa ăn bán trú đủ chất và phân bổ đều khối lượng luyện đề theo từng tuần.',
      'Học sinh giữ được phong độ ổn định nhất ngay trong ngày thi chính thức.',
    ],
    actionHint: 'Xem thời khóa biểu ôn thi khoa học dành cho học sinh Lớp 9 và Lớp 12.',
  },
  {
    orderNum: 46,
    pillar: 5,
    coverCode: 'E-46',
    title: 'Phong trào "Tuần lễ Vở sạch – Bài đủ": Cách Nhân Trí rèn kỷ luật tự thân',
    linkedModule: 'Phong trào Góc Lớp Học',
    focusAngle: 'Biến thói quen trình bày sạch đẹp và hoàn thành bài tập đúng hạn thành niềm vui thi đua tích cực mỗi tuần.',
    keyPoints: [
      'Tổ GV Trả bài chấm điểm sạch đẹp, đủ bài soạn và trao huy hiệu khen thưởng cuối tuần.',
      'Học sinh dần hình thành tính gọn gàng, cẩn thận không chỉ trong vở học mà cả trong sinh hoạt.',
      'Hình ảnh những trang vở mẫu đẹp được chia sẻ truyền cảm hứng trên Góc Lớp Học.',
    ],
    actionHint: 'Cùng theo dõi bảng tuyên dương hằng tuần tại Trung Tâm Nhân Trí.',
  },
  {
    orderNum: 47,
    pillar: 5,
    coverCode: 'E-47',
    title: 'Chính sách "Gia đình đồng hành": Cộng dồn ưu đãi nhiều con (-{{discounts.sibling_2_pct}}%+) & đóng năm',
    linkedModule: 'Dự toán 30s · Zalo OA',
    focusAngle: 'Chia sẻ gánh nặng tài chính cùng các gia đình gửi từ 2 con trở lên tại Long Xuyên với chính sách ưu đãi minh bạch, tự động.',
    keyPoints: [
      'Giảm -{{discounts.sibling_2_pct}}% cho gia đình 2 con, -{{discounts.sibling_3_pct}}% cho 3 con và -{{discounts.sibling_4_pct}}% cho từ 4 con.',
      'Cộng dồn trực tiếp cùng ưu đãi đóng trước nguyên năm 12 tháng (-{{discounts.annual_pct}}%) trên học phí chính khóa.',
      'Phụ huynh tự kiểm tra số tiền tiết kiệm tức thì trên công cụ Dự toán 30 giây.',
    ],
    actionHint: 'Chọn mục "Gia đình gửi nhiều con" trong bảng Dự toán 30s để xem mức tiết kiệm.',
  },
  {
    orderNum: 48,
    pillar: 5,
    coverCode: 'E-48',
    title: 'Kết nối đa kênh (Facebook – YouTube – TikTok – Zalo OA): Học mọi lúc, tập trung đúng lúc',
    linkedModule: 'Thư viện truyền thông đa kênh',
    focusAngle: 'Xây dựng hệ sinh thái nội dung giáo dục ngắn gọn, bổ ích giúp phụ huynh cập nhật tin tức và học sinh ôn mẹo giải nhanh.',
    keyPoints: [
      'Facebook Fanpage cập nhật hình ảnh thực tế lớp học, bảng vàng điểm 10 và lịch khai giảng.',
      'YouTube & TikTok chia sẻ video mẹo giải nhanh Toán, Tiếng Anh, KHTN và sản phẩm STEM học viên.',
      'Zalo OA hỗ trợ tư vấn 1-1 và gửi thông báo lịch học kịp thời.',
    ],
    actionHint: 'Khám phá Thư viện truyền thông đa kênh ngay phía dưới trang chủ.',
  },
  {
    orderNum: 49,
    pillar: 5,
    coverCode: 'E-49',
    title: 'Từ 35 Lý Thường Kiệt & 80B Lê Lợi đến những ước mơ lớn của học trò Long Xuyên',
    linkedModule: 'Giới thiệu Trung tâm (Since 2023)',
    focusAngle: 'Hành trình dựng xây không gian học tập chuẩn mực, ấm áp từ năm 2023 với 2 cơ sở khang trang ngay trung tâm Long Xuyên, An Giang.',
    keyPoints: [
      'Cơ sở 1: 35 Lý Thường Kiệt, P. Long Xuyên, An Giang — phòng học máy lạnh sáng đẹp, vị trí thuận tiện đưa đón.',
      'Cơ sở 2: 80B Lê Lợi, P. Long Xuyên, An Giang — mở rộng không gian chuyên đề, trả bài và phòng thực hành STEM.',
      'Kiên định triết lý "Trao tri thức – Gửi yêu thương" cùng {{stats.teachers_count}} thầy cô tận tâm.',
    ],
    actionHint: 'Ghé thăm trực tiếp Cơ sở 1 hoặc Cơ sở 2 để trải nghiệm không gian học tập thực tế.',
  },
  {
    orderNum: 50,
    pillar: 5,
    coverCode: 'E-50',
    title: 'Thư ngỏ năm học mới: Mời phụ huynh trải nghiệm 1 tuần học thử & đánh giá đầu vào',
    linkedModule: 'Form Học thử 1 chạm',
    focusAngle: 'Mọi lời giới thiệu đều không bằng trải nghiệm thực tế của chính con em mình ngay tại lớp học Nhân Trí.',
    keyPoints: [
      'Đánh giá năng lực đầu vào miễn phí để phụ huynh nắm rõ điểm mạnh và mảng cần bồi dưỡng của con.',
      'Học thử thực tế cùng nhóm nhỏ tối đa {{stats.group_size_max}} học sinh trước khi quyết định đăng ký chính thức.',
      'Chỉ cần điền 3 thông tin đơn giản hoặc nhắn Zalo Cô Mẫn (0383.88.45.75) để giữ suất học thử tuần này.',
    ],
    actionHint: 'Bấm nút "Đăng ký học thử miễn phí" ngay hôm nay để nhận lịch test đầu vào.',
  },

  // ================= TRỤ CỘT 6: HỌC LIỆU & CÔNG NGHỆ ĐỘC BẢN (51–60) =================
  {
    orderNum: 51,
    pillar: 6,
    coverCode: 'F-51',
    title: 'Thư viện Đề thi chuẩn ({{stats.exam_sets_count}}+ bộ): Luyện tư duy mọi lúc rảnh, không học tủ',
    linkedModule: 'Module Kho Đề thi (R2)',
    focusAngle: 'Hệ thống {{stats.exam_sets_count}}+ bộ đề kiểm tra 15 phút, Giữa kỳ, Tuyển sinh 10 và ĐGNL phân loại theo từng trường tại Long Xuyên.',
    keyPoints: [
      'Bao phủ đề sát chuẩn của THCS Lý Thường Kiệt, Nguyễn Trãi, Bình Khánh, THSP và THPT Chuyên Thoại Ngọc Hầu.',
      'Học sinh làm bài trực tuyến có đồng hồ bấm giờ, chấm điểm tự động và xem lời giải chi tiết từng câu.',
      'Tải PDF đề gốc từ kho lưu trữ bảo vệ riêng ngay trong Cổng Học sinh.',
    ],
    actionHint: 'Xem danh mục Thư viện Đề thi chuẩn ngay bên trên mục Tin tức.',
  },
  {
    orderNum: 52,
    pillar: 6,
    coverCode: 'F-52',
    title: 'Thư viện Bài soạn riêng ({{stats.lesson_preps_count}}+ bài): Soạn bài 15 phút trúng trọng tâm',
    linkedModule: 'Module Kho Bài soạn (R2)',
    focusAngle: 'Học liệu độc quyền do tập thể {{stats.teachers_count}} thầy cô Nhân Trí biên soạn riêng theo sách giáo khoa GDPT 2018 mới nhất.',
    keyPoints: [
      'Gồm {{stats.lesson_preps_count}}+ bài soạn ngắn gọn, chia theo tuần học, tóm lược công thức và các bẫy hay mất điểm.',
      'Học sinh chỉ mất 15 phút đọc trước bài mới để tự tin theo kịp tiến độ trên lớp chính.',
      'Đồng bộ thẳng vào Checklist hằng ngày của học sinh và tài liệu giảng dạy của giáo viên.',
    ],
    actionHint: 'Mở Thư viện Bài soạn riêng để xem danh mục theo từng khối lớp.',
  },
  {
    orderNum: 53,
    pillar: 6,
    coverCode: 'F-53',
    title: 'Từ "nghiện game" sang "tư duy lập trình phần mềm": Khi con tự viết ra trò chơi của mình',
    linkedModule: 'Khóa Lập trình ({{courses.software_coding.price}})',
    linkedCourseId: 'software_coding',
    focusAngle: 'Thay vì cấm đoán căng thẳng, hãy dẫn dắt niềm yêu thích máy tính của trẻ sang sáng tạo game, ứng dụng và thuật toán với Scratch & Python.',
    keyPoints: [
      'Học phí công khai {{courses.software_coding.price}} / tháng, sĩ số giới hạn {{stats.group_size_max}} học sinh/nhóm để thầy kèm từng dòng code.',
      'Rèn tư duy chia nhỏ vấn đề, suy luận logic hỗ trợ ngược lại cực mạnh cho môn Toán và Tin học.',
      'Mỗi học viên hoàn thiện sản phẩm phần mềm chạy thật và lưu vào Digital Portfolio cá nhân.',
    ],
    actionHint: 'Chọn tab "Công nghệ Độc bản" trên Dự toán 30s để tính học phí khóa Lập trình.',
  },
  {
    orderNum: 54,
    pillar: 6,
    coverCode: 'F-54',
    title: 'Lập trình Phần cứng & Tự động hóa Arduino – Robotics: Học bằng tay, bớt lệ thuộc màn hình',
    linkedModule: 'Khóa Robotics ({{courses.arduino_robotics.price}})',
    linkedCourseId: 'arduino_robotics',
    focusAngle: 'Lắp mạch điện tử, kết nối cảm biến và lập trình xe robot tự hành ngay tại phòng Lab thực hành Long Xuyên.',
    keyPoints: [
      'Học phí {{courses.arduino_robotics.price}} / tháng — trang bị sẵn bộ KIT vi điều khiển, cảm biến và thiết bị đo an toàn tại trung tâm.',
      'Giúp học sinh nhìn thấy kiến thức Vật lí điện học và Công nghệ sống động ngay trên bàn tay mình.',
      'Phù hợp cho học sinh yêu thích chế tạo và chuẩn bị dự án thi Sáng tạo Khoa học Kỹ thuật.',
    ],
    actionHint: 'Đăng ký buổi trải nghiệm Phòng Lab Arduino & Robotics miễn phí tại Nhân Trí.',
  },
  {
    orderNum: 55,
    pillar: 6,
    coverCode: 'F-55',
    title: 'Sáng tạo Nội dung & Làm Video số: Dạy con làm chủ ống kính thay vì lướt TikTok vô định',
    linkedModule: 'Khóa Video ({{courses.video_creator.price}})',
    linkedCourseId: 'video_creator',
    focusAngle: 'Khóa học độc bản ({{courses.video_creator.price}}/tháng) rèn kỹ năng viết kịch bản, quay dựng phim và thuyết trình tự tin.',
    keyPoints: [
      'Học sinh học cách lập bố cục khung hình, chiếu sáng studio, thu âm sạch và dựng video kể chuyện văn minh.',
      'Tăng mạnh khả năng diễn đạt trước đám đông, hỗ trợ xuất sắc cho các bài thuyết trình trên trường.',
      'Định hướng đạo đức số và sử dụng mạng xã hội như công cụ lan tỏa tri thức tích cực.',
    ],
    actionHint: 'Khám phá lộ trình Khóa Sáng tạo Video trong nhóm Công nghệ Độc bản.',
  },
  {
    orderNum: 56,
    pillar: 6,
    coverCode: 'F-56',
    title: 'Tin học Nâng cao & Độc bản tại Nhân Trí: Hành trang số cho công dân toàn cầu',
    linkedModule: 'Khóa Tin học ({{courses.advanced_it.price}})',
    linkedCourseId: 'advanced_it',
    focusAngle: 'Thành thạo bộ công cụ văn phòng học thuật, dữ liệu bảng tính, an toàn số và định hướng chứng chỉ quốc tế IC3 / MOS.',
    keyPoints: [
      'Học phí {{courses.advanced_it.price}} / tháng — 100% thời lượng thực hành trực tiếp trên máy tính nhóm nhỏ {{stats.group_size_max}} học sinh.',
      'Áp dụng ngay vào soạn báo cáo thực hành, vẽ biểu đồ Excel và thiết kế slide thuyết trình chuẩn mực trên trường.',
      'Trang bị kỹ năng bảo mật thông tin và sử dụng công cụ số thông minh có trách nhiệm.',
    ],
    actionHint: 'Tính ngay chi phí khóa Tin học Nâng cao ({{courses.advanced_it.price}}) trên Dự toán 30s.',
  },
  {
    orderNum: 57,
    pillar: 6,
    coverCode: 'F-57',
    title: 'Vòng lặp khép kín: Làm đề Thư viện → AI gom lỗi → GV Trả bài kèm bù ngay buổi tối',
    linkedModule: 'Học bạ AI · Cổng GV & PH',
    focusAngle: 'Sức mạnh đồng bộ giữa học liệu số và sự kèm cặp trực tiếp tạo nên vòng lặp tiến bộ không đứt gãy cho từng học sinh.',
    keyPoints: [
      'Bước 1: Học sinh làm đề luyện trên kho {{stats.exam_sets_count}}+ bộ đề chuẩn GDPT 2018.',
      'Bước 2: Hệ thống tự động thống kê câu sai và đẩy cảnh báo về Học bạ Online + Checklist.',
      'Bước 3: Giáo viên Trả bài kèm sửa dứt điểm ngay ca học gần nhất và báo cáo kết quả cho phụ huynh.',
    ],
    actionHint: 'Trải nghiệm vòng lặp học tập khép kín khi đăng ký học thử tại Nhân Trí.',
  },
  {
    orderNum: 58,
    pillar: 6,
    coverCode: 'F-58',
    title: 'Xây dựng Hồ sơ Năng lực Số (Digital Portfolio) từ cấp THCS – THPT',
    linkedModule: 'Cổng Học sinh · STEM Showcase',
    linkedCourseId: 'software_coding',
    focusAngle: 'Lưu giữ có hệ thống các dự án lập trình, robot Arduino, video thuyết trình và thành tích học tập làm hành trang tuyển sinh tương lai.',
    keyPoints: [
      'Mỗi học viên khối STEM Độc bản sở hữu trang Hồ sơ Năng lực Số ngay trong Cổng Học sinh.',
      'Ghi nhận từng sản phẩm hoàn thiện, giấy chứng nhận hoàn thành khóa và huy hiệu tuyên dương.',
      'Tạo nền tảng nổi bật cho học bổng, thi khoa học kỹ thuật và hướng nghiệp sớm.',
    ],
    actionHint: 'Xem mẫu Digital Portfolio học viên ngay trong Cổng Học sinh Nhân Trí.',
  },
  {
    orderNum: 59,
    pillar: 6,
    coverCode: 'F-59',
    title: 'Cuộc thi Sáng tạo STEM & Giải đề Tư duy nội bộ: Sân chơi gắn kết toàn trung tâm',
    linkedModule: 'Sự kiện · Thư viện đa kênh',
    linkedCourseId: 'arduino_robotics',
    focusAngle: 'Sân chơi học thuật định kỳ nơi các em vừa thi đua giải đề tư duy, vừa trình diễn sản phẩm Robot, Phần mềm và Video sáng tạo.',
    keyPoints: [
      'Khuyến khích tinh thần đồng đội, phản biện khoa học và bản lĩnh sân khấu trước phụ huynh và thầy cô.',
      'Trao giải thưởng thiết thực và vinh danh trên các kênh truyền thông chính thức của Trung tâm.',
      'Biến việc học thêm trở thành trải nghiệm hào hứng mà học sinh mong chờ mỗi tuần.',
    ],
    actionHint: 'Theo dõi lịch sự kiện STEM & Giải đề trên Bản tin Nhân Trí.',
  },
  {
    orderNum: 60,
    pillar: 6,
    coverCode: 'F-60',
    title: 'Lộ trình "Kép" Độc bản Nhân Trí: Vững điểm trường chính + Bứt phá kỹ năng thế kỷ 21',
    linkedModule: 'Dự toán 30s (Văn hóa + STEM)',
    linkedCourseId: 'thcs_full',
    focusAngle: 'Sự kết hợp độc bản tại Long Xuyên: chắc điểm văn hóa GDPT 2018 đồng thời làm chủ Lập trình, Robotics, Video và Tin học nâng cao.',
    keyPoints: [
      'Vững văn hóa: Tiểu học TT29 ({{courses.primary_skills.price}}), THCS trọn gói ({{courses.thcs_full.price}}), THPT theo môn ({{courses.thpt_subject.price}}).',
      'Bứt phá STEM: Lập trình ({{courses.software_coding.price}}), Arduino/Robotics ({{courses.arduino_robotics.price}}), Video ({{courses.video_creator.price}}), Tin học ({{courses.advanced_it.price}}).',
      'Đặt lịch học thử 1 chạm và nhận ưu đãi đóng năm -{{discounts.annual_pct}}% cộng dồn ưu đãi nhiều con -{{discounts.sibling_2_pct}}%++.',
    ],
    actionHint: 'Thiết kế ngay Lộ trình Kép Văn hóa + STEM cho con trong 30 giây!',
  },
];

function slugifyVi(input: string, orderNum: number): string {
  const base = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `bai-${String(orderNum).padStart(2, '0')}-${base || 'nhan-tri'}`;
}

function buildArticleHtml(spec: RawMasterArticleSpec, pillarMeta: ArticlePillarMeta): string {
  return [
    `<p><strong>${spec.focusAngle}</strong></p>`,
    `<h2>1. Điểm cốt lõi Phụ huynh &amp; Học sinh cần nắm</h2>`,
    `<ul>`,
    ...spec.keyPoints.map((pt) => `<li>${pt}</li>`),
    `</ul>`,
    `<h2>2. Cách triển khai thực tế tại Trung Tâm Nhân Trí Long Xuyên</h2>`,
    `<p>Toàn bộ chương trình thuộc <strong>${pillarMeta.fullName}</strong> đều được triển khai minh bạch theo tinh thần <strong>Thông tư 29/2024/TT-BGDĐT</strong>, sĩ số giới hạn <strong>{{stats.group_size_max}} học sinh/nhóm</strong> dưới sự đồng hành của <strong>{{stats.teachers_count}} thầy cô</strong> tại 2 cơ sở: <em>Cơ sở 1 (35 Lý Thường Kiệt)</em> và <em>Cơ sở 2 (80B Lê Lợi, P. Long Xuyên, An Giang)</em>.</p>`,
    `<blockquote><p><strong>Liên kết hệ thống:</strong> ${spec.linkedModule}. ${spec.actionHint} · Hotline/Zalo Cô Mẫn: <strong>0383.88.45.75</strong>.</p></blockquote>`,
  ].join('\n');
}

const BASE_TIMESTAMP = new Date('2026-10-20T08:00:00.000Z').getTime();

export const MASTER_60_ARTICLES: EditorialArticle[] = RAW_MASTER_60_SPECS.map((spec) => {
  const pillarMeta = ARTICLE_PILLARS.find((p) => p.id === spec.pillar) || ARTICLE_PILLARS[0];
  const pool = PILLAR_IMAGE_POOLS[spec.pillar];
  const imgIdx = (spec.orderNum - 1) % pool.length;
  const publishedDate = new Date(BASE_TIMESTAMP - (60 - spec.orderNum) * 86_400_000).toISOString();

  return {
    id: `master-art-${String(spec.orderNum).padStart(2, '0')}`,
    title: spec.title,
    slug: slugifyVi(spec.title, spec.orderNum),
    category: pillarMeta.shortName,
    pillar: spec.pillar,
    orderNum: spec.orderNum,
    brandCoverCode: spec.coverCode,
    linkedCourseId: spec.linkedCourseId,
    linkedModule: spec.linkedModule,
    excerpt: spec.focusAngle,
    coverImageUrl: pool[imgIdx],
    contentHtml: buildArticleHtml(spec, pillarMeta),
    authorName: 'Ban Chuyên môn Nhân Trí',
    authorEmail: '',
    status: 'PUBLISHED',
    featured: spec.orderNum === 1 || spec.orderNum === 11 || spec.orderNum === 21 || spec.orderNum === 32 || spec.orderNum === 51 || spec.orderNum === 60,
    createdAt: publishedDate,
    updatedAt: publishedDate,
    publishedAt: publishedDate,
  };
});

/**
 * Merges CMS-created/edited articles with the Master 60 Articles catalog so all 60
 * cornerstone articles are always available and editable in CMS while preserving custom edits.
 */
export function mergeWithMaster60Articles(existing: EditorialArticle[] | undefined): EditorialArticle[] {
  const list = Array.isArray(existing) ? [...existing] : [];
  const existingIds = new Set(list.map((a) => a.id));
  for (const master of MASTER_60_ARTICLES) {
    if (!existingIds.has(master.id)) {
      list.push(master);
    }
  }
  return list.sort((a, b) => {
    const orderA = typeof a.orderNum === 'number' ? a.orderNum : 999;
    const orderB = typeof b.orderNum === 'number' ? b.orderNum : 999;
    if (orderA !== orderB) return orderA - orderB;
    return (b.publishedAt || b.updatedAt || '').localeCompare(a.publishedAt || a.updatedAt || '');
  });
}

export function getPillarMeta(pillar?: number): ArticlePillarMeta {
  return ARTICLE_PILLARS.find((p) => p.id === pillar) || ARTICLE_PILLARS[0];
}
