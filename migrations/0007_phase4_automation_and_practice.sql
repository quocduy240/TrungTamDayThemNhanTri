CREATE TABLE IF NOT EXISTS tuition_bank_transactions (
  id TEXT PRIMARY KEY,
  bank_tx_id TEXT UNIQUE NOT NULL,
  student_id TEXT NOT NULL DEFAULT '',
  student_code TEXT NOT NULL DEFAULT '',
  invoice_id TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL DEFAULT 0,
  transfer_content TEXT NOT NULL DEFAULT '',
  bank_account TEXT NOT NULL DEFAULT '',
  matched_status TEXT NOT NULL DEFAULT 'UNMATCHED',
  paid_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tuition_tx_student ON tuition_bank_transactions (student_id, paid_at DESC);

CREATE INDEX IF NOT EXISTS idx_tuition_tx_status ON tuition_bank_transactions (matched_status, created_at DESC);

CREATE TABLE IF NOT EXISTS student_practice_attempts (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_code TEXT NOT NULL DEFAULT '',
  grade INTEGER NOT NULL DEFAULT 6,
  subject TEXT NOT NULL DEFAULT '',
  topic_slug TEXT NOT NULL DEFAULT '',
  total_questions INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  score_10 REAL NOT NULL DEFAULT 0,
  weak_tags_json TEXT NOT NULL DEFAULT '[]',
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_practice_student_date ON student_practice_attempts (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_practice_grade_subject ON student_practice_attempts (grade, subject, created_at DESC);
