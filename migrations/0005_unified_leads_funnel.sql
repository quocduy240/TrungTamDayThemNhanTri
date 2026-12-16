CREATE TABLE IF NOT EXISTS unified_leads (
  id TEXT PRIMARY KEY,
  tracking_code TEXT UNIQUE NOT NULL,
  source TEXT NOT NULL DEFAULT 'LANDING_CTA',
  applicant_role TEXT NOT NULL DEFAULT 'PARENT',
  parent_name TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  phone_digits TEXT NOT NULL,
  grade INTEGER NOT NULL DEFAULT 6,
  level TEXT NOT NULL DEFAULT 'CAP_2',
  school TEXT NOT NULL DEFAULT '',
  campus TEXT NOT NULL DEFAULT 'CS1',
  course_id TEXT NOT NULL DEFAULT '',
  selected_subjects_json TEXT NOT NULL DEFAULT '[]',
  has_boarding INTEGER NOT NULL DEFAULT 0,
  has_shuttle INTEGER NOT NULL DEFAULT 0,
  annual_prepaid INTEGER NOT NULL DEFAULT 0,
  sibling_count INTEGER NOT NULL DEFAULT 1,
  estimated_monthly_fee INTEGER NOT NULL DEFAULT 0,
  estimated_total_fee INTEGER NOT NULL DEFAULT 0,
  preferred_test_slot TEXT NOT NULL DEFAULT '',
  pe_conflict_note TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'NEW',
  converted_student_id TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_unified_leads_status_created
  ON unified_leads (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_unified_leads_phone_digits
  ON unified_leads (phone_digits, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_unified_leads_tracking
  ON unified_leads (tracking_code);
