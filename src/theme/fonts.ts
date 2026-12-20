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
  "young-serif": () => import("@fontsource/young-serif/400.css"),
  literata: () => import("@fontsource-variable/literata/wght.css"),
  besley: () => Promise.all([import("@fontsource-variable/besley/wght.css"), import("@fontsource-variable/besley/wght-italic.css")]),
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
  "host-grotesk": () => import("@fontsource-variable/host-grotesk/wght.css"),
  bodoni: () => Promise.all([import("@fontsource-variable/bodoni-moda/wght.css"), import("@fontsource-variable/bodoni-moda/wght-italic.css")]),
  onest: () => import("@fontsource-variable/onest/wght.css"),
  sora: () => import("@fontsource-variable/sora/wght.css"),
  caveat: () => import("@fontsource-variable/caveat/wght.css"),
  vt323: () => import("@fontsource/vt323/400.css"),
  "chivo-mono": () => import("@fontsource-variable/chivo-mono/wght.css"),
  unbounded: () => import("@fontsource-variable/unbounded/wght.css"),
  "rubik-mono-one": () => import("@fontsource/rubik-mono-one/400.css"),
  fredoka: () => import("@fontsource-variable/fredoka/wght.css"),
  gloock: () => import("@fontsource/gloock/400.css"),
  "poiret-one": () => import("@fontsource/poiret-one/400.css"),
  jost: () => import("@fontsource-variable/jost/wght.css"),
  "roboto-flex": () => import("@fontsource-variable/roboto-flex/wght.css"),
  nunito: () => import("@fontsource-variable/nunito/wght.css"),
  "plex-mono": () => Promise.all([import("@fontsource/ibm-plex-mono/400.css"), import("@fontsource/ibm-plex-mono/500.css")]),
  "zilla-slab": () => Promise.all([import("@fontsource/zilla-slab/400.css"), import("@fontsource/zilla-slab/600.css")]),
};
setFontLoader((face) => LOADERS[face]?.());

// the app's own headings: Mona Sans (in tokens.css) for Latin, Noto Sans at a medium weight for Chinese and Japanese.
// Display type is set large, not heavy: the black weights read as a generated poster. The Chinese or Japanese pieces
// load only for those interfaces, and the browser fetches only the character ranges the page draws.
import { UI_LANG } from "../i18n/ui";
if (typeof document !== "undefined") {
  if (UI_LANG === "ja") void import("@fontsource/noto-sans-jp/500.css");
  else if (UI_LANG !== "en" && UI_LANG !== "es") void import("@fontsource/noto-sans-sc/500.css");
}
