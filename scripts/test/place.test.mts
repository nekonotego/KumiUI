/**
 * A block goes where the person points, and they can see where that is: dragged to any height of the page it lands on the
 * line that was shown, "+" adds where it was pressed, the arrows move it one place and the page follows.
 *   npm run test:place   (needs the built app on :4173)
 */
import { chromium, type Page } from "playwright-core";
import { findChrome } from "../../src/check/page/node";
let fails = 0; const ok = (good: boolean, what: string, got?: unknown) => { if (!good) fails++; console.log(`${good ? "✓" : "✗"} ${what}${good || got === undefined ? "" : `\n    ${JSON.stringify(got)}`}`); };
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] }), errors: string[] = [];
const open = async (phone = false, example = "打开示例：咖啡店") => {
  const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "zh-CN" } : { viewport: { width: 1440, height: 900 }, locale: "zh-CN" }), p = await c.newPage(); p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.getByRole("button", { name: example }).click(); await p.waitForTimeout(700); await p.getByRole("button", { name: "编辑这一页" }).click(); await p.locator(".ed-frame").first().waitFor(); await p.waitForTimeout(600); return p;
};
const order = (p: Page) => p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".ed-canvas .ed-frame:not([data-container]):not([data-type=Row])")].map((e) => e.dataset.type!));
const item = (p: Page, name: string) => p.locator(`.ed-item:has(> b:text("${name}"))`).first();
const drag = async (p: Page, from: { x: number; y: number }, x: number, y: number) => {
  await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move((from.x + x) / 2, y, { steps: 4 }); await p.mouse.move(x, y, { steps: 6 }); await p.waitForTimeout(150);
  const line = await p.locator(".ed-spot").evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(), s = document.querySelector(".ed-stage")!; return { y: Math.round(r.top + s.scrollTop), tall: r.height > r.width }; })[0]);
  await p.mouse.up(); await p.waitForTimeout(500); return line;
};
const newFrom = async (p: Page) => { await item(p, "营业时间").scrollIntoViewIfNeeded(); const a = (await item(p, "营业时间").boundingBox())!; return { x: a.x + 40, y: a.y + 40 }; };

// dragged to every height of the page, gaps and menu included: a line is shown, and it lands there
{ const p = await open(); const bad: unknown[] = []; let n = 0; const landed = new Set<number>(), was = await order(p);
  for (const scroll of [0, 700, 1500]) for (const y of [135, 260, 420, 610, 760, 865]) {
    const from = await newFrom(p); await p.locator(".ed-stage").evaluate((e, y) => e.scrollTo(0, y), scroll); await p.waitForTimeout(100);
    const bounds = await p.evaluate(() => { const s = document.querySelector(".ed-stage")!; return [...document.querySelectorAll<HTMLElement>('.ed-canvas .ed-frame:is([data-type=Hero],[data-type=Section],[data-type=Footer])')].map((e) => Math.round(e.getBoundingClientRect().top + s.scrollTop)); });
    const line = await drag(p, from, 760, y), now = await order(p), at = now.indexOf("OpeningHours"); n++; landed.add(at);
    const shown = line ? bounds.reduce((best, v, i) => (Math.abs(v - line.y) < Math.abs(bounds[best] - line.y) ? i : best), 0) : -1; // the line stands at the top of this part (or under the last)
    if (!line || at < 0 || now.length !== was.length + 1 || (shown !== at && !(at === was.length))) bad.push({ scroll, y, line, bounds, now });
    if (at >= 0) await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(200); if ((await order(p)).join() !== was.join()) bad.push("undo"); await p.getByRole("button", { name: "加一块", exact: true }).click(); await p.keyboard.press("Escape");
  }
  ok(!bad.length, `a new block dragged to ${n} heights of the page lands on the line that was shown`, bad.slice(0, 4)); ok([...landed].filter((x) => x >= 0).length === was.length + 1, `and every place between two blocks can be reached (${[...landed].sort()})`);
  // beside another one
  await p.locator(".ed-stage").evaluate((e) => e.scrollTo(0, 700)); const from = await newFrom(p); await p.locator(".ed-stage").evaluate((e) => e.scrollTo(0, 700)); const line = await drag(p, from, 1390, 450);
  const row = await p.evaluate(() => { const [a, o] = ["PriceMenu", "OpeningHours"].map((t) => document.querySelector(`.ed-frame[data-type="${t}"]`)!.getBoundingClientRect()); return { beside: o.left >= a.right - 2, level: Math.abs(o.top - a.top) < 4 }; });
  ok(!!line?.tall && row.beside && row.level, "dragged to the outer edge it stands beside the block there", [line, row]);
  // one that is on the page already
  await p.locator(".ed-stage").evaluate((e) => e.scrollTo(0, 700)); await p.waitForTimeout(200); const before = await order(p), box = (await p.locator('.ed-frame[data-type="Gallery"]').boundingBox())!; await drag(p, { x: box.x + 200, y: box.y + 40 }, 700, 260);
  ok((await order(p))[1] === "Gallery" && (await order(p)).length === before.length, "a block on the page can be dragged above another", [before, await order(p)]); await p.context().close(); }
// with any line of the layers chosen, what holds the page included, a pressed block is on the page
for (const example of ["打开示例：咖啡店", "tool"]) { const p = await open(false, "打开示例：咖啡店"); if (example === "tool") { await p.goto("http://127.0.0.1:4173/?lang=zh&view=edit"); await p.evaluate(() => sessionStorage.clear()); await p.reload(); await p.locator(".ed-frame").first().waitFor(); }
  const lost: string[] = []; await p.getByRole("button", { name: "图层", exact: true }).click(); const rows = await p.locator(".ed-layers button").count(), was = (await order(p)).length;
  for (let i = 0; i < rows; i++) { await p.getByRole("button", { name: "图层", exact: true }).click(); const row = p.locator(".ed-layers button").nth(i), name = await row.innerText(); await row.click(); await p.getByRole("button", { name: "加一块", exact: true }).click(); await item(p, "营业时间").click(); await p.waitForTimeout(250); if ((await order(p)).length !== was + 1) lost.push(name); await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(150); }
  ok(rows > 4 && !lost.length, `${example === "tool" ? "a page to work in" : "a website"}: a block added with any of its ${rows} layers chosen is on the page`, lost); await p.context().close(); }
// the same with the keyboard alone: chosen in the layers, added under it, moved
{ const p = await open(); const press = async (name: string) => { await p.getByRole("button", { name, exact: true }).first().focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(500); };
  await press("图层"); await p.locator(".ed-layers button", { hasText: "开场区" }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(500); await press("在下面加一块"); await item(p, "营业时间").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(700); const at1 = (await order(p)).indexOf("OpeningHours"); await press("下移"); 
  ok(at1 === 1 && (await order(p)).indexOf("OpeningHours") === 2, "with the keyboard alone a block is added where it is wanted and moved", [at1, await order(p)]); await p.context().close(); }
// "+" between two blocks; the arrows; the page follows
for (const phone of [false, true]) { const who = phone ? "phone" : "computer", p = await open(phone);
  if (!phone) { await p.locator(".ed-stage").evaluate((e) => e.scrollTo(0, 500)); await p.waitForTimeout(200); const y = await p.evaluate(() => document.querySelector('.ed-frame[data-type="Hero"]')!.getBoundingClientRect().bottom); await p.mouse.move(760, y - 60); await p.mouse.move(760, y - 3, { steps: 4 }); await p.locator(".ed-plus").click(); }
  else { await p.locator('.ed-canvas .k-site h1').first().click(); await p.waitForTimeout(700); await p.locator('.ed-here [aria-label="在下面加一块"]').click(); }
  await p.waitForTimeout(300); const said = await p.locator(".ed-where").innerText(), line = await p.locator(".ed-spot").count(); await item(p, "营业时间").click(); await p.waitForTimeout(900);
  ok(/青叶咖啡.*下面/.test(said) && line === 1 && (await order(p))[1] === "OpeningHours", `${who}: “+” adds the block where it was pressed, and says where that is`, [said, line, await order(p)]);
  const places = [(await order(p)).indexOf("OpeningHours")], lost: unknown[] = [];
  for (const way of ["下移", "下移", "上移", "上移", "上移"]) { await p.locator(`.ed-here [aria-label="${way}"]`).click(); await p.waitForTimeout(900); places.push((await order(p)).indexOf("OpeningHours"));
    const seen = await p.evaluate(() => { const s = document.querySelector(".ed-stage")!.getBoundingClientRect(), r = document.querySelector(".ed-frame[data-selected]")!.getBoundingClientRect(); return Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > Math.min(r.height, s.height) * 0.5; }); if (!seen) lost.push(places.at(-1)); }
  ok(places.join() === "1,2,3,2,1,0" && !lost.length, `${who}: each press of an arrow moves it one place, and it stays in view`, { places, lost });
  ok(await p.locator('.ed-here [aria-label="上移"]').isDisabled(), `${who}: at the top there is no “up” to press`);
  if (phone) { const low = await p.locator(".ed-here button, .ed-moves button").evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().height < 43.5).length), wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(low === 0 && wide <= 0, "phone: the arrows are a finger high and nothing is wider than the screen", [low, wide]); }
  await p.context().close(); }
// the editor shows the page as it will be: every part as wide as on the finished page, in every style. Why: parts added by
// hand once stood as strips a fifth of their width in the editor only, and nothing that checks "it was added" can see that
{ const p = await open(); await p.setViewportSize({ width: 1280, height: 900 });
  for (const name of ["营业时间", "方案选择", "文章列表", "信息列表", "按钮"]) { await p.getByRole("button", { name: "加一块", exact: true }).click(); await item(p, name).click(); await p.waitForTimeout(250); }
  const WIDE = `(() => { const site = document.querySelector("[data-kstyle].k-site").getBoundingClientRect(), k = 1280 / site.width; return [...document.querySelectorAll("[data-kstyle].k-site :is(.k-section, .k-section .k-frame, .k-hero, .k-hero h1, .k-band, .k-footer)")].flatMap((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width * k), Math.round((r.left - site.left) * k)]; }); })()`; // how wide, and how far in
  const LOOKS = `[...document.querySelectorAll("[data-kstyle].k-site main .k-section")].map((e) => { const c = getComputedStyle(e); return [c.backgroundColor, parseFloat(c.borderTopWidth) > 0 ? "line" : "none", c.paddingTop, c.paddingLeft, c.display].join(" "); })`; // and dressed the same
  const pick = p.locator(".tb-style select"), all = await pick.locator("option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean)), off: unknown[] = [];
  for (const st of all) { await pick.selectOption(st); await p.waitForTimeout(250); const here = await p.evaluate(WIDE) as number[], worn = await p.evaluate(LOOKS) as string[]; await p.getByRole("button", { name: "看完成的样子" }).click(); await p.waitForTimeout(350); const done = await p.evaluate(WIDE) as number[], page = await p.evaluate(LOOKS) as string[]; await p.getByRole("button", { name: "编辑这一页" }).click(); await p.locator(".ed-frame").first().waitFor(); await p.waitForTimeout(200);
    const bad = here.length !== done.length ? ["count", here.length, done.length] : here.map((w, i) => [i, w, done[i]]).filter(([, a, b]) => Math.abs(a - b) > 24); const dress = worn.map((x, i) => [i, x, page[i]]).filter(([, a, b]) => a !== b); if (bad.length || dress.length) off.push({ st, bad, dress: dress.slice(0, 2) }); }
  ok(all.length > 20 && !off.length, `in ${all.length} styles every part is as wide and as dressed in the editor as on the finished page`, off); await p.context().close(); }
ok(!errors.length, "no error on the way", errors);
await b.close(); console.log(fails ? `✗ place: ${fails} failed` : "✓ place: all passed"); process.exit(fails ? 1 : 0);
