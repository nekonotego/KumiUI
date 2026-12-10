/**
 * One report for every kind of page: our own specs, json-render specs built on someone else's catalog, A2UI
 * messages, and rendered pages (a URL or an HTML file, e.g. made with Lovable or v0). This is the "quality gate":
 * the same findings format whatever produced the page, so it can sit in CI, an MCP client or the hosted API.
 *
 * Pure (no Node, no browser). Rendered checks come from scripts/check_url.py and are merged with fromRendered().
 */
import { HYPE, lint, type Issue } from "../engine/lint";
import { checkExemplars, EXEMPLARS, kindOf } from "../engine/exemplars";
import { fromA2UI, type A2UIMessage } from "../engine/a2ui";
import { walk, type Spec } from "../engine/spec";
import { defs } from "../catalog/defs";

export type Category = "data" | "a11y" | "design" | "layout" | "copy" | "aiTell" | "structure" | "pattern";
export type Level = "error" | "warn" | "note";
export interface Finding {
  id: string;
  category: Category;
  level: Level;
  /** element key, CSS selector or "page" */
  where: string;
  what: string;
  fix?: string;
}
export interface Report {
  input: { kind: "spec" | "a2ui" | "rendered"; name: string };
  /** for specs: how much of the page uses components we know (unknown types only get the text checks) */
  catalog?: { known: number; unknown: string[] };
  pageKind?: string | null;
  findings: Finding[];
  /** good-page patterns this page already follows (exemplars.ts), so the report also says what is right */
  good: string[];
  /** checks that could not run on this input, and why: a gate must not look stricter than it is */
  skipped: string[];
  summary: { errors: number; warns: number; notes: number; byCategory: Partial<Record<Category, number>> };
}

// read at call time: packs and customer components register into defs after this module loads
const isKnown = (t: string) => t in defs;
const LAYOUT_ONLY = new Set(["Page", "Row", "Panel", "Site", "Section", "Band", "Shell", "Screens", "Screen"]);

/** lint rule id → category. A-rules are look/copy tells, D/MET data, L layout, S structure, T the user's own bans */
function categoryOf(rule: string, msg: string): Category {
  if (/^(D|MET)/.test(rule)) return "data";
  if (/^L/.test(rule)) return "layout";
  if (/^S/.test(rule)) return "structure";
  if (/^T/.test(rule)) return "design";
  if (/文案|营销|用词|标题|按钮文字|口号/.test(msg)) return "copy";
  return "aiTell";
}
const fromIssue = (i: Issue): Finding => ({ id: i.rule, category: categoryOf(i.rule, i.message), level: i.severity === "error" ? "error" : i.severity === "warn" ? "warn" : "note", where: i.at, what: i.message });

function summarize(findings: Finding[]): Report["summary"] {
  const byCategory: Report["summary"]["byCategory"] = {};
  for (const f of findings) byCategory[f.category] = (byCategory[f.category] ?? 0) + 1;
  return { errors: findings.filter((f) => f.level === "error").length, warns: findings.filter((f) => f.level === "warn").length, notes: findings.filter((f) => f.level === "note").length, byCategory };
}

/**
 * Text checks that do not depend on component types, so they also work on foreign catalogs:
 * emoji in titles, hype words, vague calls to action. Walks every string prop.
 */
const EMOJI = /[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}]/u;
const TITLE_KEY = /^(title|heading|headline|label|name|cta|subtitle|eyebrow)$/i;
const VAGUE_CTA = /^(get started|learn more|click here|submit|开始使用|了解更多|立即体验|点击这里|提交|はじめる|詳しく)$/i;
function textPass(spec: Spec): Finding[] {
  const out: Finding[] = [];
  const hype = (t: string) => HYPE.find((w) => w && t.toLowerCase().includes(w.toLowerCase()));
  const visit = (v: unknown, key: string, where: string, depth: number) => {
    if (depth > 6) return;
    if (typeof v === "string") {
      if (TITLE_KEY.test(key) && EMOJI.test(v)) out.push({ id: "TX1", category: "copy", level: "warn", where, what: `标题里有 emoji：${v.slice(0, 30)}`, fix: "去掉 emoji，标题直接说用户能得到什么" });
      const h = hype(v);
      if (h) out.push({ id: "TX2", category: "copy", level: "warn", where, what: `营销腔用词「${h}」：${v.slice(0, 40)}`, fix: "换成具体的事实或数字" });
      if (/^(cta|label|action|button)$/i.test(key) && VAGUE_CTA.test(v.trim())) out.push({ id: "TX3", category: "copy", level: "note", where, what: `按钮文字太笼统：${v}`, fix: "写清楚点了会发生什么，例如“导入第一份数据”" });
    } else if (Array.isArray(v)) v.slice(0, 50).forEach((x) => visit(x, key, where, depth + 1));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) visit(x, k, where, depth + 1);
  };
  for (const [k, el] of walk(spec)) visit(el.props ?? {}, "", k, 0);
  // one finding per element + rule: a long list of the same word adds nothing
  const seen = new Set<string>();
  return out.filter((f) => { const id = f.id + f.where; if (seen.has(id)) return false; seen.add(id); return true; });
}

/** a json-render spec (ours or any catalog). intent is optional: it decides which good-page patterns apply */
export function checkSpec(spec: Spec, opts: { intent?: string; name?: string; datasets?: Record<string, any[]> } = {}): Report {
  const types = [...walk(spec)].map(([, el]) => el.type);
  const unknown = [...new Set(types.filter((t) => !isKnown(t)))];
  const foreign = unknown.length > 0;
  const datasets = opts.datasets ?? ((spec as any).state?.data as Record<string, any[]> | undefined);
  let issues = lint(spec, datasets);
  const skipped: string[] = [];
  if (foreign) {
    // schema and layout rules only make sense for our catalog; on a foreign catalog they would flag every element
    issues = issues.filter((i) => !/^(S|L)/.test(i.rule));
    skipped.push(`结构和布局规则：页面用了 ${unknown.length} 种目录外组件（${unknown.slice(0, 5).join("、")}${unknown.length > 5 ? "…" : ""}），只做文字和数据检查`);
  }
  if (!datasets) skipped.push("数据检查：页面里没有数据（state.data），口径和数值无法核对");
  const findings = issues.map(fromIssue);
  // generic text checks; skip an element the catalog rules already flagged for copy, so ours are not reported twice
  const flagged = new Set(findings.filter((f) => f.category === "copy" || f.category === "aiTell").map((f) => f.where));
  for (const f of textPass(spec)) if (!flagged.has(f.where)) findings.push(f);

  const kind = kindOf(opts.intent ?? "", spec);
  let good: string[] = [];
  if (kind && !foreign) {
    const ex = checkExemplars(spec, opts.intent ?? "");
    good = ex.has.map((id) => EXEMPLARS.find((e) => e.id === id)!.says);
    for (const id of ex.misses) {
      const e = EXEMPLARS.find((x) => x.id === id)!;
      findings.push({ id, category: "pattern", level: "note", where: "（整页）", what: `好页面通常这样做，这页还没有：${e.says}`, fix: `参照：${e.source.name}` });
    }
  } else if (!kind) skipped.push("好页面样本：看不出是哪类页面（列表、周报、看板、官网、分步），没有对照");
  skipped.push("渲染后的检查（无障碍、字号、对比度）：需要把页面渲染出来，用网址检查跑");

  const known = types.filter((t) => isKnown(t) && !LAYOUT_ONLY.has(t)).length;
  return { input: { kind: "spec", name: opts.name ?? "spec" }, catalog: { known, unknown }, pageKind: kind, findings, good, skipped, summary: summarize(findings) };
}

/** A2UI 1.0 messages: converted to a spec first; components we cannot map are reported, not silently dropped */
export function checkA2UI(messages: A2UIMessage[], opts: { intent?: string; name?: string } = {}): Report {
  const { spec, dropped } = fromA2UI(messages);
  const r = checkSpec(spec, opts);
  r.input = { kind: "a2ui", name: opts.name ?? "a2ui" };
  if (dropped.length) r.skipped.unshift(`A2UI 转换时有 ${dropped.length} 个组件无法对应：${dropped.slice(0, 5).join("、")}`);
  return r;
}

/** the JSON scripts/check_url.py writes, as findings */
export function fromRendered(rep: any, name?: string): Report {
  const findings: Finding[] = [];
  for (const v of rep.a11y ?? []) findings.push({ id: `axe:${v.id}`, category: "a11y", level: v.impact === "critical" || v.impact === "serious" ? "error" : "warn", where: v.where, what: `${v.zh ?? v.help}（${v.nodes} 处）`, fix: v.fix });
  for (const s of rep.aiLook ?? []) findings.push({ id: `look:${s.id}`, category: s.id === "hype-copy" || s.id === "emoji-heading" ? "copy" : "aiTell", level: s.level === "warn" ? "warn" : "note", where: s.where, what: s.what, fix: s.fix });
  for (const t of rep.type?.findings ?? []) findings.push({ id: `type:${t.id}`, category: "design", level: t.level, where: t.where ?? "（整页）", what: t.what, fix: t.fix });
  return {
    input: { kind: "rendered", name: name ?? rep.url },
    findings,
    good: [],
    skipped: ["数据检查：渲染后的页面看不到数据口径，只能在页面文件（spec）上检查", "好页面样本：需要页面结构，网址检查只看得到渲染结果"],
    summary: summarize(findings),
  };
}

/** what kind of input a parsed JSON value is */
export function detect(json: any): "spec" | "a2ui" | null {
  if (json && typeof json === "object" && !Array.isArray(json) && json.root && json.elements) return "spec";
  if (Array.isArray(json) && json.some((m) => m && (m.createSurface || m.updateComponents))) return "a2ui";
  return null;
}

const LEVEL_ZH: Record<Level, string> = { error: "错误", warn: "警告", note: "提示" };
const CAT_ZH: Record<Category, string> = { data: "数据", a11y: "无障碍", design: "排版", layout: "布局", copy: "文案", aiTell: "AI 味", structure: "结构", pattern: "好页面样本" };

/** Markdown, e.g. for a pull-request comment */
export function toMarkdown(r: Report): string {
  const s = r.summary;
  const esc = (x: string) => x.replace(/\|/g, "\\|").replace(/</g, "&lt;");
  const lines = [`## 组UI 检查：${r.input.name}`, "", `${s.errors} 个错误 · ${s.warns} 个警告 · ${s.notes} 个提示${r.pageKind ? ` · 页面类型：${r.pageKind}` : ""}`, ""];
  if (r.findings.length) {
    lines.push("| 级别 | 类别 | 位置 | 问题 | 怎么改 |", "| --- | --- | --- | --- | --- |");
    const order: Level[] = ["error", "warn", "note"];
    for (const f of [...r.findings].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level)))
      lines.push(`| ${LEVEL_ZH[f.level]} | ${CAT_ZH[f.category]} | \`${f.where.replace(/\|/g, "\\|").slice(0, 60)}\` | ${esc(f.what)} | ${esc(f.fix ?? "")} |`);
  } else lines.push("没有发现问题。");
  if (r.good.length) lines.push("", "**已经做对的**", ...r.good.map((g) => `- ${g}`));
  if (r.skipped.length) lines.push("", "**这次没有检查的**", ...r.skipped.map((x) => `- ${x}`));
  return lines.join("\n");
}

/** plain text for a terminal */
export function toText(r: Report): string {
  const s = r.summary;
  const out = [`${r.input.name}`, `${s.errors} 个错误 · ${s.warns} 个警告 · ${s.notes} 个提示`, ""];
  for (const f of r.findings) out.push(`  ${f.level === "error" ? "✗" : f.level === "warn" ? "!" : "·"} [${CAT_ZH[f.category]}] ${f.what}${f.where && f.where !== "（整页）" ? `   ${f.where}` : ""}${f.fix ? `\n      → ${f.fix}` : ""}`);
  if (r.good.length) out.push("", "已经做对的：", ...r.good.map((g) => `  ✓ ${g}`));
  if (r.skipped.length) out.push("", "这次没有检查的：", ...r.skipped.map((x) => `  - ${x}`));
  return out.join("\n");
}
