/**
 * Share links that need no server: the page spec (without data) is deflated into the URL hash.
 * Opening the link renders the same page on the sample data; "复制一份" makes it editable (remix).
 */
import type { Spec } from "../engine/spec";

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function pipe(data: Uint8Array, t: CompressionStream | DecompressionStream) {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export interface Shared {
  spec: Spec;
  intent: string;
  palette: string | null;
  title?: string;
}

export async function encodeShare(s: Shared): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(s));
  return "s=" + b64(await pipe(json, new CompressionStream("deflate-raw")));
}

export async function decodeShare(hash: string): Promise<Shared | null> {
  const m = hash.match(/[#&]s=([\w-]+)/);
  if (!m) return null;
  try {
    const raw = await pipe(unb64(m[1]), new DecompressionStream("deflate-raw"));
    return JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return null;
  }
}

export function shareUrl(code: string) {
  const u = new URL(location.href);
  u.hash = code;
  return u.toString();
}
