// The app's own words (generator, editor, gallery, studio…). Source strings are written in Chinese in the code and
// wrapped in tr("…"); English, Japanese and Spanish live in ui/<group>.<lang>.json, keyed by the Chinese source string.
// The page check has its own, larger language layer in src/check/i18n.
import appEn from "./ui/app.en.json"; import appJa from "./ui/app.ja.json"; import appEs from "./ui/app.es.json";
import viewsEn from "./ui/views.en.json"; import viewsJa from "./ui/views.ja.json"; import viewsEs from "./ui/views.es.json";
import galleryEn from "./ui/gallery.en.json"; import galleryJa from "./ui/gallery.ja.json"; import galleryEs from "./ui/gallery.es.json";
import editorEn from "./ui/editor.en.json"; import editorJa from "./ui/editor.ja.json"; import editorEs from "./ui/editor.es.json";
import recipesEn from "./ui/recipes.en.json"; import recipesJa from "./ui/recipes.ja.json"; import recipesEs from "./ui/recipes.es.json";
import engineEn from "./ui/engine.en.json"; import engineJa from "./ui/engine.ja.json"; import engineEs from "./ui/engine.es.json";
import kitEn from "./ui/kit.en.json"; import kitJa from "./ui/kit.ja.json"; import kitEs from "./ui/kit.es.json";
import dataEn from "./ui/data.en.json"; import dataJa from "./ui/data.ja.json"; import dataEs from "./ui/data.es.json";
import serverEn from "./ui/server.en.json"; import serverJa from "./ui/server.ja.json"; import serverEs from "./ui/server.es.json";

export type UiLang = "zh" | "en" | "ja" | "es";
/** languages that are translations (Chinese is the source) */
export type TrLang = Exclude<UiLang, "zh">;
/** written with Latin punctuation and separators */
export const isLatin = (l: UiLang) => l === "en" || l === "es";
export const UI_CODE: Record<UiLang, string> = { zh: "zh-CN", en: "en", ja: "ja", es: "es" };

const GROUPS = {
  app: { en: appEn, ja: appJa, es: appEs }, views: { en: viewsEn, ja: viewsJa, es: viewsEs }, gallery: { en: galleryEn, ja: galleryJa, es: galleryEs },
  editor: { en: editorEn, ja: editorJa, es: editorEs }, recipes: { en: recipesEn, ja: recipesJa, es: recipesEs }, engine: { en: engineEn, ja: engineJa, es: engineEs }, kit: { en: kitEn, ja: kitJa, es: kitEs },
  data: { en: dataEn, ja: dataJa, es: dataEs }, server: { en: serverEn, ja: serverJa, es: serverEs },
} as Record<string, Record<TrLang, Record<string, string>>>;
export type UiGroup = "app" | "views" | "gallery" | "editor" | "recipes" | "engine" | "kit" | "data" | "server";
export const GROUP_DICT = GROUPS;

export const DICT: Record<TrLang, Record<string, string>> = {
  en: { ...appEn, ...viewsEn, ...galleryEn, ...editorEn, ...recipesEn, ...engineEn, ...kitEn, ...dataEn, ...serverEn },
  ja: { ...appJa, ...viewsJa, ...galleryJa, ...editorJa, ...recipesJa, ...engineJa, ...kitJa, ...dataJa, ...serverJa },
  es: { ...appEs, ...viewsEs, ...galleryEs, ...editorEs, ...recipesEs, ...engineEs, ...kitEs, ...dataEs, ...serverEs },
};

function detect(): UiLang {
  // a ?lang= in the address wins, then the browser; on the server and in tests, KUMI_UI_LANG (default Chinese,
  // so the harness baseline does not move)
  try {
    if (typeof location !== "undefined") { const q = new URLSearchParams(location.search).get("lang"); if (q === "zh" || q === "en" || q === "ja" || q === "es") return q; }
    if (typeof navigator !== "undefined" && typeof document !== "undefined") { const l = (navigator.language || "zh").toLowerCase(); return l.startsWith("zh") ? "zh" : l.startsWith("ja") ? "ja" : l.startsWith("es") ? "es" : "en"; }
  } catch { /* no browser */ }
  const e = (globalThis as any).process?.env?.KUMI_UI_LANG;
  return e === "en" || e === "ja" || e === "es" ? e : "zh";
}

export let UI_LANG: UiLang = detect();
/** for tests and the harness */
export function setUiLang(l: UiLang) { UI_LANG = l; }

/** one string in one language; a Spanish string not written yet is shown in English, never in Chinese */
const pick = (lang: TrLang, zh: string, group?: UiGroup): string | undefined =>
  (group ? GROUPS[group][lang][zh] : undefined) ?? DICT[lang][zh] ?? (lang === "es" ? pick("en", zh, group) : undefined);

const fillIn = (s: string, v?: Record<string, string | number>) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);

/** the Chinese source string in the current language; {name} placeholders are filled from v */
export function tr(zh: string, v?: Record<string, string | number>): string {
  return fillIn(UI_LANG === "zh" ? zh : pick(UI_LANG, zh) ?? zh, v);
}

/** tr for one part of the app: the same Chinese word can mean different things (项目 Projects / Item, 复制 Copy /
 *  Duplicate), so each file looks in its own group's dictionary first */
export function trIn(group: UiGroup) {
  return (zh: string, v?: Record<string, string | number>): string =>
    fillIn(UI_LANG === "zh" ? zh : pick(UI_LANG, zh, group) ?? zh, v);
}

/** a request's language from an Accept-Language header or a ?lang= value (server side) */
export function langOf(h?: string | null): UiLang {
  const l = (h ?? "").toLowerCase().trim();
  return l.startsWith("zh") ? "zh" : l.startsWith("ja") ? "ja" : l.startsWith("es") ? "es" : l ? "en" : "zh";
}

/** tr for an explicit language (the server answers each request in its own language) */
export function trAt(lang: UiLang, group: UiGroup) {
  return (zh: string, v?: Record<string, string | number>): string =>
    fillIn(lang === "zh" ? zh : pick(lang, zh, group) ?? zh, v);
}

/** tr for a pack: a pack carries its own dictionaries (packs/<id>/i18n.en.json, i18n.ja.json), so it can be added
 *  or removed without touching the app's */
export function trWith(dicts: { en?: Record<string, string>; ja?: Record<string, string>; es?: Record<string, string> }) {
  return (zh: string, v?: Record<string, string | number>): string =>
    fillIn(UI_LANG === "zh" ? zh : dicts[UI_LANG]?.[zh] ?? (UI_LANG === "es" ? dicts.en?.[zh] : undefined) ?? zh, v);
}
