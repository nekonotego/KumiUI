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

-- Sign-in for assistants (Better Auth: jwt + mcp plugins, emitted by the same compiler; used only when KUMI_ACCOUNTS=1):
-- the signing keys, the clients that registered themselves, what each account allowed, and the tokens issued
CREATE TABLE IF NOT EXISTS "jwks" ("id" text not null primary key, "publicKey" text not null, "privateKey" text not null, "createdAt" date not null, "expiresAt" date, "alg" text, "crv" text);
CREATE TABLE IF NOT EXISTS "oauthClient" ("id" text not null primary key, "clientId" text not null unique, "clientSecret" text, "clientDiscoveryId" text, "disabled" integer, "skipConsent" integer, "enableEndSession" integer, "subjectType" text, "scopes" text, "clientCredentialsScopes" text, "userId" text references "user" ("id") on delete cascade, "createdAt" date, "updatedAt" date, "name" text, "uri" text, "icon" text, "contacts" text, "tos" text, "policy" text, "softwareId" text, "softwareVersion" text, "softwareStatement" text, "redirectUris" text not null, "postLogoutRedirectUris" text, "backchannelLogoutUri" text, "backchannelLogoutSessionRequired" integer, "tokenEndpointAuthMethod" text, "applicationType" text, "jwks" text, "jwksUri" text, "grantTypes" text, "responseTypes" text, "requirePKCE" integer, "dpopBoundAccessTokens" integer, "referenceId" text, "metadata" text);
CREATE TABLE IF NOT EXISTS "oauthResource" ("id" text not null primary key, "identifier" text not null unique, "name" text not null, "accessTokenTtl" integer, "refreshTokenTtl" integer, "signingAlgorithm" text, "signingKeyId" text, "allowedScopes" text, "customClaims" text, "dpopBoundAccessTokensRequired" integer, "disabled" integer, "createdAt" date, "updatedAt" date, "policyVersion" integer, "metadata" text);
CREATE TABLE IF NOT EXISTS "oauthClientResource" ("id" text not null primary key, "clientId" text not null references "oauthClient" ("clientId") on delete cascade, "resourceId" text not null references "oauthResource" ("identifier") on delete cascade, "metadata" text, "createdAt" date);
CREATE TABLE IF NOT EXISTS "oauthRefreshToken" ("id" text not null primary key, "token" text not null unique, "clientId" text not null references "oauthClient" ("clientId") on delete cascade, "sessionId" text references "session" ("id") on delete set null, "userId" text not null references "user" ("id") on delete cascade, "referenceId" text, "authorizationCodeId" text, "resources" text, "requestedUserInfoClaims" text, "expiresAt" date not null, "createdAt" date not null, "revoked" date, "rotatedAt" date, "rotationReplayResponse" text, "rotationReplayExpiresAt" date, "authTime" date, "confirmation" text, "scopes" text not null);
CREATE TABLE IF NOT EXISTS "oauthAccessToken" ("id" text not null primary key, "token" text not null unique, "clientId" text not null references "oauthClient" ("clientId") on delete cascade, "sessionId" text references "session" ("id") on delete set null, "userId" text references "user" ("id") on delete cascade, "referenceId" text, "authorizationCodeId" text, "resources" text, "requestedUserInfoClaims" text, "refreshId" text references "oauthRefreshToken" ("id") on delete cascade, "expiresAt" date not null, "createdAt" date not null, "revoked" date, "confirmation" text, "scopes" text not null);
CREATE TABLE IF NOT EXISTS "oauthConsent" ("id" text not null primary key, "clientId" text not null references "oauthClient" ("clientId") on delete cascade, "userId" text references "user" ("id") on delete cascade, "referenceId" text, "resources" text, "requestedUserInfoClaims" text, "scopes" text not null, "createdAt" date not null, "updatedAt" date not null);
CREATE TABLE IF NOT EXISTS "oauthClientAssertion" ("id" text not null primary key, "expiresAt" date not null);
CREATE INDEX IF NOT EXISTS "oauthClient_userId_idx" on "oauthClient" ("userId");
CREATE INDEX IF NOT EXISTS "oauthClientResource_clientId_idx" on "oauthClientResource" ("clientId");
CREATE INDEX IF NOT EXISTS "oauthClientResource_resourceId_idx" on "oauthClientResource" ("resourceId");
CREATE INDEX IF NOT EXISTS "oauthRefreshToken_clientId_idx" on "oauthRefreshToken" ("clientId");
CREATE INDEX IF NOT EXISTS "oauthRefreshToken_sessionId_idx" on "oauthRefreshToken" ("sessionId");
CREATE INDEX IF NOT EXISTS "oauthRefreshToken_userId_idx" on "oauthRefreshToken" ("userId");
CREATE INDEX IF NOT EXISTS "oauthRefreshToken_authorizationCodeId_idx" on "oauthRefreshToken" ("authorizationCodeId");
CREATE INDEX IF NOT EXISTS "oauthAccessToken_clientId_idx" on "oauthAccessToken" ("clientId");
CREATE INDEX IF NOT EXISTS "oauthAccessToken_sessionId_idx" on "oauthAccessToken" ("sessionId");
CREATE INDEX IF NOT EXISTS "oauthAccessToken_userId_idx" on "oauthAccessToken" ("userId");
CREATE INDEX IF NOT EXISTS "oauthAccessToken_authorizationCodeId_idx" on "oauthAccessToken" ("authorizationCodeId");
CREATE INDEX IF NOT EXISTS "oauthAccessToken_refreshId_idx" on "oauthAccessToken" ("refreshId");
CREATE INDEX IF NOT EXISTS "oauthConsent_clientId_idx" on "oauthConsent" ("clientId");
CREATE INDEX IF NOT EXISTS "oauthConsent_userId_idx" on "oauthConsent" ("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "oauthClientResource_clientId_resourceId_uidx" on "oauthClientResource" ("clientId", "resourceId");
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

-- the sign-in library's own counters for "too many tries" (sign-in, sign-up, registering an assistant). Kept here and not
-- in memory: on Workers memory is per instance and forgotten when one is replaced, so a limit kept there is no limit.
CREATE TABLE IF NOT EXISTS "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" integer not null);

-- what happened to an account's sign-in: signed up, signed in, a wrong password, signed out, password changed.
-- Shown to the account itself ("账号和安全") and to the operator. `n` counts wrong passwords in a row from one address
-- (one line that counts up; an IPv6 caller is its /64). Kept per account: the newest 200 lines of what happened and,
-- apart from them, the newest 50 lines of wrong passwords, so that guessing pushes out only other guesses. All of them
-- go with the account when it is deleted.
CREATE TABLE IF NOT EXISTS account_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,          -- signup | signin | signin-failed | signout | password-changed, and what the account or the
                               -- operator did to it: device-signed-out | others-signed-out | assistant-allowed |
                               -- assistant-revoked | plan-changed
  ip TEXT NOT NULL DEFAULT '',
  agent TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 1,
  detail TEXT NOT NULL DEFAULT ''   -- which device (its browser line), how many devices, which assistant (its name and where it leads back to), which plan
);
CREATE INDEX IF NOT EXISTS account_events_user ON account_events(user_id, id);

-- what was done in the back office, and accounts that deleted themselves: who (the operator's address, or "access
-- token"), what, to whom. Not tied to an account's row, so it outlives the account; when an account is deleted its
-- address is taken out of these lines (the line stays, the address does not). Accounts that deleted themselves are one
-- line a day that counts up (n) and holds nothing of whose they were, so signing up and deleting over and over cannot
-- push a plan change out. The newest 1000 of each kind are kept.
CREATE TABLE IF NOT EXISTS admin_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,        -- plan-changed | account-deleted
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 1,
  day TEXT                     -- the date, on the account-deleted line only (one a day); empty on every other line
);
CREATE UNIQUE INDEX IF NOT EXISTS admin_log_day ON admin_log (action, day);

-- accounts that are the operator: they reach /api/admin/* with their own sign-in instead of the shared access token.
-- A row is added by hand in the database, by the account's id (never by address: an address can be signed up again
-- by someone else once its account is deleted), and goes with the account when it is deleted. No route writes here.
CREATE TABLE IF NOT EXISTS operators (
  user_id TEXT PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE,
  added_at TEXT NOT NULL,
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
