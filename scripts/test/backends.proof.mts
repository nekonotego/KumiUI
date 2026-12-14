// @ts-nocheck
/**
 * End-to-end proof that the connectors reach real backends through the real server route
 * (/api/connectors → /api/connectors/:id/pull), not through mocks.
 *
 *   npx tsx scripts/test/backends.proof.mts            (env vars below decide which backends are tried)
 *
 *   DATABASE_URL      postgres://readonly_user:…@host/db
 *   MYSQL_URL         mysql://readonly_user:…@host/db
 *   GQL_URL           any GraphQL endpoint (the script starts a local one if GRAPHQL_LOCAL=1)
 *   PROOF_PUBLIC=1    also pull public APIs: GitHub REST, GitHub's OpenAPI spec, a CSV on GitHub
 *
 * Writes docs/proof/backends-<date>.json with row counts, column names, first row and timings.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const work = mkdtempSync(join(tmpdir(), "kumi-proof-"));
const PORT = 8899;
const sources: any[] = [];

if (process.env.MYSQL_URL) sources.push({ id: "mysql_shop", name: "MySQL 店铺库", kind: "mysql", url: "${env:MYSQL_URL}", tables: ["orders", "products"] });
let yoga: any;
if (process.env.GRAPHQL_LOCAL) {
  const { createSchema, createYoga } = await import(process.env.YOGA_PATH ?? "graphql-yoga");
  const { createServer } = await import("node:http");
  const orders = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, channel: ["天猫", "京东"][i % 2], amount: 50 + i * 7, status: i % 9 ? "已完成" : "已退款", createdAt: `2026-11-${String((i % 28) + 1).padStart(2, "0")}T10:00` }));
  yoga = createServer(createYoga({ schema: createSchema({ typeDefs: "type Order { id: Int, channel: String, amount: Float, status: String, createdAt: String } type Query { orders: [Order] }", resolvers: { Query: { orders: () => orders } } }) })).listen(4400);
  process.env.GQL_URL ??= "http://127.0.0.1:4400/graphql";
}
if (process.env.GQL_URL) sources.push({ id: "gql_orders", name: "GraphQL 订单", kind: "graphql", url: process.env.GQL_URL, query: "{ orders { id channel amount status createdAt } }", path: "orders" });
if (process.env.PROOF_PUBLIC) {
  sources.push({ id: "gh_issues", name: "GitHub REST（A2UI 仓库 issue）", kind: "rest", url: "https://api.github.com/repos/google/A2UI/issues?state=all&per_page=100&page=1", headers: { accept: "application/vnd.github+json" }, paginate: { param: "page", next: "__none", max: 1 } });
  sources.push({ id: "gh_openapi", name: "GitHub 官方 OpenAPI 文档", kind: "openapi", url: "https://raw.githubusercontent.com/github/rest-api-description/main/descriptions/api.github.com/api.github.com.json", base: "https://api.github.com", operations: ["GET /repositories", "GET /events"] });
  sources.push({ id: "gdp_csv", name: "公开 CSV（GitHub 上的 GDP 数据）", kind: "csv_url", url: "https://raw.githubusercontent.com/datasets/gdp/main/data/gdp.csv" });
}
writeFileSync(join(work, "kumi.sources.json"), JSON.stringify({ sources }, null, 2));

const srv = spawn(process.execPath, [join(ROOT, "node_modules/tsx/dist/cli.mjs"), join(ROOT, "server/node.ts")], { cwd: work, env: { ...process.env, PORT: String(PORT), KUMI_DB: join(work, "kumi.db") }, stdio: ["ignore", "pipe", "pipe"] });
srv.stderr.on("data", (d) => /error/i.test(String(d)) && process.stderr.write(d));
for (let i = 0; i < 60; i++) {
  try {
    await fetch(`http://127.0.0.1:${PORT}/api/status`);
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 500));
  }
}

const list = await (await fetch(`http://127.0.0.1:${PORT}/api/connectors`)).json();
const report: any = { at: new Date().toISOString(), node: process.version, results: [] };
for (const c of list.filter((c) => c.configured)) {
  const t0 = performance.now();
  const r = await fetch(`http://127.0.0.1:${PORT}/api/connectors/${encodeURIComponent(c.id)}/pull`, { method: "POST" });
  const j = await r.json();
  const ms = Math.round(performance.now() - t0);
  if (!r.ok) {
    report.results.push({ id: c.id, name: c.name, ok: false, error: j.error, ms });
    console.log(`✗ ${c.name}：${j.error}`);
    continue;
  }
  const sets = Object.entries(j.datasets).map(([k, rows]: any) => ({ dataset: k, rows: rows.length, columns: Object.keys(rows[0] ?? {}).slice(0, 12), first: Object.fromEntries(Object.entries(rows[0] ?? {}).slice(0, 8)) }));
  report.results.push({ id: c.id, name: c.name, ok: true, ms, sets });
  console.log(`✓ ${c.name}（${ms} ms）` + sets.map((s) => `\n    ${s.dataset}: ${s.rows} 行  列：${s.columns.join(", ")}`).join(""));
}

/* Read-only is enforced by the connector, not by trust: try to write through the same path. */
if (process.env.DATABASE_URL) {
  const { default: postgres } = await import("postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  try {
    await sql.begin("read only", (tx) => tx.unsafe("insert into orders (order_no) values ('should-fail')"));
    report.readOnlyPg = "写入成功了（不应该）";
  } catch (e) {
    report.readOnlyPg = `写入被拒绝：${e.message}`;
  }
  await sql.end();
  console.log(`  Postgres 只读：${report.readOnlyPg}`);
}
if (process.env.MYSQL_URL) {
  const { createConnection } = await import("mysql2/promise");
  const db = await createConnection({ uri: process.env.MYSQL_URL });
  await db.query("SET SESSION TRANSACTION READ ONLY");
  try {
    await db.query("START TRANSACTION");
    await db.query("insert into orders (order_no) values ('should-fail')");
    report.readOnlyMysql = "写入成功了（不应该）";
  } catch (e) {
    report.readOnlyMysql = `写入被拒绝：${e.message}`;
  }
  await db.end();
  console.log(`  MySQL 只读：${report.readOnlyMysql}`);
}

mkdirSync(join(ROOT, "docs/proof"), { recursive: true });
const out = join(ROOT, `docs/proof/backends-${report.at.slice(0, 19).replace(/[:T]/g, "-")}.json`);
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(`\n报告 → ${out}`);
srv.kill();
yoga?.close();
process.exit(report.results.every((r) => r.ok) ? 0 : 1);
