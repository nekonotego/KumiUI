/**
 * Motion checks on any page (assets.ts MOTION): a control that answers too slowly, constant-speed transitions,
 * transitions on layout properties, hover zoom. All four are notes; a page with calm motion gets none of them,
 * and a spinner (endless, small, role=status) is not a problem.
 */
import { checkPage, launch } from "../../src/check/page/node";
import { actionable, fromRendered } from "../../src/check/report";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const IDS = ["motion-slow", "motion-linear", "motion-layout", "hover-zoom"];
const browser = await launch();
try {
  const run = async (f: string, lang = "en") => (await checkPage(`examples/motion/${f}.html`, { browser, lang: lang as never, noMobile: true, noInteract: true }));
  const bad = await run("slow");
  const got = bad.findings.filter((x: any) => IDS.includes(x.id));
  for (const id of IDS) ok(got.some((x: any) => x.id === id), `the sample with motion problems reports ${id}`);
  ok(got.every((x: any) => x.level === "note"), "all four are notes: advice, never a reason to fail a page");
  ok(/900/.test(got.find((x: any) => x.id === "motion-slow")?.what ?? "") && /1\.2/.test(got.find((x: any) => x.id === "hover-zoom")?.what ?? ""), "the measured duration (900 ms) and zoom (1.2×) are in the wording");
  const r = fromRendered(bad, "slow");
  ok(actionable(r).errors === actionable(fromRendered({ ...bad, findings: bad.findings.filter((x: any) => !IDS.includes(x.id)) }, "slow")).errors, "they do not change the count of errors");
  const good = await run("good");
  ok(!good.findings.some((x: any) => IDS.includes(x.id)), "calm motion (180 ms ease-out, press 0.97, hover 1.02, a spinner) reports nothing");
  const ja = await run("slow", "ja"), de = await run("slow", "de");
  ok(/ミリ秒/.test(ja.findings.find((x: any) => x.id === "motion-slow")?.what ?? "") && /ms/.test(de.findings.find((x: any) => x.id === "motion-slow")?.what ?? ""), "the wording follows the report language (ja, de)");
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ motion: ${fails} failed`); process.exit(1); }
console.log("\n✓ motion");
