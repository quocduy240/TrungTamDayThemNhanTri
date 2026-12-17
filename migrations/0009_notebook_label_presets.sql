CREATE TABLE IF NOT EXISTS notebook_label_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'SCHOOL_SET',
  education_level TEXT NOT NULL DEFAULT 'CAP_2',
  grades_json TEXT NOT NULL DEFAULT '[6,7,8,9]',
  description TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '[]',
  is_system INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 100,
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notebook_label_settings (
  id TEXT PRIMARY KEY,
  school_year TEXT NOT NULL DEFAULT '2026 - 2027',
  default_template_id TEXT NOT NULL DEFAULT 'CLASSIC_DOTS',
  default_grid_preset TEXT NOT NULL DEFAULT 'GRID_2X7',
  default_cut_mode TEXT NOT NULL DEFAULT 'DASHED_BOX',
  show_center_brand INTEGER NOT NULL DEFAULT 0,
  show_student_code INTEGER NOT NULL DEFAULT 0,
  auto_fill_last_page INTEGER NOT NULL DEFAULT 1,
  custom_brand_line TEXT NOT NULL DEFAULT 'Trung Tâm Nhân Trí · Long Xuyên',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_notebook_presets_level_sort ON notebook_label_presets (education_level, sort_order ASC);
