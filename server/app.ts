/**
 * KumiUI backend (Hono). The same app runs:
 *   - inside `npm run dev` (Vite mounts it at /api)
 *   - as a local server: `npm run server` (Node + SQLite file, also serves the built frontend)
 *   - on Cloudflare Workers + D1: `npm run deploy` (see wrangler.toml)
 *
 * Model keys are read here from the environment and never sent to the browser.
 */
import { metricById } from "../src/engine/metrics";
import { Hono } from "hono";
import "../src/packs";
import { generate, designSite } from "../src/engine/pipeline";
import { LIBRARY } from "../src/theme/library";
import { palettes } from "../src/theme/palettes";
import { TYPE_PAIRS } from "../src/theme/type";
import { STYLES } from "../src/theme/styles";
import { refForPack, FAMILY_NAMES } from "../src/theme/styleRefs";
import { editBlock, critique } from "../src/engine/ai";
import { describeConfig, fromEnv, isAiBinding, makeCallModel, workersAiModel, WORKERS_AI_MODEL } from "../src/engine/providers";
import { evaluate } from "../src/engine/evaluator";
import { checkPalette, paletteById } from "../src/theme/palettes";
import { lint } from "../src/engine/lint";
import { score } from "../src/engine/score";
import { withData, type Spec } from "../src/engine/spec";
import { DEFAULT_TASTE, type Taste } from "../src/taste/taste";
import { learn } from "../src/taste/learn";
import { coach, fixAll } from "../src/editor/coach";
import { consequences } from "../src/engine/consequence";
import { CONNECTORS } from "./connectors";
import { loadSources, pullSource, kindLabel, normalizeAll, writeForm, WriteRefused } from "./sources";
import { samples } from "../src/data/samples";
import type { EventKind, Store } from "./store";
import { accountsOn, getAuth, newApiKey } from "./auth";
import { mailer, type Mailer } from "./email";
import { privateHostname } from "../src/check/page/addr";
import { checkA2UI, checkSpec, detect, fromRendered, toFixPrompt, toHTML, toMarkdown, type Lang } from "../src/check/report";
import { isLang } from "../src/check/i18n/names";
import { langOf, trAt, type UiLang } from "../src/i18n/ui";
import { reqLang, trReq, sayError } from "./msg";

/** runs the browser-based checker (Python + Playwright); only the Node server has one, Workers do not */
export type PageRunner = {
  check(html: string, lang: Lang): Promise<{ rep: any; shot?: string }>;
  /** a public web page (private, loopback and link-local addresses are refused, redirects and sub-resources included) */
  checkUrl(url: string, lang: Lang): Promise<{ rep: any; shot?: string }>;
  fix(html: string, lang: Lang): Promise<{ fixed: string; diff: string; done: string[]; before: any; after: any; left: any[]; afterRep: any }>;
};

type Env = Record<string, string | undefined>;
const lean = (s: Spec) => ({ ...s, state: { ...(s.state ?? {}), data: undefined } });
const newId = () => Math.random().toString(36).slice(2, 10);

/** /.well-known/…: the documents an MCP client reads to find where to sign in (served by the account system), and
 *  a plain 404 for anything else there or when accounts are off. They live outside /api, so the Worker and the Node
 *  server each hand such a request here. */
/** a save made from a version that is no longer the newest: nothing was written */
const newer = (c: any) => { const tr = trReq(c); return c.json({ error: tr("这一页在别处存了更新的一版，在版本列表最上面。要用屏幕上这一页接着存，再按一次“保存新版本”；那一版会留在列表里。") }, 409); };
export function discovery(req: Request, opts: { store: Store; env: Env; mail?: Mailer }): Promise<Response> | Response {
  const none = () => new Response("Not found\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  if (req.method !== "GET" || !accountsOn(opts.env, opts.store.raw)) return none();
  return getAuth(opts.env, opts.store.raw as object, opts.mail ?? mailer(opts.env)).handler(req).then((r) => (r.status === 404 ? none() : r));
}

export function createApp(opts: { store: Store; env: Env; pages?: PageRunner; mail?: Mailer }) {
  const { store, env } = opts;
  const model = () => {
    const cfg = fromEnv(env);
    // no provider configured, on Workers with the AI binding: Cloudflare's own model, which needs no key
    const ai = (env as Record<string, unknown>).AI;
    if (!cfg && isAiBinding(ai)) return { call: workersAiModel(ai), name: "workers-ai/" + WORKERS_AI_MODEL };
    return { call: cfg ? makeCallModel(cfg) : undefined, name: describeConfig(cfg) };
  };
  /** taste: request body wins (unsaved edits), else the stored profile */
  const tasteOf = async (t?: Taste): Promise<Taste> => t ?? ({ ...DEFAULT_TASTE, ...((await store.getTaste()) as object | null) } as Taste);

  const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const app = new Hono().basePath("/api");

  // one line only: stack traces and file paths stay in the server log
  app.onError((e, c) => { console.error(e); const tr = trReq(c); return c.json({ error: sayError(e, tr).split("\n")[0].slice(0, 300) }, 500); });

  /* ── access guard (everything except /status and the paid /v1 API, which has its own keys) ──────────────────
   * local mode  (server/node.ts bound to loopback, sets KUMI_LOCAL=1, no KUMI_ACCESS_TOKEN):
   *   open, but only for requests addressed to localhost from localhost pages — blocks DNS rebinding
   *   (Host must be a loopback name) and cross-site requests from other tabs (Origin must match Host).
   * anything else (bound to a LAN/public address, Cloudflare Workers, or a token is set):
   *   every call needs the access token (header x-kumi-token or Authorization: Bearer). No token configured = refuse.
   */
  const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
  const acct = accountsOn(env, store.raw);
  const inbox = acct && env.KUMI_FORM_INBOX === "1";
  const INBOX_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const INBOX_PATH = /^\/api\/inbox\/fi_[A-Za-z0-9]{32}$/;
  const USER_PATHS = /^\/api\/(gate\/check|me(\/.*)?)$/;
  /** where an assistant's sign-in leads back to, as a person can check it: the host for https, scheme and host for anything else */
  const hostOf = (address: string): string => { try { const u = new URL(address.trim()); return (u.protocol === "https:" ? u.host : `${u.protocol}//${u.host}`).slice(0, 120); } catch { return ""; } };
  /** every address an assistant registered to be led back to (it may register several, and any of them can be used) */
  const backTo = (stored: string | null): string => {
    const all = (() => { try { const v = JSON.parse(stored ?? ""); return Array.isArray(v) ? v.map(String) : [String(v)]; } catch { return (stored ?? "").split(","); } })();
    return [...new Set(all.map(hostOf).filter(Boolean))].slice(0, 5).join(", ");
  };
  /** a record that could not be written: never a reason for the thing itself to fail, and never silent */
  const lost = (what: string, e: unknown) => console.error(`[kumi] record not written (${what}): ${e instanceof Error ? e.message : String(e)}`);
  /** a name an assistant chose for itself, made safe to stand in a line: no control or direction characters (a name
   *  could turn the address after it around on screen), no arrow of ours, one line, cut between characters */
  const nameOf = (name: string | null) => Array.from((name ?? "").replace(/[\p{C}\p{Zl}\p{Zp}→]/gu, " ").replace(/\s+/g, " ").trim()).slice(0, 80).join("");
  /** an assistant as a history line names it: its own name, then where it leads back to */
  const assistantLine = (name: string | null, to: string) => [nameOf(name), to].filter(Boolean).join(" → ");
  const users = new WeakMap<Request, { id: string; email: string; name: string; sid: string }>();
  const mail = opts.mail ?? mailer(env);
  // checks per account per day, by plan (the operator upgrades plans: POST /api/admin/plan)
  const PLAN_DAILY: Record<string, number> = { free: Number(env.KUMI_FREE_DAILY ?? 5), pro: Number(env.KUMI_PRO_DAILY ?? 100) };
  // how many pages an account may keep, by plan: a person's own site is a page or two; keeping many is work for clients
  const PLAN_PAGES: Record<string, number> = { free: Number(env.KUMI_FREE_PAGES ?? 3), pro: Number(env.KUMI_PRO_PAGES ?? 200) };
  // sites the model designs for an account per day, by plan (each one is a model call the service pays for)
  const PLAN_DESIGNS: Record<string, number> = { free: Number(env.KUMI_FREE_DESIGNS ?? 3), pro: Number(env.KUMI_PRO_DESIGNS ?? 50) };
  // versions kept of one of an account's pages: the newest ones (a version may carry the owner's photos)
  const KEEP_VERSIONS = 10;
  const dailyOf = async (userId: string) => PLAN_DAILY[await store.planOf(userId)] ?? PLAN_DAILY.free;
  const todayOf = async (key: string) => (await store.usage(key)).find((d) => d.day === new Date().toISOString().slice(0, 10))?.calls ?? 0;
  const sameBytes = async (a: string, b: string) => (await sha(a)) === (await sha(b));
  app.use("*", async (c, next) => {
    const tr = trReq(c);
    const path = new URL(c.req.url).pathname;
    if (path === "/api/status" || path.startsWith("/api/v1/")) return next();
    // form inbox (KUMI_FORM_INBOX=1 with accounts): the one route a visitor of a downloaded page posts to. Write-only,
    // checked by the inbox key in the path, limited below; it reads nothing back and uses no cookie.
    if (inbox && c.req.method === "POST" && INBOX_PATH.test(path)) return next();
    const host = c.req.header("host") ?? "";
    const origin = c.req.header("origin");
    // behind a reverse proxy the Host can differ: list the public origin in KUMI_PUBLIC_ORIGIN
    const originHost = (() => { try { return origin ? new URL(origin).host : null; } catch { return "invalid"; } })();
    if (origin && originHost !== host && origin !== env.KUMI_PUBLIC_ORIGIN) return c.json({ error: tr("跨站请求已拒绝"), need: "same-origin" }, 403);
    // accounts (KUMI_ACCOUNTS=1): sign-up / sign-in are Better Auth's (its own origin check and rate limits);
    // a signed-in visitor reaches only the page check and their own account — everything else needs the token
    const signIn = acct && path.startsWith("/api/auth/");
    if (signIn && !c.req.header("x-kumi-account")) return next();
    if (acct && (signIn || USER_PATHS.test(path))) {
      const s = await getAuth(env, store.raw as object, mail).api.getSession({ headers: c.req.raw.headers }).catch(() => null);
      // whose account the page believes this is. A tab can sleep through somebody else signing in here: what it then
      // sends was meant for the first account, so it is not done in the second one's name
      const meant = c.req.header("x-kumi-account");
      if (s?.user && meant && meant !== s.user.id) return c.json({ error: tr("这个浏览器里现在登录的是 {email}，所以刚才什么都没做。要用这个账号，再按一次。", { email: s.user.email }), need: "account" }, 409);
      if (signIn) return next(); // signing out, a new password, a yes to an assistant: the sign-in library goes on from here
      if (s?.user) { users.set(c.req.raw, { ...s.user, sid: s.session.id }); return next(); }
      if (!c.req.header("x-kumi-token") && !c.req.header("authorization")) return c.json({ error: tr("请先登录"), need: "signin" }, 401);
    }
    // An account marked as the operator (table `operators`) reaches the back office with its own sign-in: /api/admin/*
    // and nothing else of the operator's. Only a session counts: with a token or key in the request this is skipped,
    // so an API key or an assistant's token of that account opens nothing here.
    if (acct && path.startsWith("/api/admin/") && !c.req.header("x-kumi-token") && !c.req.header("authorization")) {
      const s = await getAuth(env, store.raw as object, mail).api.getSession({ headers: c.req.raw.headers }).catch(() => null);
      if (s?.user && (await store.isOperator(s.user.id))) { users.set(c.req.raw, { ...s.user, sid: s.session.id }); return next(); }
    }
    const token = env.KUMI_ACCESS_TOKEN as string | undefined;
    if (!token) {
      if (env.KUMI_LOCAL === "1" && LOOPBACK.test(host)) return next();
      return c.json({ error: tr("这个 KumiUI 服务不是只在本机运行，但没有设置访问口令 KUMI_ACCESS_TOKEN，已拒绝。"), need: "server-token" }, 403);
    }
    const given = c.req.header("x-kumi-token") ?? (c.req.header("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!given || !(await sameBytes(given, token))) return c.json({ error: tr("需要访问口令"), need: "token" }, 401);
    return next();
  });


  /* ── hosted design check API (paid tier) ──────────────────────────────────────────────
   * Authorization: Bearer <key>. Keys come from env KUMI_API_KEYS ("key:plan,key2:plan"), never from the store.
   * Plans: free = 50 calls/day, base rules only; pro = 5000/day, + industry rules (Pro pack) and fixes.
   * Only a SHA-256 of the key is written to the usage table.
   */
  const PLANS: Record<string, { daily: number; fixes: boolean }> = { free: { daily: 50, fixes: false }, pro: { daily: 5000, fixes: true } };
  // a Map, never a plain object: looked up with what a stranger sends, and an object answers to "constructor"
  const keys = () => new Map((env.KUMI_API_KEYS ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => { const [k, p] = x.split(":"); return [k, p || "pro"] as [string, string]; }));
  type Auth = { err: Response; plan?: undefined } | { err?: undefined; plan: string; lim: { daily: number; fixes: boolean }; used: number; hash: string };
  const authed = async (c: any, count = true): Promise<Auth> => {
    const tr = trReq(c);
    const key = (c.req.header("authorization") ?? "").replace(/^Bearer\s+/i, "");
    let plan = keys().get(key);
    let h = key ? await sha(key) : "";
    // a key an account holder created: free plan, counted against that account (shared with the web page)
    if (key && !plan && acct && key.startsWith("kumi_")) {
      const owner = await store.keyOwner(h);
      if (owner) { plan = "free"; h = "user:" + owner; }
    }
    if (!key || !plan) return { err: c.json({ error: tr("缺少或无效的 API key（Authorization: Bearer <key>）") }, 401) };
    const n = count ? await store.countCall(h) : (await store.usage(h)).find((d) => d.day === new Date().toISOString().slice(0, 10))?.calls ?? 0;
    const lim = PLANS[plan] ?? PLANS.free;
    if (n > lim.daily) return { err: c.json({ error: tr("今天的调用次数已用完（{n} 次）", { n: lim.daily }) }, 429) };
    return { plan, lim, used: n, hash: h };
  };
  const proRule = (rule: string) => /^(ECOM|SAAS|SUP|INV|DATA)\d/.test(rule);

  /** remote MCP for AI builders and coding agents (server/remote-mcp.ts): the handshake is free, each check counts */
  app.all("/v1/mcp", async (c) => {
    const { handleMcp, KEYED_TOOLS, toolsCalled } = await import("./remote-mcp");
    const origin = (env.KUMI_PUBLIC_ORIGIN ?? "").replace(/\/$/, "") || new URL(c.req.url).origin;
    // Without a key: connect, list the tools, call the ones that cost nothing. A tool that runs a browser is refused
    // with a 401 here, before the MCP server runs: clients start sign-in on that status, not on a tool error.
    if (!(c.req.header("authorization") ?? "").trim()) {
      const called = c.req.method === "POST" ? toolsCalled(await c.req.raw.clone().json().catch(() => null)) : [];
      if (called.some((n) => KEYED_TOOLS.has(n))) {
        // with accounts: the 401 that tells an MCP client where a person signs in (Claude shows its Connect card on it)
        if (acct) return getAuth(env, store.raw as object, mail).mcp(async () => new Response(null, { status: 401 }))(c.req.raw);
        return c.json({ error: "invalid_token", error_description: "This tool runs a real browser and needs a KumiUI API key (Authorization: Bearer kumi_…)." }, 401, { "WWW-Authenticate": 'Bearer realm="kumiui", error="invalid_token", error_description="An API key is required for this tool"' });
      }
      // each call is cheap, but not free to repeat without end: a daily ceiling per calling address (only its hash is kept)
      if (called.length && (await store.countCall("mcp-from:" + (await sha(c.req.header(env.KUMI_IP_HEADER ?? "cf-connecting-ip") ?? "unknown")))) > 300) return c.json({ error: "Too many calls from this address today." }, 429);
      const closed = async () => ({ status: 401, body: { error: "API key required" } });
      return handleMcp(c.req.raw, { gate: closed, quota: async () => "API key required", spend: async () => {}, origin });
    }
    const tr = trReq(c);
    // A bearer that is not one of our API keys is a token a person got by signing in for their assistant. It stands
    // for that account here and nowhere else: same daily checks as the account's own key and the web page.
    const bearer = (c.req.header("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (acct && !keys().has(bearer) && !bearer.startsWith("kumi_")) return getAuth(env, store.raw as object, mail).mcp(async (req, userId, clientId, issuedAt) => {
      // a token is good for an hour by its signature alone; the account's yes is asked for on every call, so that
      // taking an assistant's permission back (or deleting the account) stops it at once
      if (!(await store.assistantAllowed(userId, clientId, issuedAt))) return null;
      const h = "user:" + userId, daily = await dailyOf(userId);
      return handleMcp(req, { origin, gate, quota: async () => ((await todayOf(h)) >= daily ? tr("今天的 {n} 次检查用完了", { n: daily }) : null), spend: async () => { await store.countCall(h); } });
    })(c.req.raw);
    const a = await authed(c, false);
    if (a.err) return a.err;
    const daily = a.hash.startsWith("user:") ? await dailyOf(a.hash.slice(5)) : a.lim.daily;
    const today = () => todayOf(a.hash);
    return handleMcp(c.req.raw, {
      origin,
      gate,
      quota: async () => ((await today()) >= daily ? tr("今天的 {n} 次检查用完了", { n: daily }) : null),
      spend: async () => { await store.countCall(a.hash); },
    });
  });

  /** the page check for connectors (remote MCP, CI, deploy hooks): { url } or { content }, same answer as the web page */
  app.post("/v1/check-page", async (c) => {
    const a = await authed(c);
    if (a.err) return a.err;
    const tr = trReq(c);
    if (a.hash.startsWith("user:")) { const d = await dailyOf(a.hash.slice(5)); if (a.used > d) return c.json({ error: tr("今天的 {n} 次检查用完了", { n: d }) }, 429); }
    const r = await gate(await c.req.json<any>().catch(() => null), reqLang(c));
    return c.json(r.body, r.status);
  });

  app.post("/v1/check", async (c) => {
    const a = await authed(c);
    if (a.err) return a.err;
    const tr = trReq(c);
    const b = await c.req.json<any>();
    if (!b?.spec?.root || !b?.spec?.elements) return c.json({ error: tr("body 需要 { spec: { root, elements }, data?, intent? }") }, 400);
    const data = b.data ?? samples;
    const spec = withData(b.spec, data);
    const r = coach(spec, b.intent ?? "", undefined, data);
    const issues = a.lim.fixes ? r.issues : r.issues.filter((i) => !proRule(i.rule));
    return c.json({
      score: r.score,
      issues,
      suggestions: r.suggestions.filter((x) => a.lim.fixes || x.kind === "ai" || !proRule(x.rule ?? "")).map(({ apply, ...x }) => x),
      plan: a.plan,
      usedToday: a.used,
      hidden: a.lim.fixes ? 0 : r.issues.length - issues.length,
    });
  });

  app.post("/v1/fix", async (c) => {
    const a = await authed(c);
    if (a.err) return a.err;
    const tr = trReq(c);
    if (!a.lim.fixes) return c.json({ error: tr("自动修复需要 Pro 计划") }, 402);
    const b = await c.req.json<any>();
    const data = b.data ?? samples;
    const before = withData(b.spec, data);
    const r = fixAll(before, b.intent ?? "", undefined, data);
    return c.json({ spec: lean(r.spec), applied: r.applied, effects: consequences(before, r.spec, b.intent ?? ""), score: coach(r.spec, b.intent ?? "", undefined, data).score });
  });

  /* ── quality gate for people who don't use a terminal: paste or upload, get the report and a fixed copy ──────
   * Behind the access guard like every /api route. Pages are uploaded, never fetched by URL (the browser sends
   * no URLs to the server). Uploaded HTML runs in a locked-down browser: served from a fake origin with a CSP that
   * forbids fetch / XHR / WebSocket / frames, and only public-internet images, styles and fonts may load. */
  const MAX = 2_000_000;
  async function gate(b: any, readerLang?: UiLang) {
    const lang: Lang = isLang(b?.lang) ? b.lang : "zh";
    // the report's language if one was asked for, else the reader's (no header = Chinese, as before)
    const tr = trAt(isLang(b?.lang) ? langOf(b.lang) : readerLang ?? "zh", "server");
    const name = String(b?.name ?? "page").replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 80) || "page";
    const out = (report: any, fixed?: any) => ({ status: 200 as const, body: { report, html: toHTML(report), md: toMarkdown(report), prompt: toFixPrompt(report), fixed } });
    const fail = (status: 400 | 413 | 501, error: string) => ({ status, body: { error } });
    // a live page by its address: report + a request to paste into the builder (its source is not ours to change)
    if (typeof b?.url === "string" && b.url.trim()) {
      let u: URL;
      try { u = new URL(b.url.trim()); } catch { return fail(400, tr("网址不对：要以 https:// 或 http:// 开头")); }
      if (!/^https?:$/.test(u.protocol) || privateHostname(u.hostname)) return fail(400, tr("只检查公网上的网页（不查本机和内网地址）"));
      if (!opts.pages) return fail(501, tr("这台服务器没有浏览器，不能检查网页"));
      const { rep, shot } = await opts.pages.checkUrl(u.href, lang);
      return out(fromRendered(rep, u.hostname + u.pathname, shot));
    }
    const content = typeof b?.content === "string" ? b.content : "";
    if (!content.trim()) return fail(400, tr("没有内容：输入网址，或上传一个 .html / .json 文件，或者粘贴进来"));
    if (content.length > MAX) return fail(413, tr("文件太大（上限 2 MB）"));
    let json: any = null;
    try { json = JSON.parse(content); } catch { /* not JSON: treat as HTML */ }
    if (json !== null) {
      const kind = detect(json);
      if (!kind) return fail(400, tr("认不出这个 JSON：需要 json-render 页面（有 root 和 elements）或 A2UI 消息数组"));
      const report = kind === "spec" ? checkSpec(json, { intent: b?.intent, name, lang }) : checkA2UI(json, { intent: b?.intent, name, lang });
      let fixed: any;
      if (b?.fix && kind === "spec") {
        const r = fixAll(json, b?.intent ?? "", undefined, json.state?.data ?? samples);
        const after = checkSpec(r.spec, { intent: b?.intent, name, lang });
        fixed = { content: JSON.stringify(r.spec, null, 2), ext: "json", done: r.applied.map((x: any) => x.label ?? x.title ?? String(x)), before: report.summary, after: after.summary, afterReport: after, afterHtml: toHTML(after) };
      }
      return out(report, fixed);
    }
    if (!/<(html|body|div|main|section|p|h1|!doctype)/i.test(content)) return fail(400, tr("看起来不是 HTML 页面"));
    if (!opts.pages) return fail(501, tr("这台服务器上没有浏览器检查。请用本机或 Docker 版：npm run server"));
    const { rep, shot } = await opts.pages.check(content, lang);
    const report = fromRendered(rep, name, shot);
    let fixed: any;
    if (b?.fix) {
      const f = await opts.pages.fix(content, lang);
      const after = fromRendered(f.afterRep, name);
      fixed = { content: f.fixed, ext: "html", diff: f.diff, done: f.done, left: f.left, before: report.summary, after: after.summary, afterReport: after, afterHtml: toHTML(after) };
    }
    return out(report, fixed);
  }

  /* ── quality gate for people who don't use a terminal: a URL, or an uploaded / pasted page ────────────────────
   * Behind the access guard like every /api route. Uploaded HTML runs in a locked-down browser: served from a fake
   * origin with a CSP that forbids fetch / XHR / WebSocket / frames; only public-internet images, styles and fonts
   * may load. URLs: public addresses only (checked here by name, and again by resolved address in the runner). */
  app.post("/gate/check", async (c) => {
    const tr = trReq(c);
    const u = users.get(c.req.raw);
    if (u) {
      const daily = await dailyOf(u.id);
      // counted first, so that requests at once cannot all slip under the limit; a request that is refused did nothing
      // and is taken back off the day, or the account's count and the operator's numbers would show work never done
      const n = await store.countCall("user:" + u.id);
      if (n > daily) { await store.uncountCall("user:" + u.id); return c.json({ error: tr("今天的 {n} 次检查用完了，明天再来", { n: daily }), need: "quota" }, 429); }
    }
    const r = await gate(await c.req.json<any>().catch(() => null), reqLang(c));
    return c.json(r.body, r.status);
  });

  /* ── operator only: behind the access token like every route outside USER_PATHS, or the session of an account
        marked as the operator (the guard above) ───────────────────────────────────────────────────────────────── */
  app.post("/admin/plan", async (c) => {
    const tr = trReq(c);
    if (!acct) return c.json({ error: tr("账号功能没有打开") }, 400);
    const b = await c.req.json<any>().catch(() => ({}));
    if (!["free", "pro"].includes(b?.plan) || typeof b?.email !== "string") return c.json({ error: tr("需要 { email, plan: free | pro }") }, 400);
    // what the plan was before comes from the change itself, so the two records below say what really happened
    const was = await store.setPlan(b.email, b.plan, String(b.note ?? "").slice(0, 200));
    if (!was) return c.json({ error: tr("没有这个邮箱的账号") }, 404);
    const whose = was.userId, before = was.before;
    // written for the operator (who did it) and for the account (what happened to it); a record, never a reason to fail
    try {
      await store.addAdminLog({ actor: users.get(c.req.raw)?.email ?? (env.KUMI_ACCESS_TOKEN ? "access token" : "this machine"), action: "plan-changed", target: b.email.trim().toLowerCase(), detail: `${before} → ${b.plan}${b.note ? " · " + String(b.note).slice(0, 200) : ""}` });
      // the account's line says what happened to it, and nothing of who did it or from where
      if (before !== b.plan) await store.addEvent({ userId: whose, kind: "plan-changed", ip: "", agent: "", detail: b.plan });
    } catch (e) { lost("plan-changed", e); }
    return c.json({ ok: true });
  });
  // who has an account and what each one has: the newest hundred, or those whose address holds `q`
  app.get("/admin/accounts", async (c) => {
    const tr = trReq(c);
    if (!acct) return c.json({ error: tr("账号功能没有打开") }, 400);
    const { total, accounts } = await store.listAccounts({ q: (c.req.query("q") ?? "").trim().slice(0, 120), limit: 100 });
    return c.json({ total, accounts: accounts.map((a) => ({ ...a, verified: !!a.verified, operator: !!a.operator })) });
  });
  // the sign-in history of every account, newest first: who signed up, signed in, got a password wrong, signed out
  app.get("/admin/events", async (c) => {
    const tr = trReq(c);
    if (!acct) return c.json({ error: tr("账号功能没有打开") }, 400);
    return c.json({ events: await store.listEvents({ q: (c.req.query("q") ?? "").trim().slice(0, 120), limit: 100 }) });
  });
  // the back office's own record: plan changes with who made them, and accounts that deleted themselves
  app.get("/admin/log", async (c) => {
    const tr = trReq(c);
    if (!acct) return c.json({ error: tr("账号功能没有打开") }, 400);
    return c.json({ log: await store.listAdminLog({ q: (c.req.query("q") ?? "").trim().slice(0, 100), limit: 100 }) });
  });
  app.get("/admin/stats", async (c) => {
    const tr = trReq(c);
    if (!acct) return c.json({ error: tr("账号功能没有打开") }, 400);
    return c.json({ accounts: await store.accountStats(), checksByDay: await store.usageByDay("user:", 14), designsByDay: await store.usageByDay("design:", 14),
      signupsByDay: await store.signupsByDay(14), plans: PLAN_DAILY, limits: { pages: PLAN_PAGES, designs: PLAN_DESIGNS }, mail: mail.real, model: !!model().call });
  });

  /* ── accounts: Better Auth handler, the signed-in user's own usage and API keys ─────────────────────────────── */
  if (acct) {
    // Every sign-in goes through here, so this is where an account's sign-in history is written: what was asked and
    // how the sign-in library answered, nothing of the library's inside. A wrong password is written against the
    // account it was tried on (an address with no account leaves nothing); a request refused for trying too often is
    // not written at all, so guessing cannot fill the history.
    const WATCHED: Record<string, true> = { "/sign-up/email": true, "/sign-in/email": true, "/sign-out": true, "/change-password": true, "/reset-password": true,
      "/revoke-other-sessions": true, "/oauth2/consent": true };
    // a wrong current password counts against the sign-in it was tried from: ten a day, for changing the password and
    // for deleting the account together. Per sign-in and not per account, so that someone holding a copied sign-in
    // can use up only their own tries, never the owner's.
    const PW_TRIES = 10, pwKey = (userId: string, sid: string) => `pw:${userId}:${sid}`;
    const tooMany = (c: any) => { const tr = trReq(c); return c.json({ error: tr("今天试的次数太多，明天再来"), need: "pw-day" }, 429); };
    /** what a bearer token says about itself, unverified: only ever used to refuse more, never to let in */
    const claimsOf = (bearer: string): { sub?: unknown; azp?: unknown; client_id?: unknown; iat?: unknown } | null => {
      try { const part = bearer.split(".")[1]; return part ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0)))) : null; } catch { return null; }
    };
    app.on(["GET", "POST"], "/auth/*", async (c) => {
      const auth = getAuth(env, store.raw as object, mail), req = c.req.raw;
      const path = new URL(req.url).pathname.slice("/api/auth".length);
      // nothing sent to sign in with is large: refuse a large body before anything reads it
      if (req.method === "POST" && Number(req.headers.get("content-length") ?? 0) > 65536) return c.json({ error: "too large" }, 413);
      // "who is this token for" is asked of the sign-in library, which only looks at the signature: a token whose
      // assistant the account took back, or whose account is gone, gets the same no here as at the MCP endpoint
      if (path === "/oauth2/userinfo") {
        const t = claimsOf((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
        const client = typeof t?.azp === "string" ? t.azp : typeof t?.client_id === "string" ? t.client_id : "";
        if (t && typeof t.sub === "string" && client && !(await store.assistantAllowed(t.sub, client, typeof t.iat === "number" ? t.iat : 0))) return c.json({ error: "invalid_token" }, 401);
        return auth.handler(req);
      }
      if (req.method !== "POST" || !WATCHED[path]) return auth.handler(req);
      // the sign-in library reads a form as well as JSON, so the address is read from either
      // the sign-in library reads a form as well as JSON and decides by a header it reads its own way; what was sent is
      // read here by what it is, never by what the header calls it, so no spelling of the header gets past the history
      const sent = await req.clone().text().catch(() => "");
      const asked: { email?: unknown; token?: unknown; accept?: unknown; oauth_query?: unknown } = (() => {
        try { const v = JSON.parse(sent); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch { /* not JSON: a form */ }
        return Object.fromEntries(new URLSearchParams(sent));
      })();
      // who is signing out or changing the password is only known before it is done
      const was = path === "/sign-out" || path === "/change-password" || path === "/revoke-other-sessions" || path === "/oauth2/consent" ? await auth.api.getSession({ headers: req.headers }).catch(() => null) : null;
      const others = was && path === "/revoke-other-sessions" ? await store.liveOthers(was.user.id, was.session.id) : 0;
      // which assistant a yes is for, and whether the account had already let it in (then a yes changes nothing)
      const yesTo = path === "/oauth2/consent" ? new URLSearchParams(String(asked.oauth_query ?? "")) : null;
      const hadIt = was && yesTo ? (await store.assistantsOf(was.user.id)).some((x) => x.clientId === yesTo.get("client_id")) : false;
      // whose password a reset link sets is only known while the link is still unused
      const reset = path === "/reset-password" && typeof asked.token === "string" ? await store.userIdByResetToken(asked.token).catch(() => null) : null;
      const key = path === "/change-password" && was ? pwKey(was.user.id, was.session.id) : "";
      if (key && (await store.countCall(key)) > PW_TRIES) return tooMany(c);
      const res = await auth.handler(req);
      try {
        // only a wrong current password is a try at the password; anything else that went wrong, and success, is not
        if (key && !(res.status === 400 && (await res.clone().json().catch(() => ({})))?.code === "INVALID_PASSWORD")) await store.uncountCall(key);
        const ip = req.headers.get(env.KUMI_IP_HEADER ?? "cf-connecting-ip") ?? "", agent = req.headers.get("user-agent") ?? "";
        const write = (userId: string | null | undefined, kind: EventKind, detail = "") => (userId ? store.addEvent({ userId, kind, ip, agent, detail }) : undefined);
        if (res.ok && (path === "/sign-up/email" || path === "/sign-in/email")) await write((await res.clone().json().catch(() => ({})))?.user?.id, path === "/sign-up/email" ? "signup" : "signin");
        // only when there were others: a press that ended nothing leaves no line, so it cannot be pressed to fill the history
        else if (res.ok && path === "/revoke-other-sessions") { if (others > 0) await write(was?.user.id, "others-signed-out", String(others)); }
        // a yes to an assistant is written when the account's list has it afterwards and did not before: read from what
        // is stored, not from what was sent, so a no, a yes sent again and a yes the library turned away leave nothing.
        // The address is the one this yes leads back to (the library checked it against the ones registered).
        else if (res.ok && path === "/oauth2/consent") {
          const asst = was && yesTo && !hadIt ? (await store.assistantsOf(was.user.id)).find((x) => x.clientId === yesTo.get("client_id")) : undefined;
          if (asst) await write(was?.user.id, "assistant-allowed", assistantLine(asst.name, hostOf(yesTo!.get("redirect_uri") ?? "")));
        }
        else if (res.ok) await write(path === "/reset-password" ? reset : was?.user.id, path === "/sign-out" ? "signout" : "password-changed");
        // 401 is the wrong password. 403 is the right one on an address not confirmed yet: not a wrong password, not written
        else if (path === "/sign-in/email" && res.status === 401 && typeof asked.email === "string") await write(await store.userIdByEmail(asked.email), "signin-failed");
      } catch (e) { lost(path, e); /* the history is a record of the sign-in, never a reason for it to fail */ }
      return res;
    });
    const me = (c: any) => users.get(c.req.raw);
    /** one line in the account's own history for something it did on its safety page; never a reason for the thing to fail */
    const note = async (c: any, userId: string, kind: EventKind, detail = "") => {
      try { await store.addEvent({ userId, kind, ip: c.req.header(env.KUMI_IP_HEADER ?? "cf-connecting-ip") ?? "", agent: c.req.header("user-agent") ?? "", detail }); } catch (e) { lost(kind, e); }
    };
    app.get("/me", async (c) => {
      const tr = trReq(c);
      const u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      const plan = await store.planOf(u.id);
      return c.json({ user: { id: u.id, email: u.email, name: u.name }, plan, operator: (await store.isOperator(u.id)) || undefined, usedToday: await todayOf("user:" + u.id), daily: PLAN_DAILY[plan] ?? PLAN_DAILY.free,
        pages: { used: (await store.listUserProjects(u.id)).length, max: PLAN_PAGES[plan] ?? PLAN_PAGES.free, versions: KEEP_VERSIONS },
        designs: model().call ? { used: await todayOf("design:" + u.id), max: PLAN_DESIGNS[plan] ?? PLAN_DESIGNS.free } : null,
        keys: await store.listKeys(u.id), checkout: plan === "free" ? env.KUMI_PRO_CHECKOUT_URL ?? null : null });
    });
    /* the account's own safety page: where it is signed in, which assistants it let in, and the way out. The sign-in
       library has routes for some of this; they are switched off (server/auth.ts says why) and these are used instead. */
    app.get("/me/security", async (c) => {
      const tr = trReq(c), u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      const live = (await store.sessionsOf(u.id)).filter((x) => new Date(x.expiresAt).getTime() > Date.now());
      return c.json({ sessions: live.map((x) => ({ id: x.id, current: x.id === u.sid, since: x.createdAt, ip: x.ipAddress ?? "", agent: (x.userAgent ?? "").slice(0, 300) })),
        // an assistant names itself, so two can carry the same name: the address each leads back to tells them apart
        assistants: (await store.assistantsOf(u.id)).map((x) => ({ id: x.clientId, name: nameOf(x.name), since: x.createdAt, to: backTo(x.redirectUris) })),
        // null when the history cannot be read: the devices and assistants above must not go down with it, and the page says so
        events: await store.eventsOf(u.id, 30).catch(() => null) });
    });
    app.post("/me/sessions/end", async (c) => {
      const tr = trReq(c), u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      const id = String((await c.req.json<any>().catch(() => ({})))?.id ?? "");
      if (id === u.sid) return c.json({ error: tr("这是你现在用的这台设备，用“退出登录”") }, 400);
      const which = (await store.sessionsOf(u.id)).find((x) => x.id === id);
      if (!which || !(await store.endSession(u.id, id))) return c.json({ error: tr("没有找到") }, 404);
      await note(c, u.id, "device-signed-out", which.userAgent ?? "");
      return c.json({ ok: true });
    });
    app.post("/me/assistants/revoke", async (c) => {
      const tr = trReq(c), u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      const id = String((await c.req.json<any>().catch(() => ({})))?.id ?? "");
      const asst = (await store.assistantsOf(u.id)).find((x) => x.clientId === id);
      if (!(await store.revokeAssistant(u.id, id))) return c.json({ error: tr("没有找到") }, 404);
      await note(c, u.id, "assistant-revoked", asst ? assistantLine(asst.name, backTo(asst.redirectUris)) : "");
      return c.json({ ok: true });
    });
    // Deleting the account always asks for the password, however fresh the session. The pages go first: the user's
    // row takes only the note of whose they were with it, and a page nobody owns would show up among the operator's.
    app.post("/me/delete", async (c) => {
      const tr = trReq(c), u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      const password = String((await c.req.json<any>().catch(() => ({})))?.password ?? "");
      const auth = getAuth(env, store.raw as object, mail), headers = c.req.raw.headers;
      // a stolen session must not be a way to try passwords without end (counted first, so that tries sent together
      // cannot slip under the limit)
      if ((await store.countCall(pwKey(u.id, u.sid))) > PW_TRIES) return tooMany(c);
      if (!password || !(await auth.api.verifyPassword({ headers, body: { password } }).then(() => true, () => false))) return c.json({ error: tr("密码不对") }, 403);
      // several requests at once all get this far. The record counts one deletion: the request that counts first while
      // the account is still there (one that comes after the claim was dropped finds the account gone)
      const claim = `del:${u.id}`, first = (await store.countCall(claim)) === 1 && !!(await store.userIdByEmail(u.email));
      try {
        await store.forgetUserData(u.id);
        // pressed twice at once, the second finds the sign-in already gone: the account is deleted, which is what was asked
        try { await auth.api.deleteUser({ headers, body: { password } }); } catch (e) { if (await store.userIdByEmail(u.email)) throw e; }
        // the back office keeps that an account left, and nothing of whose it was
        try { await store.forgetInAdminLog(u.email); if (first) await store.addAdminLog({ actor: "", action: "account-deleted" }); } catch (e) { lost("account-deleted", e); }
      } finally { await store.dropCount(claim).catch(() => undefined); }
      return c.json({ ok: true });
    });
    app.post("/me/keys", async (c) => {
      const tr = trReq(c);
      const u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      const name = String((await c.req.json<any>().catch(() => ({})))?.name ?? "").slice(0, 40);
      const { key, prefix } = newApiKey();
      const id = crypto.randomUUID();
      if (!(await store.addKey({ id, userId: u.id, hash: await sha(key), prefix, name }, 5))) return c.json({ error: tr("最多 5 个 API key，先删掉不用的") }, 400);
      return c.json({ id, prefix, name, key });   // the only time the key is shown
    });
    app.delete("/me/keys/:id", async (c) => {
      const tr = trReq(c);
      const u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      return (await store.deleteKey(u.id, c.req.param("id"))) ? c.json({ ok: true }) : c.json({ error: tr("没有这个 key") }, 404);
    });

    /* form inbox, the account's side: create (at most 10), list, read, delete. 404 for one that is not theirs. */
    app.get("/me/inbox", async (c) => { const u = me(c); return u ? c.json({ on: inbox, inboxes: inbox ? await store.listInboxes(u.id) : [] }) : c.json({ on: false, inboxes: [] }); });
    app.post("/me/inbox", async (c) => {
      const tr = trReq(c); const u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      if (!inbox) return c.json({ error: tr("这个服务没有开启表单收件") }, 404);
      const label = String((await c.req.json<any>().catch(() => ({}))).label ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 60);
      const key = "fi_" + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => INBOX_ABC[b % INBOX_ABC.length]).join("");
      if (await store.addInbox({ key, userId: u.id, label }, 10)) return c.json({ key, label });
      const same = (await store.listInboxes(u.id)).find((i) => i.label === label); // the same site downloaded again keeps its inbox
      return same ? c.json({ key: same.key, label }) : c.json({ error: tr("收件箱最多 10 个，先删掉不用的") }, 409);
    });
    app.get("/me/inbox/:key", async (c) => {
      const tr = trReq(c); const u = me(c);
      const rows = u && inbox ? await store.listSubmissions(u.id, c.req.param("key"), 200) : null;
      if (!rows) return c.json({ error: tr("没有这个收件箱") }, 404);
      return c.json(rows.map((r) => ({ id: r.id, at: r.at, fields: JSON.parse(r.fields) as [string, string][] })));
    });
    app.delete("/me/inbox/:key", async (c) => { const tr = trReq(c); const u = me(c); return u && inbox && (await store.deleteInbox(u.id, c.req.param("key"))) ? c.json({ ok: true }) : c.json({ error: tr("没有这个收件箱") }, 404); });
    app.delete("/me/inbox/:key/:id", async (c) => { const tr = trReq(c); const u = me(c); return u && inbox && (await store.deleteSubmission(u.id, c.req.param("key"), Number(c.req.param("id")) || 0)) ? c.json({ ok: true }) : c.json({ error: tr("没有这个收件箱") }, 404); });

    /* an account's own saved pages. Every route answers 404 for a page that is not this account's, the same as for one
       that does not exist, so ids cannot be probed. Limits: pages by plan (PLAN_PAGES), 1.9 MB a page definition, the
       newest KEEP_VERSIONS versions of a page kept. */
    const MAX_SPEC = 1_900_000; // room for six of the person's own photos (made small in the browser); a D1 value may be 2 MB
    const pagesOf = async (userId: string) => PLAN_PAGES[await store.planOf(userId)] ?? PLAN_PAGES.free;
    const mine = async (c: any): Promise<{ u: { id: string }; id: string } | Response> => {
      const tr = trReq(c); const u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      const id = c.req.param("id");
      if (id && !(await store.ownsProject(u.id, id))) return c.json({ error: tr("没有这个项目") }, 404);
      return { u, id };
    };
    const specOf = (c: any, spec: unknown): string | Response => {
      const tr = trReq(c);
      if (!spec || typeof spec !== "object") return c.json({ error: tr("缺少页面定义") }, 400);
      const s = JSON.stringify(lean(spec as Spec));
      return s.length > MAX_SPEC ? c.json({ error: tr("页面定义太大，存不下") }, 413) : s;
    };
    app.get("/me/projects", async (c) => { const m = await mine(c); return m instanceof Response ? m : c.json(await store.listUserProjects(m.u.id)); });
    app.post("/me/projects", async (c) => {
      const tr = trReq(c); const m = await mine(c); if (m instanceof Response) return m;
      const b = await c.req.json<any>().catch(() => ({}));
      const s = specOf(c, b?.spec); if (s instanceof Response) return s;
      const intent = String(b?.intent ?? "").slice(0, 2000), id = newId();
      await store.createProject({ id, name: String(b?.name || intent || tr("未命名页面")).slice(0, 80), intent, palette: typeof b?.palette === "string" ? b.palette.slice(0, 80) : null });
      const max = await pagesOf(m.u.id);
      if (!(await store.claimProject(m.u.id, id, max))) { await store.deleteProject(id); return c.json({ error: tr("最多保存 {n} 个页面，先删掉不用的", { n: max }) }, 400); }
      return c.json({ id, version: await store.addVersion(id, s, String(b?.note ?? tr("第一版")).slice(0, 200), "human") });
    });
    app.get("/me/projects/:id", async (c) => {
      const m = await mine(c); if (m instanceof Response) return m;
      const p = (await store.getProject(m.id))!;
      const spec = p.latest ? (JSON.parse(p.latest.spec) as Spec) : null;
      return c.json({ ...p, latest: p.latest && { ...p.latest, spec }, check: spec ? summary(spec, p.intent) : null });
    });
    app.delete("/me/projects/:id", async (c) => { const m = await mine(c); if (m instanceof Response) return m; await store.deleteProject(m.id); return c.json({ ok: true }); });
    app.post("/me/projects/:id/versions", async (c) => {
      const m = await mine(c); if (m instanceof Response) return m;
      const b = await c.req.json<any>().catch(() => ({}));
      const s = specOf(c, b?.spec); if (s instanceof Response) return s;
      const id = await store.addVersion(m.id, s, String(b?.note ?? "").slice(0, 200), "human", Number.isInteger(b?.after) ? b.after : undefined);
      if (id === null) return newer(c);
      await store.trimVersions(m.id, KEEP_VERSIONS);
      return c.json({ id, check: summary(b.spec, (await store.getProject(m.id))?.intent ?? "") });
    });
    app.get("/me/projects/:id/versions", async (c) => { const m = await mine(c); return m instanceof Response ? m : c.json(await store.listVersions(m.id)); });
    app.get("/me/versions/:vid", async (c) => {
      const tr = trReq(c); const u = me(c);
      if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
      const v = await store.getVersion(Number(c.req.param("vid")));
      if (!v || !(await store.ownsProject(u.id, v.project_id))) return c.json({ error: tr("没有这个版本") }, 404);
      return c.json({ ...v, spec: JSON.parse(v.spec) });
    });
  }

  app.get("/v1/usage", async (c) => {
    const a = await authed(c);
    if (a.err) return a.err;
    return c.json({ plan: a.plan, limit: a.lim.daily, days: await store.usage(a.hash) });
  });

  /* ── connectors: the customer's own systems (credentials stay in env) ── */
  // Built-in connectors, then the owner's own sources from kumi.sources.json / KUMI_SOURCES.
  // The browser can only name a source by id; it can never supply a URL, header or query (no SSRF surface).
  app.get("/connectors", async (c) => {
    const tr = trReq(c);
    const own = await loadSources(env).catch(() => []);
    return c.json([
      ...CONNECTORS.map((x) => ({ id: x.id, name: x.name, for: tr(x.for), env: x.env.map((v) => tr(v)), configured: x.configured(env), planned: !!x.planned })),
      ...own.map((s) => ({ id: `src:${s.id}`, name: s.name ?? s.id, for: tr(kindLabel(s.kind)), env: ["kumi.sources.json"], configured: true, planned: false, custom: true })),
      ...(own.length ? [] : [{ id: "generic", name: tr("其他任何后端"), for: tr("REST / GraphQL / OpenAPI / MySQL / Supabase / Firebase / Airtable / Notion / 已发布的表格"), env: ["kumi.sources.json"], configured: false, planned: false, generic: true }]),
    ]);
  });
  app.post("/connectors/:id/pull", async (c) => {
    const tr = trReq(c);
    const id = c.req.param("id");
    if (id.startsWith("src:")) {
      const def = (await loadSources(env)).find((s) => s.id === id.slice(4));
      if (!def) return c.json({ error: tr("kumi.sources.json 里没有这个数据源") }, 404);
      const datasets = normalizeAll(await pullSource(def, env));
      return c.json({ name: def.name ?? def.id, datasets, counts: Object.fromEntries(Object.entries(datasets).map(([k, v]) => [k, v.length])) });
    }
    const x = CONNECTORS.find((k) => k.id === id);
    if (!x) return c.json({ error: tr("没有这个数据源") }, 404);
    if (!x.configured(env)) return c.json({ error: tr("还没配置：在 .env 里填 {vars}", { vars: x.env.map((v) => tr(v)).join(reqLang(c) === "en" || reqLang(c) === "es" ? ", " : "、") }) }, 400);
    const datasets = normalizeAll(await x.pull(env));
    return c.json({ name: x.name, datasets, counts: Object.fromEntries(Object.entries(datasets).map(([k, v]) => [k, v.length])) });
  });

  /* ── forms: write-back to a source the owner declared writable (double opt-in, column whitelist) ── */
  app.post("/forms/:source/:form", async (c) => {
    const tr = trReq(c);
    const def = (await loadSources(env)).find((s) => s.id === c.req.param("source"));
    if (!def) return c.json({ error: tr("kumi.sources.json 里没有这个数据源") }, 404);
    try {
      return c.json(await writeForm(def, c.req.param("form"), await c.req.json(), env));
    } catch (e) {
      return c.json({ error: sayError(e, tr) }, e instanceof WriteRefused ? 403 : 502);
    }
  });

  /* ── status ── */
  /* form inbox, the visitor's side. A plain HTML form post from a page hosted anywhere; answered with a small fixed page.
     Limits: 16 KB a post, 12 fields, 60 characters a name, 2000 a value, 30 posts a day per inbox, 10 a day per sender
     address, 500 kept per inbox. A filled trap field is answered like a success and nothing is kept. Values are stored as
     text and only ever shown as text; nothing is mailed, forwarded or fetched. */
  // the answer is in the language the downloaded page says it is in (its _lang field), not the server's: a table, not tr()
  // i18n-skip-start
  const INBOX_SAID: Record<string, [string, string, string, string]> = {
    zh: ["已收到", "谢谢，你填的内容已经送到。", "没有送到", "今天这个表单收到的内容太多，或者填的内容超出了限制。请直接用页面上的电话或地址联系。"],
    en: ["Received", "Thank you. What you wrote has been delivered.", "Not delivered", "This form has taken too much today, or what was sent is over its limits. Please use the phone number or address on the page."],
    ja: ["送信しました", "ありがとうございます。内容をお届けしました。", "送信できませんでした", "本日の受付上限に達したか、内容が上限を超えています。ページに記載の電話番号や住所からご連絡ください。"],
    es: ["Recibido", "Gracias. Lo que has escrito se ha entregado.", "No se ha entregado", "Este formulario ha recibido demasiado hoy, o lo enviado supera sus límites. Usa el teléfono o la dirección de la página."],
  };
  // i18n-skip-end
  const INBOX_BACK: Record<string, string> = { zh: "返回页面", en: "Back to the page", ja: "ページに戻る", es: "Volver a la página" }; // i18n-skip
  // the page the visitor came from, for a way back: only a plain http(s) address, written out again from its parts
  const backOf = (c: any): string => { try { const u = new URL(c.req.header("referer") ?? ""); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? (u.origin + u.pathname).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`).slice(0, 300) : ""; } catch { return ""; } };
  const inboxPage = (asked: string, ok: boolean, status: number, back = "") => {
    const lang = Object.hasOwn(INBOX_SAID, asked) ? asked : "en"; // never a name off the object's prototype
    const s = INBOX_SAID[lang];
    return new Response(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${s[ok ? 0 : 2]}</title><body style="font:16px/1.6 system-ui,sans-serif;max-width:32rem;margin:20vh auto;padding:0 24px;color:#1f2328;background:#fff"><h1 style="font-size:24px">${s[ok ? 0 : 2]}</h1><p>${s[ok ? 1 : 3]}</p>${back ? `<p><a href="${back}" rel="noreferrer" style="color:#0b57d0">${INBOX_BACK[lang]}</a></p>` : ""}</body></html>`,
      { status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store" } });
  };
  if (inbox) app.post("/inbox/:key", async (c) => {
    const key = c.req.param("key");
    const type = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (type !== "application/x-www-form-urlencoded" || Number(c.req.header("content-length") ?? 0) > 16_384) return inboxPage("en", false, 413);
    // read at most 16 KB whatever the header said (a body sent in pieces has no length up front)
    let body = ""; let size = 0; const rd = c.req.raw.body?.getReader(); const dec = new TextDecoder();
    while (rd) { const { done, value } = await rd.read(); if (done) break; size += value.byteLength; if (size > 16_384) { await rd.cancel().catch(() => {}); return inboxPage("en", false, 413); } body += dec.decode(value, { stream: true }); }
    const back = backOf(c);
    const pairs = [...new URLSearchParams(body)];
    const lang = pairs.find(([k]) => k === "_lang")?.[1] ?? "en";
    if (!(await store.inboxExists(key))) return inboxPage(lang, false, 404, back);
    if (pairs.some(([k, v]) => k === "_website" && v.trim())) return inboxPage(lang, true, 200, back); // the trap field: only a script fills it
    const clean = (s: string, n: number) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, n);
    const fields = pairs.filter(([k]) => !k.startsWith("_")).map(([k, v]) => [clean(k, 60), clean(v, 2000)] as [string, string]).filter(([k, v]) => k && v);
    if (!fields.length || fields.length > 12 || pairs.some(([k, v]) => !k.startsWith("_") && v.length > 2000)) return inboxPage(lang, false, 400, back);
    const ip = c.req.header(env.KUMI_IP_HEADER ?? "cf-connecting-ip") ?? "unknown";
    if ((await store.countCall("inbox-from:" + (await sha(key + "|" + ip)))) > 10) return inboxPage(lang, false, 429, back);
    if ((await store.countCall("inbox:" + key)) > 30) return inboxPage(lang, false, 429, back);
    if ((await store.countSubmissions(key)) >= 500) return inboxPage(lang, false, 429, back);
    await store.addSubmission(key, JSON.stringify(fields));
    return inboxPage(lang, true, 200, back);
  });

  const status = async (c: any) => {
    const m = model();
    // ?schema=1: asked by the deploy script (scripts/schema-check.ts), which stops when this differs from schema.sql
    const schema = c.req.query("schema") === "1" ? { schema: await store.shape() } : {};
    return c.json({ ...schema, model: m.name, ready: !!m.call, demo: false, storage: true, accounts: acct, inbox, github: acct && !!env.GITHUB_CLIENT_ID, mail: acct && mail.real, checkout: acct && !!env.KUMI_PRO_CHECKOUT_URL, plans: acct ? PLAN_DAILY : null,
      limits: acct ? { pages: PLAN_PAGES, designs: m.call ? PLAN_DESIGNS : null, versions: KEEP_VERSIONS } : null });
  };
  app.get("/status", status);
  app.post("/status", status);

  /* ── AI ── */
  app.post("/generate", async (c) => {
    const { intent = "", forceLLM = false, designFirst = false, taste, base } = await c.req.json<any>();
    const m = model();
    const r = await generate(intent, samples, { callModel: m.call, forceLLM, designFirst: !!designFirst, taste: await tasteOf(taste), base });
    return c.json({ spec: lean(r.spec), path: r.path, log: r.log, model: m.name });
  });

  // AI designs, rules check: a business site from the person's facts (src/engine/design.ts). Without a model the
  // answer says so and the app keeps the rules' page. Two doors to the same work: the operator's (/design, behind the
  // token) and a signed-in account's (/me/design, counted against its plan's designs a day).
  const design = async (b: any) => {
    const m = model();
    if (!m.call) return { path: "no-model", model: null };
    const choices = {
      styles: STYLES.map((x) => { const r = refForPack(x.id); return { id: x.id, name: x.en, recipe: x.recipe, fits: x.fits, plan: x.plan, ...(r ? { family: FAMILY_NAMES[r.family], ...(r.caveat ? { guard: r.caveat } : {}) } : {}) }; }),
      palettes: [...palettes, ...LIBRARY].filter((p) => p.fits.includes("marketing") || p.fits.includes("commerce")).map((p) => ({ id: p.id, name: p.name, mode: p.mode, note: p.note })),
      types: TYPE_PAIRS.map((t) => ({ id: t.id, name: t.name, kind: t.kind, moods: [...t.moods] })),
    };
    const r = await designSite(String(b?.intent ?? "").slice(0, 2000), b?.facts && typeof b.facts === "object" ? b.facts : {}, samples, m.call, choices);
    return { spec: lean(r.spec), plan: r.plan ?? null, path: r.path, log: r.log, model: m.name };
  };
  app.post("/design", async (c) => c.json(await design(await c.req.json<any>().catch(() => ({})))));
  if (acct) app.post("/me/design", async (c) => {
    const tr = trReq(c);
    const u = users.get(c.req.raw);
    if (!u) return c.json({ error: tr("用访问口令进来的没有账号") }, 400);
    if (!model().call) return c.json({ path: "no-model", model: null });
    const raw = await c.req.text();
    if (raw.length > 2_000_000) return c.json({ error: tr("页面定义太大，存不下") }, 413); // the person's photos ride along to be placed; the model sees only their descriptions
    const max = PLAN_DESIGNS[await store.planOf(u.id)] ?? PLAN_DESIGNS.free;
    if ((await store.countCall("design:" + u.id)) > max) { await store.uncountCall("design:" + u.id); return c.json({ error: tr("今天的 {n} 次 AI 设计用完了，明天再来", { n: max }), need: "quota" }, 429); }
    let b: any = {}; try { b = JSON.parse(raw); } catch { /* an empty request designs nothing */ }
    // counted before the model is asked, so that many requests at once cannot all slip under the limit; a request
    // refused for being over it (above) and a design the model failed to make gave the person nothing, and are taken
    // back off their day
    const out = await design(b);
    if (out.path !== "design") await store.uncountCall("design:" + u.id);
    return c.json(out);
  });

  app.post("/edit-block", async (c) => {
    const { spec, key, instruction, taste } = await c.req.json<any>();
    const m = model();
    const tr = trReq(c);
    if (!m.call) throw new Error(tr("没有配置模型：在 .env 里设置 ANTHROPIC_API_KEY（或 KUMI_PRESET=mock 试用）"));
    return c.json({ ...(await editBlock(spec, key, instruction, m.call, { datasets: samples, taste: await tasteOf(taste) })), model: m.name });
  });

  app.post("/critique", async (c) => {
    const { spec, image, intent, taste } = await c.req.json<any>();
    const m = model();
    const tr = trReq(c);
    if (!m.call) throw new Error(tr("没有配置模型：在 .env 里设置 ANTHROPIC_API_KEY（或 KUMI_PRESET=mock 试用）"));
    return c.json({ ...(await critique(spec, image, m.call, { intent, taste: await tasteOf(taste) })), model: m.name });
  });

  /* ── projects & versions ── */
  app.get("/projects", async (c) => c.json(await store.listProjects()));

  app.post("/projects", async (c) => {
    const tr = trReq(c);
    const { name, intent = "", palette = null, spec, note = tr("第一版") } = await c.req.json<any>();
    const id = newId();
    await store.createProject({ id, name: name || intent || tr("未命名页面"), intent, palette });
    const vid = spec ? await store.addVersion(id, JSON.stringify(lean(spec)), note, "human") : 0;
    return c.json({ id, version: vid });
  });

  app.get("/projects/:id", async (c) => {
    const tr = trReq(c);
    const p = await store.getProject(c.req.param("id"));
    if (!p) return c.json({ error: tr("没有这个项目") }, 404);
    const spec = p.latest ? (JSON.parse(p.latest.spec) as Spec) : null;
    return c.json({ ...p, latest: p.latest && { ...p.latest, spec }, check: spec ? summary(spec, p.intent) : null });
  });

  app.patch("/projects/:id", async (c) => {
    await store.updateProject(c.req.param("id"), await c.req.json());
    return c.json({ ok: true });
  });

  app.delete("/projects/:id", async (c) => {
    await store.deleteProject(c.req.param("id"));
    return c.json({ ok: true });
  });

  /** save a version; the server re-checks it so stored versions always carry their score */
  app.post("/projects/:id/versions", async (c) => {
    const { spec, note = "", author = "human", after } = await c.req.json<any>();
    const id = await store.addVersion(c.req.param("id"), JSON.stringify(lean(spec)), note, author, Number.isInteger(after) ? after : undefined);
    if (id === null) return newer(c);
    const p = await store.getProject(c.req.param("id"));
    return c.json({ id, check: summary(spec, p?.intent ?? "") });
  });

  app.get("/projects/:id/versions", async (c) => c.json(await store.listVersions(c.req.param("id"))));

  app.get("/versions/:vid", async (c) => {
    const tr = trReq(c);
    const v = await store.getVersion(Number(c.req.param("vid")));
    if (!v) return c.json({ error: tr("没有这个版本") }, 404);
    return c.json({ ...v, spec: JSON.parse(v.spec) });
  });

  /* ── evaluate: the separate, skeptical judge (rules, plus the model if one is configured) ── */
  app.post("/evaluate", async (c) => {
    const tr = trReq(c);
    const { spec, intent = "", palette, screenshot } = await c.req.json<any>();
    if (!spec?.elements) return c.json({ error: tr("缺少 spec") }, 400);
    const full = withData(spec, samples);
    const past = (await store.listJudgments(300)).filter((j) => j.intent && intent && (j.intent.includes(intent.slice(0, 4)) || intent.includes(j.intent.slice(0, 4))));
    const ev = await evaluate(spec, intent, { issues: lint(full, samples), paletteProblems: palette ? checkPalette(paletteById(palette)) : [], precedent: past.map((j) => ({ intent: j.intent, decision: j.decision, reasons: j.reasons, note: j.note })), screenshot, define: (id: string) => metricById(id)?.define }, model().call);
    return c.json({ ...ev, model: ev.by === "rules+llm" ? model().name : null });
  });

  /* ── judgments: every keep / reject with the page it was about (dataset for harness + evaluator) ── */
  app.post("/judgments", async (c) => {
    const tr = trReq(c);
    const j = await c.req.json<any>();
    // a verdict is the ground truth the judge is fitted to: one that cannot be stored is refused here with a reason,
    // not by the database
    if (typeof j?.intent !== "string" || !j.intent.trim() || typeof j?.decision !== "string" || !j.decision.trim() || typeof j?.candidate !== "string" || !j.candidate.trim())
      return c.json({ error: tr("缺少 intent、decision 或 candidate") }, 400);
    const id = await store.addJudgment({ ...j, at: new Date().toISOString(), reasons: Array.isArray(j.reasons) ? j.reasons.slice(0, 8) : [] });
    return c.json({ id });
  });
  app.get("/judgments", async (c) => {
    const rows = await store.listJudgments();
    if (c.req.query("format") === "jsonl") return c.text(rows.map((r) => JSON.stringify(r)).join("\n") + "\n", 200, { "content-type": "application/x-ndjson" });
    return c.json(rows.map(({ spec, ...r }) => ({ ...r, hasSpec: !!spec })));
  });

  /* ── taste (human settings) ── */
  app.get("/taste", async (c) => c.json(await tasteOf()));
  app.put("/taste", async (c) => {
    const t = (await c.req.json<any>()) as Taste;
    const next = { ...DEFAULT_TASTE, ...t, learned: learn({ ...DEFAULT_TASTE, ...t }) };
    await store.putTaste(next);
    return c.json(next);
  });
  app.post("/feedback", async (c) => {
    const f = await c.req.json<any>();
    const t = await tasteOf();
    const next: Taste = { ...t, feedback: [...t.feedback, { ...f, at: new Date().toISOString() }] };
    next.learned = learn(next);
    await store.putTaste(next);
    return c.json(next);
  });

  return app;
}

function summary(spec: Spec, intent: string) {
  const full = withData(spec, samples);
  const issues = lint(full, samples);
  return { score: score(full, intent, issues).total, errors: issues.filter((i) => i.severity === "error").length, warnings: issues.filter((i) => i.severity === "warn").length };
}
