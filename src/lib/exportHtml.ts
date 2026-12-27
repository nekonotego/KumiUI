/**
 * A finished website as one file: the page as it is drawn here, with its styles, the fonts it uses and its pictures
 * inside the file, so it can be opened from a disk or put on any host with nothing else beside it.
 *
 * It is the page a visitor reads, not the app, and it is whole without script: a form is sent by the visitor's mail
 * program to the address the owner gives (no address → the form and the links to it are left out, never a form
 * that does nothing), gallery pictures are shown as pictures, and a control a component marks
 * `data-export-skip="script"` (a copy button, the stars a visitor rates with) is left out of what is drawn, as is a
 * button with nowhere to go on a page of its own (`data-export-skip="file"`).
 *
 * One script may come along: when the page holds parts that only work with script and the app can draw them again
 * in a file (src/live/: the types in `LIVE_TYPES`, with plain settings), the file carries that script, each such
 * part's settings and the strings it says. It runs in the visitor's browser only, fetches nothing and sends nothing.
 * A page with no such part carries no script, and a part not on that list stays as drawn, with a note for the
 * person downloading that its buttons do nothing.
 */
import { dictKey, isLive, type Payload } from "../live/parts";

const dataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const fetchData = async (url: string): Promise<string | null> => { try { const r = await fetch(url); return r.ok ? await dataUrl(await r.blob()) : null; } catch { return null; } };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fam = (s: string) => s.split(",")[0].trim().replace(/^["']|["']$/g, "").toLowerCase();

/** the address a form can be mailed to, or "" when what was typed is not one */
export const mailOf = (typed?: string): string => { const m = typed?.trim() ?? ""; return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) ? m : ""; };
export interface ExportOptions { title: string; lang: string; description?: string; /** the shop as its owner described it: becomes the page's structured data (name, address, phone; nothing else is guessed) */ place?: { type: string; name: string; address?: string; phone?: string; hours?: string }; /** the page's elements, its language and the app's translator, for the parts a script draws again (src/live/) */ live?: { elements: Record<string, { type: string; props?: Record<string, unknown> }>; state: Payload["state"]; lang: Payload["lang"]; say: (group: string, zh: string) => string }; formEmail?: string; /** an inbox on a KumiUI server (absolute https address): the form posts there instead of opening a mail program */ formAction?: string }
export interface ExportResult { html: string; notes: string[]; bytes: number }

/** the font faces this page really uses, as @font-face rules with the font inside */
async function fonts(root: HTMLElement, live: HTMLElement[]): Promise<string> {
  const used = new Set<string>();
  // the characters each family really draws on this page: a Chinese or Japanese face comes in about a hundred
  // pieces by character range, and the browser may have loaded pieces for text outside this page (the app around it)
  const chars = new Map<string, Set<number>>();
  for (const el of [root, ...root.querySelectorAll<HTMLElement>("*")].slice(0, 4000)) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join("") + (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.placeholder + el.value : "");
    // a live part counts and adds up: where it draws text, every digit may come to be drawn there
    const more = own && live.some((l) => l.contains(el)) ? "0123456789" : "";
    for (const f of getComputedStyle(el).fontFamily.split(",")) {
      const k = fam(f); used.add(k);
      if (!own) continue;
      const set = chars.get(k) ?? new Set<number>(); for (const ch of own + more) set.add(ch.codePointAt(0)!); chars.set(k, set);
    }
  }
  const needed = (family: string, range: string): boolean => {
    if (!range) return true;
    const cps = chars.get(family); if (!cps?.size) return false;
    const spans = range.split(",").map((x) => x.trim().replace(/^u\+/i, "")).map((x) => { const [a, b] = x.includes("-") ? x.split("-") : x.includes("?") ? [x.replace(/\?/g, "0"), x.replace(/\?/g, "f")] : [x, x]; return [parseInt(a, 16), parseInt(b, 16)] as const; });
    for (const c of cps) if (spans.some(([a, b]) => c >= a && c <= b)) return true;
    return false;
  };
  const loaded = new Set<string>();
  document.fonts.forEach((f) => { if (f.status === "loaded") loaded.add(`${fam(f.family)}|${f.weight}|${f.style}|${f.unicodeRange.replace(/\s/g, "").toLowerCase()}`); });
  const out: string[] = []; let bytes = 0;
  for (const sheet of [...document.styleSheets]) {
    let rules: CSSRuleList; try { rules = sheet.cssRules; } catch { continue; }
    for (const r of [...rules]) {
      if (!(r instanceof CSSFontFaceRule)) continue;
      const st = r.style, family = fam(st.getPropertyValue("font-family"));
      const key = `${family}|${st.getPropertyValue("font-weight") || "400"}|${st.getPropertyValue("font-style") || "normal"}|${(st.getPropertyValue("unicode-range") || "U+0-10FFFF").replace(/\s/g, "").toLowerCase()}`;
      if (!used.has(family) || !loaded.has(key) || !needed(family, st.getPropertyValue("unicode-range"))) continue;
      const m = st.getPropertyValue("src").match(/url\(["']?([^"')]+\.woff2)["']?\)/);
      if (!m || bytes > 900_000) continue;
      const d = await fetchData(new URL(m[1], sheet.href ?? location.href).href);
      if (!d) continue;
      bytes += d.length;
      out.push(`@font-face{font-family:${st.getPropertyValue("font-family")};font-style:${st.getPropertyValue("font-style") || "normal"};font-weight:${st.getPropertyValue("font-weight") || "400"};font-display:swap;${st.getPropertyValue("unicode-range") ? `unicode-range:${st.getPropertyValue("unicode-range")};` : ""}src:url(${d}) format("woff2")}`);
    }
  }
  return out.join("\n");
}

/** every style rule of this document except font files (those are added by fonts()) */
/** the style rules this page can use: a rule is kept when one of its selectors matches the page, an element inside
 *  it, or the document itself (custom properties on :root). The rest of the app's styles (the editor, the front
 *  door, the workshop) stay behind; they were most of a downloaded file. Pseudo-classes are dropped before matching
 *  (":hover", "::before", ":focus-visible" match nothing at rest), which can only keep more, never less. */
function styles(root: HTMLElement, liveClasses: string[]): string {
  // a part the script draws again changes after the download (pressed, opened, counted up), so a rule is also kept
  // when it names a class the script can draw (`liveClasses`) and whatever the rule asks for around that class is
  // on this page (another style pack's rule for the same button stays behind)
  const liveAt = liveClasses.length ? new RegExp("\\.(" + liveClasses.map((c) => c.replace(/[^\w-]/g, "\\$&")).join("|") + ")(?![\\w-])") : null;
  const doc = document.documentElement, body = document.body;
  const seen = new Map<string, boolean>();
  const near = (el: Element) => el === doc || el === body || el === root || root.contains(el);
  const hits = (sel: string): boolean => {
    try { return [...document.querySelectorAll(sel)].some(near); } catch { return false; }
  };
  const bare = (sel: string) => { let x = sel, y = ""; while (x !== y) { y = x; x = x.replace(/::?[\w-]+(\([^()]*\))?/g, ""); } return x.replace(/\s+([>+~])\s*$/, "").trim() || "*"; };
  const fits = (selectorText: string): boolean => {
    const hit = seen.get(selectorText); if (hit !== undefined) return hit;
    // split on commas outside brackets
    const parts: string[] = []; let depth = 0, cur = "";
    for (const ch of selectorText) { if (ch === "(" || ch === "[") depth++; if (ch === ")" || ch === "]") depth--; if (ch === "," && !depth) { parts.push(cur); cur = ""; } else cur += ch; }
    parts.push(cur);
    const around = (p1: string): boolean => {
      const at = liveAt ? p1.search(liveAt) : -1; if (at < 0) return false;
      const before = p1.slice(0, at).replace(/[^\s>+~]*$/, "").replace(/[\s>+~]+$/, ""); // what must be around the part: the selector up to the compound that names the class
      return !before || hits(before) || hits(bare(before));
    };
    const ok = parts.some((p0) => { const p1 = p0.trim(); return hits(p1) || hits(bare(p1)) || around(p1); });
    seen.set(selectorText, ok); return ok;
  };
  const walk = (rules: CSSRuleList): string[] => {
    const out: string[] = [];
    for (const r of [...rules]) {
      if (r instanceof CSSFontFaceRule) continue;
      if (r instanceof CSSStyleRule) { if (fits(r.selectorText)) out.push(r.cssText); continue; }
      if (r instanceof CSSMediaRule || r instanceof CSSSupportsRule) {
        const inner = walk(r.cssRules); if (inner.length) out.push(`${r instanceof CSSMediaRule ? "@media " + r.conditionText : "@supports " + r.conditionText}{${inner.join("\n")}}`);
        continue;
      }
      if (typeof CSSLayerBlockRule !== "undefined" && r instanceof CSSLayerBlockRule) { const inner = walk(r.cssRules); if (inner.length) out.push(`@layer ${r.name}{${inner.join("\n")}}`); continue; }
      out.push(r.cssText); // @keyframes, @property, @layer statements, @import: small, and their use is not worth tracing
    }
    return out;
  };
  const out: string[] = [];
  for (const sheet of [...document.styleSheets]) { let rules: CSSRuleList; try { rules = sheet.cssRules; } catch { continue; } out.push(...walk(rules)); }
  return out.join("\n");
}

// i18n-skip-start
const SKIP: Record<string, string> = { zh: "跳到正文", "zh-CN": "跳到正文", ja: "本文へ移動", en: "Skip to content", es: "Ir al contenido" };
// i18n-skip-end
/** what search engines and maps read about a shop: only the name, address, phone and hours its owner gave (hours only
 *  when they could be read exactly into schema.org's form; a wrong guess would be worse than none) */
function placeData(p: NonNullable<ExportOptions["place"]>): string {
  const d: Record<string, string> = { "@context": "https://schema.org", "@type": p.type, name: p.name };
  if (p.address) d.address = p.address;
  if (p.phone) d.telephone = p.phone;
  if (p.hours) d.openingHours = p.hours; // already in schema.org's form, or absent (schemaHours)
  // data, not a script that runs; "<" is escaped so no text inside can close the block
  return `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>\n`;
}

export async function exportHtml(root: HTMLElement, o: ExportOptions): Promise<ExportResult> {
  const notes: string[] = [];
  // the parts a script draws again: marked by the registry, of a type the script holds, with plain settings (nothing
  // read from page state or a data source), and not inside another such part
  const parts: Payload["islands"] = {};
  const plain = (props: unknown) => !/"(\$\w+|source)"\s*:/.test(JSON.stringify(props ?? {}));
  const liveParts = [...root.querySelectorAll<HTMLElement>(".k-island[data-island]")].filter((el) => {
    const k = el.dataset.island!, e = o.live?.elements[k], outer = el.parentElement?.closest<HTMLElement>(".k-island[data-island]");
    if (!e || !isLive(e.type) || !plain(e.props) || (outer && parts[outer.dataset.island!])) return false;
    const { __k: _, ...props } = e.props ?? {}; parts[k] = { type: e.type, props }; return true;
  });
  const script = liveParts.length && o.live ? await import("virtual:kumi-live") : null;
  const css = styles(root, script?.classes ?? []), faces = await fonts(root, liveParts);
  const page = root.cloneNode(true) as HTMLElement;
  page.querySelectorAll<HTMLElement>(".k-island[data-island]").forEach((el) => { if (!parts[el.dataset.island!]) el.removeAttribute("data-island"); });
  const inLive = (el: Element) => !!el.closest(".k-island[data-island]");
  if ([...page.querySelectorAll('[data-export-skip="script"]')].some((x) => !inLive(x))) notes.push("script-parts");
  // a button with nowhere to go on a page of its own (`data-export-skip="file"`) is left out, also when the script
  // draws its part again (the rule in the file's own styles below)
  if (page.querySelector('[data-export-skip="file"]')) notes.push("no-target");
  page.querySelectorAll("script, [data-export-skip]").forEach((x) => x.remove());

  // pictures go inside the file, with their real size written down so the page does not jump while they load
  const drawn = new Map<string, number>();
  const live = [...root.querySelectorAll("img")], copy = [...page.querySelectorAll("img")];
  await Promise.all(copy.map(async (img, i) => {
    const src = live[i]?.currentSrc || live[i]?.src || "";
    // a picture inside a part the script draws again is numbered, so the part's settings can point at it instead of
    // carrying the same picture a second time
    if (src && live[i] && liveParts.some((l) => l.contains(live[i]))) { if (!drawn.has(src)) drawn.set(src, drawn.size); img.setAttribute("data-kumi-img", String(drawn.get(src))); }
    if (live[i]?.naturalWidth) { img.setAttribute("width", String(live[i].naturalWidth)); img.setAttribute("height", String(live[i].naturalHeight)); }
    if (!src || src.startsWith("data:")) return;
    const d = await fetchData(src);
    if (d) { img.setAttribute("src", d); img.removeAttribute("srcset"); } else notes.push("image");
  }));
  const where = (v: string) => { if (v.startsWith("data:")) return v; try { return new URL(v, document.baseURI).href; } catch { return v; } };
  // a picture a part shows only later (another tab's, the next card's) is not drawn yet: it goes into the settings itself
  const later = new Map<string, string>();
  const find = (v: unknown): void => {
    if (typeof v === "string") { if (/\.(webp|png|jpe?g|gif|svg|avif)([?#].*)?$/i.test(v) && !drawn.has(where(v))) later.set(where(v), ""); }
    else if (v && typeof v === "object") Object.values(v).forEach(find);
  };
  Object.values(parts).forEach((part) => find(part.props));
  await Promise.all([...later.keys()].map(async (src) => { const d = await fetchData(src); if (d) later.set(src, d); else notes.push("image"); }));
  const pointAt = (v: unknown): unknown => {
    if (typeof v === "string") { const at = where(v); return drawn.has(at) ? `kumi-img:${drawn.get(at)}` : later.get(at) || v; }
    if (Array.isArray(v)) return v.map(pointAt);
    return v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pointAt(x)])) : v;
  };
  for (const part of Object.values(parts)) part.props = pointAt(part.props) as Record<string, unknown>;

  // a form: sent by mail to the owner's address, or left out together with the links that lead to it
  const mail = mailOf(o.formEmail);
  const post = o.formAction && /^https?:\/\/[^\s"'<>]+$/.test(o.formAction) ? o.formAction : "";
  const named = (form: Element) => form.querySelectorAll<HTMLElement>("input, textarea, select").forEach((f, i) => { if (!f.getAttribute("name")) f.setAttribute("name", (f.id && page.querySelector(`label[for="${CSS.escape(f.id)}"]`)?.textContent?.trim().slice(0, 60)) || `field-${i + 1}`); });
  for (const form of [...page.querySelectorAll("form")]) {
    if (post) {
      named(form);
      form.setAttribute("action", post); form.setAttribute("method", "post"); form.removeAttribute("enctype");
      // which language the answer page is in, and a field people never see: a script that fills every field gives itself away
      const hid = (n: string, v: string) => { const i = document.createElement("input"); i.type = "hidden"; i.name = n; i.value = v; form.appendChild(i); };
      hid("_lang", o.lang.slice(0, 2));
      const trap = document.createElement("input"); trap.type = "text"; trap.name = "_website"; trap.tabIndex = -1; trap.autocomplete = "off"; trap.setAttribute("aria-hidden", "true"); trap.setAttribute("hidden", "");
      form.appendChild(trap);
      notes.push("form-inbox");
    } else if (mail) {
      form.setAttribute("action", "mailto:" + mail); form.setAttribute("method", "post"); form.setAttribute("enctype", "text/plain");
      named(form);
      notes.push("form-mail");
    } else {
      const sec = form.closest("section[id]") ?? form.closest("section") ?? form;
      const id = sec.getAttribute("id");
      if (id) page.querySelectorAll(`a[href="#${CSS.escape(id)}"]`).forEach((a) => a.remove());
      sec.remove(); notes.push("form-left-out");
    }
  }
  // a gallery opens its pictures large with script; in the file they are simply the pictures
  page.querySelectorAll("button").forEach((btn) => { const img = btn.querySelector("img"); if (img && btn.children.length === 1) btn.replaceWith(img); });
  // a link to a part of the page that is not there would do nothing
  page.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => { const id = decodeURIComponent(a.getAttribute("href")!.slice(1)); if (!id || !page.querySelector(`[id="${CSS.escape(id)}"]`)) a.remove(); });
  // whatever button is left has nothing behind it in a file: say so to the person exporting, do not hide it
  // (the button that sends a kept form is the one that does work)
  if ([...page.querySelectorAll<HTMLButtonElement>("button:not([disabled])")].some((b) => !inLive(b) && !(b.closest("form[action]") && b.getAttribute("type") !== "button"))) notes.push("buttons");
  // a link past the navigation to the content, the first thing the keyboard reaches
  const mainEl = page.querySelector<HTMLElement>("main"); let main = "";
  if (mainEl) { main = mainEl.id || "kumi-main"; mainEl.id = main; mainEl.setAttribute("tabindex", "-1"); }

  // the script for the parts it draws again, with their settings and the strings they say in the page's language
  // ("<" is escaped in the data so no text inside can close its block; the same for the script's own text)
  let tail = "";
  if (script && o.live) {
    const { code, keys } = script;
    const dict: Record<string, string> = {};
    if (o.live.lang !== "zh") for (const [group, zh] of keys) { const said = o.live.say(group, zh); if (said !== zh) dict[dictKey(group, zh)] = said; }
    const data: Payload = { lang: o.live.lang, dict, islands: parts, state: o.live.state };
    tail = `<script type="application/json" id="kumi-live">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>\n<script>${code.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--")}</script>\n`;
    notes.push("live");
  }

  const html = `<!doctype html>
<html lang="${esc(o.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${notes.includes("form-inbox") ? `<meta name="referrer" content="no-referrer-when-downgrade">\n` : "" /* so the answer page after sending can link back to this very page, not only to the site */}<title>${esc(o.title)}</title>${o.place ? "\n" + placeData(o.place).trimEnd() : ""}${o.description ? `\n<meta name="description" content="${esc(o.description.slice(0, 300))}">` : ""}
<style>
html,body{margin:0}html{scroll-behavior:smooth}[data-export-skip=file]{display:none!important}.kumi-skip{position:absolute;left:8px;top:-64px;z-index:100;padding:8px 16px;background:var(--c-page,#fff);color:var(--text-1,#111);border:2px solid currentColor}.kumi-skip:focus{top:8px}main:focus{outline:none}@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}}
${faces}
${css}
</style>
</head>
<body>
${main ? `<a class="kumi-skip" href="#${main}">${esc(SKIP[o.lang] ?? SKIP[o.lang.split("-")[0]] ?? SKIP.en)}</a>\n` : ""}${page.outerHTML}
${tail}</body>
</html>
`;
  return { html, notes: [...new Set(notes)], bytes: new Blob([html]).size };
}
