/**
 * A finished website as one file: the page as it is drawn here, with its styles, the fonts it uses and its pictures
 * inside the file, so it can be opened from a disk or put on any host with nothing else beside it.
 *
 * It is the page a visitor reads, not the app: no script is included. What needed script is made plain:
 * a form is sent by the visitor's mail program to the address the owner gives (no address → the form and the
 * links to it are left out, never a form that does nothing), and gallery pictures are shown as pictures.
 */
const dataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const fetchData = async (url: string): Promise<string | null> => { try { const r = await fetch(url); return r.ok ? await dataUrl(await r.blob()) : null; } catch { return null; } };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fam = (s: string) => s.split(",")[0].trim().replace(/^["']|["']$/g, "").toLowerCase();

export interface ExportOptions { title: string; lang: string; description?: string; /** the shop as its owner described it: becomes the page's structured data (name, address, phone; nothing else is guessed) */ place?: { type: string; name: string; address?: string; phone?: string; hours?: string }; formEmail?: string; /** an inbox on a KumiUI server (absolute https address): the form posts there instead of opening a mail program */ formAction?: string }
export interface ExportResult { html: string; notes: string[]; bytes: number }

/** the font faces this page really uses, as @font-face rules with the font inside */
async function fonts(root: HTMLElement): Promise<string> {
  const used = new Set<string>();
  for (const el of [root, ...root.querySelectorAll<HTMLElement>("*")].slice(0, 4000)) for (const f of getComputedStyle(el).fontFamily.split(",")) used.add(fam(f));
  const loaded = new Set<string>();
  document.fonts.forEach((f) => { if (f.status === "loaded") loaded.add(`${fam(f.family)}|${f.weight}|${f.style}|${f.unicodeRange.replace(/\s/g, "").toLowerCase()}`); });
  const out: string[] = []; let bytes = 0;
  for (const sheet of [...document.styleSheets]) {
    let rules: CSSRuleList; try { rules = sheet.cssRules; } catch { continue; }
    for (const r of [...rules]) {
      if (!(r instanceof CSSFontFaceRule)) continue;
      const st = r.style, family = fam(st.getPropertyValue("font-family"));
      const key = `${family}|${st.getPropertyValue("font-weight") || "400"}|${st.getPropertyValue("font-style") || "normal"}|${(st.getPropertyValue("unicode-range") || "U+0-10FFFF").replace(/\s/g, "").toLowerCase()}`;
      if (!used.has(family) || !loaded.has(key)) continue;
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
function styles(): string {
  const out: string[] = [];
  for (const sheet of [...document.styleSheets]) {
    let rules: CSSRuleList; try { rules = sheet.cssRules; } catch { continue; }
    for (const r of [...rules]) if (!(r instanceof CSSFontFaceRule)) out.push(r.cssText);
  }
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
  const css = styles(), faces = await fonts(root);
  const page = root.cloneNode(true) as HTMLElement;
  page.querySelectorAll("script, [data-export-skip]").forEach((x) => x.remove());

  // pictures go inside the file, with their real size written down so the page does not jump while they load
  const live = [...root.querySelectorAll("img")], copy = [...page.querySelectorAll("img")];
  await Promise.all(copy.map(async (img, i) => {
    const src = live[i]?.currentSrc || live[i]?.src || "";
    if (live[i]?.naturalWidth) { img.setAttribute("width", String(live[i].naturalWidth)); img.setAttribute("height", String(live[i].naturalHeight)); }
    if (!src || src.startsWith("data:")) return;
    const d = await fetchData(src);
    if (d) { img.setAttribute("src", d); img.removeAttribute("srcset"); } else notes.push("image");
  }));

  // a form: sent by mail to the owner's address, or left out together with the links that lead to it
  const mail = o.formEmail?.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.formEmail.trim()) ? o.formEmail.trim() : "";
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
  if (page.querySelector("button:not([disabled])")) notes.push("buttons");
  // a link past the navigation to the content, the first thing the keyboard reaches
  const mainEl = page.querySelector<HTMLElement>("main"); let main = "";
  if (mainEl) { main = mainEl.id || "kumi-main"; mainEl.id = main; mainEl.setAttribute("tabindex", "-1"); }

  const html = `<!doctype html>
<html lang="${esc(o.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${notes.includes("form-inbox") ? `<meta name="referrer" content="no-referrer-when-downgrade">\n` : "" /* so the answer page after sending can link back to this very page, not only to the site */}<title>${esc(o.title)}</title>${o.place ? "\n" + placeData(o.place).trimEnd() : ""}${o.description ? `\n<meta name="description" content="${esc(o.description.slice(0, 300))}">` : ""}
<style>
html,body{margin:0}html{scroll-behavior:smooth}.kumi-skip{position:absolute;left:8px;top:-64px;z-index:100;padding:8px 16px;background:var(--c-page,#fff);color:var(--text-1,#111);border:2px solid currentColor}.kumi-skip:focus{top:8px}main:focus{outline:none}@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}}
${faces}
${css}
</style>
</head>
<body>
${main ? `<a class="kumi-skip" href="#${main}">${esc(SKIP[o.lang] ?? SKIP[o.lang.split("-")[0]] ?? SKIP.en)}</a>\n` : ""}${page.outerHTML}
</body>
</html>
`;
  return { html, notes: [...new Set(notes)], bytes: new Blob([html]).size };
}
