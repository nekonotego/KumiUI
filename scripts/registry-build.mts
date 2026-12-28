/**
 * The example sites as templates a developer can take with one command (the shadcn registry format):
 *   npx tsx scripts/registry-build.mts        (needs the built app on :4173)
 * writes public/r/<name>.json for each example on the home page, and public/r/registry.json listing them.
 * Each is the page as drawn, turned into one React component and one stylesheet by src/lib/exportReact.ts; the
 * example photos are replaced by labelled boxes (the photos are for our own pages only).
 * Install one:  npx shadcn@latest add https://raw.githubusercontent.com/nekonotego/KumiUI/main/public/r/<name>.json
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { findChrome } from "../src/check/page/node";

const out = new URL("../public/r/", import.meta.url).pathname;
const lib = (await build({ entryPoints: ["src/lib/exportReact.ts"], bundle: true, format: "iife", globalName: "KumiReact", write: false, target: "es2022" })).outputFiles[0].text;
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const items: Record<string, unknown>[] = [];
try {
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  for (let i = 0; i < 12; i++) {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" })).newPage();
    await p.goto("http://localhost:4173/?lang=en"); await p.waitForTimeout(2200);
    if (i >= (await p.locator(".start-wall .start-wall-cap button").count())) { await p.close(); break; }
    const label = await p.locator(".start-wall .start-wall-cap button").nth(i).innerText();
    const name = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    await p.locator(".start-wall .start-wall-cap button").nth(i).click(); await p.waitForTimeout(3000);
    // a website is something to take away as markup; a working tool (tables, filters) is not, and is left out
    if (!(await p.locator(".pg-preview .k-site").count())) { console.log(`${name.padEnd(22)} left out: not a website`); await p.close(); continue; }
    await p.addScriptTag({ content: lib });
    const r = await p.evaluate(async ([name, title]) => {
      const root = document.querySelector<HTMLElement>(".pg-preview")!;
      const x = await (window as never as { KumiReact: { exportReact: (r: HTMLElement, o: object) => Promise<{ item: Record<string, unknown>; notes: string[]; fonts: string[] }> } }).KumiReact.exportReact(root, { name, title, photos: "placeholder", photoLabel: "Your photo" });
      return { item: x.item, notes: x.notes, fonts: x.fonts, brand: root.querySelector("h1")?.textContent?.trim() ?? "" };
    }, [name, `${label} website (example)`] as const);
    const files = r.item.files as { path: string; content: string }[];
    writeFileSync(out + r.item.name + ".json", JSON.stringify(r.item, null, 2) + "\n");
    items.push({ name: r.item.name, type: r.item.type, title: r.item.title, description: r.item.description, dependencies: r.item.dependencies, files: files.map((f) => ({ path: f.path, type: "registry:component" })) });
    console.log(`${String(r.item.name).padEnd(22)} tsx ${Math.round(files[0].content.length / 1024)} KB  css ${Math.round(files[1].content.length / 1024)} KB  fonts ${r.fonts.join(", ") || "system"}  notes ${r.notes.join(",")}`);
    await p.close();
  }
  writeFileSync(out + "registry.json", JSON.stringify({ $schema: "https://ui.shadcn.com/schema/registry.json", name: "kumiui", homepage: "https://github.com/nekonotego/KumiUI", items }, null, 2) + "\n");
} finally { await b.close(); }
