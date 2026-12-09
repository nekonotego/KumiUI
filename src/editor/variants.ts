/**
 * "AI 参考方案": alternative arrangements of the current page, computed by rules
 * (instant, no model). Each one is scored by lint so the user can compare before applying.
 * The editor can also ask the model (/api/generate) for one more option.
 */
import { metaOf } from "../catalog/defs";
import { lint } from "../engine/lint";
import { score } from "../engine/score";
import { walk, type Spec } from "../engine/spec";
import { rebalance } from "./ops";
import { enforceLocks } from "../engine/locks";
import type { Taste } from "../taste/taste";
import { effective } from "../taste/taste";

export interface Variant {
  id: string;
  name: string;
  why: string;
  spec: Spec;
  density?: "compact" | "comfortable";
  score: number;
}

const clone = (s: Spec): Spec => JSON.parse(JSON.stringify(s));
const hosts = (s: Spec) => [...walk(s)].filter(([, e]) => ["Page", "Section", "Band"].includes(e.type)).map(([k]) => k);
const rowHas = (s: Spec, rowKey: string, type: string) => s.elements[rowKey]?.children?.some((c) => s.elements[c]?.type === type);

function tableFirst(spec: Spec): Spec | null {
  const s = clone(spec);
  let changed = false;
  for (const h of hosts(s)) {
    const kids = s.elements[h].children;
    const ti = kids.findIndex((k) => rowHas(s, k, "DataTable"));
    const si = kids.findIndex((k) => rowHas(s, k, "StatGroup"));
    if (ti > si + 1 && si >= 0) {
      const [row] = kids.splice(ti, 1);
      kids.splice(si + 1, 0, row);
      changed = true;
    }
  }
  return changed ? s : null;
}

function sideBySide(spec: Spec): Spec | null {
  const s = clone(spec);
  let changed = false;
  for (const h of hosts(s)) {
    const kids = s.elements[h].children;
    for (let i = 0; i < kids.length - 1; i++) {
      const a = s.elements[kids[i]], b = s.elements[kids[i + 1]];
      if (a?.type !== "Row" || b?.type !== "Row" || a.children.length !== 1 || b.children.length !== 1) continue;
      const ta = s.elements[a.children[0]]?.type, tb = s.elements[b.children[0]]?.type;
      const ma = metaOf(ta)?.span?.min ?? 12, mb = metaOf(tb)?.span?.min ?? 12;
      if (ma <= 6 && mb <= 6 && !["FilterBar", "StatGroup"].includes(ta) && !["FilterBar", "StatGroup"].includes(tb)) {
        a.children.push(b.children[0]);
        a.props.spans = [7, 5];
        rebalance(s, kids[i]);
        delete s.elements[kids[i + 1]];
        kids.splice(i + 1, 1);
        changed = true;
      }
    }
  }
  return changed ? s : null;
}

function mainWide(spec: Spec): Spec | null {
  const s = clone(spec);
  let changed = false;
  for (const h of hosts(s)) {
    const kids = s.elements[h].children;
    for (let i = 0; i < kids.length; i++) {
      const r = s.elements[kids[i]];
      if (r?.type !== "Row" || r.children.length !== 2) continue;
      const [a, b] = r.children;
      if (!["LineChart", "Kanban", "DataTable", "MonthGrid"].includes(s.elements[a].type)) continue;
      // lead block gets its own row; the supporting block moves under it, full width
      r.children = [a];
      r.props.spans = [12];
      const nk = `${kids[i]}-split`;
      s.elements[nk] = { type: "Row", props: { spans: [12] }, children: [b] };
      kids.splice(i + 1, 0, nk);
      changed = true;
      i++;
    }
  }
  return changed ? s : null;
}

function withoutDecor(spec: Spec): Spec | null {
  const s = clone(spec);
  const drop = [...walk(s)].filter(([, e]) => ["Badge", "Alert", "TiltCard"].includes(e.type)).map(([k]) => k);
  if (!drop.length) return null;
  for (const k of drop) {
    for (const el of Object.values(s.elements)) {
      const i = el.children.indexOf(k);
      if (i >= 0) {
        el.children.splice(i, 1);
        if (el.type === "Row") (el.props.spans as number[]).splice(i, 1), rebalance(s, Object.keys(s.elements).find((x) => s.elements[x] === el)!);
      }
    }
    delete s.elements[k];
  }
  return s;
}

const STRATEGIES: Record<string, (s: Spec) => Spec | null> = { table: tableFirst, wide: mainWide, pair: sideBySide, plain: withoutDecor };

/** apply one named arrangement (used by the pipeline when the human keeps choosing it) */
export function applyStrategy(spec: Spec, id: string): Spec | null {
  const f = STRATEGIES[id];
  if (!f) return null;
  const out = f(spec);
  return out ? enforceLocks(spec, out).spec : null;
}

export function variantsOf(spec: Spec, intent: string, taste?: Taste): Variant[] {
  const mk = (id: string, name: string, why: string, v: Spec | null, density?: Variant["density"]): Variant | null => {
    if (!v) return null;
    const locked = enforceLocks(spec, v).spec; // human locks survive every arrangement
    const issues = lint(locked, undefined, taste);
    return { id, name, why, spec: locked, density, score: score(locked, intent, issues).total };
  };
  const list = [
    mk("current", "当前", "你现在的排法", spec),
    mk("table", "明细优先", "表格紧跟在关键数字后面：适合每天要逐条核对的人", tableFirst(spec)),
    mk("wide", "主视图独占一行", "趋势图/看板拉满宽度，辅助块移到下面：适合大屏、投影", mainWide(spec)),
    mk("pair", "并排紧凑", "把相邻的窄块并排，减少滚动；同时切到紧凑密度", sideBySide(spec) ?? spec, "compact"),
    mk("plain", "去掉装饰", "删掉徽章、提示条和展示卡片，只留数据", withoutDecor(spec)),
  ].filter(Boolean) as Variant[];
  // what the human keeps choosing goes first
  const pref = taste ? effective(taste).preferStrategies : [];
  return list.sort((a, b) => (a.id === "current" ? -1 : b.id === "current" ? 1 : (pref.includes(b.id) ? 1 : 0) - (pref.includes(a.id) ? 1 : 0)));
}
