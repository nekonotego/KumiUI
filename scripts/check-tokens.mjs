#!/usr/bin/env node
/**
 * Design-token gate (docs/设计规范.md). Component styles may only use:
 *  - font-size: var(--fs-xs|sm|md|lg|xl|2xl) or inherit; var(--fs-3xl) for the display line of a public site
 *  - text color: the text roles (--text-1/2/3, --text-accent, --on-sec-1/2, --inv-1/2, --c-acc-ink,
 *    --pos/--neg/--warn, --on-status) or inherit/currentColor
 *  - padding / margin / gap in px: multiples of 4 (0, 1px and 2px allowed as hairline nudges)
 *  - transition / animation timing: var(--dur-1/2/3) and var(--ease), so the motion level applies (endless loops exempt)
 * tokens.css defines the values and is not checked; optional packs under packs/ are checked when present. Exit 1 on any violation.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { appContrast } from "./test/tokens.contrast.mjs";

// component styles + any optional component packs present in this checkout (packs/<name>/index.tsx)
const packs = existsSync("packs") ? readdirSync("packs").map((d) => `packs/${d}/index.tsx`).filter((f) => existsSync(f)) : [];
// the app's own chrome (top bar, check page, home, pricing, editor, studio) is held to the same scale
const FILES = ["src/components/kumi.css", "src/playground.css", ...packs, ...readdirSync("src/components").filter((f) => f.endsWith(".tsx")).map((f) => `src/components/${f}`)];
const FS_OK = /^(var\(--fs-(xs|sm|md|lg|xl|2xl|3xl|sign)\)|inherit)$/; // 3xl and sign (the name of a site with no picture) exist on public sites only (tokens.css .k-site)
const ROLE = "text-1|text-2|text-3|text-accent|on-sec-1|on-sec-2|inv-1|inv-2|c-acc-ink|pos|neg|warn|on-status";
const COLOR_OK = /^(inherit|currentColor|transparent|var\(--nav-link, var\(--(on-sec-1|on-sec-2)\)\)|var\(--(text-1|text-2|text-3|text-accent|on-sec-1|on-sec-2|inv-1|inv-2|c-acc-ink|pos|neg|warn|on-status)\))$/;
const SPACE_PROPS = /^(padding|margin|gap|row-gap|column-gap)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$/;

const bad = [];
for (const f of FILES) {
  const src = readFileSync(f, "utf8");
  // for .tsx only look inside CSS template strings (`...`) that contain declarations
  // for .tsx: the \`const css = \`...\`\` style block, plus single-line style objects checked below
  const css = f.endsWith(".css") ? src : (src.match(/const css = `([^`]*)`/)?.[1] ?? "");
  const lines = css.split("\n");
  const off = f.endsWith(".css") ? 0 : src.slice(0, Math.max(0, src.indexOf(css))).split("\n").length - 1; // report file lines, not lines of the css block
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/(?:^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
      const prop = m[1], val = m[2].trim().replace(/\s*!important$/, "");
      if (prop === "font" && /\d+(\.\d+)?px/.test(val)) bad.push(`${f}:${i + 1 + off} font: ${val}（字号用 var(--fs-*)）`);
      if (prop === "font-size" && !FS_OK.test(val)) bad.push(`${f}:${i + 1 + off} font-size: ${val}`);
      const colorOk = (v) => COLOR_OK.test(v) || (/\?/.test(v) && [...v.matchAll(/var\(--[a-z0-9-]+\)/g)].every((x) => COLOR_OK.test(x[0])));
      if (prop === "color" && !colorOk(val)) bad.push(`${f}:${i + 1 + off} color: ${val}`);
      // motion: one-shot transitions and animations take their time and curve from the tokens (--dur-1/2/3, --ease),
      // so the theme's motion level (quiet / standard / expressive) reaches them. Endless loops (pulse, spin) keep their period.
      if (/^(transition|animation)(-duration|-timing-function)?$/.test(prop) && !/infinite/.test(val)) {
        const lit = [...val.matchAll(/(?<![\w.(-])(\d*\.?\d+)(ms|s)\b/g)].filter((t) => Number(t[1]) !== 0);
        if (lit.length) bad.push(`${f}:${i + 1 + off} ${prop}: ${val}（时长用 var(--dur-1/2/3)）`);
        if (/cubic-bezier|\bease(-in|-out|-in-out)?\b|\blinear\b/.test(val.replace(/var\(--k-release-ease(, var\(--ease\))?\)/g, "").replace(/var\(--ease(-exit|-move|-spring)?\)/g, ""))) bad.push(`${f}:${i + 1 + off} ${prop}: ${val}（曲线用 var(--ease) / var(--ease-exit) / var(--ease-move) / var(--ease-spring)）`);
      }
      // motion bounds: a control never grows or shrinks by more than a few percent (0.96–1.05), and nothing travels
      // further than 24px on its way in. Bigger moves read as decoration, not as a state change.
      if (f.endsWith("kumi.css") && /^(transform|scale|translate)$/.test(prop)) {
        for (const m of val.matchAll(/scale\((\d*\.?\d+)\)/g)) { const n = Number(m[1]); if (n !== 0 && n !== 1 && (n < 0.96 || n > 1.05)) bad.push(`${f}:${i + 1 + off} ${prop}: ${val}（缩放只在 0.96–1.05 之间）`); }
      }
      if (SPACE_PROPS.test(prop)) for (const px of val.matchAll(/(-?\d+(?:\.\d+)?)px/g)) {
        const n = Math.abs(Number(px[1]));
        if (n > 2 && n % 4 !== 0) bad.push(`${f}:${i + 1 + off} ${prop}: ${val}`);
      }
    }
  });
  // inline React styles / chart props
  if (f.endsWith(".tsx")) src.split("\n").forEach((line, i) => {
    if (/fontSize:\s*\d/.test(line)) bad.push(`${f}:${i + 1} inline fontSize（用 CSS 的 var(--fs-*)）`);
    if (/color: "(#|var\(--n-)/.test(line)) bad.push(`${f}:${i + 1} inline 文字颜色不是文字角色`);
    if (/transition: "[^"]*\d(ms|s)\b/.test(line)) bad.push(`${f}:${i + 1} inline transition 用了写死的时长（用 var(--dur-*)）`);
  });
}
// the app's own screens use the :root tokens, not a palette: check their text roles and input borders too
bad.push(...appContrast());
if (bad.length) {
  console.log(`设计规范检查：${bad.length} 处不在阶梯上\n  ` + bad.slice(0, 60).join("\n  ") + (bad.length > 60 ? `\n  … 还有 ${bad.length - 60} 处` : ""));
  process.exit(1);
}
console.log(`设计规范检查通过（${FILES.length} 个文件）：字号、文字颜色、间距、动效时长和缩放都在阶梯上；应用自己的界面对比度合格。`);
