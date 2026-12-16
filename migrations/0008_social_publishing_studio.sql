CREATE TABLE IF NOT EXISTS social_persona_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  channel_default TEXT NOT NULL DEFAULT 'FB_FANPAGE',
  author_label TEXT NOT NULL DEFAULT '',
  pronoun_style TEXT NOT NULL DEFAULT '',
  signature_block TEXT NOT NULL DEFAULT '',
  default_hashtags TEXT NOT NULL DEFAULT '',
  default_utm_source TEXT NOT NULL DEFAULT 'fb_fanpage',
  accent_color TEXT NOT NULL DEFAULT '#1e3a8a',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS social_publish_queue (
  id TEXT PRIMARY KEY,
  source_article_slug TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'FB_FANPAGE',
  publish_mode TEXT NOT NULL DEFAULT 'ORGANIC_MANUAL',
  persona_id TEXT NOT NULL DEFAULT '',
  headline TEXT NOT NULL DEFAULT '',
  post_body TEXT NOT NULL DEFAULT '',
  first_comment TEXT NOT NULL DEFAULT '',
  target_url TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  image_ratio TEXT NOT NULL DEFAULT '1:1',
  scheduled_at TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DRAFT',
  external_post_id TEXT NOT NULL DEFAULT '',
  external_post_url TEXT NOT NULL DEFAULT '',
  last_error TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_social_queue_status_sched ON social_publish_queue (status, scheduled_at ASC);

CREATE INDEX IF NOT EXISTS idx_social_queue_channel_created ON social_publish_queue (channel, created_at DESC);
