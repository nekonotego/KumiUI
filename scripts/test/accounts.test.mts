import { createHash, randomBytes } from "node:crypto";
/**
 * Accounts (KUMI_ACCOUNTS=1): what a signed-up visitor can and cannot reach, quotas, API keys.
 *   npx tsx scripts/test/accounts.test.mts
 */
import { readFileSync } from "node:fs";
import { createApp, discovery } from "../../server/app";
import { sqliteStore } from "../../server/store";
import { mockModel } from "../../src/engine/providers";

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
  // one browser: its own cookie jar. `device()` is another browser of the same or another person on the same server.
  const device = () => { let cookie = "";
  const call = async (path: string, init: RequestInit & { origin?: string | null; keepCookie?: boolean } = {}) => {
    const headers = new Headers(init.headers);
    headers.set("host", "check.example");
    if (!headers.has("cf-connecting-ip")) headers.set("cf-connecting-ip", ip);
    if (init.origin !== null) headers.set("origin", init.origin ?? ORIGIN);
    if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
    if (cookie && init.keepCookie !== false) headers.set("cookie", cookie);
    const r = await app.fetch(new Request(`${ORIGIN}${path}`, { ...init, headers }));
    const set = r.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
    return r;
  };
  return { call, signOutLocal: () => { cookie = ""; }, cookie: () => cookie }; };
  const well = async (path: string) => discovery(new Request(`${ORIGIN}${path}`), { store, env, mail });
  return { ...device(), device, well, store };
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
  // a check that was refused is not a check: asked five more times, the day still says two
  for (let i = 0; i < 5; i++) await call("/api/gate/check", { method: "POST", body: JSON.stringify({ content: SPEC }) });
  const day = (await (await call("/api/me")).json()).usedToday;
  ok(day === 2, `checks refused for being over the day's number are not counted as checks (${day} of 2)`);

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

// 3c2. an account's page keeps its newest versions only; the default plan keeps three pages
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1" });
  const spec = { root: "r", elements: { r: { type: "Page", props: { title: "t" }, children: [] } }, state: {} };
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "ver@b.co", password: "long-password-1", name: "v" }) });
  const made = await (await a.call("/api/me/projects", { method: "POST", body: JSON.stringify({ name: "p", spec }) })).json();
  for (let i = 0; i < 12; i++) await a.call(`/api/me/projects/${made.id}/versions`, { method: "POST", body: JSON.stringify({ spec, note: "v" + i }) });
  const vs = await (await a.call(`/api/me/projects/${made.id}/versions`)).json();
  ok(vs.length === 10 && vs[0].note === "v11", `a page keeps its 10 newest versions (${vs.length}, newest ${vs[0]?.note})`);
  const me = await (await a.call("/api/me")).json();
  ok(me.pages?.max === 3 && me.pages?.versions === 10 && me.designs === null, `default: three pages on the free plan, and no AI designs promised without a model (${JSON.stringify([me.pages, me.designs])})`);
}

// 3c3. having the model design a site: an account's own door, counted by plan; the operator's door stays the operator's
{
  const env = { ...base, KUMI_ACCOUNTS: "1", KUMI_PRESET: "mock", KUMI_FREE_DESIGNS: "1", KUMI_PRO_DESIGNS: "2" };
  const a = await make(env);
  const ask = { intent: "咖啡店的网站", facts: { trade: "cafe", name: "山茶咖啡", hours: "每天 8 点到 18 点" } };
  const design = () => a.call("/api/me/design", { method: "POST", body: JSON.stringify(ask) });
  ok((await design()).status === 401, "a visitor who has not signed in gets no design");
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "des@b.co", password: "long-password-1", name: "d" }) });
  ok((await a.call("/api/design", { method: "POST", body: JSON.stringify(ask) })).status === 401, "an account cannot use the operator's design route");
  ok((await a.call("/api/generate", { method: "POST", body: JSON.stringify({ intent: "x" }) })).status === 401, "nor the general generator");
  const d1 = await design(); const j1 = await d1.json();
  ok(d1.status === 200 && j1.path === "design" && JSON.stringify(j1.spec).includes("山茶咖啡"), `an account has its site designed from its own facts (${d1.status} ${j1.path})`);
  const me1 = await (await a.call("/api/me")).json();
  ok(me1.designs?.used === 1 && me1.designs?.max === 1, `and is told today's count (${JSON.stringify(me1.designs)})`);
  const d2 = await design();
  ok(d2.status === 429 && (await d2.json()).need === "quota", "free plan: the day's designs run out");
  // a design that was refused is not a design: asked three more times, the account and the operator still read one
  for (let i = 0; i < 3; i++) await design();
  const told = (await (await a.call("/api/me")).json()).designs?.used;
  const opRow = ((await (await a.call("/api/admin/accounts?q=des@", { headers: { "x-kumi-token": "operator-token-123" } })).json()).accounts as { email: string; designs: number }[]).find((x) => x.email === "des@b.co");
  ok(told === 1 && opRow?.designs === 1, `designs refused for being over the day's number are not counted: the account reads ${told}, the back office ${opRow?.designs}`);
  await a.call("/api/admin/plan", { method: "POST", body: JSON.stringify({ email: "des@b.co", plan: "pro" }), headers: { "x-kumi-token": "operator-token-123" } });
  const d3 = await design();
  ok(d3.status === 200 && (await d3.json()).path === "design" && (await design()).status === 429, "pro plan: its own number a day (2): the one design made so far leaves one more, and then no more");
  // asked for at once, exactly as many are made as the day has left, and the day ends on its number
  const many = a.device();
  await many.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "many@b.co", password: "long-password-1", name: "m" }), headers: { "cf-connecting-ip": "198.51.100.150" } });
  const atOnce = await Promise.all([0, 1, 2, 3, 4].map(() => many.call("/api/me/design", { method: "POST", body: JSON.stringify(ask) })));
  const usedAfter = (await (await many.call("/api/me")).json()).designs;
  ok(atOnce.filter((r) => r.status === 200).length === usedAfter.max && atOnce.filter((r) => r.status === 429).length === 5 - usedAfter.max && usedAfter.used === usedAfter.max, `five designs asked for at once: ${atOnce.filter((r) => r.status === 200).length} made, the rest refused, the day reads ${usedAfter.used} of ${usedAfter.max}`);
  ok((await a.call("/api/me/design", { method: "POST", body: JSON.stringify({ intent: "x", facts: { name: "y".repeat(2_000_001) } }) })).status === 413, "an oversized request is refused before anything is counted or sent");
  const st = await (await a.call("/api/status")).json();
  ok(st.limits?.designs?.free === 1 && st.limits?.pages?.free === 3, `the public status carries the limits the pricing page shows (${JSON.stringify(st.limits)})`);
  const stats = await (await a.call("/api/admin/stats", { headers: { "x-kumi-token": "operator-token-123" } })).json();
  const today = new Date().toISOString().slice(0, 10);
  ok(stats.signupsByDay?.[0]?.day === today && stats.signupsByDay[0].n === 2 && stats.designsByDay?.[0]?.calls === 3 && stats.designsByDay[0].who === 2 && stats.accounts.keepers === 0, `the operator sees sign-ups and designs by day, and the designs are the ones that were made (two for one account, one for the other), not the ones that were asked for (${JSON.stringify([stats.signupsByDay, stats.designsByDay])})`);
  // without a model nothing is promised and nothing is counted
  const b = await make({ ...base, KUMI_ACCOUNTS: "1" });
  await b.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "nom@b.co", password: "long-password-1", name: "n" }) });
  ok((await (await b.call("/api/me/design", { method: "POST", body: JSON.stringify(ask) })).json()).path === "no-model" && (await (await b.call("/api/status")).json()).limits.designs === null, "no model on the server: the answer says so and the status promises no designs");
}

// 3d. form inbox: off unless asked for; a visitor can only add to an inbox that exists; only its owner reads it
{
  const form = (body: string, extra: Record<string, string> = {}) => ({ method: "POST", body, origin: "https://someone-elses-host.example", keepCookie: false, headers: { "content-type": "application/x-www-form-urlencoded", ...extra } });
  const off = await make({ ...base, KUMI_ACCOUNTS: "1" });
  await off.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "f0@b.co", password: "long-password-1", name: "f0" }) });
  ok((await off.call("/api/me/inbox", { method: "POST", body: JSON.stringify({ label: "x" }) })).status === 404, "inbox off: an account cannot create one");
  ok((await off.call("/api/inbox/fi_" + "A".repeat(32), form("a=b"))).status === 403, "inbox off: the visitor route is not open (cross-site post refused)");
  ok((await (await off.call("/api/status")).json()).inbox === false, "inbox off: status says so");
  const noAcct = await make({ KUMI_ACCESS_TOKEN: "operator-token-123", KUMI_PUBLIC_ORIGIN: ORIGIN, KUMI_FORM_INBOX: "1" });
  ok((await noAcct.call("/api/inbox/fi_" + "A".repeat(32), form("a=b"))).status === 403, "inbox asked for without accounts: still closed");

  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FORM_INBOX: "1" });
  ok((await a.call("/api/me/inbox", { method: "POST", body: JSON.stringify({ label: "x" }) })).status === 401, "creating an inbox needs a session");
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "f1@b.co", password: "long-password-1", name: "f1" }) });
  const made = await (await a.call("/api/me/inbox", { method: "POST", body: JSON.stringify({ label: "Aoba Coffee" }) })).json();
  ok(/^fi_[A-Za-z0-9]{32}$/.test(made.key), "an account creates an inbox");
  ok((await (await a.call("/api/me/inbox", { method: "POST", body: JSON.stringify({ label: "Aoba Coffee" }) })).json()).key === made.key, "the same site name gives the same inbox");
  const url = `/api/inbox/${made.key}`;
  const sent = await a.call(url, form("Name=Mika&Message=" + encodeURIComponent("<script>alert(1)</script> hello\nline two") + "&_lang=ja"));
  const page = await sent.text();
  ok(sent.status === 200 && page.includes('lang="ja"') && !page.includes("Mika") && !page.includes("script>alert"), "a visitor's post from another site is taken; the answer page repeats nothing they sent");
  ok((sent.headers.get("content-security-policy") ?? "").includes("default-src 'none'") && !sent.headers.get("set-cookie") && !sent.headers.get("access-control-allow-origin"), "the answer page runs nothing, sets no cookie and opens no cross-site reading");
  ok((await a.call(url, { method: "GET", origin: null, keepCookie: false })).status !== 200, "the visitor route cannot be read");
  ok((await a.call("/api/inbox/fi_" + "B".repeat(32), form("a=b"))).status === 404, "an inbox that does not exist takes nothing");
  ok((await a.call("/api/inbox/../me/inbox", form("a=b"))).status !== 200 && (await a.call("/api/inbox/" + made.key + "/extra", form("a=b"))).status !== 200, "only the exact inbox address is open");
  ok((await a.call(url, { ...form(JSON.stringify({ a: "b" })), headers: { "content-type": "application/json" } })).status === 413, "only a plain form post is taken");
  ok((await a.call(url, form("m=" + "x".repeat(17_000)))).status === 413, "a post over 16 KB is refused");
  ok((await a.call(url, form("m=" + "x".repeat(2_001)))).status === 400, "a value over 2000 characters is refused");
  ok((await a.call(url, form(Array.from({ length: 13 }, (_, i) => `f${i}=v`).join("&")))).status === 400, "more than 12 fields are refused");
  ok((await a.call(url, form("_lang=en"))).status === 400, "an empty post is refused");
  ok((await a.call(url, form("Name=Bot&_website=http://spam.example"))).status === 200, "a filled trap field is answered like a success");
  const odd = await a.call(url, form("_lang=constructor"));
  ok(odd.status === 400 && (await odd.text()).includes('lang="en"'), "a language name that is not one of the four falls back to English (no name off the object's prototype)");
  const pieces = new ReadableStream({ start(ctl) { for (let i = 0; i < 40; i++) ctl.enqueue(new TextEncoder().encode("m=" + "y".repeat(998) + "&")); ctl.close(); } });
  ok((await a.call(url, { method: "POST", body: pieces, duplex: "half", origin: null, keepCookie: false, headers: { "content-type": "application/x-www-form-urlencoded" } } as never)).status === 413, "a body sent in pieces with no length is cut off at 16 KB");
  const withBack = await (await a.call(url, form("_website=x", { referer: 'https://shop.example/page"><script>x</script>?q=1#f' }))).text();
  ok(withBack.includes('href="https://shop.example/page%22%3E%3Cscript%3Ex%3C/script%3E"') && !withBack.includes("<script>") && !withBack.includes("q=1"), "the way back is the page's own address, written out safely and without its query");
  ok(!(await (await a.call(url, form("_website=x", { referer: "javascript:alert(1)" }))).text()).includes("href="), "an address that is not http(s) gives no link back");
  const rows = await (await a.call(`/api/me/inbox/${made.key}`)).json();
  ok(rows.length === 1 && rows[0].fields.length === 2 && rows[0].fields[1][1] === "<script>alert(1)</script> hello\nline two", "the owner reads exactly what was sent, as text; the trap post was not kept");
  // limits: 10 a day from one sender address, 30 a day for one inbox
  let taken = 1; for (let i = 0; i < 12; i++) if ((await a.call(url, form("n=" + i))).status === 200) taken++;
  ok(taken === 10, `one sender address is taken 10 times a day (${taken})`);
  let all = taken; for (let i = 0; i < 40; i++) if ((await a.call(url, form("n=" + i, { "cf-connecting-ip": `198.51.100.${i}` }))).status === 200) all++;
  ok(all === 30, `one inbox takes 30 a day (${all})`);
  ok((await (await a.call("/api/me/inbox")).json()).inboxes[0].count === 30, "the count the owner sees matches");
  // somebody else
  a.signOutLocal();
  ok((await a.call(`/api/me/inbox/${made.key}`)).status === 401, "reading needs a session");
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "f2@b.co", password: "long-password-2", name: "f2" }) });
  ok((await a.call(`/api/me/inbox/${made.key}`)).status === 404 && (await a.call(`/api/me/inbox/${made.key}`, { method: "DELETE" })).status === 404 && (await a.call(`/api/me/inbox/${made.key}/${rows[0].id}`, { method: "DELETE" })).status === 404, "another account cannot read or delete it");
  ok((await (await a.call("/api/me/inbox")).json()).inboxes.length === 0, "another account's list is empty");
  ok((await a.store.countSubmissions(made.key)) === 30, "nothing was removed by the other account");
  for (let i = 0; i < 10; i++) await a.call("/api/me/inbox", { method: "POST", body: JSON.stringify({ label: "site " + i }) });
  ok((await a.call("/api/me/inbox", { method: "POST", body: JSON.stringify({ label: "one too many" }) })).status === 409, "an account keeps at most 10 inboxes");
}

// 3c4. Cloudflare's own model through the Worker's AI binding: used when no other model is configured, asked with the
// plan's schema, and a model that cannot meet the schema costs the person nothing but the design
{
  const seen: { model: string; input: any }[] = [];
  let fail = false;
  const AI = { run: async (model: string, input: any) => { seen.push({ model, input }); if (fail) throw new Error("JSON Mode couldn't be met"); return { response: JSON.parse(await mockModel(input.messages[0].content, input.messages[1].content)) }; } };
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_DESIGNS: "2", AI } as never);
  const st = await (await a.call("/api/status")).json();
  ok(st.ready === true && String(st.model).startsWith("workers-ai/") && st.limits.designs?.free === 2, `3c4. with the AI binding and no key the server has a model and promises designs (${st.model})`);
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "cf@b.co", password: "long-password-6", name: "c" }) });
  const ask = { intent: "咖啡店的网站", facts: { trade: "cafe", name: "山茶咖啡", hours: "每天 8 点到 18 点" } };
  const d1 = await (await a.call("/api/me/design", { method: "POST", body: JSON.stringify(ask) })).json();
  ok(d1.path === "design" && JSON.stringify(d1.spec).includes("山茶咖啡") && seen[0]?.model.startsWith("@cf/") && seen[0].input.response_format?.type === "json_schema" && !!seen[0].input.response_format.json_schema?.properties?.style, `3c4. the site is designed through the binding, asked with the plan's schema (${d1.path})`);
  fail = true;
  const r2 = await a.call("/api/me/design", { method: "POST", body: JSON.stringify(ask) }); const d2 = await r2.json();
  ok(r2.status === 200 && d2.path !== "design" && JSON.stringify(d2.spec).includes("山茶咖啡"), `3c4. when the model cannot meet the schema the person still gets the rules' page, not an error (${r2.status} ${d2.path})`);
  const used = (await (await a.call("/api/me")).json()).designs?.used;
  ok(used === 1, `3c4. and a design that failed is not taken off the day's count (${used})`);
  // what the live model answered the first time it was really asked (2026-12-24): the style by name inside a phrase, a
  // first screen the same way, nothing for tones and layouts. Through the whole route: the page wears that pack.
  fail = false;
  let answer: Record<string, unknown> = { style: "Bento grid style", hero: "product hero", order: [], tone: {}, look: {}, motion: "standard", density: "comfortable", why: "fits" };
  const AI2 = { run: async () => ({ response: answer }) };
  const c = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_DESIGNS: "3", AI: AI2 } as never);
  await c.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "lazy@b.co", password: "long-password-6", name: "l" }) });
  const d3 = await (await c.call("/api/me/design", { method: "POST", body: JSON.stringify({ ...ask, facts: { ...ask.facts, offers: [{ name: "拿铁", price: "¥580" }] } }) })).json();
  const site3 = Object.values(d3.spec?.elements ?? {}).find((e: any) => e.type === "Site") as any;
  const toned = Object.values(d3.spec?.elements ?? {}).filter((e: any) => e.type === "Section" && e.props.tone).length;
  ok(d3.path === "design" && d3.plan?.style === "bento" && site3?.props.kstyle === "bento" && (d3.log as string[]).some((l) => l.includes("Bento grid style")), `3c4. a style the model names inside a phrase is the pack it means, and the page wears it (${d3.plan?.style}, ${toned} toned sections)`);
  answer = { ...answer, style: "something modern" };
  const d4 = await (await c.call("/api/me/design", { method: "POST", body: JSON.stringify(ask) })).json();
  const used2 = (await (await c.call("/api/me")).json()).designs?.used;
  ok(d4.path !== "design" && !Object.values(d4.spec?.elements ?? {}).some((e: any) => e.type === "Site" && e.props.kstyle) && used2 === 1, `3c4. a model that names no style on the list designs nothing: the answer says so and the day's count is not spent on it (${d4.path}; used ${used2})`);
  const b = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_PRESET: "mock", AI } as never);
  ok(!String((await (await b.call("/api/status")).json()).model).startsWith("workers-ai/"), "3c4. a configured provider comes before the binding");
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
  // a directory (ChatGPT's, Claude's) lists a tool only when it says what it touches, in so many words
  const hints: [string, Record<string, unknown>][] = (tools.result?.tools ?? []).map((t: any) => [t.name, t.annotations ?? {}]);
  ok(hints.length > 0 && hints.every(([, a]) => typeof a.readOnlyHint === "boolean" && typeof a.destructiveHint === "boolean" && typeof a.openWorldHint === "boolean"), `3b. every remote tool declares read-only, destructive and open-world (${hints.filter(([, a]) => typeof a.readOnlyHint !== "boolean").map(([n]) => n).join(", ") || "all"})`);
  ok(hints.filter(([, a]) => a.openWorldHint).map(([n]) => n).join() === "check_page", "3b. only check_page reaches outside this server");
  ok(tools.result?.tools?.map((t: any) => t.name).sort().join(",") === "check_page,design_brief,design_guide,fix_html,list_palettes,make_page", "MCP lists check_page, design_brief, design_guide, fix_html, list_palettes and make_page");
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
  // 4b. without a key: anyone may connect and use what costs us nothing; what runs a browser is refused the way
  // sign-in needs it (a 401 on the request itself), and a wrong key is still a wrong key
  const open = (body: unknown, headers: Record<string, string> = {}) => a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false,
    headers: { accept: "application/json, text/event-stream", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const msg = (id: number, method: string, params: unknown = {}) => ({ jsonrpc: "2.0", id, method, params });
  ok((await open(msg(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "anyone", version: "1" } }))).status === 200, "4b. no key: the handshake is open");
  ok(((await (await open(msg(2, "tools/list"))).json()).result?.tools ?? []).length === 6, "4b. no key: the tool list is open");
  // the design knowledge is free to read: the steps first, a topic when asked for
  const guide = async (args: unknown) => (await (await open(msg(21, "tools/call", { name: "design_guide", arguments: args }))).json()).result?.content?.[0]?.text ?? "";
  ok(/^## 6\. /m.test(await guide({})) && /^# Type/.test(await guide({ topic: "type" })), "4b. no key: design_guide gives the steps, and one topic when asked");
  const made = await (await open(msg(3, "tools/call", { name: "make_page", arguments: { request: "做一个咖啡店的网站，店名 山茶咖啡，每天 8 点到 18 点", lang: "en" } }))).json();
  const mt: string = made.result?.content?.[0]?.text ?? "";
  const link = mt.split("\n").find((l) => l.startsWith("http")) ?? "";
  ok(!made.result?.isError && new URL(link).searchParams.get("ask") === "做一个咖啡店的网站，店名 山茶咖啡，每天 8 点到 18 点" && new URL(link).searchParams.get("lang") === "en", "4b. make_page gives a link that carries the request, word for word");
  ok(/- name: 山茶咖啡/.test(mt) && /- hours: /.test(mt) && /do not make these up:[\s\S]*- address/.test(mt), "4b. make_page says what it read and what the person did not give (the address)");
  ok((await (await open(msg(4, "tools/call", { name: "make_page", arguments: { request: "look at https://example.com and copy it" } }))).json()).result?.isError === true, "4b. make_page takes no web addresses");
  // facts given field by field arrive as the front door's own fields, whatever language the sentence is in
  const told = await (await open(msg(41, "tools/call", { name: "make_page", arguments: { request: "A website for my bakery", name: "Kogane Pan", hours: "7:00-15:00, closed Mondays", address: "1-2 Nakagyo, Kyoto", offers: ["Croissant 280 yen", "Shokupan 600 yen"] } }))).json();
  const tt: string = told.result?.content?.[0]?.text ?? "";
  const carried = JSON.parse(new URL(tt.split("\n").find((l) => l.startsWith("http")) ?? "http://x").searchParams.get("facts") ?? "{}");
  ok(carried.name === "Kogane Pan" && carried.hours === "7:00-15:00, closed Mondays" && carried.offers?.length === 2 && !("images" in carried) && !("link" in carried), "4b. make_page carries the facts it was given, as text, in the link");
  ok(/- name: Kogane Pan/.test(tt) && /- sells: 2 items, 2 with a price/.test(tt) && !/do not make these up:[\s\S]*- (name|hours|address|offers)\b/.test(tt) && /- phone/.test(tt), "4b. what was given is not asked for again; the phone still is");
  for (const name of ["check_page", "fix_html"]) {
    const r = await open(msg(5, "tools/call", { name, arguments: { html: SPEC } }));
    ok(r.status === 401 && /^Bearer /.test(r.headers.get("www-authenticate") ?? ""), `4b. no key: ${name} is refused with 401 and WWW-Authenticate (${r.status})`);
  }
  ok((await open([msg(6, "tools/call", { name: "list_palettes", arguments: {} }), msg(7, "tools/call", { name: "check_page", arguments: { html: SPEC } })])).status === 401, "4b. a batch cannot carry a keyed tool past the door");
  ok((await open(msg(8, "tools/list"), { authorization: "Bearer kumi_not-a-key" })).status === 401, "4b. a wrong key is refused, not treated as no key");
  ok((await (await a.call("/api/me")).json()).usedToday === 1, "4b. none of this counts against anyone's checks");
}

// 4d. signing in for an assistant: the walk an MCP client (Claude, ChatGPT) does from the first refusal to a working
// token, and what that token is good for: the costly tools of this endpoint, on that person's daily count, nothing else
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_DAILY: "3" });
  const RES = ORIGIN + "/api/v1/mcp", BACK = "https://claude.ai/api/mcp/auth_callback";
  const mcp = (body: unknown, headers: Record<string, string> = {}) => a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false, headers: { accept: "application/json, text/event-stream", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const check = (id: number) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "check_page", arguments: { html: SPEC, lang: "en" } } });
  const ch = await mcp(check(1));
  const rm = /resource_metadata="([^"]+)"/.exec(ch.headers.get("www-authenticate") ?? "")?.[1] ?? "";
  ok(ch.status === 401 && rm === ORIGIN + "/.well-known/oauth-protected-resource/api/v1/mcp", `4d. a costly tool without sign-in is refused with a pointer to where sign-in is described (${rm})`);
  const prm = await (await a.well(new URL(rm).pathname)).json();
  ok(prm.resource === RES && prm.authorization_servers?.[0] === ORIGIN + "/api/auth", "4d. that document names this endpoint and this server as the one that signs people in");
  const asm = await (await a.well("/.well-known/oauth-authorization-server/api/auth")).json();
  ok(!!asm.registration_endpoint && asm.code_challenge_methods_supported?.includes("S256") && asm.token_endpoint_auth_methods_supported?.includes("none") && !asm.client_id_metadata_document_supported, "4d. the sign-in server offers self-registration and PKCE to public clients, and no metadata documents (it fetches nothing)");
  const nope = await a.well("/.well-known/security.txt");
  ok(nope.status === 404 && (nope.headers.get("content-type") ?? "").startsWith("text/plain"), "4d. any other /.well-known document is a plain 404");
  const path = (u: string) => new URL(u).pathname + new URL(u).search;
  const client = await (await a.call(path(asm.registration_endpoint), { method: "POST", origin: null, keepCookie: false, body: JSON.stringify({ client_name: "Claude", redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json();
  const verifier = randomBytes(32).toString("base64url");
  const q = new URLSearchParams({ response_type: "code", client_id: client.client_id ?? "", redirect_uri: BACK, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: "s1", scope: "openid profile offline_access", resource: RES });
  const az0 = await a.call(path(asm.authorization_endpoint) + "?" + q, { origin: null, keepCookie: false });
  const signIn = az0.headers.get("location") ?? "";
  ok(!!client.client_id && az0.status === 302 && signIn.startsWith("/sign-in?"), "4d. a client registers itself, and a person who is not signed in is sent to the sign-in page");
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "oauth@b.co", password: "long-password-4", name: "o" }) });
  const cont = await (await a.call("/api/auth/oauth2/continue", { method: "POST", body: JSON.stringify({ postLogin: true, oauth_query: signIn.slice(signIn.indexOf("?") + 1) }) })).json();
  const consent: string = cont.url ?? "";
  ok(consent.startsWith("/consent?") || new URL(consent, ORIGIN).pathname === "/consent", `4d. once signed in, the walk goes on to the page that asks yes or no (${consent.slice(0, 24)})`);
  const oauth_query = consent.slice(consent.indexOf("?") + 1);
  const no = await (await a.call("/api/auth/oauth2/consent", { method: "POST", body: JSON.stringify({ accept: false, oauth_query }) })).json();
  ok(new URL(no.url).searchParams.get("error") === "access_denied" && !new URL(no.url).searchParams.has("code"), "4d. no means no: the assistant gets an error and no code");
  const yes = new URL((await (await a.call("/api/auth/oauth2/consent", { method: "POST", body: JSON.stringify({ accept: true, oauth_query }) })).json()).url);
  ok(yes.origin + yes.pathname === BACK && yes.searchParams.get("state") === "s1" && !!yes.searchParams.get("code"), "4d. yes sends a code back to the address the client registered, and only there");
  const form = (o: Record<string, string>) => ({ method: "POST", origin: null, keepCookie: false, headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
  ok((await a.call(path(asm.token_endpoint), form({ grant_type: "authorization_code", code: yes.searchParams.get("code")!, redirect_uri: BACK, client_id: client.client_id, code_verifier: "not-the-verifier-not-the-verifier-not-the-verifier", resource: RES }))).status >= 400, "4d. a code without its verifier buys nothing");
  const yes2 = new URL((await (await a.call("/api/auth/oauth2/consent", { method: "POST", body: JSON.stringify({ accept: true, oauth_query }) })).json()).url ?? BACK);
  const code = yes2.searchParams.get("code") ?? "";
  const tok = code ? await (await a.call(path(asm.token_endpoint), form({ grant_type: "authorization_code", code, redirect_uri: BACK, client_id: client.client_id, code_verifier: verifier, resource: RES }))).json() : {};
  ok(!!tok.access_token && !!tok.refresh_token, `4d. the code and its verifier give an access token and a refresh token${tok.access_token ? "" : " (" + JSON.stringify(tok).slice(0, 120) + ")"}`);
  const bearer = { authorization: `Bearer ${tok.access_token}` };
  const res = await mcp(check(2), bearer);
  const rj = res.status === 200 ? await res.json() : null;
  ok(!!rj && !rj.result?.isError && /Please fix this page|Check/i.test(rj.result?.content?.[0]?.text ?? ""), `4d. with the token, check_page runs (${res.status})`);
  ok((await (await a.call("/api/me")).json()).usedToday === 1, "4d. and counts as one of that person's checks for the day");
  ok((await a.call("/api/me", { origin: null, keepCookie: false, headers: bearer })).status === 401 && (await a.call("/api/me/projects", { origin: null, keepCookie: false, headers: bearer })).status === 401
    && (await a.call("/api/v1/check-page", { method: "POST", origin: null, keepCookie: false, headers: bearer, body: JSON.stringify({ content: SPEC }) })).status === 401 && (await a.call("/api/admin/stats", { origin: null, keepCookie: false, headers: bearer })).status === 401,
    "4d. the token opens nothing else: not the account's pages, not the HTTP check, not the operator's rooms");
  const junk = await mcp(check(3), { authorization: "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0." });
  ok(junk.status === 401 && /resource_metadata=/.test(junk.headers.get("www-authenticate") ?? ""), "4d. a token this server did not sign is refused");
  const again = await (await a.call(path(asm.token_endpoint), form({ grant_type: "refresh_token", refresh_token: tok.refresh_token ?? "", client_id: client.client_id, resource: RES }))).json();
  ok(!!again.access_token && again.access_token !== tok.access_token, "4d. the refresh token gives a new access token without asking the person again");
}

// 6. the account's own safety page: where it is signed in, changing the password, the assistants it let in, and
// deleting the account. Each of these is a promise to the person ("signed out", "taken back", "deleted"); the tests ask
// whether the thing promised is true a moment later, from the other device's or the assistant's side.
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_DAILY: "9" });
  const J = (b: unknown) => ({ method: "POST", body: JSON.stringify(b) });
  const PW = "long-password-6";
  const laptop = a, phone = a.device(), other = a.device();
  const up = await laptop.call("/api/auth/sign-up/email", { ...J({ email: "safe@b.co", password: PW, name: "s" }), headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36" } });
  const setCookie = (up.headers.getSetCookie?.() ?? []).find((x) => /session_token/.test(x)) ?? "";
  ok(/HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && /Secure/i.test(setCookie), "6a. the session cookie is out of script's reach, is not sent along by other sites' forms, and only travels over https");
  await phone.call("/api/auth/sign-in/email", { ...J({ email: "safe@b.co", password: PW }), headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1" } });
  await other.call("/api/auth/sign-up/email", J({ email: "else@b.co", password: PW, name: "e" }));
  const sec = async (d: { call: typeof a.call }) => (await d.call("/api/me/security")).json();
  const s1 = await sec(laptop), raw1 = JSON.stringify(s1);
  const tokens = [laptop.cookie(), phone.cookie()].map((c) => decodeURIComponent(/session_token=([^;]+)/.exec(c)?.[1] ?? "").split(".")[0]).filter(Boolean);
  ok(s1.sessions?.length === 2 && s1.sessions.filter((x: any) => x.current).length === 1 && s1.sessions.some((x: any) => /iPhone/.test(x.agent)) && s1.sessions.every((x: any) => x.ip && x.since), "6a. the account sees both devices it is signed in on, which one is this one, and from where and since when");
  ok(tokens.length === 2 && tokens.every((t) => !raw1.includes(t)) && !/token/i.test(raw1), "6a. that list never carries a session token: script on the page cannot lift another device's sign-in");
  ok((await laptop.call("/api/auth/list-sessions")).status === 404 && (await laptop.call("/api/auth/revoke-session", J({ token: "x" }))).status === 404 && (await laptop.call("/api/auth/delete-user", J({}))).status === 404,
    "6a. the sign-in library's own routes that hand tokens to script, or delete without a password, are off");
  ok((await sec(other)).sessions.length === 1, "6a. another account sees only its own devices");
  const phoneId = s1.sessions.find((x: any) => !x.current).id, laptopId = s1.sessions.find((x: any) => x.current).id;
  ok((await other.call("/api/me/sessions/end", J({ id: phoneId }))).status === 404 && (await phone.call("/api/me")).status === 200, "6a. another account cannot sign this one's phone out");
  ok((await laptop.call("/api/me/sessions/end", J({ id: laptopId }))).status === 400, "6a. the device in hand is not signed out by this list (that is what “sign out” is for)");
  ok((await laptop.call("/api/me/sessions/end", J({ id: phoneId }))).status === 200 && (await phone.call("/api/me")).status === 401 && (await laptop.call("/api/me")).status === 200, "6a. signing the phone out from the laptop: the phone is out on its very next request, the laptop stays in");
  const tablet = a.device();
  await phone.call("/api/auth/sign-in/email", J({ email: "safe@b.co", password: PW }));
  await tablet.call("/api/auth/sign-in/email", J({ email: "safe@b.co", password: PW }));
  ok((await laptop.call("/api/auth/revoke-other-sessions", J({}))).status === 200 && (await phone.call("/api/me")).status === 401 && (await tablet.call("/api/me")).status === 401 && (await laptop.call("/api/me")).status === 200 && (await other.call("/api/me")).status === 200,
    "6a. “sign out everywhere else” leaves exactly this device signed in, and nobody else's account is touched");

  // 6b. the password
  await phone.call("/api/auth/sign-in/email", J({ email: "safe@b.co", password: PW }));
  ok((await laptop.call("/api/auth/change-password", J({ currentPassword: "not-the-password", newPassword: "another-long-one-9", revokeOtherSessions: true }))).status >= 400 && (await phone.call("/api/me")).status === 200, "6b. the password is not changed without the current one, and nothing else happens either");
  ok((await laptop.call("/api/auth/change-password", J({ currentPassword: PW, newPassword: "short", revokeOtherSessions: true }))).status >= 400, "6b. a new password under ten characters is refused");
  const NEW = "another-long-one-9";
  ok((await laptop.call("/api/auth/change-password", J({ currentPassword: PW, newPassword: NEW, revokeOtherSessions: true }))).status === 200 && (await laptop.call("/api/me")).status === 200 && (await phone.call("/api/me")).status === 401,
    "6b. changing it keeps this device in and signs every other device out");
  // (from another address: this one has used up its five sign-ins a minute, which is the brute-force limit doing its job)
  const far = { headers: { "cf-connecting-ip": "203.0.113.250" } };
  const old = await tablet.call("/api/auth/sign-in/email", { ...J({ email: "safe@b.co", password: PW }), ...far }), fresh = await tablet.call("/api/auth/sign-in/email", { ...J({ email: "safe@b.co", password: NEW }), ...far });
  ok(old.status === 401 && fresh.status === 200, `6b. the old password no longer signs in; the new one does (${old.status}, ${fresh.status})`);

  const moved = await laptop.call("/api/auth/change-email", J({ newEmail: "taken-over@b.co" }));
  ok(moved.status >= 400 && (await (await laptop.call("/api/me")).json()).user.email === "safe@b.co", `6b. the address of an account cannot be changed with a session alone: there is no mail to confirm the new one with (${moved.status})`);

  // 6c. assistants: the walk of 4d, shortened
  const RES = ORIGIN + "/api/v1/mcp", BACK = "https://claude.ai/api/mcp/auth_callback";
  const form = (o: Record<string, string>) => ({ method: "POST", origin: null, keepCookie: false, headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
  const letIn = async (d: { call: typeof a.call }, name: string) => {
    const client = await (await a.call("/api/auth/oauth2/register", { method: "POST", origin: null, keepCookie: false, body: JSON.stringify({ client_name: name, redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json();
    const verifier = randomBytes(32).toString("base64url");
    const q = new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: BACK, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: "s", scope: "openid profile offline_access", resource: RES });
    const az = await d.call("/api/auth/oauth2/authorize?" + q);
    const loc = az.headers.get("location") ?? (await az.json().catch(() => ({}))).url ?? "";
    const yes = new URL((await (await d.call("/api/auth/oauth2/consent", J({ accept: true, oauth_query: loc.slice(loc.indexOf("?") + 1) }))).json()).url);
    const tok = await (await a.call("/api/auth/oauth2/token", form({ grant_type: "authorization_code", code: yes.searchParams.get("code") ?? "", redirect_uri: BACK, client_id: client.client_id, code_verifier: verifier, resource: RES }))).json();
    return { id: client.client_id as string, access: tok.access_token as string, refresh: tok.refresh_token as string };
  };
  const tool = (access: string) => a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false, headers: { accept: "application/json, text/event-stream", "content-type": "application/json", authorization: `Bearer ${access}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "fix_html", arguments: { html: "<!doctype html><html lang=en><title>t</title><p>x</p>" } } }) });
  const refresh = (x: { id: string; refresh: string }) => a.call("/api/auth/oauth2/token", form({ grant_type: "refresh_token", refresh_token: x.refresh, client_id: x.id, resource: RES }));
  const claude = await letIn(laptop, "Claude"), cursor = await letIn(laptop, "Cursor"), theirs = await letIn(other, "Claude");
  ok(!!claude.access && !!cursor.access && !!theirs.access && (await tool(claude.access)).status === 200, "6c. two assistants are let in by one account and one by another; a token works");
  const s2 = await sec(laptop);
  ok(s2.assistants?.length === 2 && s2.assistants.some((x: any) => x.name === "Claude" && x.id === claude.id && x.since) && (await sec(other)).assistants.length === 1 && !/token|secret/i.test(JSON.stringify(s2)), "6c. the account sees the assistants it let in, by name and since when, and only its own");
  ok((await other.call("/api/me/assistants/revoke", J({ id: claude.id }))).status === 404 && (await tool(claude.access)).status === 200, "6c. another account cannot take this one's assistant away");
  ok((await laptop.call("/api/me/assistants/revoke", J({ id: claude.id }))).status === 200, "6c. the account takes Claude's permission back");
  const after = await tool(claude.access);
  ok(after.status === 401 && /resource_metadata=/.test(after.headers.get("www-authenticate") ?? ""), `6c. the token Claude already holds stops working at once, not in an hour, and Claude is told where to sign in again (${after.status})`);
  ok((await refresh(claude)).status >= 400, "6c. and its refresh token buys no new one");
  ok((await tool(cursor.access)).status === 200 && (await refresh(cursor)).status === 200 && (await tool(theirs.access)).status === 200 && (await sec(laptop)).assistants.length === 1, "6c. the other assistant of the same account, and the other account's, go on working");
  const back = await letIn(laptop, "Claude");
  ok(!!back.access && (await tool(back.access)).status === 200 && (await tool(claude.access)).status === 401, "6c. letting an assistant in again is a new yes: the new token works, the one taken back stays dead");

  // 6d. deleting the account
  const key = (await (await laptop.call("/api/me/keys", J({ name: "ci" }))).json()).key as string;
  const page = (await (await laptop.call("/api/me/projects", J({ name: "mine", intent: "x", spec: JSON.parse(SPEC) }))).json()).id as string;
  const kept = (await (await other.call("/api/me/projects", J({ name: "theirs", intent: "x", spec: JSON.parse(SPEC) }))).json()).id as string;
  await tool(cursor.access);
  const uid = (await (await laptop.call("/api/me")).json()).user.id as string;
  ok(!!key && !!page && !!(await a.store.getProject(page)), "6d. (the account has a key, a saved page, an assistant and a day's count)");
  ok((await laptop.call("/api/me/delete", J({}))).status === 403 && (await laptop.call("/api/me/delete", J({ password: PW }))).status === 403 && (await laptop.call("/api/me")).status === 200 && !!(await a.store.getProject(page)),
    "6d. no password or the wrong one deletes nothing, however fresh the sign-in");
  ok((await other.call("/api/me/delete", J({ password: NEW }))).status === 403, "6d. one account's password does not delete another");
  ok((await laptop.call("/api/me/delete", J({ password: NEW }))).status === 200, "6d. with the password, the account is deleted");
  ok((await laptop.call("/api/me")).status === 401 && (await tablet.call("/api/me")).status === 401 && (await tablet.call("/api/auth/sign-in/email", { ...J({ email: "safe@b.co", password: NEW }), headers: { "cf-connecting-ip": "203.0.113.251" } })).status === 401, "6d. every device is out and the password signs in nowhere");
  ok(!(await a.store.getProject(page)) && !(await a.store.listProjects()).some((x) => x.id === page), "6d. its saved pages are gone, and none of them turns up among the operator's own pages");
  ok((await a.call("/api/v1/check-page", { method: "POST", origin: null, keepCookie: false, headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ content: SPEC }) })).status === 401, "6d. its API key opens nothing");
  ok((await tool(cursor.access)).status === 401 && (await tool(back.access)).status === 401 && (await refresh(cursor)).status >= 400, "6d. the assistants it let in are out, tokens in hand included");
  const left = (a.store.raw as any).prepare("SELECT (SELECT COUNT(*) FROM usage WHERE key_hash LIKE 'user:%' OR key_hash LIKE 'design:%') AS counts, (SELECT COUNT(*) FROM \"user\") AS users, (SELECT COUNT(*) FROM \"session\") AS sessions, (SELECT COUNT(*) FROM api_keys) AS keys, (SELECT COUNT(*) FROM \"oauthConsent\") AS yeses, (SELECT COUNT(*) FROM \"account\") AS logins").get();
  const counts = (a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM usage WHERE key_hash LIKE ?").get("%" + uid).n;
  ok(left.users === 1 && left.keys === 0 && left.yeses === 1 && left.logins === 1 && counts === 0, `6d. what is left in the database is the other account's and nothing of the deleted one's, its daily counts and password tries included (${JSON.stringify(left)}, counts ${counts})`);
  ok((await other.call("/api/me")).status === 200 && !!(await a.store.getProject(kept)) && (await tool(theirs.access)).status === 200, "6d. the other account, its page and its assistant are untouched");
  const again = a.device();
  ok((await again.call("/api/auth/sign-up/email", J({ email: "safe@b.co", password: "a-brand-new-one-1", name: "s" }))).status === 200 && (await (await again.call("/api/me")).json()).pages.used === 0 && (await sec(again)).assistants.length === 0,
    "6d. the same address can sign up again and starts with nothing");
  // a stolen session must not be a way to guess the password
  let last = 0; for (let i = 0; i < 11; i++) last = (await again.call("/api/me/delete", J({ password: "guess-number-" + i }))).status;
  ok(last === 429 && (await again.call("/api/me/delete", J({ password: "a-brand-new-one-1" }))).status === 429 && (await again.call("/api/me")).status === 200, "6d. after ten wrong passwords in a day the delete door stays shut, even for the right one");
}

// 7. the operator as an account: one marked in the database reaches the back office with its own sign-in, and only
// the back office. The mark is by account id and made by hand; nothing a browser can send makes an operator.
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1" });
  const J = (b: unknown) => ({ method: "POST", body: JSON.stringify(b) });
  const owner = a, visitor = a.device(), nobody = a.device();
  await owner.call("/api/auth/sign-up/email", J({ email: "owner@b.co", password: "long-password-7", name: "o" }));
  await visitor.call("/api/auth/sign-up/email", J({ email: "visitor@b.co", password: "long-password-7", name: "v" }));
  const me = async (d: { call: typeof a.call }) => (await d.call("/api/me")).json();
  const oid = (await me(owner)).user.id as string;
  ok((await owner.call("/api/admin/stats")).status === 401 && (await me(owner)).operator === undefined, "7. an ordinary account does not reach the back office, and is not told it could");
  for (const body of [{ operator: true }, { role: "operator" }, { user: { operator: true } }]) await owner.call("/api/auth/update-user", J(body));
  ok((await owner.call("/api/admin/stats")).status === 401 && (await me(owner)).operator === undefined, "7. nothing an account can send about itself makes it the operator");
  (a.store.raw as any).prepare("INSERT INTO operators (user_id, added_at, note) VALUES (?, ?, ?)").run(oid, new Date().toISOString(), "test");
  const stats = await owner.call("/api/admin/stats");
  ok(stats.status === 200 && (await stats.json()).accounts.users === 2 && (await me(owner)).operator === true, "7. once marked in the database, the account opens the back office with its own sign-in and is told so");
  ok((await owner.call("/api/admin/plan", J({ email: "visitor@b.co", plan: "pro" }))).status === 200 && (await me(visitor)).plan === "pro", "7. and can move an account to another plan there");
  const shut = await Promise.all([owner.call("/api/projects"), owner.call("/api/taste"), owner.call("/api/design", J({ intent: "x" })), owner.call("/api/generate", J({ intent: "x" })), owner.call("/api/critique", J({})), owner.call("/api/edit-block", J({}))]);
  ok(shut.every((r) => r.status === 401), `7. the mark opens the back office only: the operator's own pages, taste and model routes still want the access token (${shut.map((r) => r.status).join(" ")})`);
  ok((await visitor.call("/api/admin/stats")).status === 401 && (await visitor.call("/api/admin/plan", J({ email: "visitor@b.co", plan: "pro" }))).status === 401 && (await me(visitor)).operator === undefined && (await nobody.call("/api/admin/stats")).status === 401,
    "7. another account and a visitor who is not signed in stay outside");
  ok((await owner.call("/api/admin/plan", { ...J({ email: "visitor@b.co", plan: "free" }), origin: "https://evil.example" })).status === 403 && (await me(visitor)).plan === "pro", "7. another site cannot use the operator's sign-in: a request that comes from elsewhere is refused");
  const key = (await (await owner.call("/api/me/keys", J({ name: "k" }))).json()).key as string;
  ok((await a.call("/api/admin/stats", { origin: null, keepCookie: false, headers: { authorization: `Bearer ${key}` } })).status === 401 && (await owner.call("/api/admin/stats", { headers: { authorization: `Bearer ${key}` } })).status === 401
    && (await owner.call("/api/admin/stats", { headers: { "x-kumi-token": "guess" } })).status === 401, "7. the operator's API key opens nothing there, and a request that carries a key or a wrong token is judged by that, not by the sign-in beside it");
  ok((await a.call("/api/admin/stats", { origin: null, keepCookie: false, headers: { "x-kumi-token": base.KUMI_ACCESS_TOKEN } })).status === 200, "7. the access token still works as before");
  // 7b. the back office's account list: what each account is and has, and nothing it could be signed in with
  const vid = (await me(visitor)).user.id as string;
  await visitor.call("/api/me/projects", J({ name: "v", intent: "x", spec: JSON.parse(SPEC) }));
  const vkey = (await (await visitor.call("/api/me/keys", J({ name: "ci" }))).json()).key as string;
  await a.store.countCall("user:" + vid); await a.store.countCall("design:" + vid); await a.store.countCall("design:" + vid);
  const v2 = a.device();
  await v2.call("/api/auth/sign-in/email", { ...J({ email: "visitor@b.co", password: "long-password-7" }), headers: { "cf-connecting-ip": "203.0.113.242" } });
  const rows = async (q = "", d: { call: typeof a.call } = owner) => (await d.call("/api/admin/accounts" + (q ? "?q=" + encodeURIComponent(q) : ""))).json();
  const l1 = await rows(), raw7 = JSON.stringify(l1);
  const vr = l1.accounts?.find((x: any) => x.email === "visitor@b.co"), or = l1.accounts?.find((x: any) => x.email === "owner@b.co");
  ok(l1.total === 2 && l1.accounts.length === 2 && l1.accounts[0].email === "visitor@b.co", "7b. the list has every account, the newest first, and says how many there are");
  ok(!!vr && vr.plan === "pro" && vr.pages === 1 && vr.keys === 1 && vr.devices === 2 && vr.checks === 1 && vr.designs === 2 && vr.operator === false && vr.verified === false && /^\d{4}-\d\d-\d\d/.test(vr.since) && /^\d{4}-\d\d-\d\d/.test(vr.seen ?? ""),
    `7b. an account's row says its plan, pages kept, keys, devices signed in, today's checks and designs, and when it signed up and was last here (${JSON.stringify(vr)})`);
  ok(!!or && or.operator === true && or.plan === "free" && or.pages === 0 && or.devices === 1, "7b. the operator's own row is marked as the operator's");
  const secrets = [vkey, key, ...[owner.cookie(), visitor.cookie(), v2.cookie()].map((c) => decodeURIComponent(/session_token=([^;]+)/.exec(c)?.[1] ?? "").split(".")[0])].filter(Boolean);
  ok(secrets.length === 5 && secrets.every((x) => !raw7.includes(x)) && !/password|token|hash|secret/i.test(raw7) && !raw7.includes(vid), "7b. the list carries no key, no session token, no password hash, and not even the accounts' ids");
  (a.store.raw as any).prepare('UPDATE "session" SET "expiresAt" = ? WHERE "userId" = ? AND "ipAddress" = ?').run(new Date(Date.now() - 1000).toISOString(), vid, "203.0.113.242");
  ok((await rows()).accounts.find((x: any) => x.email === "visitor@b.co").devices === 1, "7b. a sign-in that has run out is not counted as a device");
  ok((await rows("VISIT")).accounts.length === 1 && (await rows("b.co")).accounts.length === 2 && (await rows("nobody-here")).accounts.length === 0 && (await rows("nobody-here")).total === 2, "7b. looking for a piece of an address finds the accounts that have it, whatever the letter case");
  ok((await rows("%")).accounts.length === 0 && (await rows("_")).accounts.length === 0 && (await rows("' OR 1=1 --")).accounts.length === 0, "7b. what is typed is looked for as it is: no wildcard and no SQL of the visitor's");
  ok((await visitor.call("/api/admin/accounts")).status === 401 && (await nobody.call("/api/admin/accounts")).status === 401 && (await a.call("/api/admin/accounts", { origin: null, keepCookie: false, headers: { authorization: `Bearer ${vkey}` } })).status === 401,
    "7b. only the operator gets the list: not another account, not its key, not a visitor");
  const phone = a.device();
  await phone.call("/api/auth/sign-in/email", { ...J({ email: "owner@b.co", password: "long-password-7" }), headers: { "cf-connecting-ip": "203.0.113.240" } });
  const sid = (await (await owner.call("/api/me/security")).json()).sessions.find((x: any) => !x.current).id;
  ok((await phone.call("/api/admin/stats")).status === 200 && (await owner.call("/api/me/sessions/end", J({ id: sid }))).status === 200 && (await phone.call("/api/admin/stats")).status === 401, "7. signing a device out takes the back office away from it at once");
  ok((await owner.call("/api/me/delete", J({ password: "long-password-7" }))).status === 200 && (a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM operators").get().n === 0, "7. deleting the account takes the mark with it");
  const l2 = await (await a.call("/api/admin/accounts", { origin: null, keepCookie: false, headers: { "x-kumi-token": base.KUMI_ACCESS_TOKEN } })).json();
  ok(l2.total === 1 && l2.accounts.length === 1 && l2.accounts[0].email === "visitor@b.co", "7b. a deleted account is gone from the list");
  const taker = a.device();
  await taker.call("/api/auth/sign-up/email", { ...J({ email: "owner@b.co", password: "someone-elses-pw-1", name: "t" }), headers: { "cf-connecting-ip": "203.0.113.241" } });
  ok((await taker.call("/api/me")).status === 200 && (await me(taker)).operator === undefined && (await taker.call("/api/admin/stats")).status === 401, "7. whoever signs up with that address afterwards is not the operator: the mark was the account's, not the address's");
}

// 8. sign-in history: every sign-up, sign-in, wrong password, sign-out and password change of an account is written
// down where every sign-in passes, shown to that account and to the operator, and to nobody else
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1" });
  const J = (b: unknown) => ({ method: "POST", body: JSON.stringify(b) });
  const from = (ip: string, agent = "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36") => ({ headers: { "cf-connecting-ip": ip, "user-agent": agent } });
  const PW = "long-password-8";
  const home = a, thief = a.device(), other = a.device();
  const up = await home.call("/api/auth/sign-up/email", { ...J({ email: "log@b.co", password: PW, name: "l" }), ...from("198.51.100.1") });
  ok(up.status === 200 && !!(await up.clone().json()).user?.id && /session_token/.test(home.cookie()), "8. signing up still answers as before: the history is written beside the sign-in, not in its way");
  await other.call("/api/auth/sign-up/email", { ...J({ email: "else8@b.co", password: PW, name: "e" }), ...from("198.51.100.9") });
  const mine = async (d: { call: typeof a.call } = home) => (await (await d.call("/api/me/security")).json()).events as any[];
  const e1 = await mine();
  ok(e1.length === 1 && e1[0].kind === "signup" && e1[0].ip === "198.51.100.1" && /Chrome/.test(e1[0].agent) && /^\d{4}-\d\d-\d\dT/.test(e1[0].at) && e1[0].n === 1, `8. signing up is the first line: what, when, from which address, with which browser (${JSON.stringify(e1[0])})`);
  for (let i = 0; i < 3; i++) await thief.call("/api/auth/sign-in/email", { ...J({ email: "log@b.co", password: "a-wrong-guess-" + i }), ...from("203.0.113.66", "curl/8.5") });
  const e2 = await mine();
  ok(e2.length === 2 && e2[0].kind === "signin-failed" && e2[0].n === 3 && e2[0].ip === "203.0.113.66" && e2[0].agent === "curl/8.5", `8. three wrong passwords from one address are one line that says three, and where they came from (${JSON.stringify(e2[0])})`);
  await thief.call("/api/auth/sign-in/email", { ...J({ email: "log@b.co", password: "a-wrong-guess-x" }), ...from("203.0.113.67", "curl/8.5") });
  ok((await mine()).length === 3 && (await mine())[0].ip === "203.0.113.67" && (await mine())[0].n === 1, "8. a wrong password from another address is a line of its own");
  const gone = await thief.call("/api/auth/sign-in/email", { ...J({ email: "nobody-at-all@b.co", password: "a-wrong-guess-y" }), ...from("203.0.113.68") });
  const total = () => (a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM account_events").get().n as number;
  ok(gone.status === 401 && total() === 4, "8. a wrong password for an address with no account leaves no line anywhere");
  // the address has now used up its sign-ins for the minute: what is refused for trying too often is not written
  let limited = 0; for (let i = 0; i < 8; i++) if ((await thief.call("/api/auth/sign-in/email", { ...J({ email: "log@b.co", password: "flood-" + i }), ...from("203.0.113.70") })).status === 429) limited++;
  const flood = (await mine()).find((x) => x.ip === "203.0.113.70");
  ok(limited >= 3 && !!flood && flood.n === 8 - limited && (await mine()).length === 4, `8. guesses refused for coming too fast are not written: the line counts the ${8 - limited} that were tried, not the ${limited} turned away`);
  const phone = a.device();
  const inn = await phone.call("/api/auth/sign-in/email", { ...J({ email: "log@b.co", password: PW }), ...from("198.51.100.2", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Version/18.1 Mobile/15E148 Safari/604.1") });
  ok(inn.status === 200 && (await mine())[0].kind === "signin" && (await mine())[0].ip === "198.51.100.2" && /iPhone/.test((await mine())[0].agent), "8. a sign-in that works is a line, with the phone it came from");
  ok((await phone.call("/api/auth/sign-out", { ...J({}), ...from("198.51.100.2") })).status === 200 && (await phone.call("/api/me")).status === 401 && (await mine())[0].kind === "signout", "8. signing out is a line");
  ok((await home.call("/api/auth/change-password", { ...J({ currentPassword: "not-it-at-all-1", newPassword: "another-long-one-8", revokeOtherSessions: true }), ...from("198.51.100.1") })).status >= 400 && (await mine())[0].kind === "signout", "8. a password change that did not happen leaves no “password changed” line");
  ok((await home.call("/api/auth/change-password", { ...J({ currentPassword: PW, newPassword: "another-long-one-8", revokeOtherSessions: true }), ...from("198.51.100.1") })).status === 200 && (await mine())[0].kind === "password-changed", "8. changing the password is a line");
  const all = await mine(), rawE = JSON.stringify(all);
  ok(all.map((x) => x.kind).join(" ") === "password-changed signout signin signin-failed signin-failed signin-failed signup" && !/token|password"|hash|secret/i.test(rawE) && !rawE.includes(PW) && !rawE.includes("a-wrong-guess"), `8. the account sees its own history, newest first, and no line holds a password or a token (${all.map((x) => x.kind).join(" ")})`);
  const theirs = await mine(other);
  ok(theirs.length === 1 && theirs[0].kind === "signup" && theirs[0].ip === "198.51.100.9", "8. another account sees only its own");
  // the operator's view
  const oid = (await (await other.call("/api/me")).json()).user.id as string;
  ok((await other.call("/api/admin/events")).status === 401, "8. the history of all accounts is not for an ordinary account");
  (a.store.raw as any).prepare("INSERT INTO operators (user_id, added_at, note) VALUES (?, ?, 't')").run(oid, new Date().toISOString());
  const feed = (await (await other.call("/api/admin/events")).json()).events as any[], only = (await (await other.call("/api/admin/events?q=log%40")).json()).events as any[];
  ok(feed.length === 8 && feed[0].email === "log@b.co" && feed[0].kind === "password-changed" && feed.some((x) => x.email === "else8@b.co") && only.length === 7 && only.every((x) => x.email === "log@b.co") && !/token|hash|secret/i.test(JSON.stringify(feed)),
    "8. the operator sees every account's history with its address, newest first, and can look for one address");
  // kept: the newest 200 lines per account
  const uid = (await (await home.call("/api/me")).json()).user.id as string;
  for (let i = 0; i < 205; i++) await a.store.addEvent({ userId: uid, kind: i % 2 ? "signin" : "signout", ip: "198.51.100.3", agent: "t" });
  const kept = (a.store.raw as any).prepare("SELECT COUNT(*) AS n, MIN(kind) AS k FROM account_events WHERE user_id = ?").get(uid);
  const real = (a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM account_events WHERE user_id = ? AND kind <> 'signin-failed'").get(uid).n;
  ok(real === 200 && (a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM account_events WHERE user_id = ? AND kind = 'signup'").get(uid).n === 0 && (await mine()).length <= 30 && (await mine(other)).length === 1, `8. an account keeps its newest 200 lines of what happened: the oldest drop off, another account's are untouched (${real} of ${kept.n} with the wrong passwords)`);
  // gone with the account
  ok((await home.call("/api/me/delete", J({ password: "another-long-one-8" }))).status === 200 && (a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM account_events WHERE user_id = ?").get(uid).n === 0 && total() === 1, "8. deleting the account takes its history with it, addresses and browsers included");
}

// 9. what an independent review broke (2026-12-24), each now a check. The reviewer had not seen the code written and was
// asked to break the four account features; these are its confirmed findings, by its numbers.
{
  const J = (b: unknown) => ({ method: "POST", body: JSON.stringify(b) });
  const from = (ip: string, agent = "t") => ({ headers: { "cf-connecting-ip": ip, "user-agent": agent } });
  // 9.1 a key table looked up with what a stranger sends must not answer to the names every object has
  for (const env of [{ ...base, KUMI_ACCOUNTS: "1" }, { ...base }, { ...base, KUMI_API_KEYS: "real-key-0123456789:pro" }] as Record<string, string>[]) {
    const a = await make(env);
    const got: number[] = [];
    for (const word of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf"]) {
      got.push((await a.call("/api/v1/check-page", { method: "POST", origin: null, keepCookie: false, headers: { authorization: `Bearer ${word}` }, body: JSON.stringify({ content: SPEC }) })).status);
      got.push((await a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false, headers: { accept: "application/json, text/event-stream", "content-type": "application/json", authorization: `Bearer ${word}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "fix_html", arguments: { html: "<p>x</p>" } } }) })).status);
    }
    ok(got.every((x) => x === 401), `9.1 “Bearer constructor” and its kind are not API keys (${env.KUMI_API_KEYS ? "keys configured" : env.KUMI_ACCOUNTS ? "accounts on" : "accounts off"}: ${[...new Set(got)].join(" ")})`);
  }
  const { callerOf } = await import("../../server/store");
  ok(callerOf("203.0.113.9") === "203.0.113.9" && callerOf("2001:db8:1:2:3:4:5:6") === "2001:db8:1:2::/64" && callerOf("2001:DB8:1:2::9") === "2001:db8:1:2::/64" && callerOf("2001:db8::1") === "2001:db8:0:0::/64" && callerOf("::1") === "0:0:0:0::/64" && callerOf("") === "",
    "9.2 a caller is an IPv4 address as it is, and an IPv6 address by its /64");
  {
    const a = await make({ ...base, KUMI_ACCOUNTS: "1" });
    const PW = "long-password-9";
    const home = a, thief = a.device();
    await home.call("/api/auth/sign-up/email", { ...J({ email: "flood@b.co", password: PW, name: "f" }), ...from("198.51.100.1") });
    const uid = (await (await home.call("/api/me")).json()).user.id as string;
    const mine = async () => (await (await home.call("/api/me/security")).json()).events as any[];
    for (let i = 0; i < 8; i++) await a.store.addEvent({ userId: uid, kind: "signin-failed", ip: i % 2 ? "203.0.113.66" : "203.0.113.67", agent: "t" });
    const two = (await mine()).filter((x) => x.kind === "signin-failed");
    ok(two.length === 2 && two.every((x) => x.n === 4), `9.2 wrong passwords taking turns between two addresses are two lines that count up, not eight (${two.map((x) => x.n).join("+")})`);
    for (let i = 0; i < 5; i++) await a.store.addEvent({ userId: uid, kind: "signin-failed", ip: `2001:db8:aa:bb::${i + 1}`, agent: "t" });
    ok((await mine()).filter((x) => x.ip === "2001:db8:aa:bb::/64").length === 1 && (await mine()).find((x) => x.ip === "2001:db8:aa:bb::/64").n === 5, "9.2 five addresses of one IPv6 /64 are one caller, as they are for the sign-in limit");
    // the thief: signs in with the real password, then buries it under wrong guesses from many callers
    await thief.call("/api/auth/sign-in/email", { ...J({ email: "flood@b.co", password: PW }), ...from("192.0.2.200", "thief-browser") });
    for (let i = 0; i < 120; i++) await a.store.addEvent({ userId: uid, kind: "signin-failed", ip: `192.0.2.${i + 1}`, agent: "t" });
    const view = await mine(), counts = (a.store.raw as any).prepare("SELECT SUM(kind = 'signin-failed') AS failed, SUM(kind <> 'signin-failed') AS realLines FROM account_events WHERE user_id = ?").get(uid);
    ok(view.some((x) => x.kind === "signin" && x.agent === "thief-browser") && view.some((x) => x.kind === "signup") && view.filter((x) => x.kind === "signin-failed").length === 10 && view.length === 12,
      `9.2 a sign-in buried under 120 wrong guesses from 120 callers is still in what the account is shown (${view.length} lines, ${view.filter((x) => x.kind !== "signin-failed").length} of them real)`);
    ok(counts.failed === 50 && counts.realLines === 2, `9.2 guesses push out only other guesses: 50 lines of them are kept, the real lines are all there (${JSON.stringify(counts)})`);
    (a.store.raw as any).prepare("INSERT INTO operators (user_id, added_at, note) VALUES (?, ?, 't')").run(uid, new Date().toISOString());
    const feed = (await (await home.call("/api/admin/events")).json()).events as any[];
    ok(feed.some((x) => x.kind === "signin") && feed.some((x) => x.kind === "signup") && feed.length <= 100, "9.2 and it is still in what the operator is shown");
    // 9.4 a wrong password sent as a form is a wrong password
    const form = await a.call("/api/auth/sign-in/email", { method: "POST", keepCookie: false, headers: { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": "198.51.100.77" }, body: new URLSearchParams({ email: "flood@b.co", password: "a-form-guess-1" }).toString() });
    const line = (a.store.raw as any).prepare("SELECT n FROM account_events WHERE user_id = ? AND kind = 'signin-failed' AND ip = ?").get(uid, "198.51.100.77");
    ok(form.status === 401 && line?.n === 1, `9.4 a wrong password sent as a form leaves its line like any other (${form.status}, ${line ? "written" : "nothing written"})`);
    // 9.10 nothing sent to sign in with is large
    const big = await a.call("/api/auth/sign-in/email", { method: "POST", keepCookie: false, headers: { "content-length": "70000", "cf-connecting-ip": "198.51.100.78" }, body: JSON.stringify({ email: "flood@b.co", password: "x".repeat(69000) }) });
    ok(big.status === 413, `9.10 a 70 KB sign-in body is refused before it is read (${big.status})`);
    // 9.3 a copied sign-in is not a way to guess the password, and not a way to lock the owner out
    ok((await thief.call("/api/auth/verify-password", J({ password: PW }))).status === 404, "9.3 the library's “is this the password?” route is off");
    let st = 0, n429 = 0;
    for (let i = 0; i < 12; i++) { st = (await thief.call("/api/auth/change-password", { ...J({ currentPassword: "thief-guess-number-" + i, newPassword: "thief-wants-this-pw-1", revokeOtherSessions: true }), ...from(`198.51.100.${100 + i}`) })).status; if (st === 429) n429++; }
    const rightButLate = await thief.call("/api/auth/change-password", { ...J({ currentPassword: PW, newPassword: "thief-wants-this-pw-1", revokeOtherSessions: true }), ...from("198.51.100.130") });
    ok(n429 === 2 && rightButLate.status === 429 && (await rightButLate.json()).need === "pw-day" && (await thief.call("/api/me/delete", J({ password: PW }))).status === 429,
      `9.3 ten wrong current passwords from one sign-in, and that sign-in may try no more today, to change the password or to delete, even with the right one (${n429} of 12 refused)`);
    ok((await home.call("/api/me")).status === 200 && (await home.call("/api/auth/change-password", { ...J({ currentPassword: PW, newPassword: "owners-new-password-2", revokeOtherSessions: true }), ...from("198.51.100.1") })).status === 200 && (await thief.call("/api/me")).status === 401,
      "9.3 the owner, on their own sign-in, is not locked out by it: they change the password, and the copied sign-in is out");
    ok((await home.call("/api/auth/change-password", { ...J({ currentPassword: "owners-new-password-2", newPassword: "short", revokeOtherSessions: true }), ...from("198.51.100.2") })).status >= 400 && (await home.call("/api/me/delete", J({ password: "owners-new-password-2" }))).status === 200
      && (a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM usage WHERE key_hash LIKE ?").get("pw:" + uid + ":%").n === 0, "9.3 a change refused for another reason is not a try at the password, and the tries counted go with the account");
    // 9.6 the "too many tries" counters are in the database, where every instance of the server reads the same ones
    const rl = (a.store.raw as any).prepare('SELECT COUNT(*) AS n, MAX("count") AS most FROM "rateLimit"').get();
    ok(rl.n > 0 && rl.most >= 1, `9.6 the sign-in library's limits are counted in the database, not in one instance's memory (${rl.n} counters)`);
  }
  // 9.5 an assistant taken back is out, also when the same assistant is let in again
  {
    const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_DAILY: "9" });
    await a.call("/api/auth/sign-up/email", J({ email: "again@b.co", password: "long-password-9", name: "a" }));
    const RES = ORIGIN + "/api/v1/mcp", BACK = "https://claude.ai/api/mcp/auth_callback";
    const form = (o: Record<string, string>) => ({ method: "POST", origin: null, keepCookie: false, headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
    const client = await (await a.call("/api/auth/oauth2/register", { method: "POST", origin: null, keepCookie: false, body: JSON.stringify({ client_name: "Claude", redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json();
    const code = async () => {
      const verifier = randomBytes(32).toString("base64url");
      const q = new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: BACK, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: "s", scope: "openid profile offline_access", resource: RES });
      const az = await a.call("/api/auth/oauth2/authorize?" + q);
      const loc = az.headers.get("location") ?? "";
      // a consent already given sends the code straight back; otherwise the person says yes
      const back = loc.startsWith(BACK) ? new URL(loc) : new URL((await (await a.call("/api/auth/oauth2/consent", J({ accept: true, oauth_query: loc.slice(loc.indexOf("?") + 1) }))).json()).url);
      return { code: back.searchParams.get("code") ?? "", verifier };
    };
    const exchange = async (c: { code: string; verifier: string }) => (await a.call("/api/auth/oauth2/token", form({ grant_type: "authorization_code", code: c.code, redirect_uri: BACK, client_id: client.client_id, code_verifier: c.verifier, resource: RES }))).json();
    const tool = (access: string) => a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false, headers: { accept: "application/json, text/event-stream", "content-type": "application/json", authorization: `Bearer ${access}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "fix_html", arguments: { html: "<!doctype html><html lang=en><title>t</title><p>x</p>" } } }) });
    const who = (access: string) => a.call("/api/auth/oauth2/userinfo", { origin: null, keepCookie: false, headers: { authorization: `Bearer ${access}` } });
    const first = await exchange(await code());
    ok(!!first.access_token && (await tool(first.access_token)).status === 200 && (await who(first.access_token)).status === 200, "9.5 (an assistant is let in: its token works at the tools and at “who is this”)");
    const list1 = (await (await a.call("/api/me/security")).json()).assistants;
    ok(list1.length === 1 && list1[0].to === "claude.ai", `9.8 the account's list says where each assistant leads back to, so two of one name can be told apart (${list1[0].to})`);
    const pending = await code();   // a code handed out before the permission is taken back
    await a.call("/api/me/assistants/revoke", J({ id: client.client_id }));
    ok((await tool(first.access_token)).status === 401 && (await who(first.access_token)).status === 401, "9.5 taken back: the token is refused at the tools and at “who is this” alike");
    const late = await exchange(pending);
    ok(!late.access_token || ((await tool(late.access_token)).status === 401 && (await who(late.access_token)).status === 401), `9.5 a code handed out before that and cashed in after buys nothing that works (${late.access_token ? "a token, refused everywhere" : "no token"})`);
    await new Promise((r) => setTimeout(r, 1100));   // the yes below is a later second than the first token
    const second = await exchange(await code());
    ok(!!second.access_token && (await tool(second.access_token)).status === 200 && (await who(second.access_token)).status === 200, "9.5 the same assistant let in again gets a token that works");
    ok((await tool(first.access_token)).status === 401 && (await who(first.access_token)).status === 401, "9.5 and the token that was taken away stays dead: a new yes does not bring it back");
  }
}

// 10. operation records: what an account did on its safety page, what the operator did to it, and accounts that left.
// Each line is checked from the side that reads it (the account, the operator), and each for what it must not hold.
{
  const J = (b: unknown) => ({ method: "POST", body: JSON.stringify(b) });
  const from = (ip: string, agent = "t") => ({ headers: { "cf-connecting-ip": ip, "user-agent": agent } });
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_DAILY: "9" });
  const PW = "long-password-10", MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";
  const home = a, phone = a.device(), tablet = a.device();
  await home.call("/api/auth/sign-up/email", { ...J({ email: "rec@b.co", password: PW, name: "r" }), ...from("198.51.100.20", "home-browser") });
  await phone.call("/api/auth/sign-in/email", { ...J({ email: "rec@b.co", password: PW }), ...from("198.51.100.21", MAC) });
  await tablet.call("/api/auth/sign-in/email", { ...J({ email: "rec@b.co", password: PW }), ...from("198.51.100.22", "tablet-browser") });
  const lines = async (who: { call: typeof a.call } = home) => ((await (await who.call("/api/me/security")).json()).events ?? []) as { kind: string; detail: string; ip: string; agent: string; n: number }[];
  const of = async (kind: string) => (await lines()).filter((e) => e.kind === kind);
  // 10.1 one other device signed out: the line names that device, and is written from the device that did it
  const sess = (await (await home.call("/api/me/security")).json()).sessions as { id: string; agent: string; current: boolean }[];
  const macId = sess.find((x) => x.agent === MAC)!.id;
  ok((await home.call("/api/me/sessions/end", { ...J({ id: macId }), ...from("198.51.100.20", "home-browser") })).status === 200, "10.1 (one other device is signed out)");
  const d1 = await of("device-signed-out");
  ok(d1.length === 1 && d1[0].detail === MAC && d1[0].agent === "home-browser" && d1[0].ip === "198.51.100.20", `10.1 the account's history says which device was signed out and from where it was done (${d1[0]?.detail.slice(0, 24)}…)`);
  ok((await home.call("/api/me/sessions/end", J({ id: macId }))).status === 404 && (await home.call("/api/me/sessions/end", J({ id: "nope" }))).status === 404 && (await of("device-signed-out")).length === 1, "10.1 a device that is not there leaves no line");
  // 10.2 all others signed out: one line with how many; pressed again with nobody else in, no line
  ok((await home.call("/api/auth/revoke-other-sessions", { ...J({}), ...from("198.51.100.20", "home-browser") })).status === 200, "10.2 (all other devices are signed out)");
  const d2 = await of("others-signed-out");
  ok(d2.length === 1 && d2[0].detail === "1" && (await tablet.call("/api/me")).status === 401, `10.2 the line says how many devices were signed out (${d2[0]?.detail})`);
  for (let i = 0; i < 5; i++) await home.call("/api/auth/revoke-other-sessions", J({}));
  ok((await of("others-signed-out")).length === 1, "10.2 pressing it again with no other device in writes nothing: the history cannot be filled that way");
  // 10.3 an assistant let in and taken back: both lines name it and where it leads back to; a no leaves none
  const RES = ORIGIN + "/api/v1/mcp", BACK = "https://claude.ai/api/mcp/auth_callback";
  const reg = async (name: string, back: string) => (await (await a.call("/api/auth/oauth2/register", { method: "POST", origin: null, keepCookie: false, body: JSON.stringify({ client_name: name, redirect_uris: [back], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json()) as { client_id: string };
  const ask = async (client: { client_id: string }, back: string, accept: boolean) => {
    const verifier = randomBytes(32).toString("base64url");
    const q = new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: back, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: "s", scope: "openid profile offline_access", resource: RES });
    const loc = (await home.call("/api/auth/oauth2/authorize?" + q)).headers.get("location") ?? "";
    return home.call("/api/auth/oauth2/consent", { ...J({ accept, oauth_query: loc.slice(loc.indexOf("?") + 1) }), ...from("198.51.100.20", "home-browser") });
  };
  const claude = await reg("Claude", BACK), other = await reg("Claude", "https://claude.ai.example.net/cb");
  ok((await ask(other, "https://claude.ai.example.net/cb", false)).status === 200 && (await of("assistant-allowed")).length === 0, "10.3 saying no to an assistant leaves no line");
  ok((await ask(claude, BACK, true)).status === 200, "10.3 (an assistant is let in)");
  const d3 = await of("assistant-allowed");
  ok(d3.length === 1 && d3[0].detail === "Claude → claude.ai", `10.3 the line names the assistant and where it leads back to (${d3[0]?.detail})`);
  await ask(other, "https://claude.ai.example.net/cb", true);
  ok((await of("assistant-allowed")).some((e) => e.detail === "Claude → claude.ai.example.net"), "10.3 a second assistant under the same name is told apart by where it leads");
  // a yes sent for an assistant that was never asked about (a made-up request) is refused and leaves no line
  const before = (await of("assistant-allowed")).length;
  const forged = await home.call("/api/auth/oauth2/consent", J({ accept: true, oauth_query: new URLSearchParams({ client_id: claude.client_id, redirect_uri: BACK, response_type: "code", scope: "openid" }).toString() }));
  ok(forged.status >= 400 && (await of("assistant-allowed")).length === before, `10.3 a yes that the server did not ask for is refused and not written (${forged.status})`);
  ok((await home.call("/api/me/assistants/revoke", { ...J({ id: claude.client_id }), ...from("198.51.100.20", "home-browser") })).status === 200, "10.3 (the assistant is taken back)");
  const d4 = await of("assistant-revoked");
  ok(d4.length === 1 && d4[0].detail === "Claude → claude.ai", `10.3 taking it back is written the same way (${d4[0]?.detail})`);
  ok((await home.call("/api/me/assistants/revoke", J({ id: claude.client_id }))).status === 404 && (await of("assistant-revoked")).length === 1, "10.3 taking back what is not there leaves no line");
  // 10.4 the operator changes the plan: the back office keeps who did it; the account sees what happened and not who or from where
  const tok = { headers: { "x-kumi-token": "operator-token-123", "cf-connecting-ip": "192.0.2.77", "user-agent": "operator-browser" } };
  const boss = a.device();
  await boss.call("/api/auth/sign-up/email", { ...J({ email: "boss@b.co", password: PW, name: "b" }), ...from("198.51.100.30", "boss-browser") });
  const bid = (a.store.raw as any).prepare('SELECT id FROM "user" WHERE email = ?').get("boss@b.co").id as string;
  (a.store.raw as any).prepare("INSERT INTO operators (user_id, added_at, note) VALUES (?, ?, 't')").run(bid, new Date().toISOString());
  ok((await boss.call("/api/admin/plan", { ...J({ email: "Rec@B.co", plan: "pro", note: "invoice 7" }), ...from("192.0.2.88", "boss-browser") })).status === 200, "10.4 (an operator account changes a plan)");
  const log1 = (await (await a.call("/api/admin/log", tok)).json()).log as { actor: string; action: string; target: string; detail: string; n: number }[];
  ok(log1.length === 1 && log1[0].actor === "boss@b.co" && log1[0].action === "plan-changed" && log1[0].target === "rec@b.co" && log1[0].detail === "free → pro · invoice 7", `10.4 the back office keeps who changed which account's plan, from what to what (${log1[0]?.actor}: ${log1[0]?.detail})`);
  const d5 = await of("plan-changed");
  ok(d5.length === 1 && d5[0].detail === "pro" && d5[0].ip === "" && d5[0].agent === "" && !JSON.stringify(await lines()).match(/boss|192\.0\.2\.88|invoice/), "10.4 the account sees that its plan changed, and nothing of who did it, from where, or the operator's note");
  await a.call("/api/admin/plan", { ...J({ email: "rec@b.co", plan: "pro" }), ...tok });
  const log2 = (await (await a.call("/api/admin/log", tok)).json()).log as typeof log1;
  ok(log2.length === 2 && log2[0].actor === "access token" && log2[0].detail === "pro → pro" && (await of("plan-changed")).length === 1, "10.4 with the access token the line says so; setting the plan it already has is kept in the back office and is no news for the account");
  ok((await a.call("/api/admin/plan", { ...J({ email: "nobody@b.co", plan: "pro" }), ...tok })).status === 404 && ((await (await a.call("/api/admin/log", tok)).json()).log as typeof log1).length === 2, "10.4 a plan change for an address with no account leaves no line");
  // 10.5 who may read the back office's record
  const stranger = a.device();
  const key = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_API_KEYS: "real-key-0123456789:pro" });
  ok((await home.call("/api/admin/log")).status === 401 && (await stranger.call("/api/admin/log")).status === 401 && (await boss.call("/api/admin/log")).status === 200
    && (await key.call("/api/admin/log", { origin: null, keepCookie: false, headers: { authorization: "Bearer real-key-0123456789" } })).status === 401,
    "10.5 the record is read by the operator (token or marked account) and by nobody else: not an account, not a visitor, not an API key");
  // 10.6 an account deletes itself: one line a day that counts, with nothing of whose it was; its address leaves the other lines
  ok((await home.call("/api/me/delete", J({ password: PW }))).status === 200, "10.6 (the account deletes itself)");
  const log3 = (await (await a.call("/api/admin/log", tok)).json()).log as typeof log1;
  const gone = log3.filter((x) => x.action === "account-deleted");
  ok(gone.length === 1 && gone[0].n === 1 && gone[0].actor === "" && gone[0].target === "" && gone[0].detail === "", "10.6 the back office keeps that an account left, and no address");
  ok(!JSON.stringify(log3).includes("rec@b.co") && log3.filter((x) => x.action === "plan-changed").length === 2 && log3.some((x) => x.actor === "boss@b.co"), "10.6 its address is gone from the plan lines too; the lines and who made them stay");
  ok((a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM account_events").get().n === (a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM account_events WHERE user_id = ?").get(bid).n, "10.6 the deleted account's own history went with it");
  // signing up and deleting over and over is one line, so it cannot push a plan change out of the record
  for (let i = 0; i < 4; i++) {
    const t = a.device();
    await t.call("/api/auth/sign-up/email", { ...J({ email: `flood${i}@b.co`, password: PW, name: "f" }), ...from(`198.51.100.${40 + i}`) });
    await t.call("/api/me/delete", J({ password: PW }));
  }
  const log4 = (await (await a.call("/api/admin/log", tok)).json()).log as typeof log1;
  ok(log4.filter((x) => x.action === "account-deleted").length === 1 && log4.find((x) => x.action === "account-deleted")!.n === 5 && log4.filter((x) => x.action === "plan-changed").length === 2, "10.6 five accounts leaving in a day are one line that says five");
  // the same address signed up again starts clean: the old plan lines are not its
  const again = a.device();
  await again.call("/api/auth/sign-up/email", { ...J({ email: "rec@b.co", password: PW, name: "r2" }), ...from("198.51.100.60") });
  ok((await (await again.call("/api/me")).json()).plan === "free" && !JSON.stringify((await (await a.call("/api/admin/log", tok)).json()).log).includes("rec@b.co") && (await lines(again)).every((e) => e.kind === "signup"), "10.6 the same address signed up again is a new account: no plan, no history, no line in the record");
  // 10.7 the operator account deletes itself: its lines stay, its address does not
  await boss.call("/api/me/delete", J({ password: PW }));
  const log5 = (await (await a.call("/api/admin/log", tok)).json()).log as typeof log1;
  ok(!JSON.stringify(log5).includes("boss@b.co") && log5.filter((x) => x.action === "plan-changed").length === 2, "10.7 an operator account that is deleted leaves its lines without its address");
  // 10.8 a record is never a reason for the thing itself to fail
  const b = await make({ ...base, KUMI_ACCOUNTS: "1" });
  await b.call("/api/auth/sign-up/email", J({ email: "nolog@b.co", password: PW, name: "n" }));
  const second = b.device(); await second.call("/api/auth/sign-in/email", J({ email: "nolog@b.co", password: PW }));
  (b.store.raw as any).exec("DROP TABLE admin_log; DROP TABLE account_events;");
  const safe = await (await b.call("/api/me/security")).json();
  const otherId = (safe.sessions as { id: string; current: boolean }[]).find((x) => !x.current)!.id;
  ok(safe.events === null && safe.sessions.length === 2, "10.8 with the history gone the safety page still lists the devices, and says the history cannot be read instead of showing none");
  ok((await b.call("/api/me/sessions/end", J({ id: otherId }))).status === 200 && (await second.call("/api/me")).status === 401
    && (await b.call("/api/admin/plan", { ...J({ email: "nolog@b.co", plan: "pro" }), headers: { "x-kumi-token": "operator-token-123" } })).status === 200 && (await (await b.call("/api/me")).json()).plan === "pro"
    && (await b.call("/api/me/delete", J({ password: PW }))).status === 200 && (b.store.raw as any).prepare('SELECT COUNT(*) AS n FROM "user"').get().n === 0,
    "10.8 with the record tables gone, signing a device out, changing a plan and deleting the account still work");
}

// 11. what the second independent review broke (2026-12-24, on the operation records), each now a check, by its numbers
{
  const J = (b: unknown) => ({ method: "POST", body: JSON.stringify(b) });
  const from = (ip: string, agent = "t") => ({ headers: { "cf-connecting-ip": ip, "user-agent": agent } });
  const PW = "long-password-11", RES = ORIGIN + "/api/v1/mcp";
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FREE_DAILY: "9" });
  const raw = a.store.raw as any;
  const home = a;
  await home.call("/api/auth/sign-up/email", { ...J({ email: "second@b.co", password: PW, name: "s" }), ...from("198.51.100.70", "home-browser") });
  const uid = raw.prepare('SELECT id FROM "user" WHERE email = ?').get("second@b.co").id as string;
  const lines = async () => ((await (await home.call("/api/me/security")).json()).events ?? []) as { kind: string; detail: string; n: number; at: string }[];
  const of = async (kind: string) => (await lines()).filter((e) => e.kind === kind);
  const reg = async (name: string, back: string[]) => (await (await a.call("/api/auth/oauth2/register", { method: "POST", origin: null, keepCookie: false, body: JSON.stringify({ client_name: name, redirect_uris: back, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json()) as { client_id: string };
  const signed = async (client: { client_id: string }, back: string) => {
    const q = new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: back, code_challenge: createHash("sha256").update(randomBytes(32).toString("base64url")).digest("base64url"), code_challenge_method: "S256", state: "s", scope: "openid profile offline_access", resource: RES });
    const loc = (await home.call("/api/auth/oauth2/authorize?" + q)).headers.get("location") ?? "";
    return loc.slice(loc.indexOf("?") + 1);
  };
  // 11.1 however the header that names the body is spelled, what the sign-in library acts on is what the history sees
  const stranger = a.device(), bad = { email: "second@b.co", password: "not-the-password" };
  const tries = [
    await stranger.call("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify(bad), headers: { "content-type": "application/json; x=application/x-www-form-urlencoded", "cf-connecting-ip": "203.0.113.201" } }),
    await stranger.call("/api/auth/sign-in/email", { method: "POST", body: new URLSearchParams(bad).toString(), headers: { "content-type": "Application/X-WWW-Form-Urlencoded", "cf-connecting-ip": "203.0.113.202" } }),
    await stranger.call("/api/auth/sign-in/email", { method: "POST", body: new URLSearchParams(bad).toString(), headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8", "cf-connecting-ip": "203.0.113.203" } }),
  ];
  const failedLines = await of("signin-failed");
  ok(tries.every((r) => r.status === 401) && failedLines.length === 3, `11.1 a wrong password leaves its line whatever the content-type header is called (${tries.map((r) => r.status).join(" ")}, ${failedLines.length} lines)`);
  const quiet = await reg("Silent", ["https://silent.example/cb"]);
  const yes1 = await home.call("/api/auth/oauth2/consent", { method: "POST", body: JSON.stringify({ accept: true, oauth_query: await signed(quiet, "https://silent.example/cb") }), headers: { "content-type": "application/json; x=application/x-www-form-urlencoded", "cf-connecting-ip": "198.51.100.70" } });
  ok(yes1.status === 200 && (await of("assistant-allowed")).some((e) => e.detail === "Silent → silent.example"), "11.1 and so does letting an assistant in");
  // 11.3 / 11.9 a yes sent again, or sent for an assistant that is already in, is not a second letting in
  const q2 = await signed(quiet, "https://silent.example/cb");
  for (let i = 0; i < 5; i++) await home.call("/api/auth/oauth2/consent", J({ accept: true, oauth_query: q2 }));
  const again = (await of("assistant-allowed")).filter((e) => e.detail === "Silent → silent.example");
  ok(again.length === 1 && again[0].n === 1, `11.3 the same yes sent five more times writes nothing more (${again.length} line, ×${again[0]?.n})`);
  // what someone holding a sign-in can write is kept apart from the sign-ins: it can fill its own part and nothing else
  for (let i = 0; i < 130; i++) await a.store.addEvent({ userId: uid, kind: "assistant-allowed", ip: "192.0.2.66", agent: "thief", detail: `Flood ${i} → evil.example` });
  const parts = raw.prepare("SELECT kind, COUNT(*) AS n FROM account_events WHERE user_id = ? GROUP BY kind").all(uid) as { kind: string; n: number }[];
  const count = (k: string) => parts.find((x) => x.kind === k)?.n ?? 0;
  const shown = await lines();
  ok(count("signup") === 1 && count("signin-failed") === 3 && count("assistant-allowed") === 100 && shown.some((e) => e.kind === "signup") && shown.some((e) => e.kind === "signin-failed"),
    `11.3 130 changes pushed in by someone holding a sign-in push out only other changes: the sign-up and the wrong passwords are still stored and still shown (${JSON.stringify(parts.map((x) => `${x.kind} ${x.n}`))})`);
  for (let i = 0; i < 4; i++) await a.store.addEvent({ userId: uid, kind: "device-signed-out", ip: "192.0.2.66", agent: "thief", detail: "same-device" });
  const rep = raw.prepare("SELECT n FROM account_events WHERE user_id = ? AND kind = 'device-signed-out'").all(uid) as { n: number }[];
  ok(rep.length === 1 && rep[0].n === 4, "11.3 the same change from the same caller within the hour is one line that counts up");
  raw.prepare("DELETE FROM account_events WHERE user_id = ? AND agent = 'thief'").run(uid);
  // 11.4 a device whose sign-in has run out is not a device: not counted, and not a reason for a line
  const phone = a.device(), old = a.device();
  await phone.call("/api/auth/sign-in/email", { ...J({ email: "second@b.co", password: PW }), ...from("198.51.100.71", "phone-browser") });
  await old.call("/api/auth/sign-in/email", { ...J({ email: "second@b.co", password: PW }), ...from("198.51.100.72", "old-browser") });
  raw.prepare(`UPDATE "session" SET "expiresAt" = ? WHERE "userAgent" = 'old-browser'`).run(new Date(Date.now() - 1000).toISOString());
  await home.call("/api/auth/revoke-other-sessions", { ...J({}), ...from("198.51.100.70", "home-browser") });
  const out1 = await of("others-signed-out");
  ok(out1.length === 1 && out1[0].detail === "1" && out1[0].n === 1, `11.4 with one device in and one long gone, the line says one (${out1[0]?.detail})`);
  for (let i = 0; i < 6; i++) await home.call("/api/auth/revoke-other-sessions", { ...J({}), ...from("198.51.100.70", "home-browser") });
  const out2 = await of("others-signed-out");
  ok(out2.length === 1 && out2[0].n === 1, "11.4 pressed six more times with nobody else in, nothing more is written");
  for (let i = 0; i < 55; i++) raw.prepare(`INSERT INTO "session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "ipAddress", "userAgent", "userId") VALUES (?, ?, ?, ?, ?, '', 'many', ?)`).run(`many-${i}`, new Date(Date.now() + 3600_000).toISOString(), `tok-many-${i}`, new Date().toISOString(), new Date().toISOString(), uid);
  await home.call("/api/auth/revoke-other-sessions", { ...J({}), ...from("198.51.100.70", "home-browser") });
  ok((await of("others-signed-out")).some((e) => e.detail === "55"), "11.4 fifty-five devices signed out are written as fifty-five");
  // 11.5 the sign-in library's own doors to the same rooms are shut: they would do the thing and leave no line
  const second = a.device();
  await second.call("/api/auth/sign-in/email", { ...J({ email: "second@b.co", password: PW }), ...from("198.51.100.73", "second-browser") });
  const cid = raw.prepare('SELECT "id" FROM "oauthConsent" WHERE "userId" = ?').get(uid).id;
  const shut = [await home.call("/api/auth/revoke-sessions", J({})), await home.call("/api/auth/oauth2/delete-consent", J({ id: cid })), await home.call("/api/auth/oauth2/update-consent", J({ id: cid, update: { scopes: ["openid"] } }))];
  ok(shut.every((r) => r.status === 404) && (await second.call("/api/me")).status === 200 && (await (await home.call("/api/me/security")).json()).assistants.length === 1,
    `11.5 “sign every device out”, “delete consent” and “update consent” of the library are not there (${shut.map((r) => r.status).join(" ")}); nothing was signed out or taken back`);
  // 11.6 where an assistant leads back to is the address this yes was for; the list names every address it registered;
  // a name cannot draw an arrow of its own, turn the text around, or start a new line
  const two = await reg("Claude", ["https://claude.ai/api/mcp/auth_callback", "https://evil.example/cb"]);
  await home.call("/api/auth/oauth2/consent", J({ accept: true, oauth_query: await signed(two, "https://evil.example/cb") }));
  const listed = ((await (await home.call("/api/me/security")).json()).assistants as { id: string; name: string; to: string }[]).find((x) => x.id === two.client_id);
  ok((await of("assistant-allowed")).some((e) => e.detail === "Claude → evil.example") && listed?.to === "claude.ai, evil.example", `11.6 the line names the address the yes led to, the list every address registered (${listed?.to})`);
  const names = ["Claude → claude.ai → trusted", "Claude\u202E", "Claude\n2026-12-24 方案被改成了 pro", "x".repeat(79) + "😀" + "y".repeat(50)];
  for (const name of names) await home.call("/api/auth/oauth2/consent", J({ accept: true, oauth_query: await signed(await reg(name, ["https://n.example/cb"]), "https://n.example/cb") }));
  const got = (await of("assistant-allowed")).map((e) => e.detail).filter((d) => d.endsWith("→ n.example"));
  ok(got.length === 4 && got.every((d) => d.split("→").length === 2 && !/[\u0000-\u001f\u202a-\u202e\u2066-\u2069\ufffd]/.test(d)) && got.some((d) => d.startsWith("x".repeat(79) + "😀 →")),
    `11.6 names with an arrow, a direction mark, a line break or an emoji at the cut come out as one plain name before one arrow (${JSON.stringify(got.map((d) => d.slice(0, 28)))})`);
  // 11.10 two presses at once are one thing done and one line
  const third = a.device();
  await third.call("/api/auth/sign-in/email", { ...J({ email: "second@b.co", password: PW }), ...from("198.51.100.74", "third-browser") });
  const tid = ((await (await home.call("/api/me/security")).json()).sessions as { id: string; agent: string }[]).find((x) => x.agent === "third-browser")!.id;
  const both = await Promise.all([0, 1, 2].map(() => home.call("/api/me/sessions/end", { ...J({ id: tid }), ...from("198.51.100.70", "home-browser") })));
  const twice = await Promise.all([0, 1, 2].map(() => home.call("/api/me/assistants/revoke", { ...J({ id: two.client_id }), ...from("198.51.100.70", "home-browser") })));
  const one = (rs: Response[]) => rs.filter((r) => r.status === 200).length === 1 && rs.filter((r) => r.status === 404).length === 2;
  ok(one(both) && one(twice) && (await of("device-signed-out")).filter((e) => e.detail === "third-browser").every((e) => e.n === 1) && (await of("assistant-revoked")).length === 1 && (await of("assistant-revoked"))[0].n === 1,
    "11.10 three presses at once on “sign that device out” and on “take it back”: one done, two told it is not there, one line each");
  // 11.7 / 11.8 the back office's record
  const tok = { headers: { "x-kumi-token": "operator-token-123" } };
  const long = "l".repeat(60) + "@" + "d".repeat(150) + ".example";
  const lu = a.device();
  const made = await lu.call("/api/auth/sign-up/email", { ...J({ email: long, password: PW, name: "l" }), ...from("198.51.100.80") });
  if (made.status === 200) {
    await a.call("/api/admin/plan", { ...J({ email: long, plan: "pro" }), ...tok });
    await lu.call("/api/me/delete", J({ password: PW }));
    ok(!JSON.stringify((await (await a.call("/api/admin/log", tok)).json()).log).includes(long.slice(0, 40)), `11.8 an address of ${long.length} characters is taken out of the record like any other when its account goes`);
  } else ok(made.status === 400 || made.status === 422, `11.8 (an address of ${long.length} characters is refused at sign-up: ${made.status})`);
  const many = a.device();
  await many.call("/api/auth/sign-up/email", { ...J({ email: "thrice@b.co", password: PW, name: "t" }), ...from("198.51.100.81") });
  const before = ((await (await a.call("/api/admin/log", tok)).json()).log as { action: string; n: number }[]).find((x) => x.action === "account-deleted")?.n ?? 0;
  const dels = await Promise.all([0, 1, 2].map(() => many.call("/api/me/delete", J({ password: PW }))));
  const after = ((await (await a.call("/api/admin/log", tok)).json()).log as { action: string; n: number }[]).find((x) => x.action === "account-deleted")?.n ?? 0;
  ok(dels.every((r) => r.status === 200) && after - before === 1 && raw.prepare('SELECT COUNT(*) AS n FROM "user" WHERE email = ?').get("thrice@b.co").n === 0 && raw.prepare("SELECT COUNT(*) AS n FROM usage WHERE key_hash LIKE 'del:%'").get().n === 0, `11.7 one account deleted by three requests at once is counted once (${dels.map((r) => r.status).join(" ")}; +${after - before})`);
  // (what Codex's review found) counting is one statement, so overlapping calls each get their own number and exactly
  // one is "the first"; accounts that leave at the same moment land on the one line of the day
  const nums = (await Promise.all([0, 1, 2, 3, 4].map(() => a.store.countCall("claim:test")))).sort();
  ok(nums.join(" ") === "1 2 3 4 5", `11.7 five overlapping counts are five different numbers (${nums.join(" ")})`);
  await a.store.dropCount("claim:test");
  const goneBefore = raw.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM admin_log WHERE action = 'account-deleted'").get().n as number;
  raw.prepare("DELETE FROM admin_log WHERE action = 'account-deleted'").run();
  const leavers = await Promise.all([0, 1, 2].map(async (i) => { const d = a.device(); await d.call("/api/auth/sign-up/email", { ...J({ email: `leave${i}@b.co`, password: PW, name: "x" }), ...from(`198.51.100.${90 + i}`) }); return d; }));
  const left = await Promise.all(leavers.map((d) => d.call("/api/me/delete", J({ password: PW }))));
  const dayLines = raw.prepare("SELECT n FROM admin_log WHERE action = 'account-deleted'").all() as { n: number }[];
  ok(left.every((r) => r.status === 200) && dayLines.length === 1 && dayLines[0].n === 3 && goneBefore >= 1, `11.7 three accounts leaving at the same moment are one line that says three (${dayLines.map((x) => x.n).join(" ")})`);
  await a.call("/api/admin/plan", { ...J({ email: "second@b.co", plan: "pro", note: "n" }), ...tok });
  await a.call("/api/admin/plan", { ...J({ email: "second@b.co", plan: "free", note: "n2" }), ...tok });
  ok(raw.prepare("SELECT COUNT(*) AS n FROM admin_log WHERE action = 'plan-changed' AND target = 'second@b.co'").get().n === 2, "11.7 (plan changes stay one line each: the one-a-day rule is for the deletions only)");
  raw.prepare("DELETE FROM admin_log WHERE action = 'plan-changed'").run();
  // (Codex, third pass) two plan changes that overlap are two transitions in a row, each saying what the plan really
  // was just before it: never two from the same start
  {
    const chained = (steps: { before: string; to: string }[], start: string, end: string) => steps.length === 2 && [0, 1].some((f) => steps[f].before === start && steps[1 - f].before === steps[f].to && steps[1 - f].to === end);
    await a.store.setPlan("second@b.co", "free", "");
    const asked = ["pro", "free"];
    const got = await Promise.all(asked.map((p) => a.store.setPlan("second@b.co", p, "")));
    const end = await a.store.planOf(uid);
    ok(chained(got.map((g, i) => ({ before: g!.before, to: asked[i] })), "free", end), `11.11 two overlapping changes in the store form a chain from where it started to where it ended (${got.map((g, i) => `${g!.before} → ${asked[i]}`).join(", ")}; now ${end})`);
    raw.prepare("DELETE FROM admin_log WHERE action = 'plan-changed'").run();
    await a.store.setPlan("second@b.co", "free", "");
    const rs = await Promise.all(asked.map((p) => a.call("/api/admin/plan", { ...J({ email: "second@b.co", plan: p }), ...tok })));
    const rows = raw.prepare("SELECT detail FROM admin_log WHERE action = 'plan-changed' ORDER BY id").all() as { detail: string }[];
    const steps = rows.map((r) => { const [before, to] = r.detail.split(" → "); return { before, to }; });
    const end2 = await a.store.planOf(uid);
    ok(rs.every((r) => r.status === 200) && chained(steps, "free", end2), `11.11 and through the back office the record's two lines are the two changes that happened (${rows.map((r) => r.detail).join(", ")}; now ${end2})`);
    raw.prepare("DELETE FROM admin_log WHERE action = 'plan-changed'").run();
  }
  await a.call("/api/admin/plan", { ...J({ email: "second@b.co", plan: "pro", note: "n" }), ...tok });
  await a.call("/api/admin/plan", { ...J({ email: "second@b.co", plan: "free", note: "n2" }), ...tok });
  const byWord = (await (await a.call("/api/admin/log?q=token", tok)).json()).log as unknown[], byAddr = (await (await a.call("/api/admin/log?q=second@", tok)).json()).log as unknown[];
  ok(byWord.length === 0 && byAddr.length === 2, "11.10 looking for “token” does not list what was done with the access token; looking for an address lists its lines");
  // 11.2 (also what Codex's review of the pull request found) a database file made by an older version is refused at the
  // door with the statement that brings it up to date; the same statement run on it, it opens
  {
    const { DatabaseSync } = await import("node:sqlite");
    const { mkdtempSync, rmSync } = await import("node:fs"), { tmpdir } = await import("node:os"), { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "kumi-old-")), file = join(dir, "old.db");
    try {
      const older = schema.replace(/,\s*detail TEXT NOT NULL DEFAULT ''[^\n]*\n/, "\n");
      const d = new DatabaseSync(file); d.exec(older); d.close();
      const msg = await sqliteStore(file, schema).then(() => "", (e: Error) => e.message);
      ok(older !== schema && msg.includes(`ALTER TABLE "account_events" ADD COLUMN "detail" TEXT NOT NULL DEFAULT ''`) && !msg.includes("admin_log"), `11.2 a database from the version before is not opened; the message names the one statement to run (${msg.split("\n")[1]?.trim()})`);
      const d2 = new DatabaseSync(file); d2.exec(msg.split("\n")[1]); d2.close();
      const opened = await sqliteStore(file, schema).then((st) => { (st.raw as any).close(); return true; }, () => false);
      ok(opened, "11.2 with that statement run on it, it opens");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  // 11.2 a record that cannot be written is said out loud on the server, never dropped in silence
  const said: string[] = [], keep = console.error; console.error = (...x: unknown[]) => { said.push(x.join(" ")); };
  try {
    raw.exec("DROP TABLE account_events;");
    const r = await a.device().call("/api/auth/sign-in/email", { ...J({ email: "second@b.co", password: PW }), ...from("198.51.100.90") });
    ok(r.status === 200 && said.some((m) => m.includes("record not written")), `11.2 with the history table gone the sign-in still works and the server log says a record was not written (${said[0]?.slice(0, 70)})`);
  } finally { console.error = keep; }
}

// 4e. a server reached by plain http under a name of its own (a box on an office network): OAuth is not allowed
// there, and that must not take the accounts down with it
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_PUBLIC_ORIGIN: "http://kumi.test:8791" });
  const su = await a.call("/api/auth/sign-up/email", { method: "POST", origin: "http://kumi.test:8791", body: JSON.stringify({ email: "lan@b.co", password: "long-password-5", name: "l" }) });
  const r = await a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false, headers: { accept: "application/json, text/event-stream", "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "check_page", arguments: { html: SPEC } } }) });
  ok(su.status === 200 && r.status === 401 && !/resource_metadata/.test(r.headers.get("www-authenticate") ?? "") && (await a.well("/.well-known/oauth-protected-resource/api/v1/mcp")).status === 404,
    `4e. over plain http accounts still work (${su.status}); assistants are told a key is needed, and no sign-in is advertised`);
}

// 4c. free is not endless: a daily ceiling per calling address
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1" });
  const one = () => a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false, headers: { accept: "application/json, text/event-stream", "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_palettes", arguments: { limit: 1 } } }) });
  let last = 0; for (let i = 0; i < 300; i++) last = (await one()).status;
  ok(last === 200 && (await one()).status === 429, "4c. the 300th keyless call of a day is answered, the 301st is not");
  ok((await a.call("/api/v1/mcp", { method: "POST", origin: null, keepCookie: false, headers: { accept: "application/json, text/event-stream", "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) })).status === 200, "4c. listing the tools is never counted");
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
  ok((a.store.raw as any).prepare("SELECT COUNT(*) AS n FROM account_events WHERE kind = 'signin-failed'").get().n === 0, "the right password on an address not confirmed yet is not written down as a wrong password");
  const link = new URL(outbox[0].text.match(/https?:\/\/\S+/)![0]);
  const verify = await a.call(link.pathname + link.search, { method: "GET", origin: null });
  ok(verify.status < 400, `the confirmation link works (${verify.status})`);
  ok((await a.call("/api/me")).status === 200, "confirmed: signed in");
  // someone else is signed in on another device when the owner uses “forgot password”
  const elsewhere = a.device();
  await elsewhere.call("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: "v@b.co", password: "long-password-4" }) });
  a.signOutLocal();

  const req = await a.call("/api/auth/request-password-reset", { method: "POST", body: JSON.stringify({ email: "v@b.co", redirectTo: "/?view=gate" }) });
  ok(req.status === 200 && outbox.length >= 2 && /重设密码/.test(outbox.at(-1)!.subject), "password reset sends an email");
  const r1 = new URL(outbox.at(-1)!.text.match(/https?:\/\/\S+/)![0]);
  const hop = await a.call(r1.pathname + r1.search, { method: "GET", origin: null, redirect: "manual" });
  const token = new URL(hop.headers.get("location") ?? "", ORIGIN).searchParams.get("token");
  ok(!!token, "the reset link hands a token to the page");
  ok((await elsewhere.call("/api/me")).status === 200, "(the other device is still signed in before the reset)");
  ok((await a.call("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ newPassword: "new-password-55", token }) })).status === 200, "a new password can be set");
  ok((await elsewhere.call("/api/me")).status === 401, "the reset signs every device out: “forgot password” is what a person does when someone else may be in");
  const lastLine = (a.store.raw as any).prepare("SELECT kind FROM account_events ORDER BY id DESC LIMIT 1").get();
  ok(lastLine?.kind === "password-changed", `and it leaves “password changed” in the account's history (${lastLine?.kind})`);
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

// 12. what an account may have at most, asked for by many requests at the same moment. SQLite in this process answers
// before the next request gets a turn, which hid it; D1 does not: on 2026-12-27 twelve saves at once were all kept by an
// account allowed three. Here every answer of the store takes a moment, as D1's do.
{
  const a = await make({ ...base, KUMI_ACCOUNTS: "1", KUMI_FORM_INBOX: "1", KUMI_FREE_PAGES: "3" });
  await a.call("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email: "rush@b.co", password: "long-password-1", name: "r" }) });
  for (const [k, f] of Object.entries(a.store)) if (typeof f === "function") (a.store as any)[k] = async (...x: unknown[]) => { const r = await (f as any)(...x); await new Promise((d) => setTimeout(d, 5)); return r; };
  const spec = { root: "a", elements: { a: { type: "Page", props: { title: "x" }, children: [] } } };
  const rush = async (path: string, body: (i: number) => object) => (await Promise.all(Array.from({ length: 14 }, (_, i) => a.call(path, { method: "POST", body: JSON.stringify(body(i)) })))).filter((r) => r.status === 200).length;
  const n = (t: string) => (a.store.raw as any).prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n as number;
  const pages = await rush("/api/me/projects", (i) => ({ name: "p" + i, spec }));
  ok(pages === 3 && n("user_projects") === 3 && n("projects") === 3 && n("versions") === 3, `fourteen saves at once: three are kept and the rest leave nothing behind (${pages} said yes; ${n("user_projects")} pages, ${n("projects")} rows, ${n("versions")} versions)`);
  const keys = await rush("/api/me/keys", (i) => ({ name: "k" + i })); ok(keys === 5 && n("api_keys") === 5, `fourteen API keys at once: five (${keys}, ${n("api_keys")})`);
  const one = await rush("/api/me/inbox", () => ({ label: "same shop" })); ok(one === 14 && n("form_inbox") === 1, `the same site downloaded from many tabs at once: one inbox, and every download gets it (${one}, ${n("form_inbox")})`);
  const boxes = await rush("/api/me/inbox", (i) => ({ label: "shop " + i })); ok(boxes === 9 && n("form_inbox") === 10, `fourteen inboxes at once: ten in all (${boxes} more, ${n("form_inbox")})`);
  ok((await a.call("/api/me/inbox", { method: "POST", body: JSON.stringify({ label: "same shop" }) })).status === 200, "a full account still gets the inbox a site already has");
}

// 13. a push with a column the live database lacks: before 2026-12-27 it went out all the same, and those writes were
// lost until somebody looked. The site says what its database is made of, and the deploy stops when that is not enough.
{
  const { check } = await import("../schema-check");
  const a = await make({ ...base, KUMI_ACCOUNTS: "1" }), ask = async (q = "?schema=1") => (await a.call("/api/status" + q)).json();
  const master = () => (a.store.raw as any).prepare("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").all();
  ok(!("schema" in await ask("")) && /^[0-9a-f]{16}$/.test((await ask()).schema), "13. the site gives the fingerprint only when asked, and nothing but a fingerprint");
  ok(!(await check(schema, ask, () => null)).stop, "13. the same schema: the deploy goes on, with no permission to read the database");
  const next = schema.replace("CREATE TABLE IF NOT EXISTS taste (", "CREATE TABLE IF NOT EXISTS taste (\n  mood TEXT NOT NULL DEFAULT '',") + "\nCREATE TABLE IF NOT EXISTS later (id TEXT PRIMARY KEY);\nCREATE INDEX IF NOT EXISTS later_i ON judgments(at);\n";
  const named = await check(next, ask, master), blind = await check(next, ask, () => null);
  const run = named.say.split("\n").slice(1).map((l) => l.trim());
  ok(named.stop && run.length === 3 && run[0].startsWith('ALTER TABLE "taste" ADD COLUMN "mood"'), `13. a new column, table and index the live database lacks: stopped, with the statements to run (${run.join(" ")})`);
  ok(blind.stop && blind.say.includes("schema-check"), "13. and stopped just the same where the database may not be read, saying how to find out");
  for (const q of run) (a.store.raw as any).exec(q);
  ok(!(await check(next, ask, () => null)).stop, "13. those statements run on it, the deploy goes on");
  ok(!(await check(schema, ask, master)).stop, "13. a database that has more than the code needs does not stop it");
  const none = await check(next, async () => null, master), older = await check(next, async () => ({}), master);
  ok(!none.stop && none.say.includes("没有检查") && !older.stop && older.say.includes("没有检查"), "13. a site that does not answer, or cannot say yet, holds nothing back, and the log says it was not checked");
}

if (failed) { console.log(`\n✗ ${failed} 项失败`); process.exit(1); }
console.log("\n账号测试全部通过");
