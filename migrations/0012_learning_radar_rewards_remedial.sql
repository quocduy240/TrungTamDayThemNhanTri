CREATE TABLE IF NOT EXISTS learning_interventions (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL DEFAULT '',
  center_class TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  trigger_type TEXT NOT NULL DEFAULT 'UNDER_5',
  baseline_score REAL,
  latest_score REAL,
  delta_score REAL,
  weak_topic TEXT NOT NULL DEFAULT '',
  action_plan TEXT NOT NULL DEFAULT '',
  remedial_pack_id TEXT NOT NULL DEFAULT '',
  assigned_tutor_id TEXT NOT NULL DEFAULT '',
  assigned_tutor_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'OPEN',
  sla_due_at TEXT NOT NULL DEFAULT '',
  parent_contacted_at TEXT NOT NULL DEFAULT '',
  resolution_note TEXT NOT NULL DEFAULT '',
  resolved_score REAL,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_awards (
  id TEXT PRIMARY KEY,
  award_code TEXT UNIQUE NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL DEFAULT '',
  center_class TEXT NOT NULL DEFAULT '',
  school TEXT NOT NULL DEFAULT '',
  award_type TEXT NOT NULL DEFAULT 'MOST_IMPROVED',
  title TEXT NOT NULL DEFAULT '',
  reason_text TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  period_label TEXT NOT NULL DEFAULT '',
  holistic_index INTEGER DEFAULT 0,
  mastery_score INTEGER DEFAULT 0,
  growth_score INTEGER DEFAULT 0,
  self_learning_score INTEGER DEFAULT 0,
  smart_thinking_score INTEGER DEFAULT 0,
  issued_by_name TEXT NOT NULL DEFAULT '',
  issued_date TEXT NOT NULL DEFAULT '',
  template_id TEXT NOT NULL DEFAULT 'GOLD_ROYAL_A4',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS remedial_knowledge_packs (
  id TEXT PRIMARY KEY,
  grade_min INTEGER NOT NULL DEFAULT 6,
  grade_max INTEGER NOT NULL DEFAULT 9,
  subject TEXT NOT NULL DEFAULT '',
  topic_title TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'FOUNDATION',
  duration_minutes INTEGER NOT NULL DEFAULT 25,
  summary_points_json TEXT NOT NULL DEFAULT '[]',
  resource_url TEXT NOT NULL DEFAULT '',
  practice_slug TEXT NOT NULL DEFAULT '',
  is_system INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_interventions_status_sla ON learning_interventions (status, sla_due_at ASC);

CREATE INDEX IF NOT EXISTS idx_interventions_student ON learning_interventions (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_awards_student ON student_awards (student_id, issued_date DESC);

CREATE INDEX IF NOT EXISTS idx_remedial_subject_grade ON remedial_knowledge_packs (subject, grade_min, grade_max);
