/**
 * Quality gate for one industry pack:  npm run pack:check -- <id> [--fast]
 * Fails (exit 1) when anything below is wrong. --fast skips the browser attack (step 6).
 *   1. the pack is loaded (src/packs.ts imports it) and registered under <id>
 *   2. no name clashes: components, recipes, rules, palettes (the kit would otherwise ignore or overwrite them silently)
 *   3. every component has a description and usage notes (the composer and the LLM read them)
 *   4. every scene composes on its own and the page has 0 lint errors (pack rules included)
 *   5. the scene does not push core scenes out of common intents (compared with the pack's scenes taken out)
 *   6. design tokens: the pack's CSS uses only the size/color/spacing scale
 *   7. component attack: empty, one row, 600 rows, long text, huge numbers, missing values, at 1440 and 390 px
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import "../../src/packs";
import { getPack, packRules } from "../../src/kit";
import { defs } from "../../src/catalog/defs";
import { recipes } from "../../src/engine/recipes";
import { palettes } from "../../src/theme/palettes";
import { compose } from "../../src/engine/compose";
import { lint } from "../../src/engine/lint";
import { samples } from "../../src/data/samples";

const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith("--"));
const fast = args.includes("--fast");
if (!id) { console.error("用法：npm run pack:check -- <id> [--fast]"); process.exit(2); }

const fails: string[] = [];
const warns: string[] = [];
const ok = (s: string) => console.log("  ✓ " + s);
const step = (s: string) => console.log("\n" + s);

step("1. 加载");
if (!existsSync(`packs/${id}/index.tsx`)) { console.error(`  ✗ 找不到 packs/${id}/index.tsx。先跑 npm run pack:new -- ${id} "<名字>"`); process.exit(1); }
if (!readFileSync("src/packs.ts", "utf8").includes(`"../packs/${id}"`)) { console.error(`  ✗ src/packs.ts 没有引入这个包。加一行：import "../packs/${id}";`); process.exit(1); }
const pack = getPack(id);
if (!pack) { console.error(`  ✗ packs/${id} 被引入了，但没有用 id "${id}" 调用 registerPack()。`); process.exit(1); }
ok(`${pack.name} ${pack.version}（${pack.license}）`);
if (!/^\d+\.\d+\.\d+/.test(pack.version)) fails.push(`version "${pack.version}" 不是 x.y.z`);
if (!pack.license) fails.push("没有写 license（开源写 SPDX 名字，比如 MIT；收费写 commercial）");

step("2. 重名");
const comps = Object.keys(pack.components ?? {});
for (const c of comps) if (defs[c]?.pack !== id) fails.push(`组件 ${c} 和 ${defs[c]?.pack ?? "内置"} 包里的同名组件冲突，被覆盖了`);
for (const r of pack.recipes ?? []) if (recipes.find((x) => x.id === r.id) !== r) fails.push(`场景 id "${r.id}" 已经被别的场景用了，这个场景不会生效`);
for (const r of pack.rules ?? []) if (packRules.filter((x) => x.id === r.id).length > 1 || /^[LA]\d\d$/.test(r.id)) fails.push(`规则 id "${r.id}" 重复（或和内置规则的 L01/A01 编号撞了）`);
for (const p of pack.palettes ?? []) if (palettes.find((x) => x.id === p.id) !== p) fails.push(`配色 id "${p.id}" 已经存在，这个配色不会生效`);
if (!fails.length) ok(`${comps.length} 个组件、${pack.recipes?.length ?? 0} 个场景、${pack.rules?.length ?? 0} 条规则、${pack.palettes?.length ?? 0} 套配色，没有重名`);

step("3. 组件说明");
for (const c of comps) {
  const d = defs[c];
  if (!d.description?.trim()) fails.push(`组件 ${c} 没有 description`);
  if (!d.meta?.useWhen?.trim()) fails.push(`组件 ${c} 没有 meta.useWhen（什么时候用）`);
  if (!d.meta?.avoidWhen?.trim()) warns.push(`组件 ${c} 没有 meta.avoidWhen（什么时候别用）`);
}
if (comps.length && !fails.some((f) => f.includes("description") || f.includes("useWhen"))) ok("每个组件都写了用途");

step("4. 场景能单独拼出来，0 个错误");
for (const r of pack.recipes ?? []) {
  let res;
  try { res = compose(r.label ?? r.id, samples as any, { only: r.id }); } catch (e) { fails.push(`场景 ${r.id} 拼页面时报错：${String(e).slice(0, 160)}`); continue; }
  const n = Object.keys(res.spec.elements ?? {}).length;
  if (!res.used.some((u) => u.recipe === r.id) || n < 2) { fails.push(`场景 ${r.id} 没拼出页面（${res.skipped.find((s) => s.recipe === r.id)?.why ?? "没有元素"}）`); continue; }
  const issues = lint(res.spec, samples as any);
  const errs = issues.filter((i) => i.severity === "error");
  errs.forEach((i) => fails.push(`场景 ${r.id} · ${i.rule}：${i.message}`));
  issues.filter((i) => i.severity !== "error").forEach((i) => warns.push(`场景 ${r.id} · ${i.rule}：${i.message}`));
  if (!errs.length) ok(`${r.id}：${n} 个元素，0 个错误`);
}

step("5. 不抢别的页面");
const CORE = ["电商订单后台", "AI 助手应用", "我想看看自己的钱花到哪里去了", "管客户和销售管道", "量化策略回测面板", "客服工单", "SaaS 订阅指标", "库存和补货",
  "做一个产品官网，带价格和常见问题", "排班日程", "项目任务看板", "诊所在线预约", "订单详情页", "账号设置页", "联系我们表单", "给老板看的周报", "看销售转化漏斗"];
const mine = new Set((pack.recipes ?? []).map((r) => r.id));
const withPack = CORE.map((it) => compose(it, samples as any).used.map((u) => u.recipe));
// the same intents with this pack's scenes taken out, to see what it changed
const parked = recipes.filter((r) => mine.has(r.id));
parked.forEach((r) => recipes.splice(recipes.indexOf(r), 1));
const without = CORE.map((it) => compose(it, samples as any).used.map((u) => u.recipe));
recipes.push(...parked);
CORE.forEach((it, i) => {
  const before = without[i], after = withPack[i];
  if (before.join("+") === after.join("+")) return;
  const lost = before.filter((r) => !after.includes(r));
  // a broad intent that used to fan out to many scenes ("周报") may well belong to a pack; a specific page may not
  if (lost.length && before.length <= 2) fails.push(`“${it}”原来是 ${before.join("+")}，装上这个包变成 ${after.join("+")}：把原来的场景挤掉了。把 keywords 写得更窄`);
  else warns.push(`“${it}”原来是 ${before.join("+")}，装上这个包变成 ${after.join("+")}。如果这个需求本来就该用你的场景，可以不管`);
});
if (!fails.some((f) => f.includes("挤掉"))) ok(`${CORE.length} 个常见需求没有被抢走`);

step("6. 设计规范");
try { execFileSync("node", ["scripts/check-tokens.mjs"], { stdio: "pipe" }); ok("字号、颜色、间距都在阶梯上"); }
catch (e: any) {
  const lines = String(e.stdout ?? "").split("\n").filter((l) => l.includes(`packs/${id}/`));
  if (lines.length) lines.forEach((l) => fails.push("规范：" + l.trim())); else ok("这个包没有问题（别的文件有，先不管）");
}

step("7. 敌意数据攻击");
if (fast || !comps.length) console.log(fast ? "  跳过（--fast）" : "  没有组件，跳过");
else {
  const up = async () => fetch("http://localhost:5180/lab.html").then((r) => r.ok, () => false);
  let bench: ReturnType<typeof spawn> | null = null;
  if (!(await up())) {
    bench = spawn("npx", ["vite", "scripts/adv", "--config", "vite.config.ts", "--port", "5180", "--strictPort"], { stdio: "ignore" });
    for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  }
  try {
    const out = execFileSync("npx", ["tsx", "scripts/adv/attack-components.ts", "--only", comps.join(","), "--combos", "0", "--out", `/tmp/pack-${id}-attack.json`], { encoding: "utf8", maxBuffer: 1 << 26 });
    const m = out.match(/── 单个组件：(\d+) 个问题\n([\s\S]*?)\n\n/);
    if (!m) fails.push("攻击没有跑完：" + out.slice(-300));
    else if (m[1] !== "0") m[2].split("\n").filter(Boolean).forEach((l) => fails.push("攻击：" + l));
    else ok(`${comps.length} 个组件 × 7 种数据 × 2 个宽度，0 个问题`);
  } catch (e: any) { fails.push("攻击脚本出错：" + String(e.stdout ?? e).slice(-300)); }
  finally { bench?.kill(); }
}

console.log("");
warns.forEach((w) => console.log("  提醒 " + w));
if (fails.length) { console.log(`\n✗ ${fails.length} 个问题：`); fails.forEach((f) => console.log("  - " + f)); process.exit(1); }
console.log(`\n✓ ${pack.name} 通过检查${fast ? "（没跑攻击）" : ""}。`);
