/**
 * Outbound gate for the checking browser (Node only). Chrome is launched with this as its only proxy, so every
 * connection the checked page makes goes through here: navigations, sub-resources, redirect hops, fetch / XHR,
 * WebSockets, service-worker requests. Each host is resolved once, here, and the connection is made to that
 * address only if it is public: no redirect to an internal address, no WebSocket to a local port, no DNS rebinding
 * between a check and the connect. Request interception (page.route) stays as a second layer.
 */
import http from "node:http";
import net from "node:net";
import { lookup } from "node:dns/promises";

const PRIV4 = [/^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^22[4-9]\./, /^2[3-5]\d\./, /^198\.1[89]\./];
export const privateAddress = (a: string) =>
  net.isIP(a) === 6 ? /^(::1?$|::ffff:|f[cd]|fe[89ab]|64:ff9b:|2001:db8:|100::)/i.test(a) : PRIV4.some((r) => r.test(a));

/** one public address for host, or null (unresolvable, or any address private) */
async function resolvePublic(host: string, port: number, allow?: (ip: string, port: number) => boolean): Promise<string | null> {
  const h = host.replace(/^\[|\]$/g, "");
  try {
    const addrs = net.isIP(h) ? [h] : (await lookup(h, { all: true })).map((x) => x.address);
    if (allow) return addrs.find((a) => allow(a, port)) ?? null;   // tests only: a stricter or simulated policy
    if (!addrs.length || addrs.some(privateAddress)) return null;
    return addrs[0];
  } catch { return null; }
}

export type Egress = { proxy: string; blocked: string[]; close(): Promise<void> };

export async function startEgress(o: { allow?: (ip: string, port: number) => boolean } = {}): Promise<Egress> {
  const blocked: string[] = [];
  const sockets = new Set<net.Socket>();
  const server = http.createServer(async (req, res) => {
    // plain http through the proxy: absolute URL in the request line
    let u: URL;
    try { u = new URL(req.url ?? ""); } catch { res.writeHead(400).end(); return; }
    const ip = u.protocol === "http:" ? await resolvePublic(u.hostname, Number(u.port || 80), o.allow) : null;
    if (!ip) { blocked.push(u.host); res.writeHead(403, { "content-type": "text/plain" }).end("blocked"); return; }
    const up = http.request({ host: ip, port: u.port || 80, method: req.method, path: u.pathname + u.search, headers: { ...req.headers, host: u.host }, timeout: 30_000 }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res);
    });
    up.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    up.on("timeout", () => up.destroy());
    req.pipe(up);
  });
  // https, wss and ws: CONNECT host:port tunnels
  server.on("connect", async (req, client: net.Socket, head) => {
    sockets.add(client); client.on("close", () => sockets.delete(client));
    const m = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(req.url ?? "");
    const ip = m ? await resolvePublic(m[1], Number(m[2]), o.allow) : null;
    if (!m || !ip) { blocked.push(req.url ?? "?"); client.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
    const up = net.connect(Number(m[2]), ip, () => { client.write("HTTP/1.1 200 Connection Established\r\n\r\n"); if (head.length) up.write(head); up.pipe(client); client.pipe(up); });
    sockets.add(up); up.on("close", () => sockets.delete(up));
    up.setTimeout(60_000, () => up.destroy());
    up.on("error", () => client.destroy()); client.on("error", () => up.destroy());
  });
  // a plain ws:// upgrade sent to the proxy without CONNECT: refuse
  server.on("upgrade", (req, s: net.Socket) => { blocked.push(req.url ?? "?"); s.end("HTTP/1.1 403 Forbidden\r\n\r\n"); });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const port = (server.address() as net.AddressInfo).port;
  return {
    proxy: `http://127.0.0.1:${port}`,
    blocked,
    close: () => new Promise<void>((ok) => { for (const s of sockets) s.destroy(); server.close(() => ok()); }),
  };
}

/** Chrome flags that send everything through the gate: no loopback bypass, no direct UDP (WebRTC) */
export const egressArgs = (proxy: string) => [`--proxy-server=${proxy}`, "--proxy-bypass-list=<-loopback>", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp", "--webrtc-ip-handling-policy=disable_non_proxied_udp"];
