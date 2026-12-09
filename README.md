<h1 align="center">组UI · KumiUI</h1>

<p align="center"><b>给 AI Agent 用的界面组件库：Agent 只能用目录里的组件拼页面，出页面时就检查无障碍和 AI 味，改页面不花模型额度。</b></p>

<p align="center">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-2f6f62"></a>
  <img alt="WCAG 2.2 AA" src="https://img.shields.io/badge/示例页-WCAG%202.2%20AA%200%20违规-14532d">
  <img alt="A2UI 1.0" src="https://img.shields.io/badge/A2UI%201.0-官方校验通过-24303a">
  <img alt="MCP" src="https://img.shields.io/badge/MCP-9%20个工具-b45309">
</p>

<p align="center"><img src="docs/images/app-screens.webp" width="860" alt="组UI 生成的多屏应用：侧栏切换订单屏，统计和订单表"></p>

> **English:** KumiUI is a component catalog + page composer for AI agents. Agents can only assemble pages from registered components (yours or ours), every page is checked for WCAG 2.2 AA and the usual "AI-made look" before it ships, edits are structural and never cost model credits, and pages export as Google A2UI 1.0 (validated with the official `@a2ui/web_core`). MIT.

## 它解决什么

| 你遇到的问题 | 组UI 怎么做 | 证据 |
| --- | --- | --- |
| AI 做的网站很多人用不了（对比度、按钮没名字、键盘用不了） | 所有组件过 axe（WCAG 2.2 AA）；编辑器里的无障碍检查把问题标到具体区块 | 15 个示例页 × 5 种质感组合，0 违规（`npm run matrix`） |
| AI 不用你自己的组件，越改越偏 | Agent 只能用目录里的组件；`npm run index-components` 把你自己的组件库接进目录，不改你的代码 | `npm run test:custom` |
| 页面一看就是 AI 做的（渐变、emoji 标题、三张图标卡、营销腔） | 40 多条规则在出页面时拦下；还能检查**任何网址**（包括 Lovable / v0 做的站） | `npm run check:url -- <网址>` |
| 改一处坏一处、改字也要花额度 | 页面是结构化数据：改文字、换组件、拖顺序都不调用模型；锁定的区块 AI 不能动 | 编辑器 |
| 数据在 Shopify / 数据库 / 自家接口里 | 只读连接 Postgres、MySQL、SQLite、GraphQL、OpenAPI、REST、Stripe、Airtable、Notion、已发布的表格；写回需要显式打开 | `docs/proof/` |

<table>
<tr>
<td width="50%"><img src="docs/images/check-ai-site.webp" alt="检查一个典型的 AI 风格落地页：13 个 AI 味信号和 7 处无障碍问题"><br><sub>检查任意网址：典型的 AI 风格落地页，13 个 AI 味信号、7 处无障碍问题，每条带位置和改法</sub></td>
<td width="50%"><img src="docs/images/your-components.webp" alt="编辑器里使用客户自己的 Acme 组件"><br><sub>接入你自己的组件（示例：Acme 设计系统），样式保持你的，检查照样覆盖</sub></td>
</tr>
<tr>
<td><img src="docs/images/ai-app.webp" alt="AI 助手应用：对话、工具调用、引用来源"><br><sub>AI 应用组件：流式对话、工具调用、引用来源、Agent 运行步骤</sub></td>
<td><img src="docs/images/studio-styles.webp" alt="按页面类型推荐的质感组合"><br><sub>质感按页面类型推荐，点一下整套换上，每个选项都写明会带来什么</sub></td>
</tr>
</table>

## 快速开始

```bash
git clone https://github.com/nekonotego/kumiui && cd kumiui
npm install
npm run dev          # http://localhost:5173 ，不需要任何密钥
```

Windows 可以直接双击 `start-windows.bat`。要让 Agent 用：`npm run mcp`（MCP 工具：`list_components` `profile_data` `compose_page` `check_page` `evaluate_page` `fix_page` `check_url` `brand_palette` `export_a2ui`）。

## 给 Agent 的说明

`AGENTS.md` 是给 Claude Code / Codex / Cursor 的仓库地图和硬规则。核心约定：

- 生成页面和评审页面是两件事：评审（`src/engine/evaluator.ts`）按主次、疏密、配色、文案、组件、AI 味、无障碍、数据 8 项打分，只能降分。
- 每次你在「审阅」里选“采用 / 不要”，AI 评审对同一页的判断会在你选完后显示，两者都记下来；`npm run harness` 用这些记录校准评审，并在规则改坏页面时报错。

## 测试

```bash
npm run harness -- --render     # 20 个场景：渲染、axe、截图、和基线比
npm run test:a2ui               # Google 官方 A2UI 校验（含反例）
npm run test:custom             # 自有组件：目录、检查、A2UI
npm run test:sources            # 各种数据源格式
npm run proof:backends          # 真实数据库 / 接口（需要连接串）
npm run proof:writeback         # 表单写回（默认关闭）
```

## 授权

核心是 MIT。`packs/` 下面的扩展包各自声明授权；组UI Pro（更多区块、行业规则、托管检查服务）是单独的商业包，不在这个仓库里。

自动检查只能查出一部分无障碍问题，读屏和键盘流程最后仍需要真人测。
