# Astryx 勘测与接入

Astryx 是 Meta 开源的设计系统（MIT），在 Meta 内部用了八年、支撑 13,000+ 个应用。基于 React 19 + StyleX，提供 150+ 组件、7 套主题，以及一个给人和 AI Agent 共用的 CLI。仓库：https://github.com/facebook/astryx （也以 meta/astryx 出现）。本仓库锁定版本 **0.7.19**（Beta）。

## 勘测结论

| 项 | 发现 | 对 KumiUI 的意义 |
|---|---|---|
| 结构 | pnpm monorepo：`packages/{core,cli,build,themes,charts,vega,richtext,native,lab,template-icons}`，`apps/{docsite,storybook,sandbox,example-*}` | 只需要 `core` + 一套 theme + `cli` |
| 使用方式 | 预编译 CSS（`astryx.css` + 主题 `theme.css`），不需要 StyleX 构建插件；组件按路径单独导入（`@astryxdesign/core/EmptyState`） | 能直接放进 Vite + Tailwind 项目，按需引入 |
| 主题 | 主题文件把一组 CSS 变量（`--color-accent`、`--color-background-*`、`--color-text-*`、`--radius-*`、`--font-family-*`）写在 `[data-astryx-theme="…"]` 作用域、`@layer astryx-theme` 里 | **关键接入点**：我们把调色板写成同名变量，作为行内样式放在带 `data-astryx-theme` 的同一个元素上。行内样式优先级高于任何层叠层，所以 Astryx 组件自动服从 60/30/10 |
| 层叠层 | `@layer reset, astryx-base, astryx-theme` | 在 Tailwind 之后导入，Astryx 的层晚声明，优先级正确 |
| 给 AI 的接口 | CLI：`component <Name> --json`（类型化 props、用法、最佳实践）、`component --list`、`template --list`（58 个页面模板 + 733 个区块示例）、`build "<要做什么>"`（推荐模板/区块/组件）、`doctor`、`manifest --json` | 正好是「先固定规则」的素材库：可以把 Astryx 的模板当作更多 recipe 的参考 |
| 设计取向 | 「Guidance over enforcement」：组件不拦你，你传什么就渲染什么 | 和我们相反（我们拦）。所以只借组件，不借它的自由度；约束仍由我们的 lint 负责 |

## 已接入

- 4 个组件包装进目录（前缀 `Ax`）：`AxEmptyState`、`AxSegmented`（SegmentedControl，写入 `/ui/view`）、`AxMetadata`（MetadataList）、`AxDateRange`（DateRangeInput，写入 `/ui/range`，所有数据组件自动按它过滤）。
- 主题桥：`paletteVars()` 同时输出 KumiUI、shadcn、Astryx 三套变量名。
- 源码索引：`npm run astryx:sync` → `vendor/astryx/`
  - `components.json`：78 个组件族、174 个组件，每个都有分类、关键词、导入路径、类型化 props
  - `templates.json`：791 个模板（58 个页面 + 区块示例）
  - `index.md`：一行一个组件的索引，可以直接贴进 Agent 提示词

## 想再接一个 Astryx 组件

1. `npm run astryx -- component <Name> --detail full` 看 props 和示例
2. 在 `src/components/astryx.tsx` 写一个薄包装（数据从 json-render 状态读写）
3. 在 `src/catalog/defs.ts` 加定义（Zod props + useWhen/avoidWhen + 最小宽度）
4. 注册到 `src/registry.tsx`

值得优先接的：`CommandPalette`（可替换我们自己的 CommandMenu）、`Table`（虚拟滚动大表）、`TreeList`、`TransferList`、`Calendar`、`Toast`、`Tokenizer`、`PowerSearch`。

## 风险

- Beta 版，API 还在变：版本用 `-E` 锁死，升级前跑 `npm run build && npm run audit`。
- 它自带 reset 层，作用域限定在 `[data-astryx-theme]` 内，会影响该元素内的标题外边距等；目前和 Tailwind preflight 没有冲突。
