/**
 * Surface material + motion level. Both are CSS custom properties merged into the theme style, so every place
 * that renders a page (preview, editor canvas, gallery, thumbnails) picks them up without extra wiring.
 *
 * Material applies only to floating layers (site nav, slide-over, command menu, popovers, dock, toasts) and the
 * sticky filter strip. Content cards stay solid: glass on content is the template look users read as "AI made".
 */
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

export type Material = "solid" | "frosted" | "glass" | "clear";
export type MotionLevel = "quiet" | "standard" | "expressive";
/** Card-level surface: how content blocks sit on the page. Separate from the floating-layer material. */
export type Surface = "flat" | "paper" | "outline" | "soft" | "raised";

export const MATERIALS: { id: Material; name: string; effects: string[] }[] = [
  { id: "solid", name: tr("实色"), effects: [tr("最清楚，渲染最快"), tr("打印、投屏、低端手机最稳"), tr("层次只靠阴影和边线")] },
  { id: "frosted", name: tr("磨砂"), effects: [tr("导航、侧滑面板、弹层半透明并模糊背后的内容，看得出“浮在上面”"), tr("只用在浮层上，内容卡片保持实色"), tr("旧浏览器或系统开了“减少透明度”时自动退回实色")] },
  { id: "glass", name: tr("玻璃"), effects: [tr("更通透，适合官网首屏、作品展示"), tr("天天用的后台会觉得花，读数字会慢一点"), tr("背后内容复杂时字的对比度会下降：已加深底色，但建议发布前跑一次无障碍检查")] },
  { id: "clear", name: tr("透明玻璃"), effects: [tr("几乎不模糊，背后的内容透过来；只适合压在照片、视频这类大块画面上"), tr("背后是文字或细线时，浮层上的字会难读：后台和内容页不要用"), tr("展示级：不会被自动推荐，检查关卡仍会提示")] },
];

export const SURFACES: { id: Surface; name: string; effects: string[] }[] = [
  { id: "flat", name: tr("平面"), effects: [tr("细线分区，没有阴影，信息最密"), tr("数据工具的默认选择")] },
  { id: "paper", name: tr("纸张"), effects: [tr("暖一点的底色和很淡的纸纹，像打印出来的报表"), tr("适合财务、报告、内容类页面"), tr("纹理很淡，不影响文字对比度")] },
  { id: "outline", name: tr("描边"), effects: [tr("粗边线加错位硬阴影，有个性、很好认"), tr("适合开发者工具、有态度的品牌官网"), tr("后台天天用会有点吵")] },
  { id: "soft", name: tr("柔和"), effects: [tr("大圆角、柔和投影、没有边线，像手机应用"), tr("适合 AI 助手、面向普通用户的应用"), tr("信息密的表格会显得松")] },
  { id: "raised", name: tr("浮起"), effects: [tr("每块都有投影，层次最明显"), tr("区块少的页面好看；区块多时整页会显得乱")] },
];

/** feTurbulence grain, 3% ink: visible up close, invisible to contrast checks */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.25 0 0 0 0 0.2 0 0 0 0 0.1 0 0 0 .05 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>')}")`;

export function surfaceCardVars(s: Surface): Record<string, string> {
  switch (s) {
    case "paper":
      return { "--frame-bg": "color-mix(in oklab, var(--c-surface) 93%, #efe3c8)", "--frame-texture": GRAIN, "--frame-border": "1px solid color-mix(in oklab, var(--c-ink) 12%, transparent)", "--frame-shadow": "0 1px 0 rgb(60 40 10 / .05), 0 10px 24px -20px rgb(60 40 10 / .35)" };
    case "outline":
      return { "--frame-border": "1.5px solid var(--c-ink)", "--frame-shadow": "3px 3px 0 var(--c-ink)", "--radius": "3px", "--frame-hover-shadow": "5px 5px 0 var(--c-ink)" };
    case "soft":
      return { "--frame-border": "1px solid transparent", "--frame-shadow": "0 1px 2px rgb(0 0 0 / .05), 0 12px 32px -14px rgb(0 0 0 / .2)", "--radius": "16px" };
    case "raised":
      return { "--frame-border": "1px solid color-mix(in oklab, var(--c-ink) 6%, transparent)", "--frame-shadow": "0 2px 4px rgb(0 0 0 / .06), 0 18px 40px -22px rgb(0 0 0 / .35)" };
    default:
      return {};
  }
}

export const MOTIONS: { id: MotionLevel; name: string; effects: string[] }[] = [
  { id: "quiet", name: tr("安静"), effects: [tr("只保留状态变化（展开、切换、拖动）"), tr("适合天天用的后台和数据密集的页面")] },
  { id: "standard", name: tr("标准"), effects: [tr("区块进入时轻微上浮，悬停有反馈"), tr("大多数页面的合适选择")] },
  { id: "expressive", name: tr("表现"), effects: [tr("区块依次进场、卡片悬停抬起"), tr("适合官网、演示、作品集；后台用会分散注意力"), tr("系统开了“减少动态效果”时自动关掉")] },
];

export function surfaceVars(m: Material, motion: MotionLevel, surface: Surface = "flat", feel?: Feel): Record<string, string> {
  const mat: Record<Material, Record<string, string>> = {
    solid: {},
    frosted: {
      "--float-bg": "color-mix(in oklab, var(--c-surface) 80%, transparent)",
      "--float-blur": "blur(14px) saturate(1.3)",
      "--float-border": "1px solid color-mix(in oklab, var(--c-ink) 9%, transparent)",
      "--nav-bg": "color-mix(in oklab, var(--c-sec) 90%, transparent)",
      "--nav-link": "var(--on-sec-1)",
      "--scrim-blur": "blur(3px)",
      "--sticky": "sticky", "--sticky-on": "1",
    },
    glass: {
      // liquid-glass look, within our rules: the pane takes a trace of the accent (a tint, as in Apple's material),
      // a light rim on top and a faint shade underneath give it thickness. It still frosts what is behind it
      // ("regular" glass): a clear pane that lets the page through cannot keep text at 4.5:1, so there is none.
      "--float-bg": "color-mix(in oklab, color-mix(in oklab, var(--c-surface) 95%, var(--c-acc)) 68%, transparent)",
      "--float-blur": "blur(22px) saturate(1.7)",
      "--float-border": "1px solid color-mix(in oklab, white 38%, transparent)",
      "--float-shine": "inset 0 1px 0 color-mix(in oklab, white 45%, transparent), inset 0 -1px 0 color-mix(in oklab, black 8%, transparent)",
      "--nav-bg": "color-mix(in oklab, var(--c-sec) 82%, transparent)",
      "--nav-link": "var(--on-sec-1)",
      "--scrim-blur": "blur(6px)",
      "--sticky": "sticky", "--sticky-on": "1",
    },
    // clear glass (showcase): the page shows through with only a light blur, as over a photo or video. Text on the
    // layer gets a halo of the surface colour, which is what keeps it readable when what is behind it is busy.
    clear: {
      "--float-bg": "color-mix(in oklab, var(--c-surface) 46%, transparent)",
      "--float-blur": "blur(6px) saturate(1.5)",
      "--float-border": "1px solid color-mix(in oklab, white 45%, transparent)",
      "--float-shine": "inset 0 1px 0 color-mix(in oklab, white 55%, transparent), inset 0 -1px 0 color-mix(in oklab, black 10%, transparent)",
      "--float-halo": "0 0 2px var(--c-surface), 0 0 8px var(--c-surface)",
      "--nav-bg": "color-mix(in oklab, var(--c-sec) 70%, transparent)",
      "--nav-link": "var(--on-sec-1)",
      "--scrim-blur": "blur(2px)",
      "--sticky": "sticky", "--sticky-on": "1",
    },
  };
  const mo: Record<MotionLevel, Record<string, string>> = {
    quiet: { "--k-motion": "quiet", "--dur-1": "80ms", "--dur-2": "120ms", "--dur-3": "160ms", "--k-enter": "none", "--k-stagger": "0ms", "--k-hover-dur": "0ms", "--k-press": "none", "--dist-1": "0px", "--dist-2": "0px", "--dist-3": "0px" },
    standard: { "--k-motion": "standard", "--dur-1": "120ms", "--dur-2": "200ms", "--dur-3": "320ms", "--k-enter": "k-rise", "--k-stagger": "40ms", "--k-hover-dur": "160ms", "--k-enter-dur": "360ms" },
    expressive: { "--k-motion": "expressive", "--dur-1": "160ms", "--dur-2": "260ms", "--dur-3": "420ms", "--k-enter": "k-rise", "--k-lift-t": "translateY(-3px)", "--k-lift-shadow": "0 14px 30px -18px rgb(0 0 0 / .35)", "--k-stagger": "70ms", "--k-hover-dur": "220ms", "--k-enter-dur": "520ms", "--k-rise-y": "14px" },
  };
  return { ...surfaceCardVars(surface), ...mat[m], ...mo[motion], ...feelVars(feel ?? FEEL_OF[motion]) };
}

/* ───────── feel: what a press does ─────────
 * quiet   — no movement; the control only gets darker (or lighter on a dark field). Tables, back offices, clinics.
 * crisp   — it sinks 1px, gets darker and its shadow tightens; it comes straight back. Tools and most sites.
 * springy — a button gives a little (scale .96) and comes back with a small overshoot; a card-sized choice only sinks
 *           1px (the outside review: a whole card shrinking reads as misaligned, not as springy). Consumer apps, sweets, kids, fitness.
 * Each motion level has its feel (FEEL_OF); a page can name another. Under reduced motion only the shade is left. */
export type Feel = "quiet" | "crisp" | "springy";
export const FEELS: Feel[] = ["quiet", "crisp", "springy"];
export const FEEL_OF: Record<MotionLevel, Feel> = { quiet: "quiet", standard: "crisp", expressive: "springy" };
export function feelVars(feel: Feel): Record<string, string> {
  return {
    quiet: { "--k-feel": "quiet", "--k-press": "none", "--k-press-card": "none", "--k-press-shade": "18%", "--k-release-dur": "var(--dur-1)", "--k-release-ease": "var(--ease)" },
    crisp: { "--k-feel": "crisp", "--k-press": "translateY(1px)", "--k-press-card": "translateY(1px)", "--k-press-shade": "14%", "--k-release-dur": "var(--dur-1)", "--k-release-ease": "var(--ease)" },
    springy: { "--k-feel": "springy", "--k-press": "scale(.96)", "--k-press-card": "translateY(1px)", "--k-press-shade": "10%", "--k-release-dur": "var(--dur-3)", "--k-release-ease": "var(--ease-spring)" },
  }[feel];
}

/* ───────── recommendation: rules first, then the person's own past verdicts ───────── */
export interface StylePreset { id: string; name: string; material: Material; surface: Surface; motion: MotionLevel; why: string }

export const PRESETS: StylePreset[] = [
  { id: "tool", name: tr("清爽工具"), material: "solid", surface: "flat", motion: "quiet", why: tr("数字和表格最清楚，天天用不累") },
  { id: "report", name: tr("纸感报表"), material: "solid", surface: "paper", motion: "quiet", why: tr("像打印的报表，适合财务和周报") },
  { id: "app", name: tr("柔和应用"), material: "frosted", surface: "soft", motion: "standard", why: tr("像手机应用，适合 AI 助手和面向普通用户的界面") },
  { id: "bold", name: tr("结构感"), material: "solid", surface: "outline", motion: "standard", why: tr("粗线和硬阴影，好认、有态度，适合开发者工具和品牌官网") },
  { id: "showcase", name: tr("展示官网"), material: "glass", surface: "raised", motion: "expressive", why: tr("层次和动效最多，适合官网首屏和演示") },
];

/**
 * kind: the page kind the composer decided (tool / commerce / marketing / content).
 * rejectedAiLook: how many times this person rejected a page for 太像AI — glass and expressive motion get pushed down.
 */
export function recommendStyles(kind: string, intent: string, rejectedAiLook = 0): (StylePreset & { score: number; recommended: boolean })[] {
  const score = (p: StylePreset) => {
    let s = 0;
    if (kind === "marketing") s += { showcase: 3, bold: 2, app: 1, report: 0, tool: -1 }[p.id as "tool"] ?? 0;
    else s += { tool: 3, report: 1, app: 1, bold: 0, showcase: -2 }[p.id as "tool"] ?? 0;
    if (/(ai|助手|对话|聊天|agent|copilot|应用|app)/i.test(intent)) s += p.id === "app" ? 3 : 0;
    if (/(财务|记账|收支|报表|周报|报告|账|finance|report)/i.test(intent)) s += p.id === "report" ? 3 : 0;
    if (/(开发|api|developer|代码|工具链|cli)/i.test(intent)) s += p.id === "bold" ? 2 : 0;
    if (/(官网|展示|发布|品牌|landing|作品)/i.test(intent)) s += p.id === "showcase" ? 1 : 0;
    if (rejectedAiLook) s -= (p.material === "glass" || p.material === "clear" ? 2 : 0) + (p.motion === "expressive" ? 1 : 0);
    return s;
  };
  const ranked = PRESETS.map((p) => ({ ...p, score: score(p) })).sort((a, b) => b.score - a.score);
  return ranked.slice(0, 4).map((p, i) => ({ ...p, recommended: i === 0 }));
}
