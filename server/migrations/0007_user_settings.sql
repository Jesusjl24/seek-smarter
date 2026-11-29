CREATE TABLE user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'midnight-studio',
  density TEXT NOT NULL DEFAULT 'airy',
  tone TEXT NOT NULL DEFAULT 'warm',
  radar_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);
