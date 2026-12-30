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
    plan: { tone: { offers: "plain", visit: "tint" }, look: { offers: "lines", team: "names", visit: "row" } }, fits: ["cafe", "restaurant", "hotel", "wedding", "wellness", "law"],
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
    plan: { order: ["visit", "offers", "photos", "team", "contact"], tone: { offers: "plain", visit: "deep" }, look: { offers: "tiles", team: "columns", visit: "stack" } }, fits: ["cafe", "saas", "ai", "consumer-product", "bakery"],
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
    recipe: "方格本纸底；标题用 Caveat 手写体；所有边框都是不规则圆角的手绘线；名字后面刷一笔荧光黄；卡片像贴上去的，角上一截胶带；强调色是一支蓝色圆珠笔。", // i18n-skip: read by the model only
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
    recipe: "淡紫到冰蓝的底，下半屏铺一张透视网格；标题用 Unbounded 特粗大写，字上一层铬银光泽（字本身仍是实色、可读）；按钮是果冻胶囊，上半截一道白色高光。", // i18n-skip: read by the model only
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
  // the second set: the "-morphism" family (soft UI, real materials, Aero gloss), the design system people know by name
  // (Material), and the historic movements (Memphis, Art Deco, Bauhaus, Pop Art), plus the technical drawing look.
  // Each one's sources, traits and accessibility guard are in styleRefs.ts.
  { id: "neu", name: tr("新拟态"), en: "Neumorphism", type: "manrope",
    palette: pal("neu", "Soft UI", "light", ["#e3e8ef", "#e3e8ef", "#1d2738"], ["#2b3950", "#f2f5fa", "#d5dce6"], ["#2f4fcf", "#ffffff"], 20),
    material: "solid", surface: "soft", motion: "standard", density: "comfortable", hero: ["centred", "split", "product"],
    plan: { tone: { offers: "plain", visit: "plain" }, look: { offers: "tiles", team: "columns", visit: "row" } }, fits: ["saas", "wellness", "clinic", "ai", "consumer-product"],
    recipe: "整页一种灰蓝色，卡片和按钮与页面同色，靠一道左上的亮影和一道右下的暗影浮起来；按下时两道影子变成内凹；主按钮用实心蓝；每个可以点的东西都带一道至少 3:1 的细边和清楚的焦点框，因为这个风格的影子本身几乎没有对比度。", // i18n-skip: read by the model only
    signature: [tr("双影浮起"), tr("按下内凹"), tr("3:1 细边")] },
  { id: "skeuo", name: tr("拟物"), en: "Skeuomorphism", type: "zilla",
    palette: pal("skeuo", "Leather and paper", "light", ["#e8dcc6", "#f7efdf", "#2a1f15"], ["#4a3221", "#f6ead4", "#e8dfcb"], ["#8a2d1a", "#ffffff"], 10),
    material: "solid", surface: "raised", motion: "standard", density: "comfortable", hero: ["photo", "place", "split"],
    plan: { tone: { offers: "plain", visit: "deep" }, look: { offers: "lines", team: "rows", visit: "split" } }, fits: ["bakery", "cafe", "restaurant", "workshop", "retail"],
    recipe: "纸张底带细纤维；深色版块像缝了线的皮革（虚线缝线压在边缘内侧）；卡片是一张有厚度的纸，光从上方来：上缘一道亮线、底部接触阴影；按钮由上亮下暗的渐变做出凸起，按下时渐变反过来、外影变内影；标题用 Zilla Slab。", // i18n-skip: read by the model only
    signature: [tr("皮革缝线"), tr("顶光按钮"), tr("有厚度的纸")] },
  { id: "aero", name: "Frutiger Aero", en: "Frutiger Aero", type: "nunito",
    palette: pal("aero", "Aero", "light", ["#e4f4fd", "#ffffff", "#0b2a45"], ["#0a5aa3", "#ffffff", "#d2ecfb"], ["#0b7a3b", "#ffffff"], 20),
    material: "glass", surface: "soft", motion: "standard", density: "comfortable", hero: ["product", "centred", "photo"],
    plan: { tone: { offers: "plain", visit: "plain" }, look: { offers: "tiles", team: "columns", visit: "row" } }, fits: ["wellness", "saas", "consumer-product", "hotel"],
    recipe: "从天空蓝渐到草地绿的底，飘着几颗透明气泡；卡片是白色毛玻璃，带一道白色内边；按钮像果冻：饱满的渐变上压一层上半部的白色高光；字用圆润的人文无衬线；整体明亮、乐观、贴近自然。", // i18n-skip: read by the model only
    signature: [tr("天空到草地"), tr("气泡"), tr("果冻按钮")] },
  { id: "memphis", name: tr("孟菲斯"), en: "Memphis", type: "bricolage",
    palette: pal("memphis", "Memphis", "light", ["#fff5e6", "#ffffff", "#161616"], ["#161616", "#fff5e6", "#ffe0ea"], ["#c2185b", "#ffffff"], 0),
    material: "solid", surface: "outline", motion: "expressive", density: "comfortable", hero: ["word", "statement", "collage"],
    plan: { tone: { offers: "wash", visit: "tint" }, look: { offers: "columns", team: "columns", visit: "row" } }, fits: ["consumer-product", "game", "retail", "bakery", "studio"],
    recipe: "奶油底上散着撞色的几何碎片：波浪线、三角、圆点、斜条纹（都在不放字的底层）；卡片是 3px 黑边的色块，彼此撞色（粉、黄、青）；标题用 Bricolage Grotesque 特粗；整页像 80 年代的米兰家具海报。", // i18n-skip: read by the model only
    signature: [tr("波浪线"), tr("撞色几何"), tr("黑边色块")] },
  { id: "deco", name: tr("装饰艺术"), en: "Art Deco", type: "poiret",
    palette: pal("deco", "Deco", "dark", ["#0f1519", "#151d22", "#f1e6c8"], ["#1b282e", "#f1e6c8", "#172126"], ["#caa24b", "#0f1519"], 0, true),
    material: "solid", surface: "outline", motion: "quiet", density: "comfortable", hero: ["statement", "photo", "editorial"],
    plan: { tone: { offers: "plain", visit: "tint" }, look: { offers: "centred", team: "names", visit: "stack" } }, fits: ["hotel", "restaurant", "wedding", "law"],
    recipe: "墨绿近黑的底，首屏后面一道从下方放射的金色光芒；店名用 Poiret One 全大写、字距很宽、居中对称；版块之间是双金线，卡片四角是切角；金色只用于线和按钮。", // i18n-skip: read by the model only
    signature: [tr("放射光芒"), tr("双金线"), tr("切角")] },
  { id: "bauhaus", name: tr("包豪斯"), en: "Bauhaus", type: "jost",
    palette: pal("bauhaus", "Bauhaus", "light", ["#f1ece2", "#ffffff", "#141414"], ["#1d3fb8", "#ffffff", "#e8e1d2"], ["#c62a1a", "#ffffff"], 0),
    material: "solid", surface: "flat", motion: "standard", density: "comfortable", hero: ["word", "statement", "split"],
    plan: { tone: { offers: "plain", visit: "deep" }, look: { offers: "columns", team: "columns", visit: "row" } }, fits: ["studio", "agency", "workshop", "school", "devtool"],
    recipe: "米色底；首屏一组几何构成：红色正圆、蓝色正方、黄色三角，压在网格上；标题用 Jost（像 Futura）粗体；版块用红黄蓝黑的整块色带分开；除了正圆没有圆角，不用阴影。", // i18n-skip: read by the model only
    signature: [tr("圆方三角"), tr("三原色块"), tr("非对称构成")] },
  { id: "material", name: "Material 3", en: "Material Design 3", type: "roboto-flex",
    palette: pal("material", "Material", "light", ["#fbf8fe", "#ffffff", "#1b1b21"], ["#2e4a85", "#ffffff", "#e3e8f8"], ["#3550b9", "#ffffff"], 16),
    material: "solid", surface: "soft", motion: "standard", density: "comfortable", hero: ["split", "product", "centred"],
    plan: { tone: { offers: "tint", visit: "plain" }, look: { offers: "tiles", team: "columns", visit: "row" } }, fits: ["saas", "clinic", "ai", "school"],
    recipe: "淡紫白的底；层级靠色调而不是阴影：卡片是主色调的浅色面，越重要越深一级；按钮是全圆角的胶囊，主按钮实心、次按钮浅色调；圆角 16–28px；字用 Roboto Flex。", // i18n-skip: read by the model only
    signature: [tr("色调分层"), tr("胶囊按钮"), tr("大圆角面")] },
  { id: "blueprint", name: tr("技术蓝图"), en: "Technical grid", type: "plex-mono",
    palette: pal("blueprint", "Blueprint", "light", ["#f3f5f7", "#ffffff", "#0d1b2a"], ["#0d1b2a", "#f3f5f7", "#e4e9ef"], ["#1d58c9", "#ffffff"], 0),
    material: "solid", surface: "outline", motion: "quiet", density: "compact", hero: ["split", "statement"],
    plan: { tone: { offers: "plain", visit: "plain" }, look: { offers: "lines", team: "rows", visit: "row" } }, fits: ["devtool", "saas", "ai", "agency", "workshop"],
    recipe: "浅灰底铺一层细网格；所有框是 1px 虚线，四角有十字角标；版块标题前有 [01] 这样的方括号编号和等宽大写标签；按钮是方的；像一张工程图纸。", // i18n-skip: read by the model only
    signature: [tr("十字角标"), tr("虚线框"), tr("方括号编号")] },
  { id: "pop", name: tr("波普网点"), en: "Pop Art halftone", type: "poster",
    palette: pal("pop", "Pop", "light", ["#ffd84a", "#ffffff", "#111111"], ["#111111", "#ffd84a", "#fff1b8"], ["#d62839", "#ffffff"], 4),
    material: "solid", surface: "outline", motion: "expressive", density: "comfortable", hero: ["word", "statement", "collage"],
    plan: { tone: { offers: "wash", visit: "deep" }, look: { offers: "large", team: "columns", visit: "row" } }, fits: ["restaurant", "game", "retail", "consumer-product"],
    recipe: "黄底铺一层本戴网点；标题用 Anton 粗压缩体，黑字，背后错一块红色；卡片是漫画格：3px 黑边加硬投影；照片加网点叠印；底色是平涂的亮黄，不用米色。", // i18n-skip: read by the model only
    signature: [tr("本戴网点"), tr("漫画格"), tr("红色错版")] },
  // from a six-step colour method (the person's notes): a mood first, a dark ground for depth, candy-paper cards with
  // restrained dark text, a lot of space, a serif title over a sans body, a little unreality
  { id: "dream", name: tr("梦境花园"), en: "Dream garden", type: "fraunces",
    palette: pal("dream", "Dream garden", "dark", ["#16211b", "#1e2b24", "#f3eee6"], ["#24352b", "#f3eee6", "#1c2922"], ["#f4bccb", "#2a1d24"], 24, true),
    material: "solid", surface: "soft", motion: "standard", density: "comfortable", hero: ["centred", "photo", "split"],
    plan: { tone: { offers: "plain", visit: "plain" }, look: { offers: "tiles", team: "columns", visit: "row" } }, fits: ["hotel", "wellness", "studio", "florist", "cafe", "ai"],
    recipe: "先定情绪：柔软、治愈、想停留。底是很暗的森林绿，顶部透出一片粉紫和浅蓝的晚霞光；卡片像糖纸：粉、嫩绿、奶油黄、浅蓝、淡紫轮流，彼此微微倾斜；卡片上的字只用深灰，不用彩色字；标题用衬线，正文用无衬线；模块之间留很多空。", // i18n-skip: read by the model only
    signature: [tr("糖纸卡片"), tr("深色花园底"), tr("衬线标题")] },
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
  for (const [k, e] of Object.entries(els)) if (e.type === "Site") { const props = { ...e.props } as Record<string, unknown>; if (id) props.kstyle = id; else delete props.kstyle; delete props.colours; delete props.face; els[k] = { ...e, props }; }
  return { ...spec, elements: els };
}
/** What a person changed about this page on top of its pack, kept on the page itself (`Site colours / face / roomy /
 *  larger`), so that undo, saved versions, a backup file, a share link and the download all carry it. A style brings its
 *  own colours and face: switching one drops those two (`withStyle`); more room and larger words are the reader's and stay. */
export interface SiteLook { colours?: string; face?: string; roomy?: boolean; larger?: boolean }
export function siteLook(spec: Spec): SiteLook {
  const p = (Object.values(spec.elements).find((x) => x.type === "Site")?.props ?? {}) as Record<string, unknown>;
  return { colours: typeof p.colours === "string" ? p.colours : undefined, face: typeof p.face === "string" ? p.face : undefined, roomy: p.roomy === true || undefined, larger: p.larger === true || undefined };
}
export function withSiteLook(spec: Spec, patch: SiteLook): Spec {
  return { ...spec, elements: Object.fromEntries(Object.entries(spec.elements).map(([k, e]) => { if (e.type !== "Site") return [k, e];
    const props = { ...e.props } as Record<string, unknown>; for (const [n, v] of Object.entries(patch)) if (v) props[n] = v; else delete props[n]; return [k, { ...e, props }]; })) };
}
export const coloursOf = (spec: Spec): string | undefined => siteLook(spec).colours;
export const withColours = (spec: Spec, id?: string): Spec => withSiteLook(spec, { colours: id });
export const styleOf = (spec: Spec): string | undefined => { const e = Object.values(spec.elements).find((x) => x.type === "Site"); const v = e?.props.kstyle; return typeof v === "string" ? v : undefined; };

/** a page already made, moved into another pack: the pack's id, and the section order, tones and layouts it would have
 *  had if it had been made in that pack (the same rules as businessSite in intake.ts). The person's words and pictures
 *  stay exactly as they are; the first screen keeps its layout, which depends on the pictures given. */
const SECTION_ORDER = ["photos", "offers", "team", "visit", "contact"] as const;
const NATURAL_TONE: Record<string, string | undefined> = { photos: "wide", visit: "band" };
export function restyle(spec: Spec, pack: StylePack): Spec {
  const out = withStyle(spec, pack.id);
  const els: Spec["elements"] = { ...out.elements };
  const tone = (pack.plan.tone ?? {}) as Record<string, string | undefined>, look = pack.plan.look ?? {};
  // which children of the page are its sections, and the order the pack reads them in
  const rootKey = Object.keys(els).find((k) => els[k].type === "Site") ?? out.root;
  const kids = [...(els[rootKey]?.children ?? [])];
  const secAt = kids.map((k, i) => ({ k, i, id: els[k]?.type === "Section" ? String((els[k].props as Record<string, unknown>).id ?? "") : "" })).filter((x) => (SECTION_ORDER as readonly string[]).includes(x.id));
  const planned = (pack.plan.order ?? []).filter((x) => secAt.some((s) => s.id === x));
  const rank = (id: string) => { const p = planned.indexOf(id as never); return p >= 0 ? p : planned.length + secAt.findIndex((s) => s.id === id); };
  const sorted = [...secAt].sort((a, b) => rank(a.id) - rank(b.id));
  secAt.forEach((slot, j) => { kids[slot.i] = sorted[j].k; });
  // the foot band repeats the main action only when the page does not already end on the form or on when-and-where
  // (intake.ts): a new order can call for it or make it a repeat
  const last = sorted.length ? sorted[sorted.length - 1].id : "";
  const heroKey = kids.find((k) => els[k]?.type === "Hero");
  const hero = heroKey ? (els[heroKey].props as { title?: string; lead?: string; actions?: { href?: string }[] }) : undefined;
  const bandAt = kids.findIndex((k) => els[k]?.type === "Band");
  const wantBand = !!hero?.actions?.some((x) => x.href) && sorted.length >= 2 && last !== "contact" && last !== "visit";
  if (bandAt >= 0 && !wantBand) kids.splice(bandAt, 1);
  if (bandAt < 0 && wantBand && hero) {
    const key = `band-${pack.id}`; const foot = kids.findIndex((k) => els[k]?.type === "Footer");
    els[key] = { type: "Band", props: { title: hero.title ?? "", ...(hero.lead ? { intro: hero.lead } : {}), actions: (hero.actions ?? []).filter((x) => x.href) }, children: [] };
    kids.splice(foot >= 0 ? foot : kids.length, 0, key);
  }
  if (els[rootKey]) els[rootKey] = { ...els[rootKey], children: kids };
  let n = 0;
  for (const x of sorted) {
    const props = { ...els[x.k].props } as Record<string, unknown>;
    const base = NATURAL_TONE[x.id], want = tone[x.id];
    let t: string | undefined = base;
    if (want && !(base && x.id === "photos")) t = want === "plain" ? undefined : want;
    else if (!base && !pack.plan.tone && n % 2 === 1 && x.id !== "contact") t = "tint";
    if (t) props.tone = t; else delete props.tone;
    els[x.k] = { ...els[x.k], props }; n++;
  }
  for (const [k, e] of Object.entries(els)) {
    const want = e.type === "PriceMenu" ? look.offers : e.type === "PeopleList" ? look.team : e.type === "StoreLocation" ? look.visit : null;
    if (want === null) continue;
    const props = { ...e.props } as Record<string, unknown>;
    if (want) props.look = want; else delete props.look;
    els[k] = { ...e, props };
  }
  return { ...out, elements: els };
}

/**
 * The whole look a website gets when no model designs it: a pack that fits its trade, the same one for the same words.
 * The glossy and soft packs (clay, glass, aurora, Y2K, Aero, neumorphism, skeuomorphism) read as a template when nobody
 * chose them, so they are only ever picked by a person or by the model; so are the three that suit only a few trades,
 * and the three loud ones with hard offset shadows (neo-brutalism, Memphis, Pop Art): the owner's decision of 2026-12-25,
 * after an outside detector took that shadow for a sign of a generated page.
 */
const FOR_ANYBODY = ["swiss", "editorial", "washi", "nature", "bento", "material", "riso", "bauhaus"];
const NOT_BY_DEFAULT = ["clay", "glass", "aurora", "y2k", "aero", "neu", "skeuo", "terminal", "blueprint", "barely", "brutal", "memphis", "pop"];
export function autoPack(text: string, trade?: string): StylePack {
  const ok = STYLES.filter((x) => !NOT_BY_DEFAULT.includes(x.id));
  const fit = ok.filter((x) => trade && x.fits.includes(trade));
  // a trade nobody named (a tutor, a farm, a moving firm) gets a look that suits anybody, never gold on black
  const pool = fit.length ? fit : STYLES.filter((x) => FOR_ANYBODY.includes(x.id));
  let h = 0; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

/** two packs far from this one and from each other (light or dark, face, surface, spacing), among those a page may wear
 *  unasked, the ones drawn for the trade first: a choice between three real alternatives */
type Worn = Pick<StylePack, "id" | "palette" | "type" | "surface" | "density">;
export function farPacks(from: Worn, trades: string[]): StylePack[] {
  const pool = STYLES.filter((x) => x.id !== from.id && !NOT_BY_DEFAULT.includes(x.id));
  const apart = (a: Worn, b: Worn) => (a.palette.mode !== b.palette.mode ? 3 : 0) + (a.type !== b.type ? 2 : 0) + (a.surface !== b.surface ? 2 : 0) + (a.density !== b.density ? 1 : 0) + (a.palette.radius !== b.palette.radius ? 1 : 0);
  const taken: StylePack[] = [];
  for (let i = 0; i < 2; i++) taken.push(pool.filter((x) => !taken.includes(x)).reduce((best, x) => { const v = (y: StylePack) => Math.min(...[from, ...taken].map((t) => apart(y, t))) + (y.fits.some((f) => trades.includes(f)) ? 2 : 0); return v(x) > v(best) ? x : best; }));
  return taken;
}
