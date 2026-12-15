/** Writes docs/设计规范.md from the code (palettes.ts + tokens): `npx tsx scripts/design-spec.ts`. Never edit the doc by hand. */
import { writeFileSync } from "node:fs";
import { palettes, textRoles, contrast, mixOk } from "../src/theme/palettes";

const r = (a: string, b: string) => contrast(a, b).toFixed(1);
let md = `# 设计规范（由 scripts/design-spec.ts 从代码生成，不要手改）

依据：第一印象在 50 毫秒内形成，视觉复杂度低、又符合同类网站预期的页面最好看（Tuch 等，Google/YouTube UX Research 2012）；
中文正文一行 17–40 字、最多 48 字（W3C《中文排版需求》）；行间距 1.5–2（W3C 技术 C21）。
落到组件上就是四件事：字号少而成阶梯、文字颜色少、间距成节奏、文字好读。\`npm run test:tokens\` 和 \`npm run harness -- --render\` 会检查。

## 一、字号（两套密度，名字相同、数值不同）

| 名字 | 用在哪里 | A 工具页（默认） | B 官网 / 长文（.k-site） | 紧凑（data-density=compact） |
| --- | --- | --- | --- | --- |
| --fs-xs | 时间、单位、坐标轴、角标 | 12px | 14px | 12px |
| --fs-sm | 正文、表格、按钮 | **14px** | **16px** | 13px |
| --fs-md | 引导语、导航、大按钮 | 16px | 18px | 14px |
| --fs-lg | 卡片标题 | 18px | 24px | 16px |
| --fs-xl | 指标数字 / 区块标题 | 20px | 32px | 18px |
| --fs-2xl | 页面标题 / 首屏大标题 | 24px | 44px | 22px |

- 窄屏（≤720px）官网：lg 20、xl 24、2xl 32。
- 根字号保持浏览器默认（尊重用户自己的字号设置），组件不写死 px。
- 主次靠“大小 + 粗细”拉开：标题 600，正文 400，数字 500–600。

## 二、文字：每种底色上只有 3 种文字色 + 1 种强调色

| 角色 | 变量 | 用在哪里 |
| --- | --- | --- |
| 主 | --text-1 | 标题、正文、数字 |
| 次 | --text-2 | 标签、说明 |
| 弱 | --text-3 | 时间、单位、坐标轴、占位 |
| 强调 | --text-accent | 链接、整页唯一需要被看到的那一处 |
| 结构色上的主 / 次 | --on-sec-1 / --on-sec-2 | 深色页头、导航、色带 |
| 深色浮层上的主 / 次 | --inv-1 / --inv-2 | 提示气泡、命令代码块 |
| 状态 | --pos / --neg / --warn | 只表达好坏，不做装饰 |

每个色号都按它可能出现的所有底色（页面、卡片、悬停、选中、表头）算过，对比度 ≥ 4.5。

`;
for (const p of palettes) {
  const t = textRoles(p), d = p.dominant, s = p.secondary, a = p.accent;
  const tints = [d.bg, d.surface, mixOk(d.ink, d.bg, 6), mixOk(a.bg, d.surface, 14), s.tint];
  const worst = (c: string) => Math.min(...tints.map((x) => contrast(c, x))).toFixed(1);
  md += `### ${p.name}（${p.id}，${p.mode === "dark" ? "深色" : "浅色"}）

| | 60% 主色（底） | 30% 结构色 | 10% 强调色 |
| --- | --- | --- | --- |
| 底 | \`${d.bg}\` / 卡片 \`${d.surface}\` | \`${s.bg}\` / 浅版 \`${s.tint}\` | \`${a.bg}\` |
| 上面的文字 | 主 \`${t.t1}\` · 次 \`${t.t2}\` · 弱 \`${t.t3}\` · 强调 \`${t.accent}\` | 主 \`${t.onSec1}\` · 次 \`${t.onSec2}\` | \`${a.ink}\` |
| 最低对比度 | 主 ${worst(t.t1)} · 次 ${worst(t.t2)} · 弱 ${worst(t.t3)} · 强调 ${worst(t.accent)} | 主 ${r(t.onSec1, s.bg)} · 次 ${r(t.onSec2, s.bg)} | ${r(a.ink, a.bg)} |

状态色：正 \`${p.semantic.pos}\` · 负 \`${p.semantic.neg}\` · 提醒 \`${p.semantic.warn}\`；深色浮层文字 \`${t.inv1}\` / \`${t.inv2}\`。

`;
}
md += `## 三、间距：只用 4 的倍数

\`--sp-1\` 4 · \`--sp-2\` 8 · \`--sp-3\` 12 · \`--sp-4\` 16 · \`--sp-5\` 20 · \`--sp-6\` 24 · \`--sp-8\` 32 · \`--sp-12\` 48（px）。
组内小（4–8）、卡片内边距 16、组与组之间 24–48；2px 只用于细线级的微调。控件高 32px，表格行高 40px（紧凑 32px）。

## 四、好读

- 段落行高 1.6；一行最多 40em（中文 40 字）。
- 正文：工具页 14px，官网 16px；小于 12px 的字不出现。
- 图表文字跟着字号阶梯（坐标轴 = --fs-xs，颜色 = --text-3）。

## 五、动效和交互状态

**时长三档，曲线三条（出现、离开、移动），位移三档**，随页面风格的动效档位变化：

| token | 安静 | 标准 | 活泼 | 用在哪里 |
| --- | --- | --- | --- | --- |
| \`--dur-1\` | 80ms | 120ms | 160ms | 颜色、边框、小的状态变化 |
| \`--dur-2\` | 120ms | 200ms | 260ms | 开关、标签、提示 |
| \`--dur-3\` | 160ms | 320ms | 420ms | 面板展开、进度条增长 |
| \`--ease\` | cubic-bezier(.2, 0, 0, 1) | 同左 | 同左 | 东西出现，以及默认：起步快、落点轻 |
| \`--ease-exit\` | cubic-bezier(.4, 0, 1, 1) | 同左 | 同左 | 东西离开：起步慢、走得快 |
| \`--ease-move\` | cubic-bezier(.4, 0, .2, 1) | 同左 | 同左 | 已经在屏幕上的东西换位置 |
| \`--dist-1\` | 0 | 4px | 4px | 悬停时的小位移 |
| \`--dist-2\` | 0 | 8px | 8px | 菜单、提示气泡出现 |
| \`--dist-3\` | 0 | 16px | 16px | 面板、弹层、区块进场 |
| \`--k-press\` | 无 | scale(.97) | scale(.97) | 按下按钮时略微缩小 |
| \`--k-stagger\` | 0 | 40ms | 70ms | 一组东西依次进场，每个晚多少 |

**范围**（越界的动作读起来是装饰，不是状态变化）：

- 缩放只在 0.96–1.05 之间；进场位移不超过 24px；\`npm run test:tokens\` 会查缩放。
- 回弹不做来回晃的：弹簧用临界阻尼。
- 只动 transform 和 opacity，不动 width / height / padding。

**评审一个动效只问一句：动完这一下，看的人明白刚才发生了什么吗？**

- 明白：删掉的行收走、计数跟着变、底部出现“已删除 3 个 · 撤销”；标签切换时指示条滑过去；失败时按钮回到可点的状态并说明原因。
- 不明白：所有区块一律淡入上浮、悬停时图片放大、背景一直在动。这些不解释任何状态，删掉。
- 失败的路径和成功的路径一样要有反馈。

- **安静档**：
  - 页面进场不做动画，悬停不位移；
  - framer 写的动效组件只保留淡入淡出，不做位移、缩放、翻转（\`MotionRoot\` 读取 \`--k-motion\`）。
- 系统开了“减少动态效果”时，所有档位都按最短处理。
- 一直在转的动画（加载转圈、在线脉冲）有自己的周期，不受档位影响；减少动态效果时停掉。

**每个控件都要有状态**：

- **悬停、按下**：统一叠一层“状态蒙层”，用控件自己的文字色，悬停 8%、按下 14%。这层叠在原有背景上，不改组件自己的颜色，深色、浅色、强调色背景上都看得出来。
- **链接悬停**：下划线加粗（不只靠颜色）。
- **键盘焦点**：
  - 统一是 2px 强调色描边；
  - 写在最低优先级里，组件自己写了焦点样式的以组件的为准；
  - 输入框的焦点显示在外框上。
- **一组选项**（轮播封面、单选组）：只有一个能被 Tab 选中，用方向键切换；看不见的项不能被 Tab 选中。

## 六、怎么检查

- \`npm run test:tokens\`：组件样式里出现不在阶梯上的字号、不是文字角色的颜色、不是 4 的倍数的间距，就失败（CI 会跑）。
- \`npm run harness -- --render\`：在真实浏览器里量每页的字号、颜色和每行字数，变差就算退步。
- \`npm run test:states\`：逐个控件用键盘聚焦、强制悬停和按下，样式没有变化的就失败。悬停和键盘焦点算失败，按下只提示。
- 动效时长写死（不是 \`var(--dur-*)\`）、曲线写死（不是 \`var(--ease)\` / \`var(--ease-exit)\` / \`var(--ease-move)\`）或缩放越界，\`npm run test:tokens\` 会失败。
- \`python3 scripts/material_matrix.py\`：所有材质组合 × 代表页面的无障碍检查。
`;
writeFileSync("docs/设计规范.md", md);
console.log("docs/设计规范.md 已生成");
