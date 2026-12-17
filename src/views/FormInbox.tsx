/**
 * What visitors sent through the form of a page this account downloaded (server: /api/me/inbox*, opt-in with
 * KUMI_FORM_INBOX=1). Everything here is shown as text: a visitor's words are never treated as markup or as a link.
 */
import { useCallback, useEffect, useState } from "react";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

interface Box { key: string; label: string; created_at: string; count: number }
interface Sub { id: number; at: string; fields: [string, string][] }
const call = (path: string, method = "GET") => fetch(path, { method, credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

export function FormInbox() {
  const [boxes, setBoxes] = useState<Box[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const load = useCallback(async () => { const r = await call("/api/me/inbox"); setBoxes(r?.on ? r.inboxes : null); }, []);
  useEffect(() => { void load(); }, [load]);
  const show = async (key: string) => { if (open === key) { setOpen(null); return; } setOpen(key); setSubs(null); setSubs((await call(`/api/me/inbox/${key}`)) ?? []); };
  const drop = async (key: string, id: number) => { await call(`/api/me/inbox/${key}/${id}`, "DELETE"); setSubs((await call(`/api/me/inbox/${key}`)) ?? []); void load(); };
  const dropBox = async (key: string) => { await call(`/api/me/inbox/${key}`, "DELETE"); setOpen(null); void load(); };
  if (!boxes) return null; // the server does not offer an inbox, or nobody is signed in
  return (
    <section className="pj-col fi" aria-labelledby="fi-title">
      <h2 id="fi-title">{tr("表单收件")}</h2>
      <p className="fi-note">{tr("下载网页文件时，页面上的表单会连到这里：访客提交的内容只存文字，不会转发到邮箱。每个表单每天最多收 30 条，一共保留 500 条。")}</p>
      {boxes.length === 0 ? <p className="fi-note">{tr("还没有。带表单的页面下载一次后，就会出现在这里。")}</p> : (
        <ul className="pj-list">{boxes.map((b) => (
          <li key={b.key}>
            <div className="fi-row">
              <button type="button" className="k-btn" aria-expanded={open === b.key} onClick={() => show(b.key)}>{b.label || tr("未命名")} · {tr("{n} 条", { n: b.count })}</button>
              {open === b.key ? <button type="button" className="k-btn" onClick={() => dropBox(b.key)}>{tr("删除这个收件箱和里面的内容")}</button> : null}
            </div>
            {open === b.key ? (subs === null ? <p className="fi-note" role="status">{tr("读取中…")}</p> : subs.length === 0 ? <p className="fi-note">{tr("还没有人提交。")}</p> : (
              <ol className="fi-subs">{subs.map((s) => (
                <li key={s.id}>
                  <div className="fi-row"><time dateTime={s.at}>{s.at.slice(0, 16).replace("T", " ")} UTC</time><button type="button" className="k-btn" aria-label={tr("删除这一条（{at}）", { at: s.at.slice(0, 16) })} onClick={() => drop(b.key, s.id)}>{tr("删除")}</button></div>
                  <dl>{s.fields.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                </li>
              ))}</ol>
            )) : null}
          </li>
        ))}</ul>
      )}
    </section>
  );
}
