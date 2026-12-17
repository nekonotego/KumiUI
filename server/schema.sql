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

-- Accounts (Better Auth, emitted by its own migration compiler for SQLite; used only when KUMI_ACCOUNTS=1)
CREATE TABLE IF NOT EXISTS "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null);
CREATE TABLE IF NOT EXISTS "session" ("id" text not null primary key, "expiresAt" date not null, "token" text not null unique, "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);
CREATE TABLE IF NOT EXISTS "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date, "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null);
CREATE TABLE IF NOT EXISTS "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null);
CREATE INDEX IF NOT EXISTS "session_userId_idx" on "session" ("userId");
CREATE INDEX IF NOT EXISTS "account_userId_idx" on "account" ("userId");
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" on "verification" ("identifier");
-- per-user API keys for connectors (remote MCP, CI): only a SHA-256 of the key is stored, the key is shown once
CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL,         -- first characters, so people can tell keys apart
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_used_at TEXT
);
CREATE INDEX IF NOT EXISTS api_keys_user ON api_keys(user_id);

-- plan per account (free unless the operator upgrades it: POST /api/admin/plan, behind the access token)
CREATE TABLE IF NOT EXISTS user_plan (
  user_id TEXT PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'free',   -- free | pro
  updated_at TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);

-- pages saved by an account (the project row itself is shared with the operator's own projects; this says whose it is)
CREATE TABLE IF NOT EXISTS user_projects (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS user_projects_user ON user_projects(user_id);

-- form inbox (opt-in, KUMI_FORM_INBOX=1): an account creates an inbox, its key goes into the form of the page it downloads,
-- and what visitors send lands here for that account to read. Plain text only; nothing is mailed or forwarded.
CREATE TABLE IF NOT EXISTS form_inbox (
  key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS form_inbox_user ON form_inbox(user_id);
CREATE TABLE IF NOT EXISTS form_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL REFERENCES form_inbox(key) ON DELETE CASCADE,
  at TEXT NOT NULL,
  fields TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS form_submissions_key ON form_submissions(key);
