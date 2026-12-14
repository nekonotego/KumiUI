/**
 * The app's own screens (check page, home, pricing, editor chrome) are painted from the :root tokens in
 * src/theme/tokens.css, not from a palette, so the palette contrast check never sees them. This reads those tokens and
 * checks every text role on every surface the app uses (4.5:1), and form-control borders (3:1, WCAG 1.4.11).
 * Run by `npm run test:tokens` (scripts/check-tokens.mjs).
 */
import { readFileSync } from "node:fs";

export function appContrast(file = "src/theme/tokens.css") {
  const css = readFileSync(file, "utf8");
  const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
  const vars = Object.fromEntries([...root.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const val = (v) => { let x = v; for (let i = 0; i < 5 && /^var\(--/.test(x); i++) x = vars[x.match(/^var\(--([\w-]+)/)[1]]; return x; };
  const lum = (hex) => {
    const h = hex.replace("#", ""), f = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const SURFACES = ["n-0", "n-50", "n-100", "c-surface", "c-dom"];
  const TEXT = ["text-1", "text-2", "text-3", "text-accent", "pos", "neg", "warn"];
  const bad = [];
  for (const t of TEXT) for (const s of SURFACES) {
    const a = val(`var(--${t})`), b = val(`var(--${s})`);
    if (!/^#/.test(a ?? "") || !/^#/.test(b ?? "")) continue;
    const r = ratio(a, b);
    if (r < 4.5) bad.push(`--${t} ${a} on --${s} ${b}: ${r.toFixed(2)}:1 (needs 4.5)`);
  }
  for (const s of ["n-0", "n-50"]) {
    const a = val("var(--input)"), b = val(`var(--${s})`), r = ratio(a, b);
    if (r < 3) bad.push(`--input ${a} on --${s} ${b}: ${r.toFixed(2)}:1 (borders need 3)`);
  }
  return bad;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const bad = appContrast();
  if (bad.length) { console.log("App screens contrast:\n  " + bad.join("\n  ")); process.exit(1); }
  console.log("App screens contrast OK");
}
