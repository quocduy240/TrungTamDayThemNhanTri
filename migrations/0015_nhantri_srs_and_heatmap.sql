CREATE TABLE IF NOT EXISTS nhantri_srs_mistakes (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT 'Tổng hợp',
  question_snapshot_json TEXT NOT NULL,
  box_level INTEGER NOT NULL DEFAULT 1,
  wrong_count INTEGER NOT NULL DEFAULT 1,
  correct_streak INTEGER NOT NULL DEFAULT 0,
  next_review_at TEXT NOT NULL,
  mastered INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_nhantri_srs_student_q
  ON nhantri_srs_mistakes (student_id, question_id);

CREATE INDEX IF NOT EXISTS idx_nhantri_srs_due
  ON nhantri_srs_mistakes (student_id, mastered, next_review_at);

CREATE INDEX IF NOT EXISTS idx_nhantri_srs_topic
  ON nhantri_srs_mistakes (topic, mastered);
