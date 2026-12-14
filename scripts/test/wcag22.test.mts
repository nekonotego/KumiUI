/**
 * WCAG 2.2 2.4.11 Focus Not Obscured (Minimum): a keyboard stop entirely covered by a fixed/sticky layer.
 * The common real case: a cookie banner pinned to the bottom; Tab scrolls a link just into view, under the banner.
 * Fixed page: scroll-padding plus room at the end of the page.
 */
import { checkPage, launch } from "../../src/check/page/node";
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const browser = await launch();
try {
  const ids = async (f: string) => (await checkPage(f, { browser, lang: "en", noMobile: true })).findings.map((x: any) => x.id);
  const bad = await ids("examples/a11y/focus-obscured-bad.html");
  ok(bad.includes("focus-obscured"), "bottom cookie banner covering Tab stops: found (2.4.11)");
  const good = await ids("examples/a11y/focus-obscured-good.html");
  ok(!good.includes("focus-obscured"), "same page with scroll-padding and end space: not flagged");
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ wcag22");
