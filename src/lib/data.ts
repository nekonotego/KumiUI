/** Pure data helpers shared by components: formatting, filtering, aggregation. */
import type { Row } from "../engine/infer";
import { trIn, UI_LANG, UI_CODE } from "../i18n/ui";
import valuesEn from "../i18n/ui/values.en.json";
import valuesJa from "../i18n/ui/values.ja.json";
import valuesEs from "../i18n/ui/values.es.json";
const tr = trIn("data");

export type Format = "currency" | "number" | "integer" | "percent" | "date" | "text" | "status";
export type Agg =
  | "sum"
  | "avg"
  | "count"
  | "first"
  | "last"
  | "min"
  | "max"
  | "sumPositive"
  | "sumNegative"
  | "change"
  | "maxDrawdown"
  | "median"
  /** share of rows matching `where` (StatGroup applies where to the numerator only) */
  | "share";

export interface Where {
  field: string;
  op: "eq" | "neq" | "gt" | "lt" | "in";
  value: string | number | (string | number)[];
}

// numbers and money read in the reader's language; sample amounts show in the local currency
const LOC = UI_CODE[UI_LANG];
export const DEFAULT_CURRENCY = UI_LANG === "en" ? "USD" : UI_LANG === "ja" ? "JPY" : UI_LANG === "es" ? "EUR" : "CNY";
// Sample amounts are written in yuan. A reader in another language sees the same business at local price levels:
// a salary, a rent, a tea order and a SaaS plan in dollars or yen that look plausible there, not a converted figure.
const LEVEL: Record<string, Record<string, number>> = {
  en: { transactions: 0.4, deals: 0.5, orders: 0.12, saas: 0.5, inventory: 0.15 },
  ja: { transactions: 20, deals: 30, orders: 15, saas: 20, inventory: 15 },
  es: { transactions: 0.4, deals: 0.5, orders: 0.12, saas: 0.5, inventory: 0.15 },
};
const nice = (v: number) => { const a = Math.abs(v); const step = a >= 10000 ? 100 : a >= 1000 ? 10 : a >= 100 ? 1 : 0.01; return Math.round(v / step) * step; };
/** a sample amount (in yuan) at the reader's local price level for that kind of business */
export const atLevel = (n: number, kind: string) => { const k = LEVEL[UI_LANG]?.[kind]; return k ? nice(n * k) : n; };
/** a sample amount written into page copy ("¥ 836" in Chinese, "$100.32" in English, "￥12,540" in Japanese) */
export const money = (n: number, kind = "orders") => (UI_LANG === "zh" ? `¥ ${n.toLocaleString("en-US")}` : fmt(atLevel(n, kind), "currency"));

export function fmt(v: unknown, f: Format | null | undefined, currency = DEFAULT_CURRENCY): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number" && !Number.isFinite(v)) return "—";
  switch (f) {
    case "currency":
      return new Intl.NumberFormat(LOC, { style: "currency", currency, maximumFractionDigits: Math.abs(Number(v)) >= 1000 ? 0 : 2 }).format(Number(v));
    case "integer":
      return new Intl.NumberFormat(LOC, { maximumFractionDigits: 0 }).format(Number(v));
    case "number":
      return new Intl.NumberFormat(LOC, { maximumFractionDigits: 2 }).format(Number(v));
    case "percent":
      return new Intl.NumberFormat(LOC, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(v));
    case "date":
      return String(v).slice(0, 10);
    default:
      return shown(String(v));
  }
}

/** compact axis labels: 12,000 → 1.2万 */
export function fmtAxis(v: number, f: Format | null | undefined): string {
  if (f === "percent") return `${Math.round(v * 100)}%`;
  const a = Math.abs(v);
  // English counts in thousands and millions; Chinese and Japanese in 万 / 亿 (億)
  if (UI_LANG === "en" || UI_LANG === "es") return a >= 1e9 ? `${+(v / 1e9).toFixed(1)}B` : a >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : a >= 1e4 ? `${+(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K` : String(Math.round(v * 100) / 100);
  if (a >= 1e8) return tr("{n}亿", { n: (v / 1e8).toFixed(1) });
  if (a >= 1e4) return tr("{n}万", { n: (v / 1e4).toFixed(a >= 1e5 ? 0 : 1) });
  return String(Math.round(v * 100) / 100);
}

export function matchWhere(r: Row, w?: Where | null): boolean {
  if (!w) return true;
  const v = r[w.field];
  switch (w.op) {
    case "eq":
      return String(v) === String(w.value);
    case "neq":
      return String(v) !== String(w.value);
    case "gt":
      return Number(v) > Number(w.value);
    case "lt":
      return Number(v) < Number(w.value);
    case "in":
      return (Array.isArray(w.value) ? w.value : [w.value]).map(String).includes(String(v));
  }
}

export function aggregate(rows: Row[], field: string | null | undefined, agg: Agg): number {
  if (agg === "count") return rows.length;
  const xs = rows.map((r) => Number(r[field ?? ""])).filter((n) => Number.isFinite(n));
  if (!xs.length) return NaN;
  switch (agg) {
    case "sum":
      return xs.reduce((a, b) => a + b, 0);
    case "avg":
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    case "first":
      return xs[0];
    case "last":
      return xs[xs.length - 1];
    case "min":
      return Math.min(...xs);
    case "max":
      return Math.max(...xs);
    case "sumPositive":
      return xs.filter((n) => n > 0).reduce((a, b) => a + b, 0);
    case "sumNegative":
      return xs.filter((n) => n < 0).reduce((a, b) => a + b, 0);
    case "median": {
      const s = [...xs].sort((a, b) => a - b);
      return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
    }
    case "share":
      return NaN; // computed by StatGroup (needs the unfiltered denominator)
    case "change":
      return xs[0] === 0 ? NaN : xs[xs.length - 1] / xs[0] - 1;
    case "maxDrawdown": {
      let peak = -Infinity;
      let dd = 0;
      for (const x of xs) {
        peak = Math.max(peak, x);
        dd = Math.min(dd, x / peak - 1);
      }
      return dd;
    }
  }
}

/** first occurrence of every key wins: stateful lists keyed by id stay stable when a spec repeats an item */
export const uniqueBy = <T,>(list: T[] | null | undefined, key: (x: T) => unknown): T[] => { const seen = new Set(); return (list ?? []).filter((x) => x != null && !seen.has(key(x)) && (seen.add(key(x)), true)); };
export const isDateLike = (v: unknown): boolean => (typeof v === "string" && v.trim() !== "" ? !Number.isNaN(Date.parse(v.replace(" ", "T"))) : false);
/** text for a cell value: missing values become "—", never "null" / "undefined" */
/** data values that code matches on (statuses, stages, priorities) stay Chinese in the data; they are translated
 *  only where they are shown, so filters, metrics and connectors keep working in every language */
const VALUES: Record<string, Record<string, string>> = { en: valuesEn, ja: valuesJa, es: { ...valuesEn, ...valuesEs } };
export const shown = (v: string): string => (UI_LANG === "zh" ? v : VALUES[UI_LANG]?.[v] ?? v);
export const txt = (v: unknown, empty = "—"): string => (v == null || v === "" || (typeof v === "number" && !Number.isFinite(v)) ? empty : shown(String(v)));

/** "" for a missing or unparseable date: callers skip those rows instead of plotting "null" or throwing */
export function bucketKey(date: string, bucket: "day" | "week" | "month" | "none"): string {
  if (!isDateLike(date)) return "";
  if (bucket === "month") return date.slice(0, 7);
  if (bucket === "week") {
    const d = new Date(date.slice(0, 10) + "T00:00:00Z");
    const day = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - day);
    return d.toISOString().slice(0, 10);
  }
  return date.slice(0, 10);
}

const PERIOD_DAYS: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90 };

/** Period is relative to the newest row, so sample data stays meaningful. */
export function filterRows(rows: Row[], opts: { dateField?: string; period?: string; query?: string; range?: { start: string; end: string } | null }): Row[] {
  let out = rows;
  const { dateField, period, query, range } = opts;
  if (dateField && range?.start && range?.end) {
    out = out.filter((r) => {
      const d = String(r[dateField]).slice(0, 10);
      return d >= range.start && d <= range.end;
    });
  }
  if (dateField && period && period !== "all") {
    const max = rows.reduce((m, r) => (String(r[dateField]) > m ? String(r[dateField]) : m), "");
    if (max) {
      const end = new Date(max.slice(0, 10) + "T00:00:00Z");
      let start: Date;
      if (period === "ytd") start = new Date(Date.UTC(end.getUTCFullYear(), 0, 1));
      else {
        start = new Date(end);
        start.setUTCDate(start.getUTCDate() - (PERIOD_DAYS[period] ?? 36500) + 1);
      }
      const s = start.toISOString().slice(0, 10);
      out = out.filter((r) => String(r[dateField]).slice(0, 10) >= s);
    }
  }
  if (query && query.trim()) {
    const q = query.trim().toLowerCase();
    out = out.filter((r) => Object.values(r).some((v) => typeof v === "string" && (v.toLowerCase().includes(q) || shown(v).toLowerCase().includes(q))));  // what the reader sees is searchable too
  }
  return out;
}
