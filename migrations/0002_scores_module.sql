-- Migration 0002: Module Quản lý Điểm & Học bạ Đồng bộ Trường Chính quy (Thông tư 22/2021/TT-BGDĐT)
-- Compatible with Cloudflare D1 (SQLite)

CREATE TABLE IF NOT EXISTS school_scores (
  id TEXT PRIMARY KEY,
  student_code TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2026-2027',
  semester TEXT NOT NULL CHECK (semester IN ('HK1', 'HK2')),
  school_class TEXT NOT NULL DEFAULT '',
  subject_code TEXT NOT NULL CHECK (
    subject_code IN (
      'TOAN', 'VAN', 'ANH', 'KHTN', 'SU_DIA', 'TIN', 'CONG_NGHE', 'GDCD',
      'GDTC', 'NGHE_THUAT', 'DIA_PHUONG', 'TRAI_NGHIEM'
    )
  ),
  eval_type TEXT NOT NULL CHECK (eval_type IN ('NUMERIC', 'QUALITATIVE')),
  dgtx_json TEXT NOT NULL DEFAULT '[]',
  gk_val TEXT,
  ck_val TEXT,
  tbm_val TEXT,
  tbm_is_provisional INTEGER NOT NULL DEFAULT 0,
  source_priority TEXT NOT NULL DEFAULT 'TEACHER_MANUAL' CHECK (
    source_priority IN ('SCHOOL_OCR', 'TEACHER_MANUAL', 'EXCEL_IMPORT')
  ),
  has_conflict INTEGER NOT NULL DEFAULT 0,
  conflict_summary TEXT,
  evidence_r2_key TEXT,
  ocr_confidence REAL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_school_scores_unique
  ON school_scores(student_code, academic_year, semester, subject_code);
CREATE INDEX IF NOT EXISTS idx_school_scores_conflict
  ON school_scores(has_conflict, updated_at);
CREATE INDEX IF NOT EXISTS idx_school_scores_class
  ON school_scores(school_class, academic_year, semester);

CREATE TABLE IF NOT EXISTS center_practice_scores (
  id TEXT PRIMARY KEY,
  student_code TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  exam_library_id TEXT,
  score REAL NOT NULL,
  ai_mistake_tags_json TEXT NOT NULL DEFAULT '[]',
  teacher_note TEXT,
  tested_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_center_practice_student
  ON center_practice_scores(student_code, subject_code, tested_at);

CREATE TABLE IF NOT EXISTS score_audit_logs (
  id TEXT PRIMARY KEY,
  school_score_id TEXT NOT NULL,
  student_code TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  semester TEXT NOT NULL,
  old_source TEXT NOT NULL,
  old_payload_json TEXT NOT NULL,
  new_source TEXT NOT NULL,
  new_payload_json TEXT NOT NULL,
  diff_fields_json TEXT NOT NULL DEFAULT '[]',
  resolved_by TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_score_audit_student
  ON score_audit_logs(student_code, created_at);
CREATE INDEX IF NOT EXISTS idx_score_audit_score_id
  ON score_audit_logs(school_score_id);

CREATE TABLE IF NOT EXISTS intervention_alerts (
  id TEXT PRIMARY KEY,
  student_code TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  trigger_reason TEXT NOT NULL CHECK (trigger_reason IN ('BELOW_5', 'DROP_1_5')),
  trigger_score REAL NOT NULL,
  suggested_exam_id TEXT,
  suggested_prep_id TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'ASSIGNED_TO_TRA_BAI', 'COMPLETED')
  ),
  assigned_teacher_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_intervention_status
  ON intervention_alerts(status, student_code, created_at);
