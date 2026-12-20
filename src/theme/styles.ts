/**
 * Style packs: a whole look, not a palette. Each pack fixes the ground (colour, texture, gradient or glass), the display
 * and text faces, borders, corner radius, shadows, the surface of cards and buttons, one or two signature details, which
 * first screens and section layouts it prefers, how it moves, and the recipe written out the way a designer would brief
 * it (ground → type → edges and depth → signature → structure → motion). The CSS for each lives in kumi.css under
 * `.k-site[data-kstyle=<id>]`; the Site component carries the id (`kstyle`), so it survives export, sharing and editing.
 *
 * Where a pack uses glass on content or a gradient ground, that is the pack's declared material, not decoration added
 * on its own: text on it is still held to 4.5:1 (the pack's palette is checked like any other, and glass carries an
 * opaque fallback for browsers without backdrop-filter and for prefers-reduced-transparency).
 *
 * The research behind the list: the nine-style video in the person's notes (Swiss, neo-brutalism, editorial, glass,
 * Japanese minimal, Y2K, terminal, bento, hand-drawn), a ten-style encyclopedia (aurora, dark-mode systems,
 * claymorphism), risograph references (halftone, grain, misregistration) and 2026 trend writing (tactile realism,
 * nature-inspired, barely-there UI). The values are ours.
 */
import type { Palette } from "./palettes";
import { checkPalette, libraryRegistry } from "./palettes";
import type { Material, MotionLevel, Surface } from "./surface";
import type { HeroLayout } from "../catalog/heroLayouts";
import type { SitePlan } from "../engine/intake";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

export interface StylePack {
  id: string; name: string; en: string;
  palette: Palette; type: string;
  material: Material; surface: Surface; motion: MotionLevel; density: "compact" | "comfortable";
  /** first screens it is drawn for, text-led first (a picture layout is still only used with the person's pictures) */
  hero: HeroLayout[];
  /** its default section tones and layouts; a model's plan can still change them */
  plan: SitePlan;
  /** trades it suits best (a hint for the model, never a rule) */
  fits: string[];
  /** the recipe, in plain words, for the model and for a person who wants to brief another tool */
  recipe: string;
  /** the one or two things that make it recognisable */
  signature: string[];
}

const LIGHT_SEM = { pos: "#2e6b45", neg: "#a63d2c", warn: "#76550d" }; // a shade deeper than the app's warn: the packs' tints are warmer
const DARK_SEM = { pos: "#7ee2a8", neg: "#ff9a8f", warn: "#ffd27a" };
const pal = (id: string, name: string, mode: Palette["mode"], d: [string, string, string], s: [string, string, string], a: [string, string], radius: number, dark = false, fonts = { display: "", ui: "", num: "" }): Palette => ({
  id: `style-${id}`, name, mode, fits: ["marketing", "commerce"], note: "",
  dominant: { bg: d[0], surface: d[1], ink: d[2] }, secondary: { bg: s[0], ink: s[1], tint: s[2] }, accent: { bg: a[0], ink: a[1] },
  semantic: dark ? DARK_SEM : LIGHT_SEM, fonts, radius,
});

export const STYLES: StylePack[] = [
  { id: "swiss", name: tr("瑞士网格"), en: "Swiss grid", type: "swiss",
    palette: pal("swiss", "Swiss", "light", ["#f5f3ee", "#ffffff", "#111111"], ["#111111", "#f5f3ee", "#e9e6df"], ["#d52b1e", "#ffffff"], 0),
    material: "solid", surface: "flat", motion: "standard", density: "comfortable", hero: ["statement", "word", "split", "photo"],
    plan: { tone: { offers: "plain", visit: "deep" }, look: { offers: "columns", visit: "row" } }, fits: ["studio", "agency", "cafe", "devtool"],
    recipe: "米白底配 12 栏网格的细线；标题用 Host Grotesk 粗体，特大、左对齐、字距收紧；只用黑、米白和一个信号红。不用圆角和阴影，层级只靠字号和留白。招牌：一个完整的大红圆，版块之间用 2px 黑色粗线分开。", // i18n-skip: read by the model only
    signature: [tr("大红圆"), tr("网格细线"), tr("粗线分隔")] },
  { id: "brutal", name: tr("新粗野"), en: "Neo-brutalism", type: "archivo",
    palette: pal("brutal", "Neo-brutal", "light", ["#fff4d6", "#ffffff", "#111111"], ["#ffd23f", "#111111", "#ffe9a0"], ["#e04a28", "#111111"], 12),
    material: "solid", surface: "outline", motion: "expressive", density: "comfortable", hero: ["word", "split", "product"],
    plan: { tone: { offers: "tint", visit: "wash" }, look: { offers: "cards", team: "columns", visit: "row" } }, fits: ["restaurant", "game", "consumer-product", "retail"],
    recipe: "奶油底；所有卡片和按钮都是 3px 黑边、12px 圆角、6px 6px 0 的黑色硬投影；标题用 Archivo 加宽特粗，名字下面垫一块黄色荧光笔；按下时投影归零、按钮下沉到投影的位置。", // i18n-skip: read by the model only
    signature: [tr("硬投影"), tr("黄色荧光笔"), tr("按下归零")] },
  { id: "editorial", name: tr("杂志编排"), en: "Editorial", type: "bodoni",
    palette: pal("editorial", "Editorial", "light", ["#f2ece1", "#f8f4ec", "#1d1915"], ["#1d1915", "#f2ece1", "#e7dcc8"], ["#a2381f", "#ffffff"], 0),
    material: "solid", surface: "flat", motion: "quiet", density: "comfortable", hero: ["editorial", "photo", "statement"],
    plan: { tone: { offers: "plain", visit: "tint" }, look: { offers: "lines", team: "names", visit: "split" } }, fits: ["cafe", "restaurant", "hotel", "wedding", "wellness", "law"],
    recipe: "纸色底；大标题用 Bodoni Moda 高反差衬线，介绍用斜体，正文用 Literata；版块之间只用 1px 细线；价目做成带点线引导的目录；标题前有期号式的小字和一条粗线。", // i18n-skip: read by the model only
    signature: [tr("点线引导的目录"), tr("斜体导语"), tr("期号小字")] },
  { id: "washi", name: tr("和纸极简"), en: "Washi minimal", type: "mincho",
    palette: pal("washi", "Washi", "light", ["#f6f3ec", "#fbf9f4", "#2a2724"], ["#ede7db", "#2a2724", "#efe9de"], ["#b23b26", "#ffffff"], 2),
    material: "solid", surface: "flat", motion: "quiet", density: "comfortable", hero: ["place", "editorial", "photo"],
    plan: { tone: { offers: "plain", team: "plain", visit: "tint" }, look: { offers: "lines", team: "names", visit: "stack" } }, fits: ["cafe", "hotel", "wellness", "studio", "workshop"],
    recipe: "和纸色底，带极淡的纸纹；大面积留白、不对称；店名用明朝体竖排，旁边一枚朱红印章；字号小、字距宽；按钮只用 1px 细线框，没有填色。", // i18n-skip: read by the model only
    signature: [tr("竖排店名"), tr("朱红印章"), tr("纸纹")] },
  { id: "bento", name: tr("便当格"), en: "Bento grid", type: "onest",
    palette: pal("bento", "Bento", "light", ["#eeede8", "#ffffff", "#151515"], ["#1f1f1f", "#f5f5f2", "#ffd9c2"], ["#c9401a", "#ffffff"], 24),
    material: "solid", surface: "paper", motion: "standard", density: "compact", hero: ["split", "product", "photo"],
    plan: { tone: { offers: "plain", visit: "deep" }, look: { offers: "tiles", team: "columns", visit: "stack" } }, fits: ["cafe", "saas", "ai", "consumer-product", "bakery"],
    recipe: "浅灰底；整页切成大小不一的圆角格子（圆角 24px、间距 12px），一个大格做主角，营业时间单独一个深色格、数字特大；格子在白、深灰和蜜桃之间交替，只留一个橙色重点。", // i18n-skip: read by the model only
    signature: [tr("大小不一的格子"), tr("深色时间格"), tr("一个橙色重点")] },
  { id: "glass", name: tr("液态玻璃"), en: "Liquid glass", type: "sora",
    palette: pal("glass", "Glass", "light", ["#f1ecfb", "#ffffff", "#1e1530"], ["#e3dbf7", "#1e1530", "#ebe5fa"], ["#5b3fd9", "#ffffff"], 24),
    material: "glass", surface: "soft", motion: "standard", density: "comfortable", hero: ["product", "centred", "split"],
    plan: { tone: { offers: "plain", visit: "plain" }, look: { offers: "tiles", team: "columns", visit: "row" } }, fits: ["ai", "saas", "wellness", "consumer-product"],
    recipe: "背景铺几团大而柔的色光（橙、玫红、紫、天蓝），慢慢漂动；导航、卡片和按钮都是半透明白玻璃：模糊 24px、1px 亮边、顶部一道内高光、24px 圆角；字用深紫，任何时候都保持 4.5:1。不支持模糊或用户要求少透明时，玻璃变成实心浅色。", // i18n-skip: read by the model only
    signature: [tr("漂动的色光"), tr("内容也在玻璃上"), tr("顶部高光")] },
  { id: "aurora", name: tr("极光深色"), en: "Aurora dark", type: "sora",
    palette: pal("aurora", "Aurora", "dark", ["#0b0f1f", "#121833", "#eef1ff"], ["#18204a", "#eef1ff", "#141b3d"], ["#7ad8ff", "#0b0f1f"], 16, true),
    material: "frosted", surface: "outline", motion: "standard", density: "comfortable", hero: ["centred", "statement", "split"],
    plan: { tone: { offers: "plain", visit: "deep" }, look: { offers: "columns", visit: "row" } }, fits: ["ai", "saas", "devtool", "game"],
    recipe: "深蓝夜色底，上方挂一道青绿到紫的柔光带；卡片是一层比底稍亮的面，1px 半透明亮边，不用黑影；正文用偏白而不是纯白，强调色只用一个冰蓝。", // i18n-skip: read by the model only
    signature: [tr("极光带"), tr("亮边卡片")] },
  { id: "sketch", name: tr("手绘涂鸦"), en: "Hand-drawn", type: "caveat",
    palette: pal("sketch", "Sketch", "light", ["#fbf8f1", "#ffffff", "#23211f"], ["#ffe15a", "#23211f", "#fff3b8"], ["#2e5bff", "#ffffff"], 14),
    material: "solid", surface: "outline", motion: "expressive", density: "comfortable", hero: ["word", "split", "collage"],
    plan: { tone: { offers: "plain", visit: "wash" }, look: { offers: "tiles", team: "columns", visit: "row" } }, fits: ["bakery", "retail", "cafe", "workshop", "consumer-product"],
    recipe: "方格本纸底；标题用 Caveat 手写体；所有边框都是轻微抖动的手绘线（SVG 位移滤镜）；名字后面刷一笔荧光黄；卡片像贴上去的，角上一截胶带；强调色是一支蓝色圆珠笔。", // i18n-skip: read by the model only
    signature: [tr("方格纸"), tr("抖动的线"), tr("胶带")] },
  { id: "terminal", name: tr("复古终端"), en: "Retro terminal", type: "terminal",
    palette: pal("terminal", "Terminal", "dark", ["#070b08", "#0c140e", "#c7ffd6"], ["#10261a", "#c7ffd6", "#0d1a12"], ["#6cff95", "#070b08"], 0, true),
    material: "solid", surface: "outline", motion: "standard", density: "compact", hero: ["statement", "word"],
    plan: { tone: { offers: "plain", visit: "tint" }, look: { offers: "lines", visit: "stack" } }, fits: ["devtool", "game", "ai"],
    recipe: "近黑底，叠一层很淡的扫描线和暗角；全站等宽字体，标题用 VT323 点阵字、大写，后面一个闪烁的光标；按钮是反色方块 [ 下单 ]；价目像终端输出，一行一项。", // i18n-skip: read by the model only
    signature: [tr("扫描线"), tr("闪烁光标"), tr("[ 方括号按钮 ]")] },
  { id: "y2k", name: tr("千禧亮面"), en: "Y2K gloss", type: "unbounded",
    palette: pal("y2k", "Y2K", "light", ["#f3e9ff", "#ffffff", "#2b2560"], ["#d9f3ff", "#2b2560", "#e8f8ff"], ["#b0168a", "#ffffff"], 999),
    material: "solid", surface: "soft", motion: "expressive", density: "comfortable", hero: ["centred", "word", "product"],
    plan: { tone: { offers: "wash", visit: "tint" }, look: { offers: "large", visit: "row" } }, fits: ["consumer-product", "game", "retail"],
    recipe: "淡紫到冰蓝的底，下半屏铺一张透视网格，四角星闪一下；标题用 Unbounded 特粗大写，字上一层铬银光泽（字本身仍是实色、可读）；按钮是果冻胶囊，上半截一道白色高光。", // i18n-skip: read by the model only
    signature: [tr("透视网格"), tr("铬银标题"), tr("果冻按钮")] },
  { id: "riso", name: tr("孔版印刷"), en: "Risograph", type: "riso",
    palette: pal("riso", "Riso", "light", ["#f2ede3", "#fbf8f2", "#1e1d2b"], ["#0078bf", "#ffffff", "#d7e6f0"], ["#c8303f", "#ffffff"], 4),
    material: "solid", surface: "flat", motion: "standard", density: "comfortable", hero: ["word", "statement", "photo"],
    plan: { tone: { offers: "plain", visit: "deep" }, look: { offers: "columns", visit: "row" } }, fits: ["restaurant", "bakery", "retail", "studio", "workshop"],
    recipe: "米色粗纸底带颗粒；只用两种油墨：蓝和红，叠在一起的地方用正片叠底；标题后面错位叠一层另一色的影子（套印没对准）；色块里是网点；照片也带一层网点和颗粒。", // i18n-skip: read by the model only
    signature: [tr("套印错位"), tr("网点"), tr("纸颗粒")] },
  { id: "clay", name: tr("黏土"), en: "Clay", type: "fredoka",
    palette: pal("clay", "Clay", "light", ["#eef0ff", "#ffffff", "#24224a"], ["#ffd6e8", "#24224a", "#ffe8f1"], ["#6b4ff6", "#ffffff"], 28),
    material: "solid", surface: "raised", motion: "expressive", density: "comfortable", hero: ["product", "centred", "split"],
    plan: { tone: { offers: "wash", visit: "tint" }, look: { offers: "cards", team: "columns", visit: "row" } }, fits: ["consumer-product", "bakery", "game", "wellness"],
    recipe: "淡蓝紫底；卡片和按钮像捏出来的黏土：28px 大圆角、两道内阴影（上亮下暗）加一道带颜色的柔和外影；字用圆润的 Fredoka；按下时像被按扁，内阴影加深。", // i18n-skip: read by the model only
    signature: [tr("鼓起的卡片"), tr("按扁的按钮")] },
  { id: "luxe", name: tr("暗夜奢华"), en: "Dark luxe", type: "gloock",
    palette: pal("luxe", "Luxe", "dark", ["#0e0d0b", "#171512", "#efe7d6"], ["#1c1a16", "#efe7d6", "#1a1813"], ["#c9a45a", "#0e0d0b"], 0, true),
    material: "solid", surface: "outline", motion: "quiet", density: "comfortable", hero: ["photo", "editorial", "statement"],
    plan: { tone: { offers: "plain", visit: "tint" }, look: { offers: "centred", team: "names", visit: "split" } }, fits: ["restaurant", "hotel", "wedding", "wellness"],
    recipe: "近黑暖底带一点胶片颗粒；标题用 Gloock 衬线，小标签用宽字距大写；分隔只用 1px 金色细线；没有圆角、没有阴影；照片压暗边缘；动效几乎没有，只有慢慢淡入。", // i18n-skip: read by the model only
    signature: [tr("金色细线"), tr("胶片颗粒"), tr("宽字距标签")] },
  { id: "nature", name: tr("自然有机"), en: "Natural", type: "fraunces",
    palette: pal("nature", "Natural", "light", ["#f1ede2", "#f8f5ec", "#24301f"], ["#2f4a2b", "#f1ede2", "#dfe6d3"], ["#b5532f", "#ffffff"], 20),
    material: "solid", surface: "paper", motion: "quiet", density: "comfortable", hero: ["place", "photo", "collage", "editorial"],
    plan: { tone: { offers: "tint", visit: "deep" }, look: { offers: "lines", team: "rows", visit: "split" } }, fits: ["cafe", "bakery", "wellness", "hotel", "retail", "workshop"],
    recipe: "燕麦色底带一点纸纤维；森林绿和陶土红；照片和色块是不规则的圆润形状（像卵石），版面不对称；圆角大而柔；标题用 Young Serif，温和不尖锐。", // i18n-skip: read by the model only
    signature: [tr("卵石形状"), tr("森林绿"), tr("不对称")] },
  { id: "barely", name: tr("极轻"), en: "Barely there", type: "hairline",
    palette: pal("barely", "Barely", "light", ["#fafaf8", "#ffffff", "#1a1a1a"], ["#f0f0ec", "#1a1a1a", "#f3f3ef"], ["#1a1a1a", "#ffffff"], 2),
    material: "solid", surface: "flat", motion: "quiet", density: "comfortable", hero: ["editorial", "statement", "photo"],
    plan: { tone: { offers: "plain", team: "plain", visit: "plain" }, look: { offers: "lines", team: "names", visit: "stack" } }, fits: ["law", "clinic", "studio", "agency", "saas"],
    recipe: "几乎全白；一种字体做完所有事，只靠字重和留白分层级；边线是很淡的发丝线；没有卡片、没有阴影、没有色块；只有一个黑色按钮。", // i18n-skip: read by the model only
    signature: [tr("发丝线"), tr("只有一个按钮")] },
];

// the packs' palettes are found by id like any library palette (paletteById), and each is checked like any other
for (const s of STYLES) { s.palette.note = s.recipe; libraryRegistry.push(s.palette); }
export const styleById = (id: string | null | undefined) => STYLES.find((s) => s.id === id);
export const styleProblems = (): string[] => STYLES.flatMap((s) => checkPalette(s.palette));

import { paletteVars } from "./palettes";
import { surfaceVars } from "./surface";
import { typeById } from "./type";
import type { Spec } from "../engine/spec";
/** the palette a pack wears, with its type voice */
export const stylePalette = (s: StylePack): Palette & { type: string } => ({ ...s.palette, type: s.type, fonts: typeById(s.type).fonts });
/** the CSS variables a page in this pack is drawn with: palette, type voice, material, surface and motion */
export const styleVars = (s: StylePack): Record<string, string> => ({ ...paletteVars(stylePalette(s)), ...surfaceVars(s.material, s.motion, s.surface) });
/** the same page with the pack's id on its Site element (the CSS keys on it, and it survives export and sharing) */
export function withStyle(spec: Spec, id: string | null): Spec {
  const els = { ...spec.elements };
  for (const [k, e] of Object.entries(els)) if (e.type === "Site") { const props = { ...e.props } as Record<string, unknown>; if (id) props.kstyle = id; else delete props.kstyle; els[k] = { ...e, props }; }
  return { ...spec, elements: els };
}
export const styleOf = (spec: Spec): string | undefined => { const e = Object.values(spec.elements).find((x) => x.type === "Site"); const v = e?.props.kstyle; return typeof v === "string" ? v : undefined; };
