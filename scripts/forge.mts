/**
 * The component forge: every gate for one component (or a few), in one command, and a review page to judge it on.
 *
 *   npm run forge -- Quantity[,Rating]
 *
 * Gates, in order (each one an existing check, narrowed to these components):
 *   types · design tokens · hostile data at 1440 and 390 px (attack) · hover / focus (states) · press (press) ·
 *   the page check (AI look, incoherence, a11y) on the component alone in three palettes · press frames
 * Writes harness/forge/<Component>/ (each gate's JSON, the frame sheet, review.html) and exits 1 when a gate fails.
 * "Distinct" is how far apart the three feels look while held: under 1 they look the same (a note, not a failure:
 * a switch, say, answers with a halo the same way in every feel).
 * Starts the component bench on :5180 when nothing answers there, and stops it afterwards.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import "../src/packs";
import { defs } from "../src/catalog/defs";
import { demoSpec } from "../src/views/Gallery";
import { samples } from "../src/data/samples";
import { encodeShare } from "../src/lib/share";
import { checkPage, launch } from "../src/check/page/node";

const names = (process.argv[2] ?? "").split(",").filter(Boolean);
if (!names.length || names.some((n) => !defs[n])) {
  console.error(`用法：npm run forge -- 组件名[,组件名]　${names.filter((n) => !defs[n]).map((n) => `（没有 ${n} 这个组件）`).join("")}`);
  process.exit(2);
}
const BENCH = "http://localhost:5180/lab.html";
const PALETTES = ["ledger", "lib-moss-sand", "nightdesk"];

let bench: ReturnType<typeof spawn> | null = null;
async function up() { try { await fetch(BENCH); return true; } catch { return false; } }
if (!(await up())) {
  bench = spawn("npx", ["vite", "scripts/adv", "--config", "vite.config.ts", "--port", "5180"], { stdio: "ignore" });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
process.on("exit", () => bench?.kill());

type Gate = { name: string; ok: boolean; note: string; file?: string };
const run = (args: string[]) => spawnSync("npx", args, { encoding: "utf8", maxBuffer: 64 << 20 });
const json = (f: string) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
const tail = (s: string) => s.split("\n").filter((l) => l.trim() && !/Warning|trace-warnings/.test(l)).slice(-3).join(" / ");

const global: Gate[] = [];
{ const r = run(["tsc", "-p", "."]); global.push({ name: "类型", ok: r.status === 0, note: r.status === 0 ? "通过" : tail(r.stdout) }); }
{ const r = spawnSync("npm", ["run", "-s", "test:tokens"], { encoding: "utf8" }); global.push({ name: "设计规范", ok: r.status === 0, note: tail(r.stdout + r.stderr) }); }

let failed = global.some((g) => !g.ok);
const browser = await launch({ loopback: true });
for (const name of names) {
  const dir = `harness/forge/${name}`;
  mkdirSync(dir, { recursive: true });
  const gates: Gate[] = [...global];
  console.log(`\n── ${name}`);

  // hostile data × widths
  { const r = run(["tsx", "scripts/adv/attack-components.ts", "--only", name, "--combos", "0", "--out", `${dir}/attack.json`]);
    const comp = json(`${dir}/attack.json`)?.comp ?? [];
    const bad = (Array.isArray(comp) ? comp : Object.values(comp)).filter((x: any) => (x.problems ?? x.findings ?? []).length);
    gates.push({ name: "敌意数据（空、一行、600 行、超长、超大、一半空值；1440 和 390 宽）", ok: r.status === 0, note: r.status === 0 ? "没有崩溃、乱码、横向滚动或严重无障碍问题" : `${bad.length || "有"} 处问题：${tail(r.stdout)}`, file: "attack.json" }); }
  // hover and keyboard focus
  { const r = run(["tsx", "scripts/adv/states.ts", "--only", name, "--out", `${dir}/states.json`]);
    const s = json(`${dir}/states.json`)?.[name];
    gates.push({ name: "悬停和键盘焦点", ok: r.status === 0, note: s ? `${s.controls} 个控件；焦点看不出 ${s.noFocus.length}，悬停没反应 ${s.noHover.length}` : "没有可操作的控件", file: "states.json" }); }
  // press
  { const r = run(["tsx", "scripts/adv/press.ts", "--only", name, "--out", `${dir}/press.json`]);
    const p = json(`${dir}/press.json`)?.[name] ?? {};
    const rounds = Object.entries(p).map(([k, v]: any) => `${k} ${v.controls - v.dead.length - v.moveOnly.length}/${v.controls}`).join("，");
    gates.push({ name: "按压（标准、安静档、减少动效、没有悬停）", ok: r.status === 0, note: rounds ? `按下有反应：${rounds}` : "没有可按的控件", file: "press.json" }); }
  // the page check, on the component alone, in three palettes
  { const look: string[] = []; let a11y = 0;
    for (const pal of PALETTES) {
      const code = await encodeShare({ spec: demoSpec(name, samples as any), intent: name, palette: null, title: name });
      const rep = await checkPage(`${BENCH}#${code.replace(/^#/, "")}&pal=${pal}&sur=app`, { browser, noMobile: true, noInteract: true });
      for (const f of rep.findings) if (["gradient-hero", "gradient-text", "glow", "glass-card", "pill-eyebrow", "icon-card-row", "nested-cards", "incoherent", "purple"].includes(f.id)) look.push(`${pal}: ${f.what}`);
      a11y += rep.a11y.filter((x: any) => /serious|critical/.test(x.impact ?? x.level ?? "")).length;
    }
    writeFileSync(`${dir}/page-check.json`, JSON.stringify({ look, a11y }, null, 1));
    gates.push({ name: "网页检查（AI 痕迹、不一致、无障碍；三套配色）", ok: !look.length && !a11y, note: look.length || a11y ? [...look, a11y ? `严重无障碍问题 ${a11y}` : ""].filter(Boolean).join("；") : "没有 AI 痕迹、不一致或严重无障碍问题", file: "page-check.json" }); }
  // press frames (also how far apart the three feels look)
  let distinct: Record<string, number> = {};
  { const r = run(["tsx", "scripts/adv/feel-frames.ts", "--only", name, "--out", dir]);
    distinct = json(`${dir}/index.json`)?.distinct?.[name] ?? {};
    const low = Object.entries(distinct).filter(([, v]) => v < 1).map(([k]) => k);
    gates.push({ name: "按压帧图", ok: r.status === 0, note: r.status !== 0 ? tail(r.stderr) : `三种手感按住时的差别（最小像素差）：${Object.entries(distinct).map(([k, v]) => `${k} ${v}`).join("，")}${low.length ? `。${low.join("、")} 上看起来一样（提示）` : ""}`, file: `${name}.png` }); }

  // the component's layouts (its `look` values) side by side
  { const r = run(["tsx", "scripts/adv/look-sheet.ts", "--only", name, "--out", dir]);
    if (r.status !== 0) gates.push({ name: "版式对照图", ok: false, note: tail(r.stderr) }); }

  for (const g of gates) console.log(`${g.ok ? "✓" : "✗"} ${g.name}：${g.note}`);
  if (gates.some((g) => !g.ok)) failed = true;
  writeFileSync(`${dir}/review.json`, JSON.stringify({ component: name, at: new Date().toISOString(), gates, distinct }, null, 1));
  writeFileSync(`${dir}/review.html`, page(name, gates));
  console.log(`→ ${dir}/review.html`);
}
await browser.close();
process.exit(failed ? 1 : 0);

function page(name: string, gates: Gate[]) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  return `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)}：工坊审阅</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1100px;margin:0 auto;padding:24px;color:#1d1c1a;background:#fbfaf7}
h1{font-size:24px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:16px 0 24px}td{border-top:1px solid #ddd;padding:8px;vertical-align:top}
td:first-child{width:2em;font-weight:600}.no{color:#a3271f}.ok{color:#1f6b3a}img{max-width:100%;border:1px solid #ddd}</style>
<h1>${esc(name)}</h1><p>组件工坊的全部检查和按压帧图。帧图每一行是一套配色加一种手感，从左到右：静止、按住、松开后的几个时刻。</p>
<table>${gates.map((g) => `<tr><td class="${g.ok ? "ok" : "no"}">${g.ok ? "✓" : "✗"}</td><td><b>${esc(g.name)}</b><br>${esc(g.note)}</td></tr>`).join("")}</table>
<img src="${esc(name)}.png" alt="${esc(name)} 在三套配色、三种手感下的按压帧图">
<h2>版式</h2><p>每一行是一种版式加一套配色：左边静止，右边按过第一个控件之后。</p>
<img src="${esc(name)}-looks.png" alt="${esc(name)} 的几种版式">
</html>`;
}
