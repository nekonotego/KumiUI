/**
 * Rules first, model second — under the human's settings.
 *
 *   1. compose() with fixed rules (recipes)
 *   2. apply the human layer: banned components removed, learned layout preference applied
 *   3. score (lint with the human's rule levels + coverage of what was asked)
 *   4. score < threshold (human-set) → ask the model, with the draft, the owner's preferences and the locked elements
 *   5. model output must pass lint AND beat the rules' score; locked elements are restored either way
 */
import { compileSpecStream, autoFixSpec } from "@json-render/core";
import { compose, type ComposeResult } from "./compose";
import { lint, formatIssues } from "./lint";
import { buildSystemPrompt, buildUserPrompt } from "./prompt";
import { withData, walk, type Spec } from "./spec";
import { score, type Score } from "./score";
import { enforceLocks } from "./locks";
import { readIntent, type Row } from "./infer";
import type { CallModel } from "./providers";
import { effective, tasteForPrompt, type Taste } from "../taste/taste";
import { remove } from "../editor/ops";
import { applyStrategy } from "../editor/variants";
import { trIn } from "../i18n/ui";
const tr = trIn("engine");

export type { CallModel } from "./providers";
export { score, type Score } from "./score";

export interface GenerateResult {
  spec: Spec;
  path: "rules" | "llm" | "rules (llm failed)" | "rules (llm worse)";
  rules: ComposeResult & { score: Score };
  llm?: { score: Score; attempts: number; error?: string };
  log: string[];
}

export function parseModelSpec(text: string): Spec {
  const t = text.trim().replace(/^```\w*\n?|```$/g, "");
  try {
    const j = JSON.parse(t);
    if (j.root && j.elements) return j;
  } catch {}
  return compileSpecStream(t) as unknown as Spec;
}

/** the human layer applied to any spec: banned components out, preferred arrangement in */
export function applyTaste(spec: Spec, taste?: Taste, log: string[] = []): Spec {
  if (!taste) return spec;
  let s = spec;
  const banned = [...walk(s)].filter(([, e]) => taste.banned.includes(e.type)).map(([k]) => k);
  banned.forEach((k) => (s = remove(s, k)));
  if (banned.length) log.push(tr("按你的设定移除了 {n} 个禁用组件", { n: banned.length }));
  for (const id of effective(taste).preferStrategies) {
    const next = applyStrategy(s, id);
    if (next) {
      s = next;
      log.push(tr("按你常选的排法「{id}」调整了布局", { id }));
    }
  }
  return s;
}

export async function generate(
  intent: string,
  datasets: Record<string, Row[]>,
  opts: { callModel?: CallModel; threshold?: number; product?: string; forceLLM?: boolean; taste?: Taste; base?: Spec; designFirst?: boolean } = {},
): Promise<GenerateResult> {
  const log: string[] = [];
  const taste = opts.taste;
  const threshold = opts.threshold ?? taste?.threshold ?? 80;
  const r = compose(intent, datasets, { product: opts.product });
  // when re-arranging an existing page (editor), keep its locks
  const start = opts.base ? enforceLocks(opts.base, r.spec).spec : r.spec;
  const rulesSpec = applyTaste(start, taste, log);
  const rIssues = lint(rulesSpec, datasets, taste);
  const asked = readIntent(intent); // what the request asks for, read the same way in any language
  const rScore = score(rulesSpec, asked, rIssues);
  const rules = { ...r, spec: rulesSpec, score: rScore };
  log.unshift(rScore.missing.length ? tr("规则组装：{score} 分，缺少 {missing}", { score: rScore.total, missing: rScore.missing.join(tr("、")) }) : tr("规则组装：{score} 分", { score: rScore.total }));

  if ((rScore.total >= threshold && !opts.forceLLM) || !opts.callModel) {
    if (rScore.total < threshold) log.push(tr("分数低于阈值，但没有配置模型，保留规则结果"));
    return { spec: rulesSpec, path: "rules", rules, log };
  }

  log.push(opts.forceLLM ? tr("按你的要求交给模型") : tr("分数低于 {threshold}，交给模型", { threshold }));
  const base = opts.base ?? rulesSpec;
  const locks = base.meta?.locks ?? [];
  const system = buildSystemPrompt(datasets) + (taste ? tasteForPrompt(taste) : "");
  const seed = JSON.stringify({ ...(opts.base ?? rulesSpec), state: undefined });
  let repair =
    `${rScore.missing.length ? `The rule-based draft below is missing: ${rScore.missing.join(", ")}\n` : ""}` +
    `Improve this draft. Keep every element listed under LOCKED exactly as it is.\nLOCKED: ${locks.join(", ") || "(none)"}\nDRAFT:\n${seed}`;
  let best: { spec: Spec; s: Score } | undefined;
  let attempts = 0;
  try {
    for (attempts = 1; attempts <= 3; attempts++) {
      const text = await opts.callModel(system, buildUserPrompt(intent, repair));
      let spec = parseModelSpec(text);
      spec = autoFixSpec(spec as any, { lossy: attempts === 3 }).spec as unknown as Spec;
      const locked = enforceLocks(base, spec);
      if (locked.restored.length) log.push(tr("模型改动了锁定的 {n} 个区块，已还原", { n: locked.restored.length }));
      const full = withData({ ...locked.spec, meta: base.meta }, datasets, (base.state?.ui as Record<string, unknown>) ?? {});
      const issues = lint(full, datasets, taste);
      const s = score(full, asked, issues);
      log.push(tr("模型第 {n} 次：{score} 分", { n: attempts, score: s.total }));
      if (!best || s.total > best.s.total) best = { spec: full, s };
      if (!issues.some((i) => i.severity === "error") && s.total >= threshold) break;
      repair = formatIssues(issues.filter((i) => i.severity === "error")) + (s.missing.length ? `\nStill missing: ${s.missing.join(", ")}` : "") + `\nLOCKED: ${locks.join(", ") || "(none)"}\nDRAFT:\n${JSON.stringify({ ...spec, state: undefined })}`;
    }
  } catch (e) {
    log.push(tr("模型调用失败：{error}", { error: (e as Error).message }));
    return { spec: rulesSpec, path: "rules (llm failed)", rules, llm: { score: rScore, attempts, error: (e as Error).message }, log };
  }
  // design first: the model's page is used when it passes the checks (no errors, nothing asked for missing); the rules'
  // score is not asked whether it is "better", only whether it is sound
  if (opts.designFirst && best && !lint(best.spec, datasets, taste).some((i) => i.severity === "error") && !best.s.missing.length) return { spec: best.spec, path: "llm", rules, llm: { score: best.s, attempts }, log };
  if (best && best.s.total >= rScore.total) return { spec: best.spec, path: "llm", rules, llm: { score: best.s, attempts }, log };
  log.push(tr("模型结果没有比规则更好，保留规则结果"));
  return { spec: rulesSpec, path: "rules (llm worse)", rules, llm: best && { score: best.s, attempts }, log };
}

/* ─────────────── AI designs, rules check (business sites) ─────────────── */
import { askDesign, type DesignChoices, type DesignPlan } from "./design";
import { siteFacts, type Facts } from "./intake";
/** the style pack's id on the Site element (the same as theme/styles.ts withStyle, kept here so the engine imports no theme CSS data) */
const withKstyle = (spec: Spec, id: string): Spec => ({ ...spec, elements: Object.fromEntries(Object.entries(spec.elements).map(([k, e]) => [k, e.type === "Site" ? { ...e, props: { ...e.props, kstyle: id } } : e])) });

export interface DesignResult { spec: Spec; plan?: DesignPlan; path: "design" | "rules (design failed)"; log: string[] }

/**
 * The model designs the site from the person's facts (engine/design.ts); the page is built from that plan with the
 * facts as its only content, then gated: lint errors send the plan back once with what failed, and a second failure
 * keeps the rules' own page. Nothing here asks the rules whether the design is "better": that is the model's job.
 */
export async function designSite(intent: string, facts: Facts, datasets: Record<string, Row[]>, callModel: CallModel, choices: DesignChoices): Promise<DesignResult> {
  const log: string[] = [];
  const rulesPage = () => compose(intent, datasets, { facts }).spec;
  let retry: string | undefined;
  try {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const { plan, dropped, read } = await askDesign(callModel, intent, siteFacts(intent, facts), choices, retry);
      if (read.length) log.push(tr("模型写的名字不在清单里，按它指的那一个读：{list}", { list: read.join(", ") }));
      if (dropped.length) log.push(tr("设计方案里有 {n} 项不存在或不合用，已去掉：{list}", { n: dropped.length, list: dropped.join(", ") }));
      // A whole look is the plan's first choice. Without one the page would be barer than the page the rules dress by
      // themselves, so a plan that names no style on the list has not passed: the model is told the ids and asked again.
      const pack = choices.styles?.find((x) => x.id === plan.style);
      if (choices.styles?.length && !pack) {
        log.push(tr("模型设计第 {n} 次没有选出清单里的风格", { n: attempt }));
        retry = `"style" must be exactly one of these ids, written as it is here and nothing else: ${choices.styles.map((x) => x.id).join(", ")}`;
        continue;
      }
      // the pack's own order, tones and layouts stand wherever the model's plan says nothing: a plan that only names
      // the style gives the page that pack would have made, never a flat one
      const full = pack?.plan ? { ...plan, order: plan.order?.length ? plan.order : pack.plan.order, tone: { ...pack.plan.tone, ...plan.tone }, look: { ...pack.plan.look, ...plan.look } } : plan;
      const built = compose(intent, datasets, { facts, plan: full, ...(plan.hero ? { hero: plan.hero } : {}) }).spec;
      const spec = plan.style ? withKstyle(built, plan.style) : built;
      const errors = lint(spec, datasets).filter((i) => i.severity === "error");
      if (!errors.length) { log.unshift(tr("模型设计，第 {n} 次通过检查", { n: attempt })); return { spec, plan, path: "design", log }; }
      log.push(tr("模型设计第 {n} 次没通过检查：{n2} 个错误", { n: attempt, n2: errors.length }));
      retry = formatIssues(errors);
    }
  } catch (e) {
    log.push(tr("模型调用失败：{error}", { error: (e as Error).message }));
  }
  return { spec: rulesPage(), path: "rules (design failed)", log };
}
