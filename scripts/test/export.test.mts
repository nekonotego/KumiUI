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
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click(".tb-export button")]);
  const file = join(dir, name); await dl.saveAs(file); return file;
}
/** open the file with the network cut off: whatever it needs must be inside it */
async function offline(file: string) {
  const c = await b.newContext({ viewport: { width: 390, height: 800 } }); const pg = await c.newPage(); const asked: string[] = [];
  await pg.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith("file:") || u.startsWith("data:")) return r.continue(); asked.push(u); return r.abort(); });
  await pg.goto("file://" + file); await pg.waitForTimeout(600);
  const facts = await pg.evaluate(() => ({
    h1: document.querySelector("h1")?.textContent?.trim() ?? "", sideways: document.documentElement.scrollWidth > innerWidth + 1,
    brokenImgs: [...document.images].filter((i) => !i.naturalWidth).length, imgs: document.images.length,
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
await p.locator(".start-wall-cap button").first().click(); await p.waitForTimeout(1500);
ok((await p.locator(".tb-export button").count()) === 1, "a website shows the download button");
ok((await p.locator(".tb-export-mail").count()) === 0, "no address is asked for when the page has no form");
const cafe = await exportFrom(p, "cafe.html");
const html = readFileSync(cafe, "utf8");
ok(html.startsWith("<!doctype html>") && /<title>[^<]+<\/title>/.test(html) && /<meta name="viewport"/.test(html), "it is a complete HTML document with a title");
ok(!/<script/i.test(html), "no script in the file");
ok(!/(src|href)="(\.\/|\/|https?:\/\/localhost)/.test(html) && !/url\(["']?(\.\/|\/assets)/.test(html.replace(/<style>[\s\S]*?<\/style>/, (s) => s.replace(/@font-face\{[^}]*\}/g, ""))), "nothing in the page points at a file beside it");
ok(html.length < 4_000_000, `the file is ${Math.round(html.length / 1024)} KB`);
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
await p.locator(".start-wall-cap button").nth(1).click(); await p.waitForTimeout(1500);
ok((await p.locator(".tb-export-mail").count()) === 1, "a page with a form asks where the form should be sent");
const o2 = await offline(await exportFrom(p, "stay-noform.html", ""));
ok(o2.forms === 0 && o2.deadLinks === 0 && o2.buttons === 0, "without an address the form is left out, with every link to it");
const stay = await exportFrom(p, "stay.html", "owner@example.com");
const o3 = await offline(stay);
ok(o3.forms === 1 && o3.formAction === "mailto:owner@example.com" && o3.unnamed === 0, `with an address the form is mailed there and every field has a name (${o3.formAction})`);
ok(o3.asked.length === 0 && !o3.sideways, "and it still opens offline with no sideways scroll");
const c3 = check(stay);
ok(/^0 条必须改/m.test(c3), `the page with the form passes the browser check (${(c3.match(/^\d+ 条必须改.*$/m) ?? ["no verdict"])[0]})`);

// 3. the person's own photo at intake ends up in the page and in the file
await p.goto(APP); await p.waitForTimeout(2000);
await p.locator(".start-eg button").first().click(); await p.waitForTimeout(800);
ok((await p.locator(".start-photos input[type=file]").count()) === 1, "the intake asks for the person's own photos");
const before = await p.locator(".start-work .start-live img").count();
await p.locator(".start-photos input[type=file]").setInputFiles("public/demo/cafe-pour.webp"); await p.waitForTimeout(1500);
ok((await p.locator(".start-photos li").count()) === 1 && before === 0, "a chosen photo is listed with a field for what it shows");
ok((await p.locator(".start-work .start-live img[src^='data:image/jpeg']").count()) >= 1, "and the page being built now shows it");
await p.locator(".start-photos li input").fill("手冲咖啡的吧台");
writeFileSync(join(dir, "note.txt"), "not a picture");
await p.locator(".start-photos input[type=file]").setInputFiles(join(dir, "note.txt")); await p.waitForTimeout(600);
ok((await p.locator(".start-photos li").count()) === 1 && (await p.locator(".start-photos [role=status]").innerText()).length > 0, "a file that is not a picture is refused with a reason");
await p.locator(".start-right > button.primary").click(); await p.waitForTimeout(1500);
const own = readFileSync(await exportFrom(p, "own.html"), "utf8");
ok(/<img[^>]+alt="手冲咖啡的吧台"[^>]+src="data:image\/jpeg|<img[^>]+src="data:image\/jpeg[^>]+alt="手冲咖啡的吧台"/.test(own), "the exported file carries the person's photo with the description they wrote");

await b.close();
if (failed) { console.log(`\n✗ ${failed} failed`); process.exit(1); }
console.log("\nexport: all passed");
