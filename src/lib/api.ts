/**
 * Calls to the backend (server/ or the Vite dev middleware). With no backend at all
 * (static build, published demo) the call runs in the browser against the mock model.
 */
declare const __KUMI_ALONE__: boolean | undefined;
import { trIn, UI_CODE, UI_LANG } from "../i18n/ui";
const tr = trIn("data");
let noServer = false;
/** a server has answered this page: from then on a call that gets no answer is a lost connection, never "there is no server" */
let met = false;
export const hasServer = () => met;
export const isDemo = () => noServer;
/** the server has accounts (a public site): its visitors are never asked for the operator's token */
let accounts = false;
/** This copy can never reach a server: the preview build, or a file opened from a disk. Everywhere else a place without
 *  a server still answers (404, 501, its own page), so no answer at all is a connection that failed, also the first time. */
const ALONE = (typeof __KUMI_ALONE__ !== "undefined" && __KUMI_ALONE__) || (typeof location !== "undefined" && location.protocol === "file:");
/** 0: never got through; 5xx: a server in trouble. 501 is how a plain file server refuses a POST. */
export const silent = (status: number) => !ALONE && (status === 0 || (status >= 500 && status !== 501));

/** What the server says about itself. `null`: there is no server here. A number: nobody could be asked (see noAnswer),
 *  so nothing is known yet, neither that there is a server nor that there is none. */
export async function askStatus(): Promise<any | null | number> {
  const r = await fetch("/api/status").catch(() => Response.error());
  const j = r.ok && (r.headers.get("content-type") ?? "").includes("json") ? await r.json().catch(() => null) : null;
  if (j) { met = true; accounts = !!j.accounts; return j; }
  if (met || silent(r.status)) return r.status >= 500 ? r.status : 0;
  noServer = true;
  return null;
}

/** Who is signed in belongs to the browser, not to a tab: told here when a tab sees it change, or is told to sign in,
 *  and every tab (this one too) asks the server again. A tab left behind would go on saving, into the other account. */
const ACCOUNT = "kumi.account";
const here = new Set<() => void>(); // a browser without the channel: at least this tab hears itself
export const tellAccount = () => { try { const c = new BroadcastChannel(ACCOUNT); c.postMessage(1); c.close(); } catch { here.forEach((f) => f()); } };
export const onAccount = (f: () => void) => { try { const c = new BroadcastChannel(ACCOUNT); c.onmessage = f; return () => c.close(); } catch { here.add(f); return () => { here.delete(f); }; } };

/** The account this tab shows. Every call made for an account says so, and the server does nothing when somebody else is
 *  signed in by now (409, need "account"): a tab that slept through the change would act in the other one's name. */
let actingAs = "";
export const actAs = (id: string | null) => { actingAs = id ?? ""; };
const meant = (): Record<string, string> => (actingAs ? { "x-kumi-account": actingAs } : {});
/** sent on the window when a call was not done because somebody else is signed in; `detail` is what to tell the person */
export const MOVED = "kumi.moved";
/** a call to the account's own routes by a screen that reads the answer itself; no connection is status 0, see noAnswer() */
export async function forAccount(path: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(path, { credentials: "same-origin", ...init, headers: { ...(init.headers as Record<string, string>), ...meant() } }).catch(() => Response.error());
  if (r.status === 409) {
    const j = await r.clone().json().catch(() => ({}));
    // the panel that was pressed goes away with its account: the app says why, in its own notice
    if (j.need === "account") { tellAccount(); window.dispatchEvent(new CustomEvent(MOVED, { detail: String(j.error ?? "") })); }
  }
  return r;
}

/** what to tell the person when a call got no answer: status 0 is a request that never got through (`Response.error()`),
 *  5xx a server in trouble. Empty when the server did answer: then its own answer is the reason. No full stop: it is set
 *  inside other sentences. */
export const noAnswer = (status: number): string => status === 0 ? tr("连不上服务器，检查一下网络再试") : status >= 500 ? tr("服务器没有回应，过一会儿再试") : "";

/** access token for a KumiUI server that is not local-only; kept for this browser tab only */
const TOKEN_KEY = "kumi.accessToken";
const readToken = () => { try { return sessionStorage.getItem(TOKEN_KEY) ?? ""; } catch { return ""; } };
export function authHeaders(): Record<string, string> {
  const t = readToken();
  // the server answers in the page's language (it also covers a ?lang= that differs from the browser's)
  const base = { "content-type": "application/json", "accept-language": UI_CODE[UI_LANG], ...meant() };
  return t ? { ...base, "x-kumi-token": t } : base;
}
/** whether this browser may reach the operator's own routes (projects, taste, models, admin): always on a server
 *  without accounts (a local or team copy), and on a public site only where the operator has entered the token. Not
 *  before it is known which of the two this is */
export const isOperator = () => ((met || noServer) && !accounts) || !!readToken();
export function askToken(): boolean {
  const t = typeof window !== "undefined" ? window.prompt(tr("这个 KumiUI 服务需要访问口令（服务器上的 KUMI_ACCESS_TOKEN）：")) : null;
  if (!t) return false;
  try { sessionStorage.setItem(TOKEN_KEY, t.trim()); } catch { return false; }
  return true;
}

export async function api<T = any>(path: string, body?: unknown, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "POST"): Promise<T> {
  if (!noServer) {
    try {
      let res = await fetch(path, { method, headers: authHeaders(), body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
      // a public site's visitor is not the operator: no prompt, the call is answered in this browser (below)
      if (res.status === 401 && !accounts && (await res.clone().json().catch(() => ({}))).need === "token" && askToken()) {
        res = await fetch(path, { method, headers: authHeaders(), body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
      }
      const ct = res.headers.get("content-type") ?? "";
      if (res.ok && ct.includes("json")) {
        const j = await res.json();
        if (j.error) throw new Error(j.error);
        met = true;
        if (path === "/api/status") accounts = !!j.accounts;
        return j as T;
      }
      if (res.status === 500 && ct.includes("json")) throw new Error((await res.json()).error);
      if (!res.ok && ct.includes("json")) {
        // the server answered, so there is one: never treat a refusal as "no server" (that would silently move a signed-in
        // account's saves into this browser). An account's own routes report the refusal; anything else a signed-in visitor
        // may not reach (the operator's projects, taste, models) is kept in this browser, for this call only.
        const j = await res.json().catch(() => ({}));
        if ((j.need === "signin" && path.startsWith("/api/me")) || j.need === "account") tellAccount(); // signed out since, here or from another device; or somebody else is in
        if (/^\/api\/(me|gate)(\/|$)/.test(path) || (res.status !== 401 && res.status !== 403)) throw Object.assign(new Error(j.error ?? `HTTP ${res.status}`), { status: res.status });
        const { localApi } = await import("./localApi");
        return localApi(path, body, method) as Promise<T>;
      }
      if (met || silent(res.status)) throw new Error(noAnswer(res.status) || `HTTP ${res.status}`);
      noServer = true; // 404/405/501 or HTML fallback page: there is no API here
    } catch (e) {
      if (!(e instanceof TypeError)) throw e; // a real API error, not "no server"
      if (met || silent(0)) throw new Error(noAnswer(0));
      noServer = true;
    }
  }
  const { localApi } = await import("./localApi");
  return localApi(path, body, method) as Promise<T>;
}

/** spec without the (large) runtime data, for sending to the server */
export const lean = <S extends { state?: Record<string, unknown> }>(s: S): S => ({ ...s, state: { ...(s.state ?? {}), data: undefined } });
