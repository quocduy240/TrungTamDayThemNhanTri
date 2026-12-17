ALTER TABLE nhantri_exams ADD COLUMN open_at TEXT;
ALTER TABLE nhantri_exams ADD COLUMN close_at TEXT;
ALTER TABLE nhantri_exams ADD COLUMN max_attempts INTEGER DEFAULT 1;
ALTER TABLE nhantri_exams ADD COLUMN tab_switch_limit INTEGER DEFAULT 3;
ALTER TABLE nhantri_exams ADD COLUMN synced_to_gradebook_at TEXT;

ALTER TABLE nhantri_exam_attempts ADD COLUMN tab_switch_count INTEGER DEFAULT 0;
ALTER TABLE nhantri_exam_attempts ADD COLUMN weak_topics_json TEXT DEFAULT '[]';
ALTER TABLE nhantri_exam_attempts ADD COLUMN gradebook_synced INTEGER DEFAULT 0;
ALTER TABLE nhantri_exam_attempts ADD COLUMN gradebook_synced_at TEXT;

CREATE INDEX IF NOT EXISTS idx_nhantri_attempts_sync ON nhantri_exam_attempts(exam_id, gradebook_synced);
