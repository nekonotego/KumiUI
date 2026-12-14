/**
 * kumi-batch (pilot tool): a list of sites → one client report each + index + summary.csv with review columns.
 * Error pages are failures, not checked pages; without --allow-local nothing on this machine is reached.
 */
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { spawn } from "node:child_process";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const srv = createServer((req, res) => {
  const f = normalize(join("examples", decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)));
  if (!f.startsWith("examples") || !existsSync(f)) { res.writeHead(404, { "content-type": "text/html" }).end("<h1>Not found</h1>"); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(readFileSync(f));
});
await new Promise<void>((r) => srv.listen(4192, r));
const dir = mkdtempSync(join(tmpdir(), "kumi-batch-"));
writeFileSync(join(dir, "urls.txt"), "# pilot\nhttp://localhost:4192/business/cafe-bad.html\n\nhttp://localhost:4192/business/cafe-good.html\nhttp://localhost:4192/missing.html\n");
// async on purpose: a blocking spawn would freeze this process, and with it the page server the batch is calling
const run = (out: string, extra: string[]) => new Promise<{ status: number | null; stdout: string }>((done) => {
  // node + tsx's own CLI, not npx: on Windows spawning npx.cmd without a shell is EINVAL
  const c = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/kumi-batch.ts", join(dir, "urls.txt"), "--out", join(dir, out), "--no-mobile", ...extra]);
  let stdout = "";
  c.stdout.on("data", (d) => (stdout += d));
  c.on("close", (status) => done({ status, stdout }));
});
try {
  const a = await run("a", ["--allow-local", "--by", "Acme Web Studio", "--lang", "en"]);
  ok(a.status === 0, `runs (exit ${a.status})`);
  const csv = readFileSync(join(dir, "a", "summary.csv"), "utf8").trim().split("\n");
  ok(csv.length === 4 && /real_problems_confirmed,false_alarms,missed_problems,minutes_to_fix,would_send_to_client/.test(csv[0]), "summary.csv: 3 sites + review columns");
  ok(/cafe-bad\.html,ok,[1-9]/.test(csv[1]) && /cafe-good\.html,ok,0,0,/.test(csv[2]), "bad page has errors, good page has none");
  ok(/missing\.html,"?failed: [^,]*HTTP 404/.test(csv[3]), "a 404 is reported as failed, not checked (in the report language)");
  const rep = readFileSync(join(dir, "a", "01-localhost.html"), "utf8");
  ok(/by Acme Web Studio/.test(rep) && /<h1>Site check: localhost<\/h1>/.test(rep) && !/<h1>KumiUI/.test(rep) && !/Style notes/.test(rep), "client report: studio name, neutral heading");
  ok(/not a WCAG or ADA compliance certificate/.test(rep), "client report states its limits");
  ok(existsSync(join(dir, "a", "index.html")), "index.html written");
  const b = await run("b", []);
  ok(b.status === 2 && /0\/3 checked/.test(b.stdout), "without --allow-local, local addresses are refused");
} finally { srv.close(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ batch");
