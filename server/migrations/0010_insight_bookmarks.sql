CREATE TABLE insight_bookmarks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  insight_key TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT,
  category TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, insight_key)
);
