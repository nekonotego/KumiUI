/**
 * 首页: the same story as the product site (site/index.html): a pre-launch check for web studios and freelancers,
 * free while pilots run. What it finds, how it plugs into the tools people already use, what it will not do.
 * The composer (生成页面) is still here, one click away, as a secondary tool.
 */
import { trIn } from "../i18n/ui";
const tr = trIn("views");

type Go = (v: "gate" | "pricing" | "usage" | "make" | "gallery") => void;

/** the same four areas as the product site's "What a check finds" */
const FINDS: { t: string; d: string }[] = [
  { t: tr("无障碍（WCAG 2.2 A/AA）"), d: tr("对比度不够的文字、没有替代文字的图片、没有名字的表单和按钮、看不见或被遮住的键盘焦点。") },
  { t: tr("手机和排版"), d: tr("390 和 820 像素宽度下的横向滚动、太小的字、挤在一起的点按区域、太长读不完的行。") },
  { t: tr("上线前是否做完"), d: tr("打不开的图片、默认的页面标题、example.com 或 555 电话这类占位联系方式、Lorem ipsum、点了哪儿也不去的链接。") },
  { t: tr("键盘和菜单"), d: tr("用键盘打不开、关不掉的菜单和弹窗，丢失或被困住的焦点，没有悬停和焦点状态的控件。") },
];

const PLUGS: { t: string; d: string }[] = [
  { t: tr("网页上直接查"), d: tr("贴网址或上传 HTML，几十秒出结果，附带一段能直接贴回 AI 建站工具的修改要求。") },
  { t: tr("在建站工具里调用"), d: tr("Lovable、Replit、Bolt、Cursor、Claude Code 都能加远程 MCP，对话里说一句就查。") },
  { t: tr("接进部署流程"), d: tr("每次预览部署后用 HTTP 接口检查，有错误就让 CI 失败，结果写进 PR。") },
];

const PILOT_MAIL = "mailto:nekonotego@gmail.com?subject=KumiUI%20pilot";

export function Landing({ onGo }: { onGo: Go }) {
  return (
    <div className="lp">
      <section className="lp-hero">
        <h1 tabIndex={-1}>{tr("上线前，先把客户会发现的问题找出来。")}</h1>
        <p>
          {tr("给网页工作室和自由职业者的上线前检查。KumiUI 用真浏览器、按手机、平板和电脑三种宽度打开你列出的每个页面，把坏掉的、看不清的、没做完的地方列出来，并把测出来的错误和需要人看一眼的地方分开。你会得到一份可以发给客户的报告，和一段可以贴回你用的 AI 建站工具的修改清单。")}
        </p>
        <div className="lp-cta">
          <button className="k-btn primary lp-big" onClick={() => onGo("gate")}>{tr("检查一个页面")}</button>
          <button className="k-btn lp-big" onClick={() => onGo("usage")}>{tr("接到我的工具里")}</button>
        </div>
        <p className="lp-small">{tr("试点期间免费。代码开源（MIT），也可以自己部署。")}</p>
      </section>

      <section className="lp-sec" aria-labelledby="lp-catch">
        <h2 id="lp-catch">{tr("查什么")}</h2>
        <dl className="lp-finds">
          {FINDS.map((c) => (
            <div key={c.t}>
              <dt>{c.t}</dt>
              <dd>{c.d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="lp-sec" aria-labelledby="lp-plug">
        <h2 id="lp-plug">{tr("三种用法，共用一个账号")}</h2>
        <ol className="lp-steps">
          {PLUGS.map((c) => (
            <li key={c.t}>
              <b>{c.t}</b>
              <span>{c.d}</span>
            </li>
          ))}
        </ol>
        <button className="k-btn" onClick={() => onGo("usage")}>{tr("看具体怎么接")}</button>
      </section>

      <section className="lp-sec" aria-labelledby="lp-not">
        <h2 id="lp-not">{tr("不做什么")}</h2>
        <ul className="lp-list">
          <li>{tr("它能发现很多常见问题，但不是全部；没有问题的报告不是 WCAG 或 ADA 的合规证明。")}</li>
          <li>{tr("不替你判断设计好不好看。它只查有没有明显的错。")}</li>
          <li>{tr("不读取你页面里的文字去喂模型。修改要求只由检查结果生成。")}</li>
          <li>{tr("不检查需要登录的页面，也不检查内网地址。")}</li>
          <li>{tr("不保存你上传的页面。检查完就丢掉，只留下次数统计。")}</li>
        </ul>
      </section>

      <section className="lp-sec" aria-labelledby="lp-pilot">
        <h2 id="lp-pilot">{tr("给网页工作室的免费试点")}</h2>
        <p>{tr("我们在找每个月都会上线客户网站的工作室和自由职业者。发来 3 个最近的网站，每个都会得到一份报告；我们请你花 20 分钟，说说哪些有用、哪些不对。试点期间 KumiUI 免费。")}</p>
        <div className="lp-cta">
          <a className="k-btn" href={PILOT_MAIL}>{tr("用邮件申请试点")}</a>
          <button className="k-btn" onClick={() => onGo("pricing")}>{tr("价格")}</button>
        </div>
      </section>

      <section className="lp-sec lp-alt" aria-labelledby="lp-make">
        <h2 id="lp-make">{tr("还想从头做一页？")}</h2>
        <p>{tr("组UI 也带一套组件库和页面组装器：说出要什么页面，按规则用真实数据拼出来，再交给同一套检查。")}</p>
        <div className="lp-cta">
          <button className="k-btn" onClick={() => onGo("make")}>{tr("生成页面")}</button>
          <button className="k-btn" onClick={() => onGo("gallery")}>{tr("看组件")}</button>
        </div>
      </section>
    </div>
  );
}
