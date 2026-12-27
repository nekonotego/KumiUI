/**
 * Design linter: rejects layouts that look machine-made or break the layout system.
 * Runs after json-render's own structural validation. Rule ids map to docs/anti-ai.md.
 *
 * Visual tells (gradients, glow, purple, glass, huge radii) cannot be expressed at all:
 * no component accepts color/style props. So this linter focuses on what the AI *can*
 * get wrong: copy, quantity, hierarchy, and data bindings.
 */
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
import { validateSpec } from "@json-render/core";
import { getCatalog } from "../catalog";
import { defs, metaOf } from "../catalog/defs";
import { walk, type Spec, type UIElement } from "./spec";
import { profileDataset, type Row } from "./infer";
import { auditItem } from "./metrics";
import { packRules } from "../kit";
import { LOCKED_RULES } from "./ruleInfo";
import { effective, type Taste } from "../taste/taste";
// length limits were set in Chinese characters; a Latin letter takes about half the room and carries less, so it
// counts half (Chinese text measures exactly as before)
const width = (s: string) => [...s].reduce((n, c) => n + (/[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/.test(c) ? 1 : 0.5), 0);

export type Severity = "error" | "warn";
export interface Issue {
  rule: string;
  severity: Severity;
  at: string;
  message: string;
}

const EMOJI = /[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}]/u;
// i18n-skip-start: words the linter searches for in page copy
export const HYPE = [
  // zh
  "赋能", "一站式", "无缝", "全方位", "极致", "颠覆", "革命性", "智能化", "开启", "释放", "尽在掌握", "轻松搞定", "一键", "全新体验", "引领", "打造", "助力",
  // en
  "seamless", "unlock", "supercharge", "effortless", "revolutionary", "next-gen", "elevate", "empower", "cutting-edge", "game-changer", "all-in-one", "magic", "insights at a glance", "powerful",
  // ja
  "シームレス", "革新的", "次世代",
];
// i18n-skip-end

const strings = (v: unknown, out: string[] = []): string[] => {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => k !== "source" && strings(x, out));
  return out;
};

/** fields a data component references */
function boundFields(el: UIElement): string[] {
  const p = el.props as any;
  const f: (string | undefined)[] = [];
  switch (el.type) {
    case "StatGroup": p.items?.forEach((i: any) => f.push(i.field, i.where?.field)); break;
    case "LineChart": f.push(p.x, ...(p.y ?? [])); break;
    case "BarList": f.push(p.category, p.value, p.where?.field); break;
    case "MonthGrid": f.push(p.date, p.value); break;
    case "Heatmap": f.push(p.time, p.value); break;
    case "ProgressList": f.push(p.label, p.value, p.target, p.status); break;
    case "DataTable": p.columns?.forEach((c: any) => f.push(c.field)); f.push(p.sort?.field); p.detail?.forEach((x: any) => f.push(x)); break;
    case "Kanban": f.push(p.stage, p.cardTitle, p.value, ...(p.cardMeta ?? [])); break;
    case "Timeline": f.push(p.date, p.label, p.detail, p.actor); break;
  }
  return f.filter((x): x is string => !!x);
}

/**
 * Links on a site that lead to a part of the page which is no longer there (the block was deleted or renamed):
 * the element that holds the link, the link's own words, and the part it names. A section answers to its `id`,
 * or to its title when it has none, as it is drawn (marketing.tsx).
 */
export function deadAnchors(spec: Spec): { at: string; label: string; id: string }[] {
  const there = new Set<string>(), out: { at: string; label: string; id: string }[] = [];
  for (const [, el] of walk(spec)) { const p = el.props as Record<string, unknown>; const id = p?.id ?? (el.type === "Section" ? p?.title : null); if (typeof id === "string" && id) there.add(id); }
  const look = (at: string, href: unknown, label: unknown) => {
    if (typeof href !== "string" || !href.startsWith("#") || href.length < 2) return;
    let id = href.slice(1); try { id = decodeURIComponent(id); } catch { /* as written */ }
    if (!there.has(id)) out.push({ at, label: String(label ?? ""), id });
  };
  for (const [k, el] of walk(spec)) {
    const p = (el.props ?? {}) as { nav?: { label: string; href?: string | null }[] | null; cta?: string | null; ctaHref?: string | null; actions?: { label?: string; href?: string | null }[] | null };
    if (el.type === "Site") { (p.nav ?? []).forEach((n) => look(k, n.href ?? "#" + n.label, n.label)); look(k, p.ctaHref, p.cta); }
    if (Array.isArray(p.actions)) p.actions.forEach((a) => look(k, a?.href, a?.label));
  }
  return out;
}

export function lint(spec: Spec, datasets?: Record<string, Row[]>, taste?: Taste): Issue[] {
  const issues: Issue[] = [];
  const eff = taste ? effective(taste) : null;
  // the human's rule levels win; "strict" (learned from "太像AI") upgrades every A-rule warning
  const add = (rule: string, severity: Severity, at: string, message: string) => {
    const lvl = LOCKED_RULES.has(rule) ? undefined : taste?.ruleLevels?.[rule];
    if (lvl === "off") return;
    let sev: Severity = lvl === "error" || lvl === "warn" ? lvl : severity;
    if (!lvl && eff?.strictAI && rule.startsWith("A")) sev = "error";
    issues.push({ rule, severity: sev, at, message });
  };

  // 0. structure + props, by json-render itself
  const s = validateSpec(spec as any);
  s.issues.forEach((i: any) => add("S00", i.severity === "warning" ? "warn" : "error", i.elementKey ?? "spec", i.message));
  const c = getCatalog().validate(spec);
  if (!c.success) (c.error?.issues ?? []).slice(0, 10).forEach((i: any) => add("S01", "error", i.path?.join(".") ?? "spec", i.message));

  // catalog.validate checks component names; props are checked here against each zod schema
  for (const [k, el] of walk(spec)) {
    const def = defs[el.type];
    if (!def) continue;
    const r = def.props.safeParse(el.props ?? {});
    if (!r.success) r.error.issues.slice(0, 3).forEach((i) => add("S02", "error", k, `${el.type}.${i.path.join(".")}: ${i.message}`));
  }

  const data = datasets ??((spec.state?.data as Record<string, Row[]>) || undefined);
  const pages = [...walk(spec)].filter(([, el]) => el.type === "Page" || el.type === "Site");

  for (const [pk, page] of pages) {
    const inPage = [...walk({ ...spec, root: pk })];
    const counts: Record<string, number> = {};
    let primaries = 0;

    // A07 page copy
    const t = String(page.props.title ?? "");
    let emDash = 0;
    const primaryLabels = new Set<string>();
    if (page.type === "Site" && page.props.cta) primaryLabels.add(String(page.props.cta));
    if (width(t) > 16) add("A07", "warn", pk, tr("页面标题 {n} 字，偏长。用名词短语，例如“收支”而不是“智能财务管理中心”。", { n: [...t].length }));
    const sub = String(page.props.subtitle ?? "");
    if (width(sub) > 40) add("A07", "warn", pk, tr("副标题超过 40 字，像宣传语。只写事实：时间范围、账户、数量。"));
    (page.props.actions as any[] | undefined)?.forEach((a) => a.primary && primaries++);

    const rows: number[][] = [];
    for (const [k, el, , parent] of inPage) {
      counts[el.type] = (counts[el.type] ?? 0) + 1;
      const txt = strings(el.props);

      // A01 emoji, A02 hype words, A03 exclamation
      if (txt.some((x) => EMOJI.test(x))) add("A01", "error", k, tr("文案里有 emoji。界面用文字标签，不用 emoji 当图标。"));
      const hype = HYPE.filter((w) => txt.some((x) => x.toLowerCase().includes(w.toLowerCase())));
      if (hype.length) add("A02", "error", k, tr("营销腔词汇：{words}。换成具体说明这个区块是什么的词。", { words: hype.join(tr("、")) }));
      if (txt.some((x) => /[!！]/.test(x))) add("A03", "warn", k, tr("感叹号。工具界面保持平静的语气。"));

      if (el.type === "Row") {
        const spans = (el.props.spans as number[]) ?? [];
        const kids = el.children ?? [];
        rows.push(spans);
        if (spans.length !== kids.length) add("L01", "error", k, tr("spans 有 {spans} 个，子元素有 {kids} 个，必须一一对应。", { spans: spans.length, kids: kids.length }));
        const sum = spans.reduce((a, b) => a + b, 0);
        if (sum !== 12) add("L02", "error", k, tr("一行的宽度合计 {sum}，必须等于 12。", { sum }));
        if (kids.length > 4) add("L03", "error", k, tr("一行超过 4 个区块，会挤成卡片墙。拆成两行，或者合并成一个表格。"));
        kids.forEach((ck, i) => {
          const child = spec.elements[ck];
          const m = child && metaOf(child.type);
          if (m?.span && spans[i] !== undefined && spans[i] < m.span.min) add("L04", "error", ck, tr("{type} 至少要 {min} 列，现在只有 {span} 列。", { type: child.type, min: m.span.min, span: spans[i] }));
          if (child?.type === "Row") add("L05", "error", ck, tr("Row 不能嵌套 Row。"));
        });
      }

      // L06 panels may not wrap data blocks (card-in-card)
      if (el.type === "Panel") (el.children ?? []).forEach((ck) => metaOf(spec.elements[ck]?.type)?.needsData && add("L06", "error", ck, tr("数据组件自带边框，不要再包一层 Panel（卡片套卡片）。")));
      if (parent && spec.elements[parent]?.type === "Page" && el.type !== "Row") add("L07", "warn", k, tr("{type} 直接放在 Page 下。用 Row 包起来，让它落在 12 列网格上。", { type: el.type }));
      if (parent && spec.elements[parent]?.type === "Site" && !["Hero", "Section", "Band", "Footer"].includes(el.type)) add("L08", "error", k, tr("Site 下只能放 Hero / Section / Band / Footer，不能直接放 {type}。", { type: el.type }));
      if (parent && ["Section", "Band"].includes(spec.elements[parent]?.type) && metaOf(el.type)?.needsData) add("L09", "warn", k, tr("{type} 直接放在 {parent} 里，没有落在网格上。用 Row 包起来。", { type: el.type, parent: spec.elements[parent].type }));

      // ── tells collected in docs/ai-tells.md ──
      emDash += txt.join("").split("—").length - 1;
      if (txt.some((x) => /(→|->|›|»)\s*$/.test(x.trim()) || /^\s*(→|->)/.test(x))) add("A14", "warn", k, tr("按钮/标签里带箭头符号。需要方向感时用图标，而且不是每个按钮都加。"));
      if (txt.some((x) => /(在当今|在这个.{0,6}时代|随着.{0,12}的发展|欢迎来到|In today'?s|Welcome to|Look no further)/i.test(x))) add("A16", "error", k, tr("套话开头（在当今……/欢迎来到……）。直接说这页能做什么。")); // i18n-skip (regex reads page copy)
      if (txt.filter((x) => /(不是.{1,12}[，,]?\s*而是|not just .{1,30}, (it'?s|but))/i.test(x)).length) add("A23", "warn", k, tr("「不是……而是……」式的反转句，是 AI 文案的典型节奏。")); // i18n-skip (regex reads page copy)
      if (el.type !== "Ticker" && txt.some((x) => /\b[A-Z]{4,}\b/.test(x) && !/\b(CSV|XLSX|JSON|HTML|API|PDF|UTF|GBK|URL|CRM|KPI|ROI|SDK|MIT|A2UI|ISC|MCP|WCAG|SLA|MRR|GMV|HTML|JSON|REST|SKU)\b/.test(x))) add("A24", "warn", k, tr("全大写的英文标签。用正常大小写。"));
      if (["title", "label"].some((f) => /^\s*0\d\b/.test(String((el.props as any)[f] ?? "")))) add("A25", "warn", k, tr("标题前的 01 / 02 编号。顺序有意义时用 Stepper，否则去掉。"));
      if (el.type === "Hero") {
        const ht = String(el.props.title ?? "");
        if (width(ht) > 28) add("A13", "warn", k, tr("Hero 标题 {n} 字。超长的整句大标题是 AI 落地页的特征，压到 28 字以内。", { n: [...ht].length }));
        if (/\d[\d,.]*\s*(\+|万\+|k\+|%)/i.test(String(el.props.proof ?? ""))) add("A21", "warn", k, tr("Hero 里的「10,000+ 用户」式数字横幅。只有能核实的数字才写，并注明来源。")); // i18n-skip (regex reads page copy)
        ((el.props.actions as any[]) ?? []).forEach((a) => a.primary && primaryLabels.add(a.label));
      }
      if (el.type === "PlanPicker" && el.props.cta) primaryLabels.add(String(el.props.cta));
      if (el.type === "Quote" && /(张三|李四|王五|John Doe|Jane Doe|某公司|XX|示例|Example|Acme)/i.test(`${el.props.name}${el.props.org}`)) add("A20", "error", k, tr("引言的署名是占位符。没有真实客户的话就不要放 Quote。")); // i18n-skip (regex reads page copy)
      if (el.type === "FeatureList") {
        const items = (el.props.items as any[]) ?? [];
        if (items.length >= 4 && items.every((i) => i.icon) && (el.props.lead as any)?.icon) add("A19", "warn", k, tr("每一条功能都配了图标。图标只留给需要靠形状辨认的条目。"));
      }
      if (el.type === "Row") {
        const kids2 = (el.children ?? []).map((c) => spec.elements[c]?.type);
        if (kids2.length >= 3 && kids2.every((t) => t === "TiltCard")) add("A18", "error", k, tr("一行 3 张以上同样的卡片（图标 + 标题 + 一句话），这是最典型的 AI 落地页结构。改成 FeatureList，或者只保留 2 张。"));
      }

      // A04 KPI overload
      if (el.type === "StatGroup" && ((el.props.items as unknown[]) ?? []).length > 4) add("A04", "error", k, tr("指标超过 4 个。只留用户第一眼要看的，其余放进表格。"));
      // A05 series overload
      if (el.type === "LineChart" && ((el.props.y as unknown[]) ?? []).length > 3) add("A05", "error", k, tr("折线超过 3 条，读不出来。拆图或改用表格。"));

      // D01 data bindings must be real
      if (metaOf(el.type)?.needsData && data) {
        const src = String(el.props.source ?? "");
        const rowsOf = data[src];
        if (!rowsOf) add("D01", "error", k, tr("数据源 “{src}” 不存在。可用：{list}", { src, list: Object.keys(data).join(", ") }));
        else {
          const keys = new Set(rowsOf.flatMap((r) => Object.keys(r)));
          boundFields(el).filter((f) => !keys.has(f)).forEach((f) => add("D02", "error", k, tr("字段 “{field}” 不在 {src} 里。", { field: f, src })));
        }
      }
    }

    // L10 two blocks with the same title: people (and screen readers listing regions) cannot tell them apart
    const byTitle = new Map<string, string>();
    for (const [k, el] of inPage) {
      if (["Row", "Page", "Site", "Shell", "Screens", "Screen"].includes(el.type)) continue;
      const t = String((el.props as any)?.title ?? "").trim();
      if (!t) continue;
      const first = byTitle.get(t);
      // a section and the block it holds are one thing with one visible heading (that is how a site is made): not two
      const holds = (a: string, b: string): boolean => (spec.elements[a]?.children ?? []).some((c) => c === b || holds(c, b));
      if (first && inPage.find(([x]) => x === first)?.[1].type === "Section" && holds(first, k)) continue;
      if (first) add("L10", "warn", k, tr("“{title}”这个标题在同一页出现了两次。读屏按区域跳转时分不清；改个名字，或者合并成一块。", { title: t }));
      else byTitle.set(t, k);
    }

    if (primaries > 1) add("A06", "error", pk, tr("页面上有 {n} 个主按钮。只能有一个主操作。", { n: primaries }));
    if (primaryLabels.size > 2) add("A06", "error", pk, tr("站点里有 {n} 种不同的主按钮（{labels}）。强调色只留给一两个动作。", { n: primaryLabels.size, labels: [...primaryLabels].join(tr("、")) }));
    if (emDash > 2) add("A15", "warn", pk, tr("文案里有 {n} 个破折号。破折号密度高是 AI 文案的特征。", { n: emDash }));
    if ((counts.Band ?? 0) > 2) add("A17", "warn", pk, tr("Band（深色色带）超过 2 段。30% 的结构色用多了，节奏就乱了。"));
    const motionN = (counts.CoverFlow ?? 0) + (counts.TiltCard ?? 0) + ((inPage.find(([, e]) => e.type === "Hero" && (e.props.covers as any[])?.length)) ? 1 : 0);
    if (motionN > 3) add("A22", "warn", pk, tr("一页里有 {n} 个展示型动效组件。动效应该回应操作，而不是装饰。", { n: motionN }));
    if ((counts.Badge ?? 0) > 3) add("A08", "warn", pk, tr("Badge 超过 3 个，开始变成装饰。"));
    if ((counts.Alert ?? 0) > 1) add("A09", "warn", pk, tr("多个 Alert。提示只用于真实状况，不用来填空。"));
    Object.entries(counts).forEach(([type, n]) => {
      if (!["Row", "Page", "Site", "Section", "Panel", "Screen", "Screens", "Input", "Select", "Switch", "Button", "TiltCard"].includes(type) && n > 3) add("A10", "warn", pk, tr("{type} 用了 {n} 次，页面在重复同一种区块，缺少重点。", { type, n }));
    });
    // A11 equal-split card wall
    const equal = rows.filter((sp) => sp.length >= 3 && sp.every((x) => x === sp[0]));
    if (equal.length >= 2) add("A11", "warn", pk, tr("有多行都是等宽 3–4 列（卡片墙）。用宽度表达主次：主视图 7–8 列，辅助 4–5 列。"));
    const maxRows = eff?.maxRows ?? 7;
    if (rows.length > maxRows) add("A12", "warn", pk, tr("页面有 {rows} 行（上限 {max}），信息太多。拆页或用 Tabs。", { rows: rows.length, max: maxRows }));
  }

  // human settings
  if (taste?.banned.length) for (const [k, el] of walk(spec)) if (taste.banned.includes(el.type)) add("T01", "error", k, tr("{type} 被你设为禁用组件。", { type: el.type }));

  // metric definitions (口径): a number labelled like a known metric must be computed the way that metric is defined
  if (data)
    for (const [k, el] of walk(spec)) {
      if (el.type !== "StatGroup") continue;
      const rows = data[String(el.props.source)];
      if (!rows?.length) continue;
      const prof = profileDataset(String(el.props.source), rows);
      ((el.props.items as any[]) ?? []).forEach((it) => {
        const a = auditItem(it, prof);
        if (a) add("MET01", "warn", k, a.problem);
      });
    }

  // hour-of-day views need timestamps with a time of day
  if (data)
    for (const [k, el] of walk(spec)) {
      if (el.type !== "Heatmap") continue;
      const rows = data[String(el.props.source)];
      if (!rows?.length) continue;
      const f = profileDataset(String(el.props.source), rows).fields.find((x) => x.name === el.props.time);
      if (f && f.kind === "date" && !f.hasTime) add("D03", "error", k, tr("时段热力需要带时间（几点几分）的数据，这一列只有日期，所有记录都会挤在同一个时段。换成按品类或按星期的排名。"));
    }

  // rules contributed by packs
  const all = [...walk(spec)].map(([k, el, , parent]) => [k, el, parent] as [string, UIElement, string | null]);
  for (const r of packRules) {
    try {
      r.check({ spec, data, elements: all, report: (at, message) => add(r.id, r.level, at, message) });
    } catch (e) {
      add(r.id, "warn", spec.root, tr("规则 {id} 运行出错：{error}", { id: r.id, error: (e as Error).message }));
    }
  }

  for (const d of deadAnchors(spec)) add("L11", "warn", d.at, tr("“{label}”指向的那一块（{id}）已经不在这一页上了。删掉这个链接，或者把它指到现在有的块。", { label: d.label, id: d.id }));
  if (!pages.length) add("L00", "error", spec.root, tr("没有 Page 或 Site。根节点必须是 Page、Site 或 Shell。"));
  return issues;
}

/** plain-text list for the model's repair prompt and the CLI scripts; stays Chinese */
export function formatIssues(issues: Issue[]): string {
  if (!issues.length) return "通过：没有发现问题。"; // i18n-skip
  return issues.map((i) => `[${i.severity === "error" ? "错误" : "提醒"}] ${i.rule} @${i.at}: ${i.message}`).join("\n"); // i18n-skip
}
