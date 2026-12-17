/**
 * Accounts (KUMI_ACCOUNTS=1): what a signed-up visitor can and cannot reach, quotas, API keys.
 *   npx tsx scripts/test/accounts.test.mts
 */
import { readFileSync } from "node:fs";
import { createApp } from "../../server/app";
import { sqliteStore } from "../../server/store";

const schema = readFileSync(new URL("../../server/schema.sql", import.meta.url), "utf8");
let failed = 0;
const ok = (cond: boolean, label: string) => { console.log(`${cond ? "✓" : "✗"} ${label}`); if (!cond) failed++; };
const ORIGIN = "https://check.example";
const SPEC = JSON.stringify({ root: "p", elements: { p: { type: "Page", props: { title: "t" }, children: [] } } });

let ipSeq = 0;
type Sent = { to: string; subject: string; text: string };
async function make(env: Record<string, string>, outbox?: Sent[]) {
  const ip = `203.0.113.${++ipSeq}`;   // each test client is a different visitor
  const store = await sqliteStore(":memory:", schema);
  const mail = outbox ? { real: true, send: async (m: Sent) => { outbox.push(m); } } : undefined;
  const app = createApp({ store, env, mail });
  let cookie = "";
  const call = async (path: string, init: RequestInit & { origin?: string | null; keepCookie?: boolean } = {}) => {
    const headers = new Headers(init.headers);
    headers.set("host", "check.example");
    headers.set("cf-connecting-ip", ip);
    if (init.origin !== null) headers.set("origin", init.origin ?? ORIGIN);
    if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
    if (cookie && init.keepCookie !== false) headers.set("cookie", cookie);
    const r = await app.fetch(new Request(`${ORIGIN}${path}`, { ...init, headers }));
    const set = r.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
    return r;
  };
  return { call, store, signOutLocal: () => { cookie = ""; } };
}

const base = { KUMI_ACCESS_TOKEN: "operator-token-123", KUMI_PUBLIC_ORIGIN: ORIGIN, BETTER_AUTH_SECRET: "s".repeat(16) + "0123456789abcdef", KUMI_FREE_DAILY: "2" };

// 1. off by default: no sign-up, nothing opens up
{
  const { call } = await make({ KUMI_ACCESS_TOKEN: "operator-token-123", KUMI_PUBLIC_ORIGIN: ORIGIN });
  ok((await call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "a@b.co", password: "long-password-1", name: "a" }) })).status === 401, "accounts off: sign-up is behind the access token");
  ok((await (await call("/api/status")).json()).accounts === false, "accounts off: /api/status says so");
}

// 2. on: sign up, then only the page check and the own account open
{
  const { call, signOutLocal } = await make({ ...base, KUMI_ACCOUNTS: "1" });
  ok((await (await call("/api/status")).json()).accounts === true, "accounts on: /api/status says so");
  ok((await call("/api/gate/check", { method: "POST", body: JSON.stringify({ content: SPEC }) })).status === 401, "not signed in: page check asks to sign in");
  ok((await call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "a@b.co", password: "short", name: "a" }) })).status >= 400, "a short password is refused");
  const up = await call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "a@b.co", password: "long-password-1", name: "a" }) });
  ok(up.status === 200, `sign-up works (${up.status})`);
  ok((await call("/api/me")).status === 200, "signed in: own account");
  ok((await call("/api/gate/check", { method: "POST", body: JSON.stringify({ content: SPEC }) })).status === 200, "signed in: page check works");
  ok((await call("/api/projects")).status === 401, "signed in: projects stay behind the operator token");
  ok((await call("/api/evaluate", { method: "POST", body: "{}" })).status === 401, "signed in: the model judge stays behind the operator token");
  ok((await call("/api/connectors")).status === 401, "signed in: data connectors stay behind the operator token");
  await call("/api/gate/check", { method: "POST", body: JSON.stringify({ content: SPEC }) });
  const over = await call("/api/gate/check", { method: "POST", body: JSON.stringify({ content: SPEC }) });
  ok(over.status === 429, `daily quota (2) is enforced (${over.status})`);

  // API keys: shown once, stored hashed, work for /api/v1/check-page and share the account's quota
  const k = await (await call("/api/me/keys", { method: "POST", body: JSON.stringify({ name: "ci" }) })).json();
  ok(/^kumi_[0-9a-f]{48}$/.test(k.key), "a new API key is returned once");
  const list = await (await call("/api/me")).json();
  ok(list.keys.length === 1 && !JSON.stringify(list).includes(k.key), "the key list never shows the key itself");
  signOutLocal();
  const v1 = await call("/api/v1/check-page", { method: "POST", body: JSON.stringify({ content: SPEC }), headers: { authorization: `Bearer ${k.key}` }, origin: null });
  ok(v1.status === 429, `the key shares the account's daily quota (${v1.status})`);
  ok((await call("/api/v1/check-page", { method: "POST", body: JSON.stringify({ content: SPEC }), headers: { authorization: "Bearer kumi_" + "0".repeat(48) }, origin: null })).status === 401, "an unknown key is refused");
  ok((await call("/api/me")).status === 401, "signed out: own account needs sign-in again");

  // cross-site
  ok((await call("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: "a@b.co", password: "long-password-1" }), origin: "https://evil.example" })).status === 403, "sign-in from another site is refused");
  const inn = await call("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: "a@b.co", password: "wrong-password-9" }) });
  ok(inn.status === 401 || inn.status === 400, `a wrong password is refused (${inn.status})`);
}

// 3. a second account cannot see or delete the first one's keys
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1" });
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "one@b.co", password: "long-password-1", name: "one" }) });
  const key = await (await a.call("/api/me/keys", { method: "POST", body: "{}" })).json();
  a.signOutLocal();
  const up2 = await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "two@b.co", password: "long-password-2", name: "two" }) });
  if (up2.status !== 200) console.log("second sign-up:", up2.status, await up2.text());
  ok((await (await a.call("/api/me")).json()).keys.length === 0, "another account sees none of the first account's keys");
  ok((await a.call(`/api/me/keys/${key.id}`, { method: "DELETE" })).status === 404, "another account cannot delete them");
}

// 3b. saved pages belong to the account that saved them
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1" });
  const spec = { root: "r", elements: { r: { type: "Page", props: { title: "t" }, children: [] } }, state: {} };
  ok((await a.call("/api/me/projects")).status === 401, "saved pages need a session");
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "p1@b.co", password: "long-password-1", name: "p1" }) });
  ok((await a.call("/api/me/projects", { method: "POST", body: JSON.stringify({ name: "no spec" }) })).status === 400, "a page without a definition is refused");
  ok((await a.call("/api/me/projects", { method: "POST", body: JSON.stringify({ name: "big", spec: { ...spec, state: { x: "y".repeat(1_900_001) } } }) })).status === 413, "an oversized page definition is refused");
  const made = await (await a.call("/api/me/projects", { method: "POST", body: JSON.stringify({ name: "cafe", intent: "a cafe site", spec }) })).json();
  ok(typeof made.id === "string" && made.version > 0, "an account saves a page");
  const v2 = await (await a.call(`/api/me/projects/${made.id}/versions`, { method: "POST", body: JSON.stringify({ spec, note: "second" }) })).json();
  const list = await (await a.call("/api/me/projects")).json();
  ok(list.length === 1 && list[0].name === "cafe" && list[0].versions === 2, "and sees it listed with its versions");
  ok((await (await a.call(`/api/me/projects/${made.id}`)).json()).latest?.spec?.root === "r", "and opens it");
  ok((await a.call("/api/projects")).status === 401, "an account still cannot reach the operator's projects");
  a.signOutLocal();
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "p2@b.co", password: "long-password-2", name: "p2" }) });
  ok((await (await a.call("/api/me/projects")).json()).length === 0, "another account sees none of them");
  ok((await a.call(`/api/me/projects/${made.id}`)).status === 404, "cannot open one by id");
  ok((await a.call(`/api/me/projects/${made.id}/versions`)).status === 404, "cannot list its versions");
  ok((await a.call(`/api/me/versions/${v2.id}`)).status === 404, "cannot read a version by number");
  ok((await a.call(`/api/me/projects/${made.id}/versions`, { method: "POST", body: JSON.stringify({ spec }) })).status === 404, "cannot add a version to it");
  ok((await a.call(`/api/me/projects/${made.id}`, { method: "DELETE" })).status === 404, "cannot delete it");
}

// 3c. how many pages an account keeps follows its plan
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_PAGES: "1", KUMI_PRO_PAGES: "2", KUMI_ACCESS_TOKEN: "operator-token-123" });
  const spec = { root: "r", elements: { r: { type: "Page", props: { title: "t" }, children: [] } }, state: {} };
  const save = () => a.call("/api/me/projects", { method: "POST", body: JSON.stringify({ name: "p", spec }) });
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "lim@b.co", password: "long-password-1", name: "l" }) });
  ok((await save()).status === 200 && (await save()).status === 400, "free plan: the page limit holds");
  const me1 = await (await a.call("/api/me")).json();
  ok(me1.pages?.used === 1 && me1.pages?.max === 1, `the account is told its count and limit (${JSON.stringify(me1.pages)})`);
  await a.call("/api/admin/plan", { method: "POST", body: JSON.stringify({ email: "lim@b.co", plan: "pro" }), headers: { "x-kumi-token": "operator-token-123" } });
  ok((await save()).status === 200 && (await save()).status === 400, "pro plan: one more page, then its own limit");
}

// 4. remote MCP with an account's key: the handshake is free, each check counts
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_DAILY: "3" });
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "mcp@b.co", password: "long-password-3", name: "m" }) });
  const { key } = await (await a.call("/api/me/keys", { method: "POST", body: "{}" })).json();
  const rpc = (id: number, method: string, params: unknown = {}) => a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false,
    headers: { authorization: `Bearer ${key}`, accept: "application/json, text/event-stream", "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) });
  const init = await rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  ok(init.status === 200, `MCP initialize (${init.status})`);
  const tools = await (await rpc(2, "tools/list")).json();
  ok(tools.result?.tools?.map((t: any) => t.name).sort().join(",") === "check_page,design_brief,fix_html,list_palettes", "MCP lists check_page, design_brief, fix_html and list_palettes");
  const lp = await (await rpc(9, "tools/call", { name: "list_palettes", arguments: { trade: "cafe", limit: 5 } })).json();
  ok(/^id \| name/.test(lp.result?.content?.[0]?.text ?? "") && /lib-/.test(lp.result.content[0].text), "list_palettes answers with a trade's palettes");
  ok((await (await a.call("/api/me")).json()).usedToday === 0, "the handshake and the tool list do not count");
  const res = await (await rpc(3, "tools/call", { name: "check_page", arguments: { html: SPEC, lang: "en" } })).json();
  ok(!res.result?.isError && /Please fix this page|Check/i.test(res.result?.content?.[0]?.text ?? ""), "check_page returns the report and the fix request");
  ok((await (await a.call("/api/me")).json()).usedToday === 1, "one check counts once");
  const br = await (await rpc(4, "tools/call", { name: "design_brief", arguments: { intent: "订单后台", palette: "nightdesk", density: "compact" } })).json();
  const bt: string = br.result?.content?.[0]?.text ?? "";
  ok(!br.result?.isError && bt.startsWith("---\nversion: alpha") && bt.includes("\n# 设计说明") && /12 · 13 · 14/.test(bt), "design_brief returns a DESIGN.md (token front matter first) with the palette and the compact sizes");
  ok((await (await a.call("/api/me")).json()).usedToday === 1, "a design brief does not count as a check");
  ok((await a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false, headers: { accept: "application/json, text/event-stream" }, body: "{}" })).status === 401, "MCP without a key is refused");
}

// 5. with a mail provider: the address is confirmed before the first sign-in; password reset works
{
  const outbox: Sent[] = [];
  const a = await make({ ...base, KUMI_ACCOUNTS: "1" }, outbox);
  const up = await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "v@b.co", password: "long-password-4", name: "v" }) });
  ok(up.status === 200 && outbox.length === 1 && /确认/.test(outbox[0].subject), "sign-up sends a confirmation email");
  ok((await a.call("/api/me")).status === 401, "not confirmed yet: no session");
  const signIn = await a.call("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: "v@b.co", password: "long-password-4" }) });
  ok(signIn.status === 403, `not confirmed yet: sign-in is refused (${signIn.status})`);
  const link = new URL(outbox[0].text.match(/https?:\/\/\S+/)![0]);
  const verify = await a.call(link.pathname + link.search, { method: "GET", origin: null });
  ok(verify.status < 400, `the confirmation link works (${verify.status})`);
  ok((await a.call("/api/me")).status === 200, "confirmed: signed in");
  a.signOutLocal();

  const req = await a.call("/api/auth/request-password-reset", { method: "POST", body: JSON.stringify({ email: "v@b.co", redirectTo: "/?view=gate" }) });
  ok(req.status === 200 && outbox.length >= 2 && /重设密码/.test(outbox.at(-1)!.subject), "password reset sends an email");
  const r1 = new URL(outbox.at(-1)!.text.match(/https?:\/\/\S+/)![0]);
  const hop = await a.call(r1.pathname + r1.search, { method: "GET", origin: null, redirect: "manual" });
  const token = new URL(hop.headers.get("location") ?? "", ORIGIN).searchParams.get("token");
  ok(!!token, "the reset link hands a token to the page");
  ok((await a.call("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ newPassword: "new-password-55", token }) })).status === 200, "a new password can be set");
  ok((await a.call("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: "v@b.co", password: "long-password-4" }) })).status === 401, "the old password no longer works");
  ok((await a.call("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: "v@b.co", password: "new-password-55" }) })).status === 200, "the new password works");
  ok((await a.call("/api/auth/request-password-reset", { method: "POST", body: JSON.stringify({ email: "nobody@b.co", redirectTo: "/" }) })).status === 200, "reset for an unknown address answers the same (no account probing)");

  // plans: only the operator can upgrade; the account then gets the pro quota
  ok((await a.call("/api/admin/plan", { method: "POST", body: JSON.stringify({ email: "v@b.co", plan: "pro" }) })).status === 401, "a signed-in visitor cannot change plans");
  const op = { headers: { "x-kumi-token": "operator-token-123" } };
  ok((await a.call("/api/admin/plan", { method: "POST", body: JSON.stringify({ email: "v@b.co", plan: "pro", note: "invoice 1" }), ...op })).status === 200, "the operator upgrades a plan");
  const me = await (await a.call("/api/me")).json();
  ok(me.plan === "pro" && me.daily === 100, `pro quota applies (${me.plan}, ${me.daily})`);
  const st = await (await a.call("/api/admin/stats", op)).json();
  ok(st.accounts?.users === 1 && st.accounts?.pro === 1, "operator stats count accounts and plans");
}

if (failed) { console.log(`\n✗ ${failed} 项失败`); process.exit(1); }
console.log("\n账号测试全部通过");
