/**
 * 价格: free, Pro, self-hosted. Daily limits come from the server (/api/status → plans), so the page never
 * promises a number the server does not enforce. Paid plans are not on sale while pilots run: Pro shows no price and
 * no button unless the server has a checkout configured, so the page never offers something that can't be bought.
 */
import { useEffect, useState } from "react";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

type Go = (v: "gate" | "usage") => void;
type S = { plans: { free: number; pro: number } | null; checkout: boolean };

// where pilot requests go; set at build time (VITE_PILOT_EMAIL), so no address lives in the source
const PILOT = (import.meta.env.VITE_PILOT_EMAIL as string | undefined)?.trim() || "";

export function PricingView({ onGo }: { onGo: Go }) {
  const [s, setS] = useState<S>({ plans: null, checkout: false });
  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then((j) => setS({ plans: j.plans ?? null, checkout: !!j.checkout })).catch(() => {});
  }, []);
  const free = s.plans?.free ?? 5;
  const pro = s.plans?.pro ?? 100;
  return (
    <div className="lp">
      <section className="lp-hero lp-hero-s">
        <h1 tabIndex={-1}>{tr("价格")}</h1>
        <p className="lp-lead">{tr("说一句出页面、做好以后自己改：现在都免费，不限次数。做好的网站可以下载成一个文件带走。")}</p>
        <p className="lp-note">{tr("下面的额度只管“检查网页”（检查别处做的网页）每天能查多少次。价格还没有定。")}</p>
        <p>{tr("付费方案还没有开始卖。试点期间可以免费使用。")}</p>
        <p>{tr("一次检查就是开一个真浏览器跑一遍页面，大约一分钟。次数按自然日（UTC）重置，网页、MCP 和 HTTP 接口共用。")}</p>
      </section>

      <ul className="lp-price">
        <li className="lp-plan">
          <h2>{tr("免费")}</h2>
          <p className="lp-amt"><b>0</b>{" "}{tr("元")}</p>
          <ul className="lp-list">
            <li>{tr("每天 {n} 次检查", { n: free })}</li>
            <li>{tr("自动修复 HTML、修改要求")}</li>
            <li>{tr("API key 和远程 MCP")}</li>
          </ul>
          <button className="k-btn primary" onClick={() => onGo("gate")}>{tr("注册后开始")}</button>
        </li>
        <li className="lp-plan">
          <h2>Pro</h2>
          {s.checkout ? <p className="lp-amt"><b>$12</b>{" "}{tr("每月")}</p> : <p className="lp-amt"><b className="lp-amt-word">{tr("还没开始卖")}</b></p>}
          <ul className="lp-list">
            <li>{tr("每天 {n} 次检查", { n: pro })}</li>
            <li>{tr("适合每次预览部署都查一遍")}</li>
            <li>{tr("其余和免费版相同")}</li>
          </ul>
          {s.checkout ? (
            <button className="k-btn" onClick={() => onGo("gate")}>{tr("登录后在账号里升级")}</button>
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
