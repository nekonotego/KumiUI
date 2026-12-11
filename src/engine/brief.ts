/**
 * 设计说明 (DESIGN.md): the look the person picked, written so another AI builder can follow it.
 *
 * Paste it into Lovable / v0 / Bolt project knowledge, or drop it in the repo for Cursor / Claude Code, and the
 * pages they make next use these colors, these type roles and sizes, this spacing, and avoid the listed tells.
 * Every number comes from the palette and the token scale the page itself renders with — nothing is invented here.
 * The last section says how the result is checked, so "follows the brief" can be verified, not just claimed.
 */
import { textRoles, palettes, choosePalette, type Palette, type PageKind } from "../theme/palettes";
import { MATERIALS, SURFACES, MOTIONS, PRESETS, recommendStyles, type StylePreset } from "../theme/surface";

export interface BriefInput {
  product?: string;
  intent?: string;
  kind: PageKind;
  palette: Palette;
  preset: StylePreset;
  density: "compact" | "comfortable";
  /** direction name, when it came from one ("稳妥", "紧凑高效", "有个性") */
  direction?: string;
  lang?: "zh" | "en";
}

/** the scales tokens.css renders with, per context (tool body 14px, marketing body 16px) */
const SIZES = {
  tool: { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, "2xl": 24 },
  compact: { xs: 12, sm: 13, md: 14, lg: 16, xl: 18, "2xl": 22 },
  site: { xs: 14, sm: 16, md: 18, lg: 24, xl: 32, "2xl": 44 },
};
const family = (f: string) => f.split(",")[0].replace(/"/g, "").trim();

/** the tells every brief forbids: the ones a builder can act on from words alone (docs/ai-tells.md) */
const AVOID_ZH = [
  "紫色或靛蓝渐变、渐变文字、彩色发光阴影、极光背景",
  "Inter、Geist、Space Grotesk 当主字体",
  "卡片一侧的粗彩色竖条；所有元素同一个超大圆角（超过 16px）",
  "居中大标题加三张一样的图标卡片；图标放在带底色的方块里压在标题上",
  "标题上方的小号全大写眉标、“New”“Beta”胶囊徽章",
  "“10,000+ 用户 · 99% 满意”这种数字横幅；没有数据来源的统计数字",
  "每个按钮都带箭头；01 / 02 / 03 装饰性章节编号；emoji 当图标或标题",
  "“一键”“革命性”“赋能”“无缝”这类空话",
  "滚动时逐块淡入、悬停放大图片、回弹缓动",
  "卡片套卡片；同一种块在一页里重复很多次",
];
const AVOID_EN = [
  "Purple or indigo gradients, gradient text, colored glows, aurora backgrounds",
  "Inter, Geist or Space Grotesk as the main typeface",
  "A thick colored bar on one side of cards; one huge radius (over 16px) on everything",
  "Centered hero plus three identical icon cards; icons in tinted squares above titles",
  "Small all-caps eyebrows above headings, \"New\"/\"Beta\" pills",
  "\"10,000+ users · 99% satisfied\" banners; statistics with no source",
  "An arrow on every button; decorative 01/02/03 section numbers; emoji as icons or headings",
  "Empty words: \"one-click\", \"revolutionary\", \"empower\", \"seamless\"",
  "Fade-in on scroll for every block, zoom-on-hover images, bouncy easing",
  "Cards inside cards; the same block repeated many times on one page",
];

export function designBrief(b: BriefInput): string {
  const en = b.lang === "en";
  const p = b.palette, r = textRoles(p);
  const site = b.kind === "marketing" || b.kind === "content";
  const sz = site ? SIZES.site : b.density === "compact" ? SIZES.compact : SIZES.tool;
  const mat = MATERIALS.find((m) => m.id === b.preset.material)!;
  const sur = SURFACES.find((s) => s.id === b.preset.surface)!;
  const mot = MOTIONS.find((m) => m.id === b.preset.motion)!;
  const radius = Math.min(p.radius, 16);
  const L: string[] = [];
  const t = (zh: string, e: string) => (en ? e : zh);
  const c = en ? ": " : "：";

  L.push(`# ${t("设计说明", "Design brief")}${b.product ? ` · ${b.product}` : ""}`, "");
  L.push(t(
    `给 AI 建站工具（Lovable、v0、Bolt、Cursor、Claude Code）照着做的说明。${b.direction ? `方向：${b.direction}。` : ""}${b.intent ? `页面：${b.intent}。` : ""}下面的颜色、字号、间距都是确定值，请原样使用，不要自己换。`,
    `Instructions for AI builders (Lovable, v0, Bolt, Cursor, Claude Code).${b.direction ? ` Direction: ${b.direction}.` : ""}${b.intent ? ` Page: ${b.intent}.` : ""} The colors, sizes and spacing below are exact; use them as given.`), "");

  L.push(`## ${t("配色（60 / 30 / 10）", "Color (60 / 30 / 10)")}`, "");
  L.push(t("| 角色 | 颜色 | 用在哪 |", "| Role | Color | Where |"), "| --- | --- | --- |");
  L.push(`| ${t("主底色（约 60%）", "Dominant (~60%)")} | \`${p.dominant.bg}\` | ${t("页面背景", "page background")} |`);
  L.push(`| ${t("卡片和面板", "Cards and panels")} | \`${p.dominant.surface}\` | ${t("内容卡片、输入框", "content cards, inputs")} |`);
  L.push(`| ${t("结构色（约 30%）", "Secondary (~30%)")} | \`${p.secondary.bg}\` | ${t("导航、侧栏、少量色带", "navigation, sidebar, at most two bands")} |`);
  L.push(`| ${t("结构色浅版", "Secondary tint")} | \`${p.secondary.tint}\` | ${t("表头、选中行", "table heads, selected rows")} |`);
  L.push(`| ${t("强调色（约 10%）", "Accent (~10%)")} | \`${p.accent.bg}\` | ${t("主按钮、当前项、唯一需要被看到的那一处", "primary button, current item, the one thing that must be seen")} |`);
  L.push(`| ${t("强调色上的字", "Text on accent")} | \`${p.accent.ink}\` | ${t("主按钮文字", "primary button label")} |`);
  L.push(`| ${t("成功 / 警告 / 失败", "Success / warning / error")} | \`${p.semantic.pos}\` / \`${p.semantic.warn}\` / \`${p.semantic.neg}\` | ${t("只表示状态，不做装饰", "status only, never decoration")} |`, "");
  L.push(t("只有一个强调色。不要再加别的颜色；需要区分时用结构色的深浅。", "One accent only. Do not add colors; use shades of the secondary to tell things apart."), "");

  L.push(`## ${t("文字颜色", "Text colors")}`, "");
  L.push(t("| 角色 | 颜色 | 用在哪 |", "| Role | Color | Where |"), "| --- | --- | --- |");
  L.push(`| ${t("主", "Primary")} | \`${r.t1}\` | ${t("标题、正文、数字", "headings, body, numbers")} |`);
  L.push(`| ${t("次", "Secondary")} | \`${r.t2}\` | ${t("标签、说明", "labels, descriptions")} |`);
  L.push(`| ${t("弱", "Muted")} | \`${r.t3}\` | ${t("时间、单位、坐标轴（不要用在正文）", "times, units, axes (never body text)")} |`);
  L.push(`| ${t("强调", "Accent")} | \`${r.accent}\` | ${t("链接", "links")} |`);
  L.push(`| ${t("结构色上的字", "On secondary")} | \`${r.onSec1}\` / \`${r.onSec2}\` | ${t("导航里的主 / 次文字", "primary / secondary text in navigation")} |`, "");
  L.push(t("这些组合都已经算过对比度，正文至少 4.5:1。换底色时要重新算。", "Every pair is already at least 4.5:1 for body text. Recheck if you change a background."), "");

  L.push(`## ${t("字体和字号", "Type")}`, "");
  L.push(`- ${t("标题", "Headings")}${c}${family(p.fonts.display)}`);
  L.push(`- ${t("界面和正文", "Interface and body")}${c}${family(p.fonts.ui)}`);
  L.push(`- ${t("数字（等宽对齐）", "Numbers (tabular)")}${c}${family(p.fonts.num)}, \`font-variant-numeric: tabular-nums\``);
  L.push(`- ${t("中文回退", "CJK fallback")}${c}Hiragino Sans, PingFang SC, Noto Sans CJK SC`, "");
  L.push(t(`只用这 6 个字号（px）：${Object.values(sz).join(" · ")}。正文 ${sz.sm}px，页面标题 ${sz["2xl"]}px，不要出现别的字号。`,
    `Use only these 6 sizes (px): ${Object.values(sz).join(" · ")}. Body ${sz.sm}px, page title ${sz["2xl"]}px, nothing in between.`));
  L.push(t("一行正文不超过 40 个汉字（约 70 个英文字符）。", "Body lines at most 40 CJK characters (about 70 Latin)."), "");

  L.push(`## ${t("间距、圆角、密度", "Spacing, radius, density")}`, "");
  L.push(`- ${t("间距只用 4 的倍数", "Spacing in multiples of 4 only")}${c}4 · 8 · 12 · 16 · 24 · 32 · 48`);
  L.push(`- ${t("区块之间", "Between blocks")}${c}${b.density === "compact" ? 12 : 16}px；${t("卡片内边距", "card padding")}${c}${b.density === "compact" ? 12 : 16}px`);
  L.push(`- ${t("圆角", "Radius")}${c}${radius}px ${t("（按钮、卡片、输入框统一；不要更大）", "(buttons, cards, inputs alike; never larger)")}`);
  L.push(`- ${t("密度", "Density")}${c}${b.density === "compact" ? t("紧凑，字号整体小一档，区块和内边距 12px，一屏放更多行", "compact: one size step smaller, 12px between blocks and inside cards, more rows per screen") : t("舒适，区块和内边距 16px", "comfortable: 16px between blocks and inside cards")}；${t("段落行高 1.6，界面文字 1.5", "paragraph line height 1.6, interface text 1.5")}`, "");

  L.push(`## ${t("风格", "Style")}${c}${b.preset.name}`, "");
  L.push(`- ${t("材质", "Material")} ${mat.name}${c}${mat.effects.join("；")}`);
  L.push(`- ${t("表面", "Surface")} ${sur.name}${c}${sur.effects.join("；")}`);
  L.push(`- ${t("动效", "Motion")} ${mot.name}${c}${mot.effects.join("；")}`);
  L.push(`- ${t("所有动效都要尊重系统的“减少动态效果”设置；只动 transform 和 opacity。", "Every animation honors prefers-reduced-motion; animate transform and opacity only.")}`, "");

  L.push(`## ${t("交互（AI 最常漏掉的）", "Interaction (what AI builders most often skip)")}`, "");
  for (const x of en ? [
    "Every control reachable by keyboard, with a visible focus ring in the accent color.",
    "Every input has a visible label (not only a placeholder).",
    "Forms: on submit, list what is wrong at the top (focus moves there) and next to each field; keep what was typed on failure; show a clear success state.",
    "Menus and popovers say they are open (aria-expanded) and close on Esc; dialogs trap focus and return it.",
    "Every button does something visible within 100 ms (pressed state, spinner or result).",
    "At 390px wide nothing scrolls sideways; tap targets at least 24px (44px for main actions).",
    "Empty data shows a message that says what to do next, never a blank area or “null”.",
  ] : [
    "每个控件都能用键盘到达，焦点有明显的强调色描边。",
    "每个输入框都有看得见的标签，不能只靠占位文字。",
    "表单提交时，在顶部列出要改的地方（焦点移过去），每个字段旁边也写；提交失败时保留已填内容；成功时有明确的完成状态。",
    "菜单和弹层要表明自己已打开（aria-expanded），按 Esc 能关；对话框把焦点留在里面，关掉后还回去。",
    "每个按钮按下后 100 毫秒内要有看得见的反应（按下状态、加载或结果）。",
    "390px 宽时不能左右滚动；可点区域至少 24px，主要操作 44px。",
    "没有数据时写清楚下一步做什么，不能留白，也不能显示 “null”。",
  ]) L.push(`- ${x}`);
  L.push("");

  L.push(`## ${t("不要做", "Do not")}`, "");
  for (const x of en ? AVOID_EN : AVOID_ZH) L.push(`- ${x}`);
  L.push("");

  L.push(`## ${t("怎么验收", "How it is checked")}`, "");
  L.push(t(
    "每次改完用 KumiUI 检查（网页、MCP 的 check_page，或 GitHub Action）。验收标准：0 个错误；字号、文字颜色都在上面的表里；手机宽度不左右滚动；上面“不要做”里的一条都没有。",
    "After each change, run the KumiUI check (web, the check_page MCP tool, or the GitHub Action). Pass means: 0 errors; every size and text color is in the tables above; no sideways scroll at phone width; none of the “Do not” items."), "");
  L.push("```css", `/* ${t("可以直接放进全局样式", "drop into global CSS")} */`, ":root {");
  L.push(`  --bg: ${p.dominant.bg}; --surface: ${p.dominant.surface}; --secondary: ${p.secondary.bg}; --secondary-tint: ${p.secondary.tint};`);
  L.push(`  --accent: ${p.accent.bg}; --on-accent: ${p.accent.ink}; --pos: ${p.semantic.pos}; --warn: ${p.semantic.warn}; --neg: ${p.semantic.neg};`);
  L.push(`  --text-1: ${r.t1}; --text-2: ${r.t2}; --text-3: ${r.t3}; --text-accent: ${r.accent}; --on-secondary-1: ${r.onSec1}; --on-secondary-2: ${r.onSec2};`);
  L.push(`  ${Object.entries(sz).map(([k, v]) => `--fs-${k}: ${v}px;`).join(" ")}`);
  L.push(`  --radius: ${radius}px; --font-display: ${p.fonts.display}; --font-ui: ${p.fonts.ui}; --font-num: ${p.fonts.num};`);
  L.push("}", "```", "");
  return L.join("\n");
}


/** for MCP and HTTP callers: ids in, brief out; anything not given is chosen the same way the composer would */
export function briefFor(o: { intent?: string; kind?: string; palette?: string; style?: string; density?: "compact" | "comfortable"; product?: string; lang?: "zh" | "en" }): string {
  const kind = (["tool", "marketing", "content", "commerce"].includes(o.kind ?? "") ? o.kind : "tool") as PageKind;
  const palette = palettes.find((p) => p.id === o.palette) ?? choosePalette(kind, o.intent ?? "");
  const preset = PRESETS.find((p) => p.id === o.style) ?? recommendStyles(kind, o.intent ?? "", 0)[0] ?? PRESETS[0];
  return designBrief({ intent: o.intent, product: o.product, kind, palette, preset, density: o.density ?? "comfortable", lang: o.lang });
}
export const BRIEF_PALETTES = () => palettes.map((p) => `${p.id} (${p.mode}, ${p.name})`).join("; ");
export const BRIEF_STYLES = () => PRESETS.map((p) => `${p.id} (${p.name})`).join("; ");
