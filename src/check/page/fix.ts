/**
 * Fix what can be fixed mechanically in an HTML page, then check again to prove it. Runtime-agnostic: the caller
 * supplies how to check and how to measure a page (Node: local files; Workers: Browser Run with the sandbox).
 * Ported from the former scripts/fix_html.py. Rules that stay: the input is never overwritten, a page with nothing to fix
 * comes back byte-identical, edits are spliced into the source (attributes on the exact tag + one <style> and one
 * dependency-free <script>), and anything that needs taste or content is listed with the reason.
 */
import { parse } from "parse5";
import { createTwoFilesPatch } from "diff";
import * as F from "./fix-assets";
import { bestLang, extend } from "../i18n";

extend(F.DONE, "done"); extend(F.NEEDS_PERSON, "person"); extend(F.WORDS, "words");
import type { Lang, PageReport } from "./run";

type El = { nodeName: string; tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: El[]; value?: string; parentNode?: El;
  sourceCodeLocation?: { startOffset: number; endOffset: number; startTag?: { startOffset: number; endOffset: number }; endTag?: { startOffset: number }; attrs?: Record<string, { startOffset: number; endOffset: number }> } | null };

export type PageAccess = {
  check(html: string): Promise<PageReport>;
  /** run a probe (function source) in the page at a viewport and return its result */
  scan(html: string, width: number, height: number, probe: string): Promise<any>;
};
export type FixResult = { html: string; done: string[]; before: Counts; after: Counts; left: { id: string; what: string; why: string }[]; beforeReport: PageReport; afterReport: PageReport };
type Counts = { error: number; warn: number; note: number };

const elements = (n: El) => (n.childNodes ?? []).filter((c) => c.tagName);
function* walk(n: El): Generator<El> { for (const c of n.childNodes ?? []) { if (c.tagName) yield c; if (c.childNodes) yield* walk(c); if ((c as any).content) yield* walk((c as any).content); } }
const attr = (n: El, k: string) => n.attrs?.find((a) => a.name === k)?.value;
const textOf = (n: El): string => (n.childNodes ?? []).map((c) => (c.nodeName === "#text" ? c.value ?? "" : c.tagName ? textOf(c) : "")).join("").replace(/\s+/g, " ").trim();
const WORDISH = /[\p{L}\p{N}_]/u;

class Edits {
  ins: [number, number, string][] = []; rep: [number, number, string][] = [];
  constructor(public src: string) {}
  insert(at: number, text: string, order = 0) { this.ins.push([at, order, text]); }
  replace(a: number, b: number, text: string) { this.rep.push([a, b, text]); }
  /** add an attribute to the exact start tag (never overwrite one the author wrote) */
  attr(n: El | null | undefined, name: string, value: string): boolean {
    const st = n?.sourceCodeLocation?.startTag;
    if (!n || !st || attr(n, name) !== undefined) return false;
    (n.attrs ??= []).push({ name, value });
    const raw = this.src.slice(st.startOffset, st.endOffset);
    this.insert(st.endOffset - (raw.endsWith("/>") ? 2 : 1), ` ${name}="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`);
    return true;
  }
  private setAttr(n: El, name: string, value: string) {
    const loc = n.sourceCodeLocation?.attrs?.[name];
    if (!loc) return false;
    this.replace(loc.startOffset, loc.endOffset, `${name}="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`);
    n.attrs!.find((a) => a.name === name)!.value = value;
    return true;
  }
  style(n: El | null | undefined, css: string): boolean {
    if (!n?.sourceCodeLocation?.startTag) return false;
    const cur = attr(n, "style");
    if (cur === undefined) return this.attr(n, "style", css);
    if (cur.includes(css)) return false;
    const c = cur.trim().replace(/;$/, "");
    return this.setAttr(n, "style", (c ? c + ";" : "") + css);
  }
  addClass(n: El | null | undefined, cls: string): boolean {
    if (!n?.sourceCodeLocation?.startTag) return false;
    const cur = attr(n, "class");
    if (cur === undefined) return this.attr(n, "class", cls);
    if (cur.split(/\s+/).includes(cls)) return false;
    return this.setAttr(n, "class", `${cur} ${cls}`.trim());
  }
  apply(): string {
    const ops = [...this.ins.map(([at, o, t]) => [at, at, o, t] as const), ...this.rep.map(([a, b, t]) => [a, b, 0, t] as const)].sort((x, y) => x[0] - y[0] || x[2] - y[2]);
    let out = "", last = 0;
    for (const [a, b, , t] of ops) { out += this.src.slice(last, a) + t; last = Math.max(last, b); }
    return out + this.src.slice(last);
  }
}

function guessLang(text: string) {
  if (/[぀-ヿ]/.test(text)) return "ja";
  if (/[一-鿿]/.test(text)) return "zh-CN";
  if (/[가-힯]/.test(text)) return "ko";
  return "en";
}
const count = (r: PageReport): Counts => {
  const c = { error: r.a11y.length, warn: 0, note: 0 };
  for (const f of r.findings) c[f.level as keyof Counts]++;
  return c;
};
const FIXABLE = new Set(["h-overflow", "h-overflow-tablet", "img-dimensions", "struck-price", "click-only", "no-expanded", "focus-invisible", "long-lines", "long-lines-cjk"]);

async function fixOnce(src: string, page: PageAccess, L: Lang): Promise<{ html: string; done: string[]; before: PageReport }> {
  const before = await page.check(src);
  const doc = parse(src, { sourceCodeLocationInfo: true }) as unknown as El;
  const ed = new Edits(src);
  const done: string[] = [], css: string[] = [];
  let helper = false;
  const note = (k: string, a: Record<string, any> = {}) => done.push(String(F.DONE[L][k]).replace(/\{(\w+)\}/g, (_, x) => String(a[x])));
  const by: Record<string, any[]> = {};
  for (const f of before.findings) (by[f.id] ??= []).push(f);
  const axe = new Set(before.a11y.map((v) => v.id));
  const html = elements(doc).find((e) => e.tagName === "html")!;
  const find = (path: [string, number][] | null | undefined): El | null => {
    if (!path || !html) return null;
    let n: El = html;
    for (const [tag, i] of path) { const k = elements(n)[i]; if (!k || k.tagName !== tag) return null; n = k; }
    return n;
  };
  const head = elements(html).find((e) => e.tagName === "head");
  const pageText = src.replace(/<[^>]+>/g, " ");
  const plang = (attr(html, "lang") || guessLang(pageText)).toLowerCase();
  const W = F.WORDS[bestLang(plang) ?? "en"];

  if (attr(html, "lang") === undefined && html.sourceCodeLocation?.startTag) { const lg = guessLang(pageText); ed.attr(html, "lang", lg); note("lang", { v: lg }); }
  if (by["no-viewport"] && head?.sourceCodeLocation?.startTag) { ed.insert(head.sourceCodeLocation.startTag.endOffset, '\n<meta name="viewport" content="width=device-width,initial-scale=1">'); note("viewport"); }

  // inputs whose only label is a placeholder
  const labelFor = new Set([...walk(doc)].filter((n) => n.tagName === "label").map((n) => attr(n, "for")));
  let nLab = 0;
  for (const n of walk(doc)) {
    if ((n.tagName === "input" || n.tagName === "textarea") && attr(n, "placeholder") && !["hidden", "submit", "button", "checkbox", "radio"].includes(attr(n, "type") ?? "")) {
      let p = n.parentNode, wrapped = false;
      while (p) { if (p.tagName === "label") { wrapped = true; break; } p = p.parentNode; }
      const id = attr(n, "id");
      if (wrapped || attr(n, "aria-label") || attr(n, "aria-labelledby") || (id && labelFor.has(id))) continue;
      if (ed.attr(n, "aria-label", attr(n, "placeholder")!)) nLab++;
    }
  }
  if (nLab) note("label", { n: nLab });

  // buttons that are only a symbol
  let nSym = 0;
  for (const n of walk(doc)) {
    if ((n.tagName === "button" || n.tagName === "a") && !attr(n, "aria-label") && !attr(n, "aria-labelledby")) {
      const t = textOf(n);
      if (t && !WORDISH.test(t) && [...t].length <= 3) {
        const key = F.SYMBOL.find(([chars]) => [...chars].some((ch) => t.includes(ch)))?.[1];
        if (key && ed.attr(n, "aria-label", W[key])) nSym++;
      }
    }
  }
  if (nSym) note("symbol", { n: nSym });

  // visible label vs accessible name (WCAG 2.5.3)
  if (axe.has("label-content-name-mismatch")) {
    const norm = (x: string) => x.toLowerCase().replace(/\s+/g, " ").replace(/[^\p{L}\p{N}_ ]/gu, "").trim();
    let nNm = 0;
    for (const n of walk(doc)) {
      const al = attr(n, "aria-label");
      if ((n.tagName === "button" || n.tagName === "a") && al) {
        const vis = textOf(n);
        if (norm(vis).length >= 2 && !norm(al).includes(norm(vis))) {
          const loc = n.sourceCodeLocation?.attrs?.["aria-label"];
          if (loc) { ed.replace(loc.startOffset, loc.endOffset, `aria-label="${`${vis} (${al})`.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`); nNm++; }
        }
      }
    }
    if (nNm) note("name", { n: nNm });
  }

  if (by["long-lines"] || by["long-lines-cjk"]) { css.push("p,li,dd,blockquote{max-width:" + (by["long-lines-cjk"] ? "40em" : "65ch") + "}"); note("measure"); }
  if (by["focus-invisible"] || by["no-focus-style"]) { css.push(F.FOCUS_CSS); note("focus"); }
  if (by["motion"]) { css.push(F.MOTION_CSS); note("motion"); }

  // struck-through prices
  let nSr = 0;
  for (const f of by["struck-price"] ?? []) for (const p of f.fx?.els ?? []) {
    const n = find(p);
    if (n?.sourceCodeLocation?.startTag) { ed.insert(n.sourceCodeLocation.startTag.endOffset, `<span class="kumi-sr">${W.was}</span>`); nSr++; }
  }
  if (nSr) { css.push(F.SR_CSS); note("sr-price", { n: nSr }); }

  // dialogs
  let uid = 0;
  const ensureId = (n: El | null, stem: string) => { if (!n) return null; const i = attr(n, "id"); if (i) return i; const nid = `kumi-${stem}-${++uid}`; return ed.attr(n, "id", nid) ? nid : null; };
  const dlgs = new Map<string, any>();
  for (const id of ["dialog-role", "dialog-name", "dialog-focus", "dialog-leak", "dialog-esc", "dialog-return"]) for (const f of by[id] ?? []) if (f.fx?.dlg) dlgs.set(JSON.stringify(f.fx.dlg), f.fx);
  for (const fx of dlgs.values()) {
    const d = find(fx.dlg);
    if (!d) continue;
    if (d.tagName !== "dialog" && attr(d, "role") === undefined) ed.attr(d, "role", "dialog");
    ed.attr(d, "aria-modal", "true");
    if (!attr(d, "aria-label") && !attr(d, "aria-labelledby") && fx.heading) { const hid = ensureId(find(fx.heading), "title"); if (hid) ed.attr(d, "aria-labelledby", hid); }
    ed.attr(d, "tabindex", "-1"); ed.attr(d, "data-kumi-dialog", "");
    if (fx.close) ed.attr(find(fx.close), "data-kumi-close", "");
    helper = true;
  }
  if (dlgs.size) note("dialog", { n: dlgs.size });

  // menu buttons without aria-expanded
  let nExp = 0;
  for (const f of by["no-expanded"] ?? []) {
    const b = find(f.fx?.btn), t = find(f.fx?.tgt);
    if (!b || !t) continue;
    const tid = ensureId(t, "menu");
    if (tid && ed.attr(b, "aria-controls", tid)) { ed.attr(b, "aria-expanded", "false"); ed.attr(b, "data-kumi-expands", ""); nExp++; helper = true; }
  }
  if (nExp) note("expanded", { n: nExp });

  // mouse-only elements
  let nKey = 0;
  for (const f of by["click-only"] ?? []) for (const e of f.fx?.els ?? []) {
    const n = find(e.path);
    if (!n) continue;
    ed.attr(n, "tabindex", "0"); ed.attr(n, "role", /location|href|navigate|window\.open/.test(e.onclick ?? "") ? "link" : "button");
    ed.attr(n, "data-kumi-key", ""); nKey++; helper = true;
  }
  for (const f of by["mouse-only"] ?? []) {
    const n = find(f.fx?.btn);
    if (!n) continue;
    if (!["button", "a", "input", "select", "textarea"].includes(n.tagName!) && attr(n, "tabindex") === undefined) ed.attr(n, "tabindex", "0");
    ed.attr(n, "data-kumi-key", ""); nKey++; helper = true;
  }
  if (nKey) note("key", { n: nKey });

  // measured in a browser: image sizes, blocks wider than the screen
  const imgs: any[] = by["img-dimensions"] ? await page.scan(src, 1440, 900, F.SCAN_IMGS) : [];
  const wide: any[] = [];
  if (by["h-overflow"]) wide.push(...((await page.scan(src, 390, 844, F.SCAN_WIDE)) ?? []));
  if (by["h-overflow-tablet"]) wide.push(...((await page.scan(src, 820, 1180, F.SCAN_WIDE)) ?? []));
  let nImg = 0;
  for (const i of imgs) { const n = find(i.path); if (n && ed.attr(n, "width", String(i.w))) { ed.attr(n, "height", String(i.h)); nImg++; } }
  if (nImg) { css.push(F.IMG_CSS); note("img", { n: nImg }); }
  let nWide = 0, stack = false;
  const seenW = new Set<string>();
  for (const wv of wide) {
    const k = JSON.stringify(wv.path);
    if (seenW.has(k)) continue;
    seenW.add(k);
    const n = find(wv.path);
    if (!n) continue;
    if (wv.tag === "svg" && !wv.viewBox && wv.w && wv.h) { ed.attr(n, "viewBox", `0 0 ${wv.w} ${wv.h}`); if (ed.style(n, "max-width:100%;height:auto")) nWide++; }
    else if (["img", "video", "canvas", "iframe", "svg"].includes(wv.tag)) { if (ed.style(n, "max-width:100%;height:auto")) nWide++; }
    else if (wv.parent?.grid) {
      const pk = JSON.stringify(wv.parent.path); if (seenW.has(pk)) continue; seenW.add(pk);
      if (ed.addClass(find(wv.parent.path), "kumi-stack")) { nWide++; stack = true; }
    } else if (wv.parent?.flexRow) {
      const pk = JSON.stringify(wv.parent.path); if (seenW.has(pk)) continue; seenW.add(pk);
      if (ed.style(find(wv.parent.path), "flex-wrap:wrap")) nWide++;
    } else if (!["table", "pre"].includes(n.tagName!) && ![...walk(n)].some((c) => c.tagName === "table" || c.tagName === "pre")) {
      // ordinary text blocks wrap once they are not wider than the screen
      if (ed.style(n, "max-width:100%;box-sizing:border-box")) nWide++;
    } else if (ed.style(n, "max-width:100%;overflow-x:auto;box-sizing:border-box")) {
      // wide data scrolls inside its own box (WCAG 1.4.10 allows it), reachable by keyboard
      nWide++;
      if (attr(n, "tabindex") === undefined) { ed.attr(n, "tabindex", "0"); ed.attr(n, "role", "region"); ed.attr(n, "aria-label", wv.heading || W.scroll); }
    }
  }
  if (stack) css.push("@media (max-width:640px){.kumi-stack{grid-template-columns:minmax(0,1fr)!important}.kumi-stack>*{min-width:0}}");
  if (nWide) note("wide", { n: nWide });

  // copyright year
  if (by["stale-year"]) {
    const year = new Date().getFullYear(); let nY = 0;
    for (const m of src.matchAll(/(©|&copy;|Copyright)(\s*)((?:\d{4}\s*[-–]\s*)?)(\d{4})/g)) {
      if (+m[4] < year) { const s = m.index! + m[0].length - 4; ed.replace(s, s + 4, String(year)); nY++; }
    }
    if (nY) note("year", { v: year });
  }

  if (css.length) {
    const style = '<style id="kumi-fix">\n/* added by `kumi check --fix` */\n' + css.join("\n") + "\n</style>\n";
    const hc = /<\/head\s*>/i.exec(src);
    ed.insert(hc ? hc.index : head?.sourceCodeLocation?.startTag?.endOffset ?? 0, style, 1);
  }
  if (helper) { const bc = /<\/body\s*>/i.exec(src); ed.insert(bc ? bc.index : src.length, F.HELPER, 1); }
  return { html: ed.apply(), done, before };
}

/** shop facts (hours, address, prices) only the owner knows: the fixer never invents them */
const BIZ_WHY: Partial<Record<Lang, string>> = { zh: "营业时间、地址、价格、法规上的说法只有店主能定，要由人改", en: "Hours, address and prices are facts only the owner knows; a person has to fill them in", ja: "営業時間・住所・価格は店主しか知らないので、人が書き入れる" };

/** fix, and if a fix exposed the next fixable problem (a viewport setting reveals phone overflow), fix once more */
export async function fixHtml(src: string, page: PageAccess, L: Lang = "zh"): Promise<FixResult> {
  const one = await fixOnce(src, page, L);
  let html = one.html, done = one.done;
  let after = done.length ? await page.check(html) : one.before;
  if (done.length && after.findings.some((f) => FIXABLE.has(f.id) || f.id.startsWith("dialog-"))) {
    const two = await fixOnce(html, page, L);
    if (two.done.length) { html = two.html; done = [...done, ...two.done]; after = await page.check(html); }
  }
  const P = F.NEEDS_PERSON[L], G = F.PERSON_GROUP;
  const DATA = new Set(["pct-sum", "negative-rate", "mixed-dates", "mixed-currency", "total-mismatch"]);
  const left = [
    ...after.a11y.map((v: any) => ({ id: v.id, what: v.name ?? v.help, why: P[v.id] ?? P[G[v.id]] ?? "" })),
    ...after.findings.filter((f) => f.level !== "note").map((f) => ({ id: f.id, what: f.what, why: P[f.id] ?? (DATA.has(f.id) ? P.data : f.id.startsWith("biz-") || f.id.startsWith("jp-") ? (P.business ?? BIZ_WHY[L] ?? BIZ_WHY.en) : P[G[f.id]]) ?? "" })),
  ];
  return { html: done.length ? html : src, done, before: count(one.before), after: count(after), left, beforeReport: one.before, afterReport: after };
}

/** unified diff of the fix, for review */
export const fixDiff = (name: string, before: string, after: string, outName = name.replace(/(\.html?)$/i, ".fixed$1")) =>
  createTwoFilesPatch(name, outName, before, after, "", "", { context: 3 });
