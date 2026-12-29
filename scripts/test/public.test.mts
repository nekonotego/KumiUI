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
import { DatabaseSync } from "node:sqlite";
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

  // 1b. before it is known whose pages these are, nothing is claimed and nothing can be pressed that would act on a guess
  // (until 2026-12-26 a visitor's "My pages" first showed an empty list and a "save" that saved into the browser, and a
  // signed-in person's check page first showed the sign-in form). The account's answers are held back to look at that moment.
  const early = async (view: string, slow: string[], who = page) => {
    for (const s of slow) await who.route("**" + s, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue().catch(() => {}); });
    await who.goto(base + "/?lang=zh&view=" + view, { waitUntil: "commit" });
    const seen: string[] = [], t0 = Date.now();
    // nothing swallowed: a look that fails must fail the test, not read as "nothing seen"
    await who.locator(".pj, .gt").first().waitFor();
    while (Date.now() - t0 < 4500) { const x = await who.evaluate((l) => Object.entries(l).filter(([k, q]) => { const [css, words] = q as [string, string]; return [...document.querySelectorAll<HTMLElement>(css)].some((e) => k && (!words || e.innerText.includes(words))); }).map(([k]) => k).join("+") || "none",
      { save: [".pj-new button", "存起来"], empty: [".pj-empty", "还没有保存"], signin: ["form.gt-acct", ""], check: [".gt-ways", ""], account: [".gt-acctbar", ""], reading: [".pj [role=status], .gt [role=status]", "正在读取"] }); if (x !== seen.at(-1)) seen.push(x); await who.waitForTimeout(40); }
    for (const s of slow) await who.unroute("**" + s);
    return seen.join(" → ");
  };
  { const mineV = await early("projects", ["/api/status"]), gateV = await early("gate", ["/api/status"]);
    ok(mineV === "reading → signin" && gateV === "reading → signin", `a visitor's My pages and check page go from "reading" to the sign-in form with nothing else in between (${mineV} | ${gateV})`); }
  await make();

  // 2. saving asks them to sign in, there; the waiting page lands in the account
  await page.locator("button:visible", { hasText: "存到我的页面" }).first().click();
  await page.waitForURL(/view=projects/); await page.waitForTimeout(600);
  ok((await text()).includes("还没有存下来") && await page.locator("form.gt-acct").count() === 1, "“save to my pages” shows the sign-in form and says the page is waiting");
  ok(!calls.some((c) => c.includes("/api/projects")) && await page.evaluate(() => Object.keys(localStorage).filter((k) => /project/i.test(k)).length) === 0, "nothing was “saved” into the browser meanwhile");
  await page.locator("button", { hasText: "还没有账号？注册" }).click();
  await page.locator("form.gt-acct input[type=email]").fill("walker@example.com");
  // a new password is typed twice, and two that differ go nowhere
  await page.locator("form.gt-acct input[type=password]").nth(0).fill("a-long-password-1");
  await page.locator("form.gt-acct input[type=password]").nth(1).fill("a-long-pasword-1");
  calls.length = 0;
  await page.locator("form.gt-acct button[type=submit]").click(); await page.waitForTimeout(400);
  ok((await text()).includes("两次输入的密码不一样") && !calls.some((c) => c.includes("/api/auth/sign-up")), "signing up with two passwords that differ says so and sends nothing");
  await page.locator("form.gt-acct input[type=password]").nth(1).fill("a-long-password-1");
  await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/me/projects") && r.request().method() === "POST"), page.locator("form.gt-acct button[type=submit]").click()]);
  await page.waitForTimeout(800);
  const mine = await (await ctx.request.get(base + "/api/me/projects")).json();
  ok(mine.length === 1 && mine[0].name === "山茶咖啡", `after signing up, the page is in the account (${JSON.stringify(mine.map((x: { name: string }) => x.name))})`);
  await page.reload({ waitUntil: "networkidle" });
  ok((await text()).includes("山茶咖啡") && (await text(".pj-acct")).includes("存了 1 个页面（最多 3 个）"), "after a reload it is listed, with the account's count");
  ok(await page.locator(".tb-signin").count() === 0, "signed in: the sign-in entry is gone");

  // 2b. the same moment for someone signed in: the sign-in form is never shown to them, and the list is not called empty
  { const mineA = await early("projects", ["/api/me", "/api/me/projects"]), gateA = await early("gate", ["/api/me"]);
    ok(!/signin|empty/.test(mineA) && mineA.startsWith("reading") && mineA.endsWith("save+account"), `an account's My pages never shows a sign-in form or "nothing saved yet" while it is being read (${mineA})`);
    ok(gateA === "reading → check+account", `an account's check page never shows the sign-in form first (${gateA})`);
    await page.route("**/api/me/projects", (r) => r.abort("internetdisconnected"));
    await page.goto(base + "/?lang=zh&view=projects", { waitUntil: "networkidle" }); await page.waitForTimeout(500);
    const t = await text(); ok(t.includes("连不上服务器") && !t.includes("这里还没有保存的页面"), "a list that could not be read is not called empty");
    await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    const badL = await page.evaluate(async () => (await (window as any).axe.run(document.querySelector(".pj"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag22aa"] } })).violations.map((v: any) => v.id));
    ok(badL.length === 0, `and saying so leaves the list whole for a screen reader (${badL.join(", ") || "0"})`);
    await page.unroute("**/api/me/projects"); }

  // 3. a signed-in account: the model designs its site through the account's own door, and it is counted
  calls.length = 0;
  // the model takes several seconds on the live site (6 and 9 measured): held back here for longer than a notice
  // lasts, to see what the person is told while it works and when it ends
  const notice = () => page.evaluate(() => { const el = document.getElementById("pg-toast")!; return { on: el.dataset.on === "1" && getComputedStyle(el).opacity !== "0", text: el.textContent ?? "" }; });
  const pack = () => page.evaluate(() => document.querySelector(".k-site")?.getAttribute("data-kstyle") ?? "");
  await page.route("**/api/me/design", async (route) => { await new Promise((r) => setTimeout(r, 6000)); await route.continue(); });
  const answered = page.waitForResponse((r) => r.url().endsWith("/api/me/design"));
  await make();
  const before = await pack();
  await page.waitForTimeout(3800);   // well past the 4.2 seconds an ordinary notice lasts, counted from when it was shown
  const waiting = await notice();
  ok(waiting.on && waiting.text.includes("AI 正在设计这一页") && !!before, `while the model is still at it, the notice that says so is still up (${JSON.stringify(waiting)})`);
  const designed = await (await answered).text();   // the real answer, played back below so those checks do not spend the day's designs
  await page.waitForTimeout(600);
  const done = await notice();
  ok(done.on && done.text.includes("AI 设计好了") && (await pack()) !== "", `when the design arrives the notice says it has been put on (${done.text}; ${before} → ${await pack()})`);
  await page.waitForTimeout(5200);
  const gone = await notice();
  ok(!gone.on && gone.text === "", `a few seconds later the notice is gone, and its words with it: nothing on the page still says “AI is designing” (${JSON.stringify(gone)})`);
  await page.unroute("**/api/me/design");
  ok(calls.includes("200 POST /api/me/design") && !calls.some((c) => c.endsWith(" /api/design")), `an account's site goes to the model through /api/me/design (${calls.filter((c) => c.includes("design")).join(", ") || "no call"})`);
  // a design that does not come: the person is told that too, and what the page they see is
  await page.route("**/api/me/design", async (route) => { await new Promise((r) => setTimeout(r, 5000)); await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ path: "rules (design failed)", log: ["x"], spec: null, plan: null, model: "x" }) }); });
  const refused = page.waitForResponse((r) => r.url().endsWith("/api/me/design"));
  await make();
  const kept = await pack();
  await refused; await page.waitForTimeout(600);
  const failed = await notice();
  ok(failed.on && failed.text.includes("没有设计出来") && failed.text.includes("按你的行业配的") && (await pack()) === kept && kept !== "", `when no design comes, the notice says so and the page stays the one dressed for the trade (${failed.text})`);
  await page.unroute("**/api/me/design");
  // What the person changes while the model works is theirs: the design, made from what they first gave, is not put
  // over it. (Before 2026-12-25 it was: a name retyped in the editor during those seconds went back to the old one.)
  const slow = async () => { await page.unroute("**/api/me/design").catch(() => undefined); await page.route("**/api/me/design", async (route) => { await new Promise((r) => setTimeout(r, 4500)); await route.fulfill({ status: 200, contentType: "application/json", body: designed }); });
    const arrives = page.waitForResponse((r) => r.url().endsWith("/api/me/design")); await make(); return { arrives }; };   // wrapped: returning the promise itself would wait for it
  const name = () => page.evaluate(() => document.querySelector(".k-site h1")?.textContent ?? "");
  // (d) another page asked for meanwhile: the answer is for a page that is gone. It touches nothing, and nothing goes on
  // saying that a design is on its way
  let got = await slow();
  const cmd = page.locator(".tb-cmd input");
  await cmd.fill("电商订单后台"); await cmd.press("Enter"); await page.waitForTimeout(500);
  const other = await page.evaluate(() => ({ site: !!document.querySelector(".k-site"), head: document.querySelector("#pg-toast")?.textContent ?? "", h: (document.querySelector("main h1, .pg-preview h1, h1")?.textContent ?? "").slice(0, 20) }));
  await got.arrives; await page.waitForTimeout(600);
  const after = await page.evaluate(() => ({ site: !!document.querySelector(".k-site"), h: (document.querySelector("main h1, .pg-preview h1, h1")?.textContent ?? "").slice(0, 20) }));
  const quiet = await notice();
  ok(!other.site && !after.site && after.h === other.h && !other.head.includes("正在设计") && !quiet.text.includes("换上") && !quiet.text.includes("正在设计"), `another page asked for meanwhile is left alone when the first design arrives, and no notice still says a design is coming (${after.h}; “${quiet.text}”)`);
  // (a) another style chosen by hand
  got = await slow();
  await page.locator(".tb-style select").first().selectOption("washi");
  await got.arrives; await page.waitForTimeout(600);
  const a1 = await notice();
  ok((await pack()) === "washi" && a1.on && a1.text.includes("没有换上") && /它选的风格是“.+”/.test(a1.text) && a1.text.includes("“风格”里选") && a1.text.includes("次数用了一次"), `a style the person chose while the model worked stays; the notice says the design was not put on, what it picked, where to choose it, and that it counted (${a1.text})`);
  // (b) a word changed in the editor
  got = await slow();
  await page.locator("button:visible", { hasText: "编辑这一页" }).first().click();
  await page.waitForTimeout(600);
  await page.locator(".k-site h1").first().click();
  await page.waitForTimeout(300);
  const fields = page.locator("input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea");
  for (let i = 0; i < await fields.count(); i++) if ((await fields.nth(i).inputValue()) === "山茶咖啡") { await fields.nth(i).fill("山茶咖啡 本店"); await fields.nth(i).blur(); break; }
  const typed = await name();
  await got.arrives; await page.waitForTimeout(600);
  ok(typed === "山茶咖啡 本店" && (await name()) === "山茶咖啡 本店" && (await notice()).text.includes("没有换上"), `a name retyped in the editor while the model worked is still there when the design arrives (${await name()})`);
  // (c) a complaint about the look, answered while the model worked
  got = await slow();
  await cmd.fill("太土了"); await cmd.press("Enter"); await page.waitForTimeout(300);
  const lookThen = await page.evaluate(() => document.querySelector(".k-site")?.getAttribute("data-kstyle") + "|" + getComputedStyle(document.querySelector(".k-site")!).fontFamily.slice(0, 24));
  await got.arrives; await page.waitForTimeout(600);
  ok((await page.evaluate(() => document.querySelector(".k-site")?.getAttribute("data-kstyle") + "|" + getComputedStyle(document.querySelector(".k-site")!).fontFamily.slice(0, 24))) === lookThen && (await notice()).text.includes("没有换上"), `a look changed on the person's word (“太土了”) while the model worked is not undone by the design (${lookThen})`);
  await page.unroute("**/api/me/design");
  const me = await (await ctx.request.get(base + "/api/me")).json();
  ok(me.designs?.used === 1, `and counts against today's designs (${JSON.stringify(me.designs)})`);
  ok(dialogs.length === 0, "still no prompt");

  // 3a. the app is opened while the server cannot be reached. Until 2026-12-26 that was taken for "there is no server":
  // the whole tab became the demo, a save went into this browser and said it was kept, and a visitor was offered the
  // operator's rooms. Making a page needs no server and goes on; whatever does need one says so and can ask again.
  for (const how of ["gone", "502"] as const) {
    const c = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "zh-CN" }), p = await c.newPage(), words = how === "gone" ? "连不上服务器" : "服务器没有回应";
    const main = async () => (await p.locator("#main").first().innerText()).replace(/\s+/g, " ");
    const cut = () => p.route("**/api/**", (r) => how === "gone" ? r.abort("internetdisconnected") : r.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad gateway</h1>" }));
    await cut(); await p.goto(base + "/?lang=zh", { waitUntil: "networkidle" });
    const box = p.locator("textarea").first(); await box.fill("给山茶咖啡做个官网"); await box.press("Enter");
    await p.locator("button:visible", { hasText: "打开这个页面" }).first().click(); await p.waitForURL(/view=page/); await p.waitForTimeout(800);
    ok((await p.locator(".k-site").first().innerText()).includes("山茶咖啡"), `opened with ${how === "gone" ? "no connection" : "a server in trouble"}: a page is still made`);
    await p.locator(".tb-more > summary").click(); const rooms = await p.locator(".tb-pop-back").innerText(); await p.keyboard.press("Escape");
    ok(!rooms.includes("运营后台") && !rooms.includes("审阅"), "and the operator's rooms are not offered to whoever this is");
    await p.locator(".tb nav button", { hasText: "我的页面" }).first().click(); await p.waitForTimeout(700);
    const mine = await main(), again = p.locator(".gt-asking button");
    ok(mine.includes(words) && !mine.includes("存起来") && !mine.includes("浏览器里") && mine.includes("下载备份"), `My pages says so and offers no save that would land in this browser (${mine.slice(0, 80)})`);
    await again.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(600);
    ok((await main()).includes(words) && await again.evaluate((e) => e === document.activeElement), "asked again in vain: it says so again, and the button keeps its place");
    await p.unroute("**/api/**"); await again.click(); await p.locator("form.gt-acct").waitFor({ timeout: 5000 }).catch(() => {});
    ok(await p.locator("form.gt-acct").count() === 1 && await p.evaluate(() => !Object.keys(localStorage).some((k) => /project/i.test(k))), "the server is back: one press brings the sign-in form, without a reload, and nothing was left in this browser");
    await cut();
    await p.goto(base + "/?lang=zh&view=gate", { waitUntil: "networkidle" }); await p.waitForTimeout(400); const gate = await main();
    await p.goto(base + "/?lang=zh&view=pricing", { waitUntil: "networkidle" }); await p.waitForTimeout(400); const price = await main();
    await p.goto(base + "/?lang=zh&view=ops", { waitUntil: "networkidle" }); await p.waitForTimeout(400); const ops = await main();
    ok(gate.includes(words) && await p.locator(".gt-ways").count() === 0, `the check page says it too (${gate.slice(0, 60)})`);
    ok(price.includes("不用注册") && !/每天 \d+ 次/.test(price), "the price page names no number nobody gave it");
    ok(ops.includes(words) && !ops.includes("演示版"), `the back office does not call it a demo (${ops.slice(0, 120)})`);
    await c.close();
  }
  { // signed in, opened with no connection: not taken for signed out, and the pages come by themselves when it is back
    await page.route("**/api/**", (r) => r.abort("internetdisconnected"));
    await page.goto(base + "/?lang=zh&view=projects", { waitUntil: "networkidle" }); await page.waitForTimeout(500);
    const t = await text(), form = await page.locator("form.gt-acct").count();
    await page.unroute("**/api/**");
    await page.route("**/api/me", (r) => r.abort("internetdisconnected")); await page.locator(".gt-asking button").click(); await page.waitForTimeout(500);
    const half = await page.locator("form.gt-acct").count() + await page.locator(".pj-new .k-btn.primary").count(); // the server answered, but not who this is
    await page.unroute("**/api/me"); await page.evaluate(() => { window.dispatchEvent(new Event("online")); }); await page.locator(".gt-acctbar").waitFor({ timeout: 5000 }).catch(() => {});
    ok(t.includes("连不上服务器") && form === 0 && half === 0 && await page.locator(".gt-acctbar").isVisible(), `an account opening with no connection is not shown the sign-in form, and is there again once it is back (${t.slice(0, 60)})`);
  }
  { // a place that really has no server answers, with a 404 or its own page: that is still the demo
    const c = await b.newContext({ locale: "zh-CN" }), p = await c.newPage();
    await p.route("**/api/**", (r) => r.fulfill({ status: 404, contentType: "text/html", body: "<h1>Not found</h1>" }));
    await p.goto(base + "/?lang=zh&view=projects", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    const t = (await p.locator("#main").innerText()).replace(/\s+/g, " "); ok(t.includes("存起来") && await p.locator("form.gt-acct").count() === 0 && await p.locator(".pj-new").count() === 0, `a plain file host is still the copy that keeps pages in this browser (${t.slice(0, 80)})`);
    await c.close();
  }

  // 3b. the connection drops. Before 2026-12-26 one lost call turned the whole tab into the demo without a server: the
  // person read "demo mode does not support /api/me/design", every later save failed until a reload, and an account whose
  // details could not be read was taken for signed out, so its pages went into the browser instead
  {
    const cut = (how: "gone" | "502" = "gone") => page.route("**/api/**", (r) => how === "gone" ? r.abort("internetdisconnected") : r.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad gateway</h1>" }));
    const back = () => page.unroute("**/api/**");
    const saved = async () => (await (await ctx.request.get(base + "/api/me/projects")).json()) as { id: string }[];
    const had = (await saved()).map((x) => x.id);
    const keep = page.locator(".pj-new .k-btn.primary", { hasText: "存起来" });
    await page.route("**/api/me/design", (r) => r.abort("internetdisconnected"));
    await make(); await page.waitForTimeout(500);
    const drop = (await notice()).text;
    ok(drop.includes("连不上服务器") && drop.includes("按你的行业配的") && !drop.includes("演示模式"), `the connection drops while the model works: the notice says so in plain words (${drop})`);
    await page.unroute("**/api/me/design");
    await page.locator(".tb nav button", { hasText: "我的页面" }).first().click();
    await keep.waitFor(); await keep.click(); await page.waitForTimeout(1200);
    ok((await saved()).length === had.length + 1, `the connection is back: the page is saved to the account without a reload (${(await notice()).text})`);
    for (const how of ["gone", "502"] as const) {
      await cut(how); await keep.click(); await page.waitForTimeout(700);
      const said = (await notice()).text;
      ok(said.includes(how === "gone" ? "连不上服务器" : "服务器没有回应") && (await saved()).length === had.length + 1 && await page.locator(".gt-acctbar").isVisible(), `saving with ${how === "gone" ? "no connection" : "a server in trouble"} says it was not saved, and the account is still there (${said})`);
      await back();
    }
    await page.locator(".gt-acctbar button", { hasText: "账号和安全" }).click();
    await page.locator(".gt-safe li").first().waitFor();
    await cut();
    const pw = page.locator(".gt-safe form").first().locator("input");
    await pw.nth(0).fill("not-checked-by-anyone"); await pw.nth(1).fill("another-long-one-1"); await pw.nth(2).fill("another-long-one-1");
    await page.locator(".gt-safe form").first().locator("button").click(); await page.waitForTimeout(400);
    const why = await page.locator(".gt-safe .gt-err").allInnerTexts();
    ok(why.length === 1 && why[0].includes("连不上服务器"), `a password that nobody could check is not called wrong (${why.join(" | ")})`);
    await page.locator(".gt-acctbar button", { hasText: "退出登录" }).click(); await page.waitForTimeout(500);
    const out = await page.locator(".gt-acctbar > .gt-err").allInnerTexts();
    ok(out.length === 1 && out[0].includes("还没有退出登录") && await page.locator(".gt-acctbar").isVisible(), `signing out without a connection says it has not happened (${out.join(" | ")})`);
    await back();
    await keep.click(); await page.waitForTimeout(1200);
    ok((await saved()).length === had.length + 2 && !(await page.evaluate(() => localStorage.getItem("kumi.demo.projects"))), "after all that the account is still where pages are saved, and nothing went into the browser");
    await page.goto(base + "/?lang=zh&view=gate", { waitUntil: "networkidle" });
    await cut();
    await page.locator(".gt-form input[type=url]").fill("https://example.com");
    await page.locator(".gt-form button.primary").first().click(); await page.waitForTimeout(500);
    const gate = (await page.locator(".gt .gt-err").allInnerTexts()).join(" ");
    ok(gate.includes("连不上服务器") && !gate.includes("npm run server"), `checking a page without a connection does not claim this site has no checking server (${gate.slice(0, 60)})`);
    await back();
    for (const x of await saved()) if (!had.includes(x.id)) await ctx.request.delete(base + "/api/me/projects/" + x.id);
    await page.goto(base + "/?lang=zh&view=page", { waitUntil: "networkidle" });
  }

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
    ok((await p2.locator(".start-back > span").innerText()) === said && (await p2.locator(".start-heard").innerText()).includes("山茶咖啡") && !new URL(p2.url()).searchParams.has("ask"), "a request in the address is read like a typed one, and leaves the address clean");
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
    await p5.locator("form.gt-acct input[type=password]").nth(0).fill("a-long-password-2");
    await p5.locator("form.gt-acct input[type=password]").nth(1).fill("a-long-password-2");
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

    // 4f2. somebody else signs in to this browser in another tab while the question is on screen, and this tab sleeps
    // through it. The yes was meant for the account shown: it must not be given in the other one's name.
    {
      const c = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "zh-CN" }), H = { origin: base };
      await c.addInitScript(() => { (window as any).BroadcastChannel = undefined; });
      const enter = async (email: string, up = false) => { const r = await c.request.post(base + `/api/auth/sign-${up ? "up" : "in"}/email`, { headers: H, data: { email, password: "a-long-password-2", ...(up ? { name: email.split("@")[0] } : {}) } }); if (!r.ok()) throw new Error(`${email}: ${r.status()} ${await r.text()}`); };
      const lets = async () => ((await (await c.request.get(base + "/api/me/security")).json()).assistants as { name: string }[]).map((x) => x.name);
      await enter("moved-in@example.com", true); await enter("first-in@example.com", true);
      const p = await c.newPage(); await p.route("http://127.0.0.1:9/**", (r) => r.fulfill({ status: 200, contentType: "text/plain", body: "back at the assistant" }));
      // a second assistant, which neither of them has let in yet
      const reg2 = await (await fetch(base + "/api/auth/oauth2/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "Second Assistant", application_type: "native", redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json();
      await p.goto(ask("third").replace(reg.client_id, reg2.client_id), { waitUntil: "networkidle" }); await p.waitForSelector(".og-actions");
      const shown = await p.locator("main.og").innerText();
      await enter("moved-in@example.com");
      const yesBtn = p.locator(".og-actions button", { hasText: /^同意$/ });
      await yesBtn.click(); await p.waitForTimeout(1500);
      const gave = await lets(), here = new URL(p.url()), now = here.pathname === "/consent" ? await p.locator("main.og").innerText() : "gone back to the assistant";
      ok(shown.includes("first-in@example.com") && gave.length === 0 && now.includes("现在登录的是 moved-in@example.com") && now.includes("当前账号：moved-in@example.com"), `a yes pressed for the account shown is not given in the name of the one signed in since: nothing is allowed, and the page says who is in now (${gave.join() || "nobody let in"}; ${now.split("\n").filter((x) => x.includes("moved-in")).join(" | ") || now})`);
      if (here.pathname === "/consent") { await Promise.all([p.waitForURL((u) => u.host === "127.0.0.1:9"), yesBtn.click()]); ok(!!new URL(p.url()).searchParams.get("code") && (await lets()).join() === "Second Assistant", "told so, the next yes is meant, and is that account's own"); }
      // the same tab, signing out: it means the account it shows
      await enter("first-in@example.com"); await p.goto(base + "/?lang=zh&view=projects", { waitUntil: "networkidle" }); await p.locator(".gt-acctbar").waitFor();
      await enter("moved-in@example.com"); await p.locator(".gt-acctbar button", { hasText: "退出登录" }).click(); await p.waitForTimeout(1200);
      const still = (await (await c.request.get(base + "/api/me")).json()).user?.email, bar = await p.locator(".gt-acctbar [role=status]").innerText().catch(() => "no account bar"), notice = await p.evaluate(() => document.getElementById("pg-toast")?.textContent ?? "");
      ok(still === "moved-in@example.com" && bar.includes("moved-in@example.com") && notice.includes("现在登录的是 moved-in@example.com"), `signing out means the account shown: the one signed in since stays in, and is named (${still}; ${bar.split(" ")[0]}; ${notice})`);
      if (!outside) { const d = new DatabaseSync(join(dir, "walk.db"), { timeout: 5000 }); d.exec("DELETE FROM rateLimit");
        for (const { id } of d.prepare("SELECT id FROM user WHERE email IN ('first-in@example.com', 'moved-in@example.com')").all() as { id: string }[]) { d.prepare("DELETE FROM account_events WHERE user_id = ?").run(id); d.prepare("DELETE FROM session WHERE userId = ?").run(id); d.prepare("DELETE FROM user WHERE id = ?").run(id); } // the back office is looked at below with one account in it
        d.close(); } // signed in more often here than a person does in a minute; the walk goes on signing in below
      await c.close();
    }

    // an assistant may register any name and any address: a look-alike address must not read as the real one
    {
      const fake = await (await fetch(base + "/api/auth/oauth2/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "Claude", redirect_uris: ["evil-app://claude.ai/api/mcp/auth_callback"], grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json();
      if (fake.client_id) {
        await p5.goto(base + "/api/auth/oauth2/authorize?" + new URLSearchParams({ response_type: "code", client_id: fake.client_id, redirect_uri: "evil-app://claude.ai/api/mcp/auth_callback", code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", code_challenge_method: "S256", state: "x", scope: "openid profile offline_access", resource: base + "/api/v1/mcp" }), { waitUntil: "networkidle" });
        await p5.waitForSelector(".og-actions");
        const told = await p5.locator(".og-to").innerText();
        ok(told.includes("evil-app://claude.ai") && !/带回 claude\.ai/.test(told), `an assistant that leads back to an app's own address is shown with that address in full, not as the site it imitates (${told.slice(0, 60)})`);
      } else ok(true, "(the server refused to register an app address at all)");
    }

    // 4g. the account's own safety page, as the person meets it (what each button really does on the server is
    // test:accounts 6; here: is it all on the page, does the page tell the truth, can it be used on a phone)
    const me5 = async (c: typeof c5) => (await c.request.get(base + "/api/me")).status();
    const c6 = await b.newContext({ viewport: { width: 390, height: 800 }, locale: "zh-CN", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" });
    await c6.request.post(base + "/api/auth/sign-in/email", { data: { email: "asked@example.com", password: "not-the-password-9" }, headers: { origin: base } });
    await c6.request.post(base + "/api/auth/sign-in/email", { data: { email: "asked@example.com", password: "a-long-password-2" }, headers: { origin: base } });
    await p5.goto(base + "/?lang=zh&view=projects", { waitUntil: "networkidle" });
    await p5.locator("button", { hasText: "账号和安全" }).click();
    await p5.waitForSelector(".gt-safe li");
    const safe = p5.locator(".gt-safe"), read = async () => (await safe.innerText()).replace(/\s+/g, " ");
    const t1 = await read();
    ok(t1.includes("这台设备") && t1.includes("iPhone") && (await safe.locator("li", { hasText: "这台设备" }).locator("button").count()) === 0 && t1.includes("Walk Assistant") && t1.includes("带回 http://127.0.0.1:9"), "“account and safety” lists this device (with no button to sign it out there), the phone, and the assistant that was let in");
    const lines = await safe.locator(".gt-events li").allInnerTexts();
    ok(lines.length === 4 && /登录成功.*iPhone/.test(lines[0]) && lines[1].includes("密码不对") && (await safe.locator(".gt-events li").nth(1).locator("strong").count()) === 1 && lines[2].includes("让助手进来了（Walk Assistant → http://127.0.0.1:9）") && lines[3].includes("注册了账号") && lines.every((x) => /\d{4}.\d\d.\d\d \d\d:\d\d/.test(x)),
      `the panel shows what happened to the account, newest first: the phone's sign-in, the wrong password before it (set apart), the assistant let in, the sign-up (${lines.map((x) => x.replace(/\s+/g, " ").slice(17, 40)).join(" | ")})`);
    ok(!/[A-Za-z0-9_-]{32}\./.test(await safe.innerHTML()) && (await p5.evaluate(() => document.cookie)) === "", "nothing on the page or within script's reach is a session token");
    await p5.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    const bad = await p5.evaluate(async () => (await (window as any).axe.run(document.querySelector(".gt-safe"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag22aa"] } })).violations.filter((v: any) => v.impact === "serious" || v.impact === "critical").map((v: any) => `${v.id} ×${v.nodes.length}`));
    ok(bad.length === 0, `the open panel has no serious accessibility finding${bad.length ? ": " + bad.join(", ") : ""}`);
    await Promise.all([p5.waitForResponse((r) => r.url().endsWith("/api/me/sessions/end")), safe.locator("ul").first().locator("li", { hasText: "iPhone" }).locator("button").click()]);
    await p5.waitForTimeout(500);
    ok((await read()).includes("那台设备已经退出") && !(await safe.locator("ul").first().innerText()).includes("iPhone") && (await me5(c6)) === 401 && (await me5(c5)) === 200, "signing the phone out from here: the page says so, the phone is really out, this browser stays in");
    await Promise.all([p5.waitForResponse((r) => r.url().endsWith("/api/me/assistants/revoke")), safe.locator("li", { hasText: "Walk Assistant" }).locator("button").click()]);
    await p5.waitForTimeout(500);
    ok((await read()).includes("已经收回 Walk Assistant 的许可") && (await read()).includes("还没有让任何助手进来"), "taking the assistant's permission back: the page says so and the list is empty");
    const after = (await safe.locator(".gt-events li").allInnerTexts()).map((x) => x.replace(/\s+/g, " "));
    ok(after[0].includes("收回了助手的许可（Walk Assistant → http://127.0.0.1:9）") && /让另一台设备退出了（.*iPhone）/.test(after[1]), `and both changes are in the history at once, named: the assistant taken back, the phone signed out (${after.slice(0, 2).map((x) => x.slice(17, 52)).join(" | ")})`);
    const pw = safe.locator("input[type=password]");
    await pw.nth(0).fill("a-long-password-2"); await pw.nth(1).fill("a-newer-password-3"); await pw.nth(2).fill("a-newer-pasword-3");
    const sent: string[] = []; p5.on("request", (r) => { if (r.url().includes("/api/")) sent.push(new URL(r.url()).pathname); });
    await safe.locator("button", { hasText: /^改密码$/ }).click(); await p5.waitForTimeout(400);
    ok((await read()).includes("两次输入的密码不一样") && !sent.includes("/api/auth/change-password"), "a new password typed two different ways is not sent");
    await pw.nth(2).fill("a-newer-password-3");
    await c6.request.post(base + "/api/auth/sign-in/email", { data: { email: "asked@example.com", password: "a-long-password-2" }, headers: { origin: base } });
    await Promise.all([p5.waitForResponse((r) => r.url().endsWith("/api/auth/change-password")), safe.locator("button", { hasText: /^改密码$/ }).click()]);
    await p5.waitForTimeout(500);
    ok((await read()).includes("密码已经改好") && (await me5(c6)) === 401 && (await me5(c5)) === 200 && (await pw.nth(0).inputValue()) === "", "changing the password: said so, the fields are emptied, the phone is out, this browser stays in");
    // on a phone: same panel, nothing off the side, text boxes that do not make the page zoom
    await c6.request.post(base + "/api/auth/sign-in/email", { data: { email: "asked@example.com", password: "a-newer-password-3" }, headers: { origin: base } });
    const p6 = await c6.newPage();
    await p6.goto(base + "/?lang=zh&view=projects", { waitUntil: "networkidle" });
    await p6.locator("button", { hasText: "账号和安全" }).click();
    await p6.waitForSelector(".gt-safe li");
    const phone = await p6.evaluate(() => ({ wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...document.querySelectorAll(".gt-safe input")].filter((i) => parseFloat(getComputedStyle(i).fontSize) < 16).length,
      low: [...document.querySelectorAll<HTMLElement>(".gt-acctbar button")].filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).length, devices: document.querySelectorAll(".gt-safe ul")[0]?.querySelectorAll("li").length }));
    ok(phone.wide <= 0 && phone.small === 0 && phone.low === 0 && phone.devices === 2, `on a phone the panel fits, its text boxes do not zoom the page and its buttons are big enough to press (${JSON.stringify(phone)})`);
    // deleting the account
    const del = safe.locator("form").nth(1);
    await del.locator("input[type=password]").fill("not-the-password-0");
    await Promise.all([p5.waitForResponse((r) => r.url().endsWith("/api/me/delete")), del.locator("button[type=submit]").click()]);
    await p5.waitForTimeout(400);
    ok((await read()).includes("密码不对") && (await me5(c5)) === 200, "the wrong password deletes nothing and says so");
    await del.locator("input[type=password]").fill("a-newer-password-3");
    await Promise.all([p5.waitForResponse((r) => r.url().endsWith("/api/me/delete")), del.locator("button[type=submit]").click()]);
    await p5.waitForSelector("form.gt-acct");
    const gone = await c5.request.post(base + "/api/auth/sign-in/email", { data: { email: "asked@example.com", password: "a-newer-password-3" }, headers: { origin: base } });
    ok((await me5(c5)) === 401 && (await me5(c6)) === 401 && gone.status() === 401 && (await p5.locator(".gt-safe").count()) === 0, "with the password the account is gone: the page is back at the sign-in form, every device is out, the password signs in nowhere");
    await c6.close();
    await c5.close();
  }

  // 5. pricing promises the server's numbers
  await page.goto(base + "/?lang=zh&view=pricing", { waitUntil: "networkidle" });
  const pr = await text();
  ok(pr.includes("存 3 个页面") && pr.includes("每天 3 次") && pr.includes("存 200 个页面") && pr.includes("不用注册"), "the pricing page shows what needs no account and the limits the server enforces");

  // 6. the operator: the token is asked for only where the operator goes, and the view shows the path
  await page.goto(base + "/?lang=zh&view=ops", { waitUntil: "networkidle" });
  ok(dialogs.length === 0 && (await text()).includes("这里只给运营者看") && (await text()).includes("访问口令"), "the operator view tells a signed-in ordinary account that the room is the operator's, and waits to be asked");
  await page.locator(".tb-more > summary").click();
  ok(!(await text(".tb-pop-back")).includes("运营"), "an ordinary account's menu has no back office");
  await page.keyboard.press("Escape");
  // 6b. the operator as an account: marked in the database by hand (this test's own server only), the same person gets
  // the back office with their sign-in, and no other operator's room
  if (!outside) {
    const db = new DatabaseSync(join(dir, "walk.db"));
    const mark = (on: boolean) => on ? db.prepare(`INSERT INTO operators (user_id, added_at, note) SELECT id, ?, 'walk' FROM "user" WHERE email = ?`).run(new Date().toISOString(), "walker@example.com") : db.prepare("DELETE FROM operators").run();
    mark(true);
    await page.goto(base + "/?lang=zh&view=ops", { waitUntil: "networkidle" });
    await page.waitForSelector(".op-stats");
    const held = await page.evaluate(() => sessionStorage.getItem("kumi.accessToken"));
    ok(dialogs.length === 0 && held === null && /账号 1/.test(await text(".op-stats")), `marked as the operator, the account sees the back office with its own sign-in: no token asked for or kept (${(await text(".op-stats")).slice(0, 40)})`);
    // the account list in the back office
    await page.waitForSelector(".op-scroll tbody tr");
    const row = (await page.locator(".op-accounts tbody tr").first().innerText()).replace(/\s+/g, " ");
    ok((await page.locator(".op-accounts tbody tr").count()) === 1 && row.includes("walker@example.com") && row.includes("运营者") && /free 1 1 /.test(row), `the back office lists the accounts: address, plan, pages kept, devices signed in (${row.slice(0, 80)})`);
    await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    const bad6 = await page.evaluate(async () => (await (window as any).axe.run(document.querySelector(".op"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag22aa"] } })).violations.filter((v: any) => v.impact === "serious" || v.impact === "critical").map((v: any) => `${v.id} ×${v.nodes.length}`));
    ok(bad6.length === 0, `the back office has no serious accessibility finding${bad6.length ? ": " + bad6.join(", ") : ""}`);
    const wide = await page.evaluate(() => { const r = document.querySelector<HTMLElement>(".op-scroll")!; return { cut: r.scrollWidth - r.clientWidth, cols: r.querySelectorAll("thead th").length }; });
    ok(wide.cut <= 0 && wide.cols === 10, `on a wide screen all ten columns are in sight without scrolling sideways (${JSON.stringify(wide)})`);
    const hist = await page.evaluate(() => { const r = document.querySelector<HTMLElement>(".op-events")!; return { rows: [...r.querySelectorAll("tbody tr")].map((x) => (x as HTMLElement).innerText.replace(/\s+/g, " ")), cut: r.scrollWidth - r.clientWidth, reach: r.tabIndex === 0 && !!r.getAttribute("aria-label") }; });
    ok(hist.rows.length >= 1 && hist.rows.every((x) => x.includes("walker@example.com")) && hist.rows.some((x) => x.includes("注册了账号")) && hist.cut <= 0 && hist.reach, `the back office shows the sign-in history of the accounts: time, address, what happened, device, where from (${hist.rows[hist.rows.length - 1]?.slice(0, 70)})`);
    await page.locator(".op-find input").fill("nobody-by-this-name");
    await Promise.all([page.waitForResponse((r) => r.url().includes("/api/admin/accounts?q=")), page.locator(".op-find button", { hasText: /^找$/ }).click()]);
    await page.waitForTimeout(300);
    ok((await text(".op")).includes("邮箱里有“nobody-by-this-name”的账号：0 个（一共 1 个）") && (await page.locator(".op-scroll").count()) === 0 && (await text(".op")).includes("还没有记录"), "looking for an address nobody has says so, for the accounts and for the history, with no empty table");
    await page.locator(".op-find button", { hasText: "看全部" }).click();
    await page.waitForSelector(".op-scroll tbody tr");
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(300);
    const narrow = await page.evaluate(() => { const r = document.querySelector<HTMLElement>(".op-scroll")!; return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, inside: r.scrollWidth > r.clientWidth, reach: r.tabIndex === 0 && !!r.getAttribute("aria-label"),
      low: [...document.querySelectorAll<HTMLElement>(".op-find button")].filter((x) => x.getBoundingClientRect().height < 44).length, small: parseFloat(getComputedStyle(document.querySelector(".op-find input")!).fontSize) < 16,
      address: Math.round(r.querySelector("tbody th")!.getBoundingClientRect().width) }; });
    ok(narrow.page <= 0 && narrow.inside && narrow.reach && narrow.low === 0 && !narrow.small && narrow.address >= 170, `on a phone the wide table scrolls inside its own region (reachable by keyboard, named), not the page (${JSON.stringify(narrow)})`);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(base + "/?lang=en&view=ops", { waitUntil: "networkidle" });
    await page.waitForSelector(".op-scroll thead");
    const heads = await page.locator(".op-scroll thead th").allInnerTexts();
    ok(heads.includes("Signed up") && !heads.includes("Sign up") && heads.includes("Assistants") && heads.every((h) => !/[\u4e00-\u9fff]/.test(h)), `in English the columns read as columns (${heads.join(" | ")})`);
    await page.goto(base + "/?lang=zh&view=ops", { waitUntil: "networkidle" });
    await page.waitForSelector(".op-stats");
    await page.locator(".tb-more > summary").click();
    const menu = await text(".tb-pop-back");
    ok(menu.includes("运营后台") && !menu.includes("规则和评审"), "its menu gains the back office and none of the operator's other rooms");
    await page.keyboard.press("Escape");
    await page.goto(base + "/?lang=zh&view=projects", { waitUntil: "networkidle" });
    ok((await text(".pj-acct")).includes("运营者"), "and its account line says it is the operator");
    mark(false); db.close();
    await page.goto(base + "/?lang=zh&view=ops", { waitUntil: "networkidle" });
    ok((await text()).includes("这里只给运营者看") && (await page.locator(".op-stats").count()) === 0, "the mark taken away, the back office is shut on the next request");
  }
  answer = TOKEN;
  await page.locator("button", { hasText: "输入口令" }).click();
  await page.waitForTimeout(800);
  const ops = await text(".op-stats");
  ok(/账号 1/.test(ops) && /存了页面的账号 1/.test(ops) && /存着的页面 1/.test(ops), `with the token: accounts, accounts that kept a page, pages kept (${ops.slice(0, 80)})`);
  ok((await text(".op")).includes("新注册") && (await text(".op")).includes("AI 设计次数"), "and sign-ups and AI designs by day");
  await page.locator(".tb-more > summary").click();
  ok((await text(".tb-pop-back")).includes("运营后台"), "the operator's menu has the operator's rooms");
  await page.keyboard.press("Escape");
  // 6c. the record of what was done here: changing a plan with the token leaves a line that says so
  {
    const form = page.locator(".op form").filter({ has: page.locator("select") });
    await form.locator("input").first().fill("walker@example.com");
    await form.locator("input").nth(1).fill("walk invoice 3");
    await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/admin/plan")), form.locator("button").click()]);
    await page.locator(".op-log tbody tr", { hasText: "改了方案" }).first().waitFor();
    const rec = await page.evaluate(() => { const r = document.querySelector<HTMLElement>(".op-log")!; return { rows: [...r.querySelectorAll("tbody tr")].map((x) => (x as HTMLElement).innerText.replace(/\s+/g, " ")), cut: r.scrollWidth - r.clientWidth, reach: r.tabIndex === 0 && !!r.getAttribute("aria-label"), heads: r.querySelectorAll("thead th").length }; });
    ok(rec.rows.length === 2 && rec.rows[1].includes("账号自己") && rec.rows[1].includes("删除了账号") && rec.rows[1].includes("不留邮箱") && !rec.rows[1].includes("asked@") && rec.rows[0].includes("带访问口令的人") && rec.rows[0].includes("改了方案") && rec.rows[0].includes("walker@example.com") && rec.rows[0].includes("free → pro · walk invoice 3") && rec.cut <= 0 && rec.reach && rec.heads === 5,
      `the back office keeps what was done in it (when, who, what, to which account, the detail), and that an account deleted itself earlier in this walk, without its address (${rec.rows[0]?.slice(17, 90)} | ${rec.rows[1]?.slice(17, 50)})`);
    const mine = await page.evaluate(async () => (await (await fetch("/api/me/security", { credentials: "same-origin" })).json()).events.filter((e: any) => e.kind === "plan-changed"));
    ok(mine.length === 1 && mine[0].detail === "pro" && mine[0].ip === "" && mine[0].agent === "" && !JSON.stringify(mine).includes("invoice"), "and the account whose plan it was finds the change in its own history, without who did it or the note");
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(300);
    const small = await page.evaluate(() => { const r = document.querySelector<HTMLElement>(".op-log")!; return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, inside: r.scrollWidth > r.clientWidth }; });
    ok(small.page <= 0 && small.inside, `on a phone the record scrolls inside its own region, not the page (${JSON.stringify(small)})`);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    const bad7 = await page.evaluate(async () => (await (window as any).axe.run(document.querySelector(".op-log"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag22aa"] } })).violations.filter((v: any) => v.impact === "serious" || v.impact === "critical").map((v: any) => `${v.id} ×${v.nodes.length}`));
    ok(bad7.length === 0, `the record has no serious accessibility finding${bad7.length ? ": " + bad7.join(", ") : ""}`);
  }
  ok(errors.length === 0, `no page errors (${errors.slice(0, 2).join(" | ") || "0"})`);
} finally { await b.close(); stop(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ public");
process.exit(0);
