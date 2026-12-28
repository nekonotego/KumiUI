/**
 * The quality gate without a terminal: upload or paste a page, get the report and a fixed copy to download.
 * Talks to POST /api/gate/check (Node server only; the browser checks run in a locked-down headless browser).
 */
import { useEffect, useId, useRef, useState } from "react";
import { trIn } from "../i18n/ui";
const trv = trIn("views");
import { UI_LANG } from "../i18n/ui";
import { words } from "../check/i18n";
import { STYLE } from "../check/report";
import { askToken, authHeaders, hasServer, noAnswer } from "../lib/api";
import { AccountBar, Asking, SignIn, useAccount } from "./AccountPanel";
import { LANGS, LANG_NAMES, type Lang } from "../check/i18n/names";
import { findComplaints } from "../engine/vocab";
import { useBarGround } from "../lib/barGround";

type Finding = { id: string; category: string; level: "error" | "warn" | "note"; where: string; what: string; fix: string; standards?: string[] };
type Report = { summary: { errors: number; warns: number; notes: number }; top: Finding[]; findings: Finding[]; skipped: string[]; good: string[] };
type Result = {
  report: Report; html: string; md: string; prompt: string;
  fixed?: { content: string; ext: "html" | "json"; diff?: string; done: string[]; left?: { what: string; why: string }[]; before: Report["summary"]; after: Report["summary"]; afterHtml: string };
};

/** wording of this screen; the report itself comes from src/check/i18n in the language picked below */
const UI = {
  en: {
    level: { error: "Must fix", warn: "Should fix", note: "Note" }, shape: { error: "●", warn: "▲", note: "○" },
    h1: "Check a page before launch",
    bmH: "No install: the bookmark check", bm1: "In Chrome, Edge or Safari on a computer, drag the button below to your bookmarks bar (no bookmarks bar? Ctrl+Shift+B, or ⌘+Shift+B on a Mac).", bm2: "Open the page you want to check (your own site, Wix, a Lovable page, anything).", bm3: "Click “KumiUI check” in the bookmarks bar. The result appears on the right; click “Copy the fix request for your AI” and paste it into the AI you use.",
    bmBtn: "KumiUI check", bmDrag: "Drag to the bookmarks bar", bmCopy: "Can't drag? Copy the bookmark", bmCopied: "Copied. Create a bookmark named “KumiUI check” and paste this as its address.", bmNote: "The check runs in your browser; the page is not uploaded. A few sites' security settings block it; check those by entering the address above. Bookmarks are awkward on phones, so use a computer.",
    url: "Address", or: "or", file: "Page file", paste: "Or paste it here", lang: "Report language", fixLabel: "Also fix what can be fixed automatically (uploaded files only)", run: "Check", running: "Checking…",
    noServer: "This copy of KumiUI has no checking server behind it (for example the demo opened in Claude). Here, use the bookmark check below: it runs in your own browser. Or run npm run server and open http://localhost:8787.",
    busy: (fixing: boolean) => `Checking${fixing ? " and fixing" : ""}: about ${fixing ? "40–90" : "20–60"} seconds`, tooBig: "File too large (2 MB limit)", signIn: "Please sign in first", failed: (n: number) => `Something went wrong (${n})`,
    result: "Result",
    counts: (e: number, w: number, n: number) => `${e} must-fix · ${w} should-fix · ${n} notes`, after: (e: number, w: number) => `After the automatic fixes: ${e} must-fix · ${w} should-fix`,
    top: "Fix these first", promptH: "Fix request for your AI", promptNone: "Nothing here can be fixed by an AI on its own: the remaining items need facts only you have (hours, prices, contact details) or a person's look.", promptNote: "For sites made with Lovable, v0, Bolt or similar: paste this into its chat, let it fix the page, then check again.", copy: "Copy the fix request for your AI", copied: "Copied",
    dlReport: "Download the client report (HTML)", dlMd: "Markdown", dlFixed: "Download the fixed file", dlDiff: "Download the list of changes",
    fixedH: "Fixed automatically", nothingFixed: "Nothing could be fixed automatically.", personH: "Needs a person", noneLeft: "Nothing left.", seeBelow: "See the full report below.",
    full: "Full report", orig: "Report for the original file", afterTab: "Report after the fixes",
  },
  zh: {
    level: { error: "错误", warn: "警告", note: "提示" }, shape: { error: "●", warn: "▲", note: "○" },
    h1: "上线前检查页面",
    bmH: "不用安装：书签检查", bm1: "用电脑上的 Chrome、Edge 或 Safari，把下面的按钮拖到书签栏（看不到书签栏：Chrome 和 Edge 按 Ctrl+Shift+B，Mac 按 ⌘+Shift+B）。", bm2: "打开你想检查的网页（自己的店铺网站、Wix、Lovable 做的页面都可以）。", bm3: "点一下书签栏里的“KumiUI 检查”。右边会出现检查结果，点“复制给 AI 的修改要求”，贴给你用的 AI 就行。",
    bmBtn: "KumiUI 检查", bmDrag: "拖到书签栏", bmCopy: "拖不动：复制书签内容", bmCopied: "已复制。新建一个书签，名称写“KumiUI 检查”，网址栏粘贴进去。", bmNote: "检查在你的浏览器里完成，页面内容不会上传。少数网站的安全设置不允许加载检查工具，这时把网址填到上面的网址栏里检查。手机浏览器不方便用书签，请在电脑上用。",
    url: "网址", or: "或者", file: "页面文件", paste: "或者粘贴进来", lang: "报告语言", fixLabel: "顺便修好能自动修的（只对上传的文件）", run: "开始检查", running: "检查中…",
    noServer: "这一份 KumiUI 后面没有检查用的服务器（例如在 Claude 上打开的演示版）。在这里请用下面的“书签检查”，它在你自己的浏览器里跑；或者运行 npm run server，再打开 http://localhost:8787。",
    busy: (fixing: boolean) => `正在检查${fixing ? "并修复" : ""}：大约要 ${fixing ? "40–90" : "20–60"} 秒`, tooBig: "文件太大（上限 2 MB）", signIn: "请先登录", failed: (n: number) => `出错了（${n}）`,
    result: "检查结果",
    counts: (e: number, w: number, n: number) => `${e} 条必须改 · ${w} 条应该改 · ${n} 条提示`, after: (e: number, w: number) => `自动修复之后：${e} 条必须改 · ${w} 条应该改`,
    top: "先修这几条", promptH: "贴给 AI 的修改要求", promptNone: "这里没有 AI 能独自改好的项目：剩下的都需要只有你知道的内容（营业时间、价格、联系方式），或者需要人来看一眼。", promptNote: "用 Lovable、v0、Bolt 这类工具做的网站，把这段复制到它的对话框里，让它照着改；改完再查一次。", copy: "复制给 AI 的修改要求", copied: "已复制",
    dlReport: "下载给客户的报告（HTML）", dlMd: "Markdown", dlFixed: "下载改好的文件", dlDiff: "下载改动清单",
    fixedH: "自动改好的", nothingFixed: "没有可以自动改的地方。", personH: "需要人来改", noneLeft: "没有了。", seeBelow: "看下面的完整报告。",
    full: "完整报告", orig: "原文件的报告", afterTab: "改好之后的报告",
  },
  ja: {
    level: { error: "エラー", warn: "警告", note: "ヒント" }, shape: { error: "●", warn: "▲", note: "○" },
    h1: "公開前にページをチェック",
    bmH: "インストール不要：ブックマークでチェック", bm1: "パソコンの Chrome・Edge・Safari で、下のボタンをブックマークバーへドラッグします（バーが見えない場合：Ctrl+Shift+B、Mac は ⌘+Shift+B）。", bm2: "チェックしたいページを開きます（自分のお店のサイト、Wix、Lovable のページなど）。", bm3: "ブックマークバーの「KumiUI チェック」をクリック。右側に結果が出るので「AI への修正依頼をコピー」を押し、お使いの AI に貼り付けます。",
    bmBtn: "KumiUI チェック", bmDrag: "ブックマークバーへドラッグ", bmCopy: "ドラッグできない場合：内容をコピー", bmCopied: "コピーしました。ブックマークを新規作成し、名前を「KumiUI チェック」、URL 欄にこれを貼り付けてください。", bmNote: "チェックはブラウザ内で行われ、ページの内容は送信されません。一部のサイトはセキュリティ設定で読み込めないため、その場合は上の URL 欄に入れてチェックしてください。スマホではブックマークが使いにくいので、パソコンでお使いください。",
    url: "URL", or: "または", file: "ページのファイル", paste: "または貼り付け", lang: "レポートの言語", fixLabel: "自動で直せる箇所も直す（アップロードしたファイルのみ）", run: "チェック開始", running: "チェック中…",
    noServer: "この KumiUI にはチェック用のサーバーがありません（Claude で開いたデモ版など）。ここでは下の「ブックマークでチェック」を使ってください。自分のブラウザーの中で動きます。または npm run server を実行して http://localhost:8787 を開いてください。",
    busy: (fixing: boolean) => `チェック${fixing ? "と修正" : ""}中：約 ${fixing ? "40〜90" : "20〜60"} 秒`, tooBig: "ファイルが大きすぎます（上限 2 MB）", signIn: "先にログインしてください", failed: (n: number) => `エラーが発生しました（${n}）`,
    result: "チェック結果",
    counts: (e: number, w: number, n: number) => `要修正 ${e} 件 · 修正推奨 ${w} 件 · ヒント ${n} 件`, after: (e: number, w: number) => `自動修正後：要修正 ${e} 件 · 修正推奨 ${w} 件`,
    top: "まず直すもの", promptH: "AI への修正依頼", promptNone: "AI だけで直せる項目はありません。残りは、あなたしか知らない内容（営業時間、価格、連絡先）か、人の目での確認が必要です。", promptNote: "Lovable・v0・Bolt などで作ったサイトは、これをチャット欄に貼って修正させ、もう一度チェックしてください。", copy: "AI への修正依頼をコピー", copied: "コピーしました",
    dlReport: "お客様向けレポートをダウンロード（HTML）", dlMd: "Markdown", dlFixed: "修正版のファイルをダウンロード", dlDiff: "変更一覧をダウンロード",
    fixedH: "自動で直したもの", nothingFixed: "自動で直せる箇所はありませんでした。", personH: "人が直すもの", noneLeft: "ありません。", seeBelow: "下のレポートを見てください。",
    full: "レポート全体", orig: "元のファイルのレポート", afterTab: "修正後のレポート",
  },  es: {
    level: { error: "Hay que corregir", warn: "Conviene corregir", note: "Nota" }, shape: { error: "●", warn: "▲", note: "○" },
    h1: "Revisar una página antes de publicarla",
    bmH: "Sin instalar nada: revisión con un marcador", bm1: "En Chrome, Edge o Safari en una computadora u ordenador, arrastra el botón de abajo a la barra de marcadores (¿no la ves? Ctrl+Mayús+B, o ⌘+Mayús+B en Mac).", bm2: "Abre la página que quieres revisar (la web de tu negocio, una página de Wix o de Lovable, la que sea).", bm3: "Pulsa «Revisión KumiUI» en la barra de marcadores. El resultado aparece a la derecha; pulsa «Copiar la petición para la IA» y pégala en la IA que uses.",
    bmBtn: "Revisión KumiUI", bmDrag: "Arrastra a la barra de marcadores", bmCopy: "¿No se deja arrastrar? Copia el marcador", bmCopied: "Copiado. Crea un marcador llamado «Revisión KumiUI» y pega esto como dirección.", bmNote: "La revisión se hace en tu navegador y el contenido de la página no se envía a ningún sitio. Algunos sitios no permiten cargar la herramienta por su configuración de seguridad; en ese caso escribe la dirección en el campo de arriba. En el móvil los marcadores son incómodos: usa una computadora u ordenador.",
    url: "Dirección", or: "o", file: "Archivo de la página", paste: "O pégalo aquí", lang: "Idioma del informe", fixLabel: "Corregir también lo que se pueda corregir automáticamente (solo archivos subidos)", run: "Revisar", running: "Revisando…",
    noServer: "Esta copia de KumiUI no tiene un servidor de revisión detrás (por ejemplo, la demo abierta en Claude). Aquí usa la revisión con marcador de abajo: funciona en tu propio navegador. O ejecuta npm run server y abre http://localhost:8787.",
    busy: (fixing: boolean) => `Revisando${fixing ? " y corrigiendo" : ""}: tarda entre ${fixing ? "40 y 90" : "20 y 60"} segundos`, tooBig: "El archivo es demasiado grande (máximo 2 MB)", signIn: "Inicia sesión primero", failed: (n: number) => `Algo ha fallado (${n})`,
    result: "Resultado de la revisión",
    counts: (e: number, w: number, n: number) => `${e} que hay que corregir · ${w} que conviene corregir · ${n} notas`, after: (e: number, w: number) => `Después de la corrección automática: ${e} que hay que corregir · ${w} que conviene corregir`,
    top: "Corrige esto primero", promptH: "Petición de cambios para pegar en la IA", promptNone: "Aquí no hay nada que una IA pueda corregir por su cuenta: lo que queda necesita datos que solo tú conoces (horario, precios, contacto) o que una persona lo mire.", promptNote: "Si el sitio está hecho con Lovable, v0, Bolt o similares, copia este texto en su chat para que haga los cambios; después vuelve a revisar.", copy: "Copiar la petición para la IA", copied: "Copiado",
    dlReport: "Descargar el informe para el cliente (HTML)", dlMd: "Markdown", dlFixed: "Descargar el archivo corregido", dlDiff: "Descargar la lista de cambios",
    fixedH: "Corregido automáticamente", nothingFixed: "No había nada que se pudiera corregir automáticamente.", personH: "Tiene que corregirlo una persona", noneLeft: "No queda nada.", seeBelow: "Mira el informe completo más abajo.",
    full: "Informe completo", orig: "Informe del archivo original", afterTab: "Informe después de la corrección",
  },
};
type UiLang = keyof typeof UI;
/** the screen follows the app's language (?lang=, then the browser: src/i18n/ui.ts) */
const uiLang = (): UiLang => UI_LANG;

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
/** the bookmark: loads the check from src; with an integrity hash the browser refuses any other file */
export const makeBookmarklet = (src: string, integrity?: string) => `javascript:(()=>{if(window.__kumiCheck)return window.__kumiCheck();var l=(navigator.language||'').slice(0,2),m={zh:'KumiUI：这个网站的安全设置不允许加载检查工具。请把网址贴到 KumiUI 的检查页面里检查。',ja:'KumiUI：このサイトのセキュリティ設定により、チェックを読み込めません。KumiUI のチェックページに URL を貼り付けてください。'},s=document.createElement('script');s.src='${src}';${integrity ? `s.integrity='${integrity}';s.crossOrigin='anonymous';` : ""}s.onerror=function(){alert(m[l]||'KumiUI: this site does not allow the check to load (its security settings). Paste its address into the KumiUI check page instead.')};document.documentElement.appendChild(s)})()`;
/** the bookmark that follows the cli branch (updates itself; kept working for everyone who installed it) */
export const BOOKMARKLET = makeBookmarklet(BOOKMARKLET_SRC);
/** the newest pinned build, read from the cli branch; null when it can't be read (then the branch bookmark is offered) */
export async function pinnedBookmarklet(): Promise<string | null> {
  try {
    const r = await fetch("https://cdn.jsdelivr.net/gh/nekonotego/KumiUI@cli/pin.json", { credentials: "omit" });
    const j = await r.json();
    if (typeof j?.tag !== "string" || !/^bm-[0-9a-f]{12}$/.test(j.tag) || typeof j?.integrity !== "string" || !/^sha384-[A-Za-z0-9+/]{64}$/.test(j.integrity)) return null;
    return makeBookmarklet(`https://cdn.jsdelivr.net/gh/nekonotego/KumiUI@${j.tag}/kumi-check.js`, j.integrity);
  } catch { return null; }
}

function BookmarkletCard({ t }: { t: (typeof UI)[UiLang] }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [copied, setCopied] = useState(false);
  // React refuses javascript: URLs in JSX; a bookmarklet is exactly that, set it on the element directly
  const [code, setCode] = useState(BOOKMARKLET);
  // offer the pinned build when it can be read: it is checked by the browser and never changes under the user.
  // It is asked for (one small file on the CDN the bookmark itself loads from) only once this card is opened:
  // opening the check page reaches no outside host.
  const asked = useRef(false);
  const pin = (open: boolean) => { if (!open || asked.current) return; asked.current = true; void pinnedBookmarklet().then((b) => { if (b) setCode(b); }); };
  useEffect(() => { ref.current?.setAttribute("href", code); }, [code]);
  return (
    <details className="gt-bm" onToggle={(e) => pin(e.currentTarget.open)}>
      <summary><h2 id="gt-bm-h">{t.bmH}</h2></summary>
      <ol>
        <li>{t.bm1}</li>
        <li>{t.bm2}</li>
        <li>{t.bm3}</li>
      </ol>
      <p>
        <a ref={ref} className="gt-bm-btn" draggable onClick={(e) => e.preventDefault()} title={t.bmDrag}>{t.bmBtn}</a>
        <button type="button" className="gt-bm-copy" onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setCopied(false); } }}>{t.bmCopy}</button>
        <span role="status" className="gt-bm-note">{copied ? t.bmCopied : ""}</span>
      </p>
      <p className="pg-note">{t.bmNote}</p>
    </details>
  );
}

/**
 * What the check gives, seen before anything is typed: examples/business/cafe-bad.html drawn section by section, each
 * with what the real run found there (public/samples/gate-<lang>.json holds that run in full, one press away).
 */
function Marked({ onOpen, busy }: { onOpen: () => void; busy: boolean }) {
  const rows = [
    { draw: <><b>{trv("菜单")}</b><span>{trv("手冲 今日豆子")}</span><span>{trv("拿铁")}</span><span>{trv("肉桂卷")}</span></>, found: trv("没写价格") },
    { draw: <><b>{trv("营业时间")}</b><i className="gc-img"><svg viewBox="0 0 20 20"><path d="M12 2H3v16h14V7M12 2l5 5M12 2v5h5M3 14l4-4 3 3M12 11l5 5" /></svg></i></>, found: trv("图片坏了，营业时间读不到") },
    { draw: <><b>{trv("怎么来")}</b><i className="gc-map" /></>, found: trv("地址只在地图里，没有写成文字") },
    { draw: <><b>{trv("联系我们")}</b><span>03-1234-5678</span></>, found: trv("手机上点电话，打不出去") },
  ];
  return (
    <div className="gc-marked">
      <ol aria-label={trv("示例：一家咖啡店的网页查出来的问题")}>
        {rows.map((r, i) => <li key={i}><div className="gc-draw" aria-hidden="true" inert>{i ? null : <strong>{trv("青叶咖啡")}</strong>}{r.draw}</div><p>{r.found}</p></li>)}
      </ol>
      <button type="button" className="k-btn" disabled={busy} onClick={onOpen}>{trv("看这一页的完整结果")}</button>
    </div>
  );
}

export function GateView({ init }: { init?: { url: string; said: string; n: number } | null } = {}) {
  const acct = useAccount();
  const [url, setUrl] = useState(init?.url ?? "");
  const [way, setWay] = useState<"url" | "file" | "paste">("url"); // one way in at a time
  // what the person said is wrong with the page, in their own words (optional): the result puts the findings that
  // match it first (engine/vocab.ts COMPLAINTS → the checks each complaint maps to)
  const [said, setSaid] = useState(init?.said ?? "");
  useEffect(() => { if (init) { setWay("url"); setUrl(init.url); setSaid(init.said); } }, [init?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // a real result to look at before checking anything: the check run on examples/business/cafe-bad.html, saved by hand
  const [sample, setSample] = useState(false);
  const turn = useRef(0); // the last thing asked for is the one shown: a sample still loading never lands on a check begun after it
  const showSample = async () => { const mine = ++turn.current; try { const r = await fetch(`./samples/gate-${ui}.json`); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(); if (mine !== turn.current) return; setErr(""); setShowAfter(false); setRes(j); setSample(true); setSettled((n) => n + 1); } catch { if (mine === turn.current) setErr(trv("示例结果没有读到。")); } };
  const [copied, setCopied] = useState(false);
  const [content, setContent] = useState("");
  const [name, setName] = useState("page.html");
  const ui = uiLang(), t = UI[ui];
  const [lang, setLang] = useState<Lang>(ui);
  const [fix, setFix] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  // the verdict uses the report's own words (src/check/i18n, report.verdict), so the screen, the report, the panel
  // and the CLI say the same thing
  const V = words("report", ui).verdict as Record<"no" | "warn" | "ok", string>;
  const verdictRef = useRef<HTMLParagraphElement>(null);
  const errRef = useRef<HTMLParagraphElement>(null);
  // when a run ends, focus moves to its outcome (the verdict, or the error) instead of staying on a button
  const [settled, setSettled] = useState(0);
  useEffect(() => { if (settled) (verdictRef.current ?? errRef.current)?.focus(); }, [settled]);
  const [showAfter, setShowAfter] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const ids = { url: useId(), file: useId(), paste: useId(), lang: useId(), fix: useId(), prompt: useId(), said: useId() };

  const onFile = async (f?: File | null) => {
    if (!f) return;
    if (f.size > 2_000_000) { setErr(t.tooBig); return; }
    setErr(""); setUrl(""); setName(f.name); setContent(await f.text());
  };

  const run = async () => {
    if (busy || (!content.trim() && !url.trim())) return;
    turn.current++; setBusy(true); setErr(""); setRes(null); setSample(false); setShowAfter(false); setCopied(false);
    try {
      const body = JSON.stringify(url.trim() ? { url: url.trim(), lang } : { content, name, lang, fix });
      const send = () => fetch(`/api/gate/check?lang=${ui}`, { method: "POST", headers: { ...authHeaders(), "Accept-Language": ui }, body });
      let r = await send();
      const need = r.status === 401 ? (await r.clone().json().catch(() => ({}))).need : null;
      if (need === "signin") { await acct.reload(); throw new Error(t.signIn); }
      if (need === "token" && askToken()) r = await send();
      if (r.status === 409) void acct.reload(); // somebody else is signed in by now: the answer says who
      // a static host answers with its own page (or 404 / 405 / 501): there is no checking server here
      if (!(r.headers.get("content-type") ?? "").includes("json")) throw new Error(hasServer() ? noAnswer(r.status) || t.failed(r.status) : t.noServer);
      const j = await r.json().catch(() => ({ error: t.failed(r.status) }));
      if (!r.ok) throw new Error(j.error ?? t.failed(r.status));
      setRes(j);
      if (acct.on) void acct.reload();
    } catch (e) {
      setErr(e instanceof TypeError ? (hasServer() ? noAnswer(0) : t.noServer) : e instanceof Error ? e.message : String(e)); // TypeError: the request never reached a server
    } finally { setBusy(false); setSettled((n) => n + 1); }
  };

  const base = url.trim() ? (() => { try { return new URL(url.trim()).hostname; } catch { return "page"; } })() : name.replace(/\.(html?|json)$/i, "") || "page";
  const copy = async () => { try { await navigator.clipboard.writeText(res?.prompt ?? ""); setCopied(true); } catch { setCopied(false); } };
  // style and wording opinions do not decide the verdict (same rule as the report)
  const real = res ? res.report.findings.filter((x) => !STYLE.has(x.category as never)) : [];
  const s = res ? { errors: real.filter((x) => x.level === "error").length, warns: real.filter((x) => x.level === "warn").length, notes: real.filter((x) => x.level === "note").length } : undefined;
  const f = res?.fixed;
  const room = useRef<HTMLElement>(null); useBarGround(room, "var(--room-clay)", "var(--n-0)");
  return (
    <div className="gt gc">
      <section className="gc-room k-site" ref={room}>
      <h1 className="gt-h1" tabIndex={-1}>{t.h1}</h1>
      {/* no paragraph restating the form below it: the fields say what goes in */}
      <div className="gc-panel">

      {acct.on && acct.me ? <AccountBar me={acct.me} onChange={acct.reload} /> : null}
      {/* until it is known, neither: a form that turns into a sign-in, or a sign-in shown to someone signed in */}
      {!acct.loaded ? <Asking unread={acct.unread} again={() => void acct.reload()} /> : acct.on && !acct.me ? <SignIn github={acct.github} mail={acct.mail} onDone={acct.reload} /> : (
      <div className="gt-form">
        <div className="gt-ways" role="radiogroup" aria-label={trv("要检查的页面从哪来")}>
          {(["url", "file", "paste"] as const).map((w) => (
            <label key={w} data-on={way === w || undefined}><input type="radio" name="gt-way" checked={way === w} onChange={() => { setWay(w); if (w !== "url") setUrl(""); }} />
              <span>{w === "url" ? trv("网址") : w === "file" ? trv("上传文件") : trv("粘贴代码")}</span></label>))}
        </div>
        <div className="gt-row" hidden={way !== "url"}>
          <label htmlFor={ids.url}>{t.url}</label>
          <input id={ids.url} type="url" inputMode="url" autoComplete="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div className="gt-row" hidden={way !== "file"}>
          <label htmlFor={ids.file}>{t.file}</label>
          <input id={ids.file} ref={fileRef} type="file" accept=".html,.htm,.json,text/html,application/json" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <div className="gt-row" hidden={way !== "paste"}>
          <label htmlFor={ids.paste}>{t.paste}</label>
          <textarea id={ids.paste} rows={6} value={content} spellCheck={false} placeholder="<!doctype html> …" onChange={(e) => { setContent(e.target.value); setUrl(""); if (!fileRef.current?.files?.length) setName(e.target.value.trim().startsWith("{") || e.target.value.trim().startsWith("[") ? "page.json" : "page.html"); }} />
        </div>
        <div className="gt-row">
          <label htmlFor={ids.said}>{trv("哪里不对？（可选）")}</label>
          <textarea id={ids.said} rows={2} value={said} placeholder={trv("例如：看起来很廉价，按钮按了没感觉")} onChange={(e) => setSaid(e.target.value)} />
        </div>
        <div className="gt-opts">
          <span className="gt-row gt-inline">
            <label htmlFor={ids.lang}>{t.lang}</label>
            <select id={ids.lang} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGS.map((l) => <option key={l} value={l} lang={l}>{LANG_NAMES[l]}</option>)}
            </select>
          </span>
          <span className="gt-inline">
            <input id={ids.fix} type="checkbox" checked={fix} disabled={!!url.trim()} onChange={(e) => setFix(e.target.checked)} />
            <label htmlFor={ids.fix}>{t.fixLabel}</label>
          </span>
          {/* stays focusable while a run is going (aria-disabled, not disabled), so focus never drops to the page */}
          <button className="k-btn primary" aria-disabled={busy || (!content.trim() && !url.trim()) || undefined} aria-busy={busy || undefined} onClick={run}>{busy ? t.running : t.run}</button>
        </div>
      </div>

      )}


      <p className="gt-status" role="status" aria-live="polite">
        {busy ? t.busy(fix && !url.trim()) : ""}
      </p>
      {err ? <p className="gt-err" role="alert" tabIndex={-1} ref={errRef}>{err}</p> : null}
      </div>
      <Marked busy={busy} onOpen={() => void showSample()} />
      </section>

      {res && s ? (
        <section className="gt-result" aria-label={t.result}>
          {sample ? <p className="gt-sample-note" role="note">{trv("这是示例结果：检查的是仓库里的 examples/business/cafe-bad.html，不是你的页面。")}</p> : null}
          <p className={`gt-verdict ${s.errors ? "no" : s.warns ? "warn" : "ok"}`} role="status" tabIndex={-1} ref={verdictRef}>
            <b><span aria-hidden="true">{s.errors ? "●" : s.warns ? "▲" : "✓"}</span> {V[s.errors ? "no" : s.warns ? "warn" : "ok"]}</b>
            <span>{t.counts(s.errors, s.warns, s.notes)}{f ? ` · ${t.after(f.after.errors, f.after.warns)}` : ""}</span>
          </p>

          {said.trim() ? (() => {
            const cs = findComplaints(said), want = new Set(cs.flatMap((c) => c.checks));
            const hit = res.report.findings.filter((x) => want.has(x.id));
            return (
              <section className="gt-said" aria-labelledby="gt-said-h">
                <h2 id="gt-said-h">{trv("你说的问题")}</h2>
                <p className="gt-said-q">“{said.trim()}”</p>
                {hit.length ? (
                  <>
                    <p>{trv("检查里有 {n} 处和这句话有关，先改这些：", { n: hit.length })}</p>
                    <ul className="gt-top">{hit.map((x) => <li key={x.id + x.where}>{x.what}<div className="gt-muted">{x.fix}</div></li>)}</ul>
                  </>
                ) : cs.length ? (
                  <p>{trv("这次检查没找到和这句话直接对应的问题。“土”“不高级”这类感觉常常来自配色、字体和留白，检查只能找到其中一部分；可以让 KumiUI 按同样的内容重新排一版来对比。")}</p>
                ) : <p>{trv("这句话没有对上已知的说法，下面是全部检查结果。")}</p>}
              </section>
            );
          })() : null}
          {res.report.top.length ? (
            <>
              <h2>{t.top}</h2>
              <ol className="gt-top">
                {res.report.top.map((x) => <li key={x.id + x.where}><b className={`gt-lv ${x.level}`}><span aria-hidden="true">{t.shape[x.level]}</span> {t.level[x.level]}</b> {x.what}<div className="gt-muted">{x.fix}</div></li>)}
              </ol>
            </>
          ) : null}

          {!res.prompt && s.errors + s.warns > 0 ? <p className="gt-muted" role="note">{t.promptNone}</p> : null}
          {res.prompt && s.errors + s.warns > 0 ? (
            <div className="gt-prompt">
              <h2 id={ids.prompt}>{t.promptH}</h2>
              <p className="gt-muted">{t.promptNote}</p>
              <textarea aria-labelledby={ids.prompt} readOnly rows={8} value={res.prompt} />
              <div className="gt-actions">
                <button className="k-btn primary" onClick={copy}>{t.copy}</button>
                <span className="gt-muted" role="status">{copied ? t.copied : ""}</span>
              </div>
            </div>
          ) : null}

          <div className="gt-actions">
            <button className="k-btn" onClick={() => download(`${base}.report.html`, res.html, "text/html")}>{t.dlReport}</button>
            {f?.done.length ? <button className="k-btn" onClick={() => download(`${base}.fixed.${f.ext}`, f.content, f.ext === "html" ? "text/html" : "application/json")}>{t.dlFixed}</button> : null}
            {f?.done.length && f.diff ? <button className="k-btn" onClick={() => download(`${base}.fix.diff`, f.diff!, "text/plain")}>{t.dlDiff}</button> : null}
            <button className="k-btn" onClick={() => download(`${base}.report.md`, res.md, "text/markdown")}>{t.dlMd}</button>
          </div>

          {f ? (
            <div className="gt-cols">
              <div>
                <h2>{t.fixedH}</h2>
                {f.done.length ? <ul>{f.done.map((d) => <li key={d}>{d}</li>)}</ul> : <p className="gt-muted">{t.nothingFixed}</p>}
              </div>
              <div>
                <h2>{t.personH}</h2>
                {f.left?.length ? <ul>{f.left.map((x, i) => <li key={i}>{x.what}{x.why ? <span className="gt-muted"> — {x.why}</span> : null}</li>)}</ul> : <p className="gt-muted">{f.left ? t.noneLeft : t.seeBelow}</p>}
              </div>
            </div>
          ) : null}

          <details className="gt-full">
            <summary>{t.full}</summary>
            <div className="gt-tabs" role="group" aria-label={t.full}>
              <button className="k-btn" aria-pressed={!showAfter} onClick={() => setShowAfter(false)}>{t.orig}</button>
              {f ? <button className="k-btn" aria-pressed={showAfter} onClick={() => setShowAfter(true)}>{t.afterTab}</button> : null}
            </div>
            {/* the report is a self-contained page without scripts; sandbox keeps it that way */}
            <iframe className="gt-frame" title={showAfter ? t.afterTab : t.full} sandbox="" srcDoc={showAfter && f ? f.afterHtml : res.html} />
          </details>
        </section>
      ) : null}

      <BookmarkletCard t={t} />
    </div>
  );
}
