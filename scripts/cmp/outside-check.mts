/**
 * An outside detector run on our own work. The comparison report's weak point is that the checker is ours; this one
 * is not: Impeccable (Paul Bakaus, Apache-2.0), a detector with fixed rules and no model.
 *
 * What it is run on:
 *  - the one file a customer downloads, for the home page's example shop in every style pack: Chinese at desktop and
 *    phone width, English at desktop width;
 *  - KumiUI's own five pages (English, desktop and phone width).
 *
 * Every finding is either fixed or listed in KNOWN with the reason it stays. A finding that is not listed fails the
 * run, so a new one cannot slip in unseen. `--doc` also writes docs/外部检测.md.
 *
 *   npx tsx scripts/cmp/outside-check.mts [--doc] [--only=riso,washi]
 *
 * Needs the built app on :4173 and npm (the detector is fetched by npx into a scratch folder, never into this
 * project). Not part of test:all for that reason.
 */
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { chromium } from "playwright-core";
import { findChrome } from "../../src/check/page/node";
import { STYLES } from "../../src/theme/styles";

const DETECTOR = process.env.KUMI_OUTSIDE_DETECTOR ?? "impeccable@4.13.20"; // the variable is for trying a newer version
const run = promisify(execFile);
const only = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "").split(",").filter(Boolean);
const doc = process.argv.includes("--doc");

/** What stays, and why. `page` and `at` are tested against the page's name and the finding's selector. */
const KNOWN: { rule: string; page: RegExp; at?: RegExp; why: string }[] = [
  { rule: "hard-offset-shadow", page: /^(brutal|memphis|pop)\b|^own:home/, why: "风格包自己声明的招牌（新粗野、孟菲斯、波普的硬投影）；这三个包从不自动配，只由人或模型选（负责人 2026-12-25 定）" },
  { rule: "bounce-easing", page: /./, why: "只有“弹”这一档手感里，按下的控件弹回来用（`--ease-spring`）；安静档和减少动效时不动" },
  { rule: "radial-spotlight-glow", page: /^(aurora|deco|dream|pop)\b|^own:home/, why: "风格包声明的底层（`.k-site-ground`，上面不放字）；这几个包只由人或模型选（极光）或是包的招牌" },
  { rule: "ai-color-palette", page: /^aurora\b|^own:home/, why: "极光包声明的底层；这个包从不自动选，只由人或模型选" },
  { rule: "repeating-stripes-gradient", page: /^(swiss|terminal|deco)\b|^own:home/, why: "风格包声明的底纹（瑞士网格的栅线、终端的扫描线、装饰艺术的条纹），在不放字的底层上" },
  { rule: "gradient-text", page: /^y2k\b/, why: "Y2K 包声明的招牌（铬字店名）：下面留着实色字，不支持时退回纯色" },
  { rule: "organic-clip-path", page: /^pop\b/, why: "波普包的爆炸形贴纸，是包的招牌" },
  { rule: "nested-cards", page: /^(aurora|brutal|clay|memphis|pop|skeuo|y2k)\b/, at: /^#(visit|offers) /, why: "外面那层不是卡片：是通栏的分区底色（它的 box-shadow 是把底色铺到屏幕两边的做法），里面只有一张卡" },
  { rule: "nested-cards", page: /^own:home/, why: "首页上缩小的整页示例，和上一条是同一件事" },
  { rule: "nested-cards", page: /^own:components/, why: "组件页：每个组件摆在一张样品卡里，组件自己有框时就成了“卡里有卡”；这是样品页的本来样子" },
  { rule: "cramped-padding", page: /^own:home/, at: /thumb/, why: "缩小的整页示例：页面内容本来就贴着页面边" },
  { rule: "oversized-h1", page: /^own:home/, why: "标题大是 KumiUI 自己的样子；1280×800 的第一屏里输入框和六个例子都在，没有被挤出去" },
  { rule: "numbered-section-labels", page: /^own:components/, why: "一个组件示例里的编号，不是页面自己的分区编号" },
];

interface Finding { antipattern: string; severity: string; selector?: string; snippet?: string }
const fails: string[] = [];
const kept = new Map<string, { n: number; pages: Set<string>; why: string }>();
let scanned = 0, total = 0, broken = 0;

async function detect(name: string, url: string, viewport?: string) {
  const args = ["--yes", DETECTOR, "detect", "--no-config", "--json", ...(viewport ? ["--viewport", viewport] : []), url];
  let out = "", why = "";
  try { out = (await run("npx", args, { cwd: scratch, maxBuffer: 1 << 26, timeout: 180000 })).stdout; }
  catch (e) { out = (e as { stdout?: string }).stdout ?? ""; why = String((e as Error).message ?? "").split("\n")[0]; } // the detector exits non-zero when it has findings
  // a scan that did not run is not a clean scan: a clean page is the detector's own "[]", never an empty answer
  let found: Finding[];
  try { found = JSON.parse(out); if (!Array.isArray(found)) throw new Error("not a list"); }
  catch { broken++; fails.push(`${name}: the detector did not run (${why || "it printed no result"})`); return; }
  scanned++; total += found.length;
  for (const f of found) {
    const k = KNOWN.find((x) => x.rule === f.antipattern && x.page.test(name) && (!x.at || x.at.test(f.selector ?? "")));
    if (!k) { fails.push(`${name}: ${f.antipattern} (${f.severity}) at ${f.selector ?? "?"}: ${(f.snippet ?? "").slice(0, 120)}`); continue; }
    const row = kept.get(f.antipattern + "\n" + k.why) ?? { n: 0, pages: new Set<string>(), why: k.why };
    row.n++; row.pages.add(name.split(" ")[0]); kept.set(f.antipattern + "\n" + k.why, row);
  }
}

const scratch = mkdtempSync(join(tmpdir(), "kumi-outside-"));
const files = mkdtempSync(join(tmpdir(), "kumi-outside-pages-"));
await run("npx", ["--yes", DETECTOR, "telemetry", "off"], { cwd: scratch }).catch(() => {});

// 1. the files a customer downloads
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
for (const lang of ["zh", "en"]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: lang === "zh" ? "zh-CN" : "en-US", acceptDownloads: true });
  for (const [i, s] of STYLES.entries()) {
    if (only.length && !only.includes(s.id)) continue;
    const p = await ctx.newPage();
    try {
      await p.goto(`http://localhost:4173/?lang=${lang}`, { waitUntil: "networkidle" });
      await p.evaluate(`(() => { const m = document.querySelector('.start-styles-more button[aria-expanded="false"]'); if (m) m.click(); })()`);
      await p.waitForFunction(`document.querySelectorAll('.start-styles-grid button.k-btn').length > ${i}`, null, { timeout: 5000 });
      await p.evaluate(`[...document.querySelectorAll('.start-styles-grid button.k-btn')][${i}].click()`);
      await p.waitForFunction(`!!document.querySelector('.k-site[data-kstyle="${s.id}"]')`, null, { timeout: 15000 });
      await p.waitForFunction(`document.fonts.status === "loaded" && !!document.querySelector('.pg-rendered .ok, .pg-rendered details')`, null, { timeout: 30000 });
      const [dl] = await Promise.all([p.waitForEvent("download"), (async () => { if (await p.locator(".tb-export-mail input").count()) await p.fill(".tb-export-mail input", "owner@example.com"); await p.click(".tb-export button.primary"); })()]);
      await dl.saveAs(join(files, `${s.id}.${lang}.html`));
    } catch (e) { fails.push(`${s.id} ${lang}: the page could not be downloaded: ${(e as Error).message.split("\n")[0]}`); }
    finally { await p.close(); }
  }
  await ctx.close();
}
await b.close();

const server = spawn("python3", ["-m", "http.server", "4182", "--bind", "127.0.0.1"], { cwd: files, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
try {
  for (const s of STYLES) {
    if (only.length && !only.includes(s.id)) continue;
    await detect(`${s.id} zh desktop`, `http://127.0.0.1:4182/${s.id}.zh.html`);
    await detect(`${s.id} zh phone`, `http://127.0.0.1:4182/${s.id}.zh.html`, "390x844");
    await detect(`${s.id} en desktop`, `http://127.0.0.1:4182/${s.id}.en.html`);
    process.stdout.write(s.id + " ");
  }
  // 2. our own pages
  if (!only.length) for (const [name, q] of [["home", ""], ["pricing", "&view=pricing"], ["check", "&view=gate"], ["my-pages", "&view=projects"], ["components", "&view=gallery"]]) {
    await detect(`own:${name} desktop`, `http://127.0.0.1:4173/?lang=en${q}`);
    await detect(`own:${name} phone`, `http://127.0.0.1:4173/?lang=en${q}`, "390x844");
    process.stdout.write("own:" + name + " ");
  }
} finally { server.kill(); }

const rows = [...kept.entries()].sort((x, y) => y[1].n - x[1].n);
const stay = [...kept.values()].reduce((n, r) => n + r.n, 0);
console.log(`\n${scanned} scans, ${total} findings: ${stay} kept with a reason, ${total - stay} not accounted for${broken ? `; ${broken} pages could not be scanned` : ""}`);
for (const [k, r] of rows) console.log(`  kept ${String(r.n).padStart(3)}  ${k.split("\n")[0]}  [${[...r.pages].join(", ")}]`);
for (const f of fails) console.log("  ✗", f);

if (doc && !only.length && broken) console.log("the report is not written: some pages were not scanned");
if (doc && !only.length && !broken) {
  const md = `# 外部检测：用别人的检测器量我们自己

这一页由 \`npx tsx scripts/cmp/outside-check.mts --doc\` 生成，不要手改。

我们自己的对比报告（\`docs/对比报告.md\`）有一个弱点：检查是我们自己写的。这里换成别人的：${DETECTOR}（Paul Bakaus，Apache-2.0，固定规则，不用模型）。它查的是“像不像 AI 做的”和一部分可读性，**不是无障碍合规检查**。

## 量了什么

- 顾客下载到手的那一个文件：首页示例店铺在全部 ${STYLES.length} 个风格包里各一份，中文（电脑宽、手机宽）和英文（电脑宽）。
- KumiUI 自己的五个页面（首页、价格、检查、我的页面、组件），英文，电脑宽和手机宽。

## 这一次的结果

- 扫了 ${scanned} 次，检测器一共报了 ${total} 条。
- 没有交代的：${fails.length} 条。${fails.length ? "\n" + fails.map((f) => `  - ${f}`).join("\n") : ""}
- 留着的 ${stay} 条，每一类都写了为什么留：

| 规则 | 条数 | 出现在 | 为什么留着 |
| --- | --- | --- | --- |
${rows.map(([k, r]) => `| \`${k.split("\n")[0]}\` | ${r.n} | ${[...r.pages].join("、")} | ${r.why} |`).join("\n")}

## 第一次跑（2026-12-25，修之前）

同样的 85 次扫描，检测器报了 297 条。真问题有五处，都修了：

| 检测器说的 | 是什么 | 怎么修的 |
| --- | --- | --- |
| \`low-contrast\`（我们自己的页面，5 个输入框） | 输入框里的提示字用的是浏览器默认的浅灰，3.3:1 | 提示字统一用第三级文字色（任何底色上 4.5:1 以上）；\`npm run test:own\` 里加了一条检查 |
| \`low-contrast\`（印刷风格包，“怎么来”一段） | 深色分区上的白色网点落在白字下面，那一点上只有 3.6:1 | 网点改成分区文字色的反色，落在字下面只会更清楚 |
| \`wide-tracking\`（和纸风格包，英文） | 首屏引言的宽字距是给中文和日文的，英文正文拉这么开会散 | 宽字距只在中文、日文页面上用 |
| \`gray-on-color\`（首页两块说明、优惠码的有效期） | 有颜色的底上放中灰字，发闷 | 换成那块底上的正文色 |
| \`straggler\` / \`unbalanced-heading\` | 段落最后一行只剩一个词，标题最后一行很短 | 正文 \`text-wrap: pretty\`，标题 \`text-wrap: balance\` |

## 这份结果不能说明什么

- 它只说“这个检测器在这些页面上还报什么”，不说页面好不好看；好不好看以人的挑选为准。
- 只量了一家示例店铺。别的内容（很长的店名、很多商品）可能报出别的。
- 留着的条目里，硬投影那一类是一个真分歧：检测器把它当成“生成的界面常见的样子”，我们把它当成三个风格包的招牌。
`;
  writeFileSync("docs/外部检测.md", md);
  console.log("wrote docs/外部检测.md");
}
if (fails.length) process.exit(1);
