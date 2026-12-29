// The taste rules taken from the published "UI 不好看就是 Bug" rules, the SlopScan report and the Vercel web interface
// guidelines: a box inside a box, the same heading three times or the same quote twice, inputs under 16px on phones,
// and report-speak. A page built to break each one must be caught; the correctly built pages must not be.
// Needs Chrome (npx playwright-core install chromium, or KUMI_CHROME).
import { checkPage, fixFile, launch } from "../../src/check/page/node";
import { copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const NEW = ["side-stripe", "button-explained", "all-badged", "nested-cards", "repeat-text", "input-zoom", "jargon-copy", "incoherent", "dead-press"];
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const browser = await launch();
const ids = async (f: string) => (await checkPage(f, { browser, lang: "en" } as any)).findings.map((x: any) => x.id as string);

const bad = await ids("examples/check/taste-rules.html");
for (const id of NEW.filter((x) => x !== "incoherent" && x !== "dead-press")) ok(bad.includes(id), `taste-rules.html: ${id} is found`);
ok((await ids("examples/check/incoherent.html")).includes("incoherent"), "incoherent.html: corners, shadows, sizes and accents that keep changing are found");
ok((await ids("examples/check/dead-press.html")).includes("dead-press"), "dead-press.html: buttons that show nothing while pressed are found");
for (const page of ["examples/business/cafe-good.html", "examples/business/clinic-good.html", "examples/personas/p12-good-store.html"]) {
  const got = (await ids(page)).filter((x) => NEW.includes(x));
  ok(got.length === 0, `${page}: none of these on a correctly built page${got.length ? ` (got ${got.join(", ")})` : ""}`);
}
// the small inputs are fixed by machine; the others need a person and stay
const dir = mkdtempSync(join(tmpdir(), "kumi-taste-"));
const src = join(dir, "taste.html"); copyFileSync("examples/check/taste-rules.html", src);
const r = await fixFile(src, { lang: "en", browser });
const after = await ids(r.out);
ok(!after.includes("input-zoom"), "--fix: inputs set to 16px on phones");
ok(after.includes("nested-cards") && after.includes("jargon-copy"), "--fix: layout and wording are left to a person");
await browser.close();
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ taste");
