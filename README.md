<h1 align="center">组UI · KumiUI</h1>

<p align="center"><b>AI 出的页面，先过检查再上线。不管是 json-render、A2UI，还是 Lovable、v0 做的网址，一个命令检查数据口径、排版、无障碍和 AI 味，给出带改法的报告，能直接放进 CI。也自带一套过了检查的组件。</b></p>

<p align="center">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-2f6f62"></a>
  <img alt="WCAG 2.2 AA" src="https://img.shields.io/badge/示例页-WCAG%202.2%20AA%200%20违规-14532d">
  <img alt="A2UI 1.0" src="https://img.shields.io/badge/A2UI%201.0-官方校验通过-24303a">
  <img alt="MCP" src="https://img.shields.io/badge/MCP-10%20个工具-b45309">
</p>

<p align="center"><img src="docs/images/app-screens.webp" width="860" alt="组UI 生成的多屏应用：侧栏切换订单屏，统计和订单表"></p>

> **English:** KumiUI is a quality gate for AI-generated pages: one command checks a json-render spec (any catalog), A2UI 1.0 messages, or any URL (Lovable, v0, hand-written) for data definitions, typography, WCAG 2.2 AA (including a real keyboard and dialog walk: focus moved into popups, Esc, expanded state, mouse-only controls), copy and the usual "AI-made look", and writes a report with a fix for every finding (`--fix` writes a fixed copy of local HTML and re-checks it; the app's “检查页面” does the same without a terminal) — usable in CI and from MCP clients. It also ships a component catalog + page composer for AI agents. Agents can only assemble pages from registered components (yours or ours), every page is checked for WCAG 2.2 AA and the usual "AI-made look" before it ships, edits are structural and never cost model credits, and pages export as Google A2UI 1.0 (validated with the official `@a2ui/web_core`). MIT.

## 一个命令检查任何页面

```bash
npm run check -- https://your-site.example --md report.md       # Lovable、v0 或自己写的网页
npm run check -- https://your-site.example --html report.html --lang en   # 带截图的单文件报告，中/英/日
npm run check -- page.html --fix                                  # 写出改好的副本 + 改动清单，改完再查一遍
npm run check -- https://your-site.example --prompt               # 一段可以贴给 Lovable / v0 的修改要求
npm run check -- page.spec.json --intent "给老板看的周报"          # json-render 页面（任何组件目录）
npm run check -- a2ui-messages.json                              # A2UI 1.0 消息
```

```
examples/check/sloppy.html
3 个错误 · 13 个警告 · 4 个提示
  ✗ [无障碍] 文字和背景对比度不够（5 处）     div:nth-child(1) > p
  ✗ [无障碍] 图片没有替代文字（1 处）         img
  ! [AI 味] 整块大面积渐变背景               section.hero
      → 用一个实色区块，把强调色留给按钮和关键数字
  ! [文案] 营销腔用词：Supercharge           .hero > h1
  ! [排版] 段落一行约 111 个字               p.wide
      → 中文一行 40 字以内（最多 48）：给段落设 max-width: 40em
```

有错误时以失败结束，CI 会拦下来；`--md` 写出的报告可以直接贴进 PR。报告也会写明“已经做对的”和“这次没检查的”，关卡不装作比实际更严。详见 [docs/检查关卡.md](docs/检查关卡.md)。

## 它解决什么

| 你遇到的问题 | 组UI 怎么做 | 证据 |
| --- | --- | --- |
| AI 做的网站很多人用不了（对比度、按钮没名字、键盘用不了） | 所有组件过 axe（WCAG 2.2 AA）；编辑器里的无障碍检查把问题标到具体区块 | 20 个示例页 + 25 种质感组合，0 违规（`npm run matrix`） |
| AI 不用你自己的组件，越改越偏 | Agent 只能用目录里的组件；`npm run index-components` 把你自己的组件库接进目录，不改你的代码 | `npm run test:custom` |
| 页面一看就是 AI 做的（渐变、emoji 标题、三张图标卡、营销腔） | 40 多条规则在出页面时拦下；还能检查**任何网址**（包括 Lovable / v0 做的站） | `npm run check -- <网址>` |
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
