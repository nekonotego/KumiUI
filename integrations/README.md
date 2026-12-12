# Integrations

把 KumiUI 的检查接进 AI agent 的工作流程。说明见 `docs/给AI-agent用.md`。

| 目录 | 给谁 | 内容 |
| --- | --- | --- |
| `claude-code/kumiui/` | Claude Code | 插件：技能 `page-gate`、hook（agent 结束前先检查，有错误就让它接着改，最多 3 轮）、MCP |
| `codex/` | Codex | `config.toml` 的 MCP 配置片段，`AGENTS.md` 的规则片段 |
| `cursor/.cursor/` | Cursor | `mcp.json`，规则 `kumiui-page-gate.mdc` |

都需要本机有一份装好依赖的 KumiUI，并设好 `KUMI_HOME=/path/to/kumiui`。hook 的测试：`npm run test:gate`。
