/**
 * 品牌导入 (Pro): logo image or a few hex codes → the three role colors of a brand palette.
 * k-means on the logo's opaque, non-near-white pixels; then:
 *   accent    the most saturated cluster (what people remember from the logo)
 *   secondary the darkest strong cluster, or the accent pushed dark (30% structure must carry light text)
 *   dominant  near-white tinted 3–5% toward the accent hue (60% surface; never pure white, never cream)
 *   ink       near-black tinted toward the secondary
 * The palette is then built and contrast-fixed by brandPalette() in taste.ts.
 */
const toHex = (c: number[]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = ([r, g, b]: number[]) => 0.299 * r + 0.587 * g + 0.114 * b;
const sat = ([r, g, b]: number[]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
};
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v * (1 - t) + b[i] * t);

export async function colorsFromImage(file: File, k = 5): Promise<string[]> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const c = document.createElement("canvas");
    const s = 72 / Math.max(img.width, img.height);
    c.width = Math.max(1, Math.round(img.width * s));
    c.height = Math.max(1, Math.round(img.height * s));
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const px: number[][] = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const p = [d[i], d[i + 1], d[i + 2]];
      if (lum(p) > 242 && sat(p) < 0.08) continue; // background white
      px.push(p);
    }
    if (!px.length) return [];
    let cent = Array.from({ length: k }, (_, j) => px[Math.floor((j / k) * px.length)]);
    for (let it = 0; it < 12; it++) {
      const sums = cent.map(() => [0, 0, 0, 0]);
      px.forEach((p) => {
        let bi = 0, bd = Infinity;
        cent.forEach((c2, j) => {
          const dd = (p[0] - c2[0]) ** 2 + (p[1] - c2[1]) ** 2 + (p[2] - c2[2]) ** 2;
          if (dd < bd) { bd = dd; bi = j; }
        });
        const s2 = sums[bi];
        s2[0] += p[0]; s2[1] += p[1]; s2[2] += p[2]; s2[3]++;
      });
      cent = sums.map((s2, j) => (s2[3] ? [s2[0] / s2[3], s2[1] / s2[3], s2[2] / s2[3]] : cent[j]));
      (cent as any).counts = sums.map((s2) => s2[3]);
    }
    const counts: number[] = (cent as any).counts;
    return cent.map((c2, j) => ({ hex: toHex(c2), n: counts[j] })).filter((x) => x.n > px.length * 0.02).sort((a, b) => b.n - a.n).map((x) => x.hex);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function parseHexList(text: string): string[] {
  return [...text.matchAll(/#?([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map((m) => {
    const h = m[1].length === 3 ? m[1].split("").map((x) => x + x).join("") : m[1];
    return "#" + h.toLowerCase();
  });
}

export function rolesFromColors(colors: string[]): { dominant: string; secondary: string; accent: string; ink: string; mode: "light" | "mixed" } | null {
  if (!colors.length) return null;
  const rgb = colors.map(fromHex);
  const accent = [...rgb].sort((a, b) => sat(b) * (1 - Math.abs(lum(b) - 120) / 255) - sat(a) * (1 - Math.abs(lum(a) - 120) / 255))[0];
  const darks = rgb.filter((c) => lum(c) < 90 && c !== accent);
  const secondary = darks.length ? darks.sort((a, b) => lum(a) - lum(b))[0] : mix(accent, [16, 18, 22], 0.72);
  const dominant = mix([248, 248, 246], accent, 0.04);
  const ink = mix([22, 24, 26], secondary, 0.25);
  return { dominant: toHex(dominant), secondary: toHex(secondary), accent: toHex(accent), ink: toHex(ink), mode: "mixed" };
}
