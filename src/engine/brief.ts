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
import { DICT, UI_LANG, trIn } from "../i18n/ui";
const tr = trIn("engine");
import { readIntent } from "./infer";
// the palette library registers itself with choosePalette: a brief for a café gets a café palette, like the app does
import { LIBRARY, libraryFor, tradesOf, type LibraryPalette } from "../theme/library";
import { typeById } from "../theme/type";
import { HERO_LAYOUTS, HERO_PICS, type HeroLayout } from "../catalog/heroLayouts";
import { heroLayoutFor } from "./recipes";
import { affirmed, findTerms } from "./vocab";
import { defs } from "../catalog/defs";
import { BRIEF_CORE, TELLS } from "./craft";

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
  /** first-screen layout a person picked (marketing and content pages) */
  hero?: string;
  /** leave out the "what you can swap" section */
  noOptions?: boolean;
}

/** what each first-screen layout is, in words a builder can follow */
const HERO_NOTE: Record<HeroLayout, [string, string]> = {
  split: [tr("左边标题和按钮，右边内容卡片"), "headline and buttons on the left, a content card on the right"],
  centred: [tr("标题、说明、按钮居中，没有图片"), "headline, lead and buttons centred, no picture"],
  product: [tr("文字在上，下面一张 16:9 的产品截图，带细边框"), "words above, one 16:9 product screenshot below with a hairline border"],
  photo: [tr("整幅照片铺满，压暗后文字叠在左下"), "one photograph edge to edge, darkened, with the words over its lower left"],
  place: [tr("一半文字一半照片，文字下面列营业时间、地址这类事实（最多 4 条）"), "half words, half photograph, with up to 4 facts (hours, address) under the words"],
  collage: [tr("一半文字，一半是一大两小三张图"), "half words, half a collage of one large and two small pictures"],
  editorial: [tr("顶部一条粗线，左边大标题占 8 栏，右边 4 栏放说明和按钮，没有图片"), "a rule across the top, a large headline over 8 columns, lead and buttons in the other 4, no picture"],
  word: [tr("一个很大的词或短语，上下留白很多"), "one very large word or phrase with generous space above and below"],
  film: [tr("文字上方一张 21:9 的宽幅画面"), "a 21:9 wide frame above the words"],
  statement: [tr("一句很重的话，行宽收窄，没有图片"), "one heavy sentence in a narrow measure, no picture"],
  triptych: [tr("文字下面并排三张 3:4 的竖图"), "three 3:4 portrait pictures in a row under the words"],
};
const swatch = (p: Palette) => `\`${p.dominant.bg}\` / \`${p.secondary.bg}\` / \`${p.accent.bg}\``;
/** other palettes that suit the same request: the same trade first, then the built-in ones for this kind of page */
export function paletteOptions(kind: PageKind, intent: string, not: string, n = 3): Palette[] {
  const trades = tradesOf(intent);
  const lib = trades.length ? libraryFor(trades, kind, n + 3, intent).filter((p) => !p.looks.some((l) => l === "single-field" || l === "flat-loud")) : [];
  return [...lib, ...palettes.filter((p) => p.fits.includes(kind))].filter((p, i, a) => p.id !== not && a.findIndex((x) => x.id === p.id) === i).slice(0, n);
}

/** the scales tokens.css renders with, per context (tool body 14px, marketing body 16px) */
const SIZES = {
  tool: { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, "2xl": 24 },
  compact: { xs: 12, sm: 13, md: 14, lg: 16, xl: 18, "2xl": 22 },
  site: { xs: 14, sm: 16, md: 18, lg: 24, xl: 32, "2xl": 44 },
};
const family = (f: string) => f.split(",")[0].replace(/"/g, "").trim();

/** the tells every brief forbids: TELLS in craft.ts, and the same lines in Chinese for a Chinese brief */
const AVOID_ZH = [
  tr("紫色或靛蓝渐变、渐变文字、彩色发光、极光背景"),
  tr("奶油底配高反差衬线和陶土色；近黑底配一个霓虹色"),
  tr("因为最先想到就用 Inter、Geist、Space Grotesk、Instrument Serif、Playfair、Fraunces"),
  tr("居中标题、两个按钮，下面三张一样的图标卡片；图标放在带底色的方块里"),
  tr("什么都用同一种圆角软阴影卡片；卡片套卡片；卡片一侧的粗彩条"),
  tr("每个标题上面都有小号大写字、胶囊或 01 / 02 / 03；标题里单独一个词换色或斜体"),
  tr("每个按钮带箭头；emoji 当图标；到处是圆点和间隔点"),
  tr("“10,000+ 满意客户”、没人给过的星级和好评"),
  tr("“无缝”“赋能”“一键”“不只是……更是……”，放在哪个网站都成立的标题"),
  tr("每一块滚动时都淡入上移、悬停放大图片、弹跳"),
  tr("一条有色、一条白、再一条有色地往下排"),
];

/** BRIEF_CORE in Chinese, in the same order */
const CORE_ZH = [
  tr("先弄懂：当自己是第一次听说的人，按顺序写出会问的 6 到 12 个问题。"),
  tr("找一个只属于这一页的主意：来自这门生意里指得出来的东西，不是“品质”“现代”“温暖”这类词。"),
  tr("整页一起构图，不是一块一块往下堆：只有一样最大，就是最重要的那样，旁边都安静。"),
  tr("只留能帮人决定的字：大字或它旁边那一行说清楚这是什么。"),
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
  // Sections are collected by slot and put out in the order the DESIGN.md format asks for (github.com/google-labs-code/
  // design.md: Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Motion, Components, Do's and Don'ts),
  // so tools that read that format find them; what the format has no name for comes after.
  type Slot = "overview" | "colors" | "typography" | "layout" | "elevation" | "shapes" | "motion" | "components" | "donts" | "check" | "options";
  const blocks = {} as Record<Slot, string[]>;
  let L: string[] = [];
  const sec = (slot: Slot) => { L = blocks[slot] ??= []; };
  const t = (zh: string, e: string) => (en ? e : zh);
  // style names and effects were put into words when the app loaded, in its own language: an English brief asked of a
  // Chinese-language server reads them back through the dictionary
  const E = (x: string) => (en && UI_LANG === "zh" ? DICT.en[x] ?? x : x);
  const latin = en || UI_LANG === "en" || UI_LANG === "es";
  const c = latin ? ": " : "：", semi = latin ? "; " : "；";

  const title = "# " + (t(tr("设计说明"), "Design brief")) + (b.product ? ` · ${b.product}` : "");
  sec("overview");
  L.push(t(
    tr("给 AI 建站工具（Lovable、v0、Bolt、Cursor、Claude Code）照着做的说明。") + (b.direction ? tr("方向：{direction}。", { direction: b.direction }) : "") + (b.intent ? tr("页面：{intent}。", { intent: b.intent }) : "") + tr("下面的颜色、字号、间距都是确定值，请原样使用，不要自己换。"),
    `Instructions for AI builders (Lovable, v0, Bolt, Cursor, Claude Code).${b.direction ? ` Direction: ${b.direction}.` : ""}${b.intent ? ` Page: ${b.intent}.` : ""} The colors, sizes and spacing below are exact; use them as given.`), "");

  if (site) {
    L.push("### " + t(tr("动手之前先定这几件"), "Settle these before building"), "");
    L.push(...(en ? BRIEF_CORE.map((x) => `- ${x.title}: ${x.line}`) : CORE_ZH.map((x) => `- ${x}`)), "");
    L.push(t(tr("整套做法和每个主题的细则：MCP 的 design_guide。"), "The whole way of working, and the details by topic: the design_guide MCP tool."), "");
  }

  sec("colors");
  L.push(t(tr("60 / 30 / 10：主底色约六成，结构色约三成，强调色约一成。"), "60 / 30 / 10: about six tenths dominant, three tenths secondary, one tenth accent."), "");
  L.push(t(tr("| 角色 | 颜色 | 用在哪 |"), "| Role | Color | Where |"), "| --- | --- | --- |");
  L.push(("| " + (t(tr("主底色（约 60%）"), "Dominant (~60%)")) + " | `" + (p.dominant.bg) + "` | " + (t(tr("页面背景"), "page background")) + " |"));
  L.push(("| " + (t(tr("卡片和面板"), "Cards and panels")) + " | `" + (p.dominant.surface) + "` | " + (t(tr("内容卡片、输入框"), "content cards, inputs")) + " |"));
  L.push(("| " + (t(tr("结构色（约 30%）"), "Secondary (~30%)")) + " | `" + (p.secondary.bg) + "` | " + (t(tr("导航、侧栏、少量色带"), "navigation, sidebar, at most two bands")) + " |"));
  L.push(("| " + (t(tr("结构色浅版"), "Secondary tint")) + " | `" + (p.secondary.tint) + "` | " + (t(tr("表头、选中行"), "table heads, selected rows")) + " |"));
  L.push(("| " + (t(tr("强调色（约 10%）"), "Accent (~10%)")) + " | `" + (p.accent.bg) + "` | " + (t(tr("主按钮、当前项、唯一需要被看到的那一处"), "primary button, current item, the one thing that must be seen")) + " |"));
  L.push(("| " + (t(tr("强调色上的字"), "Text on accent")) + " | `" + (p.accent.ink) + "` | " + (t(tr("主按钮文字"), "primary button label")) + " |"));
  L.push(("| " + (t(tr("成功 / 警告 / 失败"), "Success / warning / error")) + " | `" + (p.semantic.pos) + "` / `" + (p.semantic.warn) + "` / `" + (p.semantic.neg) + "` | " + (t(tr("只表示状态，不做装饰"), "status only, never decoration")) + " |"), "");
  L.push(t(tr("只有一个强调色。不要再加别的颜色；需要区分时用结构色的深浅。"), "One accent only. Do not add colors; use shades of the secondary to tell things apart."), "");

  L.push(("### " + (t(tr("文字颜色"), "Text colors"))), "");
  L.push(t(tr("| 角色 | 颜色 | 用在哪 |"), "| Role | Color | Where |"), "| --- | --- | --- |");
  L.push(("| " + (t(tr("主"), "Primary")) + " | `" + (r.t1) + "` | " + (t(tr("标题、正文、数字"), "headings, body, numbers")) + " |"));
  L.push(("| " + (t(tr("次"), "Secondary")) + " | `" + (r.t2) + "` | " + (t(tr("标签、说明"), "labels, descriptions")) + " |"));
  L.push(("| " + (t(tr("弱"), "Muted")) + " | `" + (r.t3) + "` | " + (t(tr("时间、单位、坐标轴（不要用在正文）"), "times, units, axes (never body text)")) + " |"));
  L.push(("| " + (t(tr("强调"), "Accent")) + " | `" + (r.accent) + "` | " + (t(tr("链接"), "links")) + " |"));
  L.push(("| " + (t(tr("结构色上的字"), "On secondary")) + " | `" + (r.onSec1) + "` / `" + (r.onSec2) + "` | " + (t(tr("导航里的主 / 次文字"), "primary / secondary text in navigation")) + " |"), "");
  L.push(t(tr("这些组合都已经算过对比度，正文至少 4.5:1。换底色时要重新算。"), "Every pair is already at least 4.5:1 for body text. Recheck if you change a background."), "");

  sec("typography");
  L.push(("- " + (t(tr("标题"), "Headings")) + (c) + (family(p.fonts.display))));
  L.push(("- " + (t(tr("界面和正文"), "Interface and body")) + (c) + (family(p.fonts.ui))));
  L.push(("- " + (t(tr("数字（等宽对齐）"), "Numbers (tabular)")) + (c) + (family(p.fonts.num)) + ", `font-variant-numeric: tabular-nums`"));
  L.push(("- " + (t(tr("中文回退"), "CJK fallback")) + (c) + "Hiragino Sans, PingFang SC, Noto Sans CJK SC"));
  const pair = (p as Partial<LibraryPalette>).type ? typeById((p as LibraryPalette).type) : undefined;
  L.push(("- " + t(tr("字体都是开源的（SIL OFL）。用 Fontsource 的 npm 包随应用打包，不要从外部字体服务加载"), "Every face is open source (SIL OFL). Bundle it with the app from the Fontsource npm packages; do not load it from an outside font service")
    + (pair?.load.length ? (c) + pair.load.map((f) => "`@fontsource" + (f === "zilla-slab" ? "" : "-variable") + "/" + f + "`").join(", ") : (latin ? "." : "。"))), "");
  L.push(t(tr("只用这 6 个字号（px）：{sizes}。正文 {body}px，页面标题 {title}px，不要出现别的字号。", { sizes: Object.values(sz).join(" · "), body: sz.sm, title: sz["2xl"] }),
    `Use only these 6 sizes (px): ${Object.values(sz).join(" · ")}. Body ${sz.sm}px, page title ${sz["2xl"]}px, nothing in between.`));
  if (site) L.push(t(tr("另外，首屏那一行最大的字可以放大到 88px（手机 44px），全页只有这一处。"), "Besides these, the one display line on the first screen may go up to 88px (44px on a phone), once on the page."));
  L.push(t(tr("一行正文不超过 40 个汉字（约 70 个英文字符）。"), "Body lines at most 40 CJK characters (about 70 Latin)."), "");

  sec("layout");
  L.push(("- " + (t(tr("间距只用 4 的倍数"), "Spacing in multiples of 4 only")) + (c) + "4 · 8 · 12 · 16 · 24 · 32 · 48"));
  L.push(("- " + (t(tr("区块之间"), "Between blocks")) + (c) + (b.density === "compact" ? 12 : 16) + "px" + (semi) + (t(tr("卡片内边距"), "card padding")) + (c) + (b.density === "compact" ? 12 : 16) + "px"));
  L.push(("- " + (t(tr("密度"), "Density")) + (c) + (b.density === "compact" ? t(tr("紧凑，字号整体小一档，区块和内边距 12px，一屏放更多行"), "compact: one size step smaller, 12px between blocks and inside cards, more rows per screen") : t(tr("舒适，区块和内边距 16px"), "comfortable: 16px between blocks and inside cards")) + (semi) + (t(tr("段落行高 1.6，界面文字 1.5"), "paragraph line height 1.6, interface text 1.5"))), "");

  L.push("");
  sec("shapes");
  L.push(("- " + (t(tr("圆角"), "Radius")) + (c) + (radius) + "px " + (t(tr("（按钮、卡片、输入框统一；不要更大）"), "(buttons, cards, inputs alike; never larger)"))), "");
  sec("elevation");
  L.push((t(tr("风格"), "Style")) + (c) + E(b.preset.name), "");
  L.push(("- " + (t(tr("材质"), "Material")) + " " + E(mat.name) + (c) + (mat.effects.map(E).join(semi))));
  L.push(("- " + (t(tr("表面"), "Surface")) + " " + E(sur.name) + (c) + (sur.effects.map(E).join(semi))));
  L.push("");
  sec("motion");
  L.push(("- " + (t(tr("动效"), "Motion")) + " " + E(mot.name) + (c) + (mot.effects.map(E).join(semi))));
  L.push(("- " + (t(tr("所有动效都要尊重系统的“减少动态效果”设置；只动 transform 和 opacity。"), "Every animation honors prefers-reduced-motion; animate transform and opacity only."))));
  {
    L.push(("- " + t(tr("时长只用三档：120 / 200 / 320ms。进场用 cubic-bezier(.2, 0, 0, 1)，离场用 cubic-bezier(.4, 0, 1, 1)，已在屏幕上的东西移动用 cubic-bezier(.4, 0, .2, 1)；不要用 linear。"),
      "Three durations only: 120 / 200 / 320ms. Arriving: cubic-bezier(.2, 0, 0, 1); leaving: cubic-bezier(.4, 0, 1, 1); something already on screen moving: cubic-bezier(.4, 0, .2, 1). Never linear.")));
    L.push(("- " + t(tr("位移只用 4 / 8 / 16px，缩放在 0.96 到 1.05 之间。"), "Travel 4 / 8 / 16px only; scale stays between 0.96 and 1.05.")));
    L.push(("- " + t(tr("每个动效只问一句：动完这一下，看的人明白刚才发生了什么吗？不明白就删掉。"), "One question for every motion: after it moves, does the person know what just happened? If not, remove it.")));
  }
  L.push("");

  if (site) {
    const picked = ((HERO_LAYOUTS as readonly string[]).includes(b.hero ?? "") ? b.hero : heroLayoutFor(`${readIntent(b.intent ?? "")} ${b.intent ?? ""}`) ?? "split") as HeroLayout;
    sec("components");
    L.push(("### " + t(tr("首屏"), "First screen")), "");
    L.push(t(tr("用“{id}”布局：{what}。", { id: picked, what: HERO_NOTE[picked][0] }), `Use the “${picked}” layout: ${HERO_NOTE[picked][1]}.`));
    L.push(t(tr("首屏只有一个主按钮；标题说清楚这是什么、给谁用，不写口号。"), "One primary button on the first screen; the headline says what this is and who it is for, not a slogan."));
    if (HERO_PICS[picked]) L.push(t(tr("这个布局需要 {n} 张真实图片，每张都要写替代文字。没有图片就换成不需要图片的布局，不要用库存图或 AI 生成的图充数。", { n: HERO_PICS[picked] }),
      `This layout needs ${HERO_PICS[picked]} real picture${HERO_PICS[picked] > 1 ? "s" : ""}, each with alt text. With no picture, switch to a layout that needs none; do not fill it with stock or generated images.`));
    L.push("");
  }

  const terms = findTerms(affirmed(b.intent ?? "")).filter((x) => x.how.kind === "use").slice(0, 8);
  if (terms.length) {
    sec("components");
    L.push(("### " + t(tr("需求里点名的组件"), "Components the request names")), "");
    for (const x of terms) {
      const comps = (x.how as { components: string[] }).components, show = comps.some((n) => defs[n]?.meta.tier === "showcase");
      L.push("- " + t(x.zh, x.en) + (c) + comps.map((n) => "`" + n + "`").join(t(tr(" 或 "), " or ")) + (show ? t(tr("（展示级：只在明确要求时用，检查照样会提示）"), " (showcase tier: only when asked for; the check still reports it)") : ""));
    }
    L.push("");
  }

  sec("components");
  L.push(("### " + (t(tr("交互（AI 最常漏掉的）"), "Interaction (what AI builders most often skip)"))), "");
  for (const x of en ? [
    "Every control reachable by keyboard, with a visible focus ring in the accent color.",
    "Every input has a visible label (not only a placeholder).",
    "Forms: on submit, list what is wrong at the top (focus moves there) and next to each field; keep what was typed on failure; show a clear success state.",
    "Menus and popovers say they are open (aria-expanded) and close on Esc; dialogs trap focus and return it.",
    "Every button does something visible within 100 ms (pressed state, spinner or result).",
    "At 390px wide nothing scrolls sideways; tap targets at least 24px (44px for main actions).",
    "Empty data shows a message that says what to do next, never a blank area or “null”.",
  ] : [
    tr("每个控件都能用键盘到达，焦点有明显的强调色描边。"),
    tr("每个输入框都有看得见的标签，不能只靠占位文字。"),
    tr("表单提交时，在顶部列出要改的地方（焦点移过去），每个字段旁边也写；提交失败时保留已填内容；成功时有明确的完成状态。"),
    tr("菜单和弹层要表明自己已打开（aria-expanded），按 Esc 能关；对话框把焦点留在里面，关掉后还回去。"),
    tr("每个按钮按下后 100 毫秒内要有看得见的反应（按下状态、加载或结果）。"),
    tr("390px 宽时不能左右滚动；可点区域至少 24px，主要操作 44px。"),
    tr("没有数据时写清楚下一步做什么，不能留白，也不能显示 “null”。"),
  ]) L.push(`- ${x}`);
  L.push("");

  sec("donts");
  for (const x of en ? TELLS : AVOID_ZH) L.push(`- ${x}`);
  L.push("");
  L.push(t(tr("例外：渐变标题、发光卡片、磁性按钮、光标圆环、滚动显现、视差、透明玻璃这七种效果，只有人明确点名要求时才用。用的时候要守住：渐变下面是真实文字，系统光标保留，“减少动态效果”和触屏下不动，内容不能只在悬停时才出现。检查仍然会把它们报成“像模板”，这是有意的。"),
    "Exception: gradient headline, glow card, magnetic button, cursor ring, scroll reveal, parallax and clear glass are used only when a person asks for one by name. When used: real text under the gradient, the system pointer stays, nothing moves under reduced motion or on touch, and no content exists only on hover. The check still reports them as template-like; that is intended."), "");

  sec("check");
  L.push(t(
    tr("每次改完用 KumiUI 检查（网页、MCP 的 check_page，或 GitHub Action）。验收标准：0 个错误；字号、文字颜色都在上面的表里；1440、1024、768、390 四个宽度都不左右滚动；上面“不要做”里的一条都没有。"),
    "After each change, run the KumiUI check (web, the check_page MCP tool, or the GitHub Action). Pass means: 0 errors; every size and text color is in the tables above; no sideways scroll at 1440, 1024, 768 or 390 wide; none of the “Do not” items."), "");
  L.push("```css", ("/* " + (t(tr("可以直接放进全局样式"), "drop into global CSS")) + " */"), ":root {");
  L.push(`  --bg: ${p.dominant.bg}; --surface: ${p.dominant.surface}; --secondary: ${p.secondary.bg}; --secondary-tint: ${p.secondary.tint};`);
  L.push(`  --accent: ${p.accent.bg}; --on-accent: ${p.accent.ink}; --pos: ${p.semantic.pos}; --warn: ${p.semantic.warn}; --neg: ${p.semantic.neg};`);
  L.push(`  --text-1: ${r.t1}; --text-2: ${r.t2}; --text-3: ${r.t3}; --text-accent: ${r.accent}; --on-secondary-1: ${r.onSec1}; --on-secondary-2: ${r.onSec2};`);
  L.push(`  ${Object.entries(sz).map(([k, v]) => `--fs-${k}: ${v}px;`).join(" ")}`);
  L.push(`  --radius: ${radius}px; --font-display: ${p.fonts.display}; --font-ui: ${p.fonts.ui}; --font-num: ${p.fonts.num};`);
  L.push("}", "```", "");

  if (!b.noOptions) {
    const alts = paletteOptions(b.kind, `${readIntent(b.intent ?? "")} ${b.intent ?? ""}`, p.id);
    const styles = recommendStyles(b.kind, readIntent(b.intent ?? ""), 0).filter((x) => x.id !== b.preset.id).slice(0, 2);
    const heroes = site ? (["split", "centred", "editorial", "statement", "product", "photo"] as HeroLayout[]).filter((h) => h !== (b.hero ?? heroLayoutFor(`${readIntent(b.intent ?? "")} ${b.intent ?? ""}`) ?? "split")).slice(0, 4) : [];
    sec("options");
    L.push(t(tr("上面是一套完整的选择。想换其中一项，用下面的编号重新生成这份说明（MCP 的 design_brief，或工作室里选），不要自己混着改颜色。"),
      "The above is one complete set of choices. To change one, regenerate this brief with an id below (the design_brief MCP tool, or pick in the Studio) rather than mixing colors by hand."), "");
    if (alts.length) {
      L.push(t(tr("| 配色（palette） | 名称 | 主底色 / 结构色 / 强调色 |"), "| Palette | Name | Dominant / secondary / accent |"), "| --- | --- | --- |");
      for (const a of alts) L.push("| `" + a.id + "` | " + a.name + " | " + swatch(a) + " |");
      L.push("");
    }
    if (styles.length) L.push(("- " + t(tr("风格（style）"), "Style") + (c) + styles.map((x) => "`" + x.id + "` " + E(x.name)).join(semi)));
    L.push(("- " + t(tr("密度（density）"), "Density") + (c) + "`" + (b.density === "compact" ? "comfortable" : "compact") + "`"));
    if (heroes.length) L.push(("- " + t(tr("首屏布局（hero）"), "First screen (hero)") + (c) + heroes.map((h) => "`" + h + "` " + HERO_NOTE[h][en ? 1 : 0]).join(semi)));
    L.push("");
  }
  const HEAD: Record<Slot, [string, string]> = {
    overview: [tr("概览"), "Overview"], colors: [tr("配色（60 / 30 / 10）"), "Colors"], typography: [tr("字体和字号"), "Typography"], layout: [tr("间距和密度"), "Layout"],
    elevation: [tr("材质和层次"), "Elevation & Depth"], shapes: [tr("圆角"), "Shapes"], motion: [tr("动效"), "Motion"], components: [tr("组件和交互"), "Components"], donts: [tr("不要做"), "Do's and Don'ts"],
    check: [tr("怎么验收"), "How it is checked"], options: [tr("可以换的选项"), "What you can swap"],
  };
  const order: Slot[] = ["overview", "colors", "typography", "layout", "elevation", "shapes", "motion", "components", "donts", "check", "options"];
  const body = order.filter((k) => blocks[k]?.length).flatMap((k) => ["## " + t(HEAD[k][0], HEAD[k][1]), "", ...blocks[k]]);
  return [frontMatter(b, { r, sz, radius, site, en }), title, "", ...body].join("\n").replace(/\n{3,}/g, "\n\n");
}

/** YAML front matter in the DESIGN.md format: the same values as the tables below, as tokens a tool can read */
function frontMatter(b: BriefInput, x: { r: ReturnType<typeof textRoles>; sz: Record<string, number>; radius: number; site: boolean; en: boolean }): string {
  const p = b.palette, q = (v: string) => JSON.stringify(v), fam = (f: string) => q(f.replace(/"/g, "'"));
  const lh = x.site ? 1.6 : 1.5;
  const name = b.product || (x.en ? "Design brief" : tr("设计说明"));
  const why = x.en ? "Copy rules are in Do's and Don'ts" : tr("文案规则写在“不要做”里");
  const type = (name: string, f: string, size: number, weight: number, line: number, extra = "") => `  ${name}:\n    fontFamily: ${fam(f)}\n    fontSize: ${size}px\n    fontWeight: ${weight}\n    lineHeight: ${line}${extra}`;
  const Y = [
    "---", "version: alpha", "name: " + q(name),
    ...(b.intent ? [`description: ${q(b.intent.replace(/\s+/g, " ").slice(0, 200))}`] : []),
    "colors:",
    ...Object.entries({ primary: p.accent.bg, "on-primary": p.accent.ink, background: p.dominant.bg, surface: p.dominant.surface, secondary: p.secondary.bg, "secondary-tint": p.secondary.tint,
      "on-secondary": x.r.onSec1, "on-secondary-muted": x.r.onSec2, text: x.r.t1, "text-secondary": x.r.t2, "text-muted": x.r.t3, link: x.r.accent, success: p.semantic.pos, warning: p.semantic.warn, error: p.semantic.neg }).map(([k, v]) => `  ${k}: ${q(v)}`),
    "typography:",
    type("display", p.fonts.display, x.sz["2xl"], 600, 1.2), type("title", p.fonts.display, x.sz.xl, 600, 1.3), type("heading", p.fonts.ui, x.sz.lg, 600, 1.4), type("lead", p.fonts.ui, x.sz.md, 400, lh),
    type("body", p.fonts.ui, x.sz.sm, 400, lh), type("label", p.fonts.ui, x.sz.xs, 500, 1.4), type("numeric", p.fonts.num, x.sz.sm, 500, 1.4, `\n    fontFeature: "'tnum' 1"`),
    "spacing:", ...[["xs", 4], ["sm", 8], ["md", 12], ["lg", 16], ["xl", 24], ["2xl", 32], ["3xl", 48]].map(([k, v]) => `  ${JSON.stringify(k)}: ${v}px`),
    `  gutter: ${b.density === "compact" ? 12 : 16}px`,
    "rounded:", `  md: ${x.radius}px`,
    "motion:",
    `  fast:\n    duration: 120ms\n    timingFunction: "cubic-bezier(.2, 0, 0, 1)"`, `  base:\n    duration: 200ms\n    timingFunction: "cubic-bezier(.2, 0, 0, 1)"`, `  slow:\n    duration: 320ms\n    timingFunction: "cubic-bezier(.2, 0, 0, 1)"`,
    `  exit:\n    duration: 200ms\n    timingFunction: "cubic-bezier(.4, 0, 1, 1)"`, `  move:\n    duration: 200ms\n    timingFunction: "cubic-bezier(.4, 0, .2, 1)"`,
    "components:",
    `  button-primary:\n    backgroundColor: "{colors.primary}"\n    textColor: "{colors.on-primary}"\n    typography: "{typography.body}"\n    rounded: "{rounded.md}"`,
    `  card:\n    backgroundColor: "{colors.surface}"\n    textColor: "{colors.text}"\n    rounded: "{rounded.md}"\n    padding: ${b.density === "compact" ? 12 : 16}px`,
    `  navigation:\n    backgroundColor: "{colors.secondary}"\n    textColor: "{colors.on-secondary}"`,
    "omitted:",
    "  - section: \"Voice & Content Strategy\"\n    reason: " + q(why),
    // a Chinese brief keeps Chinese headings; the tokens above are the same in any language
    ...(x.en ? [] : ["Overview", "Colors", "Typography", "Layout", "Elevation & Depth", "Shapes", "Motion & Micro-interaction", "Components", "Do's and Don'ts"].map((n) => `  - section: ${q(n)}\n    reason: "written under a Chinese heading below"`)),
    "---", "",
  ];
  return Y.join("\n");
}


/** for MCP and HTTP callers: ids in, brief out; anything not given is chosen the same way the composer would */
export function briefFor(o: { intent?: string; kind?: string; palette?: string; style?: string; density?: "compact" | "comfortable"; product?: string; lang?: "zh" | "en"; hero?: string }): string {
  const kind = (["tool", "marketing", "content", "commerce"].includes(o.kind ?? "") ? o.kind : "tool") as PageKind;
  const words = readIntent(o.intent ?? ""); // English / Japanese requests read with the same keywords
  // the trade is read from the person's own words as well as the keywords the request maps to
  const palette = palettes.find((p) => p.id === o.palette) ?? LIBRARY.find((p) => p.id === o.palette) ?? choosePalette(kind, `${words} ${o.intent ?? ""}`);
  const preset = PRESETS.find((p) => p.id === o.style) ?? recommendStyles(kind, words, 0)[0] ?? PRESETS[0];
  return designBrief({ intent: o.intent, product: o.product, kind, palette, preset, density: o.density ?? "comfortable", lang: o.lang, hero: o.hero });
}
export const BRIEF_PALETTES = () => palettes.map((p) => `${p.id} (${p.mode}, ${p.name})`).join("; ") + `; plus ${LIBRARY.length} more by trade with ids starting "lib-" (list_palettes shows them)`;
export const BRIEF_HEROES = () => HERO_LAYOUTS.join(", ");
/** palettes for a request or a trade, one line each: for agents choosing before they ask for a brief */
export function listPalettes(o: { intent?: string; trade?: string; kind?: string; limit?: number }): string {
  const kind = (["tool", "marketing", "content", "commerce"].includes(o.kind ?? "") ? o.kind : undefined) as PageKind | undefined;
  const trades = [...tradesOf(`${readIntent(o.intent ?? "")} ${o.intent ?? ""}`), ...tradesOf(o.trade ?? "")].filter((t, i, a) => a.indexOf(t) === i);
  const named = LIBRARY.filter((p) => o.trade && p.trades.includes(o.trade as never));
  const lib = [...named, ...(trades.length ? libraryFor(trades, kind ?? "marketing", 12, o.intent ?? o.trade ?? "") : [])].filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i);
  const builtIn = palettes.filter((p) => !kind || p.fits.includes(kind));
  const line = (p: Palette) => `${p.id} | ${p.name} | ${p.mode} | ${p.dominant.bg} ${p.secondary.bg} ${p.accent.bg} | ${(p as Partial<LibraryPalette>).trades?.join(",") ?? "built-in"}${(p as Partial<LibraryPalette>).looks?.some((l) => l === "single-field" || l === "flat-loud") ? " | loud: a person picks it, never chosen automatically" : ""}`;
  const rows = [...lib, ...builtIn].slice(0, Math.min(Math.max(o.limit ?? 12, 1), 30));
  return ["id | name | mode | dominant secondary accent | trades", ...rows.map(line), "", `Trades: ${[...new Set(LIBRARY.flatMap((p) => p.trades))].sort().join(", ")}. Pass an id as "palette" to design_brief.`].join("\n");
}
export const BRIEF_STYLES = () => PRESETS.map((p) => `${p.id} (${p.name})`).join("; ");
