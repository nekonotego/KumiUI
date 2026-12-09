-- KumiUI storage. Same SQL for local SQLite (node:sqlite) and Cloudflare D1.
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  intent TEXT NOT NULL DEFAULT '',
  palette TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  spec TEXT NOT NULL,           -- json-render spec without runtime data
  note TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT 'human',  -- human | rules | llm | critique
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS versions_project ON versions(project_id, id DESC);
CREATE TABLE IF NOT EXISTS taste (
  id TEXT PRIMARY KEY,          -- 'default' (per user later, with auth)
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS usage (
  key_hash TEXT NOT NULL,       -- sha-256 of the API key (keys themselves are never stored)
  day TEXT NOT NULL,            -- YYYY-MM-DD (UTC)
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key_hash, day)
);

-- Human verdicts with the exact page that was judged: the dataset the harness and evaluator are calibrated on.
CREATE TABLE IF NOT EXISTS judgments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  intent TEXT NOT NULL,
  candidate TEXT NOT NULL,
  palette TEXT,
  decision TEXT NOT NULL,
  reasons TEXT NOT NULL DEFAULT '[]',
  note TEXT,
  spec TEXT,
  scores TEXT,
  source TEXT
);
