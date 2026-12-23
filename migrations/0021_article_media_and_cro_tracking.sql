CREATE TABLE IF NOT EXISTS article_media_assets (
  article_code TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL UNIQUE,
  pillar_code TEXT NOT NULL,
  r2_key TEXT,
  public_url TEXT NOT NULL,
  width INTEGER NOT NULL DEFAULT 1200,
  height INTEGER NOT NULL DEFAULT 675,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  has_real_photo INTEGER NOT NULL DEFAULT 0,
  watermark_version TEXT NOT NULL DEFAULT 'v2-navy-bar',
  alt_text TEXT NOT NULL,
  caption TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_article_media_pillar
  ON article_media_assets(pillar_code, has_real_photo);
