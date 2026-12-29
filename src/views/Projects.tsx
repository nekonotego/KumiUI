/**
 * 项目: pages saved on the backend (SQLite locally, D1 on Cloudflare), each with a version history.
 * Every save is re-checked by the server, so the list shows each version's score.
 * In demo mode (no backend) the same panel keeps projects in this browser only.
 * On a public site (accounts on) a visitor who has not signed in is asked to here, where the need is: the page waiting
 * to be saved goes into the account the moment they are in. Nothing is kept in the browser under the name "saved".
 */
import { defs } from "../catalog/defs";
import { FormInbox } from "./FormInbox";
import { AccountBar, Asking, SignIn, type Me } from "./AccountPanel";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api, isDemo, lean } from "../lib/api";
import type { Spec } from "../engine/spec";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

type P = { id: string; name: string; intent: string; palette: string | null; updated_at: string; versions: number };
type V = { id: number; note: string; author: string; created_at: string };

const when = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const AUTHOR: Record<string, string> = { human: tr("人工"), rules: tr("规则"), llm: tr("模型"), critique: tr("视觉自检") };

export function Projects(p: {
  /** a picture of the page on screen: what "save" is about */
  now?: ReactNode;
  spec: Spec;
  intent: string;
  paletteId: string;
  current: string | null;
  onOpen: (id: string, name: string, spec: Spec, intent: string, palette: string | null, /** the newest version of it */ version?: number, /** this is how it is saved now (an older version is not) */ latest?: boolean) => void;
  /** the page this one was saved as is no longer there */
  onGone: (id: string) => void;
  /** saved as this, or (`as: "seen"`) the newest version of it that the person has been shown */
  onSaved: (id: string, name: string, version: number, as?: "seen") => void;
  /** the version of the saved page that the one on screen was made from */
  from?: number;
  toast: (m: string) => void;
  /** "/api/me" when an account is signed in (its own pages), "/api" otherwise */
  base?: string | null;
  /** why it is not known yet whose pages these are (the server could not be asked), and asking again */
  unread?: string;
  again?: () => void;
  onStart: () => void;
  onImport: () => void;
  /** came from a "save to my pages" button: save the page on screen once, right away */
  saveNow?: boolean;
  onSavedNow?: () => void;
  /** the signed-in account, shown above its pages */
  account?: { me: Me; reload: () => void };
  /** a public site's visitor who has not signed in: the form to show in place of the list */
  signIn?: { github: boolean; mail: boolean; onDone: () => void };
}) {
  const B = p.base ?? "/api";
  const [list, setList] = useState<P[] | null>(null); // null until it has been read: "nothing saved yet" is only said of a list that was
  const [unread, setUnread] = useState("");
  const [versions, setVersions] = useState<V[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [lastCheck, setLastCheck] = useState<string>("");

  const reads = useRef(0); // only the newest reading is shown: an older one may come back after it
  const refresh = async () => {
    let l: P[]; const mine = ++reads.current;
    try { l = await api<P[]>(`${B}/projects`, undefined, "GET"); if (mine === reads.current) setList(l); setUnread(""); } catch (e) { setUnread((e as Error).message); throw e; }
    if (p.current && !l.some((x) => x.id === p.current)) { setVersions([]); p.onGone(p.current); return "gone"; } // deleted, here or on another device
    if (p.current) { const vs = await api<V[]>(`${B}/projects/${p.current}/versions`, undefined, "GET"); if (mine === reads.current) setVersions(vs); return vs[0]?.id; }
  };
  const wait = p.base === null || !!p.signIn; // not known yet whose pages these are, or nobody's until they sign in
  useEffect(() => {
    if (wait) { setList(null); setUnread(""); return; } // asking now would show the wrong list, then overwrite the right one
    setVersions([]); // the last page's, if there was one
    refresh().catch((e) => p.toast((e as Error).message));
    // back from another tab, window or device, where pages may have been saved or deleted meanwhile
    const again = () => void refresh().catch(() => {});
    window.addEventListener("focus", again); return () => window.removeEventListener("focus", again);
  }, [p.current, B, wait]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveVersion = async () => {
    if (!p.current) return;
    const name0 = list?.find((x) => x.id === p.current)?.name ?? fallback;
    let r; try { r = await api(`${B}/projects/${p.current}/versions`, { spec: lean(p.spec), note: note || tr("保存"), after: p.from }); }
    catch (e) { const now = await refresh().catch(() => undefined); if ((e as { status?: number }).status === 409 && typeof now === "number") p.onSaved(p.current, name0, now, "seen"); // this very answer tells them, and it is in the list: the next press is meant. Any other failure tells them nothing
      if (now === "gone") throw new Error(tr("这个页面在别处已经删了。点“存起来”可以重新存一份。")); throw e; }
    p.onSaved(p.current, name0, r.id);
    setNote("");
    setLastCheck(r.check ? tr("服务器复查：{score} 分，{errors} 个错误，{warnings} 个提醒", { score: r.check.score, errors: r.check.errors, warnings: r.check.warnings }) : "");
    p.toast(tr("已保存为新版本"));
    refresh().catch(() => {}); // it is saved: a list that could not be read again must not say otherwise
  };
  // the page that came with "save to my pages" is saved once it is known where to: at once for an account or a local
  // copy, right after signing in for a visitor who had to
  useEffect(() => { if (p.saveNow && !wait) { p.onSavedNow?.(); void saveNew().then(() => { p.toast(tr("已存到我的页面。")); p.account?.reload(); }, (e) => p.toast(e.message)); } }, [p.saveNow, wait]); // eslint-disable-line react-hooks/exhaustive-deps
  // a page is named after the shop when it has one, otherwise after the first line of what was asked
  const site = Object.values(p.spec.elements ?? {}).find((e) => e.type === "Site");
  const shop = typeof site?.props?.product === "string" && site.props.product.trim() ? site.props.product.trim() : "";
  const fallback = shop || p.intent.split("\n")[0].trim().slice(0, 24);
  const saveNew = async () => {
    const r = await api(`${B}/projects`, { name: name || fallback, intent: p.intent, palette: p.paletteId, spec: lean(p.spec) });
    setName("");
    p.onSaved(r.id, name || fallback, r.version);
    p.toast(tr("已新建项目"));
    refresh().catch(() => {}); p.account?.reload();
  };
  const backup = () => {
    // the page as a file of its own, to keep anywhere; "打开备份" reads it back
    const blob = new Blob([JSON.stringify({ kumi: 1, intent: p.intent, palette: p.paletteId, spec: p.spec }, null, 2)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${(name.trim() || fallback).slice(0, 24).replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "kumi-page"}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const openFile = <label className="k-btn">{tr("打开备份")}<input type="file" accept="application/json,.json" className="k-sr" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void openBackup(f); }} /></label>;
  // a file made by "下载备份": only a page definition is taken from it (its root must be one of its elements)
  const openBackup = async (f: File) => {
    try {
      const j = JSON.parse(await f.text());
      const s = j?.spec;
      if (j?.kumi !== 1 || !s || typeof s.root !== "string" || !s.elements?.[s.root]) throw new Error("shape");
      // every block must be one of ours, with settings its schema accepts, and point only at blocks that exist
      for (const e of Object.values(s.elements as Record<string, { type?: string; props?: unknown; children?: unknown }>)) {
        const d = e && typeof e.type === "string" ? (defs as Record<string, { props: { safeParse: (v: unknown) => { success: boolean } } }>)[e.type] : undefined;
        if (!d || !d.props.safeParse(e.props ?? {}).success) throw new Error("block");
        if (e.children != null && (!Array.isArray(e.children) || e.children.some((c) => typeof c !== "string" || !s.elements[c]))) throw new Error("children");
      }
      p.onOpen("", f.name.replace(/\.json$/i, ""), s as Spec, typeof j.intent === "string" ? j.intent : "", typeof j.palette === "string" ? j.palette : null);
    } catch { p.toast(tr("这个文件不是 KumiUI 的备份。")); }
  };
  const open = async (id: string) => {
    let r; try { r = await api(`${B}/projects/${id}`, undefined, "GET"); } catch (e) { p.toast((e as Error).message); refresh().catch(() => {}); return; } // deleted elsewhere (another tab or device) since this list was drawn
    if (!r.latest) return p.toast(tr("这个项目还没有保存过版本"));
    p.onOpen(id, r.name, r.latest.spec, r.intent, r.palette, r.latest.id, true);
  };
  const restore = async (vid: number) => {
    const v = await api(`${B}/versions/${vid}`, undefined, "GET");
    const cur = list?.find((x) => x.id === p.current);
    p.onOpen(p.current!, cur?.name ?? "", v.spec, cur?.intent ?? p.intent, cur?.palette ?? null, versions[0]?.id); // chosen with the newer ones in view
    p.toast(tr("已恢复到「{name}」，保存后成为最新版", { name: v.note || tr("该版本") }));
  };

  const now = p.now ? <figure className="pj-now"><div inert aria-hidden>{p.now}</div><figcaption>{tr("现在打开的这一页：{name}", { name: fallback })}</figcaption></figure> : null;
  if (p.base === null) return ( // whose pages these are is not known yet: a "save" here would act on a guess
    <div className="pj pj-in"><section className="pj-col"><h2>{tr("我的页面")}</h2><Asking unread={p.unread ?? ""} again={p.again ?? (() => {})} />{p.unread ? <div className="pj-new"><button className="k-btn" onClick={backup}>{tr("下载备份")}</button>{openFile}</div> : null}</section></div>
  );
  if (p.signIn) return (
    <div className="pj">
      {now}
      <section className="pj-col">
        <h2>{tr("我的页面")}</h2>
        {p.saveNow ? <p className="pg-note" role="status">{tr("“{name}”还没有存下来：登录或注册后，它马上存进你的账号。", { name: fallback })}</p> : null}
        <SignIn github={p.signIn.github} mail={p.signIn.mail} onDone={p.signIn.onDone} why="save" />
        <div className="pj-new">
          {p.now ? <button className="k-btn" onClick={backup}>{tr("下载备份")}</button> : null}
          {openFile}
        </div>
      </section>
    </div>
  );
  return (
    <div className="pj">
      {p.account ? <div className="pj-acct"><AccountBar me={p.account.me} onChange={p.account.reload} /></div> : null}
      {now}
      <section className="pj-col">
        <h2>{tr("我的页面")}</h2>
        {p.now || list?.length ? <p className="pg-note">{B === "/api/me" ? tr("保存在你的账号里，在哪台电脑登录都能看到。每次保存都是一个可以恢复的版本，留最近的 {n} 个。", { n: p.account?.me.pages?.versions ?? 10 }) : isDemo() ? tr("现在保存在这个浏览器里：换一台电脑、换一个浏览器或清除浏览器数据后就看不到了。要长期保留，请下载备份。") : tr("存放在后端数据库，每次保存都是一个新版本。")}</p> : null}
        {p.now ? <div className="pj-new">{/* nothing made yet: there is nothing to save */}
          <label className="pj-lab" htmlFor="pj-name">{tr("页面名称")}</label>
          <input id="pj-name" className="k-search" placeholder={tr("名称（默认：{name}）", { name: fallback })} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="k-btn primary" onClick={() => saveNew().catch((e) => p.toast(e.message))}>
            {tr("存起来")}
          </button>
          <button className="k-btn" onClick={backup}>{tr("下载备份")}</button>
        </div> : null}
        <ul className="pj-list">
          {(list ?? []).map((x) => (
            <li key={x.id} data-on={x.id === p.current || undefined}>
              <button onClick={() => open(x.id).catch((e) => p.toast(e.message))}>
                <b>{x.name}</b>
                <span>
                  {tr("{n} 个版本", { n: x.versions })} · {when(x.updated_at)}
                </span>
              </button>
              <button
                className="k-iconbtn"
                aria-label={tr("删除 {name}", { name: x.name })}
                onClick={async () => {
                  // a deleted page and its versions do not come back: ask first
                  if (!window.confirm(tr("删除“{name}”和它的所有版本？删了拿不回来。", { name: x.name }))) return;
                  await api(`${B}/projects/${x.id}`, undefined, "DELETE").catch((e) => p.toast((e as Error).message));
                  refresh().catch(() => {});
                }}
              >
                ×
              </button>
            </li>
          ))}
          {!list ? <li className="pj-empty"><span role={unread ? "alert" : "status"}>{unread || tr("正在读取…")}</span>{unread ? <span className="pj-empty-go"><button className="k-btn" onClick={() => void refresh().catch(() => {})}>{tr("再读一次")}</button></span> : null}</li> : list.length === 0 ? (
            <li className="pj-empty">
              <b>{tr("这里还没有保存的页面")}</b>
              <span>{tr("做好一个页面后在这里存起来，之后每次保存都是一个可以恢复的版本。")}</span>
              <span className="pj-empty-go"><button className="k-btn primary" onClick={p.onStart}>{tr("从一句话开始做一个")}</button>{openFile}</span>
            </li>
          ) : null}
        </ul>
      </section>
      {p.current ? (
        <section className="pj-col pj-old">
          <h2>{tr("版本")}</h2>
          <>
            <div className="pj-new">
              <label className="pj-lab" htmlFor="pj-note">{tr("这一版的说明")}</label>
              <input id="pj-note" className="k-search" placeholder={tr("这一版改了什么（可选）")} value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="k-btn primary" onClick={() => saveVersion().catch((e) => p.toast(e.message))}>
                {tr("保存新版本")}
              </button>
            </div>
            {lastCheck ? <p className="pg-note">{lastCheck}</p> : null}
            <ul className="pj-list">
              {versions.map((v, i) => (
                <li key={v.id}>
                  <div className="pj-v">
                    <b>{v.note || tr("保存")}</b>
                    <span>
                      {AUTHOR[v.author] ?? v.author} · {when(v.created_at)}
                      {i === 0 ? tr(" · 最新") : ""}
                    </span>
                  </div>
                  {i > 0 ? (
                    <button className="k-btn ed-mini" onClick={() => restore(v.id).catch((e) => p.toast(e.message))}>
                      {tr("恢复")}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        </section>
      ) : null}
      {p.base === "/api/me" ? <FormInbox /> : null}
    </div>
  );
}
