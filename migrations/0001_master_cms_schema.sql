-- Cloudflare D1 Migration 0001: Master CMS Schema & Dynamic Tokens Source of Truth
-- Trung Tâm Dạy Thêm Học Thêm Nhân Trí (daythemnhantri.com)
-- Tuân thủ Thông tư 29/2024/TT-BGDĐT & Chương trình GDPT 2018
-- Áp dụng: wrangler d1 execute nhantri-db --remote --file=./migrations/0001_master_cms_schema.sql

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('VAN_HOA', 'STEM_DOC_BAN')),
  title TEXT NOT NULL,
  grade_range TEXT NOT NULL,
  price_monthly INTEGER NOT NULL,
  unit_label TEXT NOT NULL DEFAULT '/ tháng',
  max_group_size INTEGER NOT NULL DEFAULT 7,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pricing_rules (
  rule_key TEXT PRIMARY KEY,
  value_num INTEGER NOT NULL,
  label TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  pillar INTEGER NOT NULL CHECK (pillar BETWEEN 1 AND 6),
  order_num INTEGER NOT NULL CHECK (order_num BETWEEN 1 AND 60),
  title TEXT NOT NULL,
  summary TEXT,
  content_md TEXT NOT NULL,
  cover_r2_key TEXT,
  linked_course_id TEXT,
  linked_module TEXT,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('DRAFT', 'PUBLISHED')),
  published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_articles_pillar_order ON articles(pillar, order_num);

CREATE TABLE IF NOT EXISTS exam_library (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  school_tag TEXT NOT NULL DEFAULT 'Chung',
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 12),
  subject TEXT NOT NULL,
  exam_type TEXT NOT NULL CHECK (exam_type IN ('15_PHUT', 'GIUA_KY', 'TUYEN_SINH_10', 'DGNL')),
  r2_file_key TEXT,
  ai_answer_key_json TEXT,
  is_published INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_exam_library_school_grade ON exam_library(school_tag, grade, subject);

CREATE TABLE IF NOT EXISTS lesson_preps (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 12),
  subject TEXT NOT NULL,
  week_number INTEGER NOT NULL DEFAULT 1,
  school_tag TEXT DEFAULT 'Chung',
  summary TEXT,
  r2_file_key TEXT,
  is_published INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lesson_preps_grade_subj ON lesson_preps(grade, subject, week_number);

CREATE TABLE IF NOT EXISTS makeup_requests (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  center_class TEXT,
  conflict_day TEXT NOT NULL,
  makeup_slot TEXT NOT NULL DEFAULT '17h30–19h00',
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'COMPLETED', 'REJECTED')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  tracking_code TEXT UNIQUE NOT NULL,
  parent_or_student_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  school TEXT,
  estimator_config_json TEXT,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'CALLED', 'TEST_SCHEDULED', 'ENROLLED', 'ARCHIVED')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS classroom_posts (
  id TEXT PRIMARY KEY,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL,
  center_class TEXT,
  content TEXT NOT NULL,
  media_r2_key TEXT,
  status TEXT NOT NULL DEFAULT 'PUBLISHED',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS gradebook_records (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  exam_image_r2_key TEXT,
  ai_analysis_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Seed 7 chuẩn khóa học (3 Văn hóa + 4 Công nghệ STEM Độc bản)
INSERT OR IGNORE INTO courses (id, category, title, grade_range, price_monthly, unit_label, max_group_size, description, is_active) VALUES
  ('primary_skills',   'VAN_HOA',      'Tiểu học — Kỹ năng sống, Rèn nếp tự học & Bán trú (TT29)', 'Lớp 1 – Lớp 5',   1100000, '/ tháng',       7, 'Bồi dưỡng kỹ năng sống, rèn chữ, nếp tự học, nghệ thuật & trải nghiệm STEM theo Thông tư 29/2024.', 1),
  ('thcs_full',        'VAN_HOA',      'THCS — Trọn gói GDPT 2018 & Luyện thi Lớp 10',              'Lớp 6 – Lớp 9',   1850000, '/ tháng',       7, 'Toán, Văn, Anh, KHTN, Tin học + Ca Trả bài & Soạn bài hằng ngày, tự động bù Thể dục 17h30–19h00.', 1),
  ('thpt_subject',     'VAN_HOA',      'THPT — Chuyên sâu từng môn & Luyện thi ĐGNL',               'Lớp 10 – Lớp 12',  650000, '/ môn / tháng', 7, 'Đăng ký linh hoạt Toán, Văn, Anh, Lý, Hóa, Sinh & luyện thi ĐGNL (V-ACT, V-SAT, Bộ Công an, HCMUE).', 1),
  ('software_coding',  'STEM_DOC_BAN', 'Lập trình Phần mềm & Tư duy Thuật toán (Scratch · Python)', 'Lớp 4 – Lớp 12',   850000, '/ tháng',       7, 'Chuyển hóa đam mê công nghệ thành năng lực lập trình game, web app và tư duy thuật toán thực chiến.', 1),
  ('arduino_robotics', 'STEM_DOC_BAN', 'Lập trình Phần cứng Arduino & Robotics Tự động hóa',        'Lớp 5 – Lớp 12',   950000, '/ tháng',       7, 'Lắp ráp mạch điện tử, cảm biến và robot thông minh bằng tay — học thực hành, giảm lệ thuộc màn hình.', 1),
  ('video_creator',    'STEM_DOC_BAN', 'Sáng tạo Nội dung & Sản xuất Video Số Chuyên nghiệp',       'Lớp 5 – Lớp 12',   780000, '/ tháng',       7, 'Kịch bản, quay phim ánh sáng studio, dựng video & thuyết trình làm chủ ống kính tích cực.', 1),
  ('advanced_it',      'STEM_DOC_BAN', 'Tin học Nâng cao & Độc bản Nhân Trí (IC3 · MOS · AI)',      'Lớp 4 – Lớp 12',   720000, '/ tháng',       7, 'Thành thạo Word, Excel, PowerPoint học thuật, an toàn số và công cụ năng suất học tập chuẩn quốc tế.', 1);

-- Seed Quy tắc phụ thu & ưu đãi động (KV Sync Source)
INSERT OR IGNORE INTO pricing_rules (rule_key, value_num, label) VALUES
  ('boarding_fee',        950000, 'Phụ thu Bán trú cơm nước & chăm sóc trưa'),
  ('shuttle_fee',         450000, 'Phụ thu Đưa rước học sinh an toàn tại Long Xuyên'),
  ('annual_discount_pct',     10, 'Ưu đãi đóng trước nguyên năm 12 tháng (%)'),
  ('sibling_2_pct',            5, 'Ưu đãi gia đình 2 con theo học (%)'),
  ('sibling_3_pct',           10, 'Ưu đãi gia đình 3 con theo học (%)'),
  ('sibling_4_pct',           15, 'Ưu đãi gia đình từ 4 con theo học (%)');
