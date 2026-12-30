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
  if (phone) {
    // the questions stand alone on a phone, with the way on in reach from the first of them, and the way back keeps the answers
    await p.locator("#q-name").waitFor(); await p.waitForTimeout(600);
    const alone = await p.evaluate(() => { const go = document.querySelector(".start-go button")!.getBoundingClientRect(); return { others: [...document.querySelectorAll<HTMLElement>(".start > :not(.start-work)")].filter((e) => e.offsetHeight > 0).length, go: go.top >= 0 && go.bottom <= innerHeight, thin: document.querySelector(".start-thin")?.textContent ?? "" }; });
    ok(alone.others === 0 && alone.go && alone.thin !== "" && !/左边|除了名字/.test(alone.thin), `phone: after “Start” only the questions are on the screen, with the button to go on (${JSON.stringify(alone).slice(0, 80)})`);
    await p.locator("#q-phone").fill("03-0000-0000"); await p.getByRole("button", { name: "改这句话" }).click(); await p.waitForTimeout(400);
    const front = await p.evaluate(() => document.activeElement?.id === "start-in" && document.querySelector<HTMLElement>(".start-top")!.offsetHeight > 0);
    await p.locator(".start-top .start-ask button").first().click(); await p.waitForTimeout(400);
    ok(front && await p.locator("#q-phone").inputValue() === "03-0000-0000", "phone: the sentence can be gone back to, and what was filled in is still there");
    await p.locator("#q-phone").fill("");
  }
  else {
    // the questions and the page they make stand side by side in one window; what is typed is brought into sight on the page
    await p.locator("#q-name").waitFor(); await p.waitForTimeout(500);
    const whole = await p.evaluate(() => ({ scrolls: document.documentElement.scrollHeight - innerHeight, others: document.querySelectorAll(".start > :not(.start-work)").length, go: document.querySelector(".start-go button")!.getBoundingClientRect().bottom <= innerHeight, wide: document.querySelector(".start-stage .thumb > div")!.clientWidth }));
    ok(whole.scrolls <= 0 && !whole.others && whole.go && whole.wide >= 1270, `computer: after “Start” the questions and the whole-width page fill the window, nothing else (${JSON.stringify(whole)})`);
    await p.locator("#q-phone").fill("03-9999-0000"); await p.waitForTimeout(900);
    ok(await p.evaluate(() => { const s = document.querySelector(".st-page")!.getBoundingClientRect(); return [...document.querySelectorAll<HTMLElement>(".st-page a, .st-page dd")].some((e) => { const r = e.getBoundingClientRect(); return e.textContent!.includes("03-9999-0000") && r.top >= s.top && r.bottom <= s.bottom; }); }), "computer: what is typed can be seen on the page at once"); await p.locator("#q-phone").fill("");
    // the other kind of page is really made, and the name of the site leads back to the front page with the sentence kept
    await p.getByRole("button", { name: "自己用的后台" }).click(); await p.waitForTimeout(600); const tool = await p.locator(".start-stage").evaluate((e) => !e.querySelector(".k-site") && !!e.querySelector(".k-stat, .k-table, table")); await p.getByRole("button", { name: "对外的网站" }).click(); await p.waitForTimeout(400);
    await p.locator(".tb-brand").click(); await p.locator("#start-in").waitFor(); const kept = await p.locator("#start-in").inputValue(), front = await p.locator(".start-work").count(); await p.locator(".start-top .start-ask button").first().click(); await p.locator("#q-name").waitFor();
    ok(tool && kept.includes("咖啡店") && front === 0, `computer: “a tool for ourselves” makes one, and the front page can be gone back to (${[tool, kept, front]})`);
  }
  await p.locator(".start-work .k-btn.lp-big").click();
  if (phone) { await p.waitForTimeout(900); const top = await p.evaluate(() => document.querySelector(".pg-preview")!.getBoundingClientRect().top + scrollY); ok(top <= 360, `phone: the page made begins on the first screen (${Math.round(top)}px down)`); }
  await p.getByRole("button", { name: "编辑这一页" }).click();
  const row = p.locator(".ed-right input");
  const fill = async (was: string, now: string) => { for (const i of await row.all()) if (await i.inputValue() === was) { await i.fill(now); await i.blur(); return; } throw new Error(`no box holds ${was}`); };
  await p.locator(".ed-frame:not([data-container])").first().click({ position: { x: 60, y: 20 } });
  await p.waitForTimeout(900);
  /** what of the selected block and of its settings is inside the window */
  const seen = () => p.evaluate(() => {
    const bar = document.querySelector(".ed-stage")!.getBoundingClientRect(), f = document.querySelector(".ed-frame[data-selected]")?.getBoundingClientRect(), s = document.querySelector(".ed-insp-h")?.getBoundingClientRect();
    return { block: f ? Math.round((Math.min(f.bottom, bar.bottom, innerHeight) - Math.max(f.top, bar.top, 0)) / Math.min(f.height, bar.height) * 100) : 0, settings: !!s && s.top >= 0 && s.bottom <= innerHeight, wide: document.documentElement.scrollWidth - innerWidth };
  });
  const first = await seen();
  ok(first.block >= 50 && first.settings && first.wide <= 0, `${who}: a block pressed on the page is in view together with its settings (${JSON.stringify(first)})`);
  await fill("店名写在这里", "晴空咖啡"); await p.waitForTimeout(300);
  const named = await said(".ed-canvas");
  ok(!named.includes("店名写在这里") && named.split("晴空咖啡").length >= 4, `${who}: the shop's name typed once stands in the menu, on the first screen and in the foot`);
  await p.getByRole("button", { name: "加一块", exact: true }).click(); await p.locator('.ed-item:has(> b:text("价目表"))').first().click();
  await p.waitForTimeout(900);
  const added = await seen();
  ok(added.block >= 50 && added.settings, `${who}: a block added while the first screen is selected is on the page and in view, with its settings (${JSON.stringify(added)})`);
  ok((await said(".ed-canvas")).includes("名称写在这里"), `${who}: the new price list shows its first line, with no group name given`);
  await fill("名称写在这里", "手冲咖啡"); await fill("价格写在这里", "600 円"); await fill("价目表", "喝的");
  await p.waitForTimeout(300);
  ok(/手冲咖啡.*600 円/.test(await said(".ed-canvas")) && await p.locator(".ed-canvas h2", { hasText: "喝的" }).evaluateAll((all) => all.some((h) => h.getBoundingClientRect().height > 20)), `${who}: what is typed in the settings is on the page, the heading included`);
  if (phone) {
    const extra = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".ed-devices, .ed-score, .ed-wide")].filter((e) => e.offsetHeight > 0).length);
    ok(extra === 0, "phone: the editor shows no width previews, readings or counts of errors");
    const low = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".ed-right .k-btn, .ed-toolbar button, .tb-sub button")].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.height < 43.5; }).map((e) => `${e.textContent?.trim()} ${Math.round(e.getBoundingClientRect().height)}`));
    ok(low.length === 0, `phone: every button of the editor is a finger high (${low.slice(0, 5).join(", ") || "all 44px"})`);
  }
  await p.getByRole("button", { name: "看完成的样子" }).click();
  const lacks = await said(".pg-rendered");
  ok(!/名字|卖什么/.test(lacks) && /营业时间/.test(lacks), `${who}: the line of what is still missing counts what was added in the editor (${lacks.slice(0, 40)})`);
  const accent = () => p.evaluate(() => getComputedStyle(document.querySelector(".k-site")!).getPropertyValue("--c-acc").trim());
  const before = await accent();
  if (phone) await p.getByRole("button", { name: "风格和颜色" }).click();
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
  const [file] = await Promise.all([p.waitForEvent("download"), (async () => { if (phone) await p.getByRole("button", { name: "下载网页", exact: true }).click(); await p.getByRole("button", { name: /下载网页文件/ }).click(); })()]);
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
  const none = !(await p.locator(".start-work .start-stage").innerText()).includes("每天现烤\n"); await own.click(); await made(); const page = await p.locator(".pg-preview").innerText(); ok(none && !wide.cut && page.includes("三轩茶屋的自家烘焙咖啡店，每天现烤"), `${who}: the line the shop says about itself is one press, and then under its name (${JSON.stringify(wide)})`);
  await start("青叶咖啡的官网"); const a4 = await made(); ok(a4 === "店名写在这里", `${who}: and without that press the page keeps its gap (${a4})`);
  await ctx.close();
}
// the example in an empty box is there to be read: none is cut off on a phone, in any language
for (const [lang, locale] of [["zh", "zh-CN"], ["en", "en-US"], ["ja", "ja-JP"], ["es", "es-ES"]]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale }), p = await ctx.newPage();
  const cut = () => p.evaluate(() => [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(".start input, .start textarea")].filter((e) => e.placeholder && !e.value && e.offsetHeight > 0).filter((e) => {
    const was = e.scrollLeft; const c = getComputedStyle(e), room = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
    const t = document.createElement("div"); t.textContent = e.placeholder; Object.assign(t.style, { position: "absolute", visibility: "hidden", font: c.font, letterSpacing: c.letterSpacing, lineHeight: c.lineHeight, whiteSpace: e.tagName === "INPUT" ? "nowrap" : "pre-wrap", overflowWrap: "anywhere", width: e.tagName === "INPUT" ? "max-content" : room + "px" });
    document.body.append(t); const over = e.tagName === "INPUT" ? t.offsetWidth > room + 1 : t.offsetHeight > e.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom) + 1; t.remove(); e.scrollLeft = was; return over;
  }).map((e) => e.placeholder));
  await p.goto(`http://127.0.0.1:4173/?lang=${lang}`, { waitUntil: "networkidle" }); await p.evaluate(() => document.fonts.ready);
  const front = await cut(); await p.locator(".start-eg button").first().click(); await p.locator("#q-name").waitFor(); const asked = await cut();
  ok(front.length + asked.length === 0, `phone, ${lang}: every example in an empty box can be read whole (${[...front, ...asked].join(" | ") || "all"})`);
  await ctx.close();
}
// "not right": what the page is said to have changed is on the page, survives a reload and the download, and goes back
for (const [who, width, phone] of [["computer", 1280, false], ["phone", 390, true]] as const) {
  const ctx = await b.newContext({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone, locale: "zh-CN", acceptDownloads: true, reducedMotion: "reduce" }), p = await ctx.newPage();
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.locator(".start-ask textarea").first().fill("咖啡店的官网，手冲 38 元，拿铁 32 元，每天 8:00-18:00"); await p.locator(".start-ask button").first().click(); await p.locator(".start-work .k-btn.lp-big").click(); await p.locator(".pg-preview h1").first().waitFor();
  const look = () => p.evaluate(() => { const site = document.querySelector(".pg-preview .k-site")!, sec = site.querySelector(".k-section")!, c = getComputedStyle(site), v = document.querySelector<HTMLElement>(".pg-preview")!;
    return { style: site.getAttribute("data-kstyle"), pad: parseFloat(getComputedStyle(sec).paddingTop), text: parseFloat(c.fontSize), bg: c.getPropertyValue("--c-dom").trim(), face: getComputedStyle(site.querySelector("h1")!).fontFamily, page: JSON.stringify(JSON.parse(sessionStorage.getItem("kumi.session")!).spec.elements), vars: [...v.style].map((k) => `${k}:${v.style.getPropertyValue(k)}`).sort().join(";"), wide: document.documentElement.scrollWidth - innerWidth }; });
  const say = async (t: string) => { const c = p.locator(".tb-cmd input"); await c.fill(t); await c.press("Enter"); await p.waitForTimeout(800); return { ...(await look()), note: (await p.locator("#pg-toast").textContent()) ?? "" }; };
  const first = await look();
  const plain = await say("太土了"), again = await say("还是太土"), room = await say("太挤了"), big = await say("看不清"), hue = await say("颜色不协调"), face = await say("字体很廉价");
  ok(plain.style !== first.style && again.style !== plain.style && again.style !== first.style, `${who}: “太土了” puts another style on, and said again a third one (${first.style} → ${plain.style} → ${again.style})`);
  ok(room.pad > again.pad && big.text > room.text && hue.bg !== big.bg && face.face !== hue.face, `${who}: “太挤了” gives room (${again.pad} → ${room.pad}px), “看不清” larger words (${room.text} → ${big.text}px), the colours and the face change when they are what is wrong`);
  ok([plain, again, room, big, hue, face].every((x) => x.note.includes("改了") && x.note.includes("改回去") && x.wide <= 0), `${who}: each time the person is told what changed and how to take it back, and nothing runs off the side`);
  await p.reload(); await p.waitForTimeout(1200); const kept = await look(); ok(kept.pad === face.pad && kept.text === face.text && kept.bg === face.bg && kept.face === face.face && kept.style === face.style, `${who}: all of it is still there after a reload`);
  if (phone) await p.getByRole("button", { name: "下载网页", exact: true }).click();
  const [file] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /下载网页文件/ }).click()]);
  const q = await ctx.newPage(); await q.setContent(readFileSync(await file.path(), "utf8")); const out = await q.evaluate(() => ({ pad: parseFloat(getComputedStyle(document.querySelector(".k-section")!).paddingTop), text: parseFloat(getComputedStyle(document.querySelector(".k-site")!).fontSize) })); await q.close();
  ok(out.pad === face.pad && out.text === face.text, `${who}: and in the downloaded file (${out.pad}px, ${out.text}px)`);
  // a fresh page in the same tab, so that every step can be taken back
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.evaluate(() => sessionStorage.clear()); await p.reload(); await p.locator('.start-wall-cap button[data-demo="0"]').click(); await p.locator(".pg-preview h1").first().waitFor(); await p.waitForTimeout(700);
  const start = await look(); for (const t of ["高级一点", "太挤了，按了没感觉", "太像AI做的", "看不清，颜色不协调"]) await say(t); let back = await look(); for (let i = 0; i < 4; i++) back = await say("改回去");
  ok(back.page === start.page && back.vars === start.vars, `${who}: “改回去” four times is the example exactly as it was opened`);
  // where the button goes is chosen by name, never by an address the person has to know
  await p.getByRole("button", { name: "编辑这一页" }).click(); ok(!(await p.locator(".ed-side").innerText()).includes("没有地址"), `${who}: a shop whose phone number is on the first screen is not told it has none`); if (!phone) { const c = await p.locator(".ed-canvas").evaluate((e) => [e.clientWidth, Math.round(e.getBoundingClientRect().width), e.parentElement!.clientWidth]); ok(c[0] === 1280 && c[1] === c[2] && c[2] < 1280, `${who}: the editor arranges the page at a computer's width and fits it to the space (${c})`); } await p.locator(".ed-canvas .k-site h1").first().click(); await p.waitForTimeout(700);
  { const go = p.locator(".ed-right select").filter({ hasText: "网址、电话或邮箱" }).first(), offers = (await go.locator("option").allTextContents()).join(" / ");
    const shown = await p.locator(".ed-right input").evaluateAll((all) => all.some((i) => (i as HTMLInputElement).value.startsWith("#")));
    await go.selectOption("other"); await p.getByLabel("网址、电话或邮箱").first().pressSequentially("03 1234 5678"); await p.waitForTimeout(300);
    const href = await p.locator(".ed-canvas .k-hero a.k-btn").first().getAttribute("href");
    ok(!shown && /跳到：/.test(offers) && !/[a-z]/.test(offers) && href === "tel:03 1234 5678", `${who}: a button's link is picked by the name of the part, or written as a phone number (${offers.slice(0, 60)} → ${href})`);
    for (let i = 0; i < 2; i++) { await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(400); } // the choice and the number are a step each
    const kind = await go.inputValue(), back = kind === "other" ? await p.getByLabel("网址、电话或邮箱").first().inputValue() : kind, page = await p.locator(".ed-canvas .k-hero a.k-btn").first().getAttribute("href");
    ok(back === page?.replace(/^tel:/, "") && back !== "03 1234 5678", `${who}: undo puts the link back in the page and in its box alike (${back} / ${page})`); }
  await ctx.close();
}
// the first screen says why: the same shop goes from the usual AI look to real packs, by itself once and then on a press
for (const [who, width, height] of [["computer", 1440, 900], ["phone", 390, 640]] as const) {
  const ctx = await b.newContext({ viewport: { width, height }, locale: "zh-CN" }), p = await ctx.newPage();
  await p.goto("http://127.0.0.1:4173/?lang=zh"); const on = () => p.locator('.shop-pick[aria-pressed="true"]').innerText(), pic = p.locator(".shop-now img");
  await pic.waitFor(); ok(await pic.evaluate((e) => (e as HTMLImageElement).naturalWidth > 400), `${who}: it starts from the usual AI look`);
  const ground = () => p.evaluate(() => [".start-top", ".tb"].map((q) => getComputedStyle(document.querySelector(q)!).backgroundColor.match(/\d+/g)!.slice(0, 3).join(" ")).join());
  await p.waitForTimeout(6500); const rest = await on(); await p.waitForTimeout(2500);
  ok(rest !== "AI 常见的样子" && await on() === rest, `${who}: it plays through once and stops (${rest})`);
  { const [a, bar] = (await ground()).split(","), was = a; await p.locator(".shop-pick").last().click(); await p.waitForTimeout(700); const [c, bar2] = (await ground()).split(",");
    ok(a === bar && c === bar2 && c === was, `${who}: the first screen and the bar above it are one ground, whatever look is on show (${was} → ${c})`); }
  { const dead = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".start-styles-grid > li, .start-strip > li")].filter((li) => { // a picture that opens a page opens it wherever it is pressed
      if (!li.offsetParent) return false; li.scrollIntoView({ block: "center" }); const r = li.querySelector(".start-wall-shot")!.getBoundingClientRect();
      return [[.5, .5], [.9, .1]].some(([x, y]) => !document.elementFromPoint(r.left + r.width * x!, r.top + r.height * y!)?.closest(".start-wall-cap button")); }).length);
    ok(dead === 0, `${who}: every picture of a page can be pressed anywhere (${dead} cannot)`); await p.evaluate(() => scrollTo(0, 0)); }
  await p.getByRole("button", { name: "AI 常见的样子" }).click(); await p.waitForTimeout(2500); ok(await on() === "AI 常见的样子" && await p.locator(".shop-open").isDisabled(), `${who}: after a press it never moves by itself, and the AI look is not offered to edit`);
  if (who === "phone") { const fill: string[] = []; for (const vw of [360, 520, 600, 760]) { await p.setViewportSize({ width: vw, height: 800 }); await p.locator(".shop-pick", { hasText: "包豪斯" }).click(); await p.waitForTimeout(700);
    const gap = await p.evaluate(() => document.querySelector(".shop-page")!.getBoundingClientRect().height - document.querySelector(".shop-now .thumb")!.getBoundingClientRect().height); if (Math.abs(gap) > 4) fill.push(`${vw}: ${Math.round(gap)}`); } ok(!fill.length, `${who}: the page fills its frame at every width (${fill.join(", ")})`); await p.setViewportSize({ width, height }); }
  await p.locator(".shop-pick", { hasText: "包豪斯" }).click(); await p.locator(".shop-open").click(); await p.locator(".ed-canvas .k-site").first().waitFor();
  ok(await p.locator(".ed-canvas .k-site").first().getAttribute("data-kstyle") === "bauhaus", `${who}: the look chosen is the one that opens in the editor`);
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.locator(".start-code").scrollIntoViewIfNeeded(); await p.locator(".start-code-src[data-ready]").waitFor(); const code = await p.locator(".start-code-src").innerText();
  ok(/export default function \w+\(\)/.test(code) && code.includes(await p.locator(".start-code h1").first().innerText().then((t) => t.replace(/\s/g, ""))) && !/kumiui["']/.test(code), `${who}: beside a page stands its own React code, made on the spot (${code.length} characters)`);
  await p.locator(".start-code > .k-btn").click(); await p.locator(".pg-preview .k-site").first().waitFor(); ok(await p.locator(".pg-preview .k-site").first().getAttribute("data-kstyle") === "swiss", `${who}: and the page opens as it was shown, ready to export`);
  await ctx.close();
}
// an empty place on the page says what goes in it and takes it there: nothing on the page is left looking unfinished
for (const [who, width, phone] of [["computer", 1280, false], ["phone", 390, true]] as const) {
  const ctx = await b.newContext({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone, locale: "zh-CN", acceptDownloads: true, reducedMotion: "reduce" }), p = await ctx.newPage(), errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.locator("#start-in").fill("咖啡店的官网"); await p.locator(".start-top .start-ask button").first().click(); await p.locator(".start-work .k-btn.lp-big").click(); await p.locator(".gap").waitFor();
  const slots = () => p.locator(".gap li").count(), site = () => p.evaluate(() => { const c = document.querySelector(".pg-preview .k-site")!.cloneNode(true) as HTMLElement; c.querySelector(".gap")?.remove(); return c.textContent ?? ""; });
  const all = await slots(), why = await p.locator(".gap small").allInnerTexts(); await p.screenshot({ path: `/tmp/gap-${who}.png`, fullPage: true });
  ok(all === 5 && why.every((t) => t.length > 6), `${who}: a page with nothing given shows what it waits for and what each is for (${all})`);
  const give = async (k: string, v: string) => { await p.locator(`#gap-${k}`).fill(v); await p.locator(`.gap li:has(#gap-${k}) button[type=submit]`).click(); await p.waitForTimeout(500); };
  await p.locator("#gap-address").fill("三轩茶屋 2-14-3"); // half done in one place while another is filled
  await give("offers", "手冲 38元\n拿铁 32元"); const kept = await p.locator("#gap-address").inputValue();
  const big = p.locator(".name-in"), shown = () => p.locator(".pg-preview .k-hero h1").evaluate((h) => { const e = h.querySelector<HTMLElement>(".name-in") ?? h.querySelector<HTMLElement>(".k-hero-name")!, s = getComputedStyle(e); return [s.fontFamily, s.fontSize, s.writingMode, s.color].join(); });
  await p.locator(".pg-preview .k-product").first().click(); ok(await big.evaluate((e) => e === document.activeElement), `${who}: pressing the name in the bar leads to the big line, ready to type`);
  await p.keyboard.type("青叶"); await p.keyboard.press("Escape"); ok((await site()).includes("店名写在这里") && await big.textContent() === "", `${who}: Escape takes back what was typed`);
  await big.click(); await p.keyboard.type("青叶"); await p.keyboard.press("Tab"); await p.waitForTimeout(100); await p.keyboard.press("Shift+Tab"); await p.waitForTimeout(700);
  ok(await big.count() === 1 && await big.evaluate((e) => document.activeElement === e && e.textContent === "青叶"), `${who}: going back into the big line at once goes on writing, the half name is not put in`);
  await p.keyboard.press("End"); await p.keyboard.type("咖啡"); await p.waitForTimeout(400); const typed = await shown();
  if (phone) await p.keyboard.press("Enter"); else await p.locator(".tb-export > .tb-dl").click(); // leaving by any press puts it in, before that press does its work
  await p.waitForTimeout(700); ok(await big.count() === 0 && await shown() === typed && await p.evaluate(() => document.querySelectorAll(".pg-preview .k-site").length === 1 && (document.querySelector(".pg-preview .k-site")!.textContent!.match(/青叶咖啡/g) ?? []).length >= 3), `${who}: the name typed in the big line looks as it does when it is there, and is in the bar and the foot too (${typed} / ${await shown()} / ${await big.count()} / ${((await site()).match(/青叶咖啡/g) ?? []).length})`);
  await give("hours", "8:00–18:00"); await give("address", "三轩茶屋 2-14-3");
  const text = await site(); ok(["手冲", "38元", "拿铁", "青叶咖啡", "8:00–18:00", "三轩茶屋 2-14-3"].every((t) => text.includes(t)) && !text.includes("店名写在这里") && kept === "三轩茶屋 2-14-3" && await slots() === 2, `${who}: what is filled in is on the page at once, and what was half typed elsewhere is still there (${await slots()} left)`);
  const order = await p.evaluate(() => [...document.querySelectorAll(".pg-preview .k-site main > *")].map((e) => e.id || e.className.toString().split(" ")[0])); const go = await p.locator(".pg-preview .k-hero a.k-btn").first().getAttribute("href");
  ok(order.indexOf("offers") > 0 && order.indexOf("offers") < order.indexOf("visit") && order.indexOf("visit") < order.indexOf("gap") && go === "#visit" || go === "#offers", `${who}: in the order the page would have had, with a button that leads there (${order.join(" ")} ${go})`);
  await give("phone", "没有"); ok(await slots() === 2 && /数字/.test(await p.locator("#pg-toast").innerText()), `${who}: a phone without digits is not put on the page, and why is said`);
  await p.locator(".gap li:has(#gap-phone) .gap-no").click(); await p.waitForTimeout(300); ok(await slots() === 1, `${who}: what this shop has no use for is crossed off`);
  await p.reload(); await p.waitForTimeout(1000); ok(await slots() === 1 && (await site()).includes("青叶咖啡"), `${who}: a reload keeps what was filled in and what was crossed off`);
  if (phone) await p.getByRole("button", { name: "下载网页", exact: true }).click();
  const [file] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /下载网页文件/ }).click()]), html = readFileSync(await file.path(), "utf8");
  ok(!/class="gap|只有你知道|gap-about/.test(html.replace(/<style[\s\S]*?<\/style>/g, "")) && html.includes("青叶咖啡"), `${who}: and none of the waiting places is in the downloaded file`);
  await p.locator("#gap-about").fill("自家烘焙"); await p.locator(".gap button[type=submit]").click(); await p.waitForTimeout(500);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await p.screenshot({ path: `/tmp/gap-${who}-done.png`, fullPage: true });
  ok(await p.locator(".gap").count() === 0 && (await site()).includes("自家烘焙") && wide <= 0 && errors.length === 0, `${who}: with the last one the box is gone and the page is whole (${errors[0] ?? "no errors"})`);
  await ctx.close();
}
// 2b. A page with no picture opens on its name, as wide as the line: also while that name is being written on the page
// (the hidden line it stands on is 1px wide, and measured by that every letter once grew to the cap).
for (const [who, width, phone] of [["computer", 1280, false], ["phone", 390, true]] as const) {
  const ctx = await b.newContext({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone, locale: "zh-CN" }), p = await ctx.newPage();
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.locator("#start-in").fill("修钟表的铺子的官网"); await p.locator(".start-top .start-ask button").first().click(); await p.locator(".start-work .k-btn.lp-big").click(); await p.locator(".gap").waitFor();
  await p.evaluate(() => document.querySelector(".pg-preview .k-site")!.setAttribute("data-kstyle", "riso")); // one that sets the name wide, whichever this request was given
  await p.locator(".name-in").click(); await p.keyboard.type("慢半拍钟表铺"); await p.waitForTimeout(500);
  const line = () => p.evaluate(() => { const h = document.querySelector<HTMLElement>(".pg-preview .k-hero h1")!, e = [...h.querySelectorAll<HTMLElement>(".k-hero-name")].at(-1)!, r = document.createRange(); r.selectNodeContents(e); const box = h.getBoundingClientRect(), t = r.getBoundingClientRect(); return { part: t.width / box.width, lines: Math.round(t.height / parseFloat(getComputedStyle(h).fontSize) / 1.2) }; });
  const writing = await line(); await p.keyboard.press("Enter"); await p.waitForTimeout(700); const there = await line();
  ok([writing, there].every((x) => x.lines === 1 && x.part > 0.8 && x.part <= 1), `${who}: with no picture the name fills one line, while it is written and after (${JSON.stringify([writing, there])})`);
  await ctx.close();
}
// 2c. An update goes up while somebody is here: a script that is not there any more is answered with the page itself.
{ const ctx = await b.newContext({ viewport: { width: 1280, height: 844 }, locale: "zh-CN" }), p = await ctx.newPage(); let gone = 1;
  const page = (r: import("playwright-core").Route) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>x</title>" });
  await ctx.route(/assets\/index-[^/]+\.js/, (r) => (gone-- > 0 ? page(r) : r.continue()));
  await p.goto("http://127.0.0.1:4173/?lang=zh"); await p.locator("#start-in").waitFor({ timeout: 15000 }).catch(() => {}); ok(await p.locator("#start-in").count() === 1, "the page comes back by itself when its script was not there the first time");
  await p.locator("#start-in").fill("咖啡店的官网，手冲 38元"); await p.locator(".start-top .start-ask button").first().click(); await p.locator(".start-work .k-btn.lp-big").click(); await p.locator(".pg-preview").waitFor(); await p.waitForTimeout(3500);
  await ctx.route(/assets\//, page); const [f] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }).catch(() => null), p.locator(".tb-export > .tb-dl").click()]); ok(!!f, "a tab left open over an update still downloads its page");
  await ctx.close();
  { const c3 = await b.newContext({ locale: "zh-CN" }), s = await c3.newPage(); let loads = 0; s.on("load", () => loads++); await c3.route(/assets\/index-[^/]+\.css/, page);
    await s.goto("http://127.0.0.1:4173/?lang=zh"); await s.waitForTimeout(4500); ok(loads === 1 && await s.locator("#start-in").count() === 1, `a style sheet that never comes does not reload an app that is there (${loads})`); await c3.close(); }
  const c2 = await b.newContext({ locale: "zh-CN" }), q = await c2.newPage(); let asked = 0; await c2.route(/assets\/index-[^/]+\.js/, (r) => { asked++; return page(r); });
  await q.goto("http://127.0.0.1:4173/?lang=zh"); await q.getByText("请刷新一下").waitFor({ timeout: 30000 }).catch(() => {}); ok(await q.getByText("请刷新一下").count() === 1 && asked === 5, `a script that never comes: asked again four times, then it says so (${asked})`); await c2.close(); }
// 3. Typing, letter by letter, as people do. Until 2026-12-26 the box was swapped for a taller one at the 61st letter (the
// rest went nowhere), undo took back one letter, a page of typing pushed the page before out of what undo can reach, and
// a list written a line each took no new line and no space.
for (const [who, width, phone] of [["computer", 1280, false], ["phone", 390, true]] as const) {
  const ctx = await b.newContext({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone, locale: "zh-CN" }), p = await ctx.newPage();
  const page = () => p.evaluate(() => { const s = JSON.parse(sessionStorage.getItem("kumi.session") ?? "null"); return JSON.stringify(s?.spec.elements ?? {}); });
  const ask = async (q: string) => { const c = p.locator(".tb-cmd input"); await c.fill(q); await c.press("Enter"); await p.waitForTimeout(1500); };
  const undo = async (n = 1) => { for (let i = 0; i < n; i++) await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(500); };
  await p.goto("http://127.0.0.1:4173/?lang=zh&view=page"); await p.waitForTimeout(900);
  await ask("做一个网站，店名 山茶咖啡，每天 8 点到 18 点，地址 京都市中京区 1-2，电话 075-000-0000");
  await p.getByRole("button", { name: "编辑这一页" }).click(); await p.waitForTimeout(500);
  await p.locator(".ed-canvas .k-site h1").first().click(); await p.waitForTimeout(500);
  const first = await page(), box = p.locator(".ed-right input.k-search[id]").first(), long = "我们每天早上六点开始准备，用的都是当天到的材料，做完为止，不隔夜。来之前可以先打电话问一声还有没有剩下的，免得白跑一趟，谢谢大家一直以来的照顾，我们明天见。";
  await box.click(); await box.press("End"); await p.keyboard.type(long, { delay: 4 }); await p.waitForTimeout(400);
  ok((await page()).includes(long), `${who}: a sentence of ${long.length} letters typed into one setting is on the page to its last letter`);
  await undo(); ok(await page() === first, `${who}: one press of undo takes the sentence back`);
  await box.click(); await box.press("End"); await p.keyboard.type("早上", { delay: 4 }); await p.waitForTimeout(2300); await p.keyboard.type("好", { delay: 4 }); await undo();
  ok((await page()).includes("早上") && !(await page()).includes("早上好"), `${who}: after a pause it is another step`); await undo();
  await box.click(); await box.press("End"); await p.keyboard.type("乙丙", { delay: 4 }); const typed = await p.waitForTimeout(150).then(page);
  await p.getByRole("button", { name: "撤销" }).first().click(); await p.getByRole("button", { name: "重做" }).first().click(); await box.click(); await box.press("End"); await p.keyboard.type("丁", { delay: 4 }); await undo();
  ok(typed !== first && await page() === typed, `${who}: typed on right after undo and redo, the step that was brought back stays a step`); await undo();
  // the page before, with a great deal typed into the new one
  await box.click(); await box.press("End"); await p.keyboard.type("甲", { delay: 4 }); await p.waitForTimeout(300); const worked = await page();
  await p.locator(".tb nav button", { hasText: "这一页" }).click(); await p.waitForTimeout(400); await ask("做一个网站，店名 鹤见花店，每天 9 点到 17 点");
  await p.getByRole("button", { name: "编辑这一页" }).click(); await p.waitForTimeout(500); await p.locator(".ed-canvas .k-site h1").first().click(); await p.waitForTimeout(500);
  await box.click(); await box.press("End"); await p.keyboard.type(long, { delay: 4 }); await p.waitForTimeout(300); await undo(2);
  ok(await page() === worked, `${who}: with ${long.length} letters typed into the new page, the one before it can still be had back`);
  // a list written a line each
  await p.getByRole("button", { name: "加一块", exact: true }).click(); await p.locator('.ed-item:has(> b:text("方案选择"))').first().click(); await p.waitForTimeout(700);
  const lines = p.locator(".ed-right .ed-field", { hasText: "一行一项" }).locator("textarea").first();
  await lines.click(); await lines.press("Control+End"); await p.keyboard.type("same day\nfree delivery", { delay: 4 }); await p.waitForTimeout(400);
  const now = (await lines.inputValue()).split("\n");
  ok(now.join("|") === "same day|free delivery" && (await page()).includes('"free delivery"'), `${who}: in a list written a line each, a new line and a space can be typed (${JSON.stringify(now)})`);
  await ctx.close();
}
await b.close();
console.log(fails ? `✗ use: ${fails} failed` : "✓ use: all passed");
process.exit(fails ? 1 : 0);
