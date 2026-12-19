/**
 * One report for every kind of page: our own specs, json-render specs built on someone else's catalog, A2UI
 * messages, and rendered pages (a URL or an HTML file, e.g. made with Lovable or v0). This is the "quality gate":
 * the same findings format whatever produced the page, so it can sit in CI, an MCP client or the hosted API.
 *
 * Pure (no Node, no browser). Rendered checks come from src/check/page/run.ts and are merged with fromRendered().
 * Who it is for (docs/proof/persona-study.md): teams that ship AI-made UI and want a gate before merge, and people
 * who build pages for clients and have to hand over proof. Reports in zh / en / ja.
 */
import { HYPE, lint, type Issue } from "../engine/lint";
import { checkExemplars, EXEMPLARS, kindOf } from "../engine/exemplars";
import { fromA2UI, type A2UIMessage } from "../engine/a2ui";
import { walk, type Spec } from "../engine/spec";
import { defs } from "../catalog/defs";
import { axeHelp, isAxeRule, isLevel, isOwnId, safeSelector, validMeasure } from "./safe";
export { safeSelector } from "./safe";

/**
 * What the gate can do today, in the persona study's vocabulary (examples/personas/personas.json "_needs").
 * Keep this honest: the study counts a need as met only when it is listed here.
 */
// "no-cli" is not listed: the web page exists (GateView), but someone still has to host it before non-terminal users can open it
export const CAPABILITIES = ["report-zh", "report-en", "report-ja", "ci", "foreign-spec", "a2ui", "priority", "mobile", "standards", "share", "data", "placeholder", "forms", "autofix"];

export type { Lang } from "./i18n";
import { fill, LANGS, RTL, words, type Lang } from "./i18n";
import { SHAPE, THEME_CSS } from "./theme";
export type Category = "data" | "a11y" | "mobile" | "content" | "copy" | "design" | "layout" | "aiTell" | "structure" | "pattern" | "business" | "law" | "launch";
export type Level = "error" | "warn" | "note";
export interface Finding {
  id: string;
  category: Category;
  level: Level;
  /** element key, CSS selector or the whole page */
  where: string;
  what: string;
  /** what was measured (e.g. a contrast ratio with its colours): numbers, never the page's words */
  measure?: string;
  /** every place it happens (selectors), when there is more than one */
  places?: string[];
  /** `what` with the page's own words blanked (rendered checks); the fix request uses this, never the page's text */
  safe?: string;
  /** `fix` in our own words only (rendered checks): the fix request and MCP answers use this */
  safeFix?: string;
  /** language-neutral location for comparing runs (rendered checks): the raw selector, or "page" */
  loc?: string;
  fix?: string;
  /** WCAG 2.2 / EN 301 549 / JIS X 8341-3 clauses, when the finding is an accessibility failure */
  standards?: string[];
  /** clauses a heuristic relates to; the check does not show they fail */
  related?: string[];
  /** how many places on the page (axe nodes) */
  count?: number;
  /** pages of the site it was found on, when several pages were checked (paths) */
  pages?: string[];
  /** compared with the last check: not seen then */
  isNew?: boolean;
}
export interface Report {
  input: { kind: "spec" | "a2ui" | "rendered"; name: string };
  lang: Lang;
  /** for specs: how much of the page uses components we know (unknown types only get the generic checks) */
  catalog?: { known: number; unknown: string[] };
  pageKind?: string | null;
  findings: Finding[];
  /** the few findings to fix first (accessibility and wrong numbers before looks) */
  top: Finding[];
  /** good-page patterns this page already follows (exemplars.ts), so the report also says what is right */
  good: string[];
  /** checks that could not run on this input, and why: a gate must not look stricter than it is */
  skipped: string[];
  summary: { errors: number; warns: number; notes: number; byCategory: Partial<Record<Category, number>> };
  /** optional full-page screenshot (data URL), only used by toHTML */
  shot?: string;
}

/* ── wording ─────────────────────────────────────────────────────────────────────────────────────────────────── */
const T = (l: Lang) => words("report", l);

/* ── spec checks that do not depend on the component catalog ──────────────────────────────────────────────────── */
const EMOJI = /[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}]/u;
const TITLE_KEY = /^(title|heading|headline|label|name|cta|subtitle|eyebrow)$/i;
const VAGUE_CTA = /^(get started|learn more|click here|submit|开始使用|了解更多|立即体验|点击这里|提交|はじめる|詳しく)$/i;
const TX: Record<string, Partial<Record<Lang, [string, string]>> & { en: [string, string] }> = {
  TX1: { zh: ["标题里有 emoji：{v}", "去掉 emoji，标题直接说用户能得到什么"], en: ["Emoji in a heading: {v}", "Drop the emoji; say what the user gets"], ja: ["見出しに絵文字：{v}", "絵文字を外し、得られることを直接書く"] },
  TX2: { zh: ["营销腔用词「{w}」：{v}", "换成具体的事实或数字"], en: ["Hype wording “{w}”: {v}", "Replace with a concrete fact or number"], ja: ["誇大な言い回し「{w}」：{v}", "具体的な事実や数字に置き換える"] },
  TX3: { zh: ["按钮文字太笼统：{v}", "写清楚点了会发生什么，例如“导入第一份数据”"], en: ["Vague button text: {v}", "Say what happens on click, e.g. “Import your first file”"], ja: ["ボタンの文言があいまい：{v}", "押すと何が起きるかを書く"] },
  "kpi-mismatch": { zh: ["「{label}」写的是 {shown}，按数据算是 {calc}（{agg}）", "数字从数据算出来，不要手填；或者改写成正确的值"], en: ["“{label}” shows {shown}, the data gives {calc} ({agg})", "Compute the number from the data instead of typing it"], ja: ["「{label}」は {shown} と表示、データから計算すると {calc}（{agg}）", "数字は手入力せずデータから計算する"] },
  "pct-sum": { zh: ["「{label}」的占比加起来是 {sum}%", "互斥的分类加起来应该是 100%；可以重叠的话要写明"], en: ["Shares in “{label}” add up to {sum}%", "Exclusive categories must add up to 100%; say so if they overlap"], ja: ["「{label}」の割合の合計が {sum}%", "重ならない区分の合計は100%。重なるなら明記する"] },
  "negative-rate": { zh: ["比率是负数：「{label}」{v}", "检查算法；负的退款率、转化率通常是算错了"], en: ["Negative rate: “{label}” {v}", "Check the formula; a negative refund or conversion rate is usually a bug"], ja: ["率がマイナス：「{label}」{v}", "計算式を確認。マイナスの率はたいてい計算ミス"] },
  "numeric-string": { zh: ["数据「{src}.{f}」的数字是字符串（如 \"{v}\"）", "求和前要转成数字，否则会拼接成字符串或算错"], en: ["Numbers in “{src}.{f}” are strings (e.g. \"{v}\")", "Convert to numbers before summing, or totals will be wrong"], ja: ["データ「{src}.{f}」の数値が文字列（例 \"{v}\"）", "合計の前に数値に変換しないと計算を誤る"] },
  "mixed-dates": { zh: ["数据「{src}.{f}」日期格式混用：{fmts}", "统一成一种格式，例如 2026-12-01"], en: ["Dates in “{src}.{f}” mix formats: {fmts}", "Use one format, e.g. 2026-12-01"], ja: ["データ「{src}.{f}」の日付形式が混在：{fmts}", "形式を統一（例：2026-12-01）"] },
  "input-label": { zh: ["输入框只有占位文字「{v}」，没有标签", "加 label 或 aria-label；占位文字输入后就消失，不能代替标签"], en: ["Input has only placeholder “{v}”, no label", "Add a label or aria-label; placeholders disappear and are not labels"], ja: ["入力欄がプレースホルダー「{v}」だけでラベルがない", "label か aria-label を付ける"] },
};
const tx = (lang: Lang, id: string, a: Record<string, unknown>): [string, string] => (TX[id][lang] ?? TX[id].en).map((s) => s.replace(/\{(\w+)\}/g, (_, k) => String(a[k] ?? ""))) as [string, string];

function textPass(spec: Spec, lang: Lang): Finding[] {
  const out: Finding[] = [];
  const hype = (t: string) => HYPE.find((w) => w && t.toLowerCase().includes(w.toLowerCase()));
  const visit = (v: unknown, key: string, where: string, depth: number) => {
    if (depth > 6) return;
    if (typeof v === "string") {
      if (TITLE_KEY.test(key) && EMOJI.test(v)) { const [w, f] = tx(lang, "TX1", { v: v.slice(0, 30) }); out.push({ id: "TX1", category: "copy", level: "warn", where, what: w, fix: f }); }
      const h = hype(v);
      if (h) { const [w, f] = tx(lang, "TX2", { w: h, v: v.slice(0, 40) }); out.push({ id: "TX2", category: "copy", level: "warn", where, what: w, fix: f }); }
      if (/^(cta|label|action|button)$/i.test(key) && VAGUE_CTA.test(v.trim())) { const [w, f] = tx(lang, "TX3", { v }); out.push({ id: "TX3", category: "copy", level: "note", where, what: w, fix: f }); }
    } else if (Array.isArray(v)) v.slice(0, 50).forEach((x) => visit(x, key, where, depth + 1));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) visit(x, k, where, depth + 1);
  };
  for (const [k, el] of walk(spec)) visit(el.props ?? {}, "", k, 0);
  const seen = new Set<string>();
  return out.filter((f) => { const id = f.id + f.where; if (seen.has(id)) return false; seen.add(id); return true; });
}

/** numbers that must agree with the data, on any catalog: stated KPI values, shares, rates, the data itself */
const parseNum = (v: unknown): number => { if (typeof v === "number") return v; const s = String(v ?? "").replace(/[,\s]/g, ""); const m = s.match(/-?\d+(\.\d+)?/); if (!m) return NaN; let n = parseFloat(m[0]); if (/\d[kK]\b|千/.test(s)) n *= 1e3; if (/\d[mM]\b|百万/.test(s)) n *= 1e6; else if (/万/.test(s)) n *= 1e4; return n; };
const DATE_FMT: [RegExp, string][] = [[/^\d{4}-\d{2}-\d{2}/, "YYYY-MM-DD"], [/^\d{1,2}\/\d{1,2}\/\d{4}/, "MM/DD/YYYY"], [/^\d{4}\/\d{1,2}\/\d{1,2}/, "YYYY/MM/DD"], [/^\d{4}年/, "YYYY年M月D日"], [/^\d{1,2}\.\d{1,2}\.\d{4}/, "DD.MM.YYYY"]];
function dataPass(spec: Spec, datasets: Record<string, any[]> | undefined, lang: Lang): Finding[] {
  const out: Finding[] = [];
  const push = (id: string, level: Level, where: string, a: Record<string, unknown>, category: Category = "data") => { const [w, f] = tx(lang, id, a); out.push({ id, category, level, where, what: w, fix: f }); };
  const AGG: Record<string, (xs: number[]) => number> = { sum: (x) => x.reduce((a, b) => a + b, 0), avg: (x) => x.reduce((a, b) => a + b, 0) / (x.length || 1), min: (x) => Math.min(...x), max: (x) => Math.max(...x), last: (x) => x[x.length - 1] };
  const pctOf = (x: any) => (typeof x.pct === "number" ? x.pct : typeof x.percent === "number" ? x.percent : typeof x.share === "number" ? (x.share <= 1 ? x.share * 100 : x.share) : typeof x.ratio === "number" ? (x.ratio <= 1 ? x.ratio * 100 : x.ratio) : 0);
  const visit = (v: any, where: string, depth: number) => {
    if (!v || typeof v !== "object" || depth > 6) return;
    if (Array.isArray(v)) {
      const parts = v.filter((x) => x && typeof x === "object" && ["pct", "percent", "share", "ratio"].some((k) => typeof x[k] === "number"));
      if (parts.length >= 2) {
        const sum = parts.reduce((a, x) => a + pctOf(x), 0);
        if (sum > 101.5) push("pct-sum", "error", where, { label: (spec.elements[where]?.props as any)?.title ?? where, sum: Math.round(sum * 10) / 10 });
      }
      v.forEach((x) => visit(x, where, depth + 1));
      return;
    }
    // a stated value with a source + aggregation: recompute it from the data
    if (v.value !== undefined && typeof v.source === "string" && datasets?.[v.source]) {
      const rows = datasets[v.source];
      const agg = String(v.agg ?? (v.field ? "sum" : "count"));
      const calc = agg === "count" ? rows.length : AGG[agg]?.(rows.map((r) => parseNum(r[v.field])).filter((n) => !isNaN(n)));
      const shown = parseNum(v.value);
      if (calc !== undefined && !isNaN(shown) && Math.abs(calc - shown) > Math.max(0.01, Math.abs(calc) * 0.01))
        push("kpi-mismatch", "error", where, { label: v.label ?? v.title ?? "", shown: v.value, calc: calc.toLocaleString("en-US", { maximumFractionDigits: 2 }), agg: v.field ? `${agg}(${v.field})` : agg });
    }
    if (typeof v.value === "string" && /^-\d+(\.\d+)?\s*%$/.test(v.value.trim()) && /rate|ratio|率/i.test(String(v.label ?? v.title ?? ""))) push("negative-rate", "warn", where, { label: v.label ?? v.title, v: v.value });
    // our own components label their inputs themselves (and the rendered check verifies it); only foreign ones here
    if (typeof v.placeholder === "string" && !v.label && !v.ariaLabel && !v["aria-label"] && !v.title && !isKnown(spec.elements[where]?.type ?? "")) push("input-label", "warn", where, { v: v.placeholder }, "a11y");
    for (const [k, x] of Object.entries(v)) if (k !== "data") visit(x, where, depth + 1);
  };
  for (const [k, el] of walk(spec)) visit(el.props ?? {}, k, 0);
  for (const [src, rows] of Object.entries(datasets ?? {})) {
    if (!Array.isArray(rows) || rows.length < 2) continue;
    for (const f of Object.keys(rows[0] ?? {})) {
      // codes are not quantities: a stock symbol, an order number, a postcode or a phone is text made of digits, and nobody sums it
      if (ID_FIELD.test(f)) continue;
      const vals = rows.map((r) => r[f]).filter((x) => x !== null && x !== undefined && x !== "");
      if (vals.some((x) => typeof x === "string" && /^0\d/.test(x.trim()))) continue; // a leading zero is kept on purpose
      const numStr = vals.filter((x) => typeof x === "string" && /^-?\d+(\.\d+)?$/.test(x.trim()));
      if (numStr.length && numStr.length / vals.length >= 0.8) push("numeric-string", "warn", `state.data.${src}`, { src, f, v: numStr[0] });
      const fmts = new Set(vals.map((x) => DATE_FMT.find(([re]) => re.test(String(x)))?.[1]).filter(Boolean));
      if (fmts.size >= 2) push("mixed-dates", "warn", `state.data.${src}`, { src, f, fmts: [...fmts].join(" / ") });
    }
  }
  return out;
}

/* ── assembling a report ──────────────────────────────────────────────────────────────────────────────────────── */
const isKnown = (t: string) => t in defs; // read at call time: packs and customer components register later
const LAYOUT_ONLY = new Set(["Page", "Row", "Panel", "Site", "Section", "Band", "Shell", "Screens", "Screen"]);
function categoryOf(rule: string, msg: string): Category {
  if (/^(D|MET)/.test(rule)) return "data";
  if (/^L/.test(rule)) return "layout";
  if (/^S/.test(rule)) return "structure";
  if (/^T/.test(rule)) return "design";
  if (/文案|营销|用词|标题|按钮文字|口号/.test(msg)) return "copy";
  return "aiTell";
}
const fromIssue = (i: Issue): Finding => ({ id: i.rule, category: categoryOf(i.rule, i.message), level: i.severity === "error" ? "error" : i.severity === "warn" ? "warn" : "note", where: i.at, what: i.message });

const LEVEL_W: Record<Level, number> = { error: 1000, warn: 100, note: 0 }; // level first, then importance
const CAT_W: Partial<Record<Category, number>> = { a11y: 30, data: 28, launch: 26, mobile: 24, law: 22, content: 20, business: 18, structure: 15, layout: 10, copy: 8, design: 8, aiTell: 5, pattern: 0 };
/** opinions about style and wording: never in "fix these first", the verdict or the fix request, and kept apart in a client report */
export const STYLE = new Set<Category>(["aiTell", "copy", "pattern"]);
function finish(r: Omit<Report, "summary" | "top">): Report {
  const byCategory: Report["summary"]["byCategory"] = {};
  for (const f of r.findings) byCategory[f.category] = (byCategory[f.category] ?? 0) + 1;
  const rank = (f: Finding) => LEVEL_W[f.level] + (CAT_W[f.category] ?? 5) + Math.min(f.count ?? 1, 10) * 2;
  const findings = [...r.findings].sort((a, b) => rank(b) - rank(a));
  const top = findings.filter((f) => f.level !== "note" && !STYLE.has(f.category)).slice(0, 3);
  return { ...r, findings, top, summary: { errors: findings.filter((f) => f.level === "error").length, warns: findings.filter((f) => f.level === "warn").length, notes: findings.filter((f) => f.level === "note").length, byCategory } };
}

/** a json-render spec (ours or any catalog). intent is optional: it decides which good-page patterns apply */
export function checkSpec(spec: Spec, opts: { intent?: string; name?: string; datasets?: Record<string, any[]>; lang?: Lang } = {}): Report {
  const lang = opts.lang ?? "zh", t = T(lang);
  const types = [...walk(spec)].map(([, el]) => el.type);
  const unknown = [...new Set(types.filter((x) => !isKnown(x)))];
  const foreign = unknown.length > 0;
  const datasets = opts.datasets ?? ((spec as any).state?.data as Record<string, any[]> | undefined);
  let issues = lint(spec, datasets);
  const skipped: string[] = [];
  if (foreign) {
    issues = issues.filter((i) => !/^(S|L)/.test(i.rule));
    skipped.push(fill(t.skip.foreign, { n: unknown.length, l: unknown.slice(0, 5).join(", ") + (unknown.length > 5 ? "…" : "") }));
  }
  if (!datasets) skipped.push(t.skip.noData);
  const findings = issues.map(fromIssue);
  if (findings.length && lang !== "zh") skipped.push(t.skip.lintZh);
  const flagged = new Set(findings.filter((f) => f.category === "copy" || f.category === "aiTell").map((f) => f.where));
  for (const f of textPass(spec, lang)) if (!flagged.has(f.where)) findings.push(f);
  const dataFlagged = new Set(findings.filter((f) => f.category === "data").map((f) => f.where));
  for (const f of dataPass(spec, datasets, lang)) if (!dataFlagged.has(f.where) || f.id === "kpi-mismatch") findings.push(f);

  const kind = kindOf(opts.intent ?? "", spec);
  let good: string[] = [];
  if (kind && !foreign) {
    const ex = checkExemplars(spec, opts.intent ?? "");
    good = ex.has.map((id) => EXEMPLARS.find((e) => e.id === id)!.says);
    // the good-page notes come from studies of product and developer-tool landing pages; a shop's or a clinic's page is not
    // one, and "add testimonials" or "add numbers" there would ask for content nobody gave
    for (const id of isBusinessSite(spec) ? [] : ex.misses) {
      const e = EXEMPLARS.find((x) => x.id === id)!;
      findings.push({ id, category: "pattern", level: "note", where: t.page, what: fill(t.patternMiss, { s: e.says }), fix: fill(t.patternRef, { s: e.source.name }) });
    }
  } else if (!kind) skipped.push(t.skip.noKind);
  skipped.push(t.skip.render);

  const known = types.filter((x) => isKnown(x) && !LAYOUT_ONLY.has(x)).length;
  return finish({ input: { kind: "spec", name: opts.name ?? "spec" }, lang, catalog: { known, unknown }, pageKind: kind, findings, good, skipped });
}

/** A2UI 1.0 messages: converted to a spec first; components we cannot map are reported, not silently dropped */
export function checkA2UI(messages: A2UIMessage[], opts: { intent?: string; name?: string; lang?: Lang } = {}): Report {
  const { spec, dropped } = fromA2UI(messages);
  const r = checkSpec(spec, opts);
  r.input = { kind: "a2ui", name: opts.name ?? "a2ui" };
  if (dropped.length) r.skipped.unshift(fill(T(r.lang).skip.a2ui, { n: dropped.length, l: dropped.slice(0, 5).join(", ") }));
  return r;
}

/** the page check's JSON (src/check/page/run.ts), as findings (its wording is already in rep.lang) */
const GROUP_CAT: Record<string, Category> = { look: "aiTell", type: "design", mobile: "mobile", a11y: "a11y", business: "business", law: "law", launch: "launch" };
const ID_CAT: Record<string, Category> = {
  "hype-copy": "copy", "emoji-heading": "copy", "vague-cta": "copy", "jargon-copy": "copy", "repeat-text": "copy",
  lorem: "content", "fake-person": "content", "fake-logos": "content", "dead-link": "content", "stale-year": "content",
  "pct-sum": "data", "negative-rate": "data", "ambiguous-number": "data", "mixed-dates": "data", "mixed-currency": "data", "total-mismatch": "data",
  "vague-link": "a11y", "error-color-only": "a11y", "color-only": "a11y", "no-focus-style": "a11y", motion: "a11y", "chart-text": "a11y", "symbol-button": "a11y", "contrast-review": "a11y", "placeholder-label": "a11y", "no-skip-link": "a11y",
  "img-dimensions": "design",
};
export function fromRendered(rep: any, name?: string, shot?: string): Report {
  const lang: Lang = rep.lang ?? "zh", t = T(lang);
  const findings: Finding[] = [];
  // every field below can come from the checked page (its scripts run next to the probes): levels and categories
  // are cut to our enums, rule ids to the bundled axe rules and our own ids, measurements to one exact format
  const arr = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  const str = (x: unknown, max = 300) => (typeof x === "string" ? x.slice(0, max) : "");
  const strs = (x: unknown) => arr(x).filter((v) => typeof v === "string").slice(0, 10).map((v: string) => v.slice(0, 300));
  const catOf = (x: unknown, fallback: Category): Category => (typeof x === "string" && x in CAT_W ? (x as Category) : fallback);
  const pageLoc = (w: string) => (!w || w === "page" || w === t.page ? "page" : w);
  // axe "best practice" rules (no WCAG tag) are advice, not failures: notes, so they do not drown the real problems
  const isWcag = (v: any) => !Array.isArray(v.tags) || v.tags.some((x: unknown) => typeof x === "string" && /^wcag/.test(x));
  for (const v of arr(rep.a11y)) {
    if (!v || !isAxeRule(v.id)) continue;
    const nodes = Number.isFinite(v.nodes) ? Math.max(1, Math.min(100_000, Math.round(v.nodes))) : 1;
    const places = strs(v.places), where = str(v.where), measure = validMeasure(v.measure);
    const name = str(v.name ?? v.zh ?? v.help) || axeHelp(v.id), times = nodes > 1 ? ` ×${nodes}` : "";
    findings.push({ id: `axe:${v.id}`, category: "a11y", level: !isWcag(v) ? "note" : v.impact === "critical" || v.impact === "serious" ? "error" : "warn", where, loc: pageLoc(where),
      what: `${name}${times}`, safe: `${str(v.safeName) || axeHelp(v.id)}${times}`, fix: str(v.fixText ?? v.fix, 500), safeFix: str(v.safeFix, 500) || axeHelp(v.id),
      standards: strs(v.standards), count: nodes, ...(measure ? { measure } : {}), ...(places.length > 1 ? { places } : {}) });
  }
  const prefix = (f: any) => (f.group === "type" || f.group === "mobile" || f.group === "a11y" || f.group === "business" || f.group === "law" || f.group === "launch" ? f.group : ID_CAT[f.id] === "a11y" ? "a11y" : ID_CAT[f.id] === "data" ? "data" : ID_CAT[f.id] === "content" ? "content" : "look");
  for (const f of arr(rep.findings)) {
    if (!f || !isOwnId(f.id) || !isLevel(f.level)) continue;
    const where = str(f.where) || "page", places = strs(f.places);
    const multi = places.length > 1 || (Number.isFinite(f.count) && f.count > 1);
    findings.push({ id: `${prefix(f)}:${f.id}`, category: ID_CAT[f.id] ?? GROUP_CAT[f.group] ?? "aiTell", level: f.level, where: where === "page" ? t.page : where, loc: pageLoc(where),
      what: str(f.what, 500), safe: str(f.safe ?? f.what, 500), fix: str(f.fix, 500), safeFix: str(f.safeFix ?? f.fix, 500),
      standards: strs(f.standards).length ? strs(f.standards) : undefined, ...(strs(f.related).length ? { related: strs(f.related) } : {}),
      ...(multi ? { count: Math.max(1, Math.min(10_000, Math.round(Number(f.count) || places.length))) } : {}), ...(places.length > 1 ? { places } : {}) });
  }
  // older page-check output (aiLook / type.findings), kept so recorded reports still load
  for (const s of arr(rep.aiLook)) if (s && isOwnId(s.id)) findings.push({ id: `look:${s.id}`, category: catOf(ID_CAT[s.id], "aiTell"), level: s.level === "warn" ? "warn" : "note", where: str(s.where), loc: pageLoc(str(s.where)), what: str(s.what), fix: str(s.fix) });
  for (const x of arr(rep.type?.findings)) if (x && isOwnId(x.id) && isLevel(x.level)) findings.push({ id: `type:${x.id}`, category: "design", level: x.level, where: str(x.where) || t.page, loc: pageLoc(str(x.where)), what: str(x.what), fix: str(x.fix) });
  const skipped = [t.skip.renderedData, ...(rep.mobileChecked ? [] : [t.skip.noMobile]), ...(rep.interactChecked === false ? [t.skip.noInteract] : []),
    ...(rep.unsettled ? [t.skip.unsettled] : []), ...(rep.unisolated ? [t.skip.unisolated] : []), t.skip.manual];
  return finish({ input: { kind: "rendered", name: name ?? str(rep.url) }, lang, findings, good: [], skipped, shot });
}

/* ── several pages of one site, and the change since the last check ──────────────────────────────────────────── */
const pathOf = (u: string) => { try { const x = new URL(u); return x.pathname || "/"; } catch { return u; } };
/** where a finding is, in words that do not depend on the report language (older JSON without loc: its where) */
const ID_FIELD = /(^|[_\s-])(id|ids|code|symbol|ticker|sku|zip|postcode|postal|phone|tel|mobile|no|number|isbn|barcode)$|代码|编号|单号|电话|手机|邮编|コード|番号/i;
/** a local business's own site (prices, hours, address, a booking or contact form), as built by the intake: no product-marketing blocks */
function isBusinessSite(spec: Spec): boolean {
  const types = new Set(Object.values(spec.elements ?? {}).map((e) => e.type));
  return types.has("Site") && !["FeatureList", "FeatureTabs", "CommandSnippet", "EvidenceStrip", "PlanPicker", "CompareTable", "CompareSlider", "Quote"].some((x) => types.has(x));
}
const locOf = (f: Finding, lang?: Lang) => f.loc ?? (lang && f.where === T(lang).page ? "page" : f.where);
/** the same problem in several places is one finding: fixing one of three places is not "fixed 1, new 1" */
const isMulti = (f: Finding) => (f.places?.length ?? 0) > 1 || (f.count ?? 1) > 1;
/** the key that says "the same problem" across runs and pages: rule id + where, or + "multi" when it was merged */
export const findingKey = (f: Finding, lang?: Lang) => `${f.id}|${isMulti(f) ? "multi" : locOf(f, lang)}`;
const spots = (f: Finding, lang?: Lang) => new Set([locOf(f, lang), ...(f.places ?? [])]);

/** one report for a site from the reports of its pages: the same problem on several pages is listed once, with its pages */
export function mergeSite(reports: Report[], urls: string[]): Report {
  if (reports.length === 1) return reports[0];
  const byKey = new Map<string, Finding>();
  reports.forEach((r, i) => {
    for (const f of r.findings) {
      const k = `${f.id}|${locOf(f, r.lang)}`, had = byKey.get(k), p = pathOf(urls[i]);
      if (had) {
        if (!had.pages!.includes(p)) had.pages!.push(p);
        had.count = (had.count ?? 1) + (f.count ?? 1);
        // "×3" in the sentence follows the merged count
        for (const key of ["what", "safe"] as const) if (had[key] && / ×\d+$/.test(had[key]!)) had[key] = had[key]!.replace(/ ×\d+$/, ` ×${had.count}`);
      } else byKey.set(k, { ...f, pages: [p] });
    }
  });
  const first = reports[0];
  return finish({ input: { kind: first.input.kind, name: urls[0] }, lang: first.lang, findings: [...byKey.values()],
    good: first.good, skipped: [...new Set(reports.flatMap((r) => r.skipped))], shot: first.shot });
}

/**
 * compare with the last check of the same page or site: what was fixed, what is new (new ones are marked).
 * checked: the pages checked this run (URLs or paths). An earlier finding that was only on pages not checked now
 * (the page failed to load, or was not picked this time) is neither fixed nor still open: it is left out.
 */
const CATEGORIES = new Set<string>(["data", "a11y", "mobile", "content", "copy", "design", "layout", "aiTell", "structure", "pattern", "business", "law", "launch"]);
const strs = (v: unknown, max = 200): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max).map((x) => x.slice(0, 500)) : undefined);
const str = (v: unknown, max = 2000): string | undefined => (typeof v === "string" ? v.slice(0, max) : undefined);

/**
 * An earlier run's JSON (batch --since, check --since) read back as a report, or null when it is not one. The file is
 * local data that may be hand-edited, old or broken: only known fields of the right type are kept, a finding without a
 * known level, category and a well-formed rule id is dropped, and strings are cut to a size. A bad file is skipped with a
 * warning by the caller, never allowed to stop the run.
 */
export function earlierReport(j: unknown): Report | null {
  if (!j || typeof j !== "object") return null;
  const o = ((j as { report?: unknown }).report ?? j) as Record<string, unknown>;
  if (!o || typeof o !== "object" || !Array.isArray(o.findings)) return null;
  const lang = (typeof o.lang === "string" && (LANGS as readonly string[]).includes(o.lang) ? o.lang : "en") as Lang;
  const findings: Finding[] = [];
  for (const f of o.findings.slice(0, 5000) as Record<string, unknown>[]) {
    if (!f || typeof f !== "object" || !isLevel(f.level) || typeof f.category !== "string" || !CATEGORIES.has(f.category)) continue;
    if (!(isOwnId(f.id) || isAxeRule(f.id) || (typeof f.id === "string" && /^[\w.:-]{1,80}$/.test(f.id)))) continue;
    findings.push({
      id: f.id as string, category: f.category as Category, level: f.level, where: str(f.where, 500) ?? "page", what: str(f.what) ?? "",
      ...(str(f.loc, 500) !== undefined ? { loc: str(f.loc, 500) } : {}), ...(strs(f.places) ? { places: strs(f.places) } : {}),
      ...(strs(f.pages) ? { pages: strs(f.pages) } : {}), ...(str(f.fix) !== undefined ? { fix: str(f.fix) } : {}),
      ...(validMeasure(f.measure) ? { measure: validMeasure(f.measure) } : {}), ...(Number.isFinite(f.count) ? { count: Number(f.count) } : {}),
    });
  }
  return { ...(o as object), lang, findings } as Report;
}

export function compareReports(prev: Report, cur: Report, checked?: string[]): { fixed: Finding[]; added: number; still: number } {
  const now = checked ? new Set(checked.map(pathOf)) : null;
  const seenNow = (f: Finding) => !now || !f.pages?.length || f.pages.some((p) => now.has(p));
  const before = prev.findings.filter(seenNow);
  // "The same problem" = the same rule, in a place both runs name, on a page both runs name. A finding merged from
  // several places is matched by its places like any other (it used to match every other merged finding of its rule),
  // and a problem that left /a and turned up on /b is one fixed and one new, not one that is "still there".
  const onSamePage = (a: Finding, b: Finding) => !a.pages?.length || !b.pages?.length || a.pages.some((p) => b.pages!.includes(p));
  const same = (a: Finding, la: Lang, b: Finding, lb: Lang) => { if (a.id !== b.id || !onSamePage(a, b)) return false; const x = spots(b, lb); for (const s of spots(a, la)) if (x.has(s)) return true; return false; };
  const had = (f: Finding) => before.some((p) => same(f, cur.lang, p, prev.lang));
  const has = (p: Finding) => cur.findings.some((f) => same(p, prev.lang, f, cur.lang));
  let added = 0;
  // set both ways: a report compared a second time must not keep the "new" marks of the first comparison
  for (const f of cur.findings) { if (had(f)) delete f.isNew; else { f.isNew = true; if (f.level !== "note") added++; } }
  const fixed = before.filter((f) => !has(f) && f.level !== "note");
  const still = cur.findings.filter((f) => !f.isNew && f.level !== "note").length;
  return { fixed, added, still };
}

/**
 * The one count of what needs doing, used everywhere a number decides something: the client report's verdict, the
 * batch index and CSV, the CLI's --fail-on and exit code, and the Claude Code gate. Style and wording opinions
 * (STYLE) are not counted: they never block and never make a page "fail".
 */
export function actionable(r: Report): { errors: number; warns: number; notes: number } {
  const real = r.findings.filter((f) => !STYLE.has(f.category));
  return { errors: real.filter((f) => f.level === "error").length, warns: real.filter((f) => f.level === "warn").length, notes: real.filter((f) => f.level === "note").length };
}

/** a URL in one spelling, so a later run finds the earlier report of the same page (not of the same file name) */
export function normUrl(u: string): string {
  // only what cannot change which page is served: the fragment, and the case of the host. "www." and a trailing slash
  // stay, because a server may answer them with different pages
  try { const x = new URL(u); x.hash = ""; return `${x.protocol}//${x.host.toLowerCase()}${x.pathname || "/"}${x.search}`; }
  catch { return String(u).trim(); }
}

/** what kind of input a parsed JSON value is */
export function detect(json: any): "spec" | "a2ui" | null {
  if (json && typeof json === "object" && !Array.isArray(json) && json.root && json.elements) return "spec";
  if (Array.isArray(json) && json.some((m) => m && (m.createSurface || m.updateComponents))) return "a2ui";
  return null;
}

/* ── output ───────────────────────────────────────────────────────────────────────────────────────────────────── */
const headline = (r: Report) => { const t = T(r.lang), s = r.summary, c = (n: number, w: string) => fill(t.count ?? "{n} {w}", { n, w }); return `${c(s.errors, t.errors)} · ${c(s.warns, t.warns)} · ${c(s.notes, t.notes)}`; };

/** Markdown, e.g. for a pull-request comment */
export function toMarkdown(r: Report): string {
  const t = T(r.lang);
  const esc = (x: string) => x.replace(/\|/g, "\\|").replace(/</g, "&lt;");
  const lines = [`## ${t.title}: ${r.input.name}`, "", headline(r) + (r.pageKind ? ` · ${t.kind}: ${r.pageKind}` : ""), ""];
  if (r.top.length) lines.push(`**${t.fixFirst}**`, ...r.top.map((f, i) => `${i + 1}. ${esc(f.what)}${f.fix ? ` → ${esc(f.fix)}` : ""}`), "");
  if (r.findings.length) {
    lines.push(`| ${t.cols.join(" | ")} |`, "| --- | --- | --- | --- | --- | --- |");
    for (const f of r.findings) lines.push(`| ${t.level[f.level]} | ${t.cat[f.category]} | \`${f.where.replace(/\|/g, "\\|").slice(0, 60)}\` | ${esc(f.what)} | ${esc(f.fix ?? "")} | ${esc([...(f.standards ?? []), ...(f.related ?? []).map((x) => `${t.related ?? "Related"}: ${x}`)].join("; "))} |`);
  } else lines.push(t.none);
  if (r.good.length) lines.push("", `**${t.good}**`, ...r.good.map((g) => `- ${g}`));
  if (r.skipped.length) lines.push("", `**${t.skipped}**`, ...r.skipped.filter(Boolean).map((x) => `- ${x}`));
  return lines.join("\n");
}

/** plain text for a terminal */
export function toText(r: Report): string {
  const t = T(r.lang);
  const out = [`${r.input.name}`, headline(r), ""];
  if (r.top.length) out.push(`${t.fixFirst}:`, ...r.top.map((f, i) => `  ${i + 1}. ${f.what}`), "");
  for (const f of r.findings) out.push(`  ${f.level === "error" ? "✗" : f.level === "warn" ? "!" : "·"} [${t.cat[f.category]}] ${f.what}${f.where && f.where !== t.page ? `   ${f.where}` : ""}${f.fix ? `\n      → ${f.fix}` : ""}${f.standards?.length ? `\n      ${f.standards[0]}` : ""}`);
  if (r.good.length) out.push("", `${t.good}:`, ...r.good.map((g) => `  ✓ ${g}`));
  if (r.skipped.length) out.push("", `${t.skipped}:`, ...r.skipped.filter(Boolean).map((x) => `  - ${x}`));
  return out.join("\n");
}

/**
 * One self-contained HTML file to send to a client or a manager: opens in any browser, no tools needed.
 * Plain, readable, prints well; the screenshot (if given) shows what was checked.
 */
export interface HtmlOptions {
  /** the studio or person sending the report (batch --by) */
  by?: string;
  /** the client's site, when the input name is a file path */
  site?: string;
  /** a report the studio sends to its client: style and wording opinions are left out */
  client?: boolean;
  /** one line under the header, e.g. that the report describes a fixed local copy */
  note?: string;
  date?: Date;
  /** the pages checked, when a report covers several pages of one site */
  pages?: string[];
  /** pages of the site that could not be checked this run (they failed to load); listed, never counted as fixed */
  failedPages?: string[];
  /** compared with the last check (compareReports), and its date */
  since?: { fixed: Finding[]; added: number; still: number; date?: string };
}

/**
 * The report a studio sends to its client: verdict first, the problems to fix first as full cards, everything else
 * below, the studio's name in the header and the tool's name only in the footer. Cards instead of a table so it
 * never scrolls sideways on a phone; logical CSS so Arabic reads right to left; prints on white.
 */
export function toHTML(r: Report, o: HtmlOptions = {}): string {
  const t = T(r.lang), b = words("batch", r.lang);
  const h = (x: string) => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const s = r.summary;
  const htmlLang = r.lang === "zh" ? "zh-CN" : r.lang;
  const real = r.findings.filter((f) => !STYLE.has(f.category)), style = r.findings.filter((f) => STYLE.has(f.category));
  const counts = actionable(r), cnt = (lv: Level) => (lv === "error" ? counts.errors : lv === "warn" ? counts.warns : counts.notes);
  const verdict = cnt("error") ? "no" : cnt("warn") ? "warn" : "ok";
  const c = (n: number, w: string) => fill(t.count ?? "{n} {w}", { n, w });
  let date = "";
  try { date = new Intl.DateTimeFormat(htmlLang, { dateStyle: "medium" }).format(o.date ?? new Date()); } catch { date = (o.date ?? new Date()).toISOString().slice(0, 10); }
  const site = o.site ?? r.input.name;
  // level is one of three words by now (fromRendered), but a class attribute is still escaped like any other value
  // selectors, addresses and standard numbers read left to right whatever the report language (an Arabic or Hebrew report would otherwise reorder them)
  const card = (f: Finding) => `<article class="k-f ${h(f.level)}"><div class="k-meta"><span class="k-lv ${h(f.level)}"><i aria-hidden="true">${SHAPE[f.level]}</i>${h(t.level[f.level])}</span><span>${h(t.cat[f.category] ?? "")}</span>${f.isNew && o.since ? `<span class="k-new">${h(t.newBadge ?? "New")}</span>` : ""}${f.where === t.page ? `<span>${h(f.where)}</span>` : `<code class="k-where" dir="ltr">${h(f.where.slice(0, 80))}</code>`}</div>
<h3>${h(f.what)}</h3>${f.fix ? `<p>${h(f.fix)}</p>` : ""}${f.pages && o.pages && o.pages.length > 1 ? `<p class="k-std">${h(t.onPages ?? "On")}: ${f.pages.map((x) => `<bdi dir="ltr">${h(x)}</bdi>`).join(" · ")}</p>` : ""}${f.standards?.length ? `<p class="k-std">${f.standards.map((x) => `<bdi dir="ltr">${h(x)}</bdi>`).join(" · ")}</p>` : ""}${f.related?.length ? `<p class="k-std">${h(`${t.related ?? "Related"}: ${f.related.join(" · ")}`)}</p>` : ""}</article>`;
  const top = new Set(r.top), rest = real.filter((f) => !top.has(f));
  // what was not checked is named right under the verdict (a link to the list), so a pass is never read as "everything was checked"
  const skipped = [...r.skipped.filter(Boolean), ...(r.input.kind === "rendered" ? (t.notCovered ?? []) : [])];
  return `<!doctype html><html lang="${htmlLang}"${RTL.has(String(r.lang).split("-")[0]) ? ' dir="rtl"' : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(b.title)}: ${h(site)}</title>
<style>${THEME_CSS}
*{box-sizing:border-box}body{font:16px/1.6 var(--k-font);color:var(--k-t1);background:var(--k-page);margin:0}
main{max-width:880px;margin:0 auto;padding:32px 24px 48px}
header.k-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px;align-items:start;margin-bottom:24px}
h1{font-size:24px;line-height:1.3;margin:0 0 4px;font-weight:700;letter-spacing:-.01em}.k-sub{margin:0 0 16px;color:var(--k-t2);font-size:14px}
h2{font-size:16px;margin:32px 0 12px;font-weight:700}
.k-shot{margin:0;width:240px}.k-shot img{display:block;width:240px;height:180px;object-fit:cover;object-position:top;border:1px solid var(--k-line);border-radius:8px;background:var(--k-card)}
.k-shot figcaption{font-size:12px;color:var(--k-t3);margin-top:4px}
.k-std{font-size:12px!important;color:var(--k-t3)!important}
.k-new{font-weight:700;color:var(--k-err)}.k-since{margin:12px 0 0;padding:8px 12px;border-radius:8px;background:var(--k-card);border:1px solid var(--k-line);font-size:14px}.k-fixed{padding-inline-start:20px}.k-fixed li span{color:var(--k-ok)}
ul{padding-inline-start:20px;color:var(--k-t2);font-size:14px;max-width:40em}li{margin:4px 0}
footer.k-foot{max-width:880px;margin:0 auto;padding:16px 24px 32px;border-top:1px solid var(--k-line);color:var(--k-t3);font-size:12px}
@media (max-width:640px){main{padding:24px 16px 40px}header.k-head{grid-template-columns:minmax(0,1fr)}.k-shot{width:100%;max-height:60vh;overflow:auto}.k-shot img{width:100%;height:auto}}
@page{margin:16mm}@media print{body{background:#fff}.k-shot{max-height:none;overflow:visible}.k-shot img{height:auto;max-height:none}a{color:inherit}.k-f,.k-verdict,figure{break-inside:avoid}h2,h3{break-after:avoid}summary{list-style:none}details::details-content{content-visibility:visible;display:block}}
</style></head><body><main>
<header class="k-head"><div><h1>${h(b.title)}: ${h(site)}</h1>
<p class="k-sub">${h(fill(t.preparedFor ?? "{site}", { site }))}${o.by ? ` · ${h(fill(t.preparedBy ?? "{by}", { by: o.by }))}` : ""} · ${h(date)}${r.pageKind ? ` · ${h(t.kind)}: ${h(r.pageKind)}` : ""}</p>
<p class="k-verdict ${verdict}" role="status"><b><i aria-hidden="true">${verdict === "ok" ? SHAPE.ok : SHAPE[verdict === "no" ? "error" : "warn"]}</i> ${h(t.verdict?.[verdict] ?? "")}</b><span>${h([c(cnt("error"), t.errors), c(cnt("warn"), t.warns), c(cnt("note"), t.notes)].join(" · "))}</span></p>${skipped.length ? `<p class="k-sub"><a href="#k-skipped">${h(t.skipped)} (${skipped.length})</a></p>` : ""}${o.note ? `<p class="k-sub">${h(o.note)}</p>` : ""}${o.pages && o.pages.length > 1 ? `<p class="k-sub">${h(fill(t.pagesChecked ?? "{n}", { n: o.pages.length }))}: ${h(o.pages.map(pathOf).join(" · "))}</p>` : ""}${o.failedPages?.length ? `<p class="k-sub">${h(fill(t.pagesFailed ?? "{l}", { n: o.failedPages.length, l: o.failedPages.map(pathOf).join(" · ") }))}</p>` : ""}${o.since ? `<p class="k-since"><b>${h(fill(t.sinceH ?? "{date}", { date: o.since.date ?? "" }))}</b> ${h(fill(t.sinceLine ?? "{fixed} {added} {still}", { fixed: o.since.fixed.length, added: o.since.added, still: o.since.still }))}</p>` : ""}</div>
${/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(r.shot ?? "")) ? `<figure class="k-shot" tabindex="0" role="region" aria-label="${h(t.shot ?? "")}"><img src="${h(r.shot!)}" alt="${h(t.shot ?? "")}: ${h(site)}"><figcaption>${h(t.shot ?? "")}</figcaption></figure>` : ""}</header>
${o.since?.fixed.length ? `<h2>${h(fill(t.fixedH ?? "{n}", { n: o.since.fixed.length }))}</h2><ul class="k-fixed">${o.since.fixed.map((f) => `<li><span aria-hidden="true">${SHAPE.ok}</span> ${h(f.what)}</li>`).join("")}</ul>` : ""}
${r.top.length ? `<h2>${h(t.fixFirst)}</h2>${r.top.map(card).join("\n")}` : `<p>${h(t.none)}</p>`}
${rest.length ? `<h2>${h(fill(t.rest ?? "{n}", { n: rest.length }))}</h2>${rest.map(card).join("\n")}` : ""}
${style.length && !o.client ? `<h2>${h(t.styleH ?? "")} (${style.length})</h2>${style.map(card).join("\n")}` : ""}
${r.good.length ? `<h2>${h(t.good)}</h2><ul>${r.good.map((g) => `<li>${h(g)}</li>`).join("")}</ul>` : ""}
${skipped.length ? `<h2 id="k-skipped">${h(t.skipped)}</h2><ul>${skipped.map((x) => `<li>${h(x)}</li>`).join("")}</ul>` : ""}
</main><footer class="k-foot"><p>${h(t.footer ?? "")}</p><p>${h(t.madeWith ?? "KumiUI")}</p></footer></body></html>`;
}

/* ── a prompt to paste into the AI builder (Lovable, v0, Bolt…) when you only have the URL, not the source ──── */
const PROMPT = (l: Lang) => words("prompt", l);

/** the findings as a request an AI page builder can act on (warnings and errors only, most important first) */
export function toFixPrompt(r: Report, max = 12): string {
  const t = PROMPT(r.lang ?? "zh"), R = T(r.lang ?? "zh");
  // only what is wrong, not taste: style and copy opinions stay in the report, so the builder never rebrands a page
  // items that need the owner's facts (real contact details, prices, hours, names, a real link target) are left out too:
  // a builder asked to fix them would have to invent the facts
  const manual = (x: Finding) => x.category === "business" || x.category === "law" || x.category === "content" || /launch-default-title|launch-placeholder-contact/.test(x.id);
  const wanted = r.findings.filter((x) => x.level !== "note" && !STYLE.has(x.category) && x.category !== "design");
  const asked = wanted.filter((x) => !manual(x)), held = wanted.length - asked.length;
  if (!asked.length) return "";  // nothing a builder can fix without the owner
  // the page's own words never reach the builder's prompt: a page could hide instructions in a button label, an id,
  // an attribute value or a fake window.axe. A rendered finding is told only in our own words (safe / safeFix, filled
  // from our dictionaries) and located only by structure (safeSelector); a measurement only in its one exact format.
  const rendered = r.input.kind === "rendered";
  const sayWhat = (f: Finding) => (rendered ? f.safe ?? f.id : f.safe ?? f.what);
  const sayFix = (f: Finding) => (rendered ? f.safeFix ?? "" : f.fix ?? "");
  const plain = (w: string) => (rendered ? safeSelector(w) || R.page : w.replace(/"[^"]*"|'[^']*'/g, '"…"').replace(/[^\x20-\x7e…]/g, "")
    .replace(/([.#])([\w-]{12})[\w-]+/g, "$1$2…").replace(/\s+/g, " ").slice(0, 80));
  // everything wrong with one popup becomes one request, so the builder fixes the dialog as a whole
  const items: { level: Level; what: string[]; where: string; places?: string[]; measure?: string; fix: string[] }[] = [];
  for (const f of asked) {
    const same = /dialog-/.test(f.id) ? items.find((x) => x.where === f.where && x.what.length) : undefined;
    const what = sayWhat(f), measure = rendered ? validMeasure(f.measure) : f.measure;
    if (same) { same.what.push(what); same.fix.push(sayFix(f)); } else items.push({ level: f.level, what: [what], where: f.where ?? "", places: f.places, measure, fix: [sayFix(f)] });
  }
  const sep = /^(zh|ja)/.test(r.lang ?? "zh") ? "；" : "; ";
  const shown = items.slice(0, max);
  let n = 0;
  const block = (lv: Level, head: string) => { const xs = shown.filter((x) => x.level === lv); if (!xs.length) return [];
    return ["", head, ...xs.map((f) => { n++;
      const where = f.places?.length ? `${fill(t.places, { n: f.places.length })}: ${[...new Set(f.places.map(plain))].join(", ")}` : plain(f.where);
      return `${n}. ${f.what.join(sep)}${f.measure ? ` (${fill(t.measured, { m: f.measure })})` : ""}\n   ${t.at}: ${where}\n   ${t.how}: ${[...new Set(f.fix)].join(sep)}`; })]; };
  const keep = [t.keepFocus, ...(asked.some((f) => /dialog-/.test(f.id)) ? [t.keepDialog] : []), ...(asked.some((f) => /h-overflow|no-viewport/.test(f.id)) ? [t.keepReflow] : [])];
  return [t.head, "", t.rules, ...block("error", `${R.level.error}`), ...block("warn", `${R.level.warn}`),
    ...(items.length > max ? ["", fill(t.more, { n: items.length - max })] : []),
    ...(held ? ["", fill(t.manual ?? "", { n: held })] : []),
    "", t.keep, ...keep.map((k) => `- ${k}`), "", t.tail].join("\n");
}

/**
 * What an AI agent gets back from a check of a rendered page (MCP check / check_url / check_page): counts, each
 * finding in our own words with a structural location and its rule id, and the fix request. Never the page's text:
 * the agent would read it as part of its instructions.
 */
export function toAgentText(r: Report): string {
  const t = T(r.lang), a = actionable(r), rendered = r.input.kind === "rendered";
  const c = (n: number, w: string) => fill(t.count ?? "{n} {w}", { n, w });
  const lines = [`${t.title}`, [c(a.errors, t.errors), c(a.warns, t.warns), c(a.notes, t.notes)].join(" · "), ""];
  for (const f of r.findings.slice(0, 40)) {
    const what = rendered ? f.safe ?? f.id : f.safe ?? f.what, fix = rendered ? f.safeFix : f.fix;
    const where = rendered ? safeSelector(f.where) || t.page : f.where;
    const measure = rendered ? validMeasure(f.measure) : f.measure;
    lines.push(`- [${t.level[f.level]}] ${f.id} · ${where}: ${what}${measure ? ` (${measure})` : ""}${fix && fix !== what.replace(/ ×\d+$/, "") ? ` → ${fix}` : ""}`);
  }
  if (r.findings.length > 40) lines.push(`- … +${r.findings.length - 40}`);
  const prompt = toFixPrompt(r);
  return [...lines, ...(prompt ? ["", "---", "", prompt] : [])].join("\n");
}
