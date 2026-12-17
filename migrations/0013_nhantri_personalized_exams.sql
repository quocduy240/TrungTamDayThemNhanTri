CREATE TABLE IF NOT EXISTS nhantri_exams (
  id TEXT PRIMARY KEY,
  source_system TEXT NOT NULL DEFAULT 'thuvientks',
  source_exam_id TEXT,
  content_hash TEXT UNIQUE,
  access_code TEXT,
  title TEXT NOT NULL,
  custom_title TEXT,
  subject TEXT NOT NULL DEFAULT 'toan',
  grade INTEGER,
  duration_minutes INTEGER NOT NULL DEFAULT 90,
  total_questions INTEGER NOT NULL DEFAULT 0,
  usage_mode TEXT NOT NULL DEFAULT 'practice',
  visibility TEXT NOT NULL DEFAULT 'draft',
  assigned_classes_json TEXT NOT NULL DEFAULT '[]',
  teacher_note TEXT,
  show_ai_solution INTEGER NOT NULL DEFAULT 1,
  sections_json TEXT NOT NULL DEFAULT '{}',
  embed_room_url TEXT,
  synced_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS nhantri_exam_attempts (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT,
  class_name TEXT,
  mode TEXT NOT NULL,
  answers_json TEXT NOT NULL DEFAULT '{}',
  auto_score REAL,
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (exam_id) REFERENCES nhantri_exams(id)
);

CREATE INDEX IF NOT EXISTS idx_nhantri_exams_mode ON nhantri_exams(usage_mode, visibility);
CREATE INDEX IF NOT EXISTS idx_nhantri_exams_grade ON nhantri_exams(subject, grade);
CREATE INDEX IF NOT EXISTS idx_nhantri_exam_attempts_exam ON nhantri_exam_attempts(exam_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_nhantri_exam_attempts_student ON nhantri_exam_attempts(student_id, submitted_at DESC);
