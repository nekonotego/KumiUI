// Several pages of one site (--pages) and the change since an earlier run (--since), end to end through the batch CLI.
// A tiny local site; version 2 fixes the image on /about.html and adds an unlabelled field on /contact.html.
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { discoverPages, launch } from "../../src/check/page/node";
import { compareReports, earlierReport, fromRendered, mergeSite, normUrl, type Report } from "../../src/check/report";

let fails = 0;
const ok = (c: unknown, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };

// --since without a browser: page-check output as the runner writes it, compared the way batch and check compare
const raw = (lang: string, findings: any[], a11y: any[] = []) => ({ url: "https://x.test/", lang, a11y, findings, mobileChecked: true, interactChecked: true });
const img = (places: string[]) => ({ id: "image-alt", impact: "critical", nodes: places.length, where: places[0], places, tags: ["wcag2a", "wcag111"] });
const own = (id: string, where: string, extra: any = {}) => ({ id, group: "launch", level: "warn", where, what: id, fix: "", ...extra });
{
  const before = fromRendered(raw("en", [], [img(["img.a", "img.b", "img.c"])]));
  const after = fromRendered(raw("en", [], [img(["img.a", "img.b"])]));
  const c = compareReports(before, after);
  ok(c.fixed.length === 0 && c.added === 0, `1 of 3 identical problems fixed: not "fixed 1, new 1" (fixed ${c.fixed.length}, new ${c.added})`);
  const one = compareReports(before, fromRendered(raw("en", [], [img(["img.b"])])));
  ok(one.fixed.length === 0 && one.added === 0, "3 places down to 1: still the same problem");
  const de = compareReports(fromRendered(raw("en", [own("launch-default-title", "page")])), fromRendered(raw("de", [own("launch-default-title", "page")])));
  ok(de.fixed.length === 0 && de.added === 0, `another --lang: a page-level finding is not "fixed + new" (fixed ${de.fixed.length}, new ${de.added})`);
  // an older JSON (no loc): its localised "whole page" still matches
  const old = fromRendered(raw("en", [own("launch-default-title", "page")])) as Report;
  for (const f of old.findings) delete f.loc;
  const back = compareReports(JSON.parse(JSON.stringify(old)), fromRendered(raw("ja", [own("launch-default-title", "page")])));
  ok(back.fixed.length === 0 && back.added === 0, "an older report without loc still compares");
  // a site: /services failed this run, its earlier problem is neither fixed nor still open
  const site1 = mergeSite([fromRendered(raw("en", [own("launch-default-title", "page")])), fromRendered(raw("en", [own("dead-link", "a.x")]))], ["https://x.test/", "https://x.test/services"]);
  const site2 = mergeSite([fromRendered(raw("en", [own("launch-default-title", "page")]))], ["https://x.test/"]);
  const s = compareReports(site1, site2, ["https://x.test/"]);
  ok(s.fixed.length === 0, `a linked page that failed this run: its findings are not "fixed" (fixed ${s.fixed.map((f) => f.id).join(", ") || 0})`);
  const merged = mergeSite([fromRendered(raw("en", [], [img(["img.a", "img.b", "img.c"])])), fromRendered(raw("en", [], [img(["img.a", "img.b", "img.c"])]))], ["https://x.test/", "https://x.test/b"]);
  ok(merged.findings[0].count === 6 && / ×6$/.test(merged.findings[0].what), `merged pages: the "×n" in the sentence follows the count (${merged.findings[0].what})`);
  ok(normUrl("https://Example.com/a#x") === normUrl("https://example.com/a") && normUrl("https://example.com/a") !== normUrl("https://example.com/b"), "earlier runs are matched by the page's URL (host case and fragment aside)");
  ok(normUrl("https://www.example.com/a") !== normUrl("https://example.com/a") && normUrl("https://example.com/a/") !== normUrl("https://example.com/a"), "www. and a trailing slash are kept: a server may answer them with different pages");
  // a merged finding is matched by its places, not by being merged
  const moved = compareReports(fromRendered(raw("en", [], [img(["img.old1", "img.old2"])])), fromRendered(raw("en", [], [img(["img.new1", "img.new2"])])));
  ok(moved.fixed.length === 1 && moved.added === 1 && moved.still === 0, `two places fixed and two other places broken: 1 fixed, 1 new (fixed ${moved.fixed.length}, new ${moved.added}, still ${moved.still})`);
  // the same rule and place on another page is another problem
  const pa = mergeSite([fromRendered(raw("en", [], [img(["button"])])), fromRendered(raw("en", []))], ["https://x.test/a", "https://x.test/b"]);
  const pb = mergeSite([fromRendered(raw("en", [])), fromRendered(raw("en", [], [img(["button"])]))], ["https://x.test/a", "https://x.test/b"]);
  const cross = compareReports(pa, pb, ["https://x.test/a", "https://x.test/b"]);
  ok(cross.fixed.length === 1 && cross.added === 1 && cross.still === 0, `fixed on /a, appeared on /b: 1 fixed, 1 new (fixed ${cross.fixed.length}, new ${cross.added}, still ${cross.still})`);
  // comparing the same report object again does not keep the first comparison's "new" marks
  const curR = fromRendered(raw("en", [], [img(["img.a"])]));
  compareReports(fromRendered(raw("en", [])), curR); const again = compareReports(fromRendered(raw("en", [], [img(["img.a"])])), curR);
  ok(again.added === 0 && again.still === 1, `a report compared twice: the second comparison stands (new ${again.added}, still ${again.still})`);
}
let version = 1, servicesUp = false;
const srv = createServer((req, res) => {
  const p = new URL(req.url ?? "/", "http://x").pathname;
  const name = p === "/" ? "index.html" : p.slice(1);
  // version 2: /services.html is down (a linked page that fails must not turn its problems into "fixed")
  if (version === 2 && name === "services.html" && !servicesUp) { res.writeHead(500).end("down"); return; }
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
  const run = (out: string, extra: string[] = []) => new Promise<{ status: number | null; stdout: string; stderr: string }>((done) => {
    // node + tsx's own CLI, not npx: on Windows spawning npx.cmd without a shell is EINVAL, and with one a path
    // holding a space would break apart
    const c = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/kumi-batch.ts", join(dir, "urls.txt"), "--out", join(dir, out), ...(extra.includes("--lang") ? [] : ["--lang", "en"]), ...(extra.includes("--pages") ? [] : ["--pages", "4"]), "--allow-local", "--no-mobile", ...extra], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    c.stdout.on("data", (d) => { stdout += d; });
    c.stderr.on("data", (d) => { stderr += d; });
    c.on("close", (status) => done({ status, stdout, stderr }));
  });
  const r1 = await run("a");
  ok(r1.status === 0, "first run");
  const rep1 = readFileSync(join(dir, "a", "01-localhost.html"), "utf8");
  ok(/4 pages checked/.test(rep1) && /On: <bdi dir="ltr">\/about\.html<\/bdi>/.test(rep1), "one report for the site lists the pages and where each problem is");
  ok(existsSync(join(dir, "a", "01-localhost.json")), "keeps the report as data for the next run");
  version = 2;
  const r2 = await run("b", ["--since", join(dir, "a")]);
  ok(r2.status === 0, "second run, compared with the first");
  const rep2 = readFileSync(join(dir, "b", "01-localhost.html"), "utf8");
  ok(/Since the last check/.test(rep2) && /Fixed since the last check \(\d+\)/.test(rep2), "the report says what was fixed since the first run");
  ok(/class="k-new"/.test(rep2), "a problem that was not there before is marked New");
  ok(/Pages that could not be checked \(1\): \/services\.html/.test(rep2), "the report lists the linked page that could not be checked");
  const j1 = JSON.parse(readFileSync(join(dir, "a", "01-localhost.json"), "utf8"));
  const onlyServices = j1.findings.filter((f: any) => f.level !== "note" && f.pages?.length === 1 && f.pages[0] === "/services.html").map((f: any) => f.what);
  const fixedList = (rep2.match(/<ul class="k-fixed">([\s\S]*?)<\/ul>/)?.[1] ?? "");
  ok(onlyServices.every((w: string) => !fixedList.includes(w.replace(/&/g, "&amp;").replace(/</g, "&lt;"))), `problems only on the failed page are not listed as fixed (${onlyServices.length} such)`);
  ok(j1.url === "http://localhost:4193/", "each report keeps its URL for the next run");

  // two entries on one host are two sites; a later run in another language finds the same problems, not "fixed + new"
  version = 1; servicesUp = true;
  writeFileSync(join(dir, "urls.txt"), `${base}\n${base}contact.html\n`);
  const c1 = await run("c", ["--pages", "1"]);
  version = 2;
  const c2 = await run("d", ["--pages", "1", "--since", join(dir, "c"), "--lang", "de"]);
  const lines = c2.stdout.split("\n").filter((l) => /^\[\d\/2\]/.test(l));
  ok(c1.status === 0 && c2.status === 0 && lines.length === 2, "two entries on one host, run twice");
  ok(/fixed 0, new 0/.test(lines[0] ?? ""), `the unchanged home page compares with its own earlier report, across languages (${(lines[0] ?? "").trim()})`);
  ok(/fixed \d+, new [1-9]/.test(lines[1] ?? ""), `the contact page compares with its own earlier report (${(lines[1] ?? "").trim()})`);
  const idx = readFileSync(join(dir, "b", "index.html"), "utf8");
  ok(/<th scope="col">Fixed<\/th>/.test(idx) && /<th scope="col">New<\/th>/.test(idx), "the summary page has Fixed and New columns");
  const csv = readFileSync(join(dir, "b", "summary.csv"), "utf8");
  ok(/pages_checked,fixed_since_last,new_since_last/.test(csv), "the CSV has the new columns at the end (old columns keep their places)");
  // a broken or hand-edited file in the earlier folder is skipped with a warning; the run goes on
  writeFileSync(join(dir, "c", "98-broken.json"), "{ not json");
  writeFileSync(join(dir, "c", "99-forged.json"), JSON.stringify({ url: base, findings: "x" }));
  const c3 = await run("e", ["--pages", "1", "--since", join(dir, "c")]);
  ok(c3.status === 0 && /skipped 98-broken\.json/.test(c3.stderr) && /skipped 99-forged\.json/.test(c3.stderr), "a broken or forged earlier file is skipped, named, and the run finishes");
} finally { srv.close(); }

// earlierReport keeps only well-formed findings and known fields
{
  ok(earlierReport(null) === null && earlierReport({}) === null && earlierReport({ findings: {} }) === null && earlierReport("x") === null, "not a report → null");
  const r = earlierReport({ lang: "xx", evil: 1, findings: [
    { id: "img-alt", category: "a11y", level: "error", where: "img", what: "w", loc: "img.a", pages: ["/", 3], measure: "<script>", count: "9", junk: "<b>" },
    { id: "x", category: "nope", level: "error" }, { id: "<script>", category: "a11y", level: "warn" }, { id: "img-alt", category: "a11y", level: "fatal" }, null] })!;
  const f = r.findings[0] as unknown as Record<string, unknown>;
  ok(r.lang === "en" && r.findings.length === 1, "unknown language → en; findings with a bad category, id or level are dropped");
  ok(f.junk === undefined && f.measure === undefined && f.count === undefined && JSON.stringify(f.pages) === '["/"]', "unknown fields, malformed measures, non-numbers and non-string pages are left out");
}
if (fails) { console.log(`\n✗ site: ${fails} failed`); process.exit(1); }
console.log("\n✓ site");
