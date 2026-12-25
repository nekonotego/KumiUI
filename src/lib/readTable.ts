/**
 * A file with tables in it → rows, in the browser. What a person wrote is what they get: dates never pass through a time
 * zone, a code that starts with 0 keeps it, a day/month that can be read two ways is left as written, and whatever could
 * not be read is reported (`notes`), never dropped in silence. No words for people here: the page that shows it says them.
 */
import type { Row } from "../engine/infer";

export type TableError = "type" | "json" | "excel" | "locked" | "empty";
export class ReadError extends Error { constructor(public code: TableError) { super(code); } }
export type Note = { kind: "encoding"; as: Encoding } | { table: string; column: string; kind: "mixed-number" } | { table: string; column: string; kind: "ambiguous-date" } | { table: string; column: string; kind: "unread-number"; count: number; sample: string };
type Cell = string | number | boolean | null;
export type Table = { name: string; rows: Row[] };

/** how much of a file reads as everyday characters in one encoding, 0–1; -1 when its bytes cannot be that encoding */
function pairs(b: Uint8Array, one: (x: number) => number, two: (lead: number, trail: number) => number): number {
  let sum = 0, n = 0;
  for (let i = 0; i < b.length; i++) {
    if (b[i] < 0x80) continue;
    let v = one(b[i]); if (v < 0) { v = two(b[i], b[++i] ?? 0); if (v < 0) return -1; }
    sum += v; n++;
  }
  return sum / n;
}
const asJapanese = (b: Uint8Array) => pairs(b, (x) => (x >= 0xa1 && x <= 0xdf ? 0.6 : -1), // half-width katakana
  (l, t) => (l === 0x80 || l === 0xa0 || l > 0xfc || t < 0x40 || t === 0x7f || t > 0xfc ? -1 : (l >= 0x81 && l <= 0x83) || (l >= 0x88 && l <= 0x97) ? 1 : 0.2)); // kana and first-level kanji, or a rare one
const asChinese = (b: Uint8Array) => pairs(b, () => -1, (l, t) => (l === 0x80 || l === 0xff || t < 0x40 || t === 0x7f || t === 0xff ? -1 : t >= 0xa1 && ((l >= 0xb0 && l <= 0xd7) || (l >= 0xa1 && l <= 0xa3)) ? 1 : 0.3)); // first-level hanzi, or a rare one
/** accented letters and signs (€ … • ™, dashes, curly quotes) stand alone between plain letters, seldom two together */
function asWestern(b: Uint8Array): number {
  const signs = new Set([0x80, 0x85, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x99, 0xa0, 0xa1, 0xa3, 0xa9, 0xaa, 0xab, 0xae, 0xb0, 0xb7, 0xba, 0xbb, 0xbf]);
  let sum = 0, n = 0;
  for (let i = 0; i < b.length; ) {
    if (b[i] < 0x80) { i++; continue; }
    const from = i; while (i < b.length && b[i] >= 0x80) i++;
    const weight = i - from === 1 ? 1 : i - from === 2 ? 0.4 : 0;
    for (let k = from; k < i; k++, n++) if (signs.has(b[k]) || b[k] >= 0xc0) sum += weight;
  }
  return sum / n;
}

export type Encoding = "utf-8" | "utf-16" | "shift_jis" | "gb18030" | "windows-1252";
/** Excel saves CSV in the machine's own encoding: Shift_JIS in Japan, GBK in China, Windows-1252 in Spain. Which one is
 *  worked out from the bytes, so a file that is not Unicode is also reported (`encoding` note): the reader can see if it is wrong */
export function decodeText(buf: ArrayBuffer): { text: string; as: Encoding } {
  const b = new Uint8Array(buf), out = (as: Encoding, label: string = as) => ({ text: new TextDecoder(label).decode(b).replace(/^\ufeff/, ""), as });
  if (b[0] === 0xff && b[1] === 0xfe) return out("utf-16", "utf-16le");
  if (b[0] === 0xfe && b[1] === 0xff) return out("utf-16", "utf-16be");
  try { new TextDecoder("utf-8", { fatal: true }).decode(b); return out("utf-8"); } catch { /* not UTF-8 */ }
  // read it each way and take the one that gives the most everyday characters; Japanese on a draw
  const best = ([["shift_jis", asJapanese(b)], ["gb18030", asChinese(b)], ["windows-1252", asWestern(b)]] as [Encoding, number][]).reduce((x, y) => (y[1] > x[1] ? y : x));
  return out(best[0]);
}

const two = (n: number) => String(n).padStart(2, "0");
const isDay = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
const YMD = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?(Z|[+-]\d{2}:?\d{2})?)?$/; // i18n-skip
const XYY = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4})(?: +(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const at = (h?: string, m?: string, s?: string) => (h ? `T${two(+h)}:${m}${s && Number(s) ? `:${s}` : ""}` : "");

/** a column of dates → ISO; "?" when day and month cannot be told apart; null when it is not dates */
function asDates(vs: string[]): Map<string, string> | "?" | null {
  const out = new Map<string, string>();
  if (vs.every((v) => YMD.test(v))) {
    // the clock as written; times from different zones in one column cannot be put side by side, so they stay as they are
    if (new Set(vs.map((v) => YMD.exec(v)![7] ?? "")).size > 1) return null;
    for (const v of vs) { const [, y, m, d, h, mi, s] = YMD.exec(v)!; if (!isDay(+y, +m, +d)) return null; out.set(v, `${y}-${two(+m)}-${two(+d)}${at(h, mi, s)}`); }
    return out;
  }
  if (!vs.every((v) => XYY.test(v))) return null;
  const p = vs.map((v) => XYY.exec(v)!), dayFirst = p.every((x) => isDay(+x[4], +x[3], +x[1])), monthFirst = p.every((x) => isDay(+x[4], +x[1], +x[3]));
  if (!dayFirst && !monthFirst) return null;
  // 12.01.2026 is only ever written day first; 12/01/2026 is not
  if (dayFirst && monthFirst && !p.every((x) => x[2] === "." || x[1].padStart(2, "0") === x[3].padStart(2, "0"))) return "?";
  p.forEach((x, i) => out.set(vs[i], `${x[4]}-${two(dayFirst ? +x[3] : +x[1])}-${two(dayFirst ? +x[1] : +x[3])}${at(x[5], x[6], x[7])}`));
  return out;
}

const BLANK = /^(|-|–|—|n\/?a|null|nil|無|无|なし|#n\/a)$/i; // i18n-skip
/** one number: a space only ever sets off three digits, so a list ("1, 2") or a phone number ("090 1234 5678") is not one */
const NUM = /^\(?[-+−]?\s*[¥￥$€£₩]?\s*[-−]?(?:\d+(?:[.,']\d+|[ \u00a0\u202f]\d{3}(?!\d))*|[.,]\d+)\s*(%|円|元|日元|€|\$)?\)?$/; // i18n-skip
function toNumber(raw: string, comma: boolean): number | null {
  if (!NUM.test(raw)) return null;
  const neg = /^\(.*\)$/.test(raw) || /[-−]/.test(raw), pct = /%/.test(raw);
  let s = raw.replace(/[^\d.,]/g, "");
  s = comma ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  const n = Number(s);
  return s === "" || !Number.isFinite(n) ? null : (neg ? -n : n) / (pct ? 100 : 1);
}

function column(table: string, name: string, cells: Cell[], notes: Note[]): Cell[] {
  const clean = cells.map((c) => { if (typeof c !== "string") return c; const s = c.trim(); return BLANK.test(s) ? null : s; });
  const texts = clean.filter((c): c is string => typeof c === "string");
  if (!texts.length) return clean;
  const all = texts.length === clean.filter((c) => c !== null).length;
  if (all) {
    const d = asDates(texts);
    if (d === "?") { notes.push({ table, column: name, kind: "ambiguous-date" }); return clean; }
    if (d) return clean.map((c) => (c === null ? null : d.get(c as string)!));
  }
  // 0312345678, 00123, a card or parcel number of 16 digits and more: names made of digits, not amounts
  if (texts.some((t) => /^0[\d ]*\d$/.test(t) || (t.replace(/\D/g, "").length >= 16 && !/^\d*[.,]\d+$/.test(t) && !/[.,]\d{1,2}$/.test(t)))) return clean.map((c) => (typeof c === "number" ? String(c) : c));
  // 1,234.50 or 1.234,50: one value that can only be read one way settles the column; values that contradict each other do not
  const bare = texts.filter((t) => NUM.test(t)).map((t) => t.replace(/[^\d.,]/g, ""));
  const comma = bare.some((t) => /\..*,/.test(t) || /,(\d{1,2}|\d{4,})$/.test(t) || /^0,\d/.test(t) || /\.\d+\./.test(t)), point = bare.some((t) => /,.*\./.test(t) || /\.(\d{1,2}|\d{4,})$/.test(t) || /^0\.\d/.test(t) || /,\d+,/.test(t));
  if (comma && point && bare.length / texts.length >= 0.95) { notes.push({ table, column: name, kind: "mixed-number" }); return clean; }
  const nums = texts.map((t) => toNumber(t, comma)), read = nums.filter((n) => n !== null).length;
  if (read / texts.length < 0.95) return clean;
  if (read < texts.length) notes.push({ table, column: name, kind: "unread-number", count: texts.length - read, sample: texts[nums.indexOf(null)].slice(0, 20) });
  return clean.map((c) => (typeof c === "string" ? toNumber(c, comma) : c));
}

/** first row = headings → rows; a heading that is missing or repeated gets a name of its own.
 *  An empty line of a sheet is no record; an empty record of a JSON file is one (`keepBlank`) */
function toTable(name: string, grid: Cell[][], notes: Note[], keepBlank: boolean): Table | null {
  const body = keepBlank ? grid : grid.filter((r) => r.some((c) => c !== null && c !== ""));
  if (body.length < 2) return null;
  const width = body.reduce((w, r) => Math.max(w, r.length), 0), used = new Set<string>(), rows = body.slice(1);
  const heads = Array.from({ length: width }, (_, i) => i).filter((i) => (body[0][i] ?? "") !== "" || rows.some((r) => (r[i] ?? "") !== "")).map((i) => {
    const base = String(body[0][i] ?? "").replace(/\s+/g, " ").trim().replace(/^__proto__$/, "proto") || `#${i + 1}`;
    let n = base; for (let k = 2; used.has(n); k++) n = `${base} ${k}`;
    used.add(n); return { i, n };
  });
  const cols = heads.map((h) => column(name, h.n, rows.map((r) => r[h.i] ?? null), notes));
  return { name, rows: rows.map((_, r) => Object.fromEntries(heads.map((h, c) => [h.n, cols[c][r]]))) };
}

const tableName = (s: string, i: number) => s.replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^_+|_+$/g, "") || `sheet${i + 1}`;

const cell = (x: unknown): Cell => (x === null || x === undefined ? null : Array.isArray(x) ? x.map((y) => (typeof y === "object" ? JSON.stringify(y) : String(y))).join(", ") : typeof x === "object" ? JSON.stringify(x) : (x as Cell));
/** one level of nesting is laid out ("who.name"), a list becomes its items. A column is known by its path, not by that name:
 *  a field really called "who.name" is another column, and toTable names the two apart */
function jsonGrid(list: unknown[]): Cell[][] {
  const heads = new Map<string, string>(), put = (row: Map<string, Cell>, path: string[], v: unknown) => { const id = JSON.stringify(path); heads.set(id, path.join(".")); row.set(id, cell(v)); };
  const rows = list.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x)).map((x) => {
    const row = new Map<string, Cell>();
    for (const [k, v] of Object.entries(x)) if (v && typeof v === "object" && !Array.isArray(v)) Object.entries(v).forEach(([k2, y]) => put(row, [k, k2], y)); else put(row, [k], v);
    return row;
  });
  return rows.length ? [[...heads.values()], ...rows.map((r) => [...heads.keys()].map((h) => r.get(h) ?? null))] : [];
}

export async function readTables(fileName: string, buf: ArrayBuffer): Promise<{ tables: Record<string, Row[]>; notes: Note[] }> {
  const ext = /\.([a-z]+)$/i.exec(fileName)?.[1].toLowerCase() ?? "", stem = fileName.replace(/\.[^.]+$/, "");
  const grids: [string, Cell[][]][] = [], notes: Note[] = [];
  const text = () => { const d = decodeText(buf); if (!d.as.startsWith("utf")) notes.push({ kind: "encoding", as: d.as }); return d.text; };
  if (ext === "json") {
    let j: unknown;
    try { j = JSON.parse(text()); } catch { throw new ReadError("json"); }
    if (Array.isArray(j)) grids.push([stem, jsonGrid(j)]);
    else if (j && typeof j === "object") Object.entries(j).forEach(([k, v]) => { if (Array.isArray(v)) grids.push([k, jsonGrid(v)]); });
  } else if (["csv", "tsv", "txt", "xlsx", "xls"].includes(ext)) {
    const lib = await import("xlsx"), X = lib.SSF ? lib : (lib as unknown as { default: typeof lib }).default; // Node hands it over whole
    if (ext === "xlsx" || ext === "xls") {
      const m = new Uint8Array(buf, 0, Math.min(4, buf.byteLength)), zip = m[0] === 0x50 && m[1] === 0x4b, ole = m[0] === 0xd0 && m[1] === 0xcf;
      if (!zip && !ole) throw new ReadError("excel");
      let wb: import("xlsx").WorkBook;
      try { wb = X.read(buf, { type: "array", cellNF: true, cellText: true }); } catch (e) { throw new ReadError(/password|encrypt/i.test(String(e)) ? "locked" : "excel"); }
      const date1904 = !!wb.Workbook?.WBProps?.date1904;
      wb.SheetNames.forEach((sn) => {
        const ws = wb.Sheets[sn];
        for (const [a, c] of Object.entries(ws) as [string, import("xlsx").CellObject][]) {
          if (a[0] === "!") continue;
          if (c.t === "e") Object.assign(c, { t: "s", v: "" });
          // a date is a number with a date's format: read its parts as they stand, with no clock or time zone in between
          else if (c.t === "n" && c.z && X.SSF.is_date(String(c.z))) {
            const d = X.SSF.parse_date_code(c.v as number, { date1904 }), time = d && (d.H || d.M || d.S) ? `${two(d.H)}:${two(d.M)}${d.S ? `:${two(d.S)}` : ""}` : "";
            if (d) Object.assign(c, { t: "s", v: (c.v as number) < 1 ? time || "00:00" : `${d.y}-${two(d.m)}-${two(d.d)}${time && `T${time}`}` });
          } else if (c.t === "n" && c.w && /^0\d+$/.test(c.w)) Object.assign(c, { t: "s", v: c.w }); // 00123 shown by its format
        }
        grids.push([wb.SheetNames.length === 1 ? stem : sn, X.utils.sheet_to_json<Cell[]>(ws, { header: 1, defval: null, raw: true })]);
      });
    } else {
      // every value as written (raw): the reader's own guess takes 12/1/26 for a US date
      const wb = X.read(text(), { type: "string", raw: true });
      grids.push([stem, X.utils.sheet_to_json<Cell[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null, raw: true })]);
    }
  } else throw new ReadError("type");
  const tables: Record<string, Row[]> = {};
  grids.forEach(([n, g], i) => {
    const base = tableName(n, i); let name = base;
    for (let k = 2; Object.hasOwn(tables, name); k++) name = `${base}_${k}`;
    const t = toTable(name, g, notes, ext === "json"); if (t) tables[name] = t.rows;
  });
  if (!Object.keys(tables).length) throw new ReadError("empty");
  return { tables, notes };
}
