/**
 * A check of the page as it is drawn in this browser, at the width it has right now: the accessibility rules (axe),
 * plus four things a definition cannot show: links that lead nowhere on the page, pictures that did not load,
 * content wider than the page, and buttons with nothing behind them on a public site.
 * It is not the full check (three widths, a real Tab walk, menus opened): that one runs from "检查网页" on a published
 * address or an uploaded file.
 */
import { trIn } from "../i18n/ui";
import { runA11y } from "./a11y";
const tr = trIn("views");

export interface RenderedIssue { text: string; count: number; serious: boolean }
export interface RenderedCheck { issues: RenderedIssue[]; width: number }

// axe refuses to start while it is running: runs wait their turn
let turn: Promise<unknown> = Promise.resolve();
export function checkRendered(root: HTMLElement, site: boolean): Promise<RenderedCheck> {
  const mine = turn.catch(() => {}).then(() => run(root, site));
  turn = mine; return mine;
}
/** Colours in the middle of a change are not the page's colours. When a page is switched into another style pack its
 *  buttons take the new ink at once and the new ground over the press duration, and while the switch itself is
 *  morphing (View Transitions) that short transition stands still: for about a second a button wears one pack's ink
 *  on the other's ground, and axe measured exactly that (found on the live site, 2026-12-25: every page the model
 *  designed into another pack was told its contrast was too low). So the check waits for whatever is moving inside
 *  the page to end, never for a fixed pause; something that never ends (a looping animation) is not waited for. */
async function still(root: HTMLElement): Promise<void> {
  const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
  const moving = () => root.getAnimations({ subtree: true }).filter((a) => a.playState === "running" && Number.isFinite(Number(a.effect?.getComputedTiming().endTime ?? Infinity)));
  const until = performance.now() + 5000;
  await frame(); await frame(); // a change made just now has not started its transitions yet
  while (performance.now() < until) {
    const m = moving(); if (!m.length) break;
    await Promise.race([Promise.allSettled(m.map((a) => a.finished)), new Promise((r) => setTimeout(r, 250))]);
    await frame();
  }
}
async function run(root: HTMLElement, site: boolean): Promise<RenderedCheck> {
  const issues: RenderedIssue[] = [];
  await still(root);
  for (const v of await runA11y(root)) issues.push({ text: v.help, count: v.count, serious: v.impact === "critical" || v.impact === "serious" });
  const dead = [...root.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].filter((a) => { const id = decodeURIComponent(a.getAttribute("href")!.slice(1)); return !id || !root.querySelector(`[id="${CSS.escape(id)}"]`); });
  if (dead.length) issues.push({ text: tr("链接指向页面上不存在的位置"), count: dead.length, serious: true });
  const broken = [...root.querySelectorAll("img")].filter((i) => i.complete && !i.naturalWidth);
  if (broken.length) issues.push({ text: tr("图片没有加载出来"), count: broken.length, serious: true });
  if (root.scrollWidth > root.clientWidth + 1) issues.push({ text: tr("内容比页面宽，要横向滚动才能看全"), count: 1, serious: true });
  if (site) {
    // a public page that says almost nothing: no rule is broken, and no visitor is helped either
    // a Chinese or Japanese character says about what two or three Latin letters say: "可颂 18 元" is a whole line of content
    const text = (root.textContent ?? "").replace(/\s+/g, "");
    const said = text.length + 1.5 * (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)?.length ?? 0);
    if (said < 80 && !root.querySelector("img, form")) issues.push({ text: tr("页面上除了名字几乎没有内容：访客找不到营业时间、地址、电话或卖什么"), count: 1, serious: true });
    const idle = [...root.querySelectorAll<HTMLButtonElement>("button:not([disabled]):not([type=submit])")].filter((b) => !b.closest("form") && !b.getAttribute("aria-expanded") && !b.getAttribute("aria-haspopup") && !b.getAttribute("aria-pressed") && !b.getAttribute("role") && !b.closest("[role=tablist], [role=radiogroup], [data-interactive]") && !b.querySelector("img"));
    if (idle.length) issues.push({ text: tr("按钮点了没有去处（没有指向页面上的位置、电话或网址）"), count: idle.length, serious: false });
  }
  return { issues, width: Math.round(root.clientWidth) };
}
