/**
 * Sign-in / sign-up and the signed-in account (pages kept, today's AI designs and checks, API keys for connectors),
 * shown where an account is needed: saving a page ("my pages") and checking a page, when the server has accounts on
 * (/api/status → accounts). Talks to Better Auth at /api/auth/*.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { trIn, UI_CODE, UI_LANG } from "../i18n/ui";
import { actAs, askStatus, forAccount, noAnswer, onAccount, tellAccount } from "../lib/api";
const tr = trIn("views");

export type Me = { user: { id: string; email: string; name: string }; plan?: string;
  /** this account is the operator: it reaches the back office (工作台 → 运营) with its own sign-in */
  operator?: boolean; checkout?: string | null; usedToday: number; daily: number;
  /** pages kept in the account, and how many its plan allows */
  pages?: { used: number; max: number; versions: number };
  /** sites the model designed for the account today and the plan's number a day; null when the server has no model */
  designs?: { used: number; max: number } | null;
  keys: { id: string; prefix: string; name: string; created_at: string; last_used_at: string | null }[] };

const post = (path: string, body: unknown) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" }).catch(() => Response.error()); // no connection: status 0, see noAnswer()
const postMine = (path: string, body: unknown) => forAccount(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); // for the account shown, and nobody else

export function useAccount() {
  const [status, setStatus] = useState<{ accounts: boolean; github: boolean; mail: boolean; inbox: boolean } | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [loaded, setLoaded] = useState(false); // false until the first answer: callers must not guess "no account" before it
  const [unread, setUnread] = useState(""); // nobody could be asked: nothing is known, and the person is told so
  const seen = useRef<string | null | undefined>(undefined), asked = useRef(0), known = useRef(false);
  const reload = useCallback(async () => {
    const mine = ++asked.current;
    if (!known.current) setUnread("");
    const s = await askStatus();
    if (mine !== asked.current) return;
    if (typeof s === "number") { if (!known.current) setUnread(noAnswer(s)); return; }
    // no answer changes nothing that is known: a dropped connection must not look like being signed out (the pages would
    // then be looked for, and saved, in this browser instead of the account)
    if (s) setStatus({ accounts: !!s.accounts, github: !!s.github, mail: !!s.mail, inbox: !!s.inbox });
    if (s?.accounts) {
      const r = await fetch("/api/me", { credentials: "same-origin" }).catch(() => Response.error());
      const m = r.ok ? await r.json().catch(() => undefined) : noAnswer(r.status) ? undefined : null;
      if (mine !== asked.current) return; // asked again since: the later answer counts
      if (m === undefined && !known.current) return setUnread(noAnswer(r.status) || noAnswer(500)); // accounts there are, but not whether this is one
      if (m !== undefined) { actAs(m?.user?.id ?? null); setMe(m); const id = m?.user?.id ?? null; if (id !== seen.current) { const first = seen.current === undefined && id === null; seen.current = id; if (!first) tellAccount(); } }
    }
    known.current = true; setUnread(""); setLoaded(true);
  }, []);
  useEffect(() => {
    const back = () => { if (!known.current) void reload(); };
    void reload(); window.addEventListener("online", back);
    const off = onAccount(() => void reload());
    return () => { off(); window.removeEventListener("online", back); };
  }, [reload]);
  return { loaded, unread, on: !!status?.accounts, github: !!status?.github, mail: !!status?.mail, inbox: !!status?.inbox && !/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname), me, reload }; // a page downloaded from this machine's own address would post to the visitor's machine
}

/** until it is known whose place this is: being read, or nobody could be asked and the person can ask again */
export function Asking({ unread, again }: { unread: string; again: () => void }) {
  const [pressed, setPressed] = useState(false); // the button stays while it asks again, so whoever pressed it keeps their place
  return (
    <div className="gt-asking">
      <p className="gt-muted" role={unread ? "alert" : "status"}>{unread || tr("正在读取…")}</p>
      {unread || pressed ? <button type="button" className="k-btn" onClick={() => { setPressed(true); again(); }}>{tr("再读一次")}</button> : null}
    </div>
  );
}

/** Token handed over by the password-reset link (?view=reset&token=…), read once. */
const resetToken = () => new URLSearchParams(location.search).get("token");

/** `why`: what the person was doing when an account was needed. It decides the words above the form and where the
 *  confirmation link in the mail comes back to. */
export function SignIn({ github, mail, onDone, why = "check" }: { github: boolean; mail?: boolean; onDone: () => void; why?: "check" | "save" | "assistant" }) {
  // "assistant": signing in because an assistant asked (src/views/OAuthGate.tsx); the way back is this very address,
  // which carries what the assistant asked for
  const back = why === "assistant" ? location.pathname + location.search : why === "save" ? "/?view=projects" : "/?view=gate";
  const [mode, setMode] = useState<"in" | "up" | "forgot" | "reset">(() => (resetToken() ? "reset" : "in"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");   // a new password is typed twice: nobody can read what they typed
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const ids = { email: useId(), pw: useId(), again: useId(), title: useId() };
  const go = (m: typeof mode) => { setMode(m); setErr(""); setNote(""); setAgain(""); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(""); setNote("");
    if ((mode === "up" || mode === "reset") && password !== again) return setErr(tr("两次输入的密码不一样"));
    setBusy(true);
    try {
      if (mode === "forgot") {
        const r = await post("/api/auth/request-password-reset", { email, redirectTo: "/?view=reset" });
        if (noAnswer(r.status)) return setErr(noAnswer(r.status));
        // same answer whether or not the address has an account
        setNote(tr("如果这个邮箱注册过，一分钟内会收到重设密码的邮件。链接一小时内有效。"));
        return;
      }
      if (mode === "reset") {
        const r = await post("/api/auth/reset-password", { newPassword: password, token: resetToken() });
        if (!r.ok) return setErr(noAnswer(r.status) || tr("链接已经失效，请重新申请"));
        history.replaceState(null, "", back);
        setPassword(""); go("in"); setNote(tr("密码已经改好，用新密码登录。"));
        return;
      }
      const r = await post(mode === "in" ? "/api/auth/sign-in/email" : "/api/auth/sign-up/email", mode === "in" ? { email, password } : { email, password, name: email.split("@")[0], callbackURL: back });
      if (r.ok && mode === "up" && mail) { setPassword(""); go("in"); setNote(why === "save" ? tr("确认邮件已经发到 {email}。点邮件里的链接确认后，回到这个标签页登录，这一页就会存进你的账号。", { email }) : tr("确认邮件已经发到 {email}，点邮件里的链接就能开始用。", { email })); return; }
      if (r.ok) return onDone();
      const j = await r.json().catch(() => ({}));
      setErr(noAnswer(r.status) ? noAnswer(r.status)
        : r.status === 429 ? tr("尝试次数太多，过一分钟再试")
        : r.status === 403 ? tr("这个邮箱还没确认，请先点确认邮件里的链接")
        : mode === "up" && /short|length/i.test(j.message ?? "") ? tr("密码至少 10 个字符")
        : mode === "up" ? tr("注册没成功：这个邮箱可能已经注册过") : tr("邮箱或密码不对"));
    } finally { setBusy(false); }
  };
  const gh = async () => {
    const r = await post("/api/auth/sign-in/social", { provider: "github", callbackURL: back });
    const j = await r.json().catch(() => ({}));
    if (j.url) location.href = j.url; else setErr(noAnswer(r.status) || tr("现在用不了 GitHub 登录"));
  };
  const title = { in: why === "assistant" ? tr("登录") : why === "save" ? tr("登录后存到你的账号") : tr("登录后检查"), up: tr("注册账号"), forgot: tr("找回密码"), reset: tr("设置新密码") }[mode];
  return (
    <form className="gt-form gt-acct" onSubmit={submit} aria-labelledby={ids.title}>
      <h2 id={ids.title}>{title}</h2>
      {mode === "in" || mode === "up" ? <p className="gt-muted">{why === "assistant" ? tr("用你的 KumiUI 账号登录。没有账号就在这里注册一个，免费。") : why === "save" ? tr("账号免费。页面存在账号里，换一台电脑也能接着改。不想注册也可以：用“下载备份”把这一页存成文件，以后在这里打开。") : tr("免费账号每天可以检查 5 次。登录后还能创建 API key，在 Lovable、Replit、Cursor 里直接调用。")}</p> : null}
      {mode !== "reset" ? <div className="gt-row"><label htmlFor={ids.email}>{tr("邮箱")}</label><input id={ids.email} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div> : null}
      {mode !== "forgot" ? <div className="gt-row"><label htmlFor={ids.pw}>{mode === "reset" ? tr("新密码（至少 10 个字符）") : mode === "up" ? tr("密码（至少 10 个字符）") : tr("密码")}</label><input id={ids.pw} type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={mode === "in" ? undefined : 10} required value={password} onChange={(e) => setPassword(e.target.value)} /></div> : null}
      {mode === "up" || mode === "reset" ? <div className="gt-row"><label htmlFor={ids.again}>{tr("再输一次密码")}</label><input id={ids.again} type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} /></div> : null}
      {err ? <p className="gt-err" role="alert">{err}</p> : null}
      {note ? <p className="gt-note" role="status">{note}</p> : null}
      <div className="gt-actions">
        <button className="k-btn primary" type="submit" disabled={busy}>{{ in: tr("登录"), up: tr("注册"), forgot: tr("发送重设邮件"), reset: tr("保存新密码") }[mode]}</button>
        {github && (mode === "in" || mode === "up") ? <button className="k-btn" type="button" onClick={gh}>{tr("用 GitHub 登录")}</button> : null}
        {mode === "in" ? <button className="k-btn" type="button" onClick={() => go("up")}>{tr("还没有账号？注册")}</button> : <button className="k-btn" type="button" onClick={() => go("in")}>{tr("返回登录")}</button>}
        {mode === "in" && mail ? <button className="k-btn" type="button" onClick={() => go("forgot")}>{tr("忘记密码")}</button> : null}
      </div>
    </form>
  );
}

/** one line of an account's sign-in history (server/store.ts `account_events`) */
export type AccountEvent = { at: string; kind: "signup" | "signin" | "signin-failed" | "signout" | "password-changed" | "device-signed-out" | "others-signed-out" | "assistant-allowed" | "assistant-revoked" | "plan-changed";
  ip: string; agent: string; n: number; detail?: string; email?: string };
type Safety = { sessions: { id: string; current: boolean; since: string; ip: string; agent: string }[]; assistants: { id: string; name: string; since: string; to: string }[]; events: AccountEvent[] | null };

/** the day and minute of something that happened, in the reader's own time and language */
export const whenText = (at: string) => new Date(at).toLocaleString(UI_CODE[UI_LANG], { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
/** what a line of the history says happened */
export const eventText = (e: AccountEvent): string => {
  const name = e.detail || tr("没有名字的助手");
  // the same change made again within the hour is one line that counts up
  const times = (text: string) => (e.n > 1 ? `${text} ×${e.n}` : text);
  switch (e.kind) {
    case "signup": return tr("注册了账号");
    case "signin": return tr("登录成功");
    case "signout": return tr("退出了登录");
    case "password-changed": return tr("改了密码");
    case "device-signed-out": return times(tr("让另一台设备退出了（{device}）", { device: deviceName(e.detail ?? "") }));
    case "others-signed-out": return times(tr("让其他 {n} 台设备退出了", { n: e.detail ?? "" }));
    case "assistant-allowed": return times(tr("让助手进来了（{name}）", { name }));
    case "assistant-revoked": return times(tr("收回了助手的许可（{name}）", { name }));
    case "plan-changed": return times(tr("方案被改成了 {plan}", { plan: e.detail ?? "" }));
    default: return e.n > 1 ? tr("密码不对，连着 {n} 次", { n: e.n }) : tr("密码不对");
  }
};

/** "Chrome · Windows" from a browser's user-agent line; the line itself is noise to a person. */
export function deviceName(agent: string): string {
  const browser = /Edg\//.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "";
  const system = /iPhone/.test(agent) ? "iPhone" : /iPad/.test(agent) ? "iPad" : /Android/.test(agent) ? "Android" : /Windows/.test(agent) ? "Windows" : /Mac OS X/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";
  return [browser, system].filter(Boolean).join(" · ") || tr("认不出的设备");
}

/** The account's own safety page: where it is signed in, the assistants it let in, its password, and deleting it.
 *  Every button here is a promise the server keeps at once (server/app.ts, /api/me/security and beside it). */
function Safety({ onChange }: { onChange: () => void }) {
  const [data, setData] = useState<Safety | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [now, setNow] = useState(""), [next, setNext] = useState(""), [twice, setTwice] = useState(""), [bye, setBye] = useState("");
  const ids = { now: useId(), next: useId(), twice: useId(), bye: useId() };
  const [unread, setUnread] = useState(""); // why the lists below could not be read; what was read before stays
  const load = useCallback(async () => {
    const r = await forAccount("/api/me/security");
    if (r.status === 401) tellAccount(); // the session has ended
    const d = r.ok ? await r.json().catch(() => null) : null;
    if (d) setData(d);
    setUnread(d ? "" : noAnswer(r.status) || tr("现在读不出来，刷新后再试"));
  }, []);
  useEffect(() => { void load(); }, [load]);
  const said = (ok: string, bad = "") => { setNote(ok); setErr(bad); };
  const end = async (id: string) => { const r = await postMine("/api/me/sessions/end", { id }); said(r.ok ? tr("那台设备已经退出") : "", r.ok ? "" : noAnswer(r.status) || tr("没能退出，刷新后再试")); void load(); };
  const endOthers = async () => { const r = await postMine("/api/auth/revoke-other-sessions", {}); said(r.ok ? tr("其他设备都已经退出") : "", r.ok ? "" : noAnswer(r.status) || tr("没能退出，刷新后再试")); void load(); };
  const takeBack = async (id: string, name: string) => { const r = await postMine("/api/me/assistants/revoke", { id }); said(r.ok ? tr("已经收回 {name} 的许可，它手里的许可立刻失效", { name }) : "", r.ok ? "" : noAnswer(r.status) || tr("没能收回，刷新后再试")); void load(); };
  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== twice) return said("", tr("两次输入的密码不一样"));
    const r = await postMine("/api/auth/change-password", { currentPassword: now, newPassword: next, revokeOtherSessions: true });
    if (!r.ok) return said("", noAnswer(r.status) || (r.status === 429 ? ((await r.json().catch(() => ({}))).need === "pw-day" ? tr("今天试的次数太多，明天再来") : tr("尝试次数太多，过一分钟再试")) : next.length < 10 ? tr("密码至少 10 个字符") : tr("现在的密码不对")));
    setNow(""); setNext(""); setTwice(""); said(tr("密码已经改好，其他设备都已经退出")); void load();
  };
  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await postMine("/api/me/delete", { password: bye });
    if (!r.ok) return said("", noAnswer(r.status) || (r.status === 429 ? tr("今天试的次数太多，明天再来") : tr("密码不对")));
    onChange();
  };
  const others = (data?.sessions ?? []).filter((x) => !x.current).length;
  const [more, setMore] = useState(false);
  const events = data?.events ?? [], shown = more ? events : events.slice(0, 8);
  return (
    <>
      <h3>{tr("登录着的设备")}</h3>
      {data ? (
        <ul>{data.sessions.map((x) => (
          <li key={x.id}>{deviceName(x.agent)}{x.current ? <> · <strong>{tr("这台设备")}</strong></> : null} <span className="gt-muted">· {x.ip} · {tr("{date} 登录", { date: x.since.slice(0, 10) })}</span>{" "}
            {x.current ? null : <button className="k-btn" aria-label={tr("让 {device}（{date} 登录）退出", { device: deviceName(x.agent), date: x.since.slice(0, 10) })} onClick={() => end(x.id)}>{tr("退出")}</button>}</li>
        ))}</ul>
      ) : unread ? null : <p className="gt-muted">{tr("正在读取")}</p>}
      {unread ? <p className="gt-err" role="alert">{unread}</p> : null}
      {others ? <div className="gt-actions"><button className="k-btn" onClick={endOthers}>{tr("退出其他所有设备")}</button></div> : null}
      <h3>{tr("最近的登录和改动")}</h3>
      <p className="gt-muted">{tr("看到不是你的登录、不是你做的改动，或者不是你输错的“密码不对”，就在下面改密码。")}</p>
      {events.length ? (
        <ul className="gt-events">{shown.map((e, i) => (
          <li key={`${e.at}-${i}`}><span className="num">{whenText(e.at)}</span> · {e.kind === "signin-failed" ? <strong>{eventText(e)}</strong> : eventText(e)} {e.agent || e.ip ? <span className="gt-muted">· {deviceName(e.agent)} · {e.ip}</span> : null}</li>
        ))}</ul>
      ) : data ? <p className="gt-muted">{data.events ? tr("还没有记录。") : tr("记录现在读不出来。上面的设备和下面的助手不受影响。")}</p> : null}
      {events.length > shown.length ? <div className="gt-actions"><button className="k-btn" onClick={() => setMore(true)}>{tr("再看 {n} 条", { n: events.length - shown.length })}</button></div> : null}
      <h3>{tr("让进来的助手")}</h3>
      {data?.assistants.length ? (
        <ul>{data.assistants.map((x) => (
          <li key={x.id}>{x.name || tr("没有名字的助手")} <span className="gt-muted">{x.to ? <>· {tr("带回 {host}", { host: x.to })} </> : null}· {tr("{date} 同意", { date: x.since.slice(0, 10) })}</span>{" "}
            <button className="k-btn" aria-label={tr("收回 {name} 的许可", { name: x.name || tr("没有名字的助手") })} onClick={() => takeBack(x.id, x.name || tr("没有名字的助手"))}>{tr("收回")}</button></li>
        ))}</ul>
      ) : !data ? null : <p className="gt-muted">{tr("还没有让任何助手进来。助手只能替你检查网页和修 HTML，看不到你存的页面。")}</p>}
      {note ? <p className="gt-note" role="status">{note}</p> : null}
      {err ? <p className="gt-err" role="alert">{err}</p> : null}
      <h3>{tr("改密码")}</h3>
      <form className="gt-form" onSubmit={change}>
        <div className="gt-row"><label htmlFor={ids.now}>{tr("现在的密码")}</label><input id={ids.now} type="password" autoComplete="current-password" required value={now} onChange={(e) => setNow(e.target.value)} /></div>
        <div className="gt-row"><label htmlFor={ids.next}>{tr("新密码（至少 10 个字符）")}</label><input id={ids.next} type="password" autoComplete="new-password" required minLength={10} value={next} onChange={(e) => setNext(e.target.value)} /></div>
        <div className="gt-row"><label htmlFor={ids.twice}>{tr("再输一次密码")}</label><input id={ids.twice} type="password" autoComplete="new-password" required value={twice} onChange={(e) => setTwice(e.target.value)} /></div>
        <p className="gt-muted">{tr("改好以后，其他设备都会退出，要用新密码重新登录。")}</p>
        <div className="gt-actions"><button className="k-btn" type="submit">{tr("改密码")}</button></div>
      </form>
      <h3>{tr("删除账号")}</h3>
      <form className="gt-form" onSubmit={remove}>
        <p className="gt-muted">{tr("存的页面和它们的版本、API key、给助手的许可会一起删掉，不能恢复。想留着页面，先用“下载备份”。")}</p>
        <div className="gt-row"><label htmlFor={ids.bye}>{tr("输入密码确认")}</label><input id={ids.bye} type="password" autoComplete="current-password" required value={bye} onChange={(e) => setBye(e.target.value)} /></div>
        <div className="gt-actions"><button className="k-btn" type="submit">{tr("删除账号，不能恢复")}</button></div>
      </form>
    </>
  );
}

export function AccountBar({ me, onChange }: { me: Me; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [safe, setSafe] = useState(false);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const ids = { keys: useId(), name: useId(), safe: useId() };
  const left = Math.max(0, me.daily - me.usedToday);
  const create = async () => {
    setErr("");
    const r = await postMine("/api/me/keys", { name });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(noAnswer(r.status) || (j.error ?? tr("没能创建")));
    setFresh(j.key); setName(""); onChange();
  };
  const [stuck, setStuck] = useState("");
  const remove = async (id: string) => { const r = await forAccount(`/api/me/keys/${id}`, { method: "DELETE" }); setErr(noAnswer(r.status)); onChange(); };
  const signOut = async () => { const r = await postMine("/api/auth/sign-out", {}); setStuck(noAnswer(r.status)); onChange(); };
  const mcp = `${location.origin}/api/v1/mcp`;
  return (
    <div className="gt-acctbar">
      <p className="gt-muted" role="status">{me.user.email}{me.operator ? <> · {tr("运营者")}</> : null} · {me.plan === "pro" ? "Pro" : tr("免费")}
        {me.pages ? <> · {tr("存了 {used} 个页面（最多 {max} 个）", { used: me.pages.used, max: me.pages.max })}</> : null}
        {me.designs ? <> · {tr("今天还能让 AI 设计 {left} 次", { left: Math.max(0, me.designs.max - me.designs.used) })}</> : null}
        {" · "}{tr("今天还能检查 {left} 次（每天 {daily} 次）", { left, daily: me.daily })}</p>
      <div className="gt-actions">
        {me.checkout ? <a className="k-btn primary" href={me.checkout} target="_blank" rel="noopener noreferrer">{tr("升级到 Pro")}</a> : null}
        <button className="k-btn" aria-expanded={open} aria-controls={ids.keys} onClick={() => setOpen(!open)}>{tr("API key 和接入")}</button>
        <button className="k-btn" aria-expanded={safe} aria-controls={ids.safe} onClick={() => setSafe(!safe)}>{tr("账号和安全")}</button>
        <button className="k-btn" onClick={signOut}>{tr("退出登录")}</button>
      </div>
      {stuck ? <p className="gt-err" role="alert">{tr("还没有退出登录：{why}", { why: stuck })}</p> : null}
      <div id={ids.safe} hidden={!safe} className="gt-keys gt-safe">{safe ? <Safety onChange={onChange} /> : null}</div>
      <div id={ids.keys} hidden={!open} className="gt-keys">
        <p className="gt-muted">{tr("在支持 MCP 的工具里添加自定义 MCP 服务器：地址填")}{" "}<code>{mcp}</code>{tr("，认证方式选 Bearer token，填下面创建的 key。CI 和部署检查用")}{" "}<code>POST /api/v1/check-page</code>{tr("，同一个 key。和网页共用每天的次数。")}</p>
        {fresh ? (
          <div className="gt-fresh" role="alert">
            <p>{tr("新的 key 只显示这一次，现在复制保存：")}</p>
            <code>{fresh}</code>
            <div className="gt-actions">
              <button className="k-btn primary" onClick={() => navigator.clipboard?.writeText(fresh)}>{tr("复制")}</button>
              <button className="k-btn" onClick={() => setFresh(null)}>{tr("已经保存了")}</button>
            </div>
          </div>
        ) : null}
        {me.keys.length ? (
          <ul>{me.keys.map((k) => (
            <li key={k.id}><code>{k.prefix}…</code> {k.name || tr("未命名")} <span className="gt-muted">· {k.last_used_at ? tr("最后使用 {date}", { date: k.last_used_at.slice(0, 10) }) : tr("还没用过")}</span>{" "}
              <button className="k-btn" aria-label={tr("删除 key {prefix}", { prefix: k.prefix })} onClick={() => remove(k.id)}>{tr("删除")}</button></li>
          ))}</ul>
        ) : <p className="gt-muted">{tr("还没有 key。")}</p>}
        <div className="gt-row gt-inline">
          <label htmlFor={ids.name}>{tr("新 key 的名字")}</label>
          <input id={ids.name} value={name} maxLength={40} placeholder={tr("例如：Lovable")} onChange={(e) => setName(e.target.value)} />
          <button className="k-btn" onClick={create}>{tr("创建")}</button>
        </div>
        {err ? <p className="gt-err" role="alert">{err}</p> : null}
      </div>
    </div>
  );
}
