// node scripts/bundle.mjs <folder with page.html> <out.html>: every font and picture beside the page goes into the one file.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error("usage: node scripts/bundle.mjs <folder with page.html> <out.html>"); process.exit(2); }
const type = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", avif: "image/avif", svg: "image/svg+xml", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf" };
const inside = new Set(), missing = new Set();
// a name in quotes, in url(...) or in a srcset list; addresses with a colon (https:, data:) are not files beside the page
const html = readFileSync(`${dir}/page.html`, "utf8").replace(new RegExp(`(?<=["'(,]\\s*)[^\\s"'(),:<>][^"'(),:<>\\n]*?\\.(${Object.keys(type).join("|")})([?#][^"'()\\s,]*)?(?=["'),\\s])`, "gi"), (name, ext, tail = "") => {
  const file = `${dir}/${decodeURIComponent(name.slice(0, name.length - tail.length))}`;
  if (!existsSync(file)) { missing.add(name); return name; }
  inside.add(name); return `data:${type[ext.toLowerCase()]};base64,${readFileSync(file).toString("base64")}${tail.match(/#.*/)?.[0] ?? ""}`;
});
writeFileSync(out, html);
// scripts, styles, films and the like are not packed: say so instead of handing over a page that needs them
for (const m of html.matchAll(/(?:\bsrc|\bposter|<link[^>]*\bhref)\s*=\s*["'](?!data:|https?:|#|\/\/)([^"']+)["']/gi)) missing.add(m[1]);
for (const m of html.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) for (const c of m[1].split(/,\s+|,(?!.*;base64)/)) if (/^[^\s:]+\.\w+/.test(c.trim())) missing.add(c.trim().split(/\s/)[0]);
for (const m of html.matchAll(/url\(\s*["']?(?!\s|data:|https?:|#|\/\/)([^"')]+)/gi)) missing.add(m[1]);
console.log(`${out}: ${Math.round(html.length / 1024)} KB, ${inside.size} files inside`);
if (missing.size) { console.error(`not inside, so the page still needs them: ${[...missing].join(", ")}`); process.exit(1); }
