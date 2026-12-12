// Bundles scripts/cli/kumiui.ts into cli/kumiui.mjs with a minimal package.json (deps: playwright-core, axe-core only).
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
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
  } }],
});
// last line of defence: refuse to finish if anything from the paid pack slipped in
const out = readFileSync("cli/kumiui.mjs", "utf8");
for (const mark of ["packs/pro", "registerPack({\n  id: \"pro\"", "KUMI_PRO_KEY", "ProMark"]) {
  if (out.includes(mark)) { rmSync("cli", { recursive: true, force: true }); throw new Error(`CLI bundle contains private code (${mark}); not built`); }
}
const dep = (n) => root.dependencies?.[n] ?? root.devDependencies?.[n];
writeFileSync("cli/package.json", JSON.stringify({
  name: "kumiui", version, description: "Check a rendered web page before it ships: accessibility, phone layout, AI-made look, shop info and Japanese ad/price rules. CLI + MCP server.",
  type: "module", bin: { kumiui: "kumiui.mjs" }, license: "MIT", engines: { node: ">=20" },
  repository: { type: "git", url: "https://github.com/nekonotego/KumiUI" },
  dependencies: { "playwright-core": dep("playwright-core"), "axe-core": dep("axe-core") },
}, null, 2) + "\n");
copyFileSync("LICENSE", "cli/LICENSE");
writeFileSync("cli/README.md", `# kumiui (CLI)\n\nBuilt from https://github.com/nekonotego/KumiUI — do not edit here.\n\n\`\`\`bash\nnpx -y github:nekonotego/KumiUI#cli check page.html --prompt\nnpx -y github:nekonotego/KumiUI#cli mcp\n\`\`\`\n\nSee docs/给AI-agent用.md in the main repo.\n`);
console.log("cli/ built", version);
