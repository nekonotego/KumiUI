/**
 * 运营：the operator's back office for a running KumiUI service — how many accounts, how many checks a day, and
 * moving an account between plans. It reads only /api/admin/*, which sits behind the access guard like every
 * route outside the signed-in user's own (server/app.ts). With no server (the static build, a demo copy) it says
 * so instead of falling back to the browser, because there is nothing in a browser to run.
 */
import { useEffect, useState } from "react";
import { askToken, authHeaders, noAnswer, silent } from "../lib/api";
import { trIn } from "../i18n/ui";
import { deviceName, eventText, whenText, type AccountEvent } from "./AccountPanel";
const tr = trIn("views");

type Day = { day: string; calls: number; who: number };
type Stats = { accounts: { users: number; verified: number; pro: number; keys: number; keepers: number; pages: number }; checksByDay: Day[]; designsByDay: Day[]; signupsByDay: { day: string; n: number }[];
  plans: Record<string, number>; limits: { pages: Record<string, number>; designs: Record<string, number> }; mail: boolean; model: boolean };
type Account = { email: string; name: string; since: string; verified: boolean; plan: string; operator: boolean; pages: number; devices: number; seen: string | null; keys: number; assistants: number; checks: number; designs: number };
type Accounts = { total: number; accounts: Account[] };
type State = { kind: "loading" } | { kind: "none" } | { kind: "off" } | { kind: "token" } | { kind: "error"; msg: string } | { kind: "ok"; s: Stats };

/** null: there is no server here. A server that could not be reached is an answer with that as its error. */
async function call(path: string, body?: unknown): Promise<{ status: number; json: any } | null> {
  const r = await fetch(path, { method: body ? "POST" : "GET", headers: authHeaders(), body: body ? JSON.stringify(body) : undefined }).catch(() => Response.error());
  if (!(r.headers.get("content-type") ?? "").includes("json")) return silent(r.status) ? { status: r.status, json: { error: noAnswer(r.status) } } : null; // a static host answers with the page itself
  return { status: r.status, json: await r.json().catch(() => ({})) };
}

export function OperatorView({ onToken }: { onToken?: () => void }) {
  const [st, setSt] = useState<State>({ kind: "loading" });
  const [email, setEmail] = useState(""), [plan, setPlan] = useState("pro"), [note, setNote] = useState(""), [said, setSaid] = useState("");
  const [list, setList] = useState<Accounts | null>(null), [q, setQ] = useState(""), [asked, setAsked] = useState("");
  const [events, setEvents] = useState<AccountEvent[] | null>(null);
  const [log, setLog] = useState<{ at: string; actor: string; action: "plan-changed" | "account-deleted"; target: string; detail: string; n: number }[] | null>(null);

  const loadAccounts = async (find: string) => {
    const r = await call("/api/admin/accounts" + (find ? `?q=${encodeURIComponent(find)}` : ""));
    setList(r?.status === 200 ? r.json as Accounts : null); setAsked(find);
    const e = await call("/api/admin/events" + (find ? `?q=${encodeURIComponent(find)}` : ""));
    setEvents(e?.status === 200 ? e.json.events as AccountEvent[] : null);
    const l = await call("/api/admin/log" + (find ? `?q=${encodeURIComponent(find)}` : ""));
    setLog(l?.status === 200 ? l.json.log : null);
  };
  const load = async () => {
    setSt({ kind: "loading" });
    const r = await call("/api/admin/stats");
    if (!r) return setSt({ kind: "none" });
    if (r.status === 401) return setSt({ kind: "token" });
    if (r.status === 400) return setSt({ kind: "off" });
    if (r.status !== 200 || r.json.error) return setSt({ kind: "error", msg: String(r.json.error ?? `HTTP ${r.status}`) });
    setSt({ kind: "ok", s: r.json as Stats });
    void loadAccounts("");
  };
  useEffect(() => { void load(); }, []);
  const setAccountPlan = async (e: React.FormEvent) => {
    e.preventDefault(); setSaid("");
    const r = await call("/api/admin/plan", { email: email.trim(), plan, note });
    setSaid(!r ? tr("没有连上服务器。") : r.json.ok ? tr("已把 {email} 改成 {plan}。", { email: email.trim(), plan }) : String(r.json.error ?? `HTTP ${r.status}`));
    if (r?.json.ok) void load();
  };

  return (
    <div className="op">
      <p className="pg-note">{tr("运营后台：给运行这个 KumiUI 服务的人看。从注册到存下页面有多少人、每天的 AI 设计和检查次数、改账号的方案。普通使用者看不到这里的数据：服务器只让标成运营者的账号、带访问口令的请求或本机的请求进来。")}</p>
      {st.kind === "loading" ? <p role="status">{tr("正在读取…")}</p> : null}
      {st.kind === "none" ? (
        <div className="op-box" role="status">
          <p>{tr("这里没有连上 KumiUI 服务器（例如在 Claude 上打开的演示版，或只放了静态文件的网站）。")}</p>
          <p>{tr("在自己的电脑上运行 npm run server，再从 http://localhost:8787 打开；放到 Cloudflare 上的版本也一样能用。")}</p>
        </div>
      ) : null}
      {st.kind === "off" ? <div className="op-box" role="status"><p>{tr("服务器的账号功能没有打开。在 .env 里设 KUMI_ACCOUNTS=1，重启后这里才有数据。")}</p></div> : null}
      {st.kind === "token" ? (
        <div className="op-box" role="status">
          <p>{tr("这里只给运营者看：用标成运营者的账号登录，或者输入这台服务器的访问口令（KUMI_ACCESS_TOKEN）。")}</p>
          <button type="button" className="k-btn" onClick={() => { if (askToken()) { onToken?.(); void load(); } }}>{tr("输入口令")}</button>
        </div>
      ) : null}
      {st.kind === "error" ? <div className="op-box"><p role="alert">{st.msg}</p><button type="button" className="k-btn" onClick={() => void load()}>{tr("再读一次")}</button></div> : null}
      {st.kind === "ok" ? (<>
        <dl className="op-stats">
          <div><dt>{tr("账号")}</dt><dd className="num">{st.s.accounts.users}</dd></div>
          <div><dt>{tr("存了页面的账号")}</dt><dd className="num">{st.s.accounts.keepers}</dd></div>
          <div><dt>{tr("存着的页面")}</dt><dd className="num">{st.s.accounts.pages}</dd></div>
          <div><dt>{tr("邮箱已确认")}</dt><dd className="num">{st.s.accounts.verified}</dd></div>
          <div><dt>{tr("付费方案")}</dt><dd className="num">{st.s.accounts.pro}</dd></div>
          <div><dt>{tr("API 密钥")}</dt><dd className="num">{st.s.accounts.keys}</dd></div>
        </dl>
        <p className="pg-note">{st.s.mail ? tr("确认邮件：会真的发出去。") : tr("确认邮件：没有配置发信，只写进服务器日志。")} {tr("每天的检查上限：{list}", { list: Object.entries(st.s.plans).map(([k, v]) => `${k} ${v}`).join(" / ") })}
          {" "}{tr("能存的页面：{list}", { list: Object.entries(st.s.limits.pages).map(([k, v]) => `${k} ${v}`).join(" / ") })}
          {" "}{st.s.model ? tr("每天的 AI 设计：{list}", { list: Object.entries(st.s.limits.designs).map(([k, v]) => `${k} ${v}`).join(" / ") }) : tr("AI 设计：服务器没有接模型，访客得到的是规则配的页面。")}</p>
        <p className="pg-note">{tr("没登录的人在浏览器里做页面和下载，服务器看不到，也不计数；这里从注册开始算。来了多少人，看 Cloudflare 控制台的访问统计。")}</p>
        <h2 className="op-h">{tr("账号")}</h2>
        <form className="op-find" role="search" onSubmit={(e) => { e.preventDefault(); void loadAccounts(q.trim()); }}>
          <label>{tr("按邮箱找")}<input type="search" value={q} maxLength={120} onChange={(e) => setQ(e.target.value)} /></label>
          <button className="k-btn">{tr("找")}</button>
          {asked ? <button type="button" className="k-btn" onClick={() => { setQ(""); void loadAccounts(""); }}>{tr("看全部")}</button> : null}
        </form>
        {list ? (<>
          <p className="pg-note" role="status">{asked ? tr("邮箱里有“{q}”的账号：{n} 个（一共 {total} 个）。", { q: asked, n: list.accounts.length, total: list.total })
            : list.accounts.length < list.total ? tr("最新注册的 {n} 个，一共 {total} 个。更早的用邮箱找。", { n: list.accounts.length, total: list.total }) : tr("一共 {total} 个，新注册的在前。", { total: list.total })}</p>
          {list.accounts.length ? (
            <div className="op-scroll op-accounts" tabIndex={0} role="region" aria-label={tr("账号列表")}>
              <table className="op-table">
                <thead><tr><th scope="col">{tr("邮箱")}</th><th scope="col">{tr("注册日期")}</th><th scope="col">{tr("方案")}</th><th scope="col">{tr("存的页面")}</th><th scope="col">{tr("登录着的设备")}</th><th scope="col">{tr("最近来过")}</th>
                  <th scope="col">{tr("今天的检查")}</th><th scope="col">{tr("今天的 AI 设计")}</th><th scope="col">{tr("API 密钥")}</th><th scope="col">{tr("接进来的助手")}</th></tr></thead>
                <tbody>{list.accounts.map((a) => (
                  <tr key={a.email}><th scope="row">{a.email}{a.operator ? <> · {tr("运营者")}</> : null}{a.verified ? null : <span className="op-dim"> · {tr("邮箱没确认")}</span>}</th>
                    <td className="num">{a.since.slice(0, 10)}</td><td>{a.plan}</td><td className="num">{a.pages}</td><td className="num">{a.devices}</td>
                    <td className="num">{a.seen ? a.seen.slice(0, 10) : <span className="op-dim">{tr("都退出了")}</span>}</td>
                    <td className="num">{a.checks}</td><td className="num">{a.designs}</td><td className="num">{a.keys}</td><td className="num">{a.assistants}</td></tr>
                ))}</tbody>
              </table>
            </div>
          ) : null}
        </>) : <p role="status">{tr("正在读取…")}</p>}
        <h2 className="op-h">{tr("登录记录")}</h2>
        <p className="pg-note">{asked ? tr("邮箱里有“{q}”的账号最近的 100 条：注册、登录、密码不对、退出、改密码。", { q: asked }) : tr("所有账号最近的 100 条：注册、登录、密码不对、退出、改密码。每个账号留最新的 200 条，删号时一起删。")}</p>
        {events?.length ? (
          <div className="op-scroll op-events" tabIndex={0} role="region" aria-label={tr("登录记录")}>
            <table className="op-table">
              <thead><tr><th scope="col">{tr("时间")}</th><th scope="col">{tr("邮箱")}</th><th scope="col">{tr("发生了什么")}</th><th scope="col">{tr("设备")}</th><th scope="col">{tr("来源地址")}</th></tr></thead>
              <tbody>{events.map((e, i) => (
                <tr key={`${e.at}-${i}`}><td className="num">{whenText(e.at)}</td><th scope="row">{e.email}</th><td>{e.kind === "signin-failed" ? <strong>{eventText(e)}</strong> : eventText(e)}</td><td>{e.agent || e.ip ? deviceName(e.agent) : ""}</td><td className="num">{e.ip}</td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : events ? <p>{tr("还没有记录。")}</p> : null}
        <h2 className="op-h">{tr("操作记录")}</h2>
        <p className="pg-note">{tr("在后台做过的事和谁做的，以及自己删除的账号（一天一条，只记个数）。这里是最近的 100 条。账号删除以后，它的邮箱会从这里的记录里拿掉，那一条本身留着；你写的备注原样留着。")}</p>
        {log?.length ? (
          <div className="op-scroll op-log" tabIndex={0} role="region" aria-label={tr("操作记录")}>
            <table className="op-table">
              <thead><tr><th scope="col">{tr("时间")}</th><th scope="col">{tr("谁做的")}</th><th scope="col">{tr("做了什么")}</th><th scope="col">{tr("对哪个账号")}</th><th scope="col">{tr("细节")}</th></tr></thead>
              <tbody>{log.map((x, i) => (
                <tr key={`${x.at}-${i}`}><td className="num">{whenText(x.at)}</td>
                  <th scope="row">{x.action === "account-deleted" ? tr("账号自己") : x.actor === "access token" ? tr("带访问口令的人") : x.actor === "this machine" ? tr("本机上的人") : x.actor || <span className="op-dim">{tr("已删除的账号")}</span>}</th>
                  <td>{x.action === "plan-changed" ? tr("改了方案") : x.n > 1 ? tr("删除了账号，这一天 {n} 个", { n: x.n }) : tr("删除了账号")}</td>
                  <td>{x.target || <span className="op-dim">{x.action === "account-deleted" ? tr("不留邮箱") : tr("已删除的账号")}</span>}</td><td>{x.detail}</td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : log ? <p>{tr("还没有记录。")}</p> : null}
        <h2 className="op-h">{tr("最近 14 天")}</h2>
        {st.s.signupsByDay.length || st.s.designsByDay.length ? (
          <table className="op-table">
            <thead><tr><th scope="col">{tr("日期")}</th><th scope="col">{tr("新注册")}</th><th scope="col">{tr("AI 设计次数")}</th><th scope="col">{tr("用的账号数")}</th></tr></thead>
            <tbody>{[...new Set([...st.s.signupsByDay.map((d) => d.day), ...st.s.designsByDay.map((d) => d.day)])].sort().reverse().map((day) => {
              const d = st.s.designsByDay.find((x) => x.day === day);
              return <tr key={day}><td className="num">{day}</td><td className="num">{st.s.signupsByDay.find((x) => x.day === day)?.n ?? 0}</td><td className="num">{d?.calls ?? 0}</td><td className="num">{d?.who ?? 0}</td></tr>;
            })}</tbody>
          </table>
        ) : <p>{tr("最近 14 天还没有人注册。")}</p>}
        <h2 className="op-h">{tr("最近 14 天的检查")}</h2>
        {st.s.checksByDay.length ? (
          <table className="op-table">
            <thead><tr><th scope="col">{tr("日期")}</th><th scope="col">{tr("检查次数")}</th><th scope="col">{tr("用的账号数")}</th></tr></thead>
            <tbody>{st.s.checksByDay.map((d) => <tr key={d.day}><td className="num">{d.day}</td><td className="num">{d.calls}</td><td className="num">{d.who}</td></tr>)}</tbody>
          </table>
        ) : <p>{tr("最近 14 天还没有人用账号检查过网页。")}</p>}
      </>) : null}
      {st.kind === "ok" ? (
        <form className="op-form" onSubmit={setAccountPlan}>
          <h2 className="op-h">{tr("改一个账号的方案")}</h2>
          <label>{tr("账号邮箱")}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>{tr("方案")}<select value={plan} onChange={(e) => setPlan(e.target.value)}><option value="free">free</option><option value="pro">pro</option></select></label>
          <label>{tr("备注（只给自己看）")}<input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label>
          <button className="k-btn primary">{tr("保存")}</button>
          {said ? <p role="status">{said}</p> : null}
        </form>
      ) : null}
    </div>
  );
}
