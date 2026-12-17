/**
 * Share links that need no server: the page spec (without data) is deflated into the URL hash.
 * Opening the link renders the same page on the sample data; "复制一份" makes it editable (remix).
 */
import type { Spec } from "../engine/spec";

const b64 = (u: Uint8Array) => { let t = ""; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(t).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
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

/**
 * A link carries the page, not the photos: a picture stored inside the page definition (a person's own photo) would make
 * the address hundreds of thousands of characters long, which browsers and chat apps cut off. They are taken out and
 * counted, so the person is told; the page a link opens simply has no picture where one was.
 */
export function withoutEmbeddedPictures(spec: Spec): { spec: Spec; dropped: number } {
  let dropped = 0;
  const elements = Object.fromEntries(Object.entries(spec.elements).map(([k, e]) => {
    const imgs = (e.props as { images?: { src?: string }[] } | undefined)?.images;
    if (!Array.isArray(imgs) || !imgs.some((x) => typeof x?.src === "string" && x.src.startsWith("data:"))) return [k, e];
    const kept = imgs.filter((x) => !(typeof x?.src === "string" && x.src.startsWith("data:")));
    dropped += imgs.length - kept.length;
    const props: Record<string, unknown> = { ...(e.props as object), images: kept };
    // a first screen laid out around pictures falls back to its text layout when none are left
    if (!kept.length) { delete props.images; if (e.type === "Hero") delete props.layout; }
    return [k, { ...e, props }];
  }));
  // a photo section left with nothing in it goes too
  const empty = new Set(Object.entries(elements).filter(([, e]) => e.type === "Gallery" && !((e.props as { images?: unknown[] }).images ?? []).length).map(([k]) => k));
  if (empty.size) for (const e of Object.values(elements)) if (e.children) e.children = e.children.filter((c) => !empty.has(c));
  for (const k of empty) delete elements[k];
  return { spec: { ...spec, elements } as Spec, dropped };
}
