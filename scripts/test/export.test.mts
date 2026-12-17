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

// 2b. on a server that offers the form inbox, a signed-in account's download posts the form there (the server is stood in for here;
//     the route itself is tested in accounts.test.mts)
{
  const KEY = "fi_" + "K".repeat(32);
  const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await p.route("**/api/status", (r) => r.fulfill(json({ accounts: true, inbox: true })));
  await p.route("**/api/me", (r) => r.fulfill(json({ user: { email: "owner@example.com", name: "o" }, plan: "free", usedToday: 0, daily: 5, keys: [] })));
  await p.route("**/api/me/inbox", (r) => r.fulfill(json({ key: KEY, label: "x" })));
  await p.goto(APP); await p.waitForTimeout(2000);
  await p.locator(".start-wall-cap button").nth(1).click(); await p.waitForTimeout(1500);
  ok((await p.locator(".tb-export-mail").count()) === 0 && (await p.locator(".tb-export-note").count()) === 1, "with an inbox no mail address is asked for");
  const file = await exportFrom(p, "stay-inbox.html"); const html = readFileSync(file, "utf8"); const o = await offline(file);
  ok(o.forms === 1 && o.formAction === `http://localhost:4173/api/inbox/${KEY}` && o.unnamed === 0 && /<form[^>]+method="post"/.test(html) && !/enctype/.test(html), `the form posts to the account's inbox (${o.formAction})`);
  ok(/<input[^>]+name="_lang"[^>]+value="zh"|<input[^>]+value="zh"[^>]+name="_lang"/.test(html) && /<input[^>]+name="_website"[^>]*hidden/.test(html), "it says which language to answer in and carries the unseen trap field");
  ok(o.asked.length === 0 && !/<script/i.test(html), "and the file still has no script and asks the network for nothing when opened");
  await p.unroute("**/api/status"); await p.unroute("**/api/me"); await p.unroute("**/api/me/inbox");
}

// 3. the person's own photo at intake ends up in the page and in the file
await p.goto(APP); await p.waitForTimeout(2000);
await p.locator(".start-eg button").first().click(); await p.waitForTimeout(800);
ok((await p.locator(".start-photos input[type=file]").count()) === 1, "the intake asks for the person's own photos");
const before = await p.locator(".start-work .start-live img").count();
await p.locator(".start-photos input[type=file]").setInputFiles("public/demo/cafe-pour.webp"); await p.waitForTimeout(1500);
ok((await p.locator(".start-photos li").count()) === 1 && before === 0, "a chosen photo is listed with a field for what it shows");
ok((await p.locator(".start-work .start-live img[src^='data:image/jpeg']").count()) >= 1, "and the page being built now shows it");
await p.locator(".start-photos li input").fill("手冲咖啡的吧台");
// 3a. a description they already have is sorted into the fields, in their own words
await p.locator(".start-paste > summary").click();
await p.locator(".start-paste textarea").fill("三轩茶屋的自家烘焙咖啡店，每天现烤。\n手冲 今日豆子 ¥650\n拿铁 ¥580\n营业时间：周三至周一 8:00–20:00，周二休息\n地址：东京都世田谷区三轩茶屋 2-14-3\n电话 03-1234-5678\n随便一句认不出来的");
await p.locator(".start-paste button").click(); await p.waitForTimeout(900);
const live = await p.locator(".start-work .start-live").innerText();
ok(live.includes("¥650") && live.includes("三轩茶屋 2-14-3") && live.includes("周二休息"), "pasted prices, hours and address appear in the page being built");
ok(!live.includes("随便一句认不出来的") && (await p.locator(".start-paste [role=status]").innerText()).length > 0, "a line that fits no field is left out, and the person is told");
writeFileSync(join(dir, "note.txt"), "not a picture");
await p.locator(".start-photos input[type=file]").setInputFiles(join(dir, "note.txt")); await p.waitForTimeout(600);
ok((await p.locator(".start-photos li").count()) === 1 && (await p.locator(".start-photos [role=status]").innerText()).length > 0, "a file that is not a picture is refused with a reason");
await p.locator(".start-right > button.primary").click(); await p.waitForTimeout(1500);
const own = readFileSync(await exportFrom(p, "own.html"), "utf8");
ok(/<img[^>]+alt="手冲咖啡的吧台"[^>]+src="data:image\/jpeg|<img[^>]+src="data:image\/jpeg[^>]+alt="手冲咖啡的吧台"/.test(own), "the exported file carries the person's photo with the description they wrote");

// 4. the page as drawn is checked in this browser, and that line never ends up in the file
ok(await p.locator(".pg-rendered").count() === 1 && !(await p.locator(".pg-rendered").innerText()).includes("…"), `the page view reports a check of the drawn page (${((await p.locator(".pg-rendered").textContent()) ?? "").replace(/\n+/g, " / ").slice(0, 200)})`);
ok(!own.includes('class="pg-rendered"'), "the check line is not part of the downloaded file");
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
  const all = JSON.stringify(en.facts) + JSON.stringify(es.facts) + JSON.stringify(ja.facts);
  ok(!/undefined|null/.test(all), "no empty value is passed on");
}
if (failed) { console.log(`\n✗ ${failed} failed`); process.exit(1); }
console.log("\nexport: all passed");
