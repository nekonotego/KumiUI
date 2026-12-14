/**
 * Interaction-state audit: does every control react when you point at it, press it and reach it with the keyboard?
 * axe checks names and contrast but not whether :hover / :active / :focus-visible change anything.
 *
 *   npx vite scripts/adv --config vite.config.ts --port 5180 &
 *   npx tsx scripts/adv/states.ts [--only A,B] [--out harness/states.json]
 *
 * For each component's gallery demo it finds the controls (buttons, links, inputs, tabs, switches, options…),
 * focuses it from the keyboard, forces :hover / :active through the DevTools protocol, and compares the computed style with the resting one.
 *   focus  (no visible change with :focus-visible)  → problem: keyboard users cannot see where they are
 *   hover  (no change on a pointer control)          → problem: the control looks dead under the mouse
 *   press  (no change on :active)                    → note only; many good systems skip it
 * Exit 1 when any focus or hover problem is found.
 */
import { chromium, type CDPSession, type Page } from "playwright-core";
import { writeFileSync } from "node:fs";
import "../../src/packs";
import { defs } from "../../src/catalog/defs";
import { defaultProps } from "../../src/editor/defaults";
import { fillNullable, withData, type Spec } from "../../src/engine/spec";
import { ZH } from "../../src/views/galleryCopy";
import { samples } from "../../src/data/samples";
import { compose } from "../../src/engine/compose";
import { recipes } from "../../src/engine/recipes";
import { encodeShare } from "../../src/lib/share";
import { findChrome } from "../../src/check/page/node";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const BASE = arg("--base") ?? "http://localhost:5180/lab.html";
const ONLY = arg("--only")?.split(",");
const OUT = arg("--out") ?? "harness/states.json";
const SKIP = new Set(["Shell", "Page", "Row", "Site", "Screens", "Screen", "Section", "Band", "Panel"]);

let fromScenes: Record<string, any> | null = null;
function sceneProps(type: string) {
  if (!fromScenes) {
    fromScenes = {};
    for (const r of recipes) {
      try { for (const el of Object.values(compose(r.label, samples as any, { only: r.id }).spec.elements)) fromScenes[el.type] ??= el.props; } catch { /* scene needs other data */ }
    }
  }
  return fromScenes[type] ?? {};
}
function demo(type: string): Spec {
  const base = { ...defaultProps(type, samples as any), ...(ZH[type]?.demo ?? {}) };
  const props = fillNullable(type, Object.keys(base).length ? base : sceneProps(type));
  return withData({ root: "demo", elements: { demo: { type, props, children: [] } } }, samples as any);
}

const CONTROLS = 'button:not([disabled]), a[href], input:not([type=hidden]):not([disabled]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=menuitem], [role=slider], [tabindex="0"]:not([role=region])';
const PROPS = ["background-color", "color", "border-top-color", "border-bottom-color", "box-shadow", "outline-style", "outline-color", "outline-width", "text-decoration-line", "text-decoration-thickness", "opacity", "transform", "filter", "background-image"];

async function snap(page: Page, i: number) {
  return page.evaluate(([i, props]) => {
    const e = document.querySelector(`[data-st="${i}"]`) as HTMLElement;
    const cs = getComputedStyle(e);
    // a control often shows its state on a child (the knob of a switch, the label inside a chip) or ::after
    const kid = e.firstElementChild ? getComputedStyle(e.firstElementChild) : null;
    // a field often shows focus on the box around it (:focus-within)
    const box = /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && e.parentElement ? getComputedStyle(e.parentElement) : null;
    const after = getComputedStyle(e, "::after"), before = getComputedStyle(e, "::before");
    return (props as string[]).map((p) => cs.getPropertyValue(p)).join("|") + "#" + (kid ? (props as string[]).map((p) => kid.getPropertyValue(p)).join("|") : "")
      + "#" + ["opacity", "transform", "background-color", "box-shadow"].map((p) => after.getPropertyValue(p) + before.getPropertyValue(p)).join("|")
      + "#" + (box ? ["border-top-color", "box-shadow", "outline-style"].map((p) => box.getPropertyValue(p)).join("|") : "");
  }, [i, PROPS] as const);
}

// reduced motion shortens every transition to 0.01ms, not zero: give the style a frame to settle before reading it
const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function force(cdp: CDPSession, nodeId: number, classes: string[], page?: Page) {
  await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: classes });
  if (page) await settle(page);
}

async function main() {
  const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const cdp = await page.context().newCDPSession(page);
  await page.goto(BASE);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const types = Object.keys(defs).filter((t) => !SKIP.has(t) && (!ONLY || ONLY.includes(t)));
  const out: Record<string, { controls: number; noFocus: string[]; noHover: string[]; noPress: number }> = {};
  for (const type of types) {
    const hash = await encodeShare({ spec: demo(type), intent: type, palette: null, title: type });
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.waitForTimeout(450);
    const n = await page.evaluate((sel) => {
      const root = document.querySelector(".pg-preview") ?? document.body;
      const els = [...root.querySelectorAll(sel)].filter((e) => {
        const r = (e as HTMLElement).getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.matches(":disabled, [aria-disabled=true], [tabindex=\"-1\"]") && !e.closest("[aria-hidden=true]");
      }).slice(0, 8);
      document.querySelectorAll("[data-st]").forEach((e) => e.removeAttribute("data-st"));
      els.forEach((e, i) => e.setAttribute("data-st", String(i)));
      return els.length;
    }, CONTROLS);
    const rec = { controls: n, noFocus: [] as string[], noHover: [] as string[], noPress: 0 };
    if (n) {
      const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
      for (let i = 0; i < n; i++) {
        const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: `[data-st="${i}"]` });
        if (!nodeId) continue;
        const label = await page.evaluate((i) => {
          const e = document.querySelector(`[data-st="${i}"]`) as HTMLElement;
          const own = (e.getAttribute("class") ?? "").split(" ")[0];
          // a bare control is named by the nearest classed ancestor, so the report points at a real selector
          let up = e.parentElement; while (up && !up.getAttribute("class")) up = up.parentElement;
          return `${e.tagName.toLowerCase()}${e.getAttribute("role") ? "[" + e.getAttribute("role") + "]" : ""}${own ? "." + own : " in ." + (up?.getAttribute("class") ?? "").split(" ")[0]}`;
        }, i);
        const base = await snap(page, i);
        // focus the way a keyboard user does (a key press, then focus): :focus-visible applies for real
        await page.keyboard.press("Shift");
        await page.evaluate((i) => (document.querySelector(`[data-st="${i}"]`) as HTMLElement).focus({ focusVisible: true } as FocusOptions), i);
        await settle(page);
        if ((await snap(page, i)) === base) rec.noFocus.push(label + (process.env.STATES_DEBUG ? " " + (await page.evaluate((i) => { const e = document.querySelector(`[data-st="${i}"]`) as HTMLElement; return `${e === document.activeElement} fv=${e.matches(":focus-visible")} ${getComputedStyle(e).outlineWidth} ${[...document.styleSheets].length}`; }, i)) : ""));
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await settle(page);
        await force(cdp, nodeId, ["hover"], page);
        // hover is owed by things you click; a focusable container (a list, a log, a chart) only owes focus
        const clickable = await page.evaluate((i) => document.querySelector(`[data-st="${i}"]`)!.matches('button, a[href], summary, [role=button], [role=tab], [role=option], [role=menuitem], [role=radio], [role=checkbox], [role=switch], [role=slider]'), i);
        if ((await snap(page, i)) === base && clickable) rec.noHover.push(label);
        await force(cdp, nodeId, ["hover", "active"], page);
        const pressed = await snap(page, i);
        await force(cdp, nodeId, ["hover"], page);
        if (pressed === (await snap(page, i))) rec.noPress++;
        await force(cdp, nodeId, []);
      }
    }
    out[type] = rec;
    process.stdout.write(`${type} `);
  }
  await browser.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  const rows = Object.entries(out).filter(([, r]) => r.controls);
  const total = rows.reduce((a, [, r]) => a + r.controls, 0);
  const nf = rows.reduce((a, [, r]) => a + r.noFocus.length, 0), nh = rows.reduce((a, [, r]) => a + r.noHover.length, 0), np = rows.reduce((a, [, r]) => a + r.noPress, 0);
  console.log(`\n\n── 交互状态：${rows.length} 个组件、${total} 个控件`);
  console.log(`  键盘焦点看不出来：${nf}　鼠标指上去没反应：${nh}　按下没反应（只提示）：${np}`);
  for (const [t, r] of rows) if (r.noFocus.length || r.noHover.length) console.log(`  ${t}: ${r.noFocus.length ? "焦点 " + [...new Set(r.noFocus)].join(" ") : ""}${r.noFocus.length && r.noHover.length ? "　" : ""}${r.noHover.length ? "悬停 " + [...new Set(r.noHover)].join(" ") : ""}`);
  if (nf || nh) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(2); });
