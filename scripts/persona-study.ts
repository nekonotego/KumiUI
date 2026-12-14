/**
 * Persona study: 20 simulated users, 12 pages with seeded (known) issues.
 *   npx tsx scripts/persona-study.ts [--fresh] [--assert]
 *     --fresh   re-render the pages (needs Python + Playwright) and update examples/personas/recorded/
 *     --assert  exit 1 if recall drops below 95% or the good page gets a warning (used in CI, no browser needed)
 * Recall is measured (seeded issue caught or not). "Useful" is the share of a persona's stated needs the gate
 * meets, plus whether their dealbreaker is hit. Personas are simulated; this is not user research.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkSpec, fromRendered, type Report, CAPABILITIES } from "../src/check/report";
import "../src/packs";

const DIR = "examples/personas";
const CACHE = "examples/personas/recorded";
const fresh = process.argv.includes("--fresh");
mkdirSync(CACHE, { recursive: true });
const manifest = JSON.parse(readFileSync(join(DIR, "manifest.json"), "utf8"));
const { personas, _needs } = JSON.parse(readFileSync(join(DIR, "personas.json"), "utf8"));

const { checkPage, launch } = await import("../src/check/page/node");
const browser = fresh || readdirSync(DIR).some((f) => f.endsWith(".html") && !existsSync(join(CACHE, f + ".json"))) ? await launch() : null;
async function run(page: string): Promise<Report> {
  const file = join(DIR, page);
  if (page.endsWith(".json")) { const spec = JSON.parse(readFileSync(file, "utf8")); return checkSpec(spec, { name: page }); }
  const out = join(CACHE, page + ".json");
  if (fresh || !existsSync(out)) writeFileSync(out, JSON.stringify(await checkPage(file, { browser: browser! }), null, 1));
  return fromRendered(JSON.parse(readFileSync(out, "utf8")), page);
}

const pages: Record<string, { title: string; caught: string[]; missed: { id: string; what: string }[]; extra: string[]; total: number; report: Report }> = {};
for (const [page, m] of Object.entries<any>(manifest)) {
  if (page.startsWith("_")) continue;
  const r = await run(page);
  const text = (f: any) => `${f.id} ${f.what} ${f.where ?? ""}`;
  const caught: string[] = [], missed: { id: string; what: string }[] = [];
  const used = new Set<number>();
  for (const s of m.seeded) {
    const re = new RegExp(s.match, "i");
    const hit = r.findings.findIndex((f) => re.test(text(f)));
    if (hit >= 0) { caught.push(s.id); r.findings.forEach((f, i) => re.test(text(f)) && used.add(i)); } else missed.push({ id: s.id, what: s.what });
  }
  const extra = r.findings.filter((_, i) => !used.has(i)).map((f) => `${f.level} ${f.id}: ${f.what}`.slice(0, 110));
  pages[page] = { title: m.title, caught, missed, extra, total: m.seeded.length, report: r };
}

await browser?.close();
const goodPages = Object.keys(pages).filter((k) => k === "p07-good-page.html" || manifest[k]?.good);
const goodFP = goodPages.reduce((n, k) => n + pages[k].report.findings.filter((f) => f.level !== "note").length, 0);
const cap = new Set<string>(CAPABILITIES);
if (goodFP === 0) cap.add("low-noise");

const DEALBREAKER: Record<string, RegExp> = {
  "report-en": /中文/, "report-ja": /JIS|日/, "no-cli": /命令|Python|装/, "mobile": /手机/, "standards": /JIS|WCAG|证据|依据|审计/,
  "low-noise": /误报|拦得太多|挑一堆|不稳定/, "taste": /好看/, "foreign-spec": /组UI 自己/, "a2ui": /A2UI/, "data": /数字错/, "share": /交付|看不懂/,
};

const rows = personas.map((p: any) => {
  const pg = pages[p.page];
  const met = p.needs.filter((n: string) => cap.has(n) || (n === "data" && (pg.caught.length > 0 && cap.has("data"))));
  const unmet = p.needs.filter((n: string) => !met.includes(n));
  const recall = pg.total ? pg.caught.length / pg.total : 1;
  // the dealbreaker is hit when the first need it names is unmet (each persona's dealbreaker is phrased from one need)
  const dbNeed = p.needs.find((n: string) => p.dealbreaker && unmet.includes(n) && DEALBREAKER[n]?.test(p.dealbreaker));
  return { id: p.id, name: p.name, role: p.role, page: p.page, needsMet: met.length, needsTotal: p.needs.length, unmet, recall, dealbreakerHit: dbNeed ?? null };
});
function verdict(r: any) { return r.dealbreakerHit ? "不会用" : r.needsMet / r.needsTotal >= 0.75 && r.recall >= 0.6 ? "有用" : "勉强"; }


const total = Object.values(pages).reduce((a, p) => a + p.total, 0), caught = Object.values(pages).reduce((a, p) => a + p.caught.length, 0);
console.log(`\n埋的问题：抓到 ${caught}/${total}（${Math.round((100 * caught) / total)}%）；好页面误报（警告及以上）：${goodFP} 条\n`);
for (const [page, p] of Object.entries(pages)) console.log(`${page.padEnd(28)} ${p.caught.length}/${p.total}  漏：${p.missed.map((m) => m.id).join(", ") || "无"}`);
console.log("");
for (const r of rows) console.log(`${String(r.id).padStart(2)} ${r.name.padEnd(8)} 需求 ${r.needsMet}/${r.needsTotal}  抓到 ${Math.round(r.recall * 100)}%  ${verdict(r)}${r.dealbreakerHit ? `（${_needs[r.dealbreakerHit]}）` : ""}  缺：${r.unmet.map((n: string) => _needs[n]).join("；")}`);
const needGap: Record<string, number> = {};
for (const r of rows) for (const n of r.unmet) needGap[n] = (needGap[n] ?? 0) + 1;
console.log("\n没满足的需求（人数）：", Object.entries(needGap).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${_needs[n]} ${c}`).join(" · "));

if (process.argv.includes("--assert")) {
  const recall = caught / total;
  if (recall < 0.95 || goodFP > 0) { console.log(`\n✗ 回归：抓到 ${Math.round(recall * 100)}%（要求 ≥ 95%），好页面误报 ${goodFP}（要求 0）`); process.exit(1); }
  console.log(`\n✓ 抓到 ${Math.round(recall * 100)}%，好页面零误报`);
}
mkdirSync("docs/proof", { recursive: true });
writeFileSync("docs/proof/persona-study.json", JSON.stringify({ at: new Date().toISOString(), capabilities: [...cap], caught, total, goodFP,
  pages: Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, { title: v.title, caught: v.caught, missed: v.missed, extra: v.extra }])),
  personas: rows.map((r: any) => ({ ...r, verdict: verdict(r) })), needGap }, null, 1));
