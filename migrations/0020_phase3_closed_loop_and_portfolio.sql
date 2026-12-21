CREATE TABLE IF NOT EXISTS student_micro_remedial_tasks (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  trigger_source TEXT NOT NULL,
  source_ref_id TEXT,
  question_ids_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  assigned_session_date TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_micro_remedial_student_status
  ON student_micro_remedial_tasks(student_id, status, created_at);

CREATE TABLE IF NOT EXISTS student_stem_portfolios (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_code TEXT NOT NULL,
  public_token TEXT NOT NULL UNIQUE,
  project_title TEXT NOT NULL,
  stem_track TEXT NOT NULL,
  summary TEXT NOT NULL,
  media_url TEXT,
  demo_url TEXT,
  teacher_note TEXT,
  is_public INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stem_portfolio_student
  ON student_stem_portfolios(student_id, is_public, published_at);

CREATE INDEX IF NOT EXISTS idx_stem_portfolio_code
  ON student_stem_portfolios(student_code, public_token);
