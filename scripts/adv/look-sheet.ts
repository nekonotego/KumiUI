/**
 * A component's layouts side by side, for judging which one should be its default.
 *
 *   npx vite scripts/adv --config vite.config.ts --port 5180 &
 *   npx tsx scripts/adv/look-sheet.ts --only ProductCard [--out harness/forge/ProductCard]
 *
 * For each value of the component's `look` prop × three palettes: the component at rest, and again after its first
 * control was pressed (what the feedback looks like). One PNG per component: <out>/<Component>-looks.png.
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import "../../src/packs";
import { defs } from "../../src/catalog/defs";
import { demoSpec } from "../../src/views/Gallery";
import { samples } from "../../src/data/samples";
import { encodeShare } from "../../src/lib/share";
import { findChrome } from "../../src/check/page/node";
import { PRESSABLE } from "./pressable";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const BASE = arg("--base") ?? "http://localhost:5180/lab.html";
const ONLY = (arg("--only") ?? "").split(",").filter(Boolean);
const PALETTES = ["ledger", "lib-moss-sand", "nightdesk"];

/** the values of a zod enum, through optional / nullable wrappers */
export function looks(type: string): string[] {
  let z: any = (defs[type]?.props as any)?.shape?.look;
  for (let i = 0; z && i < 4 && !z.options; i++) z = z._def?.innerType ?? z.unwrap?.();
  return Array.isArray(z?.options) ? z.options : [];
}

async function main() {
  const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(BASE);
  let n = 0;
  for (const type of ONLY) {
    const out = arg("--out") ?? `harness/forge/${type}`;
    mkdirSync(out, { recursive: true });
    const rows: string[] = [];
    for (const look of looks(type).length ? looks(type) : [""]) for (const pal of PALETTES) {
      const spec = demoSpec(type, samples as any);
      if (look) (spec.elements.demo.props as any).look = look;
      const code = await encodeShare({ spec, intent: type, palette: null, title: type });
      await page.evaluate((h) => { document.body.dataset.ready = "0"; location.hash = h; }, `${code}&pal=${pal}&sur=app&n=${++n}`);
      await page.waitForFunction(() => document.body.dataset.ready === "1");
      await page.waitForTimeout(700);
      const box = async () => page.evaluate(() => {
        const r = (document.querySelector(".pg-preview > span > *") as HTMLElement).getBoundingClientRect();
        return { x: Math.max(0, r.left - 12), y: Math.max(0, r.top - 12), width: Math.min(r.width + 24, 1260), height: Math.min(r.height + 24, 640) };
      });
      const a = `/tmp/look-${type}-${look}-${pal}-a.png`, b = `/tmp/look-${type}-${look}-${pal}-b.png`;
      await page.screenshot({ path: a, clip: await box() });
      // the main action if there is one (a filled button), else a choice not yet picked, else the first control
      const main = page.locator(".pg-preview .k-btn.primary, .pg-preview [data-slot=button][data-variant=default]").first();
      const off = page.locator(".pg-preview [aria-pressed=false]").first();
      const target = (await main.count()) ? main : (await off.count()) ? off : page.locator(`.pg-preview ${PRESSABLE.split(", ").join(", .pg-preview ")}`).first();
      if (await target.count()) { await target.click({ timeout: 2000 }).catch(() => {}); await page.mouse.move(2, 2); await page.waitForTimeout(700); }
      await page.screenshot({ path: b, clip: await box() });
      const row = `/tmp/look-row-${type}-${look}-${pal}.png`;
      execFileSync("python3", ["-I", "-c", ROW, row, `${look || "—"} / ${pal}`, a, b]);
      rows.push(row);
    }
    execFileSync("python3", ["-I", "-c", SHEET, `${out}/${type}-looks.png`, ...rows]);
    process.stdout.write(`${type} `);
  }
  await browser.close();
  console.log("");
}

const ROW = `
import sys
from PIL import Image, ImageDraw
out, label, a, b = sys.argv[1:]
A, B = Image.open(a).convert("RGB"), Image.open(b).convert("RGB")
h = max(A.height, B.height); lab = 260
row = Image.new("RGB", (lab + A.width + 16 + B.width, h), "white")
ImageDraw.Draw(row).text((12, 12), label, fill="black", font_size=20)
row.paste(A, (lab, 0)); row.paste(B, (lab + A.width + 16, 0))
row.save(out)
`;
const SHEET = `
import sys
from PIL import Image, ImageDraw
out, *rows = sys.argv[1:]
ims = [Image.open(r) for r in rows]
w = max(i.width for i in ims); top = 44
s = Image.new("RGB", (w, top + sum(i.height + 16 for i in ims)), "white")
d = ImageDraw.Draw(s); d.text((260, 12), "rest   |   after pressing its first control", fill="black", font_size=20)
y = top
for i in ims:
    s.paste(i, (0, y)); y += i.height + 16
s.save(out)
`;
main().catch((e) => { console.error(e); process.exit(2); });
