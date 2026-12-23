/**
 * The page as React code a developer owns: one component of plain JSX and one stylesheet, with nothing from KumiUI
 * needed to run it. Made from the page as it is drawn (the same source as the HTML file), so what is taken away is
 * what was looked at and checked.
 *
 * - The stylesheet holds only the rules this page uses, all inside one class, so it cannot restyle the project it is
 *   put into. Typefaces are not copied in: the file lists the open font packages to install.
 * - No hooks and no handlers: it renders on a server as it is. A form has no destination, a button no action, and
 *   the file says so at the top; wiring them is the developer's part.
 * - `photos: "placeholder"` swaps every picture for a labelled box of the same shape (used for the example
 *   templates: their photos are for our own pages only).
 *
 * This file imports nothing from the app, so it can also be loaded into a page by a script (scripts/registry-build.mts).
 */
export interface ReactExportOptions { name: string; title: string; photos?: "keep" | "placeholder"; photoLabel?: string }
export interface ReactExport {
  /** component that imports its stylesheet from the file beside it */
  tsx: string; css: string;
  /** the same component with the stylesheet inside it: one file to drop anywhere */
  single: string;
  /** a shadcn registry item (https://ui.shadcn.com/schema/registry-item.json) carrying both files */
  item: Record<string, unknown>;
  fonts: string[]; notes: string[]; component: string; slug: string;
}

const ATTR: Record<string, string> = {
  class: "className", for: "htmlFor", tabindex: "tabIndex", readonly: "readOnly", maxlength: "maxLength", minlength: "minLength", colspan: "colSpan", rowspan: "rowSpan",
  srcset: "srcSet", autocomplete: "autoComplete", autofocus: "autoFocus", crossorigin: "crossOrigin", enctype: "encType", inputmode: "inputMode", novalidate: "noValidate",
  datetime: "dateTime", spellcheck: "spellCheck", contenteditable: "contentEditable", referrerpolicy: "referrerPolicy", fetchpriority: "fetchPriority", usemap: "useMap",
  "xlink:href": "xlinkHref", "xml:space": "xmlSpace", "xmlns:xlink": "xmlnsXlink", value: "defaultValue", checked: "defaultChecked",
};
const BOOL = new Set(["hidden", "disabled", "defaultChecked", "selected", "open", "required", "multiple", "readOnly", "noValidate", "autoFocus", "inert", "loop", "muted", "controls", "playsInline", "reversed"]);
const NUM = new Set(["rows", "cols", "maxLength", "minLength", "tabIndex", "colSpan", "rowSpan", "size", "span", "start"]);
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const text = (s: string) => (/[{}<>&]|^\s|\s$/.test(s) ? `{${JSON.stringify(s)}}` : s);

function styleObject(el: HTMLElement | SVGElement): string {
  const st = el.style; const parts: string[] = [];
  for (let i = 0; i < st.length; i++) {
    const p = st[i], v = st.getPropertyValue(p).trim() + (st.getPropertyPriority(p) ? " !important" : "");
    parts.push(`${p.startsWith("--") ? JSON.stringify(p) : camel(p.replace(/^-(webkit|moz|ms)-/, (_, x: string) => (x === "ms" ? "ms-" : x[0].toUpperCase() + x.slice(1) + "-")))}: ${JSON.stringify(v)}`);
  }
  return parts.length ? `{{ ${parts.join(", ")} }${parts.some((x) => x.startsWith('"--')) ? " as React.CSSProperties" : ""}}` : "";
}

function jsx(node: Node, depth: number): string {
  const pad = "  ".repeat(depth);
  if (node.nodeType === Node.TEXT_NODE) { const t = (node.textContent ?? "").replace(/\s+/g, " "); return t.trim() ? pad + text(t) + "\n" : t && node.previousSibling && node.nextSibling ? pad + '{" "}\n' : ""; }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement; const svg = el.namespaceURI === "http://www.w3.org/2000/svg";
  const tag = svg ? el.tagName : el.tagName.toLowerCase();
  if (tag === "script" || tag === "style" || tag === "noscript") return "";
  const attrs: string[] = [];
  for (const a of [...el.attributes]) {
    let name = a.name; const v = a.value;
    if (name === "style") { const s = styleObject(el); if (s) attrs.push(`style=${s}`); continue; }
    if (/^on/i.test(name) || name === "inert") continue;
    if (name === "value" && tag !== "input" && tag !== "textarea" && tag !== "select") name = "value";
    else if (!name.startsWith("aria-") && !name.startsWith("data-")) name = ATTR[name] ?? (svg || name.includes("-") ? camel(name.replace(":", "-")) : name);
    if (!/^[A-Za-z_][\w.:-]*$/.test(name)) continue;
    if (BOOL.has(name)) attrs.push(name);
    else if (NUM.has(name) && /^-?\d+$/.test(v)) attrs.push(`${name}={${v}}`);
    else attrs.push(`${name}=${/["\n\\{}]/.test(v) ? `{${JSON.stringify(v)}}` : `"${v}"`}`);
  }
  const open = `${pad}<${tag}${attrs.length ? " " + attrs.join(" ") : ""}`;
  if (VOID.has(tag)) return open + " />\n";
  if (tag === "textarea") return `${open}${el.textContent ? ` defaultValue={${JSON.stringify(el.textContent)}}` : ""} />\n`;
  const kids = [...el.childNodes].map((c) => jsx(c, depth + 1)).join("");
  return kids ? `${open}>\n${kids}${pad}</${tag}>\n` : `${open} />\n`;
}

// states and generated parts a selector may name that the page at rest does not show: taken off before asking "is this rule used?"
const DYNAMIC = /::?(?:before|after|placeholder|selection|marker|backdrop|first-letter|first-line|file-selector-button|details-content|-webkit-[\w-]+|-moz-[\w-]+)|:(?:hover|focus-visible|focus-within|focus|active|visited|target|checked|disabled|enabled|invalid|valid|required|optional|placeholder-shown|open|popover-open|user-invalid|user-valid|indeterminate|default|read-only|read-write|autofill|any-link|link)\b/g;

function usedCss(wrap: HTMLElement): { body: string; lifted: string[]; read: string[] } {
  const lifted: string[] = [];
  const used = (sel: string): boolean => {
    // each alternative with its states taken off; one that is left empty or hanging (it named only a generated part) counts as used
    const s = sel.replace(DYNAMIC, "");
    try { return !!wrap.querySelector(s); } catch { return true; } // left unreadable by that, or not understood by this browser: kept, not guessed at
  };
  const walk = (rules: CSSRuleList): string => {
    const out: string[] = [];
    for (const r of [...rules]) {
      if (r instanceof CSSStyleRule) {
        const sel = r.selectorText;
        // the page's own variables live on the document root: they move onto the component's root
        if (/(^|,)\s*(:root|html|body)\b/.test(sel)) continue; // the app's own document styling is not part of this page; the variables it sets are written down below
        if (!used(sel)) continue;
        // a rule that only sets variables is kept only if something reads one of them (decided once everything is collected)
        const props = [...r.style];
        out.push(props.length && props.every((p) => p.startsWith("--")) ? `/*sets:${props.join(",")}*/${r.cssText.replace(/\n/g, " ")}` : r.cssText);
      } else if (r instanceof CSSKeyframesRule || (typeof CSSPropertyRule !== "undefined" && r instanceof CSSPropertyRule)) lifted.push(r.cssText);
      else if (r instanceof CSSFontFaceRule || r instanceof CSSImportRule) continue;
      else if ("cssRules" in r) { const inner = walk((r as CSSGroupingRule).cssRules); if (inner) out.push(`${r.cssText.slice(0, r.cssText.indexOf("{")).trim()} {\n${inner}\n}`); }
    }
    return out.join("\n");
  };
  const parts: string[] = [];
  for (const sheet of [...document.styleSheets]) { let rules: CSSRuleList; try { rules = sheet.cssRules; } catch { continue; } const t = walk(rules); if (t) parts.push(t); }
  const all = parts.join("\n");
  const read = new Set([...all.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  const body = all.replace(/^\s*\/\*sets:([^*]*)\*\/(.*)$/gm, (_, names: string, rule: string) => (names.split(",").some((n) => read.has(n)) ? rule : "")).replace(/\n{2,}/g, "\n");
  return { read: [...read], body, lifted: lifted.filter((r) => { const n = /@property\s+(--[\w-]+)/.exec(r)?.[1]; return !n || read.has(n); }) };
}

/** the open font packages behind the typefaces this page uses (the app bundles the same ones) */
function fontPackages(root: HTMLElement): { pkgs: string[]; imports: string[] } {
  const used = new Set<string>();
  for (const el of [root, ...root.querySelectorAll<HTMLElement>("*")].slice(0, 4000)) for (const f of getComputedStyle(el).fontFamily.split(",")) used.add(f.trim().replace(/^["']|["']$/g, "").toLowerCase());
  const weights = new Map<string, Set<string>>();
  document.fonts.forEach((f) => { const fam = f.family.replace(/^["']|["']$/g, "").toLowerCase(); if (f.status === "loaded" && used.has(fam)) (weights.get(fam) ?? weights.set(fam, new Set()).get(fam)!).add(f.weight); });
  const pkgs: string[] = [], imports: string[] = [];
  for (const [fam, ws] of [...weights].sort()) {
    const variable = fam.endsWith(" variable"); const slug = fam.replace(/ variable$/, "").replace(/\s+/g, "-");
    if (!/^[a-z0-9-]+$/.test(slug)) continue;
    const pkg = `${variable ? "@fontsource-variable" : "@fontsource"}/${slug}`; pkgs.push(pkg);
    if (variable) imports.push(`import "${pkg}";`); else for (const w of [...ws].filter((w) => /^\d{3}$/.test(w)).sort()) imports.push(`import "${pkg}/${w}.css";`);
  }
  return { pkgs, imports };
}

export async function exportReact(root: HTMLElement, o: ReactExportOptions): Promise<ReactExport> {
  const notes: string[] = [];
  const slug = "kumi-" + (o.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "page");
  const component = slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  const { pkgs, imports } = fontPackages(root);

  const page = root.cloneNode(true) as HTMLElement;
  // a control that needs script stays here: this is code its owner wires up (see the "buttons" note); only the app's own parts go
  page.querySelectorAll('[data-export-skip="script"], [data-export-skip="file"]').forEach((x) => x.removeAttribute("data-export-skip"));
  page.querySelectorAll("[data-island]").forEach((x) => x.removeAttribute("data-island")); // the download's own marker (src/live/)
  page.querySelectorAll("script, style, [data-export-skip]").forEach((x) => x.remove());
  page.classList.remove("pg-preview"); // the app's own frame around the page
  page.classList.add("kumi-root");
  const live = [...root.querySelectorAll("img")];
  [...page.querySelectorAll("img")].forEach((img, i) => {
    const w = live[i]?.naturalWidth || 4, h = live[i]?.naturalHeight || 3;
    if (o.photos === "placeholder") {
      // still a picture element, so every rule about pictures applies as before: only what it shows is a labelled grey field
      const label = (o.photoLabel ?? "Your photo").replace(/[<>&"']/g, "");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><rect width="${w}" height="${h}" fill="#d9d9d6"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="system-ui,sans-serif" font-size="${Math.round(Math.min(w, h) / 12)}" fill="#55554f">${label}</text></svg>`;
      img.setAttribute("src", "data:image/svg+xml," + encodeURIComponent(svg)); img.removeAttribute("srcset"); img.setAttribute("width", String(w)); img.setAttribute("height", String(h));
      if (!notes.includes("photos-placeholder")) notes.push("photos-placeholder");
    } else { img.setAttribute("width", String(w)); img.setAttribute("height", String(h)); img.removeAttribute("srcset"); const src = live[i]?.currentSrc || live[i]?.src || ""; if (src && !src.startsWith("data:")) { img.setAttribute("src", new URL(src, location.href).href); notes.push("image-address"); } }
  });
  // a gallery opens its pictures large with script; here they are simply the pictures
  page.querySelectorAll("button").forEach((btn) => { const pic = btn.querySelector("img"); if (pic && btn.children.length === 1) btn.replaceWith(pic); });
  page.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => { const id = decodeURIComponent(a.getAttribute("href")!.slice(1)); if (!id || !page.querySelector(`[id="${CSS.escape(id)}"]`)) a.remove(); });
  if (page.querySelector("form")) notes.push("form");
  if (page.querySelector("button:not([disabled]):not([type=submit])")) notes.push("buttons");

  // which rules does this page use? asked with the copy standing in the document, unseen, where the page stands
  const wrap = document.createElement("div"); wrap.className = slug; wrap.setAttribute("aria-hidden", "true"); wrap.style.cssText = "position:absolute;left:-99999px;top:0;width:" + root.clientWidth + "px;visibility:hidden";
  wrap.appendChild(page); document.body.appendChild(wrap);
  // the look the palette set on the page (its variables) moves from the element into the stylesheet
  const vars = page.style.cssText; page.removeAttribute("style");
  let css: { body: string; lifted: string[]; read: string[] };
  try { css = usedCss(wrap); } finally { wrap.remove(); }
  // what the page took from the app's own document by inheritance (text colour, typeface, line height) is written down,
  // or it would take the host project's instead
  const own = getComputedStyle(root);
  // every variable the kept rules read, at the value it has on this page: those set above the page (on the document)
  // would otherwise be missing in another project. Ones a rule sets again further down still win there.
  const given = css.read.sort().map((n) => [n, own.getPropertyValue(n).trim()] as const).filter(([, v]) => v).map(([n, v]) => `${n}: ${v};`).join(" ");
  const base = `${given} color: ${own.color}; font-family: ${own.fontFamily}; font-size: ${own.fontSize}; font-weight: ${own.fontWeight}; line-height: ${own.lineHeight === "normal" ? "normal" : String(Math.round((parseFloat(own.lineHeight) / parseFloat(own.fontSize)) * 1000) / 1000) /* a ratio, so text of another size keeps its own spacing */}; letter-spacing: ${own.letterSpacing}; text-align: start; -webkit-font-smoothing: antialiased; text-size-adjust: 100%;`;
  const named = (rule: string) => /@keyframes\s+([\w-]+)/.exec(rule)?.[1] ?? /@property\s+(--[\w-]+)/.exec(rule)?.[1] ?? "";
  const lifted = [...new Set(css.lifted)].filter((r) => { const n = named(r); return n && new RegExp(`(?<![\\w-])${n.replace(/[-]/g, "\\-")}(?![\\w-])`).test(css.body + vars); });
  const sheet = `/* ${o.title.replace(/\*\//g, "")} — styles for ${component}. Everything is inside .${slug}, so it does not touch the rest of your project. */
${lifted.join("\n")}
.${slug} {
  display: block;
  & > .kumi-root { ${base} }
  /* a host rule on a bare tag (h1 { color: … }) stops here; the page's own rules below are more specific and still apply */
  & :where(h1, h2, h3, h4, h5, h6, p, a, ul, ol, li, dl, dt, dd, blockquote, figure, figcaption, label, table, th, td, summary) { color: inherit; font-family: inherit; }
${css.body.replace(/^/gm, "  ")}
  /* the look chosen for this page (it was set on the element itself, so it comes last and wins) */
  & > .kumi-root.kumi-root { ${vars} }
}
`;
  const body = jsx(page, 3);
  const head = `// ${o.title.replace(/[\r\n]+/g, " ")}
// Made with KumiUI (https://github.com/nekonotego/KumiUI). Plain React and CSS: nothing from KumiUI is needed to run it.
${pkgs.length ? `// Typefaces: npm i ${pkgs.join(" ")}\n` : ""}${notes.includes("form") ? "// The form has no destination yet: give it an action or an onSubmit of your own.\n" : ""}${notes.includes("buttons") ? "// Buttons without a link do nothing yet: wire them to what they should do.\n" : ""}${notes.includes("photos-placeholder") ? "// The grey pictures are placeholders: replace each src with your own photo.\n" : ""}`;
  const fn = (inner: string) => `export default function ${component}() {\n  return (\n    <div className="${slug}">\n${inner}${body}    </div>\n  );\n}\n`;
  const tsx = `${head}${imports.join("\n")}${imports.length ? "\n" : ""}import "./${slug}.css";\n\n${fn("")}`;
  const single = `${head}${imports.join("\n")}${imports.length ? "\n" : ""}\nconst css = ${JSON.stringify(sheet)};\n\n${fn("      <style>{css}</style>\n")}`;
  const item = {
    $schema: "https://ui.shadcn.com/schema/registry-item.json", name: slug, type: "registry:block", title: o.title,
    description: `${o.title}: a whole page as one React component and one stylesheet, made with KumiUI. No runtime dependency on KumiUI.`,
    dependencies: pkgs,
    files: [{ path: `kumi/${slug}.tsx`, type: "registry:component", content: tsx }, { path: `kumi/${slug}.css`, type: "registry:component", content: sheet }],
  };
  return { tsx, css: sheet, single, item, fonts: pkgs, notes, component, slug };
}
