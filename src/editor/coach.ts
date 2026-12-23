/**
 * 设计判定 (design coach): turns the checker's findings into concrete, previewable edits.
 *
 * Every suggestion is applied to a copy of the spec, re-linted and re-scored *before* it is shown,
 * so the canvas can say "+12 分" instead of "maybe try…". Locked blocks are never touched.
 * Three kinds:
 *   fix     a deterministic repair of one finding (strip emoji, widen a block, rebalance a row…)
 *   add     something the request asked for but the page lacks (from score.missing)
 *   ai      findings only a model can fix well (copy, wrong fields) → prefilled "让 AI 改这个块"
 */
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
import { defs, metaOf } from "../catalog/defs";
import { deadAnchors, lint, type Issue } from "../engine/lint";
import { score } from "../engine/score";
import { walk, type Spec } from "../engine/spec";
import type { Taste } from "../taste/taste";
import { profileDataset, type Row } from "../engine/infer";
import { auditItem } from "../engine/metrics";
import { insert, moveToNewRow, parentOf, rebalance, remove, setSpan } from "./ops";
import { defaultProps } from "./defaults";

export interface Suggestion {
  id: string;
  kind: "fix" | "add" | "ai";
  /** element the suggestion is about (for canvas highlight) */
  at: string;
  rule?: string;
  title: string;
  detail: string;
  /** score after applying (fix/add only) */
  after?: number;
  delta?: number;
  apply?: (s: Spec) => Spec;
  /** for kind "ai": instruction to prefill */
  instruction?: string;
}

const clone = (s: Spec): Spec => JSON.parse(JSON.stringify({ ...s, state: undefined })) as Spec;
const withState = (orig: Spec, s: Spec): Spec => ({ ...s, state: orig.state });

/** map every string inside an element's props */
function mapText(spec: Spec, keys: string[], f: (t: string) => string): Spec {
  const s = clone(spec);
  const walkV = (v: any): any => (typeof v === "string" ? f(v) : Array.isArray(v) ? v.map(walkV) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "source" || k === "field" || k === "image" ? x : walkV(x)])) : v);
  keys.forEach((k) => s.elements[k] && (s.elements[k].props = walkV(s.elements[k].props)));
  return s;
}
const allKeys = (s: Spec) => Object.keys(s.elements);

const EMOJI_G = /[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}️]\s?/gu;
// i18n-skip-start: patterns and replacements applied to the page's own copy, not shown as UI
const HYPE_FIX: [RegExp, string][] = [
  [/一站式|全方位|无缝(地)?|极致(的)?|颠覆(性的?)?|革命性(的)?|智能化|全新体验|尽在掌握|轻松搞定/g, ""],
  [/赋能(您的|你的)?/g, "管理"],
  [/一键/g, ""],
  [/开启/g, "开始"],
  [/释放/g, "发挥"],
  [/打造|助力|引领/g, "做"],
  [/\b(seamless(ly)?|revolutionary|next-gen|cutting-edge|effortless(ly)?|powerful)\s*/gi, ""],
];
// i18n-skip-end
const tidy = (t: string) => t.replace(/[，,]\s*[，,]/g, "，").replace(/^\s*[，,、]\s*/, "").replace(/\s{2,}/g, " ").trim();

function fixOne(spec: Spec, i: Issue): { title: string; apply: (s: Spec) => Spec } | null {
  const el = spec.elements[i.at];
  switch (i.rule) {
    case "A01":
      return { title: tr("去掉 emoji"), apply: (s) => mapText(s, [i.at], (t) => tidy(t.replace(EMOJI_G, ""))) };
    case "A02":
      return { title: tr("删掉营销腔词汇"), apply: (s) => mapText(s, [i.at], (t) => tidy(HYPE_FIX.reduce((x, [re, r]) => x.replace(re, r), t))) };
    case "A03":
      return { title: tr("感叹号改成句号"), apply: (s) => mapText(s, [i.at], (t) => t.replace(/！/g, "。").replace(/!(\s|$)/g, ".$1")) };
    case "A14":
      return { title: tr("去掉文字里的箭头"), apply: (s) => mapText(s, [i.at], (t) => t.replace(/\s*(→|->|›|»)\s*/g, " ").trim()) };
    case "A15":
      return { title: tr("破折号改成逗号"), apply: (s) => mapText(s, allKeys(s), (t) => t.replace(/\s*——?\s*/g, "，")) };
    case "A16":
      // i18n-skip-next: the regex reads the page's copy; the title is wrapped
      return { title: tr("删掉套话开头"), apply: (s) => mapText(s, [i.at], (t) => tidy(t.replace(/(在当今[^，,。]*[，,]|在这个[^，,。]{0,6}时代[，,]?|随着[^，,。]{0,12}的发展[，,]?|欢迎来到|In today'?s [^,.]*,?|Welcome to)/gi, ""))) };
    case "A24":
      return { title: tr("全大写改成正常大小写"), apply: (s) => mapText(s, [i.at], (t) => t.replace(/\b([A-Z])([A-Z]{3,})\b/g, (_, a, b) => a + b.toLowerCase())) };
    case "A25":
      return { title: tr("去掉标题前的编号"), apply: (s) => mapText(s, [i.at], (t) => t.replace(/^\s*0\d[.、\s]+/, "")) };
    case "A04":
      return el?.type === "StatGroup" ? { title: tr("只留前 4 个指标"), apply: (s) => (((s = clone(s)), ((s.elements[i.at].props.items as unknown[]) = (s.elements[i.at].props.items as unknown[]).slice(0, 4))), s) } : null;
    case "A05":
      return el?.type === "LineChart" ? { title: tr("只留前 3 条折线"), apply: (s) => (((s = clone(s)), ((s.elements[i.at].props.y as unknown[]) = (s.elements[i.at].props.y as unknown[]).slice(0, 3))), s) } : null;
    case "A06":
      return {
        title: tr("只保留第一个主按钮"),
        apply: (s) => {
          let seen = false;
          const c = clone(s);
          const fix = (v: any): any => {
            if (Array.isArray(v)) return v.map(fix);
            if (v && typeof v === "object") {
              const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]));
              if (o.primary === true) (seen ? (o.primary = false) : (seen = true));
              return o;
            }
            return v;
          };
          for (const [k] of walk(c)) c.elements[k].props = fix(c.elements[k].props);
          return c;
        },
      };
    case "L11":
      // links to a part that is gone: taken off this element (the menu's entries, the main button's target, its own buttons)
      return {
        title: tr("去掉指向已经不在的块的链接"),
        apply: (s) => {
          const c = clone(s), gone = new Set(deadAnchors(c).filter((d) => d.at === i.at).map((d) => d.id));
          const dead = (href: unknown, label?: string) => { const h = typeof href === "string" ? href : label ? "#" + label : ""; if (!h.startsWith("#")) return false; let id = h.slice(1); try { id = decodeURIComponent(id); } catch { /* as written */ } return gone.has(id); };
          const p = c.elements[i.at].props as { nav?: { label: string; href?: string | null }[] | null; ctaHref?: string | null; actions?: { href?: string | null }[] | null };
          if (Array.isArray(p.nav)) p.nav = p.nav.filter((n) => !dead(n.href, n.label));
          if (dead(p.ctaHref)) p.ctaHref = null;
          if (Array.isArray(p.actions)) p.actions = p.actions.filter((a) => !dead(a?.href));
          return c;
        },
      };
    case "L02":
    case "L01":
      return { title: tr("把这一行的宽度凑成 12 列"), apply: (s) => ((s = clone(s)), rebalance(s, i.at), s) };
    case "L03": {
      const last = el?.children?.at(-1);
      return last ? { title: tr("把最后一块挪到下一行"), apply: (s) => moveToNewRow(s, last, last) } : null;
    }
    case "L04": {
      const row = parentOf(spec, i.at);
      const min = metaOf(el?.type)?.span?.min;
      if (!row || !min) return null;
      const idx = spec.elements[row].children.indexOf(i.at);
      return { title: tr("加宽到 {n} 列", { n: min }), apply: (s) => setSpan(s, row, idx, min) };
    }
    case "S02": {
      const d = el && defs[el.type];
      if (!d) return null;
      const r = d.props.safeParse(el.props);
      if (r.success) return null;
      const bad = [...new Set(r.error.issues.map((x) => x.path[0]).filter((x): x is string => typeof x === "string"))];
      const trial = { ...el.props };
      bad.forEach((b) => delete trial[b]);
      if (!d.props.safeParse(Object.fromEntries(Object.entries(trial).map(([k, v]) => [k, v ?? null]))).success && !d.props.safeParse(trial).success) return null;
      return { title: tr("去掉不合规的属性 {props}", { props: bad.join(tr("、")) }), apply: (s) => ((s = clone(s)), bad.forEach((b) => delete s.elements[i.at].props[b]), s) };
    }
    case "D02": {
      const bad = i.message.match(/[“「]([^”」]+)[”」]/)?.[1]; // the D02 message quotes the field with “” (zh, en) or 「」 (ja)
      const src = el?.props.source as string | undefined;
      const rows = src ? ((spec.state as any)?.data?.[src] as Row[] | undefined) : undefined;
      if (!bad || !rows?.length) return null;
      const prof = profileDataset(src!, rows);
      const used = new Set(JSON.stringify(el!.props).match(/"[a-z_]+"/gi)?.map((x) => x.slice(1, -1)) ?? []);
      const numeric = /amount|price|profit|count|value|total|qty|金额|利润|数量|sales|revenue/i.test(bad); // i18n-skip
      const kinds = numeric ? ["currency", "number", "percent"] : ["category", "person", "text", "status"];
      const rep = prof.fields.find((f) => kinds.includes(f.kind) && !used.has(f.name)) ?? prof.fields.find((f) => kinds.includes(f.kind));
      if (!rep) return null;
      const swap = (v: any): any => (v === bad ? rep.name : Array.isArray(v) ? v.map(swap) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
      return { title: tr("字段 {from} 换成 {to}", { from: bad, to: rep.name }), apply: (s) => ((s = clone(s)), (s.elements[i.at].props = swap(s.elements[i.at].props)), s) };
    }
    case "MET01": {
      const src = el?.props.source as string | undefined;
      const rows = src ? ((spec.state as any)?.data?.[src] as Row[] | undefined) : undefined;
      if (!rows?.length) return null;
      const prof = profileDataset(src!, rows);
      const items = el!.props.items as any[];
      const idx = items.findIndex((it) => auditItem(it, prof) && i.message.includes(`「${it.label}」`));
      if (idx < 0) return null;
      const fix = auditItem(items[idx], prof)!;
      return { title: tr("「{label}」按口径改正", { label: items[idx].label }), apply: (s) => ((s = clone(s)), ((s.elements[i.at].props.items as any[])[idx] = { ...fix.canonical, tone: items[idx].tone ?? undefined }), s) };
    }
    case "A09": {
      const alerts = [...walk(spec)].filter(([, e]) => e.type === "Alert").map(([k]) => k);
      return alerts.length > 1 ? { title: tr("只留一条提示"), apply: (s) => alerts.slice(1).reduce((x, k) => remove(x, k), s) } : null;
    }
    case "L06": {
      const panel = parentOf(spec, i.at);
      return panel ? { title: tr("拆掉外面那层面板"), apply: (s) => { let x = moveToNewRow(s, i.at, panel); if (!x.elements[panel]?.children.length) x = remove(x, panel); return x; } } : null;
    }
    case "L07":
    case "L09":
      return { title: tr("放进 12 列网格"), apply: (s) => moveToNewRow(s, i.at, i.at) };
  }
  return null;
}

const AI_RULES: Record<string, string> = {
  A07: tr("把页面标题改成 2–6 个字的名词短语"),
  A13: tr("把大标题缩短到 16 个字以内，说清楚这个产品做什么"),
  A18: tr("把这一排同样的卡片改成一个有主次的布局，或者合并成列表"),
  A19: tr("只给真正需要靠图形辨认的条目保留图标"),
  A20: tr("去掉占位署名，没有真实客户引言就删掉这个区块"),
  A21: tr("去掉无法核实的用户数字"),
  A23: tr("改写掉「不是……而是……」式的句子，直接说结论"),
  D01: tr("换成存在的数据源"),
  D02: tr("把不存在的字段换成数据里有的字段"),
  S02: tr("按组件定义修正这个块的属性"),
};

/** what each "missing" label from score() means as a component to add */
// keyed by the same tr() labels score() returns, so the lookup works in every language
const MISSING_TO: Record<string, string> = { [tr("上传")]: "Upload", [tr("价格/方案选择")]: "PlanPicker", [tr("常见问题")]: "Accordion", [tr("看板")]: "Kanban", [tr("趋势图")]: "LineChart", [tr("明细表")]: "DataTable", [tr("步骤条")]: "Stepper", [tr("标签页")]: "TabBar", [tr("封面轮播")]: "CoverFlow", [tr("搜索/命令面板")]: "FilterBar", [tr("日期范围")]: "AxDateRange" };

export function coach(spec: Spec, intent: string, taste: Taste | undefined, datasets: Record<string, Row[]>): { score: number; issues: Issue[]; suggestions: Suggestion[] } {
  const issues = lint(spec, undefined, taste);
  const base = score(spec, intent, issues).total;
  // deltas use the uncapped penalty, so fixes still count on a page that is already at the score floor
  const raw = (sp: Spec, is: Issue[]) => {
    const e = is.filter((i) => i.severity === "error").length;
    return 100 - e * 20 - (is.length - e) * 4 - score(sp, intent, is).coveragePenalty;
  };
  const rawBase = raw(spec, issues);
  const locks = new Set(spec.meta?.locks ?? []);
  const out: Suggestion[] = [];
  const rate = (apply: (s: Spec) => Spec) => {
    try {
      const next = withState(spec, apply(spec));
      const is = lint(next, undefined, taste);
      return { after: score(next, intent, is).total, delta: raw(next, is) - rawBase };
    } catch {
      return null;
    }
  };
  const seen = new Set<string>();
  issues.forEach((i, n) => {
    if (locks.has(i.at)) return;
    const key = `${i.rule}@${i.at}`;
    if (seen.has(key)) return;
    seen.add(key);
    const f = fixOne(spec, i);
    if (f) {
      const r = rate(f.apply);
      if (r) out.push({ id: `fix-${n}`, kind: "fix", at: i.at, rule: i.rule, title: f.title, detail: i.message, ...r, apply: (s) => withState(s, f.apply(s)) });
      return;
    }
    if (AI_RULES[i.rule]) out.push({ id: `ai-${n}`, kind: "ai", at: i.at, rule: i.rule, title: tr("让 AI 改这一块"), detail: i.message, instruction: AI_RULES[i.rule] });
  });
  score(spec, intent, issues).missing.forEach((m, n) => {
    const type = MISSING_TO[m];
    if (!type) return;
    const apply = (s: Spec) => withState(s, insert(s, type, defaultProps(type, datasets), null).spec);
    const r = rate(apply);
    if (r) out.push({ id: `add-${n}`, kind: "add", at: spec.root, title: tr("加上{m}", { m }), detail: tr("你的描述里提到了{m}，页面上还没有。", { m }), ...r, apply });
  });
  out.sort((a, b) => (b.delta ?? -1) - (a.delta ?? -1));
  return { score: base, issues, suggestions: out };
}

/** apply every deterministic fix that does not lower the score, one at a time, re-checking each step */
export function fixAll(spec: Spec, intent: string, taste: Taste | undefined, datasets: Record<string, Row[]>): { spec: Spec; applied: string[] } {
  let cur = spec;
  const applied: string[] = [];
  for (let round = 0; round < 40; round++) {
    const { suggestions } = coach(cur, intent, taste, datasets);
    const next = suggestions.find((s) => s.kind === "fix" && (s.delta ?? 0) > 0);
    if (!next?.apply) break;
    cur = next.apply(cur);
    applied.push(next.title);
  }
  return { spec: cur, applied };
}
