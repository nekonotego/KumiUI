/**
 * AI designs, rules check. For a business site the model is the designer: it reads what the person gave (the facts,
 * never invented ones) and decides how the page looks and reads: which palette and type voice, which first screen,
 * the order of the sections, the tone each section sits on, how each section is laid out, how much it moves and how
 * dense it is. It does not write content: every word and picture on the page still comes from the facts (businessSite
 * builds the page from the plan), so it cannot invent a price, an opening time or a photo.
 *
 * The rules only gate: the plan's ids must exist, a first screen must have the pictures it shows, and the finished page
 * must pass lint with no errors. A plan that fails is sent back once with what failed; after that the rules' own page
 * is used and the log says why.
 *
 * Pure: the caller passes the model and the choices (palette and type lists), so this file imports no palette library,
 * no component and no CSS.
 */
import { HERO_LAYOUTS, HERO_PICS, type HeroLayout } from "../catalog/heroLayouts";
import { SECTION_IDS, type Facts, type SectionId, type SectionTone, type SitePlan } from "./intake";
import type { CallModel } from "./providers";

export interface DesignChoices {
  /** whole looks (src/theme/styles.ts): ground, type, edges, depth, signature details; the plan's first choice */
  styles?: { id: string; name: string; recipe: string; fits: string[]; family?: string; guard?: string;
    /** the pack's own section order, tones and layouts: what the page gets wherever the model's plan says nothing (never sent to the model) */
    plan?: SitePlan }[];
  palettes: { id: string; name: string; mode: string; note?: string }[];
  types: { id: string; name: string; kind: string; moods: string[] }[];
}
export interface DesignPlan extends SitePlan {
  /** a style pack id: when given, its palette, type voice, material and motion come with it unless the plan names others */
  style?: string;
  palette?: string;
  type?: string;
  hero?: HeroLayout;
  motion?: "quiet" | "standard" | "expressive";
  density?: "compact" | "comfortable";
  /** the model's own one or two sentences on why: shown to the person, kept with the page */
  why?: string;
}

const TONES: SectionTone[] = ["plain", "tint", "wash", "deep"];
const LOOKS = { offers: ["lines", "columns", "large", "tiles", "cards", "centred"], team: ["rows", "columns", "names"], visit: ["row", "stack", "split"] } as const;

export const PLAN_SCHEMA = {
  name: "site_design_plan",
  description: "How one business website should look and read. Content is fixed; this only arranges and styles it.",
  schema: {
    type: "object", additionalProperties: false,
    properties: {
      style: { type: "string", description: "one style pack id from the list: the whole look (ground, type, edges, depth, signature details)" },
      palette: { type: "string", description: "only to replace the style's own palette: one palette id from the list" },
      type: { type: "string", description: "only to replace the style's own type voice: one id from the list" },
      hero: { type: "string", enum: [...HERO_LAYOUTS] },
      order: { type: "array", items: { type: "string", enum: [...SECTION_IDS] } },
      tone: { type: "object", additionalProperties: false, properties: Object.fromEntries(SECTION_IDS.map((s) => [s, { type: "string", enum: TONES }])) },
      look: { type: "object", additionalProperties: false, properties: Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, { type: "string", enum: [...v] }])) },
      motion: { type: "string", enum: ["quiet", "standard", "expressive"] },
      density: { type: "string", enum: ["compact", "comfortable"] },
      why: { type: "string", description: "one or two plain sentences, in the language of the request, on the choices" },
    },
    // palette and type are left out to keep the style's own; named only when the owner's material asks for another
    required: ["style", "hero", "order", "tone", "look", "motion", "density", "why"],
  },
} as const;

export const DESIGN_SYSTEM = `You are the art director of a small studio that makes websites for shops, clinics, studios and places to stay.
You design one website from the owner's own material. You never write or change content: the words, prices, hours and
photos are fixed and will be placed exactly as given. You decide how the page looks and reads.

Design like a person who has looked at a thousand good small-business sites, not like a template:
- Let the business lead. A bakery at dawn, a quiet dental clinic and a lakeside inn should not share a page structure.
- Give the page movement: sections step between the page colour and other tones of the same palette (tint, wash,
  deep). Do not put every section on the same tone, and do not alternate mechanically either: use a deep or washed
  section where the page needs a pause or an emphasis (often where people decide: the prices, or when and where).
- Pick the first screen by what the owner gave: photo-led layouts need their photos; a strong name with no photos can
  carry a word-led or statement first screen.
- First pick a STYLE: a whole look with its own ground, type, borders, radius, shadows and signature details. This
  decides most of how the page feels; choose by the place and the owner's words, not by habit, and do not default to the
  quietest one. Then keep the style's palette and type voice unless the owner's material clearly asks for another.
- Pick a type voice that fits the trade and the owner's own words; a palette whose mood matches the place.
- Prefer fewer, larger things: a short price list set large reads better than a small table.
- Quiet motion for care and trust (clinics, law), standard for most, expressive only for young, playful places.
Answer only with the JSON object asked for.`;

/** the sections a page made from these facts will have */
export function sectionsOf(f: Facts): SectionId[] {
  return SECTION_IDS.filter((s) => (s === "photos" ? (f.images?.length ?? 0) > 1 : s === "offers" ? !!f.offers?.length : s === "team" ? !!f.people?.length : s === "visit" ? !!(f.hours || f.address || f.phone) : f.goal === "book" || f.goal === "contact"));
}

/** The schema for one page: a tone is asked for every section this page has, and a layout for every list it has.
 *  With nothing required inside `tone` and `look` a model answers `{}` for both (the live model did, 2026-12-24),
 *  and the "design" is then only a choice among the style packs. A form is never offered the deep tone. */
export function planSchemaFor(f: Facts) {
  const present = sectionsOf(f), lists = (Object.keys(LOOKS) as (keyof typeof LOOKS)[]).filter((k) => present.includes(k));
  const base = PLAN_SCHEMA.schema;
  return { ...PLAN_SCHEMA, schema: { ...base, properties: { ...base.properties,
    tone: { type: "object", additionalProperties: false, required: present, properties: Object.fromEntries(present.map((s) => [s, { type: "string", enum: s === "contact" ? TONES.filter((t) => t !== "deep") : TONES }])) },
    look: { type: "object", additionalProperties: false, required: lists, properties: Object.fromEntries(lists.map((k) => [k, { type: "string", enum: [...LOOKS[k]] }])) },
  } } };
}

/** what the model sees about the business: everything the person wrote, and only a count and descriptions of photos */
export function designBrief(text: string, f: Facts, choices: DesignChoices): string {
  const facts = {
    request: text, name: f.name, about: f.about, trade: f.trade, goal: f.goal,
    offers: (f.offers ?? []).slice(0, 30).map((o) => ({ group: o.group, name: o.name, price: o.price, note: o.note })),
    people: (f.people ?? []).map((p) => ({ name: p.name, role: p.role })),
    hours: f.hours, address: f.address ? "(given)" : undefined, phone: f.phone ? "(given)" : undefined,
    photos: (f.images ?? []).map((x) => ({ shows: x.alt, ...(x.of ? { of: x.of } : {}) })),
  };
  const present = sectionsOf(f);
  return `DESIGN PLAN REQUEST
THE OWNER'S MATERIAL (fixed):
${JSON.stringify(facts, null, 1)}
SECTIONS THIS PAGE WILL HAVE: ${present.join(", ") || "(only the first screen)"}
Give a tone for each of these sections, and a layout (look) for each of offers, team and visit that is among them.
FIRST SCREENS and how many photos each needs: ${HERO_LAYOUTS.map((h) => `${h}:${HERO_PICS[h]}`).join(", ")} (the owner gave ${f.images?.length ?? 0})
${choices.styles?.length ? `STYLES (id: name: recipe; suits):\n${choices.styles.map((x) => `${x.id}: ${x.name}${x.family ? ` (${x.family})` : ""}: ${x.recipe}; suits ${x.fits.join("/")}${x.guard ? `; guard: ${x.guard}` : ""}`).join("\n")}\n` : ""}PALETTES: ${choices.palettes.map((p) => `${p.id} (${p.name}, ${p.mode}${p.note ? ", " + p.note : ""})`).join("; ")}
TYPE VOICES: ${choices.types.map((t) => `${t.id} (${t.name}, ${t.kind}, ${t.moods.join("/")})`).join("; ")}`;
}

/** A model asked for one id from a list sometimes writes the thing's name, or the id inside a phrase ("Bento grid
 *  style" for `bento`, "product hero" for `product`). Its choice is clear, only the spelling is off: when exactly one
 *  option's id or name stands in what it wrote as whole words, that is the one. Two that fit, or none, is no choice. */
export function nearest(v: string, options: readonly { id: string; name?: string }[]): string | undefined {
  if (options.some((o) => o.id === v)) return v;
  const words = (x: string) => ` ${x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const said = words(v);
  const hits = options.filter((o) => said.includes(words(o.id)) || (!!o.name && said.includes(words(o.name))));
  return hits.length === 1 ? hits[0].id : undefined;
}

/** keep only what exists and fits; say what was dropped, and what was read as the nearest thing on the list */
export function checkPlan(raw: unknown, f: Facts, choices: DesignChoices): { plan: DesignPlan; dropped: string[]; read: string[] } {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const dropped: string[] = [], read: string[] = [];
  /** the two choices that decide most of the page: a name that is not on the list is read as the one it plainly means */
  const named = <T extends string>(k: string, options: readonly { id: string; name?: string }[]): T | undefined => {
    const v = p[k]; if (v == null) return undefined;
    const id = typeof v === "string" ? nearest(v, options) : undefined;
    if (!id) dropped.push(`${k}=${JSON.stringify(v)}`); else if (id !== v) read.push(`${k}=${JSON.stringify(v)} → ${id}`);
    return id as T | undefined;
  };
  const plan: DesignPlan = {};
  const pick = <T extends string>(k: string, ok: readonly T[] | ((v: string) => boolean)): T | undefined => {
    const v = p[k]; if (v == null) return undefined;
    const fine = typeof v === "string" && (typeof ok === "function" ? ok(v) : (ok as readonly string[]).includes(v));
    if (!fine) dropped.push(`${k}=${JSON.stringify(v)}`);
    return fine ? (v as T) : undefined;
  };
  plan.style = named("style", choices.styles ?? []);
  plan.palette = pick("palette", (v) => choices.palettes.some((x) => x.id === v));
  plan.type = pick("type", (v) => choices.types.some((x) => x.id === v));
  const hero = named<HeroLayout>("hero", HERO_LAYOUTS.map((id) => ({ id })));
  if (hero && HERO_PICS[hero] > (f.images?.length ?? 0)) dropped.push(`hero=${hero} (needs ${HERO_PICS[hero]} photos)`); else plan.hero = hero;
  plan.motion = pick("motion", ["quiet", "standard", "expressive"] as const);
  plan.density = pick("density", ["compact", "comfortable"] as const);
  if (Array.isArray(p.order)) plan.order = p.order.filter((x: unknown): x is SectionId => typeof x === "string" && (SECTION_IDS as readonly string[]).includes(x));
  if (p.tone && typeof p.tone === "object") plan.tone = Object.fromEntries(Object.entries(p.tone).filter(([k, v]) => (SECTION_IDS as readonly string[]).includes(k) && TONES.includes(v as SectionTone))) as DesignPlan["tone"];
  // a form on the structure colour would ask a visitor to type on a dark ground the form controls were not drawn for
  if (plan.tone?.contact === "deep") { delete plan.tone.contact; dropped.push("tone.contact=deep"); }
  if (p.look && typeof p.look === "object") {
    const look: NonNullable<DesignPlan["look"]> = {};
    for (const [k, v] of Object.entries(LOOKS)) if ((v as readonly string[]).includes(p.look[k])) (look as Record<string, string>)[k] = p.look[k];
    plan.look = look;
  }
  if (typeof p.why === "string") plan.why = p.why.slice(0, 400);
  return { plan, dropped, read };
}

/** ask the model for a plan; the caller builds the page from it and gates it with lint */
export async function askDesign(callModel: CallModel, text: string, f: Facts, choices: DesignChoices, retry?: string): Promise<{ plan: DesignPlan; dropped: string[]; read: string[] }> {
  const user = designBrief(text, f, choices) + (retry ? `\nYOUR LAST PLAN FAILED THE CHECKS:\n${retry}\nSend a corrected plan.` : "");
  const out = await callModel(DESIGN_SYSTEM, user, { schema: planSchemaFor(f) as never, maxTokens: 1200 });
  const json = out.trim().replace(/^```\w*\n?|```$/g, "");
  return checkPlan(JSON.parse(json.slice(json.indexOf("{"), json.lastIndexOf("}") + 1)), f, choices);
}
