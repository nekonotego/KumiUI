/**
 * The server's words, in the reader's language. Many people use one server, so there is no global language here:
 * each request is answered in its own (?lang= wins, then Accept-Language; no header = Chinese, as before).
 * Code that runs without a request at hand (sources, page runners) throws a Said: Chinese in the log, translated
 * by app.ts for whoever sees it. Dictionary: src/i18n/ui/server.<lang>.json.
 */
import { langOf, trAt, type UiLang } from "../src/i18n/ui";

type Vars = Record<string, string | number>;
const fill = (s: string, v?: Vars) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);

/** a request's language: ?lang=zh|en|ja, else the Accept-Language header */
export function reqLang(c: { req: { query(k: string): string | undefined; header(k: string): string | undefined } }): UiLang {
  const q = c.req.query("lang");
  return q === "zh" || q === "en" || q === "ja" || q === "es" ? q : langOf(c.req.header("accept-language"));
}
/** tr for one request: `const tr = trReq(c)` */
export const trReq = (c: Parameters<typeof reqLang>[0]) => trAt(reqLang(c), "server");

/** marks a Chinese message for the dictionary where no request is at hand; translated later by the request */
export const tr = (zh: string) => zh;

/** an error whose message is picked by the request that shows it */
export class Said extends Error {
  constructor(readonly zh: string, readonly vars?: Vars) { super(fill(zh, vars)); }
}
/** an error's one-line message for this reader */
export const sayError = (e: unknown, t: (zh: string, v?: Vars) => string) =>
  e instanceof Said ? t(e.zh, e.vars) : String((e as Error)?.message ?? e);
