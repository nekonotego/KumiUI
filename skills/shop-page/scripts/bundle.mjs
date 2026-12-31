// node scripts/bundle.mjs <folder with page.html> <out.html>: every font and picture beside the page goes into the one file.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const [dir, out] = process.argv.slice(2), type = { webp: "image/webp", woff2: "font/woff2", png: "image/png", jpg: "image/jpeg", svg: "image/svg+xml" };
const inside = [], missing = [];
const html = readFileSync(`${dir}/page.html`, "utf8").replace(/(?<=["'(\s,])(?:\.\/)?[\w./-]+\.(webp|woff2|png|jpg|svg)(?=["')\s])/g, (p, ext) => {
  if (!existsSync(`${dir}/${p}`)) { missing.push(p); return p; }
  inside.push(p); return `data:${type[ext]};base64,${readFileSync(`${dir}/${p}`).toString("base64")}`;
});
writeFileSync(out, html);
console.log(`${out}: ${Math.round(html.length / 1024)} KB, ${new Set(inside).size} files inside`);
if (missing.length) { console.error(`not found, so not inside: ${[...new Set(missing)].join(", ")}`); process.exit(1); }
