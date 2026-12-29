/**
 * Contrast scan of the whole catalog: every group of the component page, in two languages (so two default palettes),
 * every piece of text against the solid colour behind it. Text over a picture or a translucent layer is left to the page check.
 * Needs the built app on :4173 (`npm run build && (cd dist && python3 -m http.server 4173 &)`).
 */
import { chromium } from "playwright-core"; import { findChrome } from "../../src/check/page/node";
const FN = `(() => { const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true }); const rgb = (s) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; }; const out = [];
  for (const e of document.querySelectorAll(".gl-demo h2, .gl-demo h3, .gl-demo h4, .gl-demo p, .gl-demo b, .gl-demo span, .gl-demo button, .gl-demo label, .gl-demo td, .gl-demo th, .gl-demo li, .gl-demo dt, .gl-demo dd")) {
    if (![...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue; const cs = getComputedStyle(e); if (cs.visibility === "hidden" || cs.display === "none" || !e.offsetParent) continue;
    let bg = null, a = e, img = false; while (a && !bg) { const c = getComputedStyle(a); if (c.backgroundImage !== "none") { img = true; break; } const v = rgb(c.backgroundColor); if (v[3] > 0.99) bg = v; else if (v[3] > 0.01) { img = true; break; } a = a.parentElement; }
    if (img || !bg) continue; const fg = rgb(cs.color); if (fg[3] < 0.99) continue; let op = 1; for (let x = e; x; x = x.parentElement) op *= Number(getComputedStyle(x).opacity); if (op < 1) continue;
    const L1 = lum(fg), L2 = lum(bg), cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    if (cr < 3) { const card = e.closest(".gl-card"); const t = card && card.querySelector(".gl-type"); out.push((t ? t.textContent.split(" ")[0] : "?") + " " + e.tagName.toLowerCase() + "." + String(e.className || (e.parentElement && e.parentElement.className) || "").split(" ")[0] + " " + cr.toFixed(1)); } }
  return out; })()`;
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const bad = new Map<string, string>(); let groups = 0;
for (const l of ["en", "zh"]) { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.goto(`http://localhost:4173/?lang=${l}&view=gallery`); await p.waitForTimeout(1500);
  const n = await p.locator(".gl-nav button").count();
  for (let i = 1; i < n; i++) { await p.locator(".gl-nav button").nth(i).click(); await p.waitForTimeout(700); await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 160)); } }); await p.waitForTimeout(500); groups++;
    for (const x of (await p.evaluate(FN)) as string[]) bad.set(x.replace(/ [\d.]+$/, ""), l + " " + x); } }
console.log(groups, "group views;", bad.size, "low-contrast text kinds"); for (const v of bad.values()) console.log(" ", v);
await b.close();
if (bad.size) process.exit(1);
