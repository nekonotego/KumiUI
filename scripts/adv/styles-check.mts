/**
 * Every style pack, checked as a page. The made-up café from the home page is opened in each pack three ways: in Chinese
 * at a desktop and a phone width, and in English at the desktop width after switching into the pack from the one
 * before it (the page view's style switch). For each page:
 *  - the app's own in-browser page check has finished and found nothing (waited for, never assumed);
 *  - axe finds no serious or critical problem inside the site;
 *  - every line of text reads against what is really behind it: the words are made transparent, the page is
 *    photographed, and the pixels under each line are measured against the text colour (4.5:1, or 3:1 for large text).
 *    This sees what axe cannot: gradients, patterns, pictures and shapes drawn by ::before / ::after;
 *  - no piece of content reaches past the site's edge (the site clips sideways overflow, so the page's scroll width
 *    alone would never show it);
 *  - the decorative ground holds no text, and decorative characters are not read out by screen readers;
 *  - no rule the download copies loses a declaration (Chrome serialises a shorthand holding var() with one of its
 *    longhands set again as empty longhands);
 *  - the pack's own guard holds (soft UI: every button edge 3:1 against the page; glass and Aero: nothing still
 *    blurred under reduced transparency).
 * A style is a look, never an exemption from these.
 * Needs the built app on :4173. `--only=neu,deco` limits it to some packs.
 */
import { readFileSync } from "node:fs";
import { chromium, type Page } from "playwright-core";
import { findChrome } from "../../src/check/page/node";
import { STYLES } from "../../src/theme/styles";

const arg = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "";
const only = arg.split(",").filter((x) => STYLES.some((s) => s.id === x));
const AXE = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const fails: string[] = [];
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });

const GUARD = String.raw`(() => { const out = [];
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgb = (s) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const site = document.querySelector(".k-site"); if (!site) return ["no site on the page"];
  const ground = site.querySelector(".k-site-ground"); if (ground && ground.textContent.trim()) out.push("the ground layer holds text");
  const edge = site.getBoundingClientRect().right + 1;
  for (const el of site.querySelectorAll("h1, h2, h3, p, li, dd, dt, a, button, figure, img, table")) {
    const r = el.getBoundingClientRect(); if (r.width > 1 && r.right > edge && !el.closest("[role=region], [data-overflow]")) { out.push("reaches past the site's edge (" + Math.round(r.right - edge) + "px): " + el.tagName + "." + el.className + " in " + el.parentElement.className + " " + (el.textContent || "").trim().slice(0, 20)); break; } }
  if (site.dataset.kstyle === "neu") { const page = rgb(getComputedStyle(site).getPropertyValue("--c-dom"));
    for (const btn of site.querySelectorAll(".k-btn")) { const c = getComputedStyle(btn); if (!btn.offsetParent) continue;
      const e = rgb(c.borderTopColor), fill = rgb(c.backgroundColor); const r = Math.max(ratio(e, page), ratio(fill, page));
      if (parseFloat(c.borderTopWidth) < 1 && ratio(fill, page) < 3) out.push("a soft-UI button has no edge");
      else if (r < 3) out.push("a soft-UI button edge is " + r.toFixed(2) + ":1"); } }
  for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch { continue; }
    const walk = (list) => { for (const r of list) { if (r.cssRules && !r.selectorText) { walk(r.cssRules); continue; }
      const m = r.selectorText && /\.(k|st|pm)-/.test(r.selectorText) && r.cssText.match(/[{;]\s*([a-z][a-z-]*):\s*;/); if (m) out.push("a rule loses " + m[1] + " when copied: " + r.cssText.slice(0, 90)); } };
    walk(rules); }
  return out; })()`;

/** each run of text in the site: where it is, its colour and whether it counts as large */
const TEXT_RUNS = String.raw`(() => { const runs = []; const site = document.querySelector(".k-site");
  const w = document.createTreeWalker(site, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement;
    if (!el || el.closest("[aria-hidden=true], .k-site-ground, .k-sr, [hidden]")) continue;
    const c = getComputedStyle(el); if (c.visibility !== "visible" || +c.opacity === 0) continue;
    let clipped = false; for (let a = el; a && a !== site; a = a.parentElement) { const r = a.getBoundingClientRect(); if (r.width <= 1 || r.height <= 1 || getComputedStyle(a).clipPath.startsWith("inset(50%")) { clipped = true; break; } }
    if (clipped) continue; // text kept for screen readers only
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) { if (r.width < 4 || r.height < 6) continue;
      const size = parseFloat(c.fontSize), weight = +c.fontWeight || 400;
      runs.push({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, color: c.color, large: size >= 24 || (size >= 18.66 && weight >= 700), text: t.slice(0, 24) }); } }
  return runs; })()`;

async function readability(p: Page): Promise<string[]> {
  await p.evaluate("scrollTo(0, 0)");
  // entrances still moving would put the words somewhere else by the time of the photograph
  await p.evaluate(`document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getComputedTiming(); if (t && Number.isFinite(t.endTime)) a.finish(); })`);
  await p.evaluate(`[...document.querySelectorAll('.k-site *')].forEach((e) => { const c = getComputedStyle(e); if (c.backgroundClip === 'text' || c.webkitBackgroundClip === 'text') e.setAttribute('data-k-clip-text', ''); })`);
  const runs = await p.evaluate(TEXT_RUNS);
  await p.addStyleTag({ content: ".k-site *, .k-site *::before, .k-site *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; -webkit-text-stroke: 0 !important; text-decoration-color: transparent !important; transition: none !important; caret-color: transparent !important; } .k-site [data-k-clip-text] { background-image: none !important; }" }); // a name painted through its letters is measured by its solid colour, the one that stays without background-clip
  await p.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  const shot = (await p.screenshot({ fullPage: true, animations: "disabled" })).toString("base64");
  return (await p.evaluate(`(async ([png, runs]) => {
    const img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
    const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(img, 0, 0);
    const one = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const parse = (s) => { one.clearRect(0, 0, 1, 1); one.fillStyle = "#000"; one.fillStyle = s; one.fillRect(0, 0, 1, 1); const d = one.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (r, g, b) => 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
    const out = [];
    for (const run of runs) {
      const x0 = Math.max(0, Math.floor(run.x)), y0 = Math.max(0, Math.floor(run.y)), w = Math.min(cv.width - x0, Math.ceil(run.w)), h = Math.min(cv.height - y0, Math.ceil(run.h));
      if (w < 2 || h < 2) continue;
      const d = cx.getImageData(x0, y0, w, h).data; const t = parse(run.color); const ratios = [];
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4;
        const r = t[0] * t[3] + d[i] * (1 - t[3]), g = t[1] * t[3] + d[i + 1] * (1 - t[3]), bl = t[2] * t[3] + d[i + 2] * (1 - t[3]);
        const a = lum(r, g, bl), z = lum(d[i], d[i + 1], d[i + 2]); ratios.push((Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05)); }
      ratios.sort((p, q) => p - q); const worst = ratios[Math.floor(ratios.length * 0.1)] ?? 21;
      const need = run.large ? 3 : 4.5;
      if (worst < need) out.push("text reads at " + worst.toFixed(2) + ":1 over what is behind it (needs " + need + "): " + run.text);
    }
    return [...new Set(out)]; })([${JSON.stringify(shot)}, ${JSON.stringify(runs)}])`)) as string[];
}

async function settled(p: Page, where: string, id: string): Promise<boolean> {
  try {
    await p.waitForFunction(`!!document.querySelector('.k-site[data-kstyle="${id}"]')`, null, { timeout: 15000 });
    await p.waitForFunction(`document.fonts.status === "loaded" && !!document.querySelector('.pg-rendered .ok, .pg-rendered details')`, null, { timeout: 30000 });
    return true;
  } catch { fails.push(`${where}: the page did not open in its style, or its in-page check never finished`); return false; }
}

async function check(p: Page, where: string, glass: boolean) {
  const bad = await p.evaluate(`document.querySelector('.pg-rendered details') ? document.querySelector('.pg-rendered').textContent.slice(0, 160) : ""`) as string;
  if (bad) fails.push(`${where}: in-page check: ${bad}`);
  for (const g of (await p.evaluate(GUARD)) as string[]) fails.push(`${where}: ${g}`);
  const cdp = await p.context().newCDPSession(p);
  const tree = (await cdp.send("Accessibility.getFullAXTree")) as { nodes: { name?: { value?: string }; role?: { value?: string } }[] };
  for (const n of tree.nodes) { const name = n.name?.value ?? "";
    if (["heading", "link", "button"].includes(n.role?.value ?? "") && /^\s*[[>]|[\]_]\s*$/.test(name)) fails.push(`${where}: a screen reader says "${name}" (a decoration is read out)`); }
  await p.addScriptTag({ content: AXE });
  const ax = await p.evaluate(`axe.run(document.querySelector('.k-site'), { resultTypes: ['violations'] }).then((r) => r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id + ' ×' + v.nodes.length + ' ' + v.nodes[0].target.join(' ')))`) as string[];
  for (const a of ax) fails.push(`${where}: axe ${a}`);
  if (glass) {
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
    await p.waitForFunction(`[...document.querySelectorAll('.k-site *')].every((e) => getComputedStyle(e).backdropFilter === 'none')`, null, { timeout: 4000 }).catch(async () => {
      const still = await p.evaluate(`[...document.querySelectorAll('.k-site *')].filter((e) => getComputedStyle(e).backdropFilter !== 'none').slice(0, 4).map((e) => e.className)`) as string[];
      fails.push(`${where}: still blurred under reduced transparency: ${still.join(", ")}`);
    });
    await cdp.send("Emulation.setEmulatedMedia", { features: [] });
  }
  for (const r of await readability(p)) fails.push(`${where}: ${r}`);
}

const runs = [
  { lang: "zh", locale: "zh-CN", w: 1440, switched: false },
  { lang: "zh", locale: "zh-CN", w: 390, switched: false },
  { lang: "en", locale: "en-US", w: 1440, switched: true },
];
for (const [i, s] of STYLES.entries()) {
  if (only.length && !only.includes(s.id)) continue;
  for (const run of runs) {
    const where = `${s.id} ${run.lang} @${run.w}${run.switched ? " (switched in)" : ""}`;
    const p = await b.newPage({ viewport: { width: run.w, height: 900 }, locale: run.locale });
    try {
      await p.goto(`http://localhost:4173/?lang=${run.lang}`, { waitUntil: "networkidle" });
      const from = run.switched ? (i + STYLES.length - 1) % STYLES.length : i; // open the pack before it, then switch
      // the home page shows eight packs until "see all" is pressed
      await p.evaluate(`(() => { const m = document.querySelector('.start-styles-more button[aria-expanded="false"]'); if (m) m.click(); })()`);
      await p.waitForTimeout(300);
      const opened = await p.evaluate(`(() => { const b = [...document.querySelectorAll('.start-styles-grid button.k-btn')][${from}]; if (!b) return false; b.click(); return true; })()`);
      if (!opened) { fails.push(`${where}: no button for this pack on the home page`); continue; }
      if (run.switched) {
        if (!(await settled(p, where, STYLES[from].id))) continue;
        await p.selectOption(".tb-style select", s.id);
      }
      if (!(await settled(p, where, s.id))) continue;
      await check(p, where, s.material === "glass");
    } catch (e) { fails.push(`${where}: the run broke: ${(e as Error).message.split("\n")[0]}`); }
    finally { await p.close(); }
  }
  process.stdout.write(`${s.id} `);
}
// The in-page check must not measure a page in the middle of a change. Switched into another pack, a button takes the
// new ink at once and the new ground over its transition; on the live site that transition stood still for a second
// while the switch morphed, and every page the model designed into another pack was told its contrast was too low.
// Here the transition is made slow on purpose: a check that starts after a fixed pause measures one pack's ink on a
// ground half-way to the other's.
if (!only.length || only.includes("dream")) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
  const where = "material → dream with slow button transitions";
  try {
    const from = STYLES.findIndex((x) => x.id === "material");
    await p.goto("http://localhost:4173/?lang=zh", { waitUntil: "networkidle" });
    await p.evaluate(`(() => { const m = document.querySelector('.start-styles-more button[aria-expanded="false"]'); if (m) m.click(); })()`);
    await p.waitForTimeout(300);
    await p.evaluate(`[...document.querySelectorAll('.start-styles-grid button.k-btn')][${from}].click()`);
    if (await settled(p, where, "material")) {
      await p.addStyleTag({ content: ".k-site .k-btn { transition: background-color 2.5s linear !important; }" });
      await p.selectOption(".tb-style select", "dream");
      if (await settled(p, where, "dream")) {
        const bad = await p.evaluate(`document.querySelector('.pg-rendered details') ? document.querySelector('.pg-rendered').textContent.slice(0, 160) : ""`) as string;
        if (bad) fails.push(`${where}: the in-page check measured the page while it was still changing: ${bad}`);
      }
    }
  } catch (e) { fails.push(`${where}: the run broke: ${(e as Error).message.split("\n")[0]}`); }
  finally { await p.close(); }
}
await b.close();
console.log(`\n${only.length || STYLES.length} style packs × ${runs.length} runs; ${fails.length} problems`);
for (const f of fails) console.log("  ✗", f);
if (fails.length) process.exit(1);
