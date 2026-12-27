// The two pages a person sees when an assistant (Claude, ChatGPT, any MCP client) asks to use their KumiUI account:
// sign in, then say yes or no. The server sends the browser here (server/auth.ts: OAUTH_SIGN_IN, OAUTH_CONSENT) with
// the assistant's request in the address, signed; these pages hand that back unchanged and go where the server says.
import { useEffect, useState } from "react";
import { trIn } from "../i18n/ui";
import { forAccount } from "../lib/api";
import { Asking, SignIn, useAccount } from "./AccountPanel";

const tr = trIn("views");

export type OAuthStep = "sign-in" | "consent";
/** which of the two pages this address is, or null for the app itself */
export const oauthStep = (): OAuthStep | null => {
  if (!new URLSearchParams(location.search).get("client_id")) return null;
  const p = location.pathname.replace(/\/+$/, "");
  return p.endsWith("/sign-in") ? "sign-in" : p.endsWith("/consent") ? "consent" : null;
};

// for the account this page shows: if somebody else has signed in meanwhile nothing is given, and `moved` says who is in
const send = async (path: string, body: unknown): Promise<{ url?: string; moved?: string }> => {
  const r = await forAccount("/api/auth/oauth2/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return r.ok ? j : j.need === "account" ? { moved: j.error } : {};
};

export function OAuthGate({ step }: { step: OAuthStep }) {
  const acct = useAccount();
  const q = new URLSearchParams(location.search), query = location.search.slice(1);
  // where the person lands afterwards: said plainly, because that address is who really gets the access
  // the host for an https address; scheme and host for anything else, so that "evil-app://claude.ai" is not read as claude.ai
  const backTo = (() => { try { const u = new URL(q.get("redirect_uri") ?? ""); return u.protocol === "https:" ? u.host : `${u.protocol}//${u.host}`; } catch { return ""; } })();
  const scopes = (q.get("scope") ?? "").split(/\s+/);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [moved, setMoved] = useState("");
  useEffect(() => { document.title = tr("让助手使用你的 KumiUI 账号"); }, []);
  // the name the assistant registered under is its own claim: shown, but beside the address above, never instead of it
  useEffect(() => {
    const id = q.get("client_id") ?? "";
    const named = (j: { client_name?: unknown } | null) => (typeof j?.client_name === "string" && j.client_name ? j.client_name.slice(0, 40) : "");
    // before sign-in the server answers only for the request in this address; after it, for any client by id
    void fetch("/api/auth/oauth2/public-client-prelogin", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_id: id, oauth_query: query }) })
      .then((r) => (r.ok ? r.json() : fetch("/api/auth/oauth2/public-client?client_id=" + encodeURIComponent(id), { credentials: "same-origin" }).then((x) => (x.ok ? x.json() : null))))
      .then((j) => setName(named(j))).catch(() => {});
  }, [acct.me]);
  const go = async (path: string, body: Record<string, unknown>) => {
    setBusy(true); setFailed(false); setMoved("");
    const { url, moved: who } = await send(path, { ...body, oauth_query: query });
    if (url) location.href = url; else { setBusy(false); setMoved(who ?? ""); setFailed(!who); }
  };
  // signed in on the sign-in page: the server says where the walk goes on (the yes-or-no page, or straight back)
  useEffect(() => { if (step === "sign-in" && acct.me && !busy && !failed) void go("continue", { postLogin: true }); }, [step, acct.me]);
  const who = name || tr("一个助手");
  return (
    <main className="gt og" id="main">
      <p className="og-brand">KumiUI</p>
      <h1>{tr("{who} 想用你的 KumiUI 账号", { who })}</h1>
      {backTo ? <p className="og-to">{tr("同意以后，你会被带回 {host}。不认识这个地址就不要同意。", { host: backTo })}</p> : null}
      {!acct.loaded ? <Asking unread={acct.unread} again={() => void acct.reload()} />
        : !acct.on ? <p className="gt-err" role="alert">{tr("这个站点没有开账号功能，没法登录。")}</p>
        : !acct.me ? <SignIn github={acct.github} mail={acct.mail} onDone={() => void acct.reload()} why="assistant" />
        : step === "sign-in" ? <p className="gt-muted" role="status">{failed ? tr("这一步没有走通。请回到助手那里重新连接一次。") : tr("已登录，正在继续…")}</p>
        : (
          <section className="gt-form og-ask" aria-labelledby="og-what">
            <h2 id="og-what">{tr("同意的话，它可以")}</h2>
            <ul>
              <li>{tr("用真浏览器检查网页、修网页的 HTML。每检查一次，算你今天的一次（今天已用 {used} / {daily}）。", { used: acct.me.usedToday, daily: acct.me.daily })}</li>
              {scopes.includes("email") || scopes.includes("profile") ? <li>{tr("知道这个账号的名字和邮箱。")}</li> : null}
            </ul>
            <h2>{tr("它不能")}</h2>
            <ul>
              <li>{tr("看或改你存在“我的页面”里的页面。")}</li>
              <li>{tr("改你的密码、套餐，或者替你创建 API key。")}</li>
            </ul>
            <p className="gt-muted">{tr("当前账号：{email}", { email: acct.me.user.email })}</p>
            {moved ? <p className="gt-err" role="alert">{moved}</p> : null}
            {failed ? <p className="gt-err" role="alert">{tr("这一步没有走通。请回到助手那里重新连接一次。")}</p> : null}
            <div className="og-actions">
              <button type="button" className="k-btn" disabled={busy} onClick={() => void go("consent", { accept: false })}>{tr("不同意")}</button>
              <button type="button" className="k-btn" disabled={busy} onClick={() => void go("consent", { accept: true })}>{tr("同意")}</button>
            </div>
          </section>
        )}
    </main>
  );
}
