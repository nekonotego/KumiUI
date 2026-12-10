/**
 * The quality gate on four kinds of input (no browser needed: the rendered case uses a recorded report).
 *   npx tsx scripts/test/check.test.mts
 */
import { readFileSync } from "node:fs";
import { checkA2UI, checkSpec, detect, fromRendered, toMarkdown } from "../../src/check/report";
import "../../src/packs";

const read = (f: string) => JSON.parse(readFileSync(new URL(`../../examples/check/${f}`, import.meta.url), "utf8"));
let failed = 0;
const ok = (cond: boolean, label: string) => { console.log(`${cond ? "✓" : "✗"} ${label}`); if (!cond) failed++; };

// 1. our own page (open components only, so this also passes in the public repo): clean, and it says what is right
{
  const spec = read("orders-list.spec.json");
  ok(detect(spec) === "spec", "认出 json-render 页面");
  const r = checkSpec(spec, { intent: "带搜索和筛选的订单列表" });
  ok(r.summary.errors === 0 && r.summary.warns === 0, "自己的订单列表：没有错误和警告");
  ok(r.good.length >= 4, `自己的订单列表：列出已经做对的好做法（${r.good.length} 条）`);
  ok(r.skipped.some((x) => x.includes("数据检查")), "没有数据时明说数据没检查");
}

// 2. a page on someone else's catalog: text checks still run, catalog rules are skipped and said so
{
  const r = checkSpec(read("foreign.spec.json"));
  const ids = r.findings.map((f) => f.id);
  ok(ids.includes("TX1"), "陌生目录：标题里的 emoji 被发现");
  ok(r.findings.some((f) => f.id === "TX2" && f.what.includes("赋能")), "陌生目录：中文营销腔被发现");
  ok(r.findings.some((f) => f.id === "TX2" && /supercharge/i.test(f.what)), "陌生目录：英文营销腔被发现");
  ok(ids.includes("TX3"), "陌生目录：笼统的按钮文字被发现");
  ok(!r.findings.some((f) => /^(S|L)\d/.test(f.id)), "陌生目录：不拿我们的结构规则乱报");
  ok(r.skipped.some((x) => x.includes("目录外组件")), "陌生目录：明说哪些规则没跑");
}

// 3. A2UI: converted, and components that could not be mapped are reported
{
  const msgs = read("a2ui.json");
  ok(detect(msgs) === "a2ui", "认出 A2UI 消息");
  const r = checkA2UI(msgs, { intent: "带搜索和筛选的订单列表" });
  ok(r.input.kind === "a2ui", "A2UI：报告标明来源");
  ok(r.skipped.some((x) => x.includes("VendorChart")), "A2UI：无法对应的组件被列出来，不是悄悄丢掉");
}

// 4. a rendered page (recorded check_url.py output of examples/check/sloppy.html)
{
  const r = fromRendered(read("sloppy.rendered.json"));
  const cats = r.summary.byCategory;
  ok((cats.a11y ?? 0) >= 3 && r.summary.errors >= 3, "网页：无障碍错误（对比度、语言、图片替代文字）");
  ok((cats.aiTell ?? 0) >= 4, "网页：AI 味信号（渐变、发光、胶囊标签、三张同样的卡片）");
  ok((cats.copy ?? 0) >= 3, "网页：文案问题（emoji 标题、营销腔）");
  ok(r.findings.some((f) => f.id === "type:long-lines"), "网页：中文段落一行太长");
  ok(r.findings.some((f) => f.id === "type:tiny-text" || f.id === "type:body-too-small"), "网页：字太小");
  ok(r.skipped.some((x) => x.includes("数据")), "网页：明说渲染后看不到数据口径");
  const md = toMarkdown(r);
  ok(md.includes("| 级别 |") && !/<html>/.test(md), "Markdown 报告可以直接贴进 PR（表格、HTML 已转义）");
}

if (failed) { console.log(`\n${failed} 项失败`); process.exit(1); }
console.log("\n检查关卡测试全部通过");
