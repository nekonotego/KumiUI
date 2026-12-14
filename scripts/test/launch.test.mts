/**
 * Launch readiness: what a client notices at handover. Broken images, a default title (“Vite + React”),
 * placeholder contacts (example.com, 555-555-5555), and as notes: no description, share image, favicon.
 * The finished version of the same page gets none of them.
 */
import { checkPage, launch } from "../../src/check/page/node";
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const browser = await launch();
try {
  const ids = async (f: string) => (await checkPage(f, { browser, lang: "en", noMobile: true, noInteract: true })).findings.filter((x: any) => x.group === "launch").map((x: any) => `${x.id}:${x.level}`);
  const bad = await ids("examples/launch/unfinished.html");
  for (const want of ["launch-broken-img:error", "launch-placeholder-contact:error", "launch-default-title:warn", "launch-no-description:note", "launch-no-share-image:note", "launch-no-favicon:note"]) ok(bad.includes(want), `unfinished page: ${want}`);
  const good = await ids("examples/launch/finished.html");
  ok(good.length === 0, `finished page: nothing (${good.join(", ") || "0"})`);
  // a help page that shows placeholders as code examples is not unfinished
  const docs = (await checkPage("examples/launch/docs-examples.html", { browser, lang: "en", noMobile: true, noInteract: true })).findings.filter((x: any) => x.id === "launch-placeholder-contact" || x.id === "lorem");
  ok(docs.length === 0, `examples inside <code>/<pre> are not flagged (${docs.map((x: any) => x.id).join(", ") || "0"})`);
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ launch");
