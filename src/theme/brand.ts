/**
 * KumiUI's own look, for the app's front door. Not in the palette list: the composer never picks it for anyone's page.
 * Washi-stone paper, indigo (藍) for the structure, one Amur-cork yellow (黄蘗) for the main action on the indigo ground.
 */
import type { Palette } from "./palettes";

const BRAND_FONT = `"Bricolage Grotesque Variable", "Noto Sans SC", "Noto Sans JP", "PingFang SC", "Hiragino Sans", sans-serif`;
const PLEX = `"IBM Plex Sans", "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;

export const BRAND: Palette = {
  id: "kumi-brand",
  name: "KumiUI",
  mode: "light",
  fits: ["marketing"],
  note: "",
  dominant: { bg: "#f1f2ee", surface: "#fcfcfa", ink: "#121a2e" },
  secondary: { bg: "#121a2e", ink: "#f1f2ee", tint: "#e8ebf1" },
  accent: { bg: "#26398a", ink: "#ffffff" }, // the yellow stays on the indigo hero only: on paper it would not reach 3:1
  semantic: { pos: "#2e6b45", neg: "#a63d2c", warn: "#85600f" },
  fonts: { display: BRAND_FONT, ui: PLEX, num: `"IBM Plex Mono", ui-monospace, Menlo, monospace` },
  radius: 6,
};
