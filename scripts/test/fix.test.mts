// --fix regression: the seeded shop page must come out clean, the correctly built one must not be touched,
// and the original file must never change. Needs Chrome (npx playwright-core install chromium, or KUMI_CHROME).
import { fixFile, launch } from "../../src/check/page/node";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "kumi-fix-test-"));
let fails = 0;
const browser = await launch();
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
for (const [page, want] of [["p11-ai-store.html", "clean"], ["p12-good-store.html", "untouched"]] as const) {
  const src = join(dir, page); copyFileSync(join("examples/personas", page), src);
  const orig = readFileSync(src, "utf8");
  const r = await fixFile(src, { lang: "en", browser });
  ok(readFileSync(src, "utf8") === orig, `${page}: original unchanged`);
  if (want === "clean") {
    ok(r.before.error > 0 && r.after.error === 0 && r.after.warn === 0, `${page}: ${r.before.error}/${r.before.warn} → ${r.after.error}/${r.after.warn} (errors/warnings)`);
    const fixed = readFileSync(r.out, "utf8");
    ok(/role="dialog"[^>]*aria-modal="true"/.test(fixed) && /aria-expanded="false"/.test(fixed) && /data-kumi-key/.test(fixed), `${page}: dialog, aria-expanded and keyboard fixes are in the source`);
  } else {
    ok(r.done.length === 0 && readFileSync(r.out, "utf8") === orig, `${page}: nothing changed on a page that was already right`);
  }
}
await browser.close();
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ fix");
