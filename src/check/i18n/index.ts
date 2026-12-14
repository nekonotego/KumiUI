/**
 * Languages for reports and checks.
 *
 * zh / en / ja are written in the code (base.ts and the tables in page/assets.ts, page/fix-assets.ts, page/industry.ts).
 * Every other language is one JSON file in ./locales with the same tables; anything it lacks falls back to English,
 * key by key, so a half-translated language still gives a whole report. `npm run test:i18n` lists what is missing.
 */
import { BATCH, PANEL, PROMPT, REPORT } from "./base";
import { LOCALES } from "./locales";

import { LANGS, type Lang } from "./names";
export { BASE_LANGS, EXTRA_LANGS, LANGS, LANG_NAMES, type Lang } from "./names";
import { EXTRA_LANGS } from "./names";
/** languages written right to left; reports in them get dir="rtl" */
export const RTL = new Set(["ar", "he", "fa", "ur"]);

type Table = Record<string, any>;
export interface Bundle { report: Table; prompt: Table; panel: Table; batch: Table; msg: Record<string, [string, string]>; axeName: Record<string, string>; axeFix: Record<string, string>; words: Record<string, string>; done: Record<string, string>; person: Record<string, string> }
/** the JSON languages: all of them on Node and Workers; in the bookmarklet only the one the reader needs, via register() */
export const BUNDLES: Partial<Record<Lang, Partial<Bundle>>> = { ...(LOCALES as any) };

export { isLang } from "./names";
export const fill = (s: string, a: Record<string, unknown> = {}) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in a ? String(a[k]) : m));

/** the closest supported language for a BCP-47 tag (a page's lang attribute, a browser setting); null when none fits */
export function bestLang(tag: string | null | undefined): Lang | null {
  const t = String(tag ?? "").trim().toLowerCase().replace("_", "-");
  if (!t) return null;
  if (/^zh-(tw|hk|mo|hant)/.test(t)) return "zh-TW";
  const exact = LANGS.find((l) => l.toLowerCase() === t);
  if (exact) return exact;
  const primary = t.split("-")[0];
  if (primary === "pt") return "pt-BR";
  return LANGS.find((l) => l.toLowerCase().split("-")[0] === primary) ?? null;
}

const isObj = (x: unknown): x is Table => !!x && typeof x === "object" && !Array.isArray(x);
/** base with every key of `over` laid on top, recursively; arrays and strings are replaced whole */
export function deep<T extends Table>(base: T, over: Table | undefined): T {
  if (!over) return base;
  const out: Table = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isObj(v) && isObj(base[k]) ? deep(base[k], v) : v;
  return out as T;
}

const base = (table: Table, l: Lang) => (table as any)[l] as Table | undefined;
/** one of the four wording tables of base.ts for a language, English under it */
export function words(kind: "report" | "prompt" | "panel" | "batch", l: Lang): any {
  const table = { report: REPORT, prompt: PROMPT, panel: PANEL, batch: BATCH }[kind] as Table;
  return deep(table.en, base(table, l) ?? BUNDLES[l]?.[kind]);
}

/**
 * Lay the extra languages onto a zh/en/ja table that is keyed by language (MSG, AXE_NAME, DONE…), English under each.
 * Called once by the modules that own the tables.
 */
type TableKind = Exclude<keyof Bundle, "report" | "prompt" | "panel" | "batch">;
const extended: [Table, TableKind][] = [];
export function extend(table: Table, kind: TableKind) {
  extended.push([table, kind]);
  for (const l of EXTRA_LANGS) table[l] = { ...(table.en ?? {}), ...(BUNDLES[l]?.[kind] ?? {}) };
  return table;
}

/** add a language that arrived later (the bookmarklet loads it next to itself) and refill every table */
export function register(l: Lang, bundle: Partial<Bundle>) {
  BUNDLES[l] = bundle;
  for (const [table, kind] of extended) table[l] = { ...(table.en ?? {}), ...(bundle[kind] ?? {}) };
}

/**
 * Why a page could not be checked, in the reader's language: the runner's errors carry a code (node.ts CheckError);
 * anything else (a browser's own message, usually English) is passed through as its first line.
 */
export function checkErrorText(e: unknown, l: Lang): string {
  const b = words("batch", l), code = (e as any)?.code, detail = (e as any)?.detail;
  if (code === "timeout") return b.errTimeout;
  if (code === "http") return fill(b.errHttp, { code: detail ?? "" });
  if (code === "private") return b.errPrivate;
  if (code === "no-browser") return b.errNoBrowser;
  if (code === "input") return b.errInput;
  return String((e as Error)?.message ?? e).split("\n")[0].slice(0, 200);
}
