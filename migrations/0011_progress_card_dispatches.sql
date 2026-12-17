CREATE TABLE IF NOT EXISTS progress_card_dispatches (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  period_key TEXT NOT NULL,
  theme_id TEXT NOT NULL DEFAULT 'NHANTRI_NAVY',
  custom_note TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'ZALO_MANUAL',
  sent_by TEXT NOT NULL DEFAULT '',
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(student_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_progress_card_period ON progress_card_dispatches (period_key, sent_at DESC);
