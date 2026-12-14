// @ts-nocheck
/**
 * Form write-back proof through the real server route /api/forms/:source/:form.
 *   DATABASE_URL=… MYSQL_URL=… npx tsx scripts/test/writeback.proof.mts
 * Checks: writes are OFF by default; an undeclared column is refused; a declared form writes to Postgres, MySQL,
 * SQLite and a REST endpoint; an injection attempt is stored as plain text and the table survives.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = resolve(import.meta.dirname, "../..");
const work = mkdtempSync(join(tmpdir(), "kumi-write-"));
const sqliteFile = join(work, "shop.sqlite");
new DatabaseSync(sqliteFile).exec("create table shifts (id integer primary key, title text not null, day text, owner text, note text)");
const restGot = [];
const rest = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { restGot.push({ auth: req.headers.authorization, body: JSON.parse(b) }); res.setHeader("content-type", "application/json"); res.end('{"ok":true}'); }); }).listen(7799);
const form = { columns: ["title", "day", "owner", "note"] };
const sources = [
  { id: "pg", kind: "postgres", url: "${env:DATABASE_URL}", tables: ["shifts"], forms: { shift: { ...form, table: "shifts" } } },
  { id: "my", kind: "mysql", url: "${env:MYSQL_URL}", tables: ["shifts"], forms: { shift: { ...form, table: "shifts" } } },
  { id: "lite", kind: "sqlite", file: sqliteFile, forms: { shift: { ...form, table: "shifts" } } },
  { id: "api", kind: "rest", url: "http://127.0.0.1:7799/shifts", forms: { shift: { ...form, url: "http://127.0.0.1:7799/shifts", headers: { authorization: "Bearer ${env:SHIFT_TOKEN}" } } } },
];
writeFileSync(join(work, "kumi.sources.json"), JSON.stringify({ sources }));
const start = (port, extra) => spawn(process.execPath, [join(ROOT, "node_modules/tsx/dist/cli.mjs"), join(ROOT, "server/node.ts")], { cwd: work, env: { ...process.env, PORT: String(port), KUMI_DB: join(work, `k${port}.db`), SHIFT_TOKEN: "t0k", ...extra }, stdio: "ignore" });
const up = async (port) => { for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/api/status`); return; } catch { await new Promise((r) => setTimeout(r, 400)); } } };
const post = async (port, path, body) => { const r = await fetch(`http://127.0.0.1:${port}/api/forms/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
let fail = 0;
const ok = (c, m) => { if (!c) fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const row = { title: "新宿店早班", day: "周三", owner: "王敏", note: "盘点日" };

const off = start(8911, {});
await up(8911);
const r0 = await post(8911, "pg/shift", row);
ok(r0.status === 403, `默认不写：${r0.error}`);
off.kill();

const on = start(8912, { KUMI_ALLOW_WRITES: "1" });
await up(8912);
const r1 = await post(8912, "pg/shift", { ...row, salary: 9999 });
ok(r1.status === 403, `没声明的字段被拒：${r1.error}`);
const r2 = await post(8912, "pg/nope", row);
ok(r2.status === 403, `没声明的表单被拒：${r2.error}`);
for (const src of ["pg", "my", "lite", "api"]) {
  const r = await post(8912, `${src}/shift`, row);
  ok(r.status === 200 && r.ok, `写入 ${src}：${r.wrote ?? r.error}${r.id ? "，id " + r.id : ""}`);
}
const evil = "x'); drop table shifts; --";
for (const src of ["pg", "my", "lite"]) {
  const r = await post(8912, `${src}/shift`, { ...row, note: evil });
  ok(r.status === 200, `${src} 注入尝试按普通文字写入`);
}
// read back through the read path
for (const src of ["src:pg", "src:my", "src:lite"]) {
  const r = await (await fetch(`http://127.0.0.1:8912/api/connectors/${encodeURIComponent(src)}/pull`, { method: "POST" })).json();
  const rows = r.datasets?.shifts ?? [];
  ok(rows.some((x) => x.title === "新宿店早班") && rows.some((x) => x.note === evil), `${src} 读回来：${rows.length} 行，表还在，注入内容原样保存`);
}
ok(restGot.length === 1 && restGot[0].auth === "Bearer t0k" && restGot[0].body.title === "新宿店早班", "REST 收到 JSON，密钥来自服务器环境变量");
on.kill();
rest.close();
process.exit(fail ? 1 : 0);
