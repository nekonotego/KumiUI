/**
 * One person making one page, start to finish, on a computer and on a phone: say it, open the editor, add a price list
 * with the first screen selected, type into it, change the colours, take it back, keep a backup, open the backup, and
 * open the downloaded file with the network cut off. Every step is looked at from what the person sees.
 *   npm run build && (cd dist && python3 -m http.server 4173 &) && npm run test:use
 */
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { findChrome } from "../../src/check/page/node";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
for (const [who, width, height, phone] of [["computer", 1280, 800, false], ["phone", 390, 844, true]] as const) {
  const ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, locale: "zh-CN", acceptDownloads: true });
  const p = await ctx.newPage(), errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message)); p.on("dialog", (d) => d.accept());
  const said = (sel: string) => p.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " "));
  await p.goto("http://127.0.0.1:4173/?lang=zh");
  await p.locator(".start-eg button").first().click();
  await p.locator(".start-work .k-btn.lp-big").click();
  await p.getByRole("button", { name: "编辑这一页" }).click();
  const row = p.locator(".ed-right input");
  const fill = async (was: string, now: string) => { for (const i of await row.all()) if (await i.inputValue() === was) { await i.fill(now); await i.blur(); return; } throw new Error(`no box holds ${was}`); };
  await p.locator(".ed-frame:not([data-container])").first().click({ position: { x: 60, y: 20 } });
  await p.waitForTimeout(900);
  /** what of the selected block and of its settings is inside the window */
  const seen = () => p.evaluate(() => {
    const bar = document.querySelector(".ed-canvas")!.getBoundingClientRect(), f = document.querySelector(".ed-frame[data-selected]")?.getBoundingClientRect(), s = document.querySelector(".ed-insp-h")?.getBoundingClientRect();
    return { block: f ? Math.round((Math.min(f.bottom, bar.bottom, innerHeight) - Math.max(f.top, bar.top, 0)) / Math.min(f.height, bar.height) * 100) : 0, settings: !!s && s.top >= 0 && s.bottom <= innerHeight, wide: document.documentElement.scrollWidth - innerWidth };
  });
  const first = await seen();
  ok(first.block >= 50 && first.settings && first.wide <= 0, `${who}: a block pressed on the page is in view together with its settings (${JSON.stringify(first)})`);
  await fill("店名写在这里", "晴空咖啡"); await p.waitForTimeout(300);
  const named = await said(".ed-canvas");
  ok(!named.includes("店名写在这里") && named.split("晴空咖啡").length >= 4, `${who}: the shop's name typed once stands in the menu, on the first screen and in the foot`);
  await p.locator(".ed-item", { hasText: "价目表" }).first().click();
  await p.waitForTimeout(900);
  const added = await seen();
  ok(added.block >= 50 && added.settings, `${who}: a block added while the first screen is selected is on the page and in view, with its settings (${JSON.stringify(added)})`);
  ok((await said(".ed-canvas")).includes("名称写在这里"), `${who}: the new price list shows its first line, with no group name given`);
  await fill("名称写在这里", "手冲咖啡"); await fill("价格写在这里", "600 円"); await fill("价目表", "喝的");
  await p.waitForTimeout(300);
  ok(/手冲咖啡.*600 円/.test(await said(".ed-canvas")) && await p.locator(".ed-canvas h2", { hasText: "喝的" }).evaluateAll((all) => all.some((h) => h.getBoundingClientRect().height > 20)), `${who}: what is typed in the settings is on the page, the heading included`);
  if (phone) {
    const low = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".ed-right .k-btn, .ed-toolbar button, .tb-sub button")].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.height < 43.5; }).map((e) => `${e.textContent?.trim()} ${Math.round(e.getBoundingClientRect().height)}`));
    ok(low.length === 0, `phone: every button of the editor is a finger high (${low.slice(0, 5).join(", ") || "all 44px"})`);
  }
  await p.getByRole("button", { name: "看完成的样子" }).click();
  const lacks = await said(".tb-sub");
  ok(!/名字|卖什么/.test(lacks) && /营业时间/.test(lacks), `${who}: the line of what is still missing counts what was added in the editor (${lacks.slice(0, 40)})`);
  const accent = () => p.evaluate(() => getComputedStyle(document.querySelector(".k-site")!).getPropertyValue("--c-acc").trim());
  const before = await accent();
  await p.locator(".look-colours > summary").click();
  await p.locator('.look-pick[data-colours^="lib-film-"]').first().click();
  await p.keyboard.press("Escape"); await p.waitForTimeout(700);
  const changed = await accent();
  ok(changed !== before && (await said(".k-site")).includes("手冲咖啡"), `${who}: other colours are put on and the words stay (${before} → ${changed})`);
  await p.reload(); await p.waitForTimeout(1200);
  ok(await accent() === changed && (await said(".k-site")).includes("手冲咖啡"), `${who}: a reload keeps the page and its colours`);
  const ask = p.locator(".tb textarea, .tb input[type=text], .tb input:not([type])").first();
  await ask.fill("改回去"); await ask.press("Enter"); await p.waitForTimeout(900);
  // what "改回去" can take back does not outlive a reload; the page must be whole either way
  ok((await said(".k-site")).includes("手冲咖啡"), `${who}: asking to go back never costs the person their words`);
  const [file] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /下载网页/ }).first().click()]);
  const path = await file.path(), html = readFileSync(path, "utf8");
  const off = await b.newContext({ viewport: { width, height }, offline: true, hasTouch: phone, isMobile: phone }), q = await off.newPage(), bad: string[] = [];
  q.on("pageerror", (e) => bad.push(e.message)); await q.setContent(html); await q.waitForTimeout(600);
  const got = await q.evaluate(() => ({ text: document.body.innerText, wide: document.documentElement.scrollWidth - innerWidth, acc: getComputedStyle(document.querySelector(".k-site")!).getPropertyValue("--c-acc").trim() }));
  const now = await accent();
  ok(/手冲咖啡/.test(got.text) && got.wide <= 0 && got.acc === now && bad.length === 0, `${who}: the downloaded file opens without a network, same words and colours, nothing sideways (${got.acc}, ${got.wide}px, ${bad[0] ?? "no errors"})`);
  await off.close();
  // another page is asked for: the one changed by hand is a step back away, and nothing offers to make it again from the first answers
  ok(await p.getByRole("button", { name: "回去补内容" }).count() === 0, `${who}: a page changed by hand is not offered to be made again from the first answers`);
  await ask.fill("牙科诊所的网站"); await ask.press("Enter"); await p.waitForTimeout(1200);
  const other = await said(".k-site"), told = await said("body");
  await p.getByRole("button", { name: "编辑这一页" }).click(); await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(700);
  ok(!other.includes("手冲咖啡") && told.includes("上一页还在") && (await said(".ed-canvas")).includes("手冲咖啡"), `${who}: after asking for another page, undo brings the changed one back, and the person is told so`);
  // and it is still theirs: not offered to be made again, and safe from the next request too
  await p.getByRole("button", { name: "看完成的样子" }).click();
  const offered = await p.getByRole("button", { name: "回去补内容" }).count();
  await ask.fill("花店的网站"); await ask.press("Enter"); await p.waitForTimeout(1200);
  await p.getByRole("button", { name: "编辑这一页" }).click(); await p.getByRole("button", { name: "撤销" }).first().click({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(700);
  ok(offered === 0 && (await said(".ed-canvas")).includes("手冲咖啡"), `${who}: a page brought back by undo is kept from the next request as well`);
  ok(errors.length === 0, `${who}: no error on the way (${errors.slice(0, 2).join(" | ") || "none"})`);
  await ctx.close();
}
// the name inside the sentence: used where it is safe, one press where it is not, and always the person's to correct
for (const [who, width, phone] of [["computer", 1280, false], ["phone", 390, true]] as const) {
  const ctx = await b.newContext({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone, locale: "zh-CN" }), p = await ctx.newPage();
  const start = async (q: string) => { await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.evaluate(() => sessionStorage.clear()); await p.reload(); await p.locator(".start-ask textarea").first().fill(q); await p.locator(".start-ask button").first().click(); await p.locator("#q-name").waitFor(); };
  const made = async () => { await p.locator(".start-work .k-btn.lp-big").click(); await p.locator(".pg-preview h1").first().waitFor(); return (await p.locator(".pg-preview h1").first().innerText()).trim(); };
  await start("给青叶咖啡做个官网"); const a1 = await made(); ok(a1 === "青叶咖啡", `${who}: a name said in the sentence heads the page (${a1})`);
  await start("给青叶咖啡做个官网"); await p.locator("#q-name").fill("青葉珈琲店"); const a2 = await made(); ok(a2 === "青葉珈琲店", `${who}: a name read wrongly is put right in the same panel (${a2})`);
  await start("青叶咖啡的官网"); const take = p.getByRole("button", { name: "就叫「青叶咖啡」" }), box = await take.boundingBox(); if (phone) await p.screenshot({ path: "/tmp/name-phone.png" }); else await p.screenshot({ path: "/tmp/name-desk.png" });
  await take.click(); const kept = await p.locator("#q-name").inputValue(); const a3 = await made(); ok(kept === "青叶咖啡" && a3 === "青叶咖啡" && (!phone || (box?.height ?? 0) >= 43.5), `${who}: a name that is only likely is one press (${a3}, ${Math.round(box?.height ?? 0)}px high)`);
  await start("给青叶咖啡做个官网，三轩茶屋的自家烘焙咖啡店，每天现烤"); const own = p.getByRole("button", { name: "就用「三轩茶屋的自家烘焙咖啡店，每天现烤」" }), wide = await own.evaluate((e) => ({ h: Math.round(e.getBoundingClientRect().height), cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || (() => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().height + 8 > e.clientHeight; })() || document.documentElement.scrollWidth > innerWidth })); await own.scrollIntoViewIfNeeded(); await p.waitForTimeout(600); await p.screenshot({ path: `/tmp/about-${who}.png` });
  const none = !(await p.locator(".start-work").innerText()).includes("每天现烤\n"); await own.click(); await made(); const page = await p.locator(".pg-preview").innerText(); ok(none && !wide.cut && page.includes("三轩茶屋的自家烘焙咖啡店，每天现烤"), `${who}: the line the shop says about itself is one press, and then under its name (${JSON.stringify(wide)})`);
  await start("青叶咖啡的官网"); const a4 = await made(); ok(a4 === "店名写在这里", `${who}: and without that press the page keeps its gap (${a4})`);
  await ctx.close();
}
await b.close();
console.log(fails ? `✗ use: ${fails} failed` : "✓ use: all passed");
process.exit(fails ? 1 : 0);
