# 用到的开源项目 & 参考

## 直接依赖

| 项目 | 用在哪 | 许可 |
|---|---|---|
| [json-render](https://github.com/vercel-labs/json-render)（Vercel Labs） | 底座：组件目录、渲染器、状态绑定 `$state`、可见性条件、`catalog.prompt()`、`compileSpecStream`、`validateSpec` / `autoFixSpec` | Apache-2.0 |
| [@json-render/shadcn](https://github.com/vercel-labs/json-render) · [shadcn/ui](https://ui.shadcn.com) · [Radix UI](https://www.radix-ui.com) | 7 个表单/反馈组件 | Apache-2.0 / MIT |
| [Astryx](https://github.com/facebook/astryx)（Meta） | 4 个组件 + 主题变量桥 + CLI 源码索引（见 astryx-survey.md） | MIT |
| [Motion](https://motion.dev)（原 Framer Motion） | Upload、TabBar、CoverFlow、TiltCard、PlanPicker、Accordion、Stepper、CommandMenu、数字过渡 | MIT |
| [Lucide](https://lucide.dev) | 66 个语义图标 | ISC |
| [Recharts](https://recharts.org) | 折线 + 面积 | MIT |
| [TanStack Table](https://tanstack.com/table) | 表格排序分页 | MIT |
| [Zod](https://zod.dev) | 组件参数：校验、提示词、编辑器表单、A2UI 目录 | MIT |
| [Tailwind CSS v4](https://tailwindcss.com) | shadcn 组件需要；颜色/圆角/阴影全部接到 token | MIT |
| [Fontsource](https://fontsource.org)：IBM Plex、Public Sans、Figtree、Source Serif 4、Atkinson Hyperlegible Next | 字体 | OFL |
| [Fontsource](https://fontsource.org)：Hanken Grotesk、Schibsted Grotesk、Manrope、Archivo、Bricolage Grotesque、Fraunces、Newsreader、Zilla Slab | 配色库的字体搭配，用到才加载（`src/theme/type.ts`） | OFL |
| [taste-skill](https://github.com/Leonxlnx/taste-skill) 的 `library/palettes.json` | 配色库的色值来源（`src/theme/library.json`，只取色值和行业标签，角色和状态色由我们重排，见 `library.ts`） | MIT |
| [Playwright](https://playwright.dev) | 渲染审计 | Apache-2.0 |

## 协议

| 项目 | 关系 |
|---|---|
| [A2UI](https://github.com/google/A2UI)（Google）v1.0 | 导出 / 导入消息（createSurface / updateComponents / updateDataModel），并把我们的目录导出为 A2UI 目录定义（`npm run a2ui -- catalog`） |
| AG-UI / CopilotKit | 未接入；做「边聊边改页面」时用它传 A2UI 消息 |
| MCP Apps | 未接入；可作为另一种传输方式 |

## 参考但没有直接用

| 项目 | 参考了什么 |
|---|---|
| [OpenUI](https://github.com/thesysdev/openui)（Thesys） | 组件分组 + 使用备注 → 我们的 `meta.useWhen / avoidWhen` |
| Figma Make | Point and edit、属性面板、「先编辑再交给模型」的工作流 → 编辑器 |
| [Magic UI](https://magicui.design) · [React Bits](https://reactbits.dev) · Animate UI · [Kokonut UI](https://kokonutui.com) · [SmoothUI](https://github.com/educlopez/smoothui) · uselayouts | 微交互组件的形态（上传进度、cover flow、tilt card、tab 指示条）。没有直接复制代码：它们很多是营销向、动效偏多，和我们的动效规则冲突 |
| [Impeccable](https://impeccable.style)（Paul Bakaus） | slop 清单（侧边彩条、眉标、超大圆角、回弹缓动、动画 layout 属性等）+ 确定性检测思路 |
| [taste-skill](https://github.com/Leonxlnx/taste-skill) · Uncodixfy | 去 AI 化规则 |
| [Glisse](https://github.com/0kzh/glisse)（Kelvin Zhang） | 液态玻璃的两种材质（regular / clear）、着色、23 个组件的清单 → 玻璃材质的着色和边缘高光，组件对照（没有用它的代码） |
| [Lucian UX/UI Prompt](https://lucianlabs.dev/uxui-prompt/)（lucianLabs） | 480 个元素、27 个类别的目录 → 组件覆盖对照（`docs/组件覆盖对照.md`，没有用它的代码） |
| 两份公开的设计术语表（约 85 条视觉和交互术语；约 141 条前端交互术语，含时长、位移、缩放的数值范围） | 术语 → 组件的对照（`src/engine/vocab.ts`，说明是我们自己写的）；动效令牌的范围（`docs/设计规范.md` 第五节） |
| Yanis Lebzar 的动效演示合集 | 动效评审的那一句话；`BulkList` 的“做完说明发生了什么，并可撤销” |
| Adrian Krebs《Show HN 设计同质化》 | 渲染审计的方法：Playwright + 计算样式，不用 LLM 打分 |
| The Fountain Institute《7 Signs a UI Has Been Vibe Coded》 | 霓虹多色、发光、emoji 图标、卡片套卡片、彩色侧标签、无意义状态点 |
| Utsubo《The "Built with AI" Tell: 12 Signals》 | 文案类特征（破折号、套话开头、空洞形容词） |
| Google Stitch 的 DESIGN.md 草案 | 设计系统文档格式 |
| 60-30-10 规则（UX Planet、Visily、Refero 等多篇） | 角色划分；文字不计入 60；同色相的深浅算同一角色；工具界面强调色 5–10% 以内 |
| [awesome-generative-ui](https://github.com/narrowin/awesome-generative-ui) | 找更多实现的入口 |

## 选型理由（简版）

- **json-render 做底座**：TypeScript + Zod，自带 shadcn 组件、校验、自动修复、流式解析；需要跨 Agent 时用 A2UI 导出，不必二选一。
- **Astryx 只借组件和变量名，不借它的「不设限」**：它的原则是组件不拦你，而我们的价值恰恰是拦住 AI。
- **动效库用 Motion 而不是直接装 Magic UI / React Bits**：后者的默认效果（光束、渐变、粒子、滚动揭示）大多就在 AI 特征清单上。我们只取交互形态，自己按动效规则实现。
