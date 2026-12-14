/**
 * The page check, run inside the page a person is looking at (bookmarklet / browser extension): no install,
 * no command line, no server. Same checker as the CLI and the web gate (collectPage), different "page":
 *   - the page itself is the desktop page (its current width);
 *   - phone and tablet widths load the same address in an off-screen frame when the site allows framing,
 *     otherwise those checks are skipped and the report says so;
 *   - keyboard walk-through needs trusted key events, so it is skipped here (the CLI does it).
 * Probes run as precompiled functions (no eval), so a page that forbids eval still gets checked; only the
 * phone/tablet frames inject a script, and fall back to "skipped" when the page forbids that.
 */
import axe from "axe-core";
import { FNS } from "kumi-probes";
import { collectPage, type Lang, type PageLike } from "./run";
import { bestLang } from "../i18n";
import { fromRendered, toFixPrompt, toHTML, toMarkdown, type Report } from "../report";

const known = FNS as [string, (...a: any[]) => any][];

/** run `(${src})(${json})` against the precompiled probe with that source */
async function callKnown(expr: string): Promise<any> {
  for (const [src, fn] of known) {
    const head = `(${src})(`;
    if (expr.startsWith(head) && expr.endsWith(")")) {
      const arg = expr.slice(head.length, -1);
      return await fn(...(arg ? [JSON.parse(arg)] : []));
    }
  }
  throw new Error("unknown probe");
}

let seq = 0;
/** run an expression inside another same-origin document by adding a script to it (needs inline scripts allowed) */
async function inject(win: Window, code: string, isExpr: boolean): Promise<any> {
  const id = `__kumi_${Date.now().toString(36)}_${seq++}`;
  const doc = win.document;
  const s = doc.createElement("script");
  s.textContent = isExpr ? `window[${JSON.stringify(id)}] = Promise.resolve().then(() => ${code});` : `${code}\n;window[${JSON.stringify(id)}] = 1;`;
  (doc.head ?? doc.documentElement).appendChild(s);
  s.remove();
  const r = (win as any)[id];
  if (r === undefined) throw new Error("blocked");
  delete (win as any)[id];
  return await r;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function mainPage(): PageLike {
  return {
    evaluate: callKnown,
    keyboard: { press: async () => {} },
    locator: () => ({ count: async () => 0, focus: async () => {}, getAttribute: async () => null, hover: async () => {}, click: async () => {} }),
    url: () => location.href,
    addStyleTag: async () => undefined,
    // axe is bundled: hand our copy to the fresh name the checker asks for (wrapAxe), never reuse the page's window.axe
    addScriptTag: async (o: { content: string }) => { const m = /^\/\*kumi-axe:(__kumiAxe_\w+)\*\//.exec(o.content); if (m) (window as any)[m[1]] = axe; return undefined; },
    screenshot: async () => new Uint8Array(),
    waitForTimeout: wait,
    close: async () => {},
  };
}

/** the same address in an off-screen frame of the given size; rejects when the site cannot be framed or scripted */
async function framePage(width: number, height: number, axeSrc: string): Promise<PageLike> {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.tabIndex = -1;
  f.style.cssText = `position:fixed;left:-${width + 4000}px;top:0;width:${width}px;height:${height}px;border:0;opacity:0;pointer-events:none;`;
  f.src = location.href;
  document.documentElement.appendChild(f);
  try {
    await new Promise<void>((ok, bad) => {
      const t = setTimeout(() => bad(new Error("timeout")), 20000);
      f.addEventListener("load", () => { clearTimeout(t); ok(); }, { once: true });
    });
    const win = f.contentWindow!;
    if (!win.document?.body) throw new Error("not readable");
    await inject(win, "1", true); // can we run anything at all?
    await wait(600);
    return {
      evaluate: (expr) => inject(win, expr, true),
      keyboard: { press: async () => {} },
      locator: () => ({ count: async () => 0, focus: async () => {}, getAttribute: async () => null, hover: async () => {}, click: async () => {} }),
      url: () => location.href,
      addStyleTag: async () => undefined,
      addScriptTag: async () => inject(win, axeSrc, false),
      screenshot: async () => new Uint8Array(),
      waitForTimeout: wait,
      close: async () => { f.remove(); },
    };
  } catch (e) {
    f.remove();
    throw e;
  }
}

export function pageLang(): Lang {
  // the reader's language (the browser's), not the page's: a studio in Ohio checking a Spanish site reads English
  for (const l of navigator.languages ?? [navigator.language]) { const b = bestLang(l); if (b) return b; }
  return "en";
}

/** check the current page; returns the same report the CLI and the web gate produce */
export async function checkHere(lang: Lang = pageLang()): Promise<Report> {
  const width = Math.max(320, innerWidth);
  // phone and tablet need a frame of the same address: try once, and skip both if the site does not allow it
  let canFrame = true;
  try { const p = await framePage(390, 844, ""); await p.close(); } catch { canFrame = false; }
  const raw = await collectPage(async (w, h) => (w === width ? mainPage() : framePage(w, h, (axe as any).source ?? "")), {
    url: location.href, lang, width, noMobile: !canFrame, noInteract: true, shot: false, axeSource: "",
  });
  return fromRendered(raw, document.title || location.href);
}

export { toFixPrompt, toHTML, toMarkdown };
