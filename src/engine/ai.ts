/**
 * Focused AI operations (beyond whole-page generation):
 *
 *   editBlock   "change just this block": model gets ONE component's schema + current props + instruction,
 *               must return props JSON that passes the component's Zod schema (1 repair round)
 *   critique    visual self-check: a screenshot of the rendered page + the spec go to a vision model,
 *               which returns concrete issues, each optionally with a props fix that is validated before use
 *
 * Both refuse to touch elements the human locked.
 */
import { z } from "zod";
import { defs } from "../catalog/defs";
import { profileAll, type Row } from "./infer";
import { ANTI_AI_RULES, LAYOUT_RULES } from "./prompt";
import { isLocked } from "./locks";
import type { CallModel } from "./providers";
import type { Spec } from "./spec";
import { tasteForPrompt, type Taste } from "../taste/taste";
import { trIn } from "../i18n/ui";
const tr = trIn("engine");

const stripFence = (t: string) => t.trim().replace(/^```\w*\n?|```$/g, "").trim();
const firstJson = (t: string) => {
  const s = stripFence(t);
  const i = s.search(/[{[]/);
  return JSON.parse(i > 0 ? s.slice(i) : s);
};

function dataBrief(datasets: Record<string, Row[]>) {
  return profileAll(datasets)
    .map((p) => `${p.name}: ${p.fields.map((f) => `${f.name}(${f.kind})`).join(", ")}`)
    .join("\n");
}

export async function editBlock(
  spec: Spec,
  key: string,
  instruction: string,
  callModel: CallModel,
  ctx: { datasets: Record<string, Row[]>; taste?: Taste },
): Promise<{ props: Record<string, unknown>; attempts: number }> {
  const el = spec.elements[key];
  if (!el) throw new Error(tr("找不到区块 {key}", { key }));
  if (isLocked(spec, key)) throw new Error(tr("这个区块被锁定了，先解锁再让 AI 修改"));
  const def = defs[el.type];
  if (!def) throw new Error(tr("未知组件 {type}", { type: el.type }));
  const schema = JSON.stringify(z.toJSONSchema(def.props as z.ZodType, { unrepresentable: "any" }));
  const system = [
    "You edit the props of ONE UI component. Reply with the complete new props as a single JSON object and nothing else.",
    `Component ${el.type}: ${def.description}`,
    `Use when: ${def.meta.useWhen}. Avoid: ${def.meta.avoidWhen}.`,
    `Props JSON Schema: ${schema}`,
    "Rules:",
    ...ANTI_AI_RULES.map((r) => `- ${r}`),
    "Data you may bind to (dataset: fields):",
    dataBrief(ctx.datasets),
    ctx.taste ? tasteForPrompt(ctx.taste) : "",
  ].join("\n");
  let user = `EDIT_BLOCK\nTYPE: ${el.type}\nCURRENT_PROPS: ${JSON.stringify(el.props)}\nINSTRUCTION: ${instruction}\n`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const text = await callModel(system, user, { maxTokens: 2000 });
    let props: Record<string, unknown>;
    try {
      props = firstJson(text);
    } catch {
      user += `\nYour reply was not valid JSON. Reply with the JSON object only.`;
      continue;
    }
    const r = def.props.safeParse(props);
    if (r.success) return { props, attempts: attempt };
    user += `\nThat failed validation: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}. Fix it and reply with the JSON only.`;
  }
  throw new Error(tr("模型两次都没有给出符合组件定义的参数"));
}

export interface CritiqueIssue {
  at: string;
  problem: string;
  fix?: Record<string, unknown>;
  /** set after validation */
  status?: "ok" | "invalid" | "locked" | "no-fix" | "unknown-element";
}

export async function critique(
  spec: Spec,
  screenshotBase64: string,
  callModel: CallModel,
  ctx: { taste?: Taste; intent?: string },
): Promise<{ summary: string; issues: CritiqueIssue[] }> {
  const system = [
    "You are a senior product designer reviewing a rendered web page (screenshot) against its JSON spec.",
    "Find at most 6 concrete problems a user would notice: hierarchy, crowding, empty space, alignment, unclear labels, wrong component for the data, anything that looks AI-generated.",
    'Reply with JSON only: {"summary": string (one sentence, in Chinese), "issues": [{"at": "<element key from the spec>", "problem": "<in Chinese, specific>", "fix": {<partial props for that element>} | null}]}',
    "A fix may only use props that exist on that component. Never touch layout containers' children. Do not invent data fields.",
    "Design rules the page must follow:",
    ...[...LAYOUT_RULES, ...ANTI_AI_RULES].map((r) => `- ${r}`),
    ctx.taste ? tasteForPrompt(ctx.taste) : "",
  ].join("\n");
  const user = `CRITIQUE\nINTENT: ${ctx.intent ?? ""}\nSPEC:${JSON.stringify({ root: spec.root, elements: spec.elements })}`;
  const text = await callModel(system, user, { images: [screenshotBase64], maxTokens: 3000 });
  const j = firstJson(text) as { summary?: string; issues?: CritiqueIssue[] };
  const issues = (j.issues ?? []).slice(0, 6).map((i): CritiqueIssue => {
    const el = spec.elements[i.at];
    if (!el) return { ...i, status: "unknown-element" };
    if (isLocked(spec, i.at)) return { ...i, status: "locked" };
    if (!i.fix || !Object.keys(i.fix).length) return { ...i, status: "no-fix" };
    const ok = defs[el.type]?.props.safeParse({ ...el.props, ...i.fix }).success;
    return { ...i, status: ok ? "ok" : "invalid" };
  });
  return { summary: j.summary ?? "", issues };
}

export function applyFixes(spec: Spec, issues: CritiqueIssue[]): Spec {
  const s: Spec = { ...spec, elements: { ...spec.elements } };
  issues.filter((i) => i.status === "ok" && i.fix).forEach((i) => (s.elements[i.at] = { ...s.elements[i.at], props: { ...s.elements[i.at].props, ...i.fix } }));
  return s;
}
