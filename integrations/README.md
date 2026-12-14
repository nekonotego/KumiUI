# Integrations

把 KumiUI 的检查接进 AI agent 的工作流程。说明见 `docs/给AI-agent用.md`。不需要下载仓库：检查工具和 MCP 都通过 `npx -y github:nekonotego/KumiUI#cli` 运行（这个分支由主分支自动打包，见 `.github/workflows/cli.yml`）。

| 目录 | 给谁 | 怎么装 |
| --- | --- | --- |
| `claude-code/kumiui/` | Claude Code | `/plugin install kumiui --marketplace nekonotego/KumiUI`。装好后包含技能 `page-gate`、hook（agent 结束前先检查，有错误就让它接着改，最多 3 轮）和 MCP |
| `codex/` | Codex | 把 `config.toml.snippet` 加进 `~/.codex/config.toml`，把 `AGENTS.snippet.md` 加进项目的 `AGENTS.md` |
| `cursor/.cursor/` | Cursor | 复制到项目根目录 |

可选的环境变量：`KUMI_CHECK_URL`（React、Vue 这类项目，查正在运行的开发页面）、`KUMI_LANG`、`KUMI_FAIL_ON`、`KUMI_MAX_ROUNDS`、`KUMI_GATE=off`；`KUMI_HOME` 指向本地仓库时，改用本地代码。hook 的测试：`npm run test:gate`。
