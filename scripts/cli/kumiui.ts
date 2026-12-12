/**
 * The `kumiui` command: the page check and the MCP server in one small package, no checkout needed.
 *
 *   npx -y github:nekonotego/KumiUI#cli check <file.html | url> [--prompt] [--json r.json] [--lang en|zh|zh-TW|ja|ko|es|pt-BR|fr|de] [--fail-on error|warn]
 *   npx -y github:nekonotego/KumiUI#cli mcp        (stdio MCP server: check_url, check_page, evaluate_page, fix_page, …)
 *
 * Built by `npm run build:cli` into cli/ (one bundled file + package.json); published as the `cli` branch.
 * Uses an installed Google Chrome, or a Playwright Chromium, or KUMI_CHROME.
 */
const [cmd, ...rest] = process.argv.slice(2);
const HELP = `kumiui — 上线前的页面检查

  kumiui check <页面.html | 网址> [--prompt] [--lang en|zh|zh-TW|ja|ko|es|pt-BR|fr|de] [--json 报告.json] [--md 报告.md] [--fail-on error|warn] [--fix]
  kumiui batch <网址列表.txt> [--lang en] [--by "工作室名"]   一次检查多个网站：每个网站一份可以给客户的报告，加一张汇总表
  kumiui mcp                      启动 MCP 服务（给 Claude Code、Codex、Cursor 用）

退出码：0 通过，1 有错误，2 检查器没能运行（例如没找到 Chrome：装 Google Chrome，或 npx playwright install chromium）。
说明：https://github.com/nekonotego/KumiUI/blob/main/docs/给AI-agent用.md`;

async function main() {
  if (cmd === "mcp") {
    await import("../../server/mcp");
    return;
  }
  if (cmd === "check") {
    process.argv = [process.argv[0], "kumiui", ...rest];
    await import("../kumi-check");
    return;
  }
  if (cmd === "batch") {
    process.argv = [process.argv[0], "kumiui", ...rest];
    await import("../kumi-batch");
    return;
  }
  if (cmd === "--version" || cmd === "-v") { console.log(process.env.KUMI_CLI_VERSION ?? "dev"); return; }
  console.log(HELP);
  process.exit(cmd && cmd !== "help" && cmd !== "--help" && cmd !== "-h" ? 2 : 0);
}
main();
