/**
 * Entry for the bookmarklet build (cli/kumi-check.js): click a bookmark on any page → a panel on the right
 * checks that page and lists what to fix, with "copy the fix request for your AI" and "download the report".
 * The panel lives in a closed shadow root so the checks never see it.
 */
import { checkHere, pageLang, toFixPrompt, toHTML } from "./inpage";
import { STYLE } from "../report";
import { SHAPE, THEME_CSS } from "../theme";
import type { Report } from "../report";
import { BUNDLES, EXTRA_LANGS, RTL, fill, register, words, type Lang } from "../i18n";

const L = pageLang();
let T = words("panel", L);
// languages other than zh / en / ja sit next to this file (lang/<code>.js) and load only when the reader needs one
const BASE = (document.currentScript as HTMLScriptElement | null)?.src ?? "";
declare const __KUMI_LANG_SRI__: Record<string, string> | undefined;
const LANG_SRI: Record<string, string> = typeof __KUMI_LANG_SRI__ === "undefined" ? {} : __KUMI_LANG_SRI__;
/** loaded from a pinned build (…@bm-<hash>/kumi-check.js): it never changes, so it says when a newer one exists */
const PINNED = /@bm-[0-9a-f]{12}\//.exec(BASE)?.[0].slice(1, -1) ?? "";
async function newerBuild(): Promise<boolean> {
  if (!PINNED) return false;
  try {
    const r = await fetch("https://cdn.jsdelivr.net/gh/nekonotego/KumiUI@cli/pin.json", { credentials: "omit", referrerPolicy: "no-referrer" });
    const j = await r.json();
    return typeof j?.tag === "string" && /^bm-[0-9a-f]{12}$/.test(j.tag) && j.tag !== PINNED;
  } catch { return false; }
}
async function ensureLang(l: Lang) {
  if (BUNDLES[l] || !(EXTRA_LANGS as readonly string[]).includes(l) || !BASE) return;
  const g = globalThis as any;
  if (!g.__kumiLocales?.[l]) await new Promise<void>((done) => {
    const s = document.createElement("script");
    s.src = new URL(`lang/${l}.js`, BASE).href;
    // a pinned bookmark (…@bm-<hash>/) loads exactly the language file built with this one
    if (PINNED && LANG_SRI[l]) { s.integrity = LANG_SRI[l]; s.crossOrigin = "anonymous"; }
    s.onload = s.onerror = () => { s.remove(); done(); };
    document.head.appendChild(s);
  });
  if (g.__kumiLocales?.[l]) { register(l, g.__kumiLocales[l]); T = words("panel", l); }
}
const COLON = /^(zh|ja)/.test(L) ? "：" : ": ";
/** test hooks (__kumiShow, __kumiLastReport, __kumiPanel) exist only when the page asked for them before loading */
const TEST = (globalThis as any).__kumiTest === true;
/** after this long the wait text says the check is slow and offers Cancel */
const SLOW_MS = 45_000;
// panel words not yet in src/check/i18n (PANEL): used when the locale has none. TODO move to base.ts PANEL.
const SLOW: Record<string, { slow: string; cancel: string }> = {
  zh: { slow: "这个页面检查得比平时慢（可能很大，或者一直在加载）。可以继续等，也可以取消。", cancel: "取消检查" },
  ja: { slow: "このページのチェックはいつもより時間がかかっています（大きいページか、読み込みが続いている可能性があります）。このまま待つか、キャンセルできます。", cancel: "チェックをキャンセル" },
  en: { slow: "This page is taking longer than usual (it may be large, or still loading). You can keep waiting or cancel.", cancel: "Cancel the check" },
};
const slowWords = () => ({ ...(SLOW[L.split("-")[0]] ?? SLOW.en), ...(T.slow ? { slow: T.slow } : {}), ...(T.cancel ? { cancel: T.cancel } : {}) });

/** find a finding's element: axe gives CSS selectors; our own checks give "tag.class \"text\"" */
function locate(f: { where?: string; places?: string[] } | undefined, host: Element): Element | null {
  if (!f) return null;
  for (const c of [...(f.places ?? []), f.where ?? ""]) {
    const m = c.match(/^(.*?)(?:\s+"([^"]*)")?$/); if (!m || !m[1].trim()) continue;
    try {
      const els = [...document.querySelectorAll(m[1].trim())].filter((e) => !host.contains(e) && (e as HTMLElement).getClientRects().length);
      const want = (m[2] ?? "").replace(/…$/, "");
      const hit = want ? els.find((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").startsWith(want)) : els[0];
      if (hit) return hit;
    } catch { /* not a selector */ }
  }
  return null;
}
/** a box drawn over the element for a few seconds; the page's own styles are not touched */
function outline(el: Element) {
  const r = el.getBoundingClientRect(), box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.style.cssText = `position:fixed;left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;outline:3px solid #B42318;box-shadow:0 0 0 6px rgba(255,255,255,.9);pointer-events:none;z-index:2147483646;border-radius:4px`;
  document.documentElement.appendChild(box);
  setTimeout(() => box.remove(), 3500);
}

const CSS = `
:host { all: initial; }
.p { position: fixed; top: 12px; inset-inline-end: 12px; bottom: 12px; width: min(400px, calc(100vw - 24px)); z-index: 2147483647; display: flex; flex-direction: column;
  background: var(--k-card); color: var(--k-t1); border: 1px solid var(--k-line); border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,.18);
  font: 14px/1.6 var(--k-font); }
.hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--k-line); }
h2 { margin: 0; font-size: 16px; font-weight: 700; }
.body { flex: 1; overflow: auto; padding: 12px 16px; background: var(--k-page); }
.body:focus-visible { outline: 2px solid var(--k-brand); outline-offset: -2px; }
.k-verdict:focus { outline: 2px solid var(--k-brand); outline-offset: 2px; }
button:focus-visible, summary:focus-visible { outline: 2px solid var(--k-brand); outline-offset: 2px; border-radius: 4px; }
h3 { font-size: 12px; color: var(--k-t2); margin: 16px 0 8px; font-weight: 600; text-transform: none; }
.k-f { padding: 8px 12px; } .k-f h3 { font-size: 14px; margin: 4px 0; } .k-f p { font-size: 12px; }
.small { font-size: 12px; color: var(--k-t2); }
.ft { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--k-line); }
.ft[hidden] { display: none; }
button { font: inherit; cursor: pointer; border-radius: 8px; padding: 8px 12px; border: 1px solid var(--k-line); background: var(--k-card); color: var(--k-t1); }
button:hover { background: var(--k-head); }
button.primary { flex: 1 1 100%; background: var(--k-brand); border-color: var(--k-brand); color: var(--k-on-brand); font-weight: 600; } button.primary:hover { background: var(--k-brand-hover); }
.slow { margin: 12px 0 8px; }
.x { padding: 4px 8px; }
details { margin-top: 12px; } summary { cursor: pointer; }
.status { flex: 1 1 100%; margin: 0; min-height: 1.6em; }
@media (prefers-reduced-motion: no-preference) { .spin { display: inline-block; animation: s 1s linear infinite; } @keyframes s { to { transform: rotate(360deg); } } }
`;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// where focus was before the panel opened; it goes back there when the panel closes
let returnTo: HTMLElement | null = null;
function mount() {
  document.querySelector("kumi-check-ui")?.remove();
  const before = document.activeElement as HTMLElement | null;
  if (before && before !== document.body && before.tagName !== "KUMI-CHECK-UI") returnTo = before;
  const host = document.createElement("kumi-check-ui");
  const root = host.attachShadow({ mode: "closed" });
  // plain divs for the panel's top and bottom: <header>/<footer> would add banner/contentinfo landmarks to the client's page
  root.innerHTML = `<style>${THEME_CSS}${CSS}</style><section class="p" dir="${RTL.has(L.split("-")[0]) ? "rtl" : "ltr"}" lang="${L}" role="dialog" aria-label="${esc(T.title)}"><div class="hd"><h2>${esc(T.title)}</h2><button class="x" data-a="close">${esc(T.close)}</button></div><div class="body" tabindex="0" role="region" aria-live="polite" aria-label="${esc(T.title)}"></div><div class="ft" hidden></div></section>`;
  document.documentElement.appendChild(host);
  const $ = (s: string) => root.querySelector(s) as HTMLElement;
  const close = () => {
    host.remove();
    const to = returnTo;
    returnTo = null;
    if (to && to.isConnected) to.focus({ preventScroll: true });
  };
  $("[data-a=close]").addEventListener("click", close);
  root.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Escape") close(); });
  if (TEST) (window as any).__kumiPanel = root;
  return { host, root, $, close };
}

function render(ui: ReturnType<typeof mount>, r: Report) {
  const R = words("report", L);
  const real = r.findings.filter((f) => !STYLE.has(f.category)), n = (lv: string) => real.filter((f) => f.level === lv).length;
  const verdict = n("error") ? "no" : n("warn") ? "warn" : "ok";
  const c = (n: number, w: string) => fill(R.count ?? "{n} {w}", { n, w });
  const shown: Report["findings"] = [];
  const card = (f: Report["findings"][number]) => { const i = shown.push(f) - 1; const at = f.where && f.where !== R.page && f.where !== "page" && f.where !== "html";
    return `<article class="k-f ${esc(f.level)}"><div class="k-meta"><span class="k-lv ${esc(f.level)}"><i aria-hidden="true">${SHAPE[f.level]}</i>${esc(R.level[f.level])}</span>${at ? `<code class="k-where">${esc(f.where.slice(0, 60))}</code>` : ""}</div><h3>${esc(f.what)}</h3>${f.fix ? `<p>${esc(f.fix)}</p>` : ""}${at ? `<button class="small show" data-show="${i}">${esc(T.show ?? "Show on page")}</button>` : ""}</article>`; };
  const top = new Set(r.top), isStyle = (f: Report["findings"][number]) => STYLE.has(f.category);
  const rest = r.findings.filter((f) => !top.has(f) && !isStyle(f)), style = r.findings.filter((f) => !top.has(f) && isStyle(f));
  const prompt = toFixPrompt(r);
  ui.$(".body").innerHTML = `
    <p class="k-verdict ${verdict}" tabindex="-1"><b><i aria-hidden="true">${verdict === "ok" ? SHAPE.ok : SHAPE[verdict === "no" ? "error" : "warn"]}</i> ${esc(R.verdict?.[verdict] ?? "")}</b><span>${esc([c(n("error"), R.errors), c(n("warn"), R.warns), c(n("note"), R.notes)].join(" · "))}</span></p>
    ${r.top.length ? `<h3>${esc(T.top)}</h3>${r.top.map(card).join("")}` : ""}
    ${rest.length ? `<details><summary class="small">${esc(fill(R.rest ?? "{n}", { n: rest.length }))}</summary>${rest.map(card).join("")}</details>` : ""}
    ${style.length ? `<details><summary class="small">${esc(R.styleH ?? "")} (${style.length})</summary>${style.map(card).join("")}</details>` : ""}
    ${r.skipped?.length ? `<details class="small"><summary>${esc(T.skipped)} ${r.skipped.length}</summary><ul>${r.skipped.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
    <p class="small upd" hidden></p>
    <p class="small">${esc(T.privacy)}</p>`;
  // a pinned bookmark never updates itself: say so when a newer build is out
  void newerBuild().then((yes) => { const u = ui.$(".body").querySelector(".upd") as HTMLElement | null; if (yes && u) { u.textContent = T.newer ?? "A newer version of the check is out: drag the button again from the KumiUI page."; u.hidden = false; } });
  // "Show on page": scroll to the element and draw a box around it for a few seconds, without touching the page's own styles
  // the panel is in a closed shadow root; tests reach "Show on page" through this hook
  if (TEST) (window as any).__kumiShow = (i = 0) => { const b = ui.$(".body").querySelectorAll("[data-show]")[i] as HTMLElement | undefined; b?.click(); return ui.$(".body").querySelectorAll("[data-show]").length; };
  ui.$(".body").addEventListener("click", (ev: Event) => {
    const b = (ev.target as HTMLElement).closest?.("[data-show]") as HTMLElement | null; if (!b) return;
    const el = locate(shown[Number(b.dataset.show)], document.querySelector("kumi-check-ui") ?? document.body);
    const status = ui.$(".ft .status") as HTMLElement | null;
    if (!el) { if (status) status.textContent = T.notFound ?? ""; return; }
    el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setTimeout(() => outline(el), 350);
  });
  const foot = ui.$(".ft");
  foot.hidden = false;
  foot.innerHTML = `${!prompt ? "" : `<button class="primary" data-a="copy">${esc(T.copy)}</button>`}<button data-a="html">${esc(T.md)}</button><button data-a="again">${esc(T.again)}</button><p class="small status" role="status"></p>`;
  foot.querySelector("[data-a=copy]")?.addEventListener("click", async () => {
    const text = prompt;
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement("textarea"); t.value = text; ui.root.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    (foot.querySelector(".status") as HTMLElement).textContent = T.copied;
  });
  // the same report a studio sends its client (HTML, opens anywhere), not a Markdown file
  foot.querySelector("[data-a=html]")!.addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toHTML(r, { site: location.hostname || r.input.name })], { type: "text/html" }));
    a.download = `kumiui-report-${(location.hostname || "page").replace(/[^a-z0-9.-]/gi, "_")}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  foot.querySelector("[data-a=again]")!.addEventListener("click", () => run());
  (ui.$(".k-verdict") as HTMLElement)?.focus();
}

async function run() {
  await ensureLang(L);
  const ui = mount();
  ui.$(".body").innerHTML = `<p><span class="spin" aria-hidden="true">◌</span> ${esc(T.running)}</p><p class="small">${esc(T.privacy)}</p>`;
  // a check that runs long says so and can be cancelled (the panel closes; a late result is dropped)
  let cancelled = false;
  const slow = setTimeout(() => {
    if (!ui.host.isConnected) return;
    const w = slowWords();
    const p = document.createElement("div");
    p.innerHTML = `<p class="slow">${esc(w.slow)}</p><button data-a="cancel">${esc(w.cancel)}</button>`;
    ui.$(".body").appendChild(p);
    p.querySelector("[data-a=cancel]")!.addEventListener("click", () => { cancelled = true; ui.close(); });
  }, (TEST && (globalThis as any).__kumiSlowMs) || SLOW_MS);
  try {
    const r = await checkHere(L);
    if (TEST) (window as any).__kumiLastReport = { lang: r.lang, summary: r.summary, ids: r.findings.map((f) => f.id), skipped: r.skipped, first: r.findings[0]?.what ?? "", title: T.title };
    if (cancelled || !ui.host.isConnected) return;
    render(ui, r);
  } catch (e) {
    if (cancelled || !ui.host.isConnected) return;
    ui.$(".body").innerHTML = `<p>${esc(T.failed)} ${esc((e as Error)?.message ?? e)}</p>`;
  } finally { clearTimeout(slow); }
}

(window as any).__kumiCheck = run;
run();
