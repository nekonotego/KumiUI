/**
 * Learn from the review queue. Deliberately simple and transparent:
 * each rule below turns a pattern in the human's decisions into ONE visible adjustment,
 * which the human can delete (and it will not come back).
 */
import type { Feedback, Learned, Reason, Taste } from "./taste";
import { trIn } from "../i18n/ui";
const tr = trIn("data");

const STRATEGY_NAME: Record<string, string> = {
  table: tr("明细优先"),
  wide: tr("主视图独占一行"),
  pair: tr("并排紧凑"),
  plain: tr("去掉装饰"),
  rules: tr("规则原稿"),
  llm: tr("模型方案"),
  critique: tr("按视觉自检修改"),
};

const count = (fs: Feedback[], r: Reason, decision: Feedback["decision"] = "reject") => fs.filter((f) => f.decision === decision && f.reasons.includes(r)).length;

export function learn(t: Taste): Learned[] {
  const fs = t.feedback.slice(-60); // recent decisions matter most
  const out: Learned[] = [];
  const add = (l: Learned) => !t.dismissed.includes(l.id) && out.push(l);

  const crowded = count(fs, "太挤"), sparse = count(fs, "太空"); // i18n-skip: reason keys
  if (crowded >= 2 && crowded > sparse) {
    add({ id: "density-comfortable", text: tr("你 {n} 次说「太挤」→ 默认用宽松密度", { n: crowded }), source: "太挤", effect: { kind: "density", value: "comfortable" } }); // i18n-skip
    add({ id: "maxrows-5", text: tr("你 {n} 次说「太挤」→ 每页最多 5 行", { n: crowded }), source: "太挤", effect: { kind: "maxRows", value: 5 } }); // i18n-skip
  }
  if (sparse >= 2 && sparse > crowded) add({ id: "density-compact", text: tr("你 {n} 次说「太空」→ 默认用紧凑密度", { n: sparse }), source: "太空", effect: { kind: "density", value: "compact" } }); // i18n-skip

  const aiLike = count(fs, "太像AI"); // i18n-skip
  if (aiLike >= 2) add({ id: "strict-ai", text: tr("你 {n} 次说「太像 AI」→ 所有去 AI 提醒升级为错误，模型被要求更保守", { n: aiLike }), source: "太像AI", effect: { kind: "strictAI" } }); // i18n-skip

  // palettes rejected for color twice
  const palRejects: Record<string, number> = {};
  fs.filter((f) => f.decision === "reject" && f.reasons.includes("配色不对") && f.palette).forEach((f) => (palRejects[f.palette!] = (palRejects[f.palette!] ?? 0) + 1)); // i18n-skip
  Object.entries(palRejects).filter(([, n]) => n >= 2).forEach(([p]) => add({ id: `avoid-${p}`, text: tr("配色「{palette}」被你否掉 {n} 次 → 自动挑选时跳过", { palette: p, n: palRejects[p] }), source: "配色不对", effect: { kind: "avoidPalette", value: p } })); // i18n-skip

  // strategies kept at least 3 times with ≥60% keep rate
  const byStrat: Record<string, { keep: number; total: number }> = {};
  fs.forEach((f) => {
    const s = (byStrat[f.candidate] ??= { keep: 0, total: 0 });
    s.total++;
    if (f.decision === "keep") s.keep++;
  });
  Object.entries(byStrat)
    .filter(([id, s]) => s.keep >= 3 && s.keep / s.total >= 0.6 && STRATEGY_NAME[id] && id !== "rules")
    .forEach(([id, s]) => add({ id: `prefer-${id}`, text: tr("「{name}」被你采用 {keep}/{total} 次 → 生成后自动按这种排法调整，并排在参考方案第一位", { name: STRATEGY_NAME[id], keep: s.keep, total: s.total }), source: "采用记录", effect: { kind: "preferStrategy", value: id } })); // i18n-skip

  // free-text notes on copy rejections become guidance for the AI (latest 3)
  fs.filter((f) => f.decision === "reject" && f.reasons.includes("文案不对") && f.note) // i18n-skip
    .slice(-3)
    .forEach((f, i) => add({ id: `note-copy-${f.at}`, text: tr("文案意见：{note}", { note: f.note! }), source: "文案不对", effect: { kind: "note", value: `Copy feedback: ${f.note}` } })); // i18n-skip

  return out;
}

export function strategyName(id: string) {
  return STRATEGY_NAME[id] ?? id;
}
