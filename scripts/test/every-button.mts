/**
 * Presses everything that can be pressed, in every room, one at a time from a fresh start, then whatever that press
 * brought up (two presses deep). Why: the other tests walk the ways we thought of; a button nobody thought of has no test.
 * A press must do something that can be seen (the page, the address, the focus, a download, a file chooser, a new tab),
 * and must not throw, show an error screen, print code words or push the page wider than the window.
 *   npx tsx scripts/test/every-button.mts [--phone] [--only edit,page] [--port 4173]     (needs the built app on :4173)
 */
import { launch } from "../../src/check/page/node";
const arg = (k: string) => { const i = process.argv.indexOf("--" + k); return i < 0 ? null : process.argv[i + 1]; };
const PHONE = process.argv.includes("--phone"), ONLY = arg("only")?.split(","), BASE = `http://localhost:${arg("port") ?? 4173}/?lang=zh`;
const SITE = "一家咖啡店的官网，手冲 650 円，拿铁 580 円，每天 8:00-18:00，电话 03-1234-5678，可以预约";
type P = any;
const ask = async (p: P, q: string) => { await p.goto(`${BASE}&ask=${encodeURIComponent(q)}`); await p.locator(".start-work").waitFor(); };
const open = async (p: P, q = SITE) => { await ask(p, q); await p.locator(".start-go button").last().click(); await p.locator(".pg-preview").waitFor(); await p.waitForTimeout(500); };
const edit = async (p: P, q = SITE) => { await open(p, q); await p.getByRole("button", { name: "编辑这一页" }).first().click(); await p.locator(".ed-stage, .ed-canvas, [class^=ed-]").first().waitFor(); await p.waitForTimeout(700); };
const view = (v: string) => async (p: P) => { await p.goto(`${BASE}&view=${v}`); await p.waitForTimeout(700); };
const ROOMS: Record<string, (p: P) => Promise<unknown>> = {
  home: async (p) => { await p.goto(BASE); await p.waitForTimeout(700); },
  room: (p) => ask(p, SITE), "room-tool": (p) => ask(p, "订单看板，看每天的销售额和待处理订单"),
  page: (p) => open(p), "page-tool": (p) => open(p, "订单看板，看每天的销售额和待处理订单"),
  edit: (p) => edit(p), "edit-block": async (p) => { await edit(p); await p.locator(".k-site section").first().click({ position: { x: 20, y: 20 } }); await p.waitForTimeout(400); },
  "edit-tool": (p) => edit(p, "订单看板，看每天的销售额和待处理订单"),
  studio: async (p) => { await open(p); await p.goto(`${BASE}&view=studio`); await p.waitForTimeout(900); }, "studio-empty": view("studio"),
  gate: view("gate"), "gate-result": async (p) => { await view("gate")(p); await p.getByText("看这一页的完整结果").click(); await p.waitForTimeout(700); },
  projects: view("projects"), "projects-made": async (p) => { await open(p); await p.goto(`${BASE}&view=projects`); await p.waitForTimeout(700); },
  gallery: view("gallery"), pricing: view("pricing"), import: view("import"), usage: view("usage"), review: view("review"), taste: view("taste"), packs: view("packs"),
  lint: view("lint"), spec: view("spec"), a2ui: view("a2ui"), prompt: view("prompt"), forge: view("forge"),
};
const CAN = "button,a[href],summary,select,input,textarea,[role=button],[role=tab],[role=option],[role=menuitem],[role=radio],[role=checkbox],[role=switch],[role=slider],[tabindex='0']";
// what is on the screen to press, each with a name that stays the same after a reload; things alike (same words, same place in the build) count once
const LIST = `((CAN) => { const seen = {}, out = []; for (const el of document.querySelectorAll(CAN)) { const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  if (r.width < 2 || r.height < 2 || cs.visibility === "hidden" || !el.checkVisibility() || el.matches(".k-skip,.skip,[href='#main']") || el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest("[inert],[aria-hidden=true]") || el.closest("[data-crawl-skip]")) continue;
  const words = (el.getAttribute("aria-label") || el.innerText || el.placeholder || el.name || el.type || "").trim().replace(/\\s+/g, " ").slice(0, 40), where = []; let x = el; for (let i = 0; x && i < 3; i++, x = x.parentElement) where.push(x.tagName + "." + String(x.className && x.className.baseVal === undefined ? x.className : "").split(" ")[0]);
  const id = where.join("<") + "|" + words; if (seen[id]) continue; seen[id] = 1; out.push({ id, words, tag: el.tagName, type: el.type || "", role: el.getAttribute("role") || "" }); } return out; })(${JSON.stringify(CAN)})`;
const FIND = (id: string) => `((CAN, id) => { for (const el of document.querySelectorAll(CAN)) { const words = (el.getAttribute("aria-label") || el.innerText || el.placeholder || el.name || el.type || "").trim().replace(/\\s+/g, " ").slice(0, 40), where = []; let x = el; for (let i = 0; x && i < 3; i++, x = x.parentElement) where.push(x.tagName + "." + String(x.className && x.className.baseVal === undefined ? x.className : "").split(" ")[0]); const r = el.getBoundingClientRect(); if (r.width >= 2 && r.height >= 2 && el.checkVisibility() && where.join("<") + "|" + words === id) return el; } return null; })(${JSON.stringify(CAN)}, ${JSON.stringify(id)})`;
const LOOK = `(() => { const f = document.activeElement; const vals = [...document.querySelectorAll("input,select,textarea")].map((e) => e.type === "checkbox" || e.type === "radio" ? e.checked : e.value).join("|");
  const root = document.body.cloneNode(true); root.querySelectorAll("script,style").forEach((e) => e.remove()); return location.href + vals + "#" + (f ? f.tagName + f.className : "") + scrollY + root.innerHTML; })()`;
const BAD = `(() => { const t = document.body.innerText; return { crash: /出错了|Something went wrong|Unexpected Application Error/.test(t.slice(0, 6000)), words: (t.match(/\\b(undefined|NaN|\\[object Object\\])\\b/) || [null])[0], blank: t.trim().length < 30, wide: document.documentElement.scrollWidth - innerWidth }; })()`;
const browser = await launch(); let pressed = 0; const found: string[] = [];
const rooms = Object.entries(ROOMS).filter(([n]) => !ONLY || ONLY.includes(n));
const press = async (name: string, path: string[]): Promise<any[] | null> => { // walk to the room, press the steps in order, judge the last one
  const ctx = await browser.newContext({ viewport: PHONE ? { width: 390, height: 844 } : { width: 1360, height: 850 }, hasTouch: PHONE, locale: "zh-CN", acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
  const page: P = await ctx.newPage(); const errs: string[] = []; let out = "";
  await ctx.route(/^https?:\/\/(?!localhost)/, (r: any) => r.abort());
  page.on("pageerror", (e: Error) => errs.push(e.message.split("\n")[0])); page.on("download", () => { out += "download "; }); page.on("filechooser", () => { out += "file "; }); page.on("dialog", (d: any) => { out += "dialog "; void d.accept(); }); ctx.on("page", () => { out += "tab "; });
  try {
    await ROOMS[name](page); const room = new URL(page.url()).searchParams.get("view"); let before = [] as any[];
    for (const [n, id] of path.entries()) {
      const last = n === path.length - 1, h = (await page.evaluateHandle(FIND(id))).asElement(); if (!h) { if (last && path.length > 1) return null; found.push(`? ${name}: ${path.map(short).join(" → ")}: not there again`); return null; }
      const was = last ? await page.evaluate(LOOK) : ""; before = last ? await page.evaluate(LIST) as any[] : before; const info = last ? await h.evaluate((e: any) => ({ tag: e.tagName, type: e.type, sel: e.getAttribute("aria-pressed") === "true" || e.getAttribute("aria-selected") === "true" || !!e.getAttribute("aria-current") || (e.type === "radio" && e.checked), href: e.getAttribute("href") ?? "", focusOnly: e.tabIndex === 0 && !/^(BUTTON|A|SUMMARY|SELECT|INPUT|TEXTAREA)$/.test(e.tagName) && !e.getAttribute("role") || e.getAttribute("role") === "region" })) : null;
      if (last && info.tag === "SELECT") { const v = await h.evaluate((e: any) => [...e.options].find((o: any) => !o.selected && !o.disabled)?.value ?? null); if (v === null) return []; await h.selectOption(v); }
      else if (last && (info.tag === "TEXTAREA" || info.tag === "INPUT" && !/^(checkbox|radio|file|range|button|submit|color)$/.test(info.type))) await h.fill(info.type === "number" ? "3" : info.type === "date" ? "2027-03-01" : info.type === "time" ? "10:30" : "测试 abc");
      else if (last && info.type === "range") { await h.focus(); await page.keyboard.press("ArrowRight"); }
      else if (await h.evaluate((e: any) => getComputedStyle(e).pointerEvents === "none")) { await h.focus(); await page.keyboard.press("Enter"); } // for the keyboard only
      else { try { await h.click({ timeout: 9000 }); } catch (e) { const why = (e as Error).message.match(/(\S+[^\n]*intercepts pointer events|outside of the viewport|not visible|not stable|detached)/)?.[0] ?? "no"; if (last) found.push(`✗ ${name}: ${path.map(short).join(" → ")}: cannot be pressed (${why.slice(0, 120)})`); return null; } }
      await page.waitForTimeout(last ? 450 : 500);
      if (!last) continue;
      pressed++; const at = `${name}: ${path.map(short).join(" → ")}`; let now = await page.evaluate(LOOK); if (now === was && !out) { await page.waitForTimeout(900); now = await page.evaluate(LOOK); }
      const b = await page.evaluate(BAD) as any; if (errs.length) found.push(`✗ ${at}: throws ${errs[0].slice(0, 160)}`); if (b.crash) found.push(`✗ ${at}: error screen`); if (b.blank) found.push(`✗ ${at}: blank`); if (b.words) found.push(`✗ ${at}: says ${b.words}`); if (b.wide > 2) found.push(`✗ ${at}: ${b.wide}px wider than the window`);
      if (now === was && !out && !info.focusOnly && !info.sel && !/^mailto:|^tel:/.test(info.href)) found.push(`· ${at}: nothing happens`);
      if (page.isClosed() || new URL(page.url()).searchParams.get("view") !== room) return []; const old = new Set(before.map((x) => x.id)); return (await page.evaluate(LIST) as any[]).filter((x) => !old.has(x.id));
    }
    return [];
  } catch (e) { found.push(`? ${name}: ${path.map(short).join(" → ")}: ${(e as Error).message.split("\n")[0].slice(0, 140)}`); return null; } finally { await ctx.close(); }
};
const short = (id: string) => `「${id.split("|").slice(1).join("|") || id.split("<")[0]}」`;
const jobs: [string, string[]][] = [];
const tried = new Set<string>(); // a thing met before in the same build and with the same words is pressed once over all rooms' second step
if (process.argv.includes("--parts")) { // every control inside every component on the components page
  rooms.length = 0; const ctx = await browser.newContext({ viewport: PHONE ? { width: 390, height: 844 } : { width: 1360, height: 850 }, locale: "zh-CN", hasTouch: PHONE }); await ctx.route(/^https?:\/\/(?!localhost)/, (x: any) => x.abort());
  let p: P = null, errs: string[] = [], out = 0; const fresh = async () => { await p?.close(); p = await ctx.newPage(); p.on("pageerror", (e: Error) => errs.push(e.message.split("\n")[0])); for (const ev of ["download", "filechooser", "popup"]) p.on(ev, () => { out++; }); await view("gallery")(p); await p.locator(".gl-nav button").first().click(); };
  await fresh(); const more = async () => { for (let k = 0; k < 60; k++) { const n = await p.locator(".gl-card").count(); await p.mouse.wheel(0, 20000); await p.waitForTimeout(120); if (n && n === await p.locator(".gl-card").count() && k > 3) return n; } return 0; };
  const n = await more(); console.log(`${n} components`);
  for (let c = 0; c < n; c++) { const card = p.locator(".gl-card").nth(c); await card.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(250); const label = (await card.locator(".gl-type").innerText().catch(() => "")).split(" ")[0] || `#${c}`;
    const t = card.locator(".gl-try"); if (await t.count()) { await t.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(200); }
    const demo = card.locator(".gl-demo"), many = Math.min(30, await demo.locator(CAN).count());
    for (let k = 0; k < many; k++) { await card.locator(".gl-stage").hover({ position: { x: 6, y: 6 }, force: true }).catch(() => {}); // a stage sleeps when nobody is on it
      const el = demo.locator(CAN).nth(k); if (await el.evaluate((e: any) => e.getAttribute("role") === "region" || e.getAttribute("role") === "img" || e.getAttribute("aria-pressed") === "true" || e.getAttribute("aria-selected") === "true" || e.type === "radio" && e.checked || e.tagName === "DIV" && !e.getAttribute("role")).catch(() => true)) continue; if (!(await el.isVisible().catch(() => false)) || !(await el.isEnabled().catch(() => false))) continue; errs = []; out = 0; const what = (await el.evaluate((e: any) => (e.getAttribute("aria-label") || e.innerText || e.tagName).trim().slice(0, 24)).catch(() => "")) as string; const was = await card.evaluate((e: any) => e.innerHTML + [...e.querySelectorAll("input,select,textarea")].map((x) => x.checked + x.value).join());
      const tag = await el.evaluate((e: any) => e.tagName + ":" + (e.type ?? "")).catch(() => ""); try { if (/^SELECT/.test(tag)) await el.selectOption({ index: 1 }, { timeout: 1500 }); else if (/^TEXTAREA|^INPUT:(text|search|email|tel|url|number|password|date|time)/.test(tag)) { await el.focus(); await p.keyboard.type("1"); } else if (/range/.test(tag)) { await el.focus(); await p.keyboard.press("ArrowRight"); } else await el.click({ timeout: 1500 }); } catch (e) { const why = (e as Error).message.match(/[^\n]*intercepts pointer events/)?.[0].trim().slice(0, 110); if (why) found.push(`· part ${label}: 「${what}」 covered: ${why}`); continue; }
      await p.waitForTimeout(160); pressed++; const now = await card.evaluate((e: any) => e.innerHTML + [...e.querySelectorAll("input,select,textarea")].map((x) => x.checked + x.value).join()).catch(() => "gone"); const bad = await p.evaluate(BAD) as any;
      if (errs.length) found.push(`✗ part ${label}: 「${what}」 throws ${errs[0].slice(0, 140)}`); if (bad.crash || bad.blank) { found.push(`✗ part ${label}: 「${what}」 error screen`); await fresh(); await more(); } if (bad.words) found.push(`✗ part ${label}: 「${what}」 says ${bad.words}`); if (bad.wide > 2) found.push(`✗ part ${label}: 「${what}」 ${bad.wide}px too wide`);
      if (now === was && !out && !/^A:/.test(tag)) found.push(`· part ${label}: 「${what}」 (${tag}) nothing happens`); if (!/view=gallery/.test(p.url())) { found.push(`· part ${label}: 「${what}」 leaves the page`); await fresh(); await more(); } } }
  await ctx.close(); }
for (const [name, go] of rooms) { const ctx = await browser.newContext({ viewport: PHONE ? { width: 390, height: 844 } : { width: 1360, height: 850 }, hasTouch: PHONE, locale: "zh-CN" }); const p = await ctx.newPage(); try { await go(p); const l = await p.evaluate(LIST) as any[]; for (const x of l) { if (tried.has(name + x.id)) continue; tried.add(name + x.id); if (/^(gallery|packs|taste)$/.test(name) && jobs.filter((j) => j[0] === name).length > 90) continue; jobs.push([name, [x.id]]); } console.log(`${name}: ${l.length} to press`); } catch (e) { found.push(`? ${name}: room does not open: ${(e as Error).message.split("\n")[0]}`); } await ctx.close(); }
const deep = new Set<string>(); let i = 0;
await Promise.all(Array.from({ length: 3 }, async () => { while (i < jobs.length) { const [name, path] = jobs[i++]; const more = await press(name, path); if (more && path.length < 2) for (const m of more.slice(0, 40)) if (!deep.has(m.id)) { deep.add(m.id); jobs.push([name, [...path, m.id]]); } if (i % 100 === 0) console.log(`… ${i}/${jobs.length}`); } }));
await browser.close();
const uniq = [...new Set(found)].sort(); console.log(`\n${pressed} presses in ${rooms.length} rooms${PHONE ? " (phone)" : ""}`); for (const f of uniq) console.log(f);
if (uniq.some((f) => f.startsWith("✗"))) process.exit(1);
