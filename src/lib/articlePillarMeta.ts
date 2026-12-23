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
    fullName: 'Trụ cột 1 · Triết lý Giáo dục, Thông tư 29 & Cai nghiện Màn hình',
    description: 'Thông tư 29/2024, sĩ số vàng 6–7 học sinh và phương pháp gỡ tâm lý sợ học.',
    accentHex: '#0F2942',
  },
  {
    id: 2,
    code: 'B',
    shortName: '2. Nền tảng & Bán trú',
    fullName: 'Trụ cột 2 · Nền tảng Tiểu học, Bán trú & Bước đệm Chuyển cấp',
    description: 'Rèn nếp tự học Tiểu học theo TT29, bước đệm chuyển cấp Lớp 5→6, bán trú & đưa rước.',
    accentHex: '#1D4ED8',
  },
  {
    id: 3,
    code: 'C',
    shortName: '3. Bộ môn & Luyện thi',
    fullName: 'Trụ cột 3 · Chuyên sâu Bộ môn GDPT 2018 & Chiến lược Luyện thi',
    description: 'Toán – Văn – Anh – KHTN – Lớp 10 công lập, Chuyên Thoại Ngọc Hầu & ĐGNL Đại học.',
    accentHex: '#0369A1',
  },
  {
    id: 4,
    code: 'D',
    shortName: '4. Chuyển đổi số Minh bạch',
    fullName: 'Trụ cột 4 · Chuyển đổi số Minh bạch & Cá nhân hóa',
    description: 'Sổ điểm Thông tư 22, SRS vá lỗ hổng, Hồ sơ năng lực QR & VietQR — phụ huynh theo sát tiến bộ trong 10 giây.',
    accentHex: '#0F766E',
  },
  {
    id: 5,
    code: 'E',
    shortName: '5. Văn hóa & Gia đình',
    fullName: 'Trụ cột 5 · Văn hóa Lớp học, Gia đình & Cộng đồng Nhân Trí',
    description: 'Góc Lớp Học Nhân Trí, câu chuyện nghề giáo, chính sách ưu đãi nhiều con & kết nối.',
    accentHex: '#1E3A8A',
  },
  {
    id: 6,
    code: 'F',
    shortName: '6. Học liệu & Công nghệ Độc bản',
    fullName: 'Trụ cột 6 · Hệ sinh thái Học liệu số & Khối Công nghệ Độc bản',
    description: 'Kho Đề thi, Bài soạn riêng, Lập trình Phần mềm, Arduino/Robotics, Video & Tin học Nâng cao.',
    accentHex: '#0E7490',
  },
];

export function getPillarMeta(pillar?: number): ArticlePillarMeta {
  return ARTICLE_PILLARS.find((p) => p.id === pillar) || ARTICLE_PILLARS[0];
}
