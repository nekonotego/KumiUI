// @ts-nocheck
/**
 * Customer components end to end, from an agent's point of view (no browser):
 *   KUMI_COMPONENTS=examples/acme-ds npx tsx scripts/test/custom.test.mts
 * 1. the indexed components are in the catalog the agent sees (system prompt + A2UI catalog)
 * 2. a page mixing Acme + KumiUI components passes lint and the evaluator
 * 3. a wrong prop (tone: "purple") is rejected by our schema AND by Google's official A2UI processor
 */
import "../../src/packs";
import { loadCustomFromEnv } from "../../src/custom/node";
import { defs } from "../../src/catalog/defs";
import { lint } from "../../src/engine/lint";
import { evaluate } from "../../src/engine/evaluator";
import { a2uiCatalog, toA2UI } from "../../src/engine/a2ui";
import { buildSystemPrompt } from "../../src/engine/prompt";
import { samples } from "../../src/data/samples";
import { withData } from "../../src/engine/spec";
import { Catalog, MessageProcessor } from "@a2ui/web_core/v1_0";

process.env.KUMI_COMPONENTS ??= "examples/acme-ds";
const names = loadCustomFromEnv();
let fail = 0;
const ok = (c, m) => { if (!c) fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
ok(names.length === 3, `注册了 ${names.join(", ")}`);
ok(names.every((n) => defs[n]?.meta.group === "custom"), "进了目录，分组“你的组件”");
const prompt = buildSystemPrompt(samples);
ok(names.every((n) => prompt.includes(n)), "Agent 的系统提示里有这些组件");
const spec = {
  root: "page",
  elements: {
    page: { type: "Page", props: { title: "门店概况", subtitle: "本周" }, children: ["note", "r1", "r2"] },
    note: { type: "AcmeNotice", props: { title: "新宿店周三盘点", body: "当天 14:00 后暂停收货", kind: "warning", action: "查看安排" }, children: [] },
    r1: { type: "Row", props: { spans: [4, 4, 4] }, children: ["m1", "m2", "m3"] },
    m1: { type: "AcmeMetric", props: { label: "销售额", value: "¥182,400", delta: "+6.8%", tone: "positive" }, children: [] },
    m2: { type: "AcmeMetric", props: { label: "订单数", value: "1,204", delta: "+3.1%", tone: "positive" }, children: [] },
    m3: { type: "AcmeMetric", props: { label: "退款率", value: "4.2%", delta: "+0.9%", tone: "negative" }, children: [] },
    r2: { type: "Row", props: { spans: [8, 4] }, children: ["chart", "people"] },
    chart: { type: "LineChart", props: { title: "每日销售额", source: "orders", x: "time", y: ["amount"], labels: ["销售额"], bucket: "day", agg: "sum", format: "currency" }, children: [] },
    people: { type: "AcmePeople", props: { title: "今天在班", people: [{ name: "王敏", role: "店长", online: true }, { name: "陈杰", role: "收银" }] }, children: [] },
  },
  state: {},
};
const issues = lint(withData(spec, samples), samples).filter((i) => i.severity === "error");
ok(!issues.length, `混用页面 lint 没有错误${issues.length ? "：" + issues.map((i) => i.rule + " " + i.message).join("；") : ""}`);
const ev = await evaluate(spec, "门店概况", { issues: lint(withData(spec, samples), samples) });
ok(ev.verdict === "keep", `评审：${ev.verdict}（${Object.entries(ev.scores).map(([k, v]) => k + v).join(" ")}）`);
const catalog = Catalog.fromJson(a2uiCatalog());
ok(new MessageProcessor([catalog]).processMessagesWithErrors(toA2UI(spec)).length === 0, "A2UI 导出通过 Google 官方校验（含自有组件）");
const bad = structuredClone(spec);
bad.elements.m1.props.tone = "purple";
const ourErr = lint(bad).some((i) => i.severity === "error" && /tone|purple|Invalid/i.test(i.message));
ok(ourErr, "错误的属性值（tone: purple）被我们的检查拦下");
const offErr = new MessageProcessor([catalog]).processMessagesWithErrors(toA2UI(bad));
ok(offErr.length > 0, `也被官方 A2UI 校验拦下${offErr[0] ? "：" + offErr[0].error.message.slice(0, 90) : ""}`);
process.exit(fail ? 1 : 0);
