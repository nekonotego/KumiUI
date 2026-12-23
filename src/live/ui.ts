/**
 * Translations for the script a downloaded page carries (see entry.tsx). The build puts this file in the place of
 * src/i18n/ui.ts, so components run unchanged but the file does not carry the app's whole dictionary: the page
 * brings the few strings its own components say, already in its language (`dict`, written by exportHtml).
 */
import { dictKey, type Payload } from "./parts";
export const LIVE: Payload = (() => {
  try { return JSON.parse(document.getElementById("kumi-live")!.textContent!) as Payload; } catch { return { lang: "zh", dict: {}, islands: {}, state: {} }; }
})();
export const UI_LANG = LIVE.lang;
export const UI_CODE = { zh: "zh-CN", en: "en", ja: "ja", es: "es" } as const;
const fillIn = (s: string, v?: Record<string, string | number>) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);
export const trIn = (group: string) => (zh: string, v?: Record<string, string | number>) => fillIn(LIVE.dict[dictKey(group, zh)] ?? zh, v);
export const tr = trIn("");
