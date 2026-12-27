/**
 * Before a deploy: does the live database have what this code writes to? Code that writes a column the database lacks
 * loses those writes for as long as nobody looks, and a push would succeed all the same.
 *   npx tsx scripts/schema-check.ts https://the-site        (run by scripts/deploy-cloudflare.mjs)
 * The site that is live now says what its database is made of, as a fingerprint (/api/status?schema=1): the token a
 * Cloudflare build deploys with may not read D1, the site can. When it differs, the deploy stops, and what is missing
 * is named if wrangler may read the database. A site that does not answer does not hold back the deploy that may repair it.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { fingerprint, lacking, SHAPE_SQL } from "../server/shape";

export type Verdict = { stop: boolean; say: string };
/** `ask`: the live site's answer (null: none). `read`: the live sqlite_master, when it may be read (null: it may not). */
export async function check(schema: string, ask: () => Promise<{ schema?: unknown } | null>, read: () => { type: string; sql: string }[] | null): Promise<Verdict> {
  const fresh = new DatabaseSync(":memory:"); fresh.exec(schema);
  const st = await ask();
  if (!st) return { stop: false, say: "⚠ 没有检查数据库：网站没有回答。上线后请确认 server/schema.sql 里的表和列线上都有。" };
  if (typeof st.schema !== "string") return { stop: false, say: "⚠ 没有检查数据库：现在线上的版本还不会报数据库的结构。下一次部署开始会检查。" };
  if (st.schema === await fingerprint(fresh.prepare(SHAPE_SQL).all() as { x: string }[])) return { stop: false, say: "线上数据库和 server/schema.sql 一致。" };
  const rows = read();
  if (rows) {
    const live = new DatabaseSync(":memory:"); live.exec("PRAGMA foreign_keys = OFF");
    for (const type of ["table", "index"]) for (const r of rows) if (r.type === type) live.exec(r.sql);
    const fix = lacking(fresh, live);
    return fix.length ? { stop: true, say: `✗ 没有部署：线上数据库缺 ${fix.length} 样东西。先在线上的 D1 上运行，再部署：\n  ${fix.join("\n  ")}` }
      : { stop: false, say: "线上数据库有这份代码要的全部东西，另外还有一些它不用的。" };
  }
  return { stop: true, say: "✗ 没有部署：线上数据库的表、列或索引和 server/schema.sql 不一样，而这里没有权限读它，说不出缺哪一样。\n  在登录了 wrangler 的电脑上运行 npx tsx scripts/schema-check.ts <网站地址>，会列出要补的语句；补好再部署。" };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const origin = process.argv[2];
  const v = await check(readFileSync("server/schema.sql", "utf8"),
    () => fetch(`${origin}/api/status?schema=1`, { signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    () => {
      const win = process.platform === "win32";
      const r = spawnSync(win ? "npx.cmd" : "npx", ["wrangler", "d1", "execute", "DB", "--remote", "--json", "--command", win ? '"SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL"' : "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL"], { encoding: "utf8", shell: win });
      try { return (JSON.parse(r.stdout)[0].results as { type: string; name: string; sql: string }[]).filter((x) => !/^(sqlite_|_cf_)/.test(x.name)); } catch { return null; }
    });
  console[v.stop ? "error" : "log"](v.say);
  process.exit(v.stop ? 1 : 0);
}
