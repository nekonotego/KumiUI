/**
 * KumiUI's own look, for the app's front door. Not in the palette list: the composer never picks it for anyone's page.
 * A dark, quiet room and one Amur-cork yellow (黄蘗) for the main action: every other colour on screen belongs to
 * the page being made. The same values are the fallback in tokens.css, which the rest of the app wears.
 */
import type { Palette } from "./palettes";

const BRAND_FONT = `"Mona Sans Variable", "Noto Sans SC", "Noto Sans JP", "PingFang SC", "Hiragino Sans", sans-serif`;
const PLEX = `"Mona Sans Variable", "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;

export const BRAND: Palette = {
  id: "kumi-brand",
  name: "KumiUI",
  mode: "dark",
  fits: ["marketing"],
  note: "",
  dominant: { bg: "#0e0f11", surface: "#1a1c20", ink: "#f5f5f3" },
  secondary: { bg: "#17181b", ink: "#f5f5f3", tint: "#24262b" }, // bands stay within a step of the ground: no slab, no seam
  accent: { bg: "#ffd23f", ink: "#0e0f11" },
  semantic: { pos: "#7fd1a0", neg: "#ff9c8a", warn: "#f2c14e" },
  fonts: { display: BRAND_FONT, ui: PLEX, num: `"IBM Plex Mono", ui-monospace, Menlo, monospace` },
  radius: 6,
};
