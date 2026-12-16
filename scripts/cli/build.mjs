// Bundles scripts/cli/kumiui.ts into cli/kumiui.mjs with a minimal package.json (deps: playwright-core, axe-core only).
import { build } from "esbuild";
import { mkdirSync, readFileSync, readdirSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
const root = JSON.parse(readFileSync("package.json", "utf8"));
const version = process.env.KUMI_CLI_VERSION ?? root.version ?? "0.0.0";
rmSync("cli", { recursive: true, force: true });
mkdirSync("cli", { recursive: true });
await build({
  entryPoints: ["scripts/cli/kumiui.ts"],
  outfile: "cli/kumiui.mjs",
  bundle: true, platform: "node", format: "esm", target: "node20",
  external: ["playwright-core", "axe-core", "chromium-bidi/*"],
  // some bundled CommonJS calls require(); give ESM a real one
  banner: { js: "#!/usr/bin/env node\nimport { createRequire as __kcr } from 'node:module'; const require = __kcr(import.meta.url);" },
  define: { "process.env.KUMI_CLI_VERSION": JSON.stringify(version) },
  jsx: "automatic", loader: { ".css": "empty", ".woff2": "empty", ".svg": "text" },
  logLevel: "warning", legalComments: "none", minify: false,
  // the published CLI never carries the paid pack, whatever checkout it is built from
  plugins: [{ name: "no-pro", setup(b) {
    b.onResolve({ filter: /packs\/pro(\/|$)/ }, () => ({ path: "private-pack-stub", namespace: "no-pro" }));
    b.onLoad({ filter: /.*/, namespace: "no-pro" }, () => ({ contents: "export {};", loader: "js" }));
    // web fonts are for the app in a browser; a command line draws nothing
    b.onResolve({ filter: /^@fontsource(-variable)?\// }, () => ({ path: "font-stub", namespace: "no-pro" }));
  } }],
});
// language files first, so the main file can carry their hashes (a pinned bookmark loads them with integrity checks)
const sri = (buf) => "sha384-" + createHash("sha384").update(buf).digest("base64");
mkdirSync("cli/lang", { recursive: true });
const LANG_SRI = {};
for (const f of readdirSync("src/check/i18n/locales").filter((x) => x.endsWith(".json")).sort()) {
  const code = f.replace(/\.json$/, "");
  const data = JSON.stringify(JSON.parse(readFileSync(`src/check/i18n/locales/${f}`, "utf8")));
  const js = `(self.__kumiLocales=self.__kumiLocales||{})[${JSON.stringify(code)}]=${data};\n`;
  writeFileSync(`cli/lang/${code}.js`, js);
  LANG_SRI[code] = sri(js);
}

// ── the in-page check (bookmarklet): one browser file, axe bundled, probes precompiled (no eval on the page) ──
await build({ entryPoints: ["src/check/page/assets.ts"], outfile: "cli/.assets.tmp.mjs", bundle: true, platform: "node", format: "esm", logLevel: "warning" });
const A = await import(new URL("../../cli/.assets.tmp.mjs", import.meta.url).href);
rmSync("cli/.assets.tmp.mjs");
const probes = Object.values(A).filter((v) => typeof v === "string" && /^\s*(\(|async\s*\()/.test(v));
const probeModule = `export const FNS = [\n${probes.map((src) => `  [${JSON.stringify(src)}, ${src}]`).join(",\n")}\n];\n`;
await build({
  entryPoints: ["src/check/page/bookmarklet.ts"],
  outfile: "cli/kumi-check.js",
  bundle: true, platform: "browser", format: "iife", target: ["chrome110", "safari16", "firefox115"],
  minify: true, legalComments: "none", logLevel: "warning",
  define: { "process.env.NODE_ENV": '"production"', __KUMI_LANG_SRI__: JSON.stringify(LANG_SRI) },
  plugins: [{ name: "kumi-probes", setup(b) {
    b.onResolve({ filter: /^kumi-probes$/ }, () => ({ path: "kumi-probes", namespace: "kumi-probes" }));
    b.onLoad({ filter: /.*/, namespace: "kumi-probes" }, () => ({ contents: probeModule, loader: "js" }));
    // node-only modules the shared checker never reaches in the browser
    b.onResolve({ filter: /^node:/ }, (a) => ({ path: a.path, namespace: "empty" }));
    // report languages beyond zh / en / ja are separate files (cli/lang/<code>.js), loaded when the reader needs one
    b.onResolve({ filter: /^\.\/locales$/ }, (a) => a.importer.includes("i18n") ? { path: "locales", namespace: "no-locales" } : undefined);
    b.onLoad({ filter: /.*/, namespace: "no-locales" }, () => ({ contents: "export const LOCALES = {};", loader: "js" }));
    // the app's own dictionaries (generator, editor, gallery) are not used by the page check: keep them out of the bookmarklet
    b.onResolve({ filter: /\/ui\/[a-z]+\.(en|ja)\.json$/ }, (a) => a.importer.includes("i18n") ? { path: a.path, namespace: "no-ui-dict" } : undefined);
    b.onLoad({ filter: /.*/, namespace: "no-ui-dict" }, () => ({ contents: "{}", loader: "json" }));
    b.onLoad({ filter: /.*/, namespace: "empty" }, () => ({ contents: "export default {};", loader: "js" }));
  } }],
});


// last line of defence: refuse to finish if anything from the paid pack slipped in
const out = readFileSync("cli/kumiui.mjs", "utf8") + readFileSync("cli/kumi-check.js", "utf8");
for (const mark of ["packs/pro", "registerPack({\n  id: \"pro\"", "KUMI_PRO_KEY", "ProMark"]) {
  if (out.includes(mark)) { rmSync("cli", { recursive: true, force: true }); throw new Error(`CLI bundle contains private code (${mark}); not built`); }
}
// a content-addressed name for this build: CI tags the cli commit "bm-<hash>", so a bookmark can point at exactly
// this file (jsDelivr serves tags unchanged) and check it with integrity="…"; old bookmarks keep following the branch
{
  const main = readFileSync("cli/kumi-check.js");
  const tag = "bm-" + createHash("sha256").update(main).update(JSON.stringify(LANG_SRI)).digest("hex").slice(0, 12);
  writeFileSync("cli/pin.json", JSON.stringify({ tag, src: `https://cdn.jsdelivr.net/gh/nekonotego/KumiUI@${tag}/kumi-check.js`, integrity: sri(main), lang: LANG_SRI }, null, 1) + "\n");
}
const dep = (n) => root.dependencies?.[n] ?? root.devDependencies?.[n];
writeFileSync("cli/package.json", JSON.stringify({
  name: "kumiui", version, description: "Check a rendered web page before it ships: accessibility, phone layout, AI-made look, shop info and Japanese ad/price rules. CLI + MCP server.",
  type: "module", bin: { kumiui: "kumiui.mjs" }, license: "MIT", engines: { node: ">=20" },
  repository: { type: "git", url: "https://github.com/nekonotego/KumiUI" },
  dependencies: { "playwright-core": dep("playwright-core"), "axe-core": dep("axe-core") },
}, null, 2) + "\n");
copyFileSync("LICENSE", "cli/LICENSE");
writeFileSync("cli/README.md", `# kumiui (CLI + bookmarklet)\n\nBuilt from https://github.com/nekonotego/KumiUI — do not edit here.\n\n\`\`\`bash\nnpx -y github:nekonotego/KumiUI#cli check page.html --prompt\nnpx -y github:nekonotego/KumiUI#cli mcp\n\`\`\`\n\nSee docs/给AI-agent用.md in the main repo.\n`);
console.log("cli/ built", version, `bookmarklet ${(readFileSync("cli/kumi-check.js").length / 1024).toFixed(0)} KB, ${probes.length} probes`);
