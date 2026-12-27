/** What a database is made of (tables, columns, indexes), so that one made by older code is noticed before new code writes
 *  to it. There are no migrations here: the statements that bring it up to date are named, and run by hand. */

/** every column as `table.column` and every index by name; the same text runs on node:sqlite and on D1 */
export const SHAPE_SQL = `SELECT m.name || '.' || c.name AS x FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND m.name NOT LIKE '\\_cf\\_%' ESCAPE '\\'
  UNION ALL SELECT 'index ' || name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'`;

/** two databases with the same tables, columns and indexes have the same one; it tells nothing else about them */
export async function fingerprint(rows: { x: string }[]): Promise<string> {
  const sum = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rows.map((r) => r.x).sort().join("\n")));
  return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

type Db = { prepare(sql: string): { all(...a: any[]): unknown[] } };
/** the statements to run on `db` so that it has all that `fresh` (made from schema.sql) has */
export function lacking(fresh: Db, db: Db): string[] {
  const of = (d: Db, type: string) => d.prepare("SELECT name, sql FROM sqlite_master WHERE type = ? AND name NOT LIKE 'sqlite_%'").all(type) as { name: string; sql: string }[];
  const cols = (d: Db, t: string) => d.prepare(`SELECT name, type, "notnull" AS nn, dflt_value AS dflt FROM pragma_table_info(?)`).all(t) as { name: string; type: string; nn: number; dflt: string | null }[];
  const fix: string[] = [], tables = new Set(of(db, "table").map((t) => t.name)), indexes = new Set(of(db, "index").map((i) => i.name));
  for (const { name: t, sql } of of(fresh, "table")) {
    if (!tables.has(t)) { fix.push(`${sql.replace(/\s*--[^\n]*/g, "").replace(/\s+/g, " ")};`); continue; }
    const have = new Set(cols(db, t).map((c) => c.name));
    for (const c of cols(fresh, t)) if (!have.has(c.name)) fix.push(`ALTER TABLE "${t}" ADD COLUMN "${c.name}" ${c.type}${c.nn ? " NOT NULL" : ""}${c.dflt !== null ? ` DEFAULT ${c.dflt}` : ""};`);
  }
  for (const i of of(fresh, "index")) if (!indexes.has(i.name)) fix.push(`${i.sql.replace(/\s+/g, " ")};`);
  return fix;
}
