/**
 * Frame sheets of a press, for judging the feels side by side without pressing anything.
 *
 *   npx vite scripts/adv --config vite.config.ts --port 5180 &
 *   npx tsx scripts/adv/feel-frames.ts [--only Button,Switch] [--out harness/taste/frames]
 *
 * Also measures how far apart the three feels are while held (mean pixel difference of the held frames, per palette,
 * 0–255): "distinct" in index.json. Under 1 the feels look the same to a person.
 *
 * For each component, one PNG: a row per palette × feel, and in each row the control at rest, held (40 ms, settled),
 * and after letting go (40, 120, 240, 400 ms). Transitions are paused and stepped (document.getAnimations), so the
 * frames are the same every run.
 */
import { chromium, type Page } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import "../../src/packs";
import { demoSpec } from "../../src/views/Gallery";
import { samples } from "../../src/data/samples";
import { encodeShare } from "../../src/lib/share";
import { findChrome } from "../../src/check/page/node";
import { PRESSABLE } from "./pressable";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const BASE = arg("--base") ?? "http://localhost:5180/lab.html";
const OUT = arg("--out") ?? "harness/taste/frames";
const PALETTES = ["ledger", "lib-moss-sand", "nightdesk"];
const FEELS = ["quiet", "crisp", "springy"] as const;
const PARTS = arg("--only")?.split(",") ?? ["Button", "Switch", "ChoiceGroup", "Quantity"];
const FRAMES: [string, "down" | "up", number][] = [["rest", "down", -1], ["held 40ms", "down", 40], ["held", "down", 1000], ["+40ms", "up", 40], ["+120ms", "up", 120], ["+240ms", "up", 240], ["+400ms", "up", 400]];

/** pause every running transition and set it to t ms (or to its end) */
async function step(page: Page, t: number) {
  await page.evaluate((t) => { document.querySelectorAll(".pg-preview *").forEach((e) => getComputedStyle(e).transform); for (const a of document.getAnimations()) { a.pause(); a.currentTime = Math.min(t, Number(a.effect?.getComputedTiming().endTime ?? t)); } }, t);
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2 });
  await page.goto(BASE);
  let n = 0;
  const index: Record<string, string[]> = {};
  const distinct: Record<string, Record<string, number>> = {};
  for (const type of PARTS) {
    const rows: string[] = [];
    const held: Record<string, string[]> = {};
    for (const pal of PALETTES) for (const feel of FEELS) {
      const code = await encodeShare({ spec: demoSpec(type, samples as any), intent: type, palette: null, title: type });
      await page.evaluate((h) => { document.body.dataset.ready = "0"; location.hash = h; }, `${code}&pal=${pal}&sur=app&feel=${feel}&n=${++n}`);
      await page.waitForFunction(() => document.body.dataset.ready === "1");
      await page.waitForTimeout(500);
      const box = await page.evaluate((sel) => {
        // the main action if there is one (a filled button), else the first control
        const e = (document.querySelector(".pg-preview .k-btn.primary, .pg-preview [data-slot=button][data-variant=default]") ?? document.querySelector(`.pg-preview ${sel.split(", ").join(", .pg-preview ")}`)) as HTMLElement | null;
        if (!e) return null;
        e.scrollIntoView({ block: "center" });
        const r = e.getBoundingClientRect();
        // the frame shows the whole component (a label, a number) around the control, cut at 420px wide
        const c = (document.querySelector(".pg-preview > span > *") as HTMLElement | null)?.getBoundingClientRect() ?? r;
        const left = Math.max(0, Math.min(r.left - 16, c.left - 8)), top = Math.max(0, Math.min(r.top - 12, c.top - 8));
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, clip: { x: left, y: top, width: Math.min(Math.max(r.right + 16, c.right + 8) - left, 420), height: Math.min(Math.max(r.bottom + 12, c.bottom + 8) - top, 200) }, ctl: { x: Math.max(0, r.left - 4), y: Math.max(0, r.top - 4), width: r.width + 8, height: r.height + 8 } };
      }, PRESSABLE);
      if (!box) break;
      const cells: string[] = [];
      await page.mouse.move(box.x, box.y);
      await page.waitForTimeout(400);
      for (const [label, phase, t] of FRAMES) {
        if (phase === "down" && t === -1) { /* rest, pointer over it */ }
        else if (phase === "down" && label === "held 40ms") { await page.mouse.down(); await step(page, t); }
        else if (phase === "down") { await step(page, t); }
        else if (label === "+40ms") { await page.mouse.up(); await step(page, t); }
        else await step(page, t);
        const f = `/tmp/feel-${type}-${pal}-${feel}-${cells.length}.png`;
        await page.screenshot({ path: f, clip: box.clip });
        cells.push(f);
        // the control alone while held: what "distinct" compares (a 1px sink is lost in a whole card)
        if (label === "held") await page.screenshot({ path: f.replace(/\.png$/, "-ctl.png"), clip: box.ctl });
      }
      (held[pal] ??= []).push(cells[2].replace(/\.png$/, "-ctl.png"));
      // a row: the cells side by side, with the palette and feel written on the left
      const row = `/tmp/feel-row-${type}-${pal}-${feel}.png`;
      execFileSync("python3", ["-I", "-c", ROW, row, `${pal} / ${feel}`, ...cells]);
      rows.push(row);
      await page.mouse.move(2, 2);
    }
    if (!rows.length) { process.stdout.write(`${type}（没有可按的控件） `); continue; }
    const sheet = `${OUT}/${type}.png`;
    execFileSync("python3", ["-I", "-c", SHEET, sheet, FRAMES.map((f) => f[0]).join("|"), ...rows]);
    distinct[type] = Object.fromEntries(PALETTES.map((pal) => [pal, Number(execFileSync("python3", ["-I", "-c", DIFF, ...held[pal]], { encoding: "utf8" }).trim())]));
    index[type] = rows.map((r) => r.replace(/^.*feel-row-[^-]+-/, "").replace(/\.png$/, ""));
    process.stdout.write(`${type} `);
  }
  writeFileSync(`${OUT}/index.json`, JSON.stringify({ frames: FRAMES.map((f) => f[0]), rows: index, distinct }, null, 1));
  await browser.close();
  console.log(`\n→ ${OUT}`);
}

const ROW = `
import sys
from PIL import Image, ImageDraw
out, label, *cells = sys.argv[1:]
ims = [Image.open(c).convert("RGB") for c in cells]
h = max(i.height for i in ims); w = sum(i.width for i in ims) + 8 * (len(ims) - 1)
lab = 300
row = Image.new("RGB", (lab + w, h), "white")
ImageDraw.Draw(row).text((12, h // 2 - 12), label, fill="black", font_size=26)
x = lab
for i in ims:
    row.paste(i, (x, 0)); x += i.width + 8
row.save(out)
`;
/** the smallest difference between any two of the three held frames (grey levels, mean over the pixels) */
const DIFF = `
import sys
from PIL import Image, ImageChops, ImageStat
ims = [Image.open(p).convert("L") for p in sys.argv[1:]]
w = min(i.width for i in ims); h = min(i.height for i in ims)
ims = [i.crop((0, 0, w, h)) for i in ims]
d = [ImageStat.Stat(ImageChops.difference(ims[a], ims[b])).mean[0] for a in range(3) for b in range(a + 1, 3)]
print(round(min(d), 2))
`;
const SHEET = `
import sys
from PIL import Image, ImageDraw
out, heads, *rows = sys.argv[1:]
ims = [Image.open(r) for r in rows]
w = max(i.width for i in ims); top = 56
sheet = Image.new("RGB", (w, top + sum(i.height + 12 for i in ims)), "white")
d = ImageDraw.Draw(sheet)
cw = (ims[0].width - 300) / len(heads.split("|"))
for k, h in enumerate(heads.split("|")):
    d.text((300 + k * cw + 8, 14), h, fill="black", font_size=24)
y = top
for i in ims:
    sheet.paste(i, (0, y)); y += i.height + 12
sheet.save(out)
`;
main().catch((e) => { console.error(e); process.exit(2); });
