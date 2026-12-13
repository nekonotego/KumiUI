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
async function ensureLang(l: Lang) {
  if (BUNDLES[l] || !(EXTRA_LANGS as readonly string[]).includes(l) || !BASE) return;
  const g = globalThis as any;
  if (!g.__kumiLocales?.[l]) await new Promise<void>((done) => {
    const s = document.createElement("script");
    s.src = new URL(`lang/${l}.js`, BASE).href;
    s.onload = s.onerror = () => { s.remove(); done(); };
    document.head.appendChild(s);
  });
  if (g.__kumiLocales?.[l]) { register(l, g.__kumiLocales[l]); T = words("panel", l); }
}
const COLON = /^(zh|ja)/.test(L) ? "：" : ": ";

const CSS = `
:host { all: initial; }
.p { position: fixed; top: 12px; inset-inline-end: 12px; bottom: 12px; width: min(400px, calc(100vw - 24px)); z-index: 2147483647; display: flex; flex-direction: column;
  background: var(--k-card); color: var(--k-t1); border: 1px solid var(--k-line); border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,.18);
  font: 14px/1.6 var(--k-font); }
header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--k-line); }
h2 { margin: 0; font-size: 16px; font-weight: 700; }
.body { flex: 1; overflow: auto; padding: 12px 16px; background: var(--k-page); }
.body:focus { outline: none; } .k-verdict:focus { outline: none; }
button:focus-visible, summary:focus-visible { outline: 2px solid var(--k-brand); outline-offset: 2px; border-radius: 4px; }
h3 { font-size: 12px; color: var(--k-t2); margin: 16px 0 8px; font-weight: 600; text-transform: none; }
.k-f { padding: 8px 12px; } .k-f h3 { font-size: 14px; margin: 4px 0; } .k-f p { font-size: 12px; }
.small { font-size: 12px; color: var(--k-t2); }
footer { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--k-line); }
footer[hidden] { display: none; }
button { font: inherit; cursor: pointer; border-radius: 8px; padding: 8px 12px; border: 1px solid var(--k-line); background: var(--k-card); color: var(--k-t1); }
button:hover { background: var(--k-head); }
button.primary { flex: 1 1 100%; background: var(--k-brand); border-color: var(--k-brand); color: #fff; font-weight: 600; } button.primary:hover { background: var(--k-brand-hover); }
.x { padding: 4px 8px; }
details { margin-top: 12px; } summary { cursor: pointer; }
.status { flex: 1 1 100%; margin: 0; min-height: 1.6em; }
@media (prefers-reduced-motion: no-preference) { .spin { display: inline-block; animation: s 1s linear infinite; } @keyframes s { to { transform: rotate(360deg); } } }
`;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function mount() {
  document.querySelector("kumi-check-ui")?.remove();
  const host = document.createElement("kumi-check-ui");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>${THEME_CSS}${CSS}</style><section class="p" dir="${RTL.has(L.split("-")[0]) ? "rtl" : "ltr"}" lang="${L}" role="dialog" aria-label="${esc(T.title)}"><header><h2>${esc(T.title)}</h2><button class="x" data-a="close">${esc(T.close)}</button></header><div class="body" tabindex="0" role="region" aria-live="polite" aria-label="${esc(T.title)}"></div><footer hidden></footer></section>`;
  document.documentElement.appendChild(host);
  const $ = (s: string) => root.querySelector(s) as HTMLElement;
  $("[data-a=close]").addEventListener("click", () => host.remove());
  root.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Escape") host.remove(); });
  return { host, root, $ };
}

function render(ui: ReturnType<typeof mount>, r: Report) {
  const R = words("report", L);
  const real = r.findings.filter((f) => !STYLE.has(f.category)), n = (lv: string) => real.filter((f) => f.level === lv).length;
  const verdict = n("error") ? "no" : n("warn") ? "warn" : "ok";
  const c = (n: number, w: string) => fill(R.count ?? "{n} {w}", { n, w });
  const card = (f: Report["findings"][number]) => `<article class="k-f ${f.level}"><div class="k-meta"><span class="k-lv ${f.level}"><i aria-hidden="true">${SHAPE[f.level]}</i>${esc(R.level[f.level])}</span>${f.where && f.where !== R.page ? `<code class="k-where">${esc(f.where.slice(0, 60))}</code>` : ""}</div><h3>${esc(f.what)}</h3>${f.fix ? `<p>${esc(f.fix)}</p>` : ""}</article>`;
  const top = new Set(r.top), isStyle = (f: Report["findings"][number]) => STYLE.has(f.category);
  const rest = r.findings.filter((f) => !top.has(f) && !isStyle(f)), style = r.findings.filter((f) => !top.has(f) && isStyle(f));
  const prompt = toFixPrompt(r);
  ui.$(".body").innerHTML = `
    <p class="k-verdict ${verdict}" tabindex="-1"><b><i aria-hidden="true">${verdict === "ok" ? SHAPE.ok : SHAPE[verdict === "no" ? "error" : "warn"]}</i> ${esc(R.verdict?.[verdict] ?? "")}</b><span>${esc([c(n("error"), R.errors), c(n("warn"), R.warns), c(n("note"), R.notes)].join(" · "))}</span></p>
    ${r.top.length ? `<h3>${esc(T.top)}</h3>${r.top.map(card).join("")}` : ""}
    ${rest.length ? `<details><summary class="small">${esc(fill(R.rest ?? "{n}", { n: rest.length }))}</summary>${rest.map(card).join("")}</details>` : ""}
    ${style.length ? `<details><summary class="small">${esc(R.styleH ?? "")} (${style.length})</summary>${style.map(card).join("")}</details>` : ""}
    ${r.skipped?.length ? `<details class="small"><summary>${esc(T.skipped)} ${r.skipped.length}</summary><ul>${r.skipped.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
    <p class="small">${esc(T.privacy)}</p>`;
  const foot = ui.$("footer");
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
  try {
    const r = await checkHere(L);
    (window as any).__kumiLastReport = { lang: r.lang, summary: r.summary, ids: r.findings.map((f) => f.id), skipped: r.skipped, first: r.findings[0]?.what ?? "", title: T.title };
    render(ui, r);
  } catch (e) {
    ui.$(".body").innerHTML = `<p>${esc(T.failed)} ${esc((e as Error)?.message ?? e)}</p>`;
  }
}

(window as any).__kumiCheck = run;
run();
