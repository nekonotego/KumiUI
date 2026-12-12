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

/**
 * What the gate can do today, in the persona study's vocabulary (examples/personas/personas.json "_needs").
 * Keep this honest: the study counts a need as met only when it is listed here.
 */
// "no-cli" is not listed: the web page exists (GateView), but someone still has to host it before non-terminal users can open it
export const CAPABILITIES = ["report-zh", "report-en", "report-ja", "ci", "foreign-spec", "a2ui", "priority", "mobile", "standards", "share", "data", "placeholder", "forms", "autofix"];

export type Lang = "zh" | "en" | "ja";
export type Category = "data" | "a11y" | "mobile" | "content" | "copy" | "design" | "layout" | "aiTell" | "structure" | "pattern" | "business" | "law" | "launch";
export type Level = "error" | "warn" | "note";
export interface Finding {
  id: string;
  category: Category;
  level: Level;
  /** element key, CSS selector or the whole page */
  where: string;
  what: string;
  fix?: string;
  /** WCAG 2.2 / EN 301 549 / JIS X 8341-3 clauses, when the finding is an accessibility failure */
  standards?: string[];
  /** how many places on the page (axe nodes) */
  count?: number;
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
const T = {
  zh: {
    errors: "个错误", warns: "个警告", notes: "个提示", kind: "页面类型", none: "没有发现问题。", all: "全部问题", fixFirst: "先修这几条", good: "已经做对的", skipped: "这次没有检查的",
    level: { error: "错误", warn: "警告", note: "提示" }, cols: ["级别", "类别", "位置", "问题", "怎么改", "标准"], page: "整页", title: "组UI 检查",
    cat: { data: "数据", a11y: "无障碍", mobile: "手机", content: "占位内容", copy: "文案", design: "排版", layout: "布局", aiTell: "AI 味", structure: "结构", pattern: "好页面样本", business: "顾客要找的信息", law: "法规", launch: "上线前完整性" },
    skip: {
      foreign: (n: number, l: string) => `结构和布局规则：页面用了 ${n} 种目录外组件（${l}），只做通用的文字、数据和无障碍属性检查`,
      noData: "数据检查：页面里没有数据（state.data），数字无法核对",
      noKind: "好页面样本：看不出是哪类页面（列表、周报、看板、官网、分步），没有对照",
      render: "渲染后的检查（对比度、字号、手机宽度）：需要把页面渲染出来，用网址检查跑",
      a2ui: (n: number, l: string) => `A2UI 转换时有 ${n} 个组件无法对应：${l}`,
      renderedData: "数据口径：渲染后的页面看不到数据来源，只核对了页面上能看到的数字（合计、占比、日期、币种）",
      renderedPattern: "好页面样本：需要页面结构，网址检查只看得到渲染结果",
      noMobile: "手机宽度：这次没有检查",
      lintZh: "",
      manual: "读屏软件的真实朗读：已经实际按过 Tab、打开过菜单和弹窗、按过 Esc，但读屏念出来是否通顺仍需真人试",
      noInteract: "键盘和弹窗的实际操作：这次没有做",
    },
    patternMiss: (s: string) => `好页面通常这样做，这页还没有：${s}`, patternRef: (s: string) => `参照：${s}`,
  },
  en: {
    errors: "errors", warns: "warnings", notes: "notes", kind: "page type", none: "No problems found.", all: "All findings", fixFirst: "Fix these first", good: "Already right", skipped: "Not checked this time",
    level: { error: "Error", warn: "Warning", note: "Note" }, cols: ["Level", "Category", "Where", "Problem", "How to fix", "Standard"], page: "whole page", title: "KumiUI check",
    cat: { data: "Data", a11y: "Accessibility", mobile: "Phone", content: "Placeholder", copy: "Copy", design: "Typography", layout: "Layout", aiTell: "AI look", structure: "Structure", pattern: "Good-page pattern", business: "What customers look for", law: "Law", launch: "Launch readiness" },
    skip: {
      foreign: (n: number, l: string) => `Structure and layout rules: the page uses ${n} components outside our catalog (${l}); only the generic text, data and accessibility-attribute checks ran`,
      noData: "Data: the page carries no data (state.data), so numbers could not be verified",
      noKind: "Good-page patterns: could not tell the page type (list, weekly report, dashboard, landing page, steps)",
      render: "Rendered checks (contrast, font sizes, phone width): render the page and run the URL check",
      a2ui: (n: number, l: string) => `${n} A2UI components could not be mapped: ${l}`,
      renderedData: "Data definitions: a rendered page does not show where numbers come from; only visible numbers were checked (totals, shares, dates, currencies)",
      renderedPattern: "Good-page patterns: need the page structure; a URL check only sees the rendered result",
      noMobile: "Phone width: not checked this time",
      lintZh: "Rules specific to KumiUI components report in Chinese for now",
      manual: "Real screen-reader output: the check pressed Tab, opened menus and dialogs and pressed Esc, but whether it reads well still needs a person",
      noInteract: "Keyboard and dialog operation: not done this time",
    },
    patternMiss: (s: string) => `Good pages usually do this; this one does not yet: ${s}`, patternRef: (s: string) => `Reference: ${s}`,
  },
  ja: {
    errors: "件のエラー", warns: "件の警告", notes: "件のヒント", kind: "ページの種類", none: "問題は見つかりませんでした。", all: "すべての問題", fixFirst: "まず直すもの", good: "できていること", skipped: "今回チェックしていないもの",
    level: { error: "エラー", warn: "警告", note: "ヒント" }, cols: ["レベル", "分類", "場所", "問題", "直し方", "規格"], page: "ページ全体", title: "組UI チェック",
    cat: { data: "データ", a11y: "アクセシビリティ", mobile: "スマホ", content: "ダミー内容", copy: "文言", design: "文字組み", layout: "レイアウト", aiTell: "AIっぽさ", structure: "構造", pattern: "良いページの型", business: "お客様が探す情報", law: "法令", launch: "公開前チェック" },
    skip: {
      foreign: (n: number, l: string) => `構造・レイアウトのルール：カタログ外のコンポーネントが ${n} 種類（${l}）あるため、汎用の文言・データ・属性チェックのみ実施`,
      noData: "データ：ページにデータ（state.data）がなく、数字を照合できない",
      noKind: "良いページの型：ページの種類（一覧、週報、ダッシュボード、LP、ステップ）が判別できない",
      render: "描画後のチェック（コントラスト、文字サイズ、スマホ幅）：ページを描画して URL チェックを実行",
      a2ui: (n: number, l: string) => `A2UI の変換で対応できないコンポーネントが ${n} 個：${l}`,
      renderedData: "データの定義：描画後のページでは出所が見えないため、画面上の数字（合計、割合、日付、通貨）だけを確認",
      renderedPattern: "良いページの型：ページ構造が必要。URL チェックでは描画結果しか見えない",
      noMobile: "スマホ幅：今回はチェックしていない",
      lintZh: "組UI 固有コンポーネントのルールは現在中国語のみ",
      manual: "実際の読み上げ：Tab 移動・メニューとダイアログの開閉・Esc は実際に操作して確認済み。読み上げの自然さは人が試すこと",
      noInteract: "キーボードとダイアログの実操作：今回は行っていない",
    },
    patternMiss: (s: string) => `良いページはこうしているが、このページはまだ：${s}`, patternRef: (s: string) => `参考：${s}`,
  },
} as const;

/* ── spec checks that do not depend on the component catalog ──────────────────────────────────────────────────── */
const EMOJI = /[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}]/u;
const TITLE_KEY = /^(title|heading|headline|label|name|cta|subtitle|eyebrow)$/i;
const VAGUE_CTA = /^(get started|learn more|click here|submit|开始使用|了解更多|立即体验|点击这里|提交|はじめる|詳しく)$/i;
const TX: Record<string, Record<Lang, [string, string]>> = {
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
const tx = (lang: Lang, id: string, a: Record<string, unknown>): [string, string] => TX[id][lang].map((s) => s.replace(/\{(\w+)\}/g, (_, k) => String(a[k] ?? ""))) as [string, string];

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
      const vals = rows.map((r) => r[f]).filter((x) => x !== null && x !== undefined && x !== "");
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
const CAT_W: Partial<Record<Category, number>> = { law: 32, a11y: 30, data: 28, business: 26, launch: 24, mobile: 24, content: 20, structure: 15, layout: 10, copy: 8, design: 8, aiTell: 5, pattern: 0 };
function finish(r: Omit<Report, "summary" | "top">): Report {
  const byCategory: Report["summary"]["byCategory"] = {};
  for (const f of r.findings) byCategory[f.category] = (byCategory[f.category] ?? 0) + 1;
  const rank = (f: Finding) => LEVEL_W[f.level] + (CAT_W[f.category] ?? 5) + Math.min(f.count ?? 1, 10) * 2;
  const findings = [...r.findings].sort((a, b) => rank(b) - rank(a));
  const top = findings.filter((f) => f.level !== "note").slice(0, 3);
  return { ...r, findings, top, summary: { errors: findings.filter((f) => f.level === "error").length, warns: findings.filter((f) => f.level === "warn").length, notes: findings.filter((f) => f.level === "note").length, byCategory } };
}

/** a json-render spec (ours or any catalog). intent is optional: it decides which good-page patterns apply */
export function checkSpec(spec: Spec, opts: { intent?: string; name?: string; datasets?: Record<string, any[]>; lang?: Lang } = {}): Report {
  const lang = opts.lang ?? "zh", t = T[lang];
  const types = [...walk(spec)].map(([, el]) => el.type);
  const unknown = [...new Set(types.filter((x) => !isKnown(x)))];
  const foreign = unknown.length > 0;
  const datasets = opts.datasets ?? ((spec as any).state?.data as Record<string, any[]> | undefined);
  let issues = lint(spec, datasets);
  const skipped: string[] = [];
  if (foreign) {
    issues = issues.filter((i) => !/^(S|L)/.test(i.rule));
    skipped.push(t.skip.foreign(unknown.length, unknown.slice(0, 5).join(", ") + (unknown.length > 5 ? "…" : "")));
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
    for (const id of ex.misses) {
      const e = EXEMPLARS.find((x) => x.id === id)!;
      findings.push({ id, category: "pattern", level: "note", where: t.page, what: t.patternMiss(e.says), fix: t.patternRef(e.source.name) });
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
  if (dropped.length) r.skipped.unshift(T[r.lang].skip.a2ui(dropped.length, dropped.slice(0, 5).join(", ")));
  return r;
}

/** the page check's JSON (src/check/page/run.ts), as findings (its wording is already in rep.lang) */
const GROUP_CAT: Record<string, Category> = { look: "aiTell", type: "design", mobile: "mobile", a11y: "a11y", business: "business", law: "law", launch: "launch" };
const ID_CAT: Record<string, Category> = {
  "hype-copy": "copy", "emoji-heading": "copy", "vague-cta": "copy",
  lorem: "content", "fake-person": "content", "fake-logos": "content", "dead-link": "content", "stale-year": "content",
  "pct-sum": "data", "negative-rate": "data", "ambiguous-number": "data", "mixed-dates": "data", "mixed-currency": "data", "total-mismatch": "data",
  "vague-link": "a11y", "error-color-only": "a11y", "color-only": "a11y", "no-focus-style": "a11y", motion: "a11y", "chart-text": "a11y", "symbol-button": "a11y", "contrast-review": "a11y", "placeholder-label": "a11y", "no-skip-link": "a11y",
  "img-dimensions": "design",
};
export function fromRendered(rep: any, name?: string, shot?: string): Report {
  const lang: Lang = rep.lang ?? "zh", t = T[lang];
  const findings: Finding[] = [];
  // axe "best practice" rules (no WCAG tag) are advice, not failures: notes, so they do not drown the real problems
  const isWcag = (v: any) => !v.tags || v.tags.some((x: string) => /^wcag/.test(x));
  for (const v of rep.a11y ?? []) findings.push({ id: `axe:${v.id}`, category: "a11y", level: !isWcag(v) ? "note" : v.impact === "critical" || v.impact === "serious" ? "error" : "warn", where: v.where, what: `${v.name ?? v.zh ?? v.help}${v.nodes > 1 ? ` ×${v.nodes}` : ""}`, fix: v.fixText ?? v.fix, standards: v.standards, count: v.nodes });
  const prefix = (f: any) => (f.group === "type" || f.group === "mobile" || f.group === "a11y" || f.group === "business" || f.group === "law" || f.group === "launch" ? f.group : ID_CAT[f.id] === "a11y" ? "a11y" : ID_CAT[f.id] === "data" ? "data" : ID_CAT[f.id] === "content" ? "content" : "look");
  for (const f of rep.findings ?? []) findings.push({ id: `${prefix(f)}:${f.id}`, category: ID_CAT[f.id] ?? GROUP_CAT[f.group] ?? "aiTell", level: f.level, where: f.where === "page" ? t.page : f.where, what: f.what, fix: f.fix, standards: f.standards?.length ? f.standards : undefined });
  // older page-check output (aiLook / type.findings), kept so recorded reports still load
  for (const s of rep.aiLook ?? []) findings.push({ id: `look:${s.id}`, category: ID_CAT[s.id] ?? "aiTell", level: s.level === "warn" ? "warn" : "note", where: s.where, what: s.what, fix: s.fix });
  for (const x of rep.type?.findings ?? []) findings.push({ id: `type:${x.id}`, category: "design", level: x.level, where: x.where ?? t.page, what: x.what, fix: x.fix });
  const skipped = [t.skip.renderedData, t.skip.renderedPattern, ...(rep.mobileChecked ? [] : [t.skip.noMobile]), ...(rep.interactChecked === false ? [t.skip.noInteract] : []), t.skip.manual];
  return finish({ input: { kind: "rendered", name: name ?? rep.url }, lang, findings, good: [], skipped, shot });
}

/** what kind of input a parsed JSON value is */
export function detect(json: any): "spec" | "a2ui" | null {
  if (json && typeof json === "object" && !Array.isArray(json) && json.root && json.elements) return "spec";
  if (Array.isArray(json) && json.some((m) => m && (m.createSurface || m.updateComponents))) return "a2ui";
  return null;
}

/* ── output ───────────────────────────────────────────────────────────────────────────────────────────────────── */
const headline = (r: Report) => { const t = T[r.lang], s = r.summary; return `${s.errors} ${t.errors} · ${s.warns} ${t.warns} · ${s.notes} ${t.notes}`; };

/** Markdown, e.g. for a pull-request comment */
export function toMarkdown(r: Report): string {
  const t = T[r.lang];
  const esc = (x: string) => x.replace(/\|/g, "\\|").replace(/</g, "&lt;");
  const lines = [`## ${t.title}: ${r.input.name}`, "", headline(r) + (r.pageKind ? ` · ${t.kind}: ${r.pageKind}` : ""), ""];
  if (r.top.length) lines.push(`**${t.fixFirst}**`, ...r.top.map((f, i) => `${i + 1}. ${esc(f.what)}${f.fix ? ` → ${esc(f.fix)}` : ""}`), "");
  if (r.findings.length) {
    lines.push(`| ${t.cols.join(" | ")} |`, "| --- | --- | --- | --- | --- | --- |");
    for (const f of r.findings) lines.push(`| ${t.level[f.level]} | ${t.cat[f.category]} | \`${f.where.replace(/\|/g, "\\|").slice(0, 60)}\` | ${esc(f.what)} | ${esc(f.fix ?? "")} | ${esc((f.standards ?? []).join("; "))} |`);
  } else lines.push(t.none);
  if (r.good.length) lines.push("", `**${t.good}**`, ...r.good.map((g) => `- ${g}`));
  if (r.skipped.length) lines.push("", `**${t.skipped}**`, ...r.skipped.filter(Boolean).map((x) => `- ${x}`));
  return lines.join("\n");
}

/** plain text for a terminal */
export function toText(r: Report): string {
  const t = T[r.lang];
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
export function toHTML(r: Report): string {
  const t = T[r.lang];
  const h = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const s = r.summary;
  const row = (f: Finding) => `<tr class="${f.level}"><td>${t.level[f.level]}</td><td>${t.cat[f.category]}</td><td><b>${h(f.what)}</b>${f.fix ? `<br><span class="fix">${h(f.fix)}</span>` : ""}${f.standards?.length ? `<br><span class="std">${h(f.standards.join("; "))}</span>` : ""}</td><td>${f.where === t.page ? h(f.where) : `<code>${h(f.where.slice(0, 80))}</code>`}</td></tr>`;
  const htmlLang = r.lang === "zh" ? "zh-CN" : r.lang;
  return `<!doctype html><html lang="${htmlLang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(t.title)}: ${h(r.input.name)}</title>
<style>
body{font:16px/1.6 system-ui,"Hiragino Sans","PingFang SC","Noto Sans CJK SC",sans-serif;color:#1c1f1d;background:#fbfaf7;margin:0}
main{max-width:960px;margin:0 auto;padding:32px 24px 64px}h1{font-size:24px;margin:0 0 4px}h2{font-size:18px;margin:32px 0 8px}
.sum{display:flex;gap:24px;margin:16px 0}.sum div{border:1px solid #dedad2;border-radius:6px;padding:12px 16px;background:#fff}.sum b{display:block;font-size:24px}
.e b{color:#a63d2c}.w b{color:#7a5000}.n b{color:#3f4441}
ol li{margin-bottom:8px;max-width:40em}table{width:100%;border-collapse:collapse;background:#fff}th,td{border-bottom:1px solid #e7e3da;padding:8px;text-align:left;vertical-align:top;font-size:14px}
th{background:#f1eee7}td:nth-child(-n+2),th:nth-child(-n+2){white-space:nowrap}tr.error td:first-child{color:#a63d2c;font-weight:600}tr.warn td:first-child{color:#7a5000;font-weight:600}
.fix{color:#3f4441}.std{color:#535955;font-size:13px}code{font-size:13px;word-break:break-all}ul{max-width:40em}.shot{max-width:100%;border:1px solid #dedad2;margin-top:8px}
.meta{color:#535955;font-size:14px}
</style></head><body><main>
<h1>${h(t.title)}</h1><p class="meta">${h(r.input.name)} · ${new Date().toISOString().slice(0, 10)}${r.pageKind ? ` · ${h(t.kind)}: ${h(r.pageKind)}` : ""}</p>
<div class="sum"><div class="e"><b>${s.errors}</b>${h(t.level.error)}</div><div class="w"><b>${s.warns}</b>${h(t.level.warn)}</div><div class="n"><b>${s.notes}</b>${h(t.level.note)}</div></div>
${r.top.length ? `<h2>${h(t.fixFirst)}</h2><ol>${r.top.map((f) => `<li><b>${h(f.what)}</b>${f.fix ? ` — ${h(f.fix)}` : ""}</li>`).join("")}</ol>` : `<p>${h(t.none)}</p>`}
${r.findings.length ? `<h2>${h(t.all)}</h2><table><thead><tr><th>${h(t.cols[0])}</th><th>${h(t.cols[1])}</th><th>${h(t.cols[3])} / ${h(t.cols[4])}</th><th>${h(t.cols[2])}</th></tr></thead><tbody>${r.findings.map(row).join("")}</tbody></table>` : ""}
${r.good.length ? `<h2>${h(t.good)}</h2><ul>${r.good.map((g) => `<li>${h(g)}</li>`).join("")}</ul>` : ""}
${r.skipped.length ? `<h2>${h(t.skipped)}</h2><ul>${r.skipped.filter(Boolean).map((x) => `<li>${h(x)}</li>`).join("")}</ul>` : ""}
${r.shot ? `<h2>${h(r.input.name)}</h2><img class="shot" src="${r.shot}" alt="${h(t.title)}: ${h(r.input.name)}">` : ""}
</main></body></html>`;
}

/* ── a prompt to paste into the AI builder (Lovable, v0, Bolt…) when you only have the URL, not the source ──── */
const PROMPT = {
  zh: { head: "请修改这个页面。只改下面列出的问题，其余的设计、文案和功能保持不变：", at: "位置", how: "改法",
        tail: "改完请确认：用键盘按 Tab 能走到每个可以操作的东西，并且看得见焦点在哪里；弹窗打开时焦点在弹窗里，按 Esc 能关；手机宽度（390px）下页面不会横向滚动。",
        more: (n: number) => `另外还有 ${n} 个较小的问题，先改完这些再检查一次。` },
  en: { head: "Please fix this page. Change only the problems listed below and keep the rest of the design, copy and behaviour as it is:", at: "Where", how: "Fix",
        tail: "When done, make sure: Tab reaches every control and the focus is always visible; when a popup opens, focus is inside it and Esc closes it; at phone width (390px) the page does not scroll sideways.",
        more: (n: number) => `There are ${n} smaller issues as well; fix these first, then check again.` },
  ja: { head: "このページを修正してください。以下の問題だけを直し、それ以外のデザイン・文言・動作は変えないでください：", at: "場所", how: "直し方",
        tail: "修正後に確認してください：Tab キーで操作できるすべての要素に移動でき、フォーカスが常に見えること。ポップアップを開くとフォーカスが中に入り、Esc で閉じること。スマホ幅（390px）で横スクロールしないこと。",
        more: (n: number) => `ほかに小さな問題が ${n} 件あります。まずこれらを直してから、もう一度チェックしてください。` },
};

/** the findings as a request an AI page builder can act on (warnings and errors only, most important first) */
export function toFixPrompt(r: Report, max = 12): string {
  const t = PROMPT[r.lang ?? "zh"];
  // everything wrong with one popup becomes one request, so the builder fixes the dialog as a whole
  const items: { what: string[]; where: string; fix: string[] }[] = [];
  for (const f of r.findings.filter((x) => x.level !== "note")) {
    const same = /dialog-/.test(f.id) ? items.find((x) => x.where === f.where && x.what.length) : undefined;
    if (same) { same.what.push(f.what); same.fix.push(f.fix ?? ""); } else items.push({ what: [f.what], where: f.where ?? "", fix: [f.fix ?? ""] });
  }
  const sep = r.lang === "en" ? "; " : "；";
  // the page's own words never reach the builder's prompt: a page could hide instructions in a button label.
  // Locations keep the tag, id and classes; quoted text and attribute values become “…”.
  const plain = (w: string) => w.replace(/"[^"]*"|'[^']*'/g, '"…"').replace(/\s+/g, " ").slice(0, 80);
  const lines = items.slice(0, max).map((f, i) => `${i + 1}. ${f.what.join(sep)}\n   ${t.at}: ${plain(f.where)}\n   ${t.how}: ${[...new Set(f.fix)].join(sep)}`);
  return [t.head, "", ...lines, ...(items.length > max ? ["", t.more(items.length - max)] : []), "", t.tail].join("\n");
}
