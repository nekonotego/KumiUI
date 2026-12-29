/**
 * The finished website as one file, and the person's own photos at intake.
 * Needs the built app on :4173 (`npm run build && (cd dist && python3 -m http.server 4173 &)`).
 */
import { chromium, type Page } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../../src/check/page/node";

let failed = 0;
const ok = (c: boolean, label: string) => { console.log(`${c ? "✓" : "✗"} ${label}`); if (!c) failed++; };
const dir = mkdtempSync(join(tmpdir(), "kumi-export-"));
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN", acceptDownloads: true });
const p = await ctx.newPage();
const APP = "http://localhost:4173/?lang=zh";

async function exportFrom(page: Page, name: string, email?: string): Promise<string> {
  if (email !== undefined) await page.fill(".tb-export-mail input", email);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click(".tb-export button.primary")]);
  const file = join(dir, name); await dl.saveAs(file); return file;
}
/** open the file with the network cut off: whatever it needs must be inside it */
async function offline(file: string) {
  const c = await b.newContext({ viewport: { width: 390, height: 800 } }); const pg = await c.newPage(); const asked: string[] = [];
  await pg.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith("file:") || u.startsWith("data:")) return r.continue(); asked.push(u); return r.abort(); });
  await pg.goto("file://" + file); await pg.evaluate(() => scrollTo(0, document.body.scrollHeight)); await pg.waitForTimeout(600); // pictures further down load when they come near
  const facts = await pg.evaluate(() => ({
    h1: document.querySelector("h1")?.textContent?.trim() ?? "", sideways: document.documentElement.scrollWidth > innerWidth + 1,
    brokenImgs: [...document.images].filter((i) => i.complete && !i.naturalWidth).length, imgs: document.images.length,
    deadLinks: [...document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].filter((a) => !document.getElementById(decodeURIComponent(a.getAttribute("href")!.slice(1)))).length,
    buttons: document.querySelectorAll("button").length, tel: document.querySelectorAll('a[href^="tel:"]').length, forms: document.querySelectorAll("form").length,
    formAction: document.querySelector("form")?.getAttribute("action") ?? "", unnamed: [...document.querySelectorAll("form input, form textarea")].filter((f) => !f.getAttribute("name")).length,
    serif: getComputedStyle(document.querySelector("h1")!).fontFamily.split(",")[0], fontsLoaded: [...document.fonts].filter((f) => f.status === "loaded").length,
  }));
  await c.close(); return { asked, ...facts };
}
const check = (file: string): string => { try { return execFileSync("npx", ["tsx", "scripts/kumi-check.ts", file], { encoding: "utf8", timeout: 240_000, env: { ...process.env, KUMI_UI_LANG: "zh" } }); } catch (e) { return String((e as { stdout?: string }).stdout ?? e); } };

// 1. a shop's site with pictures, straight from the home page
await p.goto(APP); await p.waitForTimeout(2500);
await p.locator('.start-wall-cap button[data-demo="0"]').click(); await p.waitForTimeout(1500);
ok((await p.locator(".tb-export button.primary").count()) === 1 && (await p.locator(".tb-export button").count()) === 2, "a website shows the download button, and the React code one beside it");
ok((await p.locator(".tb-export-mail").count()) === 0, "no address is asked for when the page has no form");
const cafe = await exportFrom(p, "cafe.html");
const html = readFileSync(cafe, "utf8");
ok(html.startsWith("<!doctype html>") && /<title>[^<]+<\/title>/.test(html) && /<meta name="viewport"/.test(html), "it is a complete HTML document with a title");
ok(!/<script(?![^>]*type="application\/ld\+json")/i.test(html), "no script that runs in the file (structured data only)");
ok(!/(src|href)="(\.\/|\/|https?:\/\/localhost)/.test(html) && !/url\(["']?(\.\/|\/assets)/.test(html.replace(/<style>[\s\S]*?<\/style>/, (s) => s.replace(/@font-face\{[^}]*\}/g, ""))), "nothing in the page points at a file beside it");
ok(html.length < 4_000_000, `the file is ${Math.round(html.length / 1024)} KB`);
{ const css = (html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "").replace(/@font-face\{[^}]*\}/g, "");
  ok(!/\.tb-nav|\.start-heard|\.op-stats|\.tb-pop/.test(css) && css.length < 300_000, `only the styles the page can use go in, not the app around it (${Math.round(css.length / 1024)} KB of rules)`); }
const o1 = await offline(cafe);
ok(o1.asked.length === 0, `opened offline it asks the network for nothing (${o1.asked.slice(0, 2).join(", ")})`);
ok(o1.h1.length > 0 && o1.imgs === 4 && o1.brokenImgs === 0, `the name and all ${o1.imgs} of the four pictures are there, none broken`);
ok(!o1.sideways, "no sideways scroll at phone width");
ok(o1.deadLinks === 0 && o1.buttons === 0, `every link leads somewhere and no button is left with nothing behind it (dead links ${o1.deadLinks}, buttons ${o1.buttons})`);
ok(o1.tel >= 1, "the phone button dials");
ok(o1.fontsLoaded > 0, `the page's own typeface is inside the file (${o1.serif}, ${o1.fontsLoaded} faces)`);
const c1 = check(cafe);
ok(/^0 条必须改/m.test(c1), `the exported page passes KumiUI's own browser check (${(c1.match(/^\d+ 条必须改.*$/m) ?? ["no verdict"])[0]})`);

// 2. a page with a booking form: left out without an address, mailed with one
await p.goto(APP); await p.waitForTimeout(2000);
await p.locator('.start-wall-cap button[data-demo="4"]').click(); await p.waitForTimeout(1500);
ok((await p.locator(".tb-export-mail").count()) === 1, "a page with a form asks where the form should be sent");
// a form with nowhere to go is asked about before the file is made: nobody finds out afterwards that their booking page books nothing
const ask = async (typed: string) => {
  let made = 0; const seen = () => { made++; }; p.on("download", seen);
  await p.fill(".tb-export-mail input", typed); await p.click(".tb-export button.primary"); await p.waitForTimeout(1500); p.off("download", seen);
  return { made, ...(await p.evaluate(() => { const i = document.querySelector<HTMLInputElement>(".tb-export-mail input")!; return { said: document.getElementById(i.getAttribute("aria-describedby") ?? "")?.textContent ?? "", focused: document.activeElement === i, busy: !!document.querySelector(".tb-export [aria-busy]") }; })) };
};
for (const typed of ["", "owner@"]) { const a = await ask(typed); ok(a.made === 0 && a.focused && !a.busy && a.said.includes("还没有下载"), `a form with ${typed ? "half an address" : "no address"}: nothing is downloaded, the box is ready to type in and says why`); }
// …and on a phone the question and the steps for going online are inside the screen, whole
await p.setViewportSize({ width: 390, height: 844 });
await p.getByRole("button", { name: "下载网页", exact: true }).click(); await p.locator(".tb-online > summary").first().click(); await p.waitForTimeout(300);
const cut = await p.evaluate(() => [".tb-export-ask", ".tb-online[open] > ol"].filter((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return !r || r.width < 200 || r.left < 0 || r.right > innerWidth; }));
ok(cut.length === 0 && (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `on a phone nothing of the download step is cut off (${cut.join(", ") || "all inside"})`);
await p.locator(".tb-online > summary").first().click(); await p.setViewportSize({ width: 1440, height: 900 });
const [bare] = await Promise.all([p.waitForEvent("download"), p.click(".tb-export-ask button")]);
await bare.saveAs(join(dir, "stay-noform.html"));
ok((await p.locator(".tb-export-ask").count()) === 0, "once downloaded without the form, the question is gone");
const o2 = await offline(join(dir, "stay-noform.html"));
ok(o2.forms === 0 && o2.deadLinks === 0 && o2.buttons === 0, "without an address the form is left out, with every link to it");
const stay = await exportFrom(p, "stay.html", "owner@example.com");
const o3 = await offline(stay);
ok(o3.forms === 1 && o3.formAction === "mailto:owner@example.com" && o3.unnamed === 0, `with an address the form is mailed there and every field has a name (${o3.formAction})`);
ok(o3.asked.length === 0 && !o3.sideways, "and it still opens offline with no sideways scroll");
ok(!(await p.locator("#pg-toast").innerText()).includes("按了没反应"), "the button that sends the form is not reported as a button that does nothing");
const c3 = check(stay);
ok(/^0 条必须改/m.test(c3), `the page with the form passes the browser check (${(c3.match(/^\d+ 条必须改.*$/m) ?? ["no verdict"])[0]})`);

// 2b. a server on this machine's own address offers an inbox, but a page downloaded from it would post to the visitor's own
//     machine: the inbox is not used there and the mail address is still asked for (the real thing: test:inbox)
{
  const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await p.route("**/api/status", (r) => r.fulfill(json({ accounts: true, inbox: true })));
  await p.route("**/api/me", (r) => r.fulfill(json({ user: { email: "owner@example.com", name: "o" }, plan: "free", usedToday: 0, daily: 5, keys: [] })));
  await p.goto(APP); await p.waitForTimeout(2000);
  await p.locator('.start-wall-cap button[data-demo="4"]').click(); await p.waitForTimeout(1500);
  ok((await p.locator(".tb-export-mail").count()) === 1 && (await p.locator(".tb-export-note").count()) === 0, "on a local address the inbox is not offered: a downloaded page must not post to localhost");
  const html = readFileSync(await exportFrom(p, "stay-local.html", "owner@example.com"), "utf8");
  ok(!html.includes("/api/inbox/") && html.includes("mailto:owner@example.com"), "and the form is mailed as before");
  await p.unroute("**/api/status"); await p.unroute("**/api/me");
}

// 2c. the stars a visitor rates with would store nothing in a file: they are left out (the ratings already given stay),
//     and the person downloading is told; the coupon's copy button is drawn by the file's script (2d)
{
  const { encodeShare } = await import("../../src/lib/share");
  const spec = { root: "s", elements: { s: { type: "Site", props: { brand: "x" }, children: ["h", "c", "r", "r0"] }, h: { type: "Hero", props: { title: "t" } },
    c: { type: "CouponCode", props: { code: "WELCOME10", title: "首单九折" } }, r: { type: "Rating", props: { title: "大家的评分", counts: [0, 1, 2, 10, 30], input: true } },
    r0: { type: "Rating", props: { title: "只为收评分", counts: [0, 0, 0, 0, 0], input: true } } }, state: {} } as never;
  await p.goto("about:blank"); await p.goto(APP + "#" + (await encodeShare({ spec, intent: "x", palette: null }))); await p.waitForTimeout(2500);
  const liveFacts = await p.evaluate(() => ({ copy: document.querySelectorAll(".k-coupon button").length, stars: document.querySelectorAll(".k-rating-in input").length }));
  ok(liveFacts.copy === 1 && liveFacts.stars === 10, "in the app the coupon has its copy button and both ratings take a visitor's stars");
  const file = await exportFrom(p, "controls.html"); const said = await p.locator("#pg-toast").innerText();
  const c = await b.newContext(); const pg = await c.newPage(); await pg.goto("file://" + file);
  await pg.waitForTimeout(600);
  const f = await pg.evaluate(() => ({ buttons: document.querySelectorAll("button").length, coupon: document.querySelectorAll(".k-coupon button").length, radios: document.querySelectorAll("input[type=radio]").length,
    code: document.querySelector(".k-coupon-value")?.textContent ?? "", cut: (() => { const v = document.querySelector(".k-coupon-value"); return !v || v.scrollWidth > v.clientWidth + 1; })(), selectAll: getComputedStyle(document.querySelector(".k-coupon-value")!).userSelect,
    avg: document.querySelector(".k-rating-avg b")?.textContent ?? "", ratings: document.querySelectorAll(".k-rating").length, text: document.body.innerText }));
  await c.close();
  ok(f.buttons === f.coupon && f.radios === 0, `the downloaded page has no stars to press and no button besides the coupon's own (buttons ${f.buttons}, radios ${f.radios})`);
  ok(f.code === "WELCOME10" && !f.cut && f.selectAll === "all", "the whole code is there as text, not cut off, and one press selects it");
  ok(f.ratings === 1 && f.avg === "4.6" && f.text.includes("大家的评分") && !f.text.includes("只为收评分"), "ratings already given stay; a rating block with nothing but the stars is left out whole");
  ok(said.includes("没有放进去") && !said.includes("按了没反应"), "and the download says such parts were left out, with no warning about buttons since none is left");
  // a control the file's script does not draw yet (page numbers) is still in the file: the person downloading must be told
  const spec2 = { root: "s", elements: { s: { type: "Site", props: { brand: "x" }, children: ["h", "q"] }, h: { type: "Hero", props: { title: "t" } }, q: { type: "Pagination", props: { total: 120 } } }, state: {} } as never;
  await p.goto("about:blank"); await p.goto(APP + "#" + (await encodeShare({ spec: spec2, intent: "x", palette: null }))); await p.waitForTimeout(2500);
  const left = (readFileSync(await exportFrom(p, "left.html"), "utf8").match(/<button/g) ?? []).length; const said2 = await p.locator("#pg-toast").innerText();
  ok(left > 0 && said2.includes("按了没反应"), `a page that still has buttons needing script says so on download (${left} left)`);
}

// 2d. parts that work with script in the file: the page is whole without script (as drawn at download), and with script
//     the same components answer a press (count up, add up, copy) with nothing fetched; their words follow the page's language
{
  const { encodeShare } = await import("../../src/lib/share");
  const spec = { root: "s", elements: { s: { type: "Site", props: { brand: "x" }, children: ["h", "c", "q", "t"] }, h: { type: "Hero", props: { title: "t" } },
    c: { type: "CouponCode", props: { code: "WELCOME10", title: "首单九折" } }, q: { type: "Quantity", props: { label: "数量", value: 1, max: 5 } },
    t: { type: "SeatPrice", props: { title: "团体票", unitPrice: 120, currency: "CNY", min: 1, max: 10, value: 2 } } }, state: {} } as never;
  const share = await encodeShare({ spec, intent: "x", palette: null });
  await p.goto("about:blank"); await p.goto(APP + "#" + share); await p.waitForTimeout(2500);
  const file = await exportFrom(p, "live.html"); const said = await p.locator("#pg-toast").innerText(); const html = readFileSync(file, "utf8");
  ok(!said.includes("按了没反应") && !said.includes("没有放进去"), "a page whose script-only parts all come alive in the file gets no warning about dead buttons or left-out parts");
  ok((html.match(/\n<script>/g) ?? []).length === 1 && html.includes('<script type="application/json" id="kumi-live">'), `the file carries one script and its data (${Math.round(html.length / 1024)} KB in all)`);
  // without script: whole, and nothing to press that would do nothing
  const c0 = await b.newContext({ javaScriptEnabled: false }); const p0 = await c0.newPage(); await p0.goto("file://" + file);
  ok(await p0.locator(".k-coupon-value").innerText() === "WELCOME10" && await p0.locator(".k-coupon button").count() === 0 && await p0.locator(".k-seat-title").innerText() === "团体票", "with script off the page is whole: the code and the price are drawn, and no copy button is offered");
  await c0.close();
  // with script, offline
  const c1 = await b.newContext(); const p1 = await c1.newPage(); const asked: string[] = [], errs: string[] = [];
  await p1.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith("file:") || u.startsWith("data:")) return r.continue(); asked.push(u); return r.abort(); });
  p1.on("pageerror", (e) => errs.push(String(e).slice(0, 160))); await p1.goto("file://" + file); await p1.waitForTimeout(600);
  const qty = p1.locator(".k-qty input"); await p1.locator('.k-qty button[aria-label="增加数量"]').click();
  ok(await qty.inputValue() === "2", "plus on the quantity counts up in the file");
  const total = () => p1.locator(".k-seat").innerText(); const before = await total(); await p1.locator('.k-seat button[aria-label="增加人数"]').click(); await p1.waitForTimeout(900); const after = await total(); // the total counts up to its new figure
  ok(before.includes("240") && after.includes("360"), "the seat price adds up when a seat is added (2 × 120 → 3 × 120)");
  await p1.locator(".k-coupon button").click(); await p1.waitForTimeout(300);
  ok((await p1.locator('.k-coupon [role="status"]').innerText()).trim().length > 0, "the copy button is back and answers a press");
  const drawn = await p1.evaluate(() => { const el = document.querySelector(".k-qty-box button")!; const cs = getComputedStyle(el); return { w: el.getBoundingClientRect().width, radius: cs.borderRadius, display: getComputedStyle(document.querySelector(".k-island")!).display }; });
  ok(drawn.w >= 24 && drawn.display === "contents", `the live parts keep their styles (button ${Math.round(drawn.w)}px wide)`);
  ok(asked.length === 0 && errs.length === 0, `nothing is fetched and nothing breaks (${asked.length} requests, ${errs.join(" | ") || "no errors"})`);
  await c1.close();
  // every other type the script draws: drawn by its component in the file (not put back as a still), and its first
  // control answers (a control that changes nothing when used is the very thing this is for)
  const more: Record<string, Record<string, unknown>> = {
    ChoiceGroup: { title: "配送方式", options: [{ label: "到店自取" }, { label: "同城配送" }] }, RangeSlider: { label: "预算", min: 0, max: 100, value: 20 },
    SearchBox: { label: "找门店", options: [{ label: "上海静安店" }, { label: "杭州西湖店" }] }, TagInput: { label: "口味", tags: ["微辣"], suggestions: ["不辣", "中辣"] },
    PasswordField: { label: "新密码" },
    Accordion: { items: [{ q: "几点开门？", a: "早上九点。" }, { q: "能带宠物吗？", a: "可以。" }] }, CookieNotice: { text: "我们用 Cookie 记住你的语言。" },
    SizePicker: { title: "拿铁", currency: "JPY", sizes: [{ label: "S", amount: "240 ml", price: 480 }, { label: "M", amount: "350 ml", price: 560 }] },
    DeliveryCutoff: { cutoff: "15:00", shipDays: [1, 2, 3, 4, 5], leadDays: 1 },
    PlanPicker: { currency: "JPY", plans: [{ id: "a", name: "基础", monthly: 980, yearly: 9800, features: ["一个门店"] }, { id: "b", name: "专业", monthly: 2980, yearly: 29800, features: ["三个门店"], recommended: true }] },
    FeatureTabs: { items: [{ label: "预约", title: "网上预约", body: "选好时间就行。", image: "demo/studio-desk.webp" }, { label: "提醒", title: "到店提醒", body: "前一天发消息。", image: "demo/studio-room.webp" }] },
    CoverFlow: { items: [{ title: "湖边", image: "demo/stay-lake.webp" }, { title: "木屋", image: "demo/stay-cabin.webp" }, { title: "栈桥", image: "demo/stay-pier.webp" }] },
    ExpandGrid: { items: [{ title: "独木舟", body: "两人一条。", image: "demo/stay-canoe.webp" }, { title: "露营", body: "自带睡袋。", image: "demo/stay-tents.webp" }] },
    // with pictures (the app's own example photos stand in for a person's)
    FilterGallery: { title: "作品", items: [{ title: "拿铁", tag: "咖啡", image: "demo/cafe-pour.webp" }, { title: "可颂", tag: "面包", image: "demo/cafe-plate.webp" }] },
    ProductZoom: { src: "demo/cafe-beans.webp", alt: "咖啡豆" }, ProductHotspots: { image: "demo/cafe-lamp.webp", alt: "店内", spots: [{ x: 30, y: 40, label: "吊灯", text: "手工玻璃" }] },
  };
  const { LIVE_TYPES } = await import("../../src/live/parts");
  ok(LIVE_TYPES.every((t) => t in more || ["CouponCode", "SeatPrice", "Quantity"].includes(t)), "every type the script draws is tried in a downloaded file");
  const spec3 = { root: "s", elements: { s: { type: "Site", props: { brand: "x" }, children: ["h", ...Object.keys(more)] }, h: { type: "Hero", props: { title: "t" } },
    ...Object.fromEntries(Object.entries(more).map(([type, props]) => [type, { type, props }])) }, state: {} } as never;
  await p.goto("about:blank"); await p.goto(APP + "#" + (await encodeShare({ spec: spec3, intent: "x", palette: null }))); await p.waitForTimeout(2500);
  const file3 = await exportFrom(p, "live-more.html"); const said3 = await p.locator("#pg-toast").innerText();
  const c3 = await b.newContext(); const p3 = await c3.newPage(); const asked3: string[] = [], errs3: string[] = [];
  await p3.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith("file:") || u.startsWith("data:")) return r.continue(); asked3.push(u); return r.abort(); });
  p3.on("pageerror", (e) => errs3.push(String(e).slice(0, 160))); await p3.goto("file://" + file3); await p3.waitForTimeout(800);
  const dead: string[] = [];
  for (const type of Object.keys(more)) {
    const part = p3.locator(`.k-island[data-island="${type}"]`);
    if ((await part.getAttribute("data-live")) !== "") { dead.push(type + " not drawn"); continue; }
    const snap = () => part.evaluate((el) => (el as HTMLElement).innerText + "|" + [...el.querySelectorAll("input")].map((i) => `${i.type}:${i.checked ? 1 : 0}:${i.value}`).join(",") + "|" + [...el.querySelectorAll("[aria-expanded],[aria-pressed],[aria-checked],[aria-selected]")].map((x) => ["aria-expanded", "aria-pressed", "aria-checked", "aria-selected"].map((a) => x.getAttribute(a)).join("")).join(","));
    const before = await snap();
    const kind = await part.evaluate((el) => {
      const all = [...el.querySelectorAll<HTMLButtonElement>("button")].filter((x) => !x.disabled);
      const btn = all.find((x) => ["aria-pressed", "aria-expanded", "aria-checked", "aria-selected"].some((a) => x.getAttribute(a) === "false")) ?? all[0]; if (btn) { btn.click(); return "button"; } // one that is not already on
      const pick = [...el.querySelectorAll<HTMLInputElement>("input[type=radio],input[type=checkbox]")].filter((x) => !x.checked).pop(); if (pick) { pick.click(); return "choice"; }
      return el.querySelector("input[type=range]") ? "range" : el.querySelector("input") ? "text" : "none";
    });
    if (kind === "range") { await part.locator("input[type=range]").first().focus(); await p3.keyboard.press("ArrowRight"); }
    if (kind === "text") { await part.locator("input").first().fill("静"); }
    if (kind === "none") continue; // nothing to press: it only has to be drawn (a delivery cut-off works itself out from the clock)
    await p3.waitForTimeout(500);
    if ((await snap()) === before) dead.push(`${type} (${kind}) did not answer`);
    // what a part shows only after a press must be styled too: a hotspot's note is laid over the picture
    if (type === "ProductHotspots" && (await part.evaluate((el) => { const note = el.querySelector(".k-spot-note"); return note ? getComputedStyle(note).position : "none"; })) === "static") dead.push("ProductHotspots' opened note is not styled");
    // a choice kept in page state (which plan is picked) is kept in the file too
    if (type === "PlanPicker") { await part.locator('.k-plan[aria-checked="false"]').first().click(); await p3.waitForTimeout(300); if ((await part.locator('.k-plan[aria-checked="true"]').innerText()).includes("专业")) dead.push("PlanPicker did not keep the plan that was picked"); }
    await p3.keyboard.press("Escape");
  }
  const pics = await p3.evaluate(() => { const imgs = [...document.querySelectorAll<HTMLImageElement>(".k-island img")]; return { n: imgs.length, bad: imgs.filter((i) => !i.src.startsWith("data:") || !i.complete || !i.naturalWidth).length, first: document.querySelector<HTMLImageElement>('[data-island="ProductHotspots"] img')?.src.slice(40, 140) ?? "" }; });
  const html3 = readFileSync(file3, "utf8");
  ok(pics.n >= 3 && pics.bad === 0 && pics.first.length === 100 && html3.split(pics.first).length === 2, `the parts' pictures are drawn from inside the file, and a picture is in the file once, not again in the part's settings (${pics.n} pictures, ${pics.bad} not from the file, the hotspot picture ${html3.split(pics.first).length - 1}×)`);
  const nowhere = await p3.evaluate(() => [...document.querySelectorAll<HTMLElement>(".k-plans-foot button")].filter((x) => x.offsetParent !== null).length);
  ok(nowhere === 0 && said3.includes("没有去处"), "a button with nowhere to go on a page of its own (the plan picker's “continue”) is not shown in the file, and the download says so");
  ok(dead.length === 0, `each of them is drawn by its component and answers when used (${dead.join("; ") || Object.keys(more).length + " types"})`);
  ok(asked3.length === 0 && errs3.length === 0 && !said3.includes("按了没反应"), `with nothing fetched, nothing broken and no warning about dead buttons (${asked3.length} requests, ${errs3.join(" | ") || "no errors"})`);
  await c3.close();
  // in English the parts speak English
  await p.goto("about:blank"); await p.goto(APP.replace("lang=zh", "lang=en") + "#" + share); await p.waitForTimeout(2500);
  const en = await exportFrom(p, "live-en.html"); const c2 = await b.newContext(); const p2 = await c2.newPage(); await p2.goto("file://" + en); await p2.waitForTimeout(600);
  const words = await p2.evaluate(() => [...document.querySelectorAll(".k-island button")].map((x) => (x.getAttribute("aria-label") ?? "") + (x.textContent ?? "")).join(" | "));
  ok(!/[\u4e00-\u9fff]/.test(words.replace(/数量/g, "")) && /copy/i.test(words), `downloaded from the English app, the parts' own words are English (${words.slice(0, 90)})`);
  await c2.close();
}

// 3. the person's own photo at intake ends up in the page and in the file
await p.goto(APP); await p.waitForTimeout(2000);
await p.locator(".start-eg button").first().click(); await p.waitForTimeout(800);
ok((await p.locator(".start-photos input[type=file]").count()) === 1, "the intake asks for the person's own photos");
const before = await p.locator(".start-work .start-stage img").count();
await p.locator(".start-photos input[type=file]").setInputFiles("public/demo/cafe-pour.webp"); await p.waitForTimeout(1500);
ok((await p.locator(".start-photos li").count()) === 1 && before === 0, "a chosen photo is listed with a field for what it shows");
ok((await p.locator(".start-work .start-stage img[src^='data:image/jpeg']").count()) >= 1, "and the page being built now shows it");
await p.locator(".start-photos li input").fill("手冲咖啡的吧台");
// 3a. a description they already have is sorted into the fields, in their own words
await p.locator(".start-paste > summary").first().click();
await p.locator(".start-paste textarea").first().fill("三轩茶屋的自家烘焙咖啡店，每天现烤。\n手冲 今日豆子 ¥650\n拿铁 ¥580\n营业时间：周三至周一 8:00–20:00，周二休息\n地址：东京都世田谷区三轩茶屋 2-14-3\n电话 03-1234-5678\n随便一句认不出来的");
await p.locator(".start-paste button").first().click(); await p.waitForTimeout(900);
const live = await p.locator(".start-work .start-stage").innerText();
ok(live.includes("¥650") && live.includes("三轩茶屋 2-14-3") && live.includes("周二休息"), "pasted prices, hours and address appear in the page being built");
ok(!live.includes("随便一句认不出来的") && (await p.locator(".start-paste [role=status]").innerText()).length > 0, "a line that fits no field is left out, and the person is told");
writeFileSync(join(dir, "note.txt"), "not a picture");
await p.locator(".start-photos input[type=file]").setInputFiles(join(dir, "note.txt")); await p.waitForTimeout(600);
ok((await p.locator(".start-photos li").count()) === 1 && (await p.locator(".start-photos [role=status]").innerText()).length > 0, "a file that is not a picture is refused with a reason");
await p.locator(".start-go button.primary").click(); await p.waitForTimeout(1500);
const own = readFileSync(await exportFrom(p, "own.html"), "utf8");
ok(/<img[^>]+alt="手冲咖啡的吧台"[^>]+src="data:image\/jpeg|<img[^>]+src="data:image\/jpeg[^>]+alt="手冲咖啡的吧台"/.test(own), "the exported file carries the person's photo with the description they wrote");

// 4. the page as drawn is checked in this browser, and that line never ends up in the file
ok(await p.locator(".pg-rendered").count() === 1 && !(await p.locator(".pg-rendered").innerText()).includes("…"), `the page view reports a check of the drawn page (${((await p.locator(".pg-rendered").textContent()) ?? "").replace(/\n+/g, " / ").slice(0, 200)})`);
ok(!own.includes('class="pg-rendered"'), "the check line is not part of the downloaded file");
// 5b. the check page reaches no outside host just by being opened; the pinned build of the bookmark is asked for
//     (one small file on the CDN the bookmark loads from) only when its card is opened
{
  const c = await b.newContext(); const pg = await c.newPage(); const out: string[] = [];
  pg.on("request", (r) => { const h = new URL(r.url()).host; if (!h.startsWith("localhost") && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) out.push(h); });
  await pg.goto(APP + "&view=gate"); await pg.waitForTimeout(2500);
  const opening = [...out];
  await pg.locator("details.gt-bm summary").click(); await pg.waitForTimeout(1500);
  ok(opening.length === 0 && out.includes("cdn.jsdelivr.net"), `opening the check page asks no outside host (${opening.join() || "none"}); opening the bookmark card asks for its pinned build`);
  await c.close();
}

await b.close();

// 5. a share link leaves the person's own photos out and says how many; without that it would not fit in an address
{
  const { encodeShare, decodeShare, withoutEmbeddedPictures } = await import("../../src/lib/share");
  const photo = "data:image/jpeg;base64," + (await import("node:crypto")).randomBytes(150_000).toString("base64");
  const spec = { root: "s", elements: { s: { type: "Site", props: { brand: "x" }, children: ["h", "g", "g2"] }, h: { type: "Hero", props: { title: "t", layout: "photo", images: [{ src: photo, alt: "a" }] } },
    g: { type: "Gallery", props: { images: [{ src: photo, alt: "b" }, { src: "./demo/cafe-pour.webp", alt: "c" }] } }, g2: { type: "Gallery", props: { images: [{ src: photo, alt: "d" }] } } }, state: {} } as never;
  const slim = withoutEmbeddedPictures(spec); const els = (slim.spec as { elements: Record<string, { props: Record<string, unknown>; children?: string[] }> }).elements;
  ok(slim.dropped === 3 && !JSON.stringify(slim.spec).includes("data:image"), "three embedded photos are taken out and counted");
  ok(!els.h.props.layout && !els.h.props.images && !els.g2 && !els.s.children!.includes("g2") && (els.g.props.images as unknown[]).length === 1, "a picture layout with no picture left falls back, an emptied photo section goes, an ordinary picture stays");
  const full = await encodeShare({ spec, intent: "x", palette: "p" }), lean = await encodeShare({ spec: slim.spec, intent: "x", palette: "p" });
  ok(lean.length < 2000 && full.length > 100_000 && (await decodeShare("#" + lean))?.intent === "x", `the link is ${lean.length} characters instead of ${full.length}`);
  const odd = withoutEmbeddedPictures({ root: "c", elements: { c: { type: "Card", props: { title: "t", image: photo, steps: [{ title: "a", image: photo }], before: { label: "b", image: photo } } } }, state: {} } as never);
  ok(odd.dropped === 3 && !JSON.stringify(odd.spec).includes("data:image") && JSON.stringify(odd.spec).includes('"label":"b"'), "a picture kept under any other setting (image, a step's image, a before/after) is taken out too, and its owner stays");
  ok(withoutEmbeddedPictures(slim.spec).dropped === 0 && (spec as { elements: { h: { props: { images: unknown[] } } } }).elements.h.props.images.length === 1, "a page without embedded photos is left as it is, and the page itself is not changed");
}
// 6. sorting a pasted description: every value is a line of the person's own text
{
  const { factsFromText } = await import("../../src/engine/intake");
  const en = factsFromText("Family bakery since 1998, fresh bread every morning.\nSourdough loaf $7.50\nCroissant $3\nOpen Tue–Sun 7am – 3pm, closed Mondays\n215 Maple Street, Portland\n(503) 555-0142");
  ok(en.facts.offers?.length === 2 && en.facts.offers[0].price === "$7.50" && en.facts.phone === "(503) 555-0142" && en.facts.address === "215 Maple Street, Portland" && /closed Mondays/.test(en.facts.hours ?? ""), "English: prices, phone, address and hours are told apart");
  const es = factsFromText("Peluquería de barrio, sin cita los sábados.\nCorte 14 €\nHorario: lunes a viernes 10:00–19:30\nCalle Mayor 12, Madrid\nTel. 912 345 678");
  ok(es.facts.offers?.[0].price === "14 €" && es.facts.address === "Calle Mayor 12, Madrid" && es.facts.phone === "912 345 678" && es.facts.hours === "lunes a viernes 10:00–19:30", "Spanish too");
  const ja = factsFromText("自家焙煎のコーヒー店です。毎朝焙煎しています。\nハンドドリップ ¥650\n営業時間：水曜〜月曜 8:00–20:00、火曜定休\n東京都世田谷区三軒茶屋2丁目14-3");
  ok(ja.facts.offers?.[0].price === "¥650" && /火曜定休/.test(ja.facts.hours ?? "") && /三軒茶屋/.test(ja.facts.address ?? ""), "Japanese too");
  const none = factsFromText("ok\n2024\n" + "x".repeat(400));
  ok(Object.keys(none.facts).length === 0 && none.rest.length === 3, "text with nothing recognisable fills nothing");
  // what must not be mistaken: a wrong guess here would be printed on a public page
  const trap = factsFromText("成立于 2015-03-12\n订单号 20241201-0001-8891\n2024 年 12 月 1 日起调价\n传真 010-6417 6111\n邮编 154-0024\nFax 03-1234-5679\n8:00\nOpen kitchen and a wood oven since 2010");
  ok(!trap.facts.phone && !trap.facts.address && !trap.facts.hours && !trap.facts.offers, `dates, order numbers, fax numbers and post codes are nobody's phone, address or hours (${JSON.stringify(trap.facts)})`);
  const lab = factsFromText("地址：三里屯太古里南区\n营业时间：周三至周一 8:00–20:00，周二休息\n电话：010-6417 6110\n邮箱：hi@x.cn\n周末套餐 ¥200\n8:00–20:00\nOpen 7 days");
  ok(lab.facts.address === "三里屯太古里南区" && lab.facts.phone === "010-6417 6110" && lab.facts.email === "hi@x.cn" && lab.facts.offers?.[0].name === "周末套餐" && /周二休息.*8:00–20:00.*Open 7 days/.test(lab.facts.hours ?? ""), "a label names the field and is taken off; a priced line with a day word is still a price; a bare time range is hours");
  const two = factsFromText("Tel: +81 3-1234-5678\n13800138000\n3 rue de la Paix, Paris\nAv. Diagonal 211, Barcelona");
  ok(two.facts.phone === "+81 3-1234-5678" && two.facts.address === "3 rue de la Paix, Paris" && two.rest.length === 2, "the first phone and the first address win; later ones are left out, not merged");
  const big = factsFromText(("菜 ¥1\n").repeat(5000) + "x".repeat(100_000));
  ok((big.facts.offers?.length ?? 0) <= 80, "a very long paste is bounded");
  // what a request already says, and the lists a person writes
  const { readFacts, parseOffers, parsePeople, businessSite } = await import("../../src/engine/intake");
  const { SpecBuilder } = await import("../../src/engine/spec");
  const rf = readFacts("A website for my bakery, Crumb & Co, open Tue–Sun 7am–3pm, 215 Maple Street, phone 555 010 0199");
  ok(rf.name === "Crumb & Co" && /Tue–Sun 7am–3pm/.test(rf.hours ?? "") && rf.address === "215 Maple Street" && /555 010 0199/.test(rf.phone ?? ""), `a name, hours, address and phone written into the request are read from it (${JSON.stringify(rf).slice(0, 140)})`);
  ok(readFacts("给我的花店做个网站，叫小满花房，电话 021-5555-0101").name === "小满花房" && readFacts("カフェのホームページ。店名は青葉珈琲、営業は毎日 8:00–18:00").name === "青葉珈琲", "a name after 叫 or 店名は is read too");
  const site = (text: string, facts?: object) => { const b = new SpecBuilder(); const r = businessSite(b, text, facts as never); return { els: Object.values((b as never as { elements: Record<string, { type: string; props: Record<string, unknown> }> }).elements), key: r.key }; };
  const bare = site("A website for my bakery");
  ok(!JSON.stringify(bare.els).includes("A website for my bakery"), "a request is never used as the shop's name");
  const groups = parseOffers("Coffee:\nLatte $5\nFlat white $5\n[Food]\nToast $7");
  ok(groups.length === 3 && groups[0].group === "Coffee" && groups[2].group === "Food" && groups[2].price === "$7", "a line ending in a colon or in brackets is a heading for the lines under it");
  const ppl = parsePeople("田中一郎，院长，周六也看诊\nMika — stylist\n\n  ");
  ok(ppl.length === 2 && ppl[0].role === "院长" && ppl[0].note === "周六也看诊" && ppl[1].name === "Mika" && ppl[1].role === "stylist", "people are read one a line: name, what they do, one more thing");
  const tiedFacts = { name: "Shop", offers: [{ name: "Bouquet", price: "$30" }, { name: "Table flowers", price: "$45" }, { name: "Delivery", price: "$5" }], phone: "555 010 0199",
    images: [{ src: "./a.webp", alt: "front" }, { src: "./b.webp", alt: "a bouquet", of: "Bouquet" }, { src: "./c.webp", alt: "table flowers", of: "Table flowers" }, { src: "./d.webp", alt: "stray", of: "Not sold here" }], people: [{ name: "Ana", role: "florist" }] };
  const t = site("a flower shop website", tiedFacts);
  const cards = t.els.find((e) => e.type === "PictureList")?.props.items as { name: string; image: { src: string } }[] | undefined;
  const hero = t.els.find((e) => e.type === "Hero")?.props.images as { src: string }[] | undefined;
  ok(cards?.length === 2 && cards[0].image.src === "./b.webp" && (t.els.find((e) => e.type === "PriceMenu")?.props.groups as { items: { name: string }[] }[])[0].items.map((x) => x.name).join() === "Delivery", "pictures tied to things for sale become picture cards; what has no picture stays in the list");
  ok(!!hero && hero.every((x) => x.src === "./a.webp" || x.src === "./d.webp") && !JSON.stringify(hero).includes("b.webp"), "a tied picture is not also used on the first screen; one tied to nothing that is sold counts as a picture of the place");
  ok((t.els.find((e) => e.type === "PeopleList")?.props.people as { name: string }[])?.[0].name === "Ana", "people given are introduced");
  ok(!site("a flower shop website", { ...tiedFacts, images: tiedFacts.images.slice(0, 2), people: [] }).els.some((e) => e.type === "PictureList" || e.type === "PeopleList"), "one tied picture alone makes no card row, and no people means no such section");
  const all = JSON.stringify(en.facts) + JSON.stringify(es.facts) + JSON.stringify(ja.facts);
  ok(!/undefined|null/.test(all), "no empty value is passed on");
}
if (failed) { console.log(`\n✗ ${failed} failed`); process.exit(1); }
console.log("\nexport: all passed");
