/**
 * Entry for the bookmarklet build (cli/kumi-check.js): click a bookmark on any page → a panel on the right
 * checks that page and lists what to fix, with "copy the fix request for your AI" and "download the report".
 * The panel lives in a closed shadow root so the checks never see it.
 */
import { checkHere, pageLang, toFixPrompt, toMarkdown } from "./inpage";
import type { Report } from "../report";

const L = pageLang();
const T = {
  zh: { title: "KumiUI 页面检查", running: "正在检查这个页面…一般 10–30 秒。", errors: "错误", warns: "警告", notes: "提示", top: "先改这几条", copy: "复制给 AI 的修改要求", copied: "已复制。贴给你用的 AI（Claude、ChatGPT、Lovable…）就行。", md: "下载完整报告", close: "关闭", again: "再查一次", none: "没有发现错误或警告。", skipped: "这次没查：", failed: "检查没能完成：", where: "位置", fix: "改法", pass: "通过", fail: "没通过", privacy: "检查在你的浏览器里完成，页面内容不会上传。" },
  ja: { title: "KumiUI ページチェック", running: "このページをチェックしています…通常 10〜30 秒です。", errors: "エラー", warns: "警告", notes: "ヒント", top: "まず直すもの", copy: "AI への修正依頼をコピー", copied: "コピーしました。お使いの AI（Claude、ChatGPT、Lovable など）に貼り付けてください。", md: "レポートをダウンロード", close: "閉じる", again: "もう一度", none: "エラーや警告は見つかりませんでした。", skipped: "今回チェックしていないもの：", failed: "チェックを完了できませんでした：", where: "場所", fix: "直し方", pass: "合格", fail: "不合格", privacy: "チェックはブラウザ内で行われ、ページの内容は送信されません。" },
  en: { title: "KumiUI page check", running: "Checking this page… usually 10–30 seconds.", errors: "errors", warns: "warnings", notes: "notes", top: "Fix these first", copy: "Copy the fix request for your AI", copied: "Copied. Paste it into the AI you use (Claude, ChatGPT, Lovable…).", md: "Download the full report", close: "Close", again: "Check again", none: "No errors or warnings found.", skipped: "Not checked this time:", failed: "The check could not finish:", where: "Where", fix: "Fix", pass: "Passed", fail: "Not passed", privacy: "The check runs in your browser; the page is not uploaded." },
}[L];

const CSS = `
:host { all: initial; }
.p { position: fixed; top: 12px; right: 12px; bottom: 12px; width: min(400px, calc(100vw - 24px)); z-index: 2147483647; display: flex; flex-direction: column;
  background: #fff; color: #1c1917; border: 1px solid #d6d3d1; border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,.18);
  font: 14px/1.6 system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif; }
header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; border-bottom: 1px solid #e7e5e4; }
h2 { margin: 0; font-size: 15px; font-weight: 650; }
.body { flex: 1; overflow: auto; padding: 12px 16px; }
.body:focus-visible, button:focus-visible { outline: 2px solid #0f766e; outline-offset: 2px; }
.chips { display: flex; gap: 8px; flex-wrap: wrap; margin: 4px 0 12px; }
.chip { padding: 2px 8px; border-radius: 999px; border: 1px solid #d6d3d1; font-size: 13px; }
.chip.e { border-color: #b91c1c; color: #991b1b; } .chip.w { border-color: #b45309; color: #92400e; }
.verdict { font-size: 18px; font-weight: 700; margin: 0 0 4px; } .verdict.ok { color: #166534; } .verdict.no { color: #991b1b; }
h3 { font-size: 13px; color: #57534e; margin: 16px 0 4px; font-weight: 600; }
ol { margin: 0; padding-left: 20px; } li { margin: 8px 0; }
.lv { font-size: 12px; font-weight: 600; margin-right: 4px; } .lv.e { color: #991b1b; } .lv.w { color: #92400e; }
.small { font-size: 12.5px; color: #57534e; }
footer { display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; border-top: 1px solid #e7e5e4; }
button { font: inherit; cursor: pointer; border-radius: 8px; padding: 8px 12px; border: 1px solid #d6d3d1; background: #fff; color: #1c1917; }
button:hover { background: #f5f5f4; } button:active { background: #e7e5e4; }
button.primary { background: #0f766e; border-color: #0f766e; color: #fff; } button.primary:hover { background: #115e59; }
.x { padding: 4px 8px; }
details { margin-top: 12px; } summary { cursor: pointer; }
.status { min-height: 1.6em; }
@media (prefers-reduced-motion: no-preference) { .spin { display: inline-block; animation: s 1s linear infinite; } @keyframes s { to { transform: rotate(360deg); } } }
`;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function mount() {
  document.querySelector("kumi-check-ui")?.remove();
  const host = document.createElement("kumi-check-ui");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>${CSS}</style><section class="p" role="dialog" aria-label="${esc(T.title)}"><header><h2>${esc(T.title)}</h2><button class="x" data-a="close">${esc(T.close)}</button></header><div class="body" tabindex="0" role="region" aria-live="polite" aria-label="${esc(T.title)}"></div><footer hidden></footer></section>`;
  document.documentElement.appendChild(host);
  const $ = (s: string) => root.querySelector(s) as HTMLElement;
  $("[data-a=close]").addEventListener("click", () => host.remove());
  root.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Escape") host.remove(); });
  return { host, root, $ };
}

function render(ui: ReturnType<typeof mount>, r: Report) {
  const s = r.summary, ok = s.errors === 0 && s.warns === 0;
  const lv = (l: string) => (l === "error" ? `<span class="lv e">${esc(T.errors)}</span>` : l === "warn" ? `<span class="lv w">${esc(T.warns)}</span>` : "");
  const items = (r.top.length ? r.top : r.findings.filter((f) => f.level !== "note")).slice(0, 8);
  ui.$(".body").innerHTML = `
    <p class="verdict ${s.errors ? "no" : "ok"}">${esc(s.errors ? T.fail : T.pass)}</p>
    <div class="chips"><span class="chip e">${s.errors} ${esc(T.errors)}</span><span class="chip w">${s.warns} ${esc(T.warns)}</span><span class="chip">${s.notes} ${esc(T.notes)}</span></div>
    ${ok ? `<p>${esc(T.none)}</p>` : `<h3>${esc(T.top)}</h3><ol>${items.map((f) => `<li>${lv(f.level)}${esc(f.what)}<div class="small">${esc(T.fix)}：${esc(f.fix)}</div></li>`).join("")}</ol>`}
    ${r.skipped?.length ? `<details class="small"><summary>${esc(T.skipped)} ${r.skipped.length}</summary><ul>${r.skipped.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
    <p class="small">${esc(T.privacy)}</p>`;
  const foot = ui.$("footer");
  foot.hidden = false;
  foot.innerHTML = `${ok ? "" : `<button class="primary" data-a="copy">${esc(T.copy)}</button>`}<button data-a="md">${esc(T.md)}</button><button data-a="again">${esc(T.again)}</button><p class="small status" role="status"></p>`;
  foot.querySelector("[data-a=copy]")?.addEventListener("click", async () => {
    const text = toFixPrompt(r);
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement("textarea"); t.value = text; ui.root.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    (foot.querySelector(".status") as HTMLElement).textContent = T.copied;
  });
  foot.querySelector("[data-a=md]")!.addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toMarkdown(r)], { type: "text/markdown" }));
    a.download = "kumiui-report.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  foot.querySelector("[data-a=again]")!.addEventListener("click", () => run());
}

async function run() {
  const ui = mount();
  ui.$(".body").innerHTML = `<p><span class="spin" aria-hidden="true">◌</span> ${esc(T.running)}</p><p class="small">${esc(T.privacy)}</p>`;
  try {
    const r = await checkHere(L);
    (window as any).__kumiLastReport = { summary: r.summary, ids: r.findings.map((f) => f.id), skipped: r.skipped };
    render(ui, r);
  } catch (e) {
    ui.$(".body").innerHTML = `<p>${esc(T.failed)} ${esc((e as Error)?.message ?? e)}</p>`;
  }
  ui.$(".body").focus();
}

(window as any).__kumiCheck = run;
run();
