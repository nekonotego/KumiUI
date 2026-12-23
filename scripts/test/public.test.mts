/**
 * The public site, walked as its three kinds of people: a visitor, a signed-in account, the operator.
 * Starts its own server set up the way the deployed one is (accounts on, operator token set, open to the network,
 * a stand-in model) on the built app (dist/), with a database of its own that is deleted afterwards.
 *   npm run build && npm run test:public
 * The same walk against a server that is already running, for instance the Workers build under `wrangler dev`
 * (it needs the stand-in model, KUMI_PRESET=mock, and an empty database):
 *   KUMI_WALK_BASE=http://localhost:8796 KUMI_WALK_TOKEN=<its operator token> npm run test:public
 * What it holds: a visitor is never asked for the operator's token and is not offered the operator's rooms; "save to my
 * pages" asks them to sign in right there and the waiting page lands in the account; an account's site is designed
 * through its own door and counted; a download opens "how to put it online"; the operator's view shows the path from
 * sign-up to a kept page.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { findChrome } from "../../src/check/page/node";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const outside = process.env.KUMI_WALK_BASE;
const PORT = 8797, base = outside ?? `http://localhost:${PORT}`, TOKEN = process.env.KUMI_WALK_TOKEN ?? "operator-token-for-the-walk";
const dir = mkdtempSync(join(tmpdir(), "kumi-public-"));
// a server left over from an earlier run would answer with its own accounts: refuse to test against it
if (!outside && await fetch(base + "/api/status").then(() => true, () => false)) { console.log(`✗ something already answers on :${PORT}`); process.exit(1); }
const server = outside ? null : spawn("npx", ["tsx", "server/node.ts"], { stdio: "ignore", detached: true, env: { ...process.env, PORT: String(PORT), KUMI_HOST: "0.0.0.0", KUMI_ACCESS_TOKEN: TOKEN, KUMI_ACCOUNTS: "1",
  BETTER_AUTH_SECRET: "public-walk-secret-0123456789abcdef", KUMI_PUBLIC_ORIGIN: base, KUMI_DB: join(dir, "walk.db"), KUMI_PRESET: "mock", ANTHROPIC_API_KEY: "" } });
// stops the whole group: npx starts the server as its child
const stop = () => { try { if (server) process.kill(-server.pid!); } catch { /* gone */ } try { rmSync(dir, { recursive: true, force: true }); } catch { /* in use */ } };
process.on("exit", stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/status")).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 500)); }

const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
try {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "zh-CN", acceptDownloads: true });
  const page = await ctx.newPage();
  const dialogs: string[] = [], calls: string[] = [], errors: string[] = [];
  let answer: string | null = null; // what the next prompt is answered with (null: dismissed)
  page.on("dialog", async (d) => { dialogs.push(d.message()); if (answer) await d.accept(answer); else await d.dismiss(); });
  page.on("response", (r) => { if (r.url().includes("/api/")) calls.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  page.on("pageerror", (e) => errors.push(e.message));
  const text = async (sel = "#main") => (await page.locator(sel).first().innerText()).replace(/\s+/g, " ");
  const make = async () => {
    await page.goto(base + "/?lang=zh", { waitUntil: "networkidle" });
    const box = page.locator("textarea, input[type=text]").first();
    await box.fill("做一个咖啡店的网站，店名 山茶咖啡，每天 8 点到 18 点，地址 京都市中京区 1-2，电话 075-000-0000");
    await box.press("Enter");
    await page.locator("button:visible", { hasText: "打开这个页面" }).first().click();
    await page.waitForURL(/view=page/); await page.waitForTimeout(1500);
  };

  // 1. a visitor
  await make();
  ok(dialogs.length === 0, `a visitor is never asked for the operator's token (${dialogs.length} prompts)`);
  ok(!calls.some((c) => /^40[13] /.test(c) && !c.endsWith("GET /api/me")), `nothing a visitor's page asks for is refused, apart from "am I signed in" (${[...new Set(calls.filter((c) => /^40[13] /.test(c)))].join(", ") || "none"})`);
  ok(!calls.some((c) => /\/api\/(design|generate|me\/design)$/.test(c)), "a visitor's site is made in the browser: no model is asked");
  await page.locator(".tb-more > summary").click();
  const menu = await text(".tb-pop-back");
  ok(!menu.includes("运营后台") && !menu.includes("审阅") && menu.includes("用法"), "the menu offers a visitor the developer pages, not the operator's rooms");
  await page.keyboard.press("Escape");
  ok(await page.locator(".tb-signin").count() === 1, "the top bar has a way to sign in");
  ok((await text(".k-site")).includes("山茶咖啡"), "the page is made from what they wrote");

  await page.locator("button:visible", { hasText: "编辑这一页" }).first().click();
  await page.waitForURL(/view=edit/); await page.waitForTimeout(800);
  await page.locator(".ed-frame").first().click();
  ok(await page.locator(".ed-frame").count() > 3 && await page.locator("button", { hasText: /让 AI (重排|改这个块)/ }).count() === 0, "the editor opens for a visitor, without “ask AI” controls nobody would answer");
  await page.locator("button:visible", { hasText: "看完成的样子" }).first().click();
  await page.waitForURL(/view=page/);

  // 2. saving asks them to sign in, there; the waiting page lands in the account
  await page.locator("button:visible", { hasText: "存到我的页面" }).first().click();
  await page.waitForURL(/view=projects/); await page.waitForTimeout(600);
  ok((await text()).includes("还没有存下来") && await page.locator("form.gt-acct").count() === 1, "“save to my pages” shows the sign-in form and says the page is waiting");
  ok(!calls.some((c) => c.includes("/api/projects")) && await page.evaluate(() => Object.keys(localStorage).filter((k) => /project/i.test(k)).length) === 0, "nothing was “saved” into the browser meanwhile");
  await page.locator("button", { hasText: "还没有账号？注册" }).click();
  await page.locator("form.gt-acct input[type=email]").fill("walker@example.com");
  await page.locator("form.gt-acct input[type=password]").fill("a-long-password-1");
  await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/me/projects") && r.request().method() === "POST"), page.locator("form.gt-acct button[type=submit]").click()]);
  await page.waitForTimeout(800);
  const mine = await (await ctx.request.get(base + "/api/me/projects")).json();
  ok(mine.length === 1 && mine[0].name === "山茶咖啡", `after signing up, the page is in the account (${JSON.stringify(mine.map((x: { name: string }) => x.name))})`);
  await page.reload({ waitUntil: "networkidle" });
  ok((await text()).includes("山茶咖啡") && (await text(".pj-acct")).includes("存了 1 个页面（最多 3 个）"), "after a reload it is listed, with the account's count");
  ok(await page.locator(".tb-signin").count() === 0, "signed in: the sign-in entry is gone");

  // 3. a signed-in account: the model designs its site through the account's own door, and it is counted
  calls.length = 0;
  await make();
  await page.waitForTimeout(1500);
  ok(calls.includes("200 POST /api/me/design") && !calls.some((c) => c.endsWith(" /api/design")), `an account's site goes to the model through /api/me/design (${calls.filter((c) => c.includes("design")).join(", ") || "no call"})`);
  const me = await (await ctx.request.get(base + "/api/me")).json();
  ok(me.designs?.used === 1, `and counts against today's designs (${JSON.stringify(me.designs)})`);
  ok(dialogs.length === 0, "still no prompt");

  // 4. download: a file, and the next step opens beside the button
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("button", { hasText: "下载网页文件" }).click()]);
  const file = readFileSync((await dl.path())!, "utf8");
  ok(/^<!doctype html>/i.test(file) && file.includes("山茶咖啡"), `the site downloads as one file (${Math.round(file.length / 1024)} KB)`);
  ok(await page.locator("details.tb-online").first().evaluate((d) => (d as HTMLDetailsElement).open), "“how to put it online” opens after the download");

  // 4e. a link can bring the request (?ask=…, what the remote tool make_page hands out): the front door starts from
  // it as if it had been typed, and a sentence with an address in it is left for the person to send
  {
    const c2 = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "en-US" });
    const p2 = await c2.newPage();
    const said = "做一个咖啡店的网站，店名 山茶咖啡，每天 8 点到 18 点";
    await p2.goto(base + "/?lang=en&ask=" + encodeURIComponent(said), { waitUntil: "networkidle" });
    await p2.waitForSelector(".start-heard");
    ok((await p2.locator("#start-in").inputValue()) === said && (await p2.locator(".start-heard").innerText()).includes("山茶咖啡") && !new URL(p2.url()).searchParams.has("ask"), "a request in the address fills the box, is read like a typed one, and leaves the address clean");
    await c2.close();
    // facts the assistant was told come along as the fields the person would fill in; anything else in the link is dropped
    const c4 = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "en-US" });
    const p4 = await c4.newPage();
    await p4.goto(base + "/?lang=en&ask=" + encodeURIComponent("A website for my bakery") + "&facts=" + encodeURIComponent(JSON.stringify({ name: "Kogane Pan", address: "1-2 Nakagyo, Kyoto", offers: ["Croissant 280 yen"], link: "https://evil.example", images: [{ src: "https://evil.example/x.png", alt: "x" }] })), { waitUntil: "networkidle" });
    await p4.waitForSelector(".start-heard");
    const heard = await p4.locator(".start").innerText(), all = await p4.content();
    ok(heard.includes("Kogane Pan") && heard.includes("1-2 Nakagyo, Kyoto") && !all.includes("evil.example") && !/[?&]facts=/.test(p4.url()), "facts in the link fill the name and the address; a button link and pictures in it are dropped");
    await c4.close();
    // a new visitor (the tab above still remembers what it was asked)
    const c3 = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "en-US" });
    const p3 = await c3.newPage();
    await p3.goto(base + "/?lang=en&ask=" + encodeURIComponent("check https://example.com please"), { waitUntil: "networkidle" });
    await p3.waitForFunction(() => (document.querySelector("#start-in") as HTMLTextAreaElement | null)?.value.includes("example.com"));
    ok((await p3.locator(".start-heard").count()) === 0 && !new URL(p3.url()).searchParams.has("view"), "a request with an address in it is only put in the box: nothing is checked until the person sends it");
    await c3.close();
  }

  // 4f. an assistant asks for a person's account: the browser's part of the walk (the server's part is test:accounts 4d).
  // The assistant's address answers nowhere, so its page is stood in for; what matters is what the browser is sent there with.
  {
    const BACK = "http://127.0.0.1:9/callback";
    const reg = await (await fetch(base + "/api/auth/oauth2/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "Walk Assistant", application_type: "native", redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json();
    const ask = (state: string) => base + "/api/auth/oauth2/authorize?" + new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: BACK, code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", code_challenge_method: "S256", state, scope: "openid profile offline_access", resource: base + "/api/v1/mcp" });
    const c5 = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "zh-CN" });
    const p5 = await c5.newPage();
    await p5.route("http://127.0.0.1:9/**", (r) => r.fulfill({ status: 200, contentType: "text/plain", body: "back at the assistant" }));
    await p5.goto(ask("first"), { waitUntil: "networkidle" });
    await p5.waitForSelector("main.og form.gt-acct");
    const front = await p5.locator("main.og").innerText();
    ok(new URL(p5.url()).pathname === "/sign-in" && front.includes("Walk Assistant") && front.includes("127.0.0.1:9") && (await p5.locator(".tb").count()) === 0, "an assistant's request opens a sign-in page that names the assistant and the address it leads back to, and nothing of the app");
    await p5.locator("button", { hasText: "还没有账号？注册" }).click();
    await p5.locator("form.gt-acct input[type=email]").fill("asked@example.com");
    await p5.locator("form.gt-acct input[type=password]").fill("a-long-password-2");
    await Promise.all([p5.waitForURL((u) => u.pathname === "/consent"), p5.locator("form.gt-acct button[type=submit]").click()]);
    await p5.waitForSelector(".og-actions");
    const asks = await p5.locator("main.og").innerText(), btns = p5.locator(".og-actions button");
    ok(asks.includes("它不能") && asks.includes("asked@example.com") && (await btns.count()) === 2 && (await btns.nth(0).getAttribute("class")) === (await btns.nth(1).getAttribute("class")), "once signed in, the person is asked yes or no: what it may do, what it may not, which account, and two buttons of the same weight");
    await Promise.all([p5.waitForURL((u) => u.host === "127.0.0.1:9"), btns.filter({ hasText: "不同意" }).click()]);
    const no = new URL(p5.url());
    ok(no.searchParams.get("error") === "access_denied" && !no.searchParams.has("code") && no.searchParams.get("state") === "first", "“do not agree” sends the browser back with a refusal and no code");
    await p5.goto(ask("second"), { waitUntil: "networkidle" });
    await p5.waitForSelector(".og-actions");
    await Promise.all([p5.waitForURL((u) => u.host === "127.0.0.1:9"), p5.locator(".og-actions button", { hasText: /^同意$/ }).click()]);
    const yes = new URL(p5.url());
    ok(!!yes.searchParams.get("code") && yes.searchParams.get("state") === "second" && !yes.searchParams.has("error"), "“agree” sends the browser back with a code for the assistant to exchange");
    await c5.close();
  }

  // 5. pricing promises the server's numbers
  await page.goto(base + "/?lang=zh&view=pricing", { waitUntil: "networkidle" });
  const pr = await text();
  ok(pr.includes("存 3 个页面") && pr.includes("每天 3 次") && pr.includes("存 200 个页面") && pr.includes("不用注册"), "the pricing page shows what needs no account and the limits the server enforces");

  // 6. the operator: the token is asked for only where the operator goes, and the view shows the path
  await page.goto(base + "/?lang=zh&view=ops", { waitUntil: "networkidle" });
  ok(dialogs.length === 0 && (await text()).includes("需要访问口令"), "the operator view says it needs the token and waits to be asked");
  answer = TOKEN;
  await page.locator("button", { hasText: "输入口令" }).click();
  await page.waitForTimeout(800);
  const ops = await text(".op-stats");
  ok(/账号 1/.test(ops) && /存了页面的账号 1/.test(ops) && /存着的页面 1/.test(ops), `with the token: accounts, accounts that kept a page, pages kept (${ops.slice(0, 80)})`);
  ok((await text(".op")).includes("新注册") && (await text(".op")).includes("AI 设计次数"), "and sign-ups and AI designs by day");
  await page.locator(".tb-more > summary").click();
  ok((await text(".tb-pop-back")).includes("运营后台"), "the operator's menu has the operator's rooms");
  ok(errors.length === 0, `no page errors (${errors.slice(0, 2).join(" | ") || "0"})`);
} finally { await b.close(); stop(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ public");
process.exit(0);
