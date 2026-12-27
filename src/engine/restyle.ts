/**
 * A complaint about the page in front of the person ("太土", "太挤", "高级一点", "AIっぽい") changes that page's look
 * instead of building a new page. Each complaint maps to settings KumiUI owns (material, surface, motion, spacing,
 * type face, palette); what only a person can decide (which section to drop, which words to cut) is named, not
 * guessed. The complaints themselves and their meaning live in vocab.ts (COMPLAINTS).
 *
 * Pure: no React, no CSS. The app applies `next`, says `done` and `left` in the person's language, and keeps the
 * previous look so "改回去" can put it back.
 */
import type { Complaint } from "./vocab";
import type { Material, MotionLevel, Surface } from "../theme/surface";

export interface Look { material: Material; surface: Surface; motion: MotionLevel; density: "compact" | "comfortable"; type: string; palette: string | null }
/** done: what changed; left: what needs the person (`messy`, `wordy`, `directions`, `palette`); same: nothing to change */
export interface Restyle { next: Look; done: ("material" | "surface" | "motion" | "density" | "type" | "palette")[]; left: ("messy" | "wordy" | "directions" | "palette")[] }

/**
 * @param faces the type pairings that suit this page's trade, best first (facesFor in theme/type.ts)
 * @param loud the ones among them made to shout (wide, slab): never the answer to "make it classier"
 */
export function restyle(said: readonly Complaint[], cur: Look, faces: readonly string[], loud: readonly string[] = []): Restyle {
  const next: Look = { ...cur };
  const done = new Set<Restyle["done"][number]>(), left = new Set<Restyle["left"][number]>();
  const calm = () => {
    if (next.material !== "solid") { next.material = "solid"; done.add("material"); }
    if (next.surface !== "flat") { next.surface = "flat"; done.add("surface"); }
  };
  const quiet = () => { if (next.motion !== "quiet") { next.motion = "quiet"; done.add("motion"); } };
  const air = () => { if (next.density !== "comfortable") { next.density = "comfortable"; done.add("density"); } };
  // a face made for this trade when the page has a generic one; asked about the type itself, the next one along
  const tradeFace = () => { if (faces.length && !faces.includes(next.type)) { next.type = faces[0]; done.add("type"); } };
  const otherFace = () => {
    const i = faces.indexOf(next.type), pick = faces.length ? faces[(i + 1) % faces.length] : undefined;
    if (pick && pick !== next.type) { next.type = pick; done.add("type"); }
  };
  const quietFace = () => {
    const pick = faces.find((f) => !loud.includes(f));
    if (pick && (loud.includes(next.type) || !faces.includes(next.type)) && pick !== next.type) { next.type = pick; done.add("type"); }
  };
  for (const c of said) {
    // already flat and solid: the next thing that changes how plain or loud a page reads is its type face; past that,
    // a whole different direction, which the person picks
    if (c.id === "tacky" || c.id === "ugly") { calm(); if (!done.size) { quietFace(); if (!done.size) otherFace(); left.add("directions"); } }
    else if (c.id === "classier") { calm(); quiet(); air(); quietFace(); if (!done.size) left.add("directions"); }
    else if (c.id === "cramped" || c.id === "hard-to-read") { air(); if (!done.size) left.add("messy"); } // already roomy: what is left is fewer things on the page
    else if (c.id === "ai-look") { calm(); tradeFace(); left.add("directions"); }
    else if (c.id === "plain") { otherFace(); left.add("directions"); }
    else if (c.id === "cheap-type") otherFace();
    // a palette the person picked goes back to the one chosen for the trade; the trade's own one is theirs to change
    else if (c.id === "clashing") { if (next.palette) { next.palette = null; done.add("palette"); } else left.add("palette"); }
    else if (c.id === "messy") { air(); left.add("messy"); }
    else if (c.id === "wordy") left.add("wordy");
    // a press that gives nothing back: the quiet level has no movement at all, so step up to the crisp feel
    else if (c.id === "dead-press") { if (next.motion === "quiet") { next.motion = "standard"; done.add("motion"); } }
  }
  return { next, done: [...done], left: [...left] };
}

/** "改回去", "撤销", "undo", "元に戻して": put the previous look back */
export const isUndo = (text: string): boolean => /^\s*(算了[，,]?\s*)?(你?先?改回去|改回来|撤销|还原|恢复(原样)?|undo|revert|put it back|元に戻(して|す)?|戻して|deshacer|vuelve atrás)\s*[。.!！]?\s*$/i.test(text); // i18n-skip
