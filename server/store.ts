/** Storage interface + two implementations: local SQLite (node:sqlite) and Cloudflare D1. Same SQL. */
export interface ProjectRow { id: string; name: string; intent: string; palette: string | null; created_at: string; updated_at: string; versions?: number }
export interface VersionRow { id: number; project_id: string; spec: string; note: string; author: string; created_at: string }

export type EventKind = "signup" | "signin" | "signin-failed" | "signout" | "password-changed"
  | "device-signed-out" | "others-signed-out" | "assistant-allowed" | "assistant-revoked" | "plan-changed";
export interface EventRow { at: string; kind: EventKind; ip: string; agent: string; n: number; detail: string; email?: string }
export interface AdminLogRow { at: string; actor: string; action: "plan-changed" | "account-deleted"; target: string; detail: string; n: number }
export interface AccountRow { email: string; name: string; since: string; verified: number; plan: string; operator: number; pages: number; devices: number; seen: string | null; keys: number; assistants: number; checks: number; designs: number }
export interface Store {
  /** the underlying database (node:sqlite DatabaseSync or a D1 binding), for Better Auth */
  raw?: unknown;
  listProjects(): Promise<ProjectRow[]>;
  getProject(id: string): Promise<(ProjectRow & { latest: VersionRow | null }) | null>;
  createProject(p: { id: string; name: string; intent: string; palette?: string | null }): Promise<void>;
  updateProject(id: string, p: { name?: string; palette?: string | null }): Promise<void>;
  deleteProject(id: string): Promise<void>;
  /** `after`: the version the new one was made from. When a newer one has been saved since, nothing is written: null */
  addVersion(projectId: string, spec: string, note: string, author: string, after?: number): Promise<number | null>;
  /** keep only the newest `keep` versions of a page */
  trimVersions(projectId: string, keep: number): Promise<void>;
  listVersions(projectId: string): Promise<Omit<VersionRow, "spec">[]>;
  /** an account's own pages: listed, counted and claimed by user id; a page is theirs only if a row here says so */
  listUserProjects(userId: string): Promise<ProjectRow[]>;
  ownsProject(userId: string, projectId: string): Promise<boolean>;
  /** false: the account already has `max` pages, and the page is not theirs */
  claimProject(userId: string, projectId: string, max: number): Promise<boolean>;
  /** the account's own safety page: where it is signed in (never the session tokens), which assistants it let in */
  sessionsOf(userId: string): Promise<{ id: string; createdAt: string; expiresAt: string; ipAddress: string | null; userAgent: string | null }[]>;
  /** signs one device out; false when that session is not this account's */
  endSession(userId: string, id: string): Promise<boolean>;
  /** how many other devices are signed in right now (sessions past their time are not devices) */
  liveOthers(userId: string, sid: string): Promise<number>;
  assistantsOf(userId: string): Promise<{ clientId: string; name: string | null; createdAt: string; redirectUris: string | null }[]>;
  /** whether the account still lets this assistant in: asked on every call, so taking it back works at once. With
   *  `issuedAt` (the token's own issue time, in seconds) a token from before the present yes is refused too: letting
   *  the same assistant in again must not bring a token back that was taken away. */
  assistantAllowed(userId: string, clientId: string, issuedAt?: number): Promise<boolean>;
  /** takes an assistant's permission back: the yes, and every token it was given */
  revokeAssistant(userId: string, clientId: string): Promise<boolean>;
  /** what the user's row does not take with it when the account is deleted: the pages themselves and the daily counts */
  forgetUserData(userId: string): Promise<void>;
  getVersion(id: number): Promise<VersionRow | null>;
  getTaste(): Promise<unknown | null>;
  putTaste(json: unknown): Promise<void>;
  /** hosted check API metering: increments and returns today's count for a key hash */
  countCall(keyHash: string): Promise<number>;
  /** takes one counted call back (a call that was counted before it ran, and then gave the person nothing) */
  uncountCall(keyHash: string): Promise<void>;
  /** forgets a counter altogether (every day of it) */
  dropCount(keyHash: string): Promise<void>;
  usage(keyHash: string): Promise<{ day: string; calls: number }[]>;
  /** per-user API keys (accounts): only hashes are stored */
  /** false: the account already has `max` keys, and nothing was written */
  addKey(k: { id: string; userId: string; hash: string; prefix: string; name: string }, max: number): Promise<boolean>;
  listKeys(userId: string): Promise<{ id: string; prefix: string; name: string; created_at: string; last_used_at: string | null }[]>;
  deleteKey(userId: string, id: string): Promise<boolean>;
  keyOwner(hash: string): Promise<string | null>;
  /** accounts: plan per user, and counts for the operator */
  planOf(userId: string): Promise<string>;
  /** the account behind an address, for writing down a wrong password against it (null: no such account) */
  userIdByEmail(email: string): Promise<string | null>;
  /** whose password a reset link is for (the sign-in library keeps the link's token with the account's id), before the
   *  link is used up: so that a reset leaves its line in that account's history */
  userIdByResetToken(token: string): Promise<string | null>;
  /** writes one line of the account's sign-in history; wrong passwords in a row from one address within an hour count
   *  up on one line; keeps the newest `KEEP_EVENTS` per account */
  addEvent(e: { userId: string; kind: EventKind; ip: string; agent: string; detail?: string }): Promise<void>;
  /** the back office's own record: what was done there and by whom, and accounts that deleted themselves */
  addAdminLog(e: { actor: string; action: AdminLogRow["action"]; target?: string; detail?: string }): Promise<void>;
  /** with `q`, only the lines whose account or actor address holds it (taken literally) */
  listAdminLog(o: { q?: string; limit: number }): Promise<AdminLogRow[]>;
  /** takes a deleted account's address out of the back office's record (the lines stay) */
  forgetInAdminLog(email: string): Promise<void>;
  /** an account's own history, newest first */
  eventsOf(userId: string, limit: number): Promise<EventRow[]>;
  /** every account's history for the back office, newest first, with the address; `q` as in listAccounts */
  listEvents(o: { q?: string; limit: number }): Promise<EventRow[]>;
  /** the back office's account list, newest first: what each account is and has, never anything it could be signed in
   *  with (no password hash, session token or key). `q` is a piece of an address, taken literally. */
  listAccounts(o: { q?: string; limit: number }): Promise<{ total: number; accounts: AccountRow[] }>;
  /** whether this account is the operator (table `operators`; rows are added by hand, never through a route) */
  isOperator(userId: string): Promise<boolean>;
  /** null when no account has the address; otherwise whose plan it was and what it was just before this change */
  setPlan(email: string, plan: string, note: string): Promise<{ userId: string; before: string } | null>;
  accountStats(): Promise<{ users: number; verified: number; pro: number; keys: number; keepers: number; pages: number }>;
  signupsByDay(days: number): Promise<{ day: string; n: number }[]>;
  usageByDay(prefix: string, days: number): Promise<{ day: string; calls: number; who: number }[]>;
  /** form inbox: an account's inboxes and what visitors sent to them */
  listInboxes(userId: string): Promise<{ key: string; label: string; created_at: string; count: number }[]>;
  /** false: nothing was written, because the account has an inbox of this label or already `max` of them */
  addInbox(i: { key: string; userId: string; label: string }, max: number): Promise<boolean>;
  deleteInbox(userId: string, key: string): Promise<boolean>;
  inboxExists(key: string): Promise<boolean>;
  countSubmissions(key: string): Promise<number>;
  addSubmission(key: string, fields: string): Promise<void>;
  listSubmissions(userId: string, key: string, limit: number): Promise<{ id: number; at: string; fields: string }[] | null>;
  deleteSubmission(userId: string, key: string, id: number): Promise<boolean>;
  addJudgment(j: JudgmentRow): Promise<number>;
  listJudgments(limit?: number): Promise<JudgmentRow[]>;
}

export interface JudgmentRow { id?: number; at: string; intent: string; candidate: string; palette?: string | null; decision: "keep" | "reject"; reasons: string[]; note?: string | null; spec?: unknown; scores?: unknown; source?: string | null }

type Exec = { all<T>(sql: string, ...a: unknown[]): Promise<T[]>; first<T>(sql: string, ...a: unknown[]): Promise<T | null>; run(sql: string, ...a: unknown[]): Promise<{ lastId?: number; changes: number }> };

const now = () => new Date().toISOString();
/** lines of sign-in history kept per account: what happened, and wrong passwords apart, so that guessing can push
 *  out only other guesses, never the account's real history */
export const KEEP_EVENTS = 200, KEEP_FAILED = 50, KEEP_DONE = 100;
const DONE = ["device-signed-out", "others-signed-out", "assistant-allowed", "assistant-revoked", "plan-changed"] as const;
const partOf = (kind: EventKind): "sign" | "failed" | "done" => (kind === "signin-failed" ? "failed" : (DONE as readonly string[]).includes(kind) ? "done" : "sign");
const inDone = DONE.map((k) => `'${k}'`).join(", ");
const PART = { failed: "kind = 'signin-failed'", done: `kind IN (${inDone})`, sign: `kind NOT IN ('signin-failed', ${inDone})` };
const KEEP = { sign: KEEP_EVENTS, failed: KEEP_FAILED, done: KEEP_DONE };
const newestFirst = (p: { at: string }, q: { at: string }) => (p.at < q.at ? 1 : p.at > q.at ? -1 : 0);
const ADDR = 320;   // an address is at most 320 characters
/** the first `n` characters, never half of one (a cut through an emoji would store a broken character) */
const cut = (s: string, n: number) => (s.length <= n ? s : Array.from(s).slice(0, n).join(""));
/** the caller a line of history is written against: an IPv4 address as it is, an IPv6 address by its /64 (one home or
 *  one phone has the whole /64, and the sign-in limiter counts it as one caller too) */
export function callerOf(ip: string): string {
  if (!ip.includes(":")) return ip.slice(0, 64);
  const [head, tail = ""] = ip.toLowerCase().split("%")[0].split("::");
  const a = head ? head.split(":") : [], b = tail ? tail.split(":") : [];
  const groups = ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

function makeStore(x: Exec): Store {
  return {
    // the operator's list leaves out pages that belong to accounts
    listProjects: () => x.all<ProjectRow>("SELECT p.*, (SELECT COUNT(*) FROM versions v WHERE v.project_id = p.id) AS versions FROM projects p WHERE p.id NOT IN (SELECT project_id FROM user_projects) ORDER BY updated_at DESC"),
    listUserProjects: (userId) => x.all<ProjectRow>("SELECT p.*, (SELECT COUNT(*) FROM versions v WHERE v.project_id = p.id) AS versions FROM projects p JOIN user_projects u ON u.project_id = p.id WHERE u.user_id = ? ORDER BY p.updated_at DESC", userId),
    ownsProject: async (userId, projectId) => !!(await x.first("SELECT 1 AS y FROM user_projects WHERE user_id = ? AND project_id = ?", userId, projectId)),
    // How many an account may have is decided by the statement that writes (pages, keys, inboxes). Counted first and
    // written afterwards, twelve saves at the same moment on D1 all found room and all twelve were kept.
    claimProject: async (userId, projectId, max) => (await x.run("INSERT INTO user_projects (project_id, user_id) SELECT ?, ? WHERE (SELECT COUNT(*) FROM user_projects WHERE user_id = ?) < ?", projectId, userId, userId, max)).changes > 0,
    async getProject(id) {
      const p = await x.first<ProjectRow>("SELECT * FROM projects WHERE id = ?", id);
      if (!p) return null;
      const latest = await x.first<VersionRow>("SELECT * FROM versions WHERE project_id = ? ORDER BY id DESC LIMIT 1", id);
      return { ...p, latest };
    },
    async createProject(p) {
      const t = now();
      await x.run("INSERT INTO projects (id, name, intent, palette, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", p.id, p.name, p.intent, p.palette ?? null, t, t);
    },
    async updateProject(id, p) {
      if (p.name !== undefined) await x.run("UPDATE projects SET name = ?, updated_at = ? WHERE id = ?", p.name, now(), id);
      if (p.palette !== undefined) await x.run("UPDATE projects SET palette = ?, updated_at = ? WHERE id = ?", p.palette, now(), id);
    },
    sessionsOf: (userId) => x.all('SELECT "id", "createdAt", "expiresAt", "ipAddress", "userAgent" FROM "session" WHERE "userId" = ? ORDER BY "createdAt" DESC LIMIT 50', userId),
    // the delete itself says whether this call ended it: two calls at once cannot both be told "done"
    endSession: async (userId, id) => (await x.run('DELETE FROM "session" WHERE "id" = ? AND "userId" = ?', id, userId)).changes > 0,
    // the time is compared here and not in SQL: the sign-in library decides how a date is stored, and that differs by database
    liveOthers: async (userId, sid) => (await x.all<{ expiresAt: string | number }>('SELECT "expiresAt" FROM "session" WHERE "userId" = ? AND "id" <> ?', userId, sid)).filter((r) => new Date(r.expiresAt).getTime() > Date.now()).length,
    assistantsOf: (userId) => x.all('SELECT c."clientId", o."name", c."createdAt", o."redirectUris" FROM "oauthConsent" c LEFT JOIN "oauthClient" o ON o."clientId" = c."clientId" WHERE c."userId" = ? ORDER BY c."createdAt" DESC', userId),
    async assistantAllowed(userId, clientId, issuedAt) {
      const yes = await x.first<{ createdAt: string }>('SELECT "createdAt" FROM "oauthConsent" WHERE "userId" = ? AND "clientId" = ? ORDER BY "createdAt" DESC LIMIT 1', userId, clientId);
      return !!yes && (issuedAt === undefined || Math.floor(Date.parse(yes.createdAt) / 1000) <= issuedAt);
    },
    async revokeAssistant(userId, clientId) {
      // the yes goes first and decides who took it back (two calls at once: one true); without it the tokens are
      // refused wherever they are shown, so what follows only tidies up. Access tokens before the refresh tokens they point at.
      if (!(await x.run('DELETE FROM "oauthConsent" WHERE "userId" = ? AND "clientId" = ?', userId, clientId)).changes) return false;
      for (const t of ["oauthAccessToken", "oauthRefreshToken"]) await x.run(`DELETE FROM "${t}" WHERE "userId" = ? AND "clientId" = ?`, userId, clientId);
      return true;
    },
    async forgetUserData(userId) {
      await x.run("DELETE FROM versions WHERE project_id IN (SELECT project_id FROM user_projects WHERE user_id = ?)", userId);
      await x.run("DELETE FROM projects WHERE id IN (SELECT project_id FROM user_projects WHERE user_id = ?)", userId);
      await x.run("DELETE FROM user_projects WHERE user_id = ?", userId);
      // the password tries are counted per sign-in: pw:<account>:<session>
      await x.run("DELETE FROM usage WHERE key_hash IN (?, ?) OR substr(key_hash, 1, ?) = ?", "user:" + userId, "design:" + userId, ("pw:" + userId + ":").length, "pw:" + userId + ":");
    },
    async deleteProject(id) {
      await x.run("DELETE FROM versions WHERE project_id = ?", id);
      await x.run("DELETE FROM user_projects WHERE project_id = ?", id);
      await x.run("DELETE FROM projects WHERE id = ?", id);
    },
    async addVersion(projectId, spec, note, author, after) {
      // one statement: looked up and written apart, two saves at the same moment would both find nothing newer
      const r = await x.run("INSERT INTO versions (project_id, spec, note, author, created_at) SELECT ?, ?, ?, ?, ? WHERE ? IS NULL OR ? = (SELECT MAX(id) FROM versions WHERE project_id = ?)", projectId, spec, note, author, now(), after ?? null, after ?? null, projectId);
      if (!r.changes) return null;
      await x.run("UPDATE projects SET updated_at = ? WHERE id = ?", now(), projectId);
      return r.lastId ?? 0;
    },
    async trimVersions(projectId, keep) { await x.run("DELETE FROM versions WHERE project_id = ? AND id NOT IN (SELECT id FROM versions WHERE project_id = ? ORDER BY id DESC LIMIT ?)", projectId, projectId, keep); },
    listVersions: (projectId) => x.all("SELECT id, project_id, note, author, created_at FROM versions WHERE project_id = ? ORDER BY id DESC LIMIT 100", projectId),
    getVersion: (id) => x.first<VersionRow>("SELECT * FROM versions WHERE id = ?", id),
    async getTaste() {
      const r = await x.first<{ json: string }>("SELECT json FROM taste WHERE id = 'default'");
      return r ? JSON.parse(r.json) : null;
    },
    async countCall(keyHash) {
      const day = now().slice(0, 10);
      // one statement: counted and read at once, so calls that overlap each get their own number (read in a second
      // statement, three at once could all read 3, and "the first" would be nobody)
      return (await x.first<{ calls: number }>("INSERT INTO usage (key_hash, day, calls) VALUES (?, ?, 1) ON CONFLICT(key_hash, day) DO UPDATE SET calls = calls + 1 RETURNING calls", keyHash, day))?.calls ?? 1;
    },
    async uncountCall(keyHash) {
      await x.run("UPDATE usage SET calls = calls - 1 WHERE key_hash = ? AND day = ? AND calls > 0", keyHash, now().slice(0, 10));
    },
    dropCount: async (keyHash) => { await x.run("DELETE FROM usage WHERE key_hash = ?", keyHash); },
    addKey: async (k, max) => (await x.run("INSERT INTO api_keys (id, user_id, key_hash, prefix, name, created_at) SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM api_keys WHERE user_id = ?) < ?", k.id, k.userId, k.hash, k.prefix, k.name, new Date().toISOString(), k.userId, max)).changes > 0,
    listKeys: (userId) => x.all("SELECT id, prefix, name, created_at, last_used_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC", userId),
    async deleteKey(userId, id) { const r = await x.first<{ n: number }>("SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ? AND id = ?", userId, id); await x.run("DELETE FROM api_keys WHERE user_id = ? AND id = ?", userId, id); return (r?.n ?? 0) > 0; },
    async keyOwner(hash) {
      const r = await x.first<{ user_id: string }>("SELECT user_id FROM api_keys WHERE key_hash = ?", hash);
      if (r) await x.run("UPDATE api_keys SET last_used_at = ? WHERE key_hash = ?", new Date().toISOString(), hash);
      return r?.user_id ?? null;
    },
    listInboxes: (userId) => x.all("SELECT i.key, i.label, i.created_at, (SELECT COUNT(*) FROM form_submissions s WHERE s.key = i.key) AS count FROM form_inbox i WHERE i.user_id = ? ORDER BY i.created_at DESC", userId),
    addInbox: async (i, max) => (await x.run("INSERT INTO form_inbox (key, user_id, label, created_at) SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM form_inbox WHERE user_id = ?) < ? AND NOT EXISTS (SELECT 1 FROM form_inbox WHERE user_id = ? AND label = ?)", i.key, i.userId, i.label, now(), i.userId, max, i.userId, i.label)).changes > 0,
    async deleteInbox(userId, key) {
      if (!(await x.first("SELECT 1 AS y FROM form_inbox WHERE user_id = ? AND key = ?", userId, key))) return false;
      await x.run("DELETE FROM form_submissions WHERE key = ?", key); await x.run("DELETE FROM form_inbox WHERE key = ?", key); return true;
    },
    inboxExists: async (key) => !!(await x.first("SELECT 1 AS y FROM form_inbox WHERE key = ?", key)),
    countSubmissions: async (key) => (await x.first<{ n: number }>("SELECT COUNT(*) AS n FROM form_submissions WHERE key = ?", key))?.n ?? 0,
    addSubmission: async (key, fields) => { await x.run("INSERT INTO form_submissions (key, at, fields) VALUES (?, ?, ?)", key, now(), fields); },
    async listSubmissions(userId, key, limit) {
      if (!(await x.first("SELECT 1 AS y FROM form_inbox WHERE user_id = ? AND key = ?", userId, key))) return null;
      return x.all("SELECT id, at, fields FROM form_submissions WHERE key = ? ORDER BY id DESC LIMIT ?", key, limit);
    },
    async deleteSubmission(userId, key, id) {
      if (!(await x.first("SELECT 1 AS y FROM form_inbox WHERE user_id = ? AND key = ?", userId, key))) return false;
      await x.run("DELETE FROM form_submissions WHERE key = ? AND id = ?", key, id); return true;
    },
    async userIdByEmail(email) { return (await x.first<{ id: string }>('SELECT "id" FROM "user" WHERE "email" = ?', email.trim().toLowerCase()))?.id ?? null; },
    async userIdByResetToken(token) { return (await x.first<{ value: string }>('SELECT "value" FROM "verification" WHERE "identifier" = ?', "reset-password:" + token))?.value ?? null; },
    async addAdminLog({ actor, action, target = "", detail = "" }) {
      const at = now();
      if (action === "account-deleted") {
        // one line a day that counts up, with nobody's address in it; one statement on a unique (action, day), so
        // accounts that leave at the same moment land on the same line
        await x.run("INSERT INTO admin_log (at, actor, action, day) VALUES (?, '', 'account-deleted', ?) ON CONFLICT (action, day) DO UPDATE SET n = n + 1, at = excluded.at", at, at.slice(0, 10));
      } else await x.run("INSERT INTO admin_log (at, actor, action, target, detail) VALUES (?, ?, ?, ?, ?)", at, cut(actor, ADDR), action, cut(target, ADDR), cut(detail, 300));
      await x.run("DELETE FROM admin_log WHERE action = ? AND id NOT IN (SELECT id FROM admin_log WHERE action = ? ORDER BY id DESC LIMIT 1000)", action, action);
    },
    // an actor that is an address is searched; the words written for "no account" (`NO_ACCOUNT`) are not an address
    listAdminLog: ({ q = "", limit }) => x.all<AdminLogRow>(`SELECT at, actor, action, target, detail, n FROM admin_log WHERE (? = '' OR instr(lower(target), lower(?)) > 0 OR (instr(actor, '@') > 0 AND instr(lower(actor), lower(?)) > 0)) ORDER BY at DESC, id DESC LIMIT ?`, q, q, q, limit),
    async forgetInAdminLog(email) {
      const e = cut(email.trim().toLowerCase(), ADDR);   // as it was written: cut the same way
      await x.run("UPDATE admin_log SET target = '' WHERE lower(target) = ?", e);
      await x.run("UPDATE admin_log SET actor = '' WHERE lower(actor) = ?", e);
    },
    // Three kinds of line, kept apart and read apart, so that none can push another out of the table or out of sight:
    // sign-ins (what a stranger cannot write without the password), wrong passwords (what a stranger can), and what
    // was done on the safety page or to the account (what someone holding a sign-in can).
    async addEvent({ userId, kind, ip, agent, detail = "" }) {
      const at = now(), ua = agent.slice(0, 300), from = callerOf(ip), what = cut(detail, 300), part = partOf(kind);
      const hourAgo = new Date(Date.parse(at) - 3600_000).toISOString();
      // the same thing again within an hour is one line that counts up, wherever that line is among the others:
      // wrong passwords from one caller, and the same change (same kind, same detail) from one caller
      const same = part === "failed" ? await x.first<{ id: number }>("SELECT id FROM account_events WHERE user_id = ? AND kind = 'signin-failed' AND ip = ? AND at > ? ORDER BY id DESC LIMIT 1", userId, from, hourAgo)
        : part === "done" ? await x.first<{ id: number }>("SELECT id FROM account_events WHERE user_id = ? AND kind = ? AND detail = ? AND ip = ? AND at > ? ORDER BY id DESC LIMIT 1", userId, kind, what, from, hourAgo) : null;
      if (same) { await x.run("UPDATE account_events SET n = n + 1, at = ?, agent = ? WHERE id = ?", at, ua, same.id); return; }
      await x.run("INSERT INTO account_events (user_id, at, kind, ip, agent, detail) VALUES (?, ?, ?, ?, ?, ?)", userId, at, kind, from, ua, what);
      await x.run(`DELETE FROM account_events WHERE user_id = ? AND ${PART[part]} AND id NOT IN (SELECT id FROM account_events WHERE user_id = ? AND ${PART[part]} ORDER BY id DESC LIMIT ?)`, userId, userId, KEEP[part]);
    },
    async eventsOf(userId, limit) {
      const read = (which: string, n: number) => x.all<EventRow>(`SELECT at, kind, ip, agent, n, detail FROM account_events WHERE user_id = ? AND ${which} ORDER BY at DESC, id DESC LIMIT ?`, userId, n);
      const third = Math.floor(limit / 3);
      return [...await read(PART.sign, limit - 2 * third), ...await read(PART.done, third), ...await read(PART.failed, third)].sort(newestFirst);
    },
    async listEvents({ q = "", limit }) {
      const read = (which: string, n: number) => x.all<EventRow>(`SELECT e.at, e.kind, e.ip, e.agent, e.n, e.detail, u."email" FROM account_events e JOIN "user" u ON u."id" = e.user_id
        WHERE ${which.replace(/kind/g, "e.kind")} AND (? = '' OR instr(lower(u."email"), lower(?)) > 0) ORDER BY e.at DESC, e.id DESC LIMIT ?`, q, q, n);
      const third = Math.floor(limit / 3);
      return [...await read(PART.sign, limit - 2 * third), ...await read(PART.done, third), ...await read(PART.failed, third)].sort(newestFirst);
    },
    async listAccounts({ q = "", limit }) {
      const day = new Date().toISOString().slice(0, 10);
      // dates are ISO text (Better Auth writes them so on SQLite and on D1), so "not expired" is a text comparison
      const accounts = await x.all<AccountRow>(`SELECT u."email", u."name", u."createdAt" AS since, u."emailVerified" AS verified, COALESCE(p.plan, 'free') AS plan,
        EXISTS (SELECT 1 FROM operators o WHERE o.user_id = u."id") AS operator,
        (SELECT COUNT(*) FROM user_projects up WHERE up.user_id = u."id") AS pages,
        (SELECT COUNT(*) FROM "session" s WHERE s."userId" = u."id" AND s."expiresAt" > ?) AS devices,
        (SELECT MAX(s."updatedAt") FROM "session" s WHERE s."userId" = u."id" AND s."expiresAt" > ?) AS seen,
        (SELECT COUNT(*) FROM api_keys k WHERE k.user_id = u."id") AS keys,
        (SELECT COUNT(*) FROM "oauthConsent" c WHERE c."userId" = u."id") AS assistants,
        COALESCE((SELECT calls FROM usage WHERE key_hash = 'user:' || u."id" AND day = ?), 0) AS checks,
        COALESCE((SELECT calls FROM usage WHERE key_hash = 'design:' || u."id" AND day = ?), 0) AS designs
        FROM "user" u LEFT JOIN user_plan p ON p.user_id = u."id"
        WHERE ? = '' OR instr(lower(u."email"), lower(?)) > 0 ORDER BY u."createdAt" DESC LIMIT ?`, now(), now(), day, day, q, q, limit);
      return { total: (await x.first<{ n: number }>('SELECT COUNT(*) AS n FROM "user"'))?.n ?? 0, accounts };
    },
    isOperator: async (userId) => !!(await x.first("SELECT 1 AS y FROM operators WHERE user_id = ?", userId)),
    async planOf(userId) { return (await x.first<{ plan: string }>("SELECT plan FROM user_plan WHERE user_id = ?", userId))?.plan ?? "free"; },
    // Says what the plan was before, and that is true of this very change: the write only lands if the plan is still
    // what was read (or still unset), and is tried again if someone else changed it in between. Two changes that
    // overlap are therefore two transitions in a row, whichever order they land in, never two from the same start.
    async setPlan(email, plan, note) {
      const u = await x.first<{ id: string }>('SELECT id FROM "user" WHERE email = ?', email.toLowerCase());
      if (!u) return null;
      for (let i = 0; i < 8; i++) {
        const at = new Date().toISOString(), row = await x.first<{ plan: string }>("SELECT plan FROM user_plan WHERE user_id = ?", u.id);
        const landed = row ? (await x.run("UPDATE user_plan SET plan = ?, updated_at = ?, note = ? WHERE user_id = ? AND plan = ?", plan, at, note, u.id, row.plan)).changes
          : (await x.run("INSERT OR IGNORE INTO user_plan (user_id, plan, updated_at, note) VALUES (?, ?, ?, ?)", u.id, plan, at, note)).changes;
        if (landed) return { userId: u.id, before: row?.plan ?? "free" };
      }
      throw new Error("the plan kept changing under this request");
    },
    async accountStats() {
      const n = async (sql: string) => (await x.first<{ n: number }>(sql))?.n ?? 0;
      return { users: await n('SELECT COUNT(*) AS n FROM "user"'), verified: await n('SELECT COUNT(*) AS n FROM "user" WHERE "emailVerified" = 1'),
        pro: await n("SELECT COUNT(*) AS n FROM user_plan WHERE plan = 'pro'"), keys: await n("SELECT COUNT(*) AS n FROM api_keys"),
        keepers: await n("SELECT COUNT(DISTINCT user_id) AS n FROM user_projects"), pages: await n("SELECT COUNT(*) AS n FROM user_projects") };
    },
    signupsByDay: (days) => x.all('SELECT substr("createdAt", 1, 10) AS day, COUNT(*) AS n FROM "user" WHERE "createdAt" >= ? GROUP BY day ORDER BY day DESC', new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10)),
    usageByDay: (prefix, days) => x.all("SELECT day, SUM(calls) AS calls, COUNT(*) AS who FROM usage WHERE key_hash LIKE ? AND day >= ? GROUP BY day ORDER BY day DESC", prefix + "%", new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10)),
    usage: (keyHash) => x.all("SELECT day, calls FROM usage WHERE key_hash = ? ORDER BY day DESC LIMIT 31", keyHash),
    async putTaste(json) {
      await x.run("INSERT INTO taste (id, json, updated_at) VALUES ('default', ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at", JSON.stringify(json), now());
    },
    async addJudgment(j) {
      const r = await x.run(
        "INSERT INTO judgments (at, intent, candidate, palette, decision, reasons, note, spec, scores, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        j.at, j.intent, j.candidate, j.palette ?? null, j.decision, JSON.stringify(j.reasons ?? []), j.note ?? null, j.spec ? JSON.stringify(j.spec) : null, j.scores ? JSON.stringify(j.scores) : null, j.source ?? null,
      );
      return r.lastId ?? 0;
    },
    async listJudgments(limit = 5000) {
      const rows = await x.all<any>("SELECT * FROM judgments ORDER BY id DESC LIMIT ?", limit);
      return rows.map((r) => ({ ...r, reasons: JSON.parse(r.reasons || "[]"), spec: r.spec ? JSON.parse(r.spec) : null, scores: r.scores ? JSON.parse(r.scores) : null }));
    }
  };
}

/** local: a single SQLite file (default ./kumi.db) via Node's built-in node:sqlite */
export async function sqliteStore(file = "kumi.db", schema: string): Promise<Store> {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file);
  db.exec(schema);
  // `CREATE TABLE IF NOT EXISTS` leaves a table from an older version as it was. There are no migrations here, so a
  // file that lacks a column the schema names is refused at the door, with the statement that brings it up to date:
  // otherwise whatever writes that column fails later, quietly, for as long as nobody looks.
  if (file !== ":memory:") {
    const fresh = new DatabaseSync(":memory:"); fresh.exec(schema);
    const cols = (d: InstanceType<typeof DatabaseSync>, t: string) => d.prepare(`SELECT name, type, "notnull" AS nn, dflt_value AS dflt FROM pragma_table_info('${t.replace(/'/g, "''")}')`).all() as { name: string; type: string; nn: number; dflt: string | null }[];
    const fix: string[] = [];
    for (const { name: t } of fresh.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]) {
      const have = new Set(cols(db, t).map((c) => c.name));
      for (const c of cols(fresh, t)) if (!have.has(c.name)) fix.push(`ALTER TABLE "${t}" ADD COLUMN "${c.name}" ${c.type}${c.nn ? " NOT NULL" : ""}${c.dflt !== null ? ` DEFAULT ${c.dflt}` : ""};`);
    }
    fresh.close();
    if (fix.length) { db.close(); throw new Error(`${file} was made by an older version and lacks ${fix.length} column(s). Run on it:\n  ${fix.join("\n  ")}\nor move the file away to start with an empty one.`); }
  }
  return Object.assign(makeStore({
    all: async (sql, ...a) => db.prepare(sql).all(...(a as any[])) as any[],
    first: async (sql, ...a) => (db.prepare(sql).get(...(a as any[])) as any) ?? null,
    run: async (sql, ...a) => { const r = db.prepare(sql).run(...(a as any[])); return { lastId: Number(r.lastInsertRowid), changes: Number(r.changes) }; },
  }), { raw: db });
}

/** Cloudflare: a D1 binding */
export function d1Store(db: any): Store {
  return Object.assign(makeStore({
    all: async (sql, ...a) => ((await db.prepare(sql).bind(...a).all()).results ?? []) as any[],
    first: async (sql, ...a) => ((await db.prepare(sql).bind(...a).first()) as any) ?? null,
    run: async (sql, ...a) => { const m = (await db.prepare(sql).bind(...a).run()).meta; return { lastId: m?.last_row_id, changes: Number(m?.changes ?? 0) }; },
  }), { raw: db });
}
