/**
 * One answer to "is this address off the public internet?", for every place that asks: the outbound gate
 * (egress.ts), the request filter in the Node runner (node.ts) and the Worker runner (worker-pages.ts).
 * No node imports: the Worker bundles this file too.
 *
 * IPv6 is parsed, not pattern-matched, because the same address has many spellings: ::ffff:127.0.0.1,
 * ::ffff:7f00:1 and 0:0:0:0:0:ffff:127.0.0.1 are one address, and 2002:7f00:1:: (6to4) is another way to
 * write 127.0.0.1. Anything that cannot be parsed is treated as private: refusing is the safe answer.
 */

const PRIV4 = [
  /^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,              // 100.64/10 carrier NAT
  /^192\.0\.0\./, /^192\.0\.2\./, /^198\.1[89]\./, /^198\.51\.100\./, /^203\.0\.113\./,  // special-use and test ranges
  /^22[4-9]\./, /^2[3-5]\d\./,                              // multicast and reserved
];

const V4 = /^\d{1,3}(\.\d{1,3}){3}$/;
/** 010.0.0.1 and 127.000.000.001 are the same addresses as 10.0.0.1 and 127.0.0.1: compare the numbers, not the text */
export const privateIPv4 = (a: string): boolean => {
  const o = a.split(".").map(Number);
  if (o.length !== 4 || o.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return false;
  return PRIV4.some((r) => r.test(o.join(".")));
};

/** the 8 groups of an IPv6 literal (any spelling, embedded IPv4 included), or null when it is not one */
function groups(input: string): number[] | null {
  let s = input.replace(/^\[|\]$/g, "").split("%")[0];
  if (!s.includes(":")) return null;
  // a trailing a.b.c.d becomes the last two groups
  let tail: number[] | null = null;
  const q = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (q) {
    const o = q[1].split(".").map(Number);
    if (o.some((x) => !Number.isInteger(x) || x > 255)) return null;
    tail = [(o[0] << 8) | o[1], (o[2] << 8) | o[3]];
    s = s.slice(0, q.index) + "0:0";
  }
  const parts = s.split("::");
  if (parts.length > 2) return null;
  const num = (x: string) => (/^[0-9a-f]{1,4}$/i.test(x) ? parseInt(x, 16) : NaN);
  const head = parts[0] ? parts[0].split(":").map(num) : [];
  const rest = parts.length === 2 ? (parts[1] ? parts[1].split(":").map(num) : []) : null;
  let out: number[];
  if (rest === null) out = head;
  else {
    const gap = 8 - head.length - rest.length;
    if (gap < 1) return null;
    out = [...head, ...new Array(gap).fill(0), ...rest];
  }
  if (out.length !== 8 || out.some((x) => !Number.isInteger(x) || x < 0 || x > 0xffff)) return null;
  if (tail) { out[6] = tail[0]; out[7] = tail[1]; }
  return out;
}

/** true when the address is loopback, link-local, private, carrier-NAT, multicast, reserved or unparseable */
export function privateAddress(a: string): boolean {
  if (!a) return true;
  const s = a.replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (V4.test(s)) return privateIPv4(s);
  const g = groups(s);
  if (!g) return true;
  const dotted = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  const zero5 = g.slice(0, 5).every((x) => x === 0);
  if (zero5 && g[5] === 0xffff) return privateIPv4(dotted(g[6], g[7]));          // ::ffff:a.b.c.d (IPv4-mapped)
  if (g.slice(0, 4).every((x) => x === 0) && g[4] === 0xffff && g[5] === 0)
    return privateIPv4(dotted(g[6], g[7]));                                      // ::ffff:0:a.b.c.d (IPv4-translated)
  if (zero5 && g[5] === 0) {                                                     // ::, ::1, ::a.b.c.d
    if (g[6] === 0 && (g[7] === 0 || g[7] === 1)) return true;
    return privateIPv4(dotted(g[6], g[7]));
  }
  if (g[0] === 0x64 && g[1] === 0xff9b) return true;                             // 64:ff9b::/96 NAT64 (maps any IPv4)
  if (g[0] === 0x2002) return privateIPv4(dotted(g[1], g[2]));                   // 2002::/16 6to4
  if ((g[0] & 0xfe00) === 0xfc00) return true;                                   // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true;                                   // fe80::/10 link-local
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true;                           // 2001:db8::/32 documentation
  if (g[0] === 0x2001 && g[1] === 0) return true;                                // 2001::/32 Teredo (tunnels to any IPv4)
  if ((g[0] & 0xffc0) === 0xfec0) return true;                                   // fec0::/10 site-local (deprecated, still private)
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true;     // 100::/64 discard
  if ((g[0] & 0xff00) === 0xff00) return true;                                   // ff00::/8 multicast
  return false;
}

/**
 * This machine only (127.0.0.0/8, ::1, ::ffff:127.x): what a person's own dev server listens on. Used for one
 * narrow exception, the local MCP server checking a page on the same machine; every other private range stays refused.
 */
export function loopbackAddress(a: string): boolean {
  const s = (a ?? "").replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (V4.test(s)) { const o = s.split(".").map(Number); return o.length === 4 && o[0] === 127 && o.every((x) => x >= 0 && x <= 255); }
  const g = groups(s);
  if (!g) return false;
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true;                            // ::1
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return (g[6] >> 8) === 127;        // ::ffff:127.x.y.z
  return false;
}
export const loopbackHostname = (h: string) => /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?)\.?$/i.test(h ?? "");

/**
 * Names that point at this machine or a private service, for the Worker runner, which cannot resolve DNS.
 * An IP literal is answered by privateAddress(); `[` is every IPv6 literal written in a URL.
 */
const PRIVATE_NAME = /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.lan|.*\.home\.arpa|metadata.*)$/i;
export function privateHostname(host: string): boolean {
  // "localhost." and "db.internal.." are the same names as without the dots (a fully qualified name ends in one)
  const h = String(host ?? "").replace(/\.+$/, "");
  if (!h) return true;
  if (h.startsWith("[")) return true;              // an IPv6 literal in a URL: no DNS here, so refuse all of them
  if (PRIVATE_NAME.test(h)) return true;
  if (V4.test(h) || h.includes(":")) return privateAddress(h);
  // a name that carries an address: 10.0.0.1.nip.io and 127-0-0-1.sslip.io resolve to what they spell
  for (const m of h.matchAll(/(\d{1,3})[.-](\d{1,3})[.-](\d{1,3})[.-](\d{1,3})/g))
    if (privateIPv4(`${m[1]}.${m[2]}.${m[3]}.${m[4]}`)) return true;
  return false;                                    // a name the Worker cannot resolve: the browser is outside our network
}
