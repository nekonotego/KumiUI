/**
 * Type pairings: a display face, a text face and a number face, picked for a trade and a look.
 *
 * The idea of pairing by trade and mood follows the MIT-licensed taste-skill type list; the list itself is ours.
 * Faces docs/ai-tells.md names as AI defaults (Inter, Geist, Space Grotesk, Instrument Serif) are not here.
 * Every face is open source (SIL OFL) and ships with the app; the five built-in ones load with the page, the
 * others load the first time a palette that uses them is shown (ensureFonts).
 */
export interface TypePair {
  id: string; name: string;
  kind: "neo-grotesk" | "geometric" | "wide" | "grotesk-soft" | "serif" | "slab" | "humanist";
  moods: ("calm" | "friendly" | "precise" | "trusted" | "bold" | "technical" | "warm" | "classic" | "refined" | "playful")[];
  fonts: { display: string; ui: string; num: string };
  /** families that are not in the page's base stylesheet */
  load: string[];
  /** how the display line is set, beyond which face it is in: without this every page's name looks the same weight, case and spacing */
  voice?: Voice;
  /** the display face for Chinese and for Japanese text (a Latin face has no such letters, so without one every shop name
   *  in those languages falls back to the same system face) */
  /** Chinese and Japanese display faces; `weight` when the face ships in a weight other than the voice asks for */
  cjk?: { zh: string; ja: string; weight?: number };
}
export interface Voice {
  weight: number; tracking: string; leading: number;
  /** set in capitals (Latin only) */
  upper?: boolean;
  /** the display size on a wide screen and on a phone, when the face wants another than the usual 88 / 44 */
  size?: [number, number];
  /** the line under the name in the display face's italic (Latin pages only: there is no italic in Chinese or Japanese) */
  lead?: "italic";
  /** small labels (the words above hours, address, phone) in spaced capitals */
  labels?: "spaced";
}

const CJK = `"Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
const CJK_SERIF = `"Songti SC", "Noto Serif CJK SC", serif`;
const sans = (f: string) => `"${f}", ${CJK}`;
const serif = (f: string) => `"${f}", ${CJK_SERIF}`;
// the faces Impeccable and taste-skill name as training-data defaults (IBM Plex, Fraunces, Newsreader, Playfair) are
// swapped for faces with the same job; the ids stay so saved looks and palettes keep working
const PLEX = sans("Mona Sans Variable"), PUBLIC = sans("Public Sans"), FIG = sans("Figtree"), ATK = `"Atkinson Hyperlegible Next", "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", sans-serif`;

export const TYPE_PAIRS: TypePair[] = [
  { id: "plex", name: "Mona Sans", kind: "neo-grotesk", moods: ["technical", "trusted", "precise"], fonts: { display: PLEX, ui: PLEX, num: PLEX }, load: [] },
  { id: "public", name: "Public Sans", kind: "neo-grotesk", moods: ["calm", "trusted"], fonts: { display: PUBLIC, ui: PUBLIC, num: PUBLIC }, load: [] },
  { id: "figtree", name: "Figtree", kind: "geometric", moods: ["friendly", "calm"], fonts: { display: FIG, ui: FIG, num: FIG }, load: [] },
  { id: "atkinson", name: "Atkinson Hyperlegible", kind: "humanist", moods: ["trusted", "calm"], fonts: { display: ATK, ui: ATK, num: ATK }, load: [] },
  { id: "source-serif", name: "Source Serif 4 + Public Sans", kind: "serif", moods: ["trusted", "classic"], fonts: { display: serif("Source Serif 4"), ui: PUBLIC, num: PUBLIC }, load: [] },
  { id: "hanken", name: "Hanken Grotesk", kind: "neo-grotesk", moods: ["calm", "trusted"], fonts: { display: sans("Hanken Grotesk Variable"), ui: sans("Hanken Grotesk Variable"), num: sans("Hanken Grotesk Variable") }, load: ["hanken-grotesk"] },
  { id: "schibsted", name: "Schibsted Grotesk", kind: "neo-grotesk", moods: ["bold", "trusted"], fonts: { display: sans("Schibsted Grotesk Variable"), ui: sans("Schibsted Grotesk Variable"), num: sans("Schibsted Grotesk Variable") }, load: ["schibsted-grotesk"] },
  { id: "manrope", name: "Manrope", kind: "geometric", moods: ["precise", "friendly"], fonts: { display: sans("Manrope Variable"), ui: sans("Manrope Variable"), num: sans("Manrope Variable") }, load: ["manrope"] },
  { id: "archivo", name: "Archivo", kind: "wide", moods: ["bold", "technical"], fonts: { display: sans("Archivo Variable"), ui: sans("Archivo Variable"), num: sans("Archivo Variable") }, load: ["archivo"] },
  { id: "bricolage", name: "Bricolage Grotesque + Figtree", kind: "grotesk-soft", moods: ["friendly", "playful", "warm"], fonts: { display: sans("Bricolage Grotesque Variable"), ui: FIG, num: FIG }, load: ["bricolage-grotesque"] },
  { id: "fraunces", name: "Young Serif + Figtree", kind: "serif", moods: ["warm", "friendly", "classic"], fonts: { display: serif("Young Serif"), ui: FIG, num: FIG }, load: ["young-serif"] },
  { id: "newsreader", name: "Literata + Hanken Grotesk", kind: "serif", moods: ["trusted", "refined", "calm"], fonts: { display: serif("Literata Variable"), ui: sans("Hanken Grotesk Variable"), num: sans("Hanken Grotesk Variable") }, load: ["literata", "hanken-grotesk"] },
  { id: "zilla", name: "Zilla Slab + Public Sans", kind: "slab", moods: ["warm", "trusted", "bold"], fonts: { display: serif("Zilla Slab"), ui: PUBLIC, num: PUBLIC }, load: ["zilla-slab"] },
];
TYPE_PAIRS.find((t) => t.id === "archivo")!.voice = { weight: 800, tracking: "-0.03em", leading: 0.95 }; // never tighter than -0.04em (Impeccable floor)
// a heavy gothic for the characters, so a wide black name stays wide and black in Chinese and Japanese
Object.assign(TYPE_PAIRS.find((t) => t.id === "archivo")!, { cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 900 } });
TYPE_PAIRS.find((t) => t.id === "archivo")!.load.push("noto-sans-sc-900", "noto-sans-jp-900");
// a quiet medium weight with a little less size: clinics and services that should read as calm, not shouting
Object.assign(TYPE_PAIRS.find((t) => t.id === "hanken")!, { voice: { weight: 500, tracking: "-0.025em", leading: 1.02, size: [76, 40] }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 500 } });
TYPE_PAIRS.find((t) => t.id === "hanken")!.load.push("noto-sans-sc-500", "noto-sans-jp-500");
TYPE_PAIRS.find((t) => t.id === "fraunces")!.voice = { weight: 400, tracking: "-0.02em", leading: 1.04 }; // Young Serif has one weight
TYPE_PAIRS.find((t) => t.id === "zilla")!.voice = { weight: 600, tracking: "-0.02em", leading: 1.02 };
TYPE_PAIRS.push(
  // a high-contrast serif, light in weight, with its italic under it: cafés, small hotels, florists
  { id: "playfair", name: "Besley + Figtree", kind: "serif", moods: ["refined", "warm", "classic"], fonts: { display: serif("Besley Variable"), ui: FIG, num: FIG }, load: ["besley", "shippori-mincho", "noto-serif-sc"],
    voice: { weight: 500, tracking: "-0.02em", leading: 1.02, size: [96, 44], lead: "italic" }, cjk: { zh: "Noto Serif SC", ja: "Shippori Mincho" } },
  // a tall condensed face in capitals, as large as the screen allows: burgers, bars, street food
  { id: "poster", name: "Anton + Public Sans", kind: "wide", moods: ["bold", "playful"], fonts: { display: sans("Anton"), ui: PUBLIC, num: PUBLIC }, load: ["anton", "dela-gothic-one", "zcool-qingke-huangyou"],
    voice: { weight: 400, tracking: "0.005em", leading: 0.95, upper: true, size: [136, 60] }, cjk: { zh: "ZCOOL QingKe HuangYou", ja: "Dela Gothic One" } },
  // roman capitals, widely spaced and not large: inns, restaurants with a history, law
  { id: "marcellus", name: "Marcellus + Hanken Grotesk", kind: "serif", moods: ["classic", "refined", "trusted"], fonts: { display: serif("Marcellus"), ui: sans("Hanken Grotesk Variable"), num: sans("Hanken Grotesk Variable") }, load: ["marcellus", "hanken-grotesk", "shippori-mincho", "noto-serif-sc"],
    voice: { weight: 400, tracking: "0.1em", leading: 1.15, upper: true, size: [64, 36], labels: "spaced" }, cjk: { zh: "Noto Serif SC", ja: "Shippori Mincho" } },
  // a soft grotesque, heavy and round: florists, bakeries, things for children
  { id: "maru", name: "Bricolage Grotesque + Figtree (round)", kind: "grotesk-soft", moods: ["friendly", "playful", "warm"], fonts: { display: sans("Bricolage Grotesque Variable"), ui: FIG, num: FIG }, load: ["bricolage-grotesque", "zen-maru-gothic", "zcool-kuaile"],
    voice: { weight: 700, tracking: "-0.035em", leading: 0.98 }, cjk: { zh: "ZCOOL KuaiLe", ja: "Zen Maru Gothic" } },
);
// faces for the style packs (src/theme/styles.ts): each pack sets its own display line, so these carry a voice that suits it
TYPE_PAIRS.push(
  { id: "swiss", name: "Host Grotesk", kind: "neo-grotesk", moods: ["precise", "bold"], fonts: { display: sans("Host Grotesk Variable"), ui: sans("Host Grotesk Variable"), num: sans("Host Grotesk Variable") }, load: ["host-grotesk", "noto-sans-sc-900", "noto-sans-jp-900"],
    voice: { weight: 700, tracking: "-0.035em", leading: 0.92, size: [120, 52] }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 900 } },
  { id: "poiret", name: "Poiret One + Jost", kind: "serif", moods: ["refined", "classic"], fonts: { display: sans("Poiret One"), ui: sans("Jost Variable"), num: sans("Jost Variable") }, load: ["poiret-one", "jost", "noto-serif-sc", "shippori-mincho"],
    voice: { weight: 400, tracking: "0.12em", leading: 1.05, upper: true, size: [96, 44], labels: "spaced" }, cjk: { zh: "Noto Serif SC", ja: "Shippori Mincho" } },
  { id: "jost", name: "Jost", kind: "geometric", moods: ["bold", "precise"], fonts: { display: sans("Jost Variable"), ui: sans("Jost Variable"), num: sans("Jost Variable") }, load: ["jost", "noto-sans-sc-900", "noto-sans-jp-900"],
    voice: { weight: 700, tracking: "-0.03em", leading: 0.92, size: [128, 56] }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 900 } },
  { id: "roboto-flex", name: "Roboto Flex", kind: "neo-grotesk", moods: ["trusted", "calm"], fonts: { display: sans("Roboto Flex Variable"), ui: sans("Roboto Flex Variable"), num: sans("Roboto Flex Variable") }, load: ["roboto-flex", "noto-sans-sc-500", "noto-sans-jp-500"],
    voice: { weight: 500, tracking: "-0.015em", leading: 1.05, size: [72, 40] }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 500 } },
  { id: "nunito", name: "Nunito", kind: "grotesk-soft", moods: ["friendly", "calm"], fonts: { display: sans("Nunito Variable"), ui: sans("Nunito Variable"), num: sans("Nunito Variable") }, load: ["nunito", "zen-maru-gothic", "noto-sans-sc-900"],
    voice: { weight: 800, tracking: "-0.02em", leading: 1, size: [88, 44] }, cjk: { zh: "Noto Sans SC", ja: "Zen Maru Gothic", weight: 900 } },
  { id: "plex-mono", name: "IBM Plex Mono + Hanken Grotesk", kind: "wide", moods: ["technical", "precise"], fonts: { display: sans("IBM Plex Mono"), ui: sans("Hanken Grotesk Variable"), num: sans("IBM Plex Mono") }, load: ["plex-mono", "hanken-grotesk", "noto-sans-sc-500", "noto-sans-jp-500"],
    voice: { weight: 500, tracking: "0.01em", leading: 1, upper: true, size: [72, 40], labels: "spaced" }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 500 } },
  { id: "hairline", name: "Host Grotesk Light", kind: "neo-grotesk", moods: ["calm", "precise"], fonts: { display: sans("Host Grotesk Variable"), ui: sans("Host Grotesk Variable"), num: sans("Host Grotesk Variable") }, load: ["host-grotesk", "noto-sans-sc-500", "noto-sans-jp-500"],
    voice: { weight: 300, tracking: "-0.045em", leading: 0.95, size: [168, 64] }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 500 } },
  { id: "bodoni", name: "Bodoni Moda + Literata", kind: "serif", moods: ["refined", "classic"], fonts: { display: serif("Bodoni Moda Variable"), ui: serif("Literata Variable"), num: serif("Literata Variable") }, load: ["bodoni", "literata", "noto-serif-sc", "shippori-mincho"],
    voice: { weight: 500, tracking: "-0.02em", leading: 1, size: [104, 48], lead: "italic" }, cjk: { zh: "Noto Serif SC", ja: "Shippori Mincho" } },
  { id: "mincho", name: "Shippori Mincho", kind: "serif", moods: ["calm", "refined"], fonts: { display: serif("Shippori Mincho"), ui: sans("Hanken Grotesk Variable"), num: sans("Hanken Grotesk Variable") }, load: ["shippori-mincho", "noto-serif-sc", "hanken-grotesk"],
    voice: { weight: 400, tracking: "0.02em", leading: 1.3, size: [56, 36], labels: "spaced" }, cjk: { zh: "Noto Serif SC", ja: "Shippori Mincho" } },
  { id: "onest", name: "Onest", kind: "geometric", moods: ["friendly", "precise"], fonts: { display: sans("Onest Variable"), ui: sans("Onest Variable"), num: sans("Onest Variable") }, load: ["onest", "noto-sans-sc-500", "noto-sans-jp-500"],
    voice: { weight: 600, tracking: "-0.03em", leading: 1 }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 500 } },
  { id: "sora", name: "Sora", kind: "geometric", moods: ["technical", "friendly"], fonts: { display: sans("Sora Variable"), ui: sans("Sora Variable"), num: sans("Sora Variable") }, load: ["sora", "noto-sans-sc-500", "noto-sans-jp-500"],
    voice: { weight: 500, tracking: "-0.03em", leading: 1.02 }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 500 } },
  { id: "caveat", name: "Caveat + Figtree", kind: "grotesk-soft", moods: ["playful", "warm"], fonts: { display: sans("Caveat Variable"), ui: FIG, num: FIG }, load: ["caveat", "zcool-kuaile", "zen-maru-gothic"],
    voice: { weight: 700, tracking: "0em", leading: 0.95, size: [112, 56] }, cjk: { zh: "ZCOOL KuaiLe", ja: "Zen Maru Gothic" } },
  { id: "terminal", name: "VT323 + Chivo Mono", kind: "wide", moods: ["technical", "playful"], fonts: { display: sans("VT323"), ui: sans("Chivo Mono Variable"), num: sans("Chivo Mono Variable") }, load: ["vt323", "chivo-mono", "noto-sans-sc-500", "noto-sans-jp-500"],
    voice: { weight: 400, tracking: "0.02em", leading: 0.95, upper: true, size: [104, 52] }, cjk: { zh: "Noto Sans SC", ja: "Noto Sans JP", weight: 500 } },
  { id: "unbounded", name: "Unbounded + Figtree", kind: "wide", moods: ["playful", "bold"], fonts: { display: sans("Unbounded Variable"), ui: FIG, num: FIG }, load: ["unbounded", "zcool-qingke-huangyou", "dela-gothic-one"],
    voice: { weight: 800, tracking: "-0.03em", leading: 0.98, upper: true, size: [88, 40] }, cjk: { zh: "ZCOOL QingKe HuangYou", ja: "Dela Gothic One" } },
  { id: "riso", name: "Rubik Mono One + Onest", kind: "wide", moods: ["bold", "playful"], fonts: { display: sans("Rubik Mono One"), ui: sans("Onest Variable"), num: sans("Onest Variable") }, load: ["rubik-mono-one", "onest", "noto-sans-sc-900", "dela-gothic-one"],
    voice: { weight: 400, tracking: "-0.01em", leading: 1, size: [80, 40] }, cjk: { zh: "Noto Sans SC", ja: "Dela Gothic One", weight: 900 } },
  { id: "fredoka", name: "Fredoka", kind: "grotesk-soft", moods: ["friendly", "playful"], fonts: { display: sans("Fredoka Variable"), ui: sans("Fredoka Variable"), num: sans("Fredoka Variable") }, load: ["fredoka", "noto-sans-sc-900", "zen-maru-gothic"],
    voice: { weight: 600, tracking: "-0.02em", leading: 1 }, cjk: { zh: "Noto Sans SC", ja: "Zen Maru Gothic", weight: 900 } },
  { id: "gloock", name: "Gloock + Hanken Grotesk", kind: "serif", moods: ["refined", "classic"], fonts: { display: serif("Gloock"), ui: sans("Hanken Grotesk Variable"), num: sans("Hanken Grotesk Variable") }, load: ["gloock", "hanken-grotesk", "noto-serif-sc", "shippori-mincho"],
    voice: { weight: 400, tracking: "-0.015em", leading: 1.02, size: [96, 48], labels: "spaced" }, cjk: { zh: "Noto Serif SC", ja: "Shippori Mincho" } },
);
/**
 * What a pairing puts on the page besides its three faces: the display stack with the Chinese or Japanese display face in
 * the order the page's language needs (a Japanese face first on a Chinese page would draw half the characters in one
 * face and half in another), and the variables the site styles read for weight, spacing, case and size.
 */
export function typeVars(id: string | undefined, lang: string): Record<string, string> {
  const t = id ? TYPE_PAIRS.find((x) => x.id === id) : undefined; if (!t) return {};
  const han = /^(zh|ja)/i.test(lang); const out: Record<string, string> = {};
  if (t.cjk) { const [first, ...rest] = t.fonts.display.split(","); const order = /^ja/i.test(lang) ? [t.cjk.ja, t.cjk.zh] : [t.cjk.zh, t.cjk.ja]; out["--font-display"] = [first, ...order.map((f) => `"${f}"`), ...rest].join(","); }
  // a pairing with no voice of its own reads the same as the site defaults; it still gets the size rule for characters
  const v: Voice = t.voice ?? { weight: 600, tracking: "-0.03em", leading: 1 };
  out["--display-weight"] = String(han && t.cjk ? (t.cjk.weight ?? Math.max(v.weight, 600)) : v.weight); // the Chinese and Japanese display faces ship in one weight each (600 or heavier)
  out["--display-tracking"] = han ? (v.upper && v.tracking !== "0.005em" ? "0.16em" : "0em") : v.tracking; // tight spacing is for Latin letters; characters set open or even
  out["--display-leading"] = String(han ? Math.max(v.leading, 1.15) : v.leading);
  if (v.upper && !han) out["--display-case"] = "uppercase";
  // a character is as wide as it is tall: the same name takes far more room than in Latin letters, so it is set smaller
  const [wide, phone] = v.size ?? [88, 44];
  if (v.size || han) { out["--display-size"] = `${han ? Math.max(48, Math.round(wide * 0.7)) : wide}px`; out["--display-size-sm"] = `${han ? Math.max(32, Math.round(phone * 0.82)) : phone}px`; }
  // a short name in characters would look timid at that size and gets room back: up to four characters nearly all of
  // it, five or six a little less, so a six-character name (青葉コーヒー) still fits a half-width column on one line —
  // a name the browser cannot fit is broken inside a word, whatever the phrase rules say
  if (han) {
    // with a floor, so a quiet face (64px Latin) still sets the name clearly above the 40px section titles
    out["--display-size-short"] = `${Math.max(64, Math.round(wide * 0.92))}px`; out["--display-size-short-sm"] = `${Math.max(36, Math.round(phone * 0.96))}px`;
    out["--display-size-mid"] = `${Math.max(56, Math.round(wide * 0.8))}px`; out["--display-size-mid-sm"] = `${Math.max(34, Math.round(phone * 0.9))}px`;
  }
  if (v.lead === "italic" && !han) { out["--lead-style"] = "italic"; out["--lead-font"] = "var(--font-display)"; }
  if (v.labels === "spaced") { out["--label-tracking"] = "0.14em"; if (!han) out["--label-case"] = "uppercase"; }
  return out;
}
export const typeById = (id: string) => TYPE_PAIRS.find((t) => t.id === id) ?? TYPE_PAIRS[0];

/** which pairing a trade and a look call for; the same trade with a different look gets a different face */
const BY_TRADE: Record<string, string[]> = {
  saas: ["hanken", "plex", "manrope"], devtool: ["plex", "archivo", "schibsted"], ai: ["manrope", "hanken", "plex"], fintech: ["schibsted", "public", "plex"],
  hardware: ["archivo", "manrope", "schibsted"], game: ["poster", "archivo", "bricolage"],
  retail: ["maru", "playfair", "figtree"], "consumer-product": ["maru", "manrope", "figtree"],
  cafe: ["playfair", "maru", "fraunces"], bakery: ["maru", "playfair", "zilla"], restaurant: ["poster", "marcellus", "fraunces"], hotel: ["marcellus", "playfair", "newsreader"],
  clinic: ["atkinson", "public", "hanken"], wellness: ["playfair", "maru", "newsreader"], law: ["marcellus", "source-serif", "public"],
  agency: ["archivo", "poster", "schibsted"], studio: ["archivo", "marcellus", "playfair"], workshop: ["zilla", "fraunces", "marcellus"], wedding: ["playfair", "marcellus", "newsreader"],
};
/** the faces a trade is set in, most characteristic first */
export const facesFor = (trade: string | undefined): TypePair[] => (BY_TRADE[trade ?? ""] ?? []).map(typeById);
export function pairFor(trades: string[], looks: string[]): TypePair {
  const list = BY_TRADE[trades[0] ?? ""] ?? ["public", "hanken", "figtree"];
  // loud pages take the heavier face, earthy and photographic ones the serif when the trade offers one
  const want = looks.some((l) => l === "flat-loud" || l === "single-field") ? ["wide", "grotesk-soft", "neo-grotesk"] : looks.some((l) => l === "earth" || l === "photographic-neutral") ? ["serif", "slab"] : [];
  // a shop people walk into opens quietly unless its look is a loud one: the poster face is a choice, not a default
  // (a ramen shop that wants it says so, or picks it under "Directions")
  const PLACES = ["cafe", "bakery", "restaurant", "hotel", "clinic", "wellness", "law", "wedding", "retail", "studio", "workshop"];
  const pool = PLACES.includes(trades[0] ?? "") && !want.includes("wide") ? list.filter((id) => typeById(id).kind !== "wide") : list;
  const pick = pool.map(typeById).find((t) => want.includes(t.kind)) ?? typeById(pool[(looks.join("").length + (trades[0]?.length ?? 0)) % pool.length]);
  return pick;
}

/** the browser app registers how a face is fetched (src/theme/fonts.ts). Servers, the command line and the in-page
 *  check never do, so they carry no font files. */
let loader: ((face: string) => Promise<unknown> | undefined) | undefined;
export const setFontLoader = (f: typeof loader) => { loader = f; };
const asked = new Set<string>();
/** load the faces a pairing needs (once); until they arrive the text shows in the fallback face, nothing is hidden */
export function ensureFonts(id: string): void {
  for (const f of typeById(id).load) { if (asked.has(f)) continue; asked.add(f); if (!loader) { asked.delete(f); continue; } void loader(f)?.catch(() => asked.delete(f)); }
}
