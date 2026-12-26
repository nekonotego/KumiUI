/**
 * What visitors sent through the form of a page this account downloaded (server: /api/me/inbox*, opt-in with
 * KUMI_FORM_INBOX=1). Everything here is shown as text: a visitor's words are never treated as markup or as a link.
 */
import { useCallback, useEffect, useState } from "react";
import { trIn } from "../i18n/ui";
import { noAnswer } from "../lib/api";
const tr = trIn("views");

interface Box { key: string; label: string; created_at: string; count: number }
interface Sub { id: number; at: string; fields: [string, string][] }
const call = (path: string, method = "GET") => fetch(path, { method, credentials: "same-origin" }).catch(() => Response.error()).then(async (r) => ({ json: r.ok ? await r.json().catch(() => null) : null, lost: noAnswer(r.status) }));

export function FormInbox() {
  const [boxes, setBoxes] = useState<Box[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [lost, setLost] = useState(""); // no answer: what is on screen stays, and nothing is said to be empty or deleted
  const load = useCallback(async () => { const r = await call("/api/me/inbox"); if (r.lost) return setLost(r.lost); setBoxes(r.json?.on ? r.json.inboxes : null); }, []);
  useEffect(() => { void load(); }, [load]);
  const read = async (key: string) => { const r = await call(`/api/me/inbox/${key}`); setLost(r.lost); if (!r.lost) setSubs(r.json ?? []); };
  const show = async (key: string) => { if (open === key) { setOpen(null); return; } setOpen(key); setSubs(null); await read(key); };
  const drop = async (key: string, id: number) => { const r = await call(`/api/me/inbox/${key}/${id}`, "DELETE"); if (r.lost) return setLost(r.lost); await read(key); void load(); };
  // deleting an inbox takes everything in it and stops the page's form from being received: asked twice
  const [sure, setSure] = useState<string | null>(null);
  const dropBox = async (key: string) => { if (sure !== key) { setSure(key); return; } setSure(null); const r = await call(`/api/me/inbox/${key}`, "DELETE"); setLost(r.lost); if (r.lost) return; setOpen(null); void load(); };
  // a copy to keep: a spreadsheet runs a cell that starts with = + - @ as a formula, so such a cell is written as text
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const save = (b: Box) => {
    if (!subs?.length) return;
    const names = [...new Set(subs.flatMap((s) => s.fields.map(([k]) => k)))];
    const rows = [["at", ...names], ...subs.map((s) => [s.at, ...names.map((n) => s.fields.filter(([k]) => k === n).map(([, v]) => v).join(" / "))])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: (b.label.replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 40) || "inbox") + ".csv" });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  if (!boxes) return null; // the server does not offer an inbox, or nobody is signed in
  return (
    <section className="pj-col fi" aria-labelledby="fi-title">
      <h2 id="fi-title">{tr("表单收件")}</h2>
      <p className="fi-note">{tr("下载网页文件时，页面上的表单会连到这里：访客提交的内容只存文字，不会转发到邮箱。每个表单每天最多收 30 条，一共保留 500 条。")}</p>
      {lost ? <p className="gt-err" role="alert">{lost}</p> : null}
      {boxes.length === 0 ? <p className="fi-note">{tr("还没有。带表单的页面下载一次后，就会出现在这里。")}</p> : (
        <ul className="pj-list">{boxes.map((b) => (
          <li key={b.key}>
            <div className="fi-row">
              <button type="button" className="k-btn" aria-expanded={open === b.key} onClick={() => show(b.key)}>{b.label || tr("未命名")} · {tr("{n} 条", { n: b.count })}</button>
              {open === b.key ? <span className="fi-row">
                {subs?.length ? <button type="button" className="k-btn" onClick={() => save(b)}>{tr("下载成表格（CSV）")}</button> : null}
                <button type="button" className="k-btn" onClick={() => dropBox(b.key)} onBlur={() => setSure(null)}>{sure === b.key ? tr("再点一次：收件箱和里面 {n} 条都会删除，页面上的表单也不再收得到", { n: b.count }) : tr("删除这个收件箱和里面的内容")}</button>
              </span> : null}
            </div>
            {open === b.key ? (subs === null ? lost ? null : <p className="fi-note" role="status">{tr("读取中…")}</p> : subs.length === 0 ? <p className="fi-note">{tr("还没有人提交。")}</p> : (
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
