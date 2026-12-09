/**
 * Calls to the backend (server/ or the Vite dev middleware). With no backend at all
 * (static build, published demo) the call runs in the browser against the mock model.
 */
let noServer = false;
export const isDemo = () => noServer;

export async function api<T = any>(path: string, body?: unknown, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "POST"): Promise<T> {
  if (!noServer) {
    try {
      const res = await fetch(path, { method, headers: { "content-type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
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
