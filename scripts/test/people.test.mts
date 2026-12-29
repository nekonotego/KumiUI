/**
 * Fifty people, each from the front door to the file they take away (people.data.ts). Every one of them is asked: is what
 * I said on my page, in my words? Is anything there that I did not say? Does the big button do something? Does the file
 * open with the network cut off and say the same? Then our own page check reads the file.
 *   npm run build && (cd dist && python3 -m http.server 4173 &) && npm run test:people
 * PEOPLE=3,17 runs only those; the pages, files and findings are left in /tmp/people.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright-core";
import { findChrome } from "../../src/check/page/node";
import { PEOPLE, type Person } from "./people.data";

const OUT = "/tmp/people"; mkdirSync(OUT, { recursive: true });
const only = process.env.PEOPLE?.split(",").map(Number);
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const LOCALE = { zh: "zh-CN", en: "en-US", ja: "ja-JP", es: "es-ES" };
const GAPS = /写在这里|Write .{0,30} here|goes here|ここに|Escribe aquí|va aquí/i;
const flat = (s: string) => s.replace(/\s+/g, " ");
const has = (text: string, want: string) => /[?]/.test(want) ? new RegExp(want).test(text) : flat(text).toLowerCase().includes(flat(want).toLowerCase());

async function walk(p: Page, x: Person, n: number, bad: (m: string) => void) {
  await p.goto(`http://127.0.0.1:4173/?lang=${x.lang}`);
  await p.locator("#start-in").fill(x.say);
  await p.locator(".start-top .start-ask button").first().click();
  await p.waitForTimeout(500);
  if (x.stays) {
    const told = await p.locator("body").innerText();
    if (!x.stays.test(told)) bad("wrote nothing usable and was not told what to do");
    return;
  }
  await p.locator(".start-work").waitFor({ timeout: 5000 });
  if (x.turn) { const turn = p.locator(".start-other button"); if (await turn.count()) { await turn.click(); await p.waitForTimeout(1200); await p.locator(".start-work").waitFor(); } else bad("writes in another language than the page will be in, and was not told"); }
  else if (await p.locator(".start-other").count()) bad("told the page will be in another language, and it is not");
  if (x.paste) { await p.locator(".start-paste summary").first().click(); await p.locator(".start-paste textarea").first().fill(x.paste); await p.locator(".start-paste button").first().click(); await p.waitForTimeout(300); }
  if (x.people) { await p.locator(".start-paste summary").nth(1).click(); await p.locator(".start-paste textarea").nth(1).fill(x.people); }
  for (const [k, v] of Object.entries(x.pick ?? {})) { const r = p.locator(`input[name="q-${k}"]`).nth(["visit", "book", "contact", "buy", "get"].indexOf(v)); if (await r.count()) await r.check({ force: true }); else bad(`never asked: ${k}`); }
  for (const [k, v] of Object.entries(x.fill ?? {})) { const f = p.locator(`#q-${k}`); if (await f.count()) await f.fill(v); else bad(`no box for: ${k}`); }
  if (x.photos) await p.locator(".start-photos input[type=file]").setInputFiles(Array.from({ length: x.photos }, (_, i) => `public/demo/${PICS[i % PICS.length]}`));
  await p.waitForTimeout(x.photos ? 1500 : 200);
  await p.locator(".start-work").screenshot({ path: `${OUT}/${n}-ask.png` }).catch(() => {});
  await p.locator(".start-work .k-btn.lp-big").click();
  await p.locator(".pg-preview").waitFor({ timeout: 8000 });
  await p.waitForTimeout(1200);
  const site = await p.locator(".pg-preview .k-site").count() > 0;
  if (site === !!x.tool) bad(x.tool ? "asked for a page to work in, got a website" : "asked for a website, got a page to work in");
  for (const g of x.gripe ?? []) {
    const look = () => p.evaluate(() => { const e = document.querySelector(".pg-preview")!; return [e, e.querySelector(".k-site")].flatMap((x) => (x ? [...x.attributes].map((a) => a.name + a.value) : [])).join(); });
    const was = await look(), c = p.locator(".tb-cmd input"); await c.fill(g); await c.press("Enter"); await p.waitForTimeout(900);
    if (await look() === was && !(x.tool && (await p.locator("#pg-toast").textContent())?.trim())) bad(`said “${g}” and nothing about the look changed`);
  }
  const text = await p.locator(".pg-preview").innerText(), wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await p.locator(".pg-preview").screenshot({ path: `${OUT}/${n}.png` });
  if (wide > 1) bad(`the page is ${wide}px wider than the screen`);
  if (/\b(undefined|NaN|null)\b|\[object/.test(text)) bad("code words on the page");
  const empty = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".pg-preview .k-kanban")].filter((k) => k.offsetHeight > 0 && !k.querySelector(".k-card")).length);
  if (empty) bad("a board with nothing on it");
  if (!x.tool && /(^|\n)\s*—\s*(\n|$)/.test(text)) bad("a dash stands where nothing was given");
  const split = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".pg-preview .k-site :is(h1, h2, h3, .st-name, .k-btn)")].filter((h) => h.getBoundingClientRect().width > 20 && (h.closest(".k-frame-head")?.getBoundingClientRect().width ?? 99) > 20).flatMap((h) => { const w = document.createTreeWalker(h, 4), out: string[] = []; for (let n = w.nextNode(); n; n = w.nextNode()) for (const m of (n.textContent ?? "").matchAll(/[A-Za-zÀ-ÿ]{3,14}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const tops = new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top / 8))); if (tops.size > 1 && getComputedStyle(h).writingMode === "horizontal-tb") out.push(m[0]); } return out; }));
  if (split.length) bad(`a word broken in the middle: ${split.join(", ")}`);
  const over = await p.evaluate(() => { const all = [...document.querySelectorAll<HTMLElement>(".pg-preview .k-site :is(.k-section-title, .st-name, .st-price, dd, dt, .k-hero h1, .k-hero-lead)")].filter((e) => e.offsetWidth > 20); return all.flatMap((x, i) => all.slice(i + 1).filter((y) => { if (x.contains(y) || y.contains(x)) return false; const g = document.createRange(); g.selectNodeContents(x); const q = g.getBoundingClientRect(); g.selectNodeContents(y); const r = g.getBoundingClientRect(); return Math.min(q.right, r.right) - Math.max(q.left, r.left) > 4 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > Math.max(8, Math.min(q.height, r.height) * 0.6); }).map((y) => `${x.innerText.slice(0, 16)} / ${y.innerText.slice(0, 16)}`)); });
  if (over.length) bad(`words on top of words: ${over.slice(0, 3).join(" | ")}`);
  const judge = (t: string, where: string) => {
    for (const k of x.keep ?? []) if (!has(t, k)) bad(`${where}: said “${k}”, not there`);
    for (const k of x.not ?? []) if (has(t, k)) bad(`${where}: “${k}” is there, never asked for`);
    // a number nobody gave
    if (!x.tool) { const said = [x.say, x.paste, x.people, ...Object.values(x.fill ?? {})].join(" ").replace(/[,，\s-]/g, ""); const odd = [...new Set(t.replace(/[,，]/g, "").match(/\d{2,}/g) ?? [])].filter((d) => !said.includes(d)); if (odd.length) bad(`${where}: numbers nobody gave: ${odd.slice(0, 6).join(" ")}`); }
  };
  judge(text, "page");
  if (x.tool) return;
  const line = flat(await p.locator(".tb-sub, .pg-rendered").allInnerTexts().then((all) => all.join(" "))); if (/[\u4e00-\u9fff]/.test(line) && (x.lang === "en" || x.lang === "es")) bad(`Chinese in the bar: ${line.slice(0, 40)}`);
  if (GAPS.test(text)) bad(`marked gaps left on the page: ${flat(text).match(GAPS)?.[0]}`);
  // the biggest button goes somewhere that exists
  const go = await p.evaluate(() => { const a = document.querySelector<HTMLAnchorElement>(".pg-preview .k-hero a.k-btn"); const h = a?.getAttribute("href") ?? null; return { h, there: !!h && (h.startsWith("#") ? !!document.querySelector(".pg-preview " + h.replace(/[^#\w-]/g, "")) : true) }; });
  if (!go.h) { if (x.fill?.offers || x.fill?.phone || x.fill?.address) bad("no button on the first screen"); } else if (!go.there) bad(`the button goes to ${go.h}, which is not on the page`);
  if (x.pick?.goal === "get" && go.h !== x.fill?.link) bad(`the button should go to ${x.fill?.link}, goes to ${go.h}`);
  if (x.phone) await p.locator(".tb-fold").nth(1).click();
  const mail = p.locator(".tb-export input[type=email]"); if (await mail.count()) await mail.fill("owner@example.com");
  const [file] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), p.locator(".tb-export > button.primary").click()]);
  const html = readFileSync(await file.path(), "utf8"); writeFileSync(`${OUT}/${n}.html`, html);
  const off = await b.newContext({ viewport: p.viewportSize()!, offline: true, isMobile: x.phone, hasTouch: x.phone }), q = await off.newPage(), err: string[] = [];
  q.on("pageerror", (e) => err.push(e.message)); q.on("dialog", (d) => { err.push("a dialog opened: script ran"); void d.dismiss(); });
  await q.setContent(html); await q.waitForTimeout(500);
  judge(await q.locator("body").innerText(), "file");
  const w = await q.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 1) bad(`the file is ${w}px wider than the screen`);
  err.forEach((m) => bad(`file: ${m}`));
  await q.screenshot({ path: `${OUT}/${n}-file.png` }); await off.close();
}
const { readdirSync } = await import("node:fs"); const PICS = readdirSync("public/demo").filter((f) => /webp|jpg/.test(f));
let wrong = 0; const log: unknown[] = [];
for (const [i, x] of PEOPLE.entries()) {
  const n = i + 1; if (only && !only.includes(n)) continue;
  const found: string[] = [], bad = (m: string) => { if (!found.includes(m)) found.push(m); };
  const ctx = await b.newContext({ viewport: x.phone ? { width: 390, height: 844 } : { width: 1280, height: 860 }, isMobile: x.phone, hasTouch: x.phone, locale: LOCALE[x.lang], acceptDownloads: true, reducedMotion: "reduce" });
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on("pageerror", (e) => bad(`error: ${e.message.slice(0, 120)}`)); p.on("dialog", (d) => { bad("a dialog opened"); void d.dismiss(); });
  await walk(p, x, n, bad).catch(async (e) => { bad(`stuck: ${String(e.message).split("\n")[0].slice(0, 140)}`); await p.screenshot({ path: `${OUT}/${n}-stuck.png` }).catch(() => {}); });
  await ctx.close();
  console.log(`${found.length ? "✗" : "✓"} ${n}. ${x.who}${found.map((f) => "\n     " + f).join("")}`); wrong += found.length ? 1 : 0; log.push({ n, who: x.who, found });
}
// what people type at a finished page: it may change its look, it may be told it was not understood, it never costs them the page
if (!only) for (const [lang, start, lines] of [
  ["zh", "咖啡店的官网，手冲 38 元", ["颜色太艳了", "好丑", "换个风格", "太素了", "再大气一点", "加一个预约表单", "加个地图", "把手冲改成 40 元", "去掉价目表", "我不喜欢", "嗯", "你好", "字体太丑了", "照片呢？"]],
  ["en", "a coffee shop website, flat white $5", ["too plain", "I don't like it", "make it pop", "add a contact form", "change the price to $6", "remove the menu", "ugly", "hmm", "different colours please"]],
  ["ja", "喫茶店のホームページ、ブレンド550円", ["地味", "もっと明るく", "地図を追加して", "気に入らない"]],
  ["es", "web para una cafetería, café 2 €", ["muy feo", "más alegre", "añade un mapa", "no me gusta"]]] as const) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: LOCALE[lang], reducedMotion: "reduce" }), p = await ctx.newPage(), lost: string[] = [], said: string[] = [];
  await p.goto(`http://127.0.0.1:4173/?lang=${lang}`); await p.locator("#start-in").fill(start); await p.locator(".start-top .start-ask button").first().click(); await p.locator(".start-work .k-btn.lp-big").click(); await p.waitForTimeout(900);
  const page = () => p.evaluate(() => { const e = JSON.parse(sessionStorage.getItem("kumi.session")!).spec.elements; return Object.values(e as Record<string, { type: string }>).map((x) => x.type).join(); }), was = await page();
  for (const l of lines) { const c = p.locator(".tb-cmd input"); await c.fill(l); await c.press("Enter"); await p.waitForTimeout(700); const note = (await p.locator("#pg-toast").textContent().catch(() => "")) ?? ""; if (await page() !== was) lost.push(l); if (!note) lost.push(`${l} (nothing said)`); said.push(`       ${l} → ${note.slice(0, 60)}`); }
  console.log(`${lost.length ? "✗" : "✓"} ${lang}: ${lines.length} things typed at a finished page never cost the person the page${lost.length ? `: ${lost.join(" | ")}` : ""}\n${said.join("\n")}`); wrong += lost.length ? 1 : 0; await ctx.close();
}
await b.close(); writeFileSync(`${OUT}/found.json`, JSON.stringify(log, null, 1));
console.log(wrong ? `\n${wrong} of ${log.length} people met something wrong` : `\nall ${log.length} people got what they said`); process.exit(wrong ? 1 : 0);
