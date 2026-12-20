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
  playfair: () => Promise.all([import("@fontsource-variable/playfair-display/wght.css"), import("@fontsource-variable/playfair-display/wght-italic.css")]),
  anton: () => import("@fontsource/anton/400.css"),
  marcellus: () => import("@fontsource/marcellus/400.css"),
  // Chinese and Japanese display faces: the stylesheet lists a hundred small files by character range, and the browser
  // fetches only the few a page's characters fall in
  "shippori-mincho": () => import("@fontsource/shippori-mincho/600.css"),
  "noto-serif-sc": () => import("@fontsource/noto-serif-sc/600.css"),
  "dela-gothic-one": () => import("@fontsource/dela-gothic-one/400.css"),
  "zcool-qingke-huangyou": () => import("@fontsource/zcool-qingke-huangyou/400.css"),
  "zen-maru-gothic": () => import("@fontsource/zen-maru-gothic/700.css"),
  "zcool-kuaile": () => import("@fontsource/zcool-kuaile/400.css"),
  "noto-sans-sc-900": () => import("@fontsource/noto-sans-sc/900.css"),
  "noto-sans-jp-900": () => import("@fontsource/noto-sans-jp/900.css"),
  "noto-sans-sc-500": () => import("@fontsource/noto-sans-sc/500.css"),
  "noto-sans-jp-500": () => import("@fontsource/noto-sans-jp/500.css"),
  "zilla-slab": () => Promise.all([import("@fontsource/zilla-slab/400.css"), import("@fontsource/zilla-slab/600.css")]),
};
setFontLoader((face) => LOADERS[face]?.());

// the app's own brand face (top bar, front door headings): Bricolage Grotesque for Latin, a heavy Noto Sans for
// Chinese and Japanese. Latin comes with the app; the Chinese or Japanese pieces load only for those interfaces,
// and the browser fetches only the character ranges the page draws.
import "@fontsource-variable/bricolage-grotesque/wght.css";
import { UI_LANG } from "../i18n/ui";
if (typeof document !== "undefined") {
  if (UI_LANG === "ja") void import("@fontsource/noto-sans-jp/900.css");
  else if (UI_LANG !== "en" && UI_LANG !== "es") void import("@fontsource/noto-sans-sc/900.css");
}
