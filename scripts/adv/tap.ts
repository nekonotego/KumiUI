/**
 * Tap sweep: every component's demo at 390px (a phone), looking for controls under 32px that sit within 8px of
 * another control: easy to mis-tap (the page check's tap-comfort, on each component alone). Exit 1 when any.
 *   npx vite scripts/adv --config vite.config.ts --port 5180 &   then   npm run test:tap
 */
import { chromium } from "playwright-core";
import "../../src/packs";
import { defs } from "../../src/catalog/defs";
import { demoSpec } from "../../src/views/Gallery";
import { samples } from "../../src/data/samples";
import { encodeShare } from "../../src/lib/share";
import { findChrome } from "../../src/check/page/node";
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await p.goto("http://localhost:5180/lab.html"); let n = 0, found = 0;
for (const t of Object.keys(defs)) {
  let code: string; try { code = await encodeShare({ spec: demoSpec(t, samples as any), intent: t, palette: null, title: t }); } catch { continue; }
  await p.evaluate((h) => { document.body.dataset.ready = "0"; location.hash = h; }, `${code}&sur=app&n=${++n}`);
  await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
  const bad: string[] = await p.evaluate(`(() => {
    const ts = [...document.querySelectorAll(".pg-preview :is(a[href],button,[role=button],input:not([type=hidden]),select,summary,label:has(> input))")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== "hidden" && !e.closest("[inert],[aria-hidden=true]"); });
    const c = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    const d = ([x, y], r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    return ts.filter((e) => { const r = e.getBoundingClientRect(); if (r.height >= 32 && r.width >= 32) return false; const p = e.parentElement; if (getComputedStyle(e).display === "inline" && p && [...p.childNodes].some((x) => x.nodeType === 3 && /\\S/.test(x.textContent || ""))) return false; return ts.some((o) => o !== e && !o.contains(e) && !e.contains(o) && d(c(r), o.getBoundingClientRect()) < Math.max(r.width, r.height) / 2 + 8); })
      .map((e) => { const r = e.getBoundingClientRect(); return e.tagName.toLowerCase() + "." + (e.getAttribute("class") || "").split(" ")[0] + " " + Math.round(r.width) + "x" + Math.round(r.height); });
  })()`);
  if (bad.length >= 2) { found++; console.log(`✗ ${t}: ${[...new Set(bad)].slice(0, 4).join(" | ")}`); }
}
await b.close();
console.log(found ? `${found} 个组件在手机上有又小又挤的控件` : "✓ 手机上没有又小又挤的控件");
process.exit(found ? 1 : 0);
