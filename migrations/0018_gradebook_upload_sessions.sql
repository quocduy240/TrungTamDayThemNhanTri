-- Migration 0018: Gradebook Upload Sessions & Cross-Session Discrepancy Tracking
CREATE TABLE IF NOT EXISTS gradebook_upload_sessions (
  id TEXT PRIMARY KEY,
  session_number INTEGER NOT NULL DEFAULT 1,
  student_id TEXT NOT NULL,
  student_code TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT '',
  center_class TEXT NOT NULL DEFAULT '',
  academic_year TEXT NOT NULL DEFAULT '2026-2027',
  semester TEXT NOT NULL DEFAULT 'HK1',
  uploaded_by TEXT NOT NULL DEFAULT '',
  uploader_role TEXT NOT NULL DEFAULT 'STUDENT',
  ocr_provider TEXT NOT NULL DEFAULT 'CLIENT_TESSERACT',
  confidence_overall REAL NOT NULL DEFAULT 0,
  evidence_image_urls_json TEXT NOT NULL DEFAULT '[]',
  evidence_r2_keys_json TEXT NOT NULL DEFAULT '[]',
  detected_student_name TEXT,
  detected_class TEXT,
  detected_academic_year TEXT,
  identity_matched INTEGER NOT NULL DEFAULT 1,
  identity_warning TEXT,
  subjects_submitted INTEGER NOT NULL DEFAULT 0,
  added_count INTEGER NOT NULL DEFAULT 0,
  progressive_count INTEGER NOT NULL DEFAULT 0,
  modified_count INTEGER NOT NULL DEFAULT 0,
  removed_count INTEGER NOT NULL DEFAULT 0,
  unchanged_count INTEGER NOT NULL DEFAULT 0,
  discrepancy_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'CLEAN',
  subject_diffs_json TEXT NOT NULL DEFAULT '[]',
  resolved_by TEXT,
  resolved_at TEXT,
  resolution_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_gbu_sessions_student_term
  ON gradebook_upload_sessions (student_id, academic_year, semester, session_number DESC);

CREATE INDEX IF NOT EXISTS idx_gbu_sessions_status
  ON gradebook_upload_sessions (status, created_at DESC);
