/**
 * Harness: the test bench the composer runs inside. Patterns borrowed and why:
 *   OpenAI "harness engineering"  → human taste captured once, enforced on every change (baseline + regressions);
 *                                   make the app legible to the agent (render + screenshot + axe, not just JSON).
 *   Anthropic long-running agents → separate generator from evaluator; evaluator is tuned to be skeptical;
 *                                   structured hand-off file (harness/PROGRESS.md) so the next session starts warm.
 *   Paperclip (agent orgs)        → saved test runs, budgets that stop work, performance reviews over time.
 *
 *   npm run harness                       rules-only run, compare with harness/baseline.json
 *   npm run harness -- --render           also render every page (needs `npm run preview` on :4173) for axe + screenshots
 *   npm run harness -- --llm              also run the LLM judge (needs a model in .env); capped by KUMI_HARNESS_MAX_CALLS (20)
 *   npm run harness -- --baseline         accept current results as the baseline
 *   npm run harness -- --export           harness/judgments.jsonl: every human verdict with the page it was about
 *
 * Exit code 1 on regression, so it can gate CI.
 */
import { metricById } from "../src/engine/metrics";
import "../src/packs";
// the app loads the palette library, so a request that names a trade gets a trade palette: judge the same pages
import "../src/theme/library";
import { loadCustomFromEnv } from "../src/custom/node";
if (typeof process !== "undefined" && process.loadEnvFile && (await import("node:fs")).existsSync(".env")) process.loadEnvFile(".env");
loadCustomFromEnv();
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { generate } from "../src/engine/pipeline";
import { lint } from "../src/engine/lint";
import { score } from "../src/engine/score";
import { coach, fixAll } from "../src/editor/coach";
import { samples } from "../src/data/samples";
import { palettes, checkPalette, choosePalette } from "../src/theme/palettes";
import { walk, withData } from "../src/engine/spec";
import { evaluate, ruleScores, calibrate, verdictOf, type CriterionId } from "../src/engine/evaluator";
import { fromEnv, makeCallModel } from "../src/engine/providers";

const args = new Set(process.argv.slice(2));
const DIR = "harness";
mkdirSync(`${DIR}/runs`, { recursive: true });
if (existsSync(".env")) process.loadEnvFile(".env");

const FIXED = [
  "AI 助手应用", "排班日程", "团队工作台（交互动效）", "我想看看自己的钱花到哪里去了", "管客户和销售管道", "量化策略回测面板",
  "做一个产品官网，带价格和常见问题", "导入数据的分步页面", "记账 + 客户 + 量化，做成一个工作台", "看销售转化漏斗", "电商订单后台",
  "SaaS 订阅指标", "客服工单", "项目任务看板", "库存和补货", "给老板看的周报", "随便做个好看的页面", "带搜索和筛选的订单列表",
  "新用户引导，分三步", "移动端也要能看的销售看板",
];

/* ── human verdicts: new judgments table (with page snapshot) + legacy taste feedback ── */
interface Judgment { at: string; intent: string; candidate: string; palette?: string | null; decision: "keep" | "reject"; reasons: string[]; note?: string | null; spec?: any }
async function loadJudgments(): Promise<Judgment[]> {
  const file = process.env.KUMI_DB ?? "kumi.db";
  if (!existsSync(file)) return [];
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true } as any);
  const out: Judgment[] = [];
  try {
    for (const r of db.prepare("SELECT * FROM judgments ORDER BY id").all() as any[]) out.push({ ...r, reasons: JSON.parse(r.reasons || "[]"), spec: r.spec ? JSON.parse(r.spec) : null });
  } catch { /* table not created yet */ }
  const t = db.prepare("SELECT json FROM taste WHERE id = 'default'").get() as { json: string } | undefined;
  const seen = new Set(out.map((j) => j.at));
  for (const f of t ? JSON.parse(t.json).feedback ?? [] : []) if (!seen.has(f.at)) out.push({ ...f, spec: null });
  return out;
}

const human = await loadJudgments();
if (args.has("--export")) {
  writeFileSync(`${DIR}/judgments.jsonl`, human.map((j) => JSON.stringify(j)).join("\n") + (human.length ? "\n" : ""));
  console.log(`导出 ${human.length} 条人工判断（带页面快照 ${human.filter((j) => j.spec).length} 条）→ ${DIR}/judgments.jsonl`);
}

/* ── calibration: fit the evaluator to the human verdicts that have a page snapshot ── */
const withSpec = human.filter((j) => j.spec?.elements);
const cal = calibrate(withSpec.map((j) => ({ decision: j.decision, reasons: j.reasons, scores: ruleScores(j.spec, { issues: lint(withData(j.spec, samples), samples), paletteProblems: [] }).scores })));
if (withSpec.length) writeFileSync(`${DIR}/evaluator.json`, JSON.stringify(cal, null, 2));

/* ── optional real render (axe + screenshot) ── */
const intents = [...new Set([...FIXED, ...human.map((j) => j.intent).filter(Boolean)])];
let render: Record<string, { a11y: { id: string; nodes: number }[]; shot: string; pageErrors: string[]; type?: { sizes: number[]; offScale: string[]; offScaleN: number; offRole: string[]; offRoleN: number; maxLine: number } }> = {};
if (args.has("--render")) {
  execFileSync("python3", ["scripts/harness_render.py", process.env.KUMI_HARNESS_URL ?? "http://localhost:4173", `${DIR}/render.json`, ...intents], { stdio: "inherit" });
  render = JSON.parse(readFileSync(`${DIR}/render.json`, "utf8"));
}

/* ── optional LLM judge, with a hard budget (Paperclip-style: the budget stops the work, not the bill) ── */
const cfg = args.has("--llm") ? fromEnv(process.env as any) : undefined;
const judge = cfg ? makeCallModel(cfg) : undefined;
if (args.has("--llm") && !judge) console.log("没有配置模型，--llm 跳过（只用规则评分）。");
let calls = 0;
const MAX_CALLS = Number(process.env.KUMI_HARNESS_MAX_CALLS ?? 20);

/* Preflight: one real call before spending the budget. If it fails, stop and say why. */
if (judge) {
  const { spec } = await generate(FIXED[0], samples, { threshold: 0 });
  const pre = await evaluate(spec, FIXED[0], { issues: lint(withData(spec, samples), samples) }, judge);
  calls++;
  if (pre.by !== "rules+llm") {
    console.log(`模型评审预检失败，已停止（只用了 1 次调用）：${pre.error}`);
    process.exit(2);
  }
  console.log(`模型评审预检通过（${FIXED[0]}：${pre.verdict}）。`);
}

const words = (s: string) => new Set(s.replace(/[，,。、+（）()]/g, " ").split(/\s+|(?=[一-鿿]{2})/).filter((w) => w.length > 1));
const similar = (a: string, b: string) => { const A = words(a), B = words(b); let n = 0; for (const w of A) if (B.has(w) || b.includes(w)) n++; return n / Math.max(1, A.size); };

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const lines: any[] = [];
let n = 0;
for (const intent of intents) {
  n++;
  if (judge) process.stderr.write(`[${n}/${intents.length}] ${intent}${calls < MAX_CALLS ? "（模型评审中…）" : ""}\n`);
  const t0 = performance.now();
  const r = await generate(intent, samples, { threshold: 0 });
  const full = withData(r.spec, samples);
  const issues = lint(full, samples);
  const sc = score(full, intent, issues);
  const c = coach(r.spec, intent, undefined, samples);
  const after = coach(fixAll(r.spec, intent, undefined, samples).spec, intent, undefined, samples).score;
  const types = [...walk(r.spec)].map(([, el]) => el.type);
  const votes = human.filter((j) => j.intent === intent);
  const rend = render[intent];
  const pal = choosePalette("tool", intent);
  const useLLM = !!judge && calls < MAX_CALLS;
  if (useLLM) calls++;
  const ev = await evaluate(r.spec, intent, {
    issues,
    paletteProblems: checkPalette(pal),
    paletteInfo: pal.name ?? pal.id,
    a11yViolations: rend?.a11y,
    a11ySummary: rend ? `渲染后 axe 检查 ${rend.a11y.reduce((a: number, v: any) => a + v.nodes, 0)} 处违规（键盘可达、焦点、标签按组件设计统一处理）` : undefined,
    define: (id) => metricById(id)?.define,
    precedent: human.filter((j) => similar(intent, j.intent) > 0.3).reverse(),
    weights: cal.n ? cal.weights : undefined,
    threshold: cal.n ? cal.threshold : undefined,
    screenshot: useLLM && rend?.shot ? readFileSync(rend.shot).toString("base64") : undefined,
  }, useLLM ? judge : undefined);
  lines.push({
    intent, path: r.path, score: sc.total, coach: c.score, afterFix: after,
    errors: issues.filter((i) => i.severity === "error").map((i) => i.rule), warns: issues.filter((i) => i.severity === "warn").map((i) => i.rule),
    eval: { by: ev.by, verdict: ev.verdict, weakest: ev.weakest, scores: ev.scores, evidence: ev.evidence, strengths: ev.strengths, exemplars: ev.exemplars, error: ev.error },
    rulesOnly: useLLM ? verdictOf(ruleScores(r.spec, { issues, paletteProblems: checkPalette(pal), a11yViolations: rend?.a11y }).scores).verdict : undefined,
    a11y: rend ? rend.a11y.reduce((a, v) => a + v.nodes, 0) : null,
    type: rend?.type ? { sizes: rend.type.sizes.length, offScale: rend.type.offScaleN, offRole: rend.type.offRoleN, maxLine: rend.type.maxLine, examples: [...rend.type.offScale, ...rend.type.offRole].slice(0, 4) } : null, pageErrors: rend?.pageErrors.length ?? null,
    blocks: types.length, types: [...new Set(types)],
    human: { keep: votes.filter((v) => v.decision === "keep").length, reject: votes.filter((v) => v.decision === "reject").length, reasons: votes.flatMap((v) => v.reasons) },
    ms: Math.round(performance.now() - t0),
  });
}
writeFileSync(`${DIR}/runs/${stamp}.jsonl`, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");

const avg = (xs: number[]) => Math.round((xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)) * 10) / 10;
const crit = Object.keys(lines[0].eval.scores) as CriterionId[];
const summary = {
  at: stamp,
  intents: lines.length,
  avgScore: avg(lines.map((l) => l.score)),
  avgAfterFix: avg(lines.map((l) => l.afterFix)),
  evalKeep: lines.filter((l) => l.eval.verdict === "keep").length,
  byCriterion: Object.fromEntries(crit.map((k) => [k, avg(lines.map((l) => l.eval.scores[k]))])),
  a11yNodes: args.has("--render") ? lines.reduce((a, l) => a + (l.a11y ?? 0), 0) : null,
  withErrors: lines.filter((l) => l.errors.length).length,
  badPalettes: palettes.filter((p) => checkPalette(p).length).map((p) => p.id),
  judgments: human.length,
  judgmentsWithPage: withSpec.length,
  agreement: cal.agreement,
  llmCalls: calls,
  byIntent: Object.fromEntries(lines.map((l) => [l.intent, { score: l.score, errors: l.errors.length, verdict: l.eval.verdict, by: l.eval.by, a11y: l.a11y, type: l.type ? { offScale: l.type.offScale, offRole: l.type.offRole, maxLine: l.type.maxLine } : undefined }])),
};
writeFileSync(`${DIR}/latest.json`, JSON.stringify(summary, null, 2));

/* ── regressions vs baseline ── */
const basePath = `${DIR}/baseline.json`;
const regressions: string[] = [];
if (existsSync(basePath) && !args.has("--baseline")) {
  const base = JSON.parse(readFileSync(basePath, "utf8"));
  for (const [intent, now] of Object.entries<any>(summary.byIntent)) {
    const was = base.byIntent?.[intent];
    if (!was) continue;
    if (now.score < was.score - 5) regressions.push(`${intent}：分数 ${was.score} → ${now.score}`);
    if (now.errors > (was.errors ?? 0)) regressions.push(`${intent}：错误 ${was.errors} → ${now.errors}`);
    // verdicts are only comparable between the same kind of judge (rules vs rules+llm); an LLM run is not a regression of a rules baseline
    if ((was.by ?? "rules") === now.by && was.verdict === "keep" && now.verdict === "reject") regressions.push(`${intent}：评审从“采用”变成“不要”`);
    if (now.type && was.type && now.type.offScale > was.type.offScale) regressions.push(`${intent}：不在字号阶梯上的文字 ${was.type.offScale} → ${now.type.offScale}`);
    if (now.type && was.type && now.type.offRole > was.type.offRole) regressions.push(`${intent}：不是文字角色的颜色 ${was.type.offRole} → ${now.type.offRole}`);
    if (now.type && now.type.maxLine > 48 && (!was.type || was.type.maxLine <= 48)) regressions.push(`${intent}：段落一行 ${now.type.maxLine} 字，超过 48`);
    if (now.a11y != null && was.a11y != null && now.a11y > was.a11y) regressions.push(`${intent}：无障碍问题 ${was.a11y} → ${now.a11y}`);
  }
  for (const id of summary.badPalettes) if (!base.badPalettes?.includes(id)) regressions.push(`配色 ${id} 出现对比度问题`);
}
const wroteBase = args.has("--baseline") || !existsSync(basePath);
if (wroteBase) writeFileSync(basePath, JSON.stringify(summary, null, 2));

/* ── hand-off file for the next session (human or agent) ── */
const weakest = Object.entries(summary.byCriterion).sort((a, b) => (a[1] as number) - (b[1] as number)).slice(0, 2).map(([k, v]) => `${k} ${v}`);
if (!existsSync(`${DIR}/PROGRESS.md`)) writeFileSync(`${DIR}/PROGRESS.md`, "# Harness 进度（每次运行追加一行，下一次会话先读这里）\n\n| 时间 | 页面 | 规则均分 | 评审采用 | 最弱两项 | 无障碍 | 人工判断（带快照） | 评审与人一致 | 退步 |\n|---|---|---|---|---|---|---|---|---|\n");
appendFileSync(`${DIR}/PROGRESS.md`, `| ${stamp} | ${summary.intents} | ${summary.avgScore} | ${summary.evalKeep}/${summary.intents} | ${weakest.join("，")} | ${summary.a11yNodes ?? "未渲染"} | ${summary.judgments}（${summary.judgmentsWithPage}） | ${summary.agreement == null ? "数据不够" : summary.agreement + "%"} | ${regressions.length} |\n`);

/* ── report ── */
const W = (s: string) => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);
const pad = (s: string, n: number) => s + " ".repeat(Math.max(0, n - W(s)));
console.log(`\n${pad("意图", 34)} 分数 修后 评审  最弱          无障碍  人工`);
for (const l of lines) console.log(`${pad(l.intent.slice(0, 16), 34)} ${String(l.score).padStart(4)} ${String(l.afterFix).padStart(4)} ${pad(l.eval.verdict === "keep" ? "采用" : "不要", 5)} ${pad(l.eval.weakest.join(",") || "-", 13)} ${String(l.a11y ?? "-").padStart(5)}  ${l.human.keep}/${l.human.reject}`);
console.log(`\n规则均分 ${summary.avgScore} · 评审采用 ${summary.evalKeep}/${summary.intents} · 各项均分 ${Object.entries(summary.byCriterion).map(([k, v]) => `${k} ${v}`).join(" ")}`);
console.log(`人工判断 ${summary.judgments} 条（带页面快照 ${summary.judgmentsWithPage}）· 评审与人一致率 ${summary.agreement == null ? "数据不够" : summary.agreement + "%"} · 模型调用 ${calls}/${MAX_CALLS}`);
const typed = lines.filter((l) => l.type);
if (typed.length) {
  const offS = typed.reduce((n, l) => n + l.type.offScale, 0), offR = typed.reduce((n, l) => n + l.type.offRole, 0), maxL = Math.max(...typed.map((l) => l.type.maxLine));
  console.log(`设计规范（渲染后）：不在字号阶梯上的文字 ${offS} 处 · 不是文字角色的颜色 ${offR} 处 · 段落最长一行 ${maxL} 字（上限 48）`);
  for (const l of typed.filter((l) => l.type.offScale || l.type.offRole).slice(0, 5)) console.log(`  · ${l.intent.slice(0, 12)}：${l.type.examples.join("；")}`);
}
// good-page patterns from outside studies (exemplars.ts): free, runs every time
const exm = lines.filter((l) => l.eval.exemplars?.kind);
const exHas = exm.reduce((n, l) => n + l.eval.exemplars.has.length, 0), exAll = exm.reduce((n, l) => n + l.eval.exemplars.has.length + l.eval.exemplars.misses.length, 0);
console.log(`好页面样本（外部研究）：${exHas}/${exAll} 条做到了${exm.some((l) => l.eval.exemplars.misses.length) ? "；缺：" + exm.filter((l) => l.eval.exemplars.misses.length).map((l) => `${l.intent.slice(0, 10)}→${l.eval.exemplars.misses.join(",")}`).join("；") : ""}`);
const judged = lines.filter((l) => l.eval.by === "rules+llm");
if (args.has("--llm")) {
  const errs = lines.filter((l) => l.eval.error);
  console.log(`\n模型评审：${judged.length}/${lines.length} 页成功${errs.length ? `；失败 ${errs.length}：${errs[0].eval.error}` : ""}`);
  const flipped = judged.filter((l) => l.rulesOnly === "keep" && l.eval.verdict === "reject");
  console.log(`规则说“采用”、模型说“不要”的：${flipped.length} 页`);
  // sample the good parts: what the model says each page does well, kept across runs so they can be reused
  const good = judged.flatMap((l) => (l.eval.strengths ?? []).map((t: string) => ({ at: stamp, intent: l.intent, kind: l.eval.exemplars?.kind ?? null, strength: t })));
  if (good.length) appendFileSync(`${DIR}/strengths.jsonl`, good.map((g) => JSON.stringify(g)).join("\n") + "\n");
  console.log(`模型写下的“做得好的地方”：${good.length} 条（累积在 harness/strengths.jsonl）`);
  for (const g of good.slice(0, 6)) console.log(`  + ${g.intent.slice(0, 12)}：${g.strength.slice(0, 80)}`);
  for (const l of flipped) console.log(`  · ${l.intent}：最弱 ${l.eval.weakest.join("、") || "-"}；${Object.values(l.eval.evidence).flat().slice(-2).join(" / ").slice(0, 160)}`);
}
if (regressions.length) {
  console.log(`\n退步 ${regressions.length} 处：\n  ${regressions.join("\n  ")}`);
  process.exit(1);
}
console.log(wroteBase ? "\n已写入基线 harness/baseline.json。" : "\n没有退步。");
