/** Page score = 100 − lint penalty − coverage penalty (things the request asked for but the page lacks). */
import type { Issue } from "./lint";
import { walk, type Spec } from "./spec";

export interface Score {
  total: number; // 0-100
  lintPenalty: number;
  coveragePenalty: number;
  missing: string[]; // things the user asked for that the page does not have
}

/** words in the request → components that should then exist on the page */
const ASKED: [RegExp, string[], string][] = [
  [/(上传|导入|upload|import)/i, ["Upload"], "上传"],
  [/(价格|定价|套餐|方案|pricing|plan)/i, ["PlanPicker"], "价格/方案选择"],
  [/(问答|常见问题|faq)/i, ["Accordion"], "常见问题"],
  [/(看板|管道|pipeline|kanban)/i, ["Kanban"], "看板"],
  [/(趋势|走势|曲线|trend)/i, ["LineChart"], "趋势图"],
  [/(明细|表格|列表|table)/i, ["DataTable"], "明细表"],
  [/(步骤|向导|流程|wizard|step)/i, ["Stepper"], "步骤条"],
  [/(标签页|tab)/i, ["TabBar"], "标签页"],
  [/(轮播|封面|cover ?flow|carousel)/i, ["CoverFlow", "Hero"], "封面轮播"],
  [/(搜索|命令|command|⌘k)/i, ["CommandMenu", "FilterBar"], "搜索/命令面板"],
  [/(日期范围|时间范围|date range)/i, ["AxDateRange", "FilterBar"], "日期范围"],
];

export function score(spec: Spec, intent: string, issues: Issue[]): Score {
  const types = new Set([...walk(spec)].map(([, el]) => el.type));
  const missing = ASKED.filter(([re, comps]) => re.test(intent) && !comps.some((c) => types.has(c))).map(([, , label]) => label);
  const errors = issues.filter((i) => i.severity === "error").length;
  const warns = issues.length - errors;
  const lintPenalty = Math.min(70, errors * 20 + warns * 4);
  const coveragePenalty = Math.min(60, missing.length * 20) + (types.has("Alert") && types.size < 4 ? 40 : 0); // fallback page
  return { total: Math.max(0, 100 - lintPenalty - coveragePenalty), lintPenalty, coveragePenalty, missing };
}

