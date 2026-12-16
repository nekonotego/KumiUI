/** The first-screen layouts Hero can draw (src/components/marketing.tsx). Kept here so the engine and the servers can name them without loading a component. */
export const HERO_LAYOUTS = ["split", "centred", "product", "photo", "place", "collage", "editorial", "word", "film", "statement", "triptych"] as const;
export type HeroLayout = (typeof HERO_LAYOUTS)[number];
/** how many pictures each layout is built around */
export const HERO_PICS: Record<HeroLayout, number> = { split: 0, centred: 0, editorial: 0, word: 0, statement: 0, product: 1, photo: 1, place: 1, film: 1, collage: 3, triptych: 3 };
