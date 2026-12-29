import { trIn } from "../i18n/ui";
const tr = trIn("views");
/**
 * 用法: get a key, then one of three ways in (web, remote MCP, HTTP/CI), plus running it yourself.
 * Addresses use this deployment's own origin so they can be copied as they are.
 */
type Go = (v: "gate" | "pricing") => void;

export function Code({ label, text }: { label: string; text: string }) {
  return (
    <figure className="lp-code">
      <figcaption>
        <span>{label}</span>
        <button className="k-btn" onClick={() => navigator.clipboard?.writeText(text)} aria-label={tr("复制：{label}", { label })}>{tr("复制")}</button>
      </figcaption>
      <pre tabIndex={0} role="region" aria-label={label}><code>{text}</code></pre>
    </figure>
  );
}

export function UsageView({ onGo }: { onGo: Go }) {
  const o = location.origin;
  const t = { key: tr("你的key"), preview: tr("你的预览地址"), deploy: tr("Vercel、Netlify、Cloudflare Pages 部署完成后触发"), fail: tr("error、warn 或 never"), nokey: tr("不填 key：在 GitHub 的机器上跑，免费、不限次"), folder: tr("KumiUI 所在的文件夹"), one: tr("查一个网址"), file: tr("查本地文件并自动修复") };
  const mcpJson = `{
  "mcpServers": {
    "kumiui": {
      "type": "http",
      "url": "${o}/api/v1/mcp",
      "headers": { "Authorization": "Bearer kumi_${t.key}" }
    }
  }
}`;
  const curl = `curl -s ${o}/api/v1/check-page \\
  -H "Authorization: Bearer $KUMI_KEY" \\
  -H "content-type: application/json" \\
  -d '{"url": "https://${t.preview}", "lang": "zh"}'`;
  const ci = `# .github/workflows/kumiui.yml
name: KumiUI
on: deployment_status          # ${t.deploy}
permissions: { contents: read, pull-requests: write, deployments: read }
jobs:
  check:
    if: github.event.deployment_status.state == 'success'
    runs-on: ubuntu-latest
    steps:
      - uses: nekonotego/KumiUI@main
        with:
          fail-on: error       # ${t.fail}
          # ${t.nokey}
          # key: \${{ secrets.KUMI_KEY }}
          # api: \${{ vars.KUMI_API }}
`;
  const localMcp = `{
  "mcpServers": {
    "kumiui-local": { "command": "npx", "args": ["tsx", "server/mcp.ts"], "cwd": "${t.folder}" }
  }
}`;
  const local = `git clone https://github.com/nekonotego/KumiUI
cd KumiUI && npm install
npm run check -- https://example.com      # ${t.one}
npm run check -- page.html --fix          # ${t.file}`;
  return (
    <div className="lp">
      <section className="lp-hero lp-hero-s">
        <h1>{tr("用法")}</h1>
        <p>{tr("先注册拿一个 API key，然后选一种接法。几种接法跑的是同一套检查，共用每天的次数。")}</p>
      </section>

      <section className="lp-sec" aria-labelledby="us-1">
        <h2 id="us-1">{tr("1. 拿到 API key")}</h2>
        <ol className="lp-list lp-ol">
          <li>{tr("进“检查页面”，注册并确认邮箱。")}</li>
          <li>{tr("点“API key 和接入”，起个名字，创建。")}</li>
          <li>{tr("key 只显示一次，马上复制保存。丢了就删掉重建。")}</li>
        </ol>
        <button className="k-btn primary" onClick={() => onGo("gate")}>{tr("去注册")}</button>
      </section>

      <section className="lp-sec" aria-labelledby="us-2">
        <h2 id="us-2">{tr("2. 在 AI 建站工具里用（远程 MCP）")}</h2>
        <p>{tr("地址填")}{" "}<code>{o}/api/v1/mcp</code>{tr("，认证选 Bearer token，填你的 key。连上后会多出两个工具：")}<code>check_page</code>{" "}{tr("和")}{" "}<code>fix_html</code>{tr("。")}</p>
        <table className="lp-table">
          <caption className="lp-small">{tr("在哪里添加")}</caption>
          <thead><tr><th scope="col">{tr("工具")}</th><th scope="col">{tr("位置")}</th></tr></thead>
          <tbody>
            <tr><td>Lovable</td><td>Connectors → Add custom → MCP server</td></tr>
            <tr><td>Replit Agent</td><td>Integrations → Add personal MCP server</td></tr>
            <tr><td>Bolt</td><td>{tr("个人设置 → Connectors → Custom connector")}</td></tr>
            <tr><td>Cursor、Claude Code</td><td>{tr("MCP 配置文件，见下面")}</td></tr>
          </tbody>
        </table>
        <Code label={tr("MCP 配置（Cursor、Claude Code 等）")} text={mcpJson} />
        <p>{tr("连上之后在对话里说：“用 KumiUI 检查这个页面，然后按修改要求改。”")}</p>
      </section>

      <section className="lp-sec" aria-labelledby="us-3">
        <h2 id="us-3">{tr("3. 每次部署自动检查（GitHub）")}</h2>
        <p>{tr("预览部署好以后自动打开页面检查，结果写进 PR 评论（每个页面一条，之后原地更新），附上能贴给 AI 建站工具的修改要求。有错误时让这次检查失败。")}</p>
        <Code label="GitHub Actions" text={ci} />
        <p>{tr("不用 GitHub 的话，直接调 HTTP 接口：返回报告、Markdown 摘要和修改要求。")}</p>
        <Code label={tr("命令行")} text={curl} />
      </section>

      <section className="lp-sec" aria-labelledby="us-4">
        <h2 id="us-4">{tr("4. 不想注册：在自己电脑上跑")}</h2>
        <p>{tr("需要 Node 20 以上和一个 Chrome。不限次数，什么都不上传。")}</p>
        <Code label={tr("本地运行")} text={local} />
      </section>

      <section className="lp-sec" aria-labelledby="us-4b">
        <h2 id="us-4b">{tr("5. 页面还在 localhost 上")}</h2>
        <p>{tr("远程检查只能打开公开网址，碰不到你电脑上的开发服务器。在 Cursor、Claude Code 里加一个本机 MCP，就能直接查")}{" "}<code>http://localhost:3000</code>{tr("，也能查本机的 HTML 文件。不用账号，不算次数。")}</p>
        <Code label={tr("本机 MCP 配置")} text={localMcp} />
        <p>{tr("连上后会多出")}{" "}<code>check_url</code>{tr("：给它 localhost 地址或文件路径。")}</p>
      </section>

      <section className="lp-sec" aria-labelledby="us-6">
        <h2 id="us-6">{tr("6. 让 AI 建站工具照你的样子做")}</h2>
        <p>{tr("在“定制”里挑一个方向，点“下载设计说明”，会得到一份 DESIGN.md：确定的颜色、字体、字号、间距、风格，以及 AI 最常漏掉的交互和要避免的 AI 味。放进 Lovable、v0 的项目说明，或放到代码仓库根目录，Cursor、Claude Code 会照着做。已经接了 MCP 的，直接让它调用")}{" "}<code>design_brief</code>{tr("。")}</p>
      </section>

      <section className="lp-sec" aria-labelledby="us-5">
        <h2 id="us-5">{tr("结果怎么看")}</h2>
        <ul className="lp-list">
          <li><b>{tr("错误")}</b>{tr("：会让一部分人用不了，先改。")}</li>
          <li><b>{tr("警告")}</b>{tr("：不一定错，看一眼再决定。")}</li>
          <li><b>{tr("提示")}</b>{tr("：顺手可以改的小地方。")}</li>
          <li><b>{tr("已自动修复")}</b>{tr("：下载改好的 HTML，和原文件对比后再替换。")}</li>
          <li><b>{tr("修改要求")}</b>{tr("：改不了的部分写成一段话，整段贴给建站工具。")}</li>
        </ul>
        <button className="k-btn" onClick={() => onGo("pricing")}>{tr("看价格")}</button>
      </section>
    </div>
  );
}
