/**
 * 项目: pages saved on the backend (SQLite locally, D1 on Cloudflare), each with a version history.
 * Every save is re-checked by the server, so the list shows each version's score.
 * In demo mode (no backend) the same panel keeps projects in this browser only.
 */
import { useEffect, useState } from "react";
import { api, isDemo, lean } from "../lib/api";
import type { Spec } from "../engine/spec";

type P = { id: string; name: string; intent: string; palette: string | null; updated_at: string; versions: number };
type V = { id: number; note: string; author: string; created_at: string };

const when = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const AUTHOR: Record<string, string> = { human: "人工", rules: "规则", llm: "模型", critique: "视觉自检" };

export function Projects(p: {
  spec: Spec;
  intent: string;
  paletteId: string;
  current: string | null;
  onOpen: (id: string, name: string, spec: Spec, intent: string, palette: string | null) => void;
  onSaved: (id: string, name: string) => void;
  toast: (m: string) => void;
}) {
  const [list, setList] = useState<P[]>([]);
  const [versions, setVersions] = useState<V[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [lastCheck, setLastCheck] = useState<string>("");

  const refresh = async () => {
    setList(await api<P[]>("/api/projects", undefined, "GET"));
    if (p.current) setVersions(await api<V[]>(`/api/projects/${p.current}/versions`, undefined, "GET"));
  };
  useEffect(() => {
    refresh().catch((e) => p.toast((e as Error).message));
  }, [p.current]);

  const saveVersion = async () => {
    if (!p.current) return;
    const r = await api(`/api/projects/${p.current}/versions`, { spec: lean(p.spec), note: note || "保存" });
    setNote("");
    setLastCheck(r.check ? `服务器复查：${r.check.score} 分，${r.check.errors} 个错误，${r.check.warnings} 个提醒` : "");
    p.toast("已保存为新版本");
    refresh();
  };
  const saveNew = async () => {
    const r = await api("/api/projects", { name: name || p.intent, intent: p.intent, palette: p.paletteId, spec: lean(p.spec) });
    setName("");
    p.onSaved(r.id, name || p.intent);
    p.toast("已新建项目");
    refresh();
  };
  const open = async (id: string) => {
    const r = await api(`/api/projects/${id}`, undefined, "GET");
    if (!r.latest) return p.toast("这个项目还没有保存过版本");
    p.onOpen(id, r.name, r.latest.spec, r.intent, r.palette);
  };
  const restore = async (vid: number) => {
    const v = await api(`/api/versions/${vid}`, undefined, "GET");
    const cur = list.find((x) => x.id === p.current);
    p.onOpen(p.current!, cur?.name ?? "", v.spec, cur?.intent ?? p.intent, cur?.palette ?? null);
    p.toast(`已恢复到「${v.note || "该版本"}」，保存后成为最新版`);
  };

  return (
    <div className="pj">
      <section className="pj-col">
        <h3>项目</h3>
        <p className="pg-note">{isDemo() ? "演示模式：项目只存在这个浏览器里。本地运行 npm run dev / npm run server 时存到 SQLite，部署到 Cloudflare 时存到 D1。" : "存放在后端数据库，每次保存都是一个新版本。"}</p>
        <div className="pj-new">
          <input className="k-search" placeholder={`名称（默认：${p.intent.slice(0, 16)}）`} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="k-btn primary" onClick={() => saveNew().catch((e) => p.toast(e.message))}>
            把当前页面存为新项目
          </button>
        </div>
        <ul className="pj-list">
          {list.map((x) => (
            <li key={x.id} data-on={x.id === p.current || undefined}>
              <button onClick={() => open(x.id).catch((e) => p.toast(e.message))}>
                <b>{x.name}</b>
                <span>
                  {x.versions} 个版本 · {when(x.updated_at)}
                </span>
              </button>
              <button
                className="k-iconbtn"
                aria-label={`删除 ${x.name}`}
                onClick={async () => {
                  await api(`/api/projects/${x.id}`, undefined, "DELETE");
                  refresh();
                }}
              >
                ×
              </button>
            </li>
          ))}
          {list.length === 0 ? <li className="pg-note">还没有保存的项目。</li> : null}
        </ul>
      </section>
      <section className="pj-col">
        <h3>版本</h3>
        {p.current ? (
          <>
            <div className="pj-new">
              <input className="k-search" placeholder="这一版改了什么（可选）" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="k-btn primary" onClick={() => saveVersion().catch((e) => p.toast(e.message))}>
                保存新版本
              </button>
            </div>
            {lastCheck ? <p className="pg-note">{lastCheck}</p> : null}
            <ul className="pj-list">
              {versions.map((v, i) => (
                <li key={v.id}>
                  <div className="pj-v">
                    <b>{v.note || "保存"}</b>
                    <span>
                      {AUTHOR[v.author] ?? v.author} · {when(v.created_at)}
                      {i === 0 ? " · 最新" : ""}
                    </span>
                  </div>
                  {i > 0 ? (
                    <button className="k-btn ed-mini" onClick={() => restore(v.id).catch((e) => p.toast(e.message))}>
                      恢复
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="pg-note">打开或新建一个项目后，这里显示它的版本历史。</p>
        )}
      </section>
    </div>
  );
}
