/**
 * 后果评估: what a change will actually do to the page, said plainly.
 *
 * Not a compliment generator. It only speaks when something changes, and it reports costs as readily
 * as gains: new rule violations, the page growing past one screen, the accent budget spreading,
 * decoration added to a data page, a palette that fails contrast or does not fit the page type.
 */
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
import { lint, type Issue } from "./lint";
import { score } from "./score";
import { walk, type Spec } from "./spec";
import { metaOf } from "../catalog/defs";
import { checkPalette, type Palette } from "../theme/palettes";
import type { Taste } from "../taste/taste";

export type Tone = "good" | "bad" | "note";
export interface Effect {
  tone: Tone;
  text: string;
}

const rowsOf = (s: Spec) => {
  const page = [...walk(s)].find(([, e]) => e.type === "Page" || e.type === "Site");
  return page ? (page[1].children ?? []).length : 0;
};
const typesOf = (s: Spec) => [...walk(s)].map(([, e]) => e.type);
const count = (s: Spec, pred: (t: string) => boolean) => typesOf(s).filter(pred).length;
const DECOR = new Set(["CoverFlow", "TiltCard", "ExpandGrid", "Dock", "Globe3D", "DepthHero"]);
const NEEDS_TARGET = new Set(["Forecast"]);
const LIVE = new Set(["Ticker", "LiveFeed"]);
const key = (i: Issue) => `${i.rule}@${i.at}`;

export function consequences(before: Spec, after: Spec, intent: string, taste?: Taste): Effect[] {
  const out: Effect[] = [];
  const ib = lint(before, undefined, taste);
  const ia = lint(after, undefined, taste);
  const sb = score(before, intent, ib).total;
  const sa = score(after, intent, ia).total;
  const was = new Set(ib.map(key));
  const now = new Set(ia.map(key));
  const added = ia.filter((i) => !was.has(key(i)));
  const fixed = ib.filter((i) => !now.has(key(i)));

  added.slice(0, 3).forEach((i) => out.push({ tone: "bad", text: i.severity === "error" ? tr("会触发错误：{msg}", { msg: i.message }) : tr("会触发提醒：{msg}", { msg: i.message }) }));
  if (added.length > 3) out.push({ tone: "bad", text: tr("另外还有 {n} 条新问题。", { n: added.length - 3 }) });
  fixed.slice(0, 2).forEach((i) => out.push({ tone: "good", text: tr("解决了：{msg}", { msg: i.message }) }));

  const rb = rowsOf(before);
  const ra = rowsOf(after);
  if (ra > rb && ra >= 5) out.push({ tone: "bad", text: tr("页面变成 {n} 行。桌面上大约前 3 行在第一屏，后面的内容用户要滚动才看到，重要的东西放上面。", { n: ra }) });
  if (ra < rb && rb >= 5) out.push({ tone: "good", text: tr("页面从 {from} 行减到 {to} 行，第一屏能看到的比例更高。", { from: rb, to: ra }) });

  const tb = typesOf(before);
  const ta = typesOf(after);
  const newTypes = ta.filter((t) => !tb.includes(t));
  const dataPage = ta.some((t) => metaOf(t)?.needsData);
  newTypes.forEach((t) => {
    if (DECOR.has(t) && dataPage) out.push({ tone: "bad", text: tr("{type} 是展示型组件。放在数据页面上会抢走注意力，用户来这里是看数字的；除非它本身是要点的东西（模板、商品），否则建议不加。", { type: t }) });
    if (NEEDS_TARGET.has(t)) out.push({ tone: "note", text: tr("{type} 没有设目标时按“上月 × 1.1”算，卡片上会写明。有真实目标请在编辑器里填上。", { type: t }) });
    if (LIVE.has(t)) out.push({ tone: "note", text: tr("{type} 会定时更新。接真实数据前它显示的是模拟变动，别拿去给客户当真实数据演示。", { type: t }) });
    const m = metaOf(t);
    if (m?.span && m.span.min >= 8) out.push({ tone: "note", text: tr("{type} 至少要 {min} 列宽，会单独占一行。", { type: t, min: m.span.min }) });
  });
  const pb = count(before, (t) => t === "Button");
  const pa = count(after, (t) => t === "Button");
  if (pa > pb && pa >= 3) out.push({ tone: "bad", text: tr("按钮变成 {n} 个。强调色只占 10%，按钮越多每个越不显眼。", { n: pa }) });
  const db = count(before, (t) => DECOR.has(t) || LIVE.has(t));
  const da = count(after, (t) => DECOR.has(t) || LIVE.has(t));
  if (da > db && da >= 3) out.push({ tone: "bad", text: tr("会动的组件有 {n} 个。同时动的东西多了，眼睛不知道先看哪里。", { n: da }) });

  if (sa !== sb) out.push({ tone: sa > sb ? "good" : "bad", text: tr("分数 {from} → {to}。", { from: sb, to: sa }) });
  else if (added.length === 0 && fixed.length === 0 && out.length === 0) return [];
  return out;
}

/** honest notes about switching to a palette for this page */
export function paletteEffects(p: Palette, kind: string, current?: Palette): Effect[] {
  const out: Effect[] = [];
  checkPalette(p).forEach((w) => out.push({ tone: "bad", text: tr("对比度不够：{problem}。", { problem: w.replace(`${p.id}: `, "") }) }));
  if (!p.fits.includes(kind as never)) out.push({ tone: "bad", text: tr("这套是为{kinds}页面设计的，用在这一页上气质会不对。", { kinds: p.fits.map((f) => ({ tool: tr("工具/后台"), marketing: tr("官网/营销"), content: tr("内容"), commerce: tr("电商") })[f] ?? f).join(tr("、")) }) });
  if (current && current.id !== p.id) {
    const dark = (hex: string) => {
      const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
      return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 110;
    };
    if (dark(p.secondary.bg) !== dark(current.secondary.bg)) out.push({ tone: "note", text: dark(p.secondary.bg) ? tr("顶栏和侧栏会变成深色，页面的分区更明显，但整体更重。") : tr("结构色变浅，页面更轻，分区靠细线区分。") });
  }
  return out;
}
