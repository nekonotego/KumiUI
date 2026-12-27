/**
 * A complaint about a website ("太土了", "高级一点", "太挤了"). A site is drawn by a whole style pack, so the settings
 * restyle.ts turns (card shadows, material) mostly have nothing to act on there: the page said it had changed and looked
 * the same. Here every complaint has an answer that can be seen on any site, and said again it goes one further instead
 * of repeating itself. What only the person can decide (what to cut) is still only named.
 *
 * Pure: ids in, ids out. The app puts it on the page and says what was done.
 */
import type { Complaint } from "./vocab";
import type { SiteLook } from "../theme/styles";

/** the packs that answer a complaint about the whole look, best first. Restraint for "tacky" and "classier"; a hand of
 *  its own for "looks AI-made". None of the glossy, soft or hard-shadow packs: those only a person or the model choose. */
export const ANSWER_PACKS: Record<string, readonly string[]> = {
  tacky: ["washi", "swiss", "editorial", "nature"],
  classier: ["editorial", "washi", "luxe", "swiss"],
  ugly: ["editorial", "nature", "swiss", "washi"],
  plain: ["riso", "bauhaus", "luxe", "editorial"],
  "ai-look": ["riso", "editorial", "washi", "bauhaus"],
};
export interface SiteNow extends SiteLook { style?: string }
export interface SiteAnswer { pack?: string; look: SiteLook; done: ("pack" | "colours" | "face" | "roomy" | "larger")[]; left: ("messy" | "wordy")[]; /** complaints this does not answer (the feel of a press): restyle.ts does */ rest: Complaint[] }

/** the next one that is neither on the page nor was before (since the page was made); all tried: round again */
const next = (list: readonly string[], now: string | undefined, worn: readonly (string | undefined)[]): string | undefined =>
  list.find((x) => x !== now && !worn.includes(x)) ?? list.find((x) => x !== now);

/**
 * @param worn how the page looked before each change made so far, oldest first
 * @param fits whether a pack is drawn for this page's trade (those come first)
 * @param offers the quiet colour sets that go with a pack, and the faces that suit the trade
 */
export function answerSite(said: readonly Complaint[], now: SiteNow & { type?: string }, worn: readonly (SiteNow & { type?: string })[], fits: (pack: string) => boolean, offers: { colours: (style: string | undefined) => readonly string[]; faces: readonly string[] }): SiteAnswer {
  const out: SiteAnswer = { look: {}, done: [], left: [], rest: [] };
  const did = (k: SiteAnswer["done"][number]) => { if (!out.done.includes(k)) out.done.push(k); };
  const whole = said.find((c) => ANSWER_PACKS[c.id]);
  if (whole) {
    const list = ANSWER_PACKS[whole.id];
    out.pack = next([...list.filter(fits), ...list.filter((x) => !fits(x))], now.style, worn.map((w) => w.style)); did("pack");
  }
  const style = out.pack ?? now.style;
  for (const c of said) {
    if (ANSWER_PACKS[c.id]) continue;
    if (c.id === "clashing") { const id = next(offers.colours(style), now.colours, worn.map((w) => w.colours)); if (id) { out.look.colours = id; did("colours"); } }
    else if (c.id === "cheap-type") { const id = next(offers.faces, now.type, worn.map((w) => w.type)); if (id) { out.look.face = id; did("face"); } }
    else if (c.id === "cramped" || c.id === "messy") { if (!now.roomy) { out.look.roomy = true; did("roomy"); } if (c.id === "messy" || now.roomy) out.left.push("messy"); }
    else if (c.id === "hard-to-read") { if (!now.larger) { out.look.larger = true; did("larger"); } }
    else if (c.id === "wordy") out.left.push("wordy");
    else out.rest.push(c);
  }
  out.left = [...new Set(out.left)];
  return out;
}
