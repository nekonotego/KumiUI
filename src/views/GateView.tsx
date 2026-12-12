/**
 * The quality gate without a terminal: upload or paste a page, get the report and a fixed copy to download.
 * Talks to POST /api/gate/check (Node server only; the browser checks run in a locked-down headless browser).
 */
import { useEffect, useId, useRef, useState } from "react";
import { askToken, authHeaders } from "../lib/api";
import { AccountBar, SignIn, useAccount } from "./AccountPanel";
import { LANGS, LANG_NAMES, type Lang } from "../check/i18n/names";

type Finding = { id: string; category: string; level: "error" | "warn" | "note"; where: string; what: string; fix: string; standards?: string[] };
type Report = { summary: { errors: number; warns: number; notes: number }; top: Finding[]; findings: Finding[]; skipped: string[]; good: string[] };
type Result = {
  report: Report; html: string; md: string; prompt: string;
  fixed?: { content: string; ext: "html" | "json"; diff?: string; done: string[]; left?: { what: string; why: string }[]; before: Report["summary"]; after: Report["summary"]; afterHtml: string };
};

const LEVEL = { error: "错误", warn: "警告", note: "提示" } as const;

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The no-install route: a bookmark that loads the in-page check (cli/kumi-check.js, built by `npm run build:cli`,
 * served from the cli branch through jsDelivr) into whatever page is open. For people who use no command line.
 */
export const BOOKMARKLET_SRC = "https://cdn.jsdelivr.net/gh/nekonotego/KumiUI@cli/kumi-check.js";
export const BOOKMARKLET = `javascript:(()=>{if(window.__kumiCheck)return window.__kumiCheck();var s=document.createElement('script');s.src='${BOOKMARKLET_SRC}';s.onerror=function(){alert('KumiUI：这个网站不允许加载检查工具（网站的安全设置）。请把网址贴到 KumiUI 的检查页面里检查。')};document.documentElement.appendChild(s)})()`;

function BookmarkletCard() {
  const ref = useRef<HTMLAnchorElement>(null);
  const [copied, setCopied] = useState(false);
  // React refuses javascript: URLs in JSX; a bookmarklet is exactly that, set it on the element directly
  useEffect(() => { ref.current?.setAttribute("href", BOOKMARKLET); }, []);
  return (
    <section className="gt-bm" aria-labelledby="gt-bm-h">
      <h2 id="gt-bm-h">不用安装：书签检查</h2>
      <ol>
        <li>用电脑上的 Chrome、Edge 或 Safari，把下面的按钮<b>拖到书签栏</b>（看不到书签栏：Chrome 和 Edge 按 Ctrl+Shift+B，Mac 按 ⌘+Shift+B）。</li>
        <li>打开你想检查的网页（自己的店铺网站、Wix、Lovable 做的页面都可以）。</li>
        <li>点一下书签栏里的“KumiUI 检查”。右边会出现检查结果，点“复制给 AI 的修改要求”，贴给你用的 AI 就行。</li>
      </ol>
      <p>
        <a ref={ref} className="gt-bm-btn" draggable onClick={(e) => e.preventDefault()} title="拖到书签栏">KumiUI 检查</a>
        <button type="button" className="gt-bm-copy" onClick={async () => { try { await navigator.clipboard.writeText(BOOKMARKLET); setCopied(true); } catch { setCopied(false); } }}>拖不动：复制书签内容</button>
        <span role="status" className="gt-bm-note">{copied ? "已复制。新建一个书签，名称写“KumiUI 检查”，网址栏粘贴进去。" : ""}</span>
      </p>
      <p className="pg-note">检查在你的浏览器里完成，页面内容不会上传。少数网站的安全设置不允许加载检查工具，这时把网址贴到下面检查。手机浏览器不方便用书签，请在电脑上用。</p>
    </section>
  );
}

export function GateView() {
  const acct = useAccount();
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [content, setContent] = useState("");
  const [name, setName] = useState("page.html");
  const [lang, setLang] = useState<Lang>("zh");
  const [fix, setFix] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [showAfter, setShowAfter] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const ids = { url: useId(), file: useId(), paste: useId(), lang: useId(), fix: useId(), prompt: useId() };

  const onFile = async (f?: File | null) => {
    if (!f) return;
    if (f.size > 2_000_000) { setErr("文件太大（上限 2 MB）"); return; }
    setErr(""); setUrl(""); setName(f.name); setContent(await f.text());
  };

  const run = async () => {
    setBusy(true); setErr(""); setRes(null); setShowAfter(false); setCopied(false);
    try {
      const body = JSON.stringify(url.trim() ? { url: url.trim(), lang } : { content, name, lang, fix });
      const send = () => fetch("/api/gate/check", { method: "POST", headers: authHeaders(), body });
      let r = await send();
      const need = r.status === 401 ? (await r.clone().json().catch(() => ({}))).need : null;
      if (need === "signin") { await acct.reload(); throw new Error("请先登录"); }
      if (need === "token" && askToken()) r = await send();
      const j = await r.json().catch(() => ({ error: `出错了（${r.status}）` }));
      if (!r.ok) throw new Error(j.error ?? `出错了（${r.status}）`);
      setRes(j);
      if (acct.on) void acct.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };

  const base = url.trim() ? (() => { try { return new URL(url.trim()).hostname; } catch { return "page"; } })() : name.replace(/\.(html?|json)$/i, "") || "page";
  const copy = async () => { try { await navigator.clipboard.writeText(res?.prompt ?? ""); setCopied(true); } catch { setCopied(false); } };
  const s = res?.report.summary;
  const f = res?.fixed;
  return (
    <div className="gt">
      <h1 className="gt-h1">检查 AI 做的页面</h1>
      <p className="pg-note">
        输入 AI 做的网站的网址，或者上传页面文件（.html，或 json-render / A2UI 的 .json）。检查会在手机、平板和电脑三种宽度下看，并真的按 Tab、打开菜单和弹窗。网址：得到问题清单和一段可以直接贴给 Lovable、v0 等工具的修改要求。文件：还会得到一份改好的文件，原文件不会被改动。
      </p>

      <BookmarkletCard />

      {acct.on && acct.me ? <AccountBar me={acct.me} onChange={acct.reload} /> : null}
      {acct.on && !acct.me ? <SignIn github={acct.github} mail={acct.mail} onDone={acct.reload} /> : (
      <div className="gt-form">
        <div className="gt-row">
          <label htmlFor={ids.url}>网址</label>
          <input id={ids.url} type="url" inputMode="url" autoComplete="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <p className="gt-or">或者</p>
        <div className="gt-row">
          <label htmlFor={ids.file}>页面文件</label>
          <input id={ids.file} ref={fileRef} type="file" accept=".html,.htm,.json,text/html,application/json" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <div className="gt-row">
          <label htmlFor={ids.paste}>或者粘贴进来</label>
          <textarea id={ids.paste} rows={6} value={content} spellCheck={false} placeholder="<!doctype html> …" onChange={(e) => { setContent(e.target.value); setUrl(""); if (!fileRef.current?.files?.length) setName(e.target.value.trim().startsWith("{") || e.target.value.trim().startsWith("[") ? "page.json" : "page.html"); }} />
        </div>
        <div className="gt-opts">
          <span className="gt-row gt-inline">
            <label htmlFor={ids.lang}>报告语言</label>
            <select id={ids.lang} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGS.map((l) => <option key={l} value={l} lang={l}>{LANG_NAMES[l]}</option>)}
            </select>
          </span>
          <span className="gt-inline">
            <input id={ids.fix} type="checkbox" checked={fix} disabled={!!url.trim()} onChange={(e) => setFix(e.target.checked)} />
            <label htmlFor={ids.fix}>顺便修好能自动修的（只对上传的文件）</label>
          </span>
          <button className="k-btn primary" disabled={busy || (!content.trim() && !url.trim())} onClick={run}>{busy ? "检查中…" : "开始检查"}</button>
        </div>
      </div>

      )}

      <p className="gt-status" role="status" aria-live="polite">
        {busy ? `正在检查${fix && !url.trim() ? "并修复" : ""}：大约要 ${fix && !url.trim() ? "40–90" : "20–60"} 秒` : ""}
      </p>
      {err ? <p className="gt-err" role="alert">{err}</p> : null}

      {res && s ? (
        <section className="gt-result" aria-label="检查结果">
          <div className="gt-sum">
            <div><b className="num">{s.errors}</b><span>错误</span></div>
            <div><b className="num">{s.warns}</b><span>警告</span></div>
            <div><b className="num">{s.notes}</b><span>提示</span></div>
            {f ? <div className="gt-after"><b className="num">{f.after.errors} · {f.after.warns}</b><span>修复后的错误 · 警告</span></div> : null}
          </div>

          <div className="gt-actions">
            <button className="k-btn" onClick={() => download(`${base}.report.html`, res.html, "text/html")}>下载报告（HTML）</button>
            <button className="k-btn" onClick={() => download(`${base}.report.md`, res.md, "text/markdown")}>下载报告（Markdown）</button>
            {f ? <button className="k-btn primary" onClick={() => download(`${base}.fixed.${f.ext}`, f.content, f.ext === "html" ? "text/html" : "application/json")}>下载改好的文件</button> : null}
            {f?.diff ? <button className="k-btn" onClick={() => download(`${base}.fix.diff`, f.diff!, "text/plain")}>下载改动清单</button> : null}
          </div>

          {res.prompt && res.report.summary.errors + res.report.summary.warns > 0 ? (
            <div className="gt-prompt">
              <h2 id={ids.prompt}>贴给 AI 的修改要求</h2>
              <p className="gt-muted">用 Lovable、v0、Bolt 这类工具做的网站，把这段复制到它的对话框里，让它照着改；改完再查一次。</p>
              <textarea aria-labelledby={ids.prompt} readOnly rows={10} value={res.prompt} />
              <div className="gt-actions">
                <button className="k-btn primary" onClick={copy}>复制修改要求</button>
                <span className="gt-muted" role="status">{copied ? "已复制" : ""}</span>
              </div>
            </div>
          ) : null}

          {f ? (
            <div className="gt-cols">
              <div>
                <h2>自动改好的</h2>
                {f.done.length ? <ul>{f.done.map((d) => <li key={d}>{d}</li>)}</ul> : <p className="gt-muted">没有可以自动改的地方。</p>}
              </div>
              <div>
                <h2>需要人来改</h2>
                {f.left?.length ? <ul>{f.left.map((x, i) => <li key={i}>{x.what}{x.why ? <span className="gt-muted"> — {x.why}</span> : null}</li>)}</ul> : <p className="gt-muted">{f.left ? "没有了。" : "看下面的完整报告。"}</p>}
              </div>
            </div>
          ) : null}

          {res.report.top.length ? (
            <>
              <h2>先修这几条</h2>
              <ol className="gt-top">
                {res.report.top.map((x) => <li key={x.id + x.where}><b>{LEVEL[x.level]}</b> {x.what}<div className="gt-muted">{x.fix}</div></li>)}
              </ol>
            </>
          ) : null}

          <div className="gt-tabs" role="group" aria-label="完整报告">
            <button className="k-btn" aria-pressed={!showAfter} onClick={() => setShowAfter(false)}>原文件的报告</button>
            {f ? <button className="k-btn" aria-pressed={showAfter} onClick={() => setShowAfter(true)}>改好之后的报告</button> : null}
          </div>
          {/* the report is a self-contained page without scripts; sandbox keeps it that way */}
          <iframe className="gt-frame" title={showAfter ? "改好之后的完整报告" : "完整报告"} sandbox="" srcDoc={showAfter && f ? f.afterHtml : res.html} />
        </section>
      ) : null}
    </div>
  );
}
