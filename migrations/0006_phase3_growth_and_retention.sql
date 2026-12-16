CREATE TABLE IF NOT EXISTS daily_recitation_logs (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_code TEXT NOT NULL DEFAULT '',
  center_class TEXT NOT NULL DEFAULT '',
  session_date TEXT NOT NULL,
  teacher_id TEXT NOT NULL DEFAULT '',
  teacher_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'GOOD',
  tags_json TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_recitation_student_date ON daily_recitation_logs (student_id, session_date DESC);

CREATE INDEX IF NOT EXISTS idx_recitation_class_date ON daily_recitation_logs (center_class, session_date DESC);

CREATE TABLE IF NOT EXISTS lead_attributions (
  lead_id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL DEFAULT '',
  referral_code TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  diagnostic_summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lead_attr_referral ON lead_attributions (referral_code, created_at DESC);
