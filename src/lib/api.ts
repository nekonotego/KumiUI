/**
 * Calls to the backend (server/ or the Vite dev middleware). With no backend at all
 * (static build, published demo) the call runs in the browser against the mock model.
 */
import { trIn, UI_CODE, UI_LANG } from "../i18n/ui";
const tr = trIn("data");
let noServer = false;
export const isDemo = () => noServer;

/** access token for a KumiUI server that is not local-only; kept for this browser tab only */
const TOKEN_KEY = "kumi.accessToken";
const readToken = () => { try { return sessionStorage.getItem(TOKEN_KEY) ?? ""; } catch { return ""; } };
export function authHeaders(): Record<string, string> {
  const t = readToken();
  // the server answers in the page's language (it also covers a ?lang= that differs from the browser's)
  const base = { "content-type": "application/json", "accept-language": UI_CODE[UI_LANG] };
  return t ? { ...base, "x-kumi-token": t } : base;
}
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
      if (res.status === 401 && (await res.clone().json().catch(() => ({}))).need === "token" && askToken()) {
        res = await fetch(path, { method, headers: authHeaders(), body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
      }
      const ct = res.headers.get("content-type") ?? "";
      if (res.ok && ct.includes("json")) {
        const j = await res.json();
        if (j.error) throw new Error(j.error);
        return j as T;
      }
      if (res.status === 500 && ct.includes("json")) throw new Error((await res.json()).error);
      noServer = true; // 404/405/501 or HTML fallback page: there is no API here
    } catch (e) {
      if (!(e instanceof TypeError)) throw e; // a real API error, not "no server"
      noServer = true;
    }
  }
  const { localApi } = await import("./localApi");
  return localApi(path, body, method) as Promise<T>;
}

/** spec without the (large) runtime data, for sending to the server */
export const lean = <S extends { state?: Record<string, unknown> }>(s: S): S => ({ ...s, state: { ...(s.state ?? {}), data: undefined } });
