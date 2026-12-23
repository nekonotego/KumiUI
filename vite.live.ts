import { resolve } from "node:path";
import { build, type Plugin } from "vite";

/**
 * `virtual:kumi-live`: the script a downloaded page carries (src/live/entry.tsx), built into one string, and the
 * list of strings its components say (`keys`: [group, Chinese source]) so the download can bring them in the
 * page's language, and the class names they can draw (`classes`) so the download keeps their style rules. Inside this build src/i18n/ui.ts is replaced by src/live/ui.ts and the sample-data dictionaries
 * by nothing: the page's own content is never translated.
 */
const ID = "virtual:kumi-live", RID = "\0" + ID;
export function kumiLive(): Plugin {
  let made: Promise<string> | null = null;
  return { name: "kumi-live", resolveId: (id) => (id === ID ? RID : null), load: (id) => (id === RID ? (made ??= make()) : null) };
}

async function make(): Promise<string> {
  const root = process.cwd(), ui = resolve(root, "src/i18n/ui"), keys = new Map<string, [string, string]>();
  const swap: Plugin = {
    name: "kumi-live-swap", enforce: "pre",
    resolveId(source, importer) {
      if (!importer || !source.startsWith(".")) return null;
      const to = resolve(importer, "..", source);
      if (to === ui || to === ui + ".ts") return resolve(root, "src/live/ui.ts");
      if (/[\\/]i18n[\\/]ui[\\/]values\.\w+\.json$/.test(to)) return resolve(root, "src/live/empty.json");
      return null;
    },
    transform(code, id) {
      if (!/[\\/](src|packs)[\\/]/.test(id) || !/\.tsx?$/.test(id)) return null;
      const group = code.match(/\btrIn\("(\w+)"\)/)?.[1] ?? "";
      for (const m of code.matchAll(/\b(?:t|tr)\(\s*("(?:[^"\\\n]|\\.)*")/g)) { try { const zh = JSON.parse(m[1]) as string; keys.set(group + "\u0001" + zh, [group, zh]); } catch { /* not a plain string */ } }
      return null;
    },
  };
  const out = await build({
    configFile: false, root, logLevel: "error", plugins: [swap], define: { "process.env.NODE_ENV": '"production"' },
    build: {
      write: false, minify: true, lib: { entry: resolve(root, "src/live/entry.tsx"), formats: ["iife"], name: "KumiLive" },
      // the page renderer's packages do work when merely imported, so a bundler keeps them even when nothing in the
      // script calls them; the parts made live here take plain settings and never read page state
      rollupOptions: { treeshake: { moduleSideEffects: (id: string) => !/node_modules[\\/](@json-render|zod)[\\/]/.test(id) } },
    },
  });
  const chunk = (Array.isArray(out) ? out[0] : (out as { output: { type: string; code?: string }[] })).output.find((o) => o.type === "chunk") as { code: string };
  // the rule in AGENTS.md, kept by the build: this script reaches no network and keeps nothing. A component whose
  // file brings such code along (a form that posts, a saved setting) does not belong in src/live/entry.tsx as it is.
  const reach = chunk.code.match(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|\bimport\s*\(/);
  if (reach) throw new Error(`the script for downloaded pages must not fetch, send or store anything, but it contains "${reach[0]}" (see src/live/entry.tsx)`);
  // every class name the script can draw, read from the built script itself (so only the components really in it):
  // a part shows classes after a press that it did not show when the page was downloaded (an opened picture, a note)
  const classes = [...new Set(chunk.code.match(/\bk-[a-z][a-z0-9-]*/g) ?? [])];
  return `export const code = ${JSON.stringify(chunk.code)};\nexport const keys = ${JSON.stringify([...keys.values()])};\nexport const classes = ${JSON.stringify(classes)};\n`;
}
