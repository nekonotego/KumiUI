# 去 AI 化：执行方式与检查规则表

特征清单和来源见 [ai-tells.md](ai-tells.md)。这里说明**怎么执行**。提示词会被模型忽略，代码不会，所以规则分四层：

| 层 | 在哪 | 管什么 |
|---|---|---|
| ① 结构上做不到 | 组件参数（`src/catalog/defs.ts`） | 没有 color / style / className / gradient / shadow 参数；Hero 没有眉标插槽；图标只能从 66 个语义名里选 |
| ② token 压平 | `palettes.ts` + `tokens.css` | 60/30/10 三角色、灰色同源、圆角封顶、无装饰阴影、动效阻尼、字体白名单。借来的 shadcn 和 Astryx 组件也被同一套变量接管 |
| ③ Spec 检查器 | `src/engine/lint.ts` | 文案、数量、层级、网格、数据绑定（下表） |
| ④ 渲染审计 | `scripts/audit_render.py` | 真实浏览器里：60/30/10 像素占比、渐变、彩色发光、侧边彩条、全大写、emoji、大圆角、低对比文字、字体 |

## ③ 检查器规则

| 编号 | 级别 | 规则 |
|---|---|---|
| S00 | 错误 | json-render 结构校验（root、children 引用） |
| S01 | 错误 | 组件不在目录里 |
| S02 | 错误 | 组件参数不符合 Zod 定义 |
| L00 | 错误 | 没有 Page 或 Site |
| L01 | 错误 | Row 的 spans 数量和子元素不一致 |
| L02 | 错误 | 一行宽度合计 ≠ 12 |
| L03 | 错误 | 一行超过 4 个块 |
| L04 | 错误 | 块比它的最小宽度还窄 |
| L05 | 错误 | Row 嵌套 Row |
| L06 | 错误 | Panel 里放数据组件（卡片套卡片） |
| L07 | 提醒 | Page 下直接放非 Row |
| L08 | 错误 | Site 下放了 Hero / Section / Band / Footer 以外的东西 |
| L09 | 提醒 | Section / Band 里的数据组件没有放进 Row |
| D01 | 错误 | 数据源不存在 |
| D02 | 错误 | 字段不存在（防止编造字段和数字） |
| A01 | 错误 | emoji |
| A02 | 错误 | 营销腔词汇（中英日） |
| A03 | 提醒 | 感叹号 |
| A04 | 错误 | StatGroup 超过 4 个指标 |
| A05 | 错误 | 折线超过 3 条 |
| A06 | 错误 | 应用页多于 1 个主按钮；站点里多于 2 种主按钮 |
| A07 | 提醒 | 页面标题 > 16 字 / 副标题 > 40 字 |
| A08 | 提醒 | Badge 超过 3 个 |
| A09 | 提醒 | 多个 Alert |
| A10 | 提醒 | 同一种块在一页重复 > 3 次 |
| A11 | 提醒 | 多行等宽 3–4 列（卡片墙） |
| A12 | 提醒 | 一页 > 7 行 |
| A13 | 提醒 | Hero 标题 > 28 字 |
| A14 | 提醒 | 按钮/标签带箭头符号 |
| A15 | 提醒 | 破折号 > 2 个 |
| A16 | 错误 | 「在当今……」「欢迎来到……」式开头 |
| A17 | 提醒 | 深色 Band 超过 2 段 |
| A18 | 错误 | 一行 ≥3 张 TiltCard（三张图标卡片） |
| A19 | 提醒 | 每条功能都配图标 |
| A20 | 错误 | 引言署名是占位符 |
| A21 | 提醒 | Hero 里的「10,000+」式数字横幅 |
| A22 | 提醒 | 展示型动效组件 > 3 个 |
| A23 | 提醒 | 「不是……而是……」反转句 |
| A24 | 提醒 | 全大写英文标签 |
| A25 | 提醒 | 01 / 02 编号标题 |

试一下：`npm run lint:ui -- examples/ai-ish.spec.json` 会报出 14 个错误；playground 里点「对照：典型 AI 味页面」可以看到同一个页面。

## 有意不借的 shadcn 组件

只借了 7 个（Alert、Badge、Button、Input、Select、Switch、Tabs）。没借 Card（卡片套卡片）、Heading/Text（填充文案）、Carousel/Image/Avatar（工具界面用不上、AI 爱放）。

## 加规则

1. 在 `lint.ts` 加 `add("A26", ...)`，在本表补一行，在 ai-tells.md 标上拦截层。
2. 如果是 Agent 常犯的，在 `prompt.ts` 的 `ANTI_AI_RULES` 也写一句。
3. 如果只能在渲染后看出来（颜色、字体、像素），加到 `audit_render.py` 的 `DOM_CHECKS`。
