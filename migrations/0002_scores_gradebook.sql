CREATE TABLE IF NOT EXISTS score_subjects (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  eval_type TEXT NOT NULL DEFAULT 'SCORE',
  grade_levels_json TEXT NOT NULL DEFAULT '[6,7,8,9]',
  default_tx_slots INTEGER NOT NULL DEFAULT 4,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);

INSERT OR IGNORE INTO score_subjects (code, name, short_name, eval_type, grade_levels_json, default_tx_slots, display_order) VALUES
('toan', 'Toán học', 'Toán', 'SCORE', '[6,7,8,9,10,11,12]', 4, 1),
('ngu_van', 'Ngữ văn', 'Văn', 'SCORE', '[6,7,8,9,10,11,12]', 4, 2),
('lich_su_dia_li', 'Lịch sử và Địa lí', 'Sử - Địa', 'SCORE', '[6,7,8,9]', 4, 3),
('khtn', 'Khoa học tự nhiên', 'KHTN', 'SCORE', '[6,7,8,9]', 4, 4),
('tin_hoc', 'Tin học', 'Tin học', 'SCORE', '[6,7,8,9,10,11,12]', 3, 5),
('ngoai_ngu', 'Ngoại ngữ', 'Anh', 'SCORE', '[6,7,8,9,10,11,12]', 4, 6),
('gdcd', 'GDCD', 'GDCD', 'SCORE', '[6,7,8,9]', 2, 7),
('cong_nghe', 'Công nghệ', 'Công nghệ', 'SCORE', '[6,7,8,9,10,11,12]', 2, 8),
('vat_li', 'Vật lí', 'Lý', 'SCORE', '[10,11,12]', 4, 9),
('hoa_hoc', 'Hóa học', 'Hóa', 'SCORE', '[10,11,12]', 4, 10),
('sinh_hoc', 'Sinh học', 'Sinh', 'SCORE', '[10,11,12]', 4, 11),
('gdtc', 'Giáo dục thể chất', 'GDTC', 'COMMENT', '[6,7,8,9,10,11,12]', 0, 21),
('nghe_thuat', 'Nghệ thuật', 'Nghệ thuật', 'COMMENT', '[6,7,8,9]', 0, 22),
('hdtn', 'Hoạt động trải nghiệm, hướng nghiệp', 'HĐTN-HN', 'COMMENT', '[6,7,8,9,10,11,12]', 0, 23),
('gddp', 'Giáo dục địa phương', 'GDĐP', 'COMMENT', '[6,7,8,9,10,11,12]', 0, 24);

CREATE TABLE IF NOT EXISTS student_enrollments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_code TEXT NOT NULL DEFAULT '',
  school_year TEXT NOT NULL DEFAULT '2026-2027',
  center_class TEXT NOT NULL,
  grade_level INTEGER NOT NULL DEFAULT 6,
  school_class TEXT NOT NULL DEFAULT '',
  school_code TEXT NOT NULL DEFAULT 'LTK',
  enrollment_timing TEXT NOT NULL DEFAULT 'Đầu năm',
  parent_phone TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_subject_scores (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2026-2027',
  semester INTEGER NOT NULL,
  subject_code TEXT NOT NULL,
  tx_scores_json TEXT NOT NULL DEFAULT '[]',
  gk_score REAL,
  ck_score REAL,
  tbm_score REAL,
  comment_rating TEXT,
  teacher_note TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'TEACHER_MANUAL',
  verification_status TEXT NOT NULL DEFAULT 'VERIFIED',
  evidence_r2_key TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(enrollment_id, school_year, semester, subject_code)
);

CREATE TABLE IF NOT EXISTS student_term_summaries (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2026-2027',
  term_code TEXT NOT NULL,
  gpa_score REAL,
  academic_rank TEXT NOT NULL DEFAULT '',
  counted_subjects INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(enrollment_id, school_year, term_code)
);

CREATE TABLE IF NOT EXISTS score_import_batches (
  id TEXT PRIMARY KEY,
  import_type TEXT NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2026-2027',
  semester INTEGER,
  center_class TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  r2_source_key TEXT NOT NULL DEFAULT '',
  total_rows INTEGER NOT NULL DEFAULT 0,
  imported_rows INTEGER NOT NULL DEFAULT 0,
  actor_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_enroll_class_year ON student_enrollments(school_year, center_class);
CREATE INDEX IF NOT EXISTS idx_enroll_student ON student_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_scores_enroll_sem ON student_subject_scores(enrollment_id, school_year, semester);
CREATE INDEX IF NOT EXISTS idx_scores_status ON student_subject_scores(verification_status);
