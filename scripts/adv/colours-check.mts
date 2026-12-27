/**
 * Every colour choice a person can make on a website: each style pack in each palette the colour switch offers for it.
 * A pack's details (shadows, rules, dots, glass) are drawn for its own palette; what a person can press must still read.
 *  - the in-page check is clean, and every line of text reads over the real pixels behind it;
 *  - only the colours change: type, layout and words stay.
 * Then, once: a choice is undone with the editor's undo and with "改回去", survives a reload, and goes when the style changes.
 *
 *   npx tsx scripts/adv/colours-check.mts [--only=neu,deco]      needs the built app on :4173
 */
import { chromium, type Page } from "playwright-core";
import { findChrome } from "../../src/check/page/node";
import { STYLES } from "../../src/theme/styles";
import { readability } from "./readability";
const only = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "").split(",").filter(Boolean);
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const fails: string[] = []; let pairs = 0;
const open = async (i: number): Promise<Page> => {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, locale: "zh-CN" });
  await p.goto("http://localhost:4173/?lang=zh", { waitUntil: "networkidle" });
  await p.evaluate(`(() => { const m = document.querySelector('.start-styles-more button[aria-expanded="false"]'); if (m) m.click(); })()`);
  await p.waitForFunction(`document.querySelectorAll('.start-styles-grid button.k-btn').length > ${i}`);
  await p.evaluate(`[...document.querySelectorAll('.start-styles-grid button.k-btn')][${i}].click()`);
  await p.waitForFunction(`!!document.querySelector('.k-site[data-kstyle="${STYLES[i].id}"]')`, null, { timeout: 15000 });
  return p;
};
const checked = (p: Page) => p.waitForFunction(`document.fonts.status === "loaded" && !!document.querySelector('.pg-rendered .ok, .pg-rendered details')`, null, { timeout: 30000 });
const SHAPE = `(() => { const s = document.querySelector(".k-site"); return s.innerText + "|" + [...s.querySelectorAll("h1, h2, .k-section, .k-hero")].map((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return [Math.round(r.width), Math.round(r.height), c.fontFamily.slice(0, 40), c.fontSize].join(); }).join(";"); })()`;
const queue = STYLES.map((s, i) => ({ s, i })).filter((x) => !only.length || only.includes(x.s.id));
await Promise.all([0, 1].map(async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { s, i } = job; const p = await open(i);
    try {
      await checked(p); await p.waitForTimeout(400);
      const before = await p.evaluate(SHAPE);
      const ids = (await p.evaluate(`[...document.querySelectorAll('.look-pick[data-colours]')].map((x) => x.dataset.colours)`)) as string[];
      for (const id of ids) {
        pairs++;
        await p.evaluate(`document.querySelector('.look-pick[data-colours="${id}"]').click()`);
        await p.waitForFunction(`!document.querySelector('.pg-rendered .ok, .pg-rendered details') || document.querySelector('.look-pick[data-colours="${id}"]').getAttribute("aria-pressed") === "true"`);
        await p.waitForTimeout(150); await checked(p);
        const bad = await p.evaluate(`document.querySelector('.pg-rendered details') ? document.querySelector('.pg-rendered').textContent.slice(0, 120) : ""`);
        if (bad) fails.push(`${s.id} + ${id}: in-page check: ${bad}`);
        if ((await p.evaluate(SHAPE)) !== before) fails.push(`${s.id} + ${id}: more than the colours changed`);
        for (const r of (await readability(p)).slice(0, 3)) fails.push(`${s.id} + ${id}: ${r}`);
      }
      process.stdout.write(`${s.id}(${ids.length}) `);
    } catch (e) { fails.push(`${s.id}: the run broke: ${(e as Error).message.split("\n")[0]}`); }
    finally { await p.close(); }
  }
}));
{ // the choice is part of the page
  const p = await open(STYLES.findIndex((x) => x.id === "swiss"));
  const ok = (c: boolean, m: string) => { if (!c) fails.push(m); };
  const bg = () => p.evaluate(`getComputedStyle(document.querySelector(".k-site")).getPropertyValue("--c-dom").trim()`);
  const pick = (id: string) => p.evaluate(`document.querySelector('.look-pick[data-colours="lib-${id}"]').click()`);
  try {
    for (const w of [1280, 390]) { await p.setViewportSize({ width: w, height: 900 }); if (w < 640) await p.getByRole("button", { name: "风格和颜色" }).click(); await p.click(".look-colours > summary"); await p.waitForTimeout(150);
      const r = (await p.evaluate(`(() => { const r = document.querySelector(".look-panel").getBoundingClientRect(); return [r.left, r.right, innerWidth]; })()`)) as number[]; ok(r[0] >= 0 && r[1] <= r[2], `the colour list stays inside a ${w}px window (${r.map(Math.round)})`);
      await p.keyboard.press("Escape"); ok(!(await p.evaluate(`document.querySelector(".look-colours").open`)), "Escape closes the colour list"); }
    await p.setViewportSize({ width: 1280, height: 900 });
    const own = await bg(); await pick("film-tide"); await p.waitForTimeout(300); const tide = await bg(); ok(tide !== own, "a chosen colour set is put on");
    await p.fill(".tb input, .pg-ask input, form input[type=text]", "改回去").catch(() => {}); await p.keyboard.press("Enter"); await p.waitForTimeout(400); ok((await bg()) === own, "改回去 takes the colours back");
    await pick("film-dune"); await p.waitForTimeout(300); const dune = await bg();
    await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector(".k-site"); ok((await bg()) === dune, "the colours survive a reload");
    await p.getByRole("button", { name: "编辑这一页" }).click(); await p.waitForTimeout(800);
    await p.getByRole("button", { name: "撤销", exact: true }).first().isDisabled().catch(() => true);
    await pick("film-winter"); await p.waitForTimeout(300); ok((await bg()) !== dune, "colours change in the editor too");
    await p.getByRole("button", { name: "撤销", exact: true }).first().click(); await p.waitForTimeout(300); ok((await bg()) === dune, "the editor's undo takes one colour change back");
    await p.selectOption(".tb-style select", "editorial"); await p.waitForTimeout(1200);
    ok((await p.evaluate(`document.querySelector('.look-pick').getAttribute("aria-pressed")`)) === "true", "another style brings its own colours");
  } catch (e) { fails.push(`the walk broke: ${(e as Error).message.split("\n")[0]}`); }
  await p.close();
}
await b.close();
console.log(`\n${pairs} pairs of style and colours; ${fails.length} problems`);
for (const f of fails) console.log("  ✗", f);
if (fails.length) process.exit(1);
