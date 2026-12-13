/**
 * Generic sources: connect any backend without writing a connector.
 *
 * Declared by the site owner (never by the browser) in `kumi.sources.json` next to package.json, or in the
 * KUMI_SOURCES env var (same JSON; use this on Cloudflare). Secrets are never written in the file: put
 * `${env:NAME}` and the value is read from .env / Worker secrets at pull time.
 *
 *   kind        what it talks to                                 key fields
 *   rest        any JSON HTTP API (incl. Supabase PostgREST,      url, headers, path, method, body, paginate
 *               Firebase/Firestore REST, internal services)
 *   graphql     any GraphQL endpoint                             url, headers, query, variables, path
 *   openapi     reads an OpenAPI doc, pulls the listed GETs      url (spec), base, headers, operations
 *   mysql       MySQL / MariaDB / PlanetScale (read-only)        url, tables
 *   airtable    Airtable base                                    base, tables, token
 *   notion      Notion database                                  database, token
 *   csv_url     published CSV (Google Sheets "publish to web")   url
 *   postgres    any Postgres (read-only reads; optional forms)     url, tables, forms
 *   sqlite      a local SQLite file (read-only reads)             file, tables, forms
 *
 * Writing is a separate, double opt-in path: a source must declare `forms` (table + allowed columns) AND the server
 * must run with KUMI_ALLOW_WRITES=1. See writeForm().
 *
 * Every row set is flattened to plain columns (nested objects → "a.b"), capped at 5000 rows, and handed to the
 * same profiler as everything else, so a page built from Supabase looks and checks the same as one from Shopify.
 */
import type { Row } from "../src/engine/infer";
import { Said, tr } from "./msg";

type Env = Record<string, string | undefined>;
export interface SourceDef {
  id: string;
  name?: string;
  kind: "rest" | "graphql" | "openapi" | "mysql" | "postgres" | "sqlite" | "airtable" | "notion" | "csv_url";
  url?: string;
  base?: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: unknown;
  path?: string; // where the array lives in the response, e.g. "data.items"
  query?: string;
  variables?: Record<string, unknown>;
  operations?: string[]; // openapi: operationIds or "GET /path"
  tables?: string[];
  database?: string;
  token?: string;
  paginate?: { param: string; next: string; max?: number }; // rest: ?param=<value at response.next>
  /** sqlite: path to the database file (opened read-only for reads) */
  file?: string;
  /**
   * Forms that may WRITE to this source. Off unless KUMI_ALLOW_WRITES=1 as well. Only listed columns are accepted.
   *   SQL kinds: { "table": "shifts", "columns": ["title", "day", "owner", "note"] }  → one parameterised INSERT
   *   rest:      { "url": "...", "method": "POST", "headers": {...}, "columns": [...] } → JSON body with those keys
   */
  forms?: Record<string, { table?: string; columns: string[]; url?: string; method?: "POST" | "PUT" | "PATCH"; headers?: Record<string, string> }>;
}

const MAX = 5000;
const IDENT = /^[a-zA-Z_][\w]{0,62}$/;

/** `${env:NAME}` → env value. Unknown names fail loudly instead of sending a literal placeholder upstream. */
export function resolve<T>(v: T, env: Env): T {
  if (typeof v === "string")
    return v.replace(/\$\{env:([A-Z0-9_]+)\}/g, (_, n) => {
      const x = env[n];
      if (x == null) throw new Said(tr("缺少环境变量 {n}（在 .env 里设置）"), { n });
      return x;
    }) as T;
  if (Array.isArray(v)) return v.map((x) => resolve(x, env)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x, env)])) as T;
  return v;
}

export function pick(obj: any, path?: string): any {
  if (!path) return obj;
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
}

/** Nested objects become dotted columns; arrays of scalars join; dates shorten to minutes. */
export function flatten(r: any, pre = "", out: Row = {}): Row {
  for (const [k, v] of Object.entries(r ?? {})) {
    const key = pre ? `${pre}.${k}` : k;
    if (v == null) out[key] = null as any;
    else if (v instanceof Date) out[key] = v.toISOString().slice(0, 16);
    else if (typeof v === "bigint") out[key] = Number(v);
    else if (Array.isArray(v)) out[key] = v.every((x) => typeof x !== "object") ? v.join(", ") : (`${v.length} 项` as any); // i18n-skip: a data value in the rows, no reader language here
    else if (typeof v === "object") {
      if (pre.split(".").length < 3) flatten(v, key, out);
    } else out[key] = v as any;
  }
  return out;
}

/** The first array of objects within 3 levels: covers {data:[…]}, {data:{items:[…]}}, {results:[…]}… */
function findArray(x: any, depth = 0): any[] | null {
  if (Array.isArray(x)) return x;
  if (!x || typeof x !== "object" || depth > 2) return null;
  for (const v of Object.values(x)) {
    const a = findArray(v, depth + 1);
    if (a && a.some((r) => r && typeof r === "object")) return a;
  }
  return null;
}

function rowsOf(x: any): Row[] {
  const arr = findArray(x) ?? (x && typeof x === "object" ? [x] : []);
  return (arr as any[]).slice(0, MAX).map((r) => flatten(r));
}

async function http(url: string, init: RequestInit): Promise<any> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}：${text.slice(0, 160)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Said(tr("返回的不是 JSON"));
  }
}

/* ── per-kind pullers ── */

async function rest(s: SourceDef): Promise<Row[]> {
  const out: Row[] = [];
  let url = s.url!;
  for (let page = 0; page < (s.paginate?.max ?? 1) && url && out.length < MAX; page++) {
    const j = await http(url, { method: s.method ?? "GET", headers: { accept: "application/json", ...(s.body ? { "content-type": "application/json" } : {}), ...s.headers }, body: s.body ? JSON.stringify(s.body) : undefined });
    out.push(...rowsOf(pick(j, s.path)));
    const next = s.paginate ? pick(j, s.paginate.next) : null;
    if (!next) break;
    const u = new URL(s.url!);
    u.searchParams.set(s.paginate!.param, String(next));
    url = u.toString();
  }
  return out.slice(0, MAX);
}

async function graphql(s: SourceDef): Promise<Row[]> {
  const j = await http(s.url!, { method: "POST", headers: { "content-type": "application/json", ...s.headers }, body: JSON.stringify({ query: s.query, variables: s.variables ?? {} }) });
  if (j.errors?.length) throw new Error(j.errors[0].message);
  return rowsOf(pick(j.data, s.path));
}

/** Only GET operations without required path params; that is what a read-only page can safely call. */
export function openapiGets(spec: any, want?: string[]): { id: string; path: string }[] {
  const ops: { id: string; path: string }[] = [];
  for (const [p, item] of Object.entries<any>(spec.paths ?? {})) {
    const get = item.get;
    if (!get || /\{[^}]+\}/.test(p)) continue;
    const id = get.operationId ?? `GET ${p}`;
    if (!want?.length || want.includes(id) || want.includes(`GET ${p}`)) ops.push({ id, path: p });
  }
  return ops.slice(0, 8);
}

async function openapi(s: SourceDef): Promise<Record<string, Row[]>> {
  const spec = await http(s.url!, { headers: { accept: "application/json", ...s.headers } });
  const base = (s.base ?? spec.servers?.[0]?.url ?? new URL(s.url!).origin).replace(/\/$/, "");
  const out: Record<string, Row[]> = {};
  for (const op of openapiGets(spec, s.operations)) out[op.id] = rowsOf(await http(base + op.path, { headers: { accept: "application/json", ...s.headers } }));
  return out;
}

async function mysql(s: SourceDef): Promise<Record<string, Row[]>> {
  const { createConnection } = await import("mysql2/promise");
  const db = await createConnection({ uri: s.url!, dateStrings: true, charset: "utf8mb4", decimalNumbers: true, supportBigNumbers: true, bigNumberStrings: false, connectTimeout: 10_000 });
  try {
    await db.query("SET SESSION TRANSACTION READ ONLY");
    const tables = s.tables?.length ? s.tables : ((await db.query("SHOW TABLES"))[0] as any[]).map((r) => Object.values(r)[0] as string).slice(0, 8);
    const out: Record<string, Row[]> = {};
    for (const t of tables) {
      if (!/^[a-zA-Z_]\w*$/.test(t)) continue;
      const [rows] = await db.query(`SELECT * FROM \`${t}\` LIMIT ${MAX}`);
      out[t] = (rows as any[]).map((r) => flatten(r));
    }
    return out;
  } finally {
    await db.end();
  }
}

async function postgresSrc(s: SourceDef): Promise<Record<string, Row[]>> {
  const { default: postgres } = await import("postgres");
  const sql = postgres(s.url!, { max: 1, idle_timeout: 5, prepare: false });
  try {
    const tables = s.tables?.length ? s.tables : (await sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name limit 8`).map((r: any) => r.table_name as string);
    const out: Record<string, Row[]> = {};
    for (const t of tables) {
      if (!IDENT.test(t)) continue;
      out[t] = ((await sql.begin("read only", (tx) => tx.unsafe(`select * from "${t}" limit ${MAX}`))) as any[]).map((r) => flatten(r));
    }
    return out;
  } finally {
    await sql.end({ timeout: 2 });
  }
}

async function sqliteSrc(s: SourceDef): Promise<Record<string, Row[]>> {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(s.file!, { readOnly: true } as any);
  try {
    const tables = s.tables?.length ? s.tables : (db.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name limit 8").all() as any[]).map((r) => r.name as string);
    const out: Record<string, Row[]> = {};
    for (const t of tables) if (IDENT.test(t)) out[t] = (db.prepare(`select * from "${t}" limit ${MAX}`).all() as any[]).map((r) => flatten(r));
    return out;
  } finally {
    db.close();
  }
}

async function airtable(s: SourceDef): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  for (const t of s.tables ?? []) {
    const rows: Row[] = [];
    let offset: string | undefined;
    do {
      const u = new URL(`https://api.airtable.com/v0/${s.base}/${encodeURIComponent(t)}`);
      u.searchParams.set("pageSize", "100");
      if (offset) u.searchParams.set("offset", offset);
      const j = await http(u.toString(), { headers: { authorization: `Bearer ${s.token}` } });
      rows.push(...(j.records ?? []).map((r: any) => flatten({ id: r.id, created: r.createdTime, ...r.fields })));
      offset = j.offset;
    } while (offset && rows.length < MAX);
    out[t] = rows;
  }
  return out;
}

/** Notion properties are typed objects; read each to its plain value. */
export function notionValue(p: any): any {
  switch (p?.type) {
    case "title":
    case "rich_text":
      return (p[p.type] ?? []).map((t: any) => t.plain_text).join("");
    case "number":
      return p.number;
    case "select":
    case "status":
      return p[p.type]?.name ?? null;
    case "multi_select":
      return (p.multi_select ?? []).map((x: any) => x.name).join(", ");
    case "date":
      return p.date?.start ?? null;
    case "checkbox":
      return p.checkbox ? "是" : "否"; // i18n-skip: a data value in the rows
    case "people":
      return (p.people ?? []).map((x: any) => x.name).join(", ");
    case "formula":
      return p.formula?.[p.formula?.type] ?? null;
    case "created_time":
    case "last_edited_time":
      return p[p.type];
    default:
      return p?.[p?.type]?.toString?.() ?? null;
  }
}

async function notion(s: SourceDef): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor: string | undefined;
  do {
    const j = await http(`https://api.notion.com/v1/databases/${s.database}/query`, {
      method: "POST",
      headers: { authorization: `Bearer ${s.token}`, "notion-version": "2022-06-28", "content-type": "application/json" },
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
    });
    rows.push(...(j.results ?? []).map((r: any) => Object.fromEntries(Object.entries<any>(r.properties ?? {}).map(([k, v]) => [k, notionValue(v)]))));
    cursor = j.has_more ? j.next_cursor : undefined;
  } while (cursor && rows.length < MAX);
  return rows;
}

/** RFC-4180-ish: quoted fields, doubled quotes, CRLF. Enough for published Sheets. */
export function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let f = "",
    r: string[] = [],
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (f += '"'), i++;
      else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") r.push(f), (f = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      r.push(f), rows.push(r), (r = []), (f = "");
    } else f += c;
  }
  if (f || r.length) r.push(f), rows.push(r);
  const [head, ...body] = rows.filter((x) => x.some((v) => v !== ""));
  const num = (v: string | undefined) => {
    if (v == null || v === "") return v ?? null;
    const n = /^-?[\d,]+(\.\d+)?$/.test(v.trim()) ? +v.replace(/,/g, "") : +v;
    return isNaN(n) ? v : n;
  };
  return (body ?? []).slice(0, MAX).map((x) => Object.fromEntries(head.map((h, i) => [h.trim(), num(x[i])])));
}

async function csvUrl(s: SourceDef): Promise<Row[]> {
  const res = await fetch(s.url!, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return parseCsv(await res.text());
}

/**
 * Databases send DECIMAL / NUMERIC / BIGINT as strings so nothing is lost. A column whose values are all plain
 * numbers becomes numeric; identifiers with a leading zero (zip codes, "007") or symbols ("#1001") stay text.
 */
export function normalizeRows(rows: Row[]): Row[] {
  if (!rows.length) return rows;
  const NUM = /^-?(0|[1-9]\d*)(\.\d+)?$/;
  const cols = Object.keys(rows[0]).filter((k) => {
    let seen = 0;
    for (const r of rows.slice(0, 500)) {
      const v = r[k];
      if (v == null || v === "") continue;
      if (typeof v === "number") continue;
      if (typeof v !== "string" || !NUM.test(v.trim())) return false;
      seen++;
    }
    return seen > 0;
  });
  if (!cols.length) return rows;
  return rows.map((r) => {
    const o = { ...r };
    for (const k of cols) if (typeof o[k] === "string" && o[k] !== "") o[k] = Number(o[k]) as any;
    return o;
  });
}

export function normalizeAll(sets: Record<string, Row[]>): Record<string, Row[]> {
  return Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, normalizeRows(v)]));
}

export async function pullSource(def: SourceDef, env: Env): Promise<Record<string, Row[]>> {
  const s = resolve(def, env);
  switch (s.kind) {
    case "rest":
      return { [s.id]: await rest(s) };
    case "graphql":
      return { [s.id]: await graphql(s) };
    case "openapi":
      return openapi(s);
    case "mysql":
      return mysql(s);
    case "postgres":
      return postgresSrc(s);
    case "sqlite":
      return sqliteSrc(s);
    case "airtable":
      return airtable(s);
    case "notion":
      return { [s.id]: await notion(s) };
    case "csv_url":
      return { [s.id]: await csvUrl(s) };
  }
}

const KIND_LABEL: Record<SourceDef["kind"], string> = {
  rest: tr("REST / JSON 接口"),
  graphql: "GraphQL",
  openapi: tr("OpenAPI 文档里的 GET 接口"),
  mysql: tr("MySQL（只读）"),
  postgres: tr("Postgres（只读）"),
  sqlite: tr("SQLite 文件（只读）"),
  airtable: "Airtable",
  notion: tr("Notion 数据库"),
  csv_url: tr("已发布的表格（如 Google Sheets）"),
};
export const kindLabel = (k: SourceDef["kind"]) => KIND_LABEL[k];

/** Owner-declared sources. Node reads kumi.sources.json; Workers use the KUMI_SOURCES secret. */
export async function loadSources(env: Env): Promise<SourceDef[]> {
  let raw = env.KUMI_SOURCES;
  if (!raw && typeof process !== "undefined" && process.versions?.node) {
    try {
      const fs = await import("node:fs");
      if (fs.existsSync("kumi.sources.json")) raw = fs.readFileSync("kumi.sources.json", "utf8");
    } catch {
      /* not in Node */
    }
  }
  if (!raw) return [];
  const list = JSON.parse(raw);
  return (Array.isArray(list) ? list : list.sources ?? []).filter((s: any) => s?.id && s?.kind in KIND_LABEL);
}

/* ───────── writing (forms) ───────── */
export class WriteRefused extends Said {}

/** Validate and write one form submission. Every refusal says exactly why. */
export async function writeForm(def: SourceDef, formId: string, input: Record<string, unknown>, env: Env): Promise<{ ok: true; wrote: string; id?: unknown }> {
  if (env.KUMI_ALLOW_WRITES !== "1") throw new WriteRefused(tr("写入是关闭的：在 .env 里设置 KUMI_ALLOW_WRITES=1 才会写回（默认只读）"));
  const form = def.forms?.[formId];
  if (!form) throw new WriteRefused(tr("数据源 {source} 没有声明表单 {form}"), { source: def.id, form: formId });
  const unknown = Object.keys(input).filter((k) => !form.columns.includes(k));
  if (unknown.length) throw new WriteRefused(tr("不允许写这些字段：{fields}（只允许 {allowed}）"), { fields: unknown.join("、"), allowed: form.columns.join("、") });
  const values: Record<string, string | number | null> = {};
  for (const c of form.columns) {
    if (!IDENT.test(c)) throw new WriteRefused(tr("列名不合法：{c}"), { c });
    const v = input[c];
    if (v == null || v === "") values[c] = null;
    else if (typeof v === "number" && Number.isFinite(v)) values[c] = v;
    else if (typeof v === "string" && v.length <= 2000) values[c] = v;
    else throw new WriteRefused(tr("字段 {c} 的值不合法（只接受 2000 字以内的文字或数字）"), { c });
  }
  const s = resolve(def, env);
  const cols = Object.keys(values);
  if (s.kind === "rest") {
    if (!form.url) throw new WriteRefused(tr("REST 表单需要 url"));
    const res = await fetch(resolve(form.url, env), { method: form.method ?? "POST", headers: { "content-type": "application/json", ...resolve(form.headers ?? {}, env) }, body: JSON.stringify(values), signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}：${(await res.text()).slice(0, 160)}`);
    return { ok: true, wrote: new URL(form.url.includes("${") ? s.url ?? "http://x" : form.url).host };
  }
  if (!form.table || !IDENT.test(form.table)) throw new WriteRefused(tr("表单需要合法的 table"));
  if (s.kind === "postgres") {
    const { default: postgres } = await import("postgres");
    const sql = postgres(s.url!, { max: 1, prepare: false });
    try {
      const r = await sql.unsafe(`insert into "${form.table}" (${cols.map((c) => `"${c}"`).join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning *`, cols.map((c) => values[c]) as any[]);
      return { ok: true, wrote: form.table, id: (r[0] as any)?.id };
    } finally {
      await sql.end({ timeout: 2 });
    }
  }
  if (s.kind === "mysql") {
    const { createConnection } = await import("mysql2/promise");
    const db = await createConnection({ uri: s.url!, charset: "utf8mb4" });
    try {
      const [r]: any = await db.execute(`INSERT INTO \`${form.table}\` (${cols.map((c) => `\`${c}\``).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map((c) => values[c]));
      return { ok: true, wrote: form.table, id: r.insertId };
    } finally {
      await db.end();
    }
  }
  if (s.kind === "sqlite") {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(s.file!);
    try {
      const r = db.prepare(`insert into "${form.table}" (${cols.map((c) => `"${c}"`).join(", ")}) values (${cols.map(() => "?").join(", ")})`).run(...(cols.map((c) => values[c]) as any[]));
      return { ok: true, wrote: form.table, id: Number(r.lastInsertRowid) };
    } finally {
      db.close();
    }
  }
  throw new WriteRefused(tr("{kind} 类型的数据源不支持写入"), { kind: s.kind });
}
