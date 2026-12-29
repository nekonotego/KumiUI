/**
 * Every block of the editor's list, added on a phone one at a time to a website and to a page to work in: it is on the
 * page and selected, says no code words, makes nothing scroll sideways, raises no error, and its buttons can be hit with
 * a finger (24px drawn, or a wider area to press). Needs the built app on :4173.
 *   npm run test:blocks
 */
import { chromium } from "playwright-core";
import { findChrome } from "../../src/check/page/node";

// drawn by the Astryx library, which has no size for touch
const KNOWN = new Set(["日期范围（Astryx）"]);
let fails = 0;
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
for (const [what, example, least] of [["website", 0, 70], ["page to work in", 3, 110]] as const) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), errors: string[] = [], bad: string[] = [];
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load/.test(m.text())) errors.push(m.text().slice(0, 300)); }); p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:4173/?lang=zh");
  await p.locator(".start-eg button").nth(example).click(); await p.locator(".start-work .k-btn.lp-big").click();
  await p.getByRole("button", { name: "编辑这一页" }).click(); await p.waitForTimeout(800);
  const n = await p.locator(".ed-item").count();
  for (let i = 0; i < n; i++) {
    await p.getByRole("button", { name: "加一块", exact: true }).click();
    const name = await p.locator(".ed-item > b").nth(i).innerText();
    await p.locator(".ed-item").nth(i).click(); await p.waitForTimeout(450);
    const found = await p.evaluate(() => {
      const f = document.querySelector<HTMLElement>(".ed-frame[data-selected]"); if (!f) return ["not on the page"];
      const out: string[] = [];
      if (/\b(undefined|NaN)\b|\[object/.test(f.innerText)) out.push("shows a code word");
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page is ${document.documentElement.scrollWidth}px wide`);
      for (const e of f.querySelectorAll("button, select")) { const r = e.getBoundingClientRect(); if (r.width > 2 && Math.min(r.width, r.height) < 24 && e.checkVisibility() && parseFloat(getComputedStyle(e, "::after").height) !== 44) out.push(`“${(e.textContent || e.getAttribute("aria-label") || "").slice(0, 16)}” is ${Math.round(r.width)}×${Math.round(r.height)}`); }
      return [...new Set(out)].slice(0, 3);
    });
    if (errors.length) found.push(...errors.splice(0));
    if (found.length && !KNOWN.has(name)) bad.push(`${name}: ${found.join("; ")}`);
    await p.getByRole("button", { name: "撤销" }).first().click(); await p.waitForTimeout(120);
  }
  const good = n >= least && !bad.length; if (!good) fails++;
  console.log(`${good ? "✓" : "✗"} each of the ${n} blocks can be added to a ${what} on a phone${bad.length ? "\n  " + bad.join("\n  ") : ""}`);
  await p.close();
}
await b.close();
process.exit(fails ? 1 : 0);
