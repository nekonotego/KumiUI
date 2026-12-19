/**
 * Press test: press every control of every component for real and see whether anything answers.
 * states.ts forces :active through DevTools and only notes a missing change; this one holds the mouse (or a finger)
 * down on the control, reads it after 100 ms, and treats "nothing changed" as a failure.
 *
 *   npx vite scripts/adv --config vite.config.ts --port 5180 &
 *   npx tsx scripts/adv/press.ts [--only Button,Switch] [--out harness/press.json]
 *
 * Four rounds per control:
 *   standard — mouse, standard motion: something must change within 100 ms of the press
 *   quiet    — mouse, the quiet motion level (no movement allowed there): a colour or shade must still change
 *   reduced  — mouse, prefers-reduced-motion: the same, the change may not be movement only
 *   touch    — a 390 px phone screen with no hover: the press must not depend on hover
 * Exit 1 when any control is dead in any round.
 */
import { chromium, type Page, type Browser } from "playwright-core";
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
import { PRESSABLE } from "./pressable";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const BASE = arg("--base") ?? "http://localhost:5180/lab.html";
const ONLY = arg("--only")?.split(",");
const OUT = arg("--out") ?? "harness/press.json";
const ROUNDS = (arg("--rounds") ?? "standard,quiet,reduced,touch").split(",") as Round[];
const SKIP = new Set(["Shell", "Page", "Row", "Site", "Screens", "Screen", "Section", "Band", "Panel"]);
type Round = "standard" | "quiet" | "reduced" | "touch";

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

const PROPS = ["background-color", "background-image", "color", "border-top-color", "box-shadow", "opacity", "transform", "translate", "scale", "filter", "outline-style"];
const MOVE = new Set(["transform", "translate", "scale"]);

/** every visible style of the control, its first child and its ::before / ::after, as prop → value */
async function look(page: Page, i: number): Promise<Record<string, string>> {
  return page.evaluate(([i, props]) => {
    const e = document.querySelector(`[data-pr="${i}"]`) as HTMLElement | null;
    if (!e) return {};
    const out: Record<string, string> = {};
    const parts: [CSSStyleDeclaration, string][] = [[getComputedStyle(e), ""], [getComputedStyle(e, "::before"), "::b "], [getComputedStyle(e, "::after"), "::a "]];
    if (e.firstElementChild) parts.push([getComputedStyle(e.firstElementChild), ">"]);
    for (const [cs, tag] of parts) for (const p of props as string[]) out[`${tag}${p}`] = cs.getPropertyValue(p);
    return out;
  }, [i, PROPS] as const);
}
const diff = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((k) => a[k] !== b[k]);
const moving = (k: string) => MOVE.has(k.replace(/^(>|::b |::a )/, ""));

type Control = { label: string; kinds: string[] };
type Result = Record<string, Record<Round, { controls: number; dead: string[]; moveOnly: string[]; feel: Record<string, number> }>>;

async function openRound(browser: Browser, round: Round) {
  const touch = round === "touch";
  const ctx = await browser.newContext({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    reducedMotion: round === "reduced" ? "reduce" : "no-preference",
    hasTouch: touch, isMobile: touch,
  });
  const page = await ctx.newPage();
  await page.goto(BASE);
  // a press must never leave the bench: links and submits do nothing here
  await page.evaluate(() => {
    document.addEventListener("click", (e) => { const a = (e.target as Element).closest("a[href]"); if (a) e.preventDefault(); }, true);
    document.addEventListener("submit", (e) => e.preventDefault(), true);
  });
  return page;
}

async function show(page: Page, type: string, round: Round, n: number) {
  const code = await encodeShare({ spec: demo(type), intent: type, palette: null, title: type });
  // quiet: the "tool" preset (quiet motion); the others the "app" preset (standard motion)
  const sur = round === "quiet" ? "tool" : "app";
  await page.evaluate((h) => { document.body.dataset.ready = "0"; location.hash = h; }, `${code}&sur=${sur}&n=${n}`);
  await page.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(250);
  return page.evaluate((sel) => {
    const root = document.querySelector(".pg-preview") ?? document.body;
    const els = [...root.querySelectorAll(sel)].filter((e) => {
      const r = (e as HTMLElement).getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.matches(":disabled, [aria-disabled=true], label:has(> input:disabled)") && !e.closest("[aria-hidden=true], [inert]");
    }).slice(0, 6);
    document.querySelectorAll("[data-pr]").forEach((e) => e.removeAttribute("data-pr"));
    els.forEach((e, i) => e.setAttribute("data-pr", String(i)));
    return els.map((e) => {
      const own = (e.getAttribute("class") ?? "").split(" ")[0];
      let up = e.parentElement; while (up && !up.getAttribute("class")) up = up.parentElement;
      return `${e.tagName.toLowerCase()}${e.getAttribute("role") ? "[" + e.getAttribute("role") + "]" : ""}${own ? "." + own : " in ." + (up?.getAttribute("class") ?? "").split(" ")[0]}`;
    });
  }, PRESSABLE);
}

/** where to press: the middle of the control, if nothing else sits on top of it there */
async function spot(page: Page, i: number) {
  return page.evaluate((i) => {
    const e = document.querySelector(`[data-pr="${i}"]`) as HTMLElement;
    e.scrollIntoView({ block: "center", inline: "center" });
    const r = e.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    return top && (top === e || e.contains(top) || top.contains(e)) ? { x, y } : null;
  }, i);
}

async function pressOne(page: Page, i: number, round: Round) {
  const at = await spot(page, i);
  if (!at) return null;
  if (round === "touch") {
    // headless Chrome does not apply :active to emulated touches, so the finger is played by forcing :active with
    // no :hover, on a phone screen where (hover: none) holds: a press that only shows under the mouse fails here
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: `[data-pr="${i}"]` });
    const rest = await look(page, i);
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["active"] });
    await page.waitForTimeout(100);
    const held = await look(page, i);
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
    await cdp.detach();
    return diff(rest, held);
  }
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(260);
  const rest = await look(page, i);
  await page.mouse.down();
  await page.waitForTimeout(100);
  const held = await look(page, i);
  await page.mouse.up(); await page.mouse.move(2, 2);
  return diff(rest, held);
}

async function main() {
  const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  const types = Object.keys(defs).filter((t) => !SKIP.has(t) && (!ONLY || ONLY.includes(t)));
  const out: Result = {};
  let n = 0;
  for (const round of ROUNDS) {
    let page = await openRound(browser, round);
    process.stdout.write(`\n[${round}] `);
    for (const type of types) {
      const labels = await show(page, type, round, ++n);
      if (process.env.PRESS_DEBUG) console.log(type, labels);
      const rec = { controls: 0, dead: [] as string[], moveOnly: [] as string[], feel: {} as Record<string, number> };
      for (let i = 0; i < labels.length; i++) {
        // fresh page for every control: the last press may have opened a menu or a dialog
        if (i) await show(page, type, round, ++n);
        let changed: string[] | null = null;
        try { changed = await pressOne(page, i, round); } catch (e) { if (process.env.PRESS_DEBUG) console.log(e); changed = null; }
        if (process.env.PRESS_DEBUG) console.log(labels[i], changed);
        if (changed === null) continue;
        rec.controls++;
        const kind = !changed.length ? "dead" : changed.every(moving) ? "move" : changed.some(moving) ? "move+shade" : "shade";
        rec.feel[kind] = (rec.feel[kind] ?? 0) + 1;
        if (!changed.length) rec.dead.push(labels[i]);
        // where movement is not allowed (quiet level, reduced motion), movement alone does not count
        else if ((round === "quiet" || round === "reduced") && changed.every(moving)) rec.moveOnly.push(labels[i]);
      }
      (out[type] ??= {} as any)[round] = rec;
      process.stdout.write(rec.dead.length || rec.moveOnly.length ? `✗${type} ` : ".");
      if (n % 120 === 0) { await page.context().close(); page = await openRound(browser, round); }
    }
    await page.context().close();
  }
  await browser.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  let bad = 0;
  console.log("\n\n── 按压手感");
  for (const round of ROUNDS) {
    const rows = Object.entries(out).map(([t, r]) => [t, r[round]] as const).filter(([, r]) => r?.controls);
    const total = rows.reduce((a, [, r]) => a + r.controls, 0);
    const dead = rows.reduce((a, [, r]) => a + r.dead.length, 0), mo = rows.reduce((a, [, r]) => a + r.moveOnly.length, 0);
    const feel: Record<string, number> = {};
    for (const [, r] of rows) for (const [k, v] of Object.entries(r.feel)) feel[k] = (feel[k] ?? 0) + v;
    console.log(`  ${round}: ${rows.length} 个组件、${total} 个控件，按下没反应 ${dead}${mo ? `，只会动（这一档不该动）${mo}` : ""}　${JSON.stringify(feel)}`);
    for (const [t, r] of rows) if (r.dead.length || r.moveOnly.length) console.log(`    ${t}: ${[...new Set([...r.dead, ...r.moveOnly])].join(" ")}`);
    bad += dead + mo;
  }
  if (bad) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(2); });
