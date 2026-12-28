/**
 * The form inbox, end to end with the real server and a real browser (npm run test:inbox; needs `npm run build` first):
 * an account signs up, builds a site with a form, downloads it; the file is served from another address; a visitor
 * fills the form and sends it; the owner sees the entry under My pages, downloads it as a table, and another
 * account sees nothing. Names kumi.test / visitor.test are mapped to this machine inside the test browser only.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { findChrome } from "../../src/check/page/node";

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) failed++; };
const dir = mkdtempSync(join(tmpdir(), "kumi-inbox-"));
const APP = "http://kumi.test:8791", SITE = "http://visitor.test:8792";
const up = async (url: string) => { for (let i = 0; i < 80; i++) { try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 250)); } } throw new Error("no answer from " + url); };

const server = spawn("npx", ["tsx", "server/node.ts"], { stdio: "ignore", detached: true, env: { ...process.env, PORT: "8791", KUMI_HOST: "0.0.0.0", KUMI_DB: join(dir, "t.db"), KUMI_ACCOUNTS: "1", KUMI_FORM_INBOX: "1",
  KUMI_ACCESS_TOKEN: "operator-token-e2e", KUMI_PUBLIC_ORIGIN: APP, BETTER_AUTH_SECRET: "e2e-secret-0123456789abcdef0123456789" } });
const files = spawn("python3", ["-m", "http.server", "8792", "--bind", "127.0.0.1"], { cwd: dir, stdio: "ignore" });
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox", "--host-resolver-rules=MAP kumi.test 127.0.0.1, MAP visitor.test 127.0.0.1"] });
try {
  await up("http://127.0.0.1:8791/api/status"); await up("http://127.0.0.1:8792/");
  const owner = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN", acceptDownloads: true });
  const p = await owner.newPage();
  const signUp = (pg: typeof p, email: string) => pg.evaluate(async (e) => (await fetch("/api/auth/sign-up/email", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: e, password: "long-password-e2e", name: "o" }) })).status, email);
  await p.goto(APP + "/?lang=zh"); await p.waitForTimeout(1500);
  ok((await signUp(p, "owner@e2e.test")) === 200, "an account signs up on the real server");
  await p.goto(APP + "/?lang=zh"); await p.waitForTimeout(2500);
  await p.locator('.start-wall-cap button[data-demo="4"]').click(); await p.waitForTimeout(2000);
  ok((await p.locator(".tb-export-note").count()) === 1 && (await p.locator(".tb-export-mail").count()) === 0, "the page view says the form's entries go to the account");
  // no connection at that moment: no file, rather than a file whose form goes nowhere after the page said it goes to the account
  let files0 = 0; p.on("download", () => { files0++; });
  await p.route("**/api/me/inbox", (r) => r.abort("internetdisconnected")); await p.click(".tb-export button.primary"); await p.waitForTimeout(2500);
  const lost = (await p.locator("#pg-toast").textContent()) ?? "";
  ok(files0 === 0 && lost.includes("连不上服务器"), `without a connection the page is not downloaded with a dead form (${lost})`);
  await p.unroute("**/api/me/inbox");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click(".tb-export button.primary")]);
  await dl.saveAs(join(dir, "site.html"));
  const html = readFileSync(join(dir, "site.html"), "utf8");
  const action = /<form[^>]+action="([^"]+)"/.exec(html)?.[1] ?? "";
  ok(/^http:\/\/kumi\.test:8791\/api\/inbox\/fi_[A-Za-z0-9]{32}$/.test(action), `the downloaded form posts to the server's inbox (${action.slice(0, 44)}…)`);

  // the visitor: another address, no account, no cookie
  const visitor = await b.newContext({ viewport: { width: 390, height: 800 }, locale: "zh-CN" });
  const v = await visitor.newPage();
  await v.goto(SITE + "/site.html"); await v.waitForTimeout(800);
  const said = "周六下午想订两位 <b>靠窗</b>\n=HYPERLINK(\"http://x\")";
  const fields = v.locator("form input:not([type=hidden]):not([name=_website]), form textarea");
  const n = await fields.count();
  for (let i = 0; i < n; i++) { const f = fields.nth(i); const type = (await f.getAttribute("type")) ?? (await f.evaluate((e) => e.tagName.toLowerCase())); if (!(await f.isVisible())) continue;
    await f.fill(type === "email" ? "guest@example.com" : type === "tel" ? "090-1234-5678" : type === "date" ? "2027-01-09" : type === "time" ? "15:00" : type === "number" ? "2" : type === "textarea" ? said : "Mika"); }
  const selects = v.locator("form select"); for (let i = 0; i < await selects.count(); i++) await selects.nth(i).selectOption({ index: 1 }).catch(() => {});
  ok(n >= 2 && !(await v.locator("form [name=_website]").isVisible()), `the visitor sees ${n} fields and not the trap`);
  await Promise.all([v.waitForNavigation(), v.locator("form button[type=submit], form input[type=submit], form button:not([type])").first().click()]);
  const thanks = await v.content();
  ok(v.url() === action && /已收到/.test(thanks) && !thanks.includes("Mika") && !/<script/i.test(thanks), "sending lands on the fixed thank-you page, in the page's language, repeating nothing");
  ok((await v.locator("a").getAttribute("href")) === SITE + "/site.html", "with a way back to the page they came from");
  ok((await visitor.cookies()).length === 0, "the visitor was given no cookie");

  // the owner reads it
  await p.goto(APP + "/?lang=zh&view=projects"); await p.waitForTimeout(2500);
  ok((await p.locator(".fi").count()) === 1 && /1 条/.test(await p.locator(".fi .pj-list").innerText()), "the owner's My pages shows the inbox with one entry");
  await p.route("**/api/me/inbox/**", (r) => r.abort("internetdisconnected"));
  await p.locator(".fi .pj-list > li button").first().click(); await p.waitForTimeout(600);
  const dark = await p.locator(".fi").innerText();
  ok(dark.includes("连不上服务器") && !dark.includes("还没有人提交"), "an inbox that cannot be read is not called empty");
  await p.unroute("**/api/me/inbox/**"); await p.locator(".fi .pj-list > li button").first().click();
  await p.locator(".fi .pj-list > li button").first().click(); await p.waitForTimeout(1200);
  const shown = await p.locator(".fi-subs").innerText();
  ok(shown.includes("Mika") && shown.includes("<b>靠窗</b>") && (await p.locator(".fi-subs b, .fi-subs a").count()) === 0, "what the visitor wrote is shown as text, markup and all, never as markup or a link");
  const [csv] = await Promise.all([p.waitForEvent("download"), p.locator(".fi button", { hasText: "CSV" }).click()]);
  await csv.saveAs(join(dir, "inbox.csv")); const table = readFileSync(join(dir, "inbox.csv"), "utf8");
  ok(table.includes("Mika") && !/(^|,)"=HYPERLINK/m.test(table) && !/\n=HYPERLINK/.test(table.replace(/"[^"]*"/gs, (q) => q.replace(/\n=/g, "\n ="))) , "the table download carries the entry and no cell a spreadsheet would run as a formula");
  // somebody else
  const other = await b.newContext({ locale: "zh-CN" }); const o = await other.newPage();
  await o.goto(APP + "/?lang=zh"); await o.waitForTimeout(1000); await signUp(o, "other@e2e.test");
  const key = action.split("/").pop()!;
  ok((await o.evaluate(async (k) => (await fetch(`/api/me/inbox/${k}`, { credentials: "same-origin" })).status, key)) === 404, "another signed-in account gets 404 for that inbox");
  ok((await o.evaluate(async (k) => (await fetch(`/api/inbox/${k}`)).status, key)) !== 200, "and nobody can read the visitor route");
  // delete asks twice
  const del = p.locator(".fi button", { hasText: "删除这个收件箱" }); await del.click(); await p.waitForTimeout(300);
  ok(/再点一次/.test(await p.locator(".fi").innerText()) && (await p.locator(".fi .pj-list > li").count()) === 1, "deleting an inbox asks a second time");
  // every inbox of that account is in use, for real: the page says so and asks for an address instead
  const full = await o.evaluate(async () => { let last = 0; for (let i = 0; i < 12; i++) last = (await fetch("/api/me/inbox", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ label: "filler " + i }) })).status; return last; });
  await o.goto(APP + "/?lang=zh"); await o.waitForTimeout(2500); await o.locator('.start-wall-cap button[data-demo="4"]').click(); await o.waitForTimeout(2000);
  let files1 = 0; o.on("download", () => { files1++; });
  await o.click(".tb-export button.primary"); await o.waitForTimeout(1500);
  const why = (await o.locator("#pg-toast").textContent()) ?? "";
  ok(full === 409 && files1 === 0 && why.includes("收件箱最多 10 个") && await o.evaluate(() => !!document.querySelector(".tb-export-ask") && document.activeElement === document.querySelector(".tb-export-mail input")), `an account with no inbox left (${full}) is told why and asked for an address, the box ready to type in (${why})`);
  const [bare] = await Promise.all([o.waitForEvent("download"), o.click(".tb-export-ask button")]);
  ok(!/<form/.test(readFileSync((await bare.path())!, "utf8")), "or takes the file without the form");
} finally { await b.close(); try { process.kill(-server.pid!); } catch { server.kill(); } files.kill(); } // the server runs under npx: stop its whole group, which this test started
if (failed) { console.log(`\n✗ ${failed} failed`); process.exit(1); }
console.log("\ninbox end to end: all passed");
