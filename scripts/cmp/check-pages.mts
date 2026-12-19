/**
 * The same check on many pages, for the comparison (docs/对比报告.md): the page check (AI look, incoherence, a11y,
 * phone problems) plus a press probe (does a button show anything while it is held?).
 *
 *   npx tsx scripts/cmp/check-pages.mts list.tsv out.json
 *
 * list.tsv: one page per line, "<group>\t<label>\t<url>". Every page runs behind the egress gate (launch egress +
 * loopback: public addresses and this machine, where each build is served; never the LAN or cloud metadata).
 * The output keeps the findings per page; the report only ever shows counts per group.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkPage, launch } from "../../src/check/page/node";

const [listFile, outFile] = process.argv.slice(2);
const rows = readFileSync(listFile, "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => l.split("\t"));
const LOOK = new Set(["gradient-hero", "gradient-text", "glow", "glass-card", "pill-eyebrow", "icon-card-row", "nested-cards", "incoherent", "purple", "all-centered", "default-font"]);

// pages that are not ours: every connection through the egress gate (public addresses, plus this machine, where each build is served)
const browser = await launch(process.env.CMP_LOCAL ? {} : { egress: true, loopback: true });
const out: any[] = [];
for (const [group, label, url] of rows) {
  const rec: any = { group, label, url };
  try {
    const rep = await checkPage(url, { browser, deadlineMs: 60000 });
    rec.score = rep.score;
    rec.findings = rep.findings.map((f: any) => ({ id: f.id, level: f.level, look: LOOK.has(f.id) }));
    rec.a11ySerious = rep.a11y.filter((x: any) => /serious|critical/.test(x.impact ?? "")).length;
    rec.a11y = rep.a11y.length;
    rec.unsettled = !!rep.unsettled;
  } catch (e: any) { rec.error = String(e?.message ?? e).slice(0, 200); }
  // press probe: up to 10 visible buttons, :active forced, does any visible style change?
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(/^https?:/.test(url) ? url : pathToFileURL(resolve(url)).href, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(1500);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
    const n = await page.evaluate(() => {
      const els = [...document.querySelectorAll('button:not([disabled]), [role=button], a[class*="btn"], a[class*="button"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 16 && getComputedStyle(e).visibility !== "hidden"; }).slice(0, 10);
      els.forEach((e, i) => e.setAttribute("data-cmp", String(i)));
      return els.length;
    });
    const props = ["background-color", "background-image", "color", "border-top-color", "box-shadow", "transform", "translate", "scale", "opacity", "filter"];
    const look = (i: number) => page.evaluate(([i, props]) => { const e = document.querySelector(`[data-cmp="${i}"]`)!; const cs = getComputedStyle(e); const k = e.firstElementChild ? getComputedStyle(e.firstElementChild) : null; return (props as string[]).map((p) => cs.getPropertyValue(p) + "|" + (k?.getPropertyValue(p) ?? "")).join(";"); }, [i, props] as const);
    const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
    let dead = 0, tested = 0;
    for (let i = 0; i < n; i++) {
      const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: `[data-cmp="${i}"]` });
      if (!nodeId) continue;
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["hover"] });
      await page.waitForTimeout(250);
      const a = await look(i);
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["hover", "active"] });
      await page.waitForTimeout(150);
      const b = await look(i);
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
      tested++; if (a === b) dead++;
    }
    rec.press = { tested, dead };
    await page.close();
  } catch (e: any) { rec.press = { error: String(e?.message ?? e).slice(0, 120) }; }
  out.push(rec);
  process.stdout.write(`${rec.error ? "✗" : "."}`);
  writeFileSync(outFile, JSON.stringify(out, null, 1));
}
await browser.close();
console.log(`\n→ ${outFile}`);
