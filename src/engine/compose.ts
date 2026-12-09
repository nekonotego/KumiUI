/**
 * Deterministic composer: intent text + datasets → json-render spec.
 * No LLM needed. The LLM agent (scripts/agent.ts) is the flexible path;
 * this is the fast, always-on-brand path, and the fallback when the agent fails lint.
 */
import { profileAll, type Row } from "./infer";
import { recipes, type Recipe } from "./recipes";
import { SpecBuilder, withData, type Spec } from "./spec";

export interface ComposeResult {
  spec: Spec;
  used: { recipe: string; why: string }[];
  skipped: { recipe: string; why: string }[];
}

export function compose(intent: string, datasets: Record<string, Row[]>, opts: { product?: string; only?: string } = {}): ComposeResult {
  const profiles = profileAll(datasets);
  const used: ComposeResult["used"] = [];
  const skipped: ComposeResult["skipped"] = [];

  const asked = opts.only ? recipes.filter((r) => r.id === opts.only) : recipes.filter((r) => r.keywords.test(intent));
  const candidates: Recipe[] = asked.length ? asked : recipes.filter((r) => !r.needsIntent); // no keyword → let the data decide

  const b = new SpecBuilder();
  const pages: { r: Recipe; key: string }[] = [];
  for (const r of candidates) {
    const sel = r.select(profiles);
    if (!sel) {
      skipped.push({ recipe: r.id, why: asked.length ? "提到了这个场景，但没有匹配形状的数据" : "数据不匹配" });
      continue;
    }
    pages.push({ r, key: r.build(b, sel, intent) });
    used.push({ recipe: r.id, why: asked.includes(r) ? "意图关键词 + 数据形状匹配" : "未识别到意图，按数据形状推断" });
  }

  if (!pages.length) {
    const key = b.el("Page", { title: "数据" }, [
      b.row([12, b.el("Alert", { title: "没有找到合适的页面模式", message: "数据缺少日期、金额或状态字段。可以补充字段，或者改用 Agent 生成。", type: "info" })]),
    ]);
    return { spec: withData({ root: key, elements: b.elements }, datasets), used, skipped };
  }

  if (pages.length === 1) return { spec: withData({ root: pages[0].key, elements: b.elements }, datasets), used, skipped };

  // several scenarios → one product with left navigation
  pages.forEach(({ r, key }) => (b.elements[key].visible = { $state: "/ui/page", eq: r.id }));
  const shell = b.el("Shell", { product: opts.product ?? "工作台", nav: pages.map(({ r }) => ({ label: r.label, value: r.id, icon: r.icon })) }, pages.map((p) => p.key));
  return { spec: withData({ root: shell, elements: b.elements }, datasets, { page: pages[0].r.id }), used, skipped };
}
