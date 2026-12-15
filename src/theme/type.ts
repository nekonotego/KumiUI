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
}

const CJK = `"Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
const CJK_SERIF = `"Songti SC", "Noto Serif CJK SC", serif`;
const sans = (f: string) => `"${f}", ${CJK}`;
const serif = (f: string) => `"${f}", ${CJK_SERIF}`;
const PLEX = sans("IBM Plex Sans"), PUBLIC = sans("Public Sans"), FIG = sans("Figtree"), ATK = `"Atkinson Hyperlegible Next", "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", sans-serif`;

export const TYPE_PAIRS: TypePair[] = [
  { id: "plex", name: "IBM Plex Sans", kind: "neo-grotesk", moods: ["technical", "trusted", "precise"], fonts: { display: PLEX, ui: PLEX, num: PLEX }, load: [] },
  { id: "public", name: "Public Sans", kind: "neo-grotesk", moods: ["calm", "trusted"], fonts: { display: PUBLIC, ui: PUBLIC, num: PUBLIC }, load: [] },
  { id: "figtree", name: "Figtree", kind: "geometric", moods: ["friendly", "calm"], fonts: { display: FIG, ui: FIG, num: FIG }, load: [] },
  { id: "atkinson", name: "Atkinson Hyperlegible", kind: "humanist", moods: ["trusted", "calm"], fonts: { display: ATK, ui: ATK, num: ATK }, load: [] },
  { id: "source-serif", name: "Source Serif 4 + Public Sans", kind: "serif", moods: ["trusted", "classic"], fonts: { display: serif("Source Serif 4"), ui: PUBLIC, num: PUBLIC }, load: [] },
  { id: "hanken", name: "Hanken Grotesk", kind: "neo-grotesk", moods: ["calm", "trusted"], fonts: { display: sans("Hanken Grotesk Variable"), ui: sans("Hanken Grotesk Variable"), num: sans("Hanken Grotesk Variable") }, load: ["hanken-grotesk"] },
  { id: "schibsted", name: "Schibsted Grotesk", kind: "neo-grotesk", moods: ["bold", "trusted"], fonts: { display: sans("Schibsted Grotesk Variable"), ui: sans("Schibsted Grotesk Variable"), num: sans("Schibsted Grotesk Variable") }, load: ["schibsted-grotesk"] },
  { id: "manrope", name: "Manrope", kind: "geometric", moods: ["precise", "friendly"], fonts: { display: sans("Manrope Variable"), ui: sans("Manrope Variable"), num: sans("Manrope Variable") }, load: ["manrope"] },
  { id: "archivo", name: "Archivo", kind: "wide", moods: ["bold", "technical"], fonts: { display: sans("Archivo Variable"), ui: sans("Archivo Variable"), num: sans("Archivo Variable") }, load: ["archivo"] },
  { id: "bricolage", name: "Bricolage Grotesque + Figtree", kind: "grotesk-soft", moods: ["friendly", "playful", "warm"], fonts: { display: sans("Bricolage Grotesque Variable"), ui: FIG, num: FIG }, load: ["bricolage-grotesque"] },
  { id: "fraunces", name: "Fraunces + Figtree", kind: "serif", moods: ["warm", "friendly", "classic"], fonts: { display: serif("Fraunces Variable"), ui: FIG, num: FIG }, load: ["fraunces"] },
  { id: "newsreader", name: "Newsreader + Hanken Grotesk", kind: "serif", moods: ["trusted", "refined", "calm"], fonts: { display: serif("Newsreader Variable"), ui: sans("Hanken Grotesk Variable"), num: sans("Hanken Grotesk Variable") }, load: ["newsreader", "hanken-grotesk"] },
  { id: "zilla", name: "Zilla Slab + Public Sans", kind: "slab", moods: ["warm", "trusted", "bold"], fonts: { display: serif("Zilla Slab"), ui: PUBLIC, num: PUBLIC }, load: ["zilla-slab"] },
];
export const typeById = (id: string) => TYPE_PAIRS.find((t) => t.id === id) ?? TYPE_PAIRS[0];

/** which pairing a trade and a look call for; the same trade with a different look gets a different face */
const BY_TRADE: Record<string, string[]> = {
  saas: ["hanken", "plex", "manrope"], devtool: ["plex", "archivo", "schibsted"], ai: ["manrope", "hanken", "plex"], fintech: ["schibsted", "public", "plex"],
  hardware: ["archivo", "manrope", "schibsted"], game: ["archivo", "bricolage", "schibsted"],
  retail: ["figtree", "schibsted", "fraunces"], "consumer-product": ["bricolage", "manrope", "figtree"],
  cafe: ["fraunces", "bricolage", "zilla"], bakery: ["fraunces", "zilla", "bricolage"], restaurant: ["newsreader", "fraunces", "zilla"], hotel: ["newsreader", "source-serif", "hanken"],
  clinic: ["atkinson", "public", "hanken"], wellness: ["fraunces", "figtree", "newsreader"], law: ["source-serif", "newsreader", "public"],
  agency: ["schibsted", "archivo", "bricolage"], studio: ["newsreader", "hanken", "archivo"], workshop: ["zilla", "fraunces", "source-serif"], wedding: ["newsreader", "fraunces", "source-serif"],
};
export function pairFor(trades: string[], looks: string[]): TypePair {
  const list = BY_TRADE[trades[0] ?? ""] ?? ["public", "hanken", "figtree"];
  // loud pages take the heavier face, earthy and photographic ones the serif when the trade offers one
  const want = looks.some((l) => l === "flat-loud" || l === "single-field") ? ["wide", "grotesk-soft", "neo-grotesk"] : looks.some((l) => l === "earth" || l === "photographic-neutral") ? ["serif", "slab"] : [];
  const pick = list.map(typeById).find((t) => want.includes(t.kind)) ?? typeById(list[(looks.join("").length + (trades[0]?.length ?? 0)) % list.length]);
  return pick;
}

const LOADERS: Record<string, () => Promise<unknown>> = {
  "hanken-grotesk": () => import("@fontsource-variable/hanken-grotesk/wght.css"),
  "schibsted-grotesk": () => import("@fontsource-variable/schibsted-grotesk/wght.css"),
  manrope: () => import("@fontsource-variable/manrope/wght.css"),
  archivo: () => import("@fontsource-variable/archivo/wght.css"),
  "bricolage-grotesque": () => import("@fontsource-variable/bricolage-grotesque/wght.css"),
  fraunces: () => import("@fontsource-variable/fraunces/wght.css"),
  newsreader: () => import("@fontsource-variable/newsreader/wght.css"),
  "zilla-slab": () => Promise.all([import("@fontsource/zilla-slab/400.css"), import("@fontsource/zilla-slab/600.css")]),
};
const asked = new Set<string>();
/** load the faces a pairing needs (once); until they arrive the text shows in the fallback face, nothing is hidden */
export function ensureFonts(id: string): void {
  for (const f of typeById(id).load) { if (asked.has(f)) continue; asked.add(f); void LOADERS[f]?.().catch(() => asked.delete(f)); }
}
