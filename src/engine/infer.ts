/**
 * Data profiling: look at rows and decide what each field *is*.
 * The composer and the agent prompt both use this, so the page is chosen
 * from the shape of the data, not only from the user's words.
 */
export type Row = Record<string, unknown>;

export type FieldKind =
  | "date"
  | "currency"
  | "percent"
  | "number"
  | "status"
  | "category"
  | "person"
  | "id"
  | "boolean"
  | "text";

export interface FieldProfile {
  name: string;
  kind: FieldKind;
  distinct: number;
  /** true if the numeric field has both positive and negative values (e.g. income/expense) */
  signed?: boolean;
  values?: string[]; // distinct values for status/category (<= 12)
  /** date fields: true when values carry a time of day (needed by hour-of-day views) */
  hasTime?: boolean;
}

export interface DatasetProfile {
  name: string;
  rows: number;
  fields: FieldProfile[];
}

const RE = {
  id: /(^id$|_id$|Id$|^uuid$|编号|番号)/,
  date: /(date|time|_at$|At$|day|month|日期|时间|日付)/i,
  currency: /(amount|price|cost|revenue|income|expense|balance|equity|pnl|profit|value|salary|fee|cost|close|open|^last$|sales|gmv|mrr|arr|金额|余额|收入|支出|价格|金額|価格|销售额|营收|营业额|成本|费用|单价|利润|売上|売上高|費用|原価)/i,
  percent: /(rate|ratio|pct|percent|return|ret$|weight|yield|share|率|占比|比例)/i,
  status: /(status|stage|state|phase|step|阶段|状态|ステータス)/i,
  person: /(owner|assignee|contact|user|author|by$|manager|负责人|联系人|担当)/i,
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/;

export function profileField(name: string, rows: Row[]): FieldProfile {
  const vals = rows.map((r) => r[name]).filter((v) => v !== null && v !== undefined && v !== "");
  const distinctSet = new Set(vals.map((v) => String(v)));
  const distinct = distinctSet.size;
  const base = { name, distinct };

  if (vals.length === 0) return { ...base, kind: "text" };
  if (vals.every((v) => typeof v === "boolean")) return { ...base, kind: "boolean" };
  if (RE.id.test(name)) return { ...base, kind: "id" };

  if (vals.every((v) => typeof v === "string" && ISO_DATE.test(v))) return { ...base, kind: "date", hasTime: (vals as string[]).some((v) => /[T ]\d{1,2}:\d{2}/.test(v) && !/[T ]00:00(:00)?/.test(v)) };

  if (vals.every((v) => typeof v === "number")) {
    const nums = vals as number[];
    const signed = nums.some((n) => n < 0) && nums.some((n) => n > 0);
    if (RE.percent.test(name) && nums.every((n) => Math.abs(n) <= 1.5)) return { ...base, kind: "percent", signed };
    if (RE.currency.test(name)) return { ...base, kind: "currency", signed };
    if (RE.date.test(name) && nums.every((n) => n > 1e9)) return { ...base, kind: "date" };
    return { ...base, kind: "number", signed };
  }

  const values = distinct <= 12 ? [...distinctSet] : undefined;
  if (RE.status.test(name) && distinct <= 12) return { ...base, kind: "status", values };
  if (RE.person.test(name)) return { ...base, kind: "person", values };
  if (distinct <= 12 && distinct < vals.length / 2) return { ...base, kind: "category", values };
  return { ...base, kind: "text" };
}

export function profileDataset(name: string, rows: Row[]): DatasetProfile {
  const keys = new Set<string>();
  rows.slice(0, 200).forEach((r) => Object.keys(r).forEach((k) => keys.add(k)));
  return { name, rows: rows.length, fields: [...keys].map((k) => profileField(k, rows)) };
}

export function profileAll(datasets: Record<string, Row[]>): DatasetProfile[] {
  return Object.entries(datasets).map(([k, rows]) => profileDataset(k, rows));
}

/** first field of a given kind (optionally preferring a name pattern) */
export function pick(p: DatasetProfile, kind: FieldKind | FieldKind[], prefer?: RegExp): string | undefined {
  const kinds = Array.isArray(kind) ? kind : [kind];
  const cands = p.fields.filter((f) => kinds.includes(f.kind));
  if (prefer) {
    const hit = cands.find((f) => prefer.test(f.name));
    if (hit) return hit.name;
  }
  return cands[0]?.name;
}

/** like pick, but only returns a field whose name matches */
export function pickNamed(p: DatasetProfile, kind: FieldKind | FieldKind[], re: RegExp): string | undefined {
  const kinds = Array.isArray(kind) ? kind : [kind];
  return p.fields.find((f) => kinds.includes(f.kind) && re.test(f.name))?.name;
}

/** order pipeline stages: open stages by typical sequence, won/lost last */
// generic lifecycle, works for deals, tickets, tasks, orders: start → in progress → waiting/review → done → dropped
const STAGE_ORDER = [/lead|线索|新|待办|todo|backlog|open|待付/i, /qualif|需求|确认|处理中|进行|doing|progress/i, /propos|quote|方案|报价|待回复|评审|review|waiting|已发货/i, /negot|谈判|商务/i, /won|成交|赢|解决|完成|done|resolved/i, /lost|丢|输|失败|关闭|closed|退款|cancel/i];
export function orderStages(values: string[]): string[] {
  const rank = (v: string) => {
    const i = STAGE_ORDER.findIndex((re) => re.test(v));
    return i === -1 ? 3.5 : i;
  };
  return [...values].sort((a, b) => rank(a) - rank(b));
}

export function has(p: DatasetProfile, kind: FieldKind): boolean {
  return p.fields.some((f) => f.kind === kind);
}

/** Which component fits which data shape — used in docs, prompt, and composer. */
export function suggestComponents(p: DatasetProfile): { component: string; why: string }[] {
  const out: { component: string; why: string }[] = [];
  const nums = p.fields.filter((f) => ["currency", "number", "percent"].includes(f.kind));
  if (nums.length) out.push({ component: "StatGroup", why: `数值字段 ${nums.map((f) => f.name).join(", ")} 可汇总成关键指标` });
  if (has(p, "date") && nums.length) out.push({ component: "LineChart", why: "有时间字段 + 数值字段 → 趋势" });
  if (has(p, "date") && nums.length && p.rows > 60) out.push({ component: "MonthGrid", why: "跨多个月的数值 → 月度格子" });
  if ((has(p, "category") || has(p, "person")) && nums.length) out.push({ component: "BarList", why: "分类 + 数值 → 排名/占比" });
  if (has(p, "status")) out.push({ component: "Kanban", why: "有阶段/状态字段 → 看板" });
  if (has(p, "date") && has(p, "text")) out.push({ component: "Timeline", why: "带时间的事件记录 → 时间线" });
  out.push({ component: "DataTable", why: "任何记录都可以用表格看明细" });
  return out;
}
