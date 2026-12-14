/**
 * The page check, runtime-agnostic: the same code runs on Cloudflare Workers (Browser Run) and on Node
 * (CLI, server, Docker). The caller supplies `open`, which creates a page at a viewport, applies its network
 * policy (public-only / sandbox) and navigates; everything else happens here.
 * Ported from the former scripts/check_url.py; the output format is unchanged (src/check/report.ts fromRendered reads it).
 */
import * as A from "./assets";
import { BIZ_MSG, businessFindings, lawFindings, type Facts } from "./industry";

import { extend } from "../i18n";

for (const l of ["zh", "en", "ja"] as const) A.MSG[l] = { ...BIZ_MSG[l], ...(A.MSG[l] ?? {}) };
// other languages: one JSON each in src/check/i18n/locales, English under every missing key
extend(A.MSG, "msg"); extend(A.AXE_NAME, "axeName"); extend(A.AXE_FIX, "axeFix");

export type { Lang } from "../i18n";
import type { Lang } from "../i18n";

/** the part of a Playwright Page we use (playwright-core and @cloudflare/playwright both satisfy it) */
export interface PageLike {
  evaluate(expression: string): Promise<any>;
  keyboard: { press(key: string): Promise<void> };
  locator(selector: string): {
    count(): Promise<number>; focus(): Promise<void>; getAttribute(name: string): Promise<string | null>;
    hover(o?: { timeout?: number }): Promise<void>; click(o?: { timeout?: number; noWaitAfter?: boolean }): Promise<void>;
  };
  url(): string;
  addStyleTag(o: { content: string }): Promise<unknown>;
  addScriptTag(o: { content: string }): Promise<unknown>;
  screenshot(o: { fullPage?: boolean; type?: "jpeg"; quality?: number }): Promise<Uint8Array>;
  waitForTimeout(ms: number): Promise<void>;
  /** false when the opener gave up waiting for the page to stop changing (set by the runner, not by the page) */
  kumiSettled?: boolean;
  close(): Promise<void>;
}
export type Opener = (width: number, height: number, mobile?: boolean) => Promise<PageLike>;

export type RawFinding = { id: string; level: "error" | "warn" | "note"; where: string; a?: Record<string, any>; fx?: any };
export type PageReport = {
  url: string; lang: Lang; score: number; a11y: any[]; findings: any[]; type: any;
  mobileChecked: boolean; interactChecked: boolean; shot?: string;
  /** the page was still changing when the check started measuring (see assets.ts SETTLE) */
  unsettled?: boolean;
};

/** call a probe (a function's source) inside the page with a JSON argument */
const ev = (pg: PageLike, src: string, arg?: unknown) => pg.evaluate(`(${src})(${arg === undefined ? "" : JSON.stringify(arg)})`);
const sleep = (pg: PageLike, ms: number) => pg.waitForTimeout(ms);
const WORDISH = /[\p{L}\p{N}_]/u;
const LOOK = new Set(["gradient-hero", "gradient-text", "glow", "glass-card", "pill-eyebrow", "icon-card-row", "purple", "all-centered", "default-font"]);

/**
 * The same problem on three buttons is one finding with three places, not the same sentence three times: a reader
 * sees the pattern, and a reviewer counting problems counts problems (axe findings are already grouped this way).
 * Changes the array in place and returns it.
 */
export function mergeSame<T extends { id: string; level: string; what: string; fix?: string; where?: string; places?: string[]; count?: number }>(findings: T[]): T[] {
  for (let i = 0; i < findings.length; i++) {
    const a = findings[i];
    const same = findings.filter((b, j) => j > i && b.id === a.id && b.level === a.level && b.what === a.what && b.fix === a.fix);
    if (!same.length) continue;
    const places = [...new Set([a.where, ...same.map((b) => b.where)])].filter((w): w is string => !!w && w !== "page");
    // count = how many findings were merged (two buttons at one selector are still two); places = where, at most 6
    a.count = same.length + 1;
    if (places.length > 1) a.places = places.slice(0, 6);
    for (const b of same) findings.splice(findings.indexOf(b), 1);
  }
  return findings;
}

export function standards(scs: string[], levelHint?: string): string[] {
  return scs.map((sc) => {
    const lv = A.SC_LEVEL[sc] ?? levelHint ?? "";
    const parts = [`WCAG 2.2 ${sc}` + (lv ? ` (${lv})` : "")];
    if (!A.WCAG22.has(sc) && (lv === "A" || lv === "AA")) parts.push(`EN 301 549 9.${sc}`);
    if (!A.WCAG21.has(sc) && !A.WCAG22.has(sc) && (lv === "A" || lv === "AA")) parts.push(`JIS X 8341-3 ${sc}`);
    return parts.join(" · ");
  });
}

/** arguments we computed ourselves; every other string argument came from the page and is blanked for the fix request */
const OUR_ARGS = new Set(["actual", "code", "fmts", "list"]);
function ourArgs(a: Record<string, any> = {}) {
  return Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === "number" || OUR_ARGS.has(k) || /^[\d.,%\s+−-]{0,20}$/.test(String(v)) ? v : "…"]));
}

function fmt(lang: Lang, id: string, args: Record<string, any> = {}): [string, string] {
  const [what, fix] = A.MSG[lang]?.[id] ?? A.MSG.en?.[id] ?? [id, ""];
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (m, k) => (k in args ? String(args[k]) : m));
  return [fill(what), fill(fix)];
}

const TABLET = `() => { const W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth <= W + 2) return [];
  const w = [...document.body.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > W + 2 && getComputedStyle(e).position !== 'fixed').sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
  const s = w ? w.tagName.toLowerCase() + (w.id ? '#' + w.id : w.classList.length ? '.' + [...w.classList].slice(0, 2).join('.') : '') : 'body';
  return [{ id: 'h-overflow-tablet', level: 'warn', where: s, a: { w: document.documentElement.scrollWidth, vw: W } }]; }`;

/** the interaction pass: press Tab, open popups and menus, press Esc (each guard against false positives is commented where it applies) */
export async function interact(open: () => Promise<PageLike>): Promise<RawFinding[]> {
  const out: RawFinding[] = [];
  const seen = new Set<string>();
  const add = (id: string, level: RawFinding["level"], where: string, a?: Record<string, any>, fx?: any) => {
    const k = id + "\u0000" + where;
    if (seen.has(k)) return;   // the same problem on another popup still counts: it is another place to fix
    seen.add(k); out.push({ id, level, where, a: a ?? {}, ...(fx ? { fx } : {}) });
  };
  const pages: PageLike[] = [];
  const fresh = async () => { const p = await open(); pages.push(p); while (pages.length > 2) await pages.shift()!.close().catch(() => {}); return p; };
  const clean = async (pg: PageLike) => { if (await ev(pg, A.OVERLAYS, true)) await ev(pg, A.HIDE_PRE); return pg; };
  try {
    let pg = await fresh();
    for (const f of (await ev(pg, A.STATIC_KEYS)) as RawFinding[]) { out.push(f); seen.add(f.id + "\u0000" + f.where); }
    // a popup that opens by itself (newsletter, cookie wall); a preloader or intro that goes away by itself is not one
    if ((await ev(pg, A.OVERLAYS, true)) && (await sleep(pg, 2500), await ev(pg, A.OVERLAYS, true))) {
      const info = await ev(pg, A.OVERLAY_INFO);
      if (info) {
        if (!info.role) add("dialog-role", "error", info.sel, undefined, info.fx);
        else if (!info.named) add("dialog-name", "warn", info.sel, undefined, info.fx);
        if (!info.focusInside) add("dialog-focus", "error", info.sel, undefined, info.fx);
        await pg.keyboard.press("Escape"); await sleep(pg, 250);
        if (await ev(pg, A.OVERLAY_INFO)) add("dialog-esc", "warn", info.sel, undefined, info.fx);
      }
      pg = await fresh();
    }
    await clean(pg);
    // keyboard walk (transitions off, so a ring that fades in is measured at its end state)
    await pg.addStyleTag({ content: "*,*::before,*::after{transition:none!important}" });
    await ev(pg, "() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); }");
    const walk: any[] = [], invisible: string[] = [], hidden: string[] = [], covered: string[] = [];
    for (let i = 0; i < 80; i++) {
      await pg.keyboard.press("Tab");
      const f = await ev(pg, A.FOCUS_NOW);
      if (!f) { if (walk.length) break; continue; }
      if (walk.length && f.id === walk[0].id) break;
      // the same element three Tabs in a row: focus really is stuck (look-alike inputs have different ids)
      // an iframe (an embedded form, a map, a video) keeps focus inside its own page, which this walk cannot see: not a trap
      if (walk.length >= 3 && walk.slice(-3).every((w) => w.id === f.id)) { if (!/^iframe\b/i.test(f.sel ?? "")) add("key-trap", "error", f.sel); break; }
      walk.push(f);
      if (f.hidden) hidden.push(f.sel); else if (!f.visibleStyle) invisible.push(f.sel);
      if (f.covered && !f.inOverlay) covered.push(f.sel);
    }
    if (invisible.length) add("focus-invisible", "warn", invisible[0], { n: invisible.length });
    if (hidden.length) add("focus-hidden", "warn", hidden[0], { n: hidden.length });
    if (covered.length) add("focus-obscured", "warn", covered[0], { n: covered.length });

    // open menus / dialogs from their buttons, with the keyboard first
    const trig = ((await ev(pg, A.TRIGGERS)) as any[])
      .filter((t) => !A.DANGER.test(t.text) && (t.aria || A.OPEN_HINT.test(t.text) || !WORDISH.test(t.text))).slice(0, 6);
    for (const t of trig) {
      pg = await clean(await fresh());
      await ev(pg, A.TRIGGERS);
      const sel = `[data-kumi-t="${t.i}"]`;
      const loc = pg.locator(sel);
      if (!(await loc.count())) continue;
      const exp0 = await loc.getAttribute("aria-expanded");
      const tpath = await ev(pg, `(s) => (${A.PATH_JS})(document.querySelector(s))`, sel);
      const u0 = pg.url();
      // watch the area untouched first: live tickers and animations add things by themselves; skip if they never stop
      const settled = async () => {
        for (let k = 0; k < 3; k++) { await ev(pg, A.SNAP); await sleep(pg, 350); if (!(await ev(pg, A.APPEARED, t.i))) return true; }
        return false;
      };
      await loc.focus(); await sleep(pg, 300);
      if (!(await settled())) continue;
      await ev(pg, A.OVERLAYS, { pre: true });   // what is already on screen is not what this button opens
      await pg.keyboard.press("Enter"); await sleep(pg, 350);
      if (!((await ev(pg, A.APPEARED, t.i)) > 0)) {
        // hover first: tooltips that follow the mouse are not something the click opened
        try {
          await loc.hover({ timeout: 1500 }); await sleep(pg, 300);
          if (!(await settled())) continue;
          await loc.click({ timeout: 1500, noWaitAfter: true }); await sleep(pg, 350);
        } catch { continue; }
        if (!(await ev(pg, A.APPEARED, t.i))) continue;
        add("mouse-only", "error", t.sel, undefined, { btn: tpath });
      }
      if (pg.url().split("#")[0] !== u0.split("#")[0]) continue;   // it navigated away: not a menu
      if ((await ev(pg, A.VANISHED)) > 0.2) continue;               // it swapped the view (tabs, app navigation): not a menu
      // picking an item in a list that fills a detail pane (mail, master–detail) is a selection, not a disclosure
      if ((await loc.getAttribute("aria-current")) || (await loc.getAttribute("aria-selected")) === "true") continue;
      const modal = (await ev(pg, A.OVERLAYS, true)) ? await ev(pg, A.OVERLAY_INFO) : null;
      if (modal) {
        if (!modal.role) add("dialog-role", "error", modal.sel, undefined, modal.fx);
        else if (!modal.named) add("dialog-name", "warn", modal.sel, undefined, modal.fx);
        if (!modal.focusInside) add("dialog-focus", "error", modal.sel, undefined, modal.fx);
        else {
          for (let k = 0; k < 12; k++) {
            await pg.keyboard.press("Tab");
            const f = await ev(pg, A.FOCUS_NOW);
            if (f && !f.inOverlay) { add("dialog-leak", "error", modal.sel, undefined, modal.fx); break; }
          }
        }
        await pg.keyboard.press("Escape"); await sleep(pg, 300);
        if (await ev(pg, A.OVERLAY_INFO)) add("dialog-esc", "warn", modal.sel, undefined, modal.fx);
        else if ((await ev(pg, "() => !!document.activeElement && document.activeElement.getAttribute('data-kumi-t')")) !== String(t.i)) add("dialog-return", "warn", modal.sel, undefined, modal.fx);
      } else {
        const exp1 = await loc.getAttribute("aria-expanded");
        if (exp1 !== "true" || exp0 === exp1) {
          await ev(pg, "() => { window.__kumiWantPath = true; }");
          const tgt = await ev(pg, A.APPEARED, t.i);
          await ev(pg, "() => { window.__kumiWantPath = false; }");
          add("no-expanded", "warn", t.sel, { text: t.text }, { btn: tpath, tgt });
        }
      }
    }
  } finally {
    for (const p of pages) await p.close().catch(() => {});
  }
  return out;
}

const toBase64 = (b: Uint8Array) => {
  if (typeof Buffer !== "undefined") return Buffer.from(b).toString("base64");
  let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

/** run every check on one page */
export async function collectPage(open: Opener, o: {
  url: string; lang?: Lang; width?: number; noMobile?: boolean; noInteract?: boolean; shot?: boolean; axeSource: string;
  /** axe-core's own translation for the report language (rule names and summaries we have not translated ourselves) */
  axeLocale?: unknown;
}): Promise<PageReport> {
  const L: Lang = o.lang ?? "zh", width = o.width ?? 1440;
  const year = new Date().getFullYear();
  const main = await open(width, 900);
  let axr: any, probe: RawFinding[], typ: any, shot: string | undefined, biz: RawFinding[] = [], law: RawFinding[] = [], launch: RawFinding[] = [], language: RawFinding[] = [], clip: RawFinding[] = [];
  // false when the page was still changing when the opener stopped waiting (assets.ts SETTLE): anything that
  // appeared after that is not in this report, and the report says so rather than looking repeatable
  const settled = main.kumiSettled;
  try {
    await main.addScriptTag({ content: o.axeSource });
    if (o.axeLocale) await ev(main, `() => { try { axe.configure({ locale: ${JSON.stringify(o.axeLocale)} }); } catch {} }`);
    axr = await ev(main, A.AXE_RUN);
    probe = await ev(main, A.PROBE, year);
    typ = await ev(main, A.TYPE);
    const facts = (await ev(main, A.FACTS)) as Facts;
    biz = businessFindings(facts);
    law = lawFindings(facts);
    launch = await ev(main, A.LAUNCH);
    language = await ev(main, A.LANGUAGE);
    clip = await ev(main, A.CLIP);
    if (o.shot) shot = "data:image/jpeg;base64," + toBase64(await main.screenshot({ fullPage: true, type: "jpeg", quality: 60 }));
  } finally { await main.close().catch(() => {}); }
  let mob: RawFinding[] = [];
  if (!o.noMobile) {
    const m = await open(390, 844, true);
    try { mob = await ev(m, A.MOBILE); if (!clip.length) clip = await ev(m, A.CLIP); } finally { await m.close().catch(() => {}); }
    const t = await open(820, 1180);
    try { const tab: RawFinding[] = await ev(t, TABLET); if (!mob.some((f) => f.id === "h-overflow")) mob.push(...tab); } finally { await t.close().catch(() => {}); }
    // WCAG 1.4.10 reflow is measured at 320 CSS px: a page can pass at 390 and still scroll sideways there
    if (!mob.some((f) => f.id === "h-overflow")) {
      const n = await open(320, 640, true);
      try { const r: RawFinding[] = await ev(n, TABLET); mob.push(...r.map((f) => ({ ...f, id: "h-overflow", level: "error" as const }))); } finally { await n.close().catch(() => {}); }
    }
  }
  const keys = o.noInteract ? [] : await interact(() => open(width, 900));

  const ax = (axr.violations as any[]).map((v) => {
    const scs = [...new Set((v.tags as string[]).filter((t) => /^wcag\d{3,4}$/.test(t)).map((t) => t.replace(/^wcag(\d)(\d)(\d+)$/, "$1.$2.$3")))].sort();
    const lvl = v.tags.includes("wcag2aa") || v.tags.includes("wcag21aa") || v.tags.includes("wcag22aa") ? "AA" : v.tags.includes("wcag2a") || v.tags.includes("wcag21a") ? "A" : "";
    return { ...v, name: A.AXE_NAME[L]?.[v.id] ?? v.help, fixText: A.AXE_FIX[L]?.[v.id] ?? v.fix, standards: standards(scs, lvl) };
  });
  const findings: any[] = [];
  const push = (f: RawFinding, group: string) => {
    const [what, fix] = fmt(L, f.id, f.a);
    // the same sentence with everything the page wrote (button labels, titles, placeholders, font names) blanked:
    // only this version may reach the fix request an AI builder acts on
    const [safe] = fmt(L, f.id, ourArgs(f.a));
    findings.push({ id: f.id, group, level: f.level, where: f.where ?? "page", what, fix, ...(safe !== what ? { safe } : {}), standards: standards(A.OWN_SC[f.id] ?? []), ...(A.OWN_REL[f.id] ? { related: standards(A.OWN_REL[f.id]) } : {}), ...(f.fx ? { fx: f.fx } : {}) });
  };
  for (const f of probe) push(f, LOOK.has(f.id) ? "look" : "page");
  for (const f of typ.findings) push(f, "type");
  // axe's target-size already reports the same element: one finding, not two
  const axeTarget = (axr.violations as any[]).some((v) => v.id === "target-size");
  for (const f of mob) if (!(axeTarget && f.id === "tap-target")) push(f, "mobile");
  for (const f of keys) push(f, "a11y");
  for (const f of biz) push(f, "business");
  for (const f of law) push(f, "law");
  for (const f of launch) push(f, "launch");
  // language names in the reader's language (“Spanisch”, “스페인어”), from the code the probe found
  const langName = (code: string) => { try { return new Intl.DisplayNames([L], { type: "language" }).of(code) ?? code; } catch { return code; } };
  const scriptName = (code: string) => { try { return new Intl.DisplayNames([L], { type: "script" }).of(code) ?? code; } catch { return code; } };
  // a script (Cyrillic, Arabic, Devanagari) is shared by many languages: name the script, not a guessed language
  for (const f of language) push({ ...f, a: { ...f.a, actual: f.a?.script ? scriptName(String(f.a.script)) : langName(String(f.a?.actual ?? "")) } }, "a11y");
  for (const f of clip) push(f, "mobile");
  if (axr.reviewContrast) push({ id: "contrast-review", level: "note", where: axr.reviewWhere, a: { n: axr.reviewContrast } }, "a11y");

  const nodes = ax.reduce((n, v) => n + v.nodes, 0);
  // the measured result wins: when the keyboard walk saw focus it could not see, the CSS hint about removed outlines says nothing more
  if (findings.some((f) => f.id === "focus-invisible")) { const i = findings.findIndex((f) => f.id === "no-focus-style"); if (i >= 0) findings.splice(i, 1); }
  mergeSame(findings);
  const errs = findings.filter((f) => f.level === "error").length, warns = findings.filter((f) => f.level === "warn").length;
  const score = Math.max(0, 100 - Math.min(50, nodes * 4) - Math.min(40, errs * 8) - Math.min(30, warns * 3));
  return { url: o.url, lang: L, score, a11y: ax, findings, type: { sizes: typ.sizes, body: typ.body, textColors: typ.textColors, maxLine: typ.maxLine },
    mobileChecked: !o.noMobile, interactChecked: !o.noInteract, ...(settled === false ? { unsettled: true } : {}), ...(shot ? { shot } : {}) };
}
