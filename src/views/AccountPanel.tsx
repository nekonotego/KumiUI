/**
 * Sign-in / sign-up and the signed-in account (today's checks, API keys for connectors), shown on the page-check
 * view when the server has accounts on (/api/status → accounts). Talks to Better Auth at /api/auth/*.
 */
import { useCallback, useEffect, useId, useState } from "react";

type Me = { user: { email: string; name: string }; usedToday: number; daily: number; keys: { id: string; prefix: string; name: string; created_at: string; last_used_at: string | null }[] };

const post = (path: string, body: unknown) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });

export function useAccount() {
  const [status, setStatus] = useState<{ accounts: boolean; github: boolean } | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const reload = useCallback(async () => {
    const s = await fetch("/api/status").then((r) => r.json()).catch(() => null);
    setStatus(s ? { accounts: !!s.accounts, github: !!s.github } : null);
    if (s?.accounts) {
      const r = await fetch("/api/me", { credentials: "same-origin" });
      setMe(r.ok ? await r.json() : null);
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { on: !!status?.accounts, github: !!status?.github, me, reload };
}

export function SignIn({ github, onDone }: { github: boolean; onDone: () => void }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const ids = { email: useId(), pw: useId(), title: useId() };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await post(mode === "in" ? "/api/auth/sign-in/email" : "/api/auth/sign-up/email", mode === "in" ? { email, password } : { email, password, name: email.split("@")[0] });
    setBusy(false);
    if (r.ok) return onDone();
    const j = await r.json().catch(() => ({}));
    setErr(r.status === 429 ? "尝试次数太多，过一分钟再试" : mode === "up" && /short|length/i.test(j.message ?? "") ? "密码至少 10 个字符" : mode === "up" ? "注册没成功：这个邮箱可能已经注册过" : "邮箱或密码不对");
  };
  const gh = async () => {
    const r = await post("/api/auth/sign-in/social", { provider: "github", callbackURL: location.pathname });
    const j = await r.json().catch(() => ({}));
    if (j.url) location.href = j.url; else setErr("现在用不了 GitHub 登录");
  };
  return (
    <form className="gt-form gt-acct" onSubmit={submit} aria-labelledby={ids.title}>
      <h2 id={ids.title}>{mode === "in" ? "登录后检查" : "注册账号"}</h2>
      <p className="gt-muted">每个账号每天有几次免费检查；登录后还能拿到 API key，在 Lovable、Replit、Cursor 等工具里直接调用检查。</p>
      <div className="gt-row"><label htmlFor={ids.email}>邮箱</label><input id={ids.email} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="gt-row"><label htmlFor={ids.pw}>密码{mode === "up" ? "（至少 10 个字符）" : ""}</label><input id={ids.pw} type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={mode === "up" ? 10 : undefined} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      {err ? <p className="gt-err" role="alert">{err}</p> : null}
      <div className="gt-actions">
        <button className="k-btn primary" type="submit" disabled={busy}>{mode === "in" ? "登录" : "注册"}</button>
        {github ? <button className="k-btn" type="button" onClick={gh}>用 GitHub 登录</button> : null}
        <button className="k-btn" type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setErr(""); }}>{mode === "in" ? "还没有账号？注册" : "已经有账号？登录"}</button>
      </div>
    </form>
  );
}

export function AccountBar({ me, onChange }: { me: Me; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const ids = { keys: useId(), name: useId() };
  const left = Math.max(0, me.daily - me.usedToday);
  const create = async () => {
    setErr("");
    const r = await post("/api/me/keys", { name });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error ?? "没能创建");
    setFresh(j.key); setName(""); onChange();
  };
  const remove = async (id: string) => { await fetch(`/api/me/keys/${id}`, { method: "DELETE", credentials: "same-origin" }); onChange(); };
  const signOut = async () => { await post("/api/auth/sign-out", {}); onChange(); };
  const mcp = `${location.origin}/api/v1/mcp`;
  return (
    <div className="gt-acctbar">
      <p className="gt-muted" role="status">{me.user.email} · 今天还能检查 {left} 次（每天 {me.daily} 次）</p>
      <div className="gt-actions">
        <button className="k-btn" aria-expanded={open} aria-controls={ids.keys} onClick={() => setOpen(!open)}>API key 和接入</button>
        <button className="k-btn" onClick={signOut}>退出登录</button>
      </div>
      <div id={ids.keys} hidden={!open} className="gt-keys">
        <p className="gt-muted">在支持 MCP 的工具里添加自定义 MCP 服务器：地址填 <code>{mcp}</code>，认证方式选 Bearer token，填下面创建的 key。CI 和部署检查用 <code>POST /api/v1/check-page</code>，同一个 key。和网页共用每天的次数。</p>
        {fresh ? (
          <div className="gt-fresh" role="alert">
            <p>新的 key 只显示这一次，现在复制保存：</p>
            <code>{fresh}</code>
            <div className="gt-actions">
              <button className="k-btn primary" onClick={() => navigator.clipboard?.writeText(fresh)}>复制</button>
              <button className="k-btn" onClick={() => setFresh(null)}>已经保存了</button>
            </div>
          </div>
        ) : null}
        {me.keys.length ? (
          <ul>{me.keys.map((k) => (
            <li key={k.id}><code>{k.prefix}…</code> {k.name || "未命名"} <span className="gt-muted">· {k.last_used_at ? `最后使用 ${k.last_used_at.slice(0, 10)}` : "还没用过"}</span>{" "}
              <button className="k-btn" aria-label={`删除 key ${k.prefix}`} onClick={() => remove(k.id)}>删除</button></li>
          ))}</ul>
        ) : <p className="gt-muted">还没有 key。</p>}
        <div className="gt-row gt-inline">
          <label htmlFor={ids.name}>新 key 的名字</label>
          <input id={ids.name} value={name} maxLength={40} placeholder="例如：Lovable" onChange={(e) => setName(e.target.value)} />
          <button className="k-btn" onClick={create}>创建</button>
        </div>
        {err ? <p className="gt-err" role="alert">{err}</p> : null}
      </div>
    </div>
  );
}
