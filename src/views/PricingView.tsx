/**
 * 价格: what costs nothing, what an account adds, Pro, self-hosted. The line between them is what the system does for
 * the person and where it runs. Making a page, changing it and taking the file away happen in the person's browser:
 * no account, no count, no charge. What the server does each time it is asked (keeping pages, having the model design
 * a site, opening a real browser to check a page) has a number a day or in all, and the number is the plan. Whoever
 * runs out is using it for work; Pro is for them.
 * Every number comes from the server (/api/status → plans, limits), so the page never promises one the server does
 * not enforce. Paid plans are not on sale while pilots run: Pro shows no price and no button unless the server has a
 * checkout configured, so the page never offers something that can't be bought.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { trIn } from "../i18n/ui";
import { askStatus } from "../lib/api";
import { useBarGround } from "../lib/barGround";
const tr = trIn("views");

type Go = (v: "home" | "projects" | "gate" | "usage") => void;
type Pair = { free: number; pro: number };
type S = { plans: Pair | null; pages: Pair | null; designs: Pair | null; inbox: boolean; accounts: boolean; checkout: boolean };

// the one place to reach us: the public repository
const REPO = "https://github.com/nekonotego/KumiUI";

export function PricingView({ onGo }: { onGo: Go }) {
  const [s, setS] = useState<S>({ plans: null, pages: null, designs: null, inbox: false, accounts: false, checkout: false });
  useEffect(() => {
    void askStatus().then((j) => { if (j && typeof j === "object") setS({ plans: j.plans ?? null, pages: j.limits?.pages ?? null, designs: j.limits?.designs ?? null, inbox: !!j.inbox, accounts: !!j.accounts, checkout: !!j.checkout }); });
  }, []);
  const top = useRef<HTMLElement>(null); useBarGround(top, "var(--room-sun)", "var(--n-900)");
  const plan = (kind: string, name: string, big: ReactNode, facts: (string | null)[], act: ReactNode) => (
    <li className={kind}>
      <h2>{name}</h2>
      <p className="pc-amt">{big}</p>
      <ul>{facts.map((x) => (x ? <li key={x}>{x}</li> : null))}</ul>
      {act}
    </li>
  );
  const account = () => onGo(s.accounts ? "projects" : "gate");
  return (
    <div className="pc">
      <section className="pc-top k-site" ref={top}><h1 tabIndex={-1}>{tr("做页面，不要钱。")}</h1></section>
      <ul className="pc-plans k-site">
        {plan("pc-free", tr("不用注册"), <><b>0</b>{tr("元")}</>, [tr("做页面、改页面、换风格，不限次数"), tr("下载成一个网页文件，放到哪里都能打开"), tr("下载 React 代码")],
          <button type="button" className="k-btn" onClick={() => onGo("home")}>{tr("开始做一个页面")}</button>)}
        {plan("pc-rose", tr("免费账号"), <><b>0</b>{tr("元")}</>, [
          s.pages && tr("存 {n} 个页面，换一台电脑也能接着改", { n: s.pages.free }),
          s.designs && tr("AI 来设计你的网站，每天 {n} 次", { n: s.designs.free }),
          s.plans && tr("检查别处做的网页，每天 {n} 次", { n: s.plans.free }),
          s.inbox ? tr("表单收件箱：访客在你的网页上填的内容存到账号里") : null,
          tr("API key 和远程 MCP")],
          <button type="button" className="k-btn" onClick={account}>{s.accounts ? tr("注册或登录") : tr("去检查网页")}</button>)}
        {plan("pc-dark", "Pro", s.checkout ? <><b>$12</b>{tr("每月")}</> : <b className="pc-word">{tr("还没开始卖")}</b>, [
          s.pages && tr("存 {n} 个页面：给客户做的站都放得下", { n: s.pages.pro }),
          s.designs && tr("AI 设计每天 {n} 次", { n: s.designs.pro }),
          s.plans && tr("每天 {n} 次检查", { n: s.plans.pro }),
          s.checkout ? null : tr("次数不够用？在 GitHub 上告诉我们。那里是公开的，不要写客人的资料")],
          s.checkout ? <button type="button" className="k-btn" onClick={account}>{tr("登录后在账号里升级")}</button>
            : <a className="k-btn" href={`${REPO}/issues`} target="_blank" rel="noopener noreferrer">{tr("到 GitHub 留言")}</a>)}
        {plan("pc-leaf", tr("自己部署"), <><b>MIT</b>{tr("开源")}</>, [tr("不限次数，数据留在自己那里"), tr("本机：Node 加一个 Chrome"), tr("Cloudflare：Workers 付费版每月 $5，含 10 小时浏览器")],
          <a className="k-btn" href={REPO} target="_blank" rel="noopener noreferrer">{tr("看源码")}</a>)}
      </ul>
      <section className="pc-faq k-site" aria-label={tr("常见问题")}>
        <dl>
          <div><dt>{tr("为什么做页面不收钱？")}</dt><dd>{tr("它在你的浏览器里运行，不占我们的服务器。要服务器替你做的事才有次数。")}</dd></div>
          <div><dt>{tr("一次检查是什么？")}</dt><dd>{tr("开一个真浏览器把页面跑一遍，大约一分钟。网页、MCP 和 HTTP 接口共用次数。")}</dd></div>
          <div><dt>{tr("次数用完会怎样？")}</dt><dd>{tr("等到第二天（UTC）自动恢复，不会扣费。")}</dd></div>
          <div><dt>{tr("上传的页面会被保存吗？")}</dt><dd>{tr("不会。检查在隔离的浏览器里跑，结束就关掉，只记录次数。")}</dd></div>
        </dl>
      </section>
    </div>
  );
}
