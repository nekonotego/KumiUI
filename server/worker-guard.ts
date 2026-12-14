/**
 * The network policy of the Worker runner (worker-pages.ts), kept apart from Cloudflare's playwright so the same
 * code can be tested on Node with playwright-core (scripts/test/attack.test.mts).
 *
 * page.route does not see redirect hops, and Workers cannot resolve DNS, so the route filter alone is not enough:
 *   - every request and every response is looked at, redirect targets (the Location header) included; one hop to a
 *     private address and the check is abandoned (the context is closed, check() throws);
 *   - WebSockets are answered by us and closed: they never reach a server;
 *   - the main document must answer below 400, like the Node runner (an error page is not the page asked for).
 */
export interface GuardedPage {
  route(url: string, handler: (r: any) => unknown): Promise<unknown>;
  on(event: "request" | "response" | "websocket", fn: (x: any) => void): unknown;
  routeWebSocket?(url: RegExp, handler: (ws: any) => unknown): Promise<unknown>;
  context(): { close(): Promise<unknown> };
}

export type Guard = { blocked: string[]; sockets: string[]; check(): void };

/** serve: answers the request itself when it returns true (the sandbox's fake origin) */
export async function guardPage(pg: GuardedPage, o: { publicUrl: (u: string) => boolean; serve?: (r: any) => boolean | Promise<boolean> }): Promise<Guard> {
  const blocked: string[] = [], sockets: string[] = [];
  const bad = (u: string) => { blocked.push(u); void pg.context().close().catch(() => {}); };
  const look = (u: string) => { if (u && !/^(data|blob|about):/i.test(u) && !o.publicUrl(u)) bad(u); };
  await pg.route("**/*", async (r: any) => {
    if (o.serve && (await o.serve(r))) return;
    return o.publicUrl(r.request().url()) ? r.continue() : r.abort();
  });
  pg.on("request", (q: any) => look(q.url()));
  pg.on("response", (res: any) => {
    look(res.url());
    const s = res.status(), loc = res.headers()?.location;
    if (s >= 300 && s < 400 && loc) { try { look(new URL(loc, res.url()).href); } catch { bad(String(loc)); } }
  });
  // routed, never connected: the page sees a socket that closes (a chat widget fails quietly, the check goes on)
  if (pg.routeWebSocket) await pg.routeWebSocket(/.*/, (ws: any) => { sockets.push(String(ws.url?.() ?? "")); void ws.close?.(); });
  // an older browser binding without routeWebSocket: a socket to a private address abandons the check
  else pg.on("websocket", (ws: any) => { const u = String(ws.url?.() ?? ""); sockets.push(u); look(u.replace(/^ws(s?):/i, "http$1:") || "ws:"); });
  return { blocked, sockets, check() { if (blocked.length) throw new Error(`blocked: ${blocked[0]}`); } };
}
