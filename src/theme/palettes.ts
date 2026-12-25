/**
 * Palettes built on the 60 / 30 / 10 rule.
 *
 *   60  dominant   page background + panels           (calm, carries the text)
 *   30  secondary  structure: sidebar, top bar, header band, table heads, board columns, dark bands
 *   10  accent     the one thing to press / the active state / the primary series
 *
 * Text is NOT counted in the 60 — it lives inside the dominant field.
 * Semantic colors (pos / neg / warn) are outside the ratio and only carry meaning.
 *
 * Choices deliberately avoid the current "AI defaults" (see docs/ai-tells.md):
 * no indigo/violet, no cyan-on-dark, no cream + orange + serif combo as a default,
 * no Inter / Geist / Space Grotesk / Instrument Serif.
 */
import { trIn } from "../i18n/ui";
import { typeVars } from "./type";
const tr = trIn("kit");

export type PaletteMode = "light" | "dark" | "mixed";
export type PageKind = "tool" | "marketing" | "content" | "commerce";

export interface Palette {
  id: string;
  name: string;
  mode: PaletteMode;
  /** what kind of page this palette was tuned for (mixed pages can combine) */
  fits: PageKind[];
  note: string;
  dominant: { bg: string; surface: string; ink: string };
  secondary: { bg: string; ink: string; /** tint used where a full secondary fill is too heavy (table heads) */ tint: string };
  accent: { bg: string; ink: string };
  semantic: { pos: string; neg: string; warn: string };
  fonts: { display: string; ui: string; num: string };
  radius: number;
}

const PLEX = `"Mona Sans Variable", "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
const PUBLIC = `"Public Sans", "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
const FIG = `"Figtree", "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
const ATK = `"Atkinson Hyperlegible Next", "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", sans-serif`;
const SERIF = `"Source Serif 4", "Songti SC", "Noto Serif CJK SC", serif`;
const MONO = `"IBM Plex Mono", ui-monospace, Menlo, monospace`;

export const palettes: Palette[] = [
  {
    id: "ledger",
    name: tr("账本 Ledger"),
    mode: "light",
    fits: ["tool"],
    note: tr("冷灰纸面 + 灰绿结构 + 深青强调。数据工具默认。"),
    dominant: { bg: "#f3f4f2", surface: "#fbfbfa", ink: "#1b1d1c" },
    secondary: { bg: "#dde3df", ink: "#1b1d1c", tint: "#e8ece9" },
    accent: { bg: "#1f5f5b", ink: "#ffffff" },
    semantic: { pos: "#2e6b45", neg: "#a63d2c", warn: "#866111" },
    fonts: { display: PLEX, ui: PLEX, num: PLEX },
    radius: 5,
  },
  {
    id: "graphite",
    name: tr("石墨 Graphite"),
    mode: "mixed",
    fits: ["tool", "commerce"],
    note: tr("浅色内容区 + 深色侧栏和顶栏（30%），橙红只给主操作。"),
    dominant: { bg: "#f5f5f4", surface: "#ffffff", ink: "#1c1c1b" },
    secondary: { bg: "#232427", ink: "#e9e9e7", tint: "#ebebea" },
    accent: { bg: "#b8461a", ink: "#ffffff" },
    semantic: { pos: "#2f6f3e", neg: "#b02a1f", warn: "#8f5f0a" },
    fonts: { display: PUBLIC, ui: PUBLIC, num: PUBLIC },
    radius: 4,
  },
  {
    id: "harbor",
    name: tr("港湾 Harbor"),
    mode: "mixed",
    fits: ["marketing", "tool"],
    note: tr("白灰底 + 海军蓝结构带 + 琥珀强调。适合官网 + 后台混合。"),
    dominant: { bg: "#f4f6f8", surface: "#fdfdfe", ink: "#16202c" },
    secondary: { bg: "#15253b", ink: "#eef2f7", tint: "#e4e9ef" },
    accent: { bg: "#9c6206", ink: "#ffffff" },
    semantic: { pos: "#2c6e49", neg: "#a8332a", warn: "#8a5a00" },
    fonts: { display: FIG, ui: FIG, num: FIG },
    radius: 6,
  },
  {
    id: "matcha",
    name: tr("抹茶 Matcha"),
    mode: "light",
    fits: ["content", "tool"],
    note: tr("参考 Astryx matcha 主题的思路：橄榄灰结构，苔绿强调。"),
    dominant: { bg: "#f4f5ef", surface: "#fbfbf8", ink: "#1e211a" },
    secondary: { bg: "#dfe4d2", ink: "#1e211a", tint: "#eaeee1" },
    accent: { bg: "#3e6a2b", ink: "#ffffff" },
    semantic: { pos: "#3e6a2b", neg: "#a1402e", warn: "#866212" },
    fonts: { display: SERIF, ui: PLEX, num: PLEX },
    radius: 5,
  },
  {
    id: "nightdesk",
    name: tr("夜班 Night desk"),
    mode: "dark",
    fits: ["tool"],
    note: tr("深色但不发光：表面靠明度分层，强调色是暖黄，不用青/紫。"),
    dominant: { bg: "#131517", surface: "#1a1d20", ink: "#e6e7e8" },
    secondary: { bg: "#23272c", ink: "#e6e7e8", tint: "#1f2327" },
    accent: { bg: "#e2b33c", ink: "#131517" },
    semantic: { pos: "#6fbf8a", neg: "#ef7d6b", warn: "#e2b33c" },
    fonts: { display: PLEX, ui: PLEX, num: PLEX },
    radius: 5,
  },
  {
    id: "brick",
    name: tr("红砖 Brick"),
    mode: "mixed",
    fits: ["marketing", "content"],
    note: tr("近白底 + 炭黑大色带（30%）+ 砖红 CTA。不配衬线斜体大标题。"),
    dominant: { bg: "#f7f7f6", surface: "#ffffff", ink: "#1a1a19" },
    secondary: { bg: "#262625", ink: "#f2f2f0", tint: "#ececea" },
    accent: { bg: "#b3261e", ink: "#ffffff" },
    semantic: { pos: "#2d6a3e", neg: "#b3261e", warn: "#8a5d07" },
    fonts: { display: PUBLIC, ui: PUBLIC, num: PUBLIC },
    radius: 3,
  },
  {
    id: "lagoon",
    name: tr("潟湖 Lagoon"),
    mode: "mixed",
    fits: ["commerce", "marketing"],
    note: tr("电商/订阅：深青蓝结构 + 珊瑚强调，价格和购买按钮最显眼。"),
    dominant: { bg: "#f6f8f8", surface: "#ffffff", ink: "#132026" },
    secondary: { bg: "#0f3d4c", ink: "#eaf3f5", tint: "#e3ecee" },
    accent: { bg: "#c84a35", ink: "#ffffff" },
    semantic: { pos: "#24704b", neg: "#b43a2a", warn: "#8c5e0a" },
    fonts: { display: FIG, ui: FIG, num: FIG },
    radius: 6,
  },
  {
    id: "brass",
    name: tr("苔与黄铜 Moss & Brass"),
    mode: "mixed",
    fits: ["content", "marketing", "tool"],
    note: tr("深苔绿结构 + 黄铜强调，阅读型页面 + 低视力友好字体。"),
    dominant: { bg: "#f3f3ee", surface: "#fbfbf8", ink: "#1c1f19" },
    secondary: { bg: "#30372a", ink: "#eef0e8", tint: "#e6e8de" },
    accent: { bg: "#8a6212", ink: "#ffffff" },
    semantic: { pos: "#3b6b2e", neg: "#a3392b", warn: "#825c0f" },
    fonts: { display: ATK, ui: ATK, num: ATK },
    radius: 4,
  },
];

/** set by theme/library.ts: picks a library palette when the request names a trade, else nothing */
let tradePicker: ((kind: PageKind, seed: string, allow?: (p: Palette) => boolean) => Palette | undefined) | null = null;
export const setTradePicker = (f: typeof tradePicker) => { tradePicker = f; };
/** the wider library (theme/library.ts) registers its palettes here, so a saved or shared page finds its palette by id */
export const libraryRegistry: Palette[] = [];
export const paletteById = (id: string) => palettes.find((p) => p.id === id) ?? libraryRegistry.find((p) => p.id === id) ?? palettes[0];

/**
 * Anti-monoculture: when nobody picks a palette, choose one that fits the page kind,
 * varied by a seed (e.g. product name) so two products don't come out identical.
 */
/** a request that says dark or light ("深色风格", "dark", "oscura", "ダーク") is held to palettes of that mode */
// i18n-skip-start
const DARK_WORDS = /深色|暗色|黑色(风格|背景|主题)|夜间模式|暗黑|ダーク|黒(背景|基調)|\bdark\b|dark ?mode|\boscur[oa]s?\b|modo oscuro/i;
const LIGHT_WORDS = /浅色|亮色(风格|背景|主题)|白色(风格|背景)|白底|ライト(モード)?|白(背景|基調)|\blight (?:theme|mode|background)\b|\b(?:fondo|tema|estilo) clar[oa]\b|modo claro/i;
// i18n-skip-end
export const modeAsked = (seed: string): PaletteMode | undefined => (DARK_WORDS.test(seed) ? "dark" : LIGHT_WORDS.test(seed) ? "light" : undefined);
export function choosePalette(kind: PageKind, seed = "", allow?: (p: Palette) => boolean): Palette {
  const mode = modeAsked(seed);
  if (mode) {
    const held = (p: Palette) => (mode === "dark" ? p.mode === "dark" : p.mode !== "dark") && (!allow || allow(p));
    if (palettes.some(held) || tradePicker?.(kind, seed, held)) { const got = choosePaletteAny(kind, seed, held); if ((mode === "dark") === (got.mode === "dark")) return got; }
  }
  return choosePaletteAny(kind, seed, allow);
}
function choosePaletteAny(kind: PageKind, seed = "", allow?: (p: Palette) => boolean): Palette {
  // a request that names a trade ("café site", "诊所官网") gets a palette made for that trade from the library
  const byTrade = tradePicker?.(kind, seed, allow);
  if (byTrade) return byTrade;
  const pool = allow ? palettes.filter(allow) : palettes;
  const cands = (pool.length ? pool : palettes).filter((p) => p.fits[0] === kind || p.fits.includes(kind));
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return cands[h % cands.length] ?? pool[0] ?? palettes[0];
}

/** CSS custom properties for a palette: our roles + the shadcn contract + the Astryx contract. */
const srgbMix = (a: string, b: string, pct: number) => {
  const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  return "#" + h(a).map((x, i) => Math.round((x * pct + h(b)[i] * (100 - pct)) / 100).toString(16).padStart(2, "0")).join("");
};
/** how far a cell may be tinted with a status colour before the ink on it drops under 4.5:1 (plus the 4% every cell starts at) */
export function heatMax(p: Palette): number {
  const ok = (pct: number) => [p.semantic.pos, p.semantic.neg].every((c) => [p.dominant.surface, p.dominant.bg].every((b) => contrast(p.dominant.ink, srgbMix(c, b, pct + 4)) >= 4.6));
  for (let pct = 28; pct > 0; pct -= 4) if (ok(pct)) return pct;
  return 0;
}
export function paletteVars(p: Palette): Record<string, string> {
  const d = p.dominant, s = p.secondary, a = p.accent, m = p.semantic;
  const mix = (pct: number) => `color-mix(in oklab, ${d.ink} ${pct}%, ${d.bg})`;
  return {
    // roles
    "--c-dom": d.bg,
    "--c-surface": d.surface,
    "--c-ink": d.ink,
    "--c-sec": s.bg,
    "--c-mark": markOf(p),
    "--c-sec-ink": s.ink,
    "--c-sec-tint": s.tint,
    "--c-acc": a.bg,
    "--c-acc-ink": a.ink,
    "--c-acc-weak": `color-mix(in oklab, ${a.bg} 14%, ${d.surface})`,
    // a filled accent button under the pointer and under a press: deeper, as long as its label still reads (accentStates)
    ...accentStates(p),
    // native checkboxes, radios and scroll bars follow the page: dark ones on a dark palette
    "--k-scheme": p.mode === "dark" ? "dark" : "light",
    // the only text colors components may use (see docs/设计规范.md)
    ...(() => { const t = textRoles(p); return { "--text-1": t.t1, "--text-2": t.t2, "--text-3": t.t3, "--text-accent": t.accent, "--on-sec-1": t.onSec1, "--on-sec-2": t.onSec2, "--inv-1": t.inv1, "--inv-2": t.inv2 }; })(),
    "--pos": m.pos,
    "--neg": m.neg,
    // the strongest heat-map cell: as much status colour as the page's ink still reads on (28% on most palettes;
    // less where the ink is itself a colour on a dark field)
    "--heat-max": `${heatMax(p)}%`,
    "--warn": m.warn,
    // neutral ramp derived from dominant + ink (keeps every gray in the same family)
    "--n-0": d.surface,
    "--n-50": d.bg,
    "--n-100": mix(6),
    "--n-200": mix(12),
    "--n-300": mix(22),
    "--n-400": mix(46),
    "--n-500": mix(64),
    "--n-600": mix(74),
    "--n-700": mix(80),
    "--n-800": mix(90),
    "--n-900": d.ink,
    "--accent-ink": a.bg,
    "--accent-ink-weak": `color-mix(in oklab, ${a.bg} 14%, ${d.surface})`,
    "--series-1": a.bg,
    "--series-2": mix(40),
    "--series-3": `color-mix(in oklab, ${s.bg} 70%, ${d.bg})`,
    "--font-display": p.fonts.display,
    "--font-ui": p.fonts.ui,
    "--font-num": p.fonts.num,
    ...typeVars((p as { type?: string }).type, typeof document !== "undefined" ? document.documentElement.lang || "en" : "en"),
    "--radius": `${p.radius}px`,
    // shadcn contract
    "--background": d.bg,
    "--foreground": d.ink,
    "--card": d.surface,
    "--card-foreground": d.ink,
    "--popover": d.surface,
    "--popover-foreground": d.ink,
    "--primary": a.bg,
    "--primary-foreground": a.ink,
    "--secondary": s.tint,
    "--secondary-foreground": d.ink,
    "--muted": mix(6),
    // borrowed components put paragraphs (alert descriptions) in muted-foreground: that is reading text, so t2
    "--muted-foreground": textRoles(p).t2,
    // text on status fills (count badges): white on the darker status colors of light palettes, the page ink on the
    // lighter ones dark palettes use
    "--on-status": contrast("#ffffff", m.neg) >= 4.5 ? "#ffffff" : contrast(d.bg, m.neg) >= contrast(d.ink, m.neg) ? d.bg : d.ink,
    "--accent": mix(6),
    "--accent-foreground": d.ink,
    "--destructive": m.neg,
    "--border": mix(12),
    "--input": mix(22),
    "--ring": a.bg,
    // Astryx contract (so borrowed Astryx components obey the same 60/30/10)
    "--color-background-body": d.bg,
    "--color-background-surface": d.surface,
    "--color-background-card": d.surface,
    "--color-background-popover": d.surface,
    "--color-background-muted": mix(6),
    "--color-background-inverted": s.bg,
    "--color-text-primary": d.ink,
    "--color-text-secondary": mix(64),
    "--color-text-accent": a.bg,
    "--color-icon-primary": d.ink,
    "--color-icon-secondary": mix(64),
    "--color-icon-accent": a.bg,
    "--color-accent": a.bg,
    "--color-accent-muted": `color-mix(in oklab, ${a.bg} 14%, ${d.surface})`,
    "--color-on-accent": a.ink,
    "--color-border": mix(12),
    "--color-border-control": mix(22),
    "--color-border-emphasized": mix(40),
    "--color-success": m.pos,
    "--color-error": m.neg,
    "--color-warning": m.warn,
    "--font-family-body": p.fonts.ui,
    "--font-family-heading": p.fonts.display,
    "--font-family-code": p.fonts.num,
    "--radius-container": `${p.radius + 1}px`,
    "--radius-element": `${p.radius}px`,
  };
}

/* ── text roles: 3 text colors + 1 accent per surface, computed to exact hex so they can be checked and listed ── */
const srgbToLin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const linToSrgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
function hexToOklab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => srgbToLin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q];
}
function oklabToHex([L, A, B]: [number, number, number]): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, q = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * q, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * q, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * q];
  return "#" + rgb.map((v) => Math.round(Math.min(1, Math.max(0, linToSrgb(v))) * 255).toString(16).padStart(2, "0")).join("");
}
/** same as CSS color-mix(in oklab, fg pct%, bg) */
export function mixOk(fg: string, bg: string, pct: number): string {
  const a = hexToOklab(fg), b = hexToOklab(bg), t = pct / 100;
  return oklabToHex([a[0] * t + b[0] * (1 - t), a[1] * t + b[1] * (1 - t), a[2] * t + b[2] * (1 - t)]);
}
/** lightest mix of fg into bg (from `start`%) that still reads at `min`:1 on every given background */
function readable(fg: string, bg: string, start: number, min: number, on: string[]): string {
  for (let pct = start; pct <= 100; pct += 2) {
    const c = mixOk(fg, bg, pct);
    if (on.every((x) => contrast(c, x) >= min)) return c;
  }
  return fg;
}

export interface TextRoles {
  /** 主：标题、正文、数字 */ t1: string;
  /** 次：标签、说明 */ t2: string;
  /** 弱：时间、单位、坐标轴、占位 */ t3: string;
  /** 强调：链接、唯一需要被看到的那一处 */ accent: string;
  /** 结构色（导航、色带）上的主 / 次文字 */ onSec1: string; onSec2: string;
  /** 深色浮层（提示、代码块）上的主 / 次文字 */ inv1: string; inv2: string;
}
/** a highlighter drawn behind words in the page's ink: the structure colour, thinned toward the page until the ink reads on it */
export function markOf(p: Palette): string {
  for (let pct = 100; pct > 0; pct -= 5) { const c = pct === 100 ? p.secondary.bg : mixOk(p.secondary.bg, p.dominant.bg, pct); if (contrast(p.dominant.ink, c) >= 4.5) return c; }
  return p.dominant.bg;
}
export function textRoles(p: Palette): TextRoles {
  const d = p.dominant, s = p.secondary, a = p.accent;
  // every background text can sit on: page, card, hover/selected tints (n-100, accent-weak) and the table-head tint
  const surf = [d.bg, d.surface, mixOk(d.ink, d.bg, 6), mixOk(a.bg, d.surface, 14), s.tint];
  const t3 = readable(d.ink, d.bg, 60, 4.6, surf);
  const t3pct = (() => { for (let x = 60; x <= 100; x += 2) if (mixOk(d.ink, d.bg, x) === t3) return x; return 60; })();
  const t2 = readable(d.ink, d.bg, Math.max(t3pct + 14, 76), 4.6, surf);
  const accent = surf.every((x) => contrast(a.bg, x) >= 4.6) ? a.bg : readable(d.ink, a.bg, 4, 4.6, surf);
  return {
    t1: d.ink, t2, t3, accent,
    onSec1: s.ink, onSec2: readable(s.ink, s.bg, 70, 4.6, [s.bg]),
    inv1: d.surface, inv2: readable(d.surface, d.ink, 70, 4.6, [d.ink]),
  };
}

/** WCAG 2.x contrast ratio for two hex colors */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** hover and press colours of the accent, worked out from the palette (see paletteVars) */
export function accentStates(p: Palette): { "--c-acc-hover": string; "--c-acc-press": string } {
  // a press reads as "pushed in" when the colour gets deeper, on light and dark pages alike. Deeper is toward black
  // as long as the label still reads at 4.5:1; only an accent whose label is dark and that cannot go deeper turns lighter.
  const a = p.accent;
  const deep = (pct: number) => mixOk("#000000", a.bg, pct);
  const ok = (c: string) => contrast(a.ink, c) >= 4.5;
  if (ok(deep(18))) return { "--c-acc-hover": deep(8), "--c-acc-press": deep(18) };
  if (ok(deep(10))) return { "--c-acc-hover": deep(5), "--c-acc-press": deep(10) };
  return { "--c-acc-hover": mixOk("#ffffff", a.bg, 8), "--c-acc-press": mixOk("#ffffff", a.bg, 18) };
}

export function checkPalette(p: Palette): string[] {
  const out: string[] = [];
  const need = (label: string, fg: string, bg: string, min: number) => {
    const r = contrast(fg, bg);
    if (r < min) out.push(tr("{id}: {label} 对比度 {ratio} < {min}", { id: p.id, label, ratio: r.toFixed(2), min }));
  };
  need(tr("正文/底色"), p.dominant.ink, p.dominant.bg, 7);
  need(tr("结构区文字"), p.secondary.ink, p.secondary.bg, 4.5);
  need(tr("强调色按钮文字"), p.accent.ink, p.accent.bg, 4.5);
  need(tr("按下的强调色按钮文字"), p.accent.ink, accentStates(p)["--c-acc-press"], 4.5);
  need(tr("强调色/底色（非文字）"), p.accent.bg, p.dominant.bg, 3);
  const t = textRoles(p);
  for (const [label, fg, bg] of [[tr("次要文字"), t.t2, p.dominant.surface], [tr("弱文字"), t.t3, p.dominant.surface], [tr("弱文字/底色"), t.t3, p.dominant.bg], [tr("强调文字"), t.accent, p.dominant.surface], [tr("结构区次要文字"), t.onSec2, p.secondary.bg], [tr("深色浮层次要文字"), t.inv2, p.dominant.ink]] as const) need(label, fg, bg, 4.5);
  for (const [label, c] of [[tr("正向文字"), p.semantic.pos], [tr("负向文字"), p.semantic.neg], [tr("提醒文字"), p.semantic.warn]] as const) { need(label, c, p.dominant.surface, 4.5); need(`${label} / tint`, c, p.secondary.tint, 4.5); }
  return out;
}
