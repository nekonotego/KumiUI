/**
 * Every style pack, checked as a page: the made-up café from the home page opened in each pack, at a desktop and a
 * phone width. For each: the app's own in-browser page check finds nothing, axe finds no serious or critical problem
 * inside the site, nothing scrolls sideways, the decorative ground holds no text, the pack's id is on the page, and
 * the pack's own guard holds (soft UI: every button edge 3:1 against the page; glass and Aero: an opaque surface
 * when transparency is reduced). A style is a look, never an exemption from these.
 * Needs the built app on :4173 (`npm run build && (cd dist && python3 -m http.server 4173 &)`).
 * `--only neu,deco` limits it to some packs.
 */
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { findChrome } from "../../src/check/page/node";
import { STYLES } from "../../src/theme/styles";

const only = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? process.argv[process.argv.indexOf("--only") + 1] ?? "").split(",").filter((x) => STYLES.some((s) => s.id === x));
const AXE = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const WIDTHS = [1440, 390];
const fails: string[] = [];
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });

const GUARD = `(() => { const out = [];
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgb = (s) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const site = document.querySelector(".k-site"); if (!site) return ["no site on the page"];
  const ground = site.querySelector(".k-site-ground"); if (ground && ground.textContent.trim()) out.push("the ground layer holds text");
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push("scrolls sideways (" + document.documentElement.scrollWidth + "px)");
  if (site.dataset.kstyle === "neu") { const page = rgb(getComputedStyle(site).getPropertyValue("--c-dom"));
    for (const btn of site.querySelectorAll(".k-btn")) { const c = getComputedStyle(btn); if (!btn.offsetParent) continue;
      const edge = rgb(c.borderTopColor), fill = rgb(c.backgroundColor); const r = Math.max(ratio(edge, page), ratio(fill, page));
      if (parseFloat(c.borderTopWidth) < 1 && ratio(fill, page) < 3) out.push("a soft-UI button has no edge");
      else if (r < 3) out.push("a soft-UI button edge is " + r.toFixed(2) + ":1"); } }
  return out; })()`;

for (const [i, s] of STYLES.entries()) {
  if (only.length && !only.includes(s.id)) continue;
  for (const w of WIDTHS) {
    const p = await b.newPage({ viewport: { width: w, height: 900 }, locale: "zh-CN" });
    await p.goto("http://localhost:4173/?lang=zh", { waitUntil: "networkidle" });
    await p.evaluate(`[...document.querySelectorAll('.start-styles-grid button.k-btn')][${i}].click()`);
    await p.waitForFunction(`!!document.querySelector('.k-site[data-kstyle="${s.id}"]')`, null, { timeout: 15000 }).catch(() => fails.push(`${s.id} @${w}: the page did not open in its style`));
    await p.waitForTimeout(3000); // fonts and the in-page check
    const where = `${s.id} @${w}`;
    const said = await p.evaluate(`(document.body.innerText.match(/在这个浏览器里检查[^\\n]*/) || [""])[0]`) as string;
    if (said && !/没有发现问题/.test(said)) fails.push(`${where}: ${said.slice(0, 120)}`);
    for (const g of (await p.evaluate(GUARD)) as string[]) fails.push(`${where}: ${g}`);
    await p.addScriptTag({ content: AXE });
    const ax = await p.evaluate(`axe.run(document.querySelector('.k-site'), { resultTypes: ['violations'] }).then((r) => r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id + ' ×' + v.nodes.length + ' ' + v.nodes[0].target.join(' ')))`) as string[];
    for (const a of ax) fails.push(`${where}: axe ${a}`);
    if (s.material === "glass") {
      await p.emulateMedia({ reducedMotion: "reduce" });
      const cdp = await p.context().newCDPSession(p); await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
      await p.waitForTimeout(800); // let any transition on the surface finish
      const still = await p.evaluate(`[...document.querySelectorAll('.k-site .k-section .k-frame, .k-site .k-hero-text')].filter((e) => { const c = getComputedStyle(e); return c.backdropFilter && c.backdropFilter !== 'none'; }).map((e) => e.className + ' in ' + (e.parentElement?.className ?? ''))`) as string[];
      if (still.length) fails.push(`${where}: still blurred under reduced transparency: ${still.join(', ')}`);
    }
    await p.close();
  }
  process.stdout.write(`${s.id} `);
}
await b.close();
console.log(`\n${(only.length || STYLES.length)} style packs × ${WIDTHS.length} widths; ${fails.length} problems`);
for (const f of fails) console.log("  ✗", f);
if (fails.length) process.exit(1);
