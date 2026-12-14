// Several pages of one site (--pages) and the change since an earlier run (--since), end to end through the batch CLI.
// A tiny local site; version 2 fixes the image on /about.html and adds an unlabelled field on /contact.html.
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { discoverPages, launch } from "../../src/check/page/node";

let fails = 0;
const ok = (c: unknown, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
let version = 1;
const srv = createServer((req, res) => {
  const p = new URL(req.url ?? "/", "http://x").pathname;
  const name = p === "/" ? "index.html" : p.slice(1);
  const v2 = version === 2 && /^(about|contact)\.html$/.test(name) ? name.replace(".html", "-v2.html") : name;
  const f = join("examples/site", v2);
  if (!/^[a-z0-9-]+\.html$/.test(v2) || !existsSync(f)) { res.writeHead(404).end("not found"); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(readFileSync(f));
});
await new Promise<void>((r) => srv.listen(4193, r));
const base = "http://localhost:4193/";
try {
  const b = await launch({});
  const pages = await discoverPages(base, 4, { browser: b });
  await b.close();
  const paths = pages.map((u) => new URL(u).pathname);
  ok(paths[0] === "/" && ["/about.html", "/services.html", "/contact.html"].every((p) => paths.includes(p)), `picks the site's own pages from its navigation (${paths.join(" ")})`);
  ok(!paths.some((p) => /privacy|\.pdf/.test(p)), "leaves out the privacy page and files");

  const dir = mkdtempSync(join(tmpdir(), "kumi-site-"));
  writeFileSync(join(dir, "urls.txt"), base + "\n");
  // async: the test server lives in this process and must keep answering while the batch runs
  const run = (out: string, extra: string[] = []) => new Promise<{ status: number | null }>((done) => {
    // node + tsx's own CLI, not npx: on Windows spawning npx.cmd without a shell is EINVAL, and with one a path
    // holding a space would break apart
    const c = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/kumi-batch.ts", join(dir, "urls.txt"), "--out", join(dir, out), "--lang", "en", "--pages", "4", "--allow-local", "--no-mobile", ...extra], { stdio: "ignore" });
    c.on("close", (status) => done({ status }));
  });
  const r1 = await run("a");
  ok(r1.status === 0, "first run");
  const rep1 = readFileSync(join(dir, "a", "01-localhost.html"), "utf8");
  ok(/4 pages checked/.test(rep1) && /On: \/about\.html/.test(rep1), "one report for the site lists the pages and where each problem is");
  ok(existsSync(join(dir, "a", "01-localhost.json")), "keeps the report as data for the next run");
  version = 2;
  const r2 = await run("b", ["--since", join(dir, "a")]);
  ok(r2.status === 0, "second run, compared with the first");
  const rep2 = readFileSync(join(dir, "b", "01-localhost.html"), "utf8");
  ok(/Since the last check/.test(rep2) && /Fixed since the last check \(\d+\)/.test(rep2), "the report says what was fixed since the first run");
  ok(/class="k-new"/.test(rep2), "a problem that was not there before is marked New");
  const idx = readFileSync(join(dir, "b", "index.html"), "utf8");
  ok(/<th scope="col">Fixed<\/th>/.test(idx) && /<th scope="col">New<\/th>/.test(idx), "the summary page has Fixed and New columns");
  const csv = readFileSync(join(dir, "b", "summary.csv"), "utf8");
  ok(/pages_checked,fixed_since_last,new_since_last/.test(csv), "the CSV has the new columns at the end (old columns keep their places)");
} finally { srv.close(); }
if (fails) { console.log(`\n✗ site: ${fails} failed`); process.exit(1); }
console.log("\n✓ site");
