/**
 * 指标口径库 (metric definitions). The part of KumiUI that is hard to copy: not how a number looks,
 * but whether it is the RIGHT number for that industry.
 *
 * Each metric knows:
 *   match     which labels people use for it (“销售额”“GMV”“売上”…)
 *   bind      how to compute it from a dataset (field, aggregation, filter), found by field kind + name
 *   define    one sentence shown next to the number (“不含已退款和已取消的订单”)
 *   pitfalls  the usual wrong ways to compute it — what rule MET01 catches and the coach fixes
 *
 * Open core ships the general metrics; industry sets (电商 / SaaS / 客服 / 库存 / 财务) are the paid library.
 */
import type { DatasetProfile } from "./infer";
import type { Agg, Where } from "../lib/data";
import { trIn } from "../i18n/ui";
const tr = trIn("engine");

export interface StatItemSpec {
  label: string;
  field?: string;
  agg: Agg;
  format: "currency" | "integer" | "number" | "percent";
  where?: Where;
  metric: string;
}

export interface Metric {
  id: string;
  industry: "通用" | "电商" | "SaaS" | "客服" | "库存" | "财务"; // i18n-skip
  name: string;
  match: RegExp;
  define: string;
  pitfalls: string[];
  /** canonical stat item for this dataset, or null if the data cannot support the metric */
  bind(p: DatasetProfile): StatItemSpec | null;
  pro?: boolean;
}

const f = (p: DatasetProfile, kind: string, re?: RegExp) => p.fields.find((x) => x.kind === kind && (!re || re.test(x.name)))?.name ?? (re ? undefined : undefined);
const byName = (p: DatasetProfile, re: RegExp) => p.fields.find((x) => re.test(x.name))?.name;
const statusField = (p: DatasetProfile) => p.fields.find((x) => x.kind === "status");
const BAD = /(?<!部分)退款|取消|关闭|待付款|未付款|refund|cancel|void|unpaid|pending payment|返品|キャンセル|未入金/i;
const OPEN = /新建|处理中|待回复|待办|进行|open|pending|new|未対応|対応中/i;
const badValues = (p: DatasetProfile) => (statusField(p)?.values ?? []).filter((v) => BAD.test(v));
const notBad = (p: DatasetProfile): Where | undefined => {
  const st = statusField(p);
  const bad = badValues(p);
  if (!st || !bad.length) return undefined;
  const ok = (st.values ?? []).filter((v) => !BAD.test(v));
  return { field: st.name, op: "in", value: ok };
};

export const METRICS: Metric[] = [
  {
    id: "ecom.gmv",
    industry: "电商", // i18n-skip
    name: tr("销售额"),
    match: /销售额|营收|营业额|gmv|revenue|sales|売上/i,
    define: tr("已付款订单的金额合计，不含待付款、已退款和已取消的订单。"),
    pitfalls: [tr("把待付款、已退款、已取消的订单也加进去"), tr("按含税/不含税混算")],
    pro: true,
    bind(p) {
      const amt = f(p, "currency");
      if (!amt || !byName(p, /order|订单|注文/i)) return null;
      return { label: tr("销售额"), field: amt, agg: "sum", format: "currency", where: notBad(p), metric: "ecom.gmv" };
    },
  },
  {
    id: "ecom.aov",
    industry: "电商", // i18n-skip
    name: tr("客单价"),
    match: /客单价|aov|平均订单|average order|客単価|平均注文/i,
    define: tr("已付款订单的平均金额（销售额 ÷ 已付款订单数）。"),
    pitfalls: [tr("分母包含退款单，客单价被拉低"), tr("用中位数和平均数混着比")],
    pro: true,
    bind(p) {
      const amt = f(p, "currency");
      if (!amt || !byName(p, /order|订单|注文/i)) return null;
      return { label: tr("客单价"), field: amt, agg: "avg", format: "currency", where: notBad(p), metric: "ecom.aov" };
    },
  },
  {
    id: "ecom.refund_rate",
    industry: "电商", // i18n-skip
    name: tr("退款率"),
    match: /退款率|refund rate|返品率/i,
    define: tr("退款订单占全部订单的比例。"),
    pitfalls: [tr("只显示退款笔数，看不出是订单多了还是问题多了")],
    pro: true,
    bind(p) {
      const st = statusField(p);
      const bad = (st?.values ?? []).filter((v) => /退款|refund|返品/i.test(v));
      if (!st || !bad.length) return null;
      return { label: tr("退款率"), agg: "share", format: "percent", where: { field: st.name, op: "in", value: bad }, metric: "ecom.refund_rate" };
    },
  },
  {
    id: "saas.mrr",
    industry: "SaaS", // i18n-skip
    name: "MRR",
    match: /mrr|月经常性收入|月度经常收入/i,
    define: tr("期末那一天的月度经常性收入。它是时点值，不能按天相加。"),
    pitfalls: [tr("按天求和，得到一个比真实大几十倍的数字")],
    pro: true,
    bind(p) {
      const m = byName(p, /mrr/i);
      return m ? { label: "MRR", field: m, agg: "last", format: "currency", metric: "saas.mrr" } : null;
    },
  },
  {
    id: "saas.active",
    industry: "SaaS", // i18n-skip
    name: tr("活跃用户"),
    match: /活跃用户|active users|dau|mau|アクティブ/i,
    define: tr("期末那一天的活跃用户数（时点值）。"),
    pitfalls: [tr("把每天的活跃用户加起来")],
    pro: true,
    bind(p) {
      const m = byName(p, /active|活跃/i);
      return m ? { label: tr("活跃用户"), field: m, agg: "last", format: "integer", metric: "saas.active" } : null;
    },
  },
  {
    id: "support.first_response",
    industry: "客服", // i18n-skip
    name: tr("首次响应（中位数）"),
    match: /首次响应|响应时间|first response|初回応答/i,
    define: tr("一半的工单在这个时间内得到第一次回复。用中位数，几张拖了很久的单不会把数字拉偏。"),
    pitfalls: [tr("用平均数：一张拖了 30 小时的单就能让平均翻倍，看起来大家都很慢")],
    pro: true,
    bind(p) {
      const h = byName(p, /response|响应|hour|时长/i);
      return h ? { label: tr("首次响应（中位数，小时）"), field: h, agg: "median", format: "number", metric: "support.first_response" } : null;
    },
  },
  {
    id: "support.backlog",
    industry: "客服", // i18n-skip
    name: tr("未关闭工单"),
    match: /未关闭|积压|backlog|^open$|open tickets|未対応|未解決|未完了/i,
    define: tr("还没解决或关闭的工单数。"),
    pitfalls: [tr("把“已解决”也算进去")],
    pro: true,
    bind(p) {
      const st = statusField(p);
      const open = (st?.values ?? []).filter((v) => OPEN.test(v));
      return st && open.length ? { label: tr("未关闭"), agg: "count", format: "integer", where: { field: st.name, op: "in", value: open }, metric: "support.backlog" } : null;
    },
  },
  {
    id: "fin.net",
    industry: "财务", // i18n-skip
    name: tr("结余"),
    match: /结余|净额|净收入|net|balance|収支|残高/i,
    define: tr("收入减支出（带符号金额的合计）。"),
    pitfalls: [tr("支出存成正数时直接相加，结余被算成“收入 + 支出”")],
    bind(p) {
      const amt = p.fields.find((x) => x.kind === "currency" && x.signed)?.name;
      return amt ? { label: tr("结余"), field: amt, agg: "sum", format: "currency", metric: "fin.net" } : null;
    },
  },
  {
    id: "gen.count",
    industry: "通用", // i18n-skip
    name: tr("记录数"),
    match: /^(笔数|条数|记录数|订单数|count|records|record count|entries|件数|レコード数)$/i,
    define: tr("当前筛选条件下的记录条数。"),
    pitfalls: [],
    bind: () => ({ label: tr("笔数"), agg: "count", format: "integer", metric: "gen.count" }),
  },
];

export const metricById = (id?: string | null) => METRICS.find((m) => m.id === id);
export const metricForLabel = (label: string) => METRICS.find((m) => m.match.test(label));

/** compare an existing stat item to the metric's definition; returns what is wrong, or null */
export function auditItem(item: { label: string; field?: string | null; agg: string; where?: Where | null }, p: DatasetProfile): { metric: Metric; canonical: StatItemSpec; problem: string } | null {
  const m = metricForLabel(item.label);
  if (!m) return null;
  const c = m.bind(p);
  if (!c) return null;
  const set = (w?: Where | null) => (w ? (w.op === "in" ? [...(w.value as unknown[])].map(String).sort().join("|") : `${w.op}:${w.value}`) : "");
  const sameWhere = (!item.where && !c.where) || (!!item.where && !!c.where && item.where.field === c.where.field && (set(item.where) === set(c.where) || (item.where.op === "neq" && !(c.where.value as unknown[]).map(String).includes(String(item.where.value)))));
  if (item.agg === c.agg && (item.field ?? null) === (c.field ?? null) && sameWhere) return null;
  let problem = tr("「{label}」的算法和口径不一致：{define}", { label: item.label, define: m.define });
  if (item.agg !== c.agg) problem += tr("（现在是 {agg}，应该是 {want}）", { agg: item.agg, want: c.agg });
  else if (!sameWhere && c.where) problem += tr("（缺少过滤条件）");
  if (m.pitfalls[0]) problem += tr(" 常见错误：{pitfall}。", { pitfall: m.pitfalls[0] });
  return { metric: m, canonical: { ...c, label: item.label }, problem };
}
