-- Cloudflare D1 Performance Indexes for Exam Bank & GEO SEO queries
-- Eliminates full-table scans on source_exam_id and temp B-tree sorts on updated_at DESC

CREATE INDEX IF NOT EXISTS idx_nhantri_exams_source_exam_id
  ON nhantri_exams (source_exam_id);

CREATE INDEX IF NOT EXISTS idx_nhantri_exams_pub_mode_updated
  ON nhantri_exams (visibility, usage_mode, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_nhantri_exams_pub_filter
  ON nhantri_exams (visibility, usage_mode, subject, grade, updated_at DESC);
