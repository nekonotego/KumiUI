/**
 * Text that touches the screen edge on phones (lost side padding). Code blocks, tables and sideways-scrolling strips are left alone.
 */
import { checkPage, launch } from "../../src/check/page/node";
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const browser = await launch();
try {
  const edge = async (f: string) => (await checkPage(f, { browser, lang: "en", noInteract: true })).findings.filter((x: any) => x.id === "edge-tight");
  const bad = await edge("examples/layout/edge-bad.html");
  ok(bad.length === 1 && bad[0].group === "mobile" && bad[0].level === "warn", `bad page: edge-tight warn (${bad.map((x: any) => x.title).join(" | ") || "none"})`);
  const good = await edge("examples/layout/edge-good.html");
  ok(good.length === 0, `good page: nothing (${good.length})`);
  const site = await edge("site/index.html");
  ok(site.length === 0, `product page: nothing (${site.length})`);
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ edge");
