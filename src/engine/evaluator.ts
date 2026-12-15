/**
 * Evaluator: a separate judge for composed pages, kept apart from the generator on purpose.
 *
 * Pattern taken from Anthropic's harness work (planner / generator / evaluator) and OpenAI's harness engineering
 * ("human taste captured once, enforced continuously"):
 *   - the agent that builds a page never grades it;
 *   - taste becomes gradable criteria with concrete anchors, one per reason a human can give in Review;
 *   - the LLM judge is told to be skeptical and is shown real human verdicts on similar requests;
 *   - its verdicts are calibrated against those human verdicts (agreement %), so we know how far to trust it.
 *
 * Deterministic scores come from lint / palette / a11y and always run. The LLM pass is optional.
 */
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
import type { CallModel } from "./providers";
import { walk, type Spec } from "./spec";
import { checkExemplars, exemplarBrief } from "./exemplars";
import type { Issue } from "./lint";

export type CriterionId = "hierarchy" | "density" | "palette" | "copy" | "fit" | "aiTell" | "a11y" | "data";

export interface Criterion {
  id: CriterionId;
  name: string;
  reason: string; // the Review reason that maps to it
  anchors: [string, string, string]; // what 1, 3 and 5 look like
}

// i18n-skip-start: names and anchors go into the judge prompt, and `reason` matches the stored Review reasons (not shown as UI; CRIT_NAME in judge.ts is the display name)
export const RUBRIC: Criterion[] = [
  { id: "hierarchy", name: "主次", reason: "主次不清", anchors: ["所有区块一样大，看不出先看哪里", "有主角，但第二层和第三层混在一起", "一眼知道先看什么、再看什么"] },
  { id: "density", name: "疏密", reason: "太挤", anchors: ["一屏塞了十几块，或者大片空白", "大体可以，有一两处挤或空", "信息量和留白跟用途相称"] },
  { id: "palette", name: "配色", reason: "配色不对", anchors: ["颜色抢内容或对比不够", "比例对，但强调色用得太多", "60/30/10 清楚，强调色只在要点上"] },
  { id: "copy", name: "文案", reason: "文案不对", anchors: ["空话、夸张词、全大写标签", "能看懂，有几处套话", "具体、平实，说的是用户自己的事"] },
  { id: "fit", name: "组件", reason: "组件不对", anchors: ["组件和需求对不上", "能用，但有更合适的组件", "每个组件都在做它最擅长的事"] },
  { id: "aiTell", name: "不像 AI", reason: "太像AI", anchors: ["一看就是模板：三列图标卡、渐变、emoji 标题、不解释任何状态的动效", "有一两处模板感", "像有人为这个业务专门做的；动的地方都在说明刚才发生了什么"] },
  { id: "a11y", name: "所有人能用", reason: "", anchors: ["读屏或键盘用不了", "有对比度或标注问题", "WCAG 2.2 AA 自动检查通过"] },
  { id: "data", name: "数据正确", reason: "", anchors: ["数字算错或绑错字段", "口径没写明", "每个数字都按口径算，并写明怎么算"] },
];
// i18n-skip-end

const RULE_TO: [RegExp, CriterionId][] = [
  [/^A/, "aiTell"],
  [/^T/, "copy"],
  [/^L/, "hierarchy"],
  [/^S/, "fit"],
  [/^(D|MET)/, "data"],
];

export interface Evaluation {
  scores: Record<CriterionId, number>; // 1..5
  evidence: Partial<Record<CriterionId, string[]>>;
  verdict: "keep" | "reject";
  weakest: CriterionId[];
  by: "rules" | "rules+llm";
  /** what the page does well, in the judge's words (sampled so good parts can be kept and reused) */
  strengths?: string[];
  /** which of the external good-page patterns this page has / misses (see exemplars.ts) */
  exemplars?: { kind: string | null; has: string[]; misses: string[] };
  /** why the model pass did not count (network, bad JSON…); the rules result is returned instead */
  error?: string;
}

export interface EvalContext {
  issues: Issue[];
  paletteProblems?: string[];
  a11yViolations?: { id: string; nodes: number }[];
  /** human verdicts on similar requests, newest first; shown to the LLM judge as precedent */
  precedent?: { intent: string; decision: "keep" | "reject"; reasons: string[]; note?: string | null }[];
  weights?: Partial<Record<CriterionId, number>>;
  threshold?: number;
  /** PNG base64 of the rendered page: the judge looks at pixels, not just the JSON */
  screenshot?: string;
  /** what the judge cannot see in the outline: palette roles and the automated accessibility result */
  paletteInfo?: string;
  a11ySummary?: string;
  define?: (metricId: string) => string | undefined;
}

/** Deterministic part: always available, never lenient, never creative. */
export function ruleScores(spec: Spec, ctx: EvalContext): Pick<Evaluation, "scores" | "evidence"> {
  const scores = Object.fromEntries(RUBRIC.map((c) => [c.id, 5])) as Record<CriterionId, number>;
  const evidence: Evaluation["evidence"] = {};
  const hit = (id: CriterionId, by: number, why: string) => {
    scores[id] = Math.max(1, scores[id] - by);
    (evidence[id] ??= []).push(why);
  };
  for (const i of ctx.issues) {
    const to = RULE_TO.find(([re]) => re.test(i.rule))?.[1];
    if (to) hit(to, i.severity === "error" ? 2 : 1, `${i.rule} ${i.message}`);
  }
  const blocks = [...walk(spec)].filter(([, el]) => !["Page", "Row", "Section", "Stack"].includes(el.type));
  const sections = spec.elements[spec.root]?.children?.length ?? 0;
  if (blocks.length > 14) hit("density", 2, tr("{n} 个区块，超过一屏能读完的量", { n: blocks.length }));
  else if (sections > 7) hit("density", 2, tr("页面有 {n} 段，读者要滚很久才看完", { n: sections }));
  else if (blocks.length < 3) hit("density", 1, tr("只有 {n} 个区块，页面偏空", { n: blocks.length }));
  for (const p of ctx.paletteProblems ?? []) hit("palette", 2, p);
  for (const v of ctx.a11yViolations ?? []) hit("a11y", v.nodes > 3 ? 2 : 1, `${v.id} × ${v.nodes}`);
  return { scores, evidence };
}

const DEFAULT_WEIGHTS: Record<CriterionId, number> = { hierarchy: 1, density: 1, palette: 1, copy: 1, fit: 1, aiTell: 1, a11y: 1.5, data: 1.5 };

export function verdictOf(scores: Record<CriterionId, number>, weights: Partial<Record<CriterionId, number>> = {}, threshold = 3.6): { verdict: "keep" | "reject"; weakest: CriterionId[] } {
  const w = { ...DEFAULT_WEIGHTS, ...weights };
  const ids = Object.keys(scores) as CriterionId[];
  const mean = ids.reduce((a, k) => a + scores[k] * w[k], 0) / ids.reduce((a, k) => a + w[k], 0);
  const weakest = ids.filter((k) => scores[k] <= 2).sort((a, b) => scores[a] - scores[b]);
  return { verdict: weakest.length || mean < threshold ? "reject" : "keep", weakest };
}

/**
 * Outline the LLM judge reads instead of raw JSON: type, title, and the props that decide whether a number can be
 * checked (source, aggregation, period, metric definition). The first model run marked every page down on 口径
 * because the outline hid exactly these props.
 */
const KEY_PROPS = ["source", "agg", "bucket", "days", "format", "x", "y", "category", "value", "metric", "where", "limit", "pageSize", "statePath", "action"];
export function outline(spec: Spec, define?: (metricId: string) => string | undefined): string {
  const lines: string[] = [];
  const short = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v)).slice(0, 60);
  const visit = (key: string, depth: number) => {
    const el = spec.elements[key];
    if (!el) return;
    const p: any = el.props ?? {};
    const label = p.title ?? p.label ?? p.text ?? "";
    const spans = el.type === "Row" && p.spans ? ` spans=${p.spans.join("/")}` : "";
    const keys = KEY_PROPS.filter((k) => p[k] != null && p[k] !== "").map((k) => `${k}=${short(p[k])}`).join(" ");
    // i18n-skip-start: the outline, system prompt and user message below are sent to the model judge and stay Chinese
    lines.push(`${"  ".repeat(depth)}${el.type}${label ? ` 「${String(label).slice(0, 40)}」` : ""}${spans}${keys ? ` (${keys})` : ""}`);
    if (Array.isArray(p.items))
      for (const it of p.items.slice(0, 6)) {
        if (!it || typeof it !== "object") continue;
        const d = it.metric && define ? define(it.metric) : undefined;
        lines.push(`${"  ".repeat(depth + 1)}· ${it.label ?? it.title ?? it.name ?? ""}${it.agg ? ` agg=${it.agg}` : ""}${it.field ? ` field=${it.field}` : ""}${it.where ? ` where=${short(it.where)}` : ""}${d ? ` 口径：${d}` : ""}`);
      }
    for (const c of el.children ?? []) visit(c, depth + 1);
  };
  visit(spec.root, 0);
  return lines.slice(0, 120).join("\n");
  // i18n-skip-end
}

// i18n-skip-start
const JUDGE_SYSTEM = `你是挑剔的页面审稿人，不是这个页面的作者。你的工作是找出它为什么还不够好。
- 不要客气。生成器倾向于给自己高分；你要抵消这一点。只有真的无可挑剔才给 5。
- 每个打分都要有页面里能指出的证据（哪个区块、哪句文案），不能写“整体不错”。
- 参考“以前的人工判断”：同类需求里人不要的理由，这次出现了就要扣分。
- 只按给你的信息打分。信息里没有的（比如具体色值、读屏表现），不要当成问题扣到 3 分以下；在证据里写“看不到”即可。
- 带“口径：”的指标已经在页面上提供了算法说明（鼠标停留可见），不要再说它没写口径。
- 也要写出这页做得好的地方（strengths，0-3 条，要具体到区块或文案；没有就留空，不要客套）。好的地方会被收集起来，留给以后的页面用。
只输出 JSON：{"scores":{8 项，各 1-5 的整数},"evidence":{8 项，各 0-3 条具体证据},"strengths":[0-3 条],"verdict":"keep"|"reject"}。证据里不要用英文双引号。`;
// i18n-skip-end

const CRIT_IDS = ["hierarchy", "density", "palette", "copy", "fit", "aiTell", "a11y", "data"] as const;
/** Structured-output schema (strict style: every object closed, every field required, no numeric bounds). */
export const VERDICT_SCHEMA = {
  name: "page_verdict",
  description: "Skeptical review of the page: a 1-5 score per criterion, evidence pointing at specific blocks or copy, and keep/reject.",
  schema: {
    type: "object",
    properties: {
      scores: { type: "object", properties: Object.fromEntries(CRIT_IDS.map((k) => [k, { type: "integer" }])), required: [...CRIT_IDS], additionalProperties: false },
      evidence: { type: "object", properties: Object.fromEntries(CRIT_IDS.map((k) => [k, { type: "array", items: { type: "string" } }])), required: [...CRIT_IDS], additionalProperties: false },
      strengths: { type: "array", items: { type: "string" } },
      verdict: { type: "string", enum: ["keep", "reject"] },
    },
    required: ["scores", "evidence", "strengths", "verdict"],
    additionalProperties: false,
  },
};

/** Fallback for models without structured output: take the outermost {...} and parse it. */
export function parseJudge(raw: string): any {
  const t = raw.trim();
  try {
    return JSON.parse(t);
  } catch {
    return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
  }
}

export async function evaluate(spec: Spec, intent: string, ctx: EvalContext, call?: CallModel): Promise<Evaluation> {
  const ex = checkExemplars(spec, intent);
  const exemplars = { kind: ex.kind, has: ex.has, misses: ex.misses };
  const base = ruleScores(spec, ctx);
  if (!call) return { ...base, ...verdictOf(base.scores, ctx.weights, ctx.threshold), by: "rules", exemplars };
  // i18n-skip-start
  const rubric = RUBRIC.map((c) => `- ${c.id}（${c.name}）1=${c.anchors[0]}；3=${c.anchors[1]}；5=${c.anchors[2]}`).join("\n");
  const prec = (ctx.precedent ?? []).slice(0, 6).map((p) => `- 「${p.intent}」→ ${p.decision === "keep" ? "采用" : "不要"}${p.reasons.length ? `（${p.reasons.join("、")}）` : ""}${p.note ? `：${p.note}` : ""}`).join("\n");
  const context = [ctx.paletteInfo ? `配色：${ctx.paletteInfo}（已通过 60/30/10 和对比度检查${ctx.paletteProblems?.length ? "，但有问题：" + ctx.paletteProblems.join("；") : ""}）` : "", ctx.a11ySummary ? `无障碍：${ctx.a11ySummary}` : "无障碍：这次没有渲染检查，看不到读屏和键盘表现"].filter(Boolean).join("\n");
  const user = `需求：${intent}\n${context}\n\n评分标准：\n${rubric}\n\n规则检查已经发现：\n${Object.entries(base.evidence).flatMap(([k, v]) => v!.map((x) => `- [${k}] ${x}`)).join("\n") || "（没有）"}\n\n这类页面做得好的样子（来自公开研究和设计规范，给 5 分的参照）：\n${exemplarBrief(intent, spec) || "（这类页面没有收录参照）"}${ex.has.length ? `\n这页已经做到的：${ex.has.join("、")}` : ""}${ex.misses.length ? `\n这页还没做到的：${ex.misses.join("、")}` : ""}\n\n以前的人工判断：\n${prec || "（还没有）"}\n\n页面结构：\n${outline(spec, ctx.define)}`;
  try {
    let raw = "";
    raw = await call(JUDGE_SYSTEM, user + (ctx.screenshot ? "\n\n附图是渲染后的页面截图，以截图为准。" : ""), { maxTokens: 1500, images: ctx.screenshot ? [ctx.screenshot] : undefined, schema: VERDICT_SCHEMA });
    // i18n-skip-end
    let j: any;
    try {
      j = parseJudge(raw);
    } catch (e) {
      throw new Error(tr("{error}；模型原文开头：{raw}", { error: (e as Error).message, raw: raw.slice(0, 160) }));
    }
    const scores = { ...base.scores };
    const evidence = { ...base.evidence };
    for (const c of RUBRIC) {
      const s = Math.max(1, Math.min(5, Number(j.scores?.[c.id])));
      if (Number.isFinite(s)) scores[c.id] = Math.min(scores[c.id], Math.round(s)); // the judge can only lower a rules score
      if (Array.isArray(j.evidence?.[c.id])) evidence[c.id] = [...(evidence[c.id] ?? []), ...j.evidence[c.id].map(String).slice(0, 3)];
    }
    const v = verdictOf(scores, ctx.weights, ctx.threshold);
    const strengths = Array.isArray(j.strengths) ? j.strengths.map(String).filter(Boolean).slice(0, 3) : [];
    return { scores, evidence, strengths, exemplars, verdict: j.verdict === "reject" ? "reject" : v.verdict, weakest: v.weakest, by: "rules+llm" };
  } catch (e) {
    return { ...base, ...verdictOf(base.scores, ctx.weights, ctx.threshold), by: "rules", exemplars, error: (e as Error).message.slice(0, 200) };
  }
}

/**
 * Calibration: how often does the evaluator agree with the human? Also learns criterion weights from which
 * reasons humans give most, and the threshold that maximises agreement. This file is the part of the moat that
 * grows with use: it is fitted to the user's own verdicts.
 */
export function calibrate(rows: { decision: "keep" | "reject"; reasons: string[]; scores: Record<CriterionId, number> }[]) {
  const weights: Record<CriterionId, number> = { ...DEFAULT_WEIGHTS };
  const rejects = rows.filter((r) => r.decision === "reject");
  for (const c of RUBRIC) {
    if (!c.reason) continue;
    const n = rejects.filter((r) => r.reasons.includes(c.reason) || (c.id === "density" && r.reasons.includes("太空"))).length; // i18n-skip (stored reason key)
    weights[c.id] = 1 + (rejects.length ? (2 * n) / rejects.length : 0);
  }
  let best = { threshold: 3.6, agree: -1 };
  for (let t = 3; t <= 4.8; t += 0.1) {
    const agree = rows.filter((r) => verdictOf(r.scores, weights, t).verdict === r.decision).length;
    if (agree > best.agree) best = { threshold: Math.round(t * 10) / 10, agree };
  }
  const recall: Partial<Record<CriterionId, string>> = {};
  for (const c of RUBRIC.filter((c) => c.reason)) {
    const said = rejects.filter((r) => r.reasons.includes(c.reason));
    if (said.length) recall[c.id] = `${said.filter((r) => r.scores[c.id] <= 3).length}/${said.length}`;
  }
  return { n: rows.length, weights, threshold: best.threshold, agreement: rows.length ? Math.round((best.agree / rows.length) * 100) : null, recall };
}
