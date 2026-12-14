# 架构：模块、模组与路线

## 三层分工

```
┌─────────────────────────── 人类设定层（taste） ───────────────────────────┐
│ 品牌色 · 允许的配色 · 密度 · 禁用/偏好组件 · 规则强度 · 语气 · 给 AI 的话      │
│ 锁定（某个块 AI 不许动） · 审阅决定（采用 / 不要 + 原因） · 学到的偏好（可删）    │
└──────────────┬───────────────────────────────────────────────┬──────────────┘
               │ 约束                                          │ 反馈
┌──────────────▼──────────────┐                 ┌──────────────┴──────────────┐
│ 规则层（确定性，免费）         │  分数 < 你的线  │ AI 层（模型，按需）           │
│ 数据画像 → 页面模式 → 排法    │ ──────────────▶ │ 整页重排 · 改单个块 · 看图自检 │
│ 检查器 40+ 条 · 渲染审计       │ ◀────────────── │ 输出必须过检查器、锁定会还原  │
└─────────────────────────────┘   比规则好才采用   └─────────────────────────────┘
               │
┌──────────────▼──────────────────────────────────────────────────────────────┐
│ 模组（packs）：组件 + 页面模式 + 检查规则 + 配色，用 registerPack() 接入          │
└─────────────────────────────────────────────────────────────────────────────┘
```

原则：
1. **规则能做的不交给 AI。** AI 只在分数低于人设定的线、或人主动要求时出场。
2. **AI 的输出永远过同一套检查。** 不合格就修，修不好就退回规则结果。
3. **人说了算，而且看得见。** 每条学到的偏好都写成一句话显示出来，可以删；锁定的块任何自动流程都改不了。

## 模组（pack）接口

```ts
registerPack({
  id: "funnel", name: "Funnel pack", version: "0.1.0", license: "MIT",   // 付费模组写 "commercial"
  components: { Funnel: { props: zodSchema, description, meta: { group, useWhen, avoidWhen, span, needsData }, impl: ReactComponent } },
  recipes:  [ { id, label, icon, kind, keywords, select(dataProfiles), build(builder, selection) } ],
  rules:    [ { id: "FUN02", title, level: "error", check({ spec, data, elements, report }) } ],
  palettes: [ { id, name, dominant, secondary, accent, ... } ],
});
```

注册后自动生效的地方：组件目录（json-render catalog）、渲染器、编辑器左侧组件库、Agent 提示词、A2UI 目录导出、检查器、「设定」里的规则强度表、「模组」页。完整示例见 `packs/funnel/`。

## 现在的目录 → 将来的包

现在是一个仓库，按下面的边界组织代码；拆成 monorepo 时每块直接变成一个 npm 包：

| 将来的包 | 现在的位置 | 内容 | 许可（建议） |
|---|---|---|---|
| `@kumiui/core` | `src/engine`（除 ai/providers）、`src/catalog`、`src/kit`、`src/taste` | 数据画像、页面模式、组装、打分、检查器、锁定、模组接口、偏好学习 | MIT |
| `@kumiui/react` | `src/components`、`src/registry.tsx`、`src/theme` | 组件实现、主题与配色 | MIT |
| `@kumiui/editor` | `src/editor`、`src/views` | 编辑器、审阅、设定、模组页 | MIT |
| `@kumiui/agent` | `src/engine/ai.ts`、`providers.ts`、`pipeline.ts` | 模型适配、整页/单块/看图 | MIT |
| `@kumiui/cli` | `scripts/` | compose / agent / lint / a2ui / astryx-sync / audit | MIT |
| `@kumiui/audit` | `scripts/audit_render.py` | 渲染审计（像素 60/30/10 + DOM 特征） | MIT |
| `@kumiui/pack-*` | `packs/*` | 额外组件、行业页面模式、规则集、品牌配色 | 免费的 MIT；付费的 commercial |
| （托管服务） | 不在仓库里 | 云端编辑器、团队共享偏好、托管模型额度、审计报告 | 商业 |

划线的依据：**能让别人信任并采用的部分全部开源**（引擎、检查器、编辑器）；**要花持续人力或算力的部分收费**（行业模组、托管、团队协作、模型额度）。

## 路线

| 阶段 | 做什么 | 判断是否完成 |
|---|---|---|
| v0.3（现在） | Claude 接入、单块 AI 修改、看图自检、人类设定层、审阅学习、模组接口、示例模组 | 本地用 mock 和真实密钥都能跑通全部 AI 功能 |
| v0.4 | 真实上传接 Neon / Cloudflare R2；数据源从静态数组换成查询；编辑结果导出为 React 代码 | 能把生成的页面放进一个真实项目 |
| v0.5 | 拆 monorepo、发 npm；MCP server（让 Claude Code / Cursor 直接调用组装、检查、审计）；文档站 | 别人 `npm i @kumiui/core` 就能用 |
| v0.6 | 2–3 个付费行业模组（例如电商后台、财务、SaaS 设置页）；托管版编辑器 + 团队共享偏好 | 有第一笔收入 |
| 之后 | 更多 Astryx 组件包装；偏好学习从规则升级为按团队统计；A2UI 双向实时会话 | — |

## 测试

- `KUMI_PRESET=mock`：离线假模型，能走完整页生成、单块修改、看图自检三条 AI 路径，用于开发和 CI。
- 浏览器端到端：编辑 → AI 改块 → 锁定 → 自检 → 审阅 → 学习 → 设定 → 模组，见本轮交付说明。
- `npm run audit`：配色比例与 DOM 特征回归。
