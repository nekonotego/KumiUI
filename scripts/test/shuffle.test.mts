/**
 * An account's pages, used in any order. Signing in and out, another account on the same computer, making, restyling,
 * saving, opening, restoring, deleting, reloading, a lost connection, the same account on another device: drawn at
 * random, and after every step what the screen offers and says is held against what the server really has.
 *   npm run build && npm run test:shuffle            (the walks that found something, on purpose; then SEEDS=2,3 STEPS=45). Even seeds walk on a phone
 *   SEEDS=7 STEPS=200 npm run test:shuffle           (one long walk; the same seed walks the same way)
 * Two tabs stay open in the same browser, each with its own page: the walk goes from one to the other as it likes, and the
 * second one starts empty or as a copy of the first (what a browser's "duplicate tab" does, with what the tab had kept).
 * Why random: each of these steps worked when tried alone. What broke was one after another that nobody had tried.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { findChrome } from "../../src/check/page/node";

const PORT = Number(process.env.PORT ?? 8798), base = `http://localhost:${PORT}`, STEPS = Number(process.env.STEPS ?? 45), SEEDS = (process.env.SEEDS ?? "2,3").split(",").map(Number);
const dir = mkdtempSync(join(tmpdir(), "kumi-shuffle-")), DB = join(dir, "walk.db");
if (await fetch(base + "/api/status").then(() => true, () => false)) { console.log(`✗ something already answers on :${PORT}`); process.exit(1); }
const server = spawn("npx", ["tsx", "server/node.ts"], { stdio: "ignore", detached: true, env: { ...process.env, PORT: String(PORT), KUMI_HOST: "0.0.0.0", KUMI_ACCESS_TOKEN: "operator-token-shuffle", KUMI_ACCOUNTS: "1", KUMI_FREE_PAGES: "4", KUMI_FREE_DESIGNS: "5000",
  BETTER_AUTH_SECRET: "shuffle-walk-secret-0123456789abcdef", KUMI_PUBLIC_ORIGIN: base, KUMI_DB: DB, KUMI_PRESET: "mock", ANTHROPIC_API_KEY: "" } });
const stop = () => { try { process.kill(-server.pid!); } catch { /* gone */ } try { rmSync(dir, { recursive: true, force: true }); } catch { /* in use */ } };
process.on("exit", stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/status")).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 500)); }

const PASS = "a-long-password-1";
const SHOPS = ["山茶咖啡", "青叶面包", "三轩书店", "白石陶艺", "鹤见花店", "星野理发"];
const STYLES = ["washi", "swiss", "editorial", "nature", "bento", "deco"];
const found = new Map<string, { n: number; why: string; trace: string[] }>();
const done: Record<string, number> = {};
let steps = 0;

const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const db = new DatabaseSync(DB, { timeout: 5000 });
try {
  // What the random walk found on 2026-12-26, taken on purpose, so that it does not depend on luck
  if (!process.env.SEEDS) {
    const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) found.set(m, { n: 1, why: "on purpose", trace: [] }); };
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: "zh-CN" }), page = await ctx.newPage();
    page.on("dialog", (d) => void d.accept());
    const wait = (ms = 900) => page.waitForTimeout(ms), press = async (t: string, sel = "button:visible") => { await page.locator(sel, { hasText: t }).first().click(); await wait(); };
    const make = async (shop: string) => { await page.locator(".tb-cmd input").fill(`做一个网站，店名 ${shop}，每天 8 点到 18 点，地址 京都市中京区 1-2，电话 075-000-0000`); await page.locator(".tb-cmd input").press("Enter"); await wait(1800); };
    const shop = () => page.evaluate(() => { const s = JSON.parse(sessionStorage.getItem("kumi.session") ?? "null"); return String((Object.values(s?.spec.elements ?? {}).find((e: any) => e.type === "Site") as any)?.props.product ?? ""); });
    const request = () => page.evaluate(() => String(JSON.parse(sessionStorage.getItem("kumi.session") ?? "{}").asked ?? ""));
    const bar = async () => (await page.locator(".tb-proj").count()) ? (await page.locator(".tb-proj").innerText()).replace(/^\/\s*/, "") : "";
    const toast = () => page.evaluate(() => { const e = document.getElementById("pg-toast"); return e?.dataset.on === "1" ? e.textContent ?? "" : ""; });
    const kept = async () => { const l = (await (await ctx.request.get(base + "/api/me/projects")).json()) as { id: string; name: string; versions: number }[]; return Promise.all(l.map(async (x) => { const p = await (await ctx.request.get(base + "/api/me/projects/" + x.id)).json(); return { id: x.id, name: x.name, versions: x.versions, holds: String((Object.values(p.latest.spec.elements).find((e: any) => e.type === "Site") as any)?.props.product ?? "") }; })); };
    const sign = async (email: string, isNew: boolean) => { db.exec("DELETE FROM rateLimit"); await press("我的页面", ".tb nav button"); if (isNew) await press("还没有账号？注册"); await page.locator("form.gt-acct input[type=email]").fill(email); const w = page.locator("form.gt-acct input[type=password]"); for (let i = 0; i < await w.count(); i++) await w.nth(i).fill(PASS); await page.locator("form.gt-acct button[type=submit]").click(); await wait(1300); };
    await page.goto(base + "/?lang=zh&view=page"); await wait(1200);
    await sign("first@example.com", true);
    await page.goto(base + "/?lang=zh&view=page"); await wait();
    await make("山茶咖啡"); await press("我的页面", ".tb nav button"); await press("存起来");
    ok(await bar() === "山茶咖啡" && await page.locator("button", { hasText: "保存新版本" }).count() === 1, `a page just saved is that saved page (${await bar()})`);
    await page.reload(); await wait(1300);
    ok(await bar() === "山茶咖啡" && await page.locator("button", { hasText: "保存新版本" }).count() === 1, `and still is after a reload (${await bar()})`);
    await page.locator(".pj-list > li > button", { hasText: "山茶咖啡" }).first().click(); await wait(1200);
    await press("这一页", ".tb nav button"); await make("鹤见花店");
    await press("我的页面", ".tb nav button");
    ok(await bar() === "" && await page.locator("button", { hasText: "保存新版本" }).count() === 0, `a new page is not the last one: nothing offers to save it over that one (${await bar() || "no name in the bar"})`);
    await page.locator(".pj-list > li > button", { hasText: "山茶咖啡" }).first().click(); await wait(400); const said = await toast(); await wait(800);
    await press("撤销");
    ok(said.includes("还没存") && await shop() === "鹤见花店" && await bar() === "" && (await request()).includes("鹤见花店"), `opening a saved page over one that is not saved says so, and undo brings it back with its own request, unsaved as it was (${said}; ${await shop()}; ${(await request()).slice(0, 14)})`);
    await press("重做"); ok(await shop() === "山茶咖啡" && await bar() === "山茶咖啡" && (await request()).includes("山茶咖啡"), "redo goes to the saved page again, and it is the saved page");
    await press("我的页面", ".tb nav button"); await press("保存新版本"); const k = await kept();
    ok(k.length === 1 && k[0].holds === "山茶咖啡" && k[0].versions === 2, `a new version goes to the page it belongs to (${JSON.stringify(k.map((x) => [x.name, x.holds, x.versions]))})`);
    await press("退出登录"); ok(await bar() === "", "signed out, the bar does not name the account's page");
    await sign("second@example.com", true);
    ok(await bar() === "" && await page.locator("button", { hasText: "保存新版本" }).count() === 0, "another account on the same computer is not offered to save into the first one's page");
    await press("退出登录"); await sign("first@example.com", false);
    ok(await bar() === "山茶咖啡", `the first account, back again, finds it is still its page (${await bar()})`);
    await ctx.request.delete(base + "/api/me/projects/" + k[0].id); await page.locator("button", { hasText: "保存新版本" }).first().click(); await wait(700);
    ok((await toast()).includes("在别处已经删了") && await page.locator("button", { hasText: "保存新版本" }).count() === 0, `deleted on another device meanwhile: said in plain words, and it can be saved anew (${await toast()})`);
    await press("存起来"); ok((await kept()).length === 1, "and it is");
    // saved somewhere else meanwhile (another tab, another device)
    const id = (await kept())[0].id, versions = async () => (await (await ctx.request.get(base + `/api/me/projects/${id}/versions`)).json()) as { id: number; note: string }[];
    const spec = (await (await ctx.request.get(base + "/api/me/projects/" + id)).json()).latest.spec, post = (data: object) => ctx.request.post(base + `/api/me/projects/${id}/versions`, { headers: { origin: base }, data: { spec, ...data } });
    await post({ note: "elsewhere" });
    await page.route("**/versions", (r) => (r.request().method() === "POST" ? r.abort("internetdisconnected") : r.continue())); await press("保存新版本"); await page.unroute("**/versions"); // a save that was lost on the way has told them nothing yet
    await press("保存新版本");
    const v1 = await versions(), told = await toast(); await press("保存新版本"); const v2 = await versions();
    ok(told.includes("更新的一版") && v1.length === 2 && v1[0].note === "elsewhere" && v2.length === 3 && v2[1].note === "elsewhere", `a newer version saved elsewhere: said first, nothing written; pressed again it is saved after it, and both are in the list (${told})`);
    const both = await Promise.all([1, 2, 3, 4].map(() => post({ after: v2[0].id }))), codes = both.map((x) => x.status()).sort();
    ok(codes.join() === "200,409,409,409", `four saves from the same version at the same moment: one is written (${codes.join()})`);
    // the same browser, another tab
    const p2 = await ctx.newPage(); await p2.goto(base + "/?lang=zh&view=projects"); await p2.locator(".gt-acctbar button", { hasText: "退出登录" }).click(); await p2.locator("form.gt-acct").waitFor(); await wait();
    ok(await page.locator("form.gt-acct").count() === 1 && await bar() === "" && await shop() !== "", `signed out in another tab: this one shows it too, with the page still on screen (${await shop()})`);
    db.exec("DELETE FROM rateLimit"); await p2.locator("form.gt-acct input[type=email]").fill("second@example.com"); await p2.locator("form.gt-acct input[type=password]").fill(PASS); await p2.locator("form.gt-acct button[type=submit]").click(); await p2.locator(".gt-acctbar").waitFor(); await wait(1200);
    const shown = await page.locator(".gt-acctbar [role=status]").innerText().catch(() => ""), rows = await page.locator(".pj-list > li > button").count();
    ok(shown.includes("second@example.com") && rows === 0 && await page.locator("button", { hasText: "保存新版本" }).count() === 0, `signed in there as somebody else: this tab says who, and lists that account's pages only (${shown.split(" ")[0]}, ${rows} pages)`);
    // a tab that slept through the change (a phone puts tabs to sleep) still believes the first account is in
    const asleep = await ctx.newPage(); await asleep.addInitScript(() => { (window as any).BroadcastChannel = undefined; });
    await asleep.goto(base + "/?lang=zh&view=page"); await asleep.waitForTimeout(900); await asleep.locator(".tb-cmd input").fill("做一个网站，店名 星野理发"); await asleep.locator(".tb-cmd input").press("Enter"); await asleep.waitForTimeout(1800);
    await asleep.locator(".tb nav button", { hasText: "我的页面" }).first().click(); await asleep.waitForTimeout(700);
    const names = async () => ((await (await ctx.request.get(base + "/api/me/projects")).json()) as { name: string }[]).map((x) => x.name);
    await p2.locator(".gt-acctbar button", { hasText: "退出登录" }).click(); await p2.locator("form.gt-acct").waitFor(); db.exec("DELETE FROM rateLimit");
    await p2.locator("form.gt-acct input[type=email]").fill("first@example.com"); await p2.locator("form.gt-acct input[type=password]").fill(PASS); await p2.locator("form.gt-acct button[type=submit]").click(); await p2.locator(".gt-acctbar").waitFor();
    const before = await names(); await asleep.locator(".pj-new button", { hasText: "存起来" }).click(); await asleep.waitForTimeout(1200); const after = await names(), now = await asleep.locator(".gt-acctbar [role=status]").innerText().catch(() => "nobody");
    const words = await asleep.evaluate(() => document.getElementById("pg-toast")?.textContent ?? "");
    ok(before.join() === after.join() && now.includes("first@example.com"), `a tab that slept while somebody else signed in does not save its page into their account: it says who is in now (${before.join()} → ${after.join()}; shown ${now.split(" ")[0]}; ${words})`);
    await asleep.locator(".pj-new button", { hasText: "存起来" }).click(); await asleep.waitForTimeout(900); ok((await names()).length === before.length + 1, "told so, the next press is meant");
    // both tabs at the same moment
    const press2 = (p: Page, t: string) => p.locator(".pj-new button", { hasText: t }).first().click();
    await p2.goto(base + "/?lang=zh&view=projects"); await p2.waitForTimeout(900); await p2.locator(".pj-list > li > button", { hasText: "星野理发" }).first().click(); await p2.waitForTimeout(1200);
    await p2.locator(".tb nav button", { hasText: "我的页面" }).first().click(); await p2.waitForTimeout(700);
    const star = ((await (await ctx.request.get(base + "/api/me/projects")).json()) as { id: string; name: string }[]).find((x) => x.name === "星野理发")!.id, count = async () => ((await (await ctx.request.get(base + `/api/me/projects/${star}/versions`)).json()) as unknown[]).length;
    const c0 = await count(); await Promise.all([press2(p2, "保存新版本"), press2(asleep, "保存新版本")]); await p2.waitForTimeout(1200); const c1 = await count();
    const heard = await Promise.all([p2, asleep].map((p) => p.evaluate(() => document.getElementById("pg-toast")?.textContent ?? "")));
    ok(c1 === c0 + 1 && heard.filter((t) => t.includes("更新的一版")).length === 1, `both tabs save the same page at the same moment: one is written, the other is told (${c0} → ${c1}; ${heard.join(" | ")})`);
    // room for one more page, asked for by several at once
    const some = (await (await ctx.request.get(base + "/api/me/projects/" + star)).json()).latest.spec, room = 4 - (await names()).length;
    const rush = await Promise.all(Array.from({ length: 6 }, () => ctx.request.post(base + "/api/me/projects", { headers: { origin: base }, data: { name: "rush", intent: "", spec: some } })));
    ok((await names()).length === 4 && rush.filter((x) => x.ok()).length === room, `saves that arrive together never go past the number of pages an account has (room for ${room}, ${rush.filter((x) => x.ok()).length} written, ${(await names()).length} of 4)`);
    await asleep.close(); await p2.close(); db.exec("DELETE FROM session"); await press("存起来"); await wait(500);
    ok(await page.locator("form.gt-acct").count() === 1 && await shop() !== "", `signed out from another device: the next press shows the sign-in form, the page stays (${await toast()})`);
    await ctx.close();
  }
  for (const seed of SEEDS) {
    let r = seed * 2654435761 >>> 0; const R = () => { r = (r + 0x6d2b79f5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
    const phone = seed % 2 === 0, ctx = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 900 }, isMobile: phone, hasTouch: phone, locale: "zh-CN" });
    let page: Page = await ctx.newPage();
    // the other device: its own browser, signed in to the same account through the server's own door
    const emails = [`a${seed}@example.com`, `b${seed}@example.com`];
    const api = async (path: string, method = "GET") => { const x = await ctx.request.fetch(base + path, { method, headers: { origin: base } }); return x.ok() ? x.json() : null; };
    const calm = () => db.exec("DELETE FROM rateLimit"); // the walk signs in far more often than a person: its limits have their own test
    let prompts = 0; const crashes: string[] = []; let asked: string | null = null, sayYes = true;
    const watch = (p: Page) => {
      p.on("dialog", async (d) => { if (d.type() === "prompt") { prompts++; await d.dismiss(); } else { asked = d.message(); if (sayYes) await d.accept(); else await d.dismiss(); } });
      p.on("pageerror", (e) => crashes.push(e.message));
    };
    watch(page);

    // what is true, kept by the walk itself: who is signed in, which saved page the one on screen comes from, whether
    // it holds something the server does not have, and whether a refusal is to be expected
    type Link = { id: string; who: 0 | 1 } | null;
    let who: 0 | 1 | null = null, link: Link = null, dirty = false, madeOne = false, cut = false;
    let newer: string | null = null; // the saved page this one comes from got a newer version somewhere else since
    // the tab that is not in front, with what is true of the page in it
    type Tab = { page: Page; link: Link; dirty: boolean; madeOne: boolean; newer: string | null; gone: boolean };
    let other = null as Tab | null, gone = false as boolean; // gone: the page this tab's was saved as was deleted in the other one
    const elsewhereNewer = (id: string) => { if (other?.link?.id === id) other.newer = id; };
    const elsewhereGone = (id: string) => { if (other?.link?.id === id) { other.link = null; other.dirty = true; other.gone = true; } };
    const trace: string[] = [];
    const from = () => (link && link.who === who ? link.id : null); // saved in one account, the page is nobody else's to save over
    const bad = (rule: string, why: string) => { const f = found.get(rule); if (f) f.n++; else found.set(rule, { n: 1, why: `seed ${seed}, step ${trace.length}: ${why}`, trace: trace.slice(-8) }); };
    const settle = async (ms = 700) => { await page.waitForTimeout(ms); };
    const toastNow = () => page.evaluate(() => { const e = document.getElementById("pg-toast"); return e?.dataset.on === "1" ? e.textContent ?? "" : ""; });
    const screen = () => page.evaluate(() => { try { const s = JSON.parse(sessionStorage.getItem("kumi.session") ?? "null"); return s ? JSON.stringify(s.spec.elements) : ""; } catch { return "broken"; } });
    const shopOf = (els: string) => { try { const x = Object.values(JSON.parse(els)).find((e: any) => e.type === "Site") as any; return String(x?.props.product ?? ""); } catch { return ""; } };
    const nav = async (name: string) => { await page.locator(".tb nav button", { hasText: name }).first().click(); await settle(500); };
    const mine = async () => who === null ? [] : ((await api("/api/me/projects")) as { id: string; name: string }[] | null) ?? [];
    const latest = async (id: string) => { const p = await api("/api/me/projects/" + id); return p ? { name: p.name as string, els: JSON.stringify(p.latest?.spec?.elements ?? {}) } : null; };
    const toPages = async () => { if (await page.locator(".pj").count() === 0) await nav("我的页面"); await page.locator(".pj").waitFor(); await settle(400); };
    const btn = (sel: string, t: string) => page.locator(sel, { hasText: t }).first();

    const acts: Record<string, { w: number; can: () => boolean | Promise<boolean>; go: () => Promise<void> }> = {
      make: { w: 4, can: () => true, go: async () => {
        const shop = pick(SHOPS), ask = `做一个网站，店名 ${shop}，每天 8 点到 18 点，地址 京都市中京区 1-2，电话 075-000-0000`; trace[trace.length - 1] += " " + shop;
        const cmd = page.locator(".tb-cmd input");
        if (await cmd.count() && await cmd.isVisible()) { await cmd.fill(ask); await cmd.press("Enter"); }
        else { await page.locator(".tb button").first().click(); await settle(500); const box = page.locator("textarea, input[type=text]").first(); await box.fill(ask); await box.press("Enter"); await btn("button:visible", "打开这个页面").click(); }
        await settle(1800);
        if (shopOf(await screen()) !== shop) return bad("asking for a page makes that page", `asked for ${shop}, on screen: ${shopOf(await screen()) || "nothing"}`);
        link = null; dirty = true; madeOne = true; } },
      restyle: { w: 3, can: () => madeOne, go: async () => {
        if (await page.locator(".tb-style select").count() === 0) await nav("这一页");
        const sel = page.locator(".tb-style select").first(); if (await sel.count() === 0) return;
        if (!(await sel.isVisible())) await page.locator(".tb-fold").first().click(); // folded on a phone
        const before = await screen(); await sel.selectOption(pick(STYLES)); await settle(900); if (await screen() !== before) dirty = true; } },
      type: { w: 4, can: () => madeOne, go: async () => { // a sentence typed into the first screen's settings, letter by letter as a person does, sometimes taken back
        if (trace.at(-2)?.startsWith("type")) await settle(2100); // two goes at typing less than two seconds apart are one step to undo, on purpose
        await nav("编辑"); await page.locator(".ed-canvas .k-site h1").first().click(); await settle(500);
        const boxes = page.locator(".ed-right input.k-search[id]:not([type=number]), .ed-right textarea[id]"), at: number[] = [];
        for (let i = 0; i < await boxes.count(); i++) { const v = await boxes.nth(i).inputValue(); if (await boxes.nth(i).isVisible() && v && !/[[{\n]/.test(v)) at.push(i); }
        if (!at.length) return bad("the first screen has words to change", "no text setting found");
        const box = boxes.nth(pick(at)), was = await screen(), old = await box.inputValue(), long = R() < 0.4;
        const words = (long ? "我们每天早上六点开始准备，用的都是当天到的材料，做完为止，不隔夜，也不接受提前一天以上的预订，来之前可以先打电话问一声还有没有剩下的，免得白跑一趟，谢谢大家一直以来的照顾。" : "今天也照常营业") + steps;
        await box.click(); await box.press("Control+End"); await box.pressSequentially(words, { delay: 4 }); await settle(500);
        const els = await screen(); if (!els.includes(old + words)) return bad("what is typed is on the page", `${(await box.inputValue()).length} characters in the box, the page has ${els.includes(words) ? "them elsewhere" : "not got them"}`);
        const lost = dirty; dirty = true;
        if (R() < 0.5) { await btn("button", "撤销").click(); await settle(400);
          if (await screen() !== was) { const now = await screen(); return bad("one press of undo takes back what was typed in one go", now.includes(words.slice(0, 5)) ? `${words.length} characters typed, one press leaves most of them` : "something else changed"); }
          dirty = lost; if (R() < 0.5) { await btn("button", "重做").click(); await settle(400); if (await screen() !== els) return bad("redo brings back what was typed", ""); dirty = true; } } } },
      saveNew: { w: 3, can: () => madeOne && who !== null, go: async () => {
        await toPages(); const had = await mine(), els = await screen();
        await btn(".pj-new .k-btn", "存起来").click(); await settle(); const now = await mine(), t = await toastNow();
        if (cut) { if (now.length !== had.length || !/连不上/.test(t)) bad("a save without a connection says so", t || "no notice"); return; }
        if (had.length >= 4) { if (!/最多保存/.test(t)) bad("a full account is told so", t || "no notice"); return; }
        const fresh = now.find((x) => !had.some((y) => y.id === x.id));
        if (!fresh) return bad("“save” puts the page on screen in the account", t || "no notice");
        const l = await latest(fresh.id);
        if (l?.els !== els) bad("what is saved is what is on screen", `${fresh.name}: ${l?.els.length} against ${els.length} characters`);
        link = { id: fresh.id, who: who! }; dirty = false; newer = null; } },
      saveVersion: { w: 4, can: () => madeOne && who !== null, go: async () => {
        await toPages(); const save = btn(".pj-new .k-btn", "保存新版本"), els = await screen();
        if (await save.count() === 0) return;
        const had = await mine(), before = new Map(await Promise.all(had.map(async (x) => [x.id, (await latest(x.id))?.els] as const)));
        await save.click(); await settle(); let t = await toastNow();
        if (!cut && newer && newer === from()) { // saved over unseen: the other version must not be passed over without a word
          if (!/更新的一版/.test(t) || (await latest(newer))?.els !== before.get(newer)) bad("a newer version saved elsewhere is not passed over unsaid", t || "no notice");
          else { await save.click(); await settle(); t = await toastNow(); }
          newer = null; }
        if (cut) { if (!/连不上/.test(t)) bad("a save without a connection says so", t || "no notice"); return; }
        if (!/已保存/.test(t)) return bad("“save a new version” is only offered where it works", t || "no notice");
        for (const x of had) { const l = await latest(x.id); if (l?.els !== before.get(x.id) && shopOf(before.get(x.id)!) !== shopOf(els)) bad("a page is never saved over another one", `${x.name} (${shopOf(before.get(x.id)!)}) now holds ${shopOf(els)}`); }
        if (from() && (await latest(from()!))?.els !== els) bad("what is saved is what is on screen", "the saved page is not the one on screen");
        dirty = false; if (from()) elsewhereNewer(from()!); } },
      open: { w: 3, can: async () => !cut && (await mine()).length > 0, go: async () => {
        await toPages(); const all = await mine(), i = Math.floor(R() * all.length), row = page.locator(".pj-col").first().locator(".pj-list > li > button:first-child").nth(i);
        const was = await screen(), lose = dirty; asked = null; sayYes = true;
        await row.click(); await settle(900); const els = await screen(), l = await latest(all[i].id);
        if (els !== l?.els) return bad("opening a saved page shows that page", `${all[i].name}: on screen ${shopOf(els)}`);
        if (lose && was !== els && !asked) { // unsaved work on screen: it may only go if the person was asked, or can step back to it
          const undo = page.locator("button", { hasText: "撤销" }).first(); const can = await undo.count() > 0 && await undo.isEnabled();
          if (can) { await undo.click(); await settle(500); const back = await screen(); if (back !== was) bad("unsaved work is never thrown away unasked", `undo after opening ${all[i].name} does not bring ${shopOf(was)} back`); else { await page.locator("button", { hasText: "重做" }).first().click(); await settle(500); } }
          else bad("unsaved work is never thrown away unasked", `${shopOf(was)} was on screen, changed and not saved; opening ${all[i].name} replaced it, and there is no way back`); }
        link = { id: all[i].id, who: who! }; dirty = false; newer = null; } },
      restore: { w: 3, can: async () => !cut && !!from() && ((await api(`/api/me/projects/${from()}/versions`)) as unknown[] | null ?? []).length > 1, go: async () => {
        if (await page.locator(".pj").count()) await nav("组件"); await toPages(); const vs = (await api(`/api/me/projects/${from()}/versions`)) as { id: number }[], i = 1 + Math.floor(R() * (vs.length - 1)), was = await screen(), lose = dirty;
        await page.locator(".pj-col").nth(1).locator(".pj-list > li").nth(i).locator("button").click(); await settle(900);
        const v = await api("/api/me/versions/" + vs[i].id), els = await screen();
        if (JSON.stringify(v.spec.elements) !== els) return bad("restoring a version shows that version", `version ${i + 1} of ${vs.length}`);
        if (lose && was !== els) { const undo = page.locator("button", { hasText: "撤销" }).first(); if (!await undo.count() || !await undo.isEnabled()) bad("unsaved work is never thrown away unasked", "restoring an older version replaced it, and there is no way back"); else { await undo.click(); await settle(500); if (await screen() !== was) bad("unsaved work is never thrown away unasked", "undo after restoring does not bring it back"); await page.locator("button", { hasText: "重做" }).first().click(); await settle(500); } }
        dirty = true; newer = null; } },
      savedElsewhere: { w: 2, can: async () => !cut && (await mine()).length > 0, go: async () => { // another tab or device saves a newer version of a page
        const all = await mine(), x = from() && R() < 0.7 ? all.find((a) => a.id === from())! : pick(all); if (!x) return; const p = await api("/api/me/projects/" + x.id), spec = p.latest.spec;
        (Object.values(spec.elements).find((e: any) => e.type === "Site") as any).props.kstyle = pick(STYLES); spec.elements.note = undefined;
        await ctx.request.post(base + `/api/me/projects/${x.id}/versions`, { headers: { origin: base }, data: { spec: { ...spec, state: { ui: { from: "elsewhere " + steps } } }, note: "elsewhere" } });
        if (x.id === from()) newer = x.id; elsewhereNewer(x.id); if (await page.locator(".pj").count()) await nav("组件"); } }, // the list on screen is read again when they come back to it
      otherTab: { w: 1.5, can: () => who !== null && !cut, go: async () => { // the same browser, another tab: signed out there, perhaps in as somebody else
        const p2 = await ctx.newPage(); calm(); const swap = R() < 0.6; trace[trace.length - 1] += swap ? " signs in the other account" : " signs out";
        await p2.goto(base + "/?lang=zh&view=projects"); await p2.locator(".gt-acctbar button", { hasText: "退出登录" }).click(); await p2.locator("form.gt-acct").waitFor(); const w = (1 - who!) as 0 | 1; who = null;
        if (swap) { if (!db.prepare("SELECT 1 AS y FROM user WHERE email = ?").get(emails[w])) await p2.locator("button", { hasText: "还没有账号？注册" }).click();
          await p2.locator("form.gt-acct input[type=email]").fill(emails[w]); const pws = p2.locator("form.gt-acct input[type=password]"); for (let i = 0; i < await pws.count(); i++) await pws.nth(i).fill(PASS);
          await p2.locator("form.gt-acct button[type=submit]").click(); await p2.locator(".gt-acctbar").waitFor(); who = w; }
        await settle(900); await p2.close(); } },
      expired: { w: 1, can: () => who !== null && !cut && madeOne, go: async () => { // signed out from another device: this one learns of it when it asks
        await toPages(); const els = await screen(); db.prepare("DELETE FROM session WHERE userId = (SELECT id FROM user WHERE email = ?)").run(emails[who!]); who = null;
        await btn(".pj-new .k-btn", "存起来").click(); await settle(1000);
        if (!await page.locator("form.gt-acct").count()) bad("a session that has ended shows the sign-in form", await toastNow() || "no notice"); if (await screen() !== els) bad("a session that has ended leaves the page as it is", ""); } },
      remove: { w: 1.2, can: async () => !cut && (await mine()).length > 0, go: async () => {
        await toPages(); const all = await mine(), i = Math.floor(R() * all.length); sayYes = true;
        await page.locator(".pj-col").first().locator(".pj-list .k-iconbtn").nth(i).click(); await settle();
        if ((await mine()).some((x) => x.id === all[i].id)) bad("a deleted page is gone", all[i].name);
        elsewhereGone(all[i].id); if (link?.id === all[i].id) { link = null; dirty = true; } } },
      elsewhere: { w: 1, can: async () => !cut && (await mine()).length > 0, go: async () => { // the same account on another device deletes a page
        const x = pick(await mine()); await api("/api/me/projects/" + x.id, "DELETE"); elsewhereGone(x.id); if (link?.id === x.id) { link = null; dirty = true; }
        await nav("组件"); await toPages(); } } ,
      signOut: { w: 1.5, can: () => who !== null && !cut, go: async () => {
        await toPages(); await btn(".gt-acctbar button", "退出登录").click(); await settle(900); who = null; } },
      signIn: { w: 6, can: () => who === null && !cut, go: async () => {
        const w = (R() < 0.5 ? 0 : 1) as 0 | 1; trace[trace.length - 1] += w ? " B" : " A"; calm(); await toPages();
        const known = !!db.prepare("SELECT 1 AS y FROM user WHERE email = ?").get(emails[w]);
        if (!known) await btn("button", "还没有账号？注册").click();
        await page.locator("form.gt-acct input[type=email]").fill(emails[w]); const pws = page.locator("form.gt-acct input[type=password]");
        for (let i = 0; i < await pws.count(); i++) await pws.nth(i).fill(PASS);
        await page.locator("form.gt-acct button[type=submit]").click(); await settle(1200);
        if (await page.locator(".gt-acctbar").count() === 0) return bad("signing in works", (await page.locator(".pj").innerText()).slice(0, 80));
        who = w; } },
      reload: { w: 2, can: () => !cut, go: async () => {
        const was = await screen(); await toPages(); const could = who !== null && !!from() && await btn(".pj-new .k-btn", "保存新版本").count() > 0;
        await page.reload(); await settle(1300); if (await screen() !== was) bad("a reload keeps the page being made", `${shopOf(was)} → ${shopOf(await screen())}`);
        if (could && await btn(".pj-new .k-btn", "保存新版本").count() === 0) { bad("a reload keeps which saved page this is", "“save a new version” was there before the reload and is not after: the next save makes a second copy"); link = null; dirty = true; } } },
      connection: { w: 1, can: () => who !== null, go: async () => { if (cut) await ctx.unroute("**/api/**"); else await ctx.route("**/api/**", (x) => x.abort("internetdisconnected")); cut = !cut; trace[trace.length - 1] += cut ? " lost" : " back";
        const again = page.locator(".pj button", { hasText: "再读一次" }); if (!cut && await again.count()) { await again.click(); await settle(); } } },
      tab: { w: 5, can: () => !cut, go: async () => { // to the other tab; the first time it is opened, empty or as a copy of this one
        const here: Tab = { page, link, dirty, madeOne, newer, gone };
        if (!other) {
          const copy = madeOne && R() < 0.6; trace[trace.length - 1] += copy ? " (a copy)" : " (a new one)";
          if (copy) { const [p] = await Promise.all([ctx.waitForEvent("page"), page.evaluate(() => { window.open(location.href); })]); watch(p); await p.waitForLoadState(); other = { ...here, page: p }; }
          else { const p = await ctx.newPage(); watch(p); await p.goto(base + "/?lang=zh"); other = { page: p, link: null, dirty: false, madeOne: false, newer: null, gone: false }; }
        }
        const to: Tab = other; page = to.page; link = to.link; dirty = to.dirty; madeOne = to.madeOne; newer = to.newer; gone = to.gone; other = here;
        await page.bringToFront(); await page.evaluate(() => { window.dispatchEvent(new Event("focus")); }); await settle(900); // a browser driven by a program keeps every tab focused: the event a person's return brings is sent by hand
        if (gone) { gone = false; if (await page.locator(".pj").count() === 0) await toPages(); } } }, // the bar may go on naming it until this tab looks at the list
    };

    await page.goto(base + "/?lang=zh"); await settle(1200);
    for (let n = 0; n < STEPS; n++) {
      const can: string[] = []; for (const [k, a] of Object.entries(acts)) if (await a.can()) can.push(k);
      let x = R() * can.reduce((s, k) => s + acts[k].w * (k === "connection" && cut ? 6 : 1), 0), k = can[0]; for (const c of can) { x -= acts[c].w * (c === "connection" && cut ? 6 : 1); if (x <= 0) { k = c; break; } }
      trace.push(k); done[k] = (done[k] ?? 0) + 1; steps++;
      try { await acts[k].go(); } catch (e) { bad("every step can be taken", `${k}: ${(e as Error).message.split("\n")[0].slice(0, 140)}`); await page.goto(base + "/?lang=zh&view=projects").catch(() => undefined); await settle(1200); link = null; }
      // what must hold after any step
      const tab = await page.evaluate(() => ({ proj: document.querySelector(".tb-proj")?.textContent?.replace(/^\/\s*/, "").trim() ?? "", demo: localStorage.getItem("kumi.demo.projects"), rows: [...(document.querySelectorAll(".pj-col")[0]?.querySelectorAll(".pj-list > li > button:first-child b") ?? [])].map((e) => e.textContent ?? ""), who: document.querySelector<HTMLElement>(".gt-acctbar [role=status]")?.innerText ?? "", wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, view: new URLSearchParams(location.search).get("view") ?? "home", pj: !!document.querySelector(".gt-acctbar") && !!document.querySelector(".pj"), save: [...document.querySelectorAll(".pj-new .k-btn")].some((e) => e.textContent?.includes("保存新版本")) }));
      if (tab.wide > 1) bad("nothing scrolls sideways", `${tab.wide}px on ${tab.view}, ${phone ? "phone" : "computer"}, after ${k}`);
      if (tab.demo) { bad("nothing is saved into the browser behind the account's back", k); await page.evaluate(() => localStorage.removeItem("kumi.demo.projects")); }
      if (tab.who && !cut && (who === null || !tab.who.includes(emails[who]))) { bad("the account shown is the one signed in", `shown ${tab.who.split(" ")[0]}, really ${who === null ? "nobody" : emails[who]}, after ${k}`); await page.reload(); await settle(1200); continue; }
      if (tab.pj && !cut) { const srv = (await mine()).map((p) => p.name); if (JSON.stringify(srv) !== JSON.stringify(tab.rows)) bad("the list is the account's own pages", `shown ${tab.rows.join(",") || "none"}; the account has ${srv.join(",") || "none"}`); }
      if (tab.proj && !from()) bad("the bar names the saved page only while it is that page", `“${tab.proj}” after ${k}${who === null ? ", signed out" : ""}`);
      if (tab.pj && tab.save && !from()) bad("“save a new version” is offered only for the page on screen", `offered after ${k}, though the page on screen was never saved here`);
      if (prompts) { bad("nobody is asked for the operator's token", k); prompts = 0; }
      if (crashes.length) { bad("no page errors", crashes[0]); crashes.length = 0; }
    }
    await ctx.close();
  }
} finally { db.close(); await b.close(); stop(); }
console.log(`${steps} steps (${Object.entries(done).map(([k, n]) => `${k} ${n}`).join(", ")})`);
for (const [rule, f] of found) console.log(`✗ ${rule} (${f.n}×)\n    ${f.why}\n    ${f.trace.join(" → ")}`);
if (found.size) process.exit(1);
console.log("\n✓ shuffle");
process.exit(0);
