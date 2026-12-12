// The report languages, without their wording: small enough for the app bundle (GateView's menu).
export const BASE_LANGS = ["zh", "en", "ja"] as const;
export const EXTRA_LANGS = ["zh-TW", "ko", "es", "pt-BR", "fr", "de", "it", "nl", "pl", "ru", "tr", "vi", "id", "ar"] as const;
export const LANGS = [...BASE_LANGS, ...EXTRA_LANGS] as const;
export type Lang = (typeof LANGS)[number];
/** names as each language writes itself, for menus and --help */
export const LANG_NAMES: Record<Lang, string> = { zh: "简体中文", en: "English", ja: "日本語", "zh-TW": "繁體中文", ko: "한국어", es: "Español", "pt-BR": "Português (Brasil)", fr: "Français", de: "Deutsch", it: "Italiano", nl: "Nederlands", pl: "Polski", ru: "Русский", tr: "Türkçe", vi: "Tiếng Việt", id: "Bahasa Indonesia", ar: "العربية" };
export const isLang = (x: unknown): x is Lang => typeof x === "string" && (LANGS as readonly string[]).includes(x);
