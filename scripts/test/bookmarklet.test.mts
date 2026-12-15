/**
 * The no-install route: cli/kumi-check.js (npm run build:cli) loaded into a page, as the bookmark does.
 * Same findings as the CLI on the shop and clinic pages, nothing on the right page, phone width checked,
 * the panel shows up, and it runs on a page whose CSP forbids eval.
 * Needs Chrome; builds the file first if missing.
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, normalize } from "node:path";
import { findChrome } from "../../src/check/page/node";

if (!existsSync("cli/kumi-check.js")) execFileSync("npm", ["run", "-s", "build:cli"], { stdio: "inherit" });
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };

// a tiny server for examples/, with an optional strict CSP (no eval) to prove the probes need none
const srv = createServer((req, res) => {
  const u = new URL(req.url ?? "/", "http://x");
  // /cli/… is the CDN copy of the built bookmarklet and its language files
  if (u.pathname.startsWith("/cli/")) { const c = normalize(u.pathname.slice(1)); if (!c.startsWith("cli") || !existsSync(c)) { res.writeHead(404).end(); return; } res.writeHead(200, { "content-type": "text/javascript; charset=utf-8" }).end(readFileSync(c)); return; }
  const f = normalize(join("examples", decodeURIComponent(u.pathname)));
  if (!f.startsWith("examples") || !existsSync(f)) { res.writeHead(404).end(); return; }
  const h: Record<string, string> = { "content-type": "text/html; charset=utf-8" };
  if (u.searchParams.has("strict")) h["content-security-policy"] = "script-src 'self' 'unsafe-inline' http://localhost:*";
  res.writeHead(200, h).end(readFileSync(f));
});
await new Promise<void>((r) => srv.listen(4191, r));
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
// the production bookmark exposes no globals; a page that sets __kumiTest before loading gets the test hooks
const run = async (path: string, locale = "zh-CN", fromUrl = false, colorScheme: "light" | "dark" = "light") => {
  const ctx = await b.newContext({ locale, viewport: { width: 1280, height: 860 }, colorScheme });
  await ctx.addInitScript(() => { (window as any).__kumiTest = true; });
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`http://localhost:4191/${path}`);
  if (fromUrl) await p.addScriptTag({ url: "http://localhost:4191/cli/kumi-check.js" }); else await p.addScriptTag({ path: "cli/kumi-check.js" });
  await p.waitForFunction(() => (window as any).__kumiLastReport, null, { timeout: 90000 });
  const r = await p.evaluate(() => (window as any).__kumiLastReport);
  const panel = await p.evaluate(() => !!document.querySelector("kumi-check-ui"));
  // "Show on page" on the first finding that has a place: a box appears over the element
  const shows = await p.evaluate(() => (window as any).__kumiShow?.(0) ?? 0);
  await p.waitForTimeout(900);
  const boxed = await p.evaluate(() => [...document.documentElement.children].some((e: any) => e.getAttribute("aria-hidden") === "true" && e.style.zIndex === "2147483646"));
  // the panel inside its (closed) shadow root: text on the primary button, landmarks, focus return on Escape
  // (a string, so the test runner's transpiler adds no helpers that the page does not have)
  const ui = await p.evaluate(`(() => {
    const root = window.__kumiPanel;
    if (!root) return null;
    const rgb = (c) => (c.match(/\\d+(\\.\\d+)?/g) || []).slice(0, 3).map(Number);
    const lum = (c) => { const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const btn = root.querySelector("button.primary");
    let contrast = 0;
    if (btn) { const cs = getComputedStyle(btn); const [a, b2] = [lum(rgb(cs.color)), lum(rgb(cs.backgroundColor))].sort((x, y) => y - x); contrast = (a + 0.05) / (b2 + 0.05); }
    return { contrast, landmarks: root.querySelectorAll("header, footer, main, nav, aside").length };
  })()`) as { contrast: number; landmarks: number } | null;
  await ctx.close();
  return { ...r, errs, panel, shows, boxed, ui };
};
try {
  const cafe = await run("business/cafe-bad.html", "ja-JP");
  for (const id of ["business:biz-hours-unreadable", "business:biz-address-only-map", "business:biz-phone-not-link", "business:biz-menu-no-price"]) ok(cafe.ids.includes(id), `咖啡店：查出 ${id}`);
  ok(cafe.panel && !cafe.errs.length, "面板出现，页面没有报错");
  ok(cafe.shows > 0 && cafe.boxed, `“在页面上标出”：${cafe.shows} 条可以标出，点了以后页面上出现框`);
  ok(!cafe.skipped.some((s: string) => /手机|スマホ|phone/i.test(s)), "手机宽度也查了");
  const clinic = await run("business/clinic-bad.html");
  ok(["law:jp-tax-excluded", "law:jp-med-superlative", "law:jp-med-guarantee", "law:jp-med-testimonial"].every((i) => clinic.ids.includes(i)), "诊所：法规问题都查出");
  const good = await run("business/cafe-good.html", "en-US");
  ok(good.summary.errors === 0 && good.summary.warns === 0, `做对了的页面：0 错误 0 警告（${good.summary.errors}/${good.summary.warns}）`);
  const strict = await run("business/cafe-bad.html?strict", "zh-CN");
  ok(strict.ids.includes("business:biz-hours-unreadable") && !strict.errs.length, "不允许 eval 的页面：照样能查");
  // a German reader: the bookmark loads lang/de.js next to itself, and only that one
  const dark = await run("business/cafe-bad.html", "en-US", false, "dark");
  ok(!!dark.ui && dark.ui.contrast >= 4.5, `dark mode: primary button text ${dark.ui?.contrast.toFixed(2)}:1 (needs 4.5)`);
  ok(!!cafe.ui && cafe.ui.contrast >= 4.5, `light mode: primary button text ${cafe.ui?.contrast.toFixed(2)}:1 (needs 4.5)`);
  ok(!!cafe.ui && cafe.ui.landmarks === 0, "the panel adds no banner/contentinfo/main landmarks to the page");
  // pinned bookmark: the browser loads the file only when it matches the hash in cli/pin.json
  {
    const pin = JSON.parse(readFileSync("cli/pin.json", "utf8"));
    ok(/^bm-[0-9a-f]{12}$/.test(pin.tag) && /^sha384-/.test(pin.integrity) && Object.keys(pin.lang).length >= 14, `pin.json names this build (${pin.tag}) with its hash and every language file's hash`);
    const ctx = await b.newContext({ locale: "en-US" });
    const p = await ctx.newPage();
    await p.goto("http://localhost:4191/business/cafe-good.html");
    const load = (integrity: string) => p.evaluate((i) => new Promise<boolean>((done) => { const s = document.createElement("script"); s.src = "http://localhost:4191/cli/kumi-check.js"; s.integrity = i; s.crossOrigin = "anonymous"; s.onload = () => done(true); s.onerror = () => done(false); document.head.appendChild(s); }), integrity);
    ok(!(await load("sha384-" + "A".repeat(64))) && !(await p.evaluate(() => "__kumiCheck" in window)), "a file that does not match the pinned hash is refused");
    ok(await load(pin.integrity), "the built file matches its pinned hash and loads");
    await ctx.close();
  }
  // without __kumiTest the bookmark leaves no globals behind (except __kumiCheck, which the bookmark itself calls)
  {
    const ctx = await b.newContext({ locale: "en-US" });
    const p = await ctx.newPage();
    await p.goto("http://localhost:4191/business/cafe-good.html");
    await p.addScriptTag({ path: "cli/kumi-check.js" });
    await p.waitForTimeout(500);
    const g = await p.evaluate(() => ["__kumiShow", "__kumiLastReport", "__kumiPanel"].filter((k) => k in window));
    ok(g.length === 0, `production bookmark exposes no test hooks (${g.join(", ") || "none"})`);
    // Escape closes the panel and focus goes back to where it was
    await p.evaluate(() => { const b = document.createElement("button"); b.id = "mine"; b.textContent = "mine"; document.body.prepend(b); b.focus(); (window as any).__kumiCheck(); });
    // the result takes focus (the verdict, inside the panel) when it is ready
    await p.waitForFunction(() => document.activeElement?.tagName === "KUMI-CHECK-UI", null, { timeout: 90000 });
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    const back = await p.evaluate(() => ({ gone: !document.querySelector("kumi-check-ui"), focus: document.activeElement?.id ?? "" }));
    ok(back.gone && back.focus === "mine", `Escape closes the panel and returns focus (${JSON.stringify(back)})`);
    await ctx.close();
  }
  const de = await run("launch/unfinished.html", "de-DE", true);
  ok(de.lang === "de" && /Bilder|Kontaktdaten|Seitentitel/.test(de.first) && de.title === "KumiUI-Seitenprüfung", `German reader: report and panel in German (${de.lang}: ${de.title} · ${de.first.slice(0, 40)})`);
  const jaUrl = await run("launch/unfinished.html", "ja-JP", true);
  ok(jaUrl.lang === "ja", "Japanese reader: built-in language, no extra file");
} finally { await b.close(); srv.close(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ bookmarklet");
