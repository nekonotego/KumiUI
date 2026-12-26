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
import { useEffect, useState } from "react";
import { trIn } from "../i18n/ui";
import { askStatus } from "../lib/api";
const tr = trIn("views");

type Go = (v: "home" | "projects" | "gate" | "usage") => void;
type Pair = { free: number; pro: number };
type S = { plans: Pair | null; pages: Pair | null; designs: Pair | null; inbox: boolean; accounts: boolean; checkout: boolean };

// where pilot requests go; set at build time (VITE_PILOT_EMAIL), so no address lives in the source
const PILOT = (import.meta.env.VITE_PILOT_EMAIL as string | undefined)?.trim() || "";

export function PricingView({ onGo }: { onGo: Go }) {
  const [s, setS] = useState<S>({ plans: null, pages: null, designs: null, inbox: false, accounts: false, checkout: false });
  useEffect(() => {
    void askStatus().then((j) => { if (j && typeof j === "object") setS({ plans: j.plans ?? null, pages: j.limits?.pages ?? null, designs: j.limits?.designs ?? null, inbox: !!j.inbox, accounts: !!j.accounts, checkout: !!j.checkout }); });
  }, []);
  return (
    <div className="lp">
      <section className="lp-hero lp-hero-s">
        <h1 tabIndex={-1}>{tr("价格")}</h1>
        <p className="lp-lead">{tr("说一句出页面、自己改、下载带走：这些在你的浏览器里完成，不用注册，不限次数，不收钱。")}</p>
        <p className="lp-note">{tr("要我们的服务器每次替你做的事才有次数：存页面、AI 设计、检查别处做的网页。次数不够用的，多半是拿它给客户干活的人，付费方案是给他们的。价格还没有定，现在不卖。")}</p>
      </section>

      <ul className="lp-price">
        <li className="lp-plan">
          <h2>{tr("不用注册")}</h2>
          <p className="lp-amt"><b>0</b>{" "}{tr("元")}</p>
          <ul className="lp-list">
            <li>{tr("说一句出页面，自己加块、改字、换风格，不限次数")}</li>
            <li>{tr("下载成一个网页文件，放到哪里都能打开")}</li>
            <li>{tr("给开发者：下载 React 代码")}</li>
          </ul>
          <button className="k-btn primary" onClick={() => onGo("home")}>{tr("开始做一个页面")}</button>
        </li>
        <li className="lp-plan">
          <h2>{tr("免费账号")}</h2>
          <p className="lp-amt"><b>0</b>{" "}{tr("元")}</p>
          <ul className="lp-list">
            {s.pages ? <li>{tr("存 {n} 个页面，换一台电脑也能接着改", { n: s.pages.free })}</li> : null}
            {s.designs ? <li>{tr("AI 来设计你的网站，每天 {n} 次", { n: s.designs.free })}</li> : null}
            {s.plans ? <li>{tr("检查别处做的网页，每天 {n} 次", { n: s.plans.free })}</li> : null}
            <li>{tr("自动修复 HTML、修改要求")}</li>
            {s.inbox ? <li>{tr("表单收件箱：访客在你的网页上填的内容存到账号里")}</li> : null}
            <li>{tr("API key 和远程 MCP")}</li>
          </ul>
          <button className="k-btn" onClick={() => onGo(s.accounts ? "projects" : "gate")}>{s.accounts ? tr("注册或登录") : tr("去检查网页")}</button>
        </li>
        <li className="lp-plan">
          <h2>Pro</h2>
          {s.checkout ? <p className="lp-amt"><b>$12</b>{" "}{tr("每月")}</p> : <p className="lp-amt"><b className="lp-amt-word">{tr("还没开始卖")}</b></p>}
          <ul className="lp-list">
            {s.pages ? <li>{tr("存 {n} 个页面：给客户做的站都放得下", { n: s.pages.pro })}</li> : null}
            {s.designs ? <li>{tr("AI 设计每天 {n} 次", { n: s.designs.pro })}</li> : null}
            {s.plans ? <li>{tr("每天 {n} 次检查", { n: s.plans.pro })}</li> : null}
            <li>{tr("适合每次预览部署都查一遍")}</li>
            <li>{tr("其余和免费版相同")}</li>
          </ul>
          {s.checkout ? (
            <button className="k-btn" onClick={() => onGo(s.accounts ? "projects" : "gate")}>{tr("登录后在账号里升级")}</button>
          ) : (
            <>
              <p className="lp-small">{tr("付费方案还没有开始卖。试点期间免费；需要更多次数，可以申请试点，或者自己部署。")}</p>
              {PILOT ? <a className="k-btn" href={`mailto:${PILOT}?subject=${encodeURIComponent("KumiUI pilot")}`}>{tr("写邮件申请试点")}</a> : null}
            </>
          )}
        </li>
        <li className="lp-plan">
          <h2>{tr("自己部署")}</h2>
          <p className="lp-amt"><b>MIT</b>{" "}{tr("开源")}</p>
          <ul className="lp-list">
            <li>{tr("不限次数，数据留在自己那里")}</li>
          </ul>
          <details className="lp-more"><summary>{tr("需要什么、要花多少")}</summary>
            <ul className="lp-list">
              <li>{tr("本机：Node 加一个 Chrome")}</li>
              <li>{tr("Cloudflare：Workers 付费版每月 $5，含 10 小时浏览器")}</li>
            </ul>
          </details>
          <a className="k-btn" href="https://github.com/nekonotego/KumiUI" target="_blank" rel="noopener noreferrer">{tr("看源码")}</a>
        </li>
      </ul>

      <section className="lp-sec" aria-labelledby="pr-q">
        <h2 id="pr-q">{tr("常见问题")}</h2>
        <dl className="lp-faq">
          <dt>{tr("为什么做页面不收钱？")}</dt>
          <dd>{tr("它在你的浏览器里运行，不占我们的服务器。我们也不托管网站：下载的文件是你的，放在哪里由你定。")}</dd>
          <dt>{tr("下载的网站放在哪里？")}</dt>
          <dd>{tr("任何能放一个网页文件的地方。下载按钮旁边写着最省事的几种做法。")}</dd>
          <dt>{tr("一次检查是什么？")}</dt>
          <dd>{tr("一次检查就是开一个真浏览器跑一遍页面，大约一分钟。次数按自然日（UTC）重置，网页、MCP 和 HTTP 接口共用。")}</dd>
          <dt>{tr("次数用完会怎样？")}</dt>
          <dd>{tr("当天不能再检查，第二天自动恢复。不会自动扣费。")}</dd>
          <dt>{tr("MCP 的握手算不算次数？")}</dt>
          <dd>{tr("不算。只有真正跑一次检查或修复才算一次。")}</dd>
          <dt>{tr("上传的页面会被保存吗？")}</dt>
          <dd>{tr("不会。检查在隔离的浏览器里跑，结束就关掉，只记录次数。")}</dd>
          <dt>{tr("自己部署要多少钱？")}</dt>
          <dd>{tr("本机免费。放在 Cloudflare 上，一次检查的浏览器费用大约 0.15 美分。")}</dd>
        </dl>
        <button className="k-btn" onClick={() => onGo("usage")}>{tr("怎么接入")}</button>
      </section>
    </div>
  );
}
