// The app's own words (generator, editor, gallery, studio…). Source strings are written in Chinese in the code and
// wrapped in tr("…"); English and Japanese live in ui/<group>.<lang>.json, keyed by the Chinese source string.
// The page check has its own, larger language layer in src/check/i18n.
import appEn from "./ui/app.en.json"; import appJa from "./ui/app.ja.json";
import viewsEn from "./ui/views.en.json"; import viewsJa from "./ui/views.ja.json";
import galleryEn from "./ui/gallery.en.json"; import galleryJa from "./ui/gallery.ja.json";
import editorEn from "./ui/editor.en.json"; import editorJa from "./ui/editor.ja.json";
import recipesEn from "./ui/recipes.en.json"; import recipesJa from "./ui/recipes.ja.json";
import engineEn from "./ui/engine.en.json"; import engineJa from "./ui/engine.ja.json";
import kitEn from "./ui/kit.en.json"; import kitJa from "./ui/kit.ja.json";
import dataEn from "./ui/data.en.json"; import dataJa from "./ui/data.ja.json";
import serverEn from "./ui/server.en.json"; import serverJa from "./ui/server.ja.json";

export type UiLang = "zh" | "en" | "ja";
export const UI_CODE: Record<UiLang, string> = { zh: "zh-CN", en: "en", ja: "ja" };

const GROUPS = {
  app: { en: appEn, ja: appJa }, views: { en: viewsEn, ja: viewsJa }, gallery: { en: galleryEn, ja: galleryJa },
  editor: { en: editorEn, ja: editorJa }, recipes: { en: recipesEn, ja: recipesJa }, engine: { en: engineEn, ja: engineJa }, kit: { en: kitEn, ja: kitJa },
  data: { en: dataEn, ja: dataJa }, server: { en: serverEn, ja: serverJa },
} as Record<string, Record<"en" | "ja", Record<string, string>>>;
export type UiGroup = "app" | "views" | "gallery" | "editor" | "recipes" | "engine" | "kit" | "data" | "server";
export const GROUP_DICT = GROUPS;

export const DICT: Record<"en" | "ja", Record<string, string>> = {
  en: { ...appEn, ...viewsEn, ...galleryEn, ...editorEn, ...recipesEn, ...engineEn, ...kitEn, ...dataEn, ...serverEn },
  ja: { ...appJa, ...viewsJa, ...galleryJa, ...editorJa, ...recipesJa, ...engineJa, ...kitJa, ...dataJa, ...serverJa },
};

function detect(): UiLang {
  // a ?lang= in the address wins, then the browser; on the server and in tests, KUMI_UI_LANG (default Chinese,
  // so the harness baseline does not move)
  try {
    if (typeof location !== "undefined") { const q = new URLSearchParams(location.search).get("lang"); if (q === "zh" || q === "en" || q === "ja") return q; }
    if (typeof navigator !== "undefined" && typeof document !== "undefined") { const l = (navigator.language || "zh").toLowerCase(); return l.startsWith("zh") ? "zh" : l.startsWith("ja") ? "ja" : "en"; }
  } catch { /* no browser */ }
  const e = (globalThis as any).process?.env?.KUMI_UI_LANG;
  return e === "en" || e === "ja" ? e : "zh";
}

export let UI_LANG: UiLang = detect();
/** for tests and the harness */
export function setUiLang(l: UiLang) { UI_LANG = l; }

const fillIn = (s: string, v?: Record<string, string | number>) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);

/** the Chinese source string in the current language; {name} placeholders are filled from v */
export function tr(zh: string, v?: Record<string, string | number>): string {
  return fillIn(UI_LANG === "zh" ? zh : DICT[UI_LANG][zh] ?? zh, v);
}

/** tr for one part of the app: the same Chinese word can mean different things (项目 Projects / Item, 复制 Copy /
 *  Duplicate), so each file looks in its own group's dictionary first */
export function trIn(group: UiGroup) {
  return (zh: string, v?: Record<string, string | number>): string =>
    fillIn(UI_LANG === "zh" ? zh : GROUPS[group][UI_LANG][zh] ?? DICT[UI_LANG][zh] ?? zh, v);
}

/** a request's language from an Accept-Language header or a ?lang= value (server side) */
export function langOf(h?: string | null): UiLang {
  const l = (h ?? "").toLowerCase().trim();
  return l.startsWith("zh") ? "zh" : l.startsWith("ja") ? "ja" : l.startsWith("en") ? "en" : l ? "en" : "zh";
}

/** tr for an explicit language (the server answers each request in its own language) */
export function trAt(lang: UiLang, group: UiGroup) {
  return (zh: string, v?: Record<string, string | number>): string =>
    fillIn(lang === "zh" ? zh : GROUPS[group][lang][zh] ?? DICT[lang][zh] ?? zh, v);
}

/** tr for a pack: a pack carries its own dictionaries (packs/<id>/i18n.en.json, i18n.ja.json), so it can be added
 *  or removed without touching the app's */
export function trWith(dicts: { en?: Record<string, string>; ja?: Record<string, string> }) {
  return (zh: string, v?: Record<string, string | number>): string =>
    fillIn(UI_LANG === "zh" ? zh : dicts[UI_LANG]?.[zh] ?? zh, v);
}
