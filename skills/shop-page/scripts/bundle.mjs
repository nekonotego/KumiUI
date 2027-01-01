// node scripts/bundle.mjs <folder with page.html> <out.html>: every font and picture beside the page goes into the one file.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error("usage: node scripts/bundle.mjs <folder with page.html> <out.html>"); process.exit(2); }
const type = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", avif: "image/avif", svg: "image/svg+xml", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf" };
const inside = new Set(), missing = new Set();
// The names that can go in: one of these endings, maybe followed by ?… or #…, and a file that is there
const fileName = `[^\\s"'(),:<>][^"'(),:<>\\n]*?\\.(${Object.keys(type).join("|")})([?#][^"'()\\s,]*)?`;
const beside = (url, tail) => `${dir}/${decodeURIComponent(url.slice(0, url.length - tail.length))}`;
const fits = (url) => { const m = url.match(new RegExp(`^${fileName}$`, "i")); return !!m && existsSync(beside(url, m[2] ?? "")); };
// Chromium takes a data: picture as already fetched and shows the largest one on every screen, so the smaller sizes in a
// srcset would only make the one file heavier. Keep the largest if it can go in: if it cannot, the smaller ones are all
// that still shows. Lists with an address elsewhere are left as written.
// Attributes are read one after another, so "srcset=" written inside an alt is text. A width is a whole number above 0.
// Only ASCII spaces separate in HTML (\s and trim() would also take a no-break space), so those are spelled out.
const largest = (tag) => tag.replace(/([^\t\n\f\r "'<>\/=]+)([\t\n\f\r ]*=[\t\n\f\r ]*)(?:(["'])([\s\S]*?)\3|[^\t\n\f\r >]+)/g, (all, name, eq, quote, list) => {
  if (!quote || name.toLowerCase() !== "srcset") return all;
  const c = [...list.matchAll(/[\t\n\f\r ,]*([^\t\n\f\r ]*[^\t\n\f\r ,])([\t\n\f\r ]+[^,]*)?/g)].map(([, url, rest = ""]) => {
    const size = rest.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, "");
    return { url, size, m: (size || "1x").match(/^(0*[1-9]\d*)(w)$|^(\d*\.?\d+)(x)$/)?.filter(Boolean) };
  });
  if (c.length < 2 || c.some((x) => !x.m || x.m[2] !== c[0].m[2] || /:|^\/\//.test(x.url))) return all;
  const top = c.reduce((a, b) => (+b.m[1] > +a.m[1] ? b : a));
  if (!fits(top.url)) return all;
  return `${name}${eq}${quote}${`${top.url} ${top.size}`.trim()}${quote}`;
});
const source = readFileSync(`${dir}/page.html`, "utf8").replace(/<(?:img|source)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi, largest);
// a name in quotes, in url(...) or in a srcset list; addresses with a colon (https:, data:) are not files beside the page
const html = source.replace(new RegExp(`(?<=["'(,]\\s*)${fileName}(?=["'),\\s])`, "gi"), (url, ext, tail = "") => {
  const file = beside(url, tail);
  if (!existsSync(file)) { missing.add(url); return url; }
  inside.add(url); return `data:${type[ext.toLowerCase()]};base64,${readFileSync(file).toString("base64")}${tail.match(/#.*/)?.[0] ?? ""}`;
});
writeFileSync(out, html);
// scripts, styles, films and the like are not packed: say so instead of handing over a page that needs them
for (const m of html.matchAll(/(?:\bsrc|\bposter|<link[^>]*\bhref)\s*=\s*["'](?!data:|https?:|#|\/\/)([^"']+)["']/gi)) missing.add(m[1]);
for (const m of html.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) for (const c of m[1].split(/,\s+|,(?!.*;base64)/)) if (/^[^\s:]+\.\w+/.test(c.trim())) missing.add(c.trim().split(/\s/)[0]);
for (const m of html.matchAll(/url\(\s*["']?(?!\s|data:|https?:|#|\/\/)([^"')]+)/gi)) missing.add(m[1]);
console.log(`${out}: ${Math.round(html.length / 1024)} KB, ${inside.size} files inside`);
if (missing.size) { console.error(`not inside, so the page still needs them: ${[...missing].join(", ")}`); process.exit(1); }
