/**
 * The customise page (工作台 → 定制), for a website and for a page to work in: every choice shown as a picture is the page
 * the person then gets, and still is after a reload; every step can be reached; what is added to a person's website
 * brings no names, prices or figures of ours; a picture that cannot be read is said to be so.
 *   npm run test:studio   (needs the built app on :4173)
 */
import { chromium, type Page } from "playwright-core";
import { findChrome } from "../../src/check/page/node";
import { samples } from "../../src/data/samples";

let fails = 0;
const ok = (c: boolean, m: string, got?: unknown) => { console.log(`${c ? "✓" : "✗"} ${m}${c ? "" : `: ${JSON.stringify(got)?.slice(0, 900)}`}`); if (!c) fails++; };
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const errors: string[] = [];
const look = (p: Page, sel: string) => p.evaluate((sel) => {
  const e = document.querySelector<HTMLElement>(sel); if (!e) return "nothing drawn"; const s = getComputedStyle(e);
  return [...e.style].filter((v) => v.startsWith("--")).sort().map((v) => `${v}: ${s.getPropertyValue(v).trim()}`).join(" | ") + " | " + (e.closest("[data-density]")?.getAttribute("data-density")) + " | " + (e.querySelector("[data-kstyle]") ?? e.closest("[data-kstyle]"))?.getAttribute("data-kstyle");
}, sel);
const PAGE = ".pg-preview";
const VIEW = ".st-page > .thumb"; // the large page beside the choices
const studio = async (p: Page) => { await p.locator(".tb-more > summary").first().click(); await p.locator(".tb-pop-group button", { hasText: "定制" }).first().click(); await p.locator(".st-steps").waitFor(); await p.waitForTimeout(900); };
const start = async (example: number) => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: "zh-CN" }), p = await c.newPage(); p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.locator(".start-eg button").nth(example).click(); await p.locator(".start-work .k-btn.lp-big").click(); await p.waitForTimeout(700); await studio(p); return p;
};
const step = async (p: Page, name: string) => { await p.locator(".st-steps button", { hasText: name }).click(); await p.waitForTimeout(700); };
const seePage = async (p: Page) => { await p.locator(".tb-nav button", { hasText: "这一页" }).first().click(); await p.waitForTimeout(1200); };
/** the picture that was pressed, the page then, and the page after a reload */
const same = async (p: Page, what: string, picture: string) => {
  await seePage(p); const page = await look(p, PAGE); await p.reload(); await p.waitForTimeout(1300); const again = await look(p, PAGE);
  const apart = (x: string, y: string) => { const o = new Set(y.split(" | ")); return x.split(" | ").filter((v) => !o.has(v)); };
  ok(page === picture && again === page, what, { "picture, not page": apart(picture, page), "page, not after a reload": apart(page, again) });
};

for (const [what, example, steps] of [["website", 0, 4], ["page to work in", 3, 5]] as const) {
  { const p = await start(example); let n = 1; while (await p.locator(".st-nav .primary").count()) { await p.locator(".st-nav .primary").click(); await p.waitForTimeout(400); n++; }
    ok(n === steps && await p.locator(".st-gate li").count() > 0, `${what}: “next” leads through all ${steps} steps to the last one`, n);
    await step(p, "方向"); const gap = await p.evaluate(() => Math.round(document.querySelector(".st-page")!.getBoundingClientRect().width - document.querySelector(".st-page .thumb > div")!.getBoundingClientRect().width));
    ok(gap >= 0 && gap <= 20 && await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight), `${what}: the page fills its box, and the window itself does not scroll`, gap); await p.context().close(); }
  for (const i of [1, 2]) { const p = await start(example); const card = p.locator(".st-dirs .st-tile").nth(i), before = await look(p, VIEW); await card.hover(); await p.waitForTimeout(700); const picture = await look(p, VIEW), name = await card.locator("b").first().innerText(); await p.mouse.move(700, 20); await p.waitForTimeout(400); ok(await look(p, VIEW) === before, `${what}: pointing at “${name}” only shows it`); await card.click(); await p.waitForTimeout(900); if (what === "website") { await seePage(p); ok(await p.getByRole("button", { name: "回去补内容" }).count() === 0, `website: choosing “${name}” here counts as made by hand`); }
    await same(p, `${what}: direction “${name}” is the page one gets, also after a reload`, picture); await p.context().close(); }
}
// a website's colours, a logo's, and back
{ const p = await start(0); await step(p, "配色"); await p.locator('.st-tile[data-colours="lib-film-cinema"]').hover(); await p.waitForTimeout(700); const tried = await look(p, VIEW); await p.locator('.st-tile[data-colours="lib-film-cinema"]').click(); await p.waitForTimeout(500); ok(await look(p, VIEW) === tried, "website: colours pointed at look as they do once chosen", tried); await same(p, "website: colours alone reach the page", await look(p, VIEW));
  await studio(p); await step(p, "配色"); await p.locator(".st-hex input").fill("#0f766e #111827"); await p.locator(".st-hex button").click(); await p.waitForTimeout(700); const picture = await look(p, VIEW); ok(picture.includes("#0f766e"), "website: a logo's colours take the place of colours chosen before", picture);
  await p.locator(".st-hex input").fill("#7c2d12 #1c1917"); await p.locator(".st-hex button").click(); await p.waitForTimeout(600); const second = await look(p, VIEW); ok(second.includes("#7c2d12"), "website: and a second logo's the place of the first", second);
  { await p.locator(".tb-nav button", { hasText: "编辑" }).first().click(); await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(600); const one = await look(p, ".ed-canvas"); await p.getByRole("button", { name: "重做" }).first().click(); await p.waitForTimeout(600); const two = await look(p, ".ed-canvas");
    ok(one.includes("#0f766e") && two.includes("#7c2d12"), "undo and redo walk between two logos", [one.includes("#0f766e"), two.includes("#7c2d12")]); await studio(p); await step(p, "配色"); }
  // the page changes while a logo is still being read: the change stays, and it is said
  await p.evaluate(() => { const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!; Object.defineProperty(HTMLImageElement.prototype, "src", { ...d, set(v: string) { if (v.startsWith("blob:")) setTimeout(() => d.set!.call(this, v), 1500); else d.set!.call(this, v); } }); });
  await p.locator(".st-brand input[type=file]").setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="#6d28d9"/></svg>') });
  await p.locator('.st-tile[data-colours="lib-film-tide"]').click(); await p.waitForTimeout(2300); const kept = await look(p, VIEW); ok(!kept.includes("#6d28d9") && (await p.locator("body").innerText()).includes("页面已经变了"), "a logo read too late does not undo what was chosen meanwhile");
  await p.locator(".st-hex input").fill("#0f766e #111827"); await p.locator(".st-hex button").click(); await p.waitForTimeout(600);
  await seePage(p); const label = async () => (await p.locator(".look-now").first().innerText()).trim(); const shown = await label(); ok(shown !== "风格自带", "the look switch does not call a logo's colours the style's own", shown);
  await p.locator(".look-colours > summary").click(); await p.locator(".look-pick").first().click(); await p.waitForTimeout(600); ok(await label() === "风格自带" && !(await look(p, PAGE)).includes("#0f766e"), "and “the style's own” brings them back", await look(p, PAGE));
  await p.getByRole("button", { name: "编辑这一页" }).click(); await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(600); const undone = await look(p, ".ed-canvas"); await p.getByRole("button", { name: "重做" }).first().click(); await p.waitForTimeout(600); ok(undone.includes("#0f766e") && !(await look(p, ".ed-canvas")).includes("#0f766e"), "undo brings the logo's colours back, redo takes them off", undone);
  await studio(p); await step(p, "配色"); await p.locator(".st-brand input[type=file]").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("not a picture") }); await p.waitForTimeout(2300); ok((await p.locator("body").innerText()).includes("这张图片打不开"), "a logo that cannot be read is said to be so");
  await p.context().close(); }
// every block the page offers a website, put on it
{ const p = await start(0); await step(p, "功能"); const chips = p.locator(".st-chip"), n = await chips.count(), names = await chips.allInnerTexts();
  for (let i = 0; i < n; i++) { if (!(await chips.nth(i).getAttribute("data-on"))) await chips.nth(i).click(); await p.waitForTimeout(60); }
  // one press takes a block away, and one press brings it back as it was
  await chips.first().click(); await p.waitForTimeout(400); const gone = await chips.first().getAttribute("data-on"); await p.locator(".st-toast .k-btn", { hasText: "撤销" }).click(); await p.waitForTimeout(400);
  ok(gone === null && await chips.first().getAttribute("data-on") !== null, "a block taken away here can be brought back at once");
  await seePage(p); const text = await p.locator(PAGE).innerText();
  // nothing of the sample data, no price or phone nobody gave
  const ours = [...new Set(Object.values(samples).flatMap((rows) => rows.flatMap((r) => Object.values(r).filter((v): v is string => typeof v === "string" && v.length >= 3 && !/^[\d-:T ]+$/.test(v)))))].filter((v) => text.includes(v));
  const money = text.match(/[¥￥$€]\s*\d[\d,.]*/g) ?? [];
  ok(n >= 12 && !names.some((x) => /关键数字|看板|AI|趋势/.test(x)), `website: ${n} blocks are offered, none of them a dashboard's`, names);
  ok(!ours.length && !money.length, "website: with all of them on the page there is no name, price or figure of ours", { ours: ours.slice(0, 8), money: money.slice(0, 8) });
  ok(await p.getByRole("button", { name: "回去补内容" }).count() === 0, "website: a page changed here counts as changed by hand"); await p.context().close(); }
// a finished example wears no named style: it is offered directions too, and can go back to how it looked
{ const c = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: "zh-CN" }), p = await c.newPage(); p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.getByRole("button", { name: "打开示例：咖啡店" }).click(); await p.waitForTimeout(1500); const before = await look(p, PAGE); const columns = (sel: string) => p.locator(`${sel} .k-hero`).first().evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length); const side = await columns(PAGE);
  await studio(p); const n = await p.locator(".st-dirs .st-tile").count(); ok(n > 10, "a page with no named style: every style is offered, the first is how it looks now", n);
  if (n > 10) {
    ok(await look(p, VIEW) === before, "a page with no named style: its own picture is the page", [await look(p, VIEW), before]);
    ok(side === 2 && await columns(VIEW) === 2, "a small picture is laid out like the page at its full width, not like a phone's", [side, await columns(VIEW)]);
    await step(p, "配色"); await p.locator('.st-tile[data-colours="lib-film-cinema"]').click(); await p.waitForTimeout(500); await p.locator('.st-tile[data-colours="own"]').click(); await p.waitForTimeout(500); ok(await look(p, VIEW) === before && await p.locator('.st-tile[aria-pressed="true"]').count() === 1, "a page with no named style: its own colours can be had back", await look(p, VIEW));
    await step(p, "方向"); await p.locator(".st-dirs .st-tile").nth(1).hover(); await p.waitForTimeout(700); const picture = await look(p, VIEW); await p.locator(".st-dirs .st-tile").nth(1).click(); await p.waitForTimeout(900);
    await seePage(p); ok(await look(p, PAGE) === picture, "a page with no named style: the direction chosen is the page", await look(p, PAGE));
    await p.getByRole("button", { name: "编辑这一页" }).click(); await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(700); await seePage(p); const back = await look(p, PAGE); ok(back === before, "undo gives a page with no named style its own look back", { got: back.split(" | ").filter((v) => !before.includes(v)) });
    await p.getByRole("button", { name: "编辑这一页" }).click(); await p.getByRole("button", { name: "重做" }).first().click(); await p.waitForTimeout(700); await seePage(p); ok(await look(p, PAGE) === picture, "and redo the direction", await look(p, PAGE)); }
  await c.close(); }
// mixing is offered only where the three directions are arranged differently
{ const p = await b.newPage({ viewport: { width: 1280, height: 900 }, locale: "zh-CN" }); const open = async (ask?: string) => { await p.goto("http://127.0.0.1:4173/?lang=zh&view=" + (ask ? "page" : "studio")); if (ask) { await p.locator(".tb-ask input, .tb input").first().fill(ask); await p.getByRole("button", { name: "生成" }).click(); await p.waitForTimeout(1500); await p.goto("http://127.0.0.1:4173/?lang=zh&view=studio"); } await p.locator(".st-dirs .st-tile").nth(2).waitFor(); return p.locator(".st-mix").count(); };
  const one = await open(), three = await open("电商订单后台"); ok(one === 0 && three === 1, "mixing arrangement and look is offered only when the arrangements differ", [one, three]); await p.close(); }
// the operator's review page: one press, one question to the model
{ const p = await b.newPage({ viewport: { width: 1280, height: 900 }, locale: "zh-CN" }); let asked = 0; p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/api/**", (r) => { const u = r.request().url(); if (u.includes("/status")) return r.fulfill({ json: { ready: true, model: "stub", accounts: false } }); if (!u.includes("/generate")) return r.fulfill({ status: 404, json: { error: "none" } }); asked++; const base = r.request().postDataJSON().base; return new Promise<void>((done) => setTimeout(() => void r.fulfill({ json: { spec: base, log: ["ok"], model: "stub" } }).then(done), 1200)); });
  await p.goto("http://127.0.0.1:4173/?lang=zh&view=review"); await p.waitForTimeout(1200); const go = p.locator(".rv-head .k-btn"); const before = asked; await go.dblclick(); await p.waitForTimeout(300); const held = await go.isDisabled(); await p.waitForTimeout(1800);
  const cards = await p.locator(".rv-card b", { hasText: "stub" }).count(); ok(asked - before === 1 && held && cards === 1 && !(await go.isDisabled()), "review: pressed twice, the model is asked once and answers once", { asked: asked - before, held, cards }); await p.close(); }
// the operator's back office on a phone: its text stands on the line of its heading
{ const p = await b.newPage({ viewport: { width: 390, height: 844 }, locale: "zh-CN" }); await p.goto("http://127.0.0.1:4173/?lang=zh&view=ops"); await p.locator(".op p").first().waitFor();
  const left = await p.evaluate(() => [".pg-h1", ".op > p"].map((q) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(q)!); return Math.round(r.getBoundingClientRect().left); })); ok(Math.abs(left[0] - left[1]) <= 1, "back office on a phone: heading and text start on one line", left); await p.close(); }
// arrangements of a page to work in: each differs from the others, and a denser one is denser
{ const p = await start(3); await step(p, "模板"); const names = await p.locator(".st-row b").allInnerTexts(); ok(names.length >= 2 && new Set(names).size === names.length, "page to work in: the arrangements offered differ", names);
  await p.locator('.st-row[aria-pressed="false"]').first().click(); await p.waitForTimeout(700); await p.locator(".st-steps button", { hasText: "质检" }).click(); await p.waitForTimeout(500); await p.locator(".st-actions .primary").click(); await p.waitForTimeout(700);
  const link = await p.locator(".st-link input").inputValue(), q = await p.context().newPage(); await q.goto(link); await q.waitForTimeout(2200); await seePage(p); ok(await look(q, PAGE) === await look(p, PAGE), "the shared link opens the same look", [await look(q, PAGE), await look(p, PAGE)]); await p.context().close(); }
ok(!errors.length, "no error on the way", errors);
await b.close(); console.log(fails ? `✗ studio: ${fails} failed` : "✓ studio: all passed"); process.exit(fails ? 1 : 0);
