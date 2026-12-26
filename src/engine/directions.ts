/**
 * 方向: three whole directions for one page, so the person picks instead of designing.
 *
 * A direction is a bundle — arrangement + palette + surface/material/motion + density — and the three are
 * chosen to be far apart (different layout, different palette mode or typeface, different preset), not three
 * shades of the same idea. Each one says who it is for and what it costs. Rules only, instant, no model.
 *
 * Mixing: any direction's arrangement can be combined with any other's look (mix()).
 */
import type { Spec } from "./spec";
import { variantsOf, type Variant } from "../editor/variants";
import { palettes, choosePalette, type Palette, type PageKind } from "../theme/palettes";
import { PRESETS, recommendStyles, MATERIALS, SURFACES, MOTIONS, type StylePreset } from "../theme/surface";
import { paletteEffects } from "./consequence";
import { readIntent } from "./infer";
import type { Taste } from "../taste/taste";
import { trIn } from "../i18n/ui";
const tr = trIn("engine");

export type Density = "compact" | "comfortable";
export interface Look { palette: Palette; preset: StylePreset; density: Density }
export interface Direction extends Look {
  id: "steady" | "dense" | "distinct";
  name: string;
  /** one line: what this direction is */
  pitch: string;
  forWhom: string;
  /** what you give up */
  costs: string[];
  layout: Variant;
}

const effectsOf = (p: StylePreset) => [
  ...(MATERIALS.find((m) => m.id === p.material)?.effects ?? []),
  ...(SURFACES.find((s) => s.id === p.surface)?.effects ?? []),
  ...(MOTIONS.find((m) => m.id === p.motion)?.effects ?? []),
];
/** sentences that state a downside: "…会…", "…不…", "…慢…", "…乱…", "…吵…", "…花…", "…松…" */
// downside sentences among the effect texts, in each language they are shown in
const COST = /会|慢|乱|吵|花|松|下降|分散|不(?!影响)|\b(busy|longer|drops?|loud|loose|cluttered|distracting)\b|うるさ|読みにく|下が|間延び|散らか|気が散/i;  // i18n-skip
const fontKey = (p: Palette) => p.fonts.display.split(",")[0];

/** how different two looks are: mode, typeface, accent hue, preset, density */
function distance(a: Look & { layout?: string }, b: Look & { layout?: string }) {
  let d = 0;
  if (a.palette.mode !== b.palette.mode) d += 3;
  if (fontKey(a.palette) !== fontKey(b.palette)) d += 2;
  if (a.palette.id !== b.palette.id) d += 1;
  if (a.preset.surface !== b.preset.surface) d += 2;
  if (a.preset.material !== b.preset.material) d += 1;
  if (a.density !== b.density) d += 1;
  if (a.layout && b.layout && a.layout !== b.layout) d += 2;
  return d;
}

export function directionsFor(spec: Spec, request: string, kind: string, taste?: Taste, current?: Palette): Direction[] {
  const intent = readIntent(request); // English / Japanese requests read with the same keywords
  const k = (["tool", "marketing", "content", "commerce"].includes(kind) ? kind : "tool") as PageKind;
  const layouts = variantsOf(spec, intent, taste);
  const byId = (id: string) => layouts.find((v) => v.id === id) ?? layouts[0];
  const ranked = recommendStyles(k, intent, taste?.feedback?.filter((f) => f.reasons.includes("太像AI")).length ?? 0); // i18n-skip
  const fits = palettes.filter((p) => p.fits.includes(k) && !paletteEffects(p, k).some((e) => e.tone === "bad"));
  const pool = fits.length ? fits : palettes;

  // 1 稳妥: what the rules recommend, current arrangement
  const steady: Look & { layout: string } = { palette: current ?? choosePalette(k, intent), preset: ranked[0] ?? PRESETS[0], density: "comfortable", layout: "current" };

  // 2 紧凑高效: most information per screen — flat/paper surface, compact, table-first or side-by-side
  const densePreset = PRESETS.find((p) => p.id === (k === "marketing" || k === "content" ? "report" : "tool"))!;
  const first = (...ids: string[]) => ids.map((id) => layouts.find((v) => v.id === id)).find(Boolean);
  // site pages: the dense direction gets to the price fast, the distinct one leads with proof
  const site = k === "marketing" || k === "content";
  const denseLayout = (site ? first("price", "pair") : first("rail", "table", "pair", "flip")) ?? byId("current");
  const dense = pick(pool, { preset: densePreset, density: "compact" as Density, layout: denseLayout.id }, [steady]);

  // 3 有个性: least template-like — a preset with a strong surface, a different typeface or mode, the main view wide
  const strong = k === "tool" || k === "commerce" ? ["bold", "app"] : ["bold", "showcase", "app"];
  const bold = ranked.find((p) => p.id !== steady.preset.id && strong.includes(p.id)) ?? PRESETS.find((p) => p.id === (steady.preset.id === "bold" ? "app" : "bold"))!;
  // never the same arrangement as the other two when another exists
  const wideLayout = [site ? first("proof", "plain") : first("focus", "wide"), first("flip", "plain"), byId("current")].find((v) => v && v.id !== denseLayout.id) ?? byId("current");
  const distinct = pick(pool.length > 2 ? pool : palettes, { preset: bold, density: "comfortable" as Density, layout: wideLayout.id }, [steady, dense]);

  // an arrangement that is the page as it stands is not announced as another one
  const now = JSON.stringify(byId("current").spec.elements);
  const laid = (id: string) => JSON.stringify(byId(id).spec.elements) === now ? tr("排法不动") : byId(id).name;
  // every direction gives something up; say it even when the preset text does not
  const BASE_COST: Record<Direction["id"], string> = {
    steady: tr("和大多数同类页面最像，不容易被记住"),
    dense: tr("一屏信息多，第一次看的人要多花几秒找重点"),
    distinct: tr("风格强，以后加内容时更容易显得不协调"),
  };
  const mk = (id: Direction["id"], name: string, pitch: string, forWhom: string, l: Look & { layout: string }): Direction => ({
    id, name, pitch, forWhom, palette: l.palette, preset: l.preset, density: l.density, layout: byId(l.layout),
    costs: [BASE_COST[id], ...effectsOf(l.preset).filter((t) => COST.test(t)), ...paletteEffects(l.palette, k).filter((e) => e.tone === "bad").map((e) => e.text)].slice(0, 2),
  });
  return [
    mk("steady", tr("稳妥"), tr("{preset} · {palette}，排法不动", { preset: steady.preset.name, palette: steady.palette.name.split(" ")[0] }), tr("第一次上线、不想冒险"), steady),
    mk("dense", tr("紧凑高效"), tr("{preset} · {palette} · 紧凑密度 · {layout}", { preset: dense.preset.name, palette: dense.palette.name.split(" ")[0], layout: laid(dense.layout) }), tr("每天盯数字、逐条核对的人"), dense),
    mk("distinct", tr("有个性"), `${distinct.preset.name} · ${distinct.palette.name.split(" ")[0]} · ${laid(distinct.layout)}`, tr("要让人记住、不想像模板"), distinct),
  ];
}

/** the palette that sits farthest from the directions already chosen */
function pick(pool: Palette[], base: { preset: StylePreset; density: Density; layout: string }, taken: (Look & { layout: string })[]) {
  let best = { ...base, palette: pool[0] }, bestD = -1;
  for (const palette of pool) {
    const cand = { ...base, palette };
    const d = Math.min(...taken.map((t) => distance(cand, t)));
    if (d > bestD) { best = cand; bestD = d; }
  }
  return best;
}

/** arrangement from one direction, look from another */
export function mix(layoutFrom: Direction, lookFrom: Direction): Direction {
  if (layoutFrom.id === lookFrom.id) return layoutFrom;
  return { ...lookFrom, id: lookFrom.id, name: tr("{layout}的排法 + {look}的外观", { layout: layoutFrom.name, look: lookFrom.name }), layout: layoutFrom.layout, pitch: `${layoutFrom.layout.name} · ${lookFrom.preset.name} · ${lookFrom.palette.name.split(" ")[0]}` };
}
