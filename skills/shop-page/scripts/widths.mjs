// node scripts/widths.mjs <page.html> [folder for screenshots]   Every width a person really has: half screens, tablets, phones, a wide desk.
// Fails on: sideways scroll, words running into other words, words cut off by their box or the screen.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
if (!process.argv[2]) { console.error("usage: node scripts/widths.mjs <page.html> [folder for screenshots]"); process.exit(2); }
const file = resolve(process.argv[2]), out = process.argv[3], bad = [];
if (out) mkdirSync(out, { recursive: true });
// CHROME: path to a browser. Otherwise the one Playwright installed, then the Google Chrome on this computer.
const own = process.env.CHROME, start = (o) => chromium.launch(o);
const b = await (own ? start({ executablePath: own }) : start({}).catch(() => start({ channel: "chrome" }))).catch((e) => {
  console.error("No browser found. Install Google Chrome, run `npx playwright-core install chromium`, or set CHROME to a browser's path.\n" + e.message.split("\n")[0]); process.exit(2); });
for (const [w, h] of [[360, 740], [390, 844], [600, 900], [720, 860], [844, 390], [820, 1180], [960, 1000], [1180, 820], [1440, 900], [1920, 1080]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
  await p.goto(pathToFileURL(file).href); await p.waitForTimeout(700);
  await p.evaluate(async () => { for (const i of document.images) i.loading = "eager"; await Promise.race([Promise.all([...document.images].map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 8000))]); });
  const r = await p.evaluate(() => {
    const w = innerWidth, lines = [], cut = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode, e = n.parentElement, t = n.textContent.trim(); if (!t || e.closest("script,style,option,[data-behind],.sr")) continue;
      const s = getComputedStyle(e); if (s.visibility === "hidden" || +s.opacity < 0.05) continue;
      const g = document.createRange(); g.selectNodeContents(n);
      const f = parseFloat(s.fontSize);
      for (const m of n.textContent.matchAll(/[\w$’']{2,}/g)) { const k = document.createRange(); k.setStart(n, m.index); k.setEnd(n, m.index + m[0].length);
        if (new Set([...k.getClientRects()].map((q) => Math.round(q.top))).size > 1) cut.push(`"${m[0]}" is broken over two lines`); }
      for (const q of g.getClientRects()) { if (q.width < 2 || q.right <= 0 || q.bottom + scrollY <= 0) continue;   // parked off the page for screen readers
        // the drawn letters are shorter than the line box: compare the middle 60%
        const m = (q.top + q.bottom) / 2; lines.push({ t: t.slice(0, 28), x: q.left + 1, r: q.right - 1, y: m - f * 0.32 + scrollY, b: m + f * 0.32 + scrollY, e });
        for (let k = e; k && k !== document.body; k = k.parentElement) { const z = getComputedStyle(k); if (z.display === "inline" || !/hidden|clip/.test(z.overflowY)) continue;
          const box = k.getBoundingClientRect(); if (m < box.top - 1 || m > box.bottom + 1) { cut.push(`"${t.slice(0, 28)}" is cut by its box`); break; } }
        if (q.left < -1 || q.right > w + 1) cut.push(`"${t.slice(0, 28)}" runs off the screen`); }
      if (e.scrollWidth > e.clientWidth + 2 && s.overflowX === "hidden" && s.display !== "inline") cut.push(`"${t.slice(0, 28)}" is cut by its box`);
    }
    const hit = new Set();
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) { const a = lines[i], c = lines[j]; if (a.e === c.e && Math.abs(a.y - c.y) < 2) continue;   // one line in several pieces
      if (Math.min(a.r, c.r) - Math.max(a.x, c.x) > 3 && Math.min(a.b, c.b) - Math.max(a.y, c.y) > 2) hit.add(`"${a.t}" runs into "${c.t}"`); }
    return { over: document.documentElement.scrollWidth - w, hit: [...hit], cut: [...new Set(cut)], words: document.body.innerText.split(/\s+/).length, tall: document.documentElement.scrollHeight, broken: [...document.images].filter((i) => !i.naturalWidth).length };
  });
  const f = [...(r.over > 0 ? [`scrolls sideways by ${r.over}px`] : []), ...r.hit, ...r.cut];
  console.log(`${w}: ${f.length ? f.join("; ") : "ok"}   (${r.words} words, ${(r.tall / h).toFixed(1)} screens)`); bad.push(...f);
  if (r.broken) { bad.push(`${r.broken} pictures did not load`); console.log(`   ${r.broken} pictures did not load`); }
  if (out) await p.screenshot({ path: `${out}/w${w}.png`, fullPage: true });
  await p.close();
}
await b.close(); process.exit(bad.length ? 1 : 0);
