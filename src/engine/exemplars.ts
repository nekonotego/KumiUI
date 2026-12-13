/**
 * Good-page exemplars: what the good version of each page kind does, taken from public, citable studies and design
 * systems (not from our own taste). Two uses:
 *  1. the LLM judge gets them as "what a 5 looks like" for this kind of page, so it has a positive reference and
 *     not only a list of faults;
 *  2. the harness checks them on every page and reports which good patterns a page has and which it misses.
 * A pattern is a hint, not a lint error: missing one never fails a page, it only shows where the page is ordinary.
 */
import type { Spec } from "./spec";
import { readIntent } from "./infer";
import { trIn } from "../i18n/ui";
const tr = trIn("engine");

export type PageKind = "list" | "report" | "dashboard" | "landing" | "steps";

export interface Exemplar {
  id: string;
  kind: PageKind;
  /** what the good version does, in one sentence the judge can read */
  says: string;
  source: { name: string; url: string };
  /** true when the page already does it; undefined when it cannot be checked from the spec */
  check?: (v: SpecView) => boolean;
}

export interface SpecView {
  spec: Spec;
  /** content elements in reading order (layout wrappers removed) */
  order: { key: string; type: string; props: any }[];
  types: string[];
  intent: string;
}

const LAYOUT = new Set(["Shell", "Page", "Row", "Panel", "Site", "Section", "Band", "Screens", "Screen"]);
export function view(spec: Spec, intent = ""): SpecView {
  const order: SpecView["order"] = [];
  const walk = (k: string) => {
    const el = spec.elements[k];
    if (!el) return;
    if (!LAYOUT.has(el.type)) order.push({ key: k, type: el.type, props: el.props ?? {} });
    for (const c of el.children ?? []) walk(c);
  };
  walk(spec.root);
  return { spec, order, types: order.map((o) => o.type), intent: readIntent(intent) };
}
const pages = (v: SpecView) => Object.values(v.spec.elements).filter((e) => e.type === "Page") as { props: any }[];
const firstIndex = (v: SpecView, ...t: string[]) => v.order.findIndex((o) => t.includes(o.type));
const CHARTS = ["LineChart", "BarList", "Heatmap", "MonthGrid", "ProgressList", "GoalRing", "PeriodCompare", "Forecast", "Pivot", "Funnel", "Anomalies"];

const POLARIS = { name: "Shopify Polaris: Resource index layout / Index table", url: "https://polaris-react.shopify.com/patterns/resource-index-layout" };
const WBR = { name: "Commoncog: The Amazon Weekly Business Review", url: "https://commoncog.com/the-amazon-weekly-business-review/" };
const DDP = { name: "Bach et al., Dashboard Design Patterns (144 dashboards)", url: "https://dashboarddesignpatterns.github.io/patterns.html" };
const EM = { name: "Evil Martians: 100 dev tool landing pages", url: "https://evilmartians.com/chronicles/we-studied-100-devtool-landing-pages-here-is-what-actually-works-in-2025" };
const GOVUK = { name: "GOV.UK Service Manual: form structure (one thing per page)", url: "https://www.gov.uk/service-manual/design/form-structure" };
const NNG_EMPTY = { name: "NN/g: Designing empty states in complex applications", url: "https://www.nngroup.com/articles/empty-state-interface-design/" };

export const EXEMPLARS: Exemplar[] = [
  // ── list / index ──
  { id: "list.table-first", kind: "list", source: POLARIS, says: tr("单栏从上到下：标题和整页操作 → 筛选和排序 → 记录本身；记录是主角，不被图表挤到下面。"),
    check: (v) => { const t = firstIndex(v, "DataTable", "Kanban", "Inbox"); return t >= 0 && v.order.slice(0, t).filter((o) => CHARTS.includes(o.type)).length === 0; } },
  { id: "list.filters-above", kind: "list", source: POLARIS, says: tr("筛选、搜索紧贴在列表上方，作用于下面的列表。"),
    check: (v) => { const f = firstIndex(v, "FilterBar"), t = firstIndex(v, "DataTable", "Kanban", "Inbox"); return f >= 0 && t > f; } },
  { id: "list.count-in-heading", kind: "list", source: POLARIS, says: tr("标题说明是什么记录、一共多少条；只显示一部分时要说出来（“本周热卖”而不是“商品”）。"),
    check: (v) => pages(v).some((p) => /\d/.test(String(p.props?.subtitle ?? ""))) },
  { id: "list.bulk-verb-noun", kind: "list", source: POLARIS, says: tr("批量操作用“动词 + 名词”（批量发货、导出订单）。"),
    check: (v) => pages(v).every((p) => ((p.props as any)?.actions ?? []).every((a: any) => String(a.label).length >= 2)) },
  { id: "list.paginate", kind: "list", source: POLARIS, says: tr("超过 50 条就分页；能排序，默认按最新。"),
    check: (v) => v.order.filter((o) => o.type === "DataTable").every((o) => !!o.props.sort && (o.props.pageSize ?? 0) > 0 && o.props.pageSize <= 50) },
  { id: "list.empty-explains", kind: "list", source: NNG_EMPTY, says: tr("没有结果时说明原因（筛选太窄 / 还没有数据）并给出下一步，而不是一片空白。") },

  // ── weekly / monthly report ──
  { id: "report.score-first", kind: "report", source: WBR, says: tr("先给“比分”：第一屏就是本期结果和对比，筛选、明细放后面。"),
    check: (v) => { const i = firstIndex(v, "PeriodCompare", "StatGroup"); return i === 0 || (i > 0 && !v.order.slice(0, i).some((o) => o.type === "FilterBar")); } },
  { id: "report.period-matches", kind: "report", source: WBR, says: tr("周报比的是周（本周 vs 上周），月报比的是月；对比窗口和报告周期一致。"),
    check: (v) => { const weekly = /周报|本周|每周|weekly/i.test(v.intent); const pc = v.order.find((o) => o.type === "PeriodCompare"); return !pc || (weekly ? pc.props.days === 7 : true); } },
  { id: "report.trend-context", kind: "report", source: WBR, says: tr("每个数字带最近几周的走势（6 周）和更长的走势（12 个月），一眼看出是不是常态。"),
    check: (v) => v.order.some((o) => o.type === "LineChart" && o.props.bucket === "week") },
  { id: "report.year-ago", kind: "report", source: WBR, says: tr("和去年同期比，排除季节性；数据不够一年时要写明“没有去年同期”。"),
    check: (v) => v.order.some((o) => o.type === "PeriodCompare" && o.props.yearAgo) },
  { id: "report.few-visual-types", kind: "report", source: WBR, says: tr("图表种类少（3 种以内）、每周格式不变，读的人靠熟悉感一眼看出异常。"),
    check: (v) => new Set(v.types.filter((t) => CHARTS.includes(t))).size <= 3 },
  { id: "report.exceptions", kind: "report", source: WBR, says: tr("按例外驱动：只把偏离常态的点拎出来讲，没有异常就说“没什么要看的”。"),
    check: (v) => v.types.includes("Anomalies") },

  // ── dashboard ──
  { id: "dash.stratified", kind: "dashboard", source: DDP, says: tr("分层布局：上面是总览数字，下面才是细节和明细。"),
    check: (v) => { const s = firstIndex(v, "StatGroup", "PeriodCompare", "GoalRing"); const d = firstIndex(v, "DataTable"); return s >= 0 && (d < 0 || s < d); } },
  { id: "dash.update-info", kind: "dashboard", source: DDP, says: tr("写明数据来源和截至时间，读的人知道数字有多新。"),
    check: (v) => pages(v).some((p) => /截至|更新|来源|as of|updated|source|時点|出典/i.test(String(p.props?.subtitle ?? "")) /* i18n-skip */) },
  { id: "dash.definitions", kind: "dashboard", source: DDP, says: tr("指标附口径（算法、排除了什么），需要时可以查看，不占主画面。"),
    check: (v) => v.order.filter((o) => o.type === "StatGroup").every((o) => (o.props.items ?? []).some((it: any) => it.metric)) },
  { id: "dash.grouped", kind: "dashboard", source: DDP, says: tr("相关的放在一起（同一行、同一组），不相关的用留白隔开。") },

  // ── product landing ──
  { id: "landing.order", kind: "landing", source: EM, says: tr("顺序：开场 → 可信度（数字或客户）→ 功能（从用户的问题讲起）→ 证言 → 价格 / 常见问题 → 收尾行动。"),
    check: (v) => { const h = firstIndex(v, "Hero"), tr = firstIndex(v, "EvidenceStrip", "Quote"), f = firstIndex(v, "FeatureTabs", "FeatureList"), p = firstIndex(v, "PlanPicker", "Accordion"); return h === 0 && tr > h && f > tr && (p < 0 || p > f); } },
  { id: "landing.two-ctas", kind: "landing", source: EM, says: tr("开场两个按钮：主按钮说具体动作（“开始搭建”“下载”），次按钮更轻（看文档、GitHub）；不用笼统的“开始使用”。"),
    check: (v) => { const h = v.order.find((o) => o.type === "Hero"); const a = h?.props.actions ?? []; return a.length === 2 && a.some((x: any) => x.primary) && !a.some((x: any) => /^(开始使用|了解更多|立即体验|get started|learn more)$/i.test(x.label)); } },
  { id: "landing.show-product", kind: "landing", source: EM, says: tr("尽早给看产品本身：可以跑的命令或代码、真实界面，而不是概念图。"),
    check: (v) => { const i = firstIndex(v, "CommandSnippet", "Screens", "CompareSlider"); return i >= 0 && i <= 3; } },
  { id: "landing.final-cta", kind: "landing", source: EM, says: tr("页尾前有一个独立的收尾区：一句话 + 一个按钮。"),
    check: (v) => { const f = firstIndex(v, "Footer"); return f > 0 && v.order[f - 1]?.type === "Button"; } },
  { id: "landing.specific-copy", kind: "landing", source: EM, says: tr("用具体数字和可运行的东西代替口号；功能标题不写成广告语。") },

  // ── steps / onboarding / import ──
  { id: "steps.one-thing", kind: "steps", source: GOVUK, says: tr("每一步只做一件事：告诉一条信息、做一个决定或回答一个问题。") },
  { id: "steps.progress", kind: "steps", source: GOVUK, says: tr("显示在第几步、一共几步。"),
    check: (v) => v.types.includes("Stepper") || v.types.includes("Checklist") },
];

export function kindOf(request: string, spec?: Spec): PageKind | null {
  const intent = readIntent(request);
  if (/(官网|落地页|landing|宣传|产品页)/i.test(intent)) return "landing";
  if (/(周报|月报|复盘|汇报|review)/i.test(intent)) return "report";
  if (/(列表|清单|一览|list|搜索|筛选)/i.test(intent) && !/(看板|仪表|dashboard)/i.test(intent)) return "list";
  if (/(分步|引导|向导|onboarding|导入|三步|步骤)/i.test(intent)) return "steps";
  if (spec && Object.values(spec.elements).some((e) => e.type === "Site")) return "landing";
  if (spec && Object.values(spec.elements).some((e) => e.type === "StatGroup")) return "dashboard";
  return null;
}

export interface ExemplarResult { kind: PageKind | null; has: string[]; misses: string[]; unchecked: string[] }
export function checkExemplars(spec: Spec, intent: string): ExemplarResult {
  const kind = kindOf(intent, spec);
  if (!kind) return { kind, has: [], misses: [], unchecked: [] };
  const v = view(spec, intent);
  const r: ExemplarResult = { kind, has: [], misses: [], unchecked: [] };
  for (const e of EXEMPLARS.filter((x) => x.kind === kind)) {
    if (!e.check) r.unchecked.push(e.id);
    else (e.check(v) ? r.has : r.misses).push(e.id);
  }
  return r;
}

/** the block the LLM judge reads: what the good version of this kind of page does */
export function exemplarBrief(intent: string, spec?: Spec): string {
  const kind = kindOf(intent, spec);
  if (!kind) return "";
  return EXEMPLARS.filter((e) => e.kind === kind).map((e) => `- ${e.says}（${e.source.name}）`).join("\n");
}
