/**
 * Web fonts for the type pairings, fetched on demand. Imported by the browser app only (App.tsx): the files are
 * bundled with the app, never loaded from an outside font service.
 */
import { setFontLoader } from "./type";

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
setFontLoader((face) => LOADERS[face]?.());
