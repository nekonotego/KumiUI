<h1 align="center">组UI · KumiUI</h1>

<p align="center"><b>说一句，出页面；不满意，自己改。</b><br><a href="https://kumiui.ai1234.workers.dev">打开 KumiUI</a>（不用注册，不用安装）</p>

写一句你要什么网站，它只用你写的内容做出一整页：不编评价、地址和价格，还缺什么会告诉你。文字、版块、颜色和整套风格都能自己改，改好下载成一个网页文件或 React 代码，文件是你的，放哪里都行。

有问题、有想法，或者免费次数不够用：[到 GitHub 留言](https://github.com/nekonotego/KumiUI/issues)（那里是公开的，不要写客人的资料）。现在什么都不卖。

它也能检查别处做的页面：AI 或人做的网页，上线前过一遍，给出带改法的报告。下面讲的主要是这一部分。

<p align="center">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-2f6f62"></a>
  <img alt="WCAG 2.2 AA" src="https://img.shields.io/badge/示例页-WCAG%202.2%20AA%200%20违规-14532d">
  <img alt="A2UI 1.0" src="https://img.shields.io/badge/A2UI%201.0-官方校验通过-24303a">
  <img alt="MCP" src="https://img.shields.io/badge/MCP-10%20个工具-b45309">
</p>

<p align="center"><img src="docs/images/app-screens.webp" width="860" alt="组UI 生成的多屏应用：侧栏切换订单屏，统计和订单表"></p>

> [English README](README.md)

## 四种用法

1. **书签（不用装任何东西）**：在检查页把“KumiUI 检查”按钮拖到书签栏。打开任何网页点一下，右侧列出问题，可以“复制给 AI 的修改要求”或“下载报告”。检查在你的浏览器里跑，页面不会上传。
2. **一次查很多网站（给客户的报告）**：`npx -y github:nekonotego/KumiUI#cli batch urls.txt --lang zh --by "你的工作室"`，每个网站一份报告，外加 `index.html` 和 `summary.csv`。加 `--pages 5` 每个网站查最多 5 个页面（给的地址，加上导航里链到的关于、服务、联系等页面；隐私条款、登录、购物车和文件不查），每条问题注明出现在哪些页面；加 `--since 上次的文件夹` 和上一次结果比较，报告开头写修好几条、新出现几条、还剩几条。
3. **命令行 / CI 查一页**：`npx -y github:nekonotego/KumiUI#cli check https://example.com --prompt`。
4. **在 AI agent 里**：Claude Code 里 `/plugin install kumiui --marketplace nekonotego/KumiUI`，agent 说“做完了”之前先检查改过的页面，有错误就带着修改清单继续改（最多 3 轮）。Codex、Cursor 的配置在 `integrations/`。

查的内容包括：无障碍（WCAG 2.2 A/AA，含焦点被页头遮挡、24px 点按目标）、手机排版（横向滚动、文字贴边、点按区域）、上线前完整性（图片打不开、默认标题、example.com / 555 假联系方式）、键盘和弹窗、实体店信息、AI 味。报告和给 AI 的修改要求有 17 种语言：英、西、葡（巴西）、法、德、意、荷、波兰、俄、土耳其、越南、印尼、阿拉伯（从右往左排）、韩、日、简体中文、繁体中文（`--lang en|es|pt-BR|fr|de|it|nl|pl|ru|tr|vi|id|ar|ko|ja|zh|zh-TW`），书签跟随浏览器语言，只加载用到的那一种（应用本身有中、英、日、西班牙文四种界面，其他语言只用于报告、修改要求和书签面板）。另外会检查网页本身的语言：声明的语言和正文不符（WCAG 3.1.1）、从右往左的文字没按从右往左排版、按钮文字被截断。自动检查能找到很多常见问题，但不是全部；报告干净不等于合规证明。

## 一个命令检查任何页面

```bash
npm run check -- https://your-site.example --md report.md       # Lovable、v0 或自己写的网页
npm run check -- https://your-site.example --html report.html --lang en   # 带截图的单文件报告，17 种语言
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

## 把页面当 React 代码拿走

做好的网站可以下载成一个 HTML 文件，也可以下载成你自己拥有的 React 代码：一个组件加一个样式文件，纯 React 和 CSS，运行时不依赖 KumiUI。样式全部关在一个类名里，不会影响项目里别的地方；没有 hook 也没有事件处理，服务端可以直接渲染。表单和按钮留给你接。

示例站点按 shadcn registry 的格式提供：

```
npx shadcn@latest add https://raw.githubusercontent.com/nekonotego/KumiUI/main/public/r/kumi-coffee-shop.json
```

还有 `kumi-guesthouse`、`kumi-photography-studio`、`kumi-florist`、`kumi-product-site`、`kumi-design-studio`（清单在 `public/r/registry.json`）。示例照片换成了灰色占位图。`npm run test:react` 会把每个模板放进一个带有全局重置和裸标签样式的外部项目里渲染，逐个元素和原页面比对。
