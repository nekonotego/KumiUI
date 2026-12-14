# 加一个组件

以「漏斗图 Funnel」为例，四步。

## 1. 定义（`src/catalog/defs.ts`）

```ts
Funnel: {
  props: z.object({
    title: z.string(),
    source,                       // 数据集名
    stage: z.string(),            // 阶段字段
    stages: z.array(z.string()),  // 阶段顺序
  }),
  description: "Conversion between ordered stages, with drop-off % between steps.",
  meta: {
    group: "chart",
    useWhen: "ordered stages where items drop out (signup → paid)",
    avoidWhen: "stages that are not sequential; fewer than 3 stages",
    span: { min: 4, ideal: 5 },   // lint 会拒绝比 min 更窄的摆放
    needsData: true,               // lint 会检查 source 和字段是否存在
  },
},
```

`description + useWhen + avoidWhen + span` 会自动合并进 json-render 生成的系统提示词，**写清楚「什么时候不要用」比写「什么时候用」更重要**，这是减少 AI 乱用组件的主要手段。

## 2. 实现（`src/components/xxx.tsx`）

```tsx
export function Funnel({ props }: { props: {...} }) {
  const { rows } = useRows(props.source);     // 已按页面的 FilterBar 过滤
  return <Frame title={props.title}>…</Frame>; // 统一的边框和标题
}
```

规则：
- 只用 `tokens.css` 里的变量（`var(--accent-ink)` 等），不写具体颜色。
- 数字用 `className="num"`，格式化用 `lib/data.ts` 的 `fmt()`。
- 数据为空时显示 `<Empty text="还没有…" />`，写清楚空的是什么；有下一步就用 `next` 写出来。
- 加载中和取数失败不用自己处理。组件有 `source` 参数时，注册表外面包了一层 `SourceGate`：
  - 宿主在 state 里设 `/ui/sources/<source>` 为 `"loading"`：显示和组件形状差不多的骨架，不转圈。8 秒后补一句“还在加载”。
  - 设为 `{ "error": "原因" }`：显示“这一块的数据没有取到”，页面其他部分照常。
  - 数据一到（`/data/<source>` 有值），组件照常显示。
  - 骨架的形状在 `src/registry.tsx` 的 `SHAPES` 里配，新的图表或表格组件记得加一行。
- 不给组件加 `color` / `variant: "fancy"` 之类的参数。外观不是 AI 能选的东西。

## 3. 注册（`src/registry.tsx`）

```ts
components: { …, Funnel }
```

## 4. 让引擎知道它

- `src/engine/lint.ts` 的 `boundFields()` 里加上它引用的字段，D02 才能检查字段是否存在。
- 如果某种数据形状应该自动用它，在 `src/engine/infer.ts` 的 `suggestComponents()` 里加一条。
- 如果某个场景应该默认带上它，改 `src/engine/recipes.ts` 里对应的 recipe。

## 加一个新场景（recipe）

在 `recipes.ts` 里写一个 `Recipe`：
- `keywords`：用户说什么话会触发（中英日都可以写）
- `select(profiles)`：按字段**类型**而不是字段名去找数据集，找不到返回 `null`（这个场景就会被跳过）
- `build(b, sel)`：用 `b.row([8, a], [4, b])` 写布局

然后加进 `recipes` 数组。多个场景同时命中时，会自动变成带左侧导航的 Shell。

## v0.2 补充

- 新组件如果要能从编辑器左侧拖进来，在 `src/editor/defaults.ts` 加一组默认参数（数据组件会自动绑定合适的字段）。
- 图标参数一律用 `icon`（`z.enum(ICON_NAMES)`），不要接受任意字符串。
- 动效组件遵守 DESIGN.md 第 5 节：只回应操作，只动 transform/opacity，弹簧用 `SPRING`（无回弹）。
- 颜色只用角色变量：`--c-dom` `--c-surface` `--c-sec` `--c-sec-tint` `--c-acc` `--c-acc-weak` `--c-ink` 和 `--n-*`。
- A2UI 目录（`npm run a2ui -- catalog`）会自动包含新组件。
- 改完跑 `npm run build && npm run audit`，确认配色比例和 DOM 检查没有退步。
