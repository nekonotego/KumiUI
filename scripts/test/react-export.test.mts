/**
 * The page as React code (src/lib/exportReact.ts), judged where it will live: inside somebody else's project.
 * For each website example on the home page: export it, type-check the file, bundle it into a small foreign app whose
 * own stylesheet resets and restyles bare tags, open that app, and compare every element with the original page,
 * property by property, at desktop and phone width. Also: the foreign app's own styles must be left alone.
 * npm run test:react (needs the built app on :4173). The committed templates in public/r/ are checked for shape.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { findChrome } from "../../src/check/page/node";

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) failed++; };
const dir = join(process.cwd(), "node_modules/.cache/kumi-react-test"); // inside the project, so `react` and the font packages resolve
rmSync(dir, { recursive: true, force: true }); mkdirSync(join(dir, "kumi"), { recursive: true });

const PROPS = ["display", "color", "backgroundColor", "fontSize", "fontWeight", "fontFamily", "lineHeight", "marginTop", "marginBottom", "paddingTop", "paddingLeft", "borderTopWidth", "listStyleType", "textDecorationLine", "width", "height"];
const grab = (sel: string) => `(() => { const r = document.querySelector(${JSON.stringify(sel)}); return [...r.querySelectorAll("*")].filter((e) => (!e.closest("svg") || e.tagName === "svg") && !(e.tagName === "BUTTON" && e.children.length === 1 && e.firstElementChild.tagName === "IMG")).map((e) => { const c = getComputedStyle(e); return [e.tagName + "." + String(e.className?.baseVal ?? e.className).split(" ")[0], ${JSON.stringify(PROPS)}.map((p) => c[p])]; }); })()`;
// the host: a reset like the common ones, plus rules on bare tags that a careless stylesheet would have
const HOST_CSS = `*,::before,::after{box-sizing:border-box;border:0 solid}html{line-height:1.5;font-family:Georgia,serif}body{margin:0;background:#fffbe6;color:#333;line-height:2;letter-spacing:.05em;text-align:center}
h1,h2,h3{font-size:inherit;font-weight:inherit;margin:0;color:red;font-family:"Courier New",monospace}p{margin:0;color:purple}a{color:green}ul,ol{list-style:none;margin:0;padding:0}li{color:teal}label{color:orange}img{display:block;max-width:100%}button{font:inherit;background:transparent}
.host-own{border:3px solid blue}`;

const lib = (await build({ entryPoints: ["src/lib/exportReact.ts"], bundle: true, format: "iife", globalName: "KumiReact", write: false, target: "es2022" })).outputFiles[0].text;
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox", "--allow-file-access-from-files"] });
try {
  const names: string[] = []; const walls: number[] = [], photos: [boolean, boolean][] = [];
  const first = await (await b.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" })).newPage();
  await first.goto("http://localhost:4173/?lang=en"); await first.waitForTimeout(2200);
  const count = await first.locator(".start-wall .start-wall-cap button").count();
  for (let i = 0; i < count; i++) {
    await first.goto("http://localhost:4173/?lang=en"); await first.waitForTimeout(1500);
    await first.locator(".start-wall .start-wall-cap button").nth(i).click(); await first.waitForTimeout(2500);
    if (!(await first.locator(".pg-preview .k-site").count())) continue;
    await first.addScriptTag({ content: lib });
    const r = await first.evaluate(async (n) => { const x = await (window as never as { KumiReact: { exportReact: (r: HTMLElement, o: object) => Promise<{ tsx: string; css: string; single: string; slug: string; item: { name: string; type: string; files: { path: string; type: string; content: string }[] } }> } }).KumiReact.exportReact(document.querySelector<HTMLElement>(".pg-preview")!, { name: "t" + n, title: "Example " + n, photos: "placeholder" }); return x; }, i);
    writeFileSync(join(dir, "kumi", r.slug + ".tsx"), r.tsx); writeFileSync(join(dir, "kumi", r.slug + ".css"), r.css); writeFileSync(join(dir, "kumi", r.slug + "-single.tsx"), r.single);
    names.push(r.slug); walls.push(i); photos.push([/\/demo\/|data:image\/(?:webp|jpeg|png)/.test(r.tsx), /data:image\/svg\+xml/.test(r.tsx)]);
    if (names.length === 1) {
      ok(!/from ["'](?!@fontsource|\.\/)/.test(r.tsx) && !/kumiui["']/.test(r.tsx), "the component imports only its stylesheet and open font packages, nothing from KumiUI");
      ok(!/\son[A-Z]\w+=/.test(r.tsx) && !/use client|useState|useEffect/.test(r.tsx), "no handlers and no hooks: it renders on a server as it is");
      ok(r.css.includes(`.${r.slug} {`) && !/^\s*(?:html|body|:root)\b/m.test(r.css.replace(/\/\*[\s\S]*?\*\//g, "")), "the stylesheet lives inside one class and has no rule on html, body or :root");
      ok(r.item.name === r.slug && r.item.type === "registry:block" && r.item.files.length === 2 && r.item.files.every((f) => f.content.length > 500), "it also comes as a registry item carrying both files");
    }
  }
  await first.close();
  ok(photos.every(([real]) => !real) && photos.filter(([, grey]) => grey).length >= 4, `no example photo is in any of them: each is a labelled grey placeholder (${photos.filter(([, grey]) => grey).length} with pictures)`);
  ok(names.length >= 4, `${names.length} website examples exported`);

  // type-check what a developer would get
  writeFileSync(join(dir, "main.tsx"), `import { createRoot } from "react-dom/client";\nimport "./host.css";\n${names.map((n, i) => `import P${i} from "./kumi/${n}";\nimport S${i} from "./kumi/${n}-single";`).join("\n")}\nconst pages = [${names.map((_, i) => `P${i}, S${i}`).join(", ")}];\nconst Page = pages[Number(new URLSearchParams(location.search).get("p") ?? 0)];\ncreateRoot(document.getElementById("root")!).render(<><h1 className="host-own">Host heading</h1><p className="host-p">host text <a href="#x" className="host-link">host link</a></p><Page /></>);\n`);
  writeFileSync(join(dir, "host.css"), HOST_CSS); writeFileSync(join(dir, "css.d.ts"), 'declare module "*.css";\ndeclare module "@fontsource/*";\ndeclare module "@fontsource-variable/*";\n');
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, skipLibCheck: true, noEmit: true, lib: ["ES2022", "DOM"] }, include: ["./**/*.tsx", "./css.d.ts"] }));
  let tsc = ""; try { execFileSync("npx", ["tsc", "-p", dir], { encoding: "utf8" }); } catch (e) { tsc = String((e as { stdout?: string }).stdout ?? e).slice(0, 600); }
  ok(tsc === "", `the exported components pass a strict type check${tsc ? ": " + tsc : ""}`);
  await build({ entryPoints: [join(dir, "main.tsx")], bundle: true, outdir: join(dir, "out"), format: "esm", jsx: "automatic", loader: { ".woff2": "file", ".woff": "file" }, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "silent" });
  writeFileSync(join(dir, "out", "index.html"), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./main.css"></head><body><div id="root"></div><script type="module" src="./main.js"></script></body></html>');
  const hostUrl = pathToFileURL(join(dir, "out", "index.html")).href;

  for (const w of [1280, 390]) {
    let diffs = 0, mismatched = 0; const ex: string[] = []; const errs: string[] = []; let hostOk = true, sideways = false, singleDiffs = 0;
    for (let k = 0; k < names.length; k++) {
      const ctx = await b.newContext({ viewport: { width: w, height: 900 }, locale: "en-US" });
      const a = await ctx.newPage(); await a.goto("http://localhost:4173/?lang=en"); await a.waitForTimeout(1800); await a.locator(".start-wall .start-wall-cap button").nth(walls[k]).click(); await a.waitForTimeout(2500);
      await a.mouse.move(0, 0); await a.waitForTimeout(300); // the pointer rests where the opening click was: a link under it would show its hover look
      const A = (await a.evaluate(grab(".pg-preview"))) as [string, string[]][];
      for (const variant of [0, 1]) { // 0: component + stylesheet, 1: the single file with its styles inside
        const h = await ctx.newPage(); h.on("pageerror", (e) => errs.push(e.message.slice(0, 120)));
        await h.goto(`${hostUrl}?p=${k * 2 + variant}`); await h.waitForTimeout(1500);
        const H = (await h.evaluate(grab(".kumi-root"))) as [string, string[]][];
        if (A.length !== H.length) { mismatched++; continue; }
        A.forEach(([tag, vals], i) => vals.forEach((v, p) => { if (v !== H[i][1][p] && !(/height|width/.test(PROPS[p]) && Math.abs(parseFloat(v) - parseFloat(H[i][1][p])) < 1.5)) { if (variant) singleDiffs++; else diffs++; if (!variant && ex.length < 5) ex.push(`${names[k]} ${tag} ${PROPS[p]}: ${v} → ${H[i][1][p]}`); } }));
        const own = await h.evaluate(() => ({ h1: getComputedStyle(document.querySelector(".host-own")!).color, hf: getComputedStyle(document.querySelector(".host-own")!).fontFamily, p: getComputedStyle(document.querySelector(".host-p")!).color, a: getComputedStyle(document.querySelector(".host-link")!).color, bg: getComputedStyle(document.body).backgroundColor, lh: getComputedStyle(document.body).lineHeight, side: document.documentElement.scrollWidth > innerWidth + 1 }));
        if (own.h1 !== "rgb(255, 0, 0)" || !own.hf.includes("Courier") || own.p !== "rgb(128, 0, 128)" || own.a !== "rgb(0, 128, 0)" || own.bg !== "rgb(255, 251, 230)") hostOk = false;
        if (own.side) sideways = true;
        await h.close();
      }
      await ctx.close();
    }
    ok(mismatched === 0 && diffs === 0, `${w}px: inside a foreign project every element of the ${names.length} pages looks as it did (${PROPS.length} properties each; ${diffs} differences${ex.length ? ": " + ex.join(" | ") : ""})`);
    ok(singleDiffs === 0, `${w}px: the single-file form looks the same (${singleDiffs} differences)`);
    ok(hostOk, `${w}px: the foreign project's own heading, text, link and background are untouched`);
    ok(!sideways && errs.length === 0, `${w}px: no sideways scroll and no script error${errs.length ? ": " + errs[0] : ""}`);
  }
} finally { await b.close(); }

// the templates committed for one-command install
const reg = "public/r/"; const list = JSON.parse(readFileSync(reg + "registry.json", "utf8")) as { items: { name: string }[] };
const files = readdirSync(reg).filter((f) => f !== "registry.json");
ok(list.items.length >= 4 && list.items.every((i) => files.includes(i.name + ".json")), `public/r lists ${list.items.length} templates and has a file for each`);
ok(files.every((f) => { const j = JSON.parse(readFileSync(reg + f, "utf8")); return j.$schema === "https://ui.shadcn.com/schema/registry-item.json" && j.type === "registry:block" && j.files.length === 2 && j.files.every((x: { path: string; type: string; content: string }) => x.path.startsWith("kumi/") && x.type === "registry:component" && x.content.length > 500) && !/\/demo\/|data:image\/(?:webp|jpeg|png)/.test(JSON.stringify(j)); }), "each template has the registry item shape, both files, and no example photo");
if (failed) { console.log(`\n✗ ${failed} failed`); process.exit(1); }
console.log("\nreact export: all passed");
