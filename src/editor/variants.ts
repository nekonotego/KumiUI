/**
 * "AI 参考方案": alternative arrangements of the current page, computed by rules
 * (instant, no model). Each one is scored by lint so the user can compare before applying.
 * The editor can also ask the model (/api/generate) for one more option.
 */
import { getByPath } from "@json-render/core";
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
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

/* ── structural arrangements: rebuild the rows instead of nudging them ── */
/** a row with one of these stays as it is: filters and key numbers on top, an app's menu beside its screens */
const TOP = ["FilterBar", "StatGroup", "Breadcrumb", "Alert", "AppSidebar"];
const spanOf = (s: Spec, k: string) => metaOf(s.elements[k]?.type)?.span;
/** a main view wants 7+ columns; a supporting block is fine at 4 */
const isMain = (s: Spec, k: string) => (spanOf(s, k)?.ideal ?? 12) >= 7 || (spanOf(s, k)?.min ?? 12) > 4;

/** take a host's rows apart: what stays on top (filters, key numbers), main views and supporting blocks, in page order */
function takeApart(s: Spec, h: string) {
  const top: string[] = [], mains: string[] = [], sides: string[] = [], rest: string[] = [];
  for (const rk of s.elements[h].children) {
    const r = s.elements[rk];
    if (r?.type !== "Row") { rest.push(rk); continue; }
    if (r.children.some((c) => TOP.includes(s.elements[c]?.type))) { top.push(rk); continue; }
    for (const c of r.children) (isMain(s, c) ? mains : sides).push(c);
    delete s.elements[rk];
  }
  return { top, mains, sides, rest };
}
function rowsOf(s: Spec, h: string, groups: { kids: string[]; spans: number[] }[]) {
  return groups.map((g, i) => {
    let k = `${h}-lay${i}`;
    while (s.elements[k]) k += "x";   // never overwrite a row that stayed (filters, key numbers)
    s.elements[k] = { type: "Row", props: { spans: g.spans }, children: g.kids };
    return k;
  });
}
/** supporting blocks in rows of up to `per`, widened when a block needs more room */
function sideRows(s: Spec, sides: string[], per: 2 | 3) {
  const out: { kids: string[]; spans: number[] }[] = [];
  for (let i = 0; i < sides.length; ) {
    let n = Math.min(per, sides.length - i);
    while (n > 1 && sides.slice(i, i + n).some((k) => (spanOf(s, k)?.min ?? 12) > 12 / n)) n--;
    out.push({ kids: sides.slice(i, i + n), spans: Array(n).fill(12 / n) });
    i += n;
  }
  return out;
}

/** 主栏 + 侧栏: every main view gets a supporting block beside it (8 / 4), so the page reads as two steady columns */
function rail(spec: Spec): Spec | null {
  let s = clone(spec);
  let changed = false;
  for (const h of hosts(s)) {
    if (s.elements[h].type !== "Page") continue;
    const t = clone(s);
    const before = JSON.stringify(t.elements[h].children.map((k) => t.elements[k]?.children));
    const { top, mains, sides, rest } = takeApart(t, h);
    if (mains.length < 1 || sides.length < 1) continue;
    const groups: { kids: string[]; spans: number[] }[] = [];
    const side = [...sides];
    for (const m of mains) {
      const sk = side.findIndex((k) => (spanOf(t, k)?.min ?? 12) <= 4);
      if (sk >= 0 && (spanOf(t, m)?.min ?? 12) <= 8) groups.push({ kids: [m, side.splice(sk, 1)[0]], spans: [8, 4] });
      else groups.push({ kids: [m], spans: [12] });
    }
    groups.push(...sideRows(t, side, 2));
    t.elements[h].children = [...top, ...rowsOf(t, h, groups), ...rest];
    if (JSON.stringify(t.elements[h].children.map((k) => t.elements[k]?.children)) !== before) { s = t; changed = true; }
  }
  return changed ? s : null;
}

/** 一个焦点: key numbers, then the main view alone at full width; everything else gathered below, three to a row */
function focus(spec: Spec): Spec | null {
  let s = clone(spec);
  let changed = false;
  for (const h of hosts(s)) {
    if (s.elements[h].type !== "Page") continue;
    const t = clone(s);
    const before = JSON.stringify(t.elements[h].children.map((k) => t.elements[k]?.children));
    const { top, mains, sides, rest } = takeApart(t, h);
    if (!mains.length || mains.length + sides.length < 3) continue;
    const groups = [...mains.map((m) => ({ kids: [m], spans: [12] })), ...sideRows(t, sides, 3)];
    t.elements[h].children = [...top, ...rowsOf(t, h, groups), ...rest];
    if (JSON.stringify(t.elements[h].children.map((k) => t.elements[k]?.children)) !== before) { s = t; changed = true; }
  }
  return changed ? s : null;
}

/** what stands on the screens an app does not open on (which one it opens on is read the way `Screens` does): a change there is a change nobody sees in the picture they choose from */
function offScreen(s: Spec): Set<string> {
  const out = new Set<string>();
  const add = (k: string) => { out.add(k); (s.elements[k]?.children ?? []).forEach(add); };
  for (const [, el] of walk(s)) {
    if (el.type !== "Screens") continue;
    const open = getByPath(s.state ?? {}, String(el.props.statePath ?? "/ui/nav"));
    const at = Math.max(0, ((el.props.screens ?? []) as { value: string }[]).findIndex((x) => x.value === open));
    el.children.filter((_, i) => i !== at).forEach(add);
  }
  return out;
}

/** 左右对调: in rows of two unequal blocks the narrow one moves to the left (a reading order many tools use: context, then detail) */
function flip(spec: Spec): Spec | null {
  const s = clone(spec), hidden = offScreen(s);
  let changed = false;
  for (const [k, el] of walk(s)) {
    if (hidden.has(k) || el.type !== "Row" || el.children.length !== 2) continue;
    const sp = el.props.spans as number[];
    if (sp[0] === sp[1]) continue;
    if (el.children.some((c) => TOP.includes(s.elements[c]?.type))) continue;
    s.elements[k] = { ...el, children: [el.children[1], el.children[0]], props: { ...el.props, spans: [sp[1], sp[0]] } };
    changed = true;
  }
  return changed ? s : null;
}

/** site pages: move the section holding one of `types` right after the hero */
function siteFirst(types: string[]) {
  return (spec: Spec): Spec | null => {
    const s = clone(spec);
    const site = [...walk(s)].find(([, e]) => e.type === "Site")?.[0];
    if (!site) return null;
    const kids = s.elements[site].children;
    const has = (k: string): boolean => types.includes(s.elements[k]?.type) || (s.elements[k]?.children ?? []).some(has);
    const hi = kids.findIndex((k) => s.elements[k]?.type === "Hero");
    const ti = kids.findIndex((k, i) => i > hi + 1 && ["Section", "Band"].includes(s.elements[k]?.type) && has(k));
    if (hi < 0 || ti < 0) return null;
    const [sec] = kids.splice(ti, 1);
    kids.splice(hi + 1, 0, sec);
    return s;
  };
}

const STRATEGIES: Record<string, (s: Spec) => Spec | null> = { table: tableFirst, wide: mainWide, pair: sideBySide, plain: withoutDecor, rail, focus, flip, price: siteFirst(["PlanPicker", "CompareTable"]), proof: siteFirst(["Quote", "EvidenceStrip"]) };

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
  const paired = sideBySide(spec);
  const list = [
    mk("current", tr("当前"), tr("你现在的排法"), spec),
    mk("table", tr("明细优先"), tr("表格紧跟在关键数字后面：适合每天要逐条核对的人"), tableFirst(spec)),
    mk("wide", tr("主视图独占一行"), tr("趋势图/看板拉满宽度，辅助块移到下面：适合大屏、投影"), mainWide(spec)),
    paired ? mk("pair", tr("并排紧凑"), tr("把相邻的窄块并排，减少滚动；同时切到紧凑密度"), paired, "compact")
      : mk("pair", tr("紧凑"), tr("排法不动，只收紧间距：一屏看到更多"), spec, "compact"), // nothing to set side by side, so it does not say so
    mk("plain", tr("去掉装饰"), tr("删掉徽章、提示条和展示卡片，只留数据"), withoutDecor(spec)),
    mk("rail", tr("主栏 + 侧栏"), tr("每个主视图旁边配一个辅助块（8 / 4），整页是稳定的两栏：一屏看到更多，视线不用跳"), rail(spec)),
    mk("flip", tr("左右对调"), tr("两栏的行把窄的那块放到左边：先看背景和筛选，再看细节"), flip(spec)),
    mk("price", tr("价格提前"), tr("价格方案紧跟在首屏后面：来的人多半已经想好了，直接比价"), STRATEGIES.price(spec)),
    mk("proof", tr("证据提前"), tr("引用和数据证据紧跟在首屏后面：先让人相信，再讲功能"), STRATEGIES.proof(spec)),
    mk("focus", tr("一个焦点"), tr("关键数字下面只放主视图、拉满宽度，其余辅助块收到下面三个一排：一眼看到最重要的"), focus(spec)),
  ].filter(Boolean) as Variant[];
  // what the human keeps choosing goes first
  const pref = taste ? effective(taste).preferStrategies : [];
  return list.sort((a, b) => (a.id === "current" ? -1 : b.id === "current" ? 1 : (pref.includes(b.id) ? 1 : 0) - (pref.includes(a.id) ? 1 : 0)));
}
