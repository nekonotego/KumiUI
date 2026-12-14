/**
 * 首页: the page check first. What it catches, how it plugs into the tools people already use, what it will not do.
 * The composer (生成页面) is still here, one click away.
 */
import { trIn } from "../i18n/ui";
const tr = trIn("views");

type Go = (v: "gate" | "pricing" | "usage" | "make" | "gallery") => void;

const CATCHES: { t: string; d: string }[] = [
  { t: tr("看不清、点不到"), d: tr("对比度不够、按钮太小、键盘到不了、读屏念不出名字。用 axe 和真浏览器逐项查。") },
  { t: tr("点了没反应"), d: tr("空链接、假按钮、提交后没有任何提示、弹窗关不掉。真的去点一遍。") },
  { t: tr("手机上坏掉"), d: tr("横向滚动、文字溢出、固定栏挡住内容。按手机宽度重新排一遍再看。") },
  { t: tr("一眼像 AI 做的"), d: tr("装饰性渐变、emoji 标题、空洞的营销腔、千篇一律的三栏卡片。") },
];

const PLUGS: { t: string; d: string }[] = [
  { t: tr("网页上直接查"), d: tr("贴网址或上传 HTML，几十秒出结果，附带一段能直接贴回 AI 建站工具的修改要求。") },
  { t: tr("在建站工具里调用"), d: tr("Lovable、Replit、Bolt、Cursor、Claude Code 都能加远程 MCP，对话里说一句就查。") },
  { t: tr("接进部署流程"), d: tr("每次预览部署后用 HTTP 接口检查，有错误就让 CI 失败，结果写进 PR。") },
];

export function Landing({ onGo }: { onGo: Go }) {
  return (
    <div className="lp">
      <section className="lp-hero">
        <h1>{tr("AI 做的页面，上线前先过一遍。")}</h1>
        <p>
          {tr("组UI 用真浏览器打开你的页面，点按钮、填表单、缩到手机宽度，把看不清、点不到、像 AI 做的地方列出来。能自动改的直接改，改不了的写成一段修改要求，贴回你用的建站工具。")}
        </p>
        <div className="lp-cta">
          <button className="k-btn primary lp-big" onClick={() => onGo("gate")}>{tr("检查一个页面")}</button>
          <button className="k-btn lp-big" onClick={() => onGo("usage")}>{tr("接到我的工具里")}</button>
        </div>
        <p className="lp-small">{tr("免费账号每天 5 次。代码开源（MIT），也可以自己部署。")}</p>
      </section>

      <section className="lp-sec" aria-labelledby="lp-catch">
        <h2 id="lp-catch">{tr("查什么")}</h2>
        <ul className="lp-grid">
          {CATCHES.map((c) => (
            <li key={c.t} className="lp-card">
              <b>{c.t}</b>
              <span>{c.d}</span>
            </li>
          ))}
        </ul>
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
          <li>{tr("不替你判断设计好不好看。它只查有没有明显的错。")}</li>
          <li>{tr("不读取你页面里的文字去喂模型。修改要求只由检查结果生成。")}</li>
          <li>{tr("不检查需要登录的页面，也不检查内网地址。")}</li>
          <li>{tr("不保存你上传的页面。检查完就丢掉，只留下次数统计。")}</li>
        </ul>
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
